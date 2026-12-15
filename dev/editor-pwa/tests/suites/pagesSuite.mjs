// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, FONT_FAMILY, FONT_FIXTURE, OUT, PORT, openMenu, manifestOfHtml } from "../lib.mjs";

// ---- 複数ページの器(Step1) ----
// Step1 は**振る舞い不変**で、ページは常に1つ。したがって画面の見た目では何も確かめられない。
// ここで守るのは「ページを跨いでも落とさない」側の性質だけ:
//   ・旧形式(blocks[])のファイルが開けること(互換を落とすと過去の保存物が読めなくなる)
//   ・保存と読み込みで**全ページ**が往復すること
//   ・添付の掃除が**全ページ**を見ること(ここを現在ページだけにすると他ページの添付が消える)
//   ・目次ブロックは**そのページ**の見出しだけを並べること(全ページを見ると他ページが混ざる)
// 2ページの文書は、保存ファイルを開く経路でしか作れない(ページ追加のUIは Step2)。
export default async function pagesSuite({ context }) {
  const fresh = await context.newPage();
  fresh.on("dialog", (dialog) => dialog.accept());
  const result = {};
  try {
    await fresh.goto("http://127.0.0.1:" + PORT + "/");
    await fresh.waitForSelector("#blocks .block-content");

    const roundTrip = await fresh.evaluate(() => {
      const doc = {
        title: "Two Pages",
        pages: [
          { id: "page-1", title: "Two Pages", blocks: [{ id: "a1", type: "paragraph", text: "PAGE1 body" }] },
          { id: "page-2", title: "Second", blocks: [{ id: "b1", type: "paragraph", text: "PAGE2 body" }] },
        ],
        fonts: [],
        attachments: [],
      };
      const html = window.SingleHtmlFormat.buildPortableHtml(doc);
      const parsed = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(html));
      const manifest = window.SingleHtmlFormat.readPortableHtml(html).manifest;
      return {
        formatVersion: manifest.formatVersion,
        manifestHasPages: Array.isArray(manifest.pages) && manifest.pages.length === 2,
        pageIds: parsed.pages.map((page) => page.id).join(","),
        pageTitles: parsed.pages.map((page) => page.title).join(","),
        texts: parsed.pages.flatMap((page) => page.blocks.map((block) => block.text)).join("|"),
        documentTitleComesFromFirstPage: (() => {
          const html = window.SingleHtmlFormat.buildPortableHtml({
            title: "Stale Document Title",
            pages: [{ id: "x1", title: "Alpha", blocks: [] }, { id: "x2", title: "Beta", blocks: [] }],
            fonts: [],
            attachments: [],
          });
          const view = new DOMParser().parseFromString(html, "text/html");
          const back = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(html));
          return view.title === "Alpha"
            && view.querySelector("main h1")?.textContent === "Alpha"
            && back.pages.map((page) => page.title).join(",") === "Alpha,Beta"
            && !("title" in back);
        })(),
        // 描画される本文に両ページが出ていること。**html 文字列で見てはいけない**:
        // マニフェスト(JSON)にも同じ文字列が載っているため、本文が欠けても一致してしまう
        // (赤確認Bで実際に素通りした)。
        bodyHasBoth: (() => {
          const view = new DOMParser().parseFromString(html, "text/html");
          const text = view.querySelector("main")?.textContent || "";
          return text.includes("PAGE1 body") && text.includes("PAGE2 body");
        })(),
      };
    });
    result.pagesRoundTripKeepsEveryPage = roundTrip.pageIds === "page-1,page-2"
      && roundTrip.pageTitles === "Two Pages,Second"
      && roundTrip.texts === "PAGE1 body|PAGE2 body"
      && roundTrip.manifestHasPages;
    result.exportedBodyKeepsEveryPage = roundTrip.bodyHasBoth;
    // 版の数字を直に書くのはここ1か所だけ(版を上げたら、ここを意図して書き換える)。ほかのテストは lib.mjs の FORMAT_VERSION と比べる。
    result.formatVersionBumpedForPages = roundTrip.formatVersion === "2.8";
    result.documentTitleComesFromFirstPage = roundTrip.documentTitleComesFromFirstPage;

    const toc = await fresh.evaluate(() => {
      const doc = {
        title: "Toc Scope",
        pages: [
          {
            id: "page-1",
            title: "First",
            blocks: [
              { id: "t1", type: "toc", text: "" },
              { id: "h1", type: "heading1", text: "TOCPAGE1 head" },
            ],
          },
          { id: "page-2", title: "Second", blocks: [{ id: "h2", type: "heading1", text: "TOCPAGE2 head" }] },
        ],
        fonts: [],
        attachments: [],
      };
      const html = window.SingleHtmlFormat.buildPortableHtml(doc);
      const view = new DOMParser().parseFromString(html, "text/html");
      const nav = view.querySelector("main nav.toc");
      return {
        navText: nav ? nav.textContent : "",
        bodyHasPage2: html.includes("TOCPAGE2 head"),
      };
    });
    result.tocBlockListsOnlyItsOwnPage = toc.navText.includes("TOCPAGE1 head")
      && !toc.navText.includes("TOCPAGE2 head")
      && toc.bodyHasPage2;

    const twoPageHtml = await fresh.evaluate(async () => {
      const file = new File([new Uint8Array([1, 2, 3, 4])], "page2-only.bin", { type: "application/octet-stream" });
      const attachment = await window.SingleHtmlFormat.fileToAttachment(file, "att-page2");
      return window.SingleHtmlFormat.buildPortableHtml({
        title: "Attachment Across Pages",
        pages: [
          { id: "page-1", title: "Attachment Across Pages", blocks: [
            { id: "p1a", type: "paragraph", text: "PAGE1 first" },
            { id: "p1b", type: "paragraph", text: "PAGE1 second" },
          ] },
          { id: "page-2", title: "Second", blocks: [
            { id: "p2a", type: "attachment", text: "", attachmentId: "att-page2" },
          ] },
        ],
        fonts: [],
        attachments: [attachment],
      });
    });
    const twoPagePath = join(OUT, "two-pages.html");
    await writeFile(twoPagePath, twoPageHtml, "utf8");
    const chooserPromise = fresh.waitForEvent("filechooser");
    await openMenu(fresh, "file");
    await fresh.locator("#menu-open-document").click();
    await (await chooserPromise).setFiles(twoPagePath);
    await fresh.waitForFunction(
      () => document.querySelector("#doc-title")?.textContent === "Attachment Across Pages",
      null,
      { timeout: 5000 },
    ).catch(() => {});
    await fresh.waitForTimeout(300);
    const attachmentListed = () => fresh.evaluate(() => (
      [...document.querySelectorAll("#attachment-summary > *")].some((item) => item.textContent.includes("page2-only.bin"))
    ));
    const openedTwoPages = await fresh.evaluate(() => ({
      title: document.querySelector("#doc-title")?.textContent,
      shownTexts: [...document.querySelectorAll("#blocks .block-content")].map((node) => node.textContent).join("|"),
    }));
    result.openedFileKeepsPagesAndShowsFirst = openedTwoPages.title === "Attachment Across Pages"
      && openedTwoPages.shownTexts.includes("PAGE1 first")
      && !openedTwoPages.shownTexts.includes("page2-only.bin");
    const listedBeforeDelete = await attachmentListed();
    const victimId = await fresh.evaluate(() => [...document.querySelectorAll("#blocks .block")]
      .find((row) => (row.querySelector(".block-content")?.textContent || "") === "PAGE1 second")?.dataset.id);
    await fresh.locator(`#blocks .block[data-id="${victimId}"] .drag-grip`).click();
    await fresh.keyboard.press("Escape");
    await fresh.keyboard.press("Delete");
    await fresh.waitForTimeout(300);
    const deleted = await fresh.evaluate(() => ![...document.querySelectorAll("#blocks .block-content")]
      .some((node) => node.textContent === "PAGE1 second"));
    const listedAfterDelete = await attachmentListed();
    result.attachmentOfOtherPageSurvivesCleanup = listedBeforeDelete && deleted && listedAfterDelete;

    const fontBase64 = (await readFile(FONT_FIXTURE)).toString("base64");
    const fontDocHtml = await fresh.evaluate(async ({ base64, family }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const file = new File([bytes], family + ".TTF", { type: "font/ttf" });
      const attachment = await window.SingleHtmlFormat.fileToAttachment(file, "att-font");
      return window.SingleHtmlFormat.buildPortableHtml({
        title: "Font Across Pages",
        pages: [
          { id: "page-1", title: "Font Across Pages", blocks: [{ id: "f1a", type: "paragraph", text: "FONTPAGE1" }] },
          { id: "page-2", title: "Second", blocks: [{
            id: "f2a",
            type: "paragraph",
            text: "FONTPAGE2",
            html: '<span style="font-family: ' + family + '">FONTPAGE2</span>',
          }] },
        ],
        fonts: [{ id: "font-1", family, attachmentId: "att-font" }],
        attachments: [attachment],
      });
    }, { base64: fontBase64, family: FONT_FAMILY });
    const fontDocPath = join(OUT, "font-across-pages.html");
    await writeFile(fontDocPath, fontDocHtml, "utf8");
    const fontChooserPromise = fresh.waitForEvent("filechooser");
    await openMenu(fresh, "file");
    await fresh.locator("#menu-open-document").click();
    await (await fontChooserPromise).setFiles(fontDocPath);
    await fresh.waitForFunction(
      () => document.querySelector("#doc-title")?.textContent === "Font Across Pages",
      null,
      { timeout: 5000 },
    ).catch(() => {});
    await fresh.waitForTimeout(300);
    const fontDownloadPromise = fresh.waitForEvent("download");
    await fresh.keyboard.press("Control+s");
    const fontDownload = await fontDownloadPromise;
    const resavedPath = join(DOWNLOADS, "font-across-pages-resaved.html");
    await fontDownload.saveAs(resavedPath);
    const resavedHtml = await readFile(resavedPath, "utf8");
    const resavedManifest = manifestOfHtml(resavedHtml);
    result.fontUsedOnlyByOtherPageSurvivesSave = resavedManifest.fonts.some((font) => font.family === FONT_FAMILY)
      && resavedManifest.pages.length === 2
      && resavedHtml.includes("att-font");

    return result;
  } finally {
    await fresh.close();
  }
}
