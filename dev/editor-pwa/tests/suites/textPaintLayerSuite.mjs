// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { OUT, PORT } from "../lib.mjs";
import { openDiagramWith } from "../diagram-kit.mjs";

// ---- 文字を描く層(Issue #384。HANDOVER §4.90) ----
// WebKitGTK(Linux のデスクトップ版)は、文字が透明な層に描かれるとサブピクセルで描けず、太字のように濃く見せる。透明な層ができるのは2つの道:
// (1) sticky・fixed の部品より後(上)に描く要素が、重なりうるとして別の層へ上げられる → sticky・fixed は z-index を正にして、本文より上に描く。
// (2) 中があふれてスクロールする箱は、中身を別の層に分け、箱の背景はその層に入らない → 箱の中の文字の下に、箱の内側の不透明な背景を置く。
// (3) 位置の指定がある箱がはみ出しを切り抜くと、中の位置の指定がある本文(箇条書きなど)が別の層へ回される → 本文を包む箱では、この2つを重ねない。
// テストの Chromium では起きないので、この2つの決まりを、隠れている要素も含めて計算済みのスタイルで見る(開いていないメニューも見られる)。
function violations() {
  const name = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "")
    + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).join(".") : "");
  const opaque = (el) => {
    const parts = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    return !!parts && (parts.length < 4 || Number(parts[3]) >= 1);
  };
  const unstacked = new Set();
  const unfilled = new Map();
  const clipping = new Set();
  for (const text of document.querySelectorAll(".doc-body p, .doc-body li, #blocks .block-content")) {
    for (let up = text.parentElement; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up);
      if (style.position !== "static" && /(hidden|clip)/.test(style.overflowX + " " + style.overflowY)) clipping.add(name(up));
    }
  }
  for (const el of document.querySelectorAll("*")) {
    const style = getComputedStyle(el);
    // 見えない作業用の箱(画面の外の Mermaid の下書き・印刷の枠)は描かれないので外す。
    if ((style.position === "sticky" || style.position === "fixed") && style.visibility !== "hidden" && style.opacity !== "0" && !(Number(style.zIndex) >= 1)) unstacked.add(name(el));
    if (!/(auto|scroll)/.test(style.overflowX + " " + style.overflowY)) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.parentElement?.closest("style,script") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      let filled = false;
      for (let up = node.parentElement; up && up !== el; up = up.parentElement) {
        if (opaque(up)) { filled = true; break; }
      }
      if (!filled && !unfilled.has(name(el))) unfilled.set(name(el), (node.parentElement === el ? "(箱の直下) " : name(node.parentElement) + ": ") + node.textContent.trim().slice(0, 20));
    }
  }
  return { unstacked: [...unstacked], unfilled: [...unfilled].map(([box, text]) => box + " ← " + text), clipping: [...clipping] };
}

export default async function textPaintLayerSuite({ context }) {
  const fresh = await context.newPage();
  const result = {};
  const evidence = {};
  result.textPaintLayerEvidence = evidence;
  const states = {};
  const look = async (page, label) => {
    const found = await page.evaluate(violations);
    if (found.unstacked.length || found.unfilled.length || found.clipping.length) states[label] = found;
  };
  const clickIn = (page, selector) => page.evaluate((sel) => document.querySelector(sel)?.click(), selector);
  const buttonStarting = (page, text) => page.evaluate((prefix) => [...document.querySelectorAll("button")].find((b) => b.offsetParent && b.textContent.trim().startsWith(prefix))?.click(), text);
  // 目次があふれる(ページが多い)・グラフ・数式の誤り・高さを決めた表・広い表を入れた文書。
  const pages = [{
    id: "P0",
    title: "文字を描く層",
    blocks: [
      { id: "m", type: "math", text: "\\frac{1}{" + "x".repeat(200) },
      { id: "t1", type: "table", tableHeader: true, viewHeight: 120, rows: Array.from({ length: 20 }, (_, r) => [{ text: "行 " + r }, { text: "本文 " + r }]) },
      { id: "t2", type: "table", tableHeader: true, tableColumnWidths: Array(8).fill(180), rows: Array.from({ length: 3 }, (_, r) => Array.from({ length: 8 }, (_, c) => ({ text: r + "-" + c }))) },
      ...Array.from({ length: 40 }, (_, i) => ({ id: "l" + i, type: "page", text: "", pageId: "C" + i })),
    ],
  }, ...Array.from({ length: 40 }, (_, i) => ({ id: "C" + i, title: "子ページ " + i, blocks: [{ id: "c" + i, type: "paragraph", text: "本文" }] }))];
  try {
    await fresh.setViewportSize({ width: 1280, height: 800 });
    await fresh.goto(`http://127.0.0.1:${PORT}/`);
    await fresh.waitForSelector("#blocks .block-content");
    const manyPages = await fresh.evaluate((list) => window.SingleHtmlFormat.buildPortableHtml({ pages: list, fonts: [], attachments: [] }), pages);
    await fresh.setInputFiles("#open-input", { name: "layers.html", mimeType: "text/html", buffer: Buffer.from(manyPages, "utf8") });
    await fresh.waitForFunction(() => document.querySelectorAll("#page-tree .doc-page-tree-item").length >= 40);
    evidence.treeOverflows = await fresh.evaluate(() => { const tree = document.querySelector("#page-tree"); return tree.scrollHeight > tree.clientHeight; });
    await look(fresh, "多くのページ");
    // 機能見本(グラフ・図・提案・コメントがある)で、横の欄・メニュー・ポップアップを1つずつ開く。
    await fresh.setInputFiles("#open-input", resolve("../docs/sample/monolio-features.html"));
    await fresh.waitForFunction(() => document.querySelectorAll("#blocks .type-chart").length > 0);
    await look(fresh, "機能見本");
    const opens = [
      ["操作ガイド", () => clickIn(fresh, "#menu-guide")],
      ["文書チェック", () => clickIn(fresh, "#menu-check-document")],
      ["提案の欄", () => buttonStarting(fresh, "提案 ")],
      ["コメントの欄", () => buttonStarting(fresh, "コメント ")],
      ["書体の一覧", () => clickIn(fresh, ".font-trigger")],
      ["ライセンス", () => clickIn(fresh, "#menu-licenses")],
      ["ショートカット", () => clickIn(fresh, "#menu-shortcuts")],
      ["ページのつながり", () => clickIn(fresh, "#menu-page-graph")],
      ["コードの言語", () => fresh.evaluate(() => document.querySelector("#blocks .type-code .code-lang-button")?.click())],
      ["グラフの設定", () => fresh.evaluate(() => document.querySelector("#blocks .type-chart .doc-chart-canvas")?.dispatchEvent(new MouseEvent("click", { bubbles: true })))],
    ];
    for (const [label, open] of opens) {
      await fresh.keyboard.press("Escape");
      await open();
      await fresh.waitForTimeout(400);
      await look(fresh, label);
    }
    await fresh.keyboard.press("Escape");
    await fresh.setViewportSize({ width: 800, height: 800 });
    await fresh.waitForTimeout(200);
    await look(fresh, "狭い画面");
    // 作図の画面(上の帯・道具のメニュー・帯に入らない書式・右の設定欄・コードの誤りの欄・図形の文字を直す欄)。
    const diagram = await context.newPage();
    try {
      await diagram.setViewportSize({ width: 1280, height: 800 });
      await diagram.goto(`http://127.0.0.1:${PORT}/`);
      await diagram.waitForSelector("#blocks .block-content");
      await openDiagramWith(diagram, 'box("a", "Alpha の文字", x=0, y=0, w=160, h=80, shape="diamond")\ntext("t", "テキスト", x=0, y=140, w=160, h=80)\nbox("c", "説明", x=300, y=150, w=200, h=80, shape="callout", leader="side", boxed=True, to=(60, 30))');
      await look(diagram, "作図を開いた");
      await diagram.locator('.dge .dge-svg [data-diagram-id="a"]').click();
      await diagram.locator(".dge .dge-format-toggle").click();
      await diagram.waitForSelector(".dge .dge-pane:not([hidden])");
      await look(diagram, "作図の図形を選んだ");
      await diagram.locator(".dge .dge-tool-group").first().click();
      await diagram.waitForSelector(".dge .dge-tool-menu:not([hidden])");
      await look(diagram, "作図の道具のメニュー");
      await diagram.keyboard.press("Escape");
      await diagram.locator('.dge .dge-svg [data-diagram-id="a"]').dblclick();
      await diagram.waitForSelector(".dge .dge-text-shape");
      evidence.diagramTextShapeOpened = true;
      await look(diagram, "作図の図形の文字を直す");
      await diagram.keyboard.press("Escape");
      await diagram.locator('.dge .dge-svg [data-diagram-id="a"]').click();
      await diagram.setViewportSize({ width: 800, height: 800 });
      await diagram.waitForTimeout(300);
      await diagram.evaluate(() => document.querySelector(".dge .dge-more:not([hidden])")?.click());
      await diagram.waitForTimeout(300);
      evidence.diagramOverflowOpened = await diagram.evaluate(() => !!document.querySelector(".dge .dge-overflow:not([hidden])"));
      await look(diagram, "作図の狭い画面");
      await diagram.keyboard.press("Escape");
      await diagram.locator(".dge .dge-button", { hasText: "コード" }).click();
      await diagram.locator(".dge .dge-code").fill(Array.from({ length: 12 }, () => "box(").join("\n"));
      await diagram.waitForSelector(".dge .dge-code-problems:not([hidden])");
      evidence.diagramProblemsOverflow = await diagram.evaluate(() => { const box = document.querySelector(".dge .dge-code-problems"); return box.scrollHeight > box.clientHeight; });
      await look(diagram, "作図のコードの誤り");
    } finally {
      await diagram.close();
    }
    evidence.editorStates = states;
    result.textPaintLayerEditorChecked = evidence.treeOverflows === true;
    result.textPaintLayerDiagramEditorChecked = evidence.diagramTextShapeOpened === true && evidence.diagramOverflowOpened === true && evidence.diagramProblemsOverflow === true;
    result.stickiesPaintAboveBodyInEditor = Object.values(states).every((found) => found.unstacked.length === 0);
    result.scrolledTextHasOpaqueBackdropInEditor = Object.values(states).every((found) => found.unfilled.length === 0);
    result.bodyTextHasNoClippingPositionedBoxInEditor = Object.values(states).every((found) => found.clipping.length === 0);

    // 保存HTMLをブラウザで開いたときも同じ(目次・グラフの枠・数式の誤りの枠は保存HTMLにもある)。
    const savedStates = {};
    const viewer = await context.newPage();
    try {
      const path = join(OUT, "text-paint-layer.html");
      await writeFile(path, manyPages, "utf8");
      // 同梱の見本は前の版の CSS のまま残りうるので、今のコードで保存し直したもの(表紙があり、本文の欄に位置の指定が入る)も見る。
      const sampleText = await readFile(resolve("../docs/sample/monolio-features.html"), "utf8");
      const resaved = join(OUT, "text-paint-layer-sample.html");
      await writeFile(resaved, await fresh.evaluate((text) => window.SingleHtmlFormat.buildPortableHtml(window.SingleHtmlFormat.parsePortableHtml(text)), sampleText), "utf8");
      for (const [label, url] of [["多くのページ", pathToFileURL(path).href], ["機能見本", pathToFileURL(resolve("../docs/sample/monolio-features.html")).href], ["機能見本を保存し直す", pathToFileURL(resaved).href]]) {
        for (const width of [1280, 800]) {
          await viewer.setViewportSize({ width, height: 800 });
          await viewer.goto(url);
          await viewer.waitForFunction(() => document.documentElement.classList.contains("doc-pages-ready"));
          const found = await viewer.evaluate(violations);
          if (found.unstacked.length || found.unfilled.length || found.clipping.length) savedStates[label + " " + width] = found;
        }
      }
    } finally {
      await viewer.close();
    }
    evidence.savedStates = savedStates;
    result.stickiesPaintAboveBodyInSavedHtml = Object.values(savedStates).every((found) => found.unstacked.length === 0);
    result.scrolledTextHasOpaqueBackdropInSavedHtml = Object.values(savedStates).every((found) => found.unfilled.length === 0);
    result.bodyTextHasNoClippingPositionedBoxInSavedHtml = Object.values(savedStates).every((found) => found.clipping.length === 0);
  } finally {
    await fresh.close();
  }
  return result;
}
