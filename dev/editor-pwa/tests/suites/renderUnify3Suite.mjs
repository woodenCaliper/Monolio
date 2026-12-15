// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DOWNLOADS, OUT, PORT, openMenu } from "../lib.mjs";
import { blockLook, sameLook } from "../parity.mjs";

// ---- エディタの行の中身を保存HTMLと同じ描き方にする(render-unify ③。docs/render-unify-design.md §7・§7.3) ----
const ALL_TYPES = ["paragraph", "heading1", "heading2", "heading3", "heading4", "heading5", "toggleHeading1", "toggleHeading2", "toggleHeading3",
  "toggleHeading4", "toggleHeading5", "bullet", "numbered", "todo", "toggle", "quote", "callout", "code", "math", "mermaid", "diagram", "chart", "table",
  "attachment", "page", "divider", "pagebreak", "toc"];
export const NOT_YET_UNIFIED = [];
const SAMPLES = ["../docs/sample/monolio-features.html", "../docs/sample/monolio-features.en.html"];

const EDITING_ATTRIBUTES = ["contenteditable", "spellcheck", "data-id", "data-placeholder", "data-heading-number", "data-heading-id", "title", "role",
  "tabindex", "aria-label", "aria-haspopup", "aria-checked", "aria-expanded", "aria-pressed",
  "src", "draggable",
  "data-row", "data-cell", "data-copy-row", "data-copy-cell", "data-db-type", "data-table-row", "data-table-copy", "data-group-key"];
const EDITING_CLASSES = ["block-content", "editor-table"];
// 保存HTMLでもランタイムが足すもの(PDF の枠の iframe と「押すと大きく開く」、入れた印 is-ready)。エディタは同じ形で足すので、比べる前に外す。
// 3D の枠(v345。Issue #336)は、中身(名前の囲み → 絵・道具の帯)をランタイムが mesh-viewer.js で入れ替える(エディタも同じ物で入れ替える)。
const RUNTIME_PARTS = [".pdf-frame > iframe", ".pdf-frame > .pdf-open-hint", ".mesh-frame > *"];
const RUNTIME_CLASSES = ["is-ready", "mesh-viewer", "is-open"];

const ALLOWED_STATE = /:(hover|focus|focus-visible|focus-within|active|empty)\b|::(selection|highlight)|\[data-heading-number\]|\.(selected|sg-[\w-]+|ref-flash|dragging|drop-[\w-]+|search-[\w-]+|source-open|has-error|page-locked|link-open-mode|is-cross-selecting|table-focus[\w-]*|marquee[\w-]*|cell-selected|fill-preview|ref-preview|ck-cell-flash|chart-range-[\w-]+|chart-source-table|table-line-moving|table-editing)\b|\[data-db-type|\[data-table-copy\]/;
const ALLOWED_PROPS = /^(cursor|user-select|-webkit-user-select|caret-color|outline(-.*)?|pointer-events|scroll-margin.*|-webkit-tap-highlight-color|touch-action)$/;

export default async function renderUnify3Suite({ browser }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await context.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", { value: undefined, configurable: true });
    Object.defineProperty(window, "showOpenFilePicker", { value: undefined, configurable: true });
  });
  const fresh = await context.newPage();
  fresh.on("dialog", (dialog) => dialog.accept());
  const pageErrors = [];
  fresh.on("pageerror", (error) => pageErrors.push(String(error)));
  const result = {};
  const openFile = async (path, title) => {
    const chooser = fresh.waitForEvent("filechooser");
    await openMenu(fresh, "file");
    await fresh.locator("#menu-open-document").click();
    await (await chooser).setFiles(path);
    if (title) await fresh.waitForFunction((name) => document.querySelector("#doc-title")?.textContent === name, title, { timeout: 5000 }).catch(() => {});
    await fresh.waitForTimeout(600);
  };
  try {
    await fresh.goto(`http://127.0.0.1:${PORT}/`);
    await fresh.waitForSelector("#blocks .block-content");

    const unifiedTypes = await fresh.evaluate(() => [...window.SingleHtmlFormat.EDITOR_UNIFIED_TYPES]);
    const expectedUnified = ALL_TYPES.filter((type) => !NOT_YET_UNIFIED.includes(type));
    result.notYetUnifiedListCurrent = JSON.stringify([...unifiedTypes].sort()) === JSON.stringify([...expectedUnified].sort());
    result.notYetUnifiedListEvidence = { unifiedTypes, expectedUnified, NOT_YET_UNIFIED };

    const LOOK = [];
    const lookBlocks = [{ id: "p-ref", type: "paragraph", text: "LOOKREF paragraph" }];
    for (const type of unifiedTypes) {
      const id = "look-" + type;
      const needle = "LOOK" + type.toUpperCase();
      const block = { id, type, text: needle + " text" };
      if (type === "todo") Object.assign(block, { checked: true });
      if (type === "page") Object.assign(block, { text: "", pageId: "look-p2" });
      if (["divider", "pagebreak", "toc"].includes(type)) block.text = "";
      if (type === "math") block.text = "x^2+1";
      // グラフ・図は絵を作らずに比べる(保存HTMLの見本は buildPortableHtml で作るので絵が無い。枠と畳んだコードの見た目を見る)。
      if (type === "chart" || type === "mermaid") block.text = "";
      if (type === "diagram") block.text = 'box("a", "A", x=0, y=0)';
      if (type === "table") {
        lookBlocks.push({ id, type, text: "", rows: [[{ text: "LOOKTABLE head" }, { text: "b" }], [{ text: "1" }, { text: "2" }]], tableHeader: true });
        LOOK.push({ type, id, needle: "LOOKTABLE" });
        continue;
      }
      if (type === "attachment") {
        lookBlocks.push({ id, type, text: "", attachmentId: "look-file" }, { id: id + "-img", type, text: "", attachmentId: "look-img" });
        LOOK.push({ type, id, needle: "LOOKFILE" }, { type: "attachment(image)", id: id + "-img", needle: null });
        continue;
      }
      lookBlocks.push(block);
      LOOK.push({ type, id, needle: block.text && !["math", "chart", "mermaid", "diagram"].includes(type) ? needle : null });
      if (fmtRichTypes.includes(type)) {
        lookBlocks.push({ id: id + "-c", type, text: needle + "C colored", color: "red", ...(type === "todo" ? { checked: false } : {}) });
        LOOK.push({ type: type + "(red)", id: id + "-c", needle: needle + "C" });
      }
    }
    const lookDoc = {
      title: "Look", pages: [{ id: "look-p1", title: "Look", blocks: [...lookBlocks, { id: "h-x", type: "heading2", text: "LOOKHEAD" }] },
        { id: "look-p2", title: "LOOKPAGE target", blocks: [{ id: "p2a", type: "paragraph", text: "second" }] }],
    };
    const lookPath = join(OUT, "render-unify3-look.html");
    await writeFile(lookPath, await fresh.evaluate(async (literal) => {
      const canvas = document.createElement("canvas");
      canvas.width = 120;
      canvas.height = 60;
      canvas.getContext("2d").fillRect(0, 0, 120, 60);
      const png = await new Promise((done) => canvas.toBlob(done, "image/png"));
      literal.attachments = [
        await window.SingleHtmlFormat.fileToAttachment(new File(["look"], "LOOKFILE.txt", { type: "text/plain" }), "look-file"),
        await window.SingleHtmlFormat.fileToAttachment(new File([png], "LOOKIMG.png", { type: "image/png" }), "look-img"),
      ];
      return window.SingleHtmlFormat.buildPortableHtml(literal);
    }, lookDoc), "utf8");

    const compared = {};
    const mismatches = [];
    const bodyViolations = new Set();
    let checkedElements = 0;
    for (const file of [...SAMPLES, lookPath]) {
      await openFile(resolve(file));
      const pageTitles = await fresh.evaluate(() => window.__docEditorPages.manifestCopy().pages.map((item) => item.title));
      for (const title of pageTitles) {
        await fresh.evaluate((name) => {
          [...document.querySelectorAll("#page-tree .doc-page-tree-item")].find((node) => node.textContent.trim().endsWith(name))?.click();
        }, title);
        await fresh.waitForFunction((name) => document.querySelector("#doc-title")?.textContent === name, title, { timeout: 4000 }).catch(() => {});
        await fresh.waitForTimeout(150);
        const found = await fresh.evaluate(({ unified, attrs, classes, runtimeParts, runtimeClasses, stateSource, propsSource }) => {
          const out = { rows: [], violations: [], checked: 0 };
          const strip = (root) => {
            const copy = root.cloneNode(true);
            copy.querySelectorAll(runtimeParts.join(",")).forEach((node) => node.remove());
            // 作図の画像の絵(href)は、img の src と同じく、描いたあとに添付から入れる(保存HTMLでは開いたときにランタイムが入れる。Issue #372)。
            copy.querySelectorAll("image[data-attachment-image]").forEach((node) => node.removeAttribute("href"));
            for (const node of [copy, ...copy.querySelectorAll("*:not(svg, svg *)")]) {
              attrs.forEach((name) => node.removeAttribute(name));
              [...classes, ...runtimeClasses].forEach((name) => node.classList?.remove(name));
              if (node.getAttribute("class") === "") node.removeAttribute("class");
            }
            return copy.innerHTML;
          };
          const normal = (html) => {
            const template = document.createElement("template");
            template.innerHTML = html;
            // 見出しの番号はエディタでは芯の外の印(data-heading-number)なので、保存HTMLの番号の span は外して比べる(§2 の 6)。
            template.content.querySelectorAll(".heading-number").forEach((node) => node.remove());
            // 錨の id はエディタでは外す(エディタの部品の id と重ならないように。renderUnifiedBody)。
            template.content.querySelectorAll("[id]:not(svg, svg *)").forEach((node) => node.removeAttribute("id"));
            template.content.querySelectorAll("*:not(svg, svg *)").forEach((node) => attrs.forEach((name) => node.removeAttribute(name)));
            const holder = document.createElement("div");
            holder.append(template.content);
            return holder.innerHTML;
          };
          // PDF をその場で表示できない環境(navigator.pdfViewerEnabled が false。Linux のテストの Chromium など)では、保存HTMLも開いたときに
          // ランタイムが枠を「表示できません」の知らせに置き換える(document-format.js のランタイムの markUnplayable)。エディタは初めからその形で描くので、
          // 保存HTMLの側にも同じ置き換えを当ててから比べる(当てないと、環境のせいで違って見える。表示できる環境では何もしない)。
          const asSavedRuntime = (html) => {
            // 3D の枠(v345)は、保存HTMLでもランタイムが中身(名前の囲み)を mesh-viewer.js の絵・帯に入れ替える。エディタの側の中身は
            // RUNTIME_PARTS で外すので、こちらも中身を外してそろえる
            if (html.includes("data-attachment-mesh")) {
              const template = document.createElement("template");
              template.innerHTML = html;
              template.content.querySelectorAll("[data-attachment-mesh]").forEach((holder) => holder.replaceChildren());
              const holder = document.createElement("div");
              holder.append(template.content);
              html = holder.innerHTML;
            }
            if (navigator.pdfViewerEnabled !== false || !html.includes("data-attachment-pdf")) return html;
            const template = document.createElement("template");
            template.innerHTML = html;
            template.content.querySelectorAll("[data-attachment-pdf]").forEach((holder) => {
              holder.closest("figure")?.classList.add("is-unplayable");
              const note = document.createElement("div");
              note.className = "video-unplayable";
              note.textContent = holder.dataset.unplayable || "この環境では再生できませんでした。";
              holder.replaceWith(note);
            });
            const holder = document.createElement("div");
            holder.append(template.content);
            return holder.innerHTML;
          };
          for (const row of document.querySelectorAll("#blocks .block[data-id]")) {
            const type = [...row.classList].find((name) => name.startsWith("type-"))?.slice(5);
            if (!unified.includes(type)) continue;
            if ([...row.classList].some((name) => name.startsWith("sg-")) || row.querySelector(".sg-text, [data-sg-leaf]")) continue;
            const body = row.querySelector(":scope > .block-body");
            const editor = body ? strip(body) : null;
            const saved = normal(asSavedRuntime(window.__docEditorPages.portableBlockHtml(row.dataset.id) || ""));
            out.rows.push({ id: row.dataset.id, type, same: editor !== null && editor === normal(editor) && normal(editor) === saved, editor, saved });
          }
          const sheet = [...document.styleSheets].find((item) => /style\.css/.test(item.href || ""));
          const rules = [];
          const walk = (list) => {
            for (const rule of list) {
              if (rule instanceof CSSMediaRule) {
                if (matchMedia(rule.conditionText).matches) walk(rule.cssRules);
              } else if (rule instanceof CSSStyleRule) rules.push(rule);
            }
          };
          walk(sheet.cssRules);
          const state = new RegExp(stateSource);
          const okProp = new RegExp(propsSource);
          const elements = [...document.querySelectorAll("#blocks .block-body, #blocks .block-body *")];
          out.checked = elements.length;
          for (const rule of rules) {
            const props = [...rule.style].filter((name) => !okProp.test(name));
            if (!props.length) continue;
            const parts = [];
            let depth = 0;
            let from = 0;
            const text = rule.selectorText;
            for (let at = 0; at < text.length; at += 1) {
              if (text[at] === "(") depth += 1;
              else if (text[at] === ")") depth -= 1;
              else if (text[at] === "," && depth === 0) {
                parts.push(text.slice(from, at).trim());
                from = at + 1;
              }
            }
            parts.push(text.slice(from).trim());
            for (const part of parts) {
              if (state.test(part) || part === "*") continue;
              const plain = part.replace(/::?(before|after|marker|placeholder)\b/g, "");
              let hit = null;
              try {
                hit = elements.find((node) => node.matches(plain));
              } catch {
                continue;
              }
              if (hit) out.violations.push(part + " {" + props.join(",") + "} → " + hit.nodeName.toLowerCase() + "." + [...hit.classList].join("."));
            }
          }
          return out;
        }, { unified: unifiedTypes, attrs: EDITING_ATTRIBUTES, classes: EDITING_CLASSES, runtimeParts: RUNTIME_PARTS, runtimeClasses: RUNTIME_CLASSES, stateSource: ALLOWED_STATE.source, propsSource: ALLOWED_PROPS.source });
        checkedElements += found.checked;
        found.violations.forEach((text) => bodyViolations.add(text));
        for (const row of found.rows) {
          compared[row.type] = (compared[row.type] || 0) + 1;
          if (!row.same && mismatches.length < 12) mismatches.push({ file, page: title, ...row });
        }
      }
    }
    const missingTypes = unifiedTypes.filter((type) => !compared[type]);
    result.unifiedRowsMatchSaved = mismatches.length === 0 && missingTypes.length === 0;
    result.unifiedRowsEvidence = { compared, missingTypes, mismatches };
    result.styleCssLeavesBodyAlone = bodyViolations.size === 0 && (unifiedTypes.length === 0 || checkedElements > 0);
    result.styleCssLeavesBodyAloneEvidence = { checkedElements, violations: [...bodyViolations].slice(0, 40) };

    const looks = {};
    if (LOOK.length) {
      await openFile(lookPath, "Look");
      const download = fresh.waitForEvent("download");
      await fresh.keyboard.press("Control+s");
      const savedPath = join(DOWNLOADS, "render-unify3-look-saved.html");
      await (await download).saveAs(savedPath);
      const savedPage = await context.newPage();
      for (const width of [1280, 800]) {
        await fresh.setViewportSize({ width, height: 900 });
        await savedPage.setViewportSize({ width, height: 900 });
        await openFile(lookPath, "Look");
        await savedPage.goto("file:///" + savedPath.replaceAll("\\", "/"));
        await savedPage.waitForTimeout(300);
        for (const item of LOOK) {
          const editor = await blockLook(fresh, { editor: true, id: item.id, needle: item.needle, type: item.type });
          const saved = await blockLook(savedPage, { editor: false, id: item.id, needle: item.needle, type: item.type });
          looks[width + " " + item.type] = sameLook(editor, saved);
        }
      }
      await savedPage.close();
      await fresh.setViewportSize({ width: 1280, height: 900 });
    }
    const lookDiffs = Object.fromEntries(Object.entries(looks).filter(([, look]) => !look.same).map(([key, look]) => [key, look.diff.slice(0, 8)]));

    const columnsLook = async (page, editor) => page.evaluate((isEditor) => {
      const layout = document.querySelector(isEditor ? "#blocks .doc-columns" : "main .doc-columns");
      const second = isEditor ? layout?.querySelectorAll(":scope > .doc-column")[1] : layout?.querySelectorAll(":scope > .doc-column")[1];
      if (!layout || !second) return null;
      const style = getComputedStyle(second);
      return { display: getComputedStyle(layout).display, gap: style.marginTop + " " + style.paddingTop + " " + style.borderTopWidth + " " + style.borderTopColor };
    }, editor);
    const columnStack = {};
    const samplePage = await context.newPage();
    await openFile(resolve(SAMPLES[0]));
    await samplePage.goto("file:///" + resolve(SAMPLES[0]).replaceAll("\\", "/"));
    for (const width of [701, 699]) {
      await fresh.setViewportSize({ width, height: 900 });
      await samplePage.setViewportSize({ width, height: 900 });
      await fresh.waitForTimeout(150);
      columnStack[width] = { editor: await columnsLook(fresh, true), saved: await columnsLook(samplePage, false) };
    }
    await samplePage.close();
    await fresh.setViewportSize({ width: 1280, height: 900 });
    result.columnsStackAtSameWidth = Boolean(columnStack[701].editor) && columnStack[701].editor.display === "grid" && columnStack[701].saved?.display === "grid"
      && columnStack[699].editor?.display === "block" && columnStack[699].saved?.display === "block" && columnStack[699].editor.gap === columnStack[699].saved.gap;
    result.columnsStackEvidence = columnStack;

    const columnsUnified = (page, editor) => page.evaluate((isEditor) => {
      const scope = isEditor ? document.querySelector("#blocks") : document.querySelector("section.doc-page.is-current") || document.querySelector("main");
      const layout = [...scope.querySelectorAll(".doc-columns")].find((node) => node.querySelectorAll(":scope > .doc-column").length >= 2);
      const ref = isEditor ? scope.querySelector(":scope > .block-node > .block.type-paragraph > .block-body > p") : scope.querySelector(":scope > p");
      if (!layout || !ref) return null;
      const textLeft = (root) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (node) => (node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
        const node = walker.nextNode();
        if (!node) return null;
        const range = document.createRange();
        range.setStart(node, node.nodeValue.search(/\S/));
        range.setEnd(node, node.nodeValue.search(/\S/) + 1);
        return range.getBoundingClientRect().left;
      };
      const refLeft = textLeft(ref);
      const columns = [...layout.querySelectorAll(":scope > .doc-column")];
      const style = getComputedStyle(layout);
      const children = [...layout.children].map((node) => node.classList.contains("doc-column") ? "column" : node.className);
      return {
        tag: layout.tagName,
        template: layout.style.gridTemplateColumns,
        display: style.display,
        columnGap: style.columnGap,
        alignItems: style.alignItems,
        columnsAdjacent: children.slice(0, columns.length).every((name) => name === "column"),
        columns: columns.map((column, index) => {
          const rect = column.getBoundingClientRect();
          const next = columns[index + 1]?.getBoundingClientRect();
          return { className: column.className, minWidth: getComputedStyle(column).minWidth, gapToNext: next ? Math.round(next.left - rect.right) : null, textFromRef: Math.round(textLeft(column) - refLeft - (index ? rect.left - columns[0].getBoundingClientRect().left : 0)) };
        }),
      };
    }, editor);
    await openFile(resolve(SAMPLES[0]));
    await fresh.evaluate(() => document.querySelector("#page-tree .doc-page-tree-item")?.click());
    const columnsPage = await context.newPage();
    await columnsPage.goto("file:///" + resolve(SAMPLES[0]).replaceAll("\\", "/"));
    await fresh.waitForTimeout(300);
    const columnsShape = { editor: await columnsUnified(fresh, true), saved: await columnsUnified(columnsPage, false) };
    await columnsPage.close();
    result.columnsSameElementsAndRules = Boolean(columnsShape.editor) && columnsShape.editor.columns.length >= 2 && columnsShape.editor.columnsAdjacent
      && JSON.stringify(columnsShape.editor) === JSON.stringify(columnsShape.saved);
    result.columnsShapeEvidence = columnsShape;
    const resizerPlaces = await fresh.evaluate(() => [...document.querySelectorAll("#blocks .doc-columns")].flatMap((layout) => {
      const columns = [...layout.querySelectorAll(":scope > .doc-column")].map((column) => column.getBoundingClientRect());
      return [...layout.querySelectorAll(":scope > .column-resizer")].map((resizer, index) => {
        const rect = resizer.getBoundingClientRect();
        return { left: Math.round(rect.left - columns[index].right), right: Math.round(columns[index + 1].left - rect.right), h: Math.round(rect.height - Math.max(columns[index].height, columns[index + 1].height)) };
      });
    }));
    result.columnResizersSitInGaps = resizerPlaces.length > 0 && resizerPlaces.every((place) => place.left === 0 && place.right === 0 && place.h >= 0);
    result.columnResizersEvidence = resizerPlaces.slice(0, 6);

    const frameLook = (page, editor) => page.evaluate((isEditor) => {
      const tree = document.querySelector(isEditor ? "#page-tree" : "#doc-page-tree");
      const cover = isEditor ? document.querySelector(".page-cover:not([hidden])") : [...document.querySelectorAll(".doc-cover")].find((node) => node.getBoundingClientRect().height > 0);
      return { treePosition: tree ? getComputedStyle(tree).position : null, cover: cover ? Math.round(cover.getBoundingClientRect().height) : null };
    }, editor);
    const frame = {};
    const framePage = await context.newPage();
    await openFile(resolve(SAMPLES[0]));
    await fresh.evaluate(() => [...document.querySelectorAll("#page-tree .doc-page-tree-item")].find((node) => node.textContent.includes("付録"))?.click());
    await framePage.goto("file:///" + resolve(SAMPLES[0]).replaceAll("\\", "/"));
    await framePage.evaluate(() => [...document.querySelectorAll("#doc-page-tree a")].find((node) => node.textContent.includes("付録"))?.click());
    for (const width of [901, 899]) {
      await fresh.setViewportSize({ width, height: 900 });
      await framePage.setViewportSize({ width, height: 900 });
      await fresh.waitForTimeout(200);
      frame[width] = { editor: await frameLook(fresh, true), saved: await frameLook(framePage, false) };
    }
    await framePage.close();
    await fresh.setViewportSize({ width: 1280, height: 900 });
    result.pageFrameSameValues = frame[901].editor.treePosition !== "fixed" && frame[901].saved.treePosition !== "fixed"
      && frame[899].editor.treePosition === "fixed" && frame[899].saved.treePosition === "fixed"
      && frame[901].editor.cover > 0 && frame[901].editor.cover === frame[901].saved.cover;
    result.pageFrameEvidence = frame;

    const treeLooks = {};
    const treePage = await context.newPage();
    await openFile(resolve(SAMPLES[0]));
    await treePage.goto("file:///" + resolve(SAMPLES[0]).replaceAll("\\", "/"));
    await fresh.evaluate(() => [...document.querySelectorAll("#page-tree .doc-page-tree-item")].find((node) => node.textContent.includes("付録"))?.click());
    await treePage.evaluate(() => [...document.querySelectorAll("#doc-page-tree .doc-page-tree-item")].find((node) => node.textContent.includes("付録"))?.click());
    for (const width of [1280, 800]) {
      await fresh.setViewportSize({ width, height: 900 });
      await treePage.setViewportSize({ width, height: 900 });
      await fresh.waitForTimeout(200);
      if (width < 900) {
        await fresh.locator("#page-tree-toggle").click();
        await treePage.locator("#doc-page-tree-toggle").click();
      }
      for (const page of [fresh, treePage]) await page.mouse.move(width - 5, 895);
      await fresh.waitForTimeout(300);
      treeLooks[width] = sameTreeLook(await pageTreeLook(fresh, true), await pageTreeLook(treePage, false));
      if (width < 900) {
        await fresh.keyboard.press("Escape");
        await treePage.keyboard.press("Escape");
      }
    }
    const treeMarkup = (page, editor) => page.evaluate((isEditor) => {
      const tree = document.querySelector(isEditor ? "#page-tree" : "#doc-page-tree")?.cloneNode(true);
      if (!tree) return null;
      tree.querySelectorAll(".page-tree-more, .page-tree-trash, .page-tree-lock").forEach((node) => node.remove());
      tree.querySelectorAll("*").forEach((node) => {
        ["draggable", "aria-current", "data-note"].forEach((name) => node.removeAttribute(name));
        if (node.matches(".doc-page-tree-item:not(.is-repeated)")) node.removeAttribute("title");
        node.classList.remove("is-current", "is-locked");
      });
      return tree.innerHTML;
    }, editor);
    const markup = { editor: await treeMarkup(fresh, true), saved: await treeMarkup(treePage, false) };
    result.pageTreeMarkupSame = Boolean(markup.editor) && markup.editor === markup.saved;
    result.pageTreeMarkupEvidence = result.pageTreeMarkupSame ? { length: markup.editor.length } : { editor: markup.editor?.slice(0, 600), saved: markup.saved?.slice(0, 600) };
    await treePage.close();
    await fresh.setViewportSize({ width: 1280, height: 900 });
    result.pageTreeLookSame = Object.values(treeLooks).every((look) => look.same);
    result.pageTreeLookEvidence = Object.fromEntries(Object.entries(treeLooks).map(([width, look]) => [width, { items: look.items, diff: look.diff.slice(0, 12) }]));
    const treeStyle = await styleCssHits(fresh, "#page-tree, #page-tree :is(.doc-page-tree-heading, .doc-page-tree-section, ul, li, .doc-page-tree-item, .doc-page-tree-icon), #page-tree-resizer", FRAME_PROPS);
    result.styleCssLeavesPageTreeAlone = treeStyle.checked > 10 && treeStyle.violations.length === 0;
    result.styleCssLeavesPageTreeAloneEvidence = treeStyle;

    const barParts = (page, editor) => page.evaluate((isEditor) => {
      const pre = isEditor ? "" : "doc-";
      const buttons = ["page-tree-toggle", "page-back", "page-forward"].map((name) => document.getElementById(pre + name));
      const path = document.getElementById(pre + "page-path");
      if (buttons.some((node) => !node) || !path) return null;
      const normal = (node) => {
        const copy = node.cloneNode(true);
        copy.removeAttribute("disabled");
        copy.removeAttribute("aria-expanded");
        copy.id = copy.id.replace(/^doc-/, "");
        if (copy.getAttribute("aria-controls")) copy.setAttribute("aria-controls", copy.getAttribute("aria-controls").replace(/^doc-/, ""));
        return copy.outerHTML;
      };
      const css = (node, names) => Object.fromEntries(names.map((name) => [name, getComputedStyle(node).getPropertyValue(name)]));
      const BUTTON = ["min-width", "min-height", "padding-top", "padding-left", "border-top-width", "border-top-color", "border-radius", "background-color", "color", "font-size", "line-height", "cursor", "opacity"];
      const rect = (node) => { const box = node.getBoundingClientRect(); return { w: Math.round(box.width * 2) / 2, h: Math.round(box.height * 2) / 2 }; };
      const pathParts = [...path.children].map((node) => ({ tag: node.tagName, className: node.className, ...css(node, ["font-size", "font-weight", "color", "margin-left", "margin-right", "text-decoration-line", "flex-shrink"]) }));
      return {
        markup: buttons.map(normal).join(""),
        path: path.innerHTML,
        look: {
          buttons: buttons.map((node) => ({ ...css(node, BUTTON), ...rect(node), icon: rect(node.querySelector("svg")) })),
          path: { ...css(path, ["display", "font-size", "line-height", "padding-left", "white-space", "overflow-x"]), h: rect(path).h },
          pathParts,
        },
      };
    }, editor);
    const barPage = await context.newPage();
    await openFile(resolve(SAMPLES[0]));
    await barPage.goto("file:///" + resolve(SAMPLES[0]).replaceAll("\\", "/"));
    await fresh.evaluate(() => [...document.querySelectorAll("#page-tree .doc-page-tree-item")].find((node) => node.textContent.includes("付録"))?.click());
    await barPage.evaluate(() => [...document.querySelectorAll("#doc-page-tree .doc-page-tree-item")].find((node) => node.textContent.includes("付録"))?.click());
    const bars = {};
    for (const width of [1280, 800]) {
      await fresh.setViewportSize({ width, height: 900 });
      await barPage.setViewportSize({ width, height: 900 });
      for (const page of [fresh, barPage]) await page.mouse.move(width - 5, 895);
      await fresh.waitForTimeout(250);
      bars[width] = { editor: await barParts(fresh, true), saved: await barParts(barPage, false) };
    }
    await barPage.close();
    await fresh.setViewportSize({ width: 1280, height: 900 });
    const barSame = (side) => Boolean(side.editor) && JSON.stringify(side.editor) === JSON.stringify(side.saved);
    result.pageBarSameElementsAndLook = Object.values(bars).every(barSame) && Boolean(bars[1280].editor?.path.includes("doc-page-path-current"));
    result.pageBarEvidence = Object.fromEntries(Object.entries(bars).map(([width, side]) => [width, barSame(side) ? "same" : side]));
    const barStyle = await styleCssHits(fresh, ".doc-page-nav, .doc-page-nav *, #page-path, #page-path *", FRAME_PROPS);
    result.styleCssLeavesPageBarAlone = barStyle.checked >= 6 && barStyle.violations.length === 0;
    result.styleCssLeavesPageBarAloneEvidence = barStyle;

    const headingBar = (page, editor) => page.evaluate(async (isEditor) => {
      const target = isEditor ? document.querySelector("#blocks .block.type-heading2") : document.querySelector("section.doc-page.is-current h3[id^='block-'], main h3[id^='block-']");
      if (target) scrollTo(0, scrollY + target.getBoundingClientRect().top - 10);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      await new Promise((done) => setTimeout(done, 150));
      const bar = document.querySelector(isEditor ? "#heading-path" : ".doc-heading-path");
      if (!bar || bar.hidden || !bar.classList.contains("doc-heading-path")) return null;
      const css = (node, names) => node ? Object.fromEntries(names.map((name) => [name, getComputedStyle(node).getPropertyValue(name)])) : null;
      const shape = [...bar.children].map((node) => node.tagName + (node.className ? "." + node.className : "") + (node.getAttribute("aria-hidden") ? "[aria-hidden]" : ""));
      const TEXT = ["font-size", "font-weight", "color", "margin-left", "margin-right", "padding-top", "padding-left", "border-top-width", "background-color", "min-height", "flex-shrink", "flex-grow", "cursor"];
      return {
        shape: shape.slice(0, 3),
        bar: { ...css(bar, ["position", "display", "height", "font-size", "line-height", "background-color", "border-bottom-width", "border-bottom-color", "box-shadow", "padding-right", "z-index", "white-space"]) },
        first: css(bar.querySelector("button"), TEXT),
        sep: css(bar.querySelector("span"), TEXT),
        last: css(bar.querySelector("button:last-child"), TEXT),
      };
    }, editor);
    const headingPage = await context.newPage();
    await openFile(resolve(SAMPLES[0]));
    await fresh.evaluate(() => document.querySelector("#page-tree .doc-page-tree-item")?.click());
    await headingPage.goto("file:///" + resolve(SAMPLES[0]).replaceAll("\\", "/"));
    await fresh.waitForTimeout(300);
    const headingBars = { editor: await headingBar(fresh, true), saved: await headingBar(headingPage, false) };
    await headingPage.close();
    await fresh.evaluate(() => scrollTo(0, 0));
    result.headingPathSameElementsAndLook = Boolean(headingBars.editor?.first) && headingBars.editor.shape.length === 3 && JSON.stringify(headingBars.editor) === JSON.stringify(headingBars.saved);
    result.headingPathLookEvidence = headingBars;
    const headingStyle = await styleCssHits(fresh, "#heading-path, #heading-path *", FRAME_PROPS);
    result.styleCssLeavesHeadingPathAlone = headingStyle.checked >= 1 && headingStyle.violations.length === 0;
    result.styleCssLeavesHeadingPathAloneEvidence = headingStyle;

    const coreShared = await fresh.evaluate(async () => {
      const fmt = window.SingleHtmlFormat;
      const CORE = ["createPageHistory", "clampPageTreeWidth", "markCurrentPageTreeItems", "syncPageTreeToggle", "togglePageTreePanel", "closePageTreeOverlay",
        "syncPageNavButtons", "attachPageTreeResizer", "showCutPageTreeTitles", "headingPathOf", "placeHeadingPath", "fillHeadingPath"];
      const html = fmt.buildPortableHtml({ pages: [
        { id: "c1", title: "Core", blocks: [{ id: "h", type: "heading1", text: "H" }, { id: "l", type: "page", text: "", pageId: "c2" }] },
        { id: "c2", title: "Core 2", blocks: [{ id: "p", type: "paragraph", text: "x" }] },
      ], fonts: [], attachments: [] });
      const source = (fn) => fn.toString().replace(/\r\n/g, "\n").replace(/^[ \t]*\/\/[^\n]*\n/gm, "");
      const notEmbedded = CORE.filter((name) => typeof fmt[name] !== "function" || !html.includes(source(fmt[name])));
      const app = await (await fetch("./app.js")).text();
      const notCalled = CORE.filter((name) => name !== "syncPageTreeToggle" && !app.includes("fmt." + name + "("));
      const ownCopies = [`"--doc-page-tree-width"`, `classList.toggle("is-overlay-open")`, `classList.toggle("is-collapsed")`, `reachable(-1) < 0`, `"doc-page-tree-resizing"`, `.style.paddingLeft = Math.max(16`]
        .filter((text) => app.includes(text));
      return { notEmbedded, notCalled, ownCopies };
    });
    result.pageRuntimeCoreShared = coreShared.notEmbedded.length === 0 && coreShared.notCalled.length === 0 && coreShared.ownCopies.length === 0;
    result.pageRuntimeCoreEvidence = coreShared;
    result.unifiedLookSame = Object.keys(lookDiffs).length === 0;
    result.unifiedLookEvidence = { measured: Object.keys(looks).length, diffs: lookDiffs };

    const behaviorPath = join(OUT, "render-unify3-behavior.html");
    await writeFile(behaviorPath, await fresh.evaluate((literal) => window.SingleHtmlFormat.buildPortableHtml(literal), {
      title: "Behavior", pages: [{ id: "bp", title: "Behavior", blocks: [
        { id: "tg", type: "toggle", text: "TGTITLE", open: true }, { id: "tgc", type: "paragraph", text: "TGCHILD", indent: 1 },
        { id: "td", type: "todo", text: "TDTEXT", checked: false }, { id: "co", type: "callout", text: "COTEXT" },
      ] }],
    }), "utf8");
    await openFile(behaviorPath, "Behavior");
    const toggleState = () => fresh.evaluate(() => ({
      open: Boolean(document.querySelector('#blocks .block[data-id="tg"] details.toggle[open]')),
      child: Boolean(document.querySelector('#blocks .block-content[data-id="tgc"]')),
      text: document.querySelector('#blocks .block-content[data-id="tg"]')?.textContent,
      caretIn: document.activeElement?.dataset?.id ?? null,
    }));
    await fresh.locator('#blocks .block-content[data-id="tg"]').click({ position: { x: 20, y: 8 } });
    await fresh.waitForTimeout(150);
    const afterClick = await toggleState();
    await fresh.keyboard.press("End");
    await fresh.keyboard.type(" x");
    await fresh.waitForTimeout(200);
    const afterSpace = await toggleState();
    await fresh.locator('#blocks .block[data-id="tg"] .toggle-caret').click();
    await fresh.waitForTimeout(250);
    const afterCaret = await toggleState();
    result.toggleTitleEditsWithoutOpening = afterClick.open && afterClick.child && afterClick.caretIn === "tg"
      && afterSpace.open && afterSpace.child && afterSpace.text === "TGTITLE x" && !afterCaret.open && !afterCaret.child;
    result.toggleTitleEvidence = { afterClick, afterSpace, afterCaret };
    const todoState = () => fresh.evaluate(() => {
      const item = document.querySelector('#blocks .block[data-id="td"] .block-body > p.todo');
      return { done: item?.classList.contains("done"), icon: item?.querySelector(".todo-mark svg")?.dataset.icon, line: item ? getComputedStyle(item).textDecorationLine : null };
    });
    const todoBefore = await todoState();
    await fresh.locator('#blocks .block[data-id="td"] .todo-box').click();
    await fresh.waitForTimeout(200);
    const todoAfter = await todoState();
    result.todoBoxPaintsDrawnMark = todoBefore.done === false && todoBefore.icon === "checkbox" && todoAfter.done === true
      && todoAfter.icon === "checkbox-checked" && todoAfter.line.includes("line-through");
    result.todoBoxEvidence = { todoBefore, todoAfter };
    await fresh.locator('#blocks .block[data-id="co"] .callout-icon').focus();
    await fresh.keyboard.press("Enter");
    await fresh.waitForTimeout(200);
    result.calloutIconOpensPickerByKey = await fresh.evaluate(() => Boolean(document.querySelector("#callout-icon-picker:not([hidden])")));
    await fresh.keyboard.press("Escape");

    // 保存HTMLの本文を木のままたどって書くようにしたとき(③ の後半。② の 6 の残り)、出力が1バイトも変わらないことを、以前の書き方で求めた値(SHA-256)と比べる。本文のブロックの描き方を変えたときは、この値も変わる(理由を確かめて更新する)。
    const TREE_WALK_SHA256 = "6bd33e0b2176f31ab0760fd71432faa61ceb9186b778ec57d94632781db0a761";
    const treeWalk = await fresh.evaluate(async () => {
      const fmt = window.SingleHtmlFormat;
      const types = ["paragraph", "toggle", "toggleHeading2", "bullet", "numbered", "heading1", "quote", "todo"];
      let seed = 7;
      const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
      const flats = [];
      for (let trial = 0; trial < 400; trial += 1) {
        const flat = [];
        let indent = 0;
        const count = 4 + rand(14);
        for (let i = 0; i < count; i += 1) {
          const move = rand(5);
          if (move === 0) indent = Math.max(0, indent - 1 - rand(2));
          else if (move === 1) indent += 1 + rand(2);
          const block = { id: "b" + trial + "_" + i, type: types[rand(types.length)], text: "t" + i, indent };
          if (rand(6) === 0) {
            const group = "g" + trial + "_" + i;
            const cols = 2 + rand(2);
            for (let k = 0; k < cols; k += 1) {
              const members = 1 + rand(3);
              for (let m = 0; m < members; m += 1) flat.push({ id: group + "_" + k + "_" + m, type: types[rand(types.length)], text: "c", indent: indent + rand(2), columnGroup: group, columnIndex: k, columnWidth: 1 + rand(3) });
            }
            continue;
          }
          flat.push(block);
        }
        flats.push(flat);
      }
      const render = (blocks) => fmt.renderPortableBlocks(blocks, { pages: [{ id: "P", title: "P", blocks }], fonts: [], attachments: [] });
      const trees = flats.map((flat) => render(fmt.treeOfFlatBlocks(fmt.normalizeBlockTree(structuredClone(flat)))));
      const raws = flats.map((flat) => render(structuredClone(flat)));
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([...trees, ...raws].join("\u0000")));
      return { hash: [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join(""), columns: trees.filter((html) => html.includes("doc-columns")).length };
    });
    result.portableTreeWalkSameAsFlatOrder = treeWalk.hash === TREE_WALK_SHA256 && treeWalk.columns > 300;
    result.portableTreeWalkEvidence = treeWalk;

    result.renderUnify3NoPageErrors = pageErrors.length === 0;
    result.renderUnify3PageErrorsEvidence = JSON.stringify(pageErrors.slice(0, 5));
    return result;
  } finally {
    await context.close();
  }
}

const fmtRichTypes = ["paragraph", "heading1", "heading2", "heading3", "heading4", "heading5", "toggleHeading1", "toggleHeading2", "toggleHeading3",
  "toggleHeading4", "toggleHeading5", "bullet", "numbered", "todo", "toggle", "quote", "callout"];

// ---- 本文の外の部品(ページ目次・帯・段組みの枠)の見張り(render-unify ③ の 10〜13) ----
// 置き場所(グリッドの列)は画面の組みなので許す。ほかは (b) と同じ(編集の状態のセレクタ・見た目でない性質は許す)。
const FRAME_PROPS = new RegExp(ALLOWED_PROPS.source.replace("^(", "^(grid-(column|row)(-start|-end)?|grid-area|align-self|z-index|"));

// style.css の規則のうち、selector の要素(と ::before・::after)に当たって見た目を書くもの。今の画面の幅で効いている @media の中も見る。
// position: relative は見た目を変えない(中に重ねる道具の置き場)ので許す。
export async function styleCssHits(page, selector, propsPattern, statePattern = ALLOWED_STATE) {
  return page.evaluate(({ selector, propsSource, stateSource }) => {
    const sheet = [...document.styleSheets].find((item) => /style\.css/.test(item.href || ""));
    const rules = [];
    const walk = (list) => {
      for (const rule of list) {
        if (rule instanceof CSSMediaRule) {
          if (matchMedia(rule.conditionText).matches) walk(rule.cssRules);
        } else if (rule instanceof CSSStyleRule) rules.push(rule);
      }
    };
    walk(sheet.cssRules);
    const state = new RegExp(stateSource);
    const okProp = new RegExp(propsSource);
    const elements = [...document.querySelectorAll(selector)];
    const violations = [];
    for (const rule of rules) {
      const props = [...rule.style].filter((name) => !okProp.test(name) && !(name === "position" && rule.style.position === "relative"));
      if (!props.length) continue;
      const parts = [];
      let depth = 0;
      let from = 0;
      const text = rule.selectorText;
      for (let at = 0; at < text.length; at += 1) {
        if (text[at] === "(") depth += 1;
        else if (text[at] === ")") depth -= 1;
        else if (text[at] === "," && depth === 0) {
          parts.push(text.slice(from, at).trim());
          from = at + 1;
        }
      }
      parts.push(text.slice(from).trim());
      for (const part of parts) {
        if (state.test(part) || part === "*") continue;
        const plain = part.replace(/::?(before|after|marker|placeholder)\b/g, "");
        let hit = null;
        try {
          hit = elements.find((node) => node.matches(plain));
        } catch {
          continue;
        }
        if (hit) violations.push(part + " {" + props.join(",") + "} → " + hit.nodeName.toLowerCase() + (hit.id ? "#" + hit.id : "") + "." + [...hit.classList].join("."));
      }
    }
    return { checked: elements.length, violations: violations.slice(0, 30) };
  }, { selector, propsSource: propsPattern.source, stateSource: statePattern.source });
}

const TREE_PROPS = ["font-size", "font-weight", "font-family", "line-height", "color", "background-color", "padding-top", "padding-right", "padding-bottom",
  "padding-left", "border-radius", "min-height", "text-decoration-line", "white-space", "text-overflow"];
export function pageTreeLook(page, editor) {
  return page.evaluate(({ editor, props }) => {
    const tree = document.querySelector(editor ? "#page-tree" : "#doc-page-tree");
    if (!tree || !tree.getClientRects().length) return null;
    const frame = tree.getBoundingClientRect();
    const at = (node) => {
      const rect = node.getBoundingClientRect();
      return { left: Math.round((rect.left - frame.left) * 2) / 2, top: Math.round((rect.top - frame.top) * 2) / 2, w: Math.round(rect.width * 2) / 2, h: Math.round(rect.height * 2) / 2 };
    };
    const css = (node, names, pseudo = null) => {
      const style = getComputedStyle(node, pseudo);
      return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
    };
    const heading = tree.querySelector(".doc-page-tree-heading");
    return {
      tree: { ...css(tree, ["position", "width", "padding-top", "padding-left", "padding-right", "background-color", "border-right-width", "border-right-color", "line-height", "font-size", "font-family", "box-shadow", "overflow-y"]), w: Math.round(frame.width) },
      heading: heading ? { ...css(heading, props), ...at(heading) } : null,
      items: [...tree.querySelectorAll(".doc-page-tree-item")].map((item) => ({ text: item.textContent.trim(), current: item.classList.contains("is-current"), ...css(item, props), ...at(item) })),
      lines: [...tree.querySelectorAll("ul ul > li")].map((li) => ({ ...css(li, ["top", "width", "border-top-color"], "::after"), height: getComputedStyle(li, "::before").height })),
    };
  }, { editor, props: TREE_PROPS });
}
export function sameTreeLook(editor, saved) {
  const diff = [];
  if (!editor || !saved) return { same: false, diff: [editor ? "saved:missing" : "editor:missing"], items: 0 };
  const compare = (label, a, b) => {
    if (!a || !b) {
      if (a !== b) diff.push(label + ":missing");
      return;
    }
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[key] !== b[key]) diff.push(label + "." + key + " " + JSON.stringify(a[key]) + "≠" + JSON.stringify(b[key]));
  };
  compare("tree", editor.tree, saved.tree);
  compare("heading", editor.heading, saved.heading);
  if (editor.items.length !== saved.items.length) diff.push("items.length " + editor.items.length + "≠" + saved.items.length);
  editor.items.forEach((item, index) => compare("item" + index, item, saved.items[index]));
  if (editor.lines.length !== saved.lines.length) diff.push("lines.length " + editor.lines.length + "≠" + saved.lines.length);
  editor.lines.forEach((line, index) => compare("line" + index, line, saved.lines[index]));
  return { same: diff.length === 0 && editor.items.length > 2, diff, items: editor.items.length };
}
