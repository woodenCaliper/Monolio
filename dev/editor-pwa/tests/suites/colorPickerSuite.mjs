// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { PORT, insertBlock } from "../lib.mjs";

// ---- 色の選び方(2026-10-30。JIRA の色の選び方の表現を取り込んだ。ユーザー指示) ----
// 要は「1つのボタンで2つ(文字の色・背景の色)を選ぶ画面を開き、どちらがどちらか迷わない見た目」(ユーザー指示)。
export default async function colorPickerSuite({ context }) {
  const fresh = await context.newPage();
  await fresh.setViewportSize({ width: 1280, height: 800 });
  const result = {};
  const backgroundSpans = () => fresh.evaluate(() => [...document.querySelectorAll('#blocks .block-content[data-id] [style*="background"]')]
    .filter((node) => node.closest(".block.type-paragraph")).map((node) => node.textContent));
  const selectText = (target) => fresh.evaluate((word) => {
    const editable = [...document.querySelectorAll("#blocks .block.type-paragraph .block-content")].find((node) => node.textContent.includes("AAA"));
    const text = editable.textContent;
    const start = word ? text.indexOf(word) : 0;
    const end = word ? start + word.length : text.length;
    const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
    let offset = 0;
    let startPoint = null;
    let endPoint = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.nodeValue.length;
      if (!startPoint && start <= offset + length) startPoint = [node, start - offset];
      if (!endPoint && end <= offset + length) endPoint = [node, end - offset];
      offset += length;
    }
    editable.focus();
    const range = document.createRange();
    range.setStart(...startPoint);
    range.setEnd(...endPoint);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }, target);
  const pick = async (kind, index) => {
    await fresh.locator(kind === "text" ? "#format-color-trigger" : "#format-color-trigger").click();
    await fresh.waitForTimeout(150);
    await fresh.locator((kind === "text" ? "#format-color-options" : "#format-background-options") + " .color-swatch").nth(index).click();
    await fresh.waitForTimeout(200);
  };
  try {
    await fresh.goto("http://127.0.0.1:" + PORT + "/");
    await fresh.waitForSelector("#blocks .block-content");
    await insertBlock(fresh);
    await fresh.keyboard.type("AAA BBB CCC");
    await fresh.waitForTimeout(150);

    await selectText(null);
    await fresh.locator("#format-color-trigger").click();
    await fresh.waitForTimeout(150);
    const look = await fresh.evaluate(() => {
      const menu = document.querySelector("#format-color-menu");
      const textItems = [...menu.querySelectorAll("#format-color-options .color-swatch")];
      const swatches = [...menu.querySelectorAll("#format-background-options .color-swatch")];
      const clear = menu.querySelector("#format-background-clear");
      return { buttons: document.querySelectorAll(".color-tool").length, open: !menu.hidden,
        titles: [...menu.querySelectorAll(".color-popover-title")].map((node) => node.textContent),
        textCount: menu.querySelectorAll("#format-color-options .color-swatch").length,
        textRows: new Set(textItems.map((item) => Math.round(item.getBoundingClientRect().top))).size,
        textSamples: [...menu.querySelectorAll("#format-color-options .color-swatch")].filter((item) => item.querySelector(".color-sample")?.textContent === "A"
          && getComputedStyle(item.querySelector(".color-sample")).color === getComputedStyle(item.querySelector(".color-bar")).backgroundColor
          && getComputedStyle(item).backgroundColor === "rgb(255, 255, 255)").length,
        samples: swatches.filter((item) => item.querySelector(".color-sample")?.textContent === "A").length,
        swatches: swatches.length, clear: clear?.textContent.trim(), clearInside: clear && clear.getBoundingClientRect().right <= menu.getBoundingClientRect().right,
        oldParts: Boolean(document.querySelector("#format-background-trigger, #format-background-menu")) };
    });
    await fresh.keyboard.press("Escape");
    result.colorPickerOneButtonOnePanel = look.buttons === 1 && look.open && !look.oldParts && look.titles.join("|") === "文字の色|背景の色";
    result.colorPickerHasTitlesAndOneRow = look.textCount === 11 && look.textRows === 1 && look.textSamples === 11;
    result.colorPickerBackgroundShowsSample = look.swatches === 11 && look.samples === 11 && look.clear === "背景の色を消す" && look.clearInside;
    result.colorPickerLookEvidence = look;

    await selectText(null);
    await pick("text", 1);
    await selectText(null);
    await pick("background", 8);
    await selectText("AAA");
    await fresh.locator("#format-color-trigger").click();
    await fresh.waitForTimeout(150);
    const checked = await fresh.evaluate(() => {
      const on = [...document.querySelectorAll("#format-background-options .color-swatch")].filter((item) => item.getAttribute("aria-checked") === "true");
      return on.map((item) => ({ index: [...item.parentElement.children].indexOf(item), mark: getComputedStyle(item, "::after").content !== "none",
        sampleHidden: getComputedStyle(item.querySelector(".color-sample")).display === "none" }));
    });
    await fresh.keyboard.press("Escape");
    result.colorPickerChecksCurrentColor = checked.length === 1 && checked[0].index === 8 && checked[0].mark && checked[0].sampleHidden;
    result.colorPickerCheckEvidence = checked;
    const button = await fresh.evaluate(() => ({
      glyph: getComputedStyle(document.querySelector("#format-color-trigger #format-background-indicator")).backgroundColor,
      line: getComputedStyle(document.querySelector("#format-color-trigger #format-color-indicator")).backgroundColor,
      label: document.querySelector("#format-color-trigger").getAttribute("aria-label") }));
    result.colorPickerButtonShowsBothColors = button.glyph === "rgb(255, 241, 168)" && button.line !== "rgba(0, 0, 0, 0)"
      && /Text color: .+ \/ Background color: Yellow/.test(button.label);
    result.colorPickerButtonEvidence = button;

    const before = await backgroundSpans();
    await selectText("BBB");
    await fresh.locator("#format-color-trigger").click();
    await fresh.waitForTimeout(150);
    await fresh.locator("#format-background-clear").click();
    await fresh.waitForTimeout(250);
    const afterPart = await fresh.evaluate(() => {
      const editable = [...document.querySelectorAll("#blocks .block.type-paragraph .block-content")].find((node) => node.textContent.includes("AAA"));
      const backgroundOf = (word) => {
        const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.nodeValue.includes(word)) continue;
          for (let element = node.parentElement; element && element !== editable; element = element.parentElement) {
            if (element.style.backgroundColor) return element.style.backgroundColor;
          }
          return "";
        }
        return null;
      };
      return { aaa: backgroundOf("AAA"), bbb: backgroundOf("BBB"), ccc: backgroundOf("CCC"), html: editable.innerHTML,
        colored: Boolean(editable.querySelector('[style*="color"]:not([style*="background"]), [style*=" color"]')) };
    });
    result.colorPickerClearsSelectedBackgroundOnly = Boolean(afterPart.aaa) && afterPart.bbb === "" && Boolean(afterPart.ccc)
      && !/transparent/.test(afterPart.html) && afterPart.colored && before.length > 0;
    result.colorPickerClearEvidence = { before, afterPart };

    // 色が混ざった範囲を選ぶと、その色にはチェックを付けず、ボタンも色なしで見せる(名前は Mixed)。混ざっていない方は今までどおり
    // (いまは文字の色はすべて同じ、背景の色は AAA・CCC が黄で BBB はなし。以前は選び始めた側の色1つに決め打ちで出していた)
    await selectText(null);
    await fresh.locator("#format-color-trigger").click();
    await fresh.waitForTimeout(150);
    const mixed = await fresh.evaluate(() => ({
      label: document.querySelector("#format-color-trigger").getAttribute("aria-label"),
      textChecked: document.querySelectorAll("#format-color-options [aria-checked='true']").length,
      backgroundChecked: document.querySelectorAll("#format-background-options [aria-checked='true']").length,
      glyph: getComputedStyle(document.querySelector("#format-background-indicator")).backgroundColor,
      glyphMixed: document.querySelector("#format-background-indicator").classList.contains("is-mixed"),
      glyphImage: getComputedStyle(document.querySelector("#format-background-indicator")).backgroundImage,
      lineMixed: document.querySelector("#format-color-indicator").classList.contains("is-mixed") }));
    await fresh.keyboard.press("Escape");
    result.colorPickerShowsMixedSelection = /Text color: (?!Mixed)\S+ \/ Background color: Mixed/.test(mixed.label)
      && mixed.textChecked === 1 && mixed.backgroundChecked === 0 && mixed.glyph === "rgba(0, 0, 0, 0)";
    result.colorPickerMixedEvidence = mixed;
    result.colorPickerMixedShowsStripes = mixed.glyphMixed && mixed.glyphImage.includes("gradient") && !mixed.lineMixed;

    await selectText("AAA");
    await fresh.locator("#format-bold").click();
    await fresh.waitForTimeout(150);
    await selectText(null);
    await fresh.waitForTimeout(200);
    const formatMixed = await fresh.evaluate(() => Object.fromEntries(["bold", "italic"].map((name) => {
      const button = document.querySelector("#format-" + name);
      return [name, { mixed: button.classList.contains("mixed"), active: button.classList.contains("active"), image: getComputedStyle(button).backgroundImage }];
    })));
    await selectText("AAA");
    await fresh.waitForTimeout(200);
    const formatAll = await fresh.evaluate(() => ({ mixed: document.querySelector("#format-bold").classList.contains("mixed"), active: document.querySelector("#format-bold").classList.contains("active") }));
    result.formatButtonsShowMixedSelection = formatMixed.bold.mixed && !formatMixed.bold.active && formatMixed.bold.image.includes("gradient")
      && !formatMixed.italic.mixed && !formatMixed.italic.active && !formatAll.mixed && formatAll.active;
    result.formatButtonsMixedEvidence = { formatMixed, formatAll };

    await insertBlock(fresh, "table");
    await fresh.waitForTimeout(300);
    const cell = fresh.locator('#blocks .editor-table [data-row="0"][data-cell="0"]');
    await cell.click();
    await fresh.keyboard.type("cell");
    await pick("background", 3);
    await pick("text", 2);
    const cellBefore = await cell.evaluate((td) => ({ background: td.style.backgroundColor, color: td.style.color }));
    await fresh.locator("#format-color-trigger").click();
    await fresh.waitForTimeout(150);
    await fresh.locator("#format-background-clear").click();
    await fresh.waitForTimeout(250);
    const cellAfter = await cell.evaluate((td) => ({ background: td.style.backgroundColor, color: td.style.color }));
    result.colorPickerClearsCellBackground = Boolean(cellBefore.background) && !cellAfter.background && Boolean(cellAfter.color);
    result.colorPickerCellEvidence = { cellBefore, cellAfter };
  } finally {
    await fresh.close();
  }
  return result;
}
