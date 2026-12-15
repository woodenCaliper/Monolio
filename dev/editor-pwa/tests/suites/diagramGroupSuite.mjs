// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { insertBlock, PORT, seedStarterBlocks } from "../lib.mjs";

// ---- 作図のグループ(Issue #366) ----
// ユーザー指示「作図にグループ化が必要」(2026-12-09)。入れ子を許す・グループの図形をもう一度押すと中の1つを選ぶ・まとめて拡大縮小・Ctrl+G とボタン(ユーザー決定)。
export default async function diagramGroupSuite({ context }) {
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

    // コード: 1段は名前1つ、入れ子は外側から並べた列。style には書けない(cls を付けた図形が知らないうちにまとまるため)。
    const pure = await page.evaluate(() => {
      const D = window.DocumentDiagram;
      const code = 'box("a", "A", group="g1")\nbox("b", "B", group=["g2", "g1"])\narrow("a", "b", group="g1")';
      const { model, problems } = D.parse(code);
      const styled = D.parse('style("s", fill="red", group="x")\nbox("a", cls="s")');
      return {
        roundTrip: problems.length === 0 && D.serialize(model) === code
          && JSON.stringify(model.items.map((item) => item.group)) === '[["g1"],["g2","g1"],["g1"]]',
        styleRejects: styled.problems.some((p) => /group/.test(p.message)) && !styled.model.styles.s.group && !D.serialize(styled.model).includes("group"),
        badRejected: D.parse('box("a", group=3)').problems.length === 1 && D.parse('box("a", group=[])').problems.length === 1,
      };
    });
    result.diagramGroupCodeRoundTrip = pure.roundTrip;
    result.diagramGroupNotInStyle = pure.styleRejects;
    result.diagramGroupBadValueRejected = pure.badRejected;

    await insertBlock(page, "作図");
    await page.waitForSelector("#blocks .block.type-diagram .doc-diagram-canvas svg", { timeout: 5000 });
    await page.locator("#blocks .block.type-diagram .doc-diagram-canvas").dblclick();
    await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
    // グループ化のボタンは右の欄(書式オプション)にある。
    await page.locator(".dge .dge-format-toggle").click();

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
    const boxOf = (code, id) => {
      const m = new RegExp('box\\("' + id + '"[^\\n]*?x=(-?[\\d.]+), y=(-?[\\d.]+), w=(-?[\\d.]+), h=(-?[\\d.]+)').exec(code);
      return m ? { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) } : null;
    };
    const groupOf = (code, id) => /group=(\[[^\]]*\]|"[^"]*")/.exec(code.split("\n").find((line) => line.startsWith('box("' + id + '"')) || "")?.[1] || null;
    const center = async (id) => {
      const b = await page.locator(`.dge .dge-svg [data-diagram-id="${id}"] rect`).first().boundingBox();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    // 同じ図形を続けて素早く押すとダブルクリック(文字を直す)になるので、1回ずつの押しとして間を空ける。
    let lastClick = { id: null, at: 0 };
    const click = async (id, modifiers) => {
      const wait = lastClick.id === id ? 500 - (Date.now() - lastClick.at) : 0;
      if (wait > 0) await page.waitForTimeout(wait);
      const p = await center(id);
      if (modifiers) await page.keyboard.down(modifiers);
      await page.mouse.click(p.x, p.y);
      if (modifiers) await page.keyboard.up(modifiers);
      lastClick = { id, at: Date.now() };
    };
    const drag = async (from, dx, dy) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 });
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
      await page.mouse.up();
    };
    const paneTitle = () => page.evaluate(() => [...document.querySelectorAll(".dge .dge-pane-title")].map((t) => t.textContent).join("|"));
    const clickEmpty = async () => {
      const canvas = await page.locator(".dge .dge-canvas").boundingBox();
      await page.mouse.click(canvas.x + 10, canvas.y + 10);
    };

    await setCode('box("a", "A", x=0, y=0, w=120, h=50)\nbox("b", "B", x=200, y=0, w=120, h=50)\nbox("c", "C", x=0, y=200, w=120, h=50)\narrow("a", "c")');

    // 選んで Ctrl+G でグループになる。
    await click("a");
    await click("b", "Shift");
    await page.keyboard.press("Control+g");
    const grouped = await codeOf();
    const g1 = groupOf(grouped, "a");
    result.diagramGroupCtrlG = Boolean(g1) && g1 === groupOf(grouped, "b") && !groupOf(grouped, "c");
    evidence.grouped = grouped;

    // グループの図形を押すと、グループ全体を選び、まとめて動く。
    await clickEmpty();
    await click("a");
    const titleWhole = await paneTitle();
    const before = await codeOf();
    await drag(await center("a"), 60, 0);
    const moved = await codeOf();
    const dxA = boxOf(moved, "a").x - boxOf(before, "a").x, dxB = boxOf(moved, "b").x - boxOf(before, "b").x;
    result.diagramGroupClickSelectsWhole = /グループ\(2 個\)/.test(titleWhole);
    result.diagramGroupMovesTogether = dxA > 0 && dxA === dxB && boxOf(moved, "c").x === boxOf(before, "c").x;
    evidence.move = { titleWhole, dxA, dxB };

    // 選んであるグループの図形をもう一度押すと、その図形だけを選ぶ。動かすとその図形だけが動く。
    await click("a");
    const titleInner = await paneTitle();
    const beforeInner = await codeOf();
    await drag(await center("a"), 0, 60);
    const movedInner = await codeOf();
    result.diagramGroupSecondClickSelectsOne = !/グループ/.test(titleInner) && /^図形$/.test(titleInner);
    result.diagramGroupInnerMovesAlone = boxOf(movedInner, "a").y > boxOf(beforeInner, "a").y && boxOf(movedInner, "b").y === boxOf(beforeInner, "b").y;
    evidence.inner = { titleInner };
    await page.keyboard.press("Control+z");

    // 入れ子: グループと別の図形をまとめると、外側の名前が前に付く。
    await clickEmpty();
    await click("a");
    await click("c", "Shift");
    await page.keyboard.press("Control+g");
    const nested = await codeOf();
    const outer = groupOf(nested, "c");
    result.diagramGroupNests = Boolean(outer) && groupOf(nested, "a") === "[" + outer + ", " + g1 + "]" && groupOf(nested, "b") === groupOf(nested, "a");
    evidence.nested = nested;

    // 外側を押すと3つとも選ぶ。もう一度押すと内側のグループ(2つ)、さらに押すと1つ。
    await clickEmpty();
    await click("a");
    const t3 = await paneTitle();
    await click("a");
    const t2 = await paneTitle();
    await click("a");
    const t1 = await paneTitle();
    result.diagramGroupNestedStepsIn = /グループ\(3 個\)/.test(t3) && /グループ\(2 個\)/.test(t2) && /^図形$/.test(t1);
    evidence.steps = { t3, t2, t1 };

    // Ctrl+Shift+G で、選んだ段のグループだけを解く。
    await clickEmpty();
    await click("a");
    await page.keyboard.press("Control+Shift+g");
    const ungrouped = await codeOf();
    result.diagramUngroupOneLevel = groupOf(ungrouped, "a") === g1 && groupOf(ungrouped, "b") === g1 && !groupOf(ungrouped, "c");

    // ボタンでもグループ化・グループ解除。1つだけを選んでいるときは「グループ化」は押せない。
    await clickEmpty();
    await click("c");
    const disabledForOne = await page.locator(".dge .dge-pane .dge-button", { hasText: "グループ化" }).isDisabled();
    await click("a", "Shift");
    await page.locator(".dge .dge-pane .dge-button", { hasText: "グループ化" }).click();
    const byButton = await codeOf();
    await page.locator(".dge .dge-pane .dge-button", { hasText: "グループ解除" }).click();
    const byButtonUndone = await codeOf();
    result.diagramGroupButtons = disabledForOne && groupOf(byButton, "c") && groupOf(byButton, "a")?.startsWith("[")
      && !groupOf(byButtonUndone, "c") && groupOf(byButtonUndone, "a") === g1;

    // グループの外枠の取っ手で、中の図形の位置と大きさを同じ比率で変える。
    await clickEmpty();
    await click("a");
    const beforeResize = await codeOf();
    const handle = await page.locator('.dge .dge-handle[data-handle="e"]').boundingBox();
    const frame = await page.locator(".dge .dge-group").boundingBox();
    await drag({ x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }, frame.width, 0);
    const resized = await codeOf();
    const a0 = boxOf(beforeResize, "a"), b0 = boxOf(beforeResize, "b"), a1 = boxOf(resized, "a"), b1 = boxOf(resized, "b");
    const ratioW = a1.w / a0.w, ratioGap = (b1.x - a1.x) / (b0.x - a0.x);
    result.diagramGroupResizeScales = ratioW > 1.5 && Math.abs(ratioW - ratioGap) < 0.1 && a1.h === a0.h && b1.w === a1.w && a1.x === a0.x;
    evidence.resize = { a0, b0, a1, b1 };
    await page.keyboard.press("Control+z");

    // 写すと、元とは別の名前のグループになる(元のグループに混ざらない)。
    await clickEmpty();
    await click("a");
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Control+v");
    const pasted = await codeOf();
    const pastedGroups = pasted.split("\n").filter((line) => line.startsWith("box(") && !/^box\("(a|b|c)"/.test(line)).map((line) => /group=("[^"]*")/.exec(line)?.[1]);
    result.diagramGroupPasteNewName = pastedGroups.length === 2 && pastedGroups[0] && pastedGroups[0] === pastedGroups[1] && pastedGroups[0] !== g1
      && groupOf(pasted, "a") === g1;
    evidence.pasted = pasted;
    await page.keyboard.press("Control+z");

    // 2つのグループの1つを消すと、残った1つはグループでなくなる。
    await clickEmpty();
    await click("a");
    await click("a");
    await page.keyboard.press("Delete");
    const afterDelete = await codeOf();
    result.diagramGroupTidyAfterDelete = !afterDelete.includes('box("a"') && !groupOf(afterDelete, "b");

    // 戻すで、グループも元に戻る。
    await page.keyboard.press("Control+z");
    result.diagramGroupUndo = groupOf(await codeOf(), "a") === g1 && groupOf(await codeOf(), "b") === g1;

    // 右クリックのメニューからも、グループ解除・グループ化(ユーザー指示 2026-12-09)。Esc でメニューだけを閉じる。
    await clickEmpty();
    const ca = await center("a");
    await page.mouse.click(ca.x, ca.y, { button: "right" });
    const menuState = await page.evaluate(() => ({
      group: document.querySelector('.dge-menu [data-key="group"]')?.disabled,
      ungroup: document.querySelector('.dge-menu [data-key="ungroup"]')?.disabled,
    }));
    await page.keyboard.press("Escape");
    const escClosesMenu = await page.evaluate(() => !document.querySelector(".dge-menu") && Boolean(document.querySelector(".dge")));
    await page.mouse.click(ca.x, ca.y, { button: "right" });
    await page.locator('.dge-menu [data-key="ungroup"]').click();
    const byMenu = await codeOf();
    await page.mouse.click(ca.x, ca.y, { button: "right" });
    await page.locator('.dge-menu [data-key="group"]').click();
    const regrouped = await codeOf();
    result.diagramGroupContextMenu = menuState.group === true && menuState.ungroup === false && escClosesMenu
      && !groupOf(byMenu, "a") && !groupOf(byMenu, "b") && Boolean(groupOf(regrouped, "a")) && groupOf(regrouped, "a") === groupOf(regrouped, "b")
      && (await page.locator(".dge-menu").count()) === 0;
    evidence.menu = { menuState, escClosesMenu };

    // 重なりの順: 右クリックのメニューの最前面・前面・背面・最背面と、PowerPoint と同じキー(ユーザー指示 2026-12-09)。
    const orderOf = async () => (await codeOf()).split("\n").filter((line) => line.startsWith("box(")).map((line) => /box\("([^"]*)"/.exec(line)[1]).join("");
    const savedCode = await codeOf();
    await setCode('box("p", "P", x=0, y=0, w=80, h=40)\nbox("q", "Q", x=100, y=0, w=80, h=40)\nbox("r", "R", x=200, y=0, w=80, h=40)\nbox("s", "S", x=300, y=0, w=80, h=40)');
    const menuPick = async (id, key) => {
      const p = await center(id);
      await page.mouse.click(p.x, p.y, { button: "right" });
      await page.locator('.dge-menu [data-key="' + key + '"]').click();
      return orderOf();
    };
    const order = {
      forward: await menuPick("q", "forward"),
      front: await menuPick("q", "front"),
      backward: await menuPick("q", "backward"),
      back: await menuPick("q", "back"),
    };
    await clickEmpty();
    await click("r");
    await page.keyboard.press("Control+BracketRight");
    order.keyForward = await orderOf();
    await page.keyboard.press("Control+Shift+BracketLeft");
    order.keyBack = await orderOf();
    evidence.order = order;
    result.diagramOrderFromMenuAndKeys = order.forward === "prqs" && order.front === "prsq" && order.backward === "prqs" && order.back === "qprs"
      && order.keyForward === "qpsr" && order.keyBack === "rqps";

    // 範囲で選ぶ向き: 左から右は全部入ったものだけ、右から左は触れたものも(グループは丸ごと)。ユーザー指示 2026-12-09。
    await setCode('box("p", "P", x=0, y=0, w=80, h=40)\nbox("q", "Q", x=200, y=0, w=80, h=40)\nbox("r", "R", x=400, y=0, w=80, h=40, group="gr")\nbox("s", "S", x=500, y=0, w=80, h=40, group="gr")');
    const screenOf = (x, y) => page.evaluate(([mx, my]) => {
      const svg = document.querySelector(".dge .dge-svg");
      const pt = svg.createSVGPoint();
      pt.x = mx;
      pt.y = my;
      const q = pt.matrixTransform(svg.getScreenCTM());
      return { x: q.x, y: q.y };
    }, [x, y]);
    const sweep = async (x0, y0, x1, y1) => {
      await clickEmpty();
      const a = await screenOf(x0, y0), b = await screenOf(x1, y1);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
      await page.mouse.move(b.x, b.y, { steps: 3 });
      const crossingLook = await page.evaluate(() => document.querySelector(".dge .dge-marquee")?.classList.contains("is-crossing") || false);
      await page.mouse.up();
      return { title: await paneTitle(), crossingLook };
    };
    const sweeps = {
      windowWhole: await sweep(-20, -20, 300, 60),
      windowPart: await sweep(100, -20, 240, 60),
      crossingPart: await sweep(240, 60, 100, -20),
      crossingGroup: await sweep(440, 60, 380, -20),
    };
    evidence.sweeps = sweeps;
    result.diagramMarqueeDirection = /図形 2 個/.test(sweeps.windowWhole.title) && !sweeps.windowWhole.crossingLook
      && sweeps.windowPart.title === "" && /^図形$/.test(sweeps.crossingPart.title) && sweeps.crossingPart.crossingLook
      && /グループ\(2 個\)/.test(sweeps.crossingGroup.title);

    await setCode(savedCode);

    // 閉じると文書のコードに書き戻され、保存形式の版は 2.2。
    await page.keyboard.press("Escape");
    await page.locator(".dge-close").click();
    await page.waitForFunction(() => !document.querySelector(".dge"), null, { timeout: 3000 });
    result.diagramGroupWritesBack = await page.evaluate(() => /group="g\d+"/.test(document.querySelector("#blocks .block.type-diagram .doc-chart-source > pre").textContent));
    result.diagramGroupFormatVersion = await page.evaluate(() => Number(window.SingleHtmlFormat.VERSION) >= 2.2);

    result.diagramGroupNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.diagramGroupCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.diagramGroupEvidence = JSON.stringify(evidence).slice(0, 4000);
    await page.close();
  }
  return result;
}
