// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// コメント(Issue #185。保存形式 2.5)。ユーザー指示「Notion のコメントのような感じ」「コメントは幅を取るので、文章を読みたいだけのときに畳んで小さくできるようにしたい」(2026-12-10)。
// 文字に付けたコメントの居場所は本文の印(span.comment-mark の data-comment)が持ち、doc.comments は話の中身だけを持つ(document-format.js の normalizeComments)。
// 書いた人の名前は文書ではなくこの画面の好みなので localStorage に覚える(コメントそのものには名前が入って保存される。ユーザー確認 2026-12-10)。
window.DocumentComments = (() => {
  const fmt = window.SingleHtmlFormat;
  const NAME_KEY = "monolio-comment-name";
  const FOLDED_KEY = "monolio-comments-folded";
  const AVATAR_COLORS = ["#2563eb", "#7c3aed", "#059669", "#d97706", "#db2777", "#0891b2", "#4b5563"];

  function readPref(key) {
    try { return localStorage.getItem(key) || ""; } catch { return ""; }
  }
  function writePref(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch { /* 覚えられない環境では、その場かぎり */ }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function avatarColor(name) {
    let hash = 0;
    for (const ch of String(name)) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  function timeLabel(iso) {
    const date = new Date(iso);
    if (!iso || Number.isNaN(date.getTime())) return "";
    const pad = (value) => String(value).padStart(2, "0");
    const head = date.getFullYear() === new Date().getFullYear() ? "" : date.getFullYear() + "/";
    return head + (date.getMonth() + 1) + "/" + date.getDate() + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function short(value, max) {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    return text.length > max ? text.slice(0, max) + "…" : text;
  }

  const MARK_IDS_PATTERN = /data-comment="([^"]*)"/g;
  function commentIdsInHtml(html) {
    const ids = [];
    if (typeof html !== "string" || !html.includes("data-comment")) return ids;
    MARK_IDS_PATTERN.lastIndex = 0;
    let match;
    while ((match = MARK_IDS_PATTERN.exec(html))) match[1].split(/\s+/).forEach((id) => { if (id && !ids.includes(id)) ids.push(id); });
    return ids;
  }

  function create(deps) {
    const {
      getDoc, currentPage, flatBlocksOf, blocksEl, docEl, menubarEl,
      saveHistory, commit, goToBlock, setStatus, pageIsLocked, editableOf, syncEditableBlock,
      textOffsetIn, pointFromTextOffset, keepBelowToolbar, syncSidePaneLayout, closeOtherPanes, newId,
      skipSelector, canMarkText, otherPaneOpen,
    } = deps;

    let paneEl = null;
    let toggleEl = null;
    let railEl = null;
    // 💬 と小さな窓の置き場。本文の欄(.doc)の先頭に高さ0で置き、行の位置はこの箱から測る(.doc の位置の決まりを変えないため)。
    let layerEl = null;
    let popoverEl = null;

    let folded = readPref(FOLDED_KEY) === "1";
    let tab = "open";
    let activeId = "";
    // 書きかけの新しいコメント(まだ文書に入れていない)。{ kind: "text" | "block", blockId, start, end, quote }
    let draft = null;
    let popoverFor = null;
    let railObserver = null;
    // ほかの右の窓(提案・文書チェック・ガイド)を開いている間は、一覧を出さずに 💬 で見せる(畳む設定は変えない)。
    let suppressed = false;
    // 書きかけの返信・新しいコメントの文字。描き直しで欄を作り直しても消さない(打っている途中の描き直しで消えた)。
    const composerValues = new Map();
    let pendingFocus = null;
    const paneMode = () => !folded && !suppressed;

    const threads = () => (Array.isArray(getDoc().comments) ? getDoc().comments : []);
    const myName = () => readPref(NAME_KEY);

    // ---- 居場所 ----
    // id → { page, block }。文字の印は本文の html から、ブロック全体のコメントは thread.block から引く。
    function placeIndex() {
      const index = new Map();
      getDoc().pages.forEach((page) => flatBlocksOf(page).forEach((block, order) => {
        commentIdsInHtml(block?.html).forEach((id) => { if (!index.has(id)) index.set(id, { page, block, order }); });
      }));
      const blockPlaces = new Map();
      getDoc().pages.forEach((page) => flatBlocksOf(page).forEach((block, order) => blockPlaces.set(block?.id, { page, block, order })));
      threads().forEach((thread) => {
        if (thread.block && !index.has(thread.id) && blockPlaces.has(thread.block)) index.set(thread.id, blockPlaces.get(thread.block));
      });
      return index;
    }

    // 文字の無いブロック(題名の無い表・図・区切り線など)でも、どのブロックかが分かる名前にする(空の「ブロック:」になった)。
    const BLOCK_KIND_NAMES = { table: "表", chart: "グラフ", mermaid: "図", diagram: "作図", math: "数式", code: "コード", attachment: "添付", divider: "区切り線", pagebreak: "改ページ", toc: "目次", page: "ページ" };
    function blockLabel(block, fallback = "") {
      if (!block) return short(fallback, 40);
      const own = short(block.caption || (block.type === "code" || block.type === "chart" || block.type === "diagram" || block.type === "mermaid" ? "" : block.text) || "", 40);
      return own || BLOCK_KIND_NAMES[block.type] || short(fallback, 40) || "ブロック";
    }
    function quoteOf(thread, place) {
      if (thread.block) return blockLabel(place?.block, thread.quote || "");
      if (place?.block?.html) {
        const holder = document.createElement("div");
        holder.innerHTML = place.block.html;
        const text = [...holder.querySelectorAll(".comment-mark")]
          .filter((mark) => fmt.commentIdsOf(mark).includes(thread.id))
          .map((mark) => mark.textContent).join("");
        if (text) return short(text, 60);
      }
      return short(thread.quote || "", 60);
    }

    // ---- 新しいコメント ----
    function selectionTarget() {
      const selection = getSelection();
      if (!selection?.rangeCount) return null;
      const range = selection.getRangeAt(0);
      const startEl = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
      const editable = startEl?.closest?.(".block-content");
      if (!editable || !blocksEl.contains(editable)) return null;
      const blockId = editable.dataset.id;
      if (!blockId) return null;
      if (range.collapsed || !editable.contains(range.endContainer)) return { kind: "block", blockId, multi: !range.collapsed };
      // 表のセル・コード・数式・図のコードの文字には印を持てない(書式の html を持たない)ので、ブロック全体に付ける。
      if (!canMarkText(blockId)) return { kind: "block", blockId };
      const start = textOffsetIn(editable, range.startContainer, range.startOffset);
      const end = textOffsetIn(editable, range.endContainer, range.endOffset);
      if (start === null || end === null || start === end) return { kind: "block", blockId };
      return { kind: "text", blockId, start: Math.min(start, end), end: Math.max(start, end), quote: short(range.toString(), 300) };
    }

    // 文字を選んでいれば、その文字に。選んでいなければ、カーソルのあるブロックに付ける(Notion と同じ)。
    function startFromSelection(fallbackBlockId = "") {
      const target = selectionTarget() || (fallbackBlockId ? { kind: "block", blockId: fallbackBlockId } : null);
      if (!target) {
        setStatus("コメントを付ける文字を選ぶか、ブロックにカーソルを置いてください", "warn");
        return false;
      }
      if (target.multi) {
        setStatus("2つ以上のブロックにまたがる文字には付けられません。1つのブロックの中で選ぶか、ブロックのメニューから付けてください", "warn");
        return false;
      }
      if (target.kind === "text" && pageIsLocked()) {
        setStatus("ロックしたページでは、文字にコメントを付けられません。ブロックのメニューからブロックに付けてください", "warn");
        return false;
      }
      draft = target;
      activeId = "";
      if (!paneMode()) openPopover({ draft: true, blockId: target.blockId });
      else {
        tab = "open";
        renderPane();
      }
      return true;
    }

    function startForBlock(blockId) {
      draft = { kind: "block", blockId };
      activeId = "";
      if (!paneMode()) openPopover({ draft: true, blockId });
      else {
        tab = "open";
        renderPane();
      }
    }

    function wrapTextRange(editable, start, end, threadId) {
      const from = pointFromTextOffset(editable, start);
      const to = pointFromTextOffset(editable, end);
      if (!from || !to) return false;
      const range = document.createRange();
      try {
        range.setStart(from.node, from.offset);
        range.setEnd(to.node, to.offset);
      } catch {
        return false;
      }
      const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
      const pieces = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!range.intersectsNode(node) || !node.nodeValue) continue;
        // 参照・日付の印、畳んだコード・数式の中は文字を分けない(分けると印が壊れる)。
        if (node.parentElement?.closest?.(skipSelector)) continue;
        const a = node === range.startContainer ? range.startOffset : 0;
        const b = node === range.endContainer ? range.endOffset : node.nodeValue.length;
        if (b > a) pieces.push({ node, a, b });
      }
      if (!pieces.length) return false;
      pieces.forEach(({ node, a, b }) => {
        let target = node;
        if (b < target.nodeValue.length) target.splitText(b);
        if (a > 0) target = target.splitText(a);
        const mark = el("span", fmt.COMMENT_MARK_CLASS);
        mark.setAttribute("data-comment", threadId);
        target.replaceWith(mark);
        mark.append(target);
      });
      return true;
    }

    function newMessage(text) {
      return { id: newId(), author: { name: myName() || "名前なし", kind: "human" }, createdAt: new Date().toISOString(), text };
    }

    function submitDraft(text, name) {
      if (!draft) return false;
      const body = String(text || "").trim();
      if (!body) return false;
      if (name !== undefined) writePref(NAME_KEY, String(name).trim().slice(0, 80));
      const doc = getDoc();
      const threadId = newId();
      saveHistory();
      if (draft.kind === "text") {
        const editable = editableOf(draft.blockId);
        if (!editable || !wrapTextRange(editable, draft.start, draft.end, threadId)) {
          setStatus("選んだ文字が見つからなくなりました。もう一度選んでください", "warn");
          draft = null;
          renderAll();
          return false;
        }
        syncEditableBlock(draft.blockId, editable);
      }
      const thread = { id: threadId, messages: [newMessage(body)] };
      if (draft.kind === "block") thread.block = draft.blockId;
      if (draft.quote) thread.quote = draft.quote;
      if (!Array.isArray(doc.comments)) doc.comments = [];
      doc.comments.push(thread);
      draft = null;
      activeId = threadId;
      closePopover();
      commit();
      return true;
    }

    function cancelDraft() {
      if (!draft) return;
      draft = null;
      closePopover();
      renderAll();
    }

    // ---- 返信・解決・編集・削除(どれも Undo の1手) ----
    function findThread(id) {
      return threads().find((thread) => thread.id === id) || null;
    }
    function reply(threadId, text) {
      const thread = findThread(threadId);
      const body = String(text || "").trim();
      if (!thread || !body) return false;
      saveHistory();
      thread.messages.push(newMessage(body));
      activeId = threadId;
      commit();
      return true;
    }
    function setResolved(threadId, resolved) {
      const thread = findThread(threadId);
      if (!thread) return;
      saveHistory();
      if (resolved) {
        thread.resolved = true;
        thread.resolvedAt = new Date().toISOString();
        thread.resolvedBy = { name: myName() || "名前なし", kind: "human" };
        if (activeId === threadId) activeId = "";
      } else {
        delete thread.resolved;
        delete thread.resolvedAt;
        delete thread.resolvedBy;
        activeId = threadId;
      }
      if (popoverFor && !resolved) closePopover();
      commit();
      setStatus(resolved ? "コメントを解決済みにしました(Ctrl+Z で戻せます)" : "コメントを開き直しました");
    }
    function editMessage(threadId, messageId, text) {
      const message = findThread(threadId)?.messages.find((item) => item.id === messageId);
      const body = String(text || "").trim();
      if (!message || !body || body === message.text) return false;
      saveHistory();
      message.text = body;
      message.editedAt = new Date().toISOString();
      commit();
      return true;
    }
    // 最初の書き込みを消すと話ごと消す(Notion と同じ)。話を消したら、本文の印も外す。
    function deleteMessage(threadId, messageId) {
      const doc = getDoc();
      const thread = findThread(threadId);
      if (!thread) return;
      saveHistory();
      if (thread.messages[0]?.id === messageId) {
        doc.comments = threads().filter((item) => item !== thread);
        removeMarks(new Set([threadId]));
        if (activeId === threadId) activeId = "";
        closePopover();
      } else thread.messages = thread.messages.filter((item) => item.id !== messageId);
      commit();
      setStatus("コメントを削除しました(Ctrl+Z で戻せます)");
    }
    function removeMarks(ids) {
      getDoc().pages.forEach((page) => flatBlocksOf(page).forEach((block) => {
        if (!commentIdsInHtml(block?.html).some((id) => ids.has(id))) return;
        block.html = fmt.withoutCommentMarks(block.html, (id) => !ids.has(id));
        if (block.html === fmt.escapeHtml(block.text || "")) block.html = "";
      }));
    }

    // ---- 画面 ----
    function ensureUi() {
      if (paneEl) return;
      paneEl = el("aside", "suggest-pane comment-pane");
      paneEl.id = "comment-pane";
      paneEl.setAttribute("role", "complementary");
      paneEl.setAttribute("aria-label", "コメント");
      paneEl.hidden = true;
      document.body.append(paneEl);
      keepBelowToolbar(paneEl);
      toggleEl = el("button", "comment-toggle");
      toggleEl.type = "button";
      toggleEl.id = "comment-toggle";
      toggleEl.hidden = true;
      toggleEl.addEventListener("click", () => {
        if (paneShouldOpen()) setFolded(true);
        else {
          suppressed = false;
          setFolded(false);
        }
      });
      menubarEl?.append(toggleEl);
      layerEl = el("div", "comment-layer");
      docEl.prepend(layerEl);
      railEl = el("div", "comment-rail");
      railEl.setAttribute("aria-label", "コメントのある行");
      layerEl.append(railEl);
      if (typeof ResizeObserver === "function") {
        railObserver = new ResizeObserver(() => renderRail());
        railObserver.observe(blocksEl);
      }
      document.addEventListener("pointerdown", (event) => {
        if (!popoverEl || popoverEl.hidden) return;
        if (popoverEl.contains(event.target) || event.target.closest?.(".comment-bubble, .comment-mark, #format-comment, #block-menu")) return;
        if (draft) cancelDraft();
        else closePopover();
      }, true);
    }

    function setFolded(value) {
      folded = Boolean(value);
      writePref(FOLDED_KEY, folded ? "1" : "");
      if (!folded) {
        closePopover();
        closeOtherPanes();
      }
      renderAll();
    }

    function pageThreads(index, resolved) {
      const page = currentPage();
      return threads()
        .filter((thread) => Boolean(thread.resolved) === resolved && index.get(thread.id)?.page === page)
        .sort((a, b) => index.get(a.id).order - index.get(b.id).order);
    }

    function paneShouldOpen() {
      return paneMode() && (threads().length > 0 || Boolean(draft));
    }

    function renderAll() {
      ensureUi();
      const index = placeIndex();
      const unresolved = threads().filter((thread) => !thread.resolved).length;
      toggleEl.hidden = !threads().length && !draft;
      toggleEl.innerHTML = fmt.iconSvg("comment");
      toggleEl.append(document.createTextNode("コメント " + unresolved));
      toggleEl.title = folded ? "コメントの一覧を開く" : "コメントの一覧を畳む";
      toggleEl.setAttribute("aria-pressed", paneShouldOpen() ? "true" : "false");
      paintMarks();
      renderPaneWith(index);
      renderRailWith(index);
      if (popoverEl && !popoverEl.hidden) renderPopover(index);
    }

    function renderPane() {
      renderAll();
    }

    // 印の色はハイライト(CSS Custom Highlight API)で付ける。本文の行の DOM にもクラスにも触れない:
    // 本文の見た目は保存HTMLと同じ CSS で描く決まり(render-unify ③。style.css は本文の要素を飾らない)で、行を変えると部分の描き直しが行を作り直す理由にもなる。
    // 解決したコメント・消したコメントだけを指す印には色を付けない(Notion と同じ。ユーザーが見た案の「解決すると本文の印も消える」)。
    const MARK_HIGHLIGHT = "monolio-comment";
    const ACTIVE_HIGHLIGHT = "monolio-comment-active";
    function paintMarks() {
      if (typeof CSS === "undefined" || !CSS.highlights || typeof Highlight !== "function") return;
      const open = new Set(threads().filter((thread) => !thread.resolved).map((thread) => thread.id));
      const marks = new Highlight();
      const active = new Highlight();
      blocksEl.querySelectorAll(".block-content .comment-mark").forEach((mark) => {
        const ids = fmt.commentIdsOf(mark).filter((id) => open.has(id));
        if (!ids.length) return;
        const range = document.createRange();
        range.selectNodeContents(mark);
        (ids.includes(activeId) ? active : marks).add(range);
      });
      CSS.highlights.set(MARK_HIGHLIGHT, marks);
      CSS.highlights.set(ACTIVE_HIGHLIGHT, active);
    }

    function renderPaneWith(index) {
      // ほかの窓(提案など)が出ているときは、描き直しのついでに閉じない(提案のある文書を開くと、提案の一覧が消えた)。
      // ほかの窓を閉じるのは、帯のボタンで一覧を開いたときだけ(setFolded)。
      let open = paneShouldOpen();
      if (open && otherPaneOpen()) {
        suppressed = true;
        open = false;
      }
      paneEl.hidden = !open;
      syncSidePaneLayout();
      if (!open) return;
      const scroll = paneEl.scrollTop;
      const head = el("div", "cm-head");
      head.append(el("b", "", "コメント"));
      const tabs = el("div", "cm-tabs");
      tabs.setAttribute("role", "tablist");
      [["open", "未解決", false], ["resolved", "解決済み", true]].forEach(([key, label, resolved]) => {
        const button = el("button", "cm-tab" + (tab === key ? " is-on" : ""), label + " " + pageThreads(index, resolved).length);
        button.type = "button";
        button.setAttribute("role", "tab");
        button.setAttribute("aria-selected", tab === key ? "true" : "false");
        button.dataset.tab = key;
        button.addEventListener("click", () => {
          tab = key;
          renderAll();
        });
        tabs.append(button);
      });
      head.append(tabs);
      const fold = el("button", "cm-fold", "畳む");
      fold.type = "button";
      fold.title = "一覧を畳んで、本文を広く使う(コメントのある行に吹き出しと件数だけを出す)";
      fold.addEventListener("click", () => setFolded(true));
      head.append(fold);
      const parts = [head];
      if (draft) parts.push(draftCard());
      const list = pageThreads(index, tab === "resolved");
      list.forEach((thread) => parts.push(threadCard(thread, index.get(thread.id))));
      if (!list.length && !draft) parts.push(el("p", "cm-empty", tab === "resolved" ? "このページに解決済みのコメントはありません" : "このページに未解決のコメントはありません"));
      // ほかのページのコメント・元の文字が消えたコメントも、どこかから辿れるようにする(黙って見えなくしない)。
      const elsewhere = threads().filter((thread) => Boolean(thread.resolved) === (tab === "resolved") && index.get(thread.id) && index.get(thread.id).page !== currentPage());
      if (elsewhere.length) {
        parts.push(el("div", "cm-section", "ほかのページ"));
        elsewhere.forEach((thread) => {
          const place = index.get(thread.id);
          const link = el("button", "cm-elsewhere");
          link.type = "button";
          link.append(el("span", "cm-elsewhere-page", place.page.title || "Untitled"), el("span", "cm-elsewhere-text", short(thread.messages[0]?.text, 40)));
          link.addEventListener("click", () => {
            activeId = thread.id;
            goToBlock(place.block.id, place.page.id);
            renderAll();
          });
          parts.push(link);
        });
      }
      const orphans = threads().filter((thread) => Boolean(thread.resolved) === (tab === "resolved") && !index.get(thread.id));
      if (orphans.length) {
        parts.push(el("div", "cm-section", "元の文字が消えたコメント"));
        orphans.forEach((thread) => parts.push(threadCard(thread, null)));
      }
      const focusKey = paneEl.contains(document.activeElement) ? document.activeElement.dataset?.composerKey : "";
      paneEl.replaceChildren(...parts);
      paneEl.scrollTop = scroll;
      refocusComposer(paneEl, focusKey);
      takePendingFocus();
      const active = activeId && paneEl.querySelector('.cm-thread[data-thread="' + activeId + '"]');
      if (active && !paneEl.contains(document.activeElement)) active.scrollIntoView({ block: "nearest" });
    }

    function authorRow(author, createdAt, edited) {
      const who = el("div", "cm-who");
      const avatar = el("span", "cm-avatar", Array.from(author.name || "?")[0] || "?");
      avatar.style.backgroundColor = author.kind === "ai" ? "#7c3aed" : avatarColor(author.name);
      who.append(avatar, el("b", "cm-name", author.name));
      if (author.kind === "ai") who.append(el("span", "cm-kind", "AI"));
      const time = el("time", "cm-time", timeLabel(createdAt) + (edited ? "(編集済み)" : ""));
      if (createdAt) time.setAttribute("datetime", createdAt);
      who.append(time);
      return who;
    }

    function composer({ key, placeholder, onSubmit, onCancel = null, autofocus = false, initial = "" }) {
      const box = el("div", "cm-composer");
      let nameInput = null;
      if (!myName()) {
        nameInput = el("input", "cm-name-input");
        nameInput.type = "text";
        nameInput.placeholder = "あなたの名前(初回だけ)";
        nameInput.setAttribute("aria-label", "あなたの名前");
        nameInput.maxLength = 80;
        // 返信の欄では、書き始めるまで出さない(話ごとに名前の欄が並んで煩かった)。新しいコメントの欄では初めから出す。
        nameInput.hidden = !autofocus;
        box.append(nameInput);
      }
      const area = el("textarea", "cm-input");
      if (nameInput?.hidden) area.addEventListener("focus", () => { if (!myName()) nameInput.hidden = false; });
      area.rows = 1;
      area.placeholder = placeholder;
      area.value = composerValues.has(key) ? composerValues.get(key) : initial;
      area.dataset.composerKey = key;
      area.setAttribute("aria-label", placeholder);
      const send = el("button", "cm-send", "送信");
      send.type = "button";
      const submit = () => {
        const name = nameInput ? nameInput.value.trim() : undefined;
        if (nameInput && !name) {
          nameInput.focus();
          setStatus("名前を入れてください(この画面に覚えます。コメントと一緒に保存されます)", "warn");
          return;
        }
        if (name) writePref(NAME_KEY, name.slice(0, 80));
        const value = area.value;
        if (onSubmit(value, name)) composerValues.delete(key);
      };
      send.addEventListener("click", submit);
      area.addEventListener("keydown", (event) => {
        // Enter で送り、Shift+Enter で改行(Notion と同じ)。変換中の Enter は確定なので送らない。
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          submit();
        } else if (event.key === "Escape") {
          // やめる先の無い欄(返信)では、Esc を小さな窓へ渡して窓を閉じる。
          if (!onCancel) return;
          event.preventDefault();
          composerValues.delete(key);
          onCancel();
        }
        event.stopPropagation();
      });
      area.addEventListener("input", () => {
        composerValues.set(key, area.value);
        area.style.height = "auto";
        area.style.height = Math.min(area.scrollHeight, 200) + "px";
      });
      const row = el("div", "cm-composer-row");
      row.append(area, send);
      if (onCancel) {
        const cancel = el("button", "cm-cancel", "やめる");
        cancel.type = "button";
        cancel.addEventListener("click", () => {
          composerValues.delete(key);
          onCancel();
        });
        row.append(cancel);
      }
      box.append(row);
      // 欄を置いたらすぐに焦点を移す(次の描画まで待つと、Ctrl+Shift+M の直後に打った字が本文に入った)。
      if (autofocus) pendingFocus = nameInput && !nameInput.value ? nameInput : area;
      return box;
    }

    function draftCard() {
      const card = el("div", "cm-thread is-draft is-active");
      card.dataset.thread = "draft";
      const quote = el("div", "cm-quote" + (draft.kind === "block" ? " is-block" : ""));
      const block = draft.kind === "block" ? flatBlocksOf(currentPage()).find((item) => item.id === draft.blockId) : null;
      quote.textContent = draft.kind === "block" ? "ブロック: " + blockLabel(block) : "「" + short(draft.quote, 60) + "」";
      card.append(quote, composer({ key: "draft", placeholder: "コメントを書く…", onSubmit: (text) => submitDraft(text), onCancel: cancelDraft, autofocus: true }));
      return card;
    }

    function threadCard(thread, place) {
      const card = el("div", "cm-thread" + (thread.id === activeId ? " is-active" : "") + (thread.resolved ? " is-resolved" : ""));
      card.dataset.thread = thread.id;
      const top = el("div", "cm-top");
      const quote = el("button", "cm-quote" + (thread.block ? " is-block" : ""));
      quote.type = "button";
      const text = quoteOf(thread, place);
      quote.textContent = thread.block ? "ブロック: " + text : "「" + text + "」";
      quote.title = place ? "本文のこの場所へ移る" : "元の文字は消えました";
      if (place) quote.addEventListener("click", () => {
        activeId = thread.id;
        goToBlock(place.block.id, place.page.id);
        renderAll();
      });
      else quote.disabled = true;
      top.append(quote);
      const resolve = el("button", "cm-resolve", thread.resolved ? "開き直す" : "解決");
      if (!thread.resolved) resolve.insertAdjacentHTML("afterbegin", fmt.iconSvg("check"));
      resolve.type = "button";
      resolve.title = thread.resolved ? "未解決に戻す" : "解決済みにする(一覧から外れ、本文の印も消える)";
      resolve.addEventListener("click", () => setResolved(thread.id, !thread.resolved));
      top.append(resolve);
      card.append(top);
      thread.messages.forEach((message) => card.append(messageView(thread, message)));
      if (thread.resolved && thread.resolvedBy) card.append(el("div", "cm-resolved-by", "解決: " + thread.resolvedBy.name + " " + timeLabel(thread.resolvedAt)));
      if (!thread.resolved) card.append(composer({ key: "reply:" + thread.id, placeholder: "返信…", onSubmit: (value) => reply(thread.id, value) }));
      card.addEventListener("pointerdown", (event) => {
        if (activeId === thread.id || event.target.closest("button, textarea, input")) return;
        activeId = thread.id;
        paintMarks();
        card.parentElement?.querySelectorAll(".cm-thread.is-active").forEach((item) => item.classList.remove("is-active"));
        card.classList.add("is-active");
      });
      return card;
    }

    function messageView(thread, message) {
      const view = el("div", "cm-msg");
      view.dataset.message = message.id;
      const who = authorRow(message.author, message.createdAt, Boolean(message.editedAt));
      const more = el("button", "cm-more");
      more.innerHTML = fmt.iconSvg("more");
      more.type = "button";
      more.title = "編集・削除";
      more.setAttribute("aria-label", "このコメントを編集・削除");
      more.addEventListener("click", () => {
        const menu = view.querySelector(".cm-menu");
        if (menu) {
          menu.remove();
          return;
        }
        const box = el("div", "cm-menu");
        const edit = el("button", "", "編集");
        edit.type = "button";
        edit.addEventListener("click", () => {
          box.remove();
          const body = view.querySelector(".cm-body");
          const form = composer({ key: "edit:" + message.id, placeholder: "コメントを直す…", initial: message.text, autofocus: true, onSubmit: (value) => editMessage(thread.id, message.id, value), onCancel: () => renderAll() });
          body.replaceWith(form);
          takePendingFocus();
        });
        const remove = el("button", "is-danger", thread.messages[0] === message ? "コメントを削除(返信も)" : "削除");
        remove.type = "button";
        remove.addEventListener("click", () => deleteMessage(thread.id, message.id));
        box.append(edit, remove);
        view.append(box);
      });
      who.append(more);
      view.append(who, el("div", "cm-body", message.text));
      return view;
    }

    function takePendingFocus() {
      const target = pendingFocus;
      pendingFocus = null;
      if (target?.isConnected) target.focus();
    }

    function refocusComposer(host, key) {
      if (!key) return;
      const area = [...host.querySelectorAll("[data-composer-key]")].find((item) => item.dataset.composerKey === key);
      if (!area) return;
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
    }

    // ---- 畳んだとき: 行の右の 💬 と、押したときの小さな窓 ----
    function renderRail() {
      if (!railEl) return;
      renderRailWith(placeIndex());
    }

    function renderRailWith(index) {
      railEl.replaceChildren();
      docEl.classList.toggle("has-comment-rail", false);
      if (paneMode()) return;
      const page = currentPage();
      const counts = new Map();
      threads().forEach((thread) => {
        const place = index.get(thread.id);
        if (thread.resolved || place?.page !== page) return;
        const list = counts.get(place.block.id) || [];
        list.push(thread.id);
        counts.set(place.block.id, list);
      });
      if (!counts.size) return;
      docEl.classList.add("has-comment-rail");
      const layerRect = layerEl.getBoundingClientRect();
      counts.forEach((ids, blockId) => {
        const row = blocksEl.querySelector('.block[data-id="' + CSS.escape(blockId) + '"]');
        if (!row || !row.getClientRects().length) return;
        const rect = row.getBoundingClientRect();
        const bubble = el("button", "comment-bubble" + (popoverFor?.blockId === blockId ? " is-open" : ""));
        bubble.type = "button";
        bubble.dataset.block = blockId;
        bubble.innerHTML = fmt.iconSvg("comment");
        bubble.append(document.createTextNode(String(ids.length)));
        bubble.title = "コメント " + ids.length + " 件を見る";
        bubble.style.top = Math.round(rect.top - layerRect.top + 2) + "px";
        bubble.addEventListener("click", () => {
          if (popoverFor?.blockId === blockId && !popoverFor.draft) closePopover();
          else openPopover({ blockId, ids });
        });
        railEl.append(bubble);
      });
    }

    function openPopover(target) {
      popoverFor = target;
      if (!popoverEl) {
        popoverEl = el("div", "comment-popover");
        popoverEl.setAttribute("role", "dialog");
        popoverEl.setAttribute("aria-label", "コメント");
        layerEl.append(popoverEl);
        popoverEl.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            if (draft) cancelDraft();
            else closePopover();
          }
        });
      }
      popoverEl.hidden = false;
      renderAll();
    }

    function closePopover() {
      popoverFor = null;
      if (popoverEl) {
        popoverEl.hidden = true;
        popoverEl.replaceChildren();
      }
      railEl?.querySelectorAll(".comment-bubble.is-open").forEach((bubble) => bubble.classList.remove("is-open"));
    }

    function renderPopover(index) {
      if (!popoverFor) return;
      const row = blocksEl.querySelector('.block[data-id="' + CSS.escape(popoverFor.blockId) + '"]');
      if (!row) {
        closePopover();
        return;
      }
      const ids = popoverFor.draft ? [] : (popoverFor.ids || []).filter((id) => {
        const thread = findThread(id);
        return thread && !thread.resolved;
      });
      // 開いている話が全部片付いたら(解決・削除)窓も閉じる。
      if (!popoverFor.draft && !ids.length) {
        closePopover();
        return;
      }
      const focusKey = popoverEl.contains(document.activeElement) ? document.activeElement.dataset?.composerKey : "";
      const parts = [];
      if (popoverFor.draft && draft) parts.push(draftCard());
      ids.forEach((id) => parts.push(threadCard(findThread(id), index.get(id))));
      popoverEl.replaceChildren(...parts);
      refocusComposer(popoverEl, focusKey);
      takePendingFocus();
      const layerRect = layerEl.getBoundingClientRect();
      const rect = row.getBoundingClientRect();
      popoverEl.style.top = Math.round(rect.bottom - layerRect.top + 4) + "px";
    }

    // 本文の印を押したとき。一覧を開いていれば、その話を選んで見せる。畳んでいれば、その話の小さな窓を開く。
    function onMarkClick(mark) {
      const ids = fmt.commentIdsOf(mark).filter((id) => {
        const thread = findThread(id);
        return thread && !thread.resolved;
      });
      if (!ids.length) return false;
      activeId = ids[0];
      const row = mark.closest(".block");
      if (!paneMode()) openPopover({ blockId: row?.dataset.id || "", ids });
      else {
        tab = "open";
        renderAll();
      }
      return true;
    }

    function closePane() {
      if (suppressed || !paneEl || paneEl.hidden) return;
      suppressed = true;
      renderAll();
    }

    // 開いているファイルが外で書き換わったとき(AI がコメント・返信を書き足した。HANDOVER §4.37 の外の変更の取り込みと同じ入口)。
    // 新しい話と、今ある話への新しい書き込みだけを足す(消した・直したものは取り込まない。こちらの編集を黙って消さない)。
    // 外で文字に付けた印は本文の書き換え(提案)として別に出るので、印がまだこちらに無い話は、そのブロックへのコメントとして足す。
    function planExternal(external) {
      const incoming = Array.isArray(external?.comments) ? external.comments : [];
      const mine = new Map(threads().map((thread) => [thread.id, thread]));
      const ours = placeIndex();
      const outside = new Map();
      (external?.pages || []).forEach((page) => flatBlocksOf(page).forEach((block) => {
        commentIdsInHtml(block?.html).forEach((id) => { if (!outside.has(id)) outside.set(id, block); });
      }));
      const ops = [];
      incoming.forEach((thread) => {
        const have = mine.get(thread.id);
        if (have) {
          // id を書かずに足された書き込みは、読むたびに新しい id が振られるので、書いた人・日時・文でも同じものを見分ける(見分けないと、ファイルが変わるたびに同じ返信が増えた)。
          const sign = (message) => [message.author?.name, message.author?.kind, message.createdAt, message.text].join("\u0001");
          const known = new Set(have.messages.flatMap((message) => [message.id, sign(message)]));
          const fresh = thread.messages.filter((message) => !known.has(message.id) && !known.has(sign(message)));
          if (fresh.length) ops.push(() => have.messages.push(...JSON.parse(JSON.stringify(fresh))));
          return;
        }
        const copy = JSON.parse(JSON.stringify(thread));
        const host = outside.get(copy.id);
        if (!copy.block && !ours.has(copy.id) && host && getDoc().pages.some((page) => flatBlocksOf(page).some((block) => block.id === host.id))) {
          copy.block = host.id;
        }
        ops.push(() => {
          getDoc().comments = [...threads(), copy];
        });
      });
      return { count: ops.length, apply: () => ops.forEach((op) => op()) };
    }

    // 別の文書を開いたとき。書きかけ・選んでいる話は前の文書のもの。
    function reset() {
      draft = null;
      activeId = "";
      composerValues.clear();
      closePopover();
    }

    return {
      render: renderAll,
      renderRail,
      startFromSelection,
      startForBlock,
      onMarkClick,
      planExternal,
      closePane,
      reset,
      isPaneOpen: () => Boolean(paneEl && !paneEl.hidden),
      // テスト・ほかの画面のため(状態を読むだけ)。
      state: () => ({ folded, tab, activeId, draft: draft ? { ...draft } : null, popoverOpen: Boolean(popoverEl && !popoverEl.hidden) }),
    };
  }

  return { create, commentIdsInHtml };
})();
