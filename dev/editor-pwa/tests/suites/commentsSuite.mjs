// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { freshPageRunner } from "../fresh-page.mjs";
import { FORMAT_VERSION, PORT, editManifestInHtml, manifestOfHtml, openMenu } from "../lib.mjs";

// ---- コメント(Issue #185。保存形式 2.5) ----
// ユーザー指示「Notion のコメントのような感じ」「コメントは幅を取るので、畳んで小さくできるようにしたい」(2026-12-10)。
// 文字・ブロックに付ける、返信、解決/開き直し、編集・削除、一覧を畳むと行の右に 💬 件数、保存して開き直しても残る、貼り付けには持っていかない。
const DOC = () => ({ pages: [
  { id: "P1", title: "設計メモ", blocks: [
    { id: "b1", type: "heading1", text: "モーター制御基板の設計メモ" },
    { id: "b2", type: "paragraph", text: "定格の電流は 3 A、起動のときは最大で 8 A を見込みます。" },
    { id: "b3", type: "paragraph", text: "配線の太さは、長さ 1 m で電圧の落ちが 0.2 V 以下になるように決めます。" },
    { id: "t1", type: "table", rows: [[{ text: "条件" }, { text: "電圧" }], [{ text: "A" }, { text: "12" }]] },
  ] },
  { id: "P2", title: "部品", blocks: [{ id: "c1", type: "paragraph", text: "FET の候補を3つに絞る。" }] },
], fonts: [], attachments: [] });

async function openDoc(fresh, literal, name = "comments.html") {
  const html = typeof literal === "string" ? literal : await fresh.evaluate((value) => window.SingleHtmlFormat.buildPortableHtml(value), literal);
  await fresh.setInputFiles("#open-input", { name, mimeType: "text/html", buffer: Buffer.from(html, "utf8") });
  await fresh.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "設計メモ" && document.querySelector('.block-content[data-id="b2"]'));
  await fresh.waitForTimeout(150);
}

async function selectText(fresh, blockId, start, end) {
  await fresh.evaluate(([id, a, b]) => {
    const content = document.querySelector('.block-content[data-id="' + id + '"]');
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    let total = 0;
    const range = document.createRange();
    let startSet = false;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.nodeValue.length;
      if (!startSet && a <= total + length) {
        range.setStart(node, a - total);
        startSet = true;
      }
      if (b <= total + length) {
        range.setEnd(node, b - total);
        break;
      }
      total += length;
    }
    content.focus();
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, [blockId, start, end]);
}

const state = (fresh) => fresh.evaluate(() => {
  const copy = window.__docEditorPages.documentCopy();
  return {
    comments: copy.comments || [],
    html: Object.fromEntries(copy.pages.flatMap((page) => page.blocks).map((block) => [block.id, block.html || ""])),
    pane: Boolean(document.querySelector("#comment-pane") && !document.querySelector("#comment-pane").hidden),
    toggle: document.querySelector("#comment-toggle")?.hidden ? "" : document.querySelector("#comment-toggle")?.textContent || "",
    bubbles: [...document.querySelectorAll(".comment-bubble")].map((bubble) => ({ block: bubble.dataset.block, text: bubble.textContent.trim() })),
    popover: Boolean(document.querySelector(".comment-popover") && !document.querySelector(".comment-popover").hidden),
  };
});

export default async function commentsSuite({ context }) {
  const result = {};
  const withPage = freshPageRunner(context);
  const errors = [];

  await withPage(async (fresh) => {
    fresh.on("pageerror", (error) => errors.push(error.message));
    await fresh.evaluate(() => {
      localStorage.removeItem("monolio-comment-name");
      localStorage.removeItem("monolio-comments-folded");
    });
    await fresh.setViewportSize({ width: 1280, height: 800 });
    await openDoc(fresh, DOC());

    // 文字を選んでボタンを押すと、右の一覧に書きかけの欄が出る。初回は名前も聞く。
    await selectText(fresh, "b2", 14, 22);
    await fresh.click("#format-comment");
    result.commentDraftOpensWithNameField = await fresh.waitForFunction(() => document.querySelector("#comment-pane .cm-thread.is-draft .cm-name-input")
      && !document.querySelector("#comment-pane").hidden, null, { timeout: 3000 }).then(() => true).catch(() => false);
    await fresh.fill("#comment-pane .cm-name-input", "杉野");
    await fresh.fill("#comment-pane .cm-thread.is-draft .cm-input", "8 A は実測ですか?");
    await fresh.press("#comment-pane .cm-thread.is-draft .cm-input", "Enter");
    await fresh.waitForTimeout(200);
    let now = await state(fresh);
    const first = now.comments[0];
    result.commentTextAddsMarkAndThread = now.comments.length === 1 && first.messages.length === 1
      && first.messages[0].text === "8 A は実測ですか?" && first.messages[0].author.name === "杉野"
      && now.html.b2.includes('class="comment-mark" data-comment="' + first.id + '">ときは最大で 8</span>');
    result.commentToggleShowsCount = now.toggle.includes("コメント 1");
    result.commentNameRemembered = await fresh.evaluate(() => localStorage.getItem("monolio-comment-name")) === "杉野";

    // 保存の形: 文字の区切りに comments、最上位に comments。版は 2.5。
    const manifest = await fresh.evaluate(() => window.__docEditorPages.manifestCopy());
    const runs = manifest.pages[0].blocks.find((block) => block.id === "b2").text;
    result.commentSavedAsRunsAndList = FORMAT_VERSION === "2.8" && manifest.formatVersion === "2.8"
      && Array.isArray(runs) && runs.some((run) => run.text === "ときは最大で 8" && run.comments?.[0] === first.id)
      && manifest.comments?.[0]?.id === first.id && manifest.comments[0].messages[0].text === "8 A は実測ですか?";

    // 返信は Enter、Shift+Enter は改行。
    const reply = "#comment-pane .cm-thread[data-thread='" + first.id + "'] .cm-input";
    await fresh.click(reply);
    await fresh.keyboard.type("データシートの値です");
    await fresh.keyboard.press("Shift+Enter");
    await fresh.keyboard.type("実測は来週");
    await fresh.keyboard.press("Enter");
    await fresh.waitForTimeout(200);
    now = await state(fresh);
    result.commentReplyAppends = now.comments[0].messages.length === 2 && now.comments[0].messages[1].text === "データシートの値です\n実測は来週";

    // ブロック全体へのコメント(文字を選ばずに Ctrl+Shift+M)。本文の html は変えない。
    await selectText(fresh, "b3", 3, 3);
    await fresh.keyboard.press("Control+Shift+M");
    await fresh.waitForSelector("#comment-pane .cm-thread.is-draft .cm-input");
    await fresh.keyboard.type("コネクタの抵抗も入れる");
    await fresh.keyboard.press("Enter");
    await fresh.waitForTimeout(200);
    now = await state(fresh);
    const blockThread = now.comments.find((thread) => thread.block === "b3");
    result.commentBlockHasNoMark = Boolean(blockThread) && !now.html.b3.includes("comment-mark") && blockThread.messages[0].text === "コネクタの抵抗も入れる";

    // 畳むと一覧が消え、行の右に 💬 件数だけ。押すとその行のコメントの小さな窓が開く。畳んだことは覚える。
    await fresh.click("#comment-pane .cm-fold");
    await fresh.waitForTimeout(200);
    now = await state(fresh);
    result.commentFoldShowsBubbles = !now.pane && now.bubbles.length === 2
      && now.bubbles.some((bubble) => bubble.block === "b2" && bubble.text.endsWith("1")) && now.bubbles.some((bubble) => bubble.block === "b3");
    result.commentFoldRemembered = await fresh.evaluate(() => localStorage.getItem("monolio-comments-folded")) === "1";
    // 💬 は本文の文字に重ならない(本文の右に置き場を空ける)。
    result.commentBubbleOutsideText = await fresh.evaluate(() => {
      const bubble = document.querySelector('.comment-bubble[data-block="b2"]').getBoundingClientRect();
      const text = document.querySelector('.block-content[data-id="b2"]').getBoundingClientRect();
      const hit = document.elementFromPoint(bubble.left + bubble.width / 2, bubble.top + bubble.height / 2);
      return bubble.left >= text.right && hit?.closest?.(".comment-bubble") !== null;
    });
    await fresh.click('.comment-bubble[data-block="b2"]');
    await fresh.waitForTimeout(150);
    result.commentBubbleOpensPopover = await fresh.evaluate((id) => {
      const pop = document.querySelector(".comment-popover");
      return Boolean(pop && !pop.hidden && pop.querySelector('.cm-thread[data-thread="' + id + '"]') && pop.querySelectorAll(".cm-msg").length === 2);
    }, first.id);
    // 小さな窓からも返信できる(描き直しても欄は消えない)。
    await fresh.fill(".comment-popover .cm-input", "了解");
    await fresh.press(".comment-popover .cm-input", "Enter");
    await fresh.waitForTimeout(200);
    now = await state(fresh);
    result.commentPopoverReply = now.comments[0].messages.length === 3 && now.popover;
    // 本文の印を押しても開く。
    await fresh.keyboard.press("Escape");
    await fresh.waitForTimeout(100);
    result.commentEscapeClosesPopover = !(await state(fresh)).popover;
    await fresh.click('.block-content[data-id="b2"] .comment-mark');
    await fresh.waitForTimeout(150);
    result.commentMarkClickOpensPopover = (await state(fresh)).popover;

    // 一覧に戻す(上の帯のボタン)。
    await fresh.click("#comment-toggle");
    await fresh.waitForTimeout(150);
    now = await state(fresh);
    result.commentToggleReopensPane = now.pane && !now.bubbles.length && !now.popover;

    // 解決すると一覧の「未解決」から外れ、本文の印の色が消える。Undo で戻る。開き直せる。
    await fresh.click("#comment-pane .cm-thread[data-thread='" + first.id + "'] .cm-resolve");
    await fresh.waitForTimeout(150);
    now = await state(fresh);
    // 印の色はハイライト(本文の要素は飾らない)。印の範囲がハイライトに入っているかで見る。
    const markLook = () => fresh.evaluate(() => {
      const mark = document.querySelector('.block-content[data-id="b2"] .comment-mark');
      const ranges = [...(CSS.highlights.get('monolio-comment') || []), ...(CSS.highlights.get('monolio-comment-active') || [])];
      return ranges.some((range) => range.startContainer === mark) ? 'solid' : 'none';
    });
    result.commentResolveHidesMark = now.comments[0].resolved === true && now.comments[0].resolvedBy?.name === "杉野"
      && !(await fresh.$("#comment-pane .cm-thread[data-thread='" + first.id + "']")) && (await markLook()) === "none"
      && now.toggle.includes("コメント 1");
    await fresh.click("#comment-pane .cm-tab[data-tab='resolved']");
    await fresh.waitForTimeout(100);
    await fresh.click("#comment-pane .cm-thread[data-thread='" + first.id + "'] .cm-resolve");
    await fresh.waitForTimeout(150);
    now = await state(fresh);
    result.commentReopen = !now.comments[0].resolved && (await markLook()) === "solid";

    // 編集。
    await fresh.click("#comment-pane .cm-tab[data-tab='open']");
    await fresh.waitForTimeout(100);
    const firstMessage = now.comments[0].messages[0].id;
    await fresh.click("#comment-pane .cm-msg[data-message='" + firstMessage + "'] .cm-more");
    await fresh.click("#comment-pane .cm-msg[data-message='" + firstMessage + "'] .cm-menu button:first-child");
    await fresh.fill("#comment-pane .cm-msg[data-message='" + firstMessage + "'] .cm-input", "8 A は測った値ですか?");
    await fresh.press("#comment-pane .cm-msg[data-message='" + firstMessage + "'] .cm-input", "Enter");
    await fresh.waitForTimeout(150);
    now = await state(fresh);
    result.commentEdit = now.comments[0].messages[0].text === "8 A は測った値ですか?" && Boolean(now.comments[0].messages[0].editedAt);

    // 最初の書き込みを消すと、話ごと消え、本文の印も外れる。Undo で印もコメントも戻る。
    await fresh.click("#comment-pane .cm-msg[data-message='" + firstMessage + "'] .cm-more");
    await fresh.click("#comment-pane .cm-msg[data-message='" + firstMessage + "'] .cm-menu .is-danger");
    await fresh.waitForTimeout(150);
    now = await state(fresh);
    result.commentDeleteRemovesMark = !now.comments.some((thread) => thread.id === first.id) && !now.html.b2.includes("comment-mark");
    await fresh.locator('.block-content[data-id="b1"]').click();
    await fresh.keyboard.press("Control+z");
    await fresh.waitForTimeout(200);
    now = await state(fresh);
    result.commentDeleteUndo = now.comments.some((thread) => thread.id === first.id) && now.html.b2.includes('data-comment="' + first.id + '"');

    // 保存して開き直しても、印もコメントも残る(画面の上の状態と、保存してから開き直した状態の両方で見る)。
    const savedHtml = await fresh.evaluate(() => window.SingleHtmlFormat.buildPortableHtml(window.__docEditorPages.documentCopy()));
    const savedManifest = manifestOfHtml(savedHtml);
    await openDoc(fresh, savedHtml, "reopen.html");
    now = await state(fresh);
    result.commentRoundTrip = savedManifest.formatVersion === "2.8" && now.comments.length === 2
      && now.html.b2.includes('data-comment="' + first.id + '"') && now.comments.find((thread) => thread.id === first.id)?.messages.length === 3;

    // ほかのページのコメントは「ほかのページ」に出て、押すとそのページへ移る。
    await fresh.locator("#page-tree .doc-page-tree-item", { hasText: "部品" }).first().click();
    await fresh.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "部品", null, { timeout: 3000 }).catch(() => {});
    const onP2 = await fresh.evaluate(() => document.querySelector("#doc-title")?.textContent === "部品");
    if (onP2) {
      await fresh.waitForTimeout(150);
      const elsewhere = await fresh.$$eval("#comment-pane .cm-elsewhere", (items) => items.length);
      await fresh.click("#comment-pane .cm-elsewhere >> nth=0");
      await fresh.waitForTimeout(250);
      result.commentOtherPageListed = elsewhere === 2 && (await fresh.evaluate(() => document.querySelector("#doc-title")?.textContent)) === "設計メモ";
    } else result.commentOtherPageListed = false;

    // 書式を消しても、コメントの印は残る(書式ではない)。
    await selectText(fresh, "b2", 0, 30);
    await fresh.click("#format-reset");
    await fresh.waitForTimeout(150);
    now = await state(fresh);
    result.commentSurvivesClearFormatting = now.html.b2.includes('data-comment="' + first.id + '"');

    // ほかの右の窓を開くと一覧は隠れ、💬 で見せる。帯のボタンでまた一覧に戻る。
    await openMenu(fresh, "file");
    await fresh.locator("#menu-check-document").click();
    await fresh.waitForTimeout(300);
    const checkOpen = await fresh.evaluate(() => Boolean(document.querySelector("#check-pane") && !document.querySelector("#check-pane").hidden));
    now = await state(fresh);
    result.commentPaneYieldsToOtherPanes = checkOpen && !now.pane && now.bubbles.length > 0;

    // 狭い画面(800px)では、一覧は本文の下に出る(提案と同じ)。
    await fresh.click("#comment-toggle");
    await fresh.setViewportSize({ width: 800, height: 800 });
    await fresh.waitForTimeout(200);
    result.commentPaneBelowWhenNarrow = await fresh.evaluate(() => {
      const pane = document.querySelector("#comment-pane");
      const rect = pane.getBoundingClientRect();
      return !pane.hidden && document.documentElement.classList.contains("side-pane-below") && rect.left <= 1 && rect.bottom >= innerHeight - 1;
    });
    await fresh.setViewportSize({ width: 1280, height: 800 });

    // 表のセルの文字を選んで付けると、表のブロック全体へのコメントになる(セルは印を持てない)。表の中身は変えない。
    const cellBefore = await fresh.evaluate(() => JSON.stringify(window.__docEditorPages.documentCopy().pages[0].blocks.find((block) => block.id === "t1").rows));
    await fresh.evaluate(() => {
      const td = document.querySelector('.block[data-id="t1"] .editor-table [data-row="0"][data-cell="1"]');
      td.focus();
      const range = document.createRange();
      range.selectNodeContents(td);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    });
    await fresh.keyboard.press("Control+Shift+M");
    await fresh.waitForSelector("#comment-pane .cm-thread.is-draft .cm-input", { timeout: 3000 }).catch(() => {});
    await fresh.keyboard.type("電圧の単位は?");
    await fresh.keyboard.press("Enter");
    await fresh.waitForTimeout(200);
    now = await state(fresh);
    const cellAfter = await fresh.evaluate(() => JSON.stringify(window.__docEditorPages.documentCopy().pages[0].blocks.find((block) => block.id === "t1").rows));
    result.commentTableCellBecomesBlockComment = now.comments.some((thread) => thread.block === "t1" && thread.messages[0].text === "電圧の単位は?")
      && cellAfter === cellBefore && !(await fresh.$('.block[data-id="t1"] .comment-mark'))
      && (await fresh.evaluate(() => [...document.querySelectorAll("#comment-pane .cm-quote.is-block")].some((node) => node.textContent === "ブロック: 表")));

    // 貼り付けには持っていかない(ブロックのコピーと貼り付け)。
    const pasted = await fresh.evaluate((id) => {
      const payload = { blocks: [{ id: "x1", type: "paragraph", text: "貼る 8 A", html: '貼る <span class="comment-mark" data-comment="' + id + '">8 A</span>' }], attachments: [], pageTitles: {}, documentId: "" };
      return window.SingleHtmlFormat.withoutCommentMarks(payload.blocks[0].html);
    }, first.id);
    result.commentPasteDropsMarks = pasted === "貼る 8 A";
    await fresh.evaluate(() => {
      localStorage.removeItem("monolio-comment-name");
      localStorage.removeItem("monolio-comments-folded");
    });
  });

  // 提案とコメントの両方がある文書を開くと、提案の一覧が出て、コメントは 💬 で見せる(コメントの一覧が提案の一覧を閉じない)。
  await withPage(async (fresh) => {
    await fresh.evaluate(() => localStorage.removeItem("monolio-comments-folded"));
    const literal = DOC();
    literal.suggestions = [{ author: { name: "Claude", kind: "ai" }, title: "直す", changes: [{ op: "setText", block: "b3", text: "配線は太くする。" }] }];
    literal.comments = [{ id: "k1", block: "b2", messages: [{ id: "m1", author: { name: "A", kind: "human" }, text: "確認" }] }];
    await openDoc(fresh, literal, "both.html");
    await fresh.waitForTimeout(200);
    const both = await fresh.evaluate(() => ({
      suggest: Boolean(document.querySelector("#suggest-pane") && !document.querySelector("#suggest-pane").hidden),
      comment: Boolean(document.querySelector("#comment-pane") && !document.querySelector("#comment-pane").hidden),
      bubbles: document.querySelectorAll(".comment-bubble").length,
    }));
    await fresh.click("#comment-toggle");
    await fresh.waitForTimeout(150);
    const after = await fresh.evaluate(() => ({
      suggest: Boolean(document.querySelector("#suggest-pane") && !document.querySelector("#suggest-pane").hidden),
      comment: Boolean(document.querySelector("#comment-pane") && !document.querySelector("#comment-pane").hidden),
    }));
    // 名前を覚えていないときも、返信の欄には書き始めるまで名前の欄を出さない(話ごとに並ぶと煩い)。
    result.commentReplyHidesNameUntilFocus = await fresh.evaluate(() => {
      const input = document.querySelector("#comment-pane .cm-thread .cm-name-input");
      if (!input?.hidden) return false;
      input.closest(".cm-composer").querySelector(".cm-input").focus();
      return !input.hidden;
    });
    result.commentPaneLeavesSuggestionsOpen = both.suggest && !both.comment && both.bubbles === 1 && after.comment && !after.suggest;
  });

  // 開くときの直し: 形の悪いコメント・id の重なり・空の書き込みは落とし、印の id に使えない値は外す。
  await withPage(async (fresh) => {
    const normalized = await fresh.evaluate(() => {
      const fmt = window.SingleHtmlFormat;
      const list = fmt.normalizeComments([
        { id: "t1", messages: [{ text: "ok", author: { name: "A", kind: "ai" } }] },
        { id: "t1", messages: [{ text: "dup" }] },
        { id: "bad id", messages: [{ text: "x" }] },
        { id: "t2", messages: [{ text: "   " }] },
        { id: "t3", block: "b9", resolved: true, messages: [{ text: "r", author: { name: "", kind: "robot" } }] },
        "junk",
      ]);
      const html = fmt.sanitizeInlineHtml('<span class="comment-mark" data-comment="t1 bad&quot;id t1 t0">x</span>');
      const runs = fmt.manifestOf({ pages: [{ id: "P", title: "T", blocks: [{ id: "a", type: "paragraph", text: "xy", html: '<span class="comment-mark" data-comment="t1">x</span><span class="comment-mark" data-comment="t1">y</span>' }] }], fonts: [], attachments: [] }).pages[0].blocks[0].text;
      return { list, html, runs };
    });
    result.commentNormalizeDropsBadThreads = normalized.list.length === 2 && normalized.list[0].id === "t1" && normalized.list[0].messages[0].author.kind === "ai"
      && normalized.list[1].id === "t3" && normalized.list[1].block === "b9" && normalized.list[1].resolved === true
      && normalized.list[1].messages[0].author.name === "名前なし" && normalized.list[1].messages[0].author.kind === "human";
    result.commentMarkSanitized = normalized.html === '<span class="comment-mark" data-comment="t0 t1">x</span>';
    result.commentRunsMerge = JSON.stringify(normalized.runs) === JSON.stringify([{ text: "xy", comments: ["t1"] }]);
  });

  // 開いているファイルに AI がコメント・返信を書き足したら、窓に戻ったときに取り込む(提案の取り込みと同じ入口)。
  const watch = await context.newPage();
  watch.on("dialog", (dialog) => dialog.accept());
  watch.on("pageerror", (error) => errors.push(error.message));
  await watch.addInitScript(() => {
    window.__file = { name: "watch.html", text: "", lastModified: 1 };
    const handle = {
      kind: "file",
      name: "watch.html",
      getFile: async () => new File([window.__file.text], window.__file.name, { type: "text/html", lastModified: window.__file.lastModified }),
      createWritable: async () => {
        let out = "";
        return {
          write: async (chunk) => { out += typeof chunk === "string" ? chunk : await new Blob([chunk]).text(); },
          close: async () => {
            window.__file.text = out;
            window.__file.lastModified += 1;
          },
        };
      },
    };
    window.showOpenFilePicker = async () => [handle];
  });
  try {
    await watch.goto("http://127.0.0.1:" + PORT + "/");
    await watch.waitForSelector("#blocks .block-content");
    const literal = DOC();
    literal.comments = [{ id: "k1", block: "b2", messages: [{ id: "m1", author: { name: "杉野", kind: "human" }, createdAt: "2026-12-10T01:00:00.000Z", text: "ここを確かめたい" }] }];
    await watch.evaluate((value) => { window.__file.text = window.SingleHtmlFormat.buildPortableHtml(value); }, literal);
    await watch.locator("#menu-file-button").click();
    await watch.locator("#menu-open-document").click();
    await watch.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "設計メモ", null, { timeout: 5000 }).catch(() => {});
    await watch.waitForTimeout(300);
    const text = await watch.evaluate(() => window.__file.text);
    const next = editManifestInHtml(text, (manifest) => {
      manifest.comments[0].messages.push({ id: "m2", author: { name: "Claude", kind: "ai" }, createdAt: "2026-12-10T02:00:00.000Z", text: "データシートでは 8 A です" });
      manifest.comments.push({ id: "k2", block: "b3", messages: [{ author: { name: "Claude", kind: "ai" }, text: "抵抗の値も書くとよいです" }] });
    });
    await watch.evaluate((value) => {
      window.__file.text = value;
      window.__file.lastModified += 1000;
    }, next);
    await watch.evaluate(() => window.dispatchEvent(new Event("focus")));
    await watch.waitForTimeout(500);
    const got = await state(watch);
    result.commentExternalImported = got.comments.length === 2 && got.comments[0].messages.map((message) => message.id).join(",") === "m1,m2"
      && got.comments[1].block === "b3" && got.comments[1].messages[0].author.kind === "ai"
      && (await watch.evaluate(() => document.querySelectorAll("#comment-pane .cm-thread").length)) === 2;
    // もう一度書き換わっても、id を書かずに足された書き込みを二重に取り込まない。
    const again = editManifestInHtml(await watch.evaluate(() => window.__file.text), (manifest) => {
      manifest.comments[0].messages.push({ author: { name: "Claude", kind: "ai" }, text: "追記です" });
    });
    await watch.evaluate((value) => {
      window.__file.text = value;
      window.__file.lastModified += 1000;
    }, again);
    await watch.evaluate(() => window.dispatchEvent(new Event("focus")));
    await watch.waitForTimeout(500);
    const twice = await state(watch);
    result.commentExternalNoDuplicates = twice.comments.length === 2 && twice.comments[0].messages.length === 3
      && twice.comments[1].messages.length === 1;
  } finally {
    await watch.close();
  }

  result.commentNoPageErrors = errors.length === 0;
  if (errors.length) result.commentPageErrors = errors.slice(0, 3).join(" | ");
  return result;
}
