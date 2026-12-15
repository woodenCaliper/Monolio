// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, OUT, PORT, editManifestInHtml, manifestOfHtml, openMenu } from "../lib.mjs";
import { CANON_SOURCE, differences } from "./format2Suite.mjs";

// ---- 保存形式 1.0 以前のファイルを開くと、2.0 の中の形に変換して開く(2026-10-29 ユーザー指示「1.0 のファイルを開くときは、自動で
// 2.0 に変換してほしい」。document-format.js の innerOfLegacyFormat) ----
// 見本: tests/fixtures/format1-coverage.html は、保存形式 1.0 を書く最後のアプリ(8c5404c)が書いたファイル(網羅の文書。作り方は
// tests/fixtures/make-format1-fixture.mjs)。format1-coverage.expected.json は、それを 1.0 のアプリが開いたときの文書(メモリ上)。
const FIXTURE_HTML = "editor-pwa/tests/fixtures/format1-coverage.html";
const FIXTURE_EXPECTED = "editor-pwa/tests/fixtures/format1-coverage.expected.json";
const TITLE = "網羅の文書";

export default async function format1ImportSuite({ context }) {
  const result = {};
  const errors = [];
  const v1Html = await readFile(FIXTURE_HTML, "utf8");
  const expected = JSON.parse(await readFile(FIXTURE_EXPECTED, "utf8"));
  // 2.7 より前のファイルの丸ごと入った書体は、開くと「丸ごと」の設定になる(Issue #400。1.0 のアプリには無かった設定なので、見本の外で足す)
  expected.settings = { ...expected.settings, fontEmbed: "full" };
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.__file = { name: "old.html", text: "", lastModified: 1 };
    window.__writes = 0;
    const handle = {
      kind: "file",
      name: "old.html",
      getFile: async () => new File([window.__file.text], window.__file.name, { type: "text/html", lastModified: window.__file.lastModified }),
      createWritable: async () => {
        let out = "";
        return {
          write: async (chunk) => { out += typeof chunk === "string" ? chunk : await new Blob([chunk]).text(); },
          close: async () => {
            window.__file.text = out;
            window.__file.lastModified += 1;
            window.__writes += 1;
          },
        };
      },
    };
    window.showOpenFilePicker = async () => [handle];
  });
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto("http://127.0.0.1:" + PORT + "/");
  await page.waitForSelector("#blocks .block-content");
  const canonOf = (doc) => page.evaluate(({ doc, canonSource }) => new Function("fmt", "doc", canonSource)(window.SingleHtmlFormat, doc), { doc, canonSource: CANON_SOURCE });
  const memoryDocument = () => page.evaluate(() => window.__docEditorPages.documentCopy());
  // 状態の欄(知らせの欄 #notice は、前の知らせが押すまで残ることがあるので見ない)
  const statusText = () => page.evaluate(() => document.querySelector("#status")?.textContent || "");
  const suggestionCount = () => page.evaluate(() => window.__docEditorPages.documentCopy().suggestions?.length || 0);
  const waitTitle = (title) => page.waitForFunction((name) => document.querySelector("#doc-title")?.textContent === name, title, { timeout: 8000 }).catch(() => {});
  let opened = 0;
  const openByChooser = async (html, title) => {
    const path = join(OUT, "format1-import-" + (opened += 1) + ".html");
    await writeFile(path, html, "utf8");
    await page.evaluate(() => { window.__savedPicker = window.showOpenFilePicker; window.showOpenFilePicker = undefined; });
    const chooser = page.waitForEvent("filechooser");
    await openMenu(page, "file");
    await page.locator("#menu-open-document").click();
    await (await chooser).setFiles(path);
    await waitTitle(title);
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.showOpenFilePicker = window.__savedPicker; });
  };
  let saved = 0;
  const saveByDownload = async () => {
    await page.evaluate(() => { window.__savedSave = window.showSaveFilePicker; window.showSaveFilePicker = undefined; });
    const download = page.waitForEvent("download", { timeout: 10000 });
    await openMenu(page, "file");
    await page.locator("#menu-save-as").click();
    const path = join(DOWNLOADS, "format1-import-" + (saved += 1) + ".html");
    await (await download).saveAs(path);
    await page.evaluate(() => { window.showSaveFilePicker = window.__savedSave; });
    return readFile(path, "utf8");
  };

  try {
    const appVersion = await page.evaluate(() => window.SingleHtmlFormat.VERSION);
    const canonExpected = await canonOf(expected);

    // ---- 1) 関数で: 見本(1.0)→ 中の形。1.0 のアプリが開いたものと同じ意味。保存すると 2.0、開き直しても同じ意味 ----
    const pure = await page.evaluate(({ text, expected, canonSource }) => {
      const fmt = window.SingleHtmlFormat;
      const copy = (value) => JSON.parse(JSON.stringify(value));
      const canon = new Function("fmt", "doc", canonSource);
      const read = fmt.readPortableHtml(text);
      const inner = fmt.flatDocumentOf(fmt.documentOf(copy(read.manifest), read.attachmentStore, read.parsed));
      const resavedHtml = fmt.buildPortableHtml(copy(inner));
      const resaved = fmt.readPortableHtml(resavedHtml);
      const reopened = fmt.flatDocumentOf(fmt.documentOf(copy(resaved.manifest), resaved.attachmentStore, resaved.parsed));
      const written2 = fmt.readPortableHtml(fmt.buildPortableHtml({ ...copy(expected), attachments: inner.attachments }));
      const from2 = fmt.flatDocumentOf(fmt.documentOf(copy(written2.manifest), written2.attachmentStore, written2.parsed));
      const flat = (value) => [...value.pages.flatMap((item) => item.blocks), ...(value.trash || []).flatMap((entry) => entry.page.blocks)];
      const resavedBlocks = [];
      const visit = (nodes) => (nodes || []).forEach((node) => {
        resavedBlocks.push(node);
        visit(node.children);
        (node.columns || []).forEach((column) => visit(column.blocks));
      });
      resaved.manifest.pages.forEach((item) => visit(item.blocks));
      return {
        sourceVersion: read.manifest.formatVersion,
        legacyImport: inner.legacyImport || null,
        canonInner: canon(fmt, inner),
        canonReopened: canon(fmt, reopened),
        canonFrom2: canon(fmt, from2),
        resavedVersion: resaved.manifest.formatVersion,
        resavedHasOldFields: resavedBlocks.some((block) => "html" in block || "derived" in block) || "title" in resaved.manifest || "createdAt" in resaved.manifest,
        reopenedLegacy: Boolean(reopened.legacyImport),
        oneFieldColorsLeft: flat(inner).filter((block) => String(block.color || "").endsWith("_background")).length,
        backgroundOnly: flat(inner).filter((block) => block.bgColor && !block.color).map((block) => block.id).sort().join(","),
        attachments: inner.attachments.length,
        derivedLeft: flat(inner).filter((block) => "derived" in block).length,
      };
    }, { text: v1Html, expected, canonSource: CANON_SOURCE });
    const meaning = differences(canonExpected, pure.canonInner, 8);
    const meaningReopened = differences(canonExpected, pure.canonReopened, 8);
    const meaningFrom2 = differences(pure.canonInner, pure.canonFrom2, 8);
    result.format1ImportMeaningSame = pure.sourceVersion === "1.0" && pure.legacyImport?.formatVersion === "1.0" && meaning.length === 0
      && pure.attachments === 4 && pure.derivedLeft === 0;
    result.format1ImportBlockColorsSplit = pure.oneFieldColorsLeft === 0 && pure.backgroundOnly === "c-bg,h2";
    result.format1ImportResavesAs2 = pure.resavedVersion === appVersion && !pure.resavedHasOldFields && meaningReopened.length === 0 && !pure.reopenedLegacy;
    result.format1ImportSameAs2Written = meaningFrom2.length === 0;
    result.format1ImportPureEvidence = JSON.stringify({ meaning, meaningReopened, meaningFrom2, pure: { ...pure, canonInner: undefined, canonReopened: undefined, canonFrom2: undefined } });

    // ---- 2) 0.7.0 の blocks・0.8.0 の題名・版の無いファイルも同じ入口で開ける。2.0 以降(3.0 も)は入口を通らない ----
    const older = await page.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const close = "<" + "/script>";
      const htmlOf = (manifest, body = "") => "<!doctype html><html><head><title>" + (manifest.title || "古い文書") + "</title>"
        + '<script type="application/vnd.single-html-doc+json" id="document-manifest">' + JSON.stringify(manifest) + close
        + '<script type="application/vnd.single-html-doc.attachments+json" id="document-attachments">' + JSON.stringify({ attachments: [] }) + close
        + "</head><body><main>" + body + "<script>var hidden = 1;" + close + "</main></body></html>";
      const legacy = fmt.flatDocumentOf(fmt.parsePortableHtml(htmlOf({ format: "SingleHtmlTechnicalDocument", formatVersion: "0.7.0", title: "Legacy Doc", blocks: [{ id: "l1", type: "heading1", text: "LEGACY head" }, { id: "l2", type: "paragraph", text: "LEGACY body", color: "red_background" }], fonts: [], attachments: [] })));
      const firstTitle = (formatVersion, title, firstPageTitle) => fmt.flatDocumentOf(fmt.parsePortableHtml(htmlOf({
        format: "SingleHtmlTechnicalDocument", formatVersion, title,
        pages: [{ id: "s1", title: firstPageTitle, blocks: [{ id: "s1p", type: "paragraph", text: "x" }] }, { id: "s2", title: "Second", blocks: [] }],
        fonts: [], attachments: [],
      }))).pages.map((item) => item.title).join(",");
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5"/></svg>';
      const picture = fmt.flatDocumentOf(fmt.parsePortableHtml(htmlOf({ format: "SingleHtmlTechnicalDocument", formatVersion: "0.8.8", pages: [{ id: "O", title: "Old", blocks: [{ id: "om", type: "mermaid", text: "flowchart LR\n  A --> B", mermaidSvg: svg }] }], fonts: [], attachments: [] })));
      const versionless = fmt.flatDocumentOf(fmt.parsePortableHtml(htmlOf({ format: "SingleHtmlTechnicalDocument", title: "版なし" }, "<p>本文の段落</p>")));
      const html2 = fmt.buildPortableHtml({ pages: [{ id: "N2", title: "今の版", blocks: [{ id: "n", type: "paragraph", text: "今" }] }], fonts: [], attachments: [] });
      const newer = fmt.flatDocumentOf(fmt.parsePortableHtml(html2.replace(/"formatVersion":\s*"[^"]+"/, '"formatVersion": "3.0"')));
      return {
        legacyTitle: legacy.pages[0]?.title, legacyPages: legacy.pages.length, legacyTexts: legacy.pages.flatMap((item) => item.blocks.map((block) => block.text)).join("|"),
        legacyColor: JSON.stringify({ color: legacy.pages[0].blocks[1].color, bgColor: legacy.pages[0].blocks[1].bgColor }),
        legacyImport: legacy.legacyImport, legacyNoTitleField: !("title" in legacy),
        rescued: firstTitle("0.8.0", "本当の題名", "Untitled"), rescuedFromEmpty: firstTitle("0.8.0", "本当の題名", ""),
        keepsOwnTitle: firstTitle("0.8.0", "古い題名", "ページの題名"), newerIgnoresManifest: firstTitle("0.8.1", "導出値", "Untitled"),
        pictureKept: String(picture.pages[0].blocks[0]?.mermaidSvg || "").includes("<rect"),
        versionlessText: versionless.pages[0].blocks.map((block) => block.text).join("|"), versionlessImport: versionless.legacyImport,
        currentImport: fmt.parsePortableHtml(html2).legacyImport || null, newerImport: newer.legacyImport || null, newerVersion: newer.formatVersion,
      };
    });
    result.format1ImportOlderVersions = older.legacyTitle === "Legacy Doc" && older.legacyPages === 1 && older.legacyTexts === "LEGACY head|LEGACY body"
      && older.legacyColor === JSON.stringify({ bgColor: "red" }) && older.legacyImport?.formatVersion === "0.7.0" && older.legacyNoTitleField
      && older.rescued === "本当の題名,Second" && older.rescuedFromEmpty === "本当の題名,Second"
      && older.keepsOwnTitle === "ページの題名,Second" && older.newerIgnoresManifest === "Untitled,Second"
      && older.pictureKept && older.versionlessText === "本文の段落" && older.versionlessImport && older.versionlessImport.formatVersion === null;
    result.format1ImportNotFor2AndLater = older.currentImport === null && older.newerImport === null && older.newerVersion === "3.0";
    result.format1ImportOlderEvidence = JSON.stringify(older);

    // ---- 3) 開く経路ごと ----
    await openByChooser(v1Html, TITLE);
    const chooserStatus = await statusText();
    const chooserMeaning = differences(canonExpected, await canonOf(await memoryDocument()), 8);
    const resaved = await saveByDownload();
    await openByChooser(resaved, TITLE);
    const resavedStatus = await statusText();
    const resavedMeaning = differences(canonExpected, await canonOf(await memoryDocument()), 8);
    const notice = "保存形式 1.0 のファイルを " + appVersion + " に変換して開きました。保存すると " + appVersion + " の形で書きます";
    result.format1ImportChooserOpens = chooserStatus.includes(notice) && chooserMeaning.length === 0;
    result.format1ImportChooserResaves = manifestOfHtml(resaved).formatVersion === appVersion && !resavedStatus.includes("変換して開きました") && resavedMeaning.length === 0;
    result.format1ImportChooserEvidence = JSON.stringify({ chooserStatus, chooserMeaning, resavedStatus, resavedMeaning });

    await page.evaluate((text) => { window.__file.text = text; window.__file.lastModified = 10; window.__writes = 0; }, v1Html);
    await openMenu(page, "file");
    await page.locator("#menu-open-document").click();
    // 書体の読み込みの知らせ(Loaded … fonts)に上書きされる前に読む
    await page.waitForFunction(() => (document.querySelector("#status")?.textContent || "").startsWith("old.html を開きました"), null, { timeout: 8000 }).catch(() => {});
    const handleStatus = await statusText();
    await page.waitForTimeout(800);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(500);
    const handleUntouched = await page.evaluate((text) => ({ writes: window.__writes, same: window.__file.text === text }), v1Html);
    handleUntouched.suggestions = await suggestionCount();
    // 保存はメニューから(Ctrl+S は、開いた直後に PDF を中で読む添付の枠へ入力の先が移っていると、枠の中の PDF の画面が受けてしまう)
    await openMenu(page, "file");
    await page.locator("#menu-save").click();
    await page.waitForTimeout(800);
    const handleSaved = await page.evaluate(() => ({ writes: window.__writes, text: window.__file.text }));
    result.format1ImportHandleOpensWithoutWriting = handleStatus.includes(notice) && handleUntouched.writes === 0 && handleUntouched.same
      && handleUntouched.suggestions === expected.suggestions.length;
    result.format1ImportHandleSavesAs2 = handleSaved.writes === 1 && manifestOfHtml(handleSaved.text).formatVersion === appVersion;
    result.format1ImportHandleEvidence = JSON.stringify({ handleStatus, handleUntouched, writes: handleSaved.writes });

    // ---- 4) 外での書き換えの見張り: 今は 2.0 で保存したファイルを見張っている。外で 1.0 の同じ中身に書き直されても、取り込む書き換えは無い。
    //      1.0 で段落を1つ書き換えると、その1か所だけが提案になる ----
    await page.evaluate((text) => { window.__file.text = text; window.__file.lastModified += 1000; }, v1Html);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(800);
    const watchSame = await page.evaluate(() => ({ toggle: document.querySelector("#suggest-toggle")?.hidden ? null : document.querySelector("#suggest-toggle")?.textContent, status: document.querySelector("#status")?.textContent || "", suggestions: window.__docEditorPages.documentCopy().suggestions?.length || 0 }));
    const editedV1 = editManifestInHtml(v1Html, (manifest) => { manifest.pages[0].blocks.find((block) => block.id === "b-target").text = "外で 1.0 のまま書き換えた"; });
    await page.evaluate((text) => { window.__file.text = text; window.__file.lastModified += 1000; }, editedV1);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(800);
    const watchEdited = await page.evaluate(() => {
      const doc = window.__docEditorPages.documentCopy();
      const outside = (doc.suggestions || []).filter((suggestion) => suggestion.author?.kind === "tool");
      return { count: (doc.suggestions || []).length, outside: outside.map((suggestion) => suggestion.changes.map((change) => change.op + ":" + (change.block || "") + ":" + (change.text ?? ""))) };
    });
    const editedChanges = (watchEdited.outside[0] || []).map((item) => item.split(":").slice(0, 2).join(":")).sort().join(",");
    result.format1ImportWatchSameContentNoChange = watchSame.suggestions === expected.suggestions.length;
    result.format1ImportWatchEditBecomesOneChange = watchEdited.count === expected.suggestions.length + 1 && watchEdited.outside.length === 1
      && editedChanges === "setText:b-rich,setText:b-target" && watchEdited.outside[0].includes("setText:b-target:外で 1.0 のまま書き換えた");
    result.format1ImportWatchEvidence = JSON.stringify({ watchSame, watchEdited });
    result.format1ImportNoPageErrors = errors.length === 0;
    result.format1ImportPageErrors = JSON.stringify(errors.slice(0, 5));
  } catch (error) {
    result.format1ImportFinished = false;
    result.format1ImportError = String(error?.stack || error).slice(0, 800);
  } finally {
    await page.close();
  }

  // ---- 3c) デスクトップ版: 開く(read_document)と、リンク先の文書(read_linked_document)。どちらも変換して開き、書き換えない ----
  // ---- 3c) デスクトップ版: 開く(read_document)と、リンク先の文書(read_linked_document。表のリンクの列を Ctrl+押す)。
  //      どちらも変換して開き、知らせ、書き換えない ----
  const desk = await context.newPage();
  desk.on("dialog", (dialog) => dialog.accept());
  desk.on("pageerror", (error) => errors.push(error.message));
  await desk.addInitScript(() => {
    window.__writes = [];
    window.__desktopFiles = {};
    window.__TAURI__ = {
      core: {
        invoke: async (command, args) => {
          const stamp = (file) => "1:" + file.contents.length;
          if (command === "read_document") return { ...window.__desktopFiles.open, stamp: stamp(window.__desktopFiles.open) };
          if (command === "read_linked_document") {
            const file = window.__desktopFiles[args.href];
            if (!file) throw new Error("見つかりません: " + args.href);
            return { ...file, stamp: stamp(file) };
          }
          if (command === "document_stamp") return null;
          if (command === "write_document") {
            window.__writes.push(args.path);
            return "2:" + args.contents.length;
          }
          if (command === "confirm_discard") return true;
          return null;
        },
      },
    };
  });
  try {
    await desk.setViewportSize({ width: 1280, height: 860 });
    await desk.goto("http://127.0.0.1:" + PORT + "/");
    await desk.waitForSelector("#blocks .block-content");
    const appVersion = await desk.evaluate(() => window.SingleHtmlFormat.VERSION);
    const notice = "保存形式 1.0 のファイルを " + appVersion + " に変換して開きました";
    const deskStatus = () => desk.evaluate(() => document.querySelector("#status")?.textContent || "");
    const deskTitle = () => desk.evaluate(() => document.querySelector("#doc-title")?.textContent || "");
    await desk.evaluate((v1) => { window.__desktopFiles.open = { path: "C:\\docs\\old.html", name: "old.html", contents: v1 }; window.__desktopFiles[encodeURIComponent("old.html")] = window.__desktopFiles.open; }, v1Html);
    await openMenu(desk, "file");
    await desk.locator("#menu-open-document").click();
    await desk.waitForFunction((name) => document.querySelector("#doc-title")?.textContent === name, TITLE, { timeout: 8000 }).catch(() => {});
    await desk.waitForTimeout(500);
    const openStatus = await deskStatus();
    const openTitle = await deskTitle();
    await desk.evaluate(() => window.dispatchEvent(new Event("focus")));
    await desk.waitForTimeout(400);
    const openWrites = await desk.evaluate(() => window.__writes.length);
    await desk.evaluate((v1) => {
      const fmt = window.SingleHtmlFormat;
      const index = fmt.buildPortableHtml({ pages: [{ id: "I", title: "目次の文書", blocks: [
        { id: "lt", type: "table", database: { columns: [{ type: "text" }, { type: "link" }] }, rows: [[{ text: "名前" }, { text: "資料" }], [{ text: "A" }, { text: "古い文書", link: "linked-old.html" }]] },
      ] }], fonts: [], attachments: [] });
      window.__desktopFiles.open = { path: "C:\\docs\\index.html", name: "index.html", contents: index };
      window.__desktopFiles[encodeURIComponent("index.html")] = window.__desktopFiles.open;
      window.__desktopFiles[encodeURI("linked-old.html")] = { path: "C:\\docs\\linked-old.html", name: "linked-old.html", contents: v1 };
    }, v1Html);
    await openMenu(desk, "file");
    await desk.locator("#menu-open-document").click();
    await desk.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "目次の文書", null, { timeout: 8000 }).catch(() => {});
    await desk.waitForTimeout(300);
    const indexStatus = await deskStatus();
    const box = await desk.locator('#blocks .block[data-id="lt"] a.db-link').first().boundingBox();
    await desk.keyboard.down("Control");
    await desk.mouse.click(box.x + 5, box.y + box.height / 2);
    await desk.keyboard.up("Control");
    await desk.waitForFunction((name) => document.querySelector("#doc-title")?.textContent === name, TITLE, { timeout: 8000 }).catch(() => {});
    await desk.waitForTimeout(500);
    const linkedStatus = await deskStatus();
    const linkedTitle = await deskTitle();
    const linkedWrites = await desk.evaluate(() => window.__writes.length);
    result.format1ImportDesktopOpen = openTitle === TITLE && openStatus.includes(notice) && openWrites === 0;
    result.format1ImportDesktopLinked = !indexStatus.includes("変換して開きました") && linkedTitle === TITLE && linkedStatus.includes(notice) && linkedWrites === 0;
    result.format1ImportDesktopEvidence = JSON.stringify({ openStatus, openTitle, openWrites, indexStatus, linkedStatus, linkedTitle, linkedWrites });
  } catch (error) {
    result.format1ImportDesktopFinished = false;
    result.format1ImportDesktopError = String(error?.stack || error).slice(0, 800);
  } finally {
    await desk.close();
  }
  return result;
}
