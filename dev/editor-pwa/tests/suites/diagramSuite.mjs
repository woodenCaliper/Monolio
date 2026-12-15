// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import { insertBlock, OUT, PORT, seedStarterBlocks } from "../lib.mjs";

// ---- 作図(図形・文字・線。docs/diagram-design.md) ----
// ユーザー指示「Monolio の上で描いたブロックを後で調整できるようにしたい」(2026-12-02)。コードが正で、編集画面はコードを書き換える操作盤。
export default async function diagramSuite({ context }) {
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

    // 描く関数(DOM を使わない)。
    const pure = await page.evaluate(() => {
      const D = window.DocumentDiagram;
      const out = {};
      const base = 'box("a", "A", x=0, y=0, w=100, h=40)\nbox("b", "B", x=400, y=100, w=100, h=40)\n';
      // 開いた文書のコードは何でも入り得る。色・数に属性を抜ける値を入れても、SVG に出さない。
      const evil = D.renderSvg('box("a", "<script>", x=0, y=0, fill="red\\" onload=\\"alert(1)", stroke="#fff;x:1")');
      out.rejectsBadValues = !/onload|<script>/.test(evil.svg) && evil.problems.length >= 2 && evil.svg.includes("&lt;script&gt;");
      const bad = D.parse("box(\"a\", x=\nnope(1)\narrow(\"a\")");
      out.reportsProblems = bad.problems.map((p) => p.line).join(",") === "1,2,3";
      // 書き戻しの往復で絵が変わらない。
      const code = 'style("uc", shape="rounded", fill="teal")\n' + base + 'box("c", x=0, y=200, cls="uc")\narrow("a", "b", "ラベル", route="ortho", round=8, start="dot", dash=True)\nline((0, 300), (200, 300), route="straight")';
      const raw = D.parseRaw(code);
      const back = D.serialize(raw.model);
      out.roundTripSame = D.renderSvg(back, { id: "x" }).svg === D.renderSvg(code, { id: "x" }).svg && back.includes('fill="teal"');
      // 線は図形の名前でつなぎ、図形を動かすと追従する。手で動かした分(shift)は、自動の経路からのずれとして残る(P27)。
      const mid = (text) => {
        const { lines } = D.layoutLines(D.parse(text).model);
        const pts = lines[0].points;
        return pts.slice(1, -1).map((p) => p.x).filter((x, i, all) => all.indexOf(x) === i);
      };
      const auto = mid(base + 'arrow("a", "b")');
      const shifted = mid(base + 'arrow("a", "b", shift=[30])');
      const movedAuto = mid(base.replace("x=400, y=100", "x=600, y=100") + 'arrow("a", "b")');
      const movedShifted = mid(base.replace("x=400, y=100", "x=600, y=100") + 'arrow("a", "b", shift=[30])');
      out.shiftFollows = shifted[0] - auto[0] === 30 && movedShifted[0] - movedAuto[0] === 30 && movedAuto[0] !== auto[0];
      out._shift = { auto, shifted, movedAuto, movedShifted };
      // 既定は重なってよい。split で同じ辺に入る線を振り分け、bundle で1本にまとめる。
      const three = 'box("a", x=0, y=0)\nbox("b", x=0, y=200)\nbox("c", x=400, y=100)\n';
      const ends = (text) => D.layoutLines(D.parse(text).model).lines.map((l) => l.points[l.points.length - 1].y);
      const overlap = ends(three + 'arrow("a", "c")\narrow("b", "c")');
      const split = ends(three + 'arrow("a", "c", split=True)\narrow("b", "c", split=True)');
      const bundled = D.layoutLines(D.parse(three + 'arrow("a", "c", bundle="g")\narrow("b", "c", bundle="g")').model).lines.map((l) => l.points.slice(-2).map((p) => p.x + "," + p.y).join(" "));
      out.overlapByDefault = overlap[0] === overlap[1];
      out.splitSpreads = split[0] !== split[1];
      out.bundleJoins = bundled[0] === bundled[1];
      out._lines = { overlap, split, bundled };
      // 交差を飛び越える(弧)。
      const cross = 'canvas(jump="arc")\nline((0, 50), (200, 50), route="straight")\nline((100, 0), (100, 100), route="straight")';
      out.jumpArc = / A5 5 0 0 1 /.test(D.renderSvg(cross).svg);
      // 図全体の指定が無くても、線ごとの jump は効く(部品一覧の図で、線だけに付けた jump が無視されていた)。
      const perLine = 'line((0, 50), (200, 50))\nline((100, 0), (100, 100), jump="arc")';
      out.jumpPerLine = / A5 5 0 0 1 /.test(D.renderSvg(perLine).svg);
      // 図形の中の文字(ユーザー指示 2026-12-02): はみ出さないのが既定で、形に合わせて折り返し、入らなければ字を小さくする。
      const textOf = (svg, id) => {
        const g = new DOMParser().parseFromString(svg, "image/svg+xml").querySelector('[data-diagram-id="' + id + '"] text');
        return { size: Number(g.getAttribute("font-size")), lines: [...g.querySelectorAll("tspan")].map((t) => ({ t: t.textContent, x: Number(t.getAttribute("x")), y: Number(t.getAttribute("y")) })) };
      };
      const long = "長い文字を入れると図形の形に合わせて折り返し入らなければ字が小さくなります";
      const fitted = textOf(D.renderSvg('box("a", "' + long + '", x=0, y=0, w=120, h=60)').svg, "a");
      out.textShrinksToFit = fitted.size < 14 && fitted.lines.length >= 2 && fitted.lines.map((l) => l.t).join("") === long;
      const loose = textOf(D.renderSvg('box("a", "' + long + '", x=0, y=0, w=120, h=60, overflow=True)').svg, "a");
      out.textOverflowKeepsSize = loose.size === 14 && loose.lines.length === 1;
      out.shortTextKeepsSize = textOf(D.renderSvg('box("a", "開始", x=0, y=0, w=120, h=50, shape="terminator")').svg, "a").size === 14;
      // 三角は下ほど広いので、下の行ほど字が多い(ただの四角の枠で詰めると、上がきっちり・下がすかすかになる)。
      const tri = textOf(D.renderSvg('box("a", "' + long + '", x=0, y=0, w=160, h=140, shape="triangle")').svg, "a");
      const counts = tri.lines.map((l) => [...l.t].length);
      out.triangleLinesWiden = counts.length >= 3 && counts[counts.length - 2] > counts[0];
      // 線のつく点は外形の上(三角の左の辺の真ん中は、箱の左の線ではなく斜めの辺の上)。
      const triBox = D.resolvedBox({ shape: "triangle", x: 0, y: 0, w: 100, h: 100 }, {});
      out.sidePointOnOutline = Math.abs(D.sidePoint(triBox, "left").x - 25) < 0.5;
      // フローチャートの図形と台形がそろっていて、どれも描ける。
      const flow = ["trapezoid", "terminator", "predefined", "document", "documents", "manual-input", "manual-op", "off-page", "loop-start", "loop-end", "delay", "display", "stored-data", "internal-storage", "merge", "card"];
      const allShapes = D.renderSvg(D.SHAPES.map((shape, i) => 'box("s' + i + '", "' + shape + '", x=' + i * 130 + ', y=0, shape="' + shape + '")').join("\n"));
      out.flowchartShapesDraw = flow.every((shape) => D.SHAPES.includes(shape)) && allShapes.problems.length === 0
        && D.SHAPES.every((shape, i) => shape === "text" || /<(path|rect|ellipse|circle)/.test(allShapes.svg.split('data-diagram-id="s' + i + '"')[1].split("</g>")[0]));
      out.overflowRoundTrips = D.serialize(D.parseRaw('box("a", "x", overflow=True)').model).includes("overflow=True");
      // 線の端の形・角の丸め・曲線。
      const look = D.renderSvg(base + 'arrow("a", "b", route="ortho", round=10, start="diamond-open", end="triangle")\narrow("a", "b", route="curve")').svg;
      out.markersAndRounds = /<marker id="dgm-[^"]*-diamond-open-/.test(look) && /<marker id="dgm-[^"]*-triangle-/.test(look) && / Q/.test(look) && / C/.test(look);
      // カギ線は、つないだ図形の中を通らない。上の辺から出て、右下の図形の左へ入る線が、出た図形を縦に貫いていた(ユーザー指摘 2026-12-09)。
      const inside = (p, b) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
      const through = (pts, b) => pts.some((p, i) => i > 0 && [0.25, 0.5, 0.75].some((t) => inside({ x: pts[i - 1].x + (p.x - pts[i - 1].x) * t, y: pts[i - 1].y + (p.y - pts[i - 1].y) * t }, b)));
      const detour = D.parse('box("a", "A", x=80, y=-130, w=120, h=50)\nbox("b", "B", x=300, y=-60, w=120, h=50)\narrow("a.top", "b")\narrow("a.left", "b.right")\narrow("b.bottom", "a.bottom")').model;
      const boxesOf = Object.fromEntries(detour.items.filter((item) => item.kind === "box").map((item) => [item.id, D.resolvedBox(item, {})]));
      const detourLines = D.layoutLines(detour).lines;
      out._detour = detourLines.map((l) => l.points.map((p) => Math.round(p.x) + "," + Math.round(p.y)).join(" "));
      out.orthoAvoidsOwnBoxes = detourLines.every((l) => !through(l.points, boxesOf.a) && !through(l.points, boxesOf.b))
        && detourLines[0].points[1].y < -130 && detourLines[0].points[detourLines[0].points.length - 1].x === 300;
      return out;
    });
    evidence.pure = { shift: pure._shift, lines: pure._lines, detour: pure._detour };
    Object.assign(result, Object.fromEntries(Object.entries(pure).filter(([k]) => !k.startsWith("_")).map(([k, v]) => ["diagram" + k[0].toUpperCase() + k.slice(1), v])));

    // ブロックを入れると見本の図が描かれ、題名の番号は図の数え方になる。
    await insertBlock(page, "作図");
    await page.waitForSelector("#blocks .block.type-diagram .doc-diagram-canvas svg", { timeout: 5000 });
    result.diagramInsertDrawsSample = await page.evaluate(() => {
      const row = document.querySelector("#blocks .block.type-diagram");
      return row.querySelectorAll(".doc-diagram-canvas svg [data-diagram-id]").length === 3 && /作図 · 5 行/.test(row.querySelector(".diagram-source-status").textContent);
    });

    // コード欄を書き換えると、その場で描き直す。誤りは帯に出る。
    await page.evaluate(() => {
      const row = document.querySelector("#blocks .block.type-diagram");
      row.querySelector(".doc-chart-source > summary").click();
    });
    const pre = page.locator("#blocks .block.type-diagram .doc-chart-source > pre");
    await pre.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type('\nbox("z", "追加", x=0, y=200)\nnope(');
    await page.waitForTimeout(200);
    result.diagramCodeEditRedraws = await page.evaluate(() => {
      const row = document.querySelector("#blocks .block.type-diagram");
      return Boolean(row.querySelector('.doc-diagram-canvas [data-diagram-id="z"]')) && /エラー 1/.test(row.querySelector(".diagram-source-status").textContent)
        && row.classList.contains("has-error");
    });
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");

    // ダブルクリックで画面いっぱいの編集画面。文書は触れなくなる。
    const openEditor = async () => {
      await page.locator("#blocks .block.type-diagram .doc-diagram-canvas").dblclick();
      await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
    };
    await page.keyboard.press("Escape");
    await openEditor();
    result.diagramEditorOpens = await page.evaluate(() => document.querySelector(".app").inert && document.querySelectorAll(".dge .dge-tool svg").length >= 12);

    // 道具の四角でキャンバスを押すと図形が置かれ、格子にそろう。Alt を押しながら動かすと、格子に吸い付かない。
    const canvasBox = await page.locator(".dge .dge-canvas").boundingBox();
    await page.evaluate((s) => document.querySelector(s).click(), '.dge .dge-tool[data-tool="rect"]');
    await page.mouse.click(canvasBox.x + canvasBox.width - 120, canvasBox.y + canvasBox.height - 80);
    const placed = await page.evaluate(() => {
      const ids = [...document.querySelectorAll(".dge .dge-svg [data-diagram-id]")].map((g) => g.getAttribute("data-diagram-id"));
      return ids[ids.length - 1];
    });
    const placedRect = await page.locator(`.dge .dge-svg [data-diagram-id="${placed}"] rect`).boundingBox();
    const dragBy = async (dx, dy, alt) => {
      const sx = placedRect.x + placedRect.width / 2, sy = placedRect.y + placedRect.height / 2;
      if (alt) await page.keyboard.down("Alt");
      await page.mouse.move(sx, sy);
      await page.mouse.down();
      await page.mouse.move(sx + dx / 2, sy + dy / 2, { steps: 3 });
      await page.mouse.move(sx + dx, sy + dy, { steps: 3 });
      await page.mouse.up();
      if (alt) await page.keyboard.up("Alt");
    };
    const codeOf = () => page.evaluate(() => {
      const button = [...document.querySelectorAll(".dge .dge-button")].find((b) => b.textContent.includes("コード"));
      button.click();
      const value = document.querySelector(".dge .dge-code").value;
      button.click();
      return value;
    });
    const xyOf = (code, id) => {
      const m = new RegExp('box\\("' + id + '"[^\\n]*?x=(-?[\\d.]+), y=(-?[\\d.]+)').exec(code);
      return m ? [Number(m[1]), Number(m[2])] : null;
    };
    await dragBy(37, 23, false);
    const snapped = xyOf(await codeOf(), placed);
    await dragBy(7, 3, true);
    const free = xyOf(await codeOf(), placed);
    evidence.snap = { placed, snapped, free };
    result.diagramGridSnap = Boolean(snapped) && snapped[0] % 10 === 0 && snapped[1] % 10 === 0;
    result.diagramAltFreesSnap = Boolean(free) && (free[0] % 10 !== 0 || free[1] % 10 !== 0);

    // 編集画面の Ctrl+Z は、編集画面の中の1手を戻す(文書の戻すには行かない)。
    const beforeUndo = await codeOf();
    await page.keyboard.press("Control+z");
    const afterUndo = await codeOf();
    result.diagramEditorUndo = xyOf(afterUndo, placed)?.join() === snapped.join() && beforeUndo !== afterUndo;

    // つなぐ点から別の図形へドラッグすると、名前でつないだ矢印ができる。
    await page.mouse.click(placedRect.x + placedRect.width / 2, placedRect.y + placedRect.height / 2);
    const port = await page.locator(`.dge .dge-port[data-port="${placed}.top"]`).boundingBox();
    const target = await page.locator('.dge .dge-svg [data-diagram-id="c"] ellipse').boundingBox();
    await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 });
    await page.mouse.up();
    const connected = await codeOf();
    result.diagramPortDragConnects = connected.includes('arrow("' + placed + '.top", "c")');
    evidence.connected = connected;

    // 図形をダブルクリックすると、その図形の文字を直せる(PowerPoint と同じ。ユーザー指示 2026-12-09)。
    // 押すたびに絵を描き直して押した要素が消えるので、ブラウザがダブルクリックを知らせず、文字の欄が開かなかった。
    const shape = await page.locator('.dge .dge-svg [data-diagram-id="c"] ellipse').boundingBox();
    await page.mouse.dblclick(shape.x + shape.width / 2, shape.y + shape.height / 2);
    const editing = await page.evaluate(() => Boolean(document.querySelector(".dge .dge-text-edit, .dge .dge-text-edit-shape")));
    // 図形の中の文字は、図形の形のまま直す(四角い欄で図形を隠さない。ユーザー指示 2026-12-11)。図形の文字は隠し、欄は形に沿って折り返す。
    const inShape = await page.evaluate(() => {
      const wrap = document.querySelector(".dge .dge-text-shape");
      const side = wrap?.querySelector(".dge-text-side.is-left");
      return { wrap: Boolean(wrap), shape: /polygon/.test(side?.style.shapeOutside || ""), hidden: document.querySelector('.dge .dge-svg [data-diagram-id="c"] > text')?.getAttribute("visibility") === "hidden" || !document.querySelector('.dge .dge-svg [data-diagram-id="c"] > text'), transparent: wrap ? getComputedStyle(wrap).backgroundColor : "" };
    });
    evidence.inShape = inShape;
    result.diagramTextEditKeepsShape = inShape.wrap && inShape.shape && inShape.hidden && /rgba\(0, 0, 0, 0\)|transparent/.test(inShape.transparent);
    if (editing) {
      await page.keyboard.type("名前");
      await page.keyboard.press("Control+Enter");
    }
    // Ctrl+Enter で確定する(編集画面がキーを窓の段階で止めていて、欄の Ctrl+Enter が効いていなかった)。
    result.diagramDoubleClickEditsText = editing && /box\("c", "名前"/.test(await codeOf());
    await page.keyboard.press("Control+z");

    // 閉じると、コードがブロックに書き戻され、文書の戻すで1手として戻せる。
    await page.keyboard.press("Escape");
    await page.locator(".dge-close").click();
    await page.waitForFunction(() => !document.querySelector(".dge"), null, { timeout: 3000 });
    const written = await page.evaluate(() => ({
      text: document.querySelector("#blocks .block.type-diagram .doc-chart-source > pre").textContent,
      inert: document.querySelector(".app").inert,
    }));
    result.diagramEditorWritesBack = written.text.includes('arrow("' + placed + '.top", "c")') && !written.inert;
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(100);
    result.diagramDocumentUndoReverts = await page.evaluate(() => !document.querySelector("#blocks .block.type-diagram .doc-chart-source > pre").textContent.includes(".top"));
    await page.keyboard.press("Control+y");
    await page.waitForTimeout(100);

    // 保存HTMLには描いた SVG が入り、スクリプトなしで見える。開き直しても同じ図。
    const download = page.waitForEvent("download");
    await page.keyboard.press("Control+s");
    const saved = await readFile(await (await download).path(), "utf8");
    const file = join(OUT, "diagram-saved.html");
    await writeFile(file, saved);
    const viewer = await context.newPage();
    await viewer.goto(pathToFileURL(file).href);
    result.diagramSavedHtmlShowsSvg = await viewer.evaluate(() => document.querySelectorAll(".doc-diagram-canvas svg [data-diagram-id]").length >= 4
      && !document.querySelector(".doc-diagram-canvas script"));
    await viewer.close();

    result.diagramNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.diagramCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.diagramEvidence = JSON.stringify(evidence).slice(0, 4000);
    await page.close();
  }
  return result;
}
