// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// 機能見本(docs/sample/monolio-features.html と monolio-features.en.html)を作り直すスクリプト。
//   node sample/build-sample.mjs                日本語版と英語版の両方を作る
//   node sample/build-sample.mjs --lang=ja      日本語版だけ
//   node sample/build-sample.mjs --lang=en      英語版だけ(文は sample/sample-strings.mjs の表で日本語から置き換える)
//   --out=<ファイル>  書き出し先を変える(--lang を付けたとき)   --shots=<フォルダ>  画面の写真を出す   --dump=<ファイル>  日本語の文の一覧を書き出して終わる
// アプリ(editor-pwa)を自前のサーバー(ポート 4177)で開き、アプリの保存(Ctrl+S)と同じ経路で書き出す(グラフの絵・表の式の計算結果は、アプリが描いたものがそのまま入る)。
// 機能を足したら、sample/sample-doc.mjs にその機能を使う見本を足して、日本語版・英語版の両方を作り直す(スキル monolio-docs-build)。日本語の文を足したら、sample/sample-strings.mjs の EN にも英語を足す(足りないと警告が出る)。
import { chromium } from "playwright-core";
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromePath, waitForServer } from "../editor-pwa/tests/lib.mjs";
import { EN } from "./sample-strings.mjs";
import { PAGES, TRASH, SETTINGS, SUGGESTIONS, COMMENTS } from "./sample-doc.mjs";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const flag = (name) => process.argv.find((a) => a.startsWith("--" + name + "="))?.slice(name.length + 3) || "";
const LANG = flag("lang");
if (!LANG) {
  // 両方作る: 同じポートを使うので、順に別のプロセスで流す。
  for (const lang of ["ja", "en"]) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--lang=" + lang, ...process.argv.slice(2)], { stdio: "inherit" });
    if (r.status !== 0) process.exit(r.status || 1);
  }
  process.exit(0);
}
if (LANG !== "ja" && LANG !== "en") throw new Error("--lang は ja か en");
const EN_MODE = LANG === "en";
const OUTFILE = flag("out") || fileURLToPath(new URL(EN_MODE ? "../../docs/sample/monolio-features.en.html" : "../../docs/sample/monolio-features.html", import.meta.url));
const SHOTDIR = flag("shots");
const DUMPFILE = flag("dump");
const shot = (name) => SHOTDIR + "/" + name + (EN_MODE ? ".en" : "") + ".png";
const tr = (text) => (EN_MODE ? (EN[text] ?? text) : text);
const PORT = 4177;
const server = spawn(process.execPath, ["editor-pwa/server.mjs"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } });
await waitForServer(server);
const browser = await chromium.launch({ executablePath: chromePath });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://127.0.0.1:" + PORT + "/");
await page.waitForSelector("#blocks .block-content");

// 動画の見本(v273)。毎回作ると中身が変わるので、一度作った短い webm(sample/sample-video.webm)を使う。
const sampleVideo = (await readFile(fileURLToPath(new URL("./sample-video.webm", import.meta.url)))).toString("base64");
// PDF の見本(v277)。一度作った試験成績書(sample/sample-report.pdf。2ページ)を使う。
const sampleModel = (await readFile(fileURLToPath(new URL("./sample-model.3mf", import.meta.url)))).toString("base64");
const samplePdf = (await readFile(fileURLToPath(new URL("./sample-report.pdf", import.meta.url)))).toString("base64");
const built = await page.evaluate(async ([videoBase64, pdfBase64, T, dict, dumpMode, sample, modelBase64]) => {
  const fmt = window.SingleHtmlFormat;
  const canvas = document.createElement("canvas");
  canvas.width = 640; canvas.height = 240;
  const g = canvas.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 640, 240);
  const box = (x, label, color) => {
    g.fillStyle = color; g.fillRect(x, 80, 150, 80);
    g.fillStyle = "#ffffff"; g.font = "bold 20px sans-serif"; g.textAlign = "center"; g.fillText(label, x + 75, 127);
  };
  box(30, T.sensor, "#2f6fb2"); box(245, T.board, "#16835f"); box(460, T.motor, "#c1512f");
  g.strokeStyle = "#555"; g.lineWidth = 3;
  [[180, 245], [395, 460]].forEach(([a, b]) => { g.beginPath(); g.moveTo(a, 120); g.lineTo(b - 6, 120); g.stroke(); g.beginPath(); g.moveTo(b, 120); g.lineTo(b - 12, 112); g.lineTo(b - 12, 128); g.fill(); });
  g.fillStyle = "#333"; g.font = "16px sans-serif"; g.textAlign = "center"; g.fillText(T.caption, 320, 210);
  const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const image = await fmt.fileToAttachment(new File([png], "system.png", { type: "image/png" }), "att-image");
  const csv = T.csvHead + "\n0,25.0,1.2\n10,31.5,1.4\n20,38.2,1.5\n";
  const file = await fmt.fileToAttachment(new File([csv], "measurement.csv", { type: "text/csv" }), "att-csv");
  const videoBytes = Uint8Array.from(atob(videoBase64), (ch) => ch.charCodeAt(0));
  const video = await fmt.fileToAttachment(new File([videoBytes], "試験の様子.webm", { type: "video/webm" }), "att-video");
  const pdfBytes = Uint8Array.from(atob(pdfBase64), (ch) => ch.charCodeAt(0));
  const pdf = await fmt.fileToAttachment(new File([pdfBytes], "試験成績書.pdf", { type: "application/pdf" }), "att-pdf");
  // 音声の見本(Issue #164)。毎回同じ中身になるよう、ここで決まった音(ド・ミ・ソ、1.5 秒、8 kHz・8 ビットの WAV)を作る。
  const rate = 8000;
  const samples = Uint8Array.from({ length: rate * 1.5 }, (_, i) => {
    const freq = [523.25, 659.25, 783.99][Math.min(2, Math.floor(i / (rate * 0.5)))];
    return Math.round(128 + 60 * Math.sin(2 * Math.PI * freq * i / rate) * Math.min(1, (rate * 1.5 - i) / 400));
  });
  const wav = new Uint8Array(44 + samples.length);
  const wavView = new DataView(wav.buffer);
  const ascii = (offset, text) => [...text].forEach((ch, k) => wavView.setUint8(offset + k, ch.charCodeAt(0)));
  ascii(0, "RIFF"); wavView.setUint32(4, 36 + samples.length, true); ascii(8, "WAVE"); ascii(12, "fmt ");
  wavView.setUint32(16, 16, true); wavView.setUint16(20, 1, true); wavView.setUint16(22, 1, true); wavView.setUint32(24, rate, true);
  wavView.setUint32(28, rate, true); wavView.setUint16(32, 1, true); wavView.setUint16(34, 8, true); ascii(36, "data"); wavView.setUint32(40, samples.length, true);
  wav.set(samples, 44);
  const audio = await fmt.fileToAttachment(new File([wav], "確認音.wav", { type: "audio/wav" }), "att-audio");
  const modelBytes = Uint8Array.from(atob(modelBase64), (ch) => ch.charCodeAt(0));
  const model = await fmt.fileToAttachment(new File([modelBytes], "L字の金具.3mf", { type: "model/3mf" }), "att-model");

  const isJa = (s) => /[　-ヿ㐀-鿿＀-￯]/.test(s);
  const walk = (v, f) => (typeof v === "string" ? f(v) : Array.isArray(v) ? v.map((x) => walk(x, f)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, f)])) : v);
  const found = [];
  const missing = [];
  const translate = (value) => walk(value, (s) => {
    if ((isJa(s) || (dict && Object.hasOwn(dict, s))) && !found.includes(s)) found.push(s);
    if (!dict) return s;
    if (Object.hasOwn(dict, s)) return dict[s];
    if (isJa(s) && !missing.includes(s)) missing.push(s);
    return s;
  });
  const pages = translate(sample.PAGES);
  const trash = translate(sample.TRASH);
  const suggestions = translate(sample.SUGGESTIONS);
  const comments = translate(sample.COMMENTS);
  if (dumpMode) return { dump: found };
  const attached = fmt.readPortableHtml(fmt.buildPortableHtml({ pages: [{ id: "P", title: "P", blocks: [] }], fonts: [], attachments: [image, file, video, pdf, audio, model] }));
  const manifest = {
    ...attached.manifest,
    pages, trash, suggestions, comments,
    settings: sample.SETTINGS,
    attachments: translate(attached.manifest.attachments),
  };
  const doc = fmt.documentOf(manifest, attached.attachmentStore, null);
  // アプリの保存と同じく、標準の書体の使っている字を埋め込む(Issue #387)。
  return window.FontSubset.embed(fmt.buildPortableHtml(doc)).then((html) => ({ html, missing, found }));
}, [sampleVideo, samplePdf, { sensor: tr("センサー"), board: tr("制御基板"), motor: tr("モーター"), caption: tr("システム構成(添付した画像)"), csvHead: tr("時刻,温度,電流") }, EN_MODE ? EN : null, !!DUMPFILE, { PAGES, TRASH, SETTINGS, SUGGESTIONS, COMMENTS }, sampleModel]);

if (DUMPFILE) {
  await writeFile(DUMPFILE, JSON.stringify(built.dump, null, 1), "utf8");
  console.log("日本語の文字列 " + built.dump.length + " 件を書き出しました: " + DUMPFILE);
  await browser.close(); server.kill(); process.exit(0);
}
const html = built.html;
if (EN_MODE) {
  console.log("英語版の置き換え漏れ: " + built.missing.length + " 件");
  built.missing.forEach((s) => console.log("  " + JSON.stringify(s)));
  const TR_KEYS = ["センサー", "制御基板", "モーター", "システム構成(添付した画像)", "時刻,温度,電流"];
  const unused = Object.keys(EN).filter((key) => !built.found.includes(key) && !TR_KEYS.includes(key));
  if (unused.length) console.log("英語の表にあって文書に無い文: " + unused.length + " 件(sample/sample-strings.mjs から消す)");
  unused.forEach((s) => console.log("  " + JSON.stringify(s).slice(0, 100)));
  if (built.missing.length) { await browser.close(); server.kill(); process.exit(1); }
}

await page.evaluate((h) => { window.showOpenFilePicker = async () => [{ getFile: async () => new File([h], "tour.html", { type: "text/html" }) }]; }, html);
await page.locator("#menu-file-button").click();
await page.locator("#menu-open-document").click();
await page.waitForTimeout(1500);
await page.waitForFunction(() => document.querySelectorAll(".block.type-mermaid .doc-mermaid-canvas svg").length === 2, null, { timeout: 30000 }).catch(() => {});
const check = await page.evaluate(() => ({
  status: document.querySelector("#status")?.textContent,
  title: document.querySelector("#doc-title")?.textContent,
  blocks: document.querySelectorAll("#blocks .block").length,
  charts: [...document.querySelectorAll("#blocks .block.type-chart")].map((row) => (row.querySelector(".chart-errors")?.textContent || "ok") + "/" + row.querySelectorAll(".doc-chart-canvas :is(rect,circle,path,polyline)").length),
  mermaid: [...document.querySelectorAll("#blocks .block.type-mermaid")].map((row) => (row.querySelector(".mermaid-errors")?.textContent || "ok") + "/" + row.querySelectorAll(".doc-mermaid-canvas svg text").length),
  formulas: [...document.querySelectorAll('.block[data-id="tbl-sales"] td')].map((td) => td.textContent).slice(-4),
  pages: [...document.querySelectorAll("#page-tree .doc-page-tree-item")].map((e) => e.textContent),
  codeHighlights: document.querySelectorAll("#blocks .block.type-code").length + " code / "
    + [...(window.CSS?.highlights?.keys?.() || [])].filter((name) => name.startsWith("code-")).reduce((sum, name) => sum + CSS.highlights.get(name).size, 0) + " ranges",
  suggestions: document.querySelector("#suggest-toggle")?.textContent + " / marks " + document.querySelectorAll(".sg-del, .sg-ins, .sg-cell, .sg-block-ins").length,
}));
console.log(JSON.stringify(check));
if (SHOTDIR) await page.screenshot({ path: shot("tour-editor") });

await page.locator("#menu-file-button").click();
await page.locator("#menu-check-document").click();
await page.waitForFunction(() => {
  const summary = document.querySelector("#check-pane .ck-summary");
  return summary && !summary.classList.contains("ck-checking");
}, null, { timeout: 60000 }).catch(() => {});
const checked = await page.evaluate(() => ({
  summary: document.querySelector("#check-pane .ck-summary-title")?.textContent,
  byPage: [...document.querySelectorAll("#check-pane .ck-group-issues .ck-page")].map((p) => p.querySelector(".ck-page-title").textContent),
  unchecked: document.querySelectorAll("#check-pane .ck-group-unchecked .ck-item").length,
}));
console.log("文書チェック(" + LANG + "): " + JSON.stringify(checked));
await page.locator("#check-pane .sg-pane-close").click();

const MERMAID_ALL_TITLE = tr("図(Mermaid)の全種類");
await page.locator("#page-tree .doc-page-tree-item", { hasText: MERMAID_ALL_TITLE }).first().click();
await page.waitForFunction(() => {
  const rows = [...document.querySelectorAll("#blocks .block.type-mermaid")];
  return rows.length > 0 && rows.every((row) => row.querySelector(".doc-mermaid-canvas svg") || row.querySelector(".mermaid-errors"));
}, null, { timeout: 180000 }).catch(() => {});
const mermaidAll = await page.evaluate(() => ({
  title: document.querySelector("#doc-title")?.textContent,
  results: [...document.querySelectorAll("#blocks .block.type-mermaid")].map((row) => {
    const keyword = (row.querySelector(".block-content")?.textContent || "").trim().split(/\s/)[0];
    const error = row.querySelector(".mermaid-errors")?.textContent || "";
    const svg = row.querySelector(".doc-mermaid-canvas svg");
    return { keyword, status: error ? "error: " + error.slice(0, 120) : svg ? "ok" : "not drawn", texts: svg ? svg.querySelectorAll("text").length : 0 };
  }),
}));
console.log("Mermaid の全種類(" + mermaidAll.title + "): " + mermaidAll.results.length + " 図");
mermaidAll.results.forEach((r) => console.log("  " + (r.status === "ok" ? "ok   " : "NG   ") + r.keyword.padEnd(20) + " texts=" + r.texts + (r.status === "ok" ? "" : "  " + r.status)));
const mermaidNg = mermaidAll.results.filter((r) => r.status !== "ok").length;
console.log("  → ok " + (mermaidAll.results.length - mermaidNg) + " / NG " + mermaidNg);
if (SHOTDIR) await page.screenshot({ path: shot("tour-mermaid-all") });
await page.locator("#page-tree .doc-page-tree-item", { hasText: tr("Monolio 機能見本") }).first().click();
await page.waitForTimeout(500);

const saved = await page.evaluate(async () => {
  let out = "";
  window.showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (t) => { out += t; }, close: async () => {} }) });
  document.querySelector("#blocks .block-content").focus();
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }));
  for (let i = 0; i < 300 && !out; i++) await new Promise((r) => setTimeout(r, 100));
  return out;
});
if (!saved) throw new Error("save produced nothing");
await writeFile(OUTFILE, saved, "utf8");
// 日本語版はアプリにも同梱する(editor-pwa/sample/。docs/sample と同じ中身を sampleBundledSuite が見張る)。--out で別の場所へ書いたとき(試し書き)は、同梱の側を書き換えない。
if (!EN_MODE && !flag("out")) await writeFile(fileURLToPath(new URL("../editor-pwa/sample/monolio-features.html", import.meta.url)), saved, "utf8");
console.log("saved bytes", saved.length);

const viewer = await browser.newPage({ viewport: { width: 1100, height: 900 } });
viewer.on("pageerror", (e) => console.log("VIEWERERROR", e.message));
await viewer.goto("file:///" + OUTFILE.replaceAll("\\", "/"));
await viewer.waitForTimeout(1000);
console.log(JSON.stringify(await viewer.evaluate(() => ({
  svgCharts: document.querySelectorAll(".doc-chart:not(.doc-mermaid) svg").length,
  images: [...document.querySelectorAll("img")].map((i) => i.naturalWidth),
  math: document.querySelectorAll("math").length,
  mermaidSvgs: document.querySelectorAll(".doc-mermaid-canvas > svg").length,
  mermaidSvgsByPage: Object.fromEntries([...document.querySelectorAll('section[id^="page-"]')]
    .map((s) => [s.querySelector("h1")?.textContent || s.id, s.querySelectorAll(".doc-mermaid-canvas > svg").length]).filter(([, n]) => n > 0)),
  mermaidWithoutSvg: [...document.querySelectorAll(".doc-mermaid")].filter((m) => !m.querySelector(".doc-mermaid-canvas > svg")).length,
  tables: document.querySelectorAll("table.doc-table").length,
  codeLanguages: [...document.querySelectorAll("pre[data-language]")].map((pre) => pre.dataset.language + ":" + pre.querySelectorAll("span[class^='tok-']").length),
  headingNumbers: document.querySelectorAll(".heading-number").length,
  headingRefs: [...document.querySelectorAll('a.figure-ref[href^="#block-"]:not(.is-block)')].map((a) => a.textContent),
  blockLinks: [...document.querySelectorAll("a.figure-ref.is-block")].map((a) => a.textContent + (document.getElementById(a.getAttribute("href").slice(1)) ? "" : " (行き先なし)")),
}))));
if (SHOTDIR) await viewer.screenshot({ path: shot("tour-saved"), fullPage: true });
await browser.close();
server.kill();
