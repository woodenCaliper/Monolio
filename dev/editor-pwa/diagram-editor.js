// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// 作図の編集画面(画面いっぱい)。設計は docs/diagram-design.md。マウスの操作は、作図のコードを書き換えるだけ(DESIGN_PRINCIPLES P6)。
// 描くのは DocumentDiagram.renderSvg で、文書の中の絵と同じ関数(P28)。エディタだけで使い、保存HTMLには入れない。
window.DiagramEditor = (() => {
  "use strict";

  const D = () => window.DocumentDiagram;
  // 図形の道具の並び。アイコンで並べる(ユーザー指摘「文字だと直感的に選びにくい」)。名前はマウスを載せたときの説明に出す。
  const TOOLS = [
    { tool: "select", icon: "pointer", label: "選ぶ(V)" },
    // 道具は「図形」「線」「画像・ペン」に分けて見出しを付ける(ユーザー指示 2026-12-11「左の欄が手狭になったので、図形とペンは区分を分けたい」)。
    { section: "図形", tool: "rect", icon: "shape-rect", label: "四角" },
    { tool: "rounded", icon: "shape-rounded", label: "角丸の四角" },
    { tool: "ellipse", icon: "shape-ellipse", label: "楕円" },
    { tool: "diamond", icon: "shape-diamond", label: "ひし形" },
    { tool: "triangle", icon: "shape-triangle", label: "三角" },
    { tool: "hexagon", icon: "shape-hexagon", label: "六角形" },
    { tool: "parallelogram", icon: "shape-parallelogram", label: "平行四辺形(データ)" },
    { tool: "trapezoid", icon: "shape-trapezoid", label: "台形" },
    { tool: "cylinder", icon: "shape-cylinder", label: "円柱" },
    { tool: "person", icon: "shape-person", label: "人" },
    { tool: "frame", icon: "shape-frame", label: "囲み(題名つきの枠)" },
    { tool: "text", icon: "shape-text", label: "文字(T)" },
    // 線の道具は PowerPoint の図形の一覧に合わせ、引く前に経路を選べるようにする(ユーザー指示 2026-12-10「曲がった線だけでなく、まっすぐな直線も引けるようにしてほしい」)。
    { section: "線", tool: "line", icon: "shape-line", label: "直線(L)", route: "straight", arrow: false },
    { tool: "arrow-straight", icon: "shape-arrow", label: "直線矢印コネクタ", route: "straight", arrow: true },
    { tool: "arrow", icon: "shape-elbow-arrow", label: "カギ線矢印コネクタ(A)", route: "ortho", arrow: true },
    { tool: "arrow-curve", icon: "shape-curve-arrow", label: "曲線矢印コネクタ", route: "curve", arrow: true },
    // 画像は置き方を選ぶ道具ではなく、ファイルを選ぶ窓を開くボタン(Issue #372)。
    { section: "画像・ペン", tool: "image", icon: "image", label: "画像(ファイルを選ぶ。貼り付け・ドロップでも置ける)" },
    // 画像の一部を隠す。下の画像だけをぼかす(ユーザー決定 2026-12-11。黒塗り・番号・蛍光ペンは今ある図形で作る)。
    { tool: "blur", icon: "shape-blur", label: "ぼかし(下の画像をぼかす)" },
    // 蛍光ペンは四角ではなく、なぞって描く線(ユーザー指示 2026-12-11「蛍光ペンは四角ではなくペンがほしい」)。ふつうのペンも同じ作り(ユーザー指示「自由に書けるペンもほしい」)。
    { tool: "marker", icon: "shape-highlighter", label: "蛍光ペン(ドラッグでなぞる)" },
    { tool: "pen", icon: "shape-pen", label: "フリーハンド(ペン。ドラッグで自由に描く)" },
    // 引き出し線: 説明したい所からドラッグして、文字を置きたい所で離す(ユーザー指示 2026-12-11)。
    { tool: "callout-under", icon: "callout-under", label: "引き出し線(文字の下に線。説明したい所から文字を置く所へドラッグ)", leader: "under" },
    { tool: "callout-side", icon: "callout-side", label: "引き出し線(文字の横に線。説明したい所から文字を置く所へドラッグ)", leader: "side" },
    // フローチャートの記号は数が多いので、ふだんは畳んでおく(左の欄が縦に長くならないように)。
    { section: "フローチャート", fold: true, tool: "terminator", icon: "shape-terminator", label: "端子(開始・終了)" },
    { tool: "predefined", icon: "shape-predefined", label: "定義済み処理" },
    { tool: "document", icon: "shape-document", label: "書類" },
    { tool: "documents", icon: "shape-documents", label: "複数の書類" },
    { tool: "manual-input", icon: "shape-manual-input", label: "手操作入力" },
    { tool: "manual-op", icon: "shape-manual-op", label: "手作業" },
    { tool: "loop-start", icon: "shape-loop-start", label: "ループの始め" },
    { tool: "loop-end", icon: "shape-loop-end", label: "ループの終わり" },
    { tool: "delay", icon: "shape-delay", label: "待ち" },
    { tool: "display", icon: "shape-display", label: "表示" },
    { tool: "stored-data", icon: "shape-stored-data", label: "記憶データ" },
    { tool: "internal-storage", icon: "shape-internal-storage", label: "内部記憶" },
    { tool: "off-page", icon: "shape-off-page", label: "他ページ結合子" },
    { tool: "merge", icon: "shape-merge", label: "併合" },
    { tool: "card", icon: "shape-card", label: "カード" },
  ];
  // 色の並びと名前は本文の書式バーの色の一覧と同じ(Issue #368)。
  const FMT = window.SingleHtmlFormat;
  const SWATCHES = ["none", "#FFFFFF", ...FMT.BACKGROUND_COLOR_ORDER];
  const STROKES = ["none", "#444441", ...FMT.TEXT_COLOR_ORDER];
  const TEXT_COLORS = [FMT.DEFAULT_TEXT_COLOR, ...FMT.TEXT_COLOR_ORDER];
  const ROUTE_LABELS = { straight: "直線", ortho: "カギ線", "elbow-h": "1回曲がる(横から)", "elbow-v": "1回曲がる(縦から)", curve: "曲線" };
  // ひし形・白抜きのひし形・横棒は選べる一覧から外した(使わない。ユーザー指示 2026-12-11)。前に描いた図のコードは、今までどおり描く。
  const MARKER_LABELS = { none: "なし", arrow: "矢印", open: "開いた矢印", triangle: "白抜きの三角", dot: "丸", circle: "白抜きの丸", box: "四角" };
  const ROUTE_ICONS = { straight: "shape-line", ortho: "shape-elbow-arrow", "elbow-h": "shape-elbow-arrow", "elbow-v": "shape-elbow-arrow", curve: "shape-curve-arrow" };
  const DASH_LABELS = { none: "実線", "6 4": "破線", "2 3": "点線", "8 3 2 3": "一点鎖線" };
  // 吸い付く距離(画面の px)。拡大しても指の感覚が変わらないよう、画面の上の距離で決める。
  const SNAP_PX = 7;
  const HANDLE_PX = 8;
  // 回転の取っ手は図形の上の辺から離して出す(大きさの取っ手と重ならないように)。
  const ROTATE_PX = 34;
  // 回転は 0°・90°・180°・270° の近くで吸い付く(ユーザー指示 2026-12-11「90 度などで吸い付く感じにできれば十分」)。
  const ROTATE_SNAP_DEG = 6;
  // 手描きの道具の既定(太さはキャンバスの単位)。蛍光ペンは本文の色の黄(明るい色)、ペンは図形の線と同じ濃い灰色。
  const INK = { marker: { stroke: "yellow", width: 14 }, pen: { width: 2.5 } };
  // ペン・蛍光ペンの色の名前を、描く色にする(蛍光ペンは本文の背景の色、ペンは線と同じ文字の色)。
  const inkColor = (tool, name) => {
    const palette = window.DocumentDiagram.PALETTE[name];
    if (tool === "marker") return palette ? palette.fill : name || window.DocumentDiagram.PALETTE.yellow.fill;
    return palette ? palette.stroke : name || "#444441";
  };
  // なぞっている間の線を、置いたあとと同じ色・太さで見せる(ユーザー指摘 2026-12-11「書いている最中に色が付かないと、どこを引いているか見えない」)。
  const inkLook = (tool, ink) => ({ stroke: inkColor(tool, ink.stroke), width: ink.width, blend: tool === "marker" ? "multiply" : "normal" });

  // なぞった点を間引く(Ramer–Douglas–Peucker)。tolerance はキャンバスの単位。
  function simplify(points, tolerance) {
    if (points.length < 3) return points.slice();
    const keep = new Array(points.length).fill(false);
    keep[0] = keep[points.length - 1] = true;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      const p = points[a], q = points[b];
      const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
      let far = -1, farIndex = -1;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs(dy * points[i].x - dx * points[i].y + q.x * p.y - q.y * p.x) / len;
        if (d > far) { far = d; farIndex = i; }
      }
      if (far > tolerance) { keep[farIndex] = true; stack.push([a, farIndex], [farIndex, b]); }
    }
    return points.filter((_, i) => keep[i]);
  }
  // ダブルクリックとみなす2回の押しの間(OS の既定の 500ms より少し短く)。
  const DOUBLE_MS = 450;

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...children);
    return node;
  }
  const svgEl = (tag, attrs = {}) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    return node;
  };

  // ---- 書式オプション(右の欄)の幅 ----
  // 境目をドラッグして変え、次に開いたときも同じ幅にする(ユーザー指示 2026-12-11「右の欄の幅を変えられるようにしたい」)。
  const WIDTHS_KEY = "monolio-diagram-editor-widths";
  const PANE_WIDTH = { min: 180, max: 520, initial: 240 };
  // 真ん中のキャンバスに残す最小の幅。
  const STAGE_MIN = 240;
  function setupSplitters(body, onChange) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(WIDTHS_KEY) || "{}") || {}; } catch {}
    // 開く前(幅 0)は、キャンバスの分を引かない。
    const clamp = (value) => {
      const room = body.clientWidth ? body.clientWidth - STAGE_MIN : Infinity;
      const max = Math.max(PANE_WIDTH.min, Math.min(PANE_WIDTH.max, room));
      const wanted = value === undefined ? PANE_WIDTH.initial : Number(value);
      return { width: Math.round(Math.max(PANE_WIDTH.min, Math.min(max, Number.isFinite(wanted) ? wanted : PANE_WIDTH.initial))), min: PANE_WIDTH.min, max, defaultWidth: PANE_WIDTH.initial };
    };
    const splitter = el("div", { class: "dge-splitter dge-splitter-pane", role: "separator", tabindex: "0", "aria-orientation": "vertical", "aria-label": "書式オプションの幅", title: "ドラッグで幅を変える(ダブルクリックで元の幅)" });
    body.append(splitter);
    FMT.attachPaneResizer(splitter, {
      side: "right", target: body, cssVar: "--dge-pane-w", clamp, resizingClass: "pane-resizing",
      width: Number.isFinite(saved.pane) ? saved.pane : undefined,
      onChange,
      onCommit: (width) => { try { localStorage.setItem(WIDTHS_KEY, JSON.stringify({ pane: width })); } catch {} },
    });
    return splitter;
  }

  function openEditor(options) {
    const iconSvg = options.iconSvg || (() => "");
    const initialCode = String(options.code || "");
    let { model } = D().parseRaw(initialCode);
    model.canvas = model.canvas || {};
    const history = [D().serialize(model)];
    let historyIndex = 0;
    let dirty = false;
    let tool = "select";
    let selection = new Set();
    let view = null;
    let drag = null;
    let codeMode = false;
    let editingText = null;
    let clipboard = null;
    let clipboardDepth = 0;
    let altHeld = false;
    let notice = "";
    // ペン・蛍光ペンで次に引く線の色と太さ(道具を選んだときに上の帯で変えられる。Google スライドのように、描く前に選べる)。
    const inkSettings = { marker: { ...INK.marker }, pen: { ...INK.pen } };
    // 中へ入っているグループ(外側からの名前の列)。この中では、1段下のまとまりを1つとして選ぶ(Issue #366)。
    let entered = [];
    // 画像を切り抜いている間は、その画像の id。
    let cropping = null;

    // ---- 画面の部品 ----
    // 道具と書式は上の帯にまとめる(ユーザー指示 2026-12-11「Google スライドのように、上の方に UI を集めたい。そのほうがなじみがあって分かりやすい」)。
    // 図形・線・ペンは、押すと一覧が開くボタンにまとめる。右の欄は細かい設定(書式オプション)だけで、ふだんは閉じておく。
    const toolButtons = new Map();
    const toolButton = (item) => {
      const b = el("button", { type: "button", class: "dge-tool", title: item.label, "aria-label": item.label, "data-tool": item.tool, onclick: () => { closeToolMenu(); if (item.tool === "image") pickImages(); else setTool(item.tool); } });
      b.innerHTML = iconSvg(item.icon);
      toolButtons.set(item.tool, b);
      return b;
    };
    const toolOf = (name) => TOOLS.find((t) => t.tool === name);
    const BASIC_SHAPES = ["rect", "rounded", "ellipse", "diamond", "triangle", "hexagon", "parallelogram", "trapezoid", "cylinder", "person", "frame"];
    const FLOW_SHAPES = TOOLS.filter((t) => D().SHAPES.includes(t.tool) && !BASIC_SHAPES.includes(t.tool) && t.tool !== "text" && !D().CONTENT_SHAPES.includes(t.tool)).map((t) => t.tool);
    const TOOL_GROUPS = [
      { key: "shape", label: "図形", sections: [{ title: "図形", tools: BASIC_SHAPES }, { title: "フローチャート", tools: FLOW_SHAPES }] },
      { key: "line", label: "線", sections: [{ title: "線", tools: TOOLS.filter((t) => t.route).map((t) => t.tool) }, { title: "引き出し線", tools: ["callout-under", "callout-side"] }] },
      // ペン・蛍光ペンは、線とは別の一覧にする(線の一覧の中では見つけにくい。ユーザー指示 2026-12-11「図形・線・手描きの3つに」)。
      { key: "ink", label: "手描き", sections: [{ title: "手描き", tools: ["pen", "marker"] }] },
    ];
    const groupButtons = new Map();
    const groupMenus = new Map();
    let openGroup = null;
    function closeToolMenu() {
      if (!openGroup) return;
      groupMenus.get(openGroup).hidden = true;
      groupButtons.get(openGroup).setAttribute("aria-expanded", "false");
      openGroup = null;
    }
    // 道具の一覧の中身(見出しと絵のボタンの並び)。上の帯の一覧と、右クリックの「図形を変更」で同じものを使う。
    function toolGrid(sections, makeButton) {
      return sections.flatMap((section) => [
        ...(sections.length > 1 ? [el("div", { class: "dge-tool-menu-title", text: section.title })] : []),
        el("div", { class: "dge-tool-menu-grid" }, section.tools.map(makeButton)),
      ]);
    }
    // 一覧を (left, top) に置く。画面からはみ出さないよう寄せ、下に入らなければ flipTop(押したボタンの上の辺)の上に出す。
    function placeMenu(box, left, top, flipTop) {
      const r = box.getBoundingClientRect();
      box.style.left = Math.max(8, Math.min(left, window.innerWidth - r.width - 8)) + "px";
      let y = top;
      if (y + r.height > window.innerHeight - 8) y = flipTop !== undefined ? flipTop - 4 - r.height : window.innerHeight - r.height - 8;
      box.style.top = Math.max(8, y) + "px";
    }
    function groupButton(group) {
      const b = el("button", { type: "button", class: "dge-tool-group", "data-group": group.key, title: group.label, "aria-haspopup": "menu", "aria-expanded": "false" });
      const listMenu = el("div", { class: "dge-tool-menu", role: "menu", "aria-label": group.label, hidden: true });
      listMenu.append(...toolGrid(group.sections, (name) => toolButton(toolOf(name))));
      b.addEventListener("click", () => {
        if (openGroup === group.key) { closeToolMenu(); return; }
        closeToolMenu();
        closeMenu();
        openGroup = group.key;
        listMenu.hidden = false;
        b.setAttribute("aria-expanded", "true");
        const r = b.getBoundingClientRect();
        placeMenu(listMenu, r.left, r.bottom + 4, r.top);
      });
      groupButtons.set(group.key, b);
      groupMenus.set(group.key, listMenu);
      return b;
    }
    // 一覧のボタンは、選んだ道具(なければ一覧の先頭)の絵にする。
    const lastOfGroup = new Map(TOOL_GROUPS.map((g) => [g.key, g.sections[0].tools[0]]));
    function paintGroupButtons() {
      for (const group of TOOL_GROUPS) {
        const names = group.sections.flatMap((s) => s.tools);
        if (names.includes(tool)) lastOfGroup.set(group.key, tool);
        const b = groupButtons.get(group.key);
        b.innerHTML = iconSvg(toolOf(lastOfGroup.get(group.key)).icon);
        b.append(el("span", { class: "dge-caret", "aria-hidden": "true", text: "▾" }));
        b.classList.toggle("is-on", names.includes(tool));
      }
    }
    const bar = el("div", { class: "dge-bar", role: "toolbar", "aria-label": "道具と書式" });
    const context = el("div", { class: "dge-context", "aria-label": "選んだものの書式" });
    const stage = el("div", { class: "dge-stage" });
    const svgHost = el("div", { class: "dge-canvas" });
    const codeArea = el("textarea", { class: "dge-code", spellcheck: "false", "aria-label": "作図のコード", hidden: true });
    const codeProblems = el("div", { class: "dge-code-problems", hidden: true });
    stage.append(svgHost, codeArea, codeProblems);
    const pane = el("div", { class: "dge-pane", "aria-label": "書式オプション", hidden: true });
    const status = el("span", { class: "dge-status" });
    const button = (label, onclick, title, icon) => {
      const b = el("button", { type: "button", class: "dge-button", title: title || label, onclick });
      if (icon) b.innerHTML = iconSvg(icon);
      else b.textContent = label;
      return b;
    };
    const undoButton = button("↶", () => undo(), "戻す(Ctrl+Z)");
    const redoButton = button("↷", () => redo(), "やり直す(Ctrl+Y)");
    // 呼び名は「グリッドスナップ」(ユーザー指摘 2026-12-11「格子は聞き慣れない」「グリッドだけでは、グリッドを表示するボタンに聞こえる」)。
    const gridButton = button("グリッドスナップ", () => { model.canvas.grid = model.canvas.grid === 1 ? undefined : 1; commit(); }, "グリッドへの吸い付き(Alt を押している間は切れる)");
    const codeButton = button("</> コード", () => setCodeMode(!codeMode), "コードで見る・直す");
    const fitButton = button("全体", () => { fitView(); paint(); }, "全体を見る");
    const closeButton = button("閉じる", () => close(), "閉じる");
    closeButton.classList.add("dge-close");
    const formatButton = button("書式オプション", () => setPaneOpen(pane.hidden), "位置・大きさ・透明度・重なりなどの細かい設定");
    formatButton.classList.add("dge-format-toggle");
    const sep = () => el("span", { class: "dge-sep", "aria-hidden": "true" });
    // 入らない書式を入れる「⋮」(Google スライドと同じ)。押すと帯の下に、残りの書式の段が開く。
    const moreButton = el("button", { type: "button", class: "dge-icon-button dge-more", title: "その他の書式", "aria-label": "その他の書式", "aria-haspopup": "true", "aria-expanded": "false", hidden: true });
    moreButton.innerHTML = iconSvg("more");
    const overflowMenu = el("div", { class: "dge-overflow", role: "group", "aria-label": "その他の書式", hidden: true });
    moreButton.addEventListener("click", () => {
      const open = overflowMenu.hidden;
      closeMenu();
      closeToolMenu();
      overflowMenu.hidden = !open;
      moreButton.setAttribute("aria-expanded", String(open));
      if (!open) return;
      const r = moreButton.getBoundingClientRect();
      overflowMenu.style.top = r.bottom + 4 + "px";
      overflowMenu.style.right = Math.max(8, window.innerWidth - r.right) + "px";
    });
    bar.append(undoButton, redoButton, sep(),
      toolButton(toolOf("select")), toolButton(toolOf("text")), groupButton(TOOL_GROUPS[0]), groupButton(TOOL_GROUPS[1]), groupButton(TOOL_GROUPS[2]), toolButton(toolOf("image")), toolButton(toolOf("blur")),
      context, el("span", { class: "dge-spacer" }), moreButton);
    const top = el("div", { class: "dge-top" }, [
      el("span", { class: "dge-title", text: options.title || "作図" }), status,
      el("span", { class: "dge-spacer" }), gridButton, fitButton, formatButton, codeButton, closeButton,
    ]);
    const body = el("div", { class: "dge-body" }, [stage, pane]);
    const overlay = el("div", { class: "dge", role: "dialog", "aria-modal": "true", "aria-label": "作図の編集", tabindex: "-1" }, [top, bar, body, overflowMenu, ...groupMenus.values()]);
    const splitter = setupSplitters(body, () => { if (svg) paint(); });
    function setPaneOpen(open) {
      pane.hidden = !open;
      body.classList.toggle("is-pane-open", open);
      formatButton.classList.toggle("is-on", open);
      if (splitter) splitter.hidden = !open;
      if (svg) paint();
    }
    document.body.append(overlay);

    // ---- 描く ----
    function boxesById() {
      const map = new Map();
      for (const item of model.items) if (item.kind === "box") map.set(item.id, D().resolvedBox(item, model.styles));
      return map;
    }

    function layout() {
      return D().layoutLines(model);
    }

    function fitView() {
      const rect = svgHost.getBoundingClientRect();
      const { boxes, lines } = layout();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const b of boxes.values()) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
      for (const l of lines) (l.points || []).forEach((p) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
      if (x0 === Infinity) { x0 = 0; y0 = 0; x1 = 400; y1 = 300; }
      const pad = 60;
      const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
      const scale = Math.min(1.5, w / (x1 - x0 + pad * 2), h / (y1 - y0 + pad * 2));
      view = { scale, x: (x0 + x1) / 2 - w / scale / 2, y: (y0 + y1) / 2 - h / scale / 2 };
    }

    let svg = null;
    function paint() {
      if (codeMode) return;
      const rect = svgHost.getBoundingClientRect();
      if (!view) fitView();
      // 書き戻すコードを読み直して描く(色などの値は読むときに確かめる。開いた文書のコードは何でも入り得る)。
      const { svg: text } = D().renderSvg(D().serialize(model), { id: "editor" });
      // 押す所を広げる処理で使う(図形・線ごとに計算し直さない)。
      const laid = layout();
      svgHost.innerHTML = text;
      svg = svgHost.querySelector("svg");
      svg.removeAttribute("width");
      svg.removeAttribute("height");
      svg.setAttribute("viewBox", [view.x, view.y, rect.width / view.scale, rect.height / view.scale].join(" "));
      svg.classList.add("dge-svg");
      svg.querySelectorAll("image[data-attachment-image]").forEach((image) => {
        const url = options.imageUrl?.(image.getAttribute("data-attachment-image"));
        if (url) image.setAttribute("href", url);
      });
      // 格子は描いた絵の後ろに置く(コードの絵には入れない)。
      const grid = gridSize();
      if (grid > 1 && view.scale * grid >= 6) {
        const id = "dge-grid";
        const defs = svg.querySelector("defs") || svg.insertBefore(svgEl("defs"), svg.firstChild);
        const pattern = svgEl("pattern", { id, width: grid, height: grid, patternUnits: "userSpaceOnUse" });
        pattern.append(svgEl("circle", { cx: 0, cy: 0, r: 0.9 / view.scale, class: "dge-grid-dot" }));
        defs.append(pattern);
        svg.insertBefore(svgEl("rect", { x: view.x, y: view.y, width: rect.width / view.scale, height: rect.height / view.scale, fill: "url(#" + id + ")" }), defs.nextSibling);
      }
      // 塗りの無い形も、内側のどこを押しても選べるようにする(ブラウザは塗りの無い所を押した所として数えない。Google スライドは塗りを
      // 透明にしても内側で選べるので、それに合わせた。ユーザー指示 2026-12-11)。図形は形そのものを押せるようにし、形を描かないことのある
      // 文字と引き出し線は枠の内側に見えない四角を敷く(回転は g に付いているので、g の中に置けば一緒に回る)。手描きの線は線の上だけ。
      for (const b of laid.boxes.values()) {
        if (b.shape === "pen" || b.shape === "marker") continue;
        const g = svg.querySelector('g[data-diagram-id="' + CSS.escape(b.id) + '"]');
        if (!g) continue;
        if (b.shape === "callout" || b.shape === "text") g.insertBefore(svgEl("rect", { x: b.x, y: b.y, width: b.w, height: b.h, class: "dge-box-hit" }), g.firstChild);
        else g.querySelectorAll(":scope > rect, :scope > ellipse, :scope > circle, :scope > polygon, :scope > path").forEach((shape) => { shape.style.pointerEvents = "all"; });
      }
      // 線は細くて押しにくいので、太い見えない線を重ねて当たりを広げる。
      svg.querySelectorAll("g[data-diagram-line] > path:first-child, g[data-callout-leader] > path:first-child").forEach((path) => {
        const hit = svgEl("path", { d: path.getAttribute("d"), class: "dge-line-hit" });
        hit.style.strokeWidth = String(12 / view.scale);
        path.parentNode.append(hit);
      });
      // 端の形(矢印など)はブラウザが押した所として数えないので、形のある所に見えない丸を重ねる(矢印の三角の横を押しても選べなかった。ユーザー指摘 2026-12-11)。
      for (const line of laid.lines) {
        const g = svg.querySelector('g[data-diagram-line="' + CSS.escape(line.id) + '"]');
        if (!g || !line.points || line.points.length < 2) continue;
        const width = line.width ?? 1.5;
        const size = D().markerSize(width);
        for (const [kind, p, q] of [[line.start, line.points[0], line.points[1]], [line.end, line.points[line.points.length - 1], line.points[line.points.length - 2]]]) {
          if (!kind || kind === "none") continue;
          const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
          // 丸・白抜きの丸・四角は線の端が中心、ほかの形は端から手前に形がある。
          const back = ["dot", "circle", "box"].includes(kind) ? 0 : Math.min(size * 0.5, d / 2);
          g.append(svgEl("circle", { cx: p.x + ((q.x - p.x) * back) / d, cy: p.y + ((q.y - p.y) * back) / d, r: size * 0.6, class: "dge-line-hit-end" }));
        }
      }
      paintOverlay();
      paintState();
      hideEditedText();
    }

    function paintOverlay(guides = []) {
      if (!svg) return;
      svg.querySelector(".dge-overlay")?.remove();
      const g = svgEl("g", { class: "dge-overlay" });
      const px = 1 / view.scale;
      const { boxes, lines } = layout();
      for (const id of selection) {
        const b = boxes.get(id);
        if (b) {
          // 回した図形は、枠と取っ手も同じだけ回す。
          const frame = b.rotate ? svgEl("g", { transform: "rotate(" + b.rotate + " " + (b.x + b.w / 2) + " " + (b.y + b.h / 2) + ")" }) : g;
          if (frame !== g) g.append(frame);
          if (b.shape === "callout" && selection.size === 1) {
            const geo = D().calloutGeometry(b, boxes);
            if (geo.target) g.append(svgEl("circle", { cx: geo.target.x, cy: geo.target.y, r: 5 * px, class: "dge-end", "data-callout-to": id, "stroke-width": px }));
          }
          if (cropping === id) paintCrop(frame, b, px);
          else {
            frame.append(svgEl("rect", { x: b.x - 3 * px, y: b.y - 3 * px, width: b.w + 6 * px, height: b.h + 6 * px, class: "dge-sel", "stroke-width": px }));
            if (selection.size === 1) {
              for (const [hx, hy, name] of handlesOf(b)) {
                frame.append(svgEl("rect", { x: hx - HANDLE_PX * px / 2, y: hy - HANDLE_PX * px / 2, width: HANDLE_PX * px, height: HANDLE_PX * px, class: "dge-handle", "data-handle": name, "stroke-width": px }));
              }
              // 回転の取っ手(PowerPoint と同じく上の辺の真ん中の上。ユーザー指示 2026-12-11)。引き出し線は矢印の先が決まった所を指すので回さない。
              if (b.shape !== "callout") {
                const top = b.y - 3 * px, knob = b.y - ROTATE_PX * px;
                frame.append(svgEl("line", { x1: b.x + b.w / 2, y1: top, x2: b.x + b.w / 2, y2: knob, class: "dge-rotate-stem", "stroke-width": px }));
                frame.append(svgEl("circle", { cx: b.x + b.w / 2, cy: knob, r: 6 * px, class: "dge-rotate", "data-handle": "rotate", "stroke-width": 1.5 * px }));
              }
            }
          }
        }
        const line = lines.find((l) => l.id === id);
        if (line?.points) {
          const pts = line.points;
          g.append(svgEl("polyline", { points: pts.map((p) => p.x + "," + p.y).join(" "), class: "dge-sel-line", "stroke-width": 2 * px }));
          g.append(svgEl("circle", { cx: pts[0].x, cy: pts[0].y, r: 5 * px, class: "dge-end", "data-end": "from", "stroke-width": px }));
          g.append(svgEl("circle", { cx: pts[pts.length - 1].x, cy: pts[pts.length - 1].y, r: 5 * px, class: "dge-end", "data-end": "to", "stroke-width": px }));
          if (line.via) {
            line.via.forEach((p, i) => g.append(svgEl("rect", { x: p.x - 4 * px, y: p.y - 4 * px, width: 8 * px, height: 8 * px, class: "dge-handle", "data-via": i, "stroke-width": px })));
          }
        }
      }
      const group = selection.size > 1 ? selectedGroup() : null;
      if (group) {
        const b = boundsOf([...selection]);
        if (b) {
          g.append(svgEl("rect", { x: b.x - 6 * px, y: b.y - 6 * px, width: b.w + 12 * px, height: b.h + 12 * px, class: "dge-group", "stroke-width": px }));
          for (const [hx, hy, name] of handlesOf(b)) {
            g.append(svgEl("rect", { x: hx - HANDLE_PX * px / 2, y: hy - HANDLE_PX * px / 2, width: HANDLE_PX * px, height: HANDLE_PX * px, class: "dge-handle", "data-handle": name, "stroke-width": px }));
          }
        }
      }
      // つなぐ点: 線を引く道具のときと、選んだ図形の辺の真ん中に出す。そこから引けば矢印になる。
      // グループを選んでいるときは、外枠の取っ手と重ならないよう、中の図形のつなぐ点を出さない。
      const hoverIds = new Set(group ? [] : selection);
      if (drag?.hoverBox) hoverIds.add(drag.hoverBox);
      if (hoverBox) hoverIds.add(hoverBox);
      for (const id of hoverIds) {
        const b = boxes.get(id);
        if (!b || b.shape === "text" || b.shape === "callout" || id === cropping) continue;
        // 1つだけ選んだ図形は辺の真ん中に大きさを変える取っ手が出るので、つなぐ点は辺から外へずらして重ねない(重なると取っ手を押せなかった)。
        const out = selection.size === 1 && selection.has(id) ? 16 * px : 0;
        for (const side of D().SIDES) {
          const p = D().sidePoint(b, side);
          const d = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }[side];
          g.append(svgEl("circle", { cx: p.x + d[0] * out, cy: p.y + d[1] * out, r: 4 * px, class: "dge-port", "data-port": id + "." + side, "stroke-width": px }));
        }
      }
      for (const guide of guides) g.append(svgEl("line", { ...guide, class: "dge-guide", "stroke-width": px }));
      if (drag?.marquee) {
        const m = drag.marquee;
        g.append(svgEl("rect", { x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1), width: Math.abs(m.x1 - m.x0), height: Math.abs(m.y1 - m.y0), class: "dge-marquee" + (drag.kind === "marquee" && m.crossing ? " is-crossing" : ""), "stroke-width": px, ...(drag.kind === "marquee" && m.crossing ? { "stroke-dasharray": 5 * px + " " + 3 * px } : {}) }));
      }
      if (drag?.kind === "draw" && drag.points.length > 1) {
        const look = inkLook(drag.tool, inkSettings[drag.tool]);
        const ink = svgEl("polyline", { points: drag.points.map((q) => q.x + "," + q.y).join(" "), class: "dge-ink", stroke: look.stroke, "stroke-width": look.width });
        ink.style.mixBlendMode = look.blend;
        g.append(ink);
      }
      if (drag?.preview) {
        const p = drag.preview;
        g.append(svgEl("line", { x1: p.x0, y1: p.y0, x2: p.x1, y2: p.y1, class: "dge-guide", "stroke-width": 1.5 * px }));
      }
      if (drag?.snapTarget) {
        const t = drag.snapTarget;
        g.append(svgEl("circle", { cx: t.x, cy: t.y, r: 6 * px, class: "dge-snap", "stroke-width": 2 * px }));
      }
      svg.append(g);
    }

    // 切り抜いている間: 切り抜いた外の部分を薄く見せ、切り抜きの枠に取っ手を出す。
    function paintCrop(frame, b, px) {
      const full = fullImageRect(b);
      const url = b.file ? options.imageUrl?.(b.file) : null;
      if (url) {
        const clip = svgEl("clipPath", { id: "dge-crop-clip" });
        clip.append(svgEl("path", { d: "M" + full.x + " " + full.y + "h" + full.w + "v" + full.h + "h" + -full.w + "z M" + b.x + " " + b.y + "h" + b.w + "v" + b.h + "h" + -b.w + "z", "clip-rule": "evenodd" }));
        frame.append(clip);
        frame.append(svgEl("image", { href: url, x: full.x, y: full.y, width: full.w, height: full.h, preserveAspectRatio: "none", class: "dge-crop-outside", "clip-path": "url(#dge-crop-clip)" }));
      }
      frame.append(svgEl("rect", { x: full.x, y: full.y, width: full.w, height: full.h, class: "dge-crop-full", "stroke-width": px }));
      frame.append(svgEl("rect", { x: b.x, y: b.y, width: b.w, height: b.h, class: "dge-crop-frame", "stroke-width": 1.5 * px }));
      for (const [hx, hy, name] of handlesOf(b)) {
        frame.append(svgEl("rect", { x: hx - 5 * px, y: hy - 5 * px, width: 10 * px, height: 10 * px, class: "dge-crop-handle", "data-crop": name, "stroke-width": px }));
      }
    }

    function startCrop(id) {
      const b = boxesById().get(id);
      if (!b || b.shape !== "image" || !b.file) return;
      finishTextEdit();
      selection = new Set([id]);
      cropping = id;
      notice = "トリミング: 黒い取っ手で範囲を変え、中をドラッグで動かす。Enter か外を押して終える";
      paint();
    }
    function endCrop() {
      if (!cropping) return;
      cropping = null;
      notice = "";
      paint();
    }

    function handlesOf(b) {
      const { x, y, w, h } = b;
      return [[x, y, "nw"], [x + w / 2, y, "n"], [x + w, y, "ne"], [x + w, y + h / 2, "e"], [x + w, y + h, "se"], [x + w / 2, y + h, "s"], [x, y + h, "sw"], [x, y + h / 2, "w"]];
    }

    function paintState() {
      if (cropping && !(selection.size === 1 && selection.has(cropping) && itemById(cropping))) { cropping = null; notice = ""; }
      undoButton.disabled = historyIndex === 0;
      redoButton.disabled = historyIndex >= history.length - 1;
      gridButton.classList.toggle("is-on", gridSize() > 1);
      for (const [name, b] of toolButtons) b.classList.toggle("is-on", name === tool);
      const { problems } = D().parse(D().serialize(model));
      status.textContent = problems.length ? "エラー " + problems.length : notice;
      paintPane();
      paintContext();
      paintGroupButtons();
    }

    // ---- 座標 ----
    // 回した図形の中(回す前の向き)の座標と、キャンバスの座標を行き来する。c は回す中心、deg は回す角度。
    function turn(p, c, deg) {
      if (!deg) return { x: p.x, y: p.y };
      const r = (deg * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
      const dx = p.x - c.x, dy = p.y - c.y;
      return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
    }
    const middle = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    // 回した図形の、回す前の向きの四角 r を、もとの中心 c で回したときに同じ所へ来るよう、新しい左上を決める(図形は自分の中心で回るため)。
    function placeTurned(r, c, deg) {
      if (!deg) return r;
      const m = turn(middle(r), c, deg);
      return { x: m.x - r.w / 2, y: m.y - r.h / 2, w: r.w, h: r.h };
    }
    // 切り抜いた画像の、元の画像全体が載る四角(回す前の向き)。
    function fullImageRect(b) {
      if (!b.crop) return { x: b.x, y: b.y, w: b.w, h: b.h };
      const [cx, cy, cw, ch] = b.crop;
      const w = b.w / cw, h = b.h / ch;
      return { x: b.x - cx * w, y: b.y - cy * h, w, h };
    }
    function toModel(event) {
      const rect = svgHost.getBoundingClientRect();
      return { x: view.x + (event.clientX - rect.left) / view.scale, y: view.y + (event.clientY - rect.top) / view.scale };
    }
    const gridSize = () => model.canvas.grid ?? 10;
    const snapGrid = (v) => {
      const g = gridSize();
      return altHeld || g <= 1 ? Math.round(v) : Math.round(v / g) * g;
    };

    // ---- 変更と履歴 ----
    function commit() {
      notice = "";
      const code = D().serialize(model);
      canonicalizeIds(code);
      if (code === history[historyIndex]) { paint(); return; }
      history.splice(historyIndex + 1);
      history.push(code);
      historyIndex = history.length - 1;
      dirty = true;
      paint();
    }

    // 線の名前はコードに書かないので、読み直すと並びの順の番号になる。画面はコードを読み直して描くので、手もとの名前もその番号にそろえる
    // (そろえないと、線を消したり戻したりしたあとに、押した線の名前が手もとに無く、選べなかった)。
    function canonicalizeIds(code) {
      const next = D().parseRaw(code).model;
      if (next.items.length !== model.items.length) return;
      const rename = new Map(model.items.map((item, i) => [item.id, next.items[i].id]));
      if ([...rename].every(([a, b]) => a === b)) return;
      model.items.forEach((item, i) => { item.id = next.items[i].id; });
      selection = new Set([...selection].map((id) => rename.get(id) ?? id));
      if (editingText) editingText.id = rename.get(editingText.id) ?? editingText.id;
    }
    function restore(code) {
      const ids = [...selection];
      model = D().parseRaw(code).model;
      model.canvas = model.canvas || {};
      const known = new Set(model.items.map((item) => item.id));
      selection = new Set(ids.filter((id) => known.has(id)));
      if (!model.items.some((item) => startsWith(pathOf(item), entered) && pathOf(item).length > entered.length)) entered = [];
      dirty = true;
      paint();
    }
    function undo() { if (historyIndex > 0) restore(history[--historyIndex]); }
    function redo() { if (historyIndex < history.length - 1) restore(history[++historyIndex]); }

    let serial = 0;
    function freshId(prefix) {
      const used = new Set(model.items.map((item) => item.id));
      let id;
      do id = prefix + ++serial; while (used.has(id));
      return id;
    }
    const itemById = (id) => model.items.find((item) => item.id === id);

    // ---- グループ ----
    const pathOf = (item) => item?.group || [];
    const startsWith = (path, prefix) => prefix.every((name, i) => path[i] === name);
    // 今の段(entered)から見た、その図形の入っているまとまり(1段下のグループ)。グループに入っていなければ null。
    function unitOf(id) {
      const path = pathOf(itemById(id));
      return startsWith(path, entered) && path.length > entered.length ? path.slice(0, entered.length + 1) : null;
    }
    const membersOf = (groupPath) => model.items.filter((item) => startsWith(pathOf(item), groupPath)).map((item) => item.id);
    function unitIds(id) {
      const group = unitOf(id);
      return group ? membersOf(group) : [id];
    }
    // 選んでいるのが、ちょうど1つのグループ(今の段のまとまり)なら、その名前の列。
    function selectedGroup() {
      const ids = [...selection];
      const group = ids.length ? unitOf(ids[0]) : null;
      if (!group) return null;
      const members = membersOf(group);
      return members.length === selection.size && members.every((id) => selection.has(id)) ? group : null;
    }
    // 押した図形が今の段の外なら、いちばん外の段へ戻る。
    function leaveIfOutside(id) {
      if (startsWith(pathOf(itemById(id)), entered)) return;
      entered = [];
      selection = new Set([...selection].flatMap(unitIds));
    }
    function boundsOf(ids) {
      const boxes = boxesById();
      const { lines } = layout();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const add = (p) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); };
      for (const id of ids) {
        const b = boxes.get(id);
        if (b) { add(b); add({ x: b.x + b.w, y: b.y + b.h }); continue; }
        lines.find((l) => l.id === id)?.points?.forEach(add);
      }
      return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    const freshGroupName = (used) => {
      let name;
      do name = "g" + ++serial; while (used.has(name));
      used.add(name);
      return name;
    };

    const selectedItems = () => model.items.filter((item) => selection.has(item.id));
    const canGroup = () => new Set(selectedItems().map((item) => (unitOf(item.id) || ["#" + item.id]).join("\u0000"))).size >= 2;
    const canUngroup = () => selectedItems().some((item) => pathOf(item).length > entered.length);

    function groupSelection() {
      if (!canGroup()) return;
      const items = selectedItems();
      const name = freshGroupName(new Set(model.items.flatMap(pathOf)));
      for (const item of items) {
        const path = pathOf(item);
        item.group = [...entered, name, ...path.slice(entered.length)];
      }
      commit();
    }

    function ungroupSelection() {
      let changed = false;
      for (const item of model.items) {
        if (!selection.has(item.id)) continue;
        const path = pathOf(item);
        if (path.length <= entered.length) continue;
        const next = [...path.slice(0, entered.length), ...path.slice(entered.length + 1)];
        if (next.length) item.group = next;
        else delete item.group;
        changed = true;
      }
      if (changed) commit();
    }

    // 消したあとに1つしか残らないグループは解く(1つだけのまとまりは、選ぶたびに中へ入る手間が増えるだけなので)。
    function tidyGroups() {
      const key = (path, i) => path.slice(0, i + 1).join("\u0000");
      const count = new Map();
      for (const item of model.items) pathOf(item).forEach((_, i, path) => count.set(key(path, i), (count.get(key(path, i)) || 0) + 1));
      for (const item of model.items) {
        const path = pathOf(item);
        const next = path.filter((_, i) => count.get(key(path, i)) > 1);
        if (next.length === path.length) continue;
        if (next.length) item.group = next;
        else delete item.group;
      }
      if (!model.items.some((item) => startsWith(pathOf(item), entered) && pathOf(item).length > entered.length)) entered = [];
    }

    // ---- 道具 ----
    function setTool(name) {
      tool = name;
      // 置く道具を選んだら、選んでいたものは外す(上の帯に、次に置くものの設定を出すため。Google スライドと同じ)。
      if (name !== "select" && selection.size) { selection.clear(); entered = []; if (svg) paintOverlay(); }
      overlay.classList.toggle("is-drawing", name !== "select");
      paintState();
    }

    function setCodeMode(on) {
      if (!on && codeMode) applyCode();
      codeMode = on;
      codeArea.hidden = !on;
      codeProblems.hidden = !on;
      svgHost.hidden = on;
      codeButton.classList.toggle("is-on", on);
      if (on) {
        codeArea.value = D().serialize(model);
        paintCodeProblems();
        codeArea.focus();
      } else paint();
    }

    function applyCode() {
      // 見ただけで直していなければ、選んでいるものと入っているグループを残す。
      if (codeArea.value === D().serialize(model)) return;
      const { model: next } = D().parseRaw(codeArea.value);
      model = next;
      model.canvas = model.canvas || {};
      selection.clear();
      entered = [];
      // 書いたコードの形(注釈・並び)は、この画面では保てない。コードの形を残したいときは文書の中のコード欄で直す。
      commit();
    }

    function paintCodeProblems() {
      const { problems } = D().parse(codeArea.value);
      // 文を欄の直下に置かず span で包む。スクロールする欄の直下の文字は、不透明な背景の上に置けない(Issue #384。style.css の同じ規則)。
      codeProblems.replaceChildren(el("span", { text: problems.map((p) => p.line + " 行目: " + p.message).join("\n") }));
    }
    codeArea.addEventListener("input", paintCodeProblems);

    // ---- 吸い付き ----
    // つなぐ先: 図形の辺の近くなら、その辺の上の割合で(4分の1ごとに吸い付く)。図形の中なら図形そのもの(辺は自動)。
    function connectTarget(point, exclude, excludeLine) {
      const boxes = boxesById();
      const tol = SNAP_PX / view.scale;
      let best = null;
      // ほかの線の端の近くなら、その端にぴったり付ける(続けて引いた線が1本につながって見えるように。ユーザー指示 2026-12-11)。
      if (!altHeld) {
        let nearest = null;
        for (const l of layout().lines) {
          if (l.id === excludeLine || !l.points?.length) continue;
          for (const q of [l.points[0], l.points[l.points.length - 1]]) {
            const d = Math.hypot(q.x - point.x, q.y - point.y);
            if (d <= tol && (!nearest || d < nearest.d)) nearest = { d, q };
          }
        }
        if (nearest) return { end: { point: { x: nearest.q.x, y: nearest.q.y } }, x: nearest.q.x, y: nearest.q.y };
      }
      for (const b of [...boxes.values()].reverse()) {
        if (b.id === exclude || b.shape === "text" || b.shape === "callout") continue;
        const inside = point.x >= b.x - tol && point.x <= b.x + b.w + tol && point.y >= b.y - tol && point.y <= b.y + b.h + tol;
        if (!inside) continue;
        // 角・辺の真ん中・1/4 の近くならそこへ吸い付き、それ以外の辺の上なら落とした所の割合で付ける(Alt の間は吸い付かない。Issue #367)。
        const near = altHeld ? null : D().snapPoints(b)
          .map((s) => ({ s, d: Math.hypot(s.x - point.x, s.y - point.y) }))
          .filter((c) => c.d <= tol)
          .sort((p, q) => p.d - q.d)[0]?.s;
        const edge = D().outlinePointNear(b, point);
        const endAt = (s, at) => (at === 0.5 ? { id: b.id, side: s } : { id: b.id, side: s, at });
        if (near) {
          best = { end: endAt(near.side, near.at), x: near.x, y: near.y };
        } else if (edge && edge.d <= tol * 1.5) {
          best = { end: endAt(edge.side, edge.at), x: edge.x, y: edge.y };
        } else {
          // 中心につなぐのは、真ん中の 1/3(幅・高さとも)に入ったときだけ。それ以外の内側では図形につながず、置いた所に端を置く
          // (少しでも内側に入ると中心へ吸い付き、画像の上に線の端を置けなかった。ユーザー指示 2026-12-11)。
          const c = D().center(b);
          if (Math.abs(point.x - c.x) > b.w / 6 || Math.abs(point.y - c.y) > b.h / 6) continue;
          best = { end: { id: b.id }, x: c.x, y: c.y };
        }
        break;
      }
      if (altHeld) return best && best.end.side ? best : null;
      return best;
    }

    // 動かす図形の端・真ん中を、ほかの図形の端・真ん中にそろえる(ガイドの線を出す)。合わなければ格子へ。
    function alignMove(moving, dx, dy) {
      const boxes = boxesById();
      const tol = SNAP_PX / view.scale;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const id of moving) {
        const b = drag.start.get(id);
        if (!b) continue;
        x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
      }
      if (x0 === Infinity) return { dx, dy, guides: [] };
      const xs = [x0 + dx, (x0 + x1) / 2 + dx, x1 + dx];
      const ys = [y0 + dy, (y0 + y1) / 2 + dy, y1 + dy];
      const guides = [];
      let fx = null, fy = null;
      if (!altHeld) {
        for (const b of boxes.values()) {
          if (moving.has(b.id)) continue;
          const bx = [b.x, b.x + b.w / 2, b.x + b.w], by = [b.y, b.y + b.h / 2, b.y + b.h];
          for (const a of xs) for (const t of bx) if (Math.abs(a - t) <= tol && (fx === null || Math.abs(a - t) < Math.abs(fx.d))) fx = { d: t - a, t, b };
          for (const a of ys) for (const t of by) if (Math.abs(a - t) <= tol && (fy === null || Math.abs(a - t) < Math.abs(fy.d))) fy = { d: t - a, t, b };
        }
      }
      let ndx = dx, ndy = dy;
      if (fx) {
        ndx = dx + fx.d;
        guides.push({ x1: fx.t, x2: fx.t, y1: Math.min(y0 + ndy, fx.b.y) - 10, y2: Math.max(y1 + ndy, fx.b.y + fx.b.h) + 10 });
      } else ndx = snapGrid(x0 + dx) - x0;
      if (fy) {
        ndy = dy + fy.d;
        guides.push({ y1: fy.t, y2: fy.t, x1: Math.min(x0 + ndx, fy.b.x) - 10, x2: Math.max(x1 + ndx, fy.b.x + fy.b.w) + 10 });
      } else ndy = snapGrid(y0 + dy) - y0;
      return { dx: ndx, dy: ndy, guides };
    }

    // ---- マウス ----
    let hoverBox = null;
    let lastDown = null;
    let doubleId = null;
    function targetOf(event) {
      const node = event.target;
      if (!(node instanceof Element)) return {};
      const handle = node.getAttribute("data-handle");
      if (handle) return { handle };
      const crop = node.getAttribute("data-crop");
      if (crop) return { crop };
      const calloutTo = node.getAttribute("data-callout-to");
      if (calloutTo) return { calloutTo };
      const end = node.getAttribute("data-end");
      if (end) return { end };
      const via = node.getAttribute("data-via");
      if (via !== null) return { via: Number(via) };
      const port = node.getAttribute("data-port");
      if (port) return { port };
      const line = node.closest("[data-diagram-line]");
      if (line) return { line: line.getAttribute("data-diagram-line") };
      const box = node.closest("[data-diagram-id]");
      if (box) return { box: box.getAttribute("data-diagram-id") };
      return {};
    }

    // 中ボタンの自動スクロールは mousedown で始まるので、そこでも止める。
    svgHost.addEventListener("mousedown", (event) => { if (event.button === 1) event.preventDefault(); });
    svgHost.addEventListener("pointerdown", (event) => {
      if (event.button === 1 || (event.button === 0 && spaceHeld)) {
        // 中ボタンはブラウザの自動スクロールを止める(止めないとカーソルがスクロールの印になる。ユーザー指摘 2026-12-11)。動かす間はつかむ手のカーソル。
        event.preventDefault();
        svgHost.classList.add("is-panning");
        drag = { kind: "pan", sx: event.clientX, sy: event.clientY, vx: view.x, vy: view.y };
        svgHost.setPointerCapture(event.pointerId);
        return;
      }
      if (event.button !== 0) return;
      finishTextEdit();
      overlay.focus({ preventScroll: true });
      altHeld = event.altKey;
      const p = toModel(event);
      const hit = targetOf(event);
      // ダブルクリックは自分で見分ける(押すたびに絵を描き直して押した要素が消えるので、ブラウザは click も dblclick も出さない)。
      // 同じ図形・線を短い間にほぼ同じ所で2回押したら、離したときにその文字を直す(ユーザー指示 2026-12-09「PowerPoint のように、図形をダブルクリックしたら中の文字を直せるようにしたい」)。
      const hitId = tool === "select" && !event.shiftKey ? hit.box || hit.line : null;
      const now = performance.now();
      doubleId = hitId && lastDown?.id === hitId && now - lastDown.t < DOUBLE_MS && Math.hypot(event.clientX - lastDown.x, event.clientY - lastDown.y) < 6 ? hitId : null;
      lastDown = hitId && !doubleId ? { id: hitId, t: now, x: event.clientX, y: event.clientY } : null;
      svgHost.setPointerCapture(event.pointerId);
      const lineTool = TOOLS.find((t) => t.tool === tool && t.route);
      if (lineTool || hit.port) {
        const from = hit.port ? portEnd(hit.port) : connectTarget(p) || { end: { point: { x: snapGrid(p.x), y: snapGrid(p.y) } }, x: snapGrid(p.x), y: snapGrid(p.y) };
        drag = { kind: "newline", from, arrow: lineTool ? lineTool.arrow : true, route: lineTool ? lineTool.route : "ortho", preview: { x0: from.x, y0: from.y, x1: from.x, y1: from.y } };
        return;
      }
      const calloutTool = TOOLS.find((t) => t.tool === tool && t.leader);
      if (calloutTool) {
        const from = connectTarget(p) || { end: { point: { x: snapGrid(p.x), y: snapGrid(p.y) } }, x: snapGrid(p.x), y: snapGrid(p.y) };
        drag = { kind: "callout", leader: calloutTool.leader, from, preview: { x0: from.x, y0: from.y, x1: from.x, y1: from.y } };
        return;
      }
      if (hit.calloutTo) {
        drag = { kind: "calloutto", id: hit.calloutTo };
        return;
      }
      if (INK[tool]) {
        drag = { kind: "draw", tool, points: [p] };
        paintOverlay();
        return;
      }
      if (tool !== "select") {
        drag = { kind: "newbox", x0: snapGrid(p.x), y0: snapGrid(p.y), shape: tool };
        return;
      }
      if (cropping) {
        if (hit.crop) {
          const b = boxesById().get(cropping);
          drag = { kind: "crop", id: cropping, handle: hit.crop, b: { ...b }, full: fullImageRect(b) };
          return;
        }
        // 切り抜いている画像の上を押したら、切り抜く範囲を大きさを変えずに動かす(ユーザー指示 2026-12-11)。ほかを押したら終える。
        if (hit.box === cropping) {
          const b = boxesById().get(cropping);
          drag = { kind: "cropmove", id: cropping, p, b: { ...b }, full: fullImageRect(b) };
          return;
        }
        endCrop();
      }
      if (hit.handle === "rotate") {
        const id = [...selection][0];
        const b = boxesById().get(id);
        if (b) drag = { kind: "rotate", id, c: middle(b) };
        return;
      }
      if (hit.handle && selection.size > 1) {
        const ids = [...selection];
        const bounds = boundsOf(ids);
        const boxes = boxesById();
        const start = new Map();
        const points = new Map();
        for (const id of ids) {
          if (boxes.get(id)) start.set(id, { ...boxes.get(id) });
          const item = itemById(id);
          if (item?.kind === "line") points.set(id, { from: item.from.point ? { ...item.from.point } : null, to: item.to.point ? { ...item.to.point } : null, via: item.via?.map((v) => ({ ...v })) });
        }
        if (bounds) drag = { kind: "groupresize", handle: hit.handle, b: bounds, start, points };
        return;
      }
      if (hit.handle) {
        const id = [...selection][0];
        const b = boxesById().get(id);
        drag = { kind: "resize", id, handle: hit.handle, b: { ...b }, p };
        return;
      }
      if (hit.end) {
        const id = [...selection][0];
        drag = { kind: "end", id, end: hit.end };
        return;
      }
      if (hit.via !== undefined) {
        drag = { kind: "via", id: [...selection][0], index: hit.via };
        return;
      }
      if (hit.line || hit.box) leaveIfOutside(hit.line || hit.box);
      const enter = hit.line || hit.box ? pick(hit.line || hit.box, event.shiftKey) : null;
      if (hit.line && unitIds(hit.line).length > 1) {
        startMove(p, enter, hit.line);
        return;
      }
      if (hit.line) {
        const { lines } = layout();
        const line = lines.find((l) => l.id === hit.line);
        drag = { kind: "segment", id: hit.line, p, segment: nearestSegment(line?.points || [], p), shift: [...(itemById(hit.line)?.shift || [0])] };
        paint();
        return;
      }
      if (hit.box) {
        startMove(p, enter, hit.box);
        return;
      }
      if (!event.shiftKey) {
        selection.clear();
        entered = [];
      }
      drag = { kind: "marquee", marquee: { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, base: new Set(selection) };
      paint();
    });

    function portEnd(port) {
      const [id, side] = port.split(".");
      const b = boxesById().get(id);
      const p = D().sidePoint(b, side);
      return { end: { id, side }, x: p.x, y: p.y };
    }

    // 押した図形のまとまりを選ぶ。選んであるグループの図形をもう一度押したら、動かさずに離したときにそのグループの中へ入る(PowerPoint と同じ。ユーザー決定 2026-12-09)。
    function pick(id, shift) {
      const unit = unitIds(id);
      if (shift) {
        const all = unit.every((u) => selection.has(u));
        for (const u of unit) if (all) selection.delete(u); else selection.add(u);
        return null;
      }
      const group = unit.length > 1 ? selectedGroup() : null;
      if (!selection.has(id)) selection = new Set(unit);
      return group && selection.has(id) && startsWith(pathOf(itemById(id)), group) ? group : null;
    }

    function startMove(p, enter, id) {
      const boxes = boxesById();
      const start = new Map();
      for (const sid of selection) if (boxes.get(sid)) start.set(sid, { ...boxes.get(sid) });
      const points = new Map();
      for (const sid of selection) {
        const item = itemById(sid);
        if (item?.kind === "line") points.set(sid, { from: item.from.point ? { ...item.from.point } : null, to: item.to.point ? { ...item.to.point } : null, via: item.via?.map((v) => ({ ...v })) });
      }
      drag = { kind: "move", p, start, points, moved: false, enter, id };
      paint();
    }

    // 線分が四角に触れるか(端が中にある・四角の辺と交わる)。Liang-Barsky の切り取りで見る。
    function segmentTouchesRect(a, b, r) {
      let t0 = 0, t1 = 1;
      const dx = b.x - a.x, dy = b.y - a.y;
      for (const [p, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]]) {
        if (p === 0) { if (q < 0) return false; continue; }
        const t = q / p;
        if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
        else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
      return true;
    }

    function nearestSegment(points, p) {
      let best = 1, bestD = Infinity;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2));
        const d = Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
        if (d < bestD) { bestD = d; best = i; }
      }
      const a = points[best - 1], b = points[best];
      return { index: best, vertical: a && b ? Math.abs(a.x - b.x) < Math.abs(a.y - b.y) : true, count: points.length - 1 };
    }

    svgHost.addEventListener("pointermove", (event) => {
      altHeld = event.altKey;
      if (!drag) {
        const hit = targetOf(event);
        const next = hit.box && (tool === "select" || TOOLS.some((t) => t.tool === tool && t.route)) ? hit.box : null;
        if (next !== hoverBox) {
          hoverBox = next;
          paintOverlay();
        }
        return;
      }
      const p = toModel(event);
      if (drag.kind === "pan") {
        view.x = drag.vx - (event.clientX - drag.sx) / view.scale;
        view.y = drag.vy - (event.clientY - drag.sy) / view.scale;
        paint();
        return;
      }
      if (drag.kind === "move") {
        const raw = { x: p.x - drag.p.x, y: p.y - drag.p.y };
        if (!drag.moved && Math.hypot(raw.x, raw.y) * view.scale < 3) return;
        drag.moved = true;
        const moving = new Set(drag.start.keys());
        const { dx, dy, guides } = drag.start.size ? alignMove(moving, raw.x, raw.y) : { dx: snapGrid(raw.x), dy: snapGrid(raw.y), guides: [] };
        for (const [id, b] of drag.start) {
          const item = itemById(id);
          item.x = Math.round(b.x + dx);
          item.y = Math.round(b.y + dy);
        }
        for (const [id, start] of drag.points) {
          const item = itemById(id);
          if (start.from) item.from = { point: { x: start.from.x + dx, y: start.from.y + dy } };
          if (start.to) item.to = { point: { x: start.to.x + dx, y: start.to.y + dy } };
          if (start.via) item.via = start.via.map((v) => ({ x: v.x + dx, y: v.y + dy }));
        }
        paint();
        paintOverlay(guides);
        return;
      }
      if (drag.kind === "resize") {
        const item = itemById(drag.id);
        let { x, y, w, h } = drag.b;
        // 回した図形は、回す前の向きで大きさを変える(格子は回した向きと合わないので使わない)。
        const deg = drag.b.rotate || 0;
        const c0 = middle(drag.b);
        const q = deg ? turn(p, c0, -deg) : { x: snapGrid(p.x), y: snapGrid(p.y) };
        if (drag.handle.includes("e")) w = Math.max(4, q.x - x);
        if (drag.handle.includes("s")) h = Math.max(4, q.y - y);
        if (drag.handle.includes("w")) { w = Math.max(4, x + w - q.x); x = x + drag.b.w - w; }
        if (drag.handle.includes("n")) { h = Math.max(4, y + h - q.y); y = y + drag.b.h - h; }
        // 画像は縦横の比を保ち、Shift で自由にする(PowerPoint と同じ)。ほかの図形は Shift で比を保つ。
        const keep = drag.b.shape === "image" ? !event.shiftKey : event.shiftKey;
        if (keep && drag.b.w && drag.b.h) {
          const ratio = drag.b.w / drag.b.h;
          if (drag.handle === "e" || drag.handle === "w") h = w / ratio;
          else if (drag.handle === "n" || drag.handle === "s") w = h * ratio;
          else if (w / h > ratio) w = h * ratio; else h = w / ratio;
          if (drag.handle.includes("w")) x = drag.b.x + drag.b.w - w;
          if (drag.handle.includes("n")) y = drag.b.y + drag.b.h - h;
        }
        const r = placeTurned({ x, y, w, h }, c0, deg);
        Object.assign(item, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
        paint();
        return;
      }
      if (drag.kind === "rotate") {
        const item = itemById(drag.id);
        let deg = (Math.atan2(p.y - drag.c.y, p.x - drag.c.x) * 180) / Math.PI + 90;
        if (event.shiftKey) deg = Math.round(deg / 15) * 15;
        else {
          const near = Math.round(deg / 90) * 90;
          if (!altHeld && Math.abs(deg - near) <= ROTATE_SNAP_DEG) deg = near;
        }
        deg = Math.round((((deg % 360) + 540) % 360 - 180) * 10) / 10;
        if (deg === -180) deg = 180;
        if (deg) item.rotate = deg; else delete item.rotate;
        notice = "回転 " + Math.round(deg) + "°";
        paint();
        return;
      }
      if (drag.kind === "callout") {
        drag.preview.x1 = snapGrid(p.x);
        drag.preview.y1 = snapGrid(p.y);
        paintOverlay();
        return;
      }
      if (drag.kind === "calloutto") {
        const item = itemById(drag.id);
        const target = connectTarget(p, drag.id);
        drag.snapTarget = target;
        item.to = target ? target.end : { point: { x: snapGrid(p.x), y: snapGrid(p.y) } };
        paint();
        return;
      }
      if (drag.kind === "draw") {
        const last = drag.points[drag.points.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) * view.scale < 2) return;
        drag.points.push(p);
        paintOverlay();
        return;
      }
      if (drag.kind === "cropmove") {
        const item = itemById(drag.id);
        const b0 = drag.b, full = drag.full;
        const deg = b0.rotate || 0;
        const c0 = middle(b0);
        const a = turn(drag.p, c0, -deg), q = turn(p, c0, -deg);
        const x = Math.min(full.x + full.w - b0.w, Math.max(full.x, b0.x + q.x - a.x));
        const y = Math.min(full.y + full.h - b0.h, Math.max(full.y, b0.y + q.y - a.y));
        const crop = D().cropOf([(x - full.x) / full.w, (y - full.y) / full.h, b0.w / full.w, b0.h / full.h]);
        if (!crop) return;
        item.crop = crop;
        const r = placeTurned({ x, y, w: b0.w, h: b0.h }, c0, deg);
        Object.assign(item, { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10 });
        paint();
        return;
      }
      if (drag.kind === "crop") {
        const item = itemById(drag.id);
        const b0 = drag.b, full = drag.full;
        const deg = b0.rotate || 0;
        const c0 = middle(b0);
        const q = turn(p, c0, -deg);
        let x0 = b0.x, y0 = b0.y, x1 = b0.x + b0.w, y1 = b0.y + b0.h;
        const min = 8 / view.scale;
        if (drag.handle.includes("w")) x0 = Math.min(x1 - min, Math.max(full.x, q.x));
        if (drag.handle.includes("e")) x1 = Math.max(x0 + min, Math.min(full.x + full.w, q.x));
        if (drag.handle.includes("n")) y0 = Math.min(y1 - min, Math.max(full.y, q.y));
        if (drag.handle.includes("s")) y1 = Math.max(y0 + min, Math.min(full.y + full.h, q.y));
        const crop = D().cropOf([(x0 - full.x) / full.w, (y0 - full.y) / full.h, (x1 - x0) / full.w, (y1 - y0) / full.h]);
        if (!crop) return;
        if (crop[0] <= 0.0005 && crop[1] <= 0.0005 && crop[2] >= 0.9995 && crop[3] >= 0.9995) delete item.crop;
        else item.crop = crop;
        const r = placeTurned({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, c0, deg);
        Object.assign(item, { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.w * 10) / 10, h: Math.round(r.h * 10) / 10 });
        paint();
        return;
      }
      if (drag.kind === "groupresize") {
        const b0 = drag.b;
        let { x, y, w, h } = b0;
        const px = snapGrid(p.x), py = snapGrid(p.y);
        if (drag.handle.includes("e")) w = Math.max(4, px - x);
        if (drag.handle.includes("s")) h = Math.max(4, py - y);
        if (drag.handle.includes("w")) { w = Math.max(4, x + w - px); x = x + b0.w - w; }
        if (drag.handle.includes("n")) { h = Math.max(4, y + h - py); y = y + b0.h - h; }
        if (event.shiftKey && b0.w && b0.h) {
          const ratio = b0.w / b0.h;
          if (w / h > ratio) w = h * ratio; else h = w / ratio;
          if (drag.handle.includes("w")) x = b0.x + b0.w - w;
          if (drag.handle.includes("n")) y = b0.y + b0.h - h;
        }
        // 幅や高さが 0 のまとまり(縦や横に並べた線だけなど)は、その向きには伸ばさない。
        const sx = b0.w ? w / b0.w : 1, sy = b0.h ? h / b0.h : 1;
        const mx = (v) => Math.round(x + (v - b0.x) * sx), my = (v) => Math.round(y + (v - b0.y) * sy);
        for (const [id, b] of drag.start) {
          const item = itemById(id);
          const nx = mx(b.x), ny = my(b.y);
          Object.assign(item, { x: nx, y: ny, w: Math.max(1, mx(b.x + b.w) - nx), h: Math.max(1, my(b.y + b.h) - ny) });
        }
        const point = (q) => ({ x: mx(q.x), y: my(q.y) });
        for (const [id, start] of drag.points) {
          const item = itemById(id);
          if (start.from) item.from = { point: point(start.from) };
          if (start.to) item.to = { point: point(start.to) };
          if (start.via) item.via = start.via.map(point);
        }
        paint();
        return;
      }
      if (drag.kind === "segment") {
        const item = itemById(drag.id);
        if (!item || item.via || drag.segment.count < 3) return;
        const delta = drag.segment.vertical ? p.x - drag.p.x : p.y - drag.p.y;
        const shift = [...drag.shift];
        shift[0] = altHeld ? Math.round((shift[0] || 0) + delta) : snapGrid((shift[0] || 0) + delta);
        item.shift = shift[0] ? shift : undefined;
        paint();
        return;
      }
      if (drag.kind === "via") {
        const item = itemById(drag.id);
        item.via[drag.index] = { x: snapGrid(p.x), y: snapGrid(p.y) };
        paint();
        return;
      }
      if (drag.kind === "end") {
        const item = itemById(drag.id);
        const target = connectTarget(p, undefined, drag.id);
        drag.snapTarget = target;
        item[drag.end] = target ? target.end : { point: { x: snapGrid(p.x), y: snapGrid(p.y) } };
        paint();
        return;
      }
      if (drag.kind === "newline") {
        const target = connectTarget(p, drag.from.end.id);
        drag.snapTarget = target;
        drag.hoverBox = target?.end.id || null;
        drag.preview.x1 = target ? target.x : snapGrid(p.x);
        drag.preview.y1 = target ? target.y : snapGrid(p.y);
        paintOverlay();
        return;
      }
      if (drag.kind === "newbox") {
        drag.x1 = snapGrid(p.x);
        drag.y1 = snapGrid(p.y);
        drag.marquee = { x0: drag.x0, y0: drag.y0, x1: drag.x1, y1: drag.y1 };
        paintOverlay();
        return;
      }
      if (drag.kind === "marquee") {
        drag.marquee.x1 = p.x;
        drag.marquee.y1 = p.y;
        const m = drag.marquee;
        const rx0 = Math.min(m.x0, m.x1), rx1 = Math.max(m.x0, m.x1), ry0 = Math.min(m.y0, m.y1), ry1 = Math.max(m.y0, m.y1);
        // 右から左へ囲むと、枠に触れたものも選ぶ(ユーザー指示 2026-12-09。向きの決まりは CAD と同じ: 左から右は全部入ったものだけ)。
        const crossing = m.x1 < m.x0;
        m.crossing = crossing;
        selection = new Set(drag.base);
        const { boxes, lines } = layout();
        const rect = { x0: rx0, y0: ry0, x1: rx1, y1: ry1 };
        const inside = new Set();
        for (const b of boxes.values()) {
          const hit = crossing
            ? b.x <= rx1 && b.x + b.w >= rx0 && b.y <= ry1 && b.y + b.h >= ry0
            : b.x >= rx0 && b.y >= ry0 && b.x + b.w <= rx1 && b.y + b.h <= ry1;
          if (hit) inside.add(b.id);
        }
        for (const l of lines) {
          const pts = l.points || [];
          const hit = crossing
            ? pts.some((q, i) => i > 0 && segmentTouchesRect(pts[i - 1], q, rect))
            : pts.length > 0 && pts.every((q) => q.x >= rx0 && q.x <= rx1 && q.y >= ry0 && q.y <= ry1);
          if (hit) inside.add(l.id);
        }
        // 全部入ったものだけを選ぶときは、グループも全部が入ったときだけ選ぶ(一部だけ選ぶと、動かしたときにグループが崩れて見える)。
        // 触れたものを選ぶときは、1つでも触れたグループを丸ごと選ぶ。
        for (const id of [...inside]) {
          const unit = unitIds(id);
          if (crossing || unit.every((u) => inside.has(u))) unit.forEach((u) => selection.add(u));
        }
        paintOverlay();
      }
    });

    svgHost.addEventListener("pointerup", (event) => {
      const edit = doubleId;
      doubleId = null;
      if (!drag) return;
      const p = toModel(event);
      const done = drag;
      drag = null;
      if (done.kind === "newbox") {
        const shape = done.shape;
        const def = shape === "text" ? { w: 80, h: 30 } : shape === "person" ? { w: 40, h: 70 } : shape === "frame" ? { w: 300, h: 200 } : { w: 120, h: 50 };
        const x1 = done.x1 ?? done.x0, y1 = done.y1 ?? done.y0;
        const big = Math.abs(x1 - done.x0) >= 8 && Math.abs(y1 - done.y0) >= 8;
        const item = {
          kind: "box", id: freshId(shape === "text" ? "t" : "s"), shape,
          x: big ? Math.min(done.x0, x1) : done.x0 - snapGrid(def.w / 2), y: big ? Math.min(done.y0, y1) : done.y0 - snapGrid(def.h / 2),
          w: big ? Math.abs(x1 - done.x0) : def.w, h: big ? Math.abs(y1 - done.y0) : def.h,
        };
        if (shape === "text") item.text = "文字";
        if (shape === "frame") item.text = "囲み";
        model.items.push(item);
        selection = new Set([item.id]);
        setTool("select");
        commit();
        if (shape === "text") startTextEdit(item.id);
        return;
      }
      if (done.kind === "callout") {
        const end = { x: snapGrid(p.x), y: snapGrid(p.y) };
        if (Math.hypot(end.x - done.from.x, end.y - done.from.y) * view.scale < 6) { paint(); return; }
        // 文字の枠は、離した所が水平な線の、矢印の側の端になるように置く。
        const w = 120, h = 28;
        const left = done.from.x < end.x;
        const x = done.leader === "side" ? (left ? end.x + 40 : end.x - 40 - w) : (left ? end.x : end.x - w);
        const y = done.leader === "side" ? end.y - h / 2 : end.y - h;
        const item = { kind: "box", id: freshId("c"), shape: "callout", leader: done.leader, to: done.from.end, x: Math.round(x), y: Math.round(y), w, h, text: "説明" };
        model.items.push(item);
        selection = new Set([item.id]);
        setTool("select");
        commit();
        startTextEdit(item.id);
        return;
      }
      if (done.kind === "draw") {
        const points = simplify(done.points, 1 / view.scale);
        if (points.length < 2) { paint(); return; }
        const xs = points.map((q) => q.x), ys = points.map((q) => q.y);
        const x0 = Math.min(...xs), y0 = Math.min(...ys);
        const w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0);
        const item = {
          kind: "box", id: freshId("p"), shape: done.tool, x: Math.round(x0 * 10) / 10, y: Math.round(y0 * 10) / 10, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10,
          path: points.map((q) => ({ x: Math.round(((q.x - x0) / w) * 1000) / 1000, y: Math.round(((q.y - y0) / h) * 1000) / 1000 })),
          ...Object.fromEntries(Object.entries(inkSettings[done.tool]).filter(([, v]) => v !== undefined)),
        };
        model.items.push(item);
        // 続けて何本も引くことが多いので、ペンの道具のままにする(Esc か V で選ぶ道具へ)。
        commit();
        return;
      }
      if (done.kind === "newline") {
        const target = connectTarget(p, done.from.end.id);
        const to = target ? target.end : { point: { x: snapGrid(p.x), y: snapGrid(p.y) } };
        const fromPt = { x: done.from.x, y: done.from.y };
        const toPt = target ? { x: target.x, y: target.y } : to.point;
        if (Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y) * view.scale < 6) { paint(); return; }
        const item = { kind: "line", id: freshId("l"), from: done.from.end, to, end: done.arrow ? "arrow" : "none" };
        // カギ線は、両端とも図形に付いていなくてもカギ線のまま引く(直線にすると、あとで図形につないでも直線のままになった。ユーザー指摘 2026-12-11)。
        if (done.route !== "ortho") item.route = done.route;
        model.items.push(item);
        selection = new Set([item.id]);
        setTool("select");
        commit();
        return;
      }
      if (done.kind === "move" && !done.moved && done.enter) {
        entered = done.enter;
        selection = new Set(unitIds(done.id));
      }
      if (done.kind === "marquee" || (done.kind === "move" && !done.moved)) {
        paint();
        // 画像はダブルクリックしても文字を直さない(ユーザー指示 2026-12-11「画像に文字を書く状態は要らない」)。
        if (edit && done.kind === "move" && boxesById().get(edit)?.shape !== "image") startTextEdit(edit);
        return;
      }
      if (done.kind === "pan") { svgHost.classList.remove("is-panning"); return; }
      if (done.kind === "rotate") notice = "";
      commit();
      if (edit && done.kind === "segment") startTextEdit(edit);
    });

    // ---- 右クリックのメニュー ----
    // グループ化・グループ解除を右クリックからも選べるようにする(ユーザー指示 2026-12-09。Issue #366)。見た目は表のメニューと同じ部品。
    let menu = null;
    let menuAnchor = null;
    function closeMenu() {
      menu?.remove();
      menu = null;
      menuAnchor?.setAttribute("aria-expanded", "false");
      menuAnchor = null;
    }
    function openMenu(x, y) {
      closeMenu();
      const entries = [
        // 右の欄の「消す」をなくしたので、右クリックから消せるようにする(Google スライドの右クリックと同じ)。
        { key: "delete", label: "削除", hint: "Delete", disabled: !selection.size, run: () => removeSelection() },
        null,
        { key: "group", label: "グループ化", hint: "Ctrl+G", disabled: !canGroup(), run: groupSelection },
        { key: "ungroup", label: "グループ解除", hint: "Ctrl+Shift+G", disabled: !canUngroup(), run: ungroupSelection },
        null,
        // 重なりの順(ユーザー指示 2026-12-09)。名前とキーは PowerPoint に合わせる。
        { key: "front", label: "最前面へ移動", hint: "Ctrl+Shift+]", disabled: !selection.size, run: () => reorder(1) },
        { key: "forward", label: "前面へ移動", hint: "Ctrl+]", disabled: !selection.size, run: () => reorderStep(1) },
        { key: "backward", label: "背面へ移動", hint: "Ctrl+[", disabled: !selection.size, run: () => reorderStep(-1) },
        { key: "back", label: "最背面へ移動", hint: "Ctrl+Shift+[", disabled: !selection.size, run: () => reorder(-1) },
      ];
      // 画像と、その上に重ねた図形をまとめて選んだら、画像に描き込める(ユーザー指示 2026-12-11「画像と図形を両方選んで、右クリックで焼き込めるようにしたい」)。
      if (bakeTarget()) entries.push(null, { key: "bake", label: "画像に焼き込む", hint: "", run: () => bakeIntoImage() });
      // 形の変更は右クリックから(Google スライドの「図形を変更」と同じ所。右の欄に形の一覧を並べると、上の帯の「図形 ▾」と同じものが
      // 2か所になり冗長だった。ユーザー指示 2026-12-11)。中身を持つ形(CONTENT_SHAPES)は出さない。
      const changeable = [...selection].map((id) => boxesById().get(id)).filter(Boolean);
      if (changeable.length && changeable.every((b) => !D().CONTENT_SHAPES.includes(b.shape))) {
        entries.push(null, { key: "change-shape", label: "図形を変更", hint: "▸", run: () => openShapeMenu(x, y) });
      }
      // 切り抜きはあまり使わないので、ダブルクリックではなく右クリックから入る(ユーザー指示 2026-12-11)。
      const only = selection.size === 1 ? boxesById().get([...selection][0]) : null;
      if (only?.shape === "image" && only.file) entries.push(null, { key: "crop", label: cropping ? "トリミングを終える" : "トリミング", hint: "", run: () => (cropping ? endCrop() : startCrop(only.id)) });
      // 線を選んでいるときは、PowerPoint の「コネクタの種類」と同じ3つを出す(ユーザー指示 2026-12-10)。
      const lines = model.items.filter((item) => item.kind === "line" && selection.has(item.id));
      if (lines.length) {
        entries.push(null);
        for (const [route, label] of [["straight", "直線コネクタ"], ["ortho", "カギ線コネクタ"], ["curve", "曲線コネクタ"]]) {
          entries.push({
            key: "route-" + route, label, hint: "", checked: lines.every((line) => (line.route || "ortho") === route),
            run: () => { lines.forEach((line) => { if (route === "ortho") delete line.route; else line.route = route; }); commit(); },
          });
        }
      }
      menu = el("div", { class: "popover table-tool-menu dge-menu", role: "menu", "aria-label": "図形の操作" });
      for (const entry of entries) {
        if (!entry) { menu.append(el("div", { class: "menu-separator", role: "separator" })); continue; }
        menu.append(el("button", {
          type: "button", class: "menu-item table-tool-menu-item" + (entry.checked ? " active" : ""), role: entry.checked === undefined ? "menuitem" : "menuitemradio",
          "aria-checked": entry.checked === undefined ? undefined : String(entry.checked), "data-key": entry.key, disabled: entry.disabled,
          onclick: () => { closeMenu(); entry.run(); },
        }, [el("span", { class: "table-tool-menu-check", text: entry.checked ? "✓" : "" }), el("span", { class: "table-tool-menu-label", text: entry.label }), el("span", { class: "table-tool-menu-hint", text: entry.hint })]));
      }
      overlay.append(menu);
      placeMenu(menu, x, y);
    }
    function openShapeMenu(x, y) {
      closeMenu();
      const boxes = [...selection].map(itemById).filter((item) => item?.kind === "box");
      menu = el("div", { class: "popover dge-menu dge-shape-menu", role: "menu", "aria-label": "図形を変更" });
      menu.append(...toolGrid(TOOL_GROUPS[0].sections, (name) => {
        const t = toolOf(name);
        const b = el("button", { type: "button", class: "dge-tool" + (boxes.every((x) => D().resolvedBox(x, model.styles).shape === name) ? " is-on" : ""), role: "menuitemradio", title: t.label, "aria-label": t.label,
          onclick: () => { closeMenu(); boxes.forEach((item) => { item.shape = name; }); commit(); } });
        b.innerHTML = iconSvg(t.icon);
        return b;
      }));
      overlay.append(menu);
      placeMenu(menu, x, y);
    }
    svgHost.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (tool !== "select") return;
      finishTextEdit();
      const id = targetOf(event).line || targetOf(event).box;
      if (id) {
        leaveIfOutside(id);
        if (!selection.has(id)) selection = new Set(unitIds(id));
      }
      paint();
      openMenu(event.clientX, event.clientY);
    });
    overlay.addEventListener("pointerdown", (event) => {
      // 開いたボタンをもう一度押したときは、ボタンの側で閉じる(ここで閉じると、続く click でまた開く)。
      if (menu && !(event.target instanceof Node && (menu.contains(event.target) || menuAnchor?.contains(event.target)))) closeMenu();
      if (openGroup && !(event.target instanceof Node && (groupMenus.get(openGroup).contains(event.target) || groupButtons.get(openGroup).contains(event.target)))) closeToolMenu();
      if (!overflowMenu.hidden && !(event.target instanceof Node && (overflowMenu.contains(event.target) || moreButton.contains(event.target) || menu?.contains(event.target)))) { overflowMenu.hidden = true; moreButton.setAttribute("aria-expanded", "false"); }
    }, true);


    svgHost.addEventListener("wheel", (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const p = toModel(event);
        const next = Math.min(8, Math.max(0.1, view.scale * Math.exp(-event.deltaY / 400)));
        view.x = p.x - (p.x - view.x) * (view.scale / next);
        view.y = p.y - (p.y - view.y) * (view.scale / next);
        view.scale = next;
      } else {
        view.x += (event.shiftKey ? event.deltaY : event.deltaX) / view.scale;
        view.y += (event.shiftKey ? 0 : event.deltaY) / view.scale;
      }
      paint();
    }, { passive: false });

    // ---- 文字を直す ----
    function startTextEdit(id) {
      const item = itemById(id);
      if (!item) return;
      finishTextEdit();
      const rect = svgHost.getBoundingClientRect();
      let box;
      if (item.kind === "box") box = D().resolvedBox(item, model.styles);
      else {
        const line = layout().lines.find((l) => l.id === id);
        if (!line?.points) return;
        const mid = line.points[Math.floor(line.points.length / 2)];
        box = { x: mid.x - 60, y: mid.y - 15, w: 120, h: 30 };
      }
      const initial = (item.kind === "box" ? item.text : item.label) || "";
      if (item.kind === "box" && D().textFrame({ ...box, text: initial })) { startShapeTextEdit(id, box, initial, rect); return; }
      const area = el("textarea", { class: "dge-text-edit", "aria-label": "文字" });
      area.value = initial;
      Object.assign(area.style, {
        left: rect.left + (box.x - view.x) * view.scale + "px", top: rect.top + (box.y - view.y) * view.scale + "px",
        width: Math.max(60, box.w * view.scale) + "px", height: Math.max(28, box.h * view.scale) + "px",
      });
      overlay.append(area);
      editingText = { id, area };
      hideEditedText();
      area.focus();
      area.select();
      area.addEventListener("blur", () => finishTextEdit());
    }
    // 図形の中の文字は、図形の中の形(左右の端)に沿って折り返す欄で直す(CSS の shape-outside で、左右に形の外側を置く)。
    // 字の大きさと1行目の高さは、確定したあとの置き方(fitText)と同じ値を、打つたびに決め直す。
    function startShapeTextEdit(id, box, initial, rect) {
      const wrap = el("div", { class: "dge-text-shape" });
      const leftSide = el("div", { class: "dge-text-side is-left" });
      const rightSide = el("div", { class: "dge-text-side is-right" });
      const area = el("div", { class: "dge-text-edit-shape", contenteditable: "plaintext-only", role: "textbox", "aria-multiline": "true", "aria-label": "文字", spellcheck: "false" });
      area.textContent = initial;
      Object.defineProperty(area, "value", { get: () => area.innerText.replace(/\n$/, "") });
      wrap.append(leftSide, rightSide, area);
      const place = () => {
        const frame = D().textFrame({ ...box, text: area.value });
        if (!frame) return;
        const s = view.scale;
        const left = rect.left + (frame.x - view.x) * s, top = rect.top + (frame.y - view.y) * s;
        const cx = rect.left + (box.x + box.w / 2 - view.x) * s, cy = rect.top + (box.y + box.h / 2 - view.y) * s;
        Object.assign(wrap.style, {
          left: left + "px", top: top + "px", width: frame.w * s + "px", height: frame.h * s + "px",
          fontSize: frame.size * s + "px", lineHeight: String(frame.lineHeight), textAlign: box.align || "center",
          color: box.color || FMT.DEFAULT_TEXT_COLOR, fontWeight: box.bold ? "bold" : "", fontStyle: box.italic ? "italic" : "", textDecoration: box.strike ? "line-through" : "",
          transformOrigin: cx - left + "px " + (cy - top) + "px", transform: box.rotate ? "rotate(" + box.rotate + "deg)" : "",
        });
        const half = (frame.w * s) / 2;
        const px = (v) => Math.round(v * 10) / 10 + "px";
        const leftPoly = ["0 0", ...frame.edges.map((e) => px(e.left * s) + " " + px(e.y * s)), "0 " + px(frame.h * s)];
        const rightPoly = [px(half) + " 0", ...frame.edges.map((e) => px(e.right * s - half) + " " + px(e.y * s)), px(half) + " " + px(frame.h * s)];
        Object.assign(leftSide.style, { width: px(half), height: px(frame.h * s), shapeOutside: "polygon(" + leftPoly.join(", ") + ")" });
        Object.assign(rightSide.style, { width: px(half), height: px(frame.h * s), shapeOutside: "polygon(" + rightPoly.join(", ") + ")" });
        area.style.paddingTop = px(frame.top * s);
      };
      place();
      area.addEventListener("input", place);
      overlay.append(wrap);
      editingText = { id, area, root: wrap };
      hideEditedText();
      area.focus();
      const range = document.createRange();
      range.selectNodeContents(area);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      area.addEventListener("blur", () => finishTextEdit());
    }

    // 直している図形の文字は、欄と二重に見えないよう隠す(描き直しても隠したまま)。
    function hideEditedText() {
      if (!editingText || !svg) return;
      svg.querySelector('[data-diagram-id="' + CSS.escape(editingText.id) + '"] > text')?.setAttribute("visibility", "hidden");
    }

    function finishTextEdit() {
      if (!editingText) return;
      const { id, area, root } = editingText;
      editingText = null;
      const item = itemById(id);
      const value = area.value;
      (root || area).remove();
      if (!item) return;
      const key = item.kind === "box" ? "text" : "label";
      if ((item[key] || "") === value) return;
      if (value) item[key] = value;
      else delete item[key];
      commit();
    }

    // ---- 右の設定 ----
    function paintPane() {
      pane.replaceChildren();
      const items = [...selection].map(itemById).filter(Boolean);
      if (!items.length) {
        pane.append(el("p", { class: "dge-hint", text: "図形を選ぶと、ここで位置・大きさ・透明度などを変えられます。色・線・文字は上の帯で変えます。" }),
          el("p", { class: "dge-hint", text: "上の道具を選んでキャンバスを押すと図形を置けます。図形の辺の点からドラッグすると矢印を引けます。" }),
          el("p", { class: "dge-hint", text: "Alt を押している間は、グリッド・つなぐ点・ほかの図形への吸い付きが切れます。" }),
          el("p", { class: "dge-hint", text: "複数選んで Ctrl+G でグループ化できます。グループの図形をもう一度押すと、その図形だけを選べます。" }));
        return;
      }
      if (selection.size > 1 && selectedGroup()) pane.append(el("div", { class: "dge-pane-title", text: "グループ(" + selection.size + " 個)" }));
      const boxes = items.filter((item) => item.kind === "box");
      const lines = items.filter((item) => item.kind === "line");
      const set = (list, key, value) => {
        list.forEach((item) => { if (value === undefined) delete item[key]; else item[key] = value; });
        commit();
      };
      if (boxes.length) {
        pane.append(el("div", { class: "dge-pane-title", text: boxes.length === 1 ? "図形" : "図形 " + boxes.length + " 個" }));
        // 色・線・文字の見た目は上の帯だけに置き、ここには上の帯に無いものだけを置く(Google スライドの書式設定オプションと同じ分け方。
        // 同じものを2か所に置かない。ユーザー指示 2026-12-11)。
        const look = D().resolvedBox(boxes[0], model.styles);
        // はみ出してよいときは字の大きさのまま置き、よくないときは図形の形に合わせて折り返して、入らなければ小さくする(ユーザー指示 2026-12-02)。
        // 文字を形に合わせられない形(画像・人の下の文字、枠、文字を持たない形)には出さない。
        if (boxes.every((x) => D().shrinksText(D().resolvedBox(x, model.styles).shape))) {
          const overflowDefault = D().textOverflows({ shape: look.shape });
          // 1つのチェックにする(draw.io の「自動フォントサイズ」と同じ形。「はみ出してよい」のボタンは分かりにくかった。
          // ユーザー指示 2026-12-11「なしか自動か、できるだけ端的に。文字の自動縮小に」)。
          const shrinks = boxes.every((b) => !D().textOverflows(D().resolvedBox(b, model.styles)));
          const input = el("input", { type: "checkbox", checked: shrinks });
          input.addEventListener("change", () => set(boxes, "overflow", !input.checked === overflowDefault ? undefined : !input.checked));
          pane.append(el("label", { class: "dge-checkbox" }, [input, el("span", { text: "文字の自動縮小" })]));
        }
        if (boxes.length === 1) {
          const b = boxes[0];
          const r = D().resolvedBox(b, model.styles);
          const grid = el("div", { class: "dge-xywh" }, ["x", "y", "w", "h"].map((k) => numberField(k, Math.round(r[k]), (v) => set(boxes, k, v))));
          pane.append(el("div", { class: "dge-label", text: "位置・大きさ" }), grid);
          if (b.shape === "rounded" || b.shape === "rect") pane.append(numberRow("角の丸み", b.round ?? (b.shape === "rounded" ? 12 : 0), 0, 200, 1, (v) => set(boxes, "round", v || undefined)));
        }
        // 透明度は PowerPoint と同じく 0% が不透明(ユーザー決定 2026-12-11。蛍光ペンは黄色い四角の透明度を上げて作る)。
        pane.append(numberRow("透明度 (%)", Math.round((1 - (look.opacity ?? 1)) * 100), 0, 100, 5, (v) => set(boxes, "opacity", opacityOf(v))));
        if (boxes.length === 1 && look.shape === "image" && look.file && look.crop) {
          pane.append(el("div", { class: "dge-label", text: "画像" }), el("div", { class: "dge-row" }, [button("トリミングを外す", () => uncrop(boxes[0]), "元の画像全体に戻す")]));
        }
        if (boxes.some((b) => D().resolvedBox(b, model.styles).shape === "blur")) {
          pane.append(el("p", { class: "dge-hint dge-warn", text: "ぼかしや黒い四角で隠しても、焼き込むまでは見た目だけで、下の画像はファイルに残っています。画像と一緒に選んで右クリックの「画像に焼き込む」で、画像に描き込めます。" }));
        }
        pane.append(el("div", { class: "dge-row" }, [
          button("前へ", () => reorder(1), "いちばん前へ"), button("後ろへ", () => reorder(-1), "いちばん後ろへ"),
        ]));
      }
      if (lines.length) {
        const first = lines[0];
        pane.append(el("div", { class: "dge-pane-title", text: lines.length === 1 ? "線" : "線 " + lines.length + " 本" }));
        const mode = first.via ? "fixed" : first.shift ? "adjusted" : "auto";
        pane.append(selectRow("追従", { auto: "自動", adjusted: "自動+調整", fixed: "固定" }, mode, (v) => setLineMode(lines, v)));
        pane.append(numberRow("角の丸み", first.round ?? 0, 0, 100, 1, (v) => set(lines, "round", v || undefined)));
        pane.append(numberRow("透明度 (%)", Math.round((1 - (first.opacity ?? 1)) * 100), 0, 100, 5, (v) => set(lines, "opacity", opacityOf(v))));
        pane.append(selectRow("交差", { "": "飛び越えない", arc: "弧で飛び越える", gap: "すき間で飛び越える" }, first.jump || "", (v) => set(lines, "jump", v || undefined)));
        pane.append(el("div", { class: "dge-row" }, [
          button("分ける", () => { lines.forEach((l) => { l.split = true; delete l.bundle; }); commit(); }, "同じ図形の同じ辺に入る線を、重ならないように振り分ける"),
          button("まとめる", () => { const name = "g" + ++serial; lines.forEach((l) => { l.bundle = name; delete l.split; }); commit(); }, "選んだ線を途中で合流させて1本で入れる"),
          button("戻す", () => { lines.forEach((l) => { delete l.split; delete l.bundle; }); commit(); }, "分ける・まとめるをやめる"),
        ]));
        pane.append(el("p", { class: "dge-hint", text: "線をダブルクリックすると、線に文字を付けられます。" }));
      }
      const groupButton = button("グループ化", () => groupSelection(), "グループ化(Ctrl+G)");
      groupButton.disabled = !canGroup();
      const ungroupButton = button("グループ解除", () => ungroupSelection(), "グループ解除(Ctrl+Shift+G)");
      ungroupButton.disabled = !canUngroup();
      pane.append(el("div", { class: "dge-row" }, [groupButton, ungroupButton]));
    }

    const opacityOf = (percent) => {
      const v = Math.round((1 - Math.min(100, Math.max(0, percent)) / 100) * 100) / 100;
      return v >= 1 ? undefined : v;
    };

    function uncrop(item) {
      const b = D().resolvedBox(item, model.styles);
      const full = fullImageRect(b);
      const r = placeTurned(full, middle(b), b.rotate || 0);
      Object.assign(item, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
      delete item.crop;
      commit();
    }

    // ---- 画像に焼き込む ----
    // 選んだ中に画像がちょうど1つと、ほかの図形・線があるときの、その画像。
    function bakeTarget() {
      if (!options.imageDataUrl || selection.size < 2) return null;
      const boxes = boxesById();
      const images = [...selection].map((id) => boxes.get(id)).filter((b) => b && b.shape === "image" && b.file);
      return images.length === 1 ? images[0] : null;
    }
    // 選んだ図形・線を、画像の枠の中だけ画像に描き込んだ PNG を新しい添付にし、画像をそれに差し替える。描き込んだ図形・線は消す。
    // 元の画像は、ほかで使っていなければ文書の掃除で消える(ぼかし・黒塗りの下を残さないため)。
    async function bakeIntoImage() {
      const target = bakeTarget();
      if (!target) return;
      const source = options.imageDataUrl(target.file);
      if (!source) return;
      if (!window.confirm("選んだ図形を画像に焼き込みます。\n\n・画像は、図形を描き込んだ新しい画像に置き換わります。ぼかし・黒塗りの下の元の絵は残りません\n・描き込んだ図形は消え、あとから動かせなくなります\n・画像の枠の外にはみ出た部分は描き込みません\n\n戻すときは Ctrl+Z を使います。")) return;
      notice = "焼き込んでいます…";
      paintState();
      try {
        const picked = new Set(selection);
        // 画像自身の塗り・枠・文字は、焼き込まずに図形の設定として残す。
        const bakeModel = JSON.parse(JSON.stringify(model));
        const self = bakeModel.items.find((item) => item.id === target.id);
        delete self.fill; delete self.stroke; delete self.text;
        const view = { x: target.x, y: target.y, w: target.w, h: target.h };
        const { svg: text } = D().renderSvg(D().serialize(bakeModel), { id: "bake", view });
        const svgDoc = new DOMParser().parseFromString(text, "image/svg+xml");
        const root = svgDoc.documentElement;
        for (const node of [...root.children]) {
          const id = node.getAttribute("data-diagram-id") ?? node.getAttribute("data-diagram-line");
          if (id !== null && !picked.has(id)) node.remove();
        }
        // 回した画像は、回す前の向きで描き込む(新しい画像も同じだけ回して置くので、見た目は変わらない)。
        if (target.rotate) {
          const turnBack = svgDoc.createElementNS("http://www.w3.org/2000/svg", "g");
          turnBack.setAttribute("transform", "rotate(" + -target.rotate + " " + (target.x + target.w / 2) + " " + (target.y + target.h / 2) + ")");
          for (const node of [...root.children]) if (node.localName !== "defs") turnBack.append(node);
          root.append(turnBack);
        }
        for (const image of root.querySelectorAll("image[data-attachment-image]")) {
          const url = options.imageDataUrl(image.getAttribute("data-attachment-image"))?.url;
          if (url) image.setAttribute("href", url);
        }
        // 元の画像の細かさを保つ(切り抜いた範囲の元の画素数か、画面の大きさの大きいほう)。大きすぎる画像は上限で止める。
        const natural = await new Promise((resolve) => {
          const image = new Image();
          image.onload = () => resolve({ w: image.naturalWidth || 0, h: image.naturalHeight || 0 });
          image.onerror = () => resolve({ w: 0, h: 0 });
          image.src = source.url;
        });
        const widthShare = target.crop ? target.crop[2] : 1;
        let scale = Math.max(1, (natural.w * widthShare) / target.w);
        scale = Math.min(scale, 8192 / Math.max(target.w, target.h), Math.sqrt(40e6 / (target.w * target.h)));
        const W = Math.max(1, Math.round(target.w * scale)), H = Math.max(1, Math.round(target.h * scale));
        root.setAttribute("width", String(W));
        root.setAttribute("height", String(H));
        const picture = new Image();
        picture.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(root));
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        canvas.getContext("2d").drawImage(picture, 0, 0, W, H);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        if (!blob) throw new Error("PNG にできませんでした");
        const base = String(source.name || "image").replace(/\.[^.]+$/, "") || "image";
        const fileId = await options.addImage(new File([blob], base + "-baked.png", { type: "image/png" }));
        if (closed || !fileId) throw new Error("画像を文書に入れられませんでした");
        const item = itemById(target.id);
        if (!item) return;
        item.file = fileId;
        delete item.crop;
        const gone = new Set([...picked].filter((id) => id !== target.id));
        model.items = model.items.filter((x) => !gone.has(x.id) && !(x.kind === "line" && (gone.has(x.from.id) || gone.has(x.to.id))));
        selection = new Set([target.id]);
        tidyGroups();
        commit();
        notice = "画像に焼き込みました";
        paintState();
      } catch (error) {
        notice = "焼き込めませんでした: " + (error?.message || error);
        paintState();
      }
    }

    // 図形の色のボタン(塗り・枠線・文字の色を別々に)。蛍光ペン・ペンは、ペンの色だけ。上の帯と右の欄の両方で使う。
    function boxColorControls(boxes, set) {
      const looks = boxes.map((x) => D().resolvedBox(x, model.styles));
      const look = looks[0];
      if (looks.every((l) => l.shape === "marker")) {
        // 蛍光ペンの色は本文の背景の色(明るい色)で選ぶ(描くときも背景の色。diagram.js の parse)。
        return [colorButton({ title: "ペンの色", kind: "background", colors: FMT.BACKGROUND_COLOR_ORDER, current: boxes[0].stroke, part: "fill", fallback: INK.marker.stroke, onPick: (v) => set(boxes, "stroke", v) }, () => set(boxes, "stroke", INK.marker.stroke))];
      }
      if (looks.every((l) => l.shape === "pen")) {
        return [colorButton({ title: "ペンの色", kind: "line", colors: STROKES.filter((c) => c !== "none"), current: boxes[0].stroke, part: "stroke", fallback: "#444441", onPick: (v) => set(boxes, "stroke", v) }, () => set(boxes, "stroke", undefined))];
      }
      return [
        colorButton({ title: "塗り", kind: "background", colors: SWATCHES, current: look.fill, part: "fill", fallback: look.shape === "text" || look.shape === "frame" ? "none" : "#FFFFFF", onPick: (v) => set(boxes, "fill", v) }, () => set(boxes, "fill", undefined)),
        colorButton({ title: "枠線", kind: "line", colors: STROKES, current: look.stroke, part: "stroke", fallback: look.shape === "text" ? "none" : "#444441", onPick: (v) => set(boxes, "stroke", v) }, () => set(boxes, "stroke", undefined)),
        colorButton({ title: "文字の色", kind: "text", colors: TEXT_COLORS, current: look.color, part: "text", fallback: FMT.DEFAULT_TEXT_COLOR, onPick: (v) => set(boxes, "color", v) }, () => set(boxes, "color", undefined)),
      ];
    }

    function lineColorButton(lines, set) {
      return colorButton({ title: "線の色", kind: "line", colors: STROKES.filter((c) => c !== "none"), current: lines[0].color, part: "stroke", fallback: "#444441", onPick: (v) => set(lines, "color", v) }, () => set(lines, "color", undefined));
    }

    // ---- 上の帯の書式(選んだものに合わせて、よく使うものだけ) ----
    // Google スライドと同じく、絵のボタンを押すと選ぶ一覧が開く形にする(数を打つ欄・名前の札を並べない)。入らない分は「⋮」の中へ送る。
    // 押すと一覧が開くボタン(もう一度押すと閉じる)。build は一覧を作って返す。
    function menuButton(trigger, build) {
      trigger.setAttribute("aria-haspopup", "menu");
      trigger.setAttribute("aria-expanded", "false");
      trigger.addEventListener("click", () => {
        if (menu && menuAnchor === trigger) { closeMenu(); return; }
        closeMenu();
        closeToolMenu();
        menu = build();
        menuAnchor = trigger;
        trigger.setAttribute("aria-expanded", "true");
        overlay.append(menu);
        const a = trigger.getBoundingClientRect();
        placeMenu(menu, a.left, a.bottom + 4, a.top);
      });
      return trigger;
    }
    // 絵と ▾ の付いた、一覧を開くボタン。
    function listTrigger(glyph, title) {
      const trigger = el("button", { type: "button", class: "dge-icon-button dge-list-button", title, "aria-label": title });
      trigger.innerHTML = glyph;
      trigger.append(el("span", { class: "dge-caret", "aria-hidden": "true", text: "▾" }));
      return trigger;
    }
    function listButton(icon, title, options, current, onPick) {
      return menuButton(listTrigger(iconSvg(icon), title), () => {
        const list = el("div", { class: "popover table-tool-menu dge-menu", role: "menu", "aria-label": title });
        for (const [value, label] of options) {
          const on = String(current) === String(value);
          list.append(el("button", { type: "button", class: "menu-item table-tool-menu-item" + (on ? " active" : ""), role: "menuitemradio", "aria-checked": String(on), "data-value": String(value), onclick: () => { closeMenu(); onPick(value); } },
            [el("span", { class: "table-tool-menu-check", text: on ? "✓" : "" }), el("span", { class: "table-tool-menu-label", text: label })]));
        }
        return list;
      });
    }
    const WEIGHTS = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24];
    const weightButton = (title, current, onPick) => listButton("line-weight", title, WEIGHTS.map((w) => [w, w + " px"]), current, onPick);
    const dashButton = (title, current, onPick) => listButton("line-dash", title, Object.entries(DASH_LABELS), current, (v) => onPick(v === "none" ? undefined : v));
    function sizeStepper(value, onSet) {
      const input = el("input", { type: "number", value: String(value), min: 6, max: 120, step: 1, "aria-label": "文字の大きさ", title: "文字の大きさ" });
      input.addEventListener("change", () => { const v = Number(input.value); if (Number.isFinite(v)) onSet(Math.max(6, Math.min(120, v))); });
      const step = (d, label) => el("button", { type: "button", class: "dge-step", title: d < 0 ? "小さく" : "大きく", "aria-label": d < 0 ? "文字を小さく" : "文字を大きく", text: label, onclick: () => onSet(Math.max(6, Math.min(120, Number(value) + d))) });
      return el("span", { class: "dge-stepper" }, [step(-1, "−"), input, step(1, "+")]);
    }
    function iconToggle(icon, title, on, onSet) {
      const b = el("button", { type: "button", class: "dge-icon-button" + (on ? " is-on" : ""), title, "aria-label": title, "aria-pressed": String(Boolean(on)), onclick: () => onSet(!on) });
      b.innerHTML = iconSvg(icon);
      return b;
    }
    // 文字の配置。横(左・中央・右)と縦(上・中央・下)を、3×3 のどこか1つを押して一度に決める(ユーザー指示 2026-12-11
    // 「横と縦を分けず1つにして、3×3 の9通りから選べるように。アイコン1つで、見た目で分かる」)。図形・文字・引き出し線のどれにも出す。
    const H_ALIGNS = ["left", "center", "right"], V_ALIGNS = ["top", "middle", "bottom"];
    // 位置の呼び名(左上・上・右上・左・中央・右・左下・下・右下)。
    const alignName = (h, v) => ({ left: "左", center: "", right: "右" }[h] + { top: "上", middle: "", bottom: "下" }[v]) || "中央";
    // 枠の中の文字の行(横線2本)の位置で見せる。Word の表の「配置」の9つのボタンと同じ考え(点の絵は初めて見て分かりにくかった。
    // ユーザー指示 2026-12-11)。
    function alignGlyph(h, v) {
      let body = '<rect x="2.5" y="2.5" width="19" height="19" rx="2" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".55"/>';
      const top = { top: 5.5, middle: 10.3, bottom: 15 }[v];
      [11, 7].forEach((len, i) => {
        const x = { left: 5, center: 12 - len / 2, right: 19 - len }[h];
        body += '<rect x="' + x + '" y="' + (top + i * 3) + '" width="' + len + '" height="1.6" rx=".8" fill="currentColor"/>';
      });
      return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' + body + "</svg>";
    }
    function alignButtons(boxes, look, set) {
      const h = look.shape === "callout" ? D().calloutAlign(look, boxesById()) : look.align || "center";
      const v = look.valign || "middle";
      return [menuButton(listTrigger(alignGlyph(h, v), "文字の配置: " + alignName(h, v)), () => {
        const list = el("div", { class: "popover dge-menu dge-align-menu", role: "menu", "aria-label": "文字の配置" });
        for (const vv of V_ALIGNS) for (const hh of H_ALIGNS) {
          const name = alignName(hh, vv);
          const cell = el("button", { type: "button", class: "dge-align-cell" + (hh === h && vv === v ? " is-on" : ""), role: "menuitemradio", "aria-checked": String(hh === h && vv === v), title: name, "aria-label": name, "data-align": hh, "data-valign": vv,
            onclick: () => {
              closeMenu();
              boxes.forEach((item) => {
                if (hh === "center" && look.shape !== "callout") delete item.align; else item.align = hh;
                if (vv === "middle") delete item.valign; else item.valign = vv;
              });
              commit();
            } });
          cell.innerHTML = alignGlyph(hh, vv);
          list.append(cell);
        }
        return list;
      })];
    }
    function paintContext() {
      context.replaceChildren();
      overflowMenu.replaceChildren();
      const items = [...selection].map(itemById).filter(Boolean);
      const divider = () => el("span", { class: "dge-sep", "aria-hidden": "true" });
      if (codeMode) return fitBar();
      // ペン・蛍光ペンの道具を選んでいる間は、次に引く線の色と太さを出す(描く前に選べる)。
      if (INK[tool] && !items.length) {
        const ink = inkSettings[tool];
        context.append(divider(),
          tool === "marker"
            ? colorButton({ title: "ペンの色", kind: "background", colors: FMT.BACKGROUND_COLOR_ORDER, current: ink.stroke, part: "fill", fallback: INK.marker.stroke, onPick: (v) => { ink.stroke = v; paintContext(); } }, () => { ink.stroke = INK.marker.stroke; paintContext(); })
            : colorButton({ title: "ペンの色", kind: "line", colors: STROKES.filter((c) => c !== "none"), current: ink.stroke, part: "stroke", fallback: "#444441", onPick: (v) => { ink.stroke = v; paintContext(); } }, () => { ink.stroke = undefined; paintContext(); }),
          weightButton("ペンの太さ", ink.width, (v) => { ink.width = v; paintContext(); }));
        return fitBar();
      }
      if (!items.length) return fitBar();
      const set = (list, key, value) => {
        list.forEach((item) => { if (value === undefined) delete item[key]; else item[key] = value; });
        commit();
      };
      context.append(divider());
      const boxes = items.filter((item) => item.kind === "box");
      const lines = items.filter((item) => item.kind === "line");
      if (boxes.length) {
        const looks = boxes.map((x) => D().resolvedBox(x, model.styles));
        const look = looks[0];
        const all = (shape) => looks.every((l) => l.shape === shape);
        if (all("callout")) {
          // 引き出し線: 線の色・太さ・種類・矢印の先の形と、文字の色・大きさ。
          context.append(colorButton({ title: "線の色", kind: "line", colors: STROKES.filter((c) => c !== "none"), current: boxes[0].stroke, part: "stroke", fallback: "#444441", onPick: (v) => set(boxes, "stroke", v) }, () => set(boxes, "stroke", undefined)),
            weightButton("線の太さ", look.width ?? 1.5, (v) => set(boxes, "width", v)),
            dashButton("線の種類", look.dash || "none", (v) => set(boxes, "dash", v)),
            listButton("shape-arrow", "矢印の先の形", Object.entries(MARKER_LABELS), look.end || "arrow", (v) => set(boxes, "end", v === "arrow" ? undefined : v)),
            listButton(look.leader === "side" ? "callout-side" : "callout-under", "水平な線の付き方", [["under", "文字の下"], ["side", "文字の横"]], look.leader || "under", (v) => set(boxes, "leader", v)),
            // 文字を四角で囲む・塗る(ユーザー指示 2026-12-11「引き出し線の文字を四角で囲みたいこともある」)。
            iconToggle("shape-rect", "文字を四角で囲む", boxes.every((b) => b.boxed), (on) => set(boxes, "boxed", on || undefined)),
            colorButton({ title: "塗り", kind: "background", colors: SWATCHES, current: look.fill, part: "fill", fallback: "none", onPick: (v) => set(boxes, "fill", v === "none" ? undefined : v) }, () => set(boxes, "fill", undefined)),
            divider(),
            sizeStepper(look.size ?? 14, (v) => set(boxes, "size", v)),
            iconToggle("format-bold", "太字", boxes.every((b) => b.bold), (on) => set(boxes, "bold", on || undefined)),
            iconToggle("format-strikethrough", "取り消し線", boxes.every((b) => b.strike), (on) => set(boxes, "strike", on || undefined)),
            boxColorControls(boxes, set)[2],
            ...alignButtons(boxes, look, set));
        } else if (all("image")) {
          // 画像の枠線(右の欄から上の帯へ移した。Google スライドも画像の枠線は上の帯)。
          context.append(boxColorControls(boxes, set)[1],
            weightButton("枠線の太さ", look.width ?? 1.2, (v) => set(boxes, "width", v)),
            dashButton("枠線の種類", look.dash === true ? "6 4" : look.dash || "none", (v) => set(boxes, "dash", v)), divider());
          if (boxes.length === 1 && look.file) context.append(button(cropping ? "トリミングを終える" : "トリミング", () => (cropping ? endCrop() : startCrop(boxes[0].id)), "トリミング(右クリックからも)"));
        } else if (all("pen") || all("marker")) {
          context.append(...boxColorControls(boxes, set), weightButton("ペンの太さ", look.width ?? (all("marker") ? INK.marker.width : INK.pen.width), (v) => set(boxes, "width", v)));
        } else if (!all("blur")) {
          context.append(...boxColorControls(boxes, set).slice(0, 2),
            weightButton("枠線の太さ", look.width ?? 1.2, (v) => set(boxes, "width", v)),
            dashButton("枠線の種類", look.dash === true ? "6 4" : look.dash || "none", (v) => set(boxes, "dash", v)),
            divider(),
            sizeStepper(look.size ?? 14, (v) => set(boxes, "size", v)),
            iconToggle("format-bold", "太字", boxes.every((b) => b.bold), (on) => set(boxes, "bold", on || undefined)),
            iconToggle("format-italic", "斜体", boxes.every((b) => b.italic), (on) => set(boxes, "italic", on || undefined)),
            iconToggle("format-strikethrough", "取り消し線", boxes.every((b) => b.strike), (on) => set(boxes, "strike", on || undefined)),
            boxColorControls(boxes, set)[2],
            ...alignButtons(boxes, look, set));
        }
      }
      if (lines.length) {
        const first = lines[0];
        if (boxes.length) context.append(divider());
        context.append(lineColorButton(lines, set),
          weightButton("線の太さ", first.width ?? 1.5, (v) => set(lines, "width", v)),
          dashButton("線の種類", first.dash === true ? "6 4" : first.dash || "none", (v) => set(lines, "dash", v)),
          listButton(ROUTE_ICONS[first.route || "ortho"] || "shape-elbow-arrow", "線の経路", Object.entries(ROUTE_LABELS), first.route || "ortho", (v) => set(lines, "route", v === "ortho" ? undefined : v)),
          listButton("shape-arrow", "線の始まり", Object.entries(MARKER_LABELS), first.start || "none", (v) => set(lines, "start", v === "none" ? undefined : v)),
          listButton("shape-arrow", "線の終わり", Object.entries(MARKER_LABELS), first.end || "none", (v) => set(lines, "end", v)));
      }
      fitBar();
    }
    // 帯に入らない書式は、右端の「⋮」の中へ送る(帯を横にずらす作りにしない。ユーザー指示 2026-12-11「上の帯に左右のスクロールが出るのは絶対に避けたい」)。
    function fitBar() {
      moreButton.hidden = true;
      overflowMenu.hidden = true;
      moreButton.setAttribute("aria-expanded", "false");
      if (bar.scrollWidth <= bar.clientWidth) return;
      moreButton.hidden = false;
      while (bar.scrollWidth > bar.clientWidth && context.lastElementChild) overflowMenu.prepend(context.lastElementChild);
      while (context.lastElementChild?.classList.contains("dge-sep")) context.lastElementChild.remove();
      while (overflowMenu.firstElementChild?.classList.contains("dge-sep")) overflowMenu.firstElementChild.remove();
      if (!overflowMenu.children.length) moreButton.hidden = true;
    }

    function setLineMode(lines, mode) {
      const { lines: laid } = layout();
      for (const item of lines) {
        if (mode === "auto") { delete item.shift; delete item.via; }
        else if (mode === "adjusted") { delete item.via; if (!item.shift) item.shift = [0]; }
        else {
          const line = laid.find((l) => l.id === item.id);
          if (line?.points && line.points.length > 2) item.via = line.points.slice(1, -1).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
          delete item.shift;
        }
      }
      commit();
    }

    // 色は、本文の「文字の色・背景の色」と同じボタンと一覧で選ぶ(ユーザー指示 2026-12-10「本文と図形とで、色の選び方の仕組みを分ける理由がない。同じにしてほしい」。Issue #368)。
    // 一覧は押したときだけ開く(ユーザー指示 2026-12-09「右の設定に全色を常に出しておくのは、場所の無駄」)。
    const COLOR_NAMES = { none: "なし", "#FFFFFF": "白", "#444441": "黒", [FMT.DEFAULT_TEXT_COLOR]: "黒", ...Object.fromEntries(FMT.COLOR_PALETTE.map((p) => [p.name, p.ja])) };
    // 色のボタン。塗り・枠線・文字の色を、それぞれ別のボタンにする(ユーザー指示 2026-12-11「図形の中の色と枠の色は別に管理したい。Google スライドと同じ」)。
    // 押すと本文の書式バーと同じ色の一覧が開く。印は、塗りはバケツ、枠線はペン、文字は「A」で、下の線が今の色。
    const COLOR_LOOK = { fill: { icon: "fill-color", label: "塗り" }, stroke: { icon: "line-color", label: "枠線" }, text: { icon: null, label: "文字の色" } };
    function colorButton(s, onClear) {
      const shownOf = (c) => (c === "none" ? "transparent" : D().PALETTE[c] ? D().PALETTE[c][s.part] : c);
      const look = COLOR_LOOK[s.part] || COLOR_LOOK.stroke;
      const trigger = el("button", { type: "button", class: "color-tool dge-color-tool", "data-part": s.part, "aria-haspopup": "menu", "aria-expanded": "false" });
      const glyph = el("span", { class: "color-glyph" + (look.icon ? " is-icon" : ""), "aria-hidden": "true" });
      if (look.icon) glyph.innerHTML = iconSvg(look.icon);
      else glyph.textContent = "A";
      const bar = el("span", { class: "color-indicator", "aria-hidden": "true" });
      const current = shownOf(s.current ?? s.fallback);
      // 印は、いま見えている色と同じ見本に付ける(選んでいない既定のときや、色を名前でなく値で持つときも付くように。透明を選ぶと
      // 既定に戻す所では、どれにも印が付かず、何を選んだか分からなかった。ユーザー指摘 2026-12-11)。
      const shown = String(current).toUpperCase();
      bar.style.background = current === "transparent" ? "repeating-linear-gradient(45deg, var(--line) 0 2px, transparent 2px 4px)" : current;
      trigger.append(glyph, bar);
      const summary = s.title + ": " + (s.current ? COLOR_NAMES[s.current] || s.current : "既定");
      trigger.setAttribute("aria-label", summary);
      trigger.title = summary;
      menuButton(trigger, () => {
        const menu = el("div", { class: "color-popover dge-color-popover", role: "menu", "aria-label": s.title });
        menu.append(el("div", { class: "color-popover-title", "aria-hidden": "true", text: s.title }));
        const options = el("div", { class: "color-options is-" + (s.kind === "text" ? "text" : "background") + (s.kind === "line" ? " is-line" : ""), "data-part": s.part });
        for (const c of s.colors) {
          const swatch = el("button", {
            type: "button", class: "color-swatch" + (c === "none" ? " is-none" : ""), role: "menuitemradio", "aria-checked": String(shownOf(c).toUpperCase() === shown),
            "aria-label": (COLOR_NAMES[c] || c) + " " + s.title, title: (COLOR_NAMES[c] || c) + " " + s.title, "data-color": c,
            onclick: () => { closeMenu(); s.onPick(c); },
          });
          swatch.style.setProperty("--swatch", shownOf(c));
          if (s.kind !== "line" && c !== "none") swatch.append(el("span", { class: "color-sample", "aria-hidden": "true", text: "A" }));
          if (s.kind === "text") swatch.append(el("span", { class: "color-bar", "aria-hidden": "true" }));
          options.append(swatch);
        }
        menu.append(options);
        const hex = /^#[0-9a-fA-F]{6}$/.test(s.current || "") ? s.current : null;
        const input = el("input", { type: "color", value: hex || "#888888", "aria-label": "ほかの" + s.title });
        input.addEventListener("change", () => { closeMenu(); s.onPick(input.value.toUpperCase()); });
        const chip = el("span", { class: "custom-color-chip", "aria-hidden": "true", text: "+" });
        chip.style.setProperty("--custom-color", hex || "var(--doc-ink)");
        menu.append(el("label", { class: "color-swatch custom-color-swatch", title: "ほかの" + s.title }, [chip, el("span", { class: "sr-only", text: "ほかの" + s.title }), input]));
        menu.append(el("button", { type: "button", class: "color-clear", role: "menuitem", onclick: () => { closeMenu(); onClear(); } }, [el("span", { text: "既定の色に戻す" })]));
        return menu;
      });
      return el("div", { class: "dge-field dge-color-field" }, [el("span", { text: s.title }), trigger]);
    }

    function numberField(label, value, onSet, min, max, step) {
      const input = el("input", { type: "number", value: String(value), min, max, step: step || 1, "aria-label": label });
      input.addEventListener("change", () => {
        const v = Number(input.value);
        if (Number.isFinite(v)) onSet(v);
      });
      return el("label", { class: "dge-field" }, [el("span", { text: label }), input]);
    }
    const numberRow = (label, value, min, max, step, onSet) => numberField(label, value, onSet, min, max, step);

    function selectRow(label, options, current, onSet) {
      const select = el("select", { "aria-label": label });
      for (const [value, text] of Object.entries(options)) select.append(el("option", { value, text, selected: String(current) === value }));
      select.addEventListener("change", () => onSet(select.value));
      return el("label", { class: "dge-field" }, [el("span", { text: label }), select]);
    }

    function reorder(direction) {
      const picked = model.items.filter((item) => selection.has(item.id));
      const rest = model.items.filter((item) => !selection.has(item.id));
      model.items = direction > 0 ? [...rest, ...picked] : [...picked, ...rest];
      commit();
    }

    // 1つだけ前(後ろ)へ。選んだものどうしの順は保ち、隣の選んでいないもの1つと入れ替える(PowerPoint の「前面へ移動」と同じ)。
    function reorderStep(direction) {
      const items = model.items.slice();
      const picked = (i) => selection.has(items[i].id);
      if (direction > 0) {
        for (let i = items.length - 2; i >= 0; i--) if (picked(i) && !picked(i + 1)) [items[i], items[i + 1]] = [items[i + 1], items[i]];
      } else {
        for (let i = 1; i < items.length; i++) if (picked(i) && !picked(i - 1)) [items[i], items[i - 1]] = [items[i - 1], items[i]];
      }
      model.items = items;
      commit();
    }

    function removeSelection() {
      if (!selection.size) return;
      const gone = new Set(selection);
      // 消した図形につながっていた線も消す(行き先の無い線は描けないため)。
      model.items = model.items.filter((item) => !gone.has(item.id) && !(item.kind === "line" && (gone.has(item.from.id) || gone.has(item.to.id))));
      selection.clear();
      tidyGroups();
      commit();
    }

    function copySelection() {
      const picked = model.items.filter((item) => selection.has(item.id));
      if (!picked.length) return;
      clipboard = JSON.parse(JSON.stringify(picked));
      clipboardDepth = entered.length;
    }

    function paste() {
      if (!clipboard) return;
      placeItems(clipboard, clipboardDepth, 20, 20);
    }

    // ---- 画像(Issue #372) ----
    // 画像の中身は文書の添付にする(options.addImage が添付の id を返す)。コードには添付の id だけを書く。
    const IMAGE_MAX_SIDE = 320;
    function viewCenter() {
      const rect = svgHost.getBoundingClientRect();
      if (!view) fitView();
      return { x: view.x + rect.width / view.scale / 2, y: view.y + rect.height / view.scale / 2 };
    }
    function naturalSize(url) {
      return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve({ w: image.naturalWidth || 0, h: image.naturalHeight || 0 });
        image.onerror = () => resolve({ w: 0, h: 0 });
        image.src = url;
      });
    }
    async function insertImages(files) {
      const images = files.filter((file) => /^image\//i.test(file.type));
      if (!images.length || !options.addImage) return false;
      const center = viewCenter();
      const added = [];
      for (const file of images) {
        const fileId = await options.addImage(file).catch(() => null);
        if (closed || !fileId) continue;
        const url = options.imageUrl?.(fileId);
        let { w, h } = url ? await naturalSize(url) : { w: 0, h: 0 };
        if (!w || !h) { w = 160; h = 120; }
        const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(w, h));
        w = Math.max(8, Math.round(w * scale));
        h = Math.max(8, Math.round(h * scale));
        const shift = added.length * 20;
        added.push({ kind: "box", id: freshId("i"), shape: "image", file: fileId, x: Math.round(center.x - w / 2) + shift, y: Math.round(center.y - h / 2) + shift, w, h });
      }
      if (closed || !added.length) return Boolean(added.length);
      if (codeMode) setCodeMode(false);
      model.items.push(...added);
      selection = new Set(added.map((item) => item.id));
      entered = [];
      commit();
      return true;
    }
    function pickImages() {
      const input = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true });
      input.addEventListener("change", () => { insertImages([...input.files]); input.remove(); });
      overlay.append(input);
      input.click();
    }

    // draw.io でコピーした図形・線を、今見ている所の真ん中に貼る(Issue #372)。
    async function pasteDrawio(result) {
      if (closed || !result.items.length) return;
      // draw.io の図形に埋め込まれた画像は、文書の添付にしてから置く。入れられなければ四角にする。
      let lost = result.lost;
      for (const item of result.items) {
        if (!item.imageFile) continue;
        const file = item.imageFile;
        delete item.imageFile;
        const fileId = options.addImage ? await options.addImage(file).catch(() => null) : null;
        if (fileId) item.file = fileId;
        else { item.shape = "rect"; lost++; }
      }
      if (closed) return;
      const xs = [], ys = [];
      for (const item of result.items) {
        if (item.kind === "box") { xs.push(item.x, item.x + item.w); ys.push(item.y, item.y + item.h); continue; }
        for (const p of [item.from.point, item.to.point, ...(item.via || [])]) if (p) { xs.push(p.x); ys.push(p.y); }
      }
      const rect = svgHost.getBoundingClientRect();
      if (!view) fitView();
      const cx = view.x + rect.width / view.scale / 2, cy = view.y + rect.height / view.scale / 2;
      const dx = Math.round(cx - (Math.min(...xs) + Math.max(...xs)) / 2);
      const dy = Math.round(cy - (Math.min(...ys) + Math.max(...ys)) / 2);
      if (codeMode) setCodeMode(false);
      placeItems(result.items, 0, dx, dy);
      notice = "draw.io から " + result.items.length + " 個を貼りました" + (lost ? "(作図に無い形 " + lost + " 個は四角にしました)" : "");
      paintState();
    }

    function placeItems(source, depth, dx, dy) {
      const map = new Map();
      const added = [];
      // 写したものは、元のグループに混ざらないよう、グループに新しい名前を付けていちばん外の段に置く。
      const usedNames = new Set(model.items.flatMap(pathOf));
      const renamed = new Map();
      for (const item of source) {
        const copy = JSON.parse(JSON.stringify(item));
        const path = (copy.group || []).slice(depth).map((_, i, rest) => {
          const key = rest.slice(0, i + 1).join("\u0000");
          if (!renamed.has(key)) renamed.set(key, freshGroupName(usedNames));
          return renamed.get(key);
        });
        if (path.length) copy.group = path;
        else delete copy.group;
        copy.id = freshId(copy.kind === "line" ? "l" : copy.shape === "text" ? "t" : "s");
        map.set(item.id, copy.id);
        if (copy.kind === "box") { copy.x = (copy.x ?? 0) + dx; copy.y = (copy.y ?? 0) + dy; }
        added.push(copy);
      }
      for (const copy of added) {
        if (copy.kind !== "line") continue;
        for (const key of ["from", "to"]) {
          if (copy[key].id && map.has(copy[key].id)) copy[key].id = map.get(copy[key].id);
          else if (copy[key].point) copy[key].point = { x: copy[key].point.x + dx, y: copy[key].point.y + dy };
        }
        if (copy.via) copy.via = copy.via.map((v) => ({ x: v.x + dx, y: v.y + dy }));
      }
      // 線の行き先の図形が貼った中に無い線は、元の図形につなぐ(図形から別の場所へ写した線を残す)。
      model.items.push(...added);
      selection = new Set(added.map((item) => item.id));
      entered = [];
      clipboard = JSON.parse(JSON.stringify(added));
      clipboardDepth = 0;
      tidyGroups();
      commit();
    }

    function nudge(dx, dy) {
      for (const id of selection) {
        const item = itemById(id);
        if (!item) continue;
        if (item.kind === "box") { item.x = (item.x ?? 0) + dx; item.y = (item.y ?? 0) + dy; }
        else {
          for (const key of ["from", "to"]) if (item[key].point) item[key].point = { x: item[key].point.x + dx, y: item[key].point.y + dy };
          if (item.via) item.via = item.via.map((v) => ({ x: v.x + dx, y: v.y + dy }));
        }
      }
      commit();
    }

    // ---- キー ----
    // 文書の側のキー(Ctrl+Z は文書の戻す、など)に渡さないよう、窓の段階で受けて止める(PDF の画面と同じ形)。
    let spaceHeld = false;
    function onKeyDown(event) {
      altHeld = event.altKey;
      if (event.key === "Alt") event.preventDefault();
      event.stopPropagation();
      const typing = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target?.isContentEditable;
      // 文字を直す欄の Esc・Ctrl+Enter もここで受ける(窓の段階で止めるので、欄に付けた keydown には届かない)。
      if (editingText && !event.isComposing && (event.key === "Escape" || (event.key === "Enter" && (event.ctrlKey || event.metaKey)))) {
        event.preventDefault();
        finishTextEdit();
        overlay.focus({ preventScroll: true });
        return;
      }
      if (cropping && !event.isComposing && (event.key === "Escape" || event.key === "Enter")) {
        event.preventDefault();
        if (menu) { closeMenu(); return; }
        endCrop();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if (openGroup) { closeToolMenu(); return; }
        if (menu) { closeMenu(); return; }
        if (typing) { overlay.focus({ preventScroll: true }); return; }
        if (tool !== "select") { setTool("select"); return; }
        // Esc では編集画面を閉じない(続けて押すと閉じてしまい、開き直すのが手間。ユーザー指示 2026-12-11)。閉じるのは「閉じる」から。
        if (selection.size) { selection.clear(); entered = []; paint(); }
        return;
      }
      if (typing) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if (mod && key === "y") { event.preventDefault(); redo(); return; }
      if (mod && key === "a") { event.preventDefault(); entered = []; selection = new Set(model.items.map((item) => item.id)); paint(); return; }
      if (mod && key === "g") { event.preventDefault(); if (event.shiftKey) ungroupSelection(); else groupSelection(); return; }
      // Shift を押すと "]" が "}" になるので両方を見る。キーの場所(code)では見ない(日本語の配列では [ ] の場所が英語の配列と違う)。
      if (mod && "[]{}".includes(event.key) && selection.size) {
        event.preventDefault();
        const direction = event.key === "]" || event.key === "}" ? 1 : -1;
        if (event.shiftKey) reorder(direction);
        else reorderStep(direction);
        return;
      }
      if (mod && key === "c") { event.preventDefault(); copySelection(); return; }
      if (mod && key === "x") { event.preventDefault(); copySelection(); removeSelection(); return; }
      // 貼り付けはブラウザの paste を待つ(draw.io でコピーしたものはクリップボードの文字にしか無く、paste でしか読めない。Issue #372)。
      // paste が来なかったとき(クリップボードが空など)は、作図の中で写したものを貼る。
      if (mod && key === "v") {
        pendingPaste = true;
        setTimeout(() => { if (pendingPaste) { pendingPaste = false; paste(); } }, 0);
        return;
      }
      if (mod && key === "d") { event.preventDefault(); copySelection(); paste(); return; }
      if (mod && (key === "s" || key === "p" || key === "o")) { event.preventDefault(); return; }
      if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); removeSelection(); return; }
      if (event.key === " ") { spaceHeld = true; event.preventDefault(); return; }
      const step = event.altKey ? 1 : gridSize() > 1 ? gridSize() : 1;
      const arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (arrows[event.key] && selection.size) { event.preventDefault(); nudge(...arrows[event.key]); return; }
      if (!mod && !event.altKey) {
        if (key === "v") setTool("select");
        else if (key === "t") setTool("text");
        else if (key === "a") setTool("arrow");
        else if (key === "l") setTool("line");
        else if (key === "r") setTool("rect");
        else if (key === "o") setTool("ellipse");
        else if (event.key === "F2" && selection.size === 1) startTextEdit([...selection][0]);
      }
    }
    function onKeyUp(event) {
      altHeld = event.altKey;
      // Windows では Alt だけを押して離すと、メニューに注目が移る。吸い付きを切るのに Alt を使うので止める。
      if (event.key === "Alt") event.preventDefault();
      if (event.key === " ") spaceHeld = false;
      event.stopPropagation();
    }
    const stopClipboard = (event) => event.stopPropagation();
    let pendingPaste = false;
    function onPaste(event) {
      event.stopPropagation();
      const target = event.target;
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement || target?.isContentEditable) return;
      event.preventDefault();
      pendingPaste = false;
      const text = event.clipboardData?.getData("text/plain") || "";
      const files = [...(event.clipboardData?.files || [])];
      const drawio = window.DocumentDiagramDrawio;
      if (!drawio || !drawio.looksLikeDrawio(text)) {
        if (files.some((file) => /^image\//i.test(file.type))) insertImages(files);
        else paste();
        return;
      }
      drawio.fromText(text).then((result) => {
        if (result && result.items.length) pasteDrawio(result);
        else paste();
      }, () => paste());
    }
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    for (const type of ["copy", "cut"]) window.addEventListener(type, stopClipboard, true);
    window.addEventListener("paste", onPaste, true);
    // 編集画面に落とした画像は作図に置く。文書の側(document の drop)に渡すと、文書への添付になる。
    const hasFiles = (event) => [...(event.dataTransfer?.types || [])].includes("Files");
    overlay.addEventListener("dragover", (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
    });
    overlay.addEventListener("drop", (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      insertImages([...event.dataTransfer.files]);
    });
    const onResize = () => { fitView(); paint(); };
    window.addEventListener("resize", onResize);

    let closed = false;
    function close() {
      if (closed) return;
      finishTextEdit();
      if (codeMode) applyCode();
      closed = true;
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      for (const type of ["copy", "cut"]) window.removeEventListener(type, stopClipboard, true);
      window.removeEventListener("paste", onPaste, true);
      window.removeEventListener("resize", onResize);
      overlay.remove();
      // 何も変えていなければ、書いたコードの形(注釈・並び)をそのまま残す。
      options.onClose?.(dirty ? D().serialize(model) : initialCode);
    }

    setPaneOpen(false);
    setTool("select");
    requestAnimationFrame(() => {
      fitView();
      paint();
      overlay.focus({ preventScroll: true });
    });
    return { close, get model() { return model; }, overlay, dropFiles: (files) => insertImages([...files]) };
  }

  return Object.freeze({ open: openEditor });
})();
