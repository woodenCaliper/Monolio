// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// アプリの JS の構成図(docs/architecture/monolio-architecture.html)を作り直すスクリプト。
// 使い方: node scripts/build-architecture.mjs
// アプリ(editor-pwa)を自前のサーバー(ポート 4179)で開き、アプリの保存(Ctrl+S)と同じ経路で書き出す(機能見本の sample/build-sample.mjs と同じ作り)。
// JS のファイルを足す・分ける・窓口(window.名前)やつながりを変えたら、これで作り直して同じ PR に入れる(CLAUDE.md)。作り直し忘れは architectureMapSuite が見張る。
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { chromePath, waitForServer } from "../editor-pwa/tests/lib.mjs";
import { architectureModel, architectureFingerprint, fileDetails, roleProblems } from "./architecture-map.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUTFILE = fileURLToPath(new URL("../docs/architecture/monolio-architecture.html", import.meta.url));
const PORT = Number(process.env.PORT || 4179);

const model = architectureModel(ROOT);
const problems = roleProblems(model);
if (problems.length) {
  console.log("scripts/architecture-map.mjs の ROLES を直してください:\n  " + problems.join("\n  "));
  process.exit(1);
}
const fingerprint = architectureFingerprint(model);
const today = new Date().toLocaleDateString("sv-SE");
const details = Object.fromEntries(model.files.map((f) => [f.file, fileDetails(ROOT, f.file)]));

// ---- 流れ図(Mermaid)。上から タブの外枠 → エディタ本体 → 機能ごとのファイル → 土台 の4段。矢印は「使う」の向き。 ----
// 機能ごとのファイルから土台への矢印は、ほとんどが document-format.js を使うので、段から段への1本にまとめる(ファイルごとの正確なつながりは、下の表の「使うファイル」)。
const nodeId = (file) => "n_" + file.replace(/[^A-Za-z0-9]/g, "_");
const label = (file, title) => `${nodeId(file)}["${file}<br/>${title}"]`;
const inLayer = (layer) => model.files.filter((f) => f.layer === layer);
const layerOf = Object.fromEntries(model.files.map((f) => [f.file, f.layer]));
const edges = model.files.flatMap((f) => [...new Set(f.uses.map((u) => u.file))].map((to) => [f.file, to]));
const featureToBase = [...new Set(edges.filter(([from, to]) => layerOf[from] === "feature" && layerOf[to] === "base").map(([, to]) => to))];
const mermaid = [
  '%%{init: {"flowchart": {"wrappingWidth": 260, "nodeSpacing": 30, "rankSpacing": 50}}}%%',
  "flowchart TB",
  '  subgraph L_shell["タブの外枠(tabs.html)"]',
  ...inLayer("shell").map((f) => "    " + label(f.file, f.title)),
  "  end",
  '  subgraph L_app["エディタ本体"]',
  ...inLayer("app").map((f) => "    " + label(f.file, f.title)),
  "  end",
  '  subgraph L_feature["機能ごとのファイル"]',
  "    direction LR",
  ...inLayer("feature").map((f) => "    " + label(f.file, f.title)),
  "  end",
  '  subgraph L_base["土台(エディタと保存HTMLで共用)"]',
  "    direction LR",
  ...inLayer("base").map((f) => "    " + label(f.file, f.title)),
  "  end",
  '  subgraph L_lazy["使うときに読む"]',
  ...inLayer("lazy").map((f) => "    " + label(f.file, f.title)),
  ...model.vendor.map((v) => "    " + label(v.file, v.title)),
  "  end",
  '  saved[("保存HTML<br/>1つの .html に本文・添付・読む動き")]',
  '  desk["デスクトップ版<br/>src-tauri/src/main.rs"]',
  ...edges.filter(([from, to]) => !(layerOf[from] === "feature" && layerOf[to] === "base"))
    .map(([from, to]) => `  ${nodeId(from)} --> ${nodeId(to)}`),
  ...featureToBase.map((to) => `  L_feature --> ${nodeId(to)}`),
  ...inLayer("lazy").map((f) => `  ${nodeId("app.js")} -.->|使うときに読む| ${nodeId(f.file)}`),
  ...model.vendor.map((v) => `  ${nodeId("app.js")} -.->|使うときに読む| ${nodeId(v.file)}`),
  `  ${nodeId("app.js")} -.->|保存・開く などを頼む| desk`,
  ...inLayer("shell").map((f) => `  ${nodeId(f.file)} -->|タブごとに iframe で開く| ${nodeId("app.js")}`),
  ...inLayer("shell").map((f) => `  ${nodeId(f.file)} -.->|窓を作る・落としたファイル・閉じる確かめ| desk`),
  `  ${nodeId("document-format.js")} ==>|書き出す| saved`,
  `  ${nodeId("document-style.js")} ==>|本文の CSS| saved`,
].join("\n");

// ---- 文書(保存形式 2.0 の JSON。sample/sample-doc.mjs と同じ書き方) ----
let seq = 0;
const id = (prefix) => prefix + "-" + (seq += 1);
const p = (text) => ({ id: id("p"), type: "paragraph", text });
const h1 = (text) => ({ id: id("h"), type: "heading1", text });
const bullets = (items) => items.map((text) => ({ id: id("li"), type: "bullet", text }));
const table = (rows, caption) => ({ id: id("t"), type: "table", headerRow: true, rows, ...(caption ? { caption } : {}) });
const code = (text) => ({ id: id("c"), type: "code", text, language: "bash" });

const fileRows = [
  ["ファイル", "何の機能か", "行数", "読むとき", "出す窓口", "使うファイル"],
  ...model.files.map((f) => [
    f.file, f.role, String(details[f.file].lines), f.loaded === "lazy" ? "使うとき" : "起動のとき",
    f.provides.map((name) => "window." + name).join("・") || "なし",
    [...new Set(f.uses.map((u) => u.file))].join("・") || "なし",
  ]),
  ...model.vendor.map((v) => [v.file, v.role, "", "使うとき", "", ""]),
];

const sectionPage = (file, pageId, intro) => ({
  id: pageId,
  title: file + " の中の区切り",
  icon: "🗂️",
  blocks: [
    p(intro),
    p(`${file} は ${details[file].lines} 行(${today} に数えた)。下の表は、ファイルの中の「// ---- 名前 ----」の見出しを上から並べたもの。行の番号はその時点のもの。`),
    table([["行", "区切り"], ...details[file].sections.map((s) => [String(s.line), s.title])]),
  ],
});

const PAGES = [
  {
    id: "P-arch",
    title: "Monolio の JS の構成",
    icon: "🧭",
    blocks: [
      p("Monolio のアプリ(editor-pwa)の JavaScript が、どのファイルに分かれていて、それぞれ何の機能で、どれがどれを使っているかの図です。"
        + "この文書は scripts/build-architecture.mjs がソースから読み取って作りました(つながりは手で書いていません)。"),
      { id: id("co"), type: "callout", icon: "🧭", text: "図の矢印は「使う」の向きです(A → B は、A が B の窓口を使う)。点線は、起動のときではなく使うときに読むもの・頼むもの。太い矢印は、保存HTMLに書き出すもの。" },
      h1("全体の図"),
      { id: "fig-arch", type: "mermaid", text: mermaid, caption: "JS のファイルとつながり" },
      h1("ファイルの一覧"),
      p("どのファイルも「普通のスクリプト」で、読み込むと window.名前 に窓口を1つ載せます(ES modules ではない。file:// で開くため。HANDOVER §4.51)。index.html は上の表の順に読みます。使う側より、使われる側を先に読みます。"),
      table(fileRows, "ファイルと役割"),
      h1("保存HTMLに入るもの"),
      p("保存HTMLには、本文・添付と一緒に、読むための小さな動き(document-format.js の portableRuntime)と本文の CSS(document-style.js)が入ります。"
        + "読む動きのうち、次の関数はエディタと同じ関数のソースをそのまま埋め込んでいます(同じ確かめ方を2つ作らないため)。"),
      ...bullets(model.embeddedInSavedHtml.map((name) => name)),
      h1("デスクトップ版への頼みごと"),
      p("デスクトップ版(Tauri)では、app.js がファイルの保存・開く・リンクを開くなどを、src-tauri/src/main.rs のコマンドに頼みます(invoke)。頼むコマンドは次のとおりです。"),
      ...bullets(model.desktopCommands),
      h1("この図の作り直し方"),
      p("JS のファイルを足す・分ける、窓口(window.名前)やファイルどうしのつながりが変わったら、次のコマンドで作り直して、同じ PR に入れます。"
        + "新しいファイルは、scripts/architecture-map.mjs の ROLES に役割を1行足します。"),
      code("node scripts/build-architecture.mjs"),
      p("作り直し忘れは、全テストの architectureMapSuite が見張ります(下の指紋と、ソースから求め直した指紋を比べます)。行数と区切りの表は、作った時点のものです(行が増えただけでは作り直しを求めません)。"),
      p(`構成の指紋: ${fingerprint}(${today} に作った)`),
    ],
  },
  sectionPage("app.js", "P-app", "エディタ本体の中身。機能ごとの区切りの見出しを並べました。分けたファイル(表の計算・グラフ・貼り付け・提案の差分)の呼び口もここにあります。"),
  sectionPage("document-format.js", "P-format", "保存形式のファイルの中身。エディタと保存HTMLの両方が使う部分が、ここに集まっています。"),
];

const server = spawn(process.execPath, ["editor-pwa/server.mjs"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
await waitForServer(server);
const browser = await chromium.launch({ executablePath: chromePath });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.goto("http://127.0.0.1:" + PORT + "/");
  await page.waitForSelector("#blocks .block-content");
  const html = await page.evaluate((pages) => {
    const fmt = window.SingleHtmlFormat;
    const empty = fmt.readPortableHtml(fmt.buildPortableHtml({ pages: [{ id: "P", title: "P", blocks: [] }], fonts: [], attachments: [] }));
    const doc = fmt.documentOf({ ...empty.manifest, pages, trash: [], suggestions: [], settings: { headingNumbers: true } }, empty.attachmentStore, null);
    // アプリの保存と同じく、標準の書体の使っている字を埋め込む(Issue #387)。
    return window.FontSubset.embed(fmt.buildPortableHtml(doc));
  }, PAGES);
  await page.evaluate((h) => { window.showOpenFilePicker = async () => [{ getFile: async () => new File([h], "architecture.html", { type: "text/html" }) }]; }, html);
  await page.locator("#menu-file-button").click();
  await page.locator("#menu-open-document").click();
  await page.waitForFunction(() => {
    const row = document.querySelector(".block.type-mermaid");
    return row && (row.querySelector(".doc-mermaid-canvas svg") || row.querySelector(".mermaid-errors")?.textContent);
  }, null, { timeout: 60000 });
  const drawn = await page.evaluate(() => ({
    title: document.querySelector("#doc-title")?.textContent,
    error: document.querySelector(".block.type-mermaid .mermaid-errors")?.textContent || "",
    nodes: document.querySelectorAll(".block.type-mermaid .doc-mermaid-canvas svg .node").length,
  }));
  console.log(JSON.stringify(drawn));
  if (drawn.error || !drawn.nodes) throw new Error("図(Mermaid)が描けなかった: " + drawn.error);

  const saved = await page.evaluate(async () => {
    let out = "";
    window.showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (t) => { out += t; }, close: async () => {} }) });
    document.querySelector("#blocks .block-content").focus();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }));
    for (let i = 0; i < 300 && !out; i++) await new Promise((r) => setTimeout(r, 100));
    return out;
  });
  if (!saved || !saved.includes(fingerprint)) throw new Error("保存できなかった");
  await mkdir(dirname(OUTFILE), { recursive: true });
  await writeFile(OUTFILE, saved, "utf8");

  const viewer = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  viewer.on("pageerror", (e) => console.log("VIEWERERROR", e.message));
  await viewer.goto("file:///" + OUTFILE.replaceAll("\\", "/"));
  await viewer.waitForTimeout(800);
  const view = await viewer.evaluate(() => ({
    pages: document.querySelectorAll('section[id^="page-"]').length,
    mermaidSvgs: document.querySelectorAll(".doc-mermaid-canvas > svg").length,
    tables: document.querySelectorAll("table.doc-table").length,
  }));
  console.log("書き出した: " + OUTFILE + "(" + saved.length + " バイト・指紋 " + fingerprint + ")" + JSON.stringify(view));
  if (view.mermaidSvgs !== 1) throw new Error("保存HTMLに図が入っていない");
} finally {
  await browser.close();
  server.kill();
}
