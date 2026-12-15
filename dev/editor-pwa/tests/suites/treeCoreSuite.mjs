// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { PORT } from "../lib.mjs";

// ---- 木の核(render-unify ②-1。docs/render-unify-design.md §6.2・§6.3) ----
export default async function treeCoreSuite({ context }) {
  const page = await context.newPage();
  const result = {};
  try {
    await page.goto("http://127.0.0.1:" + PORT + "/");
    await page.waitForSelector("#blocks .block-content");
    const outcome = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      let seed = 12345;
      const random = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      const types = ["paragraph", "bullet", "numbered", "toggle", "heading2", "todo"];
      const makeFlat = (count) => {
        const blocks = [];
        let group = null;
        let column = 0;
        for (let i = 0; i < count; i++) {
          const block = { id: "b" + i, type: types[Math.floor(random() * types.length)], text: "t" + i };
          const depth = Math.floor(random() * 4) === 0 ? Math.floor(random() * 6) : Math.floor(random() * 3);
          if (depth) block.indent = depth;
          if (group && random() < 0.6) {
            if (random() < 0.3) column += 1;
            Object.assign(block, { columnGroup: group, columnIndex: column, columnWidth: column === 1 ? 2 : 1 });
          } else if (random() < 0.08) {
            group = "g" + i;
            column = 0;
            Object.assign(block, { columnGroup: group, columnIndex: 0, columnWidth: 1 });
          } else {
            group = null;
          }
          if (block.type === "toggle" && random() < 0.3) block.open = false;
          blocks.push(block);
        }
        return fmt.normalizeBlockTree(blocks);
      };
      const shape = (blocks) => blocks.map((block) => [block.id, block.indent || 0, block.columnGroup || "", block.columnGroup ? block.columnIndex || 0 : -1, block.columnGroup ? block.columnWidth : 0].join(":")).join(" ");
      const copyFlat = (blocks) => JSON.parse(JSON.stringify(blocks));
      const failures = { roundTrip: [], formRoundTrip: [], derived: [], order: [] };
      for (let trial = 0; trial < 60; trial++) {
        const flat = makeFlat(10 + Math.floor(random() * 50));
        const literal = copyFlat(flat);
        const before = shape(flat);
        const objects = [...flat];
        const roots = fmt.treeOfFlatBlocks(flat);
        const view = fmt.flatCopiesOf(roots);
        if (shape(view) !== before || view.some((block, index) => block.id !== objects[index].id)) failures.roundTrip.push(trial);
        if (fmt.blocksInOrder(roots).some((block, index) => block !== objects[index])) failures.order.push(trial);
        const tree1 = JSON.stringify(roots);
        const again = fmt.treeOfFlatBlocks(fmt.flatCopiesOf(roots));
        if (JSON.stringify(again) !== tree1) failures.formRoundTrip.push(trial);
        const doc = { pages: [{ id: "P", title: "P", blocks: again }], fonts: [], attachments: [] };
        const flatDoc = { pages: [{ id: "P", title: "P", blocks: literal }], fonts: [], attachments: [] };
        const sameFormat2 = JSON.stringify(fmt.format2BlocksOf(again)) === JSON.stringify(fmt.format2BlocksOf(literal));
        const sameMarkers = JSON.stringify([...fmt.numberedListMarkers(again)]) === JSON.stringify([...fmt.numberedListMarkers(literal)]);
        const sameBody = fmt.renderPortableBlocks(again, doc) === fmt.renderPortableBlocks(literal, flatDoc);
        if (!sameFormat2 || !sameMarkers || !sameBody) failures.derived.push(trial + ":" + [sameFormat2, sameMarkers, sameBody].join(","));
      }
      const roots = fmt.treeOfFlatBlocks(fmt.normalizeBlockTree([{ id: "a", type: "paragraph", text: "a" }, { id: "b", type: "paragraph", text: "b", indent: 1 }]));
      const child = roots[0].children?.[0];
      const treeShape = (nodes) => (nodes || []).map((node) => (node.type === "columns"
        ? node.id + "{" + node.columns.map((column) => column.width + ":" + treeShape(column.blocks)).join("|") + "}" + (node.extraIndent ? "+" + node.extraIndent : "")
        : node.id + (node.extraIndent ? "+" + node.extraIndent : "") + (node.children?.length ? "[" + treeShape(node.children) + "]" : ""))).join(",");
      const toTree = (flat) => fmt.treeOfFlatBlocks(fmt.normalizeBlockTree(flat));
      const ops = ["tab", "shiftTab", "removeOne", "removeSubtree", "keepChildren", "insertAfter", "multiTab", "multiRemove"];
      const coreFailures = [];
      let coreRuns = 0;
      for (let trial = 0; trial < 400; trial++) {
        const flat0 = fmt.flatCopiesOf(toTree(makeFlat(5 + Math.floor(random() * 30))));
        const ids = flat0.map((block) => block.id);
        const id = ids[Math.floor(random() * ids.length)];
        const op = ops[Math.floor(random() * ops.length)];
        const many = [...new Set(Array.from({ length: 1 + Math.floor(random() * 4) }, () => ids[Math.floor(random() * ids.length)]))];
        const apply = (records, make) => {
          if (op === "multiTab") return many.forEach((x) => { const r = records.find((q) => q.id === x); r.indent = fmt.clampIndent((r.indent || 0) + 1); });
          if (op === "multiRemove") return many.forEach((x) => { const k = records.findIndex((q) => q.id === x); if (k >= 0) records.splice(k, 1); });
          const i = records.findIndex((r) => r.id === id);
          const count = fmt.subtreeCountOf(records, i);
          if (op === "tab") records[i].indent = fmt.clampIndent((records[i].indent || 0) + 1);
          else if (op === "shiftTab") { if (!(records[i].indent > 0)) return false; records[i].indent -= 1; }
          else if (op === "removeOne") records.splice(i, 1);
          else if (op === "removeSubtree") records.splice(i, count);
          else if (op === "keepChildren") { for (let k = i + 1; k < i + count; k++) records[k].indent = Math.max(0, (records[k].indent || 0) - 1); records.splice(i, 1); }
          else records.splice(i + count, 0, make(records[i]));
        };
        const base = JSON.parse(JSON.stringify(flat0));
        const fresh = (from) => {
          const block = { id: "new", type: "paragraph", text: "" };
          if (from.indent) block.indent = from.indent;
          if (from.columnGroup) Object.assign(block, { columnGroup: from.columnGroup, columnIndex: from.columnIndex, columnWidth: from.columnWidth });
          return block;
        };
        if (apply(base, fresh) === false) continue;
        coreRuns++;
        const expected = treeShape(toTree(base));
        const live = toTree(JSON.parse(JSON.stringify(flat0)));
        fmt.editTree(fmt.treeIndexOf(live), op.startsWith("multi") ? many : id, (w) => apply(w.records, (from) => w.record({ id: "new", type: "paragraph", text: "" }, from.indent || 0, from)));
        if (treeShape(live) !== expected) coreFailures.push(op + " " + id + " " + expected + " / " + treeShape(live));
      }
      return {
        failures,
        core: { runs: coreRuns, failures: coreFailures.slice(0, 5), failed: coreFailures.length },
        accessor: { indent: child?.indent, inJson: JSON.stringify(child).includes("indent"), hasChildren: Array.isArray(roots[0].children) },
      };
    });
    result.treeCoreRoundTripSame = outcome.failures.roundTrip.length === 0 && outcome.failures.order.length === 0;
    result.treeCoreFlatFormRoundTripSame = outcome.failures.formRoundTrip.length === 0;
    result.treeCoreDerivedSameAsFlat = outcome.failures.derived.length === 0;
    result.treeCoreBlocksHaveNoFlatFields = outcome.accessor.indent === undefined && !outcome.accessor.inJson && outcome.accessor.hasChildren;
    result.treeCoreEditSameAsFlat = outcome.core.runs > 300 && outcome.core.failed === 0;
    result.treeCoreEvidence = outcome;

    // ページの本文(木)の並び .blocks を直に回すのは、決めた関数だけ(docs/render-unify-design.md §6.8 の 1)。木の page.blocks は一番上の段だけなので、直に回すと子(入れ子・トグル・段組みの中)を静かに見落とす。
    const ALLOWED = new Set([
      "app.js:withSuggestionGhosts", "app.js:fileContentOf", "app.js:suggestModeContentPages", "app.js:applyExternalChange", "app.js:externalContentChanges", "app.js:replaceDocument",
      "app.js:restoreFromTrash", "app.js:snapshotDocument", "app.js:pageFromSnapshot", "app.js:reusableObjects", "app.js:sameSnapshot",
      "app.js:unitRenderKey", "app.js:unitObjects", "app.js:renderBlockRows", "app.js:blocksPlainText", "app.js:writeBlockClipboard",
      "app.js:blocksFromNotionClipboard", "app.js:pasteBlocks", "app.js:incorporateExternalDocument", "app.js:onBlockClipboardCopy",
      "document-check.js:check", "document-check.js:collect",
      "document-format.js:flatDocumentOf", "document-format.js:format2TrashOf", "document-format.js:clipboardPayloadOf",
    ]);
    const { readFileSync } = await import("node:fs");
    const RE = /\.blocks\??\.(forEach|map|filter|some|every|find|findIndex|flatMap|reduce|slice|length|splice|push|indexOf|at)\b|\.blocks \|\| \[\]\)\.(forEach|map|filter|some|every|find|findIndex|flatMap|reduce|slice|length)/;
    const offenders = [];
    for (const file of ["app.js", "document-check.js", "document-format.js"]) {
      let fn = "(top)";
      readFileSync("editor-pwa/" + file, "utf8").replace(/\r\n/g, "\n").split("\n").forEach((line, index) => {
        const head = /^ {2,4}(?:async )?function (\w+)\(/.exec(line);
        if (head) fn = head[1];
        if (RE.test(line) && !/^\s*\/\//.test(line) && !ALLOWED.has(file + ":" + fn)) offenders.push(file + ":" + (index + 1) + " " + fn);
      });
    }
    result.treeCoreNoDirectBlocksLoop = offenders.length === 0;
    if (offenders.length) result.treeCoreDirectBlocksLoopEvidence = offenders;
  } finally {
    await page.close();
  }
  return result;
}
