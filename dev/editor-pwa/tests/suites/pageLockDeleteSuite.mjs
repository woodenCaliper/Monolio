// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, FONT_FAMILY, FONT_FIXTURE, OUT, PORT, openMenu, pickFont, usePcFonts } from "../lib.mjs";

// ---- ロック中のページがあるとき、ページの削除・埋め込みフォントの削除を断る ----
// (A) ページの削除・埋め込みフォントの削除は、ほかのページの本文も書き換える。ロック中のページを書き換えると安全網が
//     戻すので、ロックしたページに行き先の無いリンクや、中身の無いフォントの指定が残っていた。ロック中のページが
//     そのページ(フォント)を使っているときは、操作そのものを断って知らせる(部分的には変えない)。
export default async function pageLockDeleteSuite({ context }) {
  const fresh = await context.newPage();
  const dialogs = [];
  fresh.on("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.accept(); });
  const pageErrors = [];
  fresh.on("pageerror", (error) => pageErrors.push(String(error?.message || error)));
  const result = {};
  let fileIndex = 0;

  const openLiteral = async (literal) => {
    const source = join(OUT, "pageLockDelete-" + (fileIndex += 1) + ".html");
    await writeFile(source, await fresh.evaluate((doc) => window.SingleHtmlFormat.buildPortableHtml(doc), literal), "utf8");
    const chooser = fresh.waitForEvent("filechooser");
    await openMenu(fresh, "file");
    await fresh.locator("#menu-open-document").click();
    await (await chooser).setFiles(source);
    await fresh.waitForFunction((title) => document.querySelector("#doc-title")?.textContent === title, literal.pages[0].title, { timeout: 5000 }).catch(() => {});
    await fresh.waitForTimeout(400);
  };
  const save = async () => {
    await fresh.evaluate(() => document.activeElement?.blur?.());
    const download = fresh.waitForEvent("download");
    await fresh.keyboard.press("Control+s");
    const path = join(DOWNLOADS, "pageLockDelete-saved-" + (fileIndex += 1) + ".html");
    await (await download).saveAs(path);
    const html = await readFile(path, "utf8");
    return fresh.evaluate((text) => window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(text)), html);
  };
  const notice = () => fresh.evaluate(() => {
    const node = document.querySelector("#notice");
    return node && !node.hidden ? node.textContent : "";
  });
  const hideNotice = () => fresh.evaluate(() => { const node = document.querySelector("#notice"); if (node) node.hidden = true; });
  const gotoPage = async (title) => {
    await fresh.locator("#page-tree .doc-page-tree-item", { hasText: title }).first().click();
    await fresh.waitForTimeout(300);
  };
  const pageMenuDelete = async (title) => {
    const row = fresh.locator("#page-tree li", { has: fresh.locator(":scope > .doc-page-tree-item", { hasText: title }) }).first();
    await row.hover();
    await row.locator(":scope > .page-tree-more").click();
    await fresh.locator('#page-menu [data-action="delete-page"]').click();
    await fresh.waitForTimeout(300);
  };

  try {
    await usePcFonts(fresh, [{ family: FONT_FAMILY, path: FONT_FIXTURE }]);
    await fresh.goto(`http://127.0.0.1:${PORT}/`);
    await fresh.waitForSelector("#blocks .block-content");

    // ---- (A-1) ロック中のページがリンクしているページは削除しない ----
    await openLiteral({ title: "Root", fonts: [], attachments: [], pages: [
      { id: "P1", title: "Root", blocks: [{ id: "a", type: "paragraph", text: "root" }, { id: "l2", type: "page", pageId: "P2" }, { id: "l3", type: "page", pageId: "P3" }] },
      { id: "P2", title: "Locked", locked: true, blocks: [{ id: "b", type: "paragraph", text: "locked body" }, { id: "l3b", type: "page", pageId: "P3" }] },
      { id: "P3", title: "Target", blocks: [{ id: "c", type: "paragraph", text: "target" }] },
    ] });
    dialogs.length = 0;
    await hideNotice();
    await pageMenuDelete("Target");
    const refusedNotice = await notice();
    const directDelete = await fresh.evaluate(() => window.__docEditorPages.deletePage("P3"));
    const refusedModel = await save();
    const linksOf = (model, pageId) => model.pages.find((page) => page.id === pageId)?.blocks.filter((block) => block.type === "page").map((block) => block.pageId);
    result.deletePageLinkedFromLockedPageIsRefused = dialogs.length === 0
      && refusedNotice.includes("ロック中のページ「Locked」") && refusedNotice.includes("ロックを解除")
      && directDelete === false
      && refusedModel.pages.some((page) => page.id === "P3")
      && JSON.stringify(linksOf(refusedModel, "P1")) === JSON.stringify(["P2", "P3"])
      && JSON.stringify(linksOf(refusedModel, "P2")) === JSON.stringify(["P3"]);
    // ロックを解除すれば、両方のページのリンクごと削除できる(確認の件数も事実どおり)。
    // (断られずに消えていたら Target が無いので、ここは調べない。)
    result.deletePageAfterUnlockRemovesAllLinks = false;
    if (result.deletePageLinkedFromLockedPageIsRefused) {
      await gotoPage("Locked");
      await fresh.locator("#page-lock-toggle").click();
      await fresh.waitForTimeout(200);
      dialogs.length = 0;
      await pageMenuDelete("Target");
      const deletedModel = await save();
      result.deletePageAfterUnlockRemovesAllLinks = dialogs.some((text) => text.includes("2 箇所のリンク"))
        && !deletedModel.pages.some((page) => page.id === "P3")
        && JSON.stringify(linksOf(deletedModel, "P1")) === JSON.stringify(["P2"])
        && JSON.stringify(linksOf(deletedModel, "P2")) === JSON.stringify([]);
    }

    // ---- (A-2) ロック中のページで使っている埋め込みフォントは削除しない ----
    await openLiteral({ title: "Home", fonts: [], attachments: [], pages: [
      { id: "P1", title: "Home", blocks: [{ id: "a", type: "paragraph", text: "home" }, { id: "l2", type: "page", pageId: "P2" }] },
      { id: "P2", title: "Styled", blocks: [{ id: "b", type: "paragraph", text: "styled text" }] },
    ] });
    await gotoPage("Styled");
    await fresh.evaluate(() => {
      const editable = document.querySelector('#blocks .block-content[data-id="b"]');
      editable.focus();
      const range = document.createRange();
      range.selectNodeContents(editable);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    });
    await pickFont(fresh, FONT_FAMILY);
    await fresh.waitForTimeout(200);
    // 保存すると書体の中身が文書に入り、添付の一覧に消すボタンが出る(Issue #400)。
    await save();
    await fresh.locator("#page-lock-toggle").click();
    await fresh.waitForTimeout(200);
    await gotoPage("Home");
    await hideNotice();
    await openMenu(fresh, "files");
    await fresh.locator(`#attachment-summary .attachment-remove[data-font-family="${FONT_FAMILY}"]`).click();
    await fresh.waitForTimeout(200);
    const fontNotice = await notice();
    await fresh.keyboard.press("Escape");
    const fontModel = await save();
    const styledHtml = fontModel.pages.find((page) => page.id === "P2")?.blocks[0]?.html || "";
    result.deleteFontUsedOnLockedPageIsRefused = fontNotice.includes("ロック中のページ「Styled」") && fontNotice.includes("フォント")
      && fontModel.fonts.some((font) => font.family === FONT_FAMILY)
      && styledHtml.includes(FONT_FAMILY);

    return result;
  } finally {
    await fresh.close();
  }
}

