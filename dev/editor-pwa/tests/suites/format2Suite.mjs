// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DOWNLOADS, FORMAT_VERSION, PORT, editManifestInHtml, manifestOfHtml, openMenu } from "../lib.mjs";

// ---- 保存形式の境目の往復(保存形式 2.0 の作業の安全網。docs/format-2.0-design.md §8「往復のテスト」・§9) ----
// CLAUDE.md 必ず守ること 8: 保存→開き直しの結果だけを見ると、開くときの無害化で不具合が隠れる。メモリ上の状態でも測る。
const SAMPLES = [
  { key: "Ja", path: "../docs/sample/monolio-features.html" },
  { key: "En", path: "../docs/sample/monolio-features.en.html" },
];


// 書式つきの本文は区切り(run)にして比べる(html の書き方の違い — 印の属性・色の rgb() の書き方 — は意味の違いではない)。
export const CANON_SOURCE = `
  const allPages = [...(doc.pages || []), ...(doc.trash || []).map((entry) => entry.page)];
  const ctx = { pageIds: new Set(allPages.map((page) => page.id)), blockIds: new Set(allPages.flatMap((page) => page.blocks.map((block) => block.id))), fonts: doc.fonts || [] };
  const rich = new Set(["paragraph", "heading1", "heading2", "heading3", "heading4", "heading5", "bullet", "numbered", "todo", "toggle", "quote", "callout"]);
  const only = {
    listStyle: (type) => type === "numbered", checked: (type) => type === "todo", open: (type) => type === "toggle" || type.startsWith("toggleHeading"),
    icon: (type) => type === "callout", language: (type) => type === "code", color: (type) => rich.has(type), bgColor: (type) => rich.has(type),
  };
  const paletteName = (value, kind) => fmt.COLOR_PALETTE.find((item) => item[kind] === value)?.name || value;
  const canonBlock = (block) => {
    const { derived, chartSvg, mermaidSvg, html, text, ...out } = block;
    Object.keys(only).forEach((key) => { if (key in out && !only[key](String(block.type))) delete out[key]; });
    if (!out.indent) delete out.indent;
    if (out.open === true) delete out.open;
    if (out.checked === false) delete out.checked;
    if ("color" in out || "bgColor" in out) {
      const names = fmt.blockColorNames(block);
      delete out.color;
      delete out.bgColor;
      if (names.text) out.color = paletteName(names.text, "text");
      if (names.background) out.bgColor = paletteName(names.background, "background");
    }
    if (Array.isArray(out.rows)) out.rows = JSON.stringify(out.rows.map((row) => (Array.isArray(row) ? row : []).map(fmt.format2CellOf)));
    const runs = html ? fmt.format2TextOfInlineHtml(html, ctx) : null;
    if (runs !== null && typeof runs !== "string") out.runs = JSON.stringify(runs);
    else if (runs || text) out.text = runs || text;
    return out;
  };
  // 番号の形は続きの最初の項目のものだけが効く(2.0 はそこにだけ書く)
  const canonPage = (page) => {
    const starts = new Set([...fmt.numberedListInfo(page.blocks).values()].map((item) => item.runStart));
    return { ...page, blocks: page.blocks.map((block) => {
      const out = canonBlock(block);
      if (out.listStyle && !starts.has(block.id)) delete out.listStyle;
      return out;
    }) };
  };
  if (!doc.attachments) return (doc.pages || []).map(canonPage);
  return {
    pages: (doc.pages || []).map(canonPage),
    fonts: doc.fonts || [],
    settings: doc.settings || null,
    attachments: (doc.attachments || []).map(({ id, name, mime, size, sha256 }) => ({ id, name, mime, size, sha256 })),
    trash: (doc.trash || []).map((entry) => ({ ...entry, page: canonPage(entry.page), links: (entry.links || []).map((link) => ({ ...link, block: canonBlock(link.block) })) })),
    suggestions: doc.suggestions || [],
  };
`;

export function differences(a, b, limit = 5, at = "", out = []) {
  if (out.length >= limit) return out;
  if (a === b) return out;
  const kind = (value) => (Array.isArray(value) ? "array" : value === null ? "null" : typeof value);
  if (kind(a) !== kind(b) || (kind(a) !== "object" && kind(a) !== "array")) {
    out.push(at + ": " + JSON.stringify(a)?.slice(0, 80) + " ≠ " + JSON.stringify(b)?.slice(0, 80));
    return out;
  }
  if (Array.isArray(a)) {
    if (a.length !== b.length) out.push(at + ".length: " + a.length + " ≠ " + b.length);
    for (let index = 0; index < Math.min(a.length, b.length) && out.length < limit; index++) differences(a[index], b[index], limit, at + "[" + index + "]", out);
    return out;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (out.length >= limit) break;
    if (!(key in a)) out.push(at + "." + key + ": (無い) ≠ " + JSON.stringify(b[key])?.slice(0, 80));
    else if (!(key in b)) out.push(at + "." + key + ": " + JSON.stringify(a[key])?.slice(0, 80) + " ≠ (無い)");
    else differences(a[key], b[key], limit, at + "." + key, out);
  }
  return out;
}

export default async function format2Suite({ context }) {
  const result = {};
  const errors = [];
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto("http://127.0.0.1:" + PORT + "/");
  await page.waitForSelector("#blocks .block-content");

  let saved = 0;
  const saveHtml = async () => {
    await page.evaluate(() => { window.showSaveFilePicker = undefined; });
    const download = page.waitForEvent("download");
    await page.keyboard.press("Control+s");
    const path = join(DOWNLOADS, "format2-" + (saved += 1) + ".html");
    await (await download).saveAs(path);
    return readFile(path, "utf8");
  };
  const openFile = async (path, title) => {
    const chooser = page.waitForEvent("filechooser");
    await openMenu(page, "file");
    await page.locator("#menu-open-document").click();
    await (await chooser).setFiles(path);
    await page.waitForFunction((name) => document.querySelector("#doc-title")?.textContent === name, title, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
  };
  // 画面(メモリ上)の文書の写し(添付の中身は除く)。どのページを開いているかは文書の中身ではない。
  const memoryDocument = () => page.evaluate(() => window.__docEditorPages.documentCopy());

  try {
    for (const sample of SAMPLES) {
      const source = await readFile(sample.path, "utf8");
      const fileManifest = manifestOfHtml(source);

      // ---- 1) 関数だけで(アプリの画面を通さない) ----
      const pure = await page.evaluate(({ text, canonSource }) => {
        const fmt = window.SingleHtmlFormat;
        const copy = (value) => JSON.parse(JSON.stringify(value));
        const canon = new Function("fmt", "doc", canonSource);
        const read = fmt.readPortableHtml(text);
        const inner0 = fmt.flatDocumentOf(fmt.documentOf(copy(read.manifest), copy(read.attachmentStore), read.parsed));
        const reread = (inner) => {
          let manifest = null;
          const again = fmt.readPortableHtml(fmt.buildPortableHtml(inner, { onManifest: (value) => { manifest = value; } }));
          return { manifest: copy(manifest), inner: fmt.flatDocumentOf(fmt.documentOf(again.manifest, again.attachmentStore, again.parsed)), file: again.manifest };
        };
        const first = reread(inner0);
        const second = reread(first.inner);
        const third = reread(second.inner);
        const withoutChunks = (doc) => copy({ ...doc, attachments: doc.attachments.map(({ chunks, ...rest }) => rest) });
        return {
          fileManifest: read.manifest, manifest1: first.manifest, written1: first.file, manifest2: second.manifest,
          canon0: canon(fmt, inner0), canon1: canon(fmt, first.inner), inner1: withoutChunks(first.inner), inner2: withoutChunks(second.inner),
          version: first.manifest.formatVersion, attachments: first.inner.attachments.filter((item) => Array.isArray(item.chunks) && item.chunks.length).length,
          sameAgain: JSON.stringify(second.manifest) === JSON.stringify(third.manifest),
        };
      }, { text: source, canonSource: CANON_SOURCE });
      const pureMeaningDiff = differences(pure.canon0, pure.canon1);
      const pureManifestDiff = differences(pure.manifest1, pure.manifest2);
      const pureWrittenDiff = differences(pure.manifest1, pure.written1);
      const pureInnerDiff = differences(pure.inner1, pure.inner2);
      const blockCount = (fileManifest.pages || []).reduce((sum, item) => sum + (item.blocks || []).length, 0);
      result["format2Sample" + sample.key + "Is20"] = fileManifest.formatVersion === "2.8" && JSON.stringify(fileManifest.pages).includes('"children":');
      result["format2Pure" + sample.key + "MeaningSame"] = blockCount > 100 && pure.version === "2.8" && pureMeaningDiff.length === 0
        && pure.attachments === (fileManifest.attachments || []).length && pureWrittenDiff.length === 0;
      result["format2Pure" + sample.key + "ManifestStable"] = pureManifestDiff.length === 0 && pure.sameAgain;
      result["format2Pure" + sample.key + "InnerStable"] = pureInnerDiff.length === 0;
      result["format2Pure" + sample.key + "Evidence"] = JSON.stringify({ blocks: blockCount, meaning: pureMeaningDiff, written: pureWrittenDiff, manifest: pureManifestDiff, inner: pureInnerDiff, attachments: pure.attachments });

      // ---- 3) 2.0 の部品(PR3)で: 中の形 → 2.0 → 中の形 ----
      const v2 = await page.evaluate(({ text, canonSource }) => {
        const fmt = window.SingleHtmlFormat;
        const copy = (value) => JSON.parse(JSON.stringify(value));
        const read = fmt.readPortableHtml(text);
        const inner0 = fmt.flatDocumentOf(fmt.documentOf(copy(read.manifest), copy(read.attachmentStore), read.parsed));
        const base = { fonts: inner0.fonts, attachments: inner0.attachments, settings: inner0.settings };
        const pages2a = fmt.format2PagesOf(inner0);
        const inner1 = { ...inner0, pages: fmt.pagesOfFormat2(copy(pages2a), base) };
        const pages2b = fmt.format2PagesOf(inner1);
        const inner2 = { ...inner0, pages: fmt.pagesOfFormat2(copy(pages2b), base) };
        const canon = new Function("fmt", "doc", canonSource);
        const svgs = new Map(inner0.pages.flatMap((page) => page.blocks).filter((block) => block.chartSvg || block.mermaidSvg).map((block) => [block.id, block]));
        const withSvgs = (doc) => ({ ...doc, pages: doc.pages.map((page) => ({ ...page, blocks: page.blocks.map((block) => {
          const from = svgs.get(block.id);
          return from ? { ...block, ...(from.chartSvg ? { chartSvg: from.chartSvg } : {}), ...(from.mermaidSvg ? { mermaidSvg: from.mermaidSvg } : {}) } : block;
        }) })) });
        const bodyOf = (doc) => {
          const view = new DOMParser().parseFromString(fmt.buildPortableHtml(withSvgs(doc)), "text/html");
          view.querySelectorAll("script").forEach((node) => node.remove());
          // 書体の寄せ: 2.0 の書体は "serif"・"mono"・埋め込み書体の id だけ。見本の `font-family: serif`(書式バーでは作れない総称の書体)は
          // 文書の明朝の並び(DOCUMENT_FONT_STACKS.serif。書式バーの「Serif」と同じ値)になる。ここは同じものとして比べる(設計 §8 の ⑤)。
          const probe = document.createElement("span");
          probe.style.fontFamily = fmt.DOCUMENT_FONT_STACKS.serif;
          const serifStack = probe.getAttribute("style").replaceAll('"', "&quot;");
          return view.body.innerHTML.replaceAll(serifStack, "font-family: serif;").split("\n");
        };
        const body0 = bodyOf(inner0);
        const body1 = bodyOf(inner1);
        const bodyDiff = body0.map((line, index) => (line === body1[index] ? null : { at: index, before: line.slice(0, 300), after: String(body1[index]).slice(0, 300) })).filter(Boolean);
        // 書式のある段落の、見えている文字(参照の番号・日付の文字)が同じか
        const textOf = (doc) => new Map(doc.pages.flatMap((page) => page.blocks).map((block) => [block.id, block.text]));
        const texts1 = textOf(inner1);
        // 日付の印を含むものは除く: 日付の文字はアプリがいつも「2026年11月30日」の形で作る(英語版の見本は text だけ英語の日付に訳してある)。
        const labelDiff = inner0.pages.flatMap((page) => page.blocks)
          .filter((block) => block.html && !block.html.includes("date-mention") && typeof block.text === "string" && texts1.get(block.id) !== block.text)
          .map((block) => block.id + ": " + block.text + " ≠ " + texts1.get(block.id));
        const all2 = JSON.stringify(pages2a);
        return {
          canon0: canon(fmt, inner0), canon1: canon(fmt, inner1),
          pages2a, pages2b, inner1: copy(inner1.pages), inner2: copy(inner2.pages),
          bodyLines: body0.length, bodyDiff: bodyDiff.slice(0, 5), bodyDiffCount: bodyDiff.length, labelDiff,
          shape: {
            columns: (all2.match(/"type":"columns"/g) || []).length,
            children: (all2.match(/"children":/g) || []).length,
            runs: (all2.match(/"text":\[/g) || []).length,
            freeColor: all2.includes('"color":"#c1512f"'),
            parts: ["ref", "blockLink", "pageLink", "date"].filter((key) => all2.includes('{"' + key + '":')),
            noOldNames: !/"(indent|columnGroup|html|tableHeader|imageWidth|attachmentView|derived)":/.test(all2),
          },
        };
      }, { text: source, canonSource: CANON_SOURCE });
      const v2MeaningDiff = differences(v2.canon0, v2.canon1);
      const v2FixedDiff = differences(v2.pages2a, v2.pages2b);
      const v2InnerFixedDiff = differences(v2.inner1, v2.inner2);
      result["format2V2" + sample.key + "MeaningSame"] = v2MeaningDiff.length === 0 && v2.labelDiff.length === 0;
      result["format2V2" + sample.key + "Canonical"] = v2FixedDiff.length === 0 && v2InnerFixedDiff.length === 0;
      result["format2V2" + sample.key + "BodySame"] = v2.bodyLines > 100 && v2.bodyDiffCount === 0;
      result["format2V2" + sample.key + "Shape"] = v2.shape.columns >= 3 && v2.shape.children >= 5 && v2.shape.runs >= 5 && v2.shape.freeColor
        && v2.shape.parts.length === 4 && v2.shape.noOldNames;
      result["format2V2" + sample.key + "Evidence"] = JSON.stringify({ meaning: v2MeaningDiff, labels: v2.labelDiff, fixed: v2FixedDiff, innerFixed: v2InnerFixedDiff, body: v2.bodyDiff, bodyDiffCount: v2.bodyDiffCount, shape: v2.shape });

      // ---- 2) アプリで: 開く → 保存 → 開き直す → 保存(画面の状態でも比べる) ----
      const title = fileManifest.pages[0].title;
      await openFile(resolve(sample.path), title);
      const memoryOpened = await memoryDocument();
      const examples = await page.evaluate(({ doc, file }) => {
        const fmt = window.SingleHtmlFormat;
        const blocks = doc.pages[0].blocks;
        const at = (id) => blocks.findIndex((block) => block.id === id);
        const markers = fmt.numberedListMarkers(blocks);
        const runs = JSON.stringify(fmt.format2TextOfInlineHtml(blocks[at("b-palette")]?.html || "", { pageIds: new Set(), blockIds: new Set(), fonts: [] }));
        const fileText = JSON.stringify(file.pages[0].blocks);
        return {
          skippedDepth: (blocks[at("l6")]?.indent || 0) - (blocks[at("l5")]?.indent || 0),
          skippedInFile: fileText.includes('"extraIndent":2'),
          numbers: [markers.get("n4"), markers.get("n4b")].join(" "),
          childBetween: at("n4p") === at("n4") + 1 && at("n4b") === at("n4p") + 1 && (blocks[at("n4p")].indent || 0) === 1,
          palette: ['"color":"red"', '"color":"blue"', '"background":"yellow"', '"color":"#12ab34"', '"background":"#d9c8f5"'].every((part) => runs.includes(part)),
        };
      }, { doc: memoryOpened, file: fileManifest });
      const html1 = await saveHtml();
      const manifest1 = manifestOfHtml(html1);
      result["format2Sample" + sample.key + "Examples"] = examples.skippedDepth === 3 && examples.skippedInFile && examples.numbers === "2. 3." && examples.childBetween && examples.palette
        && html1.includes('class="c-red"') && html1.includes('class="c-blue"') && /class="[^"]*\bbg-yellow\b/.test(html1) && /color:\s*#12ab34/.test(html1) && /background-color:\s*#d9c8f5/.test(html1);
      result["format2Sample" + sample.key + "ExamplesEvidence"] = JSON.stringify(examples);
      const reopenPath = join(DOWNLOADS, "format2-reopen-" + sample.key + ".html");
      await writeFile(reopenPath, html1, "utf8");
      await openFile(reopenPath, title);
      const memoryReopened = await memoryDocument();
      const html2 = await saveHtml();
      const manifest2 = manifestOfHtml(html2);
      const reopenPath2 = join(DOWNLOADS, "format2-reopen2-" + sample.key + ".html");
      await writeFile(reopenPath2, html2, "utf8");
      await openFile(reopenPath2, title);
      const memoryThird = await memoryDocument();
      const canonOf = (doc) => page.evaluate(({ doc, canonSource }) => new Function("fmt", "doc", canonSource)(window.SingleHtmlFormat, doc), { doc, canonSource: CANON_SOURCE });
      const appManifestDiff = differences(manifest1, manifest2);
      const appMeaningDiff = differences(await canonOf(memoryOpened), await canonOf(memoryReopened));
      const appMemoryDiff = differences(memoryReopened, memoryThird);
      const values = Object.values(manifest1.derived?.blocks || {});
      result["format2App" + sample.key + "Saves20"] = manifest1.formatVersion === "2.8" && values.some((item) => item.values) && values.some((item) => item.number)
        && !/"(indent|columnGroup|html|integrity|tableHeader|imageWidth)":/.test(JSON.stringify(manifest1))
        && !["title", "createdAt", "integrity"].some((key) => key in manifest1) && Object.keys(manifest1).at(-1) === "derived";
      result["format2App" + sample.key + "ManifestStable"] = appManifestDiff.length === 0 && (manifest1.pages || []).length === (fileManifest.pages || []).length;
      result["format2App" + sample.key + "MemoryStable"] = appMeaningDiff.length === 0 && appMemoryDiff.length === 0
        && (memoryOpened.pages || []).length === (fileManifest.pages || []).length;
      result["format2App" + sample.key + "Evidence"] = JSON.stringify({ manifest: appManifestDiff, meaning: appMeaningDiff, memory: appMemoryDiff });
    }
    // ---- 4) 2.0 の部品: 字下げを飛ばした並び・段組み(トグルの中、列の先頭の飛ばし)・番号付きの子・書式 ----
    const example = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const copy = (value) => JSON.parse(JSON.stringify(value));
      const blocks = [
        { id: "n1", type: "numbered", text: "一つ目" },
        { id: "c1", type: "paragraph", text: "一つ目の子", indent: 1 },
        { id: "n2", type: "numbered", text: "二つ目" },
        { id: "s1", type: "paragraph", text: "2段飛ばした子", indent: 3 },
        { id: "t1", type: "toggle", text: "トグル" },
        { id: "L1", type: "paragraph", text: "左", indent: 1, columnGroup: "cg", columnIndex: 0, columnWidth: 1 },
        { id: "L2", type: "bullet", text: "左の子", indent: 2, columnGroup: "cg", columnIndex: 0, columnWidth: 1 },
        { id: "R1", type: "paragraph", text: "右(列の先頭を飛ばす)", indent: 3, columnGroup: "cg", columnIndex: 1, columnWidth: 2 },
        { id: "a1", type: "paragraph", text: "トグルの子(飛ばし)", indent: 3 },
        { id: "f1", type: "paragraph", text: "太字と赤と自由な色と`x`", html: '<b>太字</b>と<span style="color: rgb(193, 63, 47);">赤</span>と<span style="color: rgb(193, 81, 47);">自由な色</span>と<code class="inline-code" data-code="x">x</code>' },
        { id: "n3", type: "numbered", text: "三つ目" },
      ];
      const doc = { pages: [{ id: "P1", title: "例", blocks }], fonts: [], attachments: [] };
      const pages2 = fmt.format2PagesOf(doc);
      const back = fmt.pagesOfFormat2(copy(pages2), { fonts: [], attachments: [] })[0].blocks;
      const layout = (list) => list.map((block) => [block.id, block.indent || 0, block.columnGroup || "", block.columnIndex ?? "", block.columnWidth ?? ""].join(":")).join(" ");
      const markers = (list) => [...fmt.numberedListMarkers(list).entries()].map(([id, marker]) => id + "=" + marker).join(" ");
      return { pages2, layoutBefore: layout(blocks), layoutAfter: layout(back), markersBefore: markers(blocks), markersAfter: markers(back), f1: back.find((block) => block.id === "f1") };
    });
    const tree = example.pages2[0].blocks;
    const expectedTree = [
      { id: "n1", type: "numbered", text: "一つ目", children: [{ id: "c1", type: "paragraph", text: "一つ目の子" }] },
      { id: "n2", type: "numbered", text: "二つ目", children: [{ id: "s1", type: "paragraph", text: "2段飛ばした子", extraIndent: 2 }] },
      { id: "t1", type: "toggle", text: "トグル", children: [
        { id: "cg", type: "columns", columns: [
          { blocks: [{ id: "L1", type: "paragraph", text: "左", children: [{ id: "L2", type: "bullet", text: "左の子" }] }] },
          { width: 2, blocks: [{ id: "R1", type: "paragraph", text: "右(列の先頭を飛ばす)", extraIndent: 2 }] },
        ] },
        { id: "a1", type: "paragraph", text: "トグルの子(飛ばし)", extraIndent: 2 },
      ] },
      { id: "f1", type: "paragraph", text: [{ text: "太字", bold: true }, "と", { text: "赤", color: "red" }, "と", { text: "自由な色", color: "#c1512f" }, "と`x`"] },
      { id: "n3", type: "numbered", text: "三つ目" },
    ];
    const treeDiff = differences(tree, expectedTree);
    result.format2V2TreeShape = treeDiff.length === 0;
    result.format2V2TreeRoundTrip = example.layoutAfter === example.layoutBefore && example.markersAfter === example.markersBefore
      && example.markersBefore === "n1=1. n2=2. n3=1." && example.f1?.text === "太字と赤と自由な色と`x`";
    result.format2V2TreeEvidence = JSON.stringify({ treeDiff, layoutBefore: example.layoutBefore, layoutAfter: example.layoutAfter, markers: [example.markersBefore, example.markersAfter], f1: example.f1 });

    // ---- 5) 区切り・木の検査(2.0 の値を開くときの確かめ) ----
    const checks = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const runs = fmt.normalizeFormat2Text(["a", { text: "b", bold: true }, { text: "c", bold: true }, { text: "", italic: true }, { text: "d", color: "RED" },
        { text: "e", color: "#C13F2F" }, { text: "f", color: "url(x)" }, { text: "g", size: 200 }, { text: "h", link: "javascript:alert(1)" },
        { ref: "bad id!" }, { date: "2026-02-30" }, { pageLink: "P1", underline: true }, 5, null, { text: "i", font: "nofont" }], { fonts: [] });
      const single = fmt.normalizeFormat2Text([{ text: "x" }, "y"]);
      const fromHtml = fmt.format2TextOfInlineHtml('<strong>x</strong><em>y</em><font color="#0b6bcb">z</font><span style="font-size: 12pt">w</span>'
        + '<a href="javascript:x">bad</a><div>dv<b>q</b></div><span style="background-color: rgb(255, 241, 168);">m</span><br>');
      const nodes = fmt.blocksOfFormat2([
        { id: "a", type: "paragraph", extraIndent: -1, children: [{ id: "b", type: "paragraph", extraIndent: 50 }] },
        { id: "c", type: "columns", columns: [{ blocks: [{ id: "x", type: "paragraph" }] }] },
        { id: "d", type: "columns", columns: Array.from({ length: 10 }, (_, i) => ({ blocks: [{ id: "k" + i, type: "paragraph" }] })) },
        { id: "e", type: "columns", columns: [
          { blocks: [{ id: "y", type: "paragraph" }, { id: "inner", type: "columns", columns: [{ blocks: [{ id: "z1", type: "paragraph" }] }, { blocks: [{ id: "z2", type: "paragraph" }] }] }] },
          { blocks: [{ id: "w", type: "paragraph" }] },
        ] },
      ]);
      const layout = nodes.map((block) => [block.id, block.indent || 0, block.columnGroup || "", block.columnIndex ?? ""].join(":")).join(" ");
      return { runs, single, fromHtml, layout };
    });
    result.format2V2RunsChecked = JSON.stringify(checks.runs) === JSON.stringify(["a", { text: "bc", bold: true }, "d", { text: "e", color: "red" }, "f", { text: "g", size: 96 }, "h", { pageLink: "P1", underline: true }, "i"])
      && checks.single === "xy";
    result.format2V2RunsFromHtml = JSON.stringify(checks.fromHtml) === JSON.stringify([{ text: "x", bold: true }, { text: "y", italic: true }, { text: "z", color: "blue" }, { text: "w", size: 16 }, "baddvq", { text: "m", background: "yellow" }]);
    result.format2V2TreeChecked = checks.layout === "a:0:: b:20:: x:0:: k0:0:d:0 k1:0:d:1 k2:0:d:2 k3:0:d:3 k4:0:d:4 k5:0:d:5 k6:0:d:6 k7:0:d:7 k8:0:d:7 k9:0:d:7 y:0:e:0 z1:0:e:0 z2:0:e:0 w:0:e:1";
    result.format2V2ChecksEvidence = JSON.stringify(checks);

    // ---- 5b) 兄弟の深さの決まり(保存形式 2.0 の PR8): 平らな並びに戻せない木を、決まった1つの形に直して開く ----
    //    前の兄弟より深い兄弟(extraIndent が前の兄弟より大きい)は、平らな並びでは前の兄弟(かその子孫)の子に読まれ、往復で親が変わる
    const siblingRule = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const layoutOf = (blocks) => blocks.map((block) => block.id + ":" + (block.indent || 0) + (block.columnGroup ? ":" + block.columnGroup + block.columnIndex : "")).join(" ");
      const treeOf = (nodes) => JSON.stringify(nodes, (key, value) => (key === "text" || key === "type" ? undefined : value));
      const cases = {
        // トグルの子を持つ兄弟の後ろに、1段深い兄弟(元の不具合: d がトグル b の中(c の兄弟)に読まれた)
        toggle: [{ id: "a", type: "paragraph", text: "a", children: [
          { id: "b", type: "toggle", text: "b", open: false, children: [{ id: "c", type: "paragraph", text: "c" }] },
          { id: "d", type: "paragraph", text: "d", extraIndent: 1 },
        ] }],
        steps: [{ id: "a", type: "paragraph", text: "a", children: [
          { id: "d", type: "paragraph", text: "d", extraIndent: 1 },
          { id: "e", type: "paragraph", text: "e", extraIndent: 3 },
          { id: "f", type: "paragraph", text: "f" },
        ] }],
        columns: [
          { id: "y", type: "paragraph", text: "y" },
          { id: "g", type: "columns", extraIndent: 1, columns: [{ blocks: [{ id: "l", type: "paragraph", text: "l", children: [{ id: "l1", type: "paragraph", text: "l1" }] }] }, { blocks: [{ id: "r", type: "paragraph", text: "r" }] }] },
        ],
        valid: [{ id: "a", type: "paragraph", text: "a", children: [
          { id: "b", type: "paragraph", text: "b", extraIndent: 2, children: [{ id: "c", type: "paragraph", text: "c" }] },
          { id: "d", type: "paragraph", text: "d", extraIndent: 1 },
          { id: "e", type: "paragraph", text: "e" },
        ] }],
      };
      const out = {};
      Object.entries(cases).forEach(([key, nodes]) => {
        const ctx = { treeRepairs: 0, partBlocks: [] };
        const flat = fmt.blocksOfFormat2(nodes, ctx);
        const back = fmt.format2BlocksOf(flat, { pageIds: new Set(), blockIds: new Set(flat.map((block) => block.id)), fonts: [] });
        const again = fmt.blocksOfFormat2(back, { treeRepairs: 0, partBlocks: [] });
        out[key] = { layout: layoutOf(flat), repairs: ctx.treeRepairs, tree: treeOf(back), stable: layoutOf(again) === layoutOf(flat) };
      });
      return out;
    });
    result.format2SiblingDepthRepaired = siblingRule.toggle.layout === "a:0 b:1 c:2 d:1" && siblingRule.toggle.repairs === 1
      && siblingRule.toggle.tree === JSON.stringify([{ id: "a", children: [{ id: "b", open: false, children: [{ id: "c" }] }, { id: "d" }] }])
      && siblingRule.steps.layout === "a:0 d:2 e:2 f:1" && siblingRule.steps.repairs === 1
      && siblingRule.steps.tree === JSON.stringify([{ id: "a", children: [{ id: "d", extraIndent: 1 }, { id: "e", extraIndent: 1 }, { id: "f" }] }])
      && siblingRule.columns.layout === "y:0 l:0:g0 l1:1:g0 r:0:g1" && siblingRule.columns.repairs === 1
      && Object.values(siblingRule).every((item) => item.stable);
    result.format2SiblingDepthValidUntouched = siblingRule.valid.layout === "a:0 b:3 c:4 d:2 e:1" && siblingRule.valid.repairs === 0
      && siblingRule.valid.tree === JSON.stringify([{ id: "a", children: [{ id: "b", extraIndent: 2, children: [{ id: "c" }] }, { id: "d", extraIndent: 1 }, { id: "e" }] }]);
    const siblingHtml = editManifestInHtml(await page.evaluate((doc) => window.SingleHtmlFormat.buildPortableHtml(doc), {
      pages: [{ id: "SB", title: "兄弟の深さ", blocks: [{ id: "z", type: "paragraph", text: "z" }] }], fonts: [], attachments: [],
    }), (manifest) => {
      manifest.pages[0].blocks = [{ id: "a", type: "paragraph", text: "A", children: [
        { id: "b", type: "toggle", text: "B", open: false, children: [{ id: "c", type: "paragraph", text: "C" }] },
        { id: "d", type: "paragraph", text: "D", extraIndent: 1 },
      ] }];
    });
    const siblingPath = join(DOWNLOADS, "format2-sibling-depth.html");
    await writeFile(siblingPath, siblingHtml, "utf8");
    await openFile(siblingPath, "兄弟の深さ");
    const siblingOpened = await page.evaluate(() => ({
      status: [document.querySelector("#notice")?.textContent, document.querySelector("#status")?.textContent].join(" / "),
      visible: [...document.querySelectorAll("#blocks .block")].filter((row) => row.offsetParent !== null).map((row) => row.querySelector(".block-content")?.textContent).join(" "),
    }));
    const siblingSaved = manifestOfHtml(await saveHtml());
    result.format2SiblingDepthReportedInApp = siblingOpened.status.includes("字下げを直したブロックが 1 個") && siblingOpened.visible === "A B D"
      && JSON.stringify(siblingSaved.pages[0].blocks[0].children.map((node) => node.id + ":" + (node.extraIndent || 0))) === JSON.stringify(["b:0", "d:0"]);
    result.format2SiblingDepthEvidence = JSON.stringify({ siblingRule, siblingOpened, saved: siblingSaved.pages[0].blocks });

    // ---- 6) 提案の op(設計 §7.7。PR4): 2.0 の形で書いた提案を開き、仮の行・消す印を見て、すべて採用 ----
    const suggestDoc = { pages: [{ id: "S", title: "提案の形", blocks: [
      { id: "a", type: "bullet", text: "A" },
      { id: "a1", type: "bullet", text: "A1", indent: 1 },
      { id: "a2", type: "paragraph", text: "A2", indent: 1 },
      { id: "b", type: "paragraph", text: "B text" },
      { id: "t", type: "toggle", text: "T" },
      { id: "t1", type: "paragraph", text: "T1", indent: 1 },
      { id: "c", type: "paragraph", text: "C" },
    ] }], fonts: [], attachments: [] };
    const suggestHtml = editManifestInHtml(await page.evaluate((doc) => window.SingleHtmlFormat.buildPortableHtml(doc), suggestDoc), (manifest) => {
      manifest.suggestions = [{ author: { name: "Claude", kind: "ai" }, title: "木の提案", changes: [
        { op: "insertBlock", after: "a", item: { type: "bullet", text: "N", children: [{ type: "bullet", text: "N1" }] } },
        { op: "insertBlock", parent: "t", item: { type: "paragraph", text: "T0" } },
        { op: "setText", block: "b", text: [{ text: "B", bold: true }, " text"] },
        { op: "deleteBlock", block: "a" },
      ] }];
    });
    const suggestPath = join(DOWNLOADS, "format2-suggest.html");
    await writeFile(suggestPath, suggestHtml, "utf8");
    await openFile(suggestPath, "提案の形");
    const layoutOf = () => page.evaluate(() => [...document.querySelectorAll("#blocks .block")].map((row) => {
      const indent = getComputedStyle(row).getPropertyValue("--indent").trim() || "0";
      const mark = row.classList.contains("sg-block-ins") ? "+" : row.classList.contains("sg-block-del") ? "-" : "";
      return mark + (row.querySelector(".block-content")?.textContent ?? row.dataset.id) + "@" + indent;
    }).join(" "));
    const pending = await layoutOf();
    await page.locator("#suggest-pane .sg-section .sg-actions .sg-btn.ok").first().click();
    await page.waitForTimeout(400);
    const acceptedLayout = await layoutOf();
    const acceptedB = await page.evaluate(() => window.__docEditorPages.documentCopy().pages[0].blocks.find((block) => block.id === "b"));
    const resaved = manifestOfHtml(await saveHtml());
    const savedChanges = resaved.suggestions?.[0]?.changes || [];
    result.format2SuggestGhostsAndDeleteMarks = pending === "-A@0 -A1@1 -A2@1 +N@0 +N1@1 B textB text@0 T@0 +T0@1 T1@1 C@0";
    result.format2SuggestAcceptedAsTree = acceptedLayout === "N@0 N1@1 B text@0 T@0 T0@1 T1@1 C@0"
      && /<b>B<\/b> text/.test(acceptedB?.html || "") && acceptedB?.text === "B text";
    result.format2SuggestSavedAs20 = savedChanges.length === 4 && savedChanges.every((change) => change.result === "accepted")
      && savedChanges[0].item?.children?.[0]?.text === "N1" && !("indent" in savedChanges[0].item) && savedChanges[1].parent === "t" && !("after" in savedChanges[1])
      && JSON.stringify(savedChanges[2].text) === JSON.stringify([{ text: "B", bold: true }, " text"]) && savedChanges[3].block === "a";
    result.format2SuggestEvidence = JSON.stringify({ pending, acceptedLayout, b: acceptedB?.html, changes: savedChanges });

    // ---- 7) ゴミ箱のリンクの場所(設計 §7.8)・ブロックの自由な色・添付の記録(関数だけ) ----
    const parts = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const copy = (value) => JSON.parse(JSON.stringify(value));
      const inner = {
        pages: [{ id: "P1", title: "本文", blocks: [
          { id: "x", type: "toggle", text: "X" },
          { id: "x0", type: "paragraph", text: "X0", indent: 1 },
          { id: "y", type: "paragraph", text: "Y", bgColor: "#12ab34" },
          { id: "z", type: "paragraph", text: "Z", color: "#C13F2F" },
          { id: "both", type: "paragraph", text: "B", color: "red", bgColor: "yellow" },
          { id: "bothFree", type: "callout", text: "C", color: "#123456", bgColor: "#12ab34" },
        ] }],
        trash: [{ id: "tr1", deletedAt: "2026-10-28T00:00:00.000Z", index: 1, page: { id: "P2", title: "消したページ", blocks: [{ id: "q", type: "paragraph", text: "Q" }] },
          links: [
            { pageId: "P1", afterId: "x0", block: { id: "lk1", type: "page", pageId: "P2", indent: 1 } },
            { pageId: "P1", afterId: "x", block: { id: "lk2", type: "page", pageId: "P2", indent: 1 } },
            { pageId: "P1", afterId: null, block: { id: "lk3", type: "page", pageId: "P2" } },
          ], cells: [] }],
        fonts: [], attachments: [],
      };
      fmt.sanitizeImportedContent(inner.pages, [], []);
      const manifest = fmt.manifestOf(inner);
      const back = fmt.flatDocumentOf(fmt.documentOf(copy(manifest), { chunkSize: fmt.CHUNK_SIZE, data: {} }, null));
      return {
        links: manifest.trash[0].links.map(({ pageId, parent, after, block }) => ({ pageId, parent, after, id: block.id, extra: block.extraIndent })),
        backLinks: back.trash[0].links.map((link) => link.afterId + ":" + (link.block.indent || 0)),
        colors: manifest.pages[0].blocks.filter((block) => block.id === "y" || block.id === "z").map(({ id, color, background }) => ({ id, color, background })),
        backColors: back.pages[0].blocks.filter((block) => block.id === "y" || block.id === "z").map((block) => [block.color || "", block.bgColor || ""].join("/")),
        shown: fmt.blockColorOf({ type: "paragraph", color: "#12ab34_background" }).background,
        both: manifest.pages[0].blocks.filter((block) => block.id === "both" || block.id === "bothFree").map(({ id, color, background }) => id + ":" + color + "/" + background),
        bothBack: back.pages[0].blocks.filter((block) => block.id === "both" || block.id === "bothFree").map((block) => [block.color, block.bgColor].join("/")),
        bothShown: JSON.stringify(fmt.blockColorOf(back.pages[0].blocks.find((block) => block.id === "both"))),
        bothHtml: fmt.buildPortableHtml(back).includes("block-fg c-red block-bg bg-yellow"),
        keys: Object.keys(manifest),
      };
    });
    result.format2TrashLinksAsTreePlace = JSON.stringify(parts.links) === JSON.stringify([
      { pageId: "P1", after: "x0", id: "lk1" }, { pageId: "P1", parent: "x", id: "lk2" }, { pageId: "P1", id: "lk3" },
    ]) && parts.backLinks.join(" ") === "x0:1 x:1 null:0";
    result.format2BlockFreeColorKept = JSON.stringify(parts.colors) === JSON.stringify([{ id: "y", background: "#12ab34" }, { id: "z", color: "red" }])
      && parts.backColors.join(" ") === "/#12ab34 red/" && parts.shown === "#12ab34";
    result.format2BlockBothColorsKept = parts.both.join(" ") === "both:red/yellow bothFree:#123456/#12ab34" && parts.bothBack.join(" ") === "red/yellow #123456/#12ab34"
      && parts.bothShown === JSON.stringify({ text: "#c13f2f", background: "#fff1a8" }) && parts.bothHtml;
    result.format2DocumentKeys = parts.keys.join(",") === "format,formatVersion,generator,pages,trash,attachments";
    result.format2PartsEvidence = JSON.stringify(parts);

    // ---- 8) 色を名前で描く(PR5。設計 §7.9): 保存HTMLのパレットの色はクラス(c-red・bg-yellow)、自由な色は style の #rrggbb。見え方は変わらない ----
    const colorHtml = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const doc = { pages: [{ id: "C", title: "色", blocks: [
        { id: "i1", type: "paragraph", text: "赤と黄と自由な色と茶の背景", html: '<span style="color: rgb(193, 63, 47);">赤</span>と<span style="background-color: rgb(255, 241, 168);">黄</span>と<span style="color: #c1512f;">自由な色</span>と<span style="background-color: rgb(242, 233, 225); color: rgb(1, 2, 3)">茶の背景</span>' },
        { id: "h1", type: "heading2", text: "緑の見出し", color: "green" },
        { id: "k1", type: "callout", text: "既定の呼び出し" },
        { id: "k2", type: "callout", text: "青の背景", color: "blue_background" },
        { id: "q1", type: "paragraph", text: "自由な色の段落", color: "#12ab34" },
        { id: "q2", type: "paragraph", text: "自由な背景の段落", color: "#12ab34_background" },
        { id: "t1", type: "table", rows: [[{ text: "赤字", color: "#c13f2f", background: "#fff1a8" }, { text: "自由", color: "#123456", background: "rgb(10, 20, 30)" }, "なし"]] },
      ] }], fonts: [], attachments: [] };
      fmt.sanitizeImportedContent(doc.pages, [], []);
      return fmt.buildPortableHtml(doc);
    });
    const colorPath = join(DOWNLOADS, "format2-palette-colors.html");
    await writeFile(colorPath, colorHtml, "utf8");
    const viewer = await context.newPage();
    try {
      await viewer.goto("file:///" + colorPath.replaceAll("\\", "/"), { waitUntil: "domcontentloaded" });
      const seen = await viewer.evaluate(() => {
        const rgb = (node, property) => getComputedStyle(node)[property];
        const inline = [...document.querySelectorAll("#block-i1 span, main p span")].map((node) => ({ text: node.textContent, color: rgb(node, "color"), background: rgb(node, "backgroundColor"), cls: node.className, style: node.getAttribute("style") || "" }));
        const find = (text) => inline.find((item) => item.text === text);
        const h = document.querySelector("#block-h1");
        const callouts = [...document.querySelectorAll(".callout")].map((node) => ({ bg: rgb(node, "backgroundColor"), cls: node.className, style: node.getAttribute("style") || "" }));
        const para = (text) => [...document.querySelectorAll("main p")].find((node) => node.textContent === text);
        const cells = [...document.querySelectorAll("table.doc-table td")].map((td) => ({ color: rgb(td, "color"), bg: rgb(td, "backgroundColor"), cls: td.className, style: td.getAttribute("style") || "" }));
        return { red: find("赤"), yellow: find("黄"), free: find("自由な色"), brown: find("茶の背景"), h: { color: rgb(h, "color"), cls: h.parentElement.className, mark: h.className },
          callouts, q1: { color: rgb(para("自由な色の段落"), "color"), style: para("自由な色の段落").getAttribute("style") }, q2: { bg: rgb(para("自由な背景の段落"), "backgroundColor"), style: para("自由な背景の段落").getAttribute("style") },
          cells, css: document.querySelector("style").textContent };
      });
      const cssLines = seen.css;
      result.format2PaletteInlineByClass = seen.red.color === "rgb(193, 63, 47)" && /\bc-red\b/.test(seen.red.cls) && seen.red.style === ""
        && seen.yellow.background === "rgb(255, 241, 168)" && /\bbg-yellow\b/.test(seen.yellow.cls) && seen.yellow.style === ""
        && /\bbg-brown\b/.test(seen.brown.cls) && seen.brown.background === "rgb(242, 233, 225)";
      result.format2PaletteFreeColorByStyle = seen.free.color === "rgb(193, 81, 47)" && seen.free.cls === "" && /color:\s*#c1512f/.test(seen.free.style)
        && /color:\s*#010203/.test(seen.brown.style) && seen.brown.color === "rgb(1, 2, 3)";
      result.format2PaletteBlocks = seen.h.color === "rgb(22, 131, 95)" && /\bblock-fg c-green\b/.test(seen.h.cls + " " + seen.h.mark)
        && seen.callouts[0].bg === "rgb(238, 240, 242)" && /\bbg-gray\b/.test(seen.callouts[0].cls) && seen.callouts[0].style === ""
        && seen.callouts[1].bg === "rgb(223, 238, 253)" && /\bbg-blue\b/.test(seen.callouts[1].cls)
        && seen.q1.color === "rgb(18, 171, 52)" && /--block-fg:#12ab34/.test(seen.q1.style || "")
        && seen.q2.bg === "rgb(18, 171, 52)" && /--block-bg:#12ab34/.test(seen.q2.style || "");
      result.format2PaletteCells = seen.cells[0].color === "rgb(193, 63, 47)" && seen.cells[0].bg === "rgb(255, 241, 168)" && /\bc-red\b/.test(seen.cells[0].cls) && /\bbg-yellow\b/.test(seen.cells[0].cls) && seen.cells[0].style === ""
        && seen.cells[1].color === "rgb(18, 52, 86)" && seen.cells[1].bg === "rgb(10, 20, 30)" && /color:#123456/.test(seen.cells[1].style) && /background-color:#0a141e/.test(seen.cells[1].style)
        && seen.cells[2].cls === "" && seen.cells[2].style === "";
      result.format2PaletteCssOnlyUsed = cssLines.includes(".c-red{color:#c13f2f;--block-fg:#c13f2f}") && cssLines.includes(".bg-blue{background-color:#dfeefd") && !cssLines.includes(".c-pink") && !cssLines.includes(".bg-orange")
        && !/style="[^"]*(?:rgb\(193, 63, 47\)|#c13f2f)/.test(colorHtml);
      result.format2PaletteEvidence = JSON.stringify({ red: seen.red, free: seen.free, brown: seen.brown, h: seen.h, callouts: seen.callouts, q1: seen.q1, q2: seen.q2, cells: seen.cells });
    } finally {
      await viewer.close();
    }
    const colorReopen = await page.evaluate((html) => {
      const read = window.SingleHtmlFormat.readPortableHtml(html);
      return JSON.stringify(read.manifest.pages[0].blocks.map((block) => block.text).filter((text) => Array.isArray(text)).flat().filter((run) => run && typeof run === "object" && (run.color || run.background)));
    }, colorHtml);
    result.format2PaletteManifestNames = colorReopen === JSON.stringify([{ text: "赤", color: "red" }, { text: "黄", background: "yellow" }, { text: "自由な色", color: "#c1512f" }, { text: "茶の背景", color: "#010203", background: "brown" }]);

    // ---- 9) クリップボードのブロック(PR6): エディタの中のコピー・貼り付けの `blocks` は 2.0 の木(形式名 doc-editor-blocks はそのまま。version 2) ----
    const clipDoc = () => ({ pages: [{ id: "K", title: "クリップボード", blocks: [
      { id: "n1", type: "numbered", text: "一つ目" },
      { id: "c1", type: "paragraph", text: "一つ目の子", indent: 1 },
      { id: "n2", type: "numbered", text: "二つ目" },
      { id: "s1", type: "bullet", text: "2段飛ばした子", indent: 3 },
      { id: "t1", type: "toggle", text: "トグル" },
      { id: "L1", type: "paragraph", text: "左", indent: 1, columnGroup: "cg", columnIndex: 0, columnWidth: 1 },
      { id: "L2", type: "bullet", text: "左の子", indent: 2, columnGroup: "cg", columnIndex: 0, columnWidth: 1 },
      { id: "R1", type: "paragraph", text: "右(列の先頭を飛ばす)", indent: 3, columnGroup: "cg", columnIndex: 1, columnWidth: 2 },
      { id: "a1", type: "paragraph", text: "トグルの子(飛ばし)", indent: 3 },
      { id: "f1", type: "paragraph", text: "太字と赤と自由な色と黄の背景と`x`と式 $$a^2$$", html: '<b>太字</b>と<span style="color: rgb(193, 63, 47);">赤</span>と<span style="color: rgb(193, 81, 47);">自由な色</span>と<span style="background-color: rgb(255, 241, 168);">黄の背景</span>と<code class="inline-code" data-code="x">x</code>と式 <span class="inline-math" data-tex="a^2"></span>' },
      { id: "f2", type: "paragraph", text: "表1と2026年11月30日", html: '<span class="figure-ref" data-ref="tb1">表1</span>と<span class="date-mention" data-date="2026-11-30">2026年11月30日</span>' },
      { id: "g1", type: "heading3", text: "緑の見出し", color: "green" },
      { id: "g2", type: "callout", text: "自由な背景の呼び出し", bgColor: "#12ab34", icon: "⚠️" },
      { id: "g3", type: "numbered", text: "続きの番号", listStyle: "decimal" },
    ] }, { id: "T", title: "表の置き場", blocks: [] }], fonts: [], attachments: [] });
    const clipFns = await page.evaluate((literal) => {
      const fmt = window.SingleHtmlFormat;
      const copy = (value) => JSON.parse(JSON.stringify(value));
      const doc = copy(literal);
      doc.pages[0].blocks.push({ id: "tb1", type: "table", caption: "参照される表", rows: [[{ text: "x" }]] });
      const blocks = doc.pages[0].blocks.filter((block) => block.id !== "tb1");
      const json = fmt.clipboardJsonOf({ documentId: "d", blocks: copy(blocks), attachments: [], pageTitles: {} }, doc);
      const parsed = JSON.parse(json);
      const back = fmt.clipboardPayloadOf(json, doc).blocks;
      const layout = (list) => {
        const groups = new Map();
        return list.map((block) => {
          if (block.columnGroup && !groups.has(block.columnGroup)) groups.set(block.columnGroup, "g" + groups.size);
          return [block.type, block.indent || 0, block.columnGroup ? groups.get(block.columnGroup) : "", block.columnIndex ?? "", block.columnWidth ?? ""].join(":");
        }).join(" ");
      };
      const ctx = { pageIds: new Set(), blockIds: new Set(["tb1"]), fonts: [] };
      const rich = (list) => JSON.stringify(list.map((block) => [block.text, block.html ? fmt.format2TextOfInlineHtml(block.html, ctx) : "", block.color || "", block.bgColor || "", block.icon || "", block.listStyle || ""]));
      const markers = (list) => [...fmt.numberedListMarkers(list).values()].join(" ");
      const old = fmt.clipboardPayloadOf(JSON.stringify({ format: "doc-editor-blocks", version: 1, documentId: "d", blocks: copy(blocks), attachments: [], pageTitles: {} }), doc);
      const none = fmt.clipboardPayloadOf(json.replace('"doc-editor-blocks"', '"other"'), doc);
      return {
        version: parsed.version, format: parsed.format, topTypes: parsed.blocks.map((block) => block.type + (block.children ? "+" : "") + (block.extraIndent ? "x" + block.extraIndent : "")),
        noOldNames: !/"(indent|columnGroup|columnIndex|html)":/.test(JSON.stringify(parsed.blocks)),
        shape: { runs: JSON.stringify(parsed.blocks).includes('{"text":"太字","bold":true}'), free: JSON.stringify(parsed.blocks).includes('"color":"#c1512f"'), red: JSON.stringify(parsed.blocks).includes('"color":"red"'),
          bg: JSON.stringify(parsed.blocks).includes('"background":"yellow"'), part: JSON.stringify(parsed.blocks).includes('{"ref":"tb1"}') && JSON.stringify(parsed.blocks).includes('{"date":"2026-11-30"}'),
          columns: JSON.stringify(parsed.blocks).includes('"type":"columns"'), freeBg: JSON.stringify(parsed.blocks).includes('"background":"#12ab34"') },
        layoutBefore: layout(blocks), layoutAfter: layout(back), richBefore: rich(blocks), richAfter: rich(back),
        markersBefore: markers(blocks), markersAfter: markers(back), oldCount: old?.blocks.length, noneIsNull: none === null, count: [blocks.length, back.length],
      };
    }, clipDoc());
    // 版は保存形式の版の文字列(Issue #282。新しい版でコピーしたブロックを見分けるため)。
    result.format2ClipboardIs20 = clipFns.version === FORMAT_VERSION && clipFns.format === "doc-editor-blocks" && clipFns.noOldNames
      && Object.values(clipFns.shape).every(Boolean) && clipFns.topTypes.join(",") === "numbered+,numbered+,toggle+,paragraph,paragraph,heading3,callout,numbered";
    result.format2ClipboardRoundTrip = clipFns.count[0] === clipFns.count[1] && clipFns.layoutBefore === clipFns.layoutAfter && clipFns.richBefore === clipFns.richAfter
      && clipFns.markersBefore === clipFns.markersAfter && clipFns.oldCount === clipFns.count[0] && clipFns.noneIsNull;
    result.format2ClipboardFnEvidence = JSON.stringify(clipFns);
    const clipFile = join(DOWNLOADS, "format2-clip.html");
    const clipLiteral = clipDoc();
    clipLiteral.pages[0].blocks.push({ id: "tb1", type: "table", caption: "参照される表", rows: [[{ text: "x" }]] }, { id: "e1", type: "paragraph", text: "" });
    await writeFile(clipFile, await page.evaluate((literal) => window.SingleHtmlFormat.buildPortableHtml(literal), clipLiteral), "utf8");
    await openFile(clipFile, "クリップボード");
    const pasted = await page.evaluate(async () => {
      const fmt = window.SingleHtmlFormat;
      const before = window.__docEditorPages.documentCopy().pages[0].blocks;
      const source = before.filter((block) => block.id !== "tb1" && block.id !== "e1");
      const payload = { documentId: "other-document", blocks: JSON.parse(JSON.stringify(source)), attachments: [], pageTitles: {} };
      const json = fmt.clipboardJsonOf(payload, window.__docEditorPages.documentCopy());
      const empty = [...document.querySelectorAll("#blocks .block")].find((row) => row.dataset.id === "e1")?.querySelector(".block-content");
      empty.click();
      const transfer = new DataTransfer();
      transfer.setData("application/x-doc-editor-blocks+json", json);
      empty.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }));
      await new Promise((resolve) => setTimeout(resolve, 500));
      const after = window.__docEditorPages.documentCopy().pages[0].blocks;
      const knownIds = new Set(before.map((block) => block.id));
      const added = after.filter((block) => !knownIds.has(block.id));
      const layout = (list) => {
        const groups = new Map();
        return list.map((block) => {
          if (block.columnGroup && !groups.has(block.columnGroup)) groups.set(block.columnGroup, "g" + groups.size);
          return [block.type, block.indent || 0, block.columnGroup ? groups.get(block.columnGroup) : "", block.columnIndex ?? "", block.columnWidth ?? ""].join(":");
        }).join(" ");
      };
      const ctx = { pageIds: new Set(), blockIds: new Set(["tb1"]), fonts: [] };
      const rich = (list) => JSON.stringify(list.map((block) => [block.text, block.html ? fmt.format2TextOfInlineHtml(block.html, ctx) : "", block.color || "", block.bgColor || "", block.icon || "", block.listStyle || ""]));
      const markers = (list) => [...fmt.numberedListMarkers(list).values()].join(" ");
      return { sourceCount: source.length, addedCount: added.length, layoutBefore: layout(source), layoutAfter: layout(added), richBefore: rich(source), richAfter: rich(added),
        freshIds: added.every((block) => !source.some((original) => original.id === block.id)), tableKept: after.some((block) => block.id === "tb1"),
        refText: added.find((block) => /表1/.test(block.text))?.text };
    });
    result.format2ClipboardPastesInApp = pasted.sourceCount === pasted.addedCount && pasted.layoutBefore === pasted.layoutAfter && pasted.richBefore === pasted.richAfter
      && pasted.freshIds && pasted.tableKept && pasted.refText === "表1と2026年11月30日";
    result.format2ClipboardAppEvidence = JSON.stringify(pasted);

    result.format2NoPageErrors = errors.length === 0;
    result.format2PageErrors = JSON.stringify(errors.slice(0, 5));
  } finally {
    await page.close();
  }
  return result;
}
