// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// 保存 HTML に書き出す部分(ランタイムのスクリプトとスタイル)は、MIT-0 でも出している(保存 HTML の注釈。THIRD_PARTY_NOTICES.md の「保存HTML」)。
// 本文の見た目の正(Issue #201)。エディタの画面と保存HTMLの両方が、ここの値と規則を使う。
// 色と寸法は TOKENS の1か所だけ。CSS の中では var(--doc-…) で使い、値を直に書かない(テスト documentStyleSingleSource が見る)。
// 同じ名前の部品(エディタと保存HTMLで要素とクラスが同じもの)の規則は SHARED_CSS の1か所。
// 保存HTMLだけの組み方(本文は p・h2… で組む。エディタは .block・.block-content で組む)は PORTABLE_* に書く。値は TOKENS から。
window.DocumentStyle = (() => {
  const fmt = window.SingleHtmlFormat;

  // ---- 値(トークン) ----
  // ここにある色(白を除く)は、エディタの style.css に直に書かない。
  const COLORS = {
    ink: "#202124",
    muted: "#6b7078",
    accent: "#0b6bcb",
    "accent-soft": "#e8f1fb",
    danger: "#b9382b",
    ok: "#12805c",
    warn: "#a35f00",
    surface: "#fff",
    "on-accent": "#fff",
    line: "#dcdee3",
    soft: "#f0f2f5",
    "faint-line": "#e7e9ed",
    rule: "#b4b9c1",
    sep: "#9aa0a6",
    "title-band": "#f1f2f4",
    "title-band-line": "#e2e4e8",
    "link-underline": "#c8cdd3",
    "quote-ink": "#42464d",
    "inline-code-bg": "#eef0f2",
    "code-bg": "#f1f3f4",
    "toc-line": "#e1e5e9",
    "toc-accent": "#a7b5c3",
    "toc-bg": "#f6f8fa",
    "toc-title": "#68737e",
    "toc-title-line": "#e4e8ec",
    "toc-ink": "#39414a",
    "toc-hover": "#e9eef3",
    "formula-underline": "#9aa8b6",
    invalid: "#d39e00",
    "chart-axis": "#9aa3ad",
    "media-bg": "#f5f6f8",
    "video-bg": "#111",
    "notice-line": "#f0c36d",
    "notice-bg": "#fff8e6",
    "notice-ink": "#7a4b00",
    "error-bg": "#fdf3f2",
    "error-line": "#f0b5ad",
    flash: "#fff1b8",
    "placeholder-bg": "#e9ebee",
    "tag-orange-bg": "#fde8c8", "tag-orange-ink": "#8a4b00",
    "tag-gray-bg": "#eceef1", "tag-gray-ink": "#4a4f57",
    "tag-green-bg": "#d8f0e0", "tag-green-ink": "#1d6b3a",
    "tag-blue-bg": "#dbe9fb", "tag-blue-ink": "#1a4f8f",
    "tag-purple-bg": "#ece0f8", "tag-purple-ink": "#5b2d8a",
    "tag-red-bg": "#fbe0de", "tag-red-ink": "#9a2c22",
    "tag-yellow-bg": "#f6efc4", "tag-yellow-ink": "#6b5a00",
    overlay: "rgba(15,16,18,.92)",
    "overlay-panel": "rgba(32,33,36,.94)",
    "overlay-line": "rgba(255,255,255,.24)",
    "overlay-hover": "rgba(255,255,255,.14)",
    "overlay-close-hover": "#3c4043",
    // 拡大表示の道具の枠は、ふだん薄いグレー寄りの白、選んだとき(フォーカス)は白(on-accent)(ユーザー指示 2026-10-27)。
    "overlay-frame": "#c4c7cc",
    "overlay-shadow": "rgba(0,0,0,.35)",
    "overlay-hint": "rgba(32,33,36,.78)",
    "pdf-viewer-bg": "#525659",
    hover: "rgba(0,0,0,.05)",
    "bar-bg": "rgba(255,255,255,.94)",
    "shadow-faint": "rgba(32,33,36,.04)",
    "shadow-soft": "rgba(32,33,36,.06)",
    "shadow-float": "rgba(0,0,0,.12)",
    shadow: "rgba(32,33,36,.12)",
  };
  // コードの字句の色は、GitHub の明るい配色に近い値(背景 code-bg の上で読める濃さ)。
  const CODE_TOKEN_COLORS = {
    keyword: "#cf222e", string: "#0a3069", comment: "#636c76", number: "#0550ae", function: "#8250df",
    tag: "#116329", attr: "#0550ae", meta: "#953800", variable: "#953800", heading: "#0550ae",
  };
  // 標準の書体は同梱の Noto(Issue #387。font-subset.js が読み込み、保存 HTML には使っている字だけ埋め込む)。絵文字の書体は本文の書体の後ろに置く
  // (前に置くと、絵文字の書体が持つ数字や # が絵文字の書体で描かれる)。後ろの OS の書体は、同梱の書体を読めなかったときの代わり。
  const SIZES = {
    font: '"Noto Sans JP","Noto Color Emoji",system-ui,-apple-system,"Segoe UI","Hiragino Sans","Yu Gothic UI",Meiryo,sans-serif',
    mono: '"Noto Sans Mono CJK JP","Noto Color Emoji",ui-monospace,SFMono-Regular,Consolas,"Courier New",monospace',
    serif: '"Noto Serif JP","Noto Color Emoji","Hiragino Mincho ProN","Yu Mincho",YuMincho,"MS PMincho",serif',
    math: '"STIX Two Math","Cambria Math",math',
    "font-size": "15px",
    "line-height": "1.5",
    "title-size": "42px",
    "title-line-height": "1.15",
    "title-weight": "760",
    "heading1-size": "30px", "heading1-line-height": "1.22", "heading1-weight": "760", "heading1-pad": "14px",
    "heading2-size": "22px", "heading2-line-height": "1.3", "heading2-weight": "720", "heading2-pad": "10px",
    "heading3-size": "18px", "heading3-line-height": "1.35", "heading3-weight": "700", "heading3-pad": "8px",
    "heading4-size": "16px", "heading4-line-height": "1.4", "heading4-weight": "700", "heading4-pad": "6px",
    "heading5-size": "14px", "heading5-line-height": "1.45", "heading5-weight": "700", "heading5-pad": "4px",
    "caption-size": "14px",
    "block-min-height": "32px",
    "block-pad": "3px",
    "block-gap": "2px",
    indent: "28px",
    "marker-gap": "4px",
    "bullet-width": "14px",
    "todo-width": "16px",
    "toggle-width": "24px",
    "number-width": "24px",
    "tab-size": "4em",
  };
  const NARROW = { width: 800, sizes: { "title-size": "32px" } };
  // 小さい文字は Notion の 16 → 14 と同じ 0.875 倍にする。題名は変えない。
  const SMALL_TEXT_SCALE = 0.875;
  const SMALL_TEXT_SIZES = ["font-size", "heading1-size", "heading2-size", "heading3-size", "heading4-size", "heading5-size", "caption-size"];

  const tokenRef = (prefix) => (table) => Object.fromEntries(Object.keys(table).map((name) => [name, "var(--doc-" + prefix + name + ")"]));
  const c = tokenRef("")(COLORS);
  const s = tokenRef("")(SIZES);
  const tok = tokenRef("tok-")(CODE_TOKEN_COLORS);
  const declarations = (table, prefix = "") => Object.entries(table).map(([name, value]) => "--doc-" + prefix + name + ":" + value).join(";");

  function tokensCss() {
    return ":root{" + declarations(COLORS) + ";" + declarations(CODE_TOKEN_COLORS, "tok-") + ";" + declarations(SIZES) + "}"
      + "@media(max-width:" + NARROW.width + "px){:root{" + declarations(NARROW.sizes) + "}}";
  }
  function smallTextTokens() {
    const scaled = Object.fromEntries(SMALL_TEXT_SIZES.map((name) => [name, Math.round(Number.parseFloat(SIZES[name]) * SMALL_TEXT_SCALE * 1000) / 1000 + "px"]));
    return declarations(scaled);
  }
  // エディタは ::highlight(…) に色そのものを入れる(Highlight の擬似要素では var() を当てにしない)。
  function codeTokenCss(selectorOf, { literal = false } = {}) {
    return fmt.CODE_TOKEN_KINDS.map((kind) => selectorOf(kind) + "{color:" + (literal ? CODE_TOKEN_COLORS[kind] : tok[kind]) + "}").join("");
  }

  // スクロールする箱の中の文字の下に、不透明な背景を置く(Issue #384。HANDOVER §4.90)。WebKitGTK(Linux のデスクトップ版)は、中があふれた箱の中身を
  // 別の層に分け、箱の背景はその層に入らない。透明な層の文字はサブピクセルで描けず、太字のように濃くなった。箱(透明なら親の背景)の色を直下の子へ
  // 引き継ぐ。色は同じなので見た目は変わらない。:where で重みを 0 にし、子に背景の規則があればそちらが勝つ。スクロールする箱は、定義の隣でこれを足す
  // (エディタだけの箱は style.css の先頭の同じ規則)。中が表(表自体に背景がある)の箱には要らない。
  const fillScrolled = (selector) => `:where(${selector}){background-color:inherit}:where(${selector})>:where(*){background-color:inherit}`;
  const mask = (name) => fmt.iconMaskUrl(name);
  const PAGE_ICON_MASK = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M6 2.5h8.2l4.3 4.3v14.7H6z'/><path d='M14 2.5v4.5h4.5'/><path d='M9 12.5h6M9 16.5h6'/></svg>") center/contain no-repeat`;
  const BLOCK_LINK_ARROW_MASK = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><path d='M7 17L17 7'/><path d='M9 7h8v8'/></svg>") center/contain no-repeat`;

  // ---- エディタと保存HTMLで同じ規則(要素とクラスが同じ部品) ----
  const SHARED_CSS = {
    base: [
      `.inline-code{padding:1px 4px;border-radius:4px;background:${c["inline-code-bg"]};color:${c.danger};font-family:${s.mono};font-size:.92em;font-weight:500;box-decoration-break:clone;-webkit-box-decoration-break:clone}`,
      // 数式は数式用の作り(MATH)を持つ書体で組む。本文の書体を継ぐと、分数・根号の線の太さや大きな記号を OS の数式用の書体で補うことになり、PC ごとに変わる。
      `.math-block math,.inline-math math{font-family:${s.math}}`,
      `.inline-math{padding:0 2px}.inline-math math{display:inline-block}.inline-math.math-error{border-radius:4px;background:${c["error-bg"]};color:${c.danger};font-family:${s.mono};font-size:.92em}`,
      `.figure-ref.is-missing{color:${c.danger}}`,
      `.figure-ref.is-page::before{content:"";display:inline-block;width:1.05em;height:1.05em;margin-right:.18em;vertical-align:-.17em;background:currentColor;-webkit-mask:${PAGE_ICON_MASK};mask:${PAGE_ICON_MASK}}`,
      `.chart-grid{stroke:${c.line};stroke-width:1}.chart-axis{stroke:${c["chart-axis"]};stroke-width:1}.chart-line{stroke-width:2}`,
      `.chart-tick{font-size:10px;fill:${c.muted}}.chart-title{font-size:13px;font-weight:700;fill:${c.ink}}.chart-label{font-size:11px;fill:${c.muted}}`,
      `.chart-legend{font-size:11px;fill:${c.ink}}.chart-value{font-size:10px;fill:${c.ink}}.chart-value-inside{fill:${c["on-accent"]}}.chart-message{font-size:12px;fill:${c.muted}}`,
      `.db-pill{display:inline-block;max-width:100%;padding:0 8px;border-radius:10px;line-height:22px;font-size:.92em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:top}.db-pill+.db-pill{margin-left:2px}`,
      ["orange", "gray", "green", "blue", "purple", "red", "yellow"].map((name, index) => `.db-pill-${index}{background:${c["tag-" + name + "-bg"]};color:${c["tag-" + name + "-ink"]}}`).join(""),
      `.db-status{display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:0 9px 0 8px;border-radius:11px;line-height:22px;font-size:.92em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:top}.db-status::before{content:"";flex:none;width:7px;height:7px;border-radius:50%;background:currentColor}`,
      `.db-status-todo{background:${c["tag-gray-bg"]};color:${c["tag-gray-ink"]}}.db-status-doing{background:${c["tag-blue-bg"]};color:${c["tag-blue-ink"]}}.db-status-done{background:${c["tag-green-bg"]};color:${c["tag-green-ink"]}}`,
      `.db-invalid{text-decoration:underline wavy ${c.invalid};text-underline-offset:3px}.db-time{color:${c.muted};font-variant-numeric:tabular-nums}`,
      `a.db-file::before,.db-file.is-missing::before{content:"📎";margin-right:4px;display:inline-block;text-decoration:none}.db-file.is-missing{color:${c.muted};text-decoration:line-through}`,
      `.db-check{display:inline-block;box-sizing:border-box;width:16px;height:16px;border:1.5px solid ${c.sep};border-radius:3px;vertical-align:-3px;position:relative}.db-check.is-on{background:${c.accent};border-color:${c.accent}}`,
      `.db-check.is-on::after{content:"";position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid ${c["on-accent"]};border-width:0 2px 2px 0;transform:rotate(45deg)}`,
      `a.db-link{color:${c.accent};text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}`,
    ].join("\n"),
    blockLink: `.figure-ref.is-block::before{content:"";display:inline-block;width:.9em;height:.9em;margin-right:.12em;vertical-align:-.08em;background:currentColor;-webkit-mask:${BLOCK_LINK_ARROW_MASK};mask:${BLOCK_LINK_ARROW_MASK}}`,
    // 数式のブロックは、外枠をエディタが .math-canvas、保存HTMLが .doc-math にし、どちらにも .math-block を付ける(Issue #268)。枠の外の置き方は組みが違うので、それぞれ style.css と PORTABLE_MATH_CSS に置く。空の数式は、エディタの案内の1行と同じ高さを空ける(保存HTMLでは案内を出さない。2026-10-29 ユーザー決定)。変換できない数式は、改行を保って誤りの枠に出す。
    mathBlock: [
      ".math-block{padding:6px 8px;text-align:center;font-size:1.12em;line-height:1.5}.math-block math{display:inline-block}.math-block:empty::before{content:\"\\200b\"}",
      `.math-block>.math-error{margin:6px 0 0;padding:7px 9px;border:1px solid ${c["error-line"]};border-radius:7px;background:${c["error-bg"]};color:${c.danger};font-family:${s.mono};font-size:12px;line-height:1.5;white-space:pre;overflow-x:auto;text-align:left}`,
      fillScrolled(".math-block>.math-error"),
    ].join("\n"),
    // エディタと保存HTMLの土台の button の規則に負けないよう、寸法・枠・地・字はすべて書く(Issue #268)。
    // 閉じるボタンを選んだときは枠を白にする(外に輪を足すと、開いた直後に枠と輪が二重に見えた)。帯の中のボタンは、選んだとき内側に輪を出す(枠と重ならない)。
    zoomBar: [
      `.doc-zoom-bar{position:absolute;z-index:1;top:16px;right:64px;display:flex;align-items:center;gap:4px;box-sizing:border-box;margin:0;padding:0 4px;border:2px solid ${c["overlay-frame"]};border-radius:8px;background:${c["overlay-panel"]};color:${c["on-accent"]};font:13px/1.55 ${s.font}}`,
      `.doc-zoom-tool{display:grid;place-items:center;box-sizing:border-box;min-width:32px;height:34px;min-height:34px;margin:0;padding:0 6px;border:0;border-radius:6px;background:none;color:${c["on-accent"]};font:inherit;font-size:13px;cursor:pointer}`,
      `.doc-zoom-tool:hover{background:${c["overlay-hover"]}}`,
      `.doc-zoom-tool:focus-visible{outline:2px solid ${c["on-accent"]};outline-offset:-2px}.doc-zoom-tool .ui-icon{display:block;width:18px;height:18px}`,
      ".doc-zoom-level{min-width:46px;font-size:13px;font-variant-numeric:tabular-nums;text-align:center}",
    ].join("\n"),
    zoomClose: [
      `.doc-zoom-close{position:absolute;z-index:1;top:16px;right:16px;display:grid;place-items:center;box-sizing:border-box;width:36px;min-width:36px;height:36px;min-height:36px;margin:0;padding:0;border:2px solid ${c["overlay-frame"]};border-radius:6px;background:${c["overlay-panel"]};color:${c["on-accent"]};font:24px/1 ${s.font};cursor:pointer}`,
      `.doc-zoom-close:hover{background:${c["overlay-close-hover"]}}.doc-zoom-close:focus-visible{border-color:${c["on-accent"]};outline:0}.doc-zoom-close .ui-icon{display:block;box-sizing:border-box;width:22px;height:22px}`,
    ].join("\n"),
    // PDF を大きく開いた画面は、エディタの形(v277 の .image-lightbox の PDF)にそろえる(Issue #268)。
    pdfView: [
      `.doc-pdf-view{position:fixed;z-index:80;inset:0;display:grid;place-items:center;box-sizing:border-box;margin:0;padding:32px;overflow:hidden;background:${c.overlay};color:${c["on-accent"]};font:14px/1.55 ${s.font}}`,
      ".doc-pdf-view[hidden]{display:none}.doc-pdf-view:focus{outline:0}",
      `.doc-pdf-title{position:absolute;top:22px;left:24px;right:80px;box-sizing:border-box;margin:0;overflow:hidden;color:${c["on-accent"]};font:14px/1.55 ${s.font};white-space:nowrap;text-overflow:ellipsis}`,
      `.doc-pdf-frame{display:block;box-sizing:content-box;width:min(1000px,92vw);height:calc(100vh - 96px);margin:0;padding:0;border:0;border-radius:6px;background:${c["pdf-viewer-bg"]};box-shadow:0 18px 60px ${c["overlay-shadow"]}}`,
      "@media (max-width: 800px){.doc-pdf-view{padding:16px}}",
    ].join("\n"),
    // メニュー(Issue #294)は、エディタのメニュー全部と保存HTMLの図のメニューが同じ規則を使う。保存HTMLには全体の button の規則が無いので、ボタンの土台は :where() で書く(詳細度 0。エディタでは style.css の全体の button の規則が同じ値で勝つ)。エディタの部品はみな border-box(style.css の *)なので、ここでも border-box にする。
    menu: [
      `.popover{position:fixed;z-index:26;box-sizing:border-box;width:min(360px,calc(100vw - 24px));max-height:min(340px,calc(100vh - 24px));overflow:auto;overscroll-behavior:contain;border:1px solid ${c.line};border-radius:8px;background:${c.surface};box-shadow:0 12px 36px ${c.shadow};padding:6px;color:${c.ink};font-size:${s["font-size"]};line-height:1.55;font-family:${s.font}}`,
      ".popover[hidden]{display:none}.popover *{box-sizing:border-box}",
      fillScrolled(".popover"),
      // 目次のメニューは、狭い画面の目次オーバーレイ(z-index 25)より上に出す。.popover と同じ詳細度だと後に書かれた規則に負けるので、2つのクラスで指定する。
      ".popover.page-menu{z-index:30;width:min(260px,calc(100vw - 24px))}",
      // 図を取り出すメニューは、拡大表示(エディタ 80・保存HTML 20)の上にも出す(Issue #294)。
      ".popover.page-menu.figure-menu{z-index:90}",
      `:where(.popover .menu-item){box-sizing:border-box;min-height:32px;margin:0;border:1px solid ${c.line};border-radius:6px;background:${c.surface};color:${c.ink};padding:5px 9px;font:inherit;cursor:pointer}:where(.popover .menu-item:hover){background:${c.soft}}`,
      ".menu-item{width:100%;display:grid;grid-template-columns:30px 1fr;gap:8px;align-items:center;border-color:transparent;text-align:left}",
      `.menu-item.active{background:${c["accent-soft"]}}`,
      `.menu-icon{width:28px;height:28px;display:flex;align-items:center;justify-content:center;gap:1px;border-radius:5px;background:${c.soft};color:${c.muted};font-weight:700}.menu-icon .ui-icon{width:18px;height:18px}`,
      `.menu-title{font-weight:650}.menu-desc{color:${c.muted};font-size:12px}`,
    ].join("\n"),
    // コードの字句の色の印は、保存HTMLと、エディタの触っていないコードで同じ規則(P28。Issue #268)。触っているコードは素の文字を ::highlight(code-…) で塗る。
    codeTokens: codeTokenCss((kind) => ".tok-" + kind),
    // エディタの本文の色も保存HTMLと同じクラス(c-red・bg-yellow)で持つので、エディタには全色を入れる。保存HTMLは使う色の分だけ。
    palette: paletteColorCss(fmt.COLOR_PALETTE.map((item) => item.name)),
    date: `.date-mention{white-space:nowrap}.date-mention::before{content:"";display:inline-block;width:1em;height:1em;margin-right:.2em;vertical-align:-.14em;background:${c.muted};-webkit-mask:${mask("calendar")} center/contain no-repeat;mask:${mask("calendar")} center/contain no-repeat}`,
  };

  function editorCss() {
    return tokensCss() + "\n.doc-text-small{" + smallTextTokens() + "}\n" + Object.values(SHARED_CSS).join("\n") + "\n" + editorBodyCss();
  }
  function installEditorStyle(doc = document) {
    if (doc.getElementById("document-style")) return;
    const style = doc.createElement("style");
    style.id = "document-style";
    style.textContent = editorCss();
    const sheet = doc.querySelector('link[rel="stylesheet"]');
    if (sheet) sheet.before(style);
    else doc.head.append(style);
  }

  // ---- 保存HTMLだけの組み方 ----
  // 本文の並びはエディタ(style.css の .block / .block-content)と同じ寸法で組む(P7)。題名は本文より 50px 左、main の左の余白 72px は、エディタの .doc の余白 22px + ブロックの左の列(つまみ 40px + 間 4px + 本文の余白 6px)と同じ。
  const blockRow = `box-sizing:border-box;min-height:${s["block-min-height"]};padding:${s["block-pad"]} 0`;
  const heading = (tag, level) => `${tag}{font-size:${s["heading" + level + "-size"]};line-height:${s["heading" + level + "-line-height"]};font-weight:${s["heading" + level + "-weight"]};padding-top:${s["heading" + level + "-pad"]}}`;
  // ---- 本文の規則の絞り方(render-unify ①。docs/render-unify-design.md §5.5) ----
  // 保存HTMLの本文の部品の規則は :where(.doc-body) の下に書く。:where() は詳細度 0 なので、規則どうしの勝ち負けは変わらない。頁の枠は絞らない。
  // ねらい: エディタに保存HTMLの CSS を入れたとき、要素名の規則(button・ul・li など)がエディタの道具に当たらないようにする(render-unify ③)。
  const BODY_SCOPE = ":where(.doc-body)";
  function splitSelectors(text) {
    const out = [];
    let depth = 0;
    let start = 0;
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (char === "(" || char === "[") depth += 1;
      else if (char === ")" || char === "]") depth -= 1;
      else if (char === "," && depth === 0) {
        out.push(text.slice(start, index));
        start = index + 1;
      }
    }
    out.push(text.slice(start));
    return out.map((part) => part.trim()).filter(Boolean);
  }
  // 宣言の中に { } は無い前提(この文書の CSS は手で書いた文だけ)。
  function scoped(css, scope = BODY_SCOPE) {
    let out = "";
    let index = 0;
    while (index < css.length) {
      const open = css.indexOf("{", index);
      if (open < 0) {
        out += css.slice(index);
        break;
      }
      const head = css.slice(index, open);
      const lead = head.match(/^\s*/)[0];
      const selector = head.trim();
      if (selector.startsWith("@")) {
        let depth = 1;
        let close = open + 1;
        while (close < css.length && depth) {
          if (css[close] === "{") depth += 1;
          else if (css[close] === "}") depth -= 1;
          close += 1;
        }
        const inner = css.slice(open + 1, close - 1);
        out += lead + selector + "{" + (/^@(media|supports)/.test(selector) ? scoped(inner, scope) : inner) + "}";
        index = close;
        continue;
      }
      const close = css.indexOf("}", open);
      out += lead + splitSelectors(selector).map((part) => (part.startsWith(":where(") ? part : scope + " " + part)).join(",") + css.slice(open, close + 1);
      index = close + 1;
    }
    return out;
  }

  // 記号の縦の位置 = 本文の1行目の中心(上の余白 3px + 行の高さ 22.5px の半分)。小さい文字では 12.84px。
  const MARKER_LINE_CENTER = "14.25px";
  const SMALL_MARKER_LINE_CENTER = "12.84px";
  const HR_MARGIN_TOP = "14px";
  const HR_MARGIN_BOTTOM = "21px";
  // 本文の外の同じ要素にも同じ値を書くので定数にする。
  const LIST_CSS = `ul{padding-left:0;list-style:none}ul>li{position:relative;padding-left:calc(${s["bullet-width"]} + ${s["marker-gap"]})}ul>li::before{content:"";position:absolute;left:0;top:var(--marker-line-center);width:8px;height:8px;border-radius:50%;transform:translateY(-50%);background:${c.muted}}`;
  const BUTTON_CSS = `button{border:1px solid ${c.accent};background:${c.accent};color:${c["on-accent"]};border-radius:6px;padding:6px 10px;font:inherit;cursor:pointer}`;
  const PORTABLE_FRAME_CSS = [
    `body{margin:0;color:${c.ink};background:${c.surface};font:${s["font-size"]}/${s["line-height"]} ${s.font}}`,
    `main{--marker-line-center:${MARKER_LINE_CENTER};max-width:820px;margin:0 auto;padding:42px 28px 80px 72px}`,
    `h1{font-size:${s["title-size"]};line-height:${s["title-line-height"]};font-weight:${s["title-weight"]};overflow-wrap:anywhere;margin:0 0 26px -50px;padding-bottom:18px;background:${c["title-band"]};box-shadow:0 0 0 100vmax ${c["title-band"]},0 1px 0 100vmax ${c["title-band-line"]};clip-path:inset(-80px -100vmax -1px -100vmax)}body{overflow-x:clip}h1.page-title{margin-top:48px}`,
    `.status{margin-top:16px;color:${c.muted}}.ok{color:${c.ok}}.warn{color:${c.warn}}`,
    `@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}main{max-width:none;padding:0}h1{margin-left:0}h1{break-after:avoid}.status{display:none}}`,
    `.doc-open-app{position:fixed;top:10px;right:14px;z-index:20;display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;height:32px;padding:0 12px;border:1px solid ${c.line};border-radius:16px;background:${c.surface};color:${c.ink};font:600 13px/1 ${s.font};text-decoration:none;box-shadow:0 1px 4px ${c["shadow-float"]}}.doc-open-app:hover{background:${c.soft}}.doc-open-app .ui-icon{width:15px;height:15px;flex:none}`,
    `.doc-open-app-note{position:fixed;top:48px;right:14px;z-index:20;box-sizing:border-box;max-width:min(320px,calc(100vw - 28px));padding:8px 12px;border:1px solid ${c["notice-line"]};border-radius:6px;background:${c["notice-bg"]};color:${c["notice-ink"]};font:13px/1.5 ${s.font}}`,
    `@media print{.doc-open-app,.doc-open-app-note{display:none!important}}`,
  ].join("\n");
  // 本文の規則を絞ったので、本文の外の部品は、以前本文の要素名の規則(li・ul・button)から受けていた性質を、それぞれの部品の CSS の頭に同じ値で書く(その部品の規則より前に置くので、勝ち負けも以前と同じ)。
  const PAGE_TREE_BASE_CSS = scoped(`li{${blockRow}}ul{margin:0 0 ${s["block-gap"]}}li{white-space:pre-wrap;tab-size:${s["tab-size"]};overflow-wrap:anywhere}` + LIST_CSS + "@media print{li{break-inside:avoid}}", ":where(.doc-page-tree)");
  const HEADING_PATH_BASE_CSS = scoped(BUTTON_CSS, ":where(.doc-heading-path)");
  const OVERLAY_BASE_CSS = scoped(BUTTON_CSS, ":where(.doc-zoom,.doc-pdf-view)");
  // グラフ・図の拡大表示は、本文の外(body の直下の .doc-zoom)にグラフの写しを置くので、本文のグラフの枠と絵の規則を、そこにも同じ値で効かせる。
  // グラフ・図の枠の上下の余白(本文・拡大表示・エディタの組み EDITOR_BODY_FRAME_CSS が同じ値を使う)。
  const CHART_MARGIN_TOP = "4px";
  const CHART_MARGIN_BOTTOM = "6px";
  // 添付のカード・図の上下の余白(本文とエディタの組み EDITOR_BODY_FRAME_CSS が同じ値を使う)。
  const ATTACHMENT_MARGIN = "5px";
  const IMAGE_MARGIN_TOP = "7px";
  const IMAGE_MARGIN_BOTTOM = "13px";
  const TABLE_MARGIN_TOP = "23px";
  const TABLE_MARGIN_BOTTOM = "5px";
  const TABLE_AFTER_CAPTION = "7px";
  // 段組みの値は、保存HTMLとエディタ(EDITOR_COLUMNS_CSS・app.js の列の幅のつまみの段)が同じ値を使う。
  const COLUMN_GAP = "12px";
  const COLUMN_STACK_WIDTH = "700px";
  const COLUMN_STACK_SPACE = "10px";
  const ZOOM_CHART_BASE_CSS = scoped(`.doc-chart{margin:${CHART_MARGIN_TOP} 0 ${CHART_MARGIN_BOTTOM}}.doc-chart svg{display:block;width:100%;max-width:660px;height:auto}`, ":where(.doc-zoom)");
  const PORTABLE_BODY_CSS = scoped([
    `p.page-link a{color:inherit;text-decoration:underline;text-decoration-color:${c["link-underline"]};text-underline-offset:3px}p.page-link.is-missing{color:${c.muted}}`,
    `p,li,details.toggle>summary{${blockRow}}`,
    `p,ul,pre,h2,h3,h4,h5,h6,details.toggle{margin:0 0 ${s["block-gap"]}}`,
    `h2,h3,h4,h5,h6{box-sizing:border-box;min-height:${s["block-min-height"]};padding-bottom:${s["block-pad"]}}`,
    heading("h2", 1), heading("h3", 2), heading("h4", 3), heading("h5", 4), heading("h6", 5),
    `h6{color:${c.muted}}`,
    `.quote{margin-left:-6px;border-left:3px solid ${c.line};padding-left:14px;color:${c["quote-ink"]}}`,
    // 編集画面(pre-wrap)と同じく、貼り付け由来の改行文字を行として残す
    `p,li,h2,h3,h4,h5,h6{white-space:pre-wrap;tab-size:${s["tab-size"]};overflow-wrap:anywhere}`,
    `details.toggle>summary{cursor:pointer;list-style:none;position:relative;padding-left:calc(${s["toggle-width"]} + ${s["marker-gap"]})}details.toggle>summary::-webkit-details-marker{display:none}details.toggle>summary::before{content:"";position:absolute;left:1px;top:var(--marker-line-center);width:14px;height:14px;transform:translateY(-50%);background:${c.muted};-webkit-mask:${mask("caret-right")} left center/contain no-repeat;mask:${mask("caret-right")} left center/contain no-repeat}details.toggle[open]>summary::before{-webkit-mask-image:${mask("caret-down")};mask-image:${mask("caret-down")}}details.toggle>summary:has(>h2)::before{top:32.3px}details.toggle>summary:has(>h3)::before{top:24.3px}details.toggle>summary:has(>h4)::before{top:20.15px}details.toggle>summary:has(>h5)::before{top:17.2px}details.toggle>summary:has(>h6)::before{top:14.15px}details.toggle>summary>*{display:block;margin:0}details.toggle>summary:has(>:is(h2,h3,h4,h5,h6)){padding-top:0;padding-bottom:0;min-height:0}details.toggle>summary{margin-bottom:${s["block-gap"]}}`,
    LIST_CSS,
    // 目次の行は高さを固定しない(狭い画面で2行の項目が次の行に重なったため)。
    `.toc{display:grid;gap:2px;margin:2px -6px;padding:10px;border:1px solid ${c["toc-line"]};border-left:3px solid ${c["toc-accent"]};border-radius:6px;background:${c["toc-bg"]};box-shadow:0 1px 2px ${c["shadow-faint"]}}.toc .toc-title{margin-bottom:3px;padding:0 8px 8px;border-bottom:1px solid ${c["toc-title-line"]};color:${c["toc-title"]};font-size:12px;font-weight:700;line-height:1.4}.toc a{display:flex;align-items:baseline;box-sizing:border-box;min-height:30px;padding:3.75px 8px;border-radius:4px;color:${c["toc-ink"]};text-decoration:none}.toc a:hover{background:${c["toc-hover"]}}.toc a.toc-level-1{font-weight:650}.toc a.toc-level-2{padding-left:22px}.toc a.toc-level-3{padding-left:36px}.toc a.toc-level-4{padding-left:50px}.toc a.toc-level-5{padding-left:64px;color:${c.muted}}.toc .toc-empty{min-height:0;margin:0;padding:6px 8px 2px;color:${c.muted}}`,
    // 列の中のブロックは行のつまみの欄を持たないので、その分(50px)を列の左の余白で作る。
    `.doc-columns{margin:6px -6px 6px -50px}.doc-column{padding:0 10px 0 54px}.doc-column>:last-child{margin-bottom:0}`,
    `.indent{margin-left:${s.indent}}`,
    `details.toggle>:not(summary){margin-left:calc(${s["toggle-width"]} + ${s["marker-gap"]})}`,
    `details.toggle>.indent{margin-left:calc(${s["toggle-width"]} + ${s["marker-gap"]} + ${s.indent})}`,
    `.numbered-item{display:grid;grid-template-columns:auto minmax(0,1fr);gap:${s["marker-gap"]};align-items:start}.numbered-marker{min-width:${s["number-width"]};color:${c.muted};text-align:left;font-variant-numeric:tabular-nums;user-select:none}`,
    `pre{margin:0 0 ${s["block-gap"]};background:${c["code-bg"]};padding:10px 12px;border-radius:5px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:inherit;font-family:${s.mono}}`,
    `hr{border:0;border-top:1px solid ${c.rule};margin:${HR_MARGIN_TOP} 0 ${HR_MARGIN_BOTTOM}}`,
    `a.figure-ref{color:${c.accent};text-decoration:none}a.figure-ref:hover{text-decoration:underline;text-underline-offset:3px}`,
    `.doc-caption{box-sizing:border-box;min-height:${s["block-min-height"]};margin:0 0 ${s["block-gap"]};padding:${s["block-pad"]} 0;font-size:${s["caption-size"]};line-height:1.5}.doc-caption-label{font-weight:700}`,
    `.doc-caption-table{padding-top:18px}.doc-caption-table+table.doc-table{margin-top:${TABLE_AFTER_CAPTION}}.doc-caption-figure{min-height:0;margin:0}`,
    `.doc-chart-canvas+.doc-caption{margin-top:8px}.doc-chart:has(>.doc-caption){margin-bottom:2px}`,
    `.image-attachment>.doc-caption{margin-top:7px}.image-attachment:has(>.doc-caption){margin-bottom:2px}`,
    `table.doc-table{width:100%;border-collapse:collapse;margin:${TABLE_MARGIN_TOP} 0 ${TABLE_MARGIN_BOTTOM};table-layout:fixed;background:${c.surface}}`,
    `table.doc-table-sized{width:auto}`,
    `.doc-table-filter-note{min-height:0;margin:4px 0 0;padding:0;color:${c.muted};font-size:12px}`,
    `.doc-table-scroll{max-width:100%;overflow-x:auto}.doc-caption-table+.doc-table-scroll>table.doc-table{margin-top:${TABLE_AFTER_CAPTION}}`,
    `@media print{.doc-table-scroll{overflow:visible}table.doc-table-sized{width:100%!important}table.doc-table-sized col{width:var(--doc-col-pct)!important}}`,
    `.doc-table-view{overflow:auto;margin:${TABLE_MARGIN_TOP} 0 ${TABLE_MARGIN_BOTTOM}}.doc-caption-table+.doc-table-view{margin-top:${TABLE_AFTER_CAPTION}}.doc-table-view>table.doc-table{margin:0!important}.doc-table-view thead :is(td,th){position:sticky;top:0;z-index:1;box-shadow:0 1px 0 ${c.line}}`,
    `@media print{.doc-table-view{max-height:none!important;overflow:visible}.doc-table-view thead :is(td,th){position:static;box-shadow:none}}`,
    `table.doc-table :is(td,th){border:1px solid ${c.line};padding:7px 9px;vertical-align:top;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere}`,
    `table.doc-table-header thead :is(td,th){background:${c.soft};font-weight:700}`,
    `table.doc-table :is(td,th).doc-th-col{background:${c.soft};font-weight:700}`,
    `table.doc-table :is(td,th).doc-formula{text-decoration:underline dotted ${c["formula-underline"]};text-underline-offset:3px}`,
    `table.doc-db td.db-col-number{text-align:right;font-variant-numeric:tabular-nums}table.doc-db td.db-col-check{text-align:center}`,
    `tr.doc-group-head>td{padding:4px 8px;background:${c.soft};font-weight:600}.doc-group-toggle{display:inline-flex;align-items:center;gap:8px;box-sizing:border-box;max-width:100%;min-height:32px;padding:2px 4px;border-radius:5px;cursor:pointer;font-weight:600;white-space:normal}`,
    `.doc-group-toggle input{position:absolute;width:1px;height:1px;opacity:0}.doc-group-toggle:has(input:focus-visible){outline:2px solid ${c.accent};outline-offset:2px;border-radius:4px}`,
    `.doc-group-arrow{width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${c.muted};transition:transform .12s}input:checked+.doc-group-arrow{transform:rotate(-90deg)}`,
    `.doc-group-count{color:${c.muted};font-weight:400;font-size:.9em}.table-group-empty{color:${c.muted};font-weight:400}`,
    `tbody.doc-group:has(>tr.doc-group-head input:checked)>tr:not(.doc-group-head){display:none}`,
    `.doc-chart{margin:${CHART_MARGIN_TOP} 0 ${CHART_MARGIN_BOTTOM}}.doc-chart-canvas{margin-top:18px;padding:6px;border:1px solid ${c.line};border-radius:8px;background:${c.surface};overflow-x:auto}`,
    `.doc-chart svg{display:block;width:100%;max-width:660px;height:auto}`,
    `.doc-mermaid-canvas svg{margin:0 auto}.doc-diagram-canvas svg{width:auto;max-width:100%;margin:0 auto}`,
    `.doc-chart-source{margin:0}.doc-chart-source summary{cursor:pointer;color:${c.muted};font-size:12px;line-height:24px}.doc-chart-source pre{margin:4px 0 0;padding:7px 9px;border:1px solid ${c.line};border-radius:7px;background:${c.soft};font-family:${s.mono};font-size:12px}`,
    `.todo{position:relative;padding-left:calc(${s["todo-width"]} + ${s["marker-gap"]})}.todo-mark{position:absolute;left:0;top:calc(var(--marker-line-center) - 8px);line-height:0;user-select:none}.todo-mark svg{display:block;width:16px;height:16px}.todo-text{display:block}.page-link-icon{display:inline-block;width:1.1em;height:1.1em;vertical-align:-.2em}.page-link-icon svg{display:block;width:100%;height:100%}.todo.done{text-decoration:line-through;color:${c.muted}}`,
    `.attachment{border:1px solid ${c.line};border-radius:8px;background:${c.surface};padding:10px 12px;margin:${ATTACHMENT_MARGIN} 0;display:flex;justify-content:space-between;gap:10px;align-items:center}`,
    `.image-attachment{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin:${IMAGE_MARGIN_TOP} 0 ${IMAGE_MARGIN_BOTTOM}}.image-attachment[data-align="center"]{align-items:center}.image-attachment[data-align="right"]{align-items:flex-end}.image-attachment img,.image-attachment video{display:block;box-sizing:border-box;width:var(--image-width,100%);height:auto;border:1px solid ${c.line};border-radius:7px;background:${c["media-bg"]}}.image-attachment video{background:${c["video-bg"]}}.video-unplayable{box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid ${c["notice-line"]};border-radius:8px;background:${c["notice-bg"]};color:${c["notice-ink"]};font-size:13px}.image-attachment.is-unplayable figcaption{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}.image-attachment figcaption{display:none}.image-attachment:hover figcaption,.image-attachment:focus-within figcaption{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}`,
    `.image-attachment>figcaption,.image-attachment:is(:hover,:focus-within,.is-unplayable)>figcaption{position:relative;box-sizing:border-box;width:var(--image-width,100%);min-width:min(100%,280px);max-width:100%;padding:10px 12px;border:1px solid ${c.accent};border-radius:8px;background:${c["accent-soft"]};box-shadow:0 3px 10px ${c["shadow-soft"]};font-size:14px}.image-attachment>figcaption::before{content:"";position:absolute;top:-5px;left:50%;width:8px;height:8px;background:${c["accent-soft"]};border-top:1px solid ${c.accent};border-left:1px solid ${c.accent};transform:translateX(-50%) rotate(45deg)}.image-attachment>figcaption>div{flex:1;min-width:0;overflow-wrap:anywhere}.image-attachment>figcaption>button{flex:none}.image-attachment:is(:hover,:focus-within)>:is(img,video,.pdf-frame){border-color:${c.accent}}`,
    // 本文の外の button(ページの帯・見出しの位置・拡大表示)は、それぞれの規則に書く(render-unify ①)。
    BUTTON_CSS.replace("button{", ".attachment button,.image-attachment button{"),
    `.doc-link{color:${c.accent};text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}.meta{color:${c.muted};font-size:13px}.page-break{height:0;margin:0}`,
    // リンクはいつもリンクの色(青)で出す(Issue #281。ユーザー決定「案B: リンクはいつも青」)。文字色を付けた文字にリンクを付けると、文字色は a.doc-link の中の span に付くので、そのままでは文字色が見えた。文書の文字色(データ)は残し、見せ方だけを決める(エディタと保存HTMLで同じ)。自由な色は style に書かれるので !important が要る。
    `.doc-link :is([style*="color"],[class^="c-"],[class*=" c-"]){color:inherit!important}`,
    `@media print{
details::details-content{content-visibility:visible;display:block}details.toggle>summary::before{-webkit-mask-image:${mask("caret-down")};mask-image:${mask("caret-down")}}
h2,h3,h4,h5,h6,details.toggle>summary{break-after:avoid}tr,img,figure,pre,.doc-chart,.doc-math,.todo,li,.numbered-item,.attachment,.toc{break-inside:avoid}thead{display:table-header-group}.page-break{break-after:page}
.doc-chart-source,.attachment button{display:none}.doc-caption-table{break-after:avoid}
p:has(+ :is(.doc-chart,figure,.doc-math,table,.doc-caption-table)){break-after:avoid}}`,
  ].join("\n")) + "\n" + fillScrolled(".doc-chart-canvas");
  // ---- 段組みの枠(render-unify ③ の 11。エディタと保存HTMLで同じ要素・同じ規則) ----
  // 列の中の余白(行のつまみの欄の分)はそれぞれの組みに置く。積む規則が勝つよう本文の規則の後に置く。
  const COLUMNS_CSS = scoped([
    `.doc-columns{display:grid;column-gap:${COLUMN_GAP};align-items:start}.doc-column{min-width:0}`,
    `@media(max-width:${COLUMN_STACK_WIDTH}){.doc-columns{display:block;margin-left:0;margin-right:0}.doc-column{padding:0}.doc-column+.doc-column{margin-top:${COLUMN_STACK_SPACE};padding-top:${COLUMN_STACK_SPACE};border-top:1px solid ${c["faint-line"]}}}`,
  ].join("\n"), ":where(.doc-body,.blocks)");
  const PORTABLE_BASE_CSS = PORTABLE_FRAME_CSS + "\n" + PORTABLE_BODY_CSS + "\n" + COLUMNS_CSS;

  // 保存HTMLは2ページ以上の文書にだけ入れ(PORTABLE_PAGES_CSS)、エディタはいつも入れる(render-unify ③。行の中身を保存HTMLと同じ形で描く)。
  const PAGE_LINK_CSS = `:where(.doc-body) p.page-link a{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;min-height:32px;margin-left:-6px;padding:2px 6px;border-radius:5px;color:${c.accent};font-weight:700;text-decoration:none}:where(.doc-body) p.page-link a:hover{background:${c.soft}}:where(.doc-body) p.page-link a:hover .page-link-title{text-decoration:underline;text-decoration-thickness:1.5px;text-underline-offset:3px}:where(.doc-body) p.page-link .page-link-icon{display:inline-flex;flex:none;width:1.1em;height:1.1em;color:${c.ink}}:where(.doc-body) p.page-link .page-link-icon svg{display:block;width:100%;height:100%}`;
  const PAGE_LINK_EMOJI_CSS = ".page-link-icon.is-emoji{display:inline-flex;align-items:center;justify-content:center;line-height:1}";
  // ---- ページの目次(render-unify ③ の 10。エディタと保存HTMLで同じ要素・同じ規則) ----
  // 保存HTMLは、ランタイムが動いたときに html.doc-pages-ready を付ける(動かなければ目次は本文の上の箱)。エディタは index.html の html にいつも付ける(エディタはいつも1ページずつ見せる)。
  // エディタだけの部品と、目次を置く枠(グリッドの列)は style.css(編集の層)。
  const TREE_ITEM_MIDDLE = `calc(${s["block-pad"]} + 4px + .75em)`;
  const PAGE_TREE_CSS = [
    PAGE_TREE_BASE_CSS,
    // z-index:1 は、目次を本文より上に描かせるため(Issue #384)。WebKitGTK(Linux のデスクトップ版)は、スクロールする sticky の目次を合成の層にし、
    // それより後に描く本文のブロック(position:relative)を、透明な別の層へ上げる。透明な層の文字はサブピクセルで描けず、太字のように濃くなった
    // (見出しは二重の太字に見える)。z-index:0 では描く順が変わらず直らない。
    `html.doc-pages-ready .doc-page-tree{display:block;flex:none;position:sticky;top:0;z-index:1;width:var(--doc-page-tree-width,240px);max-width:none;height:100vh;margin:0;overflow:auto;box-sizing:border-box;border:0;border-right:1px solid ${c.line};border-radius:0;background:${c.soft};padding:14px 8px 24px;line-height:${s["line-height"]}}html.doc-pages-ready .doc-page-tree.is-collapsed{display:none}`,
    fillScrolled(".doc-page-tree"),
    `.doc-page-tree-resizer{display:none}html.doc-pages-ready .doc-page-tree-resizer{display:block;flex:none;position:sticky;top:0;align-self:flex-start;z-index:6;width:9px;height:100vh;margin:0 -4px 0 -5px;outline:0;cursor:col-resize;touch-action:none}.doc-page-tree-resizer::after{content:"";position:absolute;top:0;bottom:0;left:3px;width:3px;background:${c.accent};opacity:0;transition:opacity .12s ease}.doc-page-tree-resizer:hover::after,.doc-page-tree-resizer:focus-visible::after{opacity:.55}.doc-page-tree-resizer.resizing::after{opacity:1}html.doc-pages-ready .doc-page-tree.is-collapsed+.doc-page-tree-resizer{display:none}html.doc-page-tree-resizing,html.doc-page-tree-resizing *{cursor:col-resize!important;user-select:none}`,
    `.doc-page-tree-heading,.doc-page-tree-section{padding:2px 8px 8px;color:${c.muted};font-size:12px;font-weight:700}.doc-page-tree-section{margin-top:14px;padding-top:4px}`,
    `.doc-page-tree ul{margin:0;padding:0}.doc-page-tree ul ul{padding-left:18px}.doc-page-tree ul>li{padding-left:0;white-space:normal}.doc-page-tree ul>li::before{content:none}.doc-page-tree ul ul>li{position:relative}.doc-page-tree ul ul>li::before,.doc-page-tree ul ul>li::after{content:"";position:absolute;left:-10px;width:auto;height:auto;border-radius:0;transform:none;background:none;pointer-events:none}.doc-page-tree ul ul>li::before{top:0;bottom:0;border-left:1px solid ${c.rule}}.doc-page-tree ul ul>li:last-child::before{bottom:auto;height:${TREE_ITEM_MIDDLE}}.doc-page-tree ul ul>li::after{top:${TREE_ITEM_MIDDLE};width:13px;border-top:1px solid ${c.rule}}`,
    `.doc-page-tree-item{display:block;min-height:28px;box-sizing:border-box;padding:4px 8px;border-radius:5px;color:inherit;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.doc-page-tree-item:hover{background:${c.hover}}.doc-page-tree-item.is-current{background:${c["accent-soft"]};font-weight:650}.doc-page-tree-item.is-repeated{color:${c.muted}}`,
    `@media(max-width:${fmt.NARROW_LAYOUT_WIDTH}px){html.doc-pages-ready .doc-page-tree,html.doc-pages-ready .doc-page-tree.is-collapsed{display:block;position:fixed;left:0;top:0;bottom:0;z-index:25;width:min(280px,85vw);height:auto;transform:translateX(-100%);transition:transform .15s ease;box-shadow:0 12px 36px ${c.shadow}}html.doc-pages-ready .doc-page-tree.is-overlay-open{transform:none}html.doc-pages-ready .doc-page-tree-resizer{display:none}}`,
    "@media print{.doc-page-tree,.doc-page-tree-resizer{display:none!important}}",
  ].join("\n");
  // ページの場所は、長い名前は「…」で詰めて1行のままにする。縮む割合は 親 4 : 今のページ 1。
  const PAGE_NAV_CSS = [
    `.doc-page-nav{min-width:32px;min-height:32px;padding:0 6px;border:1px solid transparent;border-radius:6px;background:transparent;color:${c.ink};font:inherit;font-size:16px;line-height:1;cursor:pointer}.doc-page-nav svg{display:block;width:16px;height:16px;margin:auto}.doc-page-nav:hover:not(:disabled){background:${c.hover}}.doc-page-nav:disabled{color:${c.muted};opacity:.45;cursor:default}`,
    `.doc-page-path{display:flex;align-items:center;min-width:0;max-width:100%;padding:0 2px;font-size:13.5px;line-height:20px;white-space:nowrap;overflow:hidden}.doc-page-path:empty{display:none}.doc-page-path-item{flex:0 4 auto;min-width:1.5em;overflow:hidden;text-overflow:ellipsis;color:${c.muted};text-decoration:none}.doc-page-path-item:hover{color:${c.ink};text-decoration:underline}.doc-page-path-current{flex:0 1 auto;min-width:2.5em;overflow:hidden;text-overflow:ellipsis;color:${c.ink};font-weight:600}.doc-page-path-sep{flex:none;margin:0 6px;color:${c.sep}}`,
  ].join("\n");
  const PAGE_TREE_ICON_CSS = ".doc-page-tree-icon{display:inline-block;width:1.25em;margin-right:.3em;text-align:center}";
  // 2ページ以上のときだけ足す。スクリプトが動いたとき(html.doc-pages-ready)だけ今のページ以外を隠す。動かなければ、全ページが縦に並ぶ表示のまま、目次は本文の上にリンクの箱として出る。印刷は全ページ。
  const PORTABLE_PAGES_CSS = [
    `.doc-page-bar{display:none}.doc-page-tree{box-sizing:border-box;width:calc(100% - 40px);max-width:860px;margin:24px auto 0;padding:12px 14px;border:1px solid ${c["toc-line"]};border-radius:6px;background:${c["toc-bg"]}}`,
    // 本文の欄(.doc-view)は横を切り抜かない(Issue #384)。位置の指定がある箱が切り抜くと、WebKitGTK は中の位置の指定がある本文(箇条書きなど)を
    // 透明な層へ回し、文字が太字のように濃くなった。題名の帯の影が左へ伸びる分は、上に描く目次(z-index と不透明な背景)が隠す。
    `html.doc-pages-ready .doc-app{display:flex;align-items:flex-start;min-height:100vh}html.doc-pages-ready .doc-view{flex:1;min-width:0}`,
    `html.doc-pages-ready .doc-page:not(.is-current){display:none}html.doc-pages-ready .doc-page>h1.page-title{margin-top:0}`,
    `html.doc-pages-ready .doc-page-bar{flex-wrap:wrap}.doc-page-bar>.doc-page-path{flex:0 0 100%}`,
    `html.doc-pages-ready .doc-page-bar{display:flex;gap:2px;position:sticky;top:0;z-index:5;padding:8px 12px;border-bottom:1px solid ${c["faint-line"]};background:${c["bar-bg"]}}`,
    PAGE_LINK_CSS,
    `@media print{html.doc-pages-ready .doc-page:not(.is-current){display:block}.doc-page-bar{display:none!important}.doc-page+.doc-page{break-before:page}.doc-page>h1.page-title{margin-top:0}}`,
  ].join("\n");

  const PORTABLE_BACKLINKS_CSS = `.doc-backlinks{float:right;position:relative;z-index:6;margin:8px 0 0 12px;font-size:13.5px;line-height:1.4}`
    + `.doc-backlinks>summary{list-style:none;display:inline-flex;align-items:center;gap:4px;height:34px;padding:0 8px;border-radius:6px;color:${c.muted};cursor:pointer;font-variant-numeric:tabular-nums;user-select:none}`
    + ".doc-backlinks>summary::-webkit-details-marker{display:none}.doc-backlinks>summary .ui-icon{width:18px;height:18px}"
    + `.doc-backlinks>summary:hover,.doc-backlinks[open]>summary{background:${c.soft};color:${c.ink}}`
    + `.doc-backlinks-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:26;box-sizing:border-box;width:min(340px,calc(100vw - 24px));max-height:min(420px,calc(100vh - 24px));overflow:auto;border:1px solid ${c.line};border-radius:8px;background:${c.surface};box-shadow:0 12px 36px ${c.shadow};padding:6px;color:${c.ink}}`
    + `.doc-backlinks-head{padding:4px 8px;color:${c.muted};font-size:12px}`
    + fillScrolled(".doc-backlinks-menu")
    + `.doc-backlinks .menu-item{box-sizing:border-box;display:grid;grid-template-columns:30px 1fr;gap:8px;align-items:center;padding:5px 9px;border-radius:6px;color:${c.ink};text-decoration:none}`
    + `.doc-backlinks .menu-item:hover,.doc-backlinks .menu-item:focus-visible{background:${c.soft}}`
    + `.doc-backlinks .menu-icon{width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:5px;background:${c.soft};color:${c.muted}}.doc-backlinks .menu-icon .ui-icon{width:18px;height:18px}`
    + `.doc-backlinks .menu-title{font-weight:650}.doc-backlinks .menu-desc{color:${c.muted};font-size:12px}`
    + "@media print{.doc-backlinks{display:none}}";
  const PORTABLE_PAGE_HEAD_CSS = `.doc-page-head{margin:0 0 26px -50px;padding-bottom:18px;background:${c["title-band"]};box-shadow:0 0 0 100vmax ${c["title-band"]},0 1px 0 100vmax ${c["title-band-line"]};clip-path:inset(-80px -100vmax -1px -100vmax)}`
    + ".doc-page-head>h1{margin:0;padding:0;background:none;box-shadow:none;clip-path:none}"
    + ".doc-page-icon{width:64px;height:64px;margin:0 0 8px;font-size:52px;line-height:64px;text-align:center;user-select:none}"
    + ".doc-page-head.page-title{margin-top:48px}html.doc-pages-ready .doc-page>.doc-page-head.page-title{margin-top:0}"
    + `.doc-cover{height:${fmt.PAGE_COVER_HEIGHT}px;margin-top:-42px}.doc-page+.doc-page>.doc-cover{margin-top:48px}html.doc-pages-ready .doc-page>.doc-cover{margin-top:-42px}html.doc-pages-ready .doc-view{position:relative}`
    + `.doc-cover img{position:absolute;left:0;right:0;width:100%;height:${fmt.PAGE_COVER_HEIGHT}px;object-fit:cover;display:block;background:${c["placeholder-bg"]}}`
    + ".doc-page-head.has-cover{margin-top:0;padding-top:42px;clip-path:inset(0 -100vmax -1px -100vmax)}"
    + PAGE_TREE_ICON_CSS + PAGE_LINK_EMOJI_CSS
    // 紙では main の余白が 0 なので、カバーを上の余白へ引き上げない(各ページは紙の頭から始まる)。
    + "@media print{.doc-page-head{margin-left:0}.doc-page-head.page-title{margin-top:0}.doc-cover{margin-top:0!important;break-inside:avoid}}";

  // 見出しの場所の縮む割合は 親 4 : 今の見出し 1。
  const PORTABLE_HEADING_PATH_CSS = `.doc-heading-path{position:fixed;z-index:4;display:flex;align-items:center;box-sizing:border-box;height:30px;padding-right:16px;border-bottom:1px solid ${c.line};background:${c.surface};box-shadow:0 4px 10px ${c["shadow-soft"]};font-size:13.5px;line-height:1.5;white-space:nowrap;overflow:hidden}.doc-heading-path[hidden]{display:none}`
    + `.doc-heading-path button{flex:0 4 auto;min-width:2.5em;overflow:hidden;text-overflow:ellipsis;padding:0;border:0;background:none;color:${c.muted};font:inherit;font-weight:500;cursor:pointer}.doc-heading-path button:last-child{flex-shrink:1;color:${c.ink};font-weight:650}.doc-heading-path button:hover{color:${c.ink};text-decoration:underline}.doc-heading-path span{flex:none;margin:0 8px;color:${c.sep}}`
    + `.doc-heading-path .doc-heading-path-fold{flex:none;min-width:0;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-right:3px;border-radius:4px;color:${c.muted}}.doc-heading-path .doc-heading-path-fold:hover{background:${c.soft};color:${c.ink};text-decoration:none}.doc-heading-path .doc-heading-path-fold svg{width:9px;height:9px}`
    + "@media print{.doc-heading-path{display:none!important}}";

  // 見出しの番号と名前のあいだは 0.5em(エディタの ::before と同じ)。目次の番号も同じ間をあける。
  const PORTABLE_HEADING_NUMBER_CSS = scoped(".heading-number{margin-right:.5em}.toc a .toc-number{flex:none;margin-right:.5em;font-variant-numeric:tabular-nums}");

  const PORTABLE_BLOCK_COLOR_CSS = scoped(`.block-fg{color:var(--block-fg)}.block-fg>h6{color:inherit}ul.block-fg>li::before,details.toggle>summary.block-fg::before{background:var(--block-fg)}.block-fg>.numbered-marker{color:var(--block-fg)}.todo.block-fg:not(.done)>.todo-mark{color:${c.ink}}`
    + ".block-bg{background:var(--block-bg);border-radius:5px;box-shadow:-6px 0 0 var(--block-bg),6px 0 0 var(--block-bg)}.quote.block-bg{box-shadow:6px 0 0 var(--block-bg)}"
    + `.callout{position:relative;box-sizing:border-box;min-height:${s["block-min-height"]};margin:4px -6px;padding:10px 12px 10px 44px;border-radius:5px}.callout.block-bg{box-shadow:none}`
    + ".callout-icon{position:absolute;left:12px;top:9.25px;width:24px;height:24px;font-size:18px;line-height:24px;text-align:center;user-select:none}"
    + `.callout-text{white-space:pre-wrap;tab-size:${s["tab-size"]};overflow-wrap:anywhere}@media print{.callout{break-inside:avoid}}`);

  // エディタにも入れる(render-unify ③)。上下の余白はエディタでは行どうしの間を引く(EDITOR_BODY_FRAME_CSS)。
  const MATH_MARGIN = "6px";
  const PORTABLE_MATH_CSS = scoped(".doc-math{margin:" + MATH_MARGIN + " -6px}");

  const PORTABLE_ZOOM_CSS = `.doc-zoom{position:fixed;z-index:20;inset:0;overflow:hidden;background:${c.overlay};user-select:none;touch-action:none}.doc-zoom[hidden]{display:none}.doc-zoom:focus{outline:0}`
    + `.doc-zoom.is-pannable{cursor:grab}.doc-zoom.is-dragging{cursor:grabbing}.doc-zoom img{display:block;border-radius:4px;box-shadow:0 18px 60px ${c["overlay-shadow"]}}`
    + `.doc-zoom .doc-chart.doc-zoom-svg{overflow:hidden;border-radius:4px;background:${c.surface};box-shadow:0 18px 60px ${c["overlay-shadow"]}}.doc-zoom .doc-zoom-svg svg{display:block}`
    + scoped("figure.image-attachment img,.doc-chart-canvas svg{cursor:zoom-in}") + "@media print{.doc-zoom{display:none!important}}";

  const PORTABLE_BLOCK_TARGET_CSS = scoped(`.block-target{border-radius:4px}.block-target:target{animation:doc-ref-flash 1.6s ease-out}@keyframes doc-ref-flash{0%,25%{background:${c.flash}}100%{background:transparent}}`);

  const PORTABLE_AUDIO_CSS = scoped(".audio-attachment{flex-wrap:wrap}.audio-attachment>div{flex:1 1 0;min-width:0}.audio-attachment audio{display:block;flex:1 0 100%;width:100%;height:40px}.audio-attachment .video-unplayable{flex:1 0 100%}"
    + "@media print{.audio-attachment audio{display:none}}");

  const PORTABLE_PDF_CSS = scoped(`.pdf-attachment .pdf-frame{position:relative;box-sizing:border-box;width:var(--image-width,100%);overflow:hidden;border:1px solid ${c.line};border-radius:7px;background:${c["media-bg"]}}`
    + '.pdf-attachment[data-pdf-view="preview"] .pdf-frame{aspect-ratio:1/1.414;cursor:zoom-in}.pdf-attachment[data-pdf-view="read"] .pdf-frame{height:var(--pdf-height,300px)}'
    + `.pdf-frame iframe{display:block;width:100%;height:100%;border:0;background:${c.surface}}.pdf-attachment[data-pdf-view="preview"] iframe{pointer-events:none}`
    + `.pdf-fallback{display:grid;place-items:center;box-sizing:border-box;height:100%;padding:12px;color:${c.muted};font-size:13px;text-align:center}.pdf-frame.is-ready .pdf-fallback{display:none}`
    + `.pdf-open-hint{position:absolute;right:8px;bottom:8px;padding:3px 8px;border-radius:6px;background:${c["overlay-hint"]};color:${c["on-accent"]};font-size:12px;pointer-events:none}`
    + "@media print{.pdf-frame iframe,.pdf-open-hint{display:none!important}.pdf-frame .pdf-fallback{display:grid!important}.pdf-attachment .pdf-frame{aspect-ratio:auto!important;height:auto!important}}")
    + "@media print{.doc-pdf-view{display:none!important}}";

  // 3D のメッシュ(Issue #336)の枠は 16:10。印刷の枠ではスクリプトが動かないので、道具の帯と押す所は出さず、名前の囲み .mesh-fallback を見せる。
  const PORTABLE_MESH_CSS = scoped(`.mesh-attachment .mesh-frame{position:relative;box-sizing:border-box;display:flex;flex-direction:column;width:var(--image-width,100%);aspect-ratio:16/10;overflow:hidden;border:1px solid ${c.line};border-radius:7px;background:${c["media-bg"]}}`
    + `.mesh-fallback{display:grid;place-items:center;box-sizing:border-box;height:100%;padding:12px;color:${c.muted};font-size:13px;text-align:center}`
    + `.mesh-stage{position:relative;flex:1 1 auto;min-height:0}.mesh-canvas{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:grab;outline:none}.mesh-canvas:active{cursor:grabbing}`
    + `.mesh-canvas:focus-visible{box-shadow:inset 0 0 0 2px ${c.accent}}.mesh-poster{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}`
    + `.mesh-placeholder{position:absolute;inset:0;display:grid;place-items:center;box-sizing:border-box;padding:12px 12px 56px;color:${c.muted};font-size:13px;text-align:center;overflow-wrap:anywhere}`
    + `.mesh-open{position:absolute;left:50%;top:50%;transform:translate(-50%,-10%);padding:6px 14px;border:1px solid ${c.line};border-radius:6px;background:${c.surface};color:${c.ink};font:inherit;font-size:13px;cursor:pointer}.mesh-open:hover{background:${c.hover}}.mesh-open:disabled{cursor:progress;color:${c.muted}}`
    + `.mesh-message{position:absolute;left:8px;right:8px;bottom:8px;padding:4px 8px;border-radius:6px;background:${c["error-bg"]};color:${c.danger};font-size:12px;text-align:center}`
    + `.mesh-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:6px 8px;border-top:1px solid ${c.line};background:${c.surface};font-size:12px;color:${c.ink}}.mesh-bar-group{display:flex;align-items:center;gap:4px}.mesh-bar-tail{margin-left:auto}`
    + `.mesh-bar :is(button,select){box-sizing:border-box;height:24px;padding:0 8px;border:1px solid ${c.line};border-radius:5px;background:${c.surface};color:${c.ink};font:inherit;font-size:12px;cursor:pointer}.mesh-bar :is(button,select):hover:not(:disabled){background:${c.hover}}.mesh-bar :is(button,select):disabled{color:${c.muted};cursor:default}`
    + `.mesh-bar button[aria-pressed="true"]{background:${c["accent-soft"]};border-color:${c.accent}}.mesh-section-offset{width:120px;accent-color:${c.accent}}.mesh-info{color:${c.muted};white-space:nowrap}.mesh-warning{flex:1 0 100%;color:${c.muted}}`
    + "@media print{.mesh-bar,.mesh-open,.mesh-message{display:none!important}}");

  // 小さい文字は大きさのトークンを 0.875 倍にする(エディタの .doc-text-small と同じ値)。記号の縦の位置は、保存HTMLの組み方での1行目の中心へ合わせ直す。
  function portableDocumentTextCss({ fontStack = "", small = false } = {}) {
    const font = fontStack ? "main{font-family:" + fontStack + "}" : "";
    if (!small) return font;
    return font + "main{" + smallTextTokens() + ";font-size:" + s["font-size"] + ";--marker-line-center:" + SMALL_MARKER_LINE_CENTER + "}" + smallMarkerCss("main");
  }
  function smallMarkerCss(scope) {
    return [["h2", "30.01px"], ["h3", "22.51px"], ["h4", "18.63px"], ["h5", "15.8px"], ["h6", "12.88px"]]
      .map(([tag, top]) => scope + " details.toggle>summary:has(>" + tag + ")::before{top:" + top + "}").join("") + scope + " .callout-icon{top:7.84px}";
  }

  // ---- エディタの行の描いた中身の入れ物(render-unify ③。docs/render-unify-design.md §7.1) ----
  // エディタは、移した種類の行の中身を保存HTMLと同じ HTML で描き、入れ物 .block-body に doc-body を付ける(本文の規則がそのまま効く)。行どうしの間隔は行の入れ物(.block-node の 2px)が持つので、描いた要素の上下の余白は 0 にする(区切り線は保存HTMLの余白から行どうしの間を引いた値。前後の段落の余白と重なる保存HTMLの間隔と同じになる)。
  const EDITOR_BODY_FRAME_CSS = [
    `.block-body{grid-column:2;min-width:0;box-sizing:border-box;padding:0 6px;line-height:${s["line-height"]};--marker-line-center:${MARKER_LINE_CENTER}}`,
    ".block-body>*,.block-body>details.toggle{margin-top:0;margin-bottom:0}.block-body>details.toggle>summary{margin-bottom:0}",
    `.block-body>hr{margin-top:calc(${HR_MARGIN_TOP} - ${s["block-gap"]});margin-bottom:calc(${HR_MARGIN_BOTTOM} - ${s["block-gap"]})}`,
    // 余白の広い部品も、保存HTMLの余白から行どうしの間を引いた値(数式の上下 6px)。
    `.block-body>.doc-math{margin-top:calc(${MATH_MARGIN} - ${s["block-gap"]});margin-bottom:calc(${MATH_MARGIN} - ${s["block-gap"]})}`,
    `.block-body>.doc-chart{margin-top:calc(${CHART_MARGIN_TOP} - ${s["block-gap"]});margin-bottom:calc(${CHART_MARGIN_BOTTOM} - ${s["block-gap"]})}.block-body>.doc-chart:has(>.doc-caption){margin-bottom:0}`,
    `.block-body>.attachment{margin-top:calc(${ATTACHMENT_MARGIN} - ${s["block-gap"]});margin-bottom:calc(${ATTACHMENT_MARGIN} - ${s["block-gap"]})}`,
    `.block-body>.image-attachment{margin-top:calc(${IMAGE_MARGIN_TOP} - ${s["block-gap"]});margin-bottom:calc(${IMAGE_MARGIN_BOTTOM} - ${s["block-gap"]})}.block-body>.image-attachment:has(>.doc-caption){margin-bottom:0}`,
    // 表: 本文の欄に直に置く表と見せる高さの箱は、保存HTMLの余白から行どうしの間を引いた値。題名のすぐ下は保存HTMLと同じ(同じ入れ物の中なので引かない)。
    // 広い表の箱(.doc-table-scroll)の中の表は、保存HTMLと同じく箱の中で余白を持つ(下だけ行どうしの間を引く)。
    `.block-body>table.doc-table,.block-body>.doc-table-view{margin-top:calc(${TABLE_MARGIN_TOP} - ${s["block-gap"]});margin-bottom:calc(${TABLE_MARGIN_BOTTOM} - ${s["block-gap"]})}`,
    `.block-body>.doc-caption-table+table.doc-table,.block-body>.doc-caption-table+.doc-table-view{margin-top:${TABLE_AFTER_CAPTION}}.block-body>.doc-table-scroll:not(.doc-table-view)>table.doc-table{margin-bottom:calc(${TABLE_MARGIN_BOTTOM} - ${s["block-gap"]})}`,
    ".doc-text-small .block-body{--marker-line-center:" + SMALL_MARKER_LINE_CENTER + "}" + smallMarkerCss(".doc-text-small .block-body"),
  ].join("\n");
  // エディタの段組みの列の間の幅のつまみは、列の後ろにまとめて置き(「列 + 列」の規則が保存HTMLと同じに効く)、左の列と同じ升の右端から列の間(COLUMN_GAP)へはみ出させる(外の幅は 0 なので列の幅を変えない)。絶対位置にしなかったのは、3,000 ブロックの入れ子の文書で構造の操作の描画が約 2ms 遅くなったため(v320 で測った)。
  const EDITOR_COLUMNS_CSS = `.blocks .doc-columns>.column-resizer{position:relative;justify-self:end;align-self:stretch;width:${COLUMN_GAP};margin-right:calc(-1 * ${COLUMN_GAP})}`
    + `@media(max-width:${COLUMN_STACK_WIDTH}){.blocks .doc-columns>.column-resizer{display:none}}`;
  const EDITOR_FRAME_CSS = `:root{--doc-cover-height:${fmt.PAGE_COVER_HEIGHT}px}`
    + `@media(max-width:${fmt.NARROW_LAYOUT_WIDTH}px){html body.table-focus .doc{padding-left:12px;padding-right:12px}}`;
  function editorBodyCss() {
    return [PORTABLE_BODY_CSS, COLUMNS_CSS, PORTABLE_BLOCK_COLOR_CSS, PORTABLE_HEADING_NUMBER_CSS, PAGE_LINK_CSS, scoped(PAGE_LINK_EMOJI_CSS), PORTABLE_MATH_CSS, PORTABLE_AUDIO_CSS, PORTABLE_PDF_CSS, PORTABLE_MESH_CSS, EDITOR_BODY_FRAME_CSS, EDITOR_COLUMNS_CSS, PAGE_TREE_CSS, PAGE_TREE_ICON_CSS, PAGE_NAV_CSS, HEADING_PATH_BASE_CSS, PORTABLE_HEADING_PATH_CSS, EDITOR_FRAME_CSS].join("\n");
  }

  // 値は fmt.COLOR_PALETTE の1か所(書式バー・ブロックのメニューと同じ)。表のセルは本体の背景の規則(0,2,2)に勝つよう table.doc-table td を付ける。
  function paletteColorCss(names) {
    return fmt.COLOR_PALETTE.filter((item) => names.includes(item.name)).map((item) => `.c-${item.name}{color:${item.text};--block-fg:${item.text}}.bg-${item.name}{background-color:${item.background};--block-bg:${item.background}}`
      + `table.doc-table :is(td,th).c-${item.name}{color:${item.text}}table.doc-table :is(td,th).bg-${item.name}{background-color:${item.background}}`).join("");
  }

  function portableCss(features = {}) {
    const parts = [tokensCss(), SHARED_CSS.base, PORTABLE_BASE_CSS];
    if (features.multiPage) parts.push(PAGE_TREE_CSS, PAGE_NAV_CSS, PORTABLE_PAGES_CSS);
    if (features.headingPath) parts.push(HEADING_PATH_BASE_CSS, PORTABLE_HEADING_PATH_CSS);
    if (features.headingNumbers) parts.push(PORTABLE_HEADING_NUMBER_CSS);
    if (features.zoom || features.pdf) parts.push(OVERLAY_BASE_CSS, SHARED_CSS.zoomClose);
    if (features.math) parts.push(SHARED_CSS.mathBlock, PORTABLE_MATH_CSS);
    if (features.zoom) parts.push(ZOOM_CHART_BASE_CSS, SHARED_CSS.zoomBar, PORTABLE_ZOOM_CSS, SHARED_CSS.menu);
    if (features.pdf) parts.push(SHARED_CSS.pdfView, PORTABLE_PDF_CSS);
    if (features.mesh) parts.push(PORTABLE_MESH_CSS);
    if (features.blockLink) parts.push(SHARED_CSS.blockLink + PORTABLE_BLOCK_TARGET_CSS);
    if (features.blockColor) parts.push(PORTABLE_BLOCK_COLOR_CSS);
    if (features.paletteColors?.length) parts.push(paletteColorCss(features.paletteColors));
    if (features.audio) parts.push(PORTABLE_AUDIO_CSS);
    if (features.date) parts.push(SHARED_CSS.date);
    // 文書の書体・小さい文字は最後に置いて、上の寸法に勝たせる。
    if (features.backlinks) parts.push(PORTABLE_BACKLINKS_CSS);
    if (features.pageHead) parts.push(PORTABLE_PAGE_HEAD_CSS);
    const text = portableDocumentTextCss(features.documentText);
    if (text) parts.push(text);
    if (features.code) parts.push(SHARED_CSS.codeTokens);
    return parts.join("\n");
  }

  return Object.freeze({
    COLORS: Object.freeze({ ...COLORS }),
    CODE_TOKEN_COLORS: Object.freeze({ ...CODE_TOKEN_COLORS }),
    SIZES: Object.freeze({ ...SIZES }),
    SHARED_CSS: Object.freeze({ ...SHARED_CSS }),
    tokensCss,
    COLUMN_GAP,
    paletteColorCss,
    smallTextTokens,
    codeTokenCss,
    editorCss,
    editorBodyCss,
    installEditorStyle,
    portableCss,
  });
})();
// エディタ(index.html の <head>)では読み込んだその場で入れる(style.css より前。最初の描画から値がそろう)。
window.DocumentStyle.installEditorStyle();
