// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, OUT, PORT, openMenu } from "../lib.mjs";

// ---- 保存HTMLの複数ページ(Step 4) ----
export default async function portablePagesSuite({ context, browser }) {
  const fresh = await context.newPage();
  fresh.on("dialog", (dialog) => dialog.accept());
  const viewer = await context.newPage();
  const viewerErrors = [];
  viewer.on("pageerror", (error) => viewerErrors.push(String(error)));
  const noScriptContext = await browser.newContext({ javaScriptEnabled: false });
  const result = {};
  const treeShape = ({ itemSelector, rootSelector }) => [...document.querySelectorAll(itemSelector)].map((item) => {
    let depth = 0;
    for (let node = item.parentElement; node && !node.matches(rootSelector); node = node.parentElement) {
      if (node.tagName === "UL") depth += 1;
    }
    return {
      id: item.dataset.pageId,
      title: item.textContent,
      depth,
      repeated: item.classList.contains("is-repeated"),
      unclassified: Boolean(item.closest(".is-unclassified")),
    };
  });
  const viewerState = () => viewer.evaluate(() => ({
    shown: [...document.querySelectorAll("section.doc-page")].filter((section) => getComputedStyle(section).display !== "none")
      .map((section) => section.dataset.pageId),
    current: [...document.querySelectorAll(".doc-page-tree-item.is-current")].map((item) => item.dataset.pageId),
    back: !document.querySelector("#doc-page-back").disabled,
    forward: !document.querySelector("#doc-page-forward").disabled,
  }));
  const clickViewerTree = async (title) => {
    await viewer.locator(".doc-page-tree-item", { hasText: title }).first().click();
    await viewer.waitForTimeout(100);
  };
  try {
    await fresh.goto("http://127.0.0.1:" + PORT + "/");
    await fresh.waitForSelector("#blocks .block-content");
    const link = (id, pageId) => ({ id, type: "page", text: "", pageId });
    const para = (id, text) => ({ id, type: "paragraph", text });
    const literal = {
      title: "Portable Root",
      pages: [
        { id: "PR", title: "Portable Root", blocks: [para("pr1", "ROOT text"), link("pr2", "PA"), link("pr3", "PB"), link("pr4", "PX")] },
        { id: "PA", title: "Portable A", blocks: [para("pa1", "A text"), link("pa2", "PC")] },
        { id: "PB", title: "Portable B", blocks: [para("pb1", "B text"), link("pb2", "PC")] },
        { id: "PC", title: "Portable C", blocks: [para("pc1", "C text"), link("pc2", "PA")] },
        { id: "PO", title: "Portable Orphan", blocks: [para("po1", "ORPHAN text")] },
        // 題名はユーザーの入力で、保存HTMLは他人が開く。HTML として解釈されず、文字として出ること。
        { id: "PX", title: "<img src=x onerror=\"window.__portableXss=1\">", blocks: [para("px1", "XSS text")] },
      ],
      fonts: [],
      attachments: [],
    };
    const sourcePath = join(OUT, "portable-source.html");
    await writeFile(sourcePath, await fresh.evaluate((doc) => window.SingleHtmlFormat.buildPortableHtml(doc), literal), "utf8");
    const chooser = fresh.waitForEvent("filechooser");
    await openMenu(fresh, "file");
    await fresh.locator("#menu-open-document").click();
    await (await chooser).setFiles(sourcePath);
    await fresh.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "Portable Root", null, { timeout: 5000 }).catch(() => {});
    await fresh.waitForTimeout(300);
    const editorTree = await fresh.evaluate(treeShape, { itemSelector: "#page-tree .doc-page-tree-item", rootSelector: "#page-tree" });
    const download = fresh.waitForEvent("download");
    await fresh.keyboard.press("Control+s");
    const savedPath = join(DOWNLOADS, "portable-pages.html");
    await (await download).saveAs(savedPath);
    const fileUrl = "file:///" + savedPath.replaceAll("\\", "/");
    await viewer.setViewportSize({ width: 1280, height: 720 });
    await viewer.goto(fileUrl, { waitUntil: "load" });
    await viewer.waitForTimeout(200);
    const historyLengthAtOpen = await viewer.evaluate(() => history.length);

    const portableTree = await viewer.evaluate(treeShape, { itemSelector: ".doc-page-tree-item", rootSelector: "#doc-page-tree" });
    result.portableTreeMatchesEditor = editorTree.length >= 5
      && JSON.stringify(portableTree) === JSON.stringify(editorTree);

    const opened = await viewerState();
    result.portableShowsFirstPageOnly = opened.shown.join(",") === "PR"
      && opened.current.length >= 1 && opened.current.every((id) => id === "PR")
      && !opened.back && !opened.forward
      && await viewer.evaluate(() => getComputedStyle(document.querySelector("#doc-page-tree")).display !== "none");

    await clickViewerTree("Portable B");
    const afterTree = await viewerState();
    await viewer.locator("section.doc-page.is-current p.page-link a").first().click();
    await viewer.waitForTimeout(100);
    const afterLink = await viewerState();
    // 切り替えは URL を書き換えない(# を付けない = ブラウザの履歴に積まない。エディタの v136 の判断と同じ)。
    const urlUntouched = await viewer.evaluate((length) => location.hash === "" && history.length === length, historyLengthAtOpen);
    result.portableTreeAndLinkSwitchPages = afterTree.shown.join(",") === "PB" && afterTree.current.every((id) => id === "PB")
      && afterLink.shown.join(",") === "PC" && afterLink.current.length >= 1 && afterLink.current.every((id) => id === "PC")
      && urlUntouched;

    await viewer.locator("#doc-page-back").click();
    const back1 = await viewerState();
    await viewer.locator("#doc-page-back").click();
    const back2 = await viewerState();
    await viewer.locator("#doc-page-forward").click();
    const forward1 = await viewerState();
    result.portableBackForward = back1.shown.join(",") === "PB"
      && back2.shown.join(",") === "PR" && !back2.back && back2.forward
      && forward1.shown.join(",") === "PB" && forward1.back && forward1.forward;
    result.portableRuntimeHasNoErrors = viewerErrors.length === 0;

    await clickViewerTree("<img");
    const escaped = await viewer.evaluate(() => ({
      images: document.querySelectorAll("img").length,
      ran: window.__portableXss === 1,
      heading: document.querySelector("section.doc-page.is-current h1")?.textContent || "",
      treeText: [...document.querySelectorAll(".doc-page-tree-item")].map((item) => item.textContent).join("|"),
      linkText: [...document.querySelectorAll("p.page-link a")].map((item) => item.textContent).join("|"),
    }));
    const rawTitle = "<img src=x onerror=\"window.__portableXss=1\">";
    result.portableEscapesPageTitles = escaped.images === 0 && !escaped.ran
      && escaped.heading === rawTitle && escaped.treeText.includes(rawTitle) && escaped.linkText.includes(rawTitle);

    await viewer.emulateMedia({ media: "print" });
    const printed = await viewer.evaluate(() => ({
      shown: [...document.querySelectorAll("section.doc-page")].filter((section) => getComputedStyle(section).display !== "none")
        .map((section) => section.dataset.pageId),
      treeHidden: getComputedStyle(document.querySelector("#doc-page-tree")).display === "none",
      barHidden: getComputedStyle(document.querySelector("#doc-page-bar")).display === "none",
    }));
    await viewer.emulateMedia({ media: "screen" });
    // ページは読む順(ページ一覧の並び: PR → PA → PC、PB、PX、どこからも辿れない PO)に並ぶ(v253。Issue #105。以前は作った順)。
    result.portablePrintsEveryPage = printed.shown.join(",") === "PR,PA,PC,PB,PX,PO" && printed.treeHidden && printed.barHidden;

    await viewer.setViewportSize({ width: 375, height: 700 });
    await viewer.waitForTimeout(250);
    const overlayOpen = () => viewer.evaluate(() => document.querySelector("#doc-page-tree").getBoundingClientRect().right > 10);
    const closedAtStart = !(await overlayOpen());
    await viewer.locator("#doc-page-tree-toggle").click();
    await viewer.waitForTimeout(300);
    const openedByToggle = await overlayOpen();
    await clickViewerTree("Portable A");
    await viewer.waitForTimeout(300);
    const narrowAfterPick = await viewerState();
    const closedAfterPick = !(await overlayOpen());
    await viewer.setViewportSize({ width: 1280, height: 720 });
    result.portableNarrowTreeIsOverlay = closedAtStart && openedByToggle && closedAfterPick
      && narrowAfterPick.shown.join(",") === "PA";

    const plain = await noScriptContext.newPage();
    await plain.goto(fileUrl, { waitUntil: "load" });
    const plainState = await plain.evaluate(() => ({
      shown: [...document.querySelectorAll("section.doc-page")].filter((section) => getComputedStyle(section).display !== "none")
        .map((section) => section.dataset.pageId),
      treeShown: getComputedStyle(document.querySelector("#doc-page-tree")).display !== "none",
      barHidden: getComputedStyle(document.querySelector("#doc-page-bar")).display === "none",
      text: document.querySelector("main").innerText,
    }));
    await plain.locator(".doc-page-tree-item", { hasText: "Portable C" }).first().click();
    await plain.waitForTimeout(150);
    const plainJump = await plain.evaluate(() => ({
      hash: location.hash,
      top: Math.round(document.querySelector("#page-PC").getBoundingClientRect().top),
      scrolled: scrollY > 0,
      viewport: innerHeight,
    }));
    await plain.close();
    result.portableWorksWithoutScript = plainState.shown.join(",") === "PR,PA,PC,PB,PX,PO"
      && plainState.treeShown && plainState.barHidden
      && ["ROOT text", "A text", "B text", "C text", "ORPHAN text"].every((text) => plainState.text.includes(text))
      // 後ろのページが短いと先頭まで送れないので、「スクロールして、そのページが画面の中にある」で見る。
      && plainJump.hash === "#page-PC" && plainJump.scrolled && plainJump.top >= -2 && plainJump.top < plainJump.viewport;

    const single = await fresh.evaluate(() => {
      const html = window.SingleHtmlFormat.buildPortableHtml({
        pages: [{ id: "S1", title: "Single", blocks: [{ id: "s1", type: "paragraph", text: "single body" }] }],
        fonts: [],
        attachments: [],
      });
      const view = new DOMParser().parseFromString(html, "text/html");
      return {
        noPageMarkup: !["doc-page", "doc-pages-ready", "doc-app", "createPageHistory"].some((token) => html.includes(token)),
        scripts: view.querySelectorAll("script:not([type])").length,
        heading: view.querySelector("body > main > h1")?.textContent,
      };
    });
    result.portableSinglePageUnchanged = single.noPageMarkup && single.scripts === 1 && single.heading === "Single";
    // 1ページの文書の出力は **Step 4 より前(v141 = 39ca77b)と1バイトも違わない**。同じ文書を v141 の
    //    document-format.js で書き出したときの SHA-256 を固定値として持つ(日時は固定して比べる)。
    //    1ページの出力を意図して変えたときは、この値を更新すること(変わったことがテストで見える)。
    // v350: 保存形式の版を 2.1 にし(作図のブロック)、作図の絵の CSS を足したので変わった(以前は b324caba…f34c)。
    // v359: アプリの版を 1.1.0 にし、保存HTMLの generator が変わった(以前は 300c9bde…9715)。
    // v360: 保存HTMLの見出しの帯に見出し4・5とトグルを閉じる ▼ を足し、帯の CSS と処理が変わった(以前は 99a56fb7…7ed8)。
    // v361: 保存形式の版を 2.2 に上げ、manifest の formatVersion が変わった(作図のグループ。以前は 42c92e3f…bf01)。
    // v363: 保存形式の版を 2.3 に上げ、本文の色に青緑を足した(以前は d6c06ebf…a006)。
    // v366: 保存形式の版を 2.4 に上げ、保存HTMLの画像を入れる仕組みが作図の画像(SVG の image)にも入れるようになった(以前は a83ac160…6d8d)。
    // v368: 保存形式の版を 2.5 に上げ、manifest の formatVersion が変わった(コメント。以前は ceef7cad…12e9)。
    // v371: グラフの枠に背景を引き継ぐ規則を足し、グラフのコードの効いていない横スクロールの指定を消した(Issue #384。以前は 9aabee9a…12e4)。
    // v424: 保存形式の版を 2.6 に上げ、manifest の formatVersion が変わった(作図の切り抜き・ぼかし。以前は v371 の 32917f64…67f8)。
    // v430: 保存 HTML の先頭のライセンスの注釈を、写した Monolio の部分は MIT-0 という文に変えた(以前は 04c14b65…7333)。
    // v431: 標準の書体を Noto などにし、書体の並び・数式の書体の規則・注釈(埋め込んだ書体のライセンス)が変わった(以前は 038a10f4…089c)。
    // v432: 保存形式の版を 2.7 に上げ、manifest の formatVersion が変わった(PC の書体の設定。以前は d715f960…401f)。
    // v433: 保存形式の版を 2.8 に上げ、manifest の formatVersion が変わった(文字の太さ。以前は e451bd26…692c)。
    // v434: 保存 HTML の先頭の注釈に、PC の書体はその書体のライセンスのままと書き足した(以前は 505f4a05…5d13)。
    // v435: アプリの版を 1.2.0 にし、保存HTMLの generator が変わった(以前は 3388c8ce…d6de)。
    const SINGLE_PAGE_SHA256_BEFORE_STEP4 = "3eb16c41a7c8e875f26f704050f952f230bd7ae449e45442881d4932092f0fc1";
    const singleDigest = await fresh.evaluate(async () => {
      const original = Date.prototype.toISOString;
      Date.prototype.toISOString = () => "2026-01-01T00:00:00.000Z";
      try {
        const html = window.SingleHtmlFormat.buildPortableHtml({
          pages: [{ id: "golden", title: "Golden Single", blocks: [
            { id: "g1", type: "heading1", text: "Heading" },
            { id: "g2", type: "toc", text: "" },
            { id: "g3", type: "paragraph", text: "Body <b>text</b> & more" },
            { id: "g4", type: "bullet", text: "item" },
            { id: "g5", type: "code", text: "x = 1" },
            { id: "g6", type: "table", text: "", rows: [[{ text: "a" }, { text: "b" }], [{ text: "1" }, { text: "2" }]] },
          ] }],
          fonts: [],
          attachments: [],
        });
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(html));
        return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      } finally {
        Date.prototype.toISOString = original;
      }
    });
    result.portableSinglePageMatchesStep3Output = singleDigest === SINGLE_PAGE_SHA256_BEFORE_STEP4;
    result.portableSingleDigest = singleDigest;

    const hostileId = 'att"><img src=x onerror="window.__attachmentXss=1">';
    const hostile = await fresh.evaluate(async (badId) => {
      const file = new File([new Uint8Array([5, 4, 3])], "hostile.bin", { type: "application/octet-stream" });
      const attachment = await window.SingleHtmlFormat.fileToAttachment(file, badId);
      const doc = {
        pages: [{ id: "HA", title: "Hostile Attachment", blocks: [
          { id: "ha1", type: "paragraph", text: "HOSTILE body" },
          { id: "ha2", type: "attachment", text: "", attachmentId: badId },
        ] }],
        fonts: [],
        attachments: [attachment],
      };
      const html = window.SingleHtmlFormat.buildPortableHtml(doc);
      const view = new DOMParser().parseFromString(html, "text/html");
      const buttons = [...view.querySelectorAll("[data-download]")];
      return {
        html,
        escapedInExport: buttons.length === 1 && buttons[0].dataset.download === badId && view.querySelectorAll("img").length === 0,
      };
    }, hostileId);
    result.attachmentIdEscapedInExport = hostile.escapedInExport;
    const hostilePath = join(OUT, "hostile-attachment.html");
    await writeFile(hostilePath, hostile.html, "utf8");
    const hostileChooser = fresh.waitForEvent("filechooser");
    await openMenu(fresh, "file");
    await fresh.locator("#menu-open-document").click();
    await (await hostileChooser).setFiles(hostilePath);
    await fresh.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "Hostile Attachment", null, { timeout: 5000 }).catch(() => {});
    await fresh.waitForTimeout(300);
    const cardShown = await fresh.locator("section.attachment", { hasText: "hostile.bin" }).count();
    const resaveDownload = fresh.waitForEvent("download");
    await fresh.keyboard.press("Control+s");
    const resavedPath = join(DOWNLOADS, "hostile-resaved.html");
    await (await resaveDownload).saveAs(resavedPath);
    const resaved = await fresh.evaluate((html) => {
      const view = new DOMParser().parseFromString(html, "text/html");
      const parsed = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(html));
      const ids = [...view.querySelectorAll("[data-download]")].map((button) => button.getAttribute("data-download"));
      const attachmentIds = parsed.attachments.map((attachment) => attachment.id);
      const referenced = parsed.pages.flatMap((page) => page.blocks).filter((block) => block.type === "attachment").map((block) => block.attachmentId);
      return {
        safeIds: ids.length === 1 && ids.every((id) => /^[A-Za-z0-9_-]+$/.test(id)),
        noInjectedElements: view.querySelectorAll("img").length === 0 && !html.includes("onerror=\"window.__attachmentXss"),
        stillLinked: attachmentIds.length === 1 && referenced.length === 1 && referenced[0] === attachmentIds[0] && ids[0] === attachmentIds[0],
      };
    }, await readFile(resavedPath, "utf8"));
    result.openedAttachmentIdsAreNormalized = cardShown === 1 && resaved.safeIds && resaved.noInjectedElements && resaved.stillLinked
      && await fresh.evaluate(() => window.__attachmentXss === undefined);
    return result;
  } finally {
    await noScriptContext.close();
    await viewer.close();
    await fresh.close();
  }
}
