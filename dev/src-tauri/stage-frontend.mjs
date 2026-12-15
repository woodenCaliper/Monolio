// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// Copies only the runtime assets of the PWA into src-tauri/frontend so the
// installer does not ship the test artifacts under editor-pwa/out.
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hasCspMeta, stripCspMeta } from "./strip-csp-meta.mjs";

const SOURCE = resolve("editor-pwa");
const TARGET = resolve("src-tauri/frontend");
const DESKTOP_SOURCE = resolve("src-tauri");
// 画面(index.html・tabs.html)が <script>・<link rel="stylesheet"> で読むファイルは、画面から読み取って同梱する(手で並べると、足したファイルを書き忘れて、
// exe が起動の途中で止まった。comments.js・suggest-mode.js を書き忘れ、本文が出なかった。2026-12-12。Issue #384)。ここには、それ以外のものだけを並べる。
const PAGES = ["index.html", "tabs.html"];
const OTHER_ASSETS = [
  ...PAGES,
  // 使うときに読む(<script> には書いていない)。
  "emoji-data.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-maskable.svg",
  // デスクトップ版では SW を使わない(app.js が登録せず、残りは外す)が、右下のバージョン表示がこのファイルの版数文字列を読むので同梱する。
  "service-worker.js",
  "vendor/mermaid/mermaid.min.js",
  "vendor/harfbuzz/harfbuzz-subset.wasm",
  "vendor/harfbuzz/LICENSE",
  "vendor/harfbuzz/COPYING-harfbuzz",
  "vendor/mermaid/LICENSE",
  "sample/monolio-features.html",
  "guide/usage.md",
  // ライセンス(Issue #234)。File メニューの「ライセンス情報…」が読む。
  "legal/LICENSE.txt",
  "legal/THIRD_PARTY_NOTICES.txt",
];
// Rust の部品の表記はデスクトップ版にだけ入る(ブラウザ版には無い)。元は src-tauri/legal/。
const DESKTOP_ONLY = ["legal/DESKTOP_THIRD_PARTY_NOTICES.txt"];

export async function pageFiles() {
  const files = [];
  for (const page of PAGES) {
    const html = await readFile(join(SOURCE, page), "utf8");
    for (const m of html.matchAll(/<(?:script[^>]*\ssrc|link rel="stylesheet" href)="\.\/([^"]+)"/g)) if (!files.includes(m[1])) files.push(m[1]);
  }
  return files;
}
// 標準の書体(Issue #387)は fonts/ の中を全部入れる(書体とライセンスの文。並べると、書体を足したときに書き忘れる)。
export async function fontFiles() {
  return (await readdir(join(SOURCE, "fonts"))).sort().map((name) => "fonts/" + name);
}
export async function stagedAssets() {
  return [...new Set([...OTHER_ASSETS, ...(await pageFiles()), ...(await fontFiles())])];
}

// 見張りのテスト(appSplitSuite)が読み込むときは、同梱しない。
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ASSETS = await stagedAssets();
  await rm(TARGET, { recursive: true, force: true });
  for (const asset of ASSETS) {
    const to = join(TARGET, asset);
    await mkdir(dirname(to), { recursive: true });
    await cp(join(SOURCE, asset), to, { recursive: true });
  }
  for (const asset of DESKTOP_ONLY) {
    const to = join(TARGET, asset);
    await mkdir(dirname(to), { recursive: true });
    await cp(join(DESKTOP_SOURCE, asset), to);
  }
  // ブラウザ版の CSP の meta は外す(exe の CSP は tauri.conf.json が正。理由は strip-csp-meta.mjs)。
  // 外せなかったら同梱を止める(meta が残ると、exe で保存・開くが CSP で止まる)。
  for (const page of ["index.html", "tabs.html"]) {
    const staged = join(TARGET, page);
    const stripped = stripCspMeta(await readFile(staged, "utf8"));
    if (hasCspMeta(stripped)) throw new Error("stage-frontend: CSP の meta を " + page + " から外せませんでした");
    await writeFile(staged, stripped, "utf8");
  }
  console.log(`staged ${ASSETS.length + DESKTOP_ONLY.length} files into ${TARGET}`);
}
