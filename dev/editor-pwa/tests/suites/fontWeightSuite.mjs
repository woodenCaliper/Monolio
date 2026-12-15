// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, PORT } from "../lib.mjs";

// ---- 文字の太さ(W1〜W9) ----
// 2026-12-13 ユーザー指示「font-weight を変えられる機能がほしい」「W1、W2 という呼び方で」。選んだ字だけに効く。太字ボタン = W7。保存形式 2.8 の weight。
export default async function fontWeightSuite({ context }) {
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  const result = {};
  const evidence = {};
  result.fontWeightEvidence = evidence;
  let saved = 0;
  const open = async (title, inner) => {
    const html = await page.evaluate(({ title, inner }) => window.SingleHtmlFormat.buildPortableHtml({ title, fonts: [], attachments: [],
      pages: [{ id: "P-" + title, title, blocks: [{ id: "b1", type: "paragraph", text: inner.replace(/<[^>]+>/g, ""), html: inner }] }] }), { title, inner });
    await page.setInputFiles("#open-input", { name: title + ".html", mimeType: "text/html", buffer: Buffer.from(html, "utf8") });
    await page.waitForFunction((title) => document.querySelector("#doc-title")?.textContent === title, title);
    await page.waitForTimeout(300);
  };
  const save = async () => {
    await page.evaluate(() => document.activeElement?.blur?.());
    const download = page.waitForEvent("download");
    await page.keyboard.press("Control+s");
    const path = join(DOWNLOADS, "font-weight-" + (saved += 1) + ".html");
    await (await download).saveAs(path);
    return readFile(path, "utf8");
  };
  // 段落の中の needle を選ぶ(書式で字のノードが分かれていても、文字の位置で選ぶ)
  const select = (needle) => page.evaluate((needle) => {
    const editable = document.querySelector('#blocks .block-content[data-id="b1"]');
    const full = editable.textContent;
    const from = full.indexOf(needle);
    const to = from + needle.length;
    const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
    let offset = 0;
    let start = null;
    let end = null;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!start && from <= offset + node.length) start = [node, from - offset];
      if (!end && to <= offset + node.length) end = [node, to - offset];
      offset += node.length;
    }
    editable.focus();
    const range = document.createRange();
    range.setStart(...start);
    range.setEnd(...end);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  }, needle);
  const weightOf = (needle) => page.evaluate((needle) => {
    const editable = document.querySelector('#blocks .block-content[data-id="b1"]');
    const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (walker.currentNode.nodeValue.includes(needle)) return Number(getComputedStyle(walker.currentNode.parentElement).fontWeight);
    return null;
  }, needle);
  const pickWeight = async (weight) => {
    await page.locator("#format-weight").click();
    await page.locator(`#format-weight-menu .weight-option[data-weight="${weight}"]`).click();
    await page.waitForTimeout(150);
  };
  const textOf = () => page.evaluate(() => window.__docEditorPages.manifestCopy().pages[0].blocks[0].text);
  try {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");

    // ---- 1) 一覧は W1〜W9。選んだ字だけがその太さになり、保存形式の weight に入る ----
    await open("Weight", "alpha bravo charlie");
    await select("bravo");
    await page.locator("#format-weight").click();
    evidence.options = await page.locator("#format-weight-menu .weight-option").allTextContents();
    result.weightMenuListsW1ToW9 = evidence.options.length === 9 && evidence.options[0].startsWith("W1") && evidence.options[8].startsWith("W9");
    await page.locator('#format-weight-menu .weight-option[data-weight="300"]').click();
    await page.waitForTimeout(150);
    evidence.afterW3 = { bravo: await weightOf("bravo"), alpha: await weightOf("alpha"), label: await page.locator("#format-weight .weight-value").textContent(), text: await textOf() };
    result.weightAppliesToSelectionOnly = evidence.afterW3.bravo === 300 && evidence.afterW3.alpha === 400 && evidence.afterW3.label === "W3";
    result.weightSavedAsFormatMark = JSON.stringify(evidence.afterW3.text).includes('"weight":300');

    // ---- 2) 保存して開き直しても同じ太さ。保存 HTML の本文の書体は、その太さまで入る ----
    const html = await save();
    evidence.faceWeights = [...html.matchAll(/font-family:"Noto Sans JP"[^}]*font-weight:(\d+) (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    result.savedSubsetCoversWeight = evidence.faceWeights.some(([low]) => low <= 300);
    await page.setInputFiles("#open-input", { name: "reopen.html", mimeType: "text/html", buffer: Buffer.from(html, "utf8") });
    await page.waitForTimeout(600);
    result.weightSurvivesReopen = (await weightOf("bravo")) === 300 && (await weightOf("alpha")) === 400;

    // ---- 3) 太字の字に W4 を選ぶと W4(内側の太さが勝つ)。保存形式には太字と太さを重ねない ----
    await open("Bold", "plain <b>heavy</b> tail");
    await select("heavy");
    await pickWeight(400);
    evidence.boldToW4 = { weight: await weightOf("heavy"), text: await textOf() };
    result.weightOverridesBold = evidence.boldToW4.weight === 400
      && JSON.stringify(evidence.boldToW4.text).includes('"weight":400') && !JSON.stringify(evidence.boldToW4.text).includes('"bold"');

    // ---- 4) 太さを付けた字に太字ボタン → W7、もう一度 → W4 ----
    await open("Toggle", 'one <span style="font-weight: 300">light</span> two');
    await select("light");
    await page.locator("#format-bold").click();
    await page.waitForTimeout(150);
    const boldOn = await weightOf("light");
    await select("light");
    await page.locator("#format-bold").click();
    await page.waitForTimeout(150);
    const boldOff = await weightOf("light");
    evidence.boldToggle = { boldOn, boldOff };
    result.boldButtonOnWeightIsW7 = boldOn === 700 && boldOff === 400;

    // ---- 5) 手で書いた保存形式の weight は 100 刻みに丸め、太字と重ねない ----
    evidence.normalized = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const read = fmt.readPortableHtml(fmt.buildPortableHtml({ title: "N", fonts: [], attachments: [], pages: [{ id: "N", title: "N", blocks: [{ id: "n1", type: "paragraph", text: "x" }] }] }));
      read.manifest.pages[0].blocks[0].text = [{ text: "a", weight: 250 }, { text: "b", weight: 950 }, { text: "c", weight: 500, bold: true }];
      return fmt.flatDocumentOf(fmt.documentOf(read.manifest, read.attachmentStore, read.parsed)).pages[0].blocks[0].html;
    });
    result.weightMarkNormalized = /font-weight: 300/.test(evidence.normalized) && /font-weight: 900/.test(evidence.normalized)
      && !/font-weight: 500/.test(evidence.normalized) && /<b>c<\/b>/.test(evidence.normalized);
  } finally {
    await page.close();
  }
  return result;
}
