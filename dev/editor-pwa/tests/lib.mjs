// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readdir, readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// パスはどれもリポジトリ直下からの相対で書いてある。どこから起動しても同じ場所を指すよう、
// 最初に作業ディレクトリをリポジトリ直下へ移す(editor-pwa/ で起動すると
// editor-pwa/editor-pwa/out へ書き出していた)。
process.chdir(fileURLToPath(new URL("../..", import.meta.url)));

export const OUT = resolve(process.env.PAGELITH_TEST_OUT || "editor-pwa/out");
export const DOWNLOADS = join(OUT, "downloads");
export const FIXTURE = join(OUT, "fixture.txt");
// 埋め込みフォントの試験用ファイル。Windows ではシステムのフォントをそのまま使う。
// 無い環境(クラウドの Linux 等)では別のフォントを out/fonts へ同じファイル名で写して使う
// (書体名はファイル名から決まるので、検査の内容は変わらない。写すのは起動直前)。
export const fontFixture = (name) => existsSync(`C:/Windows/Fonts/${name}`) ? `C:/Windows/Fonts/${name}` : join(OUT, "fonts", name);
export const FONT_FIXTURE = fontFixture("MTEXTRA.TTF");
export const FONT_FAMILY = "MTEXTRA";
export const UNUSED_FONT_FIXTURE = fontFixture("OUTLOOK.TTF");
export const UNUSED_FONT_FAMILY = "OUTLOOK";
export const FALLBACK_FONT_SOURCES = [
  // M PLUS 1 Code の小さな切れ端(各 1KB。SIL OFL)。以前は node_modules/@fontsource から取っていたが、使うのはこの2つだけなので
  // テストの置き場へ移し、@fontsource(フォント約 6,100 ファイル・48MB。v122 でアプリへの同梱をやめた残り)は外した。
  "editor-pwa/tests/fixtures/fonts/m-plus-1-code-0-400-normal.woff2",
  "editor-pwa/tests/fixtures/fonts/m-plus-1-code-0-500-normal.woff2",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
];
// デスクトップ版が同梱するファイルの一覧(JSON の文字列。'"名前"' を含むかで見る)。同梱の一覧は画面から読み取るので、
// stage-frontend.mjs の中身ではなく、出来上がる一覧を見る。
export async function stagedAssetList() {
  const { stagedAssets } = await import(pathToFileURL(resolve("src-tauri/stage-frontend.mjs")).href);
  return JSON.stringify(await stagedAssets());
}

export const PORT = Number(process.env.PAGELITH_TEST_PORT || 4174);

// 今の保存形式の版(document-format.js の VERSION)。テストは版の数字を直に書かず、これ(ページの中では
// window.SingleHtmlFormat.VERSION)と比べる。版を上げるたびにテストを書き換えないため(版の上げ直しで十数か所を直していた)。
// 版の数字そのものは pagesSuite の formatVersionBumpedForPages の1か所だけで見る(版を上げたことを、そこで意図して書き換える)。
export const FORMAT_VERSION = /const VERSION = "([^"]+)"/.exec(readFileSync("editor-pwa/document-format.js", "utf8"))[1];
export const hasFormatVersion = (html) => new RegExp('"formatVersion":\\s*"' + FORMAT_VERSION.replace(/\./g, "\\.") + '"').test(String(html));

// ---- テストの読み口: 保存HTMLの manifest(先頭の JSON) ----
// 保存HTMLから manifest を取り出す・書き換えるのは、ここ(Node 側)と、ページの中の window.SingleHtmlFormat.readPortableHtml(text).manifest
// (アプリの境目そのもの)だけにする(保存形式 2.0 の PR1。docs/format-2.0-design.md §9)。テストごとに取り出し方を書かない。
const MANIFEST_MARKER = 'id="document-manifest">';
function manifestRange(html) {
  const text = String(html);
  const at = text.indexOf(MANIFEST_MARKER);
  if (at < 0) throw new Error("No document manifest found");
  const start = at + MANIFEST_MARKER.length;
  return { start, end: text.indexOf("</script>", start) };
}
export function manifestOfHtml(html) {
  const { start, end } = manifestRange(html);
  return JSON.parse(String(html).slice(start, end));
}
export function editManifestInHtml(html, edit) {
  const text = String(html);
  const { start, end } = manifestRange(text);
  const manifest = JSON.parse(text.slice(start, end));
  const next = edit(manifest) ?? manifest;
  return text.slice(0, start) + "\n" + JSON.stringify(next, null, 2).replace(/</g, "\\u003c") + "\n" + text.slice(end);
}
export function flatBlocksOf(source) {
  const pages = Array.isArray(source) ? source : source?.pages || [];
  const out = [];
  const visit = (blocks) => (blocks || []).forEach((block) => {
    if (!block || typeof block !== "object") return;
    out.push(block);
    (block.columns || []).forEach((column) => visit(column.blocks));
    visit(block.children);
  });
  pages.forEach((page) => visit(page.blocks));
  return out;
}
// 添付の中身(chunks)は外す。保存して開き直した結果の意味を見るテスト用(2.0 の JSON の形そのものは manifestOfHtml で見る)。
export function innerDocOfHtml(page, html) {
  return page.evaluate((text) => {
    // 本文は平らな並びの形(render-unify ② で中の文書は木。テストは平らな形で読む: flatDocumentOf)。
    const doc = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(text));
    return JSON.parse(JSON.stringify({ ...doc, attachments: doc.attachments.map(({ chunks, ...rest }) => rest) }));
  }, html);
}
export function plainTextOf(text) {
  return Array.isArray(text) ? text.map((run) => (typeof run === "string" ? run : run?.text ?? "")).join("") : String(text ?? "");
}

// 保存形式が pages[] になった(0.8.0)。parsePortableHtml は旧形式(blocks[])を読んだときも
// 1ページに包んで返すので、解析結果の本文は常に pages[].blocks を辿る。
// ヘルパー関数にしないのは、同じ式を page.evaluate の中(ブラウザ側)でも使うため。
// テスト用ブラウザ: CHROME_PATH → Windows 既定の Chrome → Linux/mac の定番の場所 →
// Claude Code の web 版(クラウド)に入っている chromium(apt が塞がれていて `pwa:browser` が使えない) →
// どれも無ければ undefined(playwright-core が自前で入れた chromium。`npm run pwa:browser`)。
export const chromePath = [
  process.env.CHROME_PATH,
  process.platform === "win32" ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" : null,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/opt/pw-browsers/chromium",
].find((path) => path && existsSync(path));

export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function downloadedFiles() {
  if (!existsSync(DOWNLOADS)) return [];
  const names = await readdir(DOWNLOADS);
  return Promise.all(names.map(async (name) => {
    const path = join(DOWNLOADS, name);
    const s = await stat(path);
    const bytes = await readFile(path);
    return { name, size: s.size, sha256: sha256(bytes) };
  }));
}

export function waitForServer(server) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("server did not start")), 10000);
    server.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      if (text.includes("http://127.0.0.1")) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

// アプリは selectionchange からの書式の表示の見直しを1フレームに1回にまとめている(v279。#204)ので、20ms では
// 全テストが重いときに間に合わないことがあった(core の文字色・背景色のツールバーの確かめが時々赤になった)。
export async function nextFrames(page, count = 2) {
  await page.evaluate((n) => new Promise((done) => {
    const step = (left) => (left <= 0 ? done() : requestAnimationFrame(() => step(left - 1)));
    step(n);
  }), count);
}

// これで同じ3つのブロック(見出し1・段落・ToDo)の文書にする。アプリの書き出し(buildPortableHtml)で作った HTML を、ふつうの「開く」で
// 読ませる: 打って作るのと違い、変更なし・Undo の履歴なしで始まる(新しい文書と同じ)。
// PC に入っている書体の代わり(Issue #400)。ブラウザの Local Font Access(queryLocalFonts)を偽物に替え、許可も済みにする。
// fonts: [{ family, path, style? }]。page か context に、ページを開く前に付ける。
export async function usePcFonts(target, fonts) {
  const faces = fonts.map((font) => ({ family: font.family, style: font.style || "Regular", base64: readFileSync(font.path).toString("base64") }));
  await target.addInitScript((faces) => {
    const bytesOf = (base64) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    window.queryLocalFonts = async () => faces.map((face) => ({
      family: face.family, fullName: face.family + " " + face.style, postscriptName: face.family.replace(/\s/g, "") + "-" + face.style, style: face.style,
      blob: async () => new Blob([bytesOf(face.base64)]),
    }));
    const query = navigator.permissions?.query?.bind(navigator.permissions);
    if (query) navigator.permissions.query = (descriptor) => descriptor?.name === "local-fonts" ? Promise.resolve({ state: "granted" }) : query(descriptor);
  }, faces);
}

export async function seedStarterBlocks(page) {
  const html = await page.evaluate(() => window.SingleHtmlFormat.buildPortableHtml({
    pages: [{
      id: crypto.randomUUID(),
      title: "Untitled",
      blocks: [
        { id: crypto.randomUUID(), type: "heading1", text: "技術文書エディタ" },
        { id: crypto.randomUUID(), type: "paragraph", text: "ここに本文を書きます。/ を入力するとブロックを追加できます。" },
        { id: crypto.randomUUID(), type: "todo", text: "単一HTMLとして保存する", checked: false },
      ],
    }],
    fonts: [],
    attachments: [],
  }));
  await page.setInputFiles("#open-input", { name: "starter.html", mimeType: "text/html", buffer: Buffer.from(html, "utf8") });
  await page.waitForFunction(() => document.querySelectorAll("#blocks .block-content").length === 3
    && document.querySelector("#blocks .block.type-heading1"));
}

export async function waitUntil(page, what, fn, arg = null, { timeout = 8000, soft = false } = {}) {
  try {
    await page.waitForFunction(fn, arg, { timeout });
    return true;
  } catch (error) {
    if (soft) return false;
    throw new Error("待っていた条件が満たされませんでした(" + timeout + "ms): " + what + " / " + String(error.message).split("\n")[0]);
  }
}

// 進めたい時間を計る動作(通知を出す・入力する)より前に installClock(page) を呼ぶこと
// (install より前に張られた本物のタイマーは進まない)。install のあとも時計は実時間どおりに流れる。
// page.clock は実際には BrowserContext の時計(同じ context の全ページに効く)なので、context ごとに1回だけ install する。
const clockInstalled = new WeakSet();
export async function installClock(page) {
  const context = page.context();
  if (clockInstalled.has(context)) return;
  await page.clock.install();
  clockInstalled.add(context);
}
export async function skipTime(page, ms) {
  await installClock(page);
  await page.clock.fastForward(ms);
}

// scrollable が 0 なら確かめにならないので、呼ぶ側は窓がスクロールする大きさにしておく。
export async function paneHeadStaysOnTop(page, selector) {
  return page.evaluate((sel) => {
    const pane = document.querySelector(sel);
    const head = pane?.querySelector(".sg-pane-head");
    const close = head?.querySelector(".sg-pane-close");
    if (!pane || !close) return { ok: false, missing: true };
    pane.scrollTop = pane.scrollHeight;
    const box = pane.getBoundingClientRect();
    const rect = close.getBoundingClientRect();
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const visible = rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
    const onTop = top === close || close.contains(top);
    const scrollable = pane.scrollHeight - pane.clientHeight;
    const scrolled = Math.round(pane.scrollTop);
    pane.scrollTop = 0;
    return { ok: scrollable > 0 && scrolled > 0 && visible && onTop, scrollable, scrolled, visible, onTop, headTop: Math.round(head.getBoundingClientRect().top - box.top) };
  }, selector);
}

// 上の帯の中で、ボタンの無い所を押す(右端には提案モードのボタンなどが並ぶので、左の並びと右の並びの間を探す)。
export async function clickNeutralArea(page) {
  const point = await page.evaluate(() => {
    const bar = document.querySelector("#menubar");
    const box = bar.getBoundingClientRect();
    const rects = [...bar.children].filter((item) => item.offsetParent).map((item) => item.getBoundingClientRect()).sort((p, q) => p.left - q.left);
    let best = { from: box.left, to: box.right, width: -1 };
    let cursor = box.left;
    for (const rect of [...rects, { left: box.right, right: box.right }]) {
      if (rect.left - cursor > best.width) best = { from: cursor, to: rect.left, width: rect.left - cursor };
      cursor = Math.max(cursor, rect.right);
    }
    return { x: (best.from + best.to) / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.click(point.x, point.y);
}

export async function openMenu(page, name) {
  await page.locator(`#menu-${name}-button`).click();
}

export const setFontSize = async (page, value) => {
  const field = page.locator("#format-size");
  await field.click();
  await field.fill(String(value));
  await field.press("Enter");
  await page.waitForTimeout(80);
};

// ブロックハンドルの ＋ で直下に空ブロックを追加する。Enter の型引き継ぎや
// 空リストの降格に左右されないので、テストの起点として決定的に使える。
export async function insertBlock(page, slashQuery = null) {
  // この Escape はポップオーバー掃除のため。v119 から表セルの中の Esc は
  // 「編集セッションのキャンセル」(打った文字が開始値へ戻る)なので、
  // セルにフォーカスが残っているときは先に blur で確定してから押す。
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active?.closest?.(".editor-table")) active.blur();
  });
  await page.keyboard.press("Escape");
  const anchorId = await page.evaluate(() => {
    const focused = document.activeElement?.closest?.("#blocks .block-content");
    if (focused?.isContentEditable) return focused.dataset.id;
    const editables = [...document.querySelectorAll("#blocks .block-content")]
      .filter((item) => item.isContentEditable);
    return editables[editables.length - 1]?.dataset.id ?? null;
  });
  if (!anchorId) throw new Error("no block to insert after");
  await page.locator(`#blocks .block[data-id="${anchorId}"] .insert-block`).click();
  if (slashQuery) {
    await page.keyboard.type("/" + slashQuery);
    await page.keyboard.press("Enter");
  }
}

export async function dragBlock(page, sourceText, targetText, placement) {
  const source = page.locator(".block", { hasText: sourceText }).locator(".drag-grip");
  const target = page.locator(".block", { hasText: targetText });
  await source.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  const sourceRect = await source.boundingBox();
  const targetRect = await target.boundingBox();
  if (!sourceRect || !targetRect) return false;
  const targetX = placement === "left"
    ? targetRect.x + 2
    : placement === "right"
      ? targetRect.x + targetRect.width - 2
      : targetRect.x + targetRect.width / 2;
  const targetY = placement === "before"
    ? targetRect.y + 2
    : placement === "after"
      ? targetRect.y + targetRect.height - 2
      : targetRect.y + targetRect.height / 2;
  await page.mouse.move(sourceRect.x + sourceRect.width / 2, sourceRect.y + sourceRect.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetX, targetY, { steps: 16 });
  await page.mouse.up();
  return true;
}

export async function pickFont(page, label) {
  await page.locator("#format-font").click();
  await page.locator("#format-font-list .font-option").filter({ has: page.getByText(label, { exact: true }) }).first().click();
}
