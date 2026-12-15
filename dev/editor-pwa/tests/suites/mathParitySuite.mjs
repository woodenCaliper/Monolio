// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DOWNLOADS, OUT, PORT, openMenu } from "../lib.mjs";
import { partLook, sameLook } from "../parity.mjs";

// ---- 数式のブロックの描き方を1つにした(Issue #268 の 5。HANDOVER §4.57) ----
// 以前は、エディタ(app.js の paintMathCanvas と style.css)と保存HTML(renderPortableMath と document-style.js)が別々に作っていて、
//   - 変換できない数式: エディタは赤い文字を1行に詰めて出し(改行が消える)、保存HTMLは誤りの枠に改行を保って出していた
//   - 空の数式: 保存HTMLは中身の無い誤りの枠を出していた(エディタは編集の案内)
// いまは中身の HTML を fmt.mathBlockHtml、見た目を SHARED_CSS.mathBlock の1か所にした(保存HTMLの形にそろえた。2026-10-29 ユーザー決定)。
export default async function mathParitySuite({ context }) {
  const fresh = await context.newPage();
  fresh.on("dialog", (dialog) => dialog.accept());
  await fresh.setViewportSize({ width: 1280, height: 900 });
  const result = {};
  try {
    await fresh.goto("http://127.0.0.1:" + PORT + "/");
    await fresh.waitForSelector("#blocks .block-content");
    const literal = { pages: [{ id: "P", title: "数式の見た目", blocks: [
      { id: "p1", type: "paragraph", text: "正しい数式" },
      { id: "m1", type: "math", text: "E = mc^2 + \\frac{a}{b}" },
      { id: "p2", type: "paragraph", text: "変換できない数式" },
      { id: "m2", type: "math", text: "\\begin{foo}\n  a + \\unknowncommand{x}\n\\end{foo}" },
      { id: "p3", type: "paragraph", text: "空の数式" },
      { id: "m3", type: "math", text: "" },
      { id: "p4", type: "paragraph", text: "後ろ" },
    ] }], fonts: [], attachments: [] };
    const source = join(OUT, "math-parity.html");
    await writeFile(source, await fresh.evaluate((doc) => window.SingleHtmlFormat.buildPortableHtml(doc), literal), "utf8");
    const chooser = fresh.waitForEvent("filechooser");
    await openMenu(fresh, "file");
    await fresh.locator("#menu-open-document").click();
    await (await chooser).setFiles(source);
    await fresh.waitForSelector('#blocks .math-canvas[data-math-for="m3"]');
    await fresh.locator('#blocks .block-content[data-id="p4"]').click();
    await fresh.waitForTimeout(200);
    const download = fresh.waitForEvent("download");
    await fresh.keyboard.press("Control+s");
    const savedPath = join(DOWNLOADS, "math-parity-saved.html");
    await (await download).saveAs(savedPath);
    const viewer = await context.newPage();
    await viewer.setViewportSize({ width: 1280, height: 900 });
    await viewer.goto(pathToFileURL(savedPath).href);
    await viewer.waitForSelector("main .doc-math");
    // 標準の書体は、使う所が出たときに読み込む(Issue #387)。届く前の位置で比べない。
    await Promise.all([fresh, viewer].map((page) => page.evaluate(() => document.fonts.ready)));
    await viewer.evaluate(() => document.querySelectorAll("main .doc-math").forEach((node, index) => { node.dataset.probe = "m" + (index + 1); }));

    const editorInner = await fresh.evaluate(() => ["m1", "m2", "m3"].map((id) => {
      const math = document.querySelector('#blocks .math-canvas[data-math-for="' + id + '"] > .doc-math');
      return { html: math.innerHTML, placeholder: !math.firstChild && getComputedStyle(math, "::before").content.includes("TeX") };
    }));
    const savedInner = await viewer.evaluate(() => ["m1", "m2", "m3"].map((id) => document.querySelector('main .doc-math[data-probe="' + id + '"]').innerHTML));
    result.mathStaticMatchesSaved = editorInner[0].html === savedInner[0] && editorInner[1].html === savedInner[1]
      && savedInner[0].includes("<math") && savedInner[1].startsWith('<pre class="math-error">')
      && editorInner[2].placeholder && savedInner[2] === "";
    result.mathStaticEvidence = { editorInner, savedInner };

    const rootProps = ["padding-top", "padding-left", "text-align", "font-size"];
    const errorProps = ["padding-top", "padding-left", "border-top-width", "border-top-style", "border-top-color", "border-top-left-radius",
      "background-color", "color", "font-family", "font-size", "line-height", "white-space", "text-align"];
    const look = (page, root, withError) => partLook(page, { root, parts: withError ? { box: "", error: ".math-error" } : { box: "", math: "math" }, props: withError ? errorProps : rootProps, box: "offset" });
    const editorRoot = (id) => '#blocks .math-canvas[data-math-for="' + id + '"] > .doc-math';
    const savedRoot = (id) => 'main .doc-math[data-probe="' + id + '"]';
    const formula = sameLook(await look(fresh, editorRoot("m1"), false), await look(viewer, savedRoot("m1"), false));
    const error = sameLook(await look(fresh, editorRoot("m2"), true), await look(viewer, savedRoot("m2"), true));
    const emptyHeights = [await fresh.evaluate((sel) => document.querySelector(sel).getBoundingClientRect().height, editorRoot("m3")),
      await viewer.evaluate((sel) => document.querySelector(sel).getBoundingClientRect().height, savedRoot("m3"))];
    result.mathBlockSameInEditorAndSaved = formula.same && error.same && Math.abs(emptyHeights[0] - emptyHeights[1]) < 0.5;
    result.mathBlockLookEvidence = { formula: formula.diff, error: error.diff, emptyHeights };
    result.mathErrorKeepsLineBreaks = await fresh.evaluate((sel) => {
      const pre = document.querySelector(sel + " > .math-error");
      return Boolean(pre) && pre.textContent.split("\n").length === 3 && pre.getBoundingClientRect().height > 40;
    }, editorRoot("m2"));
    const clickAt = await fresh.evaluate((sel) => {
      const pre = document.querySelector(sel + " > .math-error");
      const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
      const node = walker.nextNode();
      const index = node.textContent.indexOf("unknown");
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const rect = range.getBoundingClientRect();
      return { x: rect.left + 1, y: rect.top + rect.height / 2, offset: index };
    }, editorRoot("m2"));
    await fresh.mouse.click(clickAt.x, clickAt.y);
    await fresh.waitForTimeout(200);
    const caret = await fresh.evaluate(() => {
      const selection = getSelection();
      const editable = document.querySelector('#blocks .block-content[data-id="m2"]');
      if (!selection.rangeCount || !editable.contains(selection.anchorNode)) return null;
      const probe = document.createRange();
      probe.selectNodeContents(editable);
      probe.setEnd(selection.anchorNode, selection.anchorOffset);
      return probe.toString().length;
    });
    result.mathErrorClickPlacesCaret = caret !== null && Math.abs(caret - clickAt.offset) <= 1;
    result.mathErrorClickEvidence = { caret, expected: clickAt.offset };
    await viewer.close();
  } finally {
    await fresh.close();
  }
  return result;
}
