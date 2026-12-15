// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// Windows のデスクトップ版(exe)の保存まわりを確かめる(v281)。Linux 版(linux-save-e2e.mjs)と違い、「外での書き換え」の確かめは無い。
// exe は WebView2 のデバッグの口つきで立て、画面の中は Playwright(CDP)で、OS の画面は windows-dialog.ps1 で操作する。
// 使い方(Windows): node src-tauri/windows-save-e2e.mjs <exe の場所>。OS の画面は窓のメッセージで操作し(前に出さない・キーを送らない)、窓は画面の外に置くので、流している間もマウスで PC を使ってよい。キーボードでは打たない(OS の画面が出るたびに焦点を取り、打った字がそこに入る。docs/handover/platform.md の「保存まわりを確かめる」)
import { chromium } from "../node_modules/playwright-core/index.mjs";
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
const exe = process.argv[2];
const dir = join(tmpdir(), "monolio-save-e2e");
const dialogScript = fileURLToPath(new URL("./windows-dialog.ps1", import.meta.url));
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dialog = (args) => { try { return execFileSync("pwsh", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", dialogScript, ...args, "-ProcessId", String(app.pid)], { encoding: "utf8" }).trim(); } catch (e) { return "error " + String(e.stdout || e.message).trim(); } };
const manifestOf = (file) => { const html = readFileSync(file, "utf8"); const m = 'id="document-manifest">'; const s = html.indexOf(m) + m.length; return JSON.parse(html.slice(s, html.indexOf("</script>", s))); };
// 窓は画面の外へ移し続ける(windows-offscreen.ps1)。目で見たいときは E2E_SHOW=1。
const offscreen = process.env.E2E_SHOW === "1" ? null : spawn("pwsh", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", fileURLToPath(new URL("./windows-offscreen.ps1", import.meta.url))], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
if (offscreen) await new Promise((r) => { offscreen.stdout.on("data", (d) => { if (String(d).includes("ready")) r(); }); offscreen.on("exit", r); });
const app = spawn(exe, [], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9334" }, stdio: "ignore" });
offscreen?.stdin.end(app.pid + "\n");
const results = {};
let browser = null;
try {
  for (let i = 0; i < 40 && !browser; i += 1) { await wait(500); browser = await chromium.connectOverCDP("http://127.0.0.1:9334").catch(() => null); }
  let page = null;
  for (let i = 0; i < 20 && !page; i += 1) { page = browser.contexts().flatMap((c) => c.pages()).find((p) => !p.url().startsWith("devtools")) || null; if (!page) await wait(500); }
  // 窓はタブの外枠(tabs.html)で、文書は今のタブの iframe の中(Issue #356)。
  const ed = async () => (await (await page.waitForSelector("#tab-frames iframe:not([hidden])", { timeout: 15000 })).contentFrame());
  await (await ed()).waitForSelector("#blocks .block-content", { timeout: 15000 });
  const tabCount = () => page.evaluate(() => document.querySelectorAll("#tab-list .tab").length);
  results.version = await (await ed()).evaluate(() => [...document.querySelectorAll("*")].map((n) => (n.childElementCount === 0 ? n.textContent : "")).find((t) => /^v\d+\.\d+\.\d+ · build \d+$/.test((t || "").trim())) || null);
  const made = await (await ed()).evaluate(async () => {
    const fmt = window.SingleHtmlFormat;
    const canvas = document.createElement("canvas"); canvas.width = 8; canvas.height = 8;
    const ctx = canvas.getContext("2d"); ctx.fillStyle = "#c1512f"; ctx.fillRect(0, 0, 8, 8);
    const bytes = new Uint8Array(await (await new Promise((r) => canvas.toBlob(r, "image/png"))).arrayBuffer());
    const image = await fmt.fileToAttachment(new File([bytes], "red dot.png", { type: "image/png" }), "att1");
    return {
      source: fmt.buildPortableHtml({ pages: [{ id: "P1", title: "保存の試し", blocks: [
        { id: "p1", type: "paragraph", text: "元の文" },
        { id: "img", type: "attachment", attachmentId: "att1" },
        { id: "t", type: "table", database: { columns: [{ type: "text" }, { type: "link" }] }, rows: [[{ text: "名前" }, { text: "行き先" }], [{ text: "A" }, { text: "リンク先", link: "linked.html" }]] },
      ] }], fonts: [], attachments: [image] }),
      linked: fmt.buildPortableHtml({ pages: [{ id: "L", title: "リンク先の文書", blocks: [{ id: "l1", type: "paragraph", text: "リンク先です" }] }], fonts: [], attachments: [] }),
      png: btoa(String.fromCharCode(...bytes)),
    };
  });
  const sourcePath = join(dir, "source doc.html");
  writeFileSync(sourcePath, made.source);
  writeFileSync(join(dir, "linked.html"), made.linked);
  const pngBytes = Buffer.from(made.png, "base64");
  // 押したことを先にアプリへ届ける(下の OS の画面の操作は Node を止めて待つので、送る前に止めると押されない)。
  const menu = async (id) => { await (await ed()).evaluate((x) => { setTimeout(() => document.getElementById(x).click(), 0); }, id); await wait(200); };
  const title = async () => (await ed()).evaluate(() => document.querySelector("#doc-title").textContent);
  const typeAt = async (css, text) => { await (await ed()).locator(css).first().click(); await page.keyboard.press("End"); await page.keyboard.type(text); };
  // 1) 開く
  await menu("menu-open-document");
  results.openDialog = dialog(["-Title", "開く", "-Path", sourcePath]);
  await wait(1500);
  results.opened = (await title()) === "保存の試し";
  // 2) 上書き保存(Ctrl+S)
  await typeAt('#blocks .block-content[data-id="p1"]', " 追記1");
  await page.keyboard.press("Control+s");
  await wait(1500);
  results.overwriteOk = JSON.stringify(manifestOf(sourcePath)).includes("追記1") && readdirSync(dir).sort().join("|") === "linked.html|source doc.html";
  // 3) 名前を付けて保存(日本語とスペースの名前)→ 次の Ctrl+S は新しいファイルへ
  const savedAs = join(dir, "保存 した.html");
  await menu("menu-save-as");
  results.saveAsDialog = dialog(["-Title", "名前を付けて保存", "-Path", savedAs]);
  await wait(1500);
  results.savedAsExists = existsSync(savedAs);
  if (results.savedAsExists) {
    // 段落に打つ。表のセルは、タブの帯の分だけ文書の欄が低くなって窓の下の端(画面の外)に来ることがあり、そのときは Playwright が隣のセルを押した
    // (2026-12-03。表示の倍率 125%・画面の高さ 864。窓の置かれる位置で、通るときと落ちるときがあった)。
    await typeAt('#blocks .block-content[data-id="p1"]', " 追記2");
    await page.keyboard.press("Control+s");
    await wait(1500);
    results.secondSaveGoesToNewFile = JSON.stringify(manifestOf(savedAs)).includes("追記2") && !JSON.stringify(manifestOf(sourcePath)).includes("追記2");
  }
  // 4) 添付の保存
  const out = join(dir, "取り出した 画像.png");
  await (await ed()).evaluate(() => { setTimeout(() => document.querySelector("#blocks button[data-download]").click(), 0); });
  await wait(200);
  results.attachmentDialog = dialog(["-Title", "名前を付けて保存", "-Path", out]);
  await wait(1200);
  results.attachmentSaved = existsSync(out) && Buffer.compare(readFileSync(out), pngBytes) === 0;
  // 5) リンク先の文書(Ctrl を押しながらの押し下げ)。保存した文書のタブは空ではないので、新しいタブで開く(確かめは出ない)
  await (await ed()).evaluate(() => document.querySelector('#blocks a.db-link[href="linked.html"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, ctrlKey: true, button: 0 })));
  await wait(1500);
  results.linkedOpened = (await title()) === "リンク先の文書" && (await tabCount()) === 2;
  // 6) 変更のあるタブを閉じる確認(Ctrl+W): Esc でやめる、Enter で OK
  await typeAt('#blocks .block-content[data-id="l1"]', " 未保存の変更");
  await page.keyboard.press("Control+w");
  results.confirmEsc = dialog(["-Title", "Monolio", "-Keys", "{ESC}"]);
  await wait(800);
  results.cancelKeeps = (await tabCount()) === 2 && await (await ed()).evaluate(() => document.body.innerText.includes("未保存の変更"));
  await page.keyboard.press("Control+w");
  results.confirmEnter = dialog(["-Title", "Monolio", "-Keys", "{ENTER}"]);
  await wait(1200);
  results.enterChoosesOk = (await tabCount()) === 1 && (await title()) === "保存の試し";
  results.files = readdirSync(dir).sort();
} catch (error) {
  results.error = String(error.message || error).slice(0, 500);
} finally {
  await browser?.close().catch(() => {});
  app.kill();
  offscreen?.kill();
  console.log(JSON.stringify(results, null, 1));
  setTimeout(() => process.exit(0), 300);
}
