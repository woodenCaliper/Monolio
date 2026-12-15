// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, FONT_FAMILY, FONT_FIXTURE, OUT, PORT, manifestOfHtml, openMenu } from "../lib.mjs";
import { CANON_SOURCE, differences } from "./format2Suite.mjs";

// ---- 保存形式 2.0 の変換で何も落ちないことの見張り(網羅) ----
// 変換が知らない欄・組み合わせがあると黙って落ちる(例: ブロックの文字色と背景色の両方 — v310 で直した。テストではなく点検で見つかった)。
// format2Suite は機能見本で往復を見るが、見本に無い組み合わせは見ない。ここでは:

// 欄の名前のうち、文書の中身ではないもの(DOM の要素を block・cell・page という名前の変数で扱う所)と、保存しない欄(理由つき)。
const NOT_DOCUMENT_FIELDS = {
  block: {
    chartSvg: "グラフの絵。保存HTMLの本文に置き、開くときに本文から拾う(manifest には書かない。描き直せる)",
    mermaidSvg: "Mermaid の図の絵。chartSvg と同じ",
    derived: "1.0 以前のファイルのブロックにあった表示用の写し(計算した値)。取り込み(innerOfLegacyFormat)で捨てる。2.0 は文書の最後の derived.blocks に書く",
    children: "木の欄(render-unify ②。中の文書は木)。テストは平らな見え方(flatDocumentOf)で読むので、字下げ indent・段組みの印として出る(manifest では children)",
    extraIndent: "木の欄(字下げの飛ばし)。children と同じく、平らな見え方では indent として出る(manifest では extraIndent)",
  },
  cell: {
    contentEditable: "DOM(セルの要素)", className: "DOM(セルの要素)",
  },
  page: {
    className: "DOM(ページの要素)",
  },
};

function functionBody(source, name) {
  const start = source.indexOf("\n  function " + name + "(");
  if (start < 0) throw new Error("関数が見つからない: " + name);
  const end = source.indexOf("\n  }\n", start);
  return source.slice(start, end);
}
const namesOf = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);
const arrayLiteral = (source, name) => {
  const match = new RegExp("const " + name + " = (?:new Set\\()?\\[([^\\]]*)\\]").exec(source);
  if (!match) throw new Error("一覧が見つからない: " + name);
  return namesOf(match[1], /"([^"]+)"/g);
};

// 取りこぼし: 欄を「…block.欄 =」の形で書かず、オブジェクトの書き方({ id, type, 新しい欄: … })でだけ作る所は拾えない(報告 / HANDOVER)。
async function coverageFromCode() {
  // 改行は LF にそろえる(Windows の作業フォルダは CRLF。関数の終わりを改行と「  }」で探すため)
  const app = (await readFile("editor-pwa/app.js", "utf8")).replace(/\r\n/g, "\n");
  const fmt = (await readFile("editor-pwa/document-format.js", "utf8")).replace(/\r\n/g, "\n");
  const both = app + "\n" + fmt;
  const blockTypesBody = app.slice(app.indexOf("const blockTypes = ["), app.indexOf("];", app.indexOf("const blockTypes = [")));
  const types = new Set([
    ...namesOf(blockTypesBody, /\btype: "(\w+)"/g),
    ...arrayLiteral(fmt, "RICH_TEXT_BLOCK_TYPES"), ...arrayLiteral(fmt, "FORMAT2_SOURCE_TYPES"), ...arrayLiteral(fmt, "FORMAT2_TEXTLESS_TYPES"),
  ]);
  const blockFields = new Set([
    ...namesOf(both, /\b\w*[bB]lock\.([A-Za-z_]\w*)\s*=(?!=)/g),
    ...namesOf(both, /\bdelete \w*[bB]lock\.([A-Za-z_]\w*)/g),
    ...namesOf(functionBody(fmt, "format2BlockOf"), /\bblock\.([A-Za-z_]\w*)/g),
    ...namesOf(functionBody(fmt, "blockOfFormat2"), /\bblock\.([A-Za-z_]\w*)\s*=(?!=)/g),
    ...namesOf(functionBody(fmt, "sanitizeImportedContent"), /\bblock\.([A-Za-z_]\w*)/g),
  ]);
  const cellFields = new Set([
    ...namesOf(functionBody(fmt, "format2CellOf"), /\bcell\.([A-Za-z_]\w*)/g),
    ...namesOf(functionBody(fmt, "rowsOfFormat2"), /\bout\.([A-Za-z_]\w*)\s*=/g),
    ...namesOf(app, /\b\w*[cC]ell\.([A-Za-z_]\w*)\s*=(?!=)/g),
  ]);
  const pageFields = new Set([
    ...namesOf(functionBody(fmt, "pageOfFormat2"), /\b(\w+):/g),
    ...namesOf(app, /\bpage\.([A-Za-z_]\w*)\s*=(?!=)/g),
  ]);
  // pageOfFormat2 の本体は { id: …, title: …, blocks: …, ...(page.locked …? { locked: true }) } の形。鍵は `名前:` で拾う(値の中の `page.…` は除く)。
  ["ctx", "true"].forEach((name) => pageFields.delete(name));
  const settings = new Set(namesOf(functionBody(fmt, "normalizeDocumentSettings"), /\braw\.([A-Za-z_]\w*)/g));
  const changeFields = new Set(namesOf(functionBody(fmt, "normalizeSuggestionChange"), /\bchange\.([A-Za-z_]\w*)/g));
  const trashBody = functionBody(fmt, "normalizeTrash");
  const trashFields = new Set([
    ...namesOf(trashBody, /\bentry\.([A-Za-z_]\w*)/g).map((name) => "entry." + name),
    ...namesOf(trashBody, /\blink\.([A-Za-z_]\w*)/g).map((name) => "link." + name),
    ...namesOf(trashBody, /\bcell\.([A-Za-z_]\w*)/g).map((name) => "cell." + name),
  ]);
  const drop = (set, kind) => Object.keys(NOT_DOCUMENT_FIELDS[kind] || {}).forEach((name) => set.delete(name));
  drop(blockFields, "block");
  drop(cellFields, "cell");
  drop(pageFields, "page");
  return {
    types: [...types].sort(), blockFields: [...blockFields].sort(), cellFields: [...cellFields].sort(), pageFields: [...pageFields].sort(),
    settings: [...settings].sort(), marks: arrayLiteral(fmt, "FORMAT2_MARKS"), parts: arrayLiteral(fmt, "FORMAT2_PARTS"),
    tags: arrayLiteral(fmt, "INLINE_ALLOWED_TAGS"), listStyles: arrayLiteral(fmt, "NUMBERED_LIST_STYLES"),
    ops: arrayLiteral(fmt, "SUGGESTION_OPS"), changeFields: [...changeFields].sort(), trashFields: [...trashFields].sort(),
  };
}

export async function buildCoverageDocument(page, fontBytes, font = { family: FONT_FAMILY, name: FONT_FAMILY + ".ttf", type: "font/ttf" }) {
  return page.evaluate(async ({ fontBytes, family, fontName, fontType }) => {
    const fmt = window.SingleHtmlFormat;
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 20;
    const g = canvas.getContext("2d");
    g.fillStyle = "#2f6fb2";
    g.fillRect(0, 0, 40, 20);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const image = await fmt.fileToAttachment(new File([png], "cover.png", { type: "image/png" }), "att-img");
    const file = await fmt.fileToAttachment(new File(["a,b\n1,2\n"], "data.csv", { type: "text/csv" }), "att-csv");
    const pdf = await fmt.fileToAttachment(new File(["%PDF-1.4\n%%EOF\n"], "doc.pdf", { type: "application/pdf" }), "att-pdf");
    const stlBytes = new Uint8Array(134);
    new DataView(stlBytes.buffer).setUint32(80, 1, true);
    [0, 0, 0, 10, 0, 0, 0, 10, 0].forEach((value, k) => new DataView(stlBytes.buffer).setFloat32(96 + k * 4, value, true));
    const mesh = await fmt.fileToAttachment(new File([stlBytes], "part.stl", { type: "model/stl" }), "att-stl");
    const font = await fmt.fileToAttachment(new File([new Uint8Array(fontBytes)], fontName, { type: fontType }), "att-font");
    const red = fmt.COLOR_PALETTE.find((item) => item.name === "red");
    const yellow = fmt.COLOR_PALETTE.find((item) => item.name === "yellow");
    const richHtml = [
      "<b>太字</b>", "<strong>強調</strong>", "<i>斜体</i>", "<em>強調斜体</em>", "<u>下線</u>",
      "<s>取消</s>", "<strike>取消2</strike>", "<del>取消3</del>",
      '<span style="color: ' + red.text + ';">赤</span>', '<span style="color: #12ab34;">自由な緑</span>',
      '<span style="background-color: ' + yellow.background + ';">黄の地</span>', '<span style="background-color: #d9c8f5;">自由な地</span>',
      '<span style="color: #0b6bcb; background-color: #fde8e5; font-size: 20px;">青・赤の地・20px</span>', '<span style="font-weight: 300;">W3 の細字</span>',
      '<span style="font-family: ' + fmt.DOCUMENT_FONT_STACKS.serif.replaceAll('"', "&quot;") + ';">明朝</span>',
      '<span style="font-family: ' + fmt.DOCUMENT_FONT_STACKS.mono.replaceAll('"', "&quot;") + ';">等幅</span>',
      '<font face="' + family + '">埋め込み書体</font>', '<font color="#7651a8">font の色</font>',
      '<a href="https://example.com/x">リンク<b>太字のリンク</b></a>', '<a href="#page-P2">文書の中へのリンク</a>',
      '<code class="inline-code" data-code="a+b">a+b</code>',
      '<span class="inline-math" data-tex="x^2"></span>',
      '<span class="figure-ref" data-ref="tbl-main">表1</span>',
      '<span class="figure-ref" data-ref="b-target" data-ref-kind="block">行き先</span>',
      '<span class="figure-ref" data-ref="P2">子ページ</span>',
      '<span class="date-mention" data-date="2026-11-30">2026年11月30日</span>',
      "<br>", "<b><i><u><s>四重</s></u></i></b>",
      // 部品・記法に書式が重なる所(太字の日付・色つきの参照・太字のコード・リンクの中のコードと数式)
      '<b><span class="date-mention" data-date="2027-01-02">2027年1月2日</span></b>',
      '<span style="color: #c13f2f;"><span class="figure-ref" data-ref="ch1">図1</span></span>',
      '<b><code class="inline-code" data-code="bold()">bold()</code></b>',
      '<a href="https://example.com/c"><code class="inline-code" data-code="link()">link()</code><span class="inline-math" data-tex="y"></span></a>',
      // コメントの印(保存形式 2.5)。重なり・書式の中。
      '<span class="comment-mark" data-comment="cm-a">コメント<b>付き</b></span>', '<span class="comment-mark" data-comment="cm-a cm-b">重なり</span>',
    ].join("と");
    const cell = (text, extra = {}) => ({ text, colSpan: 1, rowSpan: 1, ...extra });
    const table = {
      id: "tbl-main", type: "table", text: "", caption: "網羅の表",
      tableHeader: true, tableHeaderColumn: true, tableColumnWidths: [120, 90, 90, 140], tableRowHeights: [40, 0, 0, 0, 0], viewHeight: 300,
      tableFilter: [{ column: 1, hide: ["x"] }, { column: 2, condition: { op: "between", value: "1", value2: "100" } }], tableFilterJoin: "or",
      tableGroupBy: { column: 3, collapsed: ["B"] },
      rows: [
        [cell("名前"), cell("数"), cell("率"), cell("組")],
        [cell("一", { color: red.text, background: yellow.background, align: "center" }), cell("1250000", { align: "right", numberFormat: { comma: true } }),
          cell("0.5", { numberFormat: { percent: true, decimals: 1 } }), cell("A", { link: "https://example.com/" })],
        [cell("二", { color: "#12ab34", background: "#d9c8f5" }), cell("=B2*2", { align: "left" }), cell("2", { colSpan: 2 }),
          { text: "2", colSpan: 1, rowSpan: 1, covered: true }],
        [cell("三", { rowSpan: 2, link: "#page-P2" }), cell("3"), cell("3"), cell("B")],
        [{ text: "三", colSpan: 1, rowSpan: 1, covered: true, link: "#page-P2" }, cell("4"), cell("4"), cell("B")],
      ],
    };
    const database = {
      id: "tbl-db", type: "table", text: "", tableHeader: true,
      rows: [
        fmt.DB_COLUMN_TYPES.map((type) => cell(type)),
        fmt.DB_COLUMN_TYPES.map((type) => cell({ number: "3", date: "2026-11-01", select: "高", multi: "a, b", status: "完了", check: "✓", url: "https://example.com/", email: "a@example.com", phone: "03-0000-0000", link: "子ページ" }[type] || "")),
      ],
      database: { headerBefore: true, columns: fmt.DB_COLUMN_TYPES.map((type) => ({ type })) },
    };
    const P1 = [
      { id: "h1", type: "heading1", text: "見出し1", color: "blue" },
      { id: "h2", type: "heading2", text: "見出し2", bgColor: "gray" },
      { id: "h3", type: "heading3", text: "見出し3" },
      { id: "h4", type: "heading4", text: "見出し4" },
      { id: "h5", type: "heading5", text: "見出し5" },
      { id: "th1", type: "toggleHeading1", text: "トグル見出し1", open: false },
      { id: "th1c", type: "paragraph", text: "トグル見出し1の子", indent: 1 },
      { id: "th2", type: "toggleHeading2", text: "トグル見出し2" },
      { id: "th3", type: "toggleHeading3", text: "トグル見出し3", color: "#12ab34", bgColor: "#d9c8f5" },
      { id: "th4", type: "toggleHeading4", text: "トグル見出し4", open: false },
      { id: "th5", type: "toggleHeading5", text: "トグル見出し5" },
      { id: "b-rich", type: "paragraph", text: "", html: richHtml },
      { id: "c-fg", type: "paragraph", text: "文字色だけ", color: "red" },
      { id: "c-bg", type: "paragraph", text: "背景だけ", bgColor: "yellow" },
      { id: "c-both", type: "paragraph", text: "両方(パレット)", color: "red", bgColor: "yellow" },
      { id: "c-free", type: "quote", text: "両方(自由な色)", color: "#12ab34", bgColor: "#d9c8f5" },
      { id: "c-mix", type: "bullet", text: "文字はパレット・背景は自由", color: "purple", bgColor: "#fafad2" },
      { id: "c-rich", type: "todo", text: "", html: "<b>色つきの</b>書式", checked: true, color: "brown", bgColor: "pink" },
      { id: "t-off", type: "todo", text: "未", checked: false },
      { id: "n1", type: "numbered", text: "一", listStyle: "alpha" },
      { id: "n1p", type: "paragraph", text: "一の子", indent: 1 },
      { id: "n2", type: "numbered", text: "二", listStyle: "alpha" },
      { id: "n2a", type: "numbered", text: "二の一", indent: 1, listStyle: "roman" },
      { id: "n2b", type: "numbered", text: "二の二", indent: 1, listStyle: "roman" },
      { id: "n3", type: "numbered", text: "三", listStyle: "alpha" },
      { id: "sep", type: "divider", text: "" },
      { id: "m1", type: "numbered", text: "別の続き", listStyle: "decimal" },
      { id: "m1a", type: "numbered", text: "入れ子", indent: 1, listStyle: "nested" },
      { id: "s0", type: "toggle", text: "トグル(閉じる)", open: false, color: "orange" },
      { id: "s1", type: "paragraph", text: "3段飛ばした子", indent: 4 },
      { id: "s2", type: "bullet", text: "飛ばした子の兄弟", indent: 1 },
      { id: "s3", type: "bullet", text: "孫", indent: 2 },
      { id: "s4", type: "bullet", text: "ひ孫(1段飛ばし)", indent: 4 },
      { id: "q1", type: "quote", text: "", html: "引用の<i>書式</i>" },
      { id: "cl1", type: "callout", text: "", html: "呼び出しの<b>書式</b>", icon: "⚠️", color: "red", bgColor: "#fafad2" },
      { id: "cl2", type: "callout", text: "絵文字なし" },
      { id: "cl2c", type: "paragraph", text: "呼び出しの子", indent: 1 },
      { id: "code1", type: "code", text: "const a = `x` + \"$$y$$\";\n  return a;", language: "javascript" },
      { id: "code2", type: "code", text: "plain <b>not html</b>" },
      { id: "math1", type: "math", text: "\\int_0^1 x^2\\,dx = \\frac{1}{3}" },
      { id: "pb", type: "pagebreak", text: "" },
      { id: "toc", type: "toc", text: "" },
      table,
      database,
      { id: "ch1", type: "chart", text: "table(id=\"tbl-main\")\nplot(B2:B5, C2:C5, label=\"数\")\ntitle(\"網羅のグラフ\")", caption: "網羅のグラフの題名" },
      { id: "mm1", type: "mermaid", text: "graph TD\n  A[始め] --> B[終わり]", caption: "網羅の図" },
      { id: "dg1", type: "diagram", text: "box(\"a\", \"`箱` $$x$$\", x=0, y=0, fill=\"teal\")\narrow(\"a\", (200, 0), \"線\")", caption: "網羅の作図" },
      { id: "img1", type: "attachment", text: "", attachmentId: "att-img", imageWidth: 320, imageAlign: "center", caption: "画像の題名" },
      { id: "img2", type: "attachment", text: "", attachmentId: "att-img", imageAlign: "right" },
      { id: "file1", type: "attachment", text: "", attachmentId: "att-csv", attachmentView: "file" },
      { id: "pdf1", type: "attachment", text: "", attachmentId: "att-pdf", attachmentView: "read", viewHeight: 500 },
      { id: "stl1", type: "attachment", text: "", attachmentId: "att-stl", meshOrientation: "+Y 90" },
      { id: "col-a1", type: "paragraph", text: "左の列", columnGroup: "cg1", columnIndex: 0, columnWidth: 1 },
      { id: "col-a2", type: "bullet", text: "左の子", indent: 1, columnGroup: "cg1", columnIndex: 0, columnWidth: 1, color: "green" },
      { id: "col-b1", type: "heading3", text: "右の列", columnGroup: "cg1", columnIndex: 1, columnWidth: 2 },
      { id: "col-b2", type: "paragraph", text: "右の飛ばした子", indent: 3, columnGroup: "cg1", columnIndex: 1, columnWidth: 2 },
      { id: "tg", type: "toggle", text: "段組みを持つトグル" },
      { id: "col-c1", type: "paragraph", text: "トグルの中の左", indent: 1, columnGroup: "cg2", columnIndex: 0, columnWidth: 1 },
      { id: "col-d1", type: "numbered", text: "トグルの中の右", indent: 1, columnGroup: "cg2", columnIndex: 1, columnWidth: 1, listStyle: "roman" },
      { id: "col-d2", type: "numbered", text: "右の二", indent: 1, columnGroup: "cg2", columnIndex: 1, columnWidth: 1, listStyle: "roman" },
      { id: "after-tg", type: "paragraph", text: "トグルの子(段組みの後ろ)", indent: 1 },
      { id: "b-target", type: "paragraph", text: "ブロックへのリンクの行き先" },
      { id: "pl2", type: "page", text: "", pageId: "P2" },
      { id: "b-suggest", type: "paragraph", text: "提案で書き換える文" },
      { id: "b-suggest2", type: "paragraph", text: "提案で書き換える文(書式)" },
      { id: "b-delete", type: "paragraph", text: "提案で消すブロック" },
      { id: "b-deletec", type: "paragraph", text: "消すブロックの子", indent: 1 },
      { id: "b-end", type: "paragraph", text: "最後" },
    ];
    const P2 = [
      { id: "p2a", type: "paragraph", text: "子ページの本文" },
      { id: "pl3", type: "page", text: "", pageId: "P3" },
    ];
    const P3 = [{ id: "p3a", type: "heading1", text: "孫ページ(ロック)" }, { id: "p3b", type: "paragraph", text: "", html: "<u>孫</u>の本文" }];
    return {
      pages: [
        { id: "P1", title: "網羅の文書", icon: "🧪", cover: { attachmentId: "att-img", position: 30 }, blocks: P1 },
        { id: "P2", title: "子ページ", icon: "📄", blocks: P2 },
        { id: "P3", title: "孫ページ", locked: true, blocks: P3 },
      ],
      fonts: [{ id: "font-cover", family, attachmentId: "att-font" }],
      attachments: [image, file, pdf, font, mesh],
      settings: { headingNumbers: true, fontStyle: "serif", smallText: true, fontEmbed: "full" },
      suggestions: [
        {
          id: "sg1", author: { name: "AI", kind: "ai" }, title: "網羅の提案", reason: "全部の op", createdAt: "2026-10-28",
          changes: [
            { id: "sg-t1", op: "setText", block: "b-suggest", before: "提案で書き換える文", text: "書き換えた文" },
            { id: "sg-t2", op: "setText", block: "b-suggest2", before: "提案で書き換える文(書式)", text: "書き換えた太字", html: "書き換えた<b>太字</b>", result: "partial", hunkResults: ["accepted", null] },
            { id: "sg-c1", op: "setCell", block: "tbl-main", row: 1, col: 0, before: "一", text: "壱", result: "rejected" },
            { id: "sg-i1", op: "insertBlock", after: "b-end", item: { id: "sg-new", type: "callout", text: "足すブロック", icon: "💡", color: "blue", bgColor: "#fafad2" },
              descendants: [{ id: "sg-newc", type: "bullet", text: "足すブロックの子", indent: 1 }, { id: "sg-newg", type: "paragraph", text: "飛ばした孫", indent: 3 }] },
            { id: "sg-i2", op: "insertBlock", after: null, parent: "cl2", item: { id: "sg-new2", type: "paragraph", text: "最初の子", html: "最初の<i>子</i>" } },
            { id: "sg-i3", op: "insertBlock", after: null, page: "P2", item: { id: "sg-new3", type: "paragraph", text: "ページの頭" }, result: "accepted", insertedId: "sg-new3" },
            { id: "sg-d1", op: "deleteBlock", block: "b-delete" },
          ],
        },
        { id: "sg2", author: { name: "人", kind: "human" }, title: "済んだ提案", reason: "", createdAt: "2026-10-27", status: "done",
          changes: [{ id: "sg2-t", op: "setText", block: "b-end", before: "最後", text: "最後(済)", result: "accepted" }] },
      ],
      trash: [
        {
          id: "tr1", deletedAt: "2026-10-26T09:00:00.000Z", index: 2,
          page: { id: "P-old", title: "消したページ", icon: "🗑️", locked: true, cover: { attachmentId: "att-img", position: 70 }, blocks: [
            { id: "o1", type: "paragraph", text: "", html: "ゴミ箱の<b>書式</b>", color: "red", bgColor: "yellow" },
            { id: "o2", type: "bullet", text: "ゴミ箱の子", indent: 1 },
          ] },
          links: [{ pageId: "P1", afterId: "b-target", block: { id: "pl-old", type: "page", text: "", pageId: "P-old" } }],
          cells: [{ pageId: "P1", blockId: "tbl-main", row: 3, col: 3 }],
        },
        {
          id: "tr2", deletedAt: "2026-10-27T09:00:00.000Z",
          page: { id: "P-old2", title: "列の中から消したページ", blocks: [{ id: "o3", type: "toggle", text: "閉じたトグル", open: false }, { id: "o4", type: "paragraph", text: "中", indent: 1 }] },
          links: [{ pageId: "P1", afterId: "col-a2", block: { id: "pl-old2", type: "page", text: "", pageId: "P-old2", indent: 1, columnGroup: "cg1", columnIndex: 0, columnWidth: 1 } }],
          cells: [],
        },
      ],
    };
  }, { fontBytes, family: font.family, fontName: font.name, fontType: font.type });
}

export default async function format2CoverageSuite({ context }) {
  const result = {};
  const errors = [];
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  page.on("pageerror", (error) => errors.push(error.message));
  const consoleLines = [];
  page.on("console", (message) => consoleLines.push(message.type() + ": " + message.text().slice(0, 200)));
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto("http://127.0.0.1:" + PORT + "/");
  await page.waitForSelector("#blocks .block-content");

  let saved = 0;
  const saveHtml = async () => {
    await page.evaluate(() => { window.showSaveFilePicker = undefined; });
    const download = page.waitForEvent("download", { timeout: 10000 }).catch(() => null);
    // 保存はメニューから(Ctrl+S は、開いた直後に PDF を中で読む添付の枠(iframe)へ入力の先が移っていると、枠の中の PDF の画面が受けてしまう)
    await openMenu(page, "file");
    await page.locator("#menu-save").click();
    const file = await download;
    if (!file) {
      const state = await page.evaluate(() => ({ status: document.querySelector("#status")?.textContent || "", title: document.querySelector("#doc-title")?.textContent || "", toast: [...document.querySelectorAll(".toast, [role=alert], [role=status]")].map((node) => node.textContent).join(" / ") }));
      throw new Error("保存できなかった: " + JSON.stringify(state) + " " + JSON.stringify(errors.slice(0, 3)) + " " + consoleLines.slice(-5).join(" | "));
    }
    const path = join(DOWNLOADS, "format2-coverage-" + (saved += 1) + ".html");
    await file.saveAs(path);
    return readFile(path, "utf8");
  };
  let opened = 0;
  const openHtml = async (html, title) => {
    const path = join(OUT, "format2-coverage-open-" + (opened += 1) + ".html");
    await writeFile(path, html, "utf8");
    const chooser = page.waitForEvent("filechooser");
    await openMenu(page, "file");
    await page.locator("#menu-open-document").click();
    await (await chooser).setFiles(path);
    await page.waitForFunction((name) => document.querySelector("#doc-title")?.textContent === name, title, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(600);
  };
  const memoryDocument = () => page.evaluate(() => window.__docEditorPages.documentCopy());
  const canonOf = (doc) => page.evaluate(({ doc, canonSource }) => new Function("fmt", "doc", canonSource)(window.SingleHtmlFormat, doc), { doc, canonSource: CANON_SOURCE });
  const withoutPictures = (doc) => JSON.parse(JSON.stringify(doc, (key, value) => (key === "chartSvg" || key === "mermaidSvg" ? undefined : value)));

  try {
    const coverage = await coverageFromCode();
    const doc0 = await buildCoverageDocument(page, [...await readFile(FONT_FIXTURE)]);

    // ---- 網羅の見張り: テストの文書が、コードから取った一覧を全部使っているか ----
    const used = await page.evaluate((doc) => {
      const fmt = window.SingleHtmlFormat;
      const allPages = [...doc.pages, ...doc.trash.map((entry) => entry.page)];
      const blocks = [
        ...allPages.flatMap((item) => item.blocks),
        ...doc.trash.flatMap((entry) => entry.links.map((link) => link.block)),
        ...doc.suggestions.flatMap((suggestion) => suggestion.changes.flatMap((change) => (change.item ? [change.item, ...(change.descendants || [])] : []))),
      ];
      const ctx = { pageIds: new Set(allPages.map((item) => item.id)), blockIds: new Set(blocks.map((block) => block.id)), fonts: doc.fonts };
      const keys = (list) => [...new Set(list.flatMap((item) => Object.keys(item).filter((key) => item[key] !== undefined)))];
      const runs = blocks.filter((block) => block.html).flatMap((block) => {
        const text = fmt.format2TextOfInlineHtml(block.html, ctx);
        return Array.isArray(text) ? text.filter((item) => typeof item === "object") : [];
      });
      const tags = new Set();
      const classes = new Set();
      blocks.filter((block) => block.html).forEach((block) => {
        const template = document.createElement("template");
        template.innerHTML = block.html;
        template.content.querySelectorAll("*").forEach((node) => {
          tags.add(node.nodeName);
          node.classList.forEach((name) => classes.add(name + (node.getAttribute("data-ref-kind") ? ":" + node.getAttribute("data-ref-kind") : "")));
        });
      });
      const colorKinds = (key) => [...new Set(runs.filter((item) => item[key]).map((item) => (item[key].startsWith("#") ? "free" : "palette")))].sort().join(",");
      const blockColorKinds = (key) => [...new Set(blocks.filter((block) => block[key]).map((block) => (block[key].startsWith("#") ? "free" : "palette")))].sort().join(",");
      const cells = doc.pages.flatMap((item) => item.blocks).filter((block) => Array.isArray(block.rows)).flatMap((block) => block.rows.flat());
      const changes = doc.suggestions.flatMap((suggestion) => suggestion.changes);
      return {
        types: [...new Set(blocks.map((block) => block.type))],
        blockFields: keys(blocks),
        bothColors: blocks.some((block) => block.color && block.bgColor),
        blockColorKinds: { text: blockColorKinds("color"), background: blockColorKinds("bgColor") },
        marks: [...new Set(runs.flatMap((item) => Object.keys(item)))],
        runColorKinds: { color: colorKinds("color"), background: colorKinds("background") },
        fonts: [...new Set(runs.filter((item) => item.font).map((item) => (item.font === "serif" || item.font === "mono" ? item.font : "embedded")))].sort().join(","),
        tags: [...tags],
        classes: [...classes],
        notation: blocks.some((block) => block.html && block.html.includes("inline-code")) && blocks.some((block) => block.html && block.html.includes("inline-math")),
        cellFields: keys(cells.filter((item) => item && typeof item === "object")),
        pageFields: keys(allPages),
        settings: Object.keys(doc.settings || {}),
        listStyles: [...new Set(blocks.map((block) => block.listStyle).filter(Boolean))],
        ops: [...new Set(changes.map((change) => change.op))],
        changeFields: keys(changes),
        suggestionStatus: doc.suggestions.some((suggestion) => suggestion.status === "done"),
        trashFields: [
          ...keys(doc.trash).map((key) => "entry." + key),
          ...keys(doc.trash.flatMap((entry) => entry.links)).map((key) => "link." + key),
          ...keys(doc.trash.flatMap((entry) => entry.cells)).map((key) => "cell." + key),
        ],
        columnWidths: [...new Set(blocks.filter((block) => block.columnGroup).map((block) => block.columnWidth))].length >= 2,
        skipped: blocks.some((block, index) => index > 0 && (block.indent || 0) - (blocks[index - 1].indent || 0) >= 2),
      };
    }, doc0);
    const missing = (all, have) => all.filter((name) => !have.includes(name));
    const lacks = {
      types: missing(coverage.types, used.types),
      blockFields: missing(coverage.blockFields, used.blockFields),
      marks: missing([...coverage.marks, ...coverage.parts], used.marks),
      tags: missing([...coverage.tags, "A"], used.tags),
      refs: missing(["inline-math", "inline-code", "figure-ref", "figure-ref:block", "date-mention"], used.classes),
      cellFields: missing(coverage.cellFields, used.cellFields),
      pageFields: missing(coverage.pageFields, used.pageFields),
      settings: missing(coverage.settings, used.settings),
      listStyles: missing(coverage.listStyles, used.listStyles),
      ops: missing(coverage.ops, used.ops),
      changeFields: missing(coverage.changeFields, used.changeFields),
      trashFields: missing(coverage.trashFields, used.trashFields),
    };
    // 一覧が取れている(コードの書き方が変わって空になったら、見張りが効かなくなるので赤)
    const listsFound = coverage.types.length >= 25 && coverage.blockFields.length >= 25 && coverage.marks.length >= 8 && coverage.parts.length >= 4
      && coverage.cellFields.length >= 8 && coverage.pageFields.length >= 5 && coverage.settings.length >= 3 && coverage.ops.length >= 4
      && coverage.changeFields.length >= 10 && coverage.trashFields.length >= 8 && coverage.tags.length >= 10;
    result.format2CoverageListsFromCode = listsFound;
    result.format2CoverageDocumentUsesAll = Object.values(lacks).every((list) => list.length === 0)
      && used.bothColors && used.blockColorKinds.text === "free,palette" && used.blockColorKinds.background === "free,palette"
      && used.runColorKinds.color === "free,palette" && used.runColorKinds.background === "free,palette"
      && used.fonts === "embedded,mono,serif" && used.notation && used.suggestionStatus && used.columnWidths && used.skipped;
    result.format2CoverageEvidence = JSON.stringify({ lacks, used: { bothColors: used.bothColors, blockColorKinds: used.blockColorKinds, runColorKinds: used.runColorKinds, fonts: used.fonts }, coverage });

    // ---- 関数だけの往復: 中の形 → 保存HTML → 中の形(2回)。クリップボードも ----
    const pure = await page.evaluate(({ doc, canonSource }) => {
      const fmt = window.SingleHtmlFormat;
      const copy = (value) => JSON.parse(JSON.stringify(value));
      const canon = new Function("fmt", "doc", canonSource);
      const reread = (inner) => {
        const read = fmt.readPortableHtml(fmt.buildPortableHtml(copy(inner)));
        return { manifest: read.manifest, inner: fmt.flatDocumentOf(fmt.documentOf(copy(read.manifest), read.attachmentStore, read.parsed)) };
      };
      const first = reread(doc);
      const second = reread(first.inner);
      const third = reread(second.inner);
      const withoutChunks = (inner) => copy({ ...inner, attachments: inner.attachments.map(({ chunks, ...rest }) => rest) });
      const blocks = copy(first.inner.pages[0].blocks);
      const payload = fmt.clipboardPayloadOf(fmt.clipboardJsonOf({ documentId: "doc", blocks, attachments: first.inner.attachments.map(({ chunks, ...rest }) => rest) }, first.inner), first.inner);
      return {
        canon0: canon(fmt, doc), canon1: canon(fmt, first.inner), canon2: canon(fmt, second.inner),
        inner2: withoutChunks(second.inner), inner3: withoutChunks(third.inner),
        manifest2: second.manifest, manifest3: third.manifest,
        clipBefore: canon(fmt, { pages: [{ id: "c", title: "c", blocks }] }), clipAfter: canon(fmt, { pages: [{ id: "c", title: "c", blocks: payload?.blocks || [] }] }),
        attachments: first.inner.attachments.length,
      };
    }, { doc: doc0, canonSource: CANON_SOURCE });
    const pureMeaning = differences(pure.canon0, pure.canon1, 8);
    const pureMeaning2 = differences(pure.canon1, pure.canon2, 8);
    const pureStable = differences(withoutPictures(pure.inner2), withoutPictures(pure.inner3), 8);
    const pureManifest = differences(pure.manifest2, pure.manifest3, 8);
    const clipDiff = differences(pure.clipBefore, pure.clipAfter, 8);
    result.format2CoveragePureMeaningSame = pureMeaning.length === 0 && pureMeaning2.length === 0 && pure.attachments === 5;
    result.format2CoveragePureStable = pureStable.length === 0 && pureManifest.length === 0;
    result.format2CoverageClipboardSame = clipDiff.length === 0 && pure.clipBefore.length === 1 && pure.clipBefore[0].blocks.length > 60;
    result.format2CoveragePureEvidence = JSON.stringify({ meaning: pureMeaning, meaning2: pureMeaning2, stable: pureStable, manifest: pureManifest, clipboard: clipDiff });

    // ---- 2.0 の別の書き方(手で書いた・AI が書いたファイル)でも落ちない ----
    // 書式の無い文字は文字列 "…" でも、区切りの並び ["…"]・[{ "text": "…" }] でもよい(設計 §3.3)。アプリが書くのは文字列だけなので、
    // 並びの書き方は上の往復では通らない。保存した manifest の文字を並びに書き換えて開き、本文の意味が同じこと、
    const spelled = await page.evaluate(({ doc, canonSource }) => {
      const fmt = window.SingleHtmlFormat;
      const copy = (value) => JSON.parse(JSON.stringify(value));
      const canon = new Function("fmt", "doc", canonSource);
      const read = fmt.readPortableHtml(fmt.buildPortableHtml(copy(doc)));
      const sourceTypes = new Set(["code", "math", "mermaid", "chart", "diagram"]);
      let count = 0;
      const respell = (text) => {
        count += 1;
        return count % 2 ? [text] : [{ text }];
      };
      const visit = (nodes) => (Array.isArray(nodes) ? nodes : []).forEach((node) => {
        if (!node || typeof node !== "object") return;
        if (typeof node.text === "string" && node.text && !sourceTypes.has(node.type)) node.text = respell(node.text);
        visit(node.children);
        (node.columns || []).forEach((column) => visit(column.blocks));
      });
      const manifest = copy(read.manifest);
      manifest.pages.forEach((item) => visit(item.blocks));
      (manifest.trash || []).forEach((entry) => {
        visit(entry.page.blocks);
        visit((entry.links || []).map((link) => link.block));
      });
      (manifest.suggestions || []).forEach((suggestion) => suggestion.changes.forEach((change) => {
        if (change.op === "setText" && typeof change.text === "string" && change.text) change.text = respell(change.text);
        if (change.item) visit([change.item]);
      }));
      const original = fmt.flatDocumentOf(fmt.documentOf(copy(read.manifest), read.attachmentStore, read.parsed));
      const respelled = fmt.flatDocumentOf(fmt.documentOf(copy(manifest), read.attachmentStore, read.parsed));
      const again = fmt.readPortableHtml(fmt.buildPortableHtml(copy(respelled)));
      const reopened = fmt.flatDocumentOf(fmt.documentOf(copy(again.manifest), again.attachmentStore, again.parsed));
      const body = (value) => ({ pages: value.pages, trash: value.trash });
      const canonOriginal = canon(fmt, original);
      const canonRespelled = canon(fmt, respelled);
      return {
        count, bodyBefore: body(canonOriginal), bodyAfter: body(canonRespelled),
        reopenBefore: canonRespelled, reopenAfter: canon(fmt, reopened),
      };
    }, { doc: doc0, canonSource: CANON_SOURCE });
    const spelledBody = differences(spelled.bodyBefore, spelled.bodyAfter, 8);
    const spelledReopen = differences(spelled.reopenBefore, spelled.reopenAfter, 8);
    result.format2CoverageRunsSpellingSame = spelled.count > 40 && spelledBody.length === 0;
    result.format2CoverageRunsSpellingResaves = spelledReopen.length === 0;
    result.format2CoverageRunsSpellingEvidence = JSON.stringify({ count: spelled.count, body: spelledBody, reopen: spelledReopen });

    // ---- アプリで: 開く → 保存 → 開き直す → 保存 → 開き直す(画面(メモリ上)の文書で比べる) ----
    const title = doc0.pages[0].title;
    await openHtml(await page.evaluate((doc) => window.SingleHtmlFormat.buildPortableHtml(doc), doc0), title);
    const memory1 = await memoryDocument();
    const html1 = await saveHtml();
    await openHtml(html1, title);
    const memory2 = await memoryDocument();
    const html2 = await saveHtml();
    await openHtml(html2, title);
    const memory3 = await memoryDocument();
    const appMeaning = differences(pure.canon0, await canonOf(memory1), 8);
    const appMeaning3 = differences(pure.canon0, await canonOf(memory3), 8);
    const appStable = differences(withoutPictures(memory2), withoutPictures(memory3), 8);
    const appManifest = differences(manifestOfHtml(html1), manifestOfHtml(html2), 8);
    result.format2CoverageAppMeaningSame = appMeaning.length === 0 && appMeaning3.length === 0 && memory1.pages.length === 3;
    result.format2CoverageAppStable = appStable.length === 0 && appManifest.length === 0;
    result.format2CoverageAppEvidence = JSON.stringify({ meaning: appMeaning, meaning3: appMeaning3, stable: appStable, manifest: appManifest });
    result.format2CoverageNoPageErrors = errors.length === 0;
    result.format2CoveragePageErrors = JSON.stringify(errors.slice(0, 5));
  } catch (error) {
    // 途中で止まっても、それまでの結果は残す(止まったこと自体は赤)
    result.format2CoverageFinished = false;
    result.format2CoverageError = String(error?.stack || error).slice(0, 800);
  } finally {
    await page.close();
  }
  return result;
}
