# Monolio document format and editing guide

A Monolio document is **one HTML file** written by Monolio, a block-based technical document editor. This page explains
how to read such a file and how to change it without breaking it. It covers format version 2.0 (the version is in the
first line of every file and in `formatVersion`). Files of an older format (1.0 and earlier: `pages[].blocks` as a flat
list with `indent`, text with `html`) are converted to 2.0 when Monolio opens them, and saved as 2.0. Do not write the
old format: when you edit a file, write format 2.0 as described here (if the file is still 1.0, open and save it in
Monolio first, or rewrite the whole JSON as 2.0).

In short:

1. **The document is the JSON at the top of the file** (`<script id="document-manifest">`). Read and write only that. Everything after it is a rendered copy.
2. **To change the document, add a suggestion** (`suggestions`) instead of editing the content (`pages`). A person reviews it in Monolio and accepts or rejects each change.
3. **When writing the file back, replace only the JSON**, write `<` as `<`, and leave the rest of the file as it is.

---

## 1. File layout

```
<!doctype html>
<!-- Monolio document (SingleHtmlTechnicalDocument 2.0, saved by Monolio 1.0.0) … a short note about the layout and a link to this page -->
<html><head>…
<script type="application/vnd.single-html-doc.manifest+json" id="document-manifest">
{ …the document as JSON… }
</script>
<style>…</style> … the document rendered as HTML (a copy for browsers) …
<script type="application/vnd.single-html-doc.attachments+json" id="document-attachments">…attachment data (base64)…</script>
<script>…a small script for viewing in a browser…</script>
```

- **Reading the JSON is enough.** Read from the top of the file to the first `</script>`; large attachments come later.
- Inside the JSON, `<` is written as `<` so that `</script>` cannot end the script early. `JSON.parse` turns it back into `<`.
- The rendered HTML is made from the JSON. **Monolio does not read it**; changing it has no effect, and it is rebuilt the
  next time Monolio saves the file. You do not need to update it. The only thing Monolio takes from it is the picture of each
  diagram and chart (`data-svg-for="<block id>"`), shown until Monolio redraws the diagram from its code.
- Do not touch the attachment data (`document-attachments`: `{ "chunkSize": 65536, "data": { "<attachment id>": ["…base64…"] } }`).
  The name, type, size and SHA-256 of each attachment are in the JSON (`attachments`).

## 2. The document JSON

```json
{
  "format": "SingleHtmlTechnicalDocument",
  "formatVersion": "2.8",
  "generator": "Monolio 1.0.0",
  "settings": { "headingNumbers": true },
  "pages": [
    { "id": "P-main", "title": "Test report", "icon": "🧪", "blocks": [
      { "id": "h1", "type": "heading1", "text": "Conditions" },
      { "id": "p1", "type": "paragraph", "text": ["Run at ", { "text": "25℃", "bold": true }, ", see ", { "ref": "t1" }, "."] },
      { "id": "l1", "type": "bullet", "text": "Unit A", "children": [
        { "id": "l2", "type": "bullet", "text": "Firmware `v2.1`" }
      ] },
      { "id": "t1", "type": "table", "caption": "Voltages", "headerRow": true,
        "rows": [["Case", "Voltage (V)", "Power (W)"], ["A", "12", "=B2*0.5"]] }
    ] }
  ],
  "attachments": [],
  "derived": { "blocks": { "h1": { "number": "1" }, "t1": { "label": "表1", "values": [["Case", "Voltage (V)", "Power (W)"], ["A", "12", "6"]] } } }
}
```

The keys come in this order: the content (`settings`, `pages`, `suggestions`, `comments`, `trash`), the records of parts (`fonts`,
`attachments`), then the computed values (`derived`). `settings`, `suggestions`, `comments`, `trash`, `fonts` and `derived` are written
only when they have something.

- `formatVersion` is the **format version** (`"2.8"`; 2.1 added the `diagram` block, 2.2 added `group=` to diagrams, 2.3 added the `teal` color and made diagram colors use the document palette, 2.4 added images to diagrams, 2.5 added `comments`, 2.6 added `crop=`, `strike=`, `boxed=`, `valign=` and the `blur`, `marker`, `pen` and `callout` shapes to diagrams, 2.7 added `settings.fontEmbed` and `subset` on fonts, 2.8 added the `weight` mark). It is the number that matters when opening: a newer format than the app
  knows shows a notice. From 2.0 on, files stay readable by later Monolio versions; adding things raises the minor number
  (2.1), a change that older apps cannot read raises the major number (3.0).
- `generator` (`"Monolio 1.0.0"`) is the **app version** that saved the file. It is for information only (Monolio does not read it
  when opening), and the same text is in `<meta name="generator">` and in the first-line comment. It is a different number from the format version.
- `pages` is the content. Pages can be nested; a block of type `page` (`pageId`) links to a child page. A page with
  `locked: true` was locked by its owner: do not change it (suggestions for it cannot be accepted either).
- A page may have an `icon` (one emoji shown above the title, in the page list and on links to the page) and a `cover`
  (an image attachment shown as a band above the title; `position` is the vertical position of the image, 0–100 %).
- `settings` holds document-wide options, written only when on: `headingNumbers`, `fontStyle` (`"serif"` or `"mono"`;
  missing = the default sans-serif), `smallText` (smaller body text) and `fontEmbed` (`"full"`: PC fonts are saved whole; missing = only the characters used; since 2.7).
- `suggestions` holds proposed changes (section 3). `comments` holds review comments (section 3b). `trash` holds deleted pages
  that can be restored in Monolio; they are not part of the document.
- `fonts` lists the fonts of the document (`id`, `family`, `attachmentId`, and `weight` when a family has a bold face; `subset: true` when the attachment holds only the characters used, since 2.7). A font chosen from the PC has its file read again from the PC when saving; an attachment is kept for a PC that does not have the font. `attachments` lists the attached files (`id`, `name`, `mime`, `size`, `sha256`).
- `derived.blocks` holds **display values for reading only**, by block id: formula results `values`, table/figure numbers `label`,
  heading numbers `number`, and the shown groups of a grouped table `groups`. Monolio does not read it; it is rebuilt on save.
  **If you change `pages`, `derived` is out of date** until Monolio saves the file again.

### Blocks and nesting

Every block has an `id` (letters, digits, `-` and `_`, up to 128 characters, unique in the document) and a `type`.
**Never change an id**: references, suggestions and charts point to blocks by id.

Blocks are a **tree**. `children` holds the blocks inside a block (the contents of a toggle, nested list items, a paragraph
indented under a list item). Any type may have children. A child is one level deeper than its parent; a child that is
deeper still has `extraIndent` (how many more levels, 1 or more; at the top of a page or a column it counts from level 0).
**A block cannot be deeper than the sibling before it**: among the children of one parent, `extraIndent` may stay the
same or get smaller, never larger. (Monolio shows the blocks as one indented list, where a block deeper than the block
above it is read as that block's child.) To put a deeper block under a parent, make it the parent's first child, or give
the earlier siblings at least the same `extraIndent`. When a file breaks this rule, Monolio opens it with the deeper
sibling moved up to the depth of the sibling before it (parents and children stay as written) and says how many blocks
it moved.
Side-by-side columns are a block of type `columns`:

```json
{ "id": "cols1", "type": "columns", "columns": [
  { "blocks": [ { "id": "colL", "type": "paragraph", "text": "Left" } ] },
  { "width": 2, "blocks": [ { "id": "colR", "type": "paragraph", "text": "Right, twice as wide" } ] }
] }
```

`columns` holds 2 to 8 columns; `width` is the relative width (1 when missing). Columns cannot contain columns, and a
`columns` block has no `children`.

| type | fields |
|---|---|
| `paragraph` `quote` `bullet` `heading1` … `heading5` | `text` (below) |
| `numbered` | `text`, `listStyle` on the first item of a run: `"nested"` (1. → 1.1 → 1.1.1), `"decimal"` (1.), `"alpha"` (a.) or `"roman"` (i.). A run is the numbered items next to each other with the same parent and the same depth; children do not break it. Without `listStyle`, a nested run follows its parent: 1. → a. → i. by depth under a decimal, alpha or roman parent, otherwise nested |
| `todo` | `text`, `checked: true` when done |
| `toggle` / `toggleHeading1` … `toggleHeading5` | `text`, `open: false` when closed. The contents are its `children` |
| `callout` | `text`, `icon` (one emoji shown at the left of the tinted box; without it 💡) |
| `code` | `text` (code as written; no formatting), `language` (for syntax colors: `"javascript"`, `"typescript"`, `"python"`, `"c"`, `"cpp"`, `"csharp"`, `"java"`, `"go"`, `"rust"`, `"json"`, `"html"`, `"xml"`, `"css"`, `"sql"`, `"bash"`, `"yaml"` or `"markdown"`; without it, plain text) |
| `math` | `text` in TeX (`\int_0^1 x^2\,dx`) |
| `mermaid` | `text` with Mermaid code, `caption` |
| `diagram` | `text` with drawing code, `caption`. One call per line: `box("id", "text", x=0, y=0, w=120, h=50, shape="rounded", fill="teal")` (`shape`: `rect` `rounded` `ellipse` `diamond` `triangle` `hexagon` `parallelogram` `cylinder` `person` `frame` `text`, the flowchart symbols `terminator` `predefined` `document` `documents` `manual-input` `manual-op` `loop-start` `loop-end` `delay` `display` `stored-data` `internal-storage` `off-page` `merge` `card`, and `trapezoid`; `shape="image", file="<attachment id>"` shows an image attachment of the document (since format 2.4; its text goes below the picture), and `crop=(x, y, w, h)` shows only that part of it, as fractions of the whole image (0–1; the box is the part that shows; since 2.6); `shape="blur"` blurs everything drawn before it under its area (since 2.6; it hides only the look: the image itself is unchanged); `strike=True` draws the text with a strike-through (since 2.6); `shape="callout", leader="under"` (or `"side"`), `to="id"` or `to=(x, y)` is a callout: the text in its box, a horizontal line under (or beside) it, and an arrow from that line to `to` (`end=` sets the arrow's shape; since 2.6); `shape="pen", path=[(x, y), …]` is a freehand stroke through the points, given as fractions of its box (0–1), with `stroke` as its color and `width` (default 2.5); `shape="marker"` is the same as a highlighter: drawn with multiply, a palette name in `stroke` means the light background shade, default `width` 14 (both since 2.6); text inside a shape wraps to fit the shape and shrinks when it does not fit, unless `overflow=True`; colors are `#rrggbb` or a palette name — the same names as block colors below: `gray` `brown` `orange` `yellow` `green` `teal` `blue` `purple` `pink` `red`; a fill uses the palette's background color, a stroke and text use its text color), `text("id", "text", x=…, y=…)`, `arrow("a", "b")` / `line("a", "b")` joining shapes by id (an end can be `"a.right"`, `"a.left@0.3"` or a point `(x, y)`; `route=` `straight` `ortho` `elbow-h` `elbow-v` `curve`, `start=`/`end=` `none` `arrow` `open` `triangle` `dot` `circle` `diamond` `diamond-open` `box` `bar`, `round=`, `width=`, `color=`, `dash=True` (or `"dot"`, `"8 3 2 3"` for dash-dot; also on shapes), a third argument as a label, `shift=[20]` to move the middle bend while still following the shapes, `via=[(x, y), …]` for fixed bends), `style("name", …)` with `cls="name"` to share a look, `group="g1"` on shapes and lines to make a group (nested groups list the names from the outside in: `group=["outer", "inner"]`; not in `style`), `canvas(grid=10, jump="arc")`. The picture is drawn from the code; edit it as code, or by double-clicking the drawing in Monolio |
| `chart` | `text` with chart code (`table(id="<table block id>")` picks the table; `scatter(A1:A20, B1:B20)`, `plot`, `bar`, `barh`, `hist`, `pie`, `title("…")`, `xlabel("…")`, `ylabel("…")`), `caption` |
| `table` | below |
| `attachment` | `attachmentId` (an id in `attachments`), `caption`, `width` (%) and `align` (`left` `center` `right`) for images, videos and PDFs, `display`: `"file"` (show an image, video, audio or PDF as a plain file card) or `"reader"` (a PDF shown in a short scrolling frame; without it a PDF shows a small first-page preview), `height` (px height of that frame, 80 or more; default 300) |
| `page` | `pageId` (link to a child page) |
| `divider` / `pagebreak` / `toc` | no content (rule, page break, table of contents) |

Text blocks (`paragraph`, headings, `bullet`, `numbered`, `todo`, toggles, `quote`, `callout`) may have `color` (text color)
or `background` (background color) for the whole block, as a **color value**: a palette name — `gray` `brown` `orange` `yellow`
`green` `teal` `blue` `purple` `pink` `red` (`teal` since format 2.3) — or any color as `#rrggbb` (lowercase hex). Palette names follow the document's palette.
Monolio currently shows one of the two (text color wins).

Defaults are not written: no `open: true`, no `checked: false`, no empty `text`. Keep every field you do not know as it is.

### Text and formatting (`text`)

`text` is **a string when the block has no formatting**, and **an array of runs when it has**:

```json
"text": [
  "Plain, ",
  { "text": "bold", "bold": true }, ", ",
  { "text": "red", "color": "red" }, ", ",
  { "text": "any color", "color": "#c1512f" }, ", ",
  { "text": "marker", "background": "yellow" }, ", ",
  { "text": "big", "size": 20 }, ", ",
  { "text": "serif", "font": "serif" }, ", ",
  { "text": "a link", "link": "https://example.com/" }, ". See ",
  { "ref": "t1" }, " and ", { "pageLink": "P-appendix" }, ", due ", { "date": "2026-11-30" }, "."
]
```

- A run is a string (no formatting) or `{ "text": "…", marks… }`. Marks: `bold` `italic` `underline` `strike` (`true`),
  `color` / `background` (a color value as above), `size` (px, 6–96), `weight` (the font weight, 100–900 in steps of 100; Monolio shows it as W1–W9; not together with `bold`: the inner one wins; since 2.8), `font` (`"serif"`, `"mono"` or the `id` of an embedded font
  in `fonts`), `link` (`https:`, `http:`, `mailto:`, the file name of an HTML file in the same folder, `#page-<page id>` or `#block-<block id>`),
  `comments` (the ids of the comment threads on this text, section 3b: `{ "text": "8 A", "comments": ["c1"] }`; since format 2.5).
- Parts have no text of their own; Monolio shows the text: `{ "ref": "<block id>" }` (a table/figure number such as "表1", or a
  heading's number and title), `{ "blockLink": "<block id>" }` (the start of that block's text), `{ "pageLink": "<page id>" }`
  (the page title), `{ "date": "2026-11-30" }` (shown as 2026年11月30日). Parts may have marks too.
- Inside the text (in a string or in a run): `` `code` `` is inline code, `$$E = mc^2$$` is inline math, and `\n` is a line break.
- Write it in the shortest form: join neighbouring runs with the same marks, leave out empty runs, write a run without marks as
  a string, and write the whole `text` as a string when it is one unmarked string. Monolio does this when it saves.

### Tables

```json
{ "id": "t1", "type": "table", "caption": "Temperature and current", "headerRow": true, "headerColumn": true,
  "columnWidths": [120, 0, 0], "maxHeight": 400,
  "rows": [
    ["Range", "Unit", "Max"],
    [{ "text": "Temperature [℃]", "rowSpan": 2 }, "No. 1", { "text": "38.2", "color": "red" }],
    [null, { "text": "No. 2", "link": "#page-P-spec" }, "=C2-1.3"]
  ] }
```

- `rows` is an array of rows; each row is an array of cells, and all rows have the same number of cells.
  Positions count from 0: `row: 0` is the first row, including a header row.
- A cell is a string, or `{ "text", "align", "numberFormat", "color", "background", "link", "colSpan", "rowSpan" }` when it has more
  than text. `colSpan` / `rowSpan` are written only when 2 or more. A cell hidden by a merged cell is `null` (the value is in the top-left cell).
  Avoid changing the shape of a table with merged cells.
- A cell whose text starts with `=` is a formula, as in a spreadsheet: `=B2*2`, `=SUM(B2:B5)`, `A:A`, `$A$1`.
  Functions: SUM AVERAGE MIN MAX COUNT COUNTA ROUND ROUNDUP ROUNDDOWN INT ABS IF IFERROR AND OR NOT TRUE FALSE COUNTIF SUMIF.
  The results are in `derived.blocks["<table id>"].values`.
- **Formulas read cells as numbers.** A cell with a unit, such as `12.0 V`, is text and counts as 0, so formulas that use
  it silently give wrong results. Keep numbers in cells that formulas use and put units in the header (`Voltage (V)`),
  or ask the person first.
- `numberFormat` (`{ "decimals": 1 }`) shows one decimal place without changing the value. `color` / `background` are color values.
- A cell's `link` is where the cell points to (`https://…`, the file name of an HTML file in the same folder, or a page of this document as `#page-<page id>`); the cell's text is its title.
- Table fields: `headerRow`, `headerColumn`, `columnWidths` / `rowHeights` (px; 0 = fit the content), `maxHeight` (px; taller tables
  scroll inside), `filter: { "columns": [...], "join": "or" }`, `groupBy: { "column": 2, "collapsed": ["完了"] }` (shows the rows grouped;
  only the view changes), `database`. Keep them as they are.
- A database table has `database: { "columns": [{ "type": "…" }, …] }` (one entry per column; row 0 holds the column names). Every value
  is still the cell's text; the type only changes how it is shown: `text` `number` `date` `select` `check` (`✓` or empty) `link`
  `multi` (names separated by `,`: `"design, urgent"`), `status` (a name; `未着手` / `進行中` / `完了` and similar names set its group),
  `url` `email` `phone` (the text is the address), `file` (`link` is `#block-<attachment block id>`, the text is the file name), and
  `created` / `edited` (`"2026-10-26 14:05"`, local time; Monolio writes these when a row is added or changed — keep them as they are).

---

## 3. Changing the document: add a suggestion (recommended)

Do this whenever you are asked to change, fix or edit a Monolio file, unless the person explicitly asks you to apply the
changes without review. **Do not edit `pages`.** Append **one** object to `suggestions` (create the array if it is
missing). The person sees the differences in Monolio and accepts or rejects them, per change or all at once.

```json
"suggestions": [
  {
    "author": { "name": "Claude", "kind": "ai" },
    "title": "Align the test conditions with the standard",
    "reason": "The in-house standard specifies 23 ±2 °C and five measurements.",
    "changes": [
      { "op": "setText", "block": "p1", "text": "The test was run at 23±2℃, measuring each case five times." },
      { "op": "setCell", "block": "t1", "row": 1, "col": 1, "text": "12.0" },
      { "op": "insertBlock", "after": "t1", "item": { "type": "paragraph", "text": "Warm up the unit before measuring." } },
      { "op": "deleteBlock", "block": "p2" }
    ]
  }
]
```

| op | fields | does |
|---|---|---|
| `setText` | `block`, `text` (the **whole** new text) | replaces the text of a block. With a string, only the characters change and the formatting is kept; Monolio shows the difference word by word. With an array of runs, the formatting is replaced too |
| `setCell` | `block` (table id), `row`, `col`, `text` | replaces a table cell (formulas allowed) |
| `insertBlock` | `after` or `parent`, `item` (the new block) | adds a block. `after`: right after that block and everything inside it, at the same level (in the same column). `parent`: as the first child of that block. Neither: at the top of the page given by `page` (page id; the first page when missing) |
| `deleteBlock` | `block` | removes a block **and everything inside it** (its `children`) |

- **One suggestion may hold any number of changes** (paragraphs and tables together). The person can accept a whole
  suggestion, one block or one table column, or a single change. Put unrelated changes in separate suggestions.
- `author.kind` is `"ai"`, `"human"` or `"tool"`. Keep `title` short and give the reason in `reason`.
- **`id` and `before` (the value before the change) may be omitted**; Monolio fills them in. If you give `before`, give
  the current text exactly (for `setText`, the plain text: runs joined, parts shown as Monolio shows them). If the person has
  changed that place since, the change is shown as outdated and cannot be accepted.
- `item` in `insertBlock` is a block as in section 2 (`id` may be omitted) and may have `children`, added together. An `attachment`
  block must use an id that exists in `attachments`.
- Several `insertBlock` with the same `after` (or `parent`) are inserted in the order you list them. `after` and `parent` must be
  existing blocks, not blocks added by another change.
- Not possible with suggestions: adding or removing table rows or columns, moving blocks, adding pages, renaming pages,
  changing a block's type (add a new block with `insertBlock` and remove the old one with `deleteBlock` instead).

### Reading the results

When the person decides, Monolio writes the results the next time it saves:

- `result` on each change: `"accepted"`, `"rejected"` or `"partial"` (only some words of a text change were accepted;
  the per-word results are in `hunkResults`). No `result` yet means undecided.
- A suggestion that is fully decided gets `"status": "done"`. An accepted `insertBlock` gets `insertedId` (the id of the added block).
- Decided suggestions stay in the file. Add new suggestions after them; do not edit or remove existing ones.

---

## 3b. Comments

`comments` holds review comments: a thread of messages on a block or on part of a text. They never change what the
document says; the person reads them in Monolio, replies and resolves them. To leave a remark without proposing a change,
add a comment.

```json
"comments": [
  { "id": "c1", "block": "t1", "messages": [
    { "id": "m1", "author": { "name": "Claude", "kind": "ai" }, "createdAt": "2026-12-10T10:45:00.000Z", "text": "Case B looks high. Is 24 V right?" }
  ] },
  { "id": "c2", "quote": "8 A", "resolved": true, "resolvedAt": "2026-12-10T11:00:00.000Z", "resolvedBy": { "name": "Sugino", "kind": "human" },
    "messages": [
      { "id": "m2", "author": { "name": "Sugino", "kind": "human" }, "createdAt": "2026-12-10T10:42:00.000Z", "text": "Measured or from the datasheet?" },
      { "id": "m3", "author": { "name": "Claude", "kind": "ai" }, "createdAt": "2026-12-10T10:45:00.000Z", "text": "From the datasheet.", "editedAt": "2026-12-10T10:50:00.000Z" }
    ] }
]
```

- A thread has an `id` (same rules as block ids, unique), `messages` (at least one; `text` is plain text, `\n` for a new line) and either
  `block` (a comment on the whole block) or a place in the text: the runs that carry its id in their `comments` mark (section 2).
  `quote` is the text it was written on, kept for when that text is deleted.
- `author.kind` is `"human"`, `"ai"` or `"tool"`. `createdAt` / `editedAt` / `resolvedAt` are ISO times.
- `resolved: true` closes a thread (Monolio lists it under "resolved" and no longer marks the text).
- **To add a comment**, append a thread with `block` (the simplest), or add a reply by appending a message to an existing thread.
  To comment on part of a text, also split the run and add the thread id to its `comments` (this only marks the text; it does not change it).
  `id`s of new messages may be omitted. Do not edit or remove messages written by others.
- If the file is open in Monolio, Monolio picks up new threads and new messages when its window is focused again.

---

## 4. Editing `pages` directly

Only when the person asks you to apply changes without review:

- Keep every id. Give new blocks ids that are unique in the document (a UUID works).
- Keep fields you do not know. Do not update `derived` (it is rebuilt when Monolio saves).
- The rendered HTML stays old until Monolio saves the file again, so a browser opening the file directly still shows the old text.
- If the file is open in Monolio (opened with File → Open), Monolio notices the change and shows it to the person as a
  suggestion (it is not applied until accepted, and rejected changes disappear when the person saves).

---

## 5. Writing the file back

Replace only the JSON. For example, in Node.js:

```js
import { readFileSync, writeFileSync } from "node:fs";
const file = "document.html";
const html = readFileSync(file, "utf8");
const marker = 'id="document-manifest">';
const start = html.indexOf(marker) + marker.length;
const end = html.indexOf("</script>", start);
const doc = JSON.parse(html.slice(start, end));

doc.suggestions = [...(doc.suggestions || []), {
  author: { name: "Claude", kind: "ai" },
  title: "Show voltages with one decimal place",
  reason: "Make the voltage column consistent.",
  changes: [{ op: "setCell", block: "t1", row: 1, col: 1, text: "12.0" }],
}];

const json = JSON.stringify(doc, null, 2).replace(/</g, "\\u003c");
writeFileSync(file, html.slice(0, start) + json + html.slice(end), "utf8");
```

- Always write `<` as `<`. Otherwise `</script>` inside the text ends the JSON early and the file no longer opens.
- Parse the JSON again after writing to check it.
- Monolio may read the file while you are writing it; that is safe (it reads again once the file is complete).

## 6. Do not

- Edit the rendered HTML, the diagram pictures or the attachment data (they are not read, and the copy drifts from the content).
- Change or reuse block ids, or change `format`.
- Change or remove what people decided (`result` and so on) or other people's suggestions.
- Change `formatVersion` or `generator` (Monolio writes them when it saves).
