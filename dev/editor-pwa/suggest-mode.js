// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// 提案モード。ユーザー指示「人も修正提案できる仕組みがほしい。そのほうが統一感が出るし、仕組みとして良い」(2026-12-10。#185 の続き)。
// 人の書き換えも AI の提案と同じ形(doc.suggestions の変更)にするので、表示・採用・戻す・保存は AI の提案の道をそのまま使う。
// 書き換えを提案へ変えるのは、外で書き換えられたファイルの取り込み(externalContentChanges)と同じ比べ方: 本文を「基準」と比べ、
// 差分を提案にして本文を基準へ戻す。提案の変更で表せない書き換え(ページの増減・題名・並べ替え)は、戻して知らせる。
// 名前はコメントと同じ好み(localStorage)を使う。
window.SuggestMode = (() => {
  const fmt = window.SingleHtmlFormat;
  const NAME_KEY = "monolio-comment-name";

  function readPref(key) {
    try { return localStorage.getItem(key) || ""; } catch { return ""; }
  }
  function writePref(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch { /* 覚えられない環境では、その場かぎり */ }
  }

  function create(deps) {
    let on = false;
    // 基準: 木の形の写し(戻す用)と、比べる用の平らな写し。
    let base = null;
    let flushing = false;
    let checkQueued = false;
    let lastActive = null;
    // 1回の提案モードの間の書き換えは、まだ決めていなければ同じ提案にまとめる(一覧に同じ名前の提案が並ばないように)。
    let currentSuggestionId = null;
    let toggleEl = null;
    let bandEl = null;
    let nameInput = null;

    const myName = () => readPref(NAME_KEY).trim();

    function takeBase() {
      const doc = deps.getDoc();
      return { tree: deps.cloneDoc(doc.pages), flat: deps.contentPages() };
    }

    function rebase() {
      if (on) base = takeBase();
    }

    function activeBlockId() {
      const active = document.activeElement;
      if (!active || !deps.blocksEl.contains(active)) return null;
      return active.closest("#blocks .block[data-id]")?.dataset.id || null;
    }

    // 書き換えの中身を比べる(描き直しで付け直す参照の番号・トグルの開閉は比べない)。
    function diff() {
      const now = deps.contentPages();
      const baseBlocks = new Map();
      base.flat.forEach((page) => page.blocks.forEach((block) => baseBlocks.set(block.id, block)));
      now.forEach((page) => {
        page.blocks = page.blocks.map((block) => {
          const was = baseBlocks.get(block.id);
          return was && deps.sameContent(was, block) ? was : block;
        });
      });
      return deps.contentChanges(base.flat, now);
    }

    function touchedIds(changes) {
      const ids = new Set();
      changes.forEach((change) => {
        if (change.block) ids.add(change.block);
        if (change.item?.id) ids.add(change.item.id);
        (change.descendants || []).forEach((item) => { if (item?.id) ids.add(item.id); });
      });
      return ids;
    }

    function scheduleCheck() {
      if (!on || checkQueued) return;
      checkQueued = true;
      setTimeout(() => {
        checkQueued = false;
        check();
      }, 0);
    }

    // 打っている間(キャレットが、書き換えたブロックか新しく足したブロックにある間)は待つ。ほかのブロック・本文の外へ移ったら提案にする。
    function check() {
      if (!on || flushing || !base) return;
      const { changes, notes } = diff();
      if (!changes.length && !notes.length) return;
      const active = activeBlockId();
      if (active && document.hasFocus()) {
        const known = base.flat.some((page) => page.blocks.some((block) => block.id === active));
        if (!known || touchedIds(changes).has(active)) return;
      }
      flush({ changes, notes });
    }

    function flush(found = null) {
      if (!on || flushing || !base) return false;
      const { changes, notes } = found || diff();
      if (!changes.length && !notes.length) return false;
      flushing = true;
      try {
        const doc = deps.getDoc();
        const nowById = new Map(doc.pages.map((page) => [page.id, page]));
        const openById = new Map();
        doc.pages.forEach((page) => fmt.blocksInOrder(page.blocks).forEach((block) => { if ("open" in block) openById.set(block.id, block.open); }));
        // 戻すのは題名と本文だけ。ロックなどページの設定は今のまま。
        doc.pages = deps.cloneDoc(base.tree).map((page) => {
          const now = nowById.get(page.id);
          if (!now) return page;
          const { blocks, title, ...settings } = now;
          const { blocks: baseBlocks, title: baseTitle } = page;
          const restored = { ...settings, title: baseTitle, blocks: baseBlocks };
          if (!("title" in page)) delete restored.title;
          return restored;
        });
        doc.pages.forEach((page) => fmt.blocksInOrder(page.blocks).forEach((block) => { if (openById.has(block.id)) block.open = openById.get(block.id); }));
        deps.structureReplaced();
        // Undo の段は、打つ前の姿(提案を足す前)にまとめる: 打っていた間の段を捨てて1段にする。打った姿の段を残すと、
        // Undo で打った姿に戻ったとたんにまた提案になり、Undo が効かないように見える。
        deps.dropHistoryOf(base);
        deps.saveHistory();
        if (changes.length) addChanges(changes);
        deps.render();
        deps.markDirty();
        base = takeBase();
        if (notes.length) {
          deps.setStatus("提案モードでは提案にできない書き換えを戻しました(" + notes.map((note) => note.replace(/は取り込んでいません$/, "")).join("・") + ")", "warn");
        } else deps.setStatus("書き換えを提案にしました(採用するまで本文は変わりません)", "ok");
      } finally {
        flushing = false;
      }
      return true;
    }

    function addChanges(changes) {
      const doc = deps.getDoc();
      if (!Array.isArray(doc.suggestions)) doc.suggestions = [];
      const name = myName();
      const stamped = changes.map((change) => ({ ...change, id: deps.newId() }));
      const open = currentSuggestionId && doc.suggestions.find((suggestion) => suggestion.id === currentSuggestionId && suggestion.status !== "done"
        && (suggestion.author?.name || "") === name);
      if (open) {
        open.changes.push(...stamped);
      } else {
        currentSuggestionId = deps.newId();
        doc.suggestions.push({
          id: currentSuggestionId,
          author: { name: name || "名前なし", kind: "human" },
          title: (name || "名前なし") + "の提案",
          createdAt: new Date().toISOString(),
          changes: stamped,
        });
      }
      deps.openSuggestPane();
    }

    function ensureUi() {
      if (toggleEl) return;
      toggleEl = document.createElement("button");
      toggleEl.type = "button";
      toggleEl.id = "suggest-mode-toggle";
      toggleEl.className = "suggest-mode-toggle";
      toggleEl.title = "提案モード: 書き換えを本文に入れず、自分の提案にする";
      toggleEl.innerHTML = fmt.iconSvg("edit") + "<span>提案モード</span>";
      toggleEl.addEventListener("click", () => setOn(!on));
      deps.menubarEl.append(toggleEl);

      bandEl = document.createElement("div");
      bandEl.className = "suggest-mode-band";
      bandEl.id = "suggest-mode-band";
      bandEl.hidden = true;
      const title = document.createElement("b");
      title.textContent = "提案モード";
      const text = document.createElement("span");
      text.className = "suggest-mode-text";
      text.textContent = "書き換えは本文に入らず、あなたの提案になります。ブロックを離れると提案に変わります。";
      const label = document.createElement("label");
      label.className = "suggest-mode-name";
      label.append("名前 ");
      nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.maxLength = 80;
      nameInput.placeholder = "あなたの名前";
      nameInput.addEventListener("change", () => writePref(NAME_KEY, nameInput.value.trim().slice(0, 80)));
      label.append(nameInput);
      const end = document.createElement("button");
      end.type = "button";
      end.className = "suggest-mode-end";
      end.textContent = "提案モードを終える";
      end.addEventListener("click", () => setOn(false));
      bandEl.append(title, text, label, end);
      deps.toolbarEl.append(bandEl);
      deps.blocksEl.addEventListener("focusout", scheduleCheck);
      deps.blocksEl.addEventListener("focusin", scheduleCheck);
      document.addEventListener("selectionchange", () => {
        if (!on) return;
        const active = activeBlockId();
        if (active === lastActive) return;
        lastActive = active;
        scheduleCheck();
      });
    }

    function setOn(next) {
      ensureUi();
      next = Boolean(next);
      if (next === on) return;
      if (!next) flush();
      on = next;
      currentSuggestionId = null;
      base = on ? takeBase() : null;
      if (on) nameInput.value = myName();
      renderUi();
      deps.afterToggle();
      deps.setStatus(on ? "提案モード: 書き換えは本文に入らず、提案になります" : "提案モードを終えました", "ok");
    }

    // 提案・コメントのボタンは後から作られるので、描き直しのたびに、その前(右の並びの先頭)へ置き直す。
    function placeToggle() {
      const anchor = deps.menubarEl.querySelector(".suggest-toggle, .comment-toggle");
      if (anchor && toggleEl.nextElementSibling !== anchor) anchor.before(toggleEl);
    }

    function renderUi() {
      ensureUi();
      placeToggle();
      toggleEl.classList.toggle("on", on);
      toggleEl.setAttribute("aria-pressed", on ? "true" : "false");
      bandEl.hidden = !on;
      document.body.classList.toggle("suggest-mode-on", on);
    }

    // 描き直しのたびに見る(ブロックのメニューで消したなど、キャレットが動かない書き換えも拾う)。
    function afterRender() {
      ensureUi();
      placeToggle();
      if (on && !flushing) scheduleCheck();
    }

    // Undo / Redo の段は、その時の基準を一緒に持つ(採用の前に戻したとき、採用を「書き換え」と見ないように)。
    function historyBase() {
      return on && base ? base : null;
    }
    function restoreHistoryBase(saved) {
      if (!on) return;
      base = saved || takeBase();
    }

    function reset() {
      if (on) {
        on = false;
        base = null;
        currentSuggestionId = null;
        renderUi();
        deps.afterToggle();
      }
    }

    return {
      isOn: () => on,
      setOn,
      flush: () => flush(),
      rebase,
      afterRender,
      historyBase,
      restoreHistoryBase,
      reset,
      ensureUi,
      state: () => ({ on, hasBase: Boolean(base), currentSuggestionId }),
    };
  }

  return { create };
})();
