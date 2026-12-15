// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// アプリの JS の構成を、ソースから読み取る(手で書かない)。構成図(scripts/build-architecture.mjs が作る)と architectureMapSuite(図がソースと合っているか)が使う。
// 役割の説明だけは手で書く(ROLES)。ファイルを足したら、ここに1行足す(無いと architectureMapSuite が落ちる)。
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

export const ROLES = {
  "tex-math.js": { layer: "base", title: "数式の変換", role: "TeX の数式を MathML にする。エディタと保存HTMLで同じ変換を使う" },
  "document-format.js": { layer: "base", title: "保存形式", role: "保存HTMLの書き出しと読み込み、保存形式 2.0 の部品、本文の無害化、保存HTMLの中で動く部分(拡大表示・添付の確かめなど)。エディタと保存HTMLで共用" },
  "code-highlight.js": { layer: "base", title: "コードの色分け", role: "コードのブロックの言語の一覧と、字句の分け方(色分け)。エディタと保存HTMLで同じ分け方を使う" },
  "document-style.js": { layer: "base", title: "本文の見た目", role: "本文の見た目(CSS)の正。エディタと保存HTMLが同じ CSS を使う" },
  "font-subset.js": { layer: "base", title: "標準の書体", role: "同梱の標準の書体(Noto など)をエディタで読み込み、保存HTMLには使っている字・太さだけを切り出して埋め込む(hb-subset)" },
  "table-model.js": { layer: "feature", title: "表の形", role: "表のセルを作る・整える(行ごとの列数・結合の写し・セルの書式の鍵)と、データベースの列の種類。画面には触らない" },
  "table-formula.js": { layer: "feature", title: "表の計算", role: "表のセルの式(=SUM(B1:B2) など)の計算" },
  "chart.js": { layer: "feature", title: "グラフ", role: "グラフのコードを読んで絵(SVG)にする。値は表の計算から取る" },
  "document-check.js": { layer: "feature", title: "文書チェック", role: "保存・配布の前に、全ページから参照切れ・表の式のエラー・グラフや図や数式の誤りを集めて一覧にする" },
  "foreign-paste.js": { layer: "feature", title: "外からの貼り付け", role: "Notion や Web ページから貼ったものを、Monolio のブロックに変える" },
  "suggest-diff.js": { layer: "feature", title: "提案の差分", role: "提案(書き換えの案)の、文字の差分を求めて当てる" },
  "comments.js": { layer: "feature", title: "コメント", role: "文字・ブロックに付けるコメントの一覧・返信・解決と、畳んだときの 💬" },
  "suggest-mode.js": { layer: "feature", title: "提案モード", role: "自分の書き換えを本文に入れず、提案に変える(ボタン・案内の帯・基準との比べ)" },
  "markdown.js": { layer: "feature", title: "Markdown", role: "文書を Markdown(.md)に書き出す・Markdown を読み込んでページにする" },
  "diagram.js": { layer: "feature", title: "作図", role: "作図のコードを読み、SVG の文字列を描く(エディタと保存HTMLで同じ関数。DOM を使わない)。編集画面の書き戻しも受け持つ" },
  "diagram-drawio.js": { layer: "feature", title: "draw.io の貼り付け", role: "draw.io でコピーした図形・線(mxGraphModel の XML)を、作図の図形・線に変換する(作図の編集画面の貼り付けで使う)" },
  "diagram-editor.js": { layer: "feature", title: "作図の編集画面", role: "図形・文字・線をマウスで置き、動かし、つなぐ画面いっぱいの編集画面(エディタだけ。結果は作図のコードとして返す)" },
  "mesh-viewer.js": { layer: "feature", title: "3D のメッシュ", role: "STL・3MF・GLB を Worker で読み、WebGL で回す・断面を見る窓(エディタと保存HTMLで同じ物。保存HTMLには中身をそのまま入れる)" },
  "page-graph.js": { layer: "feature", title: "つながりの図", role: "ページを点、ページどうしのリンクを線にした図の形(点と線・置き場所・SVG)。つながりは保存形式の pageLinkEdges から作る。窓と動きは app.js" },
  "draft-store.js": { layer: "feature", title: "未保存の控え", role: "編集中の文書を、この端末のブラウザの中(IndexedDB)に控える置き場。落ちたときに戻せるようにする(どこへも送らない)" },
  "tabs.js": { layer: "shell", title: "タブの外枠", role: "窓の上のタブの帯(tabs.html)。文書ごとに index.html を iframe で開く。タブの並べ替え・窓の外への切り離し・窓どうしの移動と、デスクトップ版の窓ごとの知らせ(落としたファイル・開く要求・閉じるときの確かめ)を受け持つ(Issue #356)" },
  "app.js": { layer: "app", title: "エディタ本体", role: "画面・編集・キー操作・Undo・ページ・メニューなど、エディタのほぼ全部。ほかのファイルの窓口を呼んで組み立てる" },
  "emoji-data.js": { layer: "lazy", title: "絵文字の表", role: "絵文字の名前と文字の表。「:」で絵文字を打ち始めたときに初めて読む" },
};

export const LAZY = ["emoji-data.js"];
export const VENDOR = [{ file: "vendor/mermaid/mermaid.min.js", title: "Mermaid", role: "図(Mermaid)を描く。図のブロックがあるときに初めて読む(第三者のライブラリ)" }];

const APP = "editor-pwa";

function read(root, file) {
  return readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
}

// 行数や中の区切りは図の説明にだけ使い、構成(指紋)には入れない(行が増えるたびに図を作り直さなくてよいように)。
export function architectureModel(root) {
  const indexHtml = read(root, APP + "/index.html");
  const scripts = [...indexHtml.matchAll(/<script src="\.\/([^"]+)"><\/script>/g)].map((m) => m[1]);
  // タブの外枠(tabs.html)のスクリプトも数える(Issue #356)。
  const shell = [...read(root, APP + "/tabs.html").matchAll(/<script src="\.\/([^"]+)"><\/script>/g)].map((m) => m[1]).filter((file) => !scripts.includes(file));
  const files = [...shell, ...scripts, ...LAZY];
  const sources = Object.fromEntries(files.map((file) => [file, read(root, APP + "/" + file)]));
  const providerOf = {};
  for (const file of files) for (const m of sources[file].matchAll(/window\.([A-Z][A-Za-z]+)\s*=(?!=)/g)) providerOf[m[1]] = file;
  const model = files.map((file) => {
    const provides = Object.keys(providerOf).filter((name) => providerOf[name] === file).sort();
    const used = [...new Set([...sources[file].matchAll(/window\.([A-Z][A-Za-z]+)/g)].map((m) => m[1]))]
      .filter((name) => providerOf[name] && providerOf[name] !== file).sort();
    return {
      file,
      layer: ROLES[file]?.layer || null,
      title: ROLES[file]?.title || null,
      role: ROLES[file]?.role || null,
      loaded: LAZY.includes(file) ? "lazy" : "start",
      provides,
      uses: used.map((name) => ({ name, file: providerOf[name] })),
    };
  });
  const app = sources["app.js"] || "";
  const vendor = VENDOR.filter((v) => app.includes(v.file)).map((v) => ({ ...v }));
  const desktopCommands = [...new Set([...app.matchAll(/invoke\("([a-z_]+)"/g)].map((m) => m[1]))].sort();
  const embeddedInSavedHtml = [...new Set([...read(root, APP + "/document-format.js").matchAll(/embeddedSource\(([A-Za-z0-9_$]+)\)/g)].map((m) => m[1]))].sort();
  return { files: model, vendor, desktopCommands, embeddedInSavedHtml };
}

export function architectureFingerprint(model) {
  return createHash("sha256").update(JSON.stringify(model)).digest("hex").slice(0, 12);
}

export function fileDetails(root, file) {
  const text = read(root, APP + "/" + file);
  const lines = text.split("\n");
  const sections = [];
  lines.forEach((line, i) => {
    const m = /^ {2}\/\/ ---- (.+?) ----\s*$/.exec(line);
    if (m) sections.push({ line: i + 1, title: m[1] });
  });
  return { lines: lines.length, sections };
}

export function roleProblems(model) {
  const files = model.files.map((f) => f.file);
  return [
    ...files.filter((file) => !ROLES[file]).map((file) => "役割の説明が無い: " + file),
    ...Object.keys(ROLES).filter((file) => !files.includes(file)).map((file) => "もう読んでいない: " + file),
  ];
}
