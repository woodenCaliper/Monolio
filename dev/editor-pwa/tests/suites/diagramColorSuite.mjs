// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { insertBlock, PORT, seedStarterBlocks } from "../lib.mjs";

// ---- 作図の色(Issue #368) ----
// ユーザー指示(2026-12-09)「右の設定に全色を常に出しておくのは、場所の無駄」。
// ユーザー指示(2026-12-10)「本文と図形とで、色の選び方の仕組みを分ける理由がない。同じにしてほしい」「本文の色をマスターにして、作図の色を合わせてほしい。青緑だけは作図の色を本文に足す」。
export default async function diagramColorSuite({ context }) {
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

    // 作図の色の名前と値は、本文の色の一覧と同じ。塗りは背景の色、線と文字は文字の色。前の作図だけの名前も描ける。
    const pure = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const D = window.DocumentDiagram;
      const same = fmt.COLOR_PALETTE.every((c) => D.PALETTE[c.name]?.fill === c.background && D.PALETTE[c.name]?.stroke === c.text && D.PALETTE[c.name]?.text === c.text);
      const svg = (code) => D.renderSvg(code, { id: "t" }).svg;
      return {
        same, names: Object.keys(D.PALETTE).join(","), teal: fmt.COLOR_PALETTE.find((c) => c.name === "teal"),
        oldAmber: svg('box("a", "A", fill="amber")').includes(fmt.COLOR_PALETTE.find((c) => c.name === "yellow").background),
        oldCoral: svg('box("a", "A", stroke="coral")').includes(fmt.COLOR_PALETTE.find((c) => c.name === "orange").text),
      };
    });
    evidence.pure = pure;
    result.diagramColorsFromDocumentPalette = pure.same && pure.names === "gray,brown,orange,yellow,green,teal,blue,purple,pink,red";
    result.diagramColorTealAddedToDocument = pure.teal?.background === "#e1f5ee" && pure.teal?.text === "#0f6e56";
    result.diagramColorOldNamesStillDraw = pure.oldAmber && pure.oldCoral;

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
    await codeButton().click();
    await page.locator(".dge .dge-code").fill('box("a", "A", x=0, y=0, w=160, h=80, fill="blue")\nbox("b", "B", x=300, y=0, w=160, h=80)\narrow("a", "b")');
    await codeButton().click();
    const r = await page.locator('.dge .dge-svg [data-diagram-id="a"] rect').first().boundingBox();
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);

    // 上の帯には、塗り・枠線・文字の色のボタンが別々にある(Google スライドと同じ。ユーザー指示 2026-12-11)。色の見本は常には出さない。
    // 押すと、本文の書式バーと同じ並びの一覧が開く。
    const part = (name) => '.dge .dge-context .color-tool[data-part="' + name + '"]';
    const closed = await page.evaluate(() => ({
      parts: [...document.querySelectorAll(".dge .dge-context .color-tool")].map((b) => b.dataset.part).join(","),
      swatchesShown: document.querySelectorAll(".dge .dge-context .color-swatch").length,
      fillBar: getComputedStyle(document.querySelector('.dge .dge-context .color-tool[data-part="fill"] .color-indicator')).backgroundColor,
    }));
    evidence.closed = closed;
    result.diagramColorSeparateButtons = closed.parts === "fill,stroke,text" && closed.swatchesShown === 0;
    result.diagramColorButtonShowsFill = closed.fillBar === "rgb(223, 238, 253)";

    await page.locator(part("fill")).click();
    const fillOpen = await page.evaluate(() => ({
      title: document.querySelector(".dge .color-popover .color-popover-title")?.textContent,
      checked: [...document.querySelectorAll('.dge .color-popover [aria-checked="true"]')].map((n) => n.dataset.color).join(","),
      teal: Boolean(document.querySelector('.dge .color-popover [data-color="teal"]')),
      order: [...document.querySelectorAll(".dge .color-popover .color-swatch[data-color]")].map((n) => n.dataset.color).filter((c) => window.SingleHtmlFormat.COLOR_PALETTE.some((p) => p.name === c)).join(","),
      docBackground: [...document.querySelectorAll("#format-background-options .color-swatch")].slice(1).map((n) => window.SingleHtmlFormat.COLOR_PALETTE.find((c) => c.background === n.dataset.color)?.name).join(","),
    }));
    await page.locator(part("text")).click();
    const textOpen = await page.evaluate(() => ({
      order: [...document.querySelectorAll(".dge .color-popover .color-swatch[data-color]")].map((n) => n.dataset.color).filter((c) => window.SingleHtmlFormat.COLOR_PALETTE.some((p) => p.name === c)).join(","),
      docText: [...document.querySelectorAll("#format-color-options .color-swatch")].slice(1).map((n) => window.SingleHtmlFormat.COLOR_PALETTE.find((c) => c.text === n.dataset.color)?.name).join(","),
    }));
    evidence.open = { fillOpen, textOpen };
    result.diagramColorOrderLikeDocument = fillOpen.order === fillOpen.docBackground && textOpen.order === textOpen.docText && fillOpen.order.startsWith("gray,red,blue");
    result.diagramColorPopoverMarksCurrent = fillOpen.title === "塗り" && fillOpen.checked === "blue" && fillOpen.teal;

    // 選ぶとコードに名前で入って閉じる。
    await page.locator(part("fill")).click();
    await page.locator('.dge .color-popover [data-color="teal"]').click();
    const afterPick = await codeOf();
    const stillOpen = await page.locator(".dge .color-popover").count();
    evidence.afterPick = afterPick;
    result.diagramColorPickWritesName = /box\("a"[^\n]*fill="teal"/.test(afterPick) && stillOpen === 0;
    // 「既定の色に戻す」で、その色(塗り)だけが外れる。
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await page.locator(part("fill")).click();
    await page.locator(".dge .color-popover .color-clear").click();
    const cleared = await codeOf();
    result.diagramColorClearRemovesColors = /box\("a", "A", x=0, y=0, w=160, h=80\)/.test(cleared);
    // 選んでいない(既定)ときも、見えている色(白)に印が付く(ユーザー指摘 2026-12-11)。
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await page.locator(part("fill")).click();
    const defaultMark = await page.evaluate(() => [...document.querySelectorAll('.dge .color-popover [aria-checked="true"]')].length);
    evidence.defaultMark = defaultMark;
    result.diagramColorDefaultIsMarked = defaultMark === 1;
    // もう一度押すと閉じ、Esc でも閉じる。
    await page.locator(part("fill")).click();
    const closedByButton = await page.locator(".dge .color-popover").count();
    await page.locator(part("fill")).click();
    await page.keyboard.press("Escape");
    const closedByEsc = await page.locator(".dge .color-popover").count();
    result.diagramColorPopoverCloses = closedByButton === 0 && closedByEsc === 0 && (await page.locator(".dge").count()) === 1;

    result.diagramColorNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.diagramColorCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.diagramColorEvidence = JSON.stringify(evidence).slice(0, 4000);
    await page.close();
  }
  return result;
}
