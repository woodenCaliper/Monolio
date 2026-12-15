// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFileSync } from "node:fs";
import { freshPageRunner } from "../fresh-page.mjs";
import { manifestOfHtml } from "../lib.mjs";

// ---- 提案モード(人の書き換えを提案にする) ----
// ユーザー指示「人も修正提案できる仕組みがほしい。そのほうが統一感が出るし、仕組みとして良い」(2026-12-10)。
// 書き換えはブロックを離れたときに提案(AI の提案と同じ形)になり、本文は元のまま。採用・Undo・保存でも本文に紛れ込まない。
const DOC = () => ({ pages: [
  { id: "P1", title: "設計メモ", blocks: [
    { id: "b1", type: "heading1", text: "モーター制御基板の設計メモ" },
    { id: "b2", type: "paragraph", text: "定格の電流は 3 A です。" },
    { id: "b3", type: "paragraph", text: "配線の太さを決めます。" },
    { id: "t1", type: "table", rows: [[{ text: "条件" }, { text: "電圧" }], [{ text: "A" }, { text: "12" }]] },
    { id: "b4", type: "paragraph", text: "おわり。" },
  ] },
], fonts: [], attachments: [] });

async function openDoc(fresh, literal, name = "suggest-mode.html") {
  const html = typeof literal === "string" ? literal : await fresh.evaluate((value) => window.SingleHtmlFormat.buildPortableHtml(value), literal);
  await fresh.setInputFiles("#open-input", { name, mimeType: "text/html", buffer: Buffer.from(html, "utf8") });
  await fresh.waitForFunction(() => document.querySelectorAll("#blocks .block-content").length >= 3);
  await fresh.waitForTimeout(150);
}

async function caretAtEnd(fresh, blockId) {
  await fresh.evaluate((id) => {
    const content = document.querySelector('.block-content[data-id="' + id + '"]');
    content.focus();
    const range = document.createRange();
    range.selectNodeContents(content);
    range.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }, blockId);
}

const settle = (fresh) => fresh.waitForTimeout(120);

const state = (fresh) => fresh.evaluate(() => {
  const copy = window.__docEditorPages.documentCopy();
  const blocks = copy.pages.flatMap((page) => page.blocks);
  return {
    text: Object.fromEntries(blocks.map((block) => [block.id, block.text ?? ""])),
    ids: blocks.map((block) => block.id),
    cell: blocks.find((block) => block.id === "t1")?.rows?.[1]?.[1]?.text ?? null,
    suggestions: (copy.suggestions || []).map((suggestion) => ({
      author: suggestion.author,
      title: suggestion.title,
      status: suggestion.status || "",
      changes: suggestion.changes.map((change) => ({ op: change.op, block: change.block || change.item?.id || "", text: change.text ?? change.item?.text ?? "", result: change.result || "" })),
    })),
    on: document.querySelector("#suggest-mode-toggle")?.getAttribute("aria-pressed") === "true",
    band: Boolean(document.querySelector("#suggest-mode-band") && !document.querySelector("#suggest-mode-band").hidden),
    titleEditable: document.querySelector("#doc-title")?.getAttribute("contenteditable"),
  };
});

export default async function suggestModeSuite({ context }) {
  const result = {};
  const withPage = freshPageRunner(context);
  const errors = [];

  await withPage(async (fresh) => {
    fresh.on("pageerror", (error) => errors.push(error.message));
    await fresh.evaluate(() => localStorage.setItem("monolio-comment-name", "杉野"));
    await fresh.setViewportSize({ width: 1280, height: 800 });
    await openDoc(fresh, DOC());

    // ボタンで入れると、帯が出て、題名は書けなくなる。
    result.suggestModeToggleShown = await fresh.locator("#suggest-mode-toggle").isVisible();
    await fresh.click("#suggest-mode-toggle");
    const started = await state(fresh);
    result.suggestModeTurnsOnWithBand = started.on && started.band && started.titleEditable === "false";
    result.suggestModeBandShowsName = (await fresh.inputValue("#suggest-mode-band input")) === "杉野";

    // 打っている間は待ち、ほかのブロックへ移ると提案になる(本文は元のまま)。
    await caretAtEnd(fresh, "b2");
    await fresh.keyboard.type("最大は 8 A。");
    await settle(fresh);
    const typing = await state(fresh);
    result.suggestModeWaitsWhileTyping = typing.suggestions.length === 0 && typing.text.b2.endsWith("最大は 8 A。");
    await caretAtEnd(fresh, "b3");
    await settle(fresh);
    const flushed = await state(fresh);
    result.suggestModeTurnsEditIntoSuggestion = flushed.text.b2 === "定格の電流は 3 A です。"
      && flushed.suggestions.length === 1
      && flushed.suggestions[0].author?.name === "杉野" && flushed.suggestions[0].author?.kind === "human"
      && flushed.suggestions[0].changes.length === 1
      && flushed.suggestions[0].changes[0].op === "setText" && flushed.suggestions[0].changes[0].block === "b2"
      && flushed.suggestions[0].changes[0].text === "定格の電流は 3 A です。最大は 8 A。";
    result.suggestModeShowsDiffLikeAi = await fresh.evaluate(() => Boolean(document.querySelector('#blocks .block[data-id="b2"] .sg-text, #blocks .block[data-id="b2"] [data-sg-leaf]'))
      && !document.querySelector("#suggest-pane").hidden);
    result.suggestModeEvidence = { typing, flushed };

    // 表のセル・新しい段落も、同じ提案に積む。
    const cell = fresh.locator('.block[data-id="t1"] tr').nth(1).locator("td").nth(1);
    await cell.click();
    await fresh.keyboard.press("End");
    await fresh.keyboard.type("0");
    await caretAtEnd(fresh, "b3");
    // セルの書き換えが提案に変わる(描き直し)のを待ってから打つ。
    await settle(fresh);
    await caretAtEnd(fresh, "b3");
    await fresh.keyboard.press("Enter");
    await fresh.keyboard.type("新しい段落");
    await caretAtEnd(fresh, "b1");
    await settle(fresh);
    const more = await state(fresh);
    const changes = more.suggestions[0]?.changes || [];
    result.suggestModeCollectsCellAndNewBlock = more.suggestions.length === 1 && more.cell === "12"
      && changes.some((change) => change.op === "setCell" && change.text === "120")
      && changes.some((change) => change.op === "insertBlock" && change.text === "新しい段落")
      && !more.ids.some((blockId) => !["b1", "b2", "b3", "t1", "b4"].includes(blockId));
    result.suggestModeCollectsEvidence = more;

    // Undo で、最後に提案にした書き換えが消え、打つ前に戻る(打った姿に戻してまた提案にする、をくり返さない)。Redo で戻る。
    await fresh.keyboard.press("Control+z");
    await settle(fresh);
    await caretAtEnd(fresh, "b4");
    await settle(fresh);
    const undone = await state(fresh);
    result.suggestModeUndoRemovesLastSuggestion = undone.suggestions.length === 1 && undone.suggestions[0].changes.length >= 1
      && undone.suggestions[0].changes.length < changes.length && undone.ids.length === 5 && undone.text.b2 === "定格の電流は 3 A です。";
    result.suggestModeUndoEvidence = undone;
    // もう一度 Undo すると、その前に提案にした書き換え(表のセル)も消える(打っていた途中の姿には戻らない)。
    await caretAtEnd(fresh, "b1");
    await fresh.keyboard.press("Control+z");
    await settle(fresh);
    await caretAtEnd(fresh, "b4");
    await settle(fresh);
    const undoneTwice = await state(fresh);
    result.suggestModeUndoSkipsTypingSteps = undoneTwice.suggestions.length === 1 && undoneTwice.suggestions[0].changes.length === 1
      && undoneTwice.suggestions[0].changes[0].op === "setText" && undoneTwice.ids.length === 5
      && undoneTwice.text.b2 === "定格の電流は 3 A です。" && undoneTwice.cell === "12";
    result.suggestModeUndoTwiceEvidence = undoneTwice;
    await caretAtEnd(fresh, "b1");
    await fresh.keyboard.press("Control+y");
    await fresh.keyboard.press("Control+y");
    await settle(fresh);
    const again = await state(fresh);
    result.suggestModeRedoBringsSuggestionBack = again.suggestions.length === 1 && again.suggestions[0].changes.length === changes.length && again.ids.length === 5;

    // 採用すると本文が変わり、それを提案モードが書き換えと見なさない。
    await fresh.locator("#suggest-pane .sg-btn.ok").first().click();
    await settle(fresh);
    await caretAtEnd(fresh, "b4");
    await settle(fresh);
    await caretAtEnd(fresh, "b1");
    await settle(fresh);
    const accepted = await state(fresh);
    result.suggestModeAcceptIsNotAnEdit = accepted.text.b2 === "定格の電流は 3 A です。最大は 8 A。" && accepted.cell === "120"
      && accepted.suggestions.length === 1 && accepted.suggestions[0].status === "done";
    result.suggestModeAcceptEvidence = accepted;

    // 打ちかけのまま保存しても、本文ではなく提案として書き出す。
    await caretAtEnd(fresh, "b4");
    await fresh.keyboard.type("追記");
    const download = fresh.waitForEvent("download");
    await fresh.keyboard.press("Control+s");
    const saved = readFileSync(await (await download).path(), "utf8");
    const manifest = manifestOfHtml(saved);
    result.suggestModeSaveKeepsTypingAsSuggestion = !JSON.stringify(manifest.pages).includes("おわり。追記") && JSON.stringify(manifest.suggestions || []).includes("おわり。追記");

    // ブロックのメニューで消すと、消す提案になる(ブロックは残る)。
    await fresh.locator('#blocks .block[data-id="b3"] .drag-grip').click();
    await fresh.waitForTimeout(200);
    await fresh.keyboard.press("Escape");
    await fresh.waitForTimeout(150);
    await fresh.keyboard.press("Delete");
    await settle(fresh);
    const deleted = await state(fresh);
    result.suggestModeDeleteBecomesSuggestion = deleted.ids.includes("b3")
      && deleted.suggestions.some((suggestion) => suggestion.status !== "done" && suggestion.changes.some((change) => change.op === "deleteBlock" && change.block === "b3"));
    result.suggestModeDeleteEvidence = deleted;

    // 終えると、ふつうに本文を書き換える。
    await caretAtEnd(fresh, "b1");
    await settle(fresh);
    await fresh.click("#suggest-mode-band .suggest-mode-end");
    const ended = await state(fresh);
    await caretAtEnd(fresh, "b1");
    await fresh.keyboard.type("!");
    await caretAtEnd(fresh, "b2");
    await settle(fresh);
    const direct = await state(fresh);
    result.suggestModeEndsAndEditsDirectly = !ended.on && !ended.band && ended.titleEditable === "true"
      && direct.text.b1 === "モーター制御基板の設計メモ!" && direct.suggestions.length === ended.suggestions.length;
  });

  // 機能見本(いろいろなブロック)で、入れてブロックを渡り歩くだけでは提案ができない(描き直しで付く値を書き換えと見ない)。
  await withPage(async (fresh) => {
    fresh.on("pageerror", (error) => errors.push(error.message));
    await fresh.setViewportSize({ width: 1280, height: 800 });
    const sample = readFileSync(new URL("../../sample/monolio-features.html", import.meta.url), "utf8");
    await fresh.setInputFiles("#open-input", { name: "sample.html", mimeType: "text/html", buffer: Buffer.from(sample, "utf8") });
    await fresh.waitForFunction(() => document.querySelectorAll("#blocks .block-content").length > 10);
    await fresh.waitForTimeout(600);
    const before = await fresh.evaluate(() => (window.__docEditorPages.documentCopy().suggestions || []).length);
    await fresh.click("#suggest-mode-toggle");
    const ids = await fresh.evaluate(() => [...document.querySelectorAll('#blocks .block-content[contenteditable="true"]')].map((node) => node.dataset.id).filter(Boolean).slice(0, 40));
    for (const blockId of ids) {
      await caretAtEnd(fresh, blockId);
      await fresh.waitForTimeout(20);
    }
    await settle(fresh);
    const after = await fresh.evaluate(() => (window.__docEditorPages.documentCopy().suggestions || []).length);
    result.suggestModeNoSpuriousSuggestionsOnSample = ids.length > 10 && after === before;
    result.suggestModeSampleEvidence = { visited: ids.length, before, after, added: await fresh.evaluate((n) => JSON.stringify((window.__docEditorPages.documentCopy().suggestions || []).slice(n)).slice(0, 3000), before) };
  });

  result.suggestModeNoPageErrors = errors.length === 0;
  result.suggestModeErrorsEvidence = { errors: errors.slice(0, 5) };
  return result;
}
