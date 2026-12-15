// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { PORT, seedStarterBlocks } from "../lib.mjs";

// ---- 本文のリンク(v200) ----
// ユーザー原文「URL などにリンクを付与する機能はあるか」→「13をやって / 2は、Gmail などのように、リンク付与のようなアイコンを用意して」。
// 1) 自動で付くのは「URL だけを貼り付けたとき」だけ(v202。ユーザー指示「リンクはあくまで付与したときに付くもので、勝手に付いたりしないようにしてほしい」)。
export default async function linkSuite({ context }) {
  const fresh = await context.newPage();
  fresh.on("dialog", (dialog) => dialog.accept());
  await fresh.setViewportSize({ width: 1280, height: 900 });
  await fresh.addInitScript(() => {
    window.__opened = [];
    window.open = (url) => { window.__opened.push(url); return null; };
  });
  const result = {};
  const blockOf = (needle) => fresh.evaluate((text) => {
    const el = [...document.querySelectorAll("#blocks .block-content")].find((item) => item.textContent.includes(text));
    return el ? { text: el.textContent, links: [...el.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]) } : null;
  }, needle);
  const selectText = (needle, word) => fresh.evaluate(({ needle, word }) => {
    const el = [...document.querySelectorAll("#blocks .block-content")].find((item) => item.textContent.includes(needle));
    el.focus();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.data.indexOf(word);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + word.length);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      return true;
    }
    return false;
  }, { needle, word });
  try {
    await fresh.goto("http://127.0.0.1:" + PORT + "/");
    await fresh.waitForSelector("#blocks .block-content");
    await seedStarterBlocks(fresh);
    await fresh.locator("#blocks .block-content").nth(1).click();
    await fresh.keyboard.press("End");
    await fresh.keyboard.press("Enter");

    await fresh.keyboard.type("詳しくは https://example.com/docs. を見る ");
    await fresh.keyboard.press("Enter");
    const typed = await blockOf("詳しくは");
    result.linkTypedUrlStaysText = typed?.text.startsWith("詳しくは https://example.com/docs. を見る") && typed.links.length === 0;

    await fresh.keyboard.type("貼り付け: ");
    await fresh.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, "https://paste.example/a?b=1");
    await fresh.waitForTimeout(100);
    const pasted = await blockOf("貼り付け:");
    result.linkPastedUrlBecomesLink = pasted?.text === "貼り付け: https://paste.example/a?b=1"
      && JSON.stringify(pasted.links) === JSON.stringify([["https://paste.example/a?b=1", "https://paste.example/a?b=1"]]);
    await fresh.keyboard.press("Enter");
    await fresh.keyboard.type("混ざった: ");
    await fresh.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, "資料は https://mixed.example/ です\n2行目");
    await fresh.waitForTimeout(100);
    const mixed = await blockOf("混ざった:");
    result.linkMixedPasteStaysText = Boolean(mixed?.text.includes("https://mixed.example/")) && mixed.links.length === 0;

    // 文字を選んで URL を貼ると、文字はそのままでリンクになり、Ctrl+Z 1回で元の文字に戻る(Issue #379)。
    await fresh.keyboard.press("End");
    await fresh.keyboard.press("Enter");
    await fresh.keyboard.type("選んで貼る: 公式サイトを見る");
    await selectText("選んで貼る:", "公式サイト");
    await fresh.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, "https://select.example/home");
    await fresh.waitForTimeout(100);
    const onSelection = await blockOf("選んで貼る:");
    await fresh.keyboard.press("Control+z");
    await fresh.waitForTimeout(150);
    const afterUndo = await blockOf("選んで貼る:");
    result.linkPasteUrlOnSelectionLinksText = onSelection?.text === "選んで貼る: 公式サイトを見る"
      && JSON.stringify(onSelection.links) === JSON.stringify([["公式サイト", "https://select.example/home"]])
      && afterUndo?.text === "選んで貼る: 公式サイトを見る" && afterUndo.links.length === 0;
    // 元に戻したあとのカーソルは範囲の頭に戻るので、行の終わりへ移して続ける。
    await fresh.locator("#blocks .block-content", { hasText: "選んで貼る:" }).click();
    await fresh.keyboard.press("End");

    await fresh.keyboard.press("Enter");
    await fresh.keyboard.type("参考資料はこちら");
    await selectText("参考資料", "こちら");
    await fresh.locator("#format-link").click();
    await fresh.waitForTimeout(100);
    await fresh.keyboard.type("javascript:alert(1)");
    await fresh.keyboard.press("Enter");
    const refused = await fresh.evaluate(() => ({
      error: !document.querySelector("#link-error").hidden,
      open: !document.querySelector("#link-popover").hidden,
    }));
    await fresh.locator("#link-url").fill("pagelith.example/manual");
    await fresh.keyboard.press("Enter");
    await fresh.waitForTimeout(100);
    const linked = await blockOf("参考資料");
    result.linkButtonRefusesUnsafe = refused.error && refused.open
      && !(await fresh.evaluate(() => document.querySelector('#blocks a[href^="javascript"]')));
    result.linkButtonAddsLink = JSON.stringify(linked?.links) === JSON.stringify([["こちら", "https://pagelith.example/manual"]])
      && linked.text === "参考資料はこちら";

    await fresh.keyboard.press("Control+z");
    await fresh.waitForTimeout(100);
    const undone = await blockOf("参考資料");
    await fresh.keyboard.press("Control+y");
    await fresh.waitForTimeout(100);
    const redone = await blockOf("参考資料");
    result.linkUndoRedo = undone?.links.length === 0 && redone?.links.length === 1;

    const link = fresh.locator("#blocks .block-content a", { hasText: "こちら" });
    await link.hover();
    const cursorOf = () => link.evaluate((a) => getComputedStyle(a).cursor);
    const cursorBefore = await cursorOf();
    await fresh.keyboard.down("Control");
    const cursorHeld = await cursorOf();
    await fresh.keyboard.up("Control");
    const cursorAfter = await cursorOf();
    result.linkPointerWhileCtrl = cursorHeld === "pointer" && cursorBefore !== "pointer" && cursorAfter !== "pointer";
    await link.click();
    const plainClick = await fresh.evaluate(() => window.__opened.length);
    await link.click({ modifiers: ["Control"] });
    const opened = await fresh.evaluate(() => window.__opened.slice());
    result.linkCtrlClickOpens = plainClick === 0 && JSON.stringify(opened) === JSON.stringify(["https://pagelith.example/manual"]);

    await selectText("参考資料", "こち");
    await fresh.evaluate(() => getSelection().collapseToEnd());
    await fresh.locator("#format-link").click();
    await fresh.waitForTimeout(100);
    const removeShown = await fresh.evaluate(() => !document.querySelector("#link-remove").hidden
      && document.querySelector("#link-url").value === "https://pagelith.example/manual");
    await fresh.locator("#link-remove").click();
    await fresh.waitForTimeout(100);
    const removed = await blockOf("参考資料");
    result.linkRemoveKeepsText = removeShown && removed?.links.length === 0 && removed.text === "参考資料はこちら";
    // 外したリンクは、改行などで描き直しても戻らない(v200 では表示のたびに URL をリンクにしていて戻っていた。ユーザー指摘)。
    // URL の文字そのものを外した場合も同じ。
    await selectText("貼り付け:", "paste");
    await fresh.evaluate(() => getSelection().collapseToEnd());
    await fresh.locator("#format-link").click();
    await fresh.waitForTimeout(100);
    await fresh.locator("#link-remove").click();
    await fresh.waitForTimeout(100);
    await fresh.keyboard.press("End");
    await fresh.keyboard.press("Enter");
    await fresh.keyboard.type("次の行");
    await fresh.keyboard.press("Enter");
    const urlAfter = await blockOf("貼り付け:");
    const wordAfter = await blockOf("参考資料");
    result.linkRemovedStaysRemoved = urlAfter?.links.length === 0 && urlAfter.text === "貼り付け: https://paste.example/a?b=1"
      && wordAfter?.links.length === 0;

    const saved = await fresh.evaluate(() => {
      const html = window.SingleHtmlFormat.buildPortableHtml({ pages: [{ id: "L", title: "Links", blocks: [
        { id: "a", type: "paragraph", text: "plain https://example.org/x と書いた" },
        { id: "b", type: "paragraph", text: "x", html: '<a href="javascript:alert(1)">bad</a> <a href="https://ok.example/">ok</a> <code class="inline-code">https://code.example/</code>' },
        { id: "c", type: "paragraph", text: "mail", html: '<a href="mailto:someone@example.com">mail</a>' },
      ] }], fonts: [], attachments: [] });
      const view = new DOMParser().parseFromString(html, "text/html");
      const links = [...view.querySelectorAll("main a.doc-link")].map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("rel")]);
      const reopened = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(html)).pages[0].blocks;
      return {
        links,
        badAnchor: Boolean(view.querySelector('main a[href^="javascript"]')),
        codeLinked: Boolean(view.querySelector("code a")),
        reopenedKeepsLink: String(reopened.find((block) => block.id === "b")?.html || "").includes('href="https://ok.example/"'),
      };
    });
    result.linkSavedOpensNewTab = JSON.stringify(saved.links) === JSON.stringify([
      ["ok", "https://ok.example/", "_blank", "noopener noreferrer"],
      ["mail", "mailto:someone@example.com", "_blank", "noopener noreferrer"],
    ]);
    result.linkSavedIsSafe = !saved.badAnchor && !saved.codeLinked && saved.reopenedKeepsLink;

    // 文字色を付けた文字のリンクも、リンクの色(青)で出す(Issue #281。ユーザー決定「案B: リンクはいつも青」)。文字色は a の中の span
    //    (自由な色は style・パレットの色は .c-…)に付くので、見えている文字の色を測る。エディタと保存HTMLの両方で、背景色は残る。
    const colored = await fresh.evaluate(async () => {
      const fmt = window.SingleHtmlFormat;
      const empty = fmt.readPortableHtml(fmt.buildPortableHtml({ pages: [{ id: "P", title: "P", blocks: [] }], fonts: [], attachments: [] }));
      const pages = [{ id: "LC", title: "色のリンク", blocks: [
        { id: "lc1", type: "paragraph", text: [{ text: "自由な色", color: "#d44c47", link: "https://a.example/" }, " ", { text: "パレット", color: "red", link: "https://b.example/" }] },
        { id: "lc2", type: "paragraph", text: [{ text: "背景と色", color: "green", background: "yellow", link: "https://c.example/" }] },
      ] }];
      const html = fmt.buildPortableHtml(fmt.documentOf({ ...empty.manifest, pages, trash: [], suggestions: [], settings: {} }, empty.attachmentStore, null));
      const shown = (root) => [...root.querySelectorAll("a.doc-link")].map((link) => {
        let el = link;
        while (el.firstElementChild && el.childNodes.length === 1) el = el.firstElementChild;
        return { text: link.textContent, link: getComputedStyle(link).color, text_: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor };
      });
      const input = document.querySelector("#open-input");
      const files = new DataTransfer();
      files.items.add(new File([html], "color-link.html", { type: "text/html" }));
      input.files = files.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      for (let i = 0; i < 50 && document.querySelector("#doc-title")?.textContent !== "色のリンク"; i++) await new Promise((r) => setTimeout(r, 100));
      const editor = shown(document.querySelector("#blocks"));
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;left:0;top:0;width:800px;height:400px;opacity:0";
      document.body.append(frame);
      frame.srcdoc = html;
      await new Promise((resolve) => { frame.onload = resolve; });
      const saved = shown(frame.contentDocument);
      frame.remove();
      return { editor, saved };
    });
    const allBlue = (list) => list.length === 3 && list.every((item) => item.text_ === item.link);
    result.coloredLinkStaysLinkColor = allBlue(colored.editor) && allBlue(colored.saved);
    result.coloredLinkKeepsBackground = [colored.editor, colored.saved].every((list) => list[2] && list[2].bg !== "rgba(0, 0, 0, 0)");
    result.coloredLinkEvidence = JSON.stringify(colored);
    return result;
  } finally {
    await fresh.close();
  }
}
