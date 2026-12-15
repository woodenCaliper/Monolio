// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper

// ---- ランダムな文書の生成器(性質テスト。Issue #330) ----
// 保存→開き直しの往復を、人が考えていない組み合わせで確かめるための、小さな自前の生成器(依存を足さない。CLAUDE.md 10)。
// 同じ種(seed)からは必ず同じ文書を作る(落ちた例を種で再現できる)。作るのはエディタの中の形(平らな並び + 字下げ・段組みの印)。
//

export function makeRandom(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (low, high) => low + Math.floor(next() * (high - low + 1));
  const pick = (items) => items[Math.floor(next() * items.length)];
  const chance = (p) => next() < p;
  return { next, int, pick, chance };
}

const MAX_INDENT = 20;
const MAX_COLUMNS = 8;

const PIECES = [
  "a", "本文", "テスト", "x", " ", "  ", "<", ">", "&", "&amp;", "\"", "'", "</script>", "<!--", "-->", "<b>", "\\", "\\n",
  "\n", "😀", "👨‍👩‍👧", "\u00a0", "\u200b", "é", "${x}", "{}", "[]", "=1+1", "#", "*", "_", "$", "%", "\t",
];
const RICH_TYPES = [
  "paragraph", "paragraph", "paragraph", "heading1", "heading2", "heading3", "heading4", "heading5",
  "toggleHeading1", "toggleHeading2", "toggleHeading3", "toggleHeading4", "toggleHeading5",
  "bullet", "bullet", "numbered", "numbered", "todo", "toggle", "toggle", "quote", "callout",
];
const OTHER_TYPES = ["code", "math", "mermaid", "chart", "table", "table", "attachment", "divider", "pagebreak", "toc"];
const PALETTE = ["gray", "brown", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "red"];

export function randomDocument(seed, options = {}) {
  const { overLimit = true, maxBlocks = 18 } = options;
  const r = makeRandom(seed);
  let serial = 0;
  const id = (prefix) => prefix + "-" + seed.toString(36) + "-" + (serial += 1);

  const plainText = (allowEmpty = true) => {
    if (allowEmpty && r.chance(0.08)) return "";
    const count = r.int(1, 5);
    let text = "";
    for (let index = 0; index < count; index++) text += r.pick(PIECES);
    return text;
  };
  // 書式つきの本文(エディタの中の html)。文字は HTML の書き方に直して入れる。
  const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const richHtml = () => {
    const parts = [];
    const count = r.int(1, 4);
    for (let index = 0; index < count; index++) {
      const text = escape(plainText(false));
      parts.push(r.pick([
        () => text,
        () => "<b>" + text + "</b>",
        () => "<i>" + text + "</i>",
        () => "<u>" + text + "</u>",
        () => "<s>" + text + "</s>",
        () => '<a href="https://example.com/?q=' + r.int(1, 9) + '&amp;x=1">' + text + "</a>",
        () => '<span style="color: #12ab34;">' + text + "</span>",
        () => '<code class="inline-code" data-code="' + text.replace(/"/g, "&quot;") + '">' + text + "</code>",
        () => '<span class="inline-math" data-tex="x^' + r.int(1, 9) + '"></span>',
        () => "<br>",
        // コメントの印(保存形式 2.5)。重なり・ほかの書式の中・行き先の無い id も混ぜる。
        () => '<span class="comment-mark" data-comment="' + r.pick(["cm-1", "cm-2", "cm-1 cm-2", "cm-x"]) + '">' + (r.chance(0.3) ? "<b>" + text + "</b>" : text) + "</span>",
      ])());
    }
    return parts.join("");
  };
  const sourceText = (type) => {
    if (type === "math") return r.pick(["", "x^2", "\\frac{a}{b}", "a < b & c", "\\text{</script>}", "x\n= 1"]);
    if (type === "mermaid") return r.pick(["graph TD\n  A --> B", "graph LR\n  A[\"<b>&</b>\"] --> B[😀]", ""]);
    if (type === "chart") return null; // 表の id が要るので後で決める
    const lines = r.int(1, 3);
    return Array.from({ length: lines }, () => plainText()).join("\n");
  };

  const table = () => {
    const rowCount = r.int(1, 4);
    const columnCount = r.int(1, 4);
    const rows = Array.from({ length: rowCount }, (_, rowIndex) => Array.from({ length: columnCount }, (_, cellIndex) => {
      const text = r.chance(0.25) ? "=" + r.pick(["A1", "1+2", "SUM(A1:A2)", "B" + (rowIndex + 1) + "*2", "A1&\"<\""]) : r.chance(0.3) ? String(r.int(-5, 1000)) : plainText();
      const cell = { text, colSpan: 1, rowSpan: 1 };
      if (r.chance(0.1)) cell.align = r.pick(["left", "center", "right"]);
      if (r.chance(0.08)) cell.numberFormat = r.pick([{ comma: true }, { percent: true, decimals: 1 }, { decimals: 2 }]);
      if (r.chance(0.06)) cell.color = r.pick(["#c13f2f", "#12ab34"]);
      return cell;
    }));
    const taken = rows.map((row) => row.map(() => false));
    const merges = r.int(0, 2);
    for (let tries = 0; tries < merges; tries++) {
      const top = r.int(0, rowCount - 1);
      const left = r.int(0, columnCount - 1);
      const height = r.int(1, rowCount - top);
      const width = r.int(1, columnCount - left);
      if (height * width < 2) continue;
      let free = true;
      for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) if (taken[y][x]) free = false;
      if (!free) continue;
      const origin = rows[top][left];
      origin.rowSpan = height;
      origin.colSpan = width;
      for (let y = top; y < top + height; y++) {
        for (let x = left; x < left + width; x++) {
          taken[y][x] = true;
          if (y !== top || x !== left) rows[y][x] = { text: origin.text, colSpan: 1, rowSpan: 1, covered: true };
        }
      }
    }
    const block = { id: id("t"), type: "table", text: "", rows };
    if (r.chance(0.5)) block.tableHeader = true;
    if (r.chance(0.2)) block.tableHeaderColumn = true;
    if (r.chance(0.3)) block.caption = plainText(false);
    return block;
  };

  const attachmentSpecs = [];
  // 添付は、作ったときは必ずそのブロックが使う(エディタでは添付はブロックと一緒にできる。どこからも使われない添付は保存しない。v221)
  const attachmentBlock = () => {
    let created = null;
    if (!attachmentSpecs.length || r.chance(0.4)) {
      const image = r.chance(0.5);
      attachmentSpecs.push(image
        ? { id: id("att"), name: "画像<" + attachmentSpecs.length + ">.png", mime: "image/png", image: true }
        : { id: id("att"), name: "データ&" + attachmentSpecs.length + ".csv", mime: "text/csv", text: "a,b\n" + plainText() + ",1\n" });
      created = attachmentSpecs[attachmentSpecs.length - 1];
    }
    const spec = created || r.pick(attachmentSpecs);
    const block = { id: id("a"), type: "attachment", text: "", attachmentId: spec.id };
    if (spec.image && r.chance(0.4)) block.imageWidth = r.int(40, 400);
    if (spec.image && r.chance(0.3)) block.imageAlign = r.pick(["left", "center", "right"]);
    if (r.chance(0.3)) block.caption = plainText(false);
    return block;
  };

  const tables = [];
  const oneBlock = (pageIds) => {
    const rich = r.chance(0.65);
    const type = rich ? r.pick(RICH_TYPES) : r.pick(OTHER_TYPES);
    if (type === "table") {
      const block = table();
      tables.push(block.id);
      return block;
    }
    if (type === "attachment") return attachmentBlock();
    if (["divider", "pagebreak", "toc"].includes(type)) return { id: id("b"), type, text: "" };
    if (type === "chart") {
      const target = tables.length ? r.pick(tables) : "none";
      return { id: id("c"), type, text: 'table(id="' + target + '")\nplot(A1:A3, B1:B3, label="' + r.pick(["<", "&", "😀", "x"]) + '")' };
    }
    if (["code", "math", "mermaid"].includes(type)) {
      const block = { id: id("s"), type, text: sourceText(type) };
      if (type === "code" && r.chance(0.5)) block.language = r.pick(["javascript", "python", "html"]);
      if ((type === "mermaid") && r.chance(0.3)) block.caption = plainText(false);
      return block;
    }
    const block = { id: id("b"), type, text: "" };
    if (r.chance(0.4)) {
      block.html = richHtml();
    } else {
      block.text = plainText();
    }
    if (type === "todo" && r.chance(0.5)) block.checked = true;
    if ((type === "toggle" || type.startsWith("toggleHeading")) && r.chance(0.4)) block.open = false;
    if (type === "numbered" && r.chance(0.4)) block.listStyle = r.pick(["nested", "decimal", "alpha", "roman"]);
    if (type === "callout" && r.chance(0.5)) block.icon = r.pick(["⚠️", "📌", "💡"]);
    if (r.chance(0.12)) block.color = r.chance(0.7) ? r.pick(PALETTE) : "#12ab34";
    if (r.chance(0.1)) block.bgColor = r.chance(0.7) ? r.pick(PALETTE) : "#d9c8f5";
    if (pageIds.length && r.chance(0.05)) return { id: id("p"), type: "page", text: "", pageId: r.pick(pageIds) };
    return block;
  };

  const indentStep = () => {
    if (overLimit && r.chance(0.04)) return MAX_INDENT + r.int(1, 10);
    return r.pick([0, 0, 0, 1, 1, 2, 3, 5]);
  };

  const pageCount = r.chance(0.3) ? r.int(2, 3) : 1;
  const pageIds = Array.from({ length: pageCount }, () => id("P"));
  const pages = pageIds.map((pageId, pageIndex) => {
    const blocks = [];
    const blockCount = r.int(1, maxBlocks);
    let previousIndent = 0;
    while (blocks.length < blockCount) {
      if (r.chance(0.12)) {
        const limit = overLimit && r.chance(0.2) ? MAX_COLUMNS + r.int(1, 3) : MAX_COLUMNS;
        const columnCount = r.int(r.chance(0.1) ? 1 : 2, Math.min(limit, r.chance(0.7) ? 3 : limit));
        let columnNumber = 0;
        const groupId = id("g");
        const base = r.chance(0.3) && blocks.length ? Math.min(previousIndent + 1, MAX_INDENT) : 0;
        for (let column = 0; column < columnCount; column++) {
          const width = r.chance(0.5) ? 1 : r.pick([0.5, 1, 2, 3, 1.5]);
          const inColumn = r.int(1, 3);
          for (let index = 0; index < inColumn; index++) {
            const block = oneBlock([]);
            if (block.type === "table" && index === 0 && column === 0 && r.chance(0.5)) block.caption = undefined;
            const indent = base + (index === 0 ? 0 : r.pick([0, 0, 1, 2]));
            if (indent) block.indent = indent;
            block.columnGroup = groupId;
            block.columnIndex = columnNumber;
            block.columnWidth = width;
            blocks.push(block);
          }
          columnNumber += r.chance(0.2) ? r.int(2, 3) : 1;
        }
        previousIndent = base;
        continue;
      }
      const block = oneBlock(pageIds.slice(pageIndex + 1));
      let indent = r.chance(0.5) ? Math.min(previousIndent + indentStep(), overLimit ? 999 : MAX_INDENT) : r.int(0, previousIndent);
      if (blocks.length === 0 && r.chance(0.7)) indent = 0;
      if (!overLimit) indent = Math.min(indent, MAX_INDENT);
      if (indent) block.indent = indent;
      previousIndent = indent;
      blocks.push(block);
    }
    blocks.forEach((block) => Object.keys(block).forEach((key) => block[key] === undefined && delete block[key]));
    pageIds.slice(pageIndex + 1).forEach((child, offset) => {
      if (offset === 0 && r.chance(0.8)) blocks.push({ id: id("pl"), type: "page", text: "", pageId: child });
    });
    const page = { id: pageId, title: pageIndex === 0 ? "性質テスト " + seed : plainText(false) || "p", blocks };
    if (r.chance(0.2)) page.icon = r.pick(["🧪", "📄"]);
    return page;
  });
  const doc = { title: pages[0].title, fonts: [], attachments: [], pages };
  if (r.chance(0.2)) doc.settings = { headingNumbers: r.chance(0.5), smallText: r.chance(0.5) };
  if (r.chance(0.3)) {
    doc.comments = [
      { id: "cm-1", quote: plainText(false), messages: [{ id: "m-1", author: { name: plainText(false), kind: "human" }, createdAt: "2026-12-10T01:00:00.000Z", text: plainText(false) }] },
      { id: "cm-2", block: pages[0].blocks[0]?.id, resolved: r.chance(0.5), messages: [{ id: "m-2", author: { name: "AI", kind: "ai" }, createdAt: "", text: plainText(false) + "\n" + plainText(false) }] },
    ];
  }
  return { doc, attachmentSpecs };
}

// 候補は { doc, attachmentSpecs } の形。fails は async。試す回数に上限を付ける(時間を使いすぎない)。
export async function shrinkDocument(failing, fails, { budget = 300 } = {}) {
  let current = JSON.parse(JSON.stringify(failing));
  let tries = 0;
  const attempt = async (candidate) => {
    if (tries >= budget) return false;
    tries += 1;
    if (await fails(candidate)) {
      current = candidate;
      return true;
    }
    return false;
  };
  const copy = () => JSON.parse(JSON.stringify(current));
  let changed = true;
  while (changed && tries < budget) {
    changed = false;
    for (let pageIndex = current.doc.pages.length - 1; pageIndex >= 1; pageIndex--) {
      const next = copy();
      next.doc.pages.splice(pageIndex, 1);
      if (await attempt(next)) changed = true;
    }
    for (let pageIndex = 0; pageIndex < current.doc.pages.length; pageIndex++) {
      for (let size = Math.ceil(current.doc.pages[pageIndex].blocks.length / 2); size >= 1; size = Math.floor(size / 2)) {
        for (let start = current.doc.pages[pageIndex].blocks.length - size; start >= 0; start -= size) {
          if (current.doc.pages[pageIndex].blocks.length <= 1) break;
          const next = copy();
          next.doc.pages[pageIndex].blocks.splice(start, size);
          if (!next.doc.pages[pageIndex].blocks.length) continue;
          if (await attempt(next)) changed = true;
        }
      }
    }
    for (let pageIndex = 0; pageIndex < current.doc.pages.length; pageIndex++) {
      for (let index = 0; index < current.doc.pages[pageIndex].blocks.length; index++) {
        const block = current.doc.pages[pageIndex].blocks[index];
        for (const key of Object.keys(block)) {
          // 段組みの印は組の全員で外す(1つだけ外すと、組が途中で切れた、アプリでは作れない形になる)
          if (["id", "type", "columnGroup", "columnIndex", "columnWidth"].includes(key)) continue;
          const next = copy();
          const target = next.doc.pages[pageIndex].blocks[index];
          if (key === "indent" && target.indent > 1) target.indent = Math.floor(target.indent / 2);
          else if (key === "rows") continue;
          else if (typeof target[key] === "string" && target[key].length > 1) target[key] = target[key].slice(0, Math.ceil(target[key].length / 2));
          else if (key === "text") target.text = "";
          else delete target[key];
          if (await attempt(next)) changed = true;
        }
        if (block.type !== "paragraph" && !["table", "attachment", "page", "chart"].includes(block.type)) {
          const next = copy();
          next.doc.pages[pageIndex].blocks[index].type = "paragraph";
          if (await attempt(next)) changed = true;
        }
      }
    }
    for (let pageIndex = 0; pageIndex < current.doc.pages.length; pageIndex++) {
      const groups = [...new Set(current.doc.pages[pageIndex].blocks.map((block) => block.columnGroup).filter(Boolean))];
      for (const group of groups) {
        const next = copy();
        next.doc.pages[pageIndex].blocks.forEach((block) => {
          if (block.columnGroup !== group) return;
          delete block.columnGroup;
          delete block.columnIndex;
          delete block.columnWidth;
        });
        if (await attempt(next)) changed = true;
      }
    }
    if (current.doc.settings) {
      const next = copy();
      delete next.doc.settings;
      if (await attempt(next)) changed = true;
    }
  }
  return { ...current, tries };
}
