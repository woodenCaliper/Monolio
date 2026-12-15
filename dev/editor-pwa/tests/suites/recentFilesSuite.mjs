// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { PORT } from "../lib.mjs";

// ---- 最近使ったファイル(Issue #380) ----
// デスクトップ版だけ(ブラウザ版は作るための途中のもの。ユーザー指示 2026-12-13)。一覧と読み込みは Rust の側なので、ここではコマンドを模す。
export default async function recentFilesSuite({ context }) {
  const result = {};
  const evidence = {};
  result.recentFilesEvidence = evidence;
  const openFileMenu = async (page) => {
    await page.evaluate(() => document.querySelector("#menu-file-button").click());
    await page.waitForTimeout(250);
  };
  // 「最近使ったファイル ›」に乗せると、右に一覧が出る。
  const openRecent = async (page) => {
    await openFileMenu(page);
    await page.locator("#menu-recent-button").hover();
    await page.waitForTimeout(250);
  };
  const desktop = await context.newPage();
  const browser = await context.newPage();
  await desktop.addInitScript(() => {
    window.__desktopCalls = [];
    window.__recent = [
      { path: "C:\\docs\\仕様書.html", name: "仕様書.html", exists: true },
      { path: "D:\\old\\消えた.html", name: "消えた.html", exists: false },
    ];
    window.__TAURI__ = {
      core: {
        invoke: async (command, args) => {
          window.__desktopCalls.push({ command, args: args ?? null });
          if (command === "recent_documents") return window.__recent;
          if (command === "clear_recent_documents") { window.__recent = []; return null; }
          if (command === "open_recent_document") {
            if (args.path !== "C:\\docs\\仕様書.html") throw new Error("見つかりません(移動したか消された可能性があります): " + args.path);
            const contents = window.SingleHtmlFormat.buildPortableHtml({ pages: [{ id: "P", title: "仕様書", blocks: [{ id: "b", type: "paragraph", text: "最近のファイルの本文" }] }], fonts: [], attachments: [] });
            return { path: args.path, name: "仕様書.html", contents, stamp: "1:1" };
          }
          return null;
        },
      },
    };
  });
  try {
    // ブラウザ版では出さない。
    await browser.goto(`http://127.0.0.1:${PORT}/`);
    await browser.waitForSelector("#blocks .block-content");
    await openFileMenu(browser);
    result.recentMenuHiddenInBrowser = await browser.evaluate(() => document.querySelector("#menu-recent").hidden);

    await desktop.goto(`http://127.0.0.1:${PORT}/`);
    await desktop.waitForSelector("#blocks .block-content");
    await openRecent(desktop);
    evidence.placed = await desktop.evaluate(() => {
      const row = document.querySelector("#menu-recent-button").getBoundingClientRect();
      const sub = document.querySelector("#menu-recent-panel").getBoundingClientRect();
      return { right: Math.round(sub.left - row.right), top: Math.round(sub.top - row.top) };
    });
    evidence.items = await desktop.evaluate(() => [...document.querySelectorAll("#menu-recent .menu-recent-item")].map((item) => ({
      name: item.querySelector(".menu-recent-name").textContent,
      folder: item.querySelector(".menu-recent-folder").textContent,
      missing: item.classList.contains("is-missing"),
    })));
    evidence.shown = await desktop.evaluate(() => !document.querySelector("#menu-recent").hidden && !document.querySelector("#menu-recent-panel").hidden);
    result.recentMenuListsFiles = evidence.shown && evidence.placed.right >= 0 && evidence.placed.right <= 8 && JSON.stringify(evidence.items) === JSON.stringify([
      { name: "仕様書.html", folder: "C:\\docs", missing: false },
      { name: "消えた.html(見つかりません)", folder: "D:\\old", missing: true },
    ]);

    // 押すと、その場所のファイルを開く(開いた文書になり、保存先もそのファイル)。
    await desktop.locator("#menu-recent .menu-recent-item").first().click();
    await desktop.waitForFunction(() => [...document.querySelectorAll("#blocks .block-content")].some((el) => el.textContent === "最近のファイルの本文"));
    evidence.openCall = await desktop.evaluate(() => window.__desktopCalls.find((call) => call.command === "open_recent_document")?.args ?? null);
    result.recentItemOpensDocument = evidence.openCall?.path === "C:\\docs\\仕様書.html";

    // 見つからないファイルは、知らせを出して開かない。
    await openRecent(desktop);
    await desktop.locator("#menu-recent .menu-recent-item.is-missing").click();
    await desktop.waitForTimeout(300);
    evidence.missingStatus = await desktop.evaluate(() => document.querySelector("#status")?.textContent || "");
    evidence.stillOpen = await desktop.evaluate(() => [...document.querySelectorAll("#blocks .block-content")].some((el) => el.textContent === "最近のファイルの本文"));
    result.recentMissingFileWarns = evidence.missingStatus.includes("見つかりません") && evidence.stillOpen;

    // 一覧を消すと、次に開いたときは出ない。
    await openRecent(desktop);
    await desktop.locator("#menu-recent .menu-recent-clear").click();
    await desktop.waitForTimeout(200);
    await openRecent(desktop);
    evidence.afterClear = await desktop.evaluate(() => [...document.querySelectorAll("#menu-recent-panel button")].map((b) => b.textContent + (b.disabled ? "(押せない)" : "")));
    result.recentClearEmptiesMenu = JSON.stringify(evidence.afterClear) === JSON.stringify(["最近使ったファイルはありません(押せない)"])
      && await desktop.evaluate(() => window.__desktopCalls.some((call) => call.command === "clear_recent_documents"));

    // キーボード: → で一覧に入り、← で戻る。
    await desktop.evaluate(() => { window.__recent = [{ path: "C:\\docs\\仕様書.html", name: "仕様書.html", exists: true }]; });
    await desktop.keyboard.press("Escape");
    await openFileMenu(desktop);
    await desktop.locator("#menu-recent-button").focus();
    await desktop.keyboard.press("ArrowRight");
    evidence.keyIn = await desktop.evaluate(() => document.activeElement?.closest("#menu-recent-panel") !== null);
    await desktop.keyboard.press("ArrowLeft");
    evidence.keyBack = await desktop.evaluate(() => document.activeElement?.id === "menu-recent-button" && document.querySelector("#menu-recent-panel").hidden);
    result.recentSubmenuKeys = evidence.keyIn && evidence.keyBack;
  } finally {
    await desktop.close();
    await browser.close();
  }
  return result;
}
