// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { insertBlock, PORT, seedStarterBlocks } from "../lib.mjs";

// ---- 作図の線の端の吸い付き(Issue #367) ----
// ユーザー指示(2026-12-09)「矢印は、図形の角・中心・辺の中心へのくっつきが必須。それ以外の辺の位置にもくっつけられ、図形の大きさを変えても辺に対する比率を保って追従させたい」
// 「1/4 への吸い付きと、好きな位置へのくっつきは両方残す」「機能は PowerPoint を参考に」。
export default async function diagramSnapSuite({ context }) {
  const result = {};
  const evidence = {};
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error?.message || error)));
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");
    await seedStarterBlocks(page);

    // 角は PowerPoint の結合点と同じ所: 頂点のある形は頂点、楕円は斜め 45° の縁。辺は中心から見た向きの辺にする(線がその向きに出入りする)。
    const pure = await page.evaluate(() => {
      const D = window.DocumentDiagram;
      const corners = (shape) => D.snapPoints(D.resolvedBox({ id: "a", shape, x: 0, y: 0, w: 200, h: 100 }, {})).filter((p) => p.kind === "corner")
        .map((p) => p.side + "@" + p.at + "(" + Math.round(p.x) + "," + Math.round(p.y) + ")");
      const all = D.snapPoints(D.resolvedBox({ id: "a", shape: "rect", x: 0, y: 0, w: 200, h: 100 }, {}));
      return {
        rect: corners("rect"), diamond: corners("diamond"), triangle: corners("triangle"), ellipse: corners("ellipse"),
        kinds: ["corner", "mid", "quarter"].map((k) => all.filter((p) => p.kind === k).length).join(","),
      };
    });
    evidence.pure = pure;
    result.diagramSnapRectCorners = pure.rect.join(" ") === "top@0(0,0) top@1(200,0) right@1(200,100) bottom@0(0,100)";
    result.diagramSnapDiamondVertices = pure.diamond.join(" ") === "top@0.5(100,0) right@0.5(200,50) bottom@0.5(100,100) left@0.5(0,50)";
    result.diagramSnapTriangleVertices = pure.triangle.length === 3 && pure.triangle.includes("top@0.5(100,0)");
    result.diagramSnapEllipseDiagonals = pure.ellipse.join(" ") === "top@0.146(29,15) top@0.854(171,15) right@0.854(171,85) bottom@0.146(29,85)";
    result.diagramSnapKinds = pure.kinds === "4,4,8";

    await insertBlock(page, "作図");
    await page.waitForSelector("#blocks .block.type-diagram .doc-diagram-canvas svg", { timeout: 5000 });
    await page.locator("#blocks .block.type-diagram .doc-diagram-canvas").dblclick();
    await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
    const codeButton = () => page.locator(".dge .dge-button", { hasText: "コード" });
    const codeOf = () => page.evaluate(() => {
      const button = [...document.querySelectorAll(".dge .dge-button")].find((b) => b.textContent.includes("コード"));
      button.click();
      const value = document.querySelector(".dge .dge-code").value;
      button.click();
      return value;
    });
    const setCode = async (code) => {
      await codeButton().click();
      await page.locator(".dge .dge-code").fill(code);
      await codeButton().click();
      await page.locator(".dge .dge-button", { hasText: "全体" }).click();
    };
    const screenOf = (x, y) => page.evaluate(([mx, my]) => {
      const svg = document.querySelector(".dge .dge-svg");
      const p = svg.createSVGPoint();
      p.x = mx;
      p.y = my;
      const q = p.matrixTransform(svg.getScreenCTM());
      return { x: q.x, y: q.y };
    }, [x, y]);
    // 何もない所から、矢印の道具で model の (x, y) までドラッグして線を引き、できた線の行を返す。
    const drawTo = async (x, y, alt) => {
      await page.evaluate((s) => document.querySelector(s).click(), '.dge .dge-tool[data-tool="arrow"]');
      const from = await screenOf(250, 170);
      const to = await screenOf(x, y);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 });
      if (alt) await page.keyboard.down("Alt");
      await page.mouse.move(to.x + 0.5, to.y + 0.5, { steps: 4 });
      await page.mouse.move(to.x, to.y);
      await page.mouse.up();
      if (alt) await page.keyboard.up("Alt");
      const code = await codeOf();
      await page.keyboard.press("Control+z");
      return code.split("\n").filter((line) => line.startsWith("arrow(")).pop() || "";
    };

    await setCode('box("r", "R", x=0, y=0, w=200, h=100)\nbox("d", "D", x=300, y=0, w=200, h=100, shape="diamond")\nbox("e", "E", x=0, y=200, w=200, h=100, shape="ellipse")');
    const lines = {
      corner: await drawTo(2, 2),
      quarter: await drawTo(52, -2),
      mid: await drawTo(203, 51),
      free: await drawTo(80, 1),
      center: await drawTo(100, 60),
      altQuarter: await drawTo(53, 0, true),
      diamond: await drawTo(498, 50),
      ellipseCorner: await drawTo(30, 216),
      ellipseFree: await drawTo(191, 230),
    };
    evidence.lines = lines;
    const endOf = (line) => /arrow\(\([^)]*\), "([^"]*)"/.exec(line)?.[1] || null;
    const ends = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, endOf(v)]));
    evidence.ends = ends;
    result.diagramSnapToCorner = ends.corner === "r.top@0";
    result.diagramSnapToQuarter = ends.quarter === "r.top@0.25";
    result.diagramSnapToMiddle = ends.mid === "r.right";
    // 吸い付く点から離れた辺の上は、Alt なしでも落とした所の割合で付く。
    result.diagramSnapFreeOnEdge = /^r\.top@0\.(39|4|40|41)\d*$/.test(ends.free || "");
    // 中心の近くに落とすと、中心へ向かう線(案A: 縁で止める。ユーザー決定)。
    result.diagramSnapCenter = ends.center === "r";
    // Alt の間は 1/4 に吸い付かない。
    result.diagramSnapAltFree = /^r\.top@0\.2[6-7]\d*$/.test(ends.altQuarter || "");
    result.diagramSnapDiamondVertex = ends.diamond === "d.right";
    result.diagramSnapEllipseCorner = ends.ellipseCorner === "e.top@0.146";
    // 割合は 3 桁でコードに書く(2 桁に丸めると 0.15 になり、斜めの角から外れていた)。
    result.diagramSnapEllipseEdge = /^e\.right@0\.\d+$/.test(ends.ellipseFree || "");

    // 付けた割合は、図形の大きさを変えても保つ(辺に対する比率で追従する)。
    await setCode('box("r", "R", x=0, y=0, w=200, h=100)\narrow((-200, -150), "r.top@0.4")');
    const tip = () => page.evaluate(() => {
      const D = window.DocumentDiagram;
      const code = [...document.querySelectorAll(".dge .dge-button")].find((b) => b.textContent.includes("コード"));
      code.click();
      const text = document.querySelector(".dge .dge-code").value;
      code.click();
      const { lines } = D.layoutLines(D.parse(text).model);
      const pts = lines[0].points;
      return { text, end: pts[pts.length - 1] };
    });
    const before = await tip();
    const r = await page.locator('.dge .dge-svg [data-diagram-id="r"] rect').first().boundingBox();
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    const handle = await page.locator('.dge .dge-handle[data-handle="e"]').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x + r.width, handle.y + handle.height / 2, { steps: 5 });
    await page.mouse.up();
    const after = await tip();
    const w = Number(/box\("r"[^\n]*w=([\d.]+)/.exec(after.text)?.[1]);
    evidence.resize = { before: before.end, after: after.end, w };
    result.diagramSnapKeepsRatioOnResize = w > 300 && after.text.includes('"r.top@0.4"') && Math.abs(after.end.x - 0.4 * w) < 1.5 && Math.abs(before.end.x - 80) < 1.5;

    // 線の種類は、引く前(道具)にも引いた後(右クリックの「コネクタの種類」)にも選べる。名前は PowerPoint に合わせる(ユーザー指示 2026-12-10)。
    await setCode('box("a", "A", x=0, y=0, w=200, h=100)\nbox("b", "B", x=400, y=200, w=200, h=100)');
    const drawWith = async (toolName) => {
      await page.evaluate((s) => document.querySelector(s).click(), '.dge .dge-tool[data-tool="' + toolName + '"]');
      const from = await screenOf(100, 50);
      const to = await screenOf(500, 250);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 6 });
      await page.mouse.up();
      const code = await codeOf();
      return code.split("\n").filter((line) => !line.startsWith("box(") && line.trim()).pop() || "";
    };
    const drawn = {
      line: await drawWith("line"),
      straight: await drawWith("arrow-straight"),
      curve: await drawWith("arrow-curve"),
      elbow: await drawWith("arrow"),
    };
    evidence.drawn = drawn;
    result.diagramToolStraightLine = /route="straight"/.test(drawn.line) && !/end="arrow"/.test(drawn.line) && drawn.line.startsWith("line(");
    result.diagramToolStraightArrow = drawn.straight.startsWith("arrow(") && /route="straight"/.test(drawn.straight);
    result.diagramToolCurveArrow = drawn.curve.startsWith("arrow(") && /route="curve"/.test(drawn.curve);
    result.diagramToolElbowArrow = drawn.elbow.startsWith("arrow(") && !/route=/.test(drawn.elbow);
    // 最後に引いたカギ線を右クリックして、直線コネクタに変える。線を引いて戻したあと(手もとの線の名前が、画面の線の名前とずれていた)でも、押した線を選べる。
    const menuState = () => page.evaluate(() => [...document.querySelectorAll(".dge-menu [data-key^='route-']")]
      .map((b) => b.dataset.key + ":" + b.querySelector(".table-tool-menu-label").textContent + ":" + b.getAttribute("aria-checked")));
    await page.keyboard.press("Escape");
    // 引いたばかりの線は、いちばん大きい番号の l の線。
    const elbowId = await page.evaluate(() => [...document.querySelectorAll(".dge .dge-svg [data-diagram-line]")].map((n) => n.dataset.diagramLine)
      .filter((id) => /^l\d+$/.test(id)).sort((x, y) => Number(x.slice(1)) - Number(y.slice(1))).pop());
    evidence.elbowId = elbowId;
    // 押す所は、線の道のりの真ん中の点にする。
    const onLine = await page.evaluate((id) => {
      const path = document.querySelector('.dge .dge-svg [data-diagram-line="' + id + '"] path');
      const p = path.getPointAtLength(path.getTotalLength() / 2);
      const q = p.matrixTransform(path.getScreenCTM());
      return { x: q.x, y: q.y };
    }, elbowId);
    evidence.onLine = onLine;
    await page.mouse.click(onLine.x, onLine.y, { button: "right" });
    await page.waitForSelector(".dge-menu", { timeout: 3000 });
    const beforeMenu = await menuState();
    await page.locator(".dge-menu [data-key='route-straight']").click();
    const afterCode = await codeOf();
    await page.mouse.click(onLine.x, onLine.y, { button: "right" }).catch(() => {});
    const afterMenu = await page.locator(".dge-menu").count() ? await menuState() : [];
    await page.keyboard.press("Escape");
    evidence.connectorMenu = { beforeMenu, afterMenu, afterCode };
    result.diagramConnectorMenuShowsTypes = beforeMenu.join(" ") === "route-straight:直線コネクタ:false route-ortho:カギ線コネクタ:true route-curve:曲線コネクタ:false";
    const changed = afterCode.split("\n").filter((line) => !line.startsWith("box(") && line.trim()).pop() || "";
    result.diagramConnectorMenuChecksCurrent = afterMenu.join(" ") === "route-straight:直線コネクタ:true route-ortho:カギ線コネクタ:false route-curve:曲線コネクタ:false";
    result.diagramConnectorMenuChangesRoute =/route="straight"/.test(changed) && changed.startsWith("arrow(");

    result.diagramSnapNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.diagramSnapCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.diagramSnapEvidence = JSON.stringify(evidence).slice(0, 4000);
    await page.close();
  }
  return result;
}
