// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// 保存 HTML に書き出す部分(ランタイムのスクリプトとスタイル)は、MIT-0 でも出している(保存 HTML の注釈。THIRD_PARTY_NOTICES.md の「保存HTML」)。
window.SingleHtmlFormat = (() => {
  // 保存ファイルの形式名。アプリ名とは別のもので、変えない(変えると既存のファイルが開けなくなる。CLAUDE.md「必ず守ること」5)。
  const FORMAT = "SingleHtmlTechnicalDocument";
  // 形式の版 2.0 は作り直し(CLAUDE.md「必ず守ること」4 の、この1回限りの例外。docs/format-2.0-design.md)。1.0 以前と版の無いファイルは、
  // 開くときに取り込みの入口(innerOfLegacyFormat)で中の形に直して開き、保存すると 2.0 で書く(2026-10-29 ユーザー指示。PR8 でいったん「開けない」にしたのを改めた)。
  // 版を上げずに 2.0 へ足したもの(3D の orientation。Issue #336)がある。公開し直すまで互換を置いているため(同 4)。
  // 形式の項目に、ユーザー指示で決めたものがある。
  //  - 表のセルのリンク cell.link は、データベースの列だけでなくどの表のセルにも付けられる(ユーザー指示「表とデータベースは本質的に一緒。表でリンクできないのにデータベースではできる、というのはありえない」。v269)
  //  - 添付の attachmentView: "file" は、画像・動画・音声でもファイルのカードで見せる(ユーザー指示「ただのファイルとして表示したいときもある」。v273)
  //  - PDF の添付は、既定が「1ページ目の見本」で、"read" が「中で読む」(ユーザー指示「PDF をダウンロードせずに、その場で開いて閲覧できる機能がほしい」「動画のように…選べるように」。v277)
  // 保存形式の版(開くときに読む)。アプリの版(APP_VERSION)とは別に動く(HANDOVER §4.54)。
  const VERSION = "2.8";
  // このアプリの版(セマンティック バージョニング。上げるのは公開のリリースのときだけ)。ほかの場所の版はここに合わせる(versionSuite が見張る)。
  const APP_VERSION = "1.2.0";
  const CHUNK_SIZE = 64 * 1024;

  // 書式つきの本文(text と html)を持つ種別。ブロックの色(#162)もこの種別だけに効く。#206。
  const RICH_TEXT_BLOCK_TYPES = new Set([
    "paragraph", "heading1", "heading2", "heading3", "heading4", "heading5",
    "toggleHeading1", "toggleHeading2", "toggleHeading3", "toggleHeading4", "toggleHeading5",
    "bullet", "numbered", "todo", "toggle", "quote", "callout",
  ]);

  // ---- 色の一覧(Issue #162) ----
  // 文中の色(書式バーの文字色・背景色)とブロックの色(ブロックのメニューの「色」)は、この1つの一覧の値を使う(規則 8。値を場所ごとに
  // 書かない)。並びと名前は Notion のブロックの色と同じ。name は保存する値(文字の色は name、背景の色は name + "_background"。Notion の block_color と同じ形)。
  // 作図の色もこの一覧から作る(ユーザー指示 2026-12-10「本文の色をマスターにして、作図の色を合わせてほしい。青緑だけは作図の色を本文に足す」。Issue #368)。
  // 青緑は Notion に無い色なので、Notion へ写すと色なしになる。
  const COLOR_PALETTE = [
    { name: "gray", label: "Gray", ja: "グレー", text: "#6b7078", background: "#eef0f2" },
    { name: "brown", label: "Brown", ja: "茶", text: "#8b5e3c", background: "#f2e9e1" },
    { name: "orange", label: "Orange", ja: "オレンジ", text: "#c45f16", background: "#feecd8" },
    { name: "yellow", label: "Yellow", ja: "黄", text: "#9a6a00", background: "#fff1a8" },
    { name: "green", label: "Green", ja: "緑", text: "#16835f", background: "#ddf3e8" },
    { name: "teal", label: "Teal", ja: "青緑", text: "#0f6e56", background: "#e1f5ee" },
    { name: "blue", label: "Blue", ja: "青", text: "#0b6bcb", background: "#dfeefd" },
    { name: "purple", label: "Purple", ja: "紫", text: "#7651a8", background: "#eee6f7" },
    { name: "pink", label: "Pink", ja: "ピンク", text: "#b34778", background: "#f8e2eb" },
    { name: "red", label: "Red", ja: "赤", text: "#c13f2f", background: "#fde8e5" },
  ];
  // 色の一覧に並べる順と、先頭の「色なし」の値。本文の書式バーと作図の右の設定で同じものを使う(Issue #368)。
  const TEXT_COLOR_ORDER = ["red", "blue", "green", "teal", "gray", "brown", "orange", "yellow", "purple", "pink"];
  const BACKGROUND_COLOR_ORDER = ["gray", "red", "blue", "green", "teal", "brown", "orange", "yellow", "purple", "pink"];
  const DEFAULT_TEXT_COLOR = "#202124";
  const BACKGROUND_SUFFIX = "_background";

  // 外から来た色を寄せずに持つため、パレットの名前のほかに自由な色 "#rrggbb" も受ける(ユーザー決定 2026-10-28)。知らない名前は ""。
  function normalizeBlockColor(value) {
    if (typeof value !== "string") return "";
    const background = value.endsWith(BACKGROUND_SUFFIX);
    const name = background ? value.slice(0, -BACKGROUND_SUFFIX.length) : value;
    if (/^#[0-9a-f]{6}$/i.test(name)) return name.toLowerCase() + (background ? BACKGROUND_SUFFIX : "");
    return COLOR_PALETTE.some((item) => item.name === name) ? value : "";
  }

  // ---- 呼び出し(コールアウト。Issue #161) ----
  // 自由な絵文字の選び方は #175。
  const CALLOUT_DEFAULT_ICON = "💡";
  const CALLOUT_ICONS = ["💡", "⚠️", "❗", "❓", "ℹ️", "✅", "❌", "📌", "📝", "📎", "🔥", "⭐", "🚧", "🔒", "💬", "🎯"];
  // 開いたファイル・貼り付けは信用しない。書き出すときは必ず escapeHtml を通すので、ここは「絵文字らしくないものを持ち込ませない」ための形の検査。
  const CALLOUT_ICON_PATTERN = /^[\p{Extended_Pictographic}\p{Regional_Indicator}‍︎️⃣\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}#*0-9]+$/u;
  function isCalloutIcon(value) {
    return typeof value === "string" && value.length <= 32 && CALLOUT_ICON_PATTERN.test(value)
      && /[\p{Extended_Pictographic}\p{Regional_Indicator}⃣]/u.test(value);
  }
  function calloutIcon(block) {
    return isCalloutIcon(block?.icon) ? block.icon : CALLOUT_DEFAULT_ICON;
  }

  // 以前の1つの欄("red_background" のように背景の色を color に持つ形。Notion の取り込みなど)も読む。
  function blockColorNames(block) {
    const out = { text: "", background: "" };
    const own = normalizeBlockColor(block?.color);
    if (own.endsWith(BACKGROUND_SUFFIX)) out.background = own.slice(0, -BACKGROUND_SUFFIX.length);
    else out.text = own;
    const background = normalizeBlockColor(block?.bgColor);
    if (background) out.background = background.endsWith(BACKGROUND_SUFFIX) ? background.slice(0, -BACKGROUND_SUFFIX.length) : background;
    return out;
  }

  // エディタと保存HTMLが同じこれを使う(P7)。呼び出しは、背景の色を選んでいなければグレーの背景(Notion の呼び出しの既定と同じ)。文字の色を選んでも囲みは残る。
  function blockColorOf(block) {
    const out = { text: "", background: "" };
    if (!block || !RICH_TEXT_BLOCK_TYPES.has(block.type)) return out;
    const names = blockColorNames(block);
    const shownOf = (name, kind) => {
      const entry = COLOR_PALETTE.find((item) => item.name === name);
      // 自由な色(#rrggbb。検査済みの値だけ)はその値のまま。
      return entry ? entry[kind] : name.startsWith("#") ? name : "";
    };
    out.text = shownOf(names.text, "text");
    out.background = shownOf(names.background, "background");
    if (block.type === "callout" && !out.background) out.background = COLOR_PALETTE[0].background;
    return out;
  }

  // 保存HTMLはパレットの色を名前のクラスで描く(保存形式 2.0 の PR5)。
  function paletteNameOfHex(hex, kind) {
    const value = typeof hex === "string" ? hex.trim().toLowerCase() : "";
    return COLOR_PALETTE.find((item) => item[kind] === value)?.name || "";
  }
  // 保存HTMLの CSS は、使う色の分だけ書く。
  function paletteColorsUsed(blockHtml) {
    const names = new Set();
    for (const [, value] of String(blockHtml).matchAll(/class="([^"]*)"/g)) {
      for (const word of value.split(/\s+/)) {
        const name = /^(?:c|bg)-([a-z]+)$/.exec(word)?.[1];
        if (name && COLOR_PALETTE.some((item) => item.name === name)) names.add(name);
      }
    }
    return [...names];
  }

  // classes は元から付ける class(色の無いブロックの出力を以前と同じにするため、そのまま前に置く)。
  function blockColorAttrs(block, classes = "") {
    const color = blockColorOf(block);
    const list = classes ? [classes] : [];
    const style = [];
    if (color.text) {
      list.push("block-fg");
      const name = paletteNameOfHex(color.text, "text");
      if (name) list.push("c-" + name);
      else style.push("--block-fg:" + color.text);
    }
    if (color.background) {
      list.push("block-bg");
      const name = paletteNameOfHex(color.background, "background");
      if (name) list.push("bg-" + name);
      else style.push("--block-bg:" + color.background);
    }
    return (list.length ? ' class="' + list.join(" ") + '"' : "") + (style.length ? ' style="' + style.join(";") + '"' : "");
  }

  // ---- コードの言語と色分け(Issue #163。形式 0.8.21) ----
  // エディタ(app.js は fmt. から使う)も保存HTMLも同じ道具を使うため、escapeHtml をここから渡す(Issue #207)。
  const {
    CODE_LANGUAGES, CODE_LANGUAGE_IDS, CODE_PLAIN_LABEL, codeLanguageId, codeLanguageOf, codeLanguageLabel, CODE_TOKEN_KINDS, codeTokens, highlightedCodeHtml,
  } = window.CodeHighlight.create({ escapeHtml });

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  // "<" をすべて \u003c にする。小文字の "</script" だけを置き換えていたときは、本文の "</SCRIPT>" や "<!--<script>" でスクリプトが途中で閉じ、保存したファイルが開けなくなった(v213)。
  function escapeScriptJson(value) {
    return JSON.stringify(value, null, 2).replaceAll("<", "\\u003c");
  }

  function renderInlineMarkdown(value) {
    const text = String(value ?? "");
    const pattern = /`([^`\n]+)`|\$\$([^$\n]+?)\$\$/g;
    let html = "";
    let cursor = 0;
    let match;
    while ((match = pattern.exec(text))) {
      html += escapeHtml(text.slice(cursor, match.index));
      if (match[1] !== undefined) {
        const code = match[1].replaceAll("​", "");
        html += '<code class="inline-code" data-code="' + escapeHtml(code) + '">' + escapeHtml(code) + "</code>";
      }
      else html += renderInlineMathHtml(match[2]);
      cursor = match.index + match[0].length;
    }
    return html + escapeHtml(text.slice(cursor));
  }

  // 書体名の一部が数字で始まると、引用符が無い font-family 指定は無効になる。
  // 例: M PLUS 1 Code。そのまま代入するとスタイルが空になるため整える。
  // 複数指定は名前ごとに見る。1つでも無効な名前があると指定が丸ごと捨てられる。
  function cssFontFamilyValue(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    return text.split(",").map(cssFontFamilyName).filter(Boolean).join(", ");
  }

  // generic family（monospace など）は引用符を付けると効かなくなるため、
  // 識別子として通る名前はそのままにする。
  function cssFontFamilyName(value) {
    const name = String(value || "").trim();
    if (!name) return "";
    if (/^(".*"|'.*')$/.test(name)) return name;
    return /^[A-Za-z_-][\w-]*(\s+[A-Za-z_-][\w-]*)*$/.test(name)
      ? name
      : '"' + name.replaceAll('"', "") + '"';
  }

  let activeRefTargets = null;
  let activeHeadingNumbers = null;

  // ---- リンク(v200。ユーザー指示「URL などにリンクを付与する機能」。v202: 自動で付くのは「URL だけを貼り付けたとき」に限る) ----
  // リンクは、付けたもの(リンクのボタン・URL の貼り付け)だけ。書いてある URL の文字を勝手にリンクにしない(表示・保存のたびに URL をリンクにすると、外したリンクが描き直しで戻った。ユーザー指摘。v200)。
  // javascript: などを持ち込ませないため、行き先は http・https・mailto だけ。空白や < > " を含むものも受けない。
  function safeLinkHref(value) {
    const href = String(value ?? "").trim();
    if (/^https?:\/\/[^\s<>"]+$/i.test(href) || /^mailto:[^\s<>"]+$/i.test(href)) return href;
    return null;
  }
  // ---- 表のセルの数と書式(v232。ユーザー指示「全部対応してほしい」: 配置・数の見せ方) ----
  // 「0x10」「0b11」のような書き方は数にしない。全角の数字・符号・小数点・カンマも数として読む(v221)。
  // エディタの計算と、保存HTMLの数の見せ方が同じ読み方をするよう、ここに置く(P25)。
  const TABLE_NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
  function parseTableNumberText(text) {
    const value = String(text ?? "").trim()
      .replace(/[\uFF10-\uFF19\uFF0B\uFF0C\uFF0D\uFF0E]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0xFEE0))
      .replace(/,/g, "");
    if (!TABLE_NUMBER_PATTERN.test(value)) return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  // 数を文字にする(式の結果の見せ方)。ふつうの大きさ(0.0001 以上 1e21 未満)は小数 10 桁で丸める(0.1 + 0.2 → 0.3)。
  // それより小さい・大きい値は有効数字 12 桁で丸める。
  function formatNumberValue(value) {
    const size = Math.abs(value);
    if (size === 0) return "0";
    // 端数のある値は、さらに有効数字15桁で丸める(v248。Issue #83。Excel と同じ桁。1e10 倍の丸めはおよそ 9e5 を超えると 2^53 を超えて
    // 効かず、=1234567+0.1+0.1 が 1234567.2000000002 と見えていた。整数はそのまま)。
    if (size >= 1e-4 && size < 1e21) {
      const rounded = Math.round(value * 1e10) / 1e10;
      return String(Number.isInteger(rounded) ? rounded : Number(rounded.toPrecision(15)));
    }
    return String(Number(value.toPrecision(12)));
  }
  // 四捨五入(0 から遠い方へ。Excel の ROUND と同じ)。digits が負なら整数の位で丸める(ROUND(1234, -2) = 1200)。
  // 2進の誤差で 1.005 が 1.00 にならないよう、10進の文字のまま桁をずらす。
  function roundHalfAwayFromZero(value, digits) {
    if (!Number.isFinite(value)) return value;
    const sign = value < 0 ? -1 : 1;
    const base = Number(Math.abs(value).toPrecision(15));
    const text = String(base);
    if (text.includes("e")) return sign * (Math.round(base * Math.pow(10, digits)) / Math.pow(10, digits));
    const rounded = Math.round(Number(text + "e" + digits));
    return sign * Number(rounded + "e" + (-digits));
  }
  const TABLE_CELL_ALIGNS = ["left", "center", "right"];
  function tableCellAlign(cell) {
    return TABLE_CELL_ALIGNS.includes(cell?.align) ? cell.align : "";
  }
  function normalizeNumberFormat(value) {
    if (!value || typeof value !== "object") return null;
    const next = {};
    if (value.comma === true) next.comma = true;
    if (value.percent === true) next.percent = true;
    const decimals = Number(value.decimals);
    if (value.decimals !== undefined && value.decimals !== null && Number.isInteger(decimals) && decimals >= 0 && decimals <= 10) next.decimals = decimals;
    return Object.keys(next).length ? next : null;
  }
  function formatTableNumber(text, format) {
    const style = normalizeNumberFormat(format);
    if (!style) return text;
    const value = parseTableNumberText(text);
    if (value === null) return text;
    const shown = style.percent ? value * 100 : value;
    if (!Number.isFinite(shown) || Math.abs(shown) >= 1e21) return text;
    const decimals = style.decimals ?? (style.percent ? 0 : null);
    let body = decimals === null ? formatNumberValue(shown) : roundHalfAwayFromZero(shown, decimals).toFixed(decimals);
    if (/^-0(\.0*)?$/.test(body)) body = body.slice(1);
    if (style.comma && !/e/i.test(body)) {
      body = body.replace(/^(-?)(\d+)/, (match, sign, digits) => sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
    }
    return body + (style.percent ? "%" : "");
  }
  // 「小数の桁を増やす・減らす」は Excel と同じく、今の見え方から1つずつ。
  function shownDecimals(text, format) {
    const style = normalizeNumberFormat(format);
    if (style?.decimals !== undefined) return style.decimals;
    const value = parseTableNumberText(text);
    if (value === null) return 0;
    if (style?.percent) return 0;
    const match = /\.(\d+)/.exec(formatNumberValue(value).replace(/e.*$/i, ""));
    return match ? match[1].length : 0;
  }

  // ---- 表の絞り込み(v232) ----
  // 値はセルの見える文字(式は計算した結果。数の見せ方を付ける前)の前後の空白を除いたもの。隠す値で持つので、あとから足した行(新しい値)は
  // 見える(Excel の「選んだ値だけ見せる」とは逆の持ち方)。
  // 見出しの行は隠さない。縦に結合したセルのある表では、行を隠すと結合が崩れるので絞り込みを止める。
  // 列どうしは AND(既定。Excel のフィルターと同じ)か OR(Notion の「または」)。条件だけの列は hide を書かない。
  function normalizeTableFilter(value, columnCount) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const filters = [];
    value.forEach((entry) => {
      const column = Number(entry?.column);
      if (!Number.isInteger(column) || column < 0 || column >= columnCount || seen.has(column)) return;
      const hide = [...new Set((Array.isArray(entry.hide) ? entry.hide : []).map((item) => String(item ?? "").trim()))];
      const condition = normalizeTableFilterCondition(entry.condition);
      if (!hide.length && !condition) return;
      seen.add(column);
      const filter = { column };
      if (hide.length) filter.hide = hide;
      if (condition) filter.condition = condition;
      filters.push(filter);
    });
    return filters.sort((a, b) => a.column - b.column);
  }
  // 比べる(eq〜between)は、セルと値が両方とも数なら数で、両方とも日付なら日付で比べる。eq・ne はそれ以外では文字で比べる(大文字・小文字を
  // 区別しない。Excel・Notion と同じ)。大小(gt〜between)は数か日付どうしだけ(文字・空のセルは合わない。Excel の「より大きい」と同じ)。
  // 列の種類で選べる条件の一覧が変わるのは画面だけで、判定は値から決める(保存HTMLも同じ判定にするため)。
  const TABLE_FILTER_OPS = ["eq", "ne", "gt", "ge", "lt", "le", "between", "contains", "notContains", "startsWith", "endsWith", "empty", "notEmpty", "checked", "unchecked", "has", "hasNot"];
  const TABLE_FILTER_VALUELESS_OPS = ["empty", "notEmpty", "checked", "unchecked"];
  const TABLE_FILTER_VALUE_MAX = 1000;
  function normalizeTableFilterCondition(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const op = value.op;
    if (!TABLE_FILTER_OPS.includes(op)) return null;
    if (TABLE_FILTER_VALUELESS_OPS.includes(op)) return { op };
    const operand = (item) => (typeof item === "string" || (typeof item === "number" && Number.isFinite(item)) ? String(item).trim().slice(0, TABLE_FILTER_VALUE_MAX) : "");
    const first = operand(value.value);
    if (!first) return null;
    if (op !== "between") return { op, value: first };
    const second = operand(value.value2);
    return second ? { op, value: first, value2: second } : null;
  }
  function normalizeTableFilterJoin(value) {
    return value === "or" ? "or" : "and";
  }
  function parseTableDateText(text) {
    const match = /^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?(?=$|[\sT(→~〜])/.exec(String(text ?? "").normalize("NFKC").trim());
    if (!match) return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const time = Date.UTC(year, month - 1, day);
    const date = new Date(time);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return Math.round(time / 86400000);
  }
  function compareTableFilterValues(text, operand) {
    const a = parseTableNumberText(text);
    const b = parseTableNumberText(operand);
    if (a !== null && b !== null) {
      // 有効数字15桁で比べる(エディタの式の比べ方と同じ。0.1+0.2 と 0.3 を等しいとみる)。
      const x = Number(a.toPrecision(15));
      const y = Number(b.toPrecision(15));
      return x < y ? -1 : x > y ? 1 : 0;
    }
    const da = parseTableDateText(text);
    const db = parseTableDateText(operand);
    if (da !== null && db !== null) return Math.sign(da - db);
    return null;
  }
  function tableFilterConditionTest(condition) {
    const rule = normalizeTableFilterCondition(condition);
    if (!rule) return null;
    const lower = (text) => String(text ?? "").toLowerCase();
    const value = lower(rule.value);
    const equal = (text) => {
      const order = compareTableFilterValues(text, rule.value);
      return order === null ? lower(text) === value : order === 0;
    };
    const ordered = (test) => (text) => {
      const order = compareTableFilterValues(text, rule.value);
      return order !== null && test(order);
    };
    switch (rule.op) {
      case "eq": return (text) => text !== "" && equal(text);
      case "ne": return (text) => text === "" || !equal(text);
      case "gt": return ordered((order) => order > 0);
      case "ge": return ordered((order) => order >= 0);
      case "lt": return ordered((order) => order < 0);
      case "le": return ordered((order) => order <= 0);
      case "between": return (text) => {
        const low = compareTableFilterValues(text, rule.value);
        const high = compareTableFilterValues(text, rule.value2);
        return low !== null && high !== null && ((low >= 0 && high <= 0) || (low <= 0 && high >= 0));
      };
      case "contains": return (text) => lower(text).includes(value);
      case "notContains": return (text) => !lower(text).includes(value);
      case "startsWith": return (text) => lower(text).startsWith(value);
      case "endsWith": return (text) => lower(text).endsWith(value);
      case "empty": return (text) => text === "";
      case "notEmpty": return (text) => text !== "";
      case "checked": return (text) => dbChecked(text);
      case "unchecked": return (text) => !dbChecked(text);
      case "has": return (text) => dbMultiValues(text).some((name) => lower(name) === value);
      case "hasNot": return (text) => !dbMultiValues(text).some((name) => lower(name) === value);
      default: return null;
    }
  }
  function tableDataFirstRow(block) {
    return block?.tableHeader || block?.database ? 1 : 0;
  }
  function tableHasVerticalMerge(rows, firstRow = 0) {
    return rows.some((row, r) => r >= firstRow && row.some((cell) => cell && typeof cell === "object" && !cell.covered && Number(cell.rowSpan) > 1));
  }
  // 絞り込みの整えと「縦の結合があるか」(全セルを見る)は、表ごとに1回だけ行う(Issue #203。以前は1行ごとにやり直していたので、
  // 隠す行を決めるのが行数の2乗だった)。
  function tableRowFilter(block, valueOf) {
    const rows = block?.rows || [];
    const filters = normalizeTableFilter(block?.tableFilter, (rows[0] || []).length);
    const first = tableDataFirstRow(block);
    if (!filters.length || tableHasVerticalMerge(rows, first)) return () => false;
    const tests = filters.map((filter) => ({ column: filter.column, hide: new Set(filter.hide || []), test: tableFilterConditionTest(filter.condition) }));
    const passes = (rowIndex, filter) => {
      const text = String(valueOf(rowIndex, filter.column) ?? "").trim();
      return !filter.hide.has(text) && (!filter.test || filter.test(text));
    };
    if (normalizeTableFilterJoin(block?.tableFilterJoin) === "or") return (rowIndex) => rowIndex >= first && !tests.some((filter) => passes(rowIndex, filter));
    return (rowIndex) => rowIndex >= first && tests.some((filter) => !passes(rowIndex, filter));
  }
  // 1行だけ見るとき用。何行も見るときは tableRowFilter を1回作って使う(1行ごとにやり直すと行数の2乗になるため)。
  function tableRowFilteredOut(block, rowIndex, valueOf) {
    return tableRowFilter(block, valueOf)(rowIndex);
  }
  function tableFilterNote(total, shown) {
    return "絞り込み中: " + total + " 行のうち " + shown + " 行を表示";
  }

  // ---- 表のグループ分け(0.8.21。Issue #179) ----
  // 見せ方だけにする。行の保存の順・式の A1・グラフ・AI 用の写しの rows は変えない(隠すのと消すのは別物。Issue #109)。
  // 表の機能なので、データベースでない表でも使える(ユーザー指示「表はデータベースのすべてができる」)。縦の結合がある表では効かない(絞り込みと同じ)。
  function normalizeTableGroupBy(value, columnCount) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const column = Number(value.column);
    if (!Number.isInteger(column) || column < 0 || column >= columnCount) return null;
    const next = { column };
    if (Array.isArray(value.collapsed)) {
      const keys = [...new Set(value.collapsed.filter((key) => typeof key === "string").map((key) => key.trim().slice(0, TABLE_FILTER_VALUE_MAX)))].slice(0, 1000);
      if (keys.length) next.collapsed = keys;
    }
    return next;
  }
  function tableGroupPlan(block, valueOf, isHidden = () => false) {
    const rows = block?.rows || [];
    const setting = normalizeTableGroupBy(block?.tableGroupBy, (rows[0] || []).length);
    const first = tableDataFirstRow(block);
    if (!setting || tableHasVerticalMerge(rows, first)) return null;
    const type = block.database ? dbColumnType(block, setting.column) : "text";
    const groups = new Map();
    const add = (key, rowIndex) => {
      let group = groups.get(key);
      if (!group) groups.set(key, group = { key, rows: [] });
      group.rows.push(rowIndex);
    };
    for (let r = first; r < rows.length; r += 1) {
      if (isHidden(r)) continue;
      const text = String(valueOf(r, setting.column) ?? "").trim();
      if (type === "multi") {
        const names = dbMultiValues(text);
        if (!names.length) add("", r);
        names.forEach((name) => add(name, r));
      } else if (type === "check") add(dbChecked(text) ? "✓" : "", r);
      else add(text, r);
    }
    let keys = [...groups.keys()];
    if (type === "check") keys = ["", "✓"].filter((key) => groups.has(key));
    else {
      if (type === "status") {
        const appear = new Map(keys.map((key, index) => [key, index]));
        keys = keys.filter((key) => key !== "").sort((a, b) => dbStatusRank(a) - dbStatusRank(b) || appear.get(a) - appear.get(b));
      } else keys = keys.filter((key) => key !== "");
      if (groups.has("")) keys.push("");
    }
    const collapsed = new Set(setting.collapsed || []);
    return { column: setting.column, type, groups: keys.map((key) => ({ key, rows: groups.get(key).rows, collapsed: collapsed.has(key) })) };
  }
  function tableGroupLabelHtml(type, key) {
    if (type === "check") return key ? '<span class="db-check is-on" aria-hidden="true"></span> チェックあり' : '<span class="db-check" aria-hidden="true"></span> チェックなし';
    if (!key) return '<span class="table-group-empty">(空白)</span>';
    if (type === "select" || type === "multi") return dbPillHtml(key);
    if (type === "status") return dbStatusHtml(key);
    return escapeHtml(key);
  }

  // ---- データベースの表(v229。ユーザー指示「表とデータベースは本質的には同じもので、どちらにも切り替えられるようにしたい」) ----
  // 列の種類で変わるのはセルの見せ方だけで、中身はどれも文字で持つ(表に戻しても、古い版で開いても文字が残るようにするため)。
  const DB_COLUMN_TYPES = ["text", "number", "date", "select", "multi", "status", "check", "url", "email", "phone", "link", "file", "created", "edited"];
  const DB_SELECT_COLOR_COUNT = 7;
  function dbColumnType(block, cellIndex) {
    const type = block?.database?.columns?.[cellIndex]?.type;
    return DB_COLUMN_TYPES.includes(type) ? type : "text";
  }
  const DB_TIME_TYPES = ["created", "edited"];
  function dbMultiValues(text) {
    const names = [];
    String(text ?? "").split(/[,、]/).forEach((part) => {
      const name = part.trim();
      if (name && !names.includes(name)) names.push(name);
    });
    return names;
  }
  // 状態の組は Notion と同じ3つ。知らない名前は「未着手」の組に入れる(Notion も新しい名前は To-do の組に入る)。
  const DB_STATUS_GROUPS = [
    { key: "todo", label: "未着手", names: ["未着手", "未対応", "未", "todo", "to do", "to-do", "not started", "backlog"] },
    { key: "doing", label: "進行中", names: ["進行中", "対応中", "作業中", "確認中", "in progress", "doing", "wip"] },
    { key: "done", label: "完了", names: ["完了", "済", "済み", "完", "done", "complete", "completed", "closed"] },
  ];
  function dbStatusGroup(name) {
    const value = String(name ?? "").trim().toLowerCase();
    if (!value) return null;
    return DB_STATUS_GROUPS.find((group) => group.names.includes(value))?.key || "todo";
  }
  function dbStatusRank(name) {
    const value = String(name ?? "").trim().toLowerCase();
    const index = DB_STATUS_GROUPS.findIndex((group) => group.key === (dbStatusGroup(value) || "todo"));
    const fixed = DB_STATUS_GROUPS[index].names.indexOf(value);
    return index * 1000 + (fixed < 0 ? 999 : fixed);
  }
  function dbUrlHref(text) {
    const value = String(text ?? "").trim();
    if (/^https?:\/\/[^\s<>"]+$/i.test(value)) return value;
    if (/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s<>"]*)?$/i.test(value)) return "https://" + value;
    return null;
  }
  function dbEmailHref(text) {
    const value = String(text ?? "").trim();
    return /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[^\s@<>"(),;:]+$/.test(value) ? "mailto:" + value : null;
  }
  function dbPhoneHref(text) {
    const value = String(text ?? "").normalize("NFKC").trim();
    if (!/^\+?[\d\s().\-‐−]+$/.test(value)) return null;
    const digits = value.replace(/\D/g, "");
    return digits.length >= 3 ? "tel:" + (value.startsWith("+") ? "+" : "") + digits : null;
  }
  // 並べ替え・絞り込み(日付の条件)がこの文字のまま効くよう、分までの手元の時刻の文字にする。
  function dbTimeText(date = new Date()) {
    const pad = (value) => String(value).padStart(2, "0");
    return String(date.getFullYear()).padStart(4, "0") + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }
  function blockIdOfLinkHref(href) {
    const match = /^#block-([A-Za-z0-9_-]+)$/.exec(String(href ?? "").trim());
    return match ? match[1] : null;
  }
  // 名前から色を決めるので、同じ名前はどの文書でも同じ色になり、色を別に持たなくてよい。
  function dbSelectColor(name) {
    let hash = 0;
    for (const ch of String(name ?? "")) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    return hash % DB_SELECT_COLOR_COUNT;
  }
  function dbChecked(text) {
    const value = String(text ?? "").trim();
    return value !== "" && !/^(0|false|no|off|いいえ|✗|×)$/i.test(value);
  }
  // データベースのリンクの行き先: http・https と、文書の場所からの相対パス(別の HTML)だけ。
  // javascript: など scheme の付いたもの、/ や \ で始まる絶対パス、< > " を含むものは受けない。
  function safeDbLinkHref(value) {
    const href = String(value ?? "").trim();
    if (!href) return null;
    if (/^https?:\/\/[^\s<>"]+$/i.test(href)) return href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || /^[\\/]/.test(href) || /[<>"\n\r]/.test(href)) return null;
    return href;
  }
  // 行き先は保存HTMLのページの錨と同じ「#page-…」。**行き先の形とページの引き当てはここだけ**(ページブロックの錨・データベースの
  // リンクのセル・削除で外すリンクの判定がすべて通る。v267。#147)。
  function pageLinkHref(pageId) {
    return "#page-" + String(pageId ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  }
  function isPageLinkHref(href) {
    return /^#page-/.test(String(href ?? "").trim());
  }
  function pageIdOfLinkHref(pages, href) {
    const value = String(href ?? "").trim();
    if (!isPageLinkHref(value)) return null;
    return (pages || []).find((page) => pageLinkHref(page.id) === value)?.id ?? null;
  }
  // セルの文字が http・https の URL そのものなら、それを行き先にする(v268。ユーザー「そのセルに https から始まるリンクを付けられない」。Notion の URL の列と
  // 同じ)。文字から取るのは http・https だけ(ふつうの文字を相対パスのリンクにしない)。
  function dbCellLinkHref(cell, text) {
    const href = safeDbLinkHref(cell?.link);
    if (href) return href;
    const value = String(text ?? "").trim();
    return /^https?:\/\/[^\s<>"]+$/i.test(value) ? value : null;
  }
  // **リンクはどのセルでも同じ**にする(v269。ユーザー指示「データベースと表は本質的に一緒。表の方が機能が広いはず。表でリンクできないのに
  // データベースではできる、というのはありえない」)。データベースの列の種類で変わるのは、選択肢(札)とチェック(四角)の見せ方だけ。
  function dbCellHtml(type, text, cell) {
    const value = String(text ?? "");
    if (type === "select") return dbPillHtml(value.trim());
    if (type === "multi") return dbMultiValues(value).map(dbPillHtml).join(" ");
    if (type === "status") return dbStatusHtml(value.trim());
    if (type === "check") {
      const on = dbChecked(value);
      return '<span class="db-check' + (on ? " is-on" : "") + '" role="img" aria-label="' + (on ? "済" : "未") + '"></span>';
    }
    // 打つ値は縛らないので、読めない形は文字のまま、薄い波線で知らせる。
    if (type === "url" || type === "email" || type === "phone") {
      const shown = value.trim();
      if (!shown) return "";
      const href = type === "url" ? dbUrlHref(shown) : type === "email" ? dbEmailHref(shown) : dbPhoneHref(shown);
      if (!href) return '<span class="db-invalid" title="' + (type === "url" ? "URL" : type === "email" ? "メールアドレス" : "電話番号") + 'として読めません">' + escapeHtml(value) + "</span>";
      return '<a class="db-link db-' + type + '" href="' + escapeHtml(href) + '"' + (type === "url" ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + escapeHtml(shown) + "</a>";
    }
    if (type === "created" || type === "edited") return value.trim() ? '<span class="db-time">' + escapeHtml(value.trim()) + "</span>" : "";
    const href = dbCellLinkHref(cell, value);
    if (href) {
      const external = /^https?:/i.test(href);
      return '<a class="db-link' + (type === "file" ? " db-file" : "") + '" href="' + escapeHtml(external ? href : encodeURI(href)) + '"'
        + (external ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + escapeHtml(value || href) + "</a>";
    }
    if (type === "file" && value.trim()) return '<span class="db-file is-missing">' + escapeHtml(value) + "</span>";
    return escapeHtml(value);
  }
  function dbPillHtml(name) {
    return name ? '<span class="db-pill db-pill-' + dbSelectColor(name) + '">' + escapeHtml(name) + "</span>" : "";
  }
  function dbStatusHtml(name) {
    return name ? '<span class="db-status db-status-' + dbStatusGroup(name) + '">' + escapeHtml(name) + "</span>" : "";
  }
  // リンクのセルの題名は、取れたときだけ書き換える(ユーザー指示「取れなかったら元のまま」)。
  function htmlDocumentTitle(html) {
    try {
      const parsed = new DOMParser().parseFromString(String(html ?? ""), "text/html");
      const manifestNode = parsed.querySelector("#document-manifest");
      if (manifestNode) {
        try {
          const title = manifestTitleOf(JSON.parse(manifestNode.textContent || "{}"));
          if (title) return title;
        } catch {
        }
      }
      const title = String(parsed.querySelector("title")?.textContent ?? "").replace(/\s+/g, " ").trim();
      return title || null;
    } catch {
      return null;
    }
  }

  // 保存HTMLのリンク: 別のタブで開き、開いた先からこのページを操作させない(noopener)。
  function exportLink(href) {
    const a = document.createElement("a");
    a.className = "doc-link";
    a.setAttribute("href", href);
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
    return a;
  }

  const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
  function isIsoDate(value) {
    const match = ISO_DATE_PATTERN.exec(String(value ?? ""));
    if (!match) return false;
    const [year, month, day] = match.slice(1).map(Number);
    if (year < 1) return false;
    const date = new Date(Date.UTC(2000, month - 1, day));
    date.setUTCFullYear(year);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }
  function dateMentionText(iso) {
    const match = ISO_DATE_PATTERN.exec(String(iso ?? ""));
    return match ? Number(match[1]) + "年" + Number(match[2]) + "月" + Number(match[3]) + "日" : "";
  }
  function isoDateOf(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return String(date.getFullYear()).padStart(4, "0") + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }
  function parseDateQuery(text, today = new Date()) {
    const value = String(text ?? "").normalize("NFKC").trim();
    let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value) || /^(\d{4})年(\d{1,2})月(\d{1,2})日?$/.exec(value);
    let parts = match ? match.slice(1).map(Number) : null;
    if (!parts) {
      match = /^(\d{1,2})[-/](\d{1,2})$/.exec(value) || /^(\d{1,2})月(\d{1,2})日?$/.exec(value);
      if (match) parts = [today.getFullYear(), Number(match[1]), Number(match[2])];
    }
    if (!parts) return null;
    const pad = (number) => String(number).padStart(2, "0");
    const iso = String(parts[0]).padStart(4, "0") + "-" + pad(parts[1]) + "-" + pad(parts[2]);
    return isIsoDate(iso) ? iso : null;
  }
  function addDaysIso(iso, days) {
    const match = ISO_DATE_PATTERN.exec(String(iso ?? ""));
    if (!match) return null;
    return isoDateOf(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  }

  // ---- 本文の書式(block.html)の無害化(Issue #201。エディタと保存HTMLで1つ) ----
  // 1か所にまとめる理由: 以前は app.js とここに別々の写しがあり、書体の目印(FONT_FAMILY_SENTINEL)の扱い・コードの中身の読み方・
  // 行き先の無い参照の扱いがずれていた(Issue #201)。同じ入力を2回通しても同じ(冪等)にする。
  const INLINE_ALLOWED_TAGS = new Set(["B", "STRONG", "I", "EM", "S", "STRIKE", "DEL", "U", "SPAN", "FONT", "CODE", "BR"]);
  // 書体を選ぶ途中で execCommand("fontName") に渡す目印(実在しない書体名)。本文には残さない。
  const FONT_FAMILY_SENTINEL = "__doc-editor-font__";
  // 旧構造(v102 以前: data-tex 無しで .inline-math-value にソース)からも読む(New-21)。
  function inlineMathSource(element) {
    const tex = element.getAttribute?.("data-tex");
    if (tex !== null && tex !== undefined) return tex.replaceAll("​", "");
    const legacy = element.querySelector?.(":scope > .inline-math-value");
    return (legacy ? legacy.textContent : "").replaceAll("​", "");
  }
  // 旧構造(.inline-code-value)・素の <code> の文字からも読む。
  function inlineCodeSource(element) {
    const code = element.getAttribute?.("data-code");
    if (code !== null && code !== undefined) return code.replaceAll("​", "");
    const legacy = element.querySelector?.(":scope > .inline-code-value");
    return (legacy ? legacy.textContent : element.textContent || "").replaceAll("​", "");
  }
  function copyInlineStyle(to, { color, background, family, size, weight }) {
    if (color) to.style.color = color;
    if (background) to.style.backgroundColor = background;
    if (family && family !== FONT_FAMILY_SENTINEL) to.style.fontFamily = cssFontFamilyValue(family);
    if (size) to.style.fontSize = size;
    const steps = format2WeightOfCss(weight);
    if (steps) to.style.fontWeight = String(steps);
  }
  // 正の形は保存HTMLの形に、読み戻しに要る属性(参照の data-ref・data-ref-kind、コードの data-code)を足したもの(docs/render-unify-design.md §5.2)。
  // エディタが足す編集の層(contenteditable=false・spellcheck・title)は、許す属性しか書かない無害化で落ちるので block.html には入らない。
  const inlineMarks = {
    inlineMath(tex) {
      const rebuilt = document.createElement("template");
      rebuilt.innerHTML = renderInlineMathHtml(tex);
      return rebuilt.content.firstElementChild;
    },
    figureRef(id, kind = "", targets = activeRefTargets) {
      const entry = targets ? resolveReference(targets, id, kind) : null;
      const rebuilt = document.createElement(entry ? "a" : "span");
      rebuilt.className = "figure-ref" + (entry ? "" : " is-missing") + (entry?.kind === "page" ? " is-page" : "") + (entry && kind === REF_KIND_BLOCK ? " is-block" : "");
      if (entry) rebuilt.setAttribute("href", "#" + entry.anchor);
      rebuilt.setAttribute("data-ref", id);
      if (kind === REF_KIND_BLOCK) rebuilt.setAttribute("data-ref-kind", REF_KIND_BLOCK);
      rebuilt.textContent = entry ? entry.label : "参照先なし";
      return rebuilt;
    },
    dateMention(iso) {
      const time = document.createElement("time");
      time.className = "date-mention";
      time.setAttribute("datetime", iso);
      time.textContent = dateMentionText(iso);
      return time;
    },
    code(text) {
      const code = document.createElement("code");
      code.className = "inline-code";
      const value = String(text ?? "").replaceAll("​", "");
      code.setAttribute("data-code", value);
      code.textContent = value;
      return code;
    },
    // リンク(v200)。別のタブで開き、開いた先からこのページを操作させない。
    link: (href) => exportLink(href),
    comment(ids) {
      const span = document.createElement("span");
      span.className = COMMENT_MARK_CLASS;
      span.setAttribute("data-comment", [...new Set(ids)].sort().join(" "));
      return span;
    },
  };
  // コメント(Issue #185)の付いた文字の印。中身は文字のまま(参照・日付の印と違い、打って変えられる)。
  const COMMENT_MARK_CLASS = "comment-mark";
  function commentIdsOf(element) {
    if (!element?.classList?.contains(COMMENT_MARK_CLASS)) return [];
    return [...new Set(String(element.getAttribute("data-comment") || "").split(/\s+/).filter(isSafeId))];
  }
  // keep を渡すと、その id のコメントだけを残す(行き先のコメントが無くなった印を外すとき)。
  function withoutCommentMarks(html, keep = null) {
    const template = document.createElement("template");
    template.innerHTML = String(html ?? "");
    [...template.content.querySelectorAll("." + COMMENT_MARK_CLASS)].reverse().forEach((mark) => {
      const ids = keep ? commentIdsOf(mark).filter((id) => keep(id)) : [];
      if (ids.length) {
        mark.setAttribute("data-comment", ids.sort().join(" "));
        return;
      }
      mark.classList.remove(COMMENT_MARK_CLASS);
      mark.removeAttribute("data-comment");
      if (!mark.classList.length) mark.removeAttribute("class");
      if (!mark.attributes.length) mark.replaceWith(...mark.childNodes);
    });
    return sanitizeInlineHtml(template.innerHTML);
  }
  // 日付の印の日付(ISO)。正は datetime。data-date は読むだけ残す(① より前のエディタの形・外から貼った HTML)。
  function dateOfMention(element) {
    return element?.getAttribute?.("datetime") ?? element?.getAttribute?.("data-date") ?? "";
  }
  function isUserLink(element) {
    return element?.nodeName === "A" && !element.classList.contains("figure-ref");
  }
  function sanitizeInlineHtml(html, options = {}) {
    const marks = inlineMarks;
    let targetsResolved = false;
    let targets = null;
    const refTargets = () => {
      if (!targetsResolved) {
        targetsResolved = true;
        const given = options?.refTargets;
        targets = (typeof given === "function" ? given() : given) || activeRefTargets;
      }
      return targets;
    };
    const template = document.createElement("template");
    template.innerHTML = String(html ?? "");
    const toText = (node) => node.replaceWith(document.createTextNode(node.textContent || ""));
    function clean(node) {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) return;
        if (child.nodeType !== Node.ELEMENT_NODE) {
          toText(child);
          return;
        }
        // 外から来た MathML を素通しにしない。
        if (child.classList.contains("inline-math")) {
          child.replaceWith(marks.inlineMath(inlineMathSource(child)));
          return;
        }
        if (child.classList.contains("figure-ref")) {
          const id = child.getAttribute("data-ref") || "";
          if (isSafeId(id)) child.replaceWith(marks.figureRef(id, refKindOf(child), refTargets()));
          else toText(child);
          return;
        }
        if (child.classList.contains("date-mention")) {
          const iso = dateOfMention(child);
          if (isIsoDate(iso)) child.replaceWith(marks.dateMention(iso));
          else toText(child);
          return;
        }
        if (child.nodeName === "A") {
          const href = safeLinkHref(child.getAttribute("href"));
          if (!href) {
            toText(child);
            return;
          }
          const link = marks.link(href);
          link.append(...child.childNodes);
          child.replaceWith(link);
          clean(link);
          return;
        }
        if (!INLINE_ALLOWED_TAGS.has(child.nodeName)) {
          toText(child);
          return;
        }
        if (child.nodeName === "CODE") {
          child.replaceWith(marks.code(inlineCodeSource(child)));
          return;
        }
        if (child.nodeName === "FONT") {
          const span = document.createElement("span");
          copyInlineStyle(span, { color: child.getAttribute("color") || child.style.color, background: child.style.backgroundColor, family: child.getAttribute("face") || child.style.fontFamily, size: child.style.fontSize });
          paletteClassesOfSpan(span);
          span.append(...child.childNodes);
          child.replaceWith(span);
          clean(span);
          return;
        }
        // 色は1つの形にそろえる(パレットの色はクラス、ほかは style の #rrggbb)。style の色はクラスより強い(CSS と同じ)。
        const style = child.nodeName === "SPAN" && (child.hasAttribute("style") || hasPaletteClass(child))
          ? {
            color: child.style.color || paletteCssOfClass(child, "c-", "text"),
            background: child.style.backgroundColor || paletteCssOfClass(child, "bg-", "background"),
            family: child.style.fontFamily,
            size: child.style.fontSize,
            weight: child.style.fontWeight,
          }
          : null;
        const commentIds = child.nodeName === "SPAN" ? commentIdsOf(child) : [];
        [...child.attributes].forEach((attr) => child.removeAttribute(attr.name));
        if (style) {
          copyInlineStyle(child, style);
          paletteClassesOfSpan(child);
        }
        if (commentIds.length) {
          child.classList.add(COMMENT_MARK_CLASS);
          child.setAttribute("data-comment", [...commentIds].sort().join(" "));
        }
        clean(child);
      });
    }
    clean(template.content);
    return template.innerHTML.replaceAll("​", "");
  }

  const PALETTE_CLASS_PATTERN = /^(c|bg)-([a-z]+)$/;
  function hasPaletteClass(element) {
    return [...element.classList].some((name) => {
      const match = PALETTE_CLASS_PATTERN.exec(name);
      return Boolean(match) && COLOR_PALETTE.some((item) => item.name === match[2]);
    });
  }
  function paletteCssOfClass(element, prefix, kind) {
    for (const name of element.classList) {
      if (!name.startsWith(prefix)) continue;
      const entry = COLOR_PALETTE.find((item) => prefix + item.name === name);
      if (entry) return entry[kind];
    }
    return "";
  }

  // パレットの色(値がパレットとちょうど同じ)は style ではなく class(c-red・bg-yellow)で描き、ほかの色は style に #rrggbb で書く(rgb() などはそろえる。render-unify ①)。
  // 色の見え方は変わらない(DocumentStyle の paletteColorCss が同じ値を作る)。
  function paletteClassesOfSpan(span) {
    const classes = [];
    const free = [];
    [["color", "text", "c-", "color"], ["backgroundColor", "background", "bg-", "background-color"]].forEach(([property, kind, prefix, css]) => {
      const raw = span.style[property];
      if (!raw) return;
      const hex = hexColorOf(raw);
      const name = paletteNameOfHex(hex, kind);
      span.style[property] = "";
      if (name) classes.push(prefix + name);
      else if (hex) free.push(css + ":" + hex);
    });
    if (classes.length) span.classList.add(...classes);
    // 自由な色は #rrggbb のまま書く(element.style に入れ直すと、ブラウザが rgb() に書き換える)。
    const rest = (span.getAttribute("style") || "").trim();
    const style = free.length ? (rest ? (rest.endsWith(";") ? rest : rest + ";") : "") + free.join(";") : rest;
    if (style) span.setAttribute("style", style);
    else span.removeAttribute("style");
  }

  function renderInlineContent(block) {
    // 本文の中に </script が来ても保存HTMLのスクリプトを閉じない(書き出しだけの決まり)。
    if (block.html) return sanitizeInlineHtml(block.html).replaceAll("</script", "<\\/script");
    // 平文の最後の改行は、見えない改行を1つ落としたもの(行末の Shift+Enter で見える空の行は「abc\n」)。
    // pre-wrap の最後の改行1つは行を作らないので、描くときに見せるための改行を1つ足す(打鍵で Chrome が作る形と同じ)。以前は足さず、
    // 開き直す・描き直すと、見えていた空の行が消えた(Issue #330)。
    const text = String(block.text ?? "");
    return renderInlineMarkdown(text) + (text.endsWith("\n") ? "\n" : "");
  }

  function blockAnchor(block) {
    return "block-" + String(block.id || "").replace(/[^a-zA-Z0-9_-]/g, "");
  }

  function formatBytes(size) {
    if (size < 1024) return size + " B";
    if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KB";
    return (size / 1024 / 1024).toFixed(1) + " MB";
  }

  function safeFilename(value) {
    return String(value || "document").replace(/[\\/:*?"<>|]+/g, "-").trim() || "document";
  }

  function imageWidth(block) {
    const value = Number(block?.imageWidth);
    return Number.isFinite(value) ? Math.max(20, Math.min(100, value)) : 100;
  }

  function imageAlign(block) {
    return ["left", "center", "right"].includes(block?.imageAlign) ? block.imageAlign : "left";
  }

  // ---- 添付の見せ方(v273。形式 0.8.16) ----
  // **この1か所で決めて**、エディタ・保存HTML・図の番号(figureKind)が同じ判定を使う。動画は種類(video/…)で決め打ちせず、再生はブラウザに試させる
  // (ユーザー決定:「再生を試して駄目だったらファイル表示に。ただし、この環境では再生できませんでした、と表示してから」)。再生できる形式はブラウザで決まる
  // (2026-10-23 に Chrome・Edge 155 で調べた: mp4(H.264・AV1)と webm はできる。mp4 でも H.265、ogg の Theora、mov・avi・wmv はできない)。
  function videoType(mime) {
    const type = String(mime || "").toLowerCase().split(";")[0].trim();
    return /^video\/[a-z0-9][a-z0-9.+-]*$/.test(type) ? type : null;
  }

  // 種類が分からない(空・application/octet-stream)ときは、名前の拡張子で見る(PDF・音声とも)。
  function isPdfAttachment(attachment) {
    const type = String(attachment?.mime || "").toLowerCase().split(";")[0].trim();
    if (type === "application/pdf") return true;
    return (!type || type === "application/octet-stream") && /\.pdf$/i.test(String(attachment?.name || ""));
  }

  const AUDIO_EXTENSIONS = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", flac: "audio/flac", weba: "audio/webm" };
  // 拡張子の取り出しを1か所にまとめた理由: 3か所に書き写していて、3D の所だけ「.」のエスケープが抜け、xstl が 3D になり、拡張子の無い名前で
  // 種類を見なかった(v349)。保存HTMLのランタイムにもソースを埋め込むので、外の名前を使わない。
  function fileExtensionOf(name) {
    return (String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  }
  // デスクトップ版の窓へのドロップは、ブラウザと違って種類が付かない(Issue #347)。画像・動画は種類で見分けるので、名前から補う。
  const TYPE_EXTENSIONS = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", bmp: "image/bmp",
    ico: "image/x-icon", svg: "image/svg+xml", mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime",
    pdf: "application/pdf", txt: "text/plain", csv: "text/csv", json: "application/json", html: "text/html", htm: "text/html", md: "text/markdown",
  };
  function mimeTypeOfName(name) {
    const ext = fileExtensionOf(name);
    for (const table of [TYPE_EXTENSIONS, AUDIO_EXTENSIONS, MESH_EXTENSIONS]) {
      if (Object.prototype.hasOwnProperty.call(table, ext)) return table[ext];
    }
    return "";
  }

  function isAudioAttachment(attachment) {
    const type = String(attachment?.mime || "").toLowerCase().split(";")[0].trim();
    if (/^audio\/[a-z0-9][a-z0-9.+-]*$/.test(type)) return true;
    const ext = fileExtensionOf(attachment?.name);
    return (!type || type === "application/octet-stream") && Object.prototype.hasOwnProperty.call(AUDIO_EXTENSIONS, ext);
  }

  // 3D のメッシュ(Issue #336)。種類は書き出すソフトでまちまち(Windows は .stl を application/vnd.ms-pki.stl にする)なので、
  // 名前の拡張子をまず見て、拡張子が無いときだけ種類で見る。
  const MESH_EXTENSIONS = { stl: "model/stl", "3mf": "model/3mf", glb: "model/gltf-binary" };
  const MESH_TYPES = ["model/stl", "model/x.stl-binary", "model/x.stl-ascii", "application/sla", "application/vnd.ms-pki.stl", "model/3mf", "application/vnd.ms-package.3dmanufacturing-3dmodel+xml", "model/gltf-binary"];
  function isMeshAttachment(attachment) {
    const ext = fileExtensionOf(attachment?.name);
    if (Object.prototype.hasOwnProperty.call(MESH_EXTENSIONS, ext)) return true;
    const type = String(attachment?.mime || "").toLowerCase().split(";")[0].trim();
    return !ext && MESH_TYPES.includes(type);
  }
  // 近づいたら自分で開く大きさの上限。これより大きいファイルは「3D で見る」を押すまで読まない(ユーザーの心配「重いファイルを開く間に、
  // ほかの表示や操作が重くならないか」への答え。読むのは Worker なので、押した後も画面は止まらない)。
  const MESH_AUTO_OPEN_BYTES = 8 * 1024 * 1024;
  // "+Z"(0°)= そのままは書かない。読めない値は空(そのまま)。
  function meshOrientation(block) {
    const found = /^([+-][XYZ])(?: (90|180|270))?$/.exec(typeof block?.meshOrientation === "string" ? block.meshOrientation.trim().toUpperCase() : "");
    if (!found || (found[1] === "+Z" && !found[2])) return "";
    return found[1] + (found[2] ? " " + found[2] : "");
  }

  function attachmentView(block, attachment) {
    if (!attachment || block?.attachmentView === "file") return "file";
    if (String(attachment.mime || "").startsWith("image/")) return "image";
    if (videoType(attachment.mime)) return "video";
    if (isAudioAttachment(attachment)) return "audio";
    if (isPdfAttachment(attachment)) return block?.attachmentView === "read" ? "pdf-read" : "pdf";
    if (isMeshAttachment(attachment)) return "mesh";
    return "file";
  }

  // PDF の見本は幅の既定を 35% にする(ユーザー「場所を取りすぎる」)。ほかは 100%。
  const PDF_PREVIEW_WIDTH = 35;
  function attachmentWidth(block, view) {
    const value = Number(block?.imageWidth);
    if (Number.isFinite(value)) return Math.max(20, Math.min(100, value));
    return view === "pdf" ? PDF_PREVIEW_WIDTH : 100;
  }

  // 「中で読む」の PDF の高さは、表を見せる高さと同じ block.viewHeight を使う(ユーザー「表やブロックの高さで表示する範囲を決められた…これもそうなっていますか」)。値の確かめ方は表と同じ tableViewHeight の1か所。
  const PDF_READ_HEIGHT = 300;
  function pdfReadHeight(block) {
    return tableViewHeight(block) || PDF_READ_HEIGHT;
  }

  // PDF のビューアに渡す指定(Chrome・Edge の PDF ビューアが読む。ほかのブラウザでは効かないことがあるが、表示はできる)。
  // 見本と中で読むは、上の黒い道具の帯と縮小版の列を出さない(ユーザー「上の黒い道具の帯」がいや)。大きく開いたときは、
  // ページ送り・拡大のため帯を出す(ユーザー了承)。
  const PDF_VIEW_HASH = { pdf: "#toolbar=0&navpanes=0&view=Fit", "pdf-read": "#toolbar=0&navpanes=0&view=FitH", open: "#navpanes=0" };

  // PDF を画面に出すときの URL(blob)。種類は必ず application/pdf(ブラウザの PDF ビューアが開く。文書として開いてスクリプトが
  // 動くことは無い)。保存HTMLのランタイムへもソースを埋め込むので、この関数の中で完結させる。
  function pdfDisplayUrl(bytes) {
    return { url: URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })), revocable: true };
  }

  // 分からない(古いブラウザ)ときは出せるものとして試す。スマートフォンのブラウザなどは false を返す(枠の中に出せない)。
  function pdfViewerAvailable() {
    return typeof navigator === "undefined" || navigator.pdfViewerEnabled !== false;
  }

  function pdfUnavailableText() {
    return "この環境では PDF をその場で表示できません。Download で保存して、ほかのアプリで開いてください。";
  }

  // 動画を画面に出すときの URL(blob)。種類は video/… の形のものだけ、ほかは application/octet-stream(新しいタブで開いても、動画か
  // ダウンロードになり、文書として開いてスクリプトが動くことは無い。imageDisplayUrl の SVG と同じ考え)。
  // 保存HTMLのランタイムへもソースを埋め込む(embeddedSource)ので、外の名前に頼らず、この関数の中で完結させる。
  function videoDisplayUrl(bytes, mime) {
    const type = String(mime || "").toLowerCase().split(";")[0].trim();
    return { url: URL.createObjectURL(new Blob([bytes], { type: /^video\/[a-z0-9][a-z0-9.+-]*$/.test(type) ? type : "application/octet-stream" })), revocable: true };
  }

  // どちらも無ければ application/octet-stream(動画と同じ考え。文書として開いてスクリプトが動くことは無い)。拡張子の表 AUDIO_EXTENSIONS は
  // ランタイムにも同じ名前で JSON を置く(PDF_VIEW_HASH と同じ)。保存HTMLのランタイムへもソースを埋め込む。
  function audioDisplayUrl(bytes, mime, name) {
    const type = String(mime || "").toLowerCase().split(";")[0].trim();
    const ext = fileExtensionOf(name);
    const byName = Object.prototype.hasOwnProperty.call(AUDIO_EXTENSIONS, ext) ? AUDIO_EXTENSIONS[ext] : null;
    return { url: URL.createObjectURL(new Blob([bytes], { type: /^audio\/[a-z0-9][a-z0-9.+-]*$/.test(type) ? type : byName || "application/octet-stream" })), revocable: true };
  }

  function unplayableVideoText(attachment) {
    return "この環境では再生できませんでした(形式: " + String(attachment?.mime || "不明") + ")。Download で保存して、ほかのアプリで開いてください。";
  }

  // 添付を文書へ入れる(chunkBase64)のも、SVG の画像の data: URL(imageDisplayUrl)も、これ1つを使う(Issue #222。以前はやり方がそろっていなかった)。
  // まとめるのは apply で(Chrome 155 で 32MB: 1バイトずつ 430〜900ms、...展開 約 950ms、apply 約 150ms、toBase64 約 20ms)。
  // 保存HTMLのランタイムへもソースを埋め込む(embeddedSource)ので、外の名前に頼らず、この関数の中で完結させる。
  function bytesToBase64(bytes) {
    if (typeof bytes.toBase64 === "function") return bytes.toBase64();
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  // ---- 画像の添付を画面に出すときの URL(v227。エディタと保存HTMLのランタイムで共用) ----
  // 以前は添付の mime(文書の値)をそのまま blob の種類にしていた。image/svg+xml の blob を「新しいタブで開く」と、
  // その SVG がアプリ(保存HTMLならそのファイル)と同じオリジンの文書として開き、中のスクリプトが動いた(CSP も効かなかった)。
  //   - SVG は data: URL で見せる(<img> の中ではスクリプトは動かず、開いても別のオリジン扱いになる)
  //   - ほかは、知っているラスター画像の種類だけその種類の blob。それ以外は application/octet-stream(開いても文書にならない)
  function imageDisplayUrl(bytes, mime) {
    const type = String(mime || "").toLowerCase().split(";")[0].trim();
    if (type === "image/svg+xml") return { url: "data:image/svg+xml;base64," + bytesToBase64(bytes), revocable: false };
    const raster = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp", "image/x-icon", "image/vnd.microsoft.icon"];
    const blob = new Blob([bytes], { type: raster.includes(type) ? type : "application/octet-stream" });
    return { url: URL.createObjectURL(blob), revocable: true };
  }

  // ---- 拡大表示の倍率と見る位置(2026-10-23。ユーザー要望「画像を細かく見たい場面は非常に頻繁にある」) ----
  // 保存HTMLへはソースをそのまま埋め込む(embeddedSource)ので、外の名前に頼らず、この関数の中で完結させる。
  function attachZoomPan(viewport, content, size, controls) {
    const parts = controls || {};
    const state = { scale: 1, x: 0, y: 0, fitted: true, drag: null, dragged: false };
    const touches = new Map();
    let pinch = null;
    const box = () => viewport.getBoundingClientRect();
    const fitScale = () => {
      const rect = box();
      const padding = rect.width <= 800 ? 32 : 112;
      return Math.max(0.01, Math.min((rect.width - padding) / size.width, (rect.height - padding) / size.height));
    };
    const limits = () => {
      const fit = fitScale();
      return [Math.min(fit, 1) / 4, Math.max(fit, 1) * 8];
    };
    Object.assign(content.style, {
      position: "absolute", left: "0", top: "0", margin: "0", maxWidth: "none", maxHeight: "none",
      width: size.width + "px", height: size.height + "px", transformOrigin: "0 0",
    });
    // 以前は図の端を枠の端までしか動かせず、右上の道具(倍率・閉じる)が図の右上の角をいつも隠した(Issue #264)。そのため端より少し先(side)まで、
    // 上は道具の下の端より下(top)まで動かせる。道具の位置・高さは画面の幅で変わるので、その都度測る。
    const edges = (rect) => {
      const side = 16;
      let top = side;
      [].concat(parts.bar || []).forEach((node) => {
        const bar = node.getBoundingClientRect();
        if (bar.height > 0) top = Math.max(top, bar.bottom - rect.top + side / 2);
      });
      return { top, side };
    };
    const place = (length, span, before, after, current) => (length + before + after <= span
      ? (span - length) / 2
      : Math.min(before, Math.max(span - length - after, current)));
    const show = () => {
      const rect = box();
      const width = size.width * state.scale;
      const height = size.height * state.scale;
      const room = edges(rect);
      state.x = place(width, rect.width, room.side, room.side, state.x);
      state.y = place(height, rect.height, room.top, room.side, state.y);
      content.style.transform = "translate(" + state.x + "px, " + state.y + "px) scale(" + state.scale + ")";
      if (parts.label) parts.label.textContent = Math.round(state.scale * 100) + "%";
      viewport.classList.toggle("is-pannable", width + 2 * room.side > rect.width + 0.5 || height + room.top + room.side > rect.height + 0.5);
    };
    const zoomTo = (next, cx, cy) => {
      const [low, high] = limits();
      const target = Math.min(high, Math.max(low, next));
      const rect = box();
      const px = cx === undefined ? rect.width / 2 : cx;
      const py = cy === undefined ? rect.height / 2 : cy;
      state.x = px - (px - state.x) * (target / state.scale);
      state.y = py - (py - state.y) * (target / state.scale);
      state.scale = target;
      state.fitted = false;
      show();
    };
    const fit = () => {
      const rect = box();
      state.scale = fitScale();
      state.fitted = true;
      // 収まる大きさは、枠の真ん中に置く(動かせる範囲に余白を足したので、前の位置を寄せるだけでは真ん中にならないことがある)
      state.x = (rect.width - size.width * state.scale) / 2;
      state.y = (rect.height - size.height * state.scale) / 2;
      show();
    };
    const actual = (cx, cy) => zoomTo(1, cx, cy);
    const local = (event) => {
      const rect = box();
      return [event.clientX - rect.left, event.clientY - rect.top];
    };
    const onWheel = (event) => {
      event.preventDefault();
      const [cx, cy] = local(event);
      const delta = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1);
      zoomTo(state.scale * Math.pow(1.0018, -delta), cx, cy);
    };
    const pinchMetrics = () => {
      const [a, b] = [...touches.values()];
      const rect = box();
      return { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2 - rect.left, cy: (a.y + b.y) / 2 - rect.top };
    };
    const endPinch = () => {
      pinch = null;
      // 残った1本の指は、そこからドラッグの続き。dragged は立てたまま(指を離したときの click で閉じない)
      const rest = [...touches.entries()][0];
      if (rest) state.drag = { id: rest[0], x: rest[1].x, y: rest[1].y, startX: state.x, startY: state.y };
    };
    const onDown = (event) => {
      if (event.button !== 0 || event.target.closest?.("button")) return;
      if (event.pointerType === "touch" || event.pointerType === "pen") {
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.size === 2) {
          state.drag = null;
          state.dragged = true;
          viewport.classList.remove("is-dragging");
          // 指が枠の外へ出ても動きを受ける。実際に触れていない id(合成した動き・離れた指)では例外になるので握りつぶす
          touches.forEach((_, id) => { try { viewport.setPointerCapture?.(id); } catch { /* 捕まえられなくても、枠の中の動きは受けられる */ } });
          const m = pinchMetrics();
          pinch = { distance: m.distance, cx: m.cx, cy: m.cy, scale: state.scale, x: state.x, y: state.y };
          return;
        }
        if (touches.size > 2) return;
      }
      state.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: state.x, startY: state.y };
      state.dragged = false;
    };
    const onMove = (event) => {
      if (touches.has(event.pointerId)) touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch && touches.size === 2) {
        const m = pinchMetrics();
        const [low, high] = limits();
        const target = Math.min(high, Math.max(low, pinch.scale * (m.distance / pinch.distance)));
        state.x = m.cx - (pinch.cx - pinch.x) * (target / pinch.scale);
        state.y = m.cy - (pinch.cy - pinch.y) * (target / pinch.scale);
        state.scale = target;
        state.fitted = false;
        show();
        return;
      }
      if (!state.drag || event.pointerId !== state.drag.id) return;
      const dx = event.clientX - state.drag.x;
      const dy = event.clientY - state.drag.y;
      // 動かし始めてから掴む(押しただけで掴むと、そのあとのクリックが背景のクリックになり、閉じてしまった)
      if (!state.dragged && Math.abs(dx) + Math.abs(dy) > 3) {
        state.dragged = true;
        try { viewport.setPointerCapture?.(event.pointerId); } catch { /* 捕まえられなくても動かせる */ }
        viewport.classList.add("is-dragging");
      }
      if (!state.dragged) return;
      state.x = state.drag.startX + dx;
      state.y = state.drag.startY + dy;
      show();
    };
    const onUp = (event) => {
      if (touches.delete(event.pointerId) && pinch) {
        if (viewport.hasPointerCapture?.(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
        endPinch();
        return;
      }
      if (!state.drag || event.pointerId !== state.drag.id) return;
      if (viewport.hasPointerCapture?.(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
      viewport.classList.remove("is-dragging");
      state.drag = null;
    };
    const onDragStart = (event) => event.preventDefault();
    const onDoubleClick = (event) => {
      if (event.target.closest?.("button")) return;
      event.preventDefault();
      const [cx, cy] = local(event);
      if (Math.abs(state.scale - 1) < 0.01) {
        if (Math.abs(fitScale() - 1) < 0.01) zoomTo(2, cx, cy);
        else fit();
      } else actual(cx, cy);
    };
    const handleKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      const step = 80;
      const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (event.key === "+" || event.key === "=") zoomTo(state.scale * 1.25);
      else if (event.key === "-" || event.key === "_") zoomTo(state.scale / 1.25);
      else if (event.key === "0") fit();
      else if (event.key === "1") actual();
      else if (moves[event.key]) {
        state.x += moves[event.key][0];
        state.y += moves[event.key][1];
        show();
      } else return false;
      event.preventDefault();
      return true;
    };
    const buttons = [[parts.zoomIn, () => zoomTo(state.scale * 1.25)], [parts.zoomOut, () => zoomTo(state.scale / 1.25)], [parts.fit, fit], [parts.actual, () => actual()]]
      .filter(([button]) => button);
    const clicks = buttons.map(([button, run]) => {
      const listener = (event) => {
        event.stopPropagation();
        run();
      };
      button.addEventListener("click", listener);
      return [button, listener];
    });
    viewport.addEventListener("wheel", onWheel, { passive: false });
    viewport.addEventListener("pointerdown", onDown);
    viewport.addEventListener("pointermove", onMove);
    viewport.addEventListener("pointerup", onUp);
    viewport.addEventListener("pointercancel", onUp);
    viewport.addEventListener("dblclick", onDoubleClick);
    // 画像はブラウザが自分のドラッグ(画像を持ち出す)を始め、見る位置のドラッグが最初の一歩で止まった。それを止める
    viewport.addEventListener("dragstart", onDragStart);
    fit();
    return {
      fit,
      actual,
      zoomBy: (factor) => zoomTo(state.scale * factor),
      handleKey,
      resize: () => (state.fitted ? fit() : show()),
      // 直前の押し下げがドラッグだったか(ドラッグの終わりのクリックで、枠の外を押したとみなして閉じないため)
      wasDragged: () => state.dragged,
      state: () => ({ scale: state.scale, x: state.x, y: state.y, fitted: state.fitted }),
      destroy() {
        viewport.removeEventListener("wheel", onWheel);
        viewport.removeEventListener("pointerdown", onDown);
        viewport.removeEventListener("pointermove", onMove);
        viewport.removeEventListener("pointerup", onUp);
        viewport.removeEventListener("pointercancel", onUp);
        viewport.removeEventListener("dblclick", onDoubleClick);
        viewport.removeEventListener("dragstart", onDragStart);
        clicks.forEach(([button, listener]) => button.removeEventListener("click", listener));
        viewport.classList.remove("is-pannable", "is-dragging");
        ["position", "left", "top", "margin", "maxWidth", "maxHeight", "width", "height", "transformOrigin", "transform"].forEach((key) => { content.style[key] = ""; });
      },
    };
  }

  function svgNaturalSize(svg) {
    const view = svg.viewBox?.baseVal;
    if (view && view.width > 0 && view.height > 0) return { width: view.width, height: view.height };
    const width = Number.parseFloat(svg.getAttribute("width"));
    const height = Number.parseFloat(svg.getAttribute("height"));
    if (width > 0 && height > 0) return { width, height };
    const rect = svg.getBoundingClientRect();
    return { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
  }

  // ---- 図を取り出す(Issue #294。右クリック・Shift+F10・メニューのキー) ----
  // 保存HTMLのランタイム(portableFigureRuntimePart)へ embeddedSource で埋め込むので、ここの関数は外の名前を svgNaturalSize と、この節の関数どうしの名前だけ使う。
  // PNG は図の元の大きさ(拡大表示の 100%)の2倍の細かさで、背景は白(ユーザーと決めた。runFigureAction の 2)。

  function figureTargetOf(node) {
    const element = node && node.nodeType === 1 ? node : node && node.parentElement;
    if (!element || typeof element.closest !== "function") return null;
    // 拡大表示の中(markZoomFigure の印)の写しの上か、拡大表示そのもの(キーで開くとき)なら、元の図を対象にする(中身は元の図から作るので、拡大の倍率に左右されない)。
    const zoom = element.closest("[data-figure-zoom]");
    if (zoom) {
      const source = zoom.figureZoomSource;
      if (!source || !source.isConnected || (element !== zoom && !element.closest("[data-figure-zoom-content]"))) return null;
      const original = figureTargetOf(source);
      return original ? Object.assign(original, { node: zoom }) : null;
    }
    const image = element.closest("figure.image-attachment img[data-attachment-image]");
    if (image) return { kind: "image", node: image, figure: image.closest("figure"), attachmentId: image.getAttribute("data-attachment-image") || "" };
    const canvas = element.closest(".doc-chart-canvas");
    const svg = canvas && canvas.querySelector(":scope > svg");
    if (!svg) return null;
    return { kind: "svg", node: canvas, figure: canvas.closest(".doc-chart"), svg, mermaid: canvas.classList.contains("doc-mermaid-canvas") };
  }

  function markZoomFigure(overlay, content, source) {
    overlay.querySelectorAll("[data-figure-zoom-content]").forEach((node) => node.removeAttribute("data-figure-zoom-content"));
    overlay.figureZoomSource = source || null;
    if (!source) {
      overlay.removeAttribute("data-figure-zoom");
      return;
    }
    overlay.setAttribute("data-figure-zoom", "");
    if (content) content.setAttribute("data-figure-zoom-content", "");
  }

  function figureFileBase(target) {
    const caption = target && target.figure ? target.figure.querySelector(":scope > .doc-caption") : null;
    let text = "";
    if (caption) {
      const copy = caption.cloneNode(true);
      copy.querySelectorAll(".doc-caption-label").forEach((label) => label.remove());
      text = copy.textContent || "";
    }
    text = text.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80).trim().replace(/^\.+/, "");
    return text || "figure";
  }

  // 画面に描いてある SVG を、1つで完結した SVG の文字にする。グラフの字の大きさ・色・線の太さは本文の CSS(.chart-tick など)から、
  // 字の書体はページから来ているので、そのまま取り出すと別の場所では崩れる(PNG にするときも、画像として描く SVG にはページの CSS が効かない)。
  // そこで、描いてある要素ごとに計算された値(見た目に効く性質だけ)を style に書き込む。親と同じ値(受け継ぐ性質)は書かない。
  // Mermaid の図の中の <style> はそのまま残す(同じ値なので害は無い)。
  function figureSvgText(svg) {
    const INHERITED = ["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset",
      "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "font-family", "font-size", "font-weight", "font-style", "letter-spacing",
      "text-anchor", "dominant-baseline", "visibility", "color"];
    const OWN = { opacity: "1", "alignment-baseline": "auto" };
    const size = svgNaturalSize(svg);
    const copy = svg.cloneNode(true);
    copy.removeAttribute("style");
    const sources = [svg, ...svg.querySelectorAll("*")];
    const targets = [copy, ...copy.querySelectorAll("*")];
    const values = new Map();
    sources.forEach((source, index) => {
      const target = targets[index];
      const tag = String(source.localName || "").toLowerCase();
      if (!target || tag === "style" || tag === "title" || tag === "desc") return;
      const style = getComputedStyle(source);
      const own = {};
      INHERITED.forEach((name) => { own[name] = style.getPropertyValue(name); });
      values.set(source, own);
      const parent = index ? values.get(source.parentElement) : null;
      INHERITED.forEach((name) => {
        if (own[name] && (!parent || parent[name] !== own[name])) target.style.setProperty(name, own[name]);
      });
      Object.keys(OWN).forEach((name) => {
        const value = style.getPropertyValue(name);
        if (value && value !== OWN[name] && value !== "normal") target.style.setProperty(name, value);
      });
      if (style.getPropertyValue("display") === "none") target.style.setProperty("display", "none");
    });
    copy.setAttribute("width", String(Math.round(size.width * 100) / 100));
    copy.setAttribute("height", String(Math.round(size.height * 100) / 100));
    if (!copy.getAttribute("viewBox")) copy.setAttribute("viewBox", "0 0 " + size.width + " " + size.height);
    let text = new XMLSerializer().serializeToString(copy);
    if (!/^<svg[^>]*\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(text)) text = text.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    return { text: '<?xml version="1.0" encoding="UTF-8"?>\n' + text + "\n", width: size.width, height: size.height };
  }

  // 大きな図でも描ける大きさに抑える(1辺 16384px・全体 1 億 2 千万画素まで。超えるときは細かさを下げる)。
  function figurePngScale(width, height, scale) {
    return Math.max(0.01, Math.min(scale, 16384 / width, 16384 / height, Math.sqrt(120000000 / (width * height))));
  }

  function drawPngBlob(url, width, height) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const w = Math.max(1, Math.round(width || image.naturalWidth || 1));
        const h = Math.max(1, Math.round(height || image.naturalHeight || 1));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const draw = canvas.getContext("2d");
        draw.fillStyle = "#fff";
        draw.fillRect(0, 0, w, h);
        draw.drawImage(image, 0, 0, w, h);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG を作れませんでした"))), "image/png");
      };
      image.onerror = () => reject(new Error("画像として読めませんでした"));
      image.src = url;
    });
  }

  // 図(figureSvgText の結果)を PNG に。SVG の width・height を出来上がりの大きさにしてから描く(小さく描いて引き伸ばすとぼやける)。
  function figurePngBlob(exported, scale) {
    const factor = figurePngScale(exported.width, exported.height, scale || 2);
    const width = Math.max(1, Math.round(exported.width * factor));
    const height = Math.max(1, Math.round(exported.height * factor));
    const sized = exported.text.replace(/<svg\b[^>]*>/, (head) => head
      .replace(/\swidth="[^"]*"/, ' width="' + width + '"')
      .replace(/\sheight="[^"]*"/, ' height="' + height + '"'));
    return drawPngBlob("data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized), width, height);
  }

  // クリップボードに画像として入れられるのは PNG だけなので、PNG はそのままのバイト、ほかの形式(JPEG・GIF・WebP・SVG など)は元の大きさで描いて PNG にする(透明の所は白)。
  function imagePngBlob(bytes, mime) {
    const type = String(mime || "").toLowerCase().split(";")[0].trim();
    if (type === "image/png") return Promise.resolve(new Blob([bytes], { type: "image/png" }));
    const url = URL.createObjectURL(new Blob([bytes], { type: type === "image/svg+xml" ? type : type || "application/octet-stream" }));
    return drawPngBlob(url, 0, 0).finally(() => URL.revokeObjectURL(url));
  }

  // PNG(の約束)をクリップボードへ。押した操作の中で呼ぶ(約束を ClipboardItem に渡すので、作るのを待たずに書き込みを始められる。
  // 待ってから書くと、ブラウザが「操作の中ではない」として断ることがある)。書けない環境では断られた約束を返す。
  function copyPngToClipboard(png) {
    if (typeof ClipboardItem !== "function" || !navigator.clipboard || typeof navigator.clipboard.write !== "function") {
      return Promise.reject(new Error("この環境では、画像をクリップボードに書き込めません"));
    }
    try {
      return navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    } catch (error) {
      return Promise.reject(error);
    }
  }

  function runFigureAction(action, target, io) {
    const failed = (head) => (error) => io.report(head + (error && error.message ? ": " + error.message : ""), "warn");
    const copied = (png, other) => copyPngToClipboard(png).then(
      () => io.report("PNG の画像としてクリップボードにコピーしました", "ok"),
      (error) => io.report("クリップボードにコピーできませんでした(" + (error && error.message ? error.message : "この環境では書き込めません") + ")。代わりに「" + other + "」を使ってください", "warn"),
    );
    if (target.kind === "image") {
      if (action === "copy") return copied(Promise.resolve().then(() => io.imageBytes(target.attachmentId)).then((found) => imagePngBlob(found.bytes, found.mime)), "保存");
      if (action === "save") return Promise.resolve().then(() => io.saveImage(target.attachmentId)).catch(failed("保存できませんでした"));
      return Promise.resolve();
    }
    let exported;
    try {
      exported = figureSvgText(target.svg);
    } catch (error) {
      return Promise.resolve(failed("図を取り出せませんでした")(error));
    }
    const base = figureFileBase(target);
    if (action === "copy") return copied(figurePngBlob(exported, 2), "PNG で保存");
    if (action === "png") return figurePngBlob(exported, 2).then((blob) => io.saveFile(base + ".png", blob)).catch(failed("PNG で保存できませんでした"));
    if (action === "svg") return Promise.resolve().then(() => io.saveFile(base + ".svg", new Blob([exported.text], { type: "image/svg+xml" }))).catch(failed("SVG で保存できませんでした"));
    return Promise.resolve();
  }

  const FIGURE_MENU_ITEMS = {
    svg: [
      { action: "copy", icon: "duplicate", title: "クリップボードにコピー", desc: "PNG の画像としてコピーします" },
      { action: "png", icon: "image", title: "PNG で保存", desc: "2倍の細かさの画像で保存します" },
      { action: "svg", icon: "download", title: "SVG で保存", desc: "拡大しても粗くならない形で保存します" },
    ],
    image: [
      { action: "copy", icon: "duplicate", title: "クリップボードにコピー", desc: "画像としてコピーします" },
      { action: "save", icon: "download", title: "保存", desc: "元のファイルのまま保存します" },
    ],
  };
  function figureMenuHtml(kind) {
    return (FIGURE_MENU_ITEMS[kind] || []).map((item) => '<button type="button" class="menu-item" role="menuitem" tabindex="-1" data-figure-action="' + item.action + '">'
      + '<span class="menu-icon">' + iconSvg(item.icon) + '</span><span><span class="menu-title">' + escapeHtml(item.title) + '</span><br><span class="menu-desc">'
      + escapeHtml(item.desc) + "</span></span></button>").join("");
  }

  function placePopoverNear(menu, anchorRect, { margin = 12, gap = 6 } = {}) {
    const menuRect = menu.getBoundingClientRect();
    const maxLeft = Math.max(margin, window.innerWidth - menuRect.width - margin);
    const left = Math.max(margin, Math.min(anchorRect.left, maxLeft));
    const belowTop = anchorRect.bottom + gap;
    const aboveTop = anchorRect.top - menuRect.height - gap;
    const fitsBelow = belowTop + menuRect.height <= window.innerHeight - margin;
    const fitsAbove = aboveTop >= margin;
    const preferredTop = fitsBelow || !fitsAbove ? belowTop : aboveTop;
    const maxTop = Math.max(margin, window.innerHeight - menuRect.height - margin);
    const top = Math.max(margin, Math.min(preferredTop, maxTop));
    menu.style.left = left + "px";
    menu.style.top = top + "px";
    const placed = menu.getBoundingClientRect();
    if (Math.abs(placed.left - left) > .5 || Math.abs(placed.top - top) > .5) {
      menu.style.left = left - (placed.left - left) + "px";
      menu.style.top = top - (placed.top - top) + "px";
    }
  }

  // キーは window の capture で先に受け、メニューのものはほかへ渡さない(エディタの文書全体のキーの受け手より先に受けるため)。
  function attachFigureMenu(menu, { itemsHtml, run, beforeOpen }) {
    let current = null;
    let returnFocus = null;
    let anchorAt = null;
    const items = () => [...menu.querySelectorAll('[role="menuitem"]')];
    const focusItem = (item) => {
      if (!item) return;
      items().forEach((other) => other.classList.toggle("active", other === item));
      item.focus({ preventScroll: true });
    };
    function close(restore) {
      if (menu.hidden) return;
      menu.hidden = true;
      menu.replaceChildren();
      current = null;
      const back = returnFocus;
      returnFocus = null;
      if (restore && back && back.isConnected && typeof back.focus === "function") back.focus({ preventScroll: true });
    }
    function open(target, point) {
      if (!target || !itemsHtml[target.kind]) return false;
      close(false);
      if (beforeOpen) beforeOpen(target);
      current = target;
      returnFocus = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
      anchorAt = target.node.getBoundingClientRect();
      menu.innerHTML = itemsHtml[target.kind];
      menu.hidden = false;
      // キーから開いたときは、図の左上に出す(大きな図の下に出すと画面の外へ押し出される)。
      let at = point;
      if (!at) {
        const box = target.node.getBoundingClientRect();
        at = { x: Math.max(0, box.left) + 8, y: Math.min(Math.max(0, box.top), window.innerHeight) + 8 };
      }
      placePopoverNear(menu, { left: at.x, right: at.x, top: at.y, bottom: at.y }, { gap: 2 });
      focusItem(items()[0]);
      return true;
    }
    function choose(item) {
      if (!item || !current) return;
      const target = current;
      const action = item.getAttribute("data-figure-action");
      close(true);
      run(action, target);
    }
    menu.addEventListener("click", (event) => choose(event.target.closest && event.target.closest("[data-figure-action]")));
    menu.addEventListener("pointermove", (event) => {
      const item = event.target.closest && event.target.closest("[data-figure-action]");
      if (item && document.activeElement !== item) focusItem(item);
    });
    document.addEventListener("contextmenu", (event) => {
      if (menu.contains(event.target)) {
        event.preventDefault();
        return;
      }
      // キー(メニューのキーなど)から来たものは pointerType が空なので、その位置ではなく図の左上に出す。
      const fromPointer = event.button === 2 || Boolean(event.pointerType);
      // 拡大表示の背景(拡大表示そのもの)の右クリックは図の操作ではない(拡大表示そのものを対象にするのはキーから開くときだけ)。
      const onZoomBackdrop = fromPointer && event.target instanceof Element && event.target.hasAttribute("data-figure-zoom");
      const target = onZoomBackdrop ? null : figureTargetOf(event.target);
      if (!target) {
        close(false);
        return;
      }
      event.preventDefault();
      open(target, fromPointer ? { x: event.clientX, y: event.clientY } : null);
    });
    window.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (!menu.hidden) {
        const inside = menu.contains(event.target);
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close(true);
          return;
        }
        if (!inside) return;
        event.stopPropagation();
        const list = items();
        const at = list.indexOf(document.activeElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          focusItem(list[(at + (event.key === "ArrowDown" ? 1 : list.length - 1)) % list.length]);
        } else if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          focusItem(event.key === "Home" ? list[0] : list[list.length - 1]);
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          choose(list[at]);
        } else if (event.key === "Tab") {
          event.preventDefault();
          close(true);
        }
        return;
      }
      if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey)) return;
      const target = figureTargetOf(event.target);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      open(target, null);
    }, true);
    document.addEventListener("pointerdown", (event) => {
      if (!menu.hidden && !menu.contains(event.target)) close(false);
    }, true);
    // 図の上の右ボタンでは、図へフォーカスを移さない(エディタではグラフにフォーカスが入ると設定のペインが開き、狭い画面では図の上に重なって
    // メニューの出る所を隠した)。右クリックは取り出すための操作で、図を選ぶ操作ではない。
    document.addEventListener("mousedown", (event) => {
      if (event.button === 2 && !(event.target instanceof Element && event.target.hasAttribute("data-figure-zoom")) && figureTargetOf(event.target)) event.preventDefault();
    }, true);
    // 図が動いたスクロールでだけ閉じる(スクロールの知らせは描いたあとに遅れて届くので、開く前のスクロール(図へフォーカスを移したときなど)の知らせで閉じない)。
    window.addEventListener("scroll", (event) => {
      if (menu.hidden || !current || (event.target instanceof Node && menu.contains(event.target))) return;
      const now = current.node.getBoundingClientRect();
      if (!anchorAt || Math.abs(now.top - anchorAt.top) > 1 || Math.abs(now.left - anchorAt.left) > 1) close(false);
    }, true);
    window.addEventListener("resize", () => close(false));
    window.addEventListener("blur", () => close(false));
    return { open, close: () => close(false), isOpen: () => !menu.hidden, target: () => current };
  }

  function joinChunks(attachment) {
    const chunks = attachment.chunks.map(base64ToBytes);
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  }

  function chunkBase64(bytes) {
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) chunks.push(bytesToBase64(bytes.subarray(offset, offset + CHUNK_SIZE)));
    return chunks;
  }

  async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function fileToAttachment(file, id) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return {
      id,
      name: file.name,
      mime: file.type || "application/octet-stream",
      size: bytes.length,
      sha256: await sha256Hex(bytes),
      encoding: "base64-chunks",
      chunkSize: CHUNK_SIZE,
      chunks: chunkBase64(bytes),
    };
  }

  // 記録の sha256 は16進。大文字で書かれていても同じ値として比べる(v247。Issue #111)。比べ方はここ1か所(保存HTMLのランタイムにも
  // そのまま埋め込む。以前はランタイムが手で写した別の比べ方で、大文字の記録の画像が保存HTMLでだけ「Hash mismatch」になった。Issue #219)。
  function sameDigest(actual, recorded) {
    return actual === String(recorded ?? "").toLowerCase();
  }

  async function verifyAttachment(attachment) {
    const bytes = joinChunks(attachment);
    const actual = await sha256Hex(bytes);
    return { ok: sameDigest(actual, attachment.sha256), actual, bytes };
  }

  // ---- 確かめ済みの添付の中身(Issue #217) ----
  // 以前は保存(Ctrl+S)のたびに、全部の添付をデコードして SHA-256 を取り直していた(100MB の動画で 1 回 約 0.3 秒)。添付の中身
  // 添付の中身(chunks の配列)は作った後に書き換えない決まりなので、一度ハッシュを取った配列は、その結果を覚えて使い回す。覚えるのは
  // 「配列 → 実際のハッシュ」で、記録の sha256 との比べは毎回する(記録の側が変われば、ちゃんと食い違いになる)。念のため、配列の長さと
  // 先頭・末尾の要素(同じ文字列そのもの)も一緒に覚え、変わっていたら覚えを使わずに取り直す。
  const verifiedChunks = new WeakMap();

  function rememberVerifiedChunks(attachment, actual) {
    const chunks = attachment?.chunks;
    if (!Array.isArray(chunks)) return;
    verifiedChunks.set(chunks, { length: chunks.length, first: chunks[0], last: chunks[chunks.length - 1], actual });
  }

  function verifiedDigestOf(attachment) {
    const chunks = attachment?.chunks;
    const known = Array.isArray(chunks) ? verifiedChunks.get(chunks) : undefined;
    if (!known || known.length !== chunks.length || known.first !== chunks[0] || known.last !== chunks[chunks.length - 1]) return null;
    return known.actual;
  }

  async function repairAttachmentRecords(doc) {
    const repaired = [];
    for (const attachment of doc.attachments || []) {
      const result = await verifyAttachment(attachment);
      rememberVerifiedChunks(attachment, result.actual);
      const sizeWrong = attachment.size !== result.bytes.length;
      if (result.ok && !sizeWrong) continue;
      if (!result.ok) repaired.push(attachment);
      attachment.sha256 = result.actual;
      attachment.size = result.bytes.length;
    }
    return repaired;
  }

  // 確かめ済みの中身はハッシュを取り直さない(上の verifiedChunks)。
  async function verifyDocument(doc) {
    for (const attachment of doc.attachments) {
      let actual = verifiedDigestOf(attachment);
      if (actual === null) {
        actual = (await verifyAttachment(attachment)).actual;
        rememberVerifiedChunks(attachment, actual);
      }
      if (!sameDigest(actual, attachment.sha256)) return { ok: false, attachment, actual };
    }
    return { ok: true };
  }

  // ---- 番号付きリストの番号の形(0.8.20。Issue #171。Notion の「数字 / 文字 / ローマ数字」) ----
  // 形は「段」(続いている同じ深さの項目の並び)ごとで、その段の最初の項目の listStyle で決まる(途中で Enter・Tab しても形が変わらないように)。
  // 値の無い段は、親の段が 1. a. i. のどれかなら段の深さで 1. → a. → i. を繰り返し(Notion の既定)、それ以外は "nested"(値の無い古い文書の見た目が変わらないように)。
  const NUMBERED_LIST_STYLES = ["nested", "decimal", "alpha", "roman"];
  const NUMBERED_LIST_CYCLE = ["decimal", "alpha", "roman"];

  function numberedListStyleOf(block) {
    return NUMBERED_LIST_STYLES.includes(block?.listStyle) ? block.listStyle : null;
  }

  function alphaListNumber(count) {
    let text = "";
    for (let n = count; n > 0; n = Math.floor((n - 1) / 26)) text = String.fromCharCode(97 + ((n - 1) % 26)) + text;
    return text;
  }

  // ローマ数字は 3999 まで(それより大きい番号は数字で出す)。
  function romanListNumber(count) {
    if (count < 1 || count > 3999) return String(count);
    const table = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
    let rest = count;
    let text = "";
    for (const [value, letters] of table) {
      while (rest >= value) {
        text += letters;
        rest -= value;
      }
    }
    return text;
  }

  // ---- ブロックの木(保存形式 2.0 の PR2。docs/format-2.0-design.md §4) ----
  // 平らな並びを木として読む1か所(docs/format-2.0-design.md §4。字下げを飛ばした所は、子に「親より余分に何段深いか」extraIndent を持たせる。§4.3)。
  function blockTreeOf(blocks, rootDepth = -1) {
    const list = (Array.isArray(blocks) ? blocks : []).filter((block) => block && typeof block === "object");
    const depthOf = (block) => clampIndent(block.indent);
    const nest = (units, rootDepth) => {
      const roots = [];
      const stack = [];
      units.forEach((unit) => {
        while (stack.length && stack[stack.length - 1].depth >= unit.depth) stack.pop();
        const parent = stack[stack.length - 1] || null;
        unit.extraIndent = Math.max(0, unit.depth - (parent ? parent.depth : rootDepth) - 1);
        (parent ? parent.children : roots).push(unit);
        if (!unit.columns) stack.push(unit);
      });
      return roots;
    };
    const units = [];
    for (let index = 0; index < list.length;) {
      const block = list[index];
      const groupId = block.columnGroup;
      let end = index + 1;
      if (groupId) while (end < list.length && list[end].columnGroup === groupId) end++;
      const grouped = list.slice(index, end);
      const columnIds = groupId ? [...new Set(grouped.map((item) => item.columnIndex || 0))].sort((a, b) => a - b) : [];
      if (columnIds.length < 2) {
        grouped.forEach((item) => units.push({ block: item, depth: depthOf(item), children: [] }));
      } else {
        const depth = Math.min(...grouped.map(depthOf));
        units.push({
          columns: columnIds.map((columnIndex) => {
            const members = grouped.filter((item) => (item.columnIndex || 0) === columnIndex);
            return {
              columnIndex,
              width: columnWidthOf(members[0]?.columnWidth),
              nodes: nest(members.map((item) => ({ block: item, depth: depthOf(item), children: [] })), depth - 1),
            };
          }),
          group: groupId,
          depth,
          blocks: grouped,
        });
      }
      index = end;
    }
    return nest(units, rootDepth);
  }

  // ---- 木の核(render-unify ②。docs/render-unify-design.md §6) ----
  // 木の中のブロックは字下げ・段組みの印を持たない(木の形が表す)。平らな字下げの並びは、外から来る入力(1.0 の取り込み・貼り付け・Undo の控え)とテストの文書だけに残る。
  const FLAT_FIELDS = ["indent", "columnGroup", "columnIndex", "columnWidth"];
  const hasOwnEnumerable = (object, key) => Object.prototype.propertyIsEnumerable.call(object, key);
  function isFlatForm(blocks) {
    if (!Array.isArray(blocks)) return false;
    let flat = false;
    for (const block of blocks) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "columns" || hasOwnEnumerable(block, "children")) return false;
      if (hasOwnEnumerable(block, "indent") || hasOwnEnumerable(block, "columnGroup")) flat = true;
    }
    return flat;
  }
  function extraIndentOf(node) {
    const value = Math.floor(Number(node?.extraIndent));
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  function blocksInOrder(blocks, out = []) {
    const flat = isFlatForm(blocks);
    (Array.isArray(blocks) ? blocks : []).forEach((block) => {
      if (!block || typeof block !== "object") return;
      if (block.type === "columns" && Array.isArray(block.columns)) {
        block.columns.forEach((column) => blocksInOrder(column?.blocks, out));
        return;
      }
      out.push(block);
      if (!flat && Array.isArray(block.children)) blocksInOrder(block.children, out);
    });
    return out;
  }
  function treeOfFlatBlocks(blocks, options = {}) {
    const list = (Array.isArray(blocks) ? blocks : []).filter((block) => block && typeof block === "object");
    // 木の節を読むのは、平らな欄が数えられる属性(普通の欄)のとき。読み終えてから外す。
    const emit = (nodes) => nodes.map((node) => {
      if (node.columns) {
        const out = { id: node.group, type: "columns", columns: node.columns.map((column) => ({ width: column.width, blocks: emit(column.nodes) })) };
        if (node.extraIndent) out.extraIndent = node.extraIndent;
        return out;
      }
      const block = node.block;
      if (node.extraIndent) block.extraIndent = node.extraIndent;
      else delete block.extraIndent;
      const children = emit(node.children);
      if (children.length) block.children = children;
      else delete block.children;
      return block;
    });
    list.forEach((block) => {
      delete block.children;
      delete block.extraIndent;
    });
    const roots = emit(blockTreeOf(list));
    list.forEach((block) => FLAT_FIELDS.forEach((name) => { if (hasOwnEnumerable(block, name)) delete block[name]; }));
    return roots;
  }
  function flatCopyOf(block, marks = null) {
    const { children, extraIndent, ...rest } = block;
    if (!marks) return rest;
    delete rest.indent;
    delete rest.columnGroup;
    delete rest.columnIndex;
    delete rest.columnWidth;
    if (marks.indent) rest.indent = marks.indent;
    if (marks.columnGroup !== undefined && marks.columnGroup !== null) {
      rest.columnGroup = marks.columnGroup;
      rest.columnIndex = marks.columnIndex;
      rest.columnWidth = marks.columnWidth;
    }
    return rest;
  }
  // 描き直しの鍵・Undo の控えでブロックの数だけ呼ぶので、写しを作らずに JSON.stringify(flatCopyOf(block, marks)) と同じ文字列を作って速くする。
  function flatJsonOf(block, marks = null) {
    if (!marks || Object.prototype.hasOwnProperty.call(block, "children") || Object.prototype.hasOwnProperty.call(block, "extraIndent")
      || hasOwnEnumerable(block, "indent") || hasOwnEnumerable(block, "columnGroup")) return JSON.stringify(flatCopyOf(block, marks));
    const json = JSON.stringify(block);
    let extra = "";
    if (marks.indent) extra += ",\"indent\":" + JSON.stringify(marks.indent);
    if (marks.columnGroup !== undefined && marks.columnGroup !== null) {
      extra += ",\"columnGroup\":" + JSON.stringify(marks.columnGroup) + ",\"columnIndex\":" + JSON.stringify(marks.columnIndex)
        + ",\"columnWidth\":" + JSON.stringify(marks.columnWidth);
    }
    if (!extra) return json;
    return json === "{}" ? "{" + extra.slice(1) + "}" : json.slice(0, -1) + extra + "}";
  }
  function marksOfRecord(record) {
    return { indent: record.indent > 0 ? record.indent : undefined, columnGroup: record.columnGroup, columnIndex: record.columnIndex, columnWidth: record.columnWidth };
  }
  function flatCopiesOf(blocks) {
    if (isFlatForm(blocks)) return blocks.filter((block) => block && typeof block === "object").map((block) => flatCopyOf(block));
    return recordsOfNodes(blocks, -1).map((record) => flatCopyOf(record.block, marksOfRecord(record)));
  }
  function flatDocumentOf(doc) {
    const flatPage = (page) => (page && typeof page === "object" ? { ...page, blocks: flatCopiesOf(page.blocks || []) } : page);
    const out = { ...doc, pages: (doc.pages || []).map(flatPage) };
    if (Array.isArray(doc.trash)) out.trash = doc.trash.map((entry) => ({ ...entry, page: flatPage(entry.page) }));
    return out;
  }
  function treeNodesOf(blocks) {
    if (isFlatForm(blocks)) return blockTreeOf(blocks);
    const visit = (list, parentDepth) => (Array.isArray(list) ? list : []).filter((node) => node && typeof node === "object").map((node) => {
      const depth = Math.min(MAX_INDENT, parentDepth + 1 + extraIndentOf(node));
      const extraIndent = extraIndentOf(node);
      if (node.type === "columns" && Array.isArray(node.columns)) {
        const columns = node.columns.map((column, columnIndex) => ({ columnIndex, width: columnWidthOf(column?.width), nodes: visit(column?.blocks, depth - 1) }));
        return { columns, group: node.id, depth, extraIndent, blocks: blocksInOrder([node]) };
      }
      return { block: node, depth, extraIndent, children: visit(node.children, depth) };
    });
    return visit(blocks, -1);
  }


  // ---- 木の上で直に書く核(render-unify ②。docs/render-unify-design.md §6.2・§6.5) ----
  function treeIndexOf(roots) {
    const flat = [];
    const entries = new Map();
    const groups = new Map();
    const visit = (list, listDepth, owner, parent, columns, column, inColumnList) => {
      for (let index = 0; index < list.length; index++) {
        const node = list[index];
        if (!node || typeof node !== "object") continue;
        const depth = Math.min(MAX_INDENT, listDepth + 1 + extraIndentOf(node));
        if (node.type === "columns" && Array.isArray(node.columns)) {
          groups.set(node.id, { block: node, list, index, listDepth, owner, parent, depth, columns, column, inColumnList, at: flat.length });
          node.columns.forEach((entry, k) => {
            if (entry && typeof entry === "object" && !Array.isArray(entry.blocks)) entry.blocks = [];
            visit(entry?.blocks || [], depth - 1, node, parent, node, k, true);
          });
          continue;
        }
        entries.set(node.id, { block: node, list, index, listDepth, owner, parent, depth, columns, column, inColumnList, at: flat.length });
        flat.push(node);
        if (Array.isArray(node.children)) visit(node.children, depth, node, node, columns, column, false);
      }
    };
    visit(Array.isArray(roots) ? roots : [], -1, null, null, null, -1, false);
    return { roots, flat, entries, groups };
  }

  function visibleBlocksOf(roots, hidden) {
    const out = [];
    const walk = (list) => {
      for (const node of list) {
        if (!node || typeof node !== "object") continue;
        if (node.type === "columns" && Array.isArray(node.columns)) {
          node.columns.forEach((column) => walk(Array.isArray(column?.blocks) ? column.blocks : []));
          continue;
        }
        out.push(node);
        if (Array.isArray(node.children) && !hidden(node)) walk(node.children);
      }
    };
    walk(Array.isArray(roots) ? roots : []);
    return out;
  }

  function subtreeEndOf(index, entry) {
    let end = entry.at + 1;
    while (end < index.flat.length && isDescendantOf(index, index.flat[end], entry.block)) end++;
    return end;
  }
  function isDescendantOf(index, block, ancestor) {
    for (let at = index.entries.get(block?.id)?.parent; at; at = index.entries.get(at.id)?.parent) {
      if (at === ancestor) return true;
    }
    return false;
  }

  // ブロックのオブジェクトそのものには書かない(窓を広げて計算し直すことがあるので、書くのは窓を木へ戻すときだけ)。
  function recordsOfNodes(nodes, listDepth, out = [], column = null) {
    (Array.isArray(nodes) ? nodes : []).forEach((node) => {
      if (!node || typeof node !== "object") return;
      const depth = Math.min(MAX_INDENT, listDepth + 1 + extraIndentOf(node));
      if (node.type === "columns" && Array.isArray(node.columns)) {
        node.columns.forEach((entry, k) => recordsOfNodes(entry?.blocks, depth - 1, out, column || { group: node.id, index: k, width: columnWidthOf(entry?.width) }));
        return;
      }
      out.push(column
        ? { block: node, id: node.id, indent: depth, columnGroup: column.group, columnIndex: column.index, columnWidth: column.width }
        : { block: node, id: node.id, indent: depth });
      recordsOfNodes(node.children, depth, out, column);
    });
    return out;
  }
  function recordsOfFlat(blocks, base = 0) {
    return (Array.isArray(blocks) ? blocks : []).filter((block) => block && typeof block === "object").map((block) => {
      const record = { block, id: block.id, indent: clampIndent((block.indent || 0) + base) };
      if (block.columnGroup) Object.assign(record, { columnGroup: block.columnGroup, columnIndex: block.columnIndex || 0, columnWidth: columnWidthOf(block.columnWidth) });
      ["children", "extraIndent", ...FLAT_FIELDS].forEach((name) => { if (hasOwnEnumerable(block, name)) delete block[name]; });
      return record;
    });
  }
  function treeOfRecords(records) {
    const list = records.map((record) => ({ ...record }));
    normalizeBlockTree(list);
    return emitWindow(blockTreeOf(list, -1), new Map());
  }
  function recordsOfTree(nodes, depth) {
    return recordsOfNodes(nodes, depth - 1);
  }

  // 平らな字下げの数で決まっている操作(Tab の「そのブロックだけ」・子を残して消す・字下げを合わせて入れる)を、今までと同じ計算のまま、
  // ページ全体ではなく anchor のまわりの小さな「窓」の中だけで行う(§6.2 の「平らに見て今と同じ計算をし、木へ戻す」を、手の届く所だけに絞ったもの)。
  // 窓の選び方(結果がページ全体を平らにして書いたときと必ず同じになるように):
  //   - 窓は「前の兄弟 + anchor」。前の兄弟を入れるのは、深くした・子を外したブロックが前の兄弟の子になりうるため。それより前の兄弟の部分木は
  //     前の兄弟以上の深さ(兄弟の深さの決まり)なので、窓の中のブロックの親になれない。
  //   - 列の並びのすぐ中なら、段組みの節の段へ上がる(段組みの深さは列の中の一番浅いブロックで決まり、列が1つになれば外れるため)。
  //   - 書き換えた後、窓の中のブロックが並びの親の深さ以下になったら(親の外へ出る)、親の段へ上がって計算し直す(edit をもう一度呼ぶ。
  //     edit は記録だけを書き換え、何度呼んでも同じ結果になるように書くこと)。
  //   - 窓の後ろの兄弟は、窓の中の一番浅いブロックより深いものだけ窓に足す(その親が窓の中へ移りうるため)。
  function editTree(index, anchorId, edit) {
    const paths = (Array.isArray(anchorId) ? anchorId : [anchorId]).map((id) => treePathOf(index, id)).filter((path) => path.length);
    if (!paths.length) return null;
    let level = 0;
    while (paths.every((path) => path.length > level + 1 && path[level + 1].list === paths[0][level + 1].list)) level++;
    for (;;) {
      if (paths[0][level].inColumnList) {
        level--;
        continue;
      }
      const at = paths.map((path) => path[level].index);
      const done = editTreeWindow(paths[0][level].list, paths[0][level].listDepth, Math.min(...at), Math.max(...at), edit);
      if (done !== "lift") return done;
      if (level === 0) return null;
      level--;
    }
  }
  function treePathOf(index, id) {
    const path = [];
    for (let entry = index.entries.get(id) || index.groups.get(id); entry;) {
      path.unshift(entry);
      const owner = entry.owner;
      entry = !owner ? null : owner.type === "columns" ? index.groups.get(owner.id) : index.entries.get(owner.id);
    }
    return path;
  }

  function windowHelpers(records) {
    return {
      records,
      at: (id) => records.findIndex((record) => record.id === id),
      end: (i) => i + subtreeCountOf(records, i),
      record: (block, indent, from = null) => {
        const record = { block, id: block.id, indent: clampIndent(indent) };
        if (from?.columnGroup) Object.assign(record, { columnGroup: from.columnGroup, columnIndex: from.columnIndex || 0, columnWidth: columnWidthOf(from.columnWidth) });
        return record;
      },
    };
  }

  function editTreeWindow(list, listDepth, low, high, edit) {
    const start = low > 0 ? low - 1 : low;
    let end = high + 1;
    const records = recordsOfNodes(list.slice(start, end), listDepth);
    const before = new Set(records.map((record) => record.block));
    const w = windowHelpers(records);
    const result = edit(w);
    if (result === false) return { result, removed: [], cancelled: true };
    const list2 = w.records;
    normalizeBlockTree(list2);
    if (listDepth >= 0 && list2.some((record) => (record.indent || 0) <= listDepth)) return "lift";
    // 窓の後ろの兄弟のうち、窓の中の一番浅い(段組みの外の)ブロックより深いものは、その親が窓の中へ移りうるので窓に入れる。
    let shallowest = Infinity;
    list2.forEach((record) => { if (!record.columnGroup) shallowest = Math.min(shallowest, record.indent || 0); });
    while (end < list.length) {
      const node = list[end];
      if (!node || typeof node !== "object") {
        end++;
        continue;
      }
      if (Math.min(MAX_INDENT, listDepth + 1 + extraIndentOf(node)) <= shallowest) break;
      recordsOfNodes([node], listDepth, list2);
      end++;
    }
    const oldGroups = new Map();
    list.slice(start, end).forEach((node) => { if (node?.type === "columns") oldGroups.set(node.id, node); });
    const nodes = emitWindow(blockTreeOf(list2, listDepth), oldGroups);
    list.splice(start, end - start, ...nodes);
    const kept = new Set(list2.map((record) => record.block));
    const removed = [...before].filter((block) => !kept.has(block));
    removed.forEach((block) => {
      delete block.children;
      delete block.extraIndent;
    });
    return { result, removed };
  }

  function emitWindow(nodes, oldGroups) {
    return nodes.map((node) => {
      if (node.columns) {
        const out = oldGroups.get(node.group) || { id: node.group, type: "columns" };
        out.columns = node.columns.map((column) => ({ width: column.width, blocks: emitWindow(column.nodes, oldGroups) }));
        if (node.extraIndent) out.extraIndent = node.extraIndent;
        else delete out.extraIndent;
        return out;
      }
      const block = node.block.block;
      if (node.extraIndent) block.extraIndent = node.extraIndent;
      else delete block.extraIndent;
      const children = emitWindow(node.children, oldGroups);
      if (children.length) block.children = children;
      else delete block.children;
      return block;
    });
  }

  function insertRecordsAt(index, place, records) {
    const applied = (done) => Boolean(done) && !done.cancelled;
    const shiftTo = (base, from) => records.map((record) => {
      const out = { ...record, indent: clampIndent((record.indent || 0) + base) };
      delete out.columnGroup;
      delete out.columnIndex;
      delete out.columnWidth;
      if (from?.columnGroup) Object.assign(out, { columnGroup: from.columnGroup, columnIndex: from.columnIndex || 0, columnWidth: columnWidthOf(from.columnWidth) });
      return out;
    });
    if (place?.after) {
      return applied(editTree(index, place.after, (w) => {
        const i = w.at(place.after);
        let at;
        let base;
        let from;
        if (i >= 0) {
          at = w.end(i);
          base = w.records[i].indent || 0;
          from = w.records[i];
        } else {
          const members = w.records.map((record, k) => [record, k]).filter(([record]) => record.columnGroup === place.after);
          if (!members.length) return false;
          at = members[members.length - 1][1] + 1;
          base = Math.min(...members.map(([record]) => record.indent || 0));
          from = null;
        }
        w.records.splice(at, 0, ...shiftTo(base, from));
      }));
    }
    if (place?.parent) {
      return applied(editTree(index, place.parent, (w) => {
        const i = w.at(place.parent);
        if (i < 0) return false;
        w.records.splice(i + 1, 0, ...shiftTo((w.records[i].indent || 0) + 1, w.records[i]));
      }));
    }
    if (place?.columns) {
      const group = index.groups.get(place.columns);
      if (!group) return false;
      const column = Math.max(0, Math.min(group.block.columns.length - 1, Number(place.column) || 0));
      return applied(editTree(index, place.columns, (w) => {
        const i = w.records.findIndex((record) => record.columnGroup === place.columns && (record.columnIndex || 0) >= column);
        const first = w.records.find((record) => record.columnGroup === place.columns);
        if (!first) return false;
        const base = Math.min(...w.records.filter((record) => record.columnGroup === place.columns).map((record) => record.indent || 0));
        const from = { columnGroup: place.columns, columnIndex: column, columnWidth: columnWidthOf(group.block.columns[column]?.width) };
        const at = i < 0 ? w.records.length : i;
        w.records.splice(at, 0, ...shiftTo(base, from));
      }));
    }
    const roots = index.roots;
    const first = roots.find((node) => node && typeof node === "object");
    if (!first) {
      roots.push(...emitWindow(blockTreeOf(shiftTo(0, null), -1), new Map()));
      return true;
    }
    return applied(editTree(index, first.id, (w) => {
      w.records.splice(0, 0, ...shiftTo(0, null));
    }));
  }

  // 続き(1つの番号の並び)は、**同じ親の兄弟で、見た目の深さ(字下げ)も同じ、続いて並ぶ番号付きの項目**(保存形式 2.0。設計 §4.4。ユーザー決定 2026-10-28 の案イ)。
  //   - 子(内側に字下げして入ったブロック)は続きを切らない(以前は子の段落の後ろで、次の項目の番号が 1 に戻った)。
  //   - 同じ段で、項目と項目の間にほかのブロック(段組みも)が入ると切れる。次はまた 1 から。
  //   - 見た目の深さが違う兄弟(字下げを飛ばした項目)は、別々に数える。
  // 階層の番号(nested の 1.2.1)の頭は、親をたどった番号付きの先祖の番号(番号付きでない先祖で止める。存在しない親に番号 1 を補わない)。
  // 7 段以上も段として数える(Issue #139)。
  function numberedListInfo(blocks) {
    const info = new Map();
    const partOf = (style, count) => (style === "alpha" ? alphaListNumber(count) : style === "roman" ? romanListNumber(count) : String(count));
    const walk = (nodes, parent) => {
      let run = null;
      nodes.forEach((node) => {
        if (node.columns) {
          run = null;
          node.columns.forEach((column) => walk(column.nodes, null));
          return;
        }
        const block = node.block;
        let item = null;
        if (block.type === "numbered") {
          if (!run || run.depth !== node.depth) {
            const style = numberedListStyleOf(block)
              || (parent && parent.style !== "nested" ? NUMBERED_LIST_CYCLE[node.depth % NUMBERED_LIST_CYCLE.length] : "nested");
            run = { depth: node.depth, style, start: block.id, count: 0 };
          }
          run.count += 1;
          const parts = [...(parent ? parent.parts : []), partOf(run.style, run.count)];
          const marker = run.style === "nested" ? parts.join(".") + (parts.length === 1 ? "." : "") : parts[parts.length - 1] + ".";
          item = { style: run.style, parts };
          info.set(block.id, { marker, style: run.style, runStart: run.start, level: node.depth });
        } else {
          run = null;
        }
        walk(node.children, item);
      });
    };
    walk(treeNodesOf(blocks), null);
    return info;
  }

  function numberedListMarkers(blocks) {
    const markers = new Map();
    numberedListInfo(blocks).forEach((item, id) => markers.set(id, item.marker));
    return markers;
  }

  function renderPortableBlock(block, doc, childHtml = "", numberedMarkers = new Map(), options = {}) {
    if (block.type === "heading1") return '<h2' + blockColorAttrs(block) + ' id="' + blockAnchor(block) + '">' + headingNumberHtml(block) + renderInlineContent(block) + "</h2>";
    if (block.type === "heading2") return '<h3' + blockColorAttrs(block) + ' id="' + blockAnchor(block) + '">' + headingNumberHtml(block) + renderInlineContent(block) + "</h3>";
    if (block.type === "heading3") return '<h4' + blockColorAttrs(block) + ' id="' + blockAnchor(block) + '">' + headingNumberHtml(block) + renderInlineContent(block) + "</h4>";
    if (block.type === "heading4") return '<h5' + blockColorAttrs(block) + ' id="' + blockAnchor(block) + '">' + headingNumberHtml(block) + renderInlineContent(block) + "</h5>";
    if (block.type === "heading5") return '<h6' + blockColorAttrs(block) + ' id="' + blockAnchor(block) + '">' + headingNumberHtml(block) + renderInlineContent(block) + "</h6>";
    if (block.type === "toggleHeading1") return renderToggleBlock(block, "h2", childHtml);
    if (block.type === "toggleHeading2") return renderToggleBlock(block, "h3", childHtml);
    if (block.type === "toggleHeading3") return renderToggleBlock(block, "h4", childHtml);
    if (block.type === "toggleHeading4") return renderToggleBlock(block, "h5", childHtml);
    if (block.type === "toggleHeading5") return renderToggleBlock(block, "h6", childHtml);
    if (block.type === "toggle") return renderToggleBlock(block, "span", childHtml);
    if (block.type === "toc") return renderTocBlock(doc, options);
    if (block.type === "page") return renderPageLinkBlock(block, doc);
    if (block.type === "quote") return "<p" + blockColorAttrs(block, "quote") + ">" + renderInlineContent(block) + "</p>";
    // 呼び出しの絵文字は本文の文字ではない(エディタも本文の外のボタン)。
    if (block.type === "callout") return "<div" + blockColorAttrs(block, "callout") + '><span class="callout-icon">' + escapeHtml(calloutIcon(block)) + '</span><div class="callout-text">' + renderInlineContent(block) + "</div></div>";
    // 言語のあるコードは字句ごとに色の印(<span class="tok-…">)を書く(スクリプトなしで色が出る。印刷も同じ)。
    if (block.type === "code") {
      const language = codeLanguageOf(block);
      if (!language) return "<pre>" + escapeHtml(block.text) + "</pre>";
      return '<pre data-language="' + language + '">' + highlightedCodeHtml(block.text, language) + "</pre>";
    }
    if (block.type === "divider") return "<hr>";
    if (block.type === "pagebreak") return '<div class="page-break" aria-hidden="true"></div>';
    if (block.type === "table") return renderPortableCaption(block, "table", options) + renderPortableTable(block, options);
    if (block.type === "chart") return renderPortableChart(block, options);
    if (block.type === "mermaid") return renderPortableMermaid(block, options);
    if (block.type === "diagram") return renderPortableDiagram(block, options);
    if (block.type === "math") return renderPortableMath(block);
    if (block.type === "bullet") return "<ul" + blockColorAttrs(block) + "><li>" + renderInlineContent(block) + "</li></ul>";
    if (block.type === "numbered") return "<p" + blockColorAttrs(block, "numbered-item") + '><span class="numbered-marker">' + escapeHtml(numberedMarkers.get(block.id) || "1.") + "</span><span>" + renderInlineContent(block) + "</span></p>";
    // ToDo の文字は span.todo-text に包む(エディタがこの span を編集の芯にするため。render-unify ③)。
    if (block.type === "todo") return "<p" + blockColorAttrs(block, block.checked ? "todo done" : "todo") + '><span class="todo-mark">' + iconSvg(block.checked ? "checkbox-checked" : "checkbox") + '</span><span class="todo-text">' + renderInlineContent(block) + "</span></p>";
    if (block.type === "attachment") {
      const attachment = doc.attachments.find((item) => item.id === block.attachmentId);
      if (!attachment) return "";
      const view = attachmentView(block, attachment);
      if (view === "video") {
        // preload は "metadata"(開いただけで全部は読まない)。
        return ('<figure class="image-attachment video-attachment" data-align="' + imageAlign(block) + '" style="--image-width:' + imageWidth(block) + '%"><video controls preload="metadata" playsinline data-attachment-video="' + escapeHtml(attachment.id) + '" data-unplayable="' + escapeHtml(unplayableVideoText(attachment)) + '" aria-label="' + escapeHtml(attachment.name) + '"></video><figcaption><div><strong>' + escapeHtml(attachment.name) + '</strong><div class="meta">' + escapeHtml(attachment.mime) + " / " + formatBytes(attachment.size) + '</div></div><button data-download="' + escapeHtml(attachment.id) + '">Download</button></figcaption></figure>').replace("<figcaption>", () => renderPortableCaption(block, "figure", options) + "<figcaption>");
      }
      if (view === "audio") {
        return '<section class="attachment audio-attachment"><div><strong>' + escapeHtml(attachment.name) + '</strong><div class="meta">' + escapeHtml(attachment.mime) + " / " + formatBytes(attachment.size) + '</div></div><button data-download="' + escapeHtml(attachment.id) + '">Download</button><audio controls preload="metadata" data-attachment-audio="' + escapeHtml(attachment.id) + '" data-unplayable="' + escapeHtml(unplayableVideoText(attachment)) + '" aria-label="' + escapeHtml(attachment.name) + '"></audio></section>';
      }
      if (view === "pdf" || view === "pdf-read") {
        return ('<figure class="image-attachment pdf-attachment" data-pdf-view="' + (view === "pdf" ? "preview" : "read") + '" data-align="' + imageAlign(block) + '" style="--image-width:' + attachmentWidth(block, view) + "%" + (view === "pdf-read" ? ";--pdf-height:" + pdfReadHeight(block) + "px" : "") + '"><div class="pdf-frame" data-attachment-pdf="' + escapeHtml(attachment.id) + '" data-unplayable="' + escapeHtml(pdfUnavailableText()) + '"><span class="pdf-fallback">PDF: ' + escapeHtml(attachment.name) + " (" + formatBytes(attachment.size) + ')</span></div><figcaption><div><strong>' + escapeHtml(attachment.name) + '</strong><div class="meta">' + escapeHtml(attachment.mime) + " / " + formatBytes(attachment.size) + '</div></div><button data-download="' + escapeHtml(attachment.id) + '">Download</button></figcaption></figure>').replace("<figcaption>", () => renderPortableCaption(block, "figure", options) + "<figcaption>");
      }
      if (view === "mesh") {
        return ('<figure class="image-attachment mesh-attachment" data-align="' + imageAlign(block) + '" style="--image-width:' + attachmentWidth(block, view) + '%"><div class="mesh-frame" data-attachment-mesh="' + escapeHtml(attachment.id) + '"' + (meshOrientation(block) ? ' data-mesh-orientation="' + escapeHtml(meshOrientation(block)) + '"' : "") + '><span class="mesh-fallback">3D: ' + escapeHtml(attachment.name) + " (" + formatBytes(attachment.size) + ')</span></div><figcaption><div><strong>' + escapeHtml(attachment.name) + '</strong><div class="meta">' + escapeHtml(attachment.mime || "3D") + " / " + formatBytes(attachment.size) + '</div></div><button data-download="' + escapeHtml(attachment.id) + '">Download</button></figcaption></figure>').replace("<figcaption>", () => renderPortableCaption(block, "figure", options) + "<figcaption>");
      }
      if (view === "image") {
        return ('<figure class="image-attachment" data-align="' + imageAlign(block) + '" style="--image-width:' + imageWidth(block) + '%"><img data-attachment-image="' + escapeHtml(attachment.id) + '" alt="' + escapeHtml(attachment.name) + '"><figcaption><div><strong>' + escapeHtml(attachment.name) + '</strong><div class="meta">' + escapeHtml(attachment.mime) + " / " + formatBytes(attachment.size) + '</div></div><button data-download="' + escapeHtml(attachment.id) + '">Download</button></figcaption></figure>').replace("<figcaption>", () => renderPortableCaption(block, "figure", options) + "<figcaption>");
      }
      return '<section class="attachment"><div><strong>' + escapeHtml(attachment.name) + '</strong><div class="meta">' + escapeHtml(attachment.mime) + " / " + formatBytes(attachment.size) + '</div></div><button data-download="' + escapeHtml(attachment.id) + '">Download</button></section>';
    }
    return "<p" + blockColorAttrs(block) + ">" + renderInlineContent(block) + "</p>";
  }

  function renderToggleBlock(block, tag, childHtml) {
    return '<details class="toggle"' + (block.open === false ? "" : " open") + '><summary' + blockColorAttrs(block) + '><' + tag + ' id="' + blockAnchor(block) + '">' + headingNumberHtml(block) + renderInlineContent(block) + "</" + tag + "></summary>" + childHtml + "</details>";
  }

  // 文字(⋮ ▸ ☰ ← 🗑 など)をアイコンにすると、文字の幅・余白・形が OS や入っているフォントで変わり、Linux ではボタンからはみ出したり(v172)位置がずれたり(v173)した。
  // そこで図形(SVG)で描く。エディタ(fmt.iconSvg)も保存HTMLも、この1か所の定義を使う(P25)。
  const iconFill = (d) => '<path fill="currentColor" stroke="none" d="' + d + '"/>';
  const iconDot = (cx, cy, r) => '<circle fill="currentColor" stroke="none" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>';
  const ICON_BOX = '<rect x="4" y="4" width="16" height="16" rx="2.5"/>';
  const TABLE_DELETE_STROKE = '<g stroke-width="1.25" stroke-linecap="square" stroke-linejoin="miter">';
  const UI_ICONS = {
    // ブロックのつまみの点の半径は 1.4(ユーザー指示「つまみの丸をわずかに小さく」。v183。以前は 1.6)。
    grip: { box: "0 0 16 24", body: [5, 11].flatMap((x) => [7, 12, 17].map((y) => iconDot(x, y, 1.4))).join("") },
    // トグルの三角は **絵の左端が枠の左端(x=0)** にしてある(リストの記号と本文の左端をそろえるときに、字形の余白の補正(v127・v173)が要らないため)。
    "caret-right": { box: "0 0 12 12", body: iconFill("M0 1L10 6L0 11Z") },
    "caret-down": { box: "0 0 12 12", body: iconFill("M0 1H12L6 11Z") },
    dot: { body: iconDot(12, 12, 4) },
    plus: { body: '<path d="M12 5v14M5 12h14"/>' },
    minus: { body: '<path d="M5 12h14"/>' },
    close: { body: '<path d="M6 6l12 12M18 6L6 18"/>' },
    check: { body: '<path d="M5 12.5l4.5 4.5L19 7"/>' },
    "arrow-up": { body: '<path d="M12 19V5M5 12l7-7 7 7"/>' },
    "arrow-down": { body: '<path d="M12 5v14M5 12l7 7 7-7"/>' },
    "arrow-left": { body: '<path d="M19 12H5M12 5l-7 7 7 7"/>' },
    "arrow-right": { body: '<path d="M5 12h14M12 5l7 7-7 7"/>' },
    download: { body: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>' },
    caption: { body: '<rect x="4" y="4" width="16" height="11" rx="2"/><path d="M6 19.5h12"/>' },
    print: { body: '<path d="M7 9V4h10v5"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6H7z"/>' },
    list: { body: '<path d="M4 6h16M4 12h16M4 18h16"/>' },
    // 左の目次を開け閉めするボタン(ユーザー指示: ハンバーガーではなく Claude Desktop と同じ「左に仕切りのある四角」。v203)。
    sidebar: { body: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>' },
    more: { body: iconDot(6, 12, 1.8) + iconDot(12, 12, 1.8) + iconDot(18, 12, 1.8) },
    trash: { body: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>' },
    // 鉛筆(保存HTMLの「Monolio で開く」。Issue #329)は Monolio のために描いたもの。
    edit: { body: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13.5 7.5l3 3"/>' },
    duplicate: { body: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>' },
    checkbox: { body: ICON_BOX },
    "checkbox-checked": { body: ICON_BOX + '<path d="M8 12.5l3 3 5-6"/>' },
    quote: { body: iconFill("M10.5 6C7 7.2 5 9.8 5 13.5V18h5.5v-5.5H8.2c.2-2 1.2-3.4 3-4.4z")
      + iconFill("M19.5 6c-3.5 1.2-5.5 3.8-5.5 7.5V18h5.5v-5.5h-2.3c.2-2 1.2-3.4 3-4.4z") },
    divider: { body: '<path d="M4 12h16"/>' },
    callout: { body: '<rect x="3" y="5" width="18" height="14" rx="2.5"/>' + iconDot(8, 12, 1.9) + '<path d="M11.5 10h6M11.5 14h4"/>' },
    emoji: { body: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/>' + iconDot(9.2, 10, 1.1) + iconDot(14.8, 10, 1.1) },
    image: { body: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M4 17l5-5 4 4 2.5-2.5L20 18"/>' + iconDot(15.5, 9.5, 1.4) },
    color: { body: '<path d="M7 17L12 4.5 17 17M8.8 12.5h6.4"/><path d="M5 20.5h14"/>' },
    // リンク(v200): Material Symbols の link(Apache License 2.0。書式ツールバーのほかのアイコンと同じ出どころ)。
    link: { box: "0 -960 960 960", body: iconFill("M450-280H280q-83 0-141.5-58.5T80-480q0-83 58.5-141.5T280-680h170v60H280q-58.33 0-99.17 40.76-40.83 40.77-40.83 99Q140-422 180.83-381q40.84 41 99.17 41h170v60ZM325-450v-60h310v60H325Zm185 170v-60h170q58.33 0 99.17-40.76 40.83-40.77 40.83-99Q820-538 779.17-579q-40.84-41-99.17-41H510v-60h170q83 0 141.5 58.5T880-480q0 83-58.5 141.5T680-280H510Z") },
    "page-break": { body: '<path d="M6 3v5h12V3M6 21v-5h12v5"/><path d="M3 12h2.5M8.5 12h3M14.5 12h3M20.5 12H21"/>' },
    table: { body: ICON_BOX + '<path d="M4 9.5h16M4 14.5h16M9.5 4v16M14.5 4v16"/>' },
    page: { body: '<path d="M6 2.5h8.2l4.3 4.3v14.7H6z"/><path d="M14 2.5v4.5h4.5"/><path d="M9 12.5h6M9 16.5h6"/>' },
    chart: { body: '<path d="M4 4v16h16"/><path d="M7.5 15l4-4 3 2.5 5-6"/>' },
    diagram: { body: '<rect x="3" y="3.5" width="8" height="6" rx="1.5"/><rect x="13" y="14.5" width="8" height="6" rx="1.5"/><path d="M7 9.5v8h6"/>' },
    shapes: { body: '<rect x="3" y="3" width="8" height="8" rx="1"/><circle cx="17" cy="7" r="4"/><path d="M12 21l4.5-8 4.5 8z"/><path d="M7 11v6h5"/>' },
    "shape-rect": { body: '<rect x="3.5" y="6" width="17" height="12"/>' },
    "shape-blur": { body: '<rect x="3.5" y="6" width="17" height="12" stroke-dasharray="2.5 2"/><circle cx="9" cy="12" r="1.3" fill="currentColor"/><circle cx="12.5" cy="10" r="1" fill="currentColor"/><circle cx="15" cy="13.5" r="1.4" fill="currentColor"/>' },
    "shape-highlighter": { body: '<path d="M14.5 4.5l5 5-8.2 8.2H7.2v-4.1z"/><path d="M3.5 20.5h9" stroke-width="3" stroke-linecap="round"/>' },
    "shape-pen": { body: '<path d="M4 20l1.2-4.3L15.8 5.1a2 2 0 0 1 2.9 0l.2.2a2 2 0 0 1 0 2.9L8.3 18.8z"/><path d="M14.2 6.7l3.1 3.1"/>' },
    "fill-color": { body: '<path d="M5 11.5l6.2-6.2 6.5 6.5-6.2 6.2z"/><path d="M8.6 7.9L6.2 5.5"/><path d="M19.3 13.6s1.6 1.9 1.6 3a1.6 1.6 0 0 1-3.2 0c0-1.1 1.6-3 1.6-3z"/>' },
    "line-color": { body: '<path d="M4.5 19.5l1-4L15.8 5.2a1.6 1.6 0 0 1 2.3 0l.7.7a1.6 1.6 0 0 1 0 2.3L8.5 18.5z"/><path d="M14 7l3 3"/>' },
    "line-weight": { body: '<path d="M4 6h16" stroke-width="1"/><path d="M4 11h16" stroke-width="2.2"/><path d="M4 17h16" stroke-width="3.6"/>' },
    "line-dash": { body: '<path d="M3.5 7h4M10 7h4M16.5 7h4"/><path d="M3.5 12h2M8 12h2M12.5 12h2M17 12h2"/><path d="M3.5 17h17"/>' },
    "callout-under": { body: '<path d="M4 18l7-8h9"/><path d="M4 18l1.2-3.6M4 18l3.6-1.2"/><path d="M12 6.5h8" stroke-width="1.4"/>' },
    "callout-side": { body: '<path d="M4 18l6-6h5"/><path d="M4 18l1.2-3.6M4 18l3.6-1.2"/><path d="M17 12h3.5" stroke-width="1.4"/>' },
    "valign-top": { body: '<path d="M4 4.5h16"/><path d="M8 9h8M8 13h8"/>' },
    "valign-middle": { body: '<path d="M8 8.5h8M8 15.5h8"/><path d="M4 12h3M17 12h3"/>' },
    "valign-bottom": { body: '<path d="M4 19.5h16"/><path d="M8 11h8M8 15h8"/>' },
    rotate: { body: '<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19.5 4.5v4h-4"/>' },
    "shape-rounded": { body: '<rect x="3.5" y="6" width="17" height="12" rx="4"/>' },
    "shape-ellipse": { body: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>' },
    "shape-diamond": { body: '<path d="M12 3.5l8.5 8.5-8.5 8.5-8.5-8.5z"/>' },
    "shape-triangle": { body: '<path d="M12 4l8.5 15h-17z"/>' },
    "shape-hexagon": { body: '<path d="M7.5 5h9l4.5 7-4.5 7h-9l-4.5-7z"/>' },
    "shape-parallelogram": { body: '<path d="M7 6h14l-4 12h-14z"/>' },
    "shape-cylinder": { body: '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-12"/>' },
    "shape-person": { body: '<circle cx="12" cy="5" r="2.5"/><path d="M12 7.5v7M6 10h12M7.5 21l4.5-6.5 4.5 6.5"/>' },
    "shape-frame": { body: '<rect x="3.5" y="4" width="17" height="16" stroke-dasharray="3 2"/><path d="M6 7.5h5"/>' },
    "shape-text": { body: '<path d="M6 6h12M12 6v12M9 18h6"/>' },
    "shape-trapezoid": { body: '<path d="M7.5 6h9l4 12h-17z"/>' },
    "shape-terminator": { body: '<rect x="3" y="7" width="18" height="10" rx="5"/>' },
    "shape-predefined": { body: '<rect x="3.5" y="6" width="17" height="12"/><path d="M7 6v12M17 6v12"/>' },
    "shape-document": { body: '<path d="M4 5h16v12c-2.7-2-5.3 2-8 0s-5.3-2-8 0z"/>' },
    "shape-documents": { body: '<path d="M8 3h12v10M6 5h12"/><path d="M4 7h12v11c-2-1.5-4 1.5-6 0s-4-1.5-6 0z"/>' },
    "shape-manual-input": { body: '<path d="M4 10l16-4v12h-16z"/>' },
    "shape-manual-op": { body: '<path d="M3 6h18l-4 12h-10z"/>' },
    "shape-off-page": { body: '<path d="M5 4h14v10l-7 6-7-6z"/>' },
    "shape-loop-start": { body: '<path d="M8 6h8l4 4v8h-16v-8z"/>' },
    "shape-loop-end": { body: '<path d="M4 6h16v8l-4 4h-8l-4-4z"/>' },
    "shape-delay": { body: '<path d="M4 6h9a6 6 0 0 1 0 12h-9z"/>' },
    "shape-display": { body: '<path d="M3 12l4-6h10a4 6 0 0 1 0 12h-10z"/>' },
    "shape-stored-data": { body: '<path d="M8 6h13a3 6 0 0 0 0 12h-13a3 6 0 0 1 0-12z"/>' },
    "shape-internal-storage": { body: '<rect x="3.5" y="6" width="17" height="12"/><path d="M7.5 6v12M3.5 9.5h17"/>' },
    "shape-merge": { body: '<path d="M3.5 5h17l-8.5 15z"/>' },
    "shape-card": { body: '<path d="M8 6h12v12h-16v-8z"/>' },
    "shape-line": { body: '<path d="M4 18L20 6"/>' },
    "shape-arrow": { body: '<path d="M4 18L19 7"/><path d="M13 6.5h6.5v6.5"/>' },
    "shape-elbow-arrow": { body: '<path d="M4 18h7V7h8.5"/><path d="M15.5 3l4 4-4 4"/>' },
    "shape-curve-arrow": { body: '<path d="M4 18C5 9 11 7 19.5 7"/><path d="M15.5 3l4 4-4 4"/>' },
    pointer: { body: '<path d="M6 3.5l12 8-5.5 1.2 3.2 6.3-2.4 1.2-3.2-6.3-4.1 3.8z"/>' },
    sqrt: { body: '<path d="M2.5 12.5h2.5l3 7 4.5-15.5h9.5"/><path d="M14.5 10l5.5 6.5M20 10l-5.5 6.5"/>' },
    // ヘッダー行とヘッダー列は対称のペアに見えるよう、同じ描き方でそろえる(以前の ⬒/◧ と同じ考え。ユーザー指示)。
    // 行・列の挿入は Material Symbols(Outlined・太さ 400)の add_row_above などの形(Issue #348。ユーザー指示「アイコンは自分で作るより、ほかのアプリの良いものを使いたい」)。
    "row-before": { box: "0 -960 960 960", body: iconFill("M180-140h600v-269H180v269Zm660 60H120v-720h150v60h-90v271h600v-271h-90v-60h150v720ZM480-469Zm0 60v-60 60Zm0 0Zm-30-251v-80h-80v-60h80v-80h60v80h80v60h-80v80h-60Z") },
    "row-after": { box: "0 -960 960 960", body: iconFill("M180-551h600v-269H180v269Zm-60 391v-720h720v720H690v-60h90v-271H180v271h90v60H120Zm360-331Zm0-60v60-60Zm0 0ZM450-80v-80h-80v-60h80v-80h60v80h80v60h-80v80h-60Z") },
    "col-before": { box: "0 -960 960 960", body: iconFill("M820-180v-600H551v600h269Zm-660 60v-150h60v90h271v-600H220v90h-60v-150h720v720H160Zm331-360Zm60 0h-60 60Zm0 0ZM160-370v-80H80v-60h80v-80h60v80h80v60h-80v80h-60Z") },
    "col-after": { box: "0 -960 960 960", body: iconFill("M140-780v600h269v-600H140ZM80-120v-720h720v150h-60v-90H469v600h271v-90h60v150H80Zm389-360Zm-60 0h60-60Zm0 0Zm331 110v-80h-80v-60h80v-80h60v80h80v60h-80v80h-60Z") },
    // 行・列の削除は Material に無いので、Fluent の table_delete_row の考え(消す行の上下に残る行と ×)を、Material の挿入とそろう線(太さ 1.25・角張った端)で描いた(Issue #348)。
    // 上下の形に区切りの線を入れない(ユーザー指示「余計な縦線があるせいで行に見えない。四角の下半分のような形がよい」)。× のまわりのすき間は Material の ＋ と同じ約 2(ユーザー指示「詰まりすぎで遠目に分からない。Material のすき間に合わせてほしい」)。
    "row-delete": { box: "0 0 20 20", body: TABLE_DELETE_STROKE + '<path d="M3.125 3.125V5.4h13.75V3.125"/><path d="M3.125 16.875V14.6h13.75v2.275"/><path d="M3.125 10H5.35M14.65 10h2.225M8.5 8.5l3 3M11.5 8.5l-3 3"/></g>' },
    "col-delete": { box: "0 0 20 20", body: TABLE_DELETE_STROKE + '<path d="M3.125 3.125H5.4v13.75H3.125"/><path d="M16.875 3.125H14.6v13.75h2.275"/><path d="M10 3.125V5.35M10 14.65v2.225M8.5 8.5l3 3M11.5 8.5l-3 3"/></g>' },
    "cells-merge": { body: ICON_BOX + '<path d="M4 9h16M4 15h16"/>' },
    "cells-split": { body: ICON_BOX + '<path d="M9 4v16M15 4v16"/>' },
    "header-row": { body: ICON_BOX + iconFill("M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5V10H4z") },
    "align-left": { body: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>' },
    "align-center": { body: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>' },
    "align-right": { body: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>' },
    sort: { body: '<path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5"/>' },
    expand: { body: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>' },
    collapse: { body: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>' },
    // 数の見せ方: 表の道具は図形だけで、文字は使わない(v175 のユーザー指示と同じ流儀)。
    "number-format": { body: '<path d="M3.5 9.5l2.5-2v9"/><path d="M9 9.3a2.2 2.2 0 0 1 4.2.6c0 2.1-4.2 4-4.2 6.6h4.4"/><path d="M15.5 7.5h4.2l-2.5 3.3a2.8 2.8 0 1 1-2.1 4.8"/>' },
    filter: { body: '<path d="M4 5h16l-6 7.5V18l-4 2v-7.5z"/>' },
    group: { body: '<path d="M3.5 4.5l2 2.5 2-2.5z"/><path d="M10 5.5h10.5M7 9.5h13.5M7 12.5h13.5"/><path d="M3.5 15.5l2 2.5 2-2.5z"/><path d="M10 16.5h10.5M7 20.5h13.5"/>' },
    calendar: { body: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>' },
    "header-col": { body: ICON_BOX + iconFill("M6.5 4A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H10V4z") },
    lock: { body: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>' },
    "lock-open": { body: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/>' },
    comment: { body: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>' },
    // 書式ツールバー(v175)。自作の文字(B・I・S・Tx)は分かりにくかったので(ユーザー指示)、Google の
    // Material Symbols(Outlined, weight 400。Apache License 2.0、https://fonts.google.com/icons)の形をそのまま使う。
    // 枠は Material の 960 単位。文字色(A)と背景色(マーカー)は今の絵のまま(ユーザー確認)。
    "format-bold": { box: "0 -960 960 960", body: iconFill("M275-200v-560h228q66 0 114.5 42T666-612q0 38-21 70t-56 49v6q43 14 69.5 50t26.5 81q0 68-52.5 112T510-200H275Zm86-76h144q38 0 66-25t28-63q0-37-28-62t-66-25H361v175Zm0-247h136q35 0 60.5-23t25.5-58q0-35-25.5-58.5T497-686H361v163Z") },
    "format-italic": { box: "0 -960 960 960", body: iconFill("M224-199v-80h134l139-409H338v-80h380v80H584L445-279h159v80H224Z") },
    // 下線(Issue #172): Material Symbols の format_underlined(Apache License 2.0。ほかの書式のアイコンと同じ出どころ)。
    "format-underlined": { box: "0 -960 960 960", body: iconFill("M200-120v-80h560v80H200Zm280-160q-101 0-157-63t-56-167v-330h103v336q0 56 28 91t82 35q54 0 82-35t28-91v-336h103v330q0 104-56 167t-157 63Z") },
    "format-strikethrough": { box: "0 -960 960 960", body: iconFill("M504-160q-78 0-142-41.5T269-313l69-29q20 48 65 77t101 29q52 0 83-27t31-73q0-23-9.5-48.5T582-430h84q14 23 21 46t7 48q0 78-53 127t-137 49ZM80-490v-60h800v60H80Zm394-316q66 0 117 31t75 86l-69 31q-14-34-46.5-53T474-730q-49 0-79 24t-30 66q0 8 1 15t3 15h-74q-2-8-3-16t-1-16q0-73 51-118.5T474-806Z") },
    "format-clear": { box: "0 -960 960 960", body: iconFill("m507-524-77-76 24-56h-79L271-760h529v100H565l-58 136ZM806-56 457-406l-88 206H260l120-282L56-806l42-42L848-98l-42 42Z") },
    // 添付は Material Symbols の attach_file を 45° 傾けた形(Issue #383。ユーザー決定 2026-12-13「縦より 📎 と同じ斜めの向き」)。
    attach: { box: "0 -960 960 960", body: '<g transform="rotate(45 480 -480)">' + iconFill("M720-330q0 104-73 177T470-80q-104 0-177-73t-73-177v-370q0-75 52.5-127.5T400-880q75 0 127.5 52.5T580-700v350q0 46-32 78t-78 32q-46 0-78-32t-32-78v-370h80v370q0 13 8.5 21.5T470-320q13 0 21.5-8.5T500-350v-350q-1-42-29.5-71T400-800q-42 0-71 29t-29 71v370q-1 71 49 120.5T470-160q70 0 119-49.5T640-330v-390h80v390Z") + "</g>" },
  };

  function iconSvg(name, className = "ui-icon") {
    const icon = UI_ICONS[name];
    if (!icon) throw new Error("Unknown icon: " + name);
    return '<svg class="' + className + '" data-icon="' + name + '" viewBox="' + (icon.box || "0 0 24 24")
      + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
      + ' aria-hidden="true" focusable="false">' + icon.body + "</svg>";
  }

  // ---- 拡大表示の右上の道具(Issue #268) ----
  // エディタ(app.js)と保存HTMLのランタイム(ソースを埋め込む)の両方が使うので、この関数の中で完結させる。
  function moveZoomFocus(container, backward) {
    const buttons = [...container.querySelectorAll("button")].filter((button) => button.offsetParent !== null);
    if (!buttons.length) return;
    const at = buttons.indexOf(document.activeElement);
    buttons[at < 0 ? (backward ? buttons.length - 1 : 0) : (at + (backward ? -1 : 1) + buttons.length) % buttons.length].focus();
  }

  // エディタと保存HTMLのランタイムの両方がこの HTML を使い、見た目は DocumentStyle の SHARED_CSS.zoomBar の1か所。以前は2つの作りがあり、閉じるボタンの位置・
  // アイコンか文字か・字の大きさが違っていた(見た目はエディタの形にそろえた。ユーザー指示 2026-10-27)。
  function zoomToolbarHtml(idPrefix = "") {
    const id = (part) => (idPrefix ? ' id="' + idPrefix + "-" + part + '"' : "");
    const tool = (name, part, title, label, inner, extra = "") => '<button class="doc-zoom-tool' + extra + '"' + id(part) + ' type="button" data-zoom="' + name
      + '" title="' + title + '"' + (label ? ' aria-label="' + label + '"' : "") + ">" + inner + "</button>";
    return '<div class="doc-zoom-bar"' + id("bar") + ">"
      + tool("out", "zoom-out", "Zoom out (-)", "Zoom out", iconSvg("minus"))
      + '<span class="doc-zoom-level"' + id("level") + ' aria-live="polite">100%</span>'
      + tool("in", "zoom-in", "Zoom in (+)", "Zoom in", iconSvg("plus"))
      + tool("fit", "fit", "Fit to screen (0)", "", "Fit", " doc-zoom-text")
      + tool("actual", "actual", "Actual size (1)", "", "100%", " doc-zoom-text")
      + "</div>"
      + zoomCloseHtml(id("close"));
  }

  function zoomCloseHtml(idAttr = "") {
    return '<button class="doc-zoom-close"' + idAttr + ' type="button" data-zoom="close" title="Close (Esc)" aria-label="Close">' + iconSvg("close") + "</button>";
  }

  // ---- PDF を大きく開いた画面(Issue #268) ----
  // エディタと保存HTMLのランタイムの両方がこの HTML を使い、見た目は DocumentStyle の SHARED_CSS.pdfView の1か所。以前は2つの作りがあり、閉じるボタン(図形か文字の×か)・
  // 題名の置き方・枠の大きさの決め方が違っていた(見た目はエディタの形にそろえた。ユーザー合意 2026-10-27)。
  function pdfViewHtml(id = "") {
    return '<div class="doc-pdf-view"' + (id ? ' id="' + id + '"' : "") + ' role="dialog" aria-modal="true" aria-label="PDF" tabindex="-1" hidden>'
      + '<div class="doc-pdf-title"></div>' + zoomCloseHtml() + '<iframe class="doc-pdf-frame" title=""></iframe></div>';
  }

  // エディタ(app.js)と保存HTMLのランタイム(ソースを埋め込む)の両方が使うので、この関数の中で完結させる。
  // 閉じるボタンに選んだ印を出さないため、開いた直後は画面そのものを選ぶ(拡大表示と同じ)。
  function attachPdfView(overlay, options) {
    const opts = options || {};
    const title = overlay.querySelector(".doc-pdf-title");
    const frame = overlay.querySelector(".doc-pdf-frame");
    const closeButton = overlay.querySelector(".doc-zoom-close");
    let from = null;
    const isOpen = () => !overlay.hidden;
    const onKey = (event) => {
      if (!isOpen()) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if ((event.key === "Tab" || event.code === "Tab")) {
        event.preventDefault();
        event.stopPropagation();
        closeButton.focus();
      }
    };
    function open(url, name, returnFocus) {
      if (isOpen()) close(false);
      from = returnFocus || document.activeElement;
      title.textContent = name;
      frame.title = name;
      frame.src = url + (opts.hash || "");
      overlay.setAttribute("aria-label", "PDF: " + name);
      overlay.hidden = false;
      addEventListener("keydown", onKey, true);
      opts.onOpen?.();
      overlay.focus({ preventScroll: true });
      setTimeout(takeFocusBack, 0);
    }
    function close(restoreFocus = true) {
      if (!isOpen()) return;
      overlay.hidden = true;
      frame.removeAttribute("src");
      title.textContent = "";
      removeEventListener("keydown", onKey, true);
      opts.onClose?.();
      const back = from;
      from = null;
      if (restoreFocus && back?.isConnected) back.focus();
    }
    closeButton.addEventListener("click", () => close());
    overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
    // Chrome の PDF ビューアは iframe の中の別の部品で、そこにフォーカスがあるとキーが親の文書へ届かず、Esc で閉じられない(2026-10-28 ユーザー報告)。
    // PDF の読み込みでビューアがフォーカスを取った分は load のあとに画面そのものへ戻し、利用者が PDF の中を押した分は、
    // マウスが PDF の外(iframe の外の overlay の上)へ動いたときに戻す(PDF の中で矢印キーなどを使っている間は奪わない)。
    const takeFocusBack = () => { if (isOpen() && document.activeElement === frame) overlay.focus({ preventScroll: true }); };
    frame.addEventListener("load", takeFocusBack);
    overlay.addEventListener("pointermove", takeFocusBack);
    return { open, close, isOpen };
  }

  // CSS の mask に使う data URI(保存HTMLのトグルの三角は ::before で描くため)。色は background で付ける。塗りは黒にする(mask では黒=見える)。
  function iconMaskUrl(name, color = "#000") {
    const icon = UI_ICONS[name];
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (icon.box || "0 0 24 24")
      + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
      + icon.body.replaceAll('fill="currentColor"', 'fill="' + color + '"') + "</svg>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replaceAll("'", "%27") + '")';
  }

  // 色は currentColor(CSS の --page-link-icon / .page-link-icon の color)で決める。
  const PAGE_LINK_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M6 2.5h8.2l4.3 4.3v14.7H6z" fill="#fff"/><path d="M14 2.5v4.5h4.5"/><path d="M9 12.5h6M9 16.5h6"/></svg>';

  // 行き先がゴミ箱にあれば、そう見せる(Issue #187。ふつうは削除でリンクごと外すが、Undo・貼り付けなどで残ることがある)。
  function missingPageLinkText(doc, pageId) {
    const trashed = trashOf(doc).map((entry) => entry?.page).find((page) => page && page.id === pageId);
    return trashed ? "「" + pageTitleOf(trashed) + "」(ゴミ箱にあります)" : "(ページが見つかりません)";
  }

  // 保存HTMLの中のそのページ(<section id="page-…">)へのリンクにする。スクリプトが動かなければ、縦に並んだそのページへ飛ぶ。
  function renderPageLinkBlock(block, doc) {
    const pages = pagesOf(doc);
    const target = pages.find((page) => page.id === block.pageId);
    const title = escapeHtml(target ? pageTitleOf(target) : missingPageLinkText(doc, block.pageId));
    const emoji = pageIconOf(target);
    const iconHtml = emoji
      ? '<span class="page-link-icon is-emoji" aria-hidden="true">' + escapeHtml(emoji) + "</span>"
      : '<span class="page-link-icon" aria-hidden="true">' + PAGE_LINK_ICON_SVG + "</span>";
    // 1ページの文書の出力は従来と同一に保つ(目立たせる見た目の CSS は2ページ以上のときだけ載るため。
    // 1ページで出るのは、行き先の無いリンクか自分自身へのリンクだけ)。
    if (!target || pages.length < 2) {
      const icon = iconHtml + " ";
      if (!target) return '<p class="page-link is-missing">' + icon + title + "</p>";
      return '<p class="page-link"><a href="#' + pageAnchor(target) + '">' + icon + title + "</a></p>";
    }
    return '<p class="page-link"><a href="#' + pageAnchor(target) + '">' + iconHtml + '<span class="page-link-title">' + title + "</span></a></p>";
  }

  function pageAnchor(page) {
    return pageLinkHref(page.id).slice(1);
  }

  // ---- ページ目次の導出(エディタと保存HTMLが同じコードを使う。P25) ----
  // ツリーは**ページブロック(リンク)から毎回導く**。ページに親子関係のデータは持たせない
  // (持たせると、リンクと親子の2つの真実がずれる)。規則:
  //  ・**ルートは先頭ページだけ**(v140。ユーザーが承認した図「ホームの下に階層、どの親にも繋がって
  //    いないページは『未分類』に集まる」のとおり)。先頭ページは削除できず必ずあるので、入口は常に1つ
  //  ・**未分類 = 先頭ページから辿れないページすべて**(リンクの無いページ・外から切れた循環・
  //    リンク元のページを削除された子)。未分類の中は、**未分類の中で入次数0のページを頭**にして
  //    その下に子を辿る。どこからも入れない循環だけが残るので、それは文書順に頭にする
  //  ・親が複数あるページは両方の親の下に出す
  //  ・一度展開したページは、2回目以降は葉として置く(再展開しない)。これで循環も止まる
  // 結果として**どんなリンク構造でも、すべてのページが目次に1回以上現れる**(テストで固定)。
  function derivePageTree(pages) {
    const childrenOf = pageChildrenMap(pages);
    const inDegree = new Map(pages.map((page) => [page.id, 0]));
    childrenOf.forEach((children) => children.forEach((child) => inDegree.set(child, inDegree.get(child) + 1)));
    const expanded = new Set();
    const build = (pageId) => buildPageTreeNode(childrenOf, expanded, pageId);
    const firstPageId = pages[0]?.id;
    const roots = firstPageId ? [build(firstPageId)] : [];
    const heads = pages.filter((page) => !expanded.has(page.id) && inDegree.get(page.id) === 0);
    const unclassified = heads.map((page) => build(page.id));
    pages.forEach((page) => {
      if (!expanded.has(page.id)) unclassified.push(build(page.id));
    });
    return { roots, unclassified };
  }

  function pageAncestors(pages, pageId) {
    const { roots, unclassified } = derivePageTree(pages);
    const path = [];
    const walk = (node) => {
      if (node.repeated) return false;
      if (node.pageId === pageId) return true;
      path.push(node.pageId);
      if (node.children.some(walk)) return true;
      path.pop();
      return false;
    };
    for (const root of [...roots, ...unclassified]) {
      if (walk(root)) return path.slice();
      path.length = 0;
    }
    return [];
  }

  // 目次の導出と、検索の「このページと子ページ」が同じ訪問済みの仕組みを使う(P25。別実装にしない)。
  function buildPageTreeNode(childrenOf, expanded, pageId) {
    if (expanded.has(pageId)) return { pageId, children: [], repeated: true };
    expanded.add(pageId);
    return {
      pageId,
      children: (childrenOf.get(pageId) || []).map((child) => buildPageTreeNode(childrenOf, expanded, child)),
      repeated: false,
    };
  }

  function flattenPageTree(nodes, out = []) {
    nodes.forEach((node) => {
      if (node.repeated) return;
      out.push(node.pageId);
      flattenPageTree(node.children, out);
    });
    return out;
  }

  function pageSubtreeIds(pages, pageId) {
    const childrenOf = pageChildrenMap(pages);
    if (!childrenOf.has(pageId)) return [];
    return flattenPageTree([buildPageTreeNode(childrenOf, new Set(), pageId)]);
  }

  function pagesInTreeOrder(pages) {
    const { roots, unclassified } = derivePageTree(pages);
    return flattenPageTree([...roots, ...unclassified]);
  }

  function pageChildrenMap(pages) {
    const known = new Set(pages.map((page) => page.id));
    return new Map(pages.map((page) => [
      page.id,
      [...new Set(blocksInOrder(page.blocks).filter((block) => block.type === "page" && known.has(block.pageId)).map((block) => block.pageId))],
    ]));
  }

  function pagesReachableFromFirst(pages, childrenOf, skipPageId = null) {
    const reached = new Set();
    const firstPageId = pages[0]?.id;
    const pending = firstPageId && firstPageId !== skipPageId ? [firstPageId] : [];
    while (pending.length) {
      const pageId = pending.pop();
      if (reached.has(pageId)) continue;
      reached.add(pageId);
      childrenOf.get(pageId).forEach((child) => {
        if (child !== skipPageId && !reached.has(child)) pending.push(child);
      });
    }
    return reached;
  }

  // ---- ページの移動の履歴(エディタと保存HTMLのランタイムが**同じ関数**を使う。P25) ----
  // **無くなったページの項目は取り除かず、辿るときに飛ばす**(取り除くと、Undo でページが戻っても履歴は戻らない)。
  // **保存HTMLにはこの関数のソースをそのまま埋め込む**ので、外側の変数・関数を参照しないこと。
  function createPageHistory(isReachable) {
    let entries = [];
    let index = -1;
    return {
      visit(from, to) {
        entries = entries.slice(0, index + 1);
        if (entries[entries.length - 1] !== from) entries.push(from);
        entries.push(to);
        index = entries.length - 1;
      },
      reachable(step) {
        for (let i = index + step; i >= 0 && i < entries.length; i += step) {
          if (isReachable(entries[i])) return i;
        }
        return -1;
      },
      moveTo(i) {
        index = i;
        return entries[i];
      },
      align(pageId) {
        if (entries[index] === pageId) return;
        for (let i = index + 1; i < entries.length; i += 1) {
          if (entries[i] === pageId) { index = i; return; }
        }
        for (let i = index - 1; i >= 0; i -= 1) {
          if (entries[i] === pageId) { index = i; return; }
        }
      },
      // 「戻る」と同じ扱いにする。列は切り詰めないので、無くなったページは進む側に残る。
      stepBackFrom(removedId, exists) {
        const start = entries[index] === removedId ? index - 1 : index;
        for (let i = start; i >= 0; i -= 1) {
          if (exists(entries[i])) { index = i; return entries[i]; }
        }
        return null;
      },
      reset() {
        entries = [];
        index = -1;
      },
    };
  }

  function pageTreeBodyHtml(pages) {
    const { roots, unclassified } = derivePageTree(pages);
    const byId = new Map(pages.map((page) => [page.id, page]));
    const list = (nodes, extraClass = "") => '<ul class="doc-page-tree-list' + extraClass + '">' + nodes.map((node) => {
      const page = byId.get(node.pageId);
      const repeated = node.repeated ? ' is-repeated" title="ほかの場所にも出ているページ(ここでは中を開かない)' : "";
      const icon = pageIconOf(page);
      return '<li><a class="doc-page-tree-item' + repeated + '" href="#' + pageAnchor(page) + '" data-page-id="'
        + escapeHtml(page.id) + '">' + (icon ? '<span class="doc-page-tree-icon" aria-hidden="true">' + escapeHtml(icon) + "</span>" : "")
        + escapeHtml(pageTitleOf(page)) + "</a>"
        + (node.children.length ? list(node.children) : "") + "</li>";
    }).join("") + "</ul>";
    return '<div class="doc-page-tree-heading">ページ</div>'
      + list(roots)
      + (unclassified.length ? '<div class="doc-page-tree-section">未分類</div>' + list(unclassified, " is-unclassified") : "");
  }

  // 書き出す時点で導出して静的な HTML にする(保存HTMLは文書が変わらないので、ツリーを導くコードを持ち込まなくてよい)。
  function renderPortablePageTree(pages) {
    return '<aside class="doc-page-tree" id="doc-page-tree" aria-label="ページ目次">' + pageTreeBodyHtml(pages) + "</aside>";
  }

  function pageNavButtonsHtml(prefix = "") {
    return '<button type="button" class="doc-page-nav" id="' + prefix + 'page-tree-toggle" aria-label="ページ目次を開閉" aria-controls="' + prefix + 'page-tree" aria-expanded="true" title="ページ目次">' + iconSvg("sidebar") + "</button>"
      + '<button type="button" class="doc-page-nav" id="' + prefix + 'page-back" aria-label="前のページへ戻る" title="戻る" disabled>' + iconSvg("arrow-left") + "</button>"
      + '<button type="button" class="doc-page-nav" id="' + prefix + 'page-forward" aria-label="次のページへ進む" title="進む" disabled>' + iconSvg("arrow-right") + "</button>";
  }
  function pagePathNavHtml(id) {
    return '<nav class="doc-page-path" id="' + id + '" aria-label="ページの場所"></nav>';
  }
  const PORTABLE_PAGE_BAR = '<div class="doc-page-bar" id="doc-page-bar">' + pageNavButtonsHtml("doc-") + pagePathNavHtml("doc-page-path") + "</div>";

  function renderPortablePagePath(pages, page) {
    const ancestors = pageAncestors(pages, page.id).map((id) => pages.find((item) => item.id === id)).filter(Boolean);
    const sep = '<span class="doc-page-path-sep" aria-hidden="true">›</span>';
    const link = (target, text, title) => '<a class="doc-page-path-item" href="#' + pageAnchor(target) + '" data-page-id="' + escapeHtml(target.id) + '" title="' + escapeHtml(title) + '">' + escapeHtml(text) + "</a>";
    let html = "";
    if (ancestors.length > 1) {
      const hidden = ancestors.slice(0, -1);
      html += link(hidden[hidden.length - 1], "…", hidden.map((item) => pageTitleOf(item)).join(" › ")) + sep;
    }
    if (ancestors.length) {
      const parent = ancestors[ancestors.length - 1];
      html += link(parent, pageTitleOf(parent), pageTitleOf(parent)) + sep;
    }
    const title = escapeHtml(pageTitleOf(page));
    return html + '<span class="doc-page-path-current" aria-current="page" title="' + title + '">' + title + "</span>";
  }

  // 関数のソースを保存HTMLへ埋め込む形に整える: 行頭の行コメントを落とし(サイズ)、改行を LF にそろえる
  // (作業コピーが CRLF のことがあり、そのままだと保存HTMLの中に CR が混ざる)。
  function embeddedSource(fn) {
    return fn.toString().replace(/\r\n/g, "\n").replace(/^[ \t]*\/\/[^\n]*\n/gm, "");
  }

  // URL(location.hash / History API)は書き換えない: ブラウザ自身の戻る操作とぶつけないため(エディタの v136 の判断と同じ)。
  function portablePagesRuntime() {
    return `(() => {
  const NARROW_LAYOUT_QUERY = ${JSON.stringify(NARROW_LAYOUT_QUERY)};
  const createPageHistory = ${embeddedSource(createPageHistory)};
  const clampPageTreeWidth = ${embeddedSource(clampPageTreeWidth)};
  const markCurrentPageTreeItems = ${embeddedSource(markCurrentPageTreeItems)};
  const syncPageTreeToggle = ${embeddedSource(syncPageTreeToggle)};
  const togglePageTreePanel = ${embeddedSource(togglePageTreePanel)};
  const closePageTreeOverlay = ${embeddedSource(closePageTreeOverlay)};
  const syncPageNavButtons = ${embeddedSource(syncPageNavButtons)};
  const attachPaneResizer = ${embeddedSource(attachPaneResizer)};
  const attachPageTreeResizer = ${embeddedSource(attachPageTreeResizer)};
  const showCutPageTreeTitles = ${embeddedSource(showCutPageTreeTitles)};
  const pages = [...document.querySelectorAll("section.doc-page")];
  const byId = new Map(pages.map((page) => [page.id, page]));
  const tree = document.querySelector("#doc-page-tree");
  const toggle = document.querySelector("#doc-page-tree-toggle");
  const backButton = document.querySelector("#doc-page-back");
  const forwardButton = document.querySelector("#doc-page-forward");
  const pagePath = document.querySelector("#doc-page-path");
  const positions = new Map();
  let current = null;
  const history = createPageHistory((id) => id !== current && byId.has(id));
  function show(id, restore) {
    if (current) positions.set(current, scrollY);
    current = id;
    pages.forEach((page) => page.classList.toggle("is-current", page.id === id));
    markCurrentPageTreeItems(tree, (item) => item.getAttribute("href") === "#" + id);
    const source = byId.get(id).querySelector(":scope > template.doc-page-path-src");
    if (pagePath) pagePath.replaceChildren(...(source ? [source.content.cloneNode(true)] : []));
    scrollTo(0, restore ? positions.get(id) || 0 : 0);
    closePageTreeOverlay(tree, toggle);
    syncPageNavButtons(backButton, forwardButton, history);
  }
  // #… の読み取り。壊れた %(例 #%)で decodeURIComponent が投げると、ページの切り替えが動かず全ページが縦に並んだ(v244)。
  function decodeHash(value) { try { return decodeURIComponent(value); } catch { return value; } }
  function go(id) { if (!byId.has(id) || id === current) return; history.visit(current, id); show(id, false); }
  function step(direction) { const index = history.reachable(direction); if (index >= 0) show(history.moveTo(index), true); }
  backButton.addEventListener("click", () => step(-1));
  forwardButton.addEventListener("click", () => step(1));
  toggle.addEventListener("click", () => togglePageTreePanel(tree, toggle));
  const resizer = document.createElement("div");
  resizer.className = "doc-page-tree-resizer";
  resizer.tabIndex = 0;
  resizer.title = "ドラッグで目次の幅を変える(ダブルクリックで元の幅)";
  resizer.setAttribute("role", "separator");
  resizer.setAttribute("aria-orientation", "vertical");
  resizer.setAttribute("aria-controls", "doc-page-tree");
  resizer.setAttribute("aria-label", "ページ目次の幅");
  tree.after(resizer);
  attachPageTreeResizer(tree, resizer);
  showCutPageTreeTitles(tree);
  // 被リンクの一覧(v341)は、行を押す・ほかを押す・Esc で閉じる(details なので、スクリプトが無くても開け閉めはできる)。
  const closeBacklinks = (keep) => document.querySelectorAll("details.doc-backlinks[open]").forEach((details) => { if (details !== keep) details.open = false; });
  document.addEventListener("click", (event) => {
    closeBacklinks(event.target.closest && !event.target.closest("a") ? event.target.closest("details.doc-backlinks") : null);
    const link = event.target.closest && event.target.closest('a[href^="#"]');
    if (!link) return;
    const id = decodeHash(link.getAttribute("href").slice(1));
    if (byId.has(id)) { event.preventDefault(); go(id); return; }
    const owner = id && document.getElementById(id)?.closest("section.doc-page");
    if (owner && owner.id !== current) go(owner.id);
  });
  document.addEventListener("pointerdown", (event) => {
    if (tree.classList.contains("is-overlay-open") && !tree.contains(event.target) && !toggle.contains(event.target)) closePageTreeOverlay(tree, toggle);
  }, true);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") { closePageTreeOverlay(tree, toggle); closeBacklinks(null); } });
  const start = decodeHash(location.hash.slice(1));
  // #… がページでなく、ページの中の見出しなどを指すときは、そのページを開いてからそこへ送る(クリックと同じ。v213)。
  // ページの id しか見ておらず、2ページ目の見出しへのリンクで開くと1ページ目が出て、見出しは隠れたままだった。
  const target = start && !byId.has(start) ? document.getElementById(start) : null;
  const owner = target && target.closest("section.doc-page");
  document.documentElement.classList.add("doc-pages-ready");
  show(byId.has(start) ? start : owner ? owner.id : pages[0].id, false);
  if (owner) target.scrollIntoView();
})();`;
  }

  // 書き出しはページ単位で行い、走査する範囲を options.tocScope で渡す(全ページを見てしまうと、他のページの見出しが混ざる)。
  function renderTocBlock(doc, options = {}) {
    const scope = options.tocScope || allPageBlocks(doc);
    const headings = scope.filter((block) => /^heading[1-5]$/.test(block.type) || /^toggleHeading[1-5]$/.test(block.type));
    const title = '<div class="toc-title">Table of contents</div>';
    // 見出しが無いときの一言は、本文の文字ではなく案内なので薄い色(render-unify ③。エディタの見た目にそろえた。#268 の C)。
    if (!headings.length) return '<nav class="toc">' + title + '<p class="toc-empty">No headings</p></nav>';
    return '<nav class="toc">' + title + headings.map((block) => {
      const level = Number(String(block.type).match(/(\d)$/)?.[1] || 1);
      // a は flex なので、中身を span に包まないと文字と `コード`・$$数式$$ の間の空白が消える(v213。エディタの目次も同じ形)。
      const number = activeHeadingNumbers?.get(block.id);
      return '<a class="toc-level-' + level + '" href="#' + blockAnchor(block) + '">' + (number ? '<span class="toc-number">' + escapeHtml(number) + "</span>" : "")
        + "<span>" + renderInlineMarkdown(block.text || "Untitled heading") + "</span></a>";
    }).join("") + "</nav>";
  }

  function columnRun(blocks, start) {
    const groupId = blocks[start]?.columnGroup;
    let end = start;
    let indent = Infinity;
    while (groupId && end < blocks.length && blocks[end].columnGroup === groupId) {
      indent = Math.min(indent, blocks[end].indent || 0);
      end++;
    }
    return { end, indent: Number.isFinite(indent) ? indent : 0 };
  }

  // ---- 保存HTMLの本文を、文書の木をそのまま前から順にたどって書く(render-unify ③。② の 6 の残り) ----
  function treeWalker(nodes, parentDepth, transparent = false) {
    const stack = [{ list: Array.isArray(nodes) ? nodes : [], at: 0, parentDepth }];
    const depthIn = (frame, node) => Math.min(MAX_INDENT, frame.parentDepth + 1 + extraIndentOf(node));
    const isColumns = (node) => node.type === "columns" && Array.isArray(node.columns);
    function peek() {
      while (stack.length) {
        const frame = stack[stack.length - 1];
        if (frame.at >= frame.list.length) {
          stack.pop();
          continue;
        }
        const node = frame.list[frame.at];
        if (!node || typeof node !== "object") {
          frame.at += 1;
          continue;
        }
        const depth = depthIn(frame, node);
        if (isColumns(node)) {
          if (transparent || !node.id) {
            frame.at += 1;
            for (let k = node.columns.length - 1; k >= 0; k -= 1) stack.push({ list: Array.isArray(node.columns[k]?.blocks) ? node.columns[k].blocks : [], at: 0, parentDepth: depth - 1 });
            continue;
          }
          const runIndent = columnsRunIndent(node, depth);
          if (runIndent === null) {
            frame.at += 1;
            continue;
          }
          return { columns: node, depth, runIndent };
        }
        return { node, depth };
      }
      return null;
    }
    function next() {
      const item = peek();
      if (!item) return null;
      const frame = stack[stack.length - 1];
      frame.at += 1;
      if (item.node && Array.isArray(item.node.children) && item.node.children.length) stack.push({ list: item.node.children, at: 0, parentDepth: item.depth });
      return item;
    }
    return { peek, next };
  }
  function columnsRunIndent(node, depth) {
    let least = null;
    node.columns.forEach((column) => {
      const walker = treeWalker(column?.blocks, depth - 1, true);
      for (let item = walker.next(); item; item = walker.next()) least = least === null ? item.depth : Math.min(least, item.depth);
    });
    return least;
  }
  function columnHasBlocks(column, depth) {
    return Boolean(treeWalker(column?.blocks, depth - 1, true).peek());
  }

  function renderPortableBlockSequence(walker, doc, numberedMarkers, options = {}, startLevel = 0, columns = true) {
    function renderLevel(level, inToggle) {
      let html = "";
      for (let item = walker.peek(); item; item = walker.peek()) {
        if (item.columns) {
          if (inToggle ? item.runIndent < level : level > startLevel) break;
          walker.next();
          html += renderColumnGroup(item, level);
          continue;
        }
        const indent = item.depth;
        if (indent < level) break;
        if (indent > level) {
          html += '<div class="indent">' + renderLevel(indent, inToggle) + "</div>";
          continue;
        }
        walker.next();
        const block = item.node;
        let blockHtml;
        if (block.type === "toggle" || String(block.type).startsWith("toggleHeading")) {
          const childHtml = renderLevel(level + 1, true);
          blockHtml = renderPortableBlock(block, doc, childHtml, numberedMarkers, options);
        } else {
          blockHtml = renderPortableBlock(block, doc, "", numberedMarkers, options);
        }
        // 見出し・題名つきの表と図は自分の錨(見出し・題名の段落)があるので包まない。リンクの無い文書の出力は変わらない。
        if (options.blockLinkTargets?.has(block.id) && !activeRefTargets?.has(block.id)) {
          blockHtml = '<div class="block-target" id="' + blockAnchor(block) + '">' + blockHtml + "</div>";
        }
        html += blockHtml + "\n";
      }
      return html;
    }
    function renderColumnGroup(item, level) {
      const used = item.columns.columns.filter((column) => columnHasBlocks(column, item.depth));
      const sequenceOf = (blocks) => renderPortableBlockSequence(treeWalker(blocks, item.depth - 1, true), doc, numberedMarkers, options, level, false);
      if (used.length < 2) return used.map((column) => sequenceOf(column.blocks)).join("");
      let html = '<section class="doc-columns" style="grid-template-columns:' + columnGridTemplate(used.map((column) => columnWidthOf(column?.width))) + '">';
      used.forEach((column) => {
        html += '<div class="doc-column">' + sequenceOf(column.blocks) + "</div>";
      });
      return html + "</section>\n";
    }
    return renderLevel(startLevel, false);
  }

  // ---- 段組みの列の幅(render-unify ③ の 8) ----
  function columnWidthOf(value) {
    const width = Number(value);
    return Number.isFinite(width) && width > 0 ? width : 1;
  }
  function columnGridTemplate(widths) {
    return widths.map((width) => "minmax(0," + width + "fr)").join(" ");
  }

  function renderPortableBlocks(blocks, doc, options = {}) {
    const previous = [activeRefTargets, activeHeadingNumbers];
    activeHeadingNumbers = options.headingNumbers || headingNumbers(doc);
    activeRefTargets = options.refTargets || referenceTargets(doc, options.figureNumbers, activeHeadingNumbers);
    try {
      return renderPortableBlocksInner(blocks, doc, options);
    } finally {
      [activeRefTargets, activeHeadingNumbers] = previous;
    }
  }

  // ---- エディタの行の描いた中身(render-unify ③。docs/render-unify-design.md §7) ----
  // 見出しの番号の span は描かない(番号は本文の文字ではないので、エディタは芯の外の印 data-heading-number で出す。§2 の 6)。子(トグルの中身)も描かない(エディタは .block-children)。
  const EDITOR_UNIFIED_TYPES = new Set(["divider", "pagebreak", "page", "toc", "paragraph", "quote", "heading1", "heading2", "heading3", "heading4", "heading5",
    "callout", "bullet", "numbered", "todo", "toggle", "toggleHeading1", "toggleHeading2", "toggleHeading3", "toggleHeading4", "toggleHeading5",
    "code", "math", "chart", "mermaid", "diagram", "attachment", "table"]);
  let editorRendering = false;
  function renderEditorBlock(block, doc, context = {}) {
    const previous = [activeRefTargets, activeHeadingNumbers, editorRendering];
    activeRefTargets = context.refTargets || referenceTargets(doc);
    activeHeadingNumbers = context.headingNumbers || new Map();
    editorRendering = true;
    try {
      return renderPortableBlock(block, doc, "", context.numberedMarkers || new Map(), { ...(context.options || {}), tocScope: context.tocScope, figureNumbers: context.figureNumbers });
    } finally {
      [activeRefTargets, activeHeadingNumbers, editorRendering] = previous;
    }
  }

  function renderEditorCaption(block, kind, numbers) {
    return renderPortableCaption(block, kind, { figureNumbers: numbers });
  }

  function portableBlockHtmlOf(doc, blockId, options = {}) {
    let ordered = null;
    const page = pagesOf(doc).find((item) => {
      ordered = blocksInOrder(item.blocks || []);
      return ordered.some((block) => block?.id === blockId);
    });
    if (!page) return null;
    const previous = [activeRefTargets, activeHeadingNumbers];
    activeHeadingNumbers = headingNumbers(doc);
    activeRefTargets = referenceTargetsForPage(referenceTargets(doc, figureNumbers(doc), activeHeadingNumbers), page.id);
    try {
      return renderPortableBlock(ordered.find((block) => block.id === blockId), doc, "", numberedListMarkers(page.blocks || []), { ...options, tocScope: ordered, figureNumbers: figureNumbers(doc) });
    } finally {
      [activeRefTargets, activeHeadingNumbers] = previous;
    }
  }

  function renderPortableBlocksInner(blocks, doc, options = {}) {
    return renderPortableBlockSequence(treeWalker(portableTreeOf(blocks), -1), doc, numberedListMarkers(blocks), options);
  }

  function portableTreeOf(blocks) {
    if (!isFlatForm(blocks)) return Array.isArray(blocks) ? blocks : [];
    return treeOfFlatBlocks(blocks.filter((block) => block && typeof block === "object").map((block) => ({ ...block })));
  }

  // セル色として style 属性へ入れる値。開いた文書の manifest 由来でも入るため、
  // 色として妥当な形だけに絞る（url() などの持ち込みを防ぐ）。
  function safeCssColor(value) {
    return typeof value === "string"
      && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|[a-zA-Z]+)$/.test(value.trim());
  }

  // 行の高さ(v238)。行の数にそろえた px の並び(0 は中身に合わせる)。数でない値は 0、20px 未満は 0、2000px で頭打ち。
  // 高さを決めた行が1つも無ければ null(書かない)。style に書く値なので、必ずここを通す。
  const TABLE_MIN_ROW_HEIGHT = 20;
  function normalizeTableRowHeights(value, rowCount) {
    if (!Array.isArray(value)) return null;
    const heights = Array.from({ length: rowCount }, (_, r) => {
      const height = Math.round(Number(value[r]));
      return Number.isFinite(height) && height >= TABLE_MIN_ROW_HEIGHT ? Math.min(height, 2000) : 0;
    });
    return heights.some(Boolean) ? heights : null;
  }

  // 80px 未満・上限を超える・数でない値は「決めていない」(全部見せる)。style に書く値なので、必ず数に直してから使う。エディタと保存HTMLの両方がこの1か所を使う(以前はエディタに上限が無く、保存HTMLだけ 100000px で切っていた。v300。Issue #268 の洗い出し)。
  const TABLE_VIEW_MIN_HEIGHT = 80;
  const TABLE_VIEW_MAX_HEIGHT = 100000;
  function tableViewHeight(block) {
    const height = Number(block?.viewHeight);
    return Number.isFinite(height) && height >= TABLE_VIEW_MIN_HEIGHT && height <= TABLE_VIEW_MAX_HEIGHT ? Math.round(height) : 0;
  }

  // エディタ(app.js)と保存HTMLのランタイム(embeddedSource で埋め込む)が同じ値を使う(以前は 240・160・600・0.5 を2か所に別々に書いていた。v300。Issue #268)。
  // 埋め込むので、外の名前に頼らずこの関数の中で完結させる。
  function clampPageTreeWidth(width, viewport) {
    const DEFAULT = 240;
    const MIN = 160;
    const max = Math.max(MIN, Math.min(600, Math.round((viewport === undefined ? Infinity : viewport) * 0.5)));
    const value = width === undefined ? DEFAULT : Number(width);
    return { width: Math.round(Math.max(MIN, Math.min(max, Number.isFinite(value) ? value : DEFAULT))), min: MIN, max, defaultWidth: DEFAULT };
  }

  // ---- ページの切り替え・目次・見出しの位置の読む動きの核(render-unify ③ の 13。HANDOVER §4.57 の表の 8) ----
  // 埋め込むので、外の名前は clampPageTreeWidth・attachPaneResizer と NARROW_LAYOUT_QUERY だけを使う(ランタイムは同じ名前で先に置く)。編集・Undo・ロック・ゴミ箱に
  // 関わる所(どのページへ移ってよいか・移ったあとの描き直し・幅を覚える・見出しの行の一覧の作り方)は、呼ぶ側に残す。

  function markCurrentPageTreeItems(tree, isCurrent) {
    tree.querySelectorAll(".doc-page-tree-item").forEach((item) => {
      const on = Boolean(isCurrent(item));
      item.classList.toggle("is-current", on);
      if (on) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
  }

  function syncPageTreeToggle(tree, toggle) {
    const open = matchMedia(NARROW_LAYOUT_QUERY).matches ? tree.classList.contains("is-overlay-open") : !tree.classList.contains("is-collapsed");
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  function togglePageTreePanel(tree, toggle) {
    const narrow = matchMedia(NARROW_LAYOUT_QUERY).matches;
    tree.classList.toggle(narrow ? "is-overlay-open" : "is-collapsed");
    syncPageTreeToggle(tree, toggle);
    return narrow && tree.classList.contains("is-overlay-open");
  }
  function closePageTreeOverlay(tree, toggle) {
    const open = tree.classList.contains("is-overlay-open");
    tree.classList.remove("is-overlay-open");
    syncPageTreeToggle(tree, toggle);
    return open;
  }

  function syncPageNavButtons(back, forward, history) {
    if (back) back.disabled = history.reachable(-1) < 0;
    if (forward) forward.disabled = history.reachable(1) < 0;
  }

  // 左右の欄の幅を、境目のドラッグ・矢印キー・ダブルクリック(元の幅)で変える。目次・右の欄・グラフの設定・作図の設定のすべてがこれを使う
  // (ユーザー指示 2026-12-13「左右の欄は、よほどの理由が無い限り、ドラッグで幅を変えられるのを決まりにしてほしい」。DESIGN_PRINCIPLES P29)。
  // 右にある欄は、境目を左へ引くと広がる(side: "right")。clamp(幅, 画面の幅) は { width, min, max, defaultWidth } を返す。
  // 保存HTMLにも埋め込むので、外の名前に頼らずこの関数の中で完結させる。
  function attachPaneResizer(resizer, options) {
    const sign = options.side === "right" ? -1 : 1;
    let width = options.clamp(options.width).width;
    let drag = null;
    // 付けたその場では onChange を呼ばない(呼ぶ側の準備がまだ済んでいないことがある)。
    const apply = (notify) => {
      const shown = options.clamp(width, innerWidth);
      options.target.style.setProperty(options.cssVar, shown.width + "px");
      resizer.setAttribute("aria-valuenow", String(shown.width));
      resizer.setAttribute("aria-valuemin", String(shown.min));
      resizer.setAttribute("aria-valuemax", String(shown.max));
      if (notify !== false && options.onChange) options.onChange(shown.width);
    };
    const set = (value, commit) => {
      width = options.clamp(value, innerWidth).width;
      apply();
      if (commit && options.onCommit) options.onCommit(width);
    };
    resizer.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (resizer.setPointerCapture) resizer.setPointerCapture(event.pointerId);
      resizer.classList.add("resizing");
      if (options.resizingClass) document.documentElement.classList.add(options.resizingClass);
      drag = { id: event.pointerId, x: event.clientX, width: options.clamp(width, innerWidth).width };
    });
    resizer.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      event.preventDefault();
      set(drag.width + sign * (event.clientX - drag.x), false);
    });
    const end = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      drag = null;
      resizer.classList.remove("resizing");
      if (options.resizingClass) document.documentElement.classList.remove(options.resizingClass);
      set(width, true);
    };
    resizer.addEventListener("pointerup", end);
    resizer.addEventListener("pointercancel", end);
    resizer.addEventListener("dblclick", () => set(options.clamp().defaultWidth, true));
    resizer.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      set(width + sign * (event.key === "ArrowLeft" ? -16 : 16), true);
    });
    addEventListener("resize", apply);
    apply(false);
    return { get width() { return width; }, set };
  }

  function attachPageTreeResizer(tree, resizer, options = {}) {
    return attachPaneResizer(resizer, { ...options, side: "left", target: tree, cssVar: "--doc-page-tree-width", clamp: clampPageTreeWidth, resizingClass: "doc-page-tree-resizing" });
  }

  // 右の欄・グラフの設定・作図の設定の幅の上限と下限。上限は画面の幅の割合でも抑える(狭い画面で本文を押しつぶさない)。
  function paneWidthClamp(limits) {
    return (width, viewport) => {
      const max = Math.max(limits.min, Math.min(limits.max, Math.round((viewport === undefined ? Infinity : viewport) * limits.ratio)));
      const value = width === undefined ? limits.initial : Number(width);
      return { width: Math.round(Math.max(limits.min, Math.min(max, Number.isFinite(value) ? value : limits.initial))), min: limits.min, max, defaultWidth: limits.initial };
    };
  }

  // 切れるかは目次の幅で変わるので、乗せたときに測る。
  function showCutPageTreeTitles(tree) {
    tree.addEventListener("mouseover", (event) => {
      const item = event.target && event.target.closest ? event.target.closest(".doc-page-tree-item") : null;
      if (!item) return;
      if (!item.dataset.note) item.dataset.note = item.getAttribute("title") || " ";
      const note = item.dataset.note.trim();
      const name = item.textContent;
      item.title = item.scrollWidth > item.clientWidth + 1 ? (note ? name + "\n" + note : name) : note;
    });
  }

  function headingPathOf(candidates, limit) {
    let path = [];
    for (const item of candidates) {
      if (!(item.shown || item.box).getClientRects().length) continue;
      if (item.box.getBoundingClientRect().bottom > limit) continue;
      path = path.filter((entry) => entry.level < item.level);
      path.push(item);
    }
    return path;
  }
  function placeHeadingPath(bar, top, column, textLeft) {
    bar.style.top = top + "px";
    bar.style.left = column.left + "px";
    bar.style.width = column.width + "px";
    bar.style.paddingLeft = Math.max(16, Math.round(textLeft - column.left)) + "px";
  }
  function fillHeadingPath(bar, path, names, onPick, decorate, onFold, foldIcon) {
    const parts = [];
    path.forEach((item, index) => {
      if (index) {
        const sep = document.createElement("span");
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "›";
        parts.push(sep);
      }
      // 帯からトグル見出しを閉じる(Issue #363。ユーザー指示「帯からトグルを閉じられる機能が欲しい」)。名前を押すと今までどおり戻るだけなので、閉じるのは別のボタンにする。
      if (item.fold && onFold) {
        const fold = document.createElement("button");
        fold.type = "button";
        fold.className = "doc-heading-path-fold";
        fold.title = "このトグルを閉じる";
        fold.setAttribute("aria-label", "「" + names[index] + "」のトグルを閉じる");
        fold.innerHTML = foldIcon || "";
        fold.addEventListener("click", () => onFold(item));
        parts.push(fold);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = names[index];
      button.title = names[index];
      if (decorate) decorate(button, item);
      button.addEventListener("click", () => onPick(item));
      parts.push(button);
    });
    bar.replaceChildren(...parts);
  }

  function renderPortableTable(block, options = {}) {
    const rows = block.rows || [];
    const database = Boolean(block.database);
    // 式のセルは、保存したHTMLに再計算の仕組みが無いため、読者に見える計算結果として焼き込む(生の式を書くと読者に式が見えてしまう)。
    const cellText = (cell, rowIndex, cellIndex) => {
      const value = options.tableCellDisplay
        ? String(options.tableCellDisplay(block, rowIndex, cellIndex) ?? "")
        : String((cell && typeof cell === "object" ? cell.text : cell) ?? "");
      return cell && typeof cell === "object" && cell.numberFormat ? formatTableNumber(value, cell.numberFormat) : value;
    };
    const filtered = normalizeTableFilter(block.tableFilter, (rows[0] || []).length).length > 0;
    const shownValue = (rowIndex, cellIndex) => {
      const cell = rows[rowIndex]?.[cellIndex];
      return options.tableCellDisplay ? options.tableCellDisplay(block, rowIndex, cellIndex) : (cell && typeof cell === "object" ? cell.text : cell);
    };
    const rowFilteredOut = filtered ? tableRowFilter(block, shownValue) : () => false;
    const hiddenRows = rows.map((row, rowIndex) => rowFilteredOut(rowIndex));
    const rowHeights = normalizeTableRowHeights(block.tableRowHeights, rows.length) || [];
    const cellAttrs = options.cellAttrs || (() => "");
    const rowAttrs = options.rowAttrs || (() => "");
    const rowHtmlOf = (rowIndex, copy = false) => {
      const row = rows[rowIndex];
      const cells = row.map((cell, cellIndex) => {
        // 結合で列0が覆われる並びでも崩れないよう、tr:first-child 方式ではなくセル自身にクラスを付ける。
        const headerColumn = Boolean(block.tableHeaderColumn) && cellIndex === 0;
        const tag = headerColumn || (Boolean(block.tableHeader) && rowIndex === 0) ? "th" : "td";
        const extra = cellAttrs(rowIndex, cellIndex, copy);
        if (cell && typeof cell === "object") {
          if (cell.covered) return "";
          const span = (cell.colSpan > 1 ? ' colspan="' + cell.colSpan + '"' : "")
            + (cell.rowSpan > 1 ? ' rowspan="' + cell.rowSpan + '"' : "");
          const formula = typeof cell.text === "string"
            && (options.isTableFormula ? options.isTableFormula(cell.text) : cell.text.trim().startsWith("="));
          const cellTitle = formula && options.tableCellTitle
            ? String(options.tableCellTitle(block, rowIndex, cellIndex, cell.text) ?? cell.text)
            : cell.text;
          const classes = [];
          if (formula) classes.push("doc-formula");
          if (headerColumn) classes.push("doc-th-col");
          // ほかの色は、色として妥当な形だけを style へ通す(#rrggbb にそろえる)。
          const styleParts = [];
          const colorClasses = [["color", "text", "c-", "color"], ["background", "background", "bg-", "background-color"]].flatMap(([field, kind, prefix, property]) => {
            if (!safeCssColor(cell[field])) return [];
            const value = cell[field].trim();
            const hex = hexColorOf(value);
            const name = paletteNameOfHex(hex, kind);
            if (name) return [prefix + name];
            styleParts.push(property + ":" + (hex || value));
            return [];
          });
          const inDatabaseBody = Boolean(database) && rowIndex > 0;
          const dbType = inDatabaseBody ? dbColumnType(block, cellIndex) : null;
          const dbName = dbType === "number" ? "db-col-number" : dbType === "check" ? "db-col-check" : "";
          const allClasses = [...(classes.length ? [] : dbName ? [dbName] : []), ...classes, ...colorClasses];
          let marks = (allClasses.length ? ' class="' + allClasses.join(" ") + '"' : "")
            + (formula ? ' title="' + escapeHtml(cellTitle) + '"' : "");
          if (tableCellAlign(cell)) styleParts.push("text-align:" + tableCellAlign(cell));
          if (styleParts.length) marks += ' style="' + escapeHtml(styleParts.join(";")) + '"';
          if (inDatabaseBody) {
            return "<" + tag + span + marks + extra + ">" + dbCellHtml(dbType, cellText(cell, rowIndex, cellIndex), cell) + "</" + tag + ">";
          }
          return "<" + tag + span + marks + extra + ">" + dbCellHtml(null, cellText(cell, rowIndex, cellIndex), cell) + "</" + tag + ">";
        }
        return "<" + tag + (headerColumn ? ' class="doc-th-col"' : "") + extra + ">" + escapeHtml(cellText(cell, rowIndex, cellIndex)) + "</" + tag + ">";
      }).join("");
      return "<tr" + (hiddenRows[rowIndex] ? " hidden" : "") + (rowHeights[rowIndex] ? ' style="height:' + rowHeights[rowIndex] + 'px"' : "") + rowAttrs(rowIndex, copy) + ">" + cells + "</tr>";
    };
    const rowHtml = rows.map((row, rowIndex) => rowHtmlOf(rowIndex));
    // 畳む・開くは頭の行のチェック(CSS の :has だけで動く。スクリプトは使わない)。
    const groupPlan = tableGroupPlan(block, shownValue, (rowIndex) => hiddenRows[rowIndex]);
    // ヘッダー行は <thead> に入れる(印刷で表がページをまたぐと、次のページの先頭にも見出しの行が出る。v182)。
    let body;
    if (groupPlan) {
      const first = tableDataFirstRow(block);
      const width = (rows[0] || []).length;
      const head = rowHtml.slice(0, first).join("");
      const placed = new Set();
      const groupAttrs = options.groupAttrs || (() => "");
      const groupsHtml = groupPlan.groups.map((group) => '<tbody class="doc-group">'
        + '<tr class="doc-group-head"' + groupAttrs(group) + '><td colspan="' + width + '"><label class="doc-group-toggle"><input type="checkbox" aria-label="畳む"' + (group.collapsed ? " checked" : "") + '>'
        + '<span class="doc-group-arrow" aria-hidden="true"></span><span class="doc-group-name">' + tableGroupLabelHtml(groupPlan.type, group.key) + '</span><span class="doc-group-count">' + group.rows.length + "</span></label></td></tr>"
        + group.rows.map((rowIndex) => {
          const copy = placed.has(rowIndex);
          placed.add(rowIndex);
          return copy ? rowHtmlOf(rowIndex, true) : rowHtml[rowIndex];
        }).join("") + "</tbody>").join("");
      const hiddenHtml = rowHtml.filter((html, rowIndex) => rowIndex >= first && hiddenRows[rowIndex]).join("");
      body = (block.tableHeader && head ? "<thead>" + head + "</thead>" : head ? "<tbody>" + head + "</tbody>" : "") + groupsHtml + (hiddenHtml ? "<tbody>" + hiddenHtml + "</tbody>" : "");
    } else {
      body = block.tableHeader && rowHtml.length > 1
        ? "<thead>" + rowHtml[0] + "</thead><tbody>" + rowHtml.slice(1).join("") + "</tbody>"
        : rowHtml.join("");
    }
    // 値はモデル由来でも数値に強制してから style へ通す。
    let colgroup = "";
    let sized = "";
    let sizedStyle = "";
    if (Array.isArray(block.tableColumnWidths) && block.tableColumnWidths.length === (rows[0] || []).length) {
      const pixels = block.tableColumnWidths.map((width) => Math.max(48, Number(width) || 48));
      // 印刷では列の幅を割合で決め直して紙の幅に収める(v231)。そのための割合を --doc-col-pct に書いておく。
      const total = pixels.reduce((sum, width) => sum + width, 0);
      colgroup = "<colgroup>" + pixels.map((width) => '<col style="width:' + width + "px;--doc-col-pct:" + (Math.round(width / total * 100000) / 1000) + '%">').join("") + "</colgroup>";
      sized = " doc-table-sized";
      // 幅は合計の明示 px(width:auto は親幅で頭打ちになり、列が圧縮される)。
      sizedStyle = ' style="width:' + pixels.reduce((total, width) => total + width, 0) + 'px"';
    }
    const tableHtml = '<table class="doc-table' + (block.tableHeader ? " doc-table-header" : "") + (database ? " doc-db" : "") + (groupPlan ? " doc-grouped" : "") + sized + '"' + sizedStyle + ">" + colgroup + body + "</table>";
    // 列幅のある表は、本文の欄より広くなることがあるので、横にスクロールする箱で包む(v231。列幅の無い表は欄の幅に収まるので包まない)。
    const viewHeight = options.ignoreViewHeight ? 0 : tableViewHeight(block);
    const wrapped = sized || viewHeight
      ? '<div class="doc-table-scroll' + (viewHeight ? ' doc-table-view" style="max-height:' + viewHeight + 'px"' : '"') + ">" + tableHtml + "</div>"
      : tableHtml;
    // 隠した行があると分かるように、絞り込み中の表の下に一言を足す。
    if (!filtered) return wrapped;
    const total = rows.length - tableDataFirstRow(block);
    const shown = hiddenRows.slice(tableDataFirstRow(block)).filter((hidden) => !hidden).length;
    return wrapped + '<p class="doc-table-filter-note">' + escapeHtml(tableFilterNote(total, shown)) + "</p>";
  }

  // グラフの SVG を、アプリ自身の renderChartSvg が出力する語彙だけに絞って
  // 組み立て直す。chartSvg は開いた文書の manifest 経由で任意の文字列が入り得る
  // （閉じたトグルの中のグラフは描き直されないまま保存へ流れる）ため、
  // ここで無害化しないと保存型 XSS の経路になる。
  const CHART_SVG_TAGS = new Set(["svg", "line", "rect", "circle", "polyline", "text", "path"]);
  const CHART_SVG_ATTRIBUTES = new Set([
    "class", "viewBox", "role", "aria-label", "x", "y", "x1", "y1", "x2", "y2",
    "cx", "cy", "r", "width", "height", "fill", "stroke", "points", "text-anchor", "transform", "d",
    // 近似直線の破線(v177)。値は数と空白だけ(描画が作る形)。保存HTMLの CSS を変えずに線の見た目を持たせるため属性で書く。
    "stroke-width", "stroke-dasharray",
  ]);
  // 属性の値も検査するもの(v168)。path の d(円グラフの扇形)は、描画(renderChartSvg)が作る書き方だけを字句の単位で許す:
  // コマンド M・L・A・Z と、符号つきの固定小数(指数表記は無い。描画は小数2桁に丸める)を、空白・カンマで区切った並び。
  // 名前だけの検査では d の中身が素通りするため。合わない path は丸ごと落とす。
  const CHART_PATH_DATA = /^(?:[MLAZ]|-?\d+(?:\.\d+)?)(?:[ ,]+(?:[MLAZ]|-?\d+(?:\.\d+)?))*$/;
  function sanitizeChartSvg(svg) {
    const text = typeof svg === "string" ? svg : "";
    if (!text.trim()) return "";
    const parsed = new DOMParser().parseFromString(text, "image/svg+xml");
    const root = parsed.documentElement;
    if (!root || root.nodeName.toLowerCase() !== "svg") return "";
    // 許した要素と属性だけで文字列を作り直す。入力の断片は一切そのまま使わない。
    const serialize = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.nodeValue || "");
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const tag = node.nodeName.toLowerCase();
      if (!CHART_SVG_TAGS.has(tag)) return "";
      if (tag === "path" && !CHART_PATH_DATA.test(node.getAttribute("d") || "")) return "";
      // d は path にだけ許す(値の検査も path でだけ行うので、ほかの要素の d は素通りさせない。v169。TL)。
      // url(…) を含む値は捨てる(v227)。描画が作る塗り・線は色だけで、url(…) を通すと保存HTMLを開いたときに外へ読みに行けた。
      const attributes = [...node.attributes]
        .filter((attr) => CHART_SVG_ATTRIBUTES.has(attr.name) && (attr.name !== "d" || tag === "path") && !/url\s*\(/i.test(attr.value))
        .map((attr) => " " + attr.name + '="' + escapeHtml(attr.value) + '"')
        .join("");
      const children = [...node.childNodes].map(serialize).join("");
      return "<" + tag + attributes + ">" + children + "</" + tag + ">";
    };
    return serialize(root);
  }

  // グラフは編集時に描いた SVG を載せる。書き出したHTMLでは値が変わらない
  // ため、描き直しの仕組みまで持たせる必要がない。載せる前に必ず無害化する。
  function renderPortableChart(block, options = {}) {
    const svg = sanitizeChartSvg(block.chartSvg);
    // コードは既定で畳む。<details> なので、読む人は開いて見られる。
    const source = '<details class="doc-chart-source"><summary>コード</summary><pre>' + escapeHtml(block.text || "") + "</pre></details>";
    if (!svg) return '<div class="doc-chart">' + source + "</div>";
    return '<div class="doc-chart">' + source + '<div class="doc-chart-canvas" data-svg-for="' + escapeHtml(block.id || "") + '">' + svg + "</div>" + renderPortableCaption(block, "figure", options) + "</div>";
  }

  // ---- Mermaid の図(v194。形式 0.8.5) ----
  // 開いた文書の manifest から**任意の文字列が入り得る**ので、グラフ(sanitizeChartSvg)と同じく、許した要素と属性だけで組み立て直す(入力の断片は一切そのまま使わない)。
  // Mermaid の出力は語彙が広いので、許す範囲はグラフより広い。
  //   - 入れ子の <svg> は許す(v196。アーキテクチャ図のアイコンが入れ子の svg で描かれ、捨てると絵が消えるため)。
  //   - 図の根の id は "pagelith-mermaid-" で始まるものだけ。中の id はその根の id を含むものだけ(特性要因図・ワードリー・Cynefin の矢印や
  //     treemap の切り抜きは「ishikawa-arrow-根の id」のように前に付けるので、v196 で「始まる」から「含む」へ広げた)。根の id は
  //     "pagelith-mermaid-" で始まるので、それを含む id はアプリの要素の id(blocks など)と重ならない。重なる id を、文書から入れさせないため。
  //   - <style> は規則ごとに作り直し、「#根の id の中の要素」を選ぶ規則などだけ残す。<svg> の中の <style> はページ全体に効くので、図の外
  //     (エディタの画面・保存HTMLの本文)を変える規則を残さないため。
  //   - 根の属性は大きさと役割だけ(class は捨て、style は max-width だけ)。アプリの CSS のクラスや固定配置で、図が画面を覆わないように。
  // outerHTML 由来の文字は &nbsp; を含み得て、XML としては読めない(v177 のグラフで起きた)ので &#160; に置き換えてから読む。
  // 接頭辞は旧名(pagelith-)のまま(v222 でアプリ名を Monolio にしても変えない): 保存HTMLに入っていて、読み込むときにこれで確かめるため。
  const MERMAID_SVG_ID_PREFIX = "pagelith-mermaid-";
  const MERMAID_ROOT_ID = /^pagelith-mermaid-[A-Za-z0-9_-]+$/;
  const MERMAID_SVG_TAGS = new Map([
    "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "defs", "marker", "style",
    "title", "desc", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "use", "symbol",
    "filter", "feDropShadow", "feGaussianBlur", "feOffset", "feFlood", "feComposite", "feMerge", "feMergeNode", "feBlend", "feColorMatrix",
  ].map((name) => [name.toLowerCase(), name]));
  const MERMAID_UNWRAP_TAGS = new Set(["a", "switch"]);
  const MERMAID_ROOT_ATTRIBUTES = new Set(["width", "height", "viewBox", "role", "aria-roledescription", "preserveAspectRatio"]);
  const MERMAID_ROOT_PROPERTIES = new Set(["font-family", "font-size", "font-weight", "font-style", "fill", "color"]);
  const MERMAID_ATTRIBUTE_NAME = /^[A-Za-z][A-Za-z0-9_.-]*$/;

  // 文字の逃がし(\)は形を変えて検査をすり抜けるので、含めば捨てる。
  function mermaidCssIsSafe(text, rootId) {
    const value = String(text || "").toLowerCase();
    if (value.includes("\\") || value.includes("<")) return false;
    if (/@import|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|image-set\s*\(|(?:^|[^-\w])image\s*\(|src\s*\(/.test(value)) return false;
    return mermaidUrlsAreInternal(value, rootId);
  }

  function mermaidUrlsAreInternal(value, rootId) {
    const urls = [...String(value).matchAll(/url\s*\(\s*(['"]?)([^'")]*)\1\s*\)/gi)];
    if ((String(value).match(/url\s*\(/gi) || []).length !== urls.length) return false;
    return urls.every((match) => mermaidRefIsInternal(match[2].trim(), rootId));
  }

  function mermaidRefIsInternal(ref, rootId) {
    return Boolean(rootId) && /^#[A-Za-z][\w-]*$/.test(ref) && ref.slice(1).includes(rootId);
  }

  function splitCssSelectors(text) {
    const parts = [];
    let depth = 0;
    let quote = "";
    let current = "";
    for (const ch of String(text)) {
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "(" || ch === "[") {
        depth += 1;
      } else if (ch === ")" || ch === "]") {
        depth -= 1;
      } else if (ch === "," && depth === 0) {
        parts.push(current.trim());
        current = "";
        continue;
      }
      current += ch;
    }
    parts.push(current.trim());
    return parts;
  }

  function sanitizeMermaidCss(css, rootId) {
    if (!rootId || typeof CSSStyleSheet !== "function") return "";
    const sheet = new CSSStyleSheet();
    try {
      sheet.replaceSync(String(css || ""));
    } catch {
      return "";
    }
    const root = "#" + rootId;
    const out = [];
    for (const rule of sheet.cssRules) {
      if (typeof CSSKeyframesRule === "function" && rule instanceof CSSKeyframesRule) {
        if (/^[A-Za-z][\w-]*$/.test(rule.name) && mermaidCssIsSafe(rule.cssText, rootId)) out.push(rule.cssText);
        continue;
      }
      // 入れ子の規則(CSS nesting)を持つものも捨てる(& で外を選べるため)。
      if (!(rule instanceof CSSStyleRule) || rule.cssRules?.length) continue;
      const selectors = splitCssSelectors(rule.selectorText);
      if (selectors.length === 1 && selectors[0] === root) {
        // 根そのものへの規則は、文字の指定だけを宣言から作り直す(配置・大きさ・はみ出しは変えさせない)。
        const declarations = [];
        for (let index = 0; index < rule.style.length; index += 1) {
          const name = rule.style[index];
          if (!MERMAID_ROOT_PROPERTIES.has(name)) continue;
          const value = rule.style.getPropertyValue(name);
          if (!mermaidCssIsSafe(value, rootId)) continue;
          declarations.push(name + ": " + value + (rule.style.getPropertyPriority(name) ? " !important" : "") + ";");
        }
        if (declarations.length) out.push(root + " { " + declarations.join(" ") + " }");
        continue;
      }
      // 「#根 の中」= #根 のすぐ後が子孫(空白)か子(>)の結合子。兄弟(~ +)は図の外を選ぶので捨てる。
      const inside = selectors.every((selector) => selector.startsWith(root) && /^(?:\s*>\s*|\s+)(?![~+>])\S/.test(selector.slice(root.length)));
      if (inside && mermaidCssIsSafe(rule.cssText, rootId)) out.push(rule.cssText);
    }
    return out.join("\n");
  }

  function sanitizeMermaidSvg(svg) {
    const text = typeof svg === "string" ? svg.replaceAll("&nbsp;", "&#160;") : "";
    if (!text.trim()) return "";
    const parsed = new DOMParser().parseFromString(text, "image/svg+xml");
    const root = parsed.documentElement;
    if (!root || root.localName !== "svg" || parsed.querySelector("parsererror")) return "";
    const rootId = MERMAID_ROOT_ID.test(root.getAttribute("id") || "") ? root.getAttribute("id") : "";
    const attributesOf = (node, isRoot) => {
      const seen = new Set();
      const out = [];
      const add = (name, value) => {
        if (seen.has(name)) return;
        seen.add(name);
        out.push(" " + name + '="' + escapeHtml(value) + '"');
      };
      if (isRoot && rootId) add("id", rootId);
      for (const attr of [...node.attributes]) {
        let name = attr.name;
        const value = attr.value;
        if (name === "xlink:href") name = "href";
        if (!MERMAID_ATTRIBUTE_NAME.test(name) || /^on/i.test(name) || /^xmlns$/i.test(name) || name === "id" && isRoot) continue;
        if (isRoot) {
          if (name === "style") {
            // ユースケース図などは max-width の後に CSS 変数を並べる。max-width の数だけを拾って作り直す(v196)。
            const maxWidth = /(?:^|;)\s*max-width:\s*(\d+(?:\.\d+)?)px\s*(?:;|$)/.exec(value);
            if (maxWidth) add("style", "max-width: " + maxWidth[1] + "px;");
            continue;
          }
          if (!MERMAID_ROOT_ATTRIBUTES.has(name)) continue;
          if ((name === "width" || name === "height") && !/^\d+(?:\.\d+)?(?:px|%)?$/.test(value.trim())) continue;
          if (name === "viewBox" && !/^[-\d.eE\s,]+$/.test(value)) continue;
        }
        const compact = value.replace(/[\s\u0000-\u001f]+/g, "").toLowerCase();
        if (compact.includes("javascript:") || compact.includes("vbscript:") || compact.includes("data:")) continue;
        if (name === "id") {
          if (!rootId || !value.includes(rootId) || !/^[A-Za-z][\w-]*$/.test(value)) continue;
        } else if (name === "href") {
          if (!mermaidRefIsInternal(value.trim(), rootId)) continue;
        } else if (name === "style") {
          if (!mermaidCssIsSafe(value, rootId)) continue;
        } else if (/url\s*\(/i.test(value) && !mermaidUrlsAreInternal(value, rootId)) {
          continue;
        }
        add(name, value);
      }
      return out.join("");
    };
    const serialize = (node) => {
      if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) return escapeHtml(node.nodeValue || "");
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const lower = node.localName.toLowerCase();
      if (MERMAID_UNWRAP_TAGS.has(lower)) return [...node.childNodes].map(serialize).join("");
      const tag = MERMAID_SVG_TAGS.get(lower);
      if (!tag) return "";
      if (tag === "style") {
        const css = sanitizeMermaidCss(node.textContent, rootId);
        return css ? "<style>" + escapeHtml(css) + "</style>" : "";
      }
      return "<" + tag + attributesOf(node, false) + ">" + [...node.childNodes].map(serialize).join("") + "</" + tag + ">";
    };
    return '<svg xmlns="http://www.w3.org/2000/svg"' + attributesOf(root, true) + ">" + [...root.childNodes].map(serialize).join("") + "</svg>";
  }

  function renderPortableMermaid(block, options = {}) {
    const svg = sanitizeMermaidSvg(block.mermaidSvg);
    const source = '<details class="doc-chart-source"><summary>コード</summary><pre>' + escapeHtml(block.text || "") + "</pre></details>";
    if (!svg) return '<div class="doc-chart doc-mermaid">' + source + "</div>";
    return '<div class="doc-chart doc-mermaid">' + source + '<div class="doc-chart-canvas doc-mermaid-canvas" data-svg-for="' + escapeHtml(block.id || "") + '">' + svg + "</div>"
      + renderPortableCaption(block, "figure", options) + "</div>";
  }

  // ---- 作図(docs/diagram-design.md) ----
  // 絵はコードから描く(DocumentDiagram.renderSvg)。図の SVG を文書に持たないので、開いた文書の SVG を無害化する欄が要らない。
  // 描く関数は、検査した数・色とエスケープした文字だけで SVG を組み立てる。DocumentDiagram が無い所(この関数だけを使う道具)ではコードだけ出す。
  function renderPortableDiagram(block, options = {}) {
    const source = '<details class="doc-chart-source"><summary>コード</summary><pre>' + escapeHtml(block.text || "") + "</pre></details>";
    const svg = typeof window !== "undefined" && window.DocumentDiagram ? window.DocumentDiagram.renderSvg(block.text || "", { id: block.id }).svg : "";
    if (!svg) return '<div class="doc-chart doc-diagram">' + source + "</div>";
    return '<div class="doc-chart doc-diagram">' + source + '<div class="doc-chart-canvas doc-diagram-canvas" data-diagram-for="' + escapeHtml(block.id || "") + '">' + svg + "</div>"
      + renderPortableCaption(block, "figure", options) + "</div>";
  }

  // ---- 図表の題名と番号(v191。形式 0.8.3) ----
  // 題名は表なら上、図なら下に置く(技術文書の慣習)。題名の無いものには番号も付けない(Word と同じ)。
  function captionText(block) {
    return typeof block?.caption === "string" ? block.caption.trim() : "";
  }

  function figureKind(block, doc) {
    if (block.type === "table") return "table";
    if (block.type === "chart" || block.type === "mermaid" || block.type === "diagram") return "figure";
    if (block.type === "attachment") {
      // ファイルのカードで見せる添付と、音声(見せる絵が無い)には番号を付けない(v273)。
      const attachment = (doc.attachments || []).find((item) => item.id === block.attachmentId);
      const view = attachmentView(block, attachment);
      if (view !== "file" && view !== "audio") return "figure";
    }
    return null;
  }

  // 表・図の番号はページごとに 1 から振る(Issue #349。見出しの番号とそろえた。2026-12-02 ユーザー指示「表と図の番号も基本的にはページごとにしたい」)。
  // 番号は見せるための印で、参照とグラフはブロックの id で行き先を指すので、振り直しても切れない。
  function figureNumbers(doc) {
    const numbers = new Map();
    pagesOf(doc).forEach((page) => {
      const count = { table: 0, figure: 0 };
      blocksInOrder(page.blocks).forEach((block) => {
        const kind = figureKind(block, doc);
        if (!kind || !captionText(block)) return;
        count[kind] += 1;
        numbers.set(block.id, { kind, number: count[kind], label: (kind === "table" ? "表" : "図") + count[kind], pageId: page.id });
      });
    });
    return numbers;
  }

  function renderPortableCaption(block, kind, options = {}) {
    const text = captionText(block);
    if (!text) return "";
    const entry = options.figureNumbers?.get(block.id);
    return '<p class="doc-caption doc-caption-' + kind + '" id="fig-' + escapeHtml(block.id) + '">'
      + (entry ? '<span class="doc-caption-label">' + escapeHtml(entry.label) + ":</span> " : "") + escapeHtml(text) + "</p>";
  }

  // ---- 文書の設定(settings)の形(0.8.8 から。0.8.21 で書体と小さい文字を足した) ----
  // 開いたファイルの値は信用しない: 知っている値だけを受ける(ほかは既定 = 項目なし)。
  const DOCUMENT_FONT_STYLES = ["default", "serif", "mono"];
  // フォントの一覧の「Serif」「Monospace」と同じ値にする。書体の並びの正は document-style.js の SIZES(このファイルより後に読むので、使うときに読む)。
  const DOCUMENT_FONT_STACKS = {
    get serif() { return window.DocumentStyle.SIZES.serif; },
    get mono() { return window.DocumentStyle.SIZES.mono; },
  };
  // 標準の書体を Noto にする前(v430 まで)の並び。前に書き出したファイル・貼った HTML の「Serif」「Monospace」を、同じ意味として読む(互換。CLAUDE.md の 4)。
  const OLD_DOCUMENT_FONT_STACKS = {
    serif: '"Hiragino Mincho ProN", "Yu Mincho", YuMincho, "MS PMincho", serif',
    mono: 'ui-monospace, SFMono-Regular, Consolas, "Courier New", monospace',
  };
  function normalizeDocumentSettings(raw) {
    const out = {};
    if (raw && typeof raw === "object") {
      if (raw.headingNumbers === true) out.headingNumbers = true;
      if (raw.fontStyle === "serif" || raw.fontStyle === "mono") out.fontStyle = raw.fontStyle;
      if (raw.smallText === true) out.smallText = true;
      // PC の書体を保存ファイルに丸ごと入れる(既定は使っている字だけ。保存形式 2.7。Issue #400)。
      if (raw.fontEmbed === "full") out.fontEmbed = "full";
    }
    return Object.keys(out).length ? out : null;
  }
  function documentFontStyle(doc) {
    const value = doc?.settings?.fontStyle;
    return value === "serif" || value === "mono" ? value : "default";
  }
  function documentFontStack(doc) {
    return DOCUMENT_FONT_STACKS[documentFontStyle(doc)] || "";
  }
  function smallTextOn(doc) {
    return doc?.settings?.smallText === true;
  }
  // ---- ページのアイコンとカバー画像(Issue #184。形式 0.8.21) ----
  const PAGE_COVER_HEIGHT = 200;
  const NARROW_LAYOUT_WIDTH = 900;
  const NARROW_LAYOUT_QUERY = "(max-width: " + NARROW_LAYOUT_WIDTH + "px)";
  function isImageAttachment(attachment) {
    return String(attachment?.mime || "").toLowerCase().startsWith("image/");
  }
  // ブロックが使う添付の id。添付のブロックの attachmentId と、作図の画像(Issue #372)。
  // 添付の掃除・写し・提案・足りない添付の数え方は、どれもここを通す(作図の画像を数え忘れると、開いて保存しただけで画像が消える)。
  function blockAttachmentIds(block) {
    if (!block) return [];
    // attachmentId を数えるのは添付のブロックだけ(保存も添付のブロックでしか書かない)。種類を変えたブロックに残った値で、
    // 使っていない添付が消えずに残らないように(画像を作図に変えて焼き込んだあと、元の画像が残った)。
    const ids = block.type === "attachment" && block.attachmentId ? [block.attachmentId] : [];
    if (block.type === "diagram" && typeof window !== "undefined" && window.DocumentDiagram) ids.push(...window.DocumentDiagram.imageIdsOf(block.text || ""));
    return ids;
  }
  function pageIconOf(page) {
    return isCalloutIcon(page?.icon) ? page.icon : "";
  }
  function clampCoverPosition(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(Math.max(0, Math.min(100, number)) * 10) / 10 : 50;
  }
  function pageCoverOf(page, attachments = null) {
    const cover = page?.cover;
    if (!cover || typeof cover !== "object" || !isSafeId(cover.attachmentId)) return null;
    if (attachments && !attachments.some((attachment) => attachment?.id === cover.attachmentId && isImageAttachment(attachment))) return null;
    return { attachmentId: cover.attachmentId, position: clampCoverPosition(cover.position) };
  }
  function normalizePageAppearance(page, attachments) {
    if (!page || typeof page !== "object") return;
    if (page.icon !== undefined && !isCalloutIcon(page.icon)) delete page.icon;
    if (page.cover !== undefined) {
      const cover = pageCoverOf(page, attachments);
      if (cover) page.cover = cover;
      else delete page.cover;
    }
  }
  function pageAppearanceFields(page) {
    const icon = pageIconOf(page);
    const cover = pageCoverOf(page);
    return { ...(icon ? { icon } : {}), ...(cover ? { cover } : {}) };
  }
  // アイコンもカバーも無いページは今までどおり <h1> だけにして、出力を変えない。
  function renderPortablePageHead(page, title, h1Class, attachments, beside = "") {
    const icon = pageIconOf(page);
    const cover = pageCoverOf(page, attachments);
    const h1 = "<h1" + (h1Class ? ' class="' + h1Class + '"' : "") + ">" + title + "</h1>";
    if (!icon && !cover) return beside + h1;
    const coverHtml = cover
      ? '<div class="doc-cover"><img data-attachment-image="' + escapeHtml(cover.attachmentId) + '" alt="" style="object-position:50% ' + cover.position + '%"></div>'
      : "";
    const headClass = "doc-page-head" + (h1Class ? " " + h1Class : "") + (cover ? " has-cover" : "");
    return coverHtml + beside + '<header class="' + headClass + '">' + (icon ? '<div class="doc-page-icon" aria-hidden="true">' + escapeHtml(icon) + "</div>" : "")
      + "<h1>" + title + "</h1></header>";
  }

  // ---- 被リンクの一覧の文字(エディタの被リンク Issue #188 と、保存HTMLの被リンク v341 で同じ) ----
  const BACKLINK_KIND_LABELS = Object.freeze({
    mention: "ページへのリンク", "page-block": "ページのブロック", "cell-link": "表のセルのリンク",
    "block-link": "ブロックへのリンク", reference: "参照",
  });
  function backlinkDescription(block, kind) {
    const chars = [...String(block?.text || "").replaceAll("​", "").replace(/\s+/g, " ").trim()];
    const where = kind === "page-block" || block?.type === "table" || !chars.length ? ""
      : "「" + (chars.length > 40 ? chars.slice(0, 40).join("").trimEnd() + "…" : chars.join("")) + "」";
    return BACKLINK_KIND_LABELS[kind] + (where ? ": " + where : "");
  }
  // 題名の右に置くのは、ユーザーが 2-B「題名の横(エディタと同じ)」を選んだため(v341)。紙には刷らない。
  function renderPortableBacklinks(edges, targets) {
    if (!edges?.length) return "";
    const label = "このページへのリンク(被リンク) " + edges.length + " 件";
    const items = edges.map(({ from, block, kind }) => {
      const anchor = targets?.get(block.id)?.anchor || blockAnchor(block);
      return '<a class="menu-item" href="#' + escapeHtml(anchor) + '"><span class="menu-icon">' + iconSvg("page") + '</span><span><span class="menu-title">'
        + escapeHtml(pageTitleOf(from)) + '</span><br><span class="menu-desc">' + escapeHtml(backlinkDescription(block, kind)) + "</span></span></a>";
    }).join("");
    return '<details class="doc-backlinks"><summary title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' + iconSvg("link")
      + '<span class="doc-backlinks-count">' + edges.length + '</span></summary><div class="doc-backlinks-menu"><div class="doc-backlinks-head">このページへのリンク</div>'
      + items + "</div></details>";
  }

  // ---- 見出しに番号(v218。形式 0.8.8) ----
  // 上の段が無いまま下の段が来たら、上の段は 0(見出し1の直下の見出し3は「1.0.1」、最初の見出し1より前の見出し2は「0.1」)。
  // Word の多段階リスト・LaTeX と同じ規則(段を飛ばしたことが番号で分かる。勝手に 1 を補わない)。
  // 番号は block.text に入れない(描くたび・書き出すたびに数える。見出しの文字・検索・Undo とは関係しない)。
  // 番号はページごとに 1 から振る(Issue #349。ユーザー指示「子ページの見出しの番号が親ページから続く連番になっている。ページごとの番号にしてほしい」)。
  function headingNumbersOn(doc) {
    return doc?.settings?.headingNumbers === true;
  }

  function numberedHeadingLevel(type) {
    const match = /^(?:heading|toggleHeading)([1-3])$/.exec(String(type || ""));
    return match ? Number(match[1]) : 0;
  }

  function headingNumbers(doc) {
    const numbers = new Map();
    if (!headingNumbersOn(doc)) return numbers;
    pagesOf(doc).forEach((page) => {
      const headings = blocksInOrder(page.blocks).filter((block) => numberedHeadingLevel(block?.type));
      // そのページでいちばん上の段の見出しから数える。見出し1の無いページで「0.1」と出さないため
      // (2026-12-03 ユーザー指示「見出し1が無いなら、見出し2が実質 1 に当たる。0.1 でしたいことは思いつかない」)。
      const top = Math.min(...headings.map((block) => numberedHeadingLevel(block.type)));
      const counters = [0, 0, 0];
      headings.forEach((block) => {
        const depth = numberedHeadingLevel(block.type) - top + 1;
        counters[depth - 1] += 1;
        for (let index = depth; index < counters.length; index += 1) counters[index] = 0;
        numbers.set(block.id, counters.slice(0, depth).join("."));
      });
    });
    return numbers;
  }

  function headingNumberHtml(block) {
    if (editorRendering) return "";
    const number = activeHeadingNumbers?.get(block.id);
    return number ? '<span class="heading-number">' + escapeHtml(number) + "</span>" : "";
  }

  function isHeadingType(type) {
    return /^(?:heading|toggleHeading)[1-5]$/.test(String(type || ""));
  }

  // 見出しの中の参照の印の文字は除く(印の文字は行き先の名前から作るので、入れると見出しが自分や互いを参照したときに名前が描くたびに伸びていく)。`コード` の印も外す。
  function headingRefTitle(block) {
    return refTitleText(block) || "無題の見出し";
  }

  function refTitleText(block) {
    let text = String(block?.text || "");
    if (block?.html && block.html.includes("figure-ref")) {
      const template = document.createElement("template");
      template.innerHTML = block.html;
      template.content.querySelectorAll(".figure-ref").forEach((chip) => chip.remove());
      template.content.querySelectorAll("br").forEach((br) => br.replaceWith(" "));
      text = template.content.textContent || "";
    }
    return text.replaceAll("​", "").replace(/`([^`\n]+)`/g, "$1").replace(/\s+/g, " ").trim();
  }

  // ---- ブロックへのリンク(Issue #176。形式 0.8.20) ----
  const REF_KIND_BLOCK = "block";
  const BLOCK_LINK_LABEL_MAX = 30;

  function refKindOf(chip) {
    return chip?.getAttribute?.("data-ref-kind") === REF_KIND_BLOCK ? REF_KIND_BLOCK : "";
  }

  function blockLinkLabel(block, doc) {
    const type = String(block?.type || "");
    const clip = (text) => {
      const chars = [...text];
      return chars.length > BLOCK_LINK_LABEL_MAX ? chars.slice(0, BLOCK_LINK_LABEL_MAX).join("").trimEnd() + "…" : text;
    };
    const named = { table: "表", chart: "グラフ", mermaid: "図", diagram: "作図", math: "数式", divider: "区切り線", pagebreak: "改ページ", toc: "目次" };
    if (named[type]) return named[type];
    if (type === "attachment") {
      const attachment = (doc?.attachments || []).find((item) => item.id === block.attachmentId);
      return attachment ? clip(String(attachment.name || "添付")) : "添付";
    }
    if (type === "page") return clip(pageTitleOf(pagesOf(doc).find((page) => page.id === block.pageId)));
    if (type === "code") {
      const line = String(block.text || "").split("\n").find((item) => item.trim()) || "";
      return line.trim() ? clip(line.trim()) : "コード";
    }
    const text = refTitleText(block);
    return text ? clip(text) : "空のブロック";
  }

  // ブロックへのリンクは一覧に無いブロックも行き先にするので、文書の全ブロックの索引を、要るときに1回だけ作る。
  const referenceTargetDocs = new WeakMap();
  const referenceBlockIndexes = new WeakMap();
  function resolveReference(targets, id, kind = "") {
    if (!targets || !id) return null;
    const entry = targets.get(id);
    if (entry || kind !== REF_KIND_BLOCK) return entry || null;
    const doc = referenceTargetDocs.get(targets);
    if (!doc) return null;
    let index = referenceBlockIndexes.get(targets);
    if (!index) {
      index = new Map();
      pagesOf(doc).forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
        if (block && block.id && !index.has(block.id)) index.set(block.id, { block, page });
      }));
      referenceBlockIndexes.set(targets, index);
    }
    const found = index.get(id);
    if (!found) return null;
    if (!found.entry) {
      found.entry = { kind: REF_KIND_BLOCK, label: blockLinkLabel(found.block, doc), anchor: blockAnchor(found.block), pageId: found.page.id };
    }
    return found.entry;
  }

  function blockLinkTargetIds(doc) {
    const ids = new Set();
    let template = null;
    pagesOf(doc).forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      if (block?.type === "table" && Array.isArray(block.rows)) {
        block.rows.forEach((row) => (Array.isArray(row) ? row : []).forEach((cell) => {
          const id = cell && typeof cell === "object" ? blockIdOfLinkHref(cell.link) : null;
          if (id) ids.add(id);
        }));
      }
      if (!block?.html || !block.html.includes("data-ref-kind")) return;
      template ||= document.createElement("template");
      template.innerHTML = block.html;
      template.content.querySelectorAll(".figure-ref").forEach((chip) => {
        if (refKindOf(chip) === REF_KIND_BLOCK && chip.getAttribute("data-ref")) ids.add(chip.getAttribute("data-ref"));
      });
    }));
    return ids;
  }

  // ---- ページどうしのつながり(被リンク Issue #188・保存HTMLの被リンク・ページのつながりの図。v341) ----
  // 同じページの中のリンクは数えない(Notion と同じ)。「参照先なし」の印(題名を外した表への参照など)も数えない。
  // **つながりの数え方はここだけ**(エディタの被リンク・保存HTMLの被リンク・つながりの図が、同じ結果を使うため)。
  function pageLinkEdges(doc, options = {}) {
    const pages = pagesOf(doc);
    const blocksOf = options.blocksOf || ((page) => blocksInOrder(page.blocks));
    let template = null;
    const refsOf = options.refsOf || ((block) => {
      if (!block?.html || !block.html.includes("figure-ref")) return [];
      template ||= document.createElement("template");
      template.innerHTML = block.html;
      return [...template.content.querySelectorAll(".figure-ref")].map((chip) => [chip.getAttribute("data-ref"), refKindOf(chip)]);
    });
    let targets = options.targets || null;
    const resolves = (ref, kind) => Boolean(resolveReference(targets ||= referenceTargets(doc), ref, kind));
    const pageIds = new Set(pages.map((page) => page.id));
    const pageOfBlock = new Map();
    const blocksByPage = new Map(pages.map((page) => [page, blocksOf(page)]));
    blocksByPage.forEach((blocks, page) => blocks.forEach((block) => { if (block?.id && !pageOfBlock.has(block.id)) pageOfBlock.set(block.id, page.id); }));
    const edges = [];
    pages.forEach((page) => blocksByPage.get(page).forEach((block) => {
      if (!block) return;
      const found = new Map();
      const add = (to, kind) => {
        if (!to || to === page.id || !pageIds.has(to)) return;
        if (!found.has(to)) found.set(to, new Set());
        found.get(to).add(kind);
      };
      if (block.type === "page") add(block.pageId, "page-block");
      refsOf(block).forEach(([ref, kind]) => {
        if (!ref) return;
        const to = pageIds.has(ref) ? ref : pageOfBlock.get(ref);
        if (!to || to === page.id || !resolves(ref, kind)) return;
        add(to, to === ref ? "mention" : kind === REF_KIND_BLOCK ? "block-link" : "reference");
      });
      if (block.type === "table" && Array.isArray(block.rows)) {
        block.rows.forEach((row) => (Array.isArray(row) ? row : []).forEach((cell) => {
          if (cell && typeof cell === "object" && typeof cell.link === "string" && isPageLinkHref(cell.link)) add(pageIdOfLinkHref(pages, cell.link), "cell-link");
        }));
      }
      found.forEach((kinds, to) => kinds.forEach((kind) => edges.push({ from: page, block, to, kind })));
    }));
    return edges;
  }

  function referenceTargets(doc, figures = figureNumbers(doc), headings = headingNumbers(doc)) {
    const targets = new Map();
    const pageTitles = new Map(pagesOf(doc).map((page) => [page.id, pageTitleOf(page)]));
    figures.forEach((entry, id) => targets.set(id, { ...entry, pageTitle: pageTitles.get(entry.pageId) ?? "", anchor: "fig-" + id }));
    pagesOf(doc).forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      if (!block || !isHeadingType(block.type) || targets.has(block.id)) return;
      const number = headings.get(block.id) || "";
      const title = headingRefTitle(block);
      targets.set(block.id, {
        kind: "heading",
        level: Number(String(block.type).slice(-1)),
        number,
        title,
        label: number ? number + " " + title : title,
        anchor: blockAnchor(block),
        pageId: page.id,
        pageTitle: pageTitles.get(page.id),
      });
    }));
    // ブロックと id が重なったときはブロックを優先する(今までの参照を変えない)。
    pagesOf(doc).forEach((page) => {
      if (!page || targets.has(page.id)) return;
      const title = pageTitleOf(page);
      targets.set(page.id, { kind: "page", title, label: title, anchor: pageAnchor(page) });
    });
    // ブロックへのリンクの行き先は、引くときに文書から作る(全ブロックの文字をここで数えない)。
    referenceTargetDocs.set(targets, doc);
    return targets;
  }

  // 番号はページごとなので、別のページの表・図・見出しを指す印は「ページ名 › 表1」と書く(Issue #349。「表1」だけではどのページのものか分からない)。
  // 印の文字は印を置いたページで変わるので、ページごとに引き直した行き先の表を作る。同じページのもの・ページそのものへの参照は変えない。
  const REFERENCE_PAGE_SEPARATOR = " \u203a ";
  const referencePageViews = new WeakMap();
  const referenceViewBases = new WeakMap();
  function referenceTargetsForPage(targets, pageId) {
    if (!targets || !pageId) return targets;
    const base = referenceViewBases.get(targets) || targets;
    let views = referencePageViews.get(base);
    if (!views) referencePageViews.set(base, views = new Map());
    let view = views.get(pageId);
    if (!view) {
      view = new Map();
      base.forEach((entry, id) => {
        const elsewhere = entry.kind !== "page" && entry.pageId && entry.pageId !== pageId;
        view.set(id, elsewhere ? { ...entry, label: entry.pageTitle + REFERENCE_PAGE_SEPARATOR + entry.label } : entry);
      });
      views.set(pageId, view);
      referenceViewBases.set(view, base);
      const doc = referenceTargetDocs.get(base);
      if (doc) referenceTargetDocs.set(view, doc);
    }
    return view;
  }

  // 中身の確かめ(デコードと SHA-256・記録との比べ)は、エディタと同じ関数のソースを埋め込む(base64ToBytes・joinChunks・sha256Hex・
  // sameDigest・verifyAttachment。Issue #219。以前は手で写した別の実装で、比べ方が違い、大文字の sha256 の記録の画像が保存HTMLでだけ
  // 「Hash mismatch」になった)。
  // 以前は読み込んだ直後に、全ページの全部の画像・動画・PDF をデコードしてハッシュを取り、同じ添付を N ブロックで使えば N 回やっていた
  // (動画の preload="metadata" も意味が無かった)。そのため:
  //   - 添付の id ごとに、見せる URL を1つだけ作って使い回す(デコード・ハッシュも1回)
  //   - 動画・PDF は、画面に近づいたときに作る。見ていないページのものは作らない
  //   - 画像は、画面に近いものから作り、残りは手の空いたときに1つずつ作る。紙に刷るときに画像が抜けないため
  //     (印刷の直前(beforeprint)からでは、確かめが間に合わない)。動画・PDF は紙に刷らない(PDF は名前の囲みを刷る)
  //   - フォントは本文の見た目に要るので、すぐに読む
  // 中身を読めない(base64 でない)・この環境でハッシュを取れない(crypto.subtle が無い)ときは「Cannot verify」と出して見せない(以前は例外で止まっていた)。
  function portableRuntime({ audio = false, pdf = false, figures = false, mesh = false } = {}) {
    return `(() => {
  const manifest = JSON.parse(document.querySelector("#document-manifest").textContent);
  const store = JSON.parse(document.querySelector("#document-attachments").textContent);
  const status = document.querySelector("#status");
  const objectUrls = [];
  function showStatus(text, kind = "") { status.textContent = text; status.className = "status " + kind; }
  const base64ToBytes = ${embeddedSource(base64ToBytes)};
  const bytesToBase64 = ${embeddedSource(bytesToBase64)};
  const joinChunks = ${embeddedSource(joinChunks)};
  const sha256Hex = ${embeddedSource(sha256Hex)};
  const sameDigest = ${embeddedSource(sameDigest)};
  const verifyAttachment = ${embeddedSource(verifyAttachment)};
  const imageDisplayUrl = ${embeddedSource(imageDisplayUrl)};
  const videoDisplayUrl = ${embeddedSource(videoDisplayUrl)};
  const pdfDisplayUrl = ${embeddedSource(pdfDisplayUrl)};
  const PDF_VIEW_HASH = ${JSON.stringify(PDF_VIEW_HASH)};
  const attachmentsById = new Map();
  const chunksById = store && typeof store.data === "object" && store.data ? store.data : {};
  (Array.isArray(manifest.attachments) ? manifest.attachments : []).forEach((record) => { if (record && typeof record === "object" && typeof record.id === "string" && !attachmentsById.has(record.id)) attachmentsById.set(record.id, { ...record, chunks: Object.prototype.hasOwnProperty.call(chunksById, record.id) && Array.isArray(chunksById[record.id]) ? chunksById[record.id] : [] }); });
  async function verifiedBytes(attachment) { let result = null; try { result = await verifyAttachment(attachment); } catch (error) { showStatus("Cannot verify: " + attachment.name, "warn"); return null; } if (result.ok) return result.bytes; showStatus("Hash mismatch: " + attachment.name, "warn"); return null; }
  const shownUrls = new Map();
  function shownUrl(kind, attachment, make) { const key = kind + ":" + attachment.id; if (!shownUrls.has(key)) shownUrls.set(key, verifiedBytes(attachment).then((bytes) => { if (!bytes) return null; const shown = make(bytes); if (shown.revocable) objectUrls.push(shown.url); return shown.url; })); return shownUrls.get(key); }
  const waiting = new Map();
  const nearView = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) start(entry.target); }), { rootMargin: "100% 0px" }) : null;
  function start(element) { const hydrate = waiting.get(element); if (!hydrate) return Promise.resolve(); waiting.delete(element); if (nearView) nearView.unobserve(element); return Promise.resolve(hydrate(element)).catch(() => {}); }
  function whenNear(element, hydrate) { waiting.set(element, hydrate); if (nearView) nearView.observe(element); else start(element); }
  async function download(id) { const attachment = attachmentsById.get(id); if (!attachment) { showStatus("Missing attachment", "warn"); return; } const bytes = await verifiedBytes(attachment); if (!bytes) return; const blob = new Blob([bytes], { type: attachment.mime || "application/octet-stream" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = attachment.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); showStatus(attachment.name + " downloaded. SHA-256 verified.", "ok"); }
  async function hydrateImage(image) { const attachment = attachmentsById.get(image.dataset.attachmentImage); if (!attachment) return; const url = await shownUrl("image", attachment, (bytes) => imageDisplayUrl(bytes, attachment.mime)); if (!url) return; if (image instanceof SVGElement) image.setAttribute("href", url); else image.src = url; }
  async function loadFont(font) { const attachment = attachmentsById.get(font.attachmentId); if (!attachment) return; const bytes = await verifiedBytes(attachment); if (!bytes) return; try { const face = new FontFace(font.family, bytes, { display: "block", ...(font.weight ? { weight: font.weight } : {}), ...(font.unicodeRange ? { unicodeRange: font.unicodeRange } : {}) }); await face.load(); document.fonts.add(face); } catch (error) { showStatus("Font failed: " + font.family, "warn"); } }
  (Array.isArray(manifest.fonts) ? manifest.fonts : []).forEach((font) => loadFont(font));
  function markUnplayable(video) { const figure = video.closest("figure"); if (!figure || figure.classList.contains("is-unplayable")) return; figure.classList.add("is-unplayable"); const note = document.createElement("div"); note.className = "video-unplayable"; note.textContent = video.dataset.unplayable || "この環境では再生できませんでした。"; video.replaceWith(note); }
  async function hydrateVideo(video) { const attachment = attachmentsById.get(video.dataset.attachmentVideo); if (!attachment) return; const url = await shownUrl("video", attachment, (bytes) => videoDisplayUrl(bytes, attachment.mime)); if (!url) return; video.addEventListener("error", () => markUnplayable(video), { once: true }); video.src = url; }
  document.querySelectorAll("[data-attachment-image]").forEach((image) => whenNear(image, hydrateImage));
  document.querySelectorAll("[data-attachment-video]").forEach((video) => whenNear(video, hydrateVideo));${audio ? portableAudioRuntimePart() : ""}${pdf ? portablePdfRuntimePart() : ""}${mesh ? portableMeshRuntimePart() : ""}
  const whenIdle = typeof requestIdleCallback === "function" ? (run) => requestIdleCallback(run, { timeout: 1000 }) : (run) => setTimeout(run, 50);
  function fillImages() { const next = [...waiting.keys()].find((element) => element.matches("[data-attachment-image]")); if (next) whenIdle(() => start(next).then(fillImages)); }
  fillImages();
  addEventListener("beforeprint", () => [...waiting.keys()].filter((element) => element.matches("[data-attachment-image]")).forEach((image) => start(image)));
  document.querySelectorAll("[data-download]").forEach((button) => button.addEventListener("click", () => download(button.dataset.download)));${figures ? portableFigureRuntimePart() : ""}${portableOpenAppRuntimePart()}
  addEventListener("unload", () => objectUrls.forEach((url) => URL.revokeObjectURL(url)));
})();`;
  }

  // 書けなかったときは見落とさないよう alert も出す。
  function portableFigureRuntimePart() {
    return `
  const svgNaturalSize = ${embeddedSource(svgNaturalSize)};
  const figureTargetOf = ${embeddedSource(figureTargetOf)};
  const figureFileBase = ${embeddedSource(figureFileBase)};
  const figureSvgText = ${embeddedSource(figureSvgText)};
  const figurePngScale = ${embeddedSource(figurePngScale)};
  const drawPngBlob = ${embeddedSource(drawPngBlob)};
  const figurePngBlob = ${embeddedSource(figurePngBlob)};
  const imagePngBlob = ${embeddedSource(imagePngBlob)};
  const copyPngToClipboard = ${embeddedSource(copyPngToClipboard)};
  const runFigureAction = ${embeddedSource(runFigureAction)};
  const placePopoverNear = ${embeddedSource(placePopoverNear)};
  const attachFigureMenu = ${embeddedSource(attachFigureMenu)};
  function saveBlob(blob, name) { const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
  const figureMenu = document.createElement("div");
  figureMenu.className = "popover page-menu figure-menu";
  figureMenu.setAttribute("role", "menu");
  figureMenu.setAttribute("aria-label", "図の操作");
  figureMenu.hidden = true;
  document.body.append(figureMenu);
  const figureIo = {
    saveFile: (name, blob) => { saveBlob(blob, name); showStatus(name + " を保存しました", "ok"); },
    imageBytes: async (id) => { const attachment = attachmentsById.get(id); if (!attachment) throw new Error("Missing attachment"); const bytes = await verifiedBytes(attachment); if (!bytes) throw new Error("SHA-256 mismatch"); return { bytes, mime: attachment.mime }; },
    saveImage: (id) => download(id),
    report: (text, kind) => { showStatus(text, kind); if (kind === "warn") alert(text); },
  };
  attachFigureMenu(figureMenu, { itemsHtml: ${JSON.stringify({ svg: figureMenuHtml("svg"), image: figureMenuHtml("image") })}, run: (action, target) => runFigureAction(action, target, figureIo) });`;
  }

  // 「Monolio で開く」(Issue #329)。ブラウザが最初に「開きますか」と聞くのは、ブラウザの決まり。
  //   - file: で開いたときだけ出す(Web 上・メール・エディタの中の見本では、場所を渡せないので出さない)
  //   - 押してもしばらくこの画面から離れないときは、入っているかを確かめるよう案内する。入っていないと決めつけない: Chrome は
  //     「開きますか」と聞いている間も画面から離れないので、答えている途中と見分けられない
  //     (Issue #329 の確かめで、入っているのに「見つかりませんでした」と出た)
  // 文書の場所の # から後(ページ・見出しの印)は渡さない。
  function portableOpenAppRuntimePart() {
    return `
  if (location.protocol === "file:") {
    const openApp = document.createElement("a");
    openApp.className = "doc-open-app";
    openApp.href = "monolio://open?file=" + encodeURIComponent(location.href.split("#")[0]);
    openApp.title = "デスクトップ版の Monolio で開いて編集する";
    openApp.innerHTML = ${JSON.stringify(iconSvg("edit") + "<span>Monolio で開く</span>")};
    const openAppNote = document.createElement("div");
    openAppNote.className = "doc-open-app-note";
    openAppNote.setAttribute("role", "status");
    openAppNote.hidden = true;
    let openAppAway = false;
    const leaveForApp = () => { openAppAway = true; openAppNote.hidden = true; };
    addEventListener("blur", leaveForApp);
    document.addEventListener("visibilitychange", () => { if (document.hidden) leaveForApp(); });
    openApp.addEventListener("click", () => {
      openAppNote.hidden = true;
      openAppAway = false;
      setTimeout(() => {
        if (openAppAway || !document.hasFocus()) return;
        openAppNote.textContent = ${JSON.stringify(OPEN_APP_MISSING_TEXT)};
        openAppNote.hidden = false;
      }, ${OPEN_APP_WAIT_MS});
    });
    document.addEventListener("click", (event) => { if (!openApp.contains(event.target)) openAppNote.hidden = true; });
    document.body.append(openApp, openAppNote);
  }`;
  }
  // 配布の場所は公開し直すまで無いので、リンクは付けない(Issue #329)。
  const OPEN_APP_MISSING_TEXT = "Monolio が開かないときは、デスクトップ版が入っているか確かめてください(入れてから、もう一度押してください)。";
  const OPEN_APP_WAIT_MS = 2500;

  function portablePdfRuntimePart() {
    return `
  const attachPdfView = ${embeddedSource(attachPdfView)};
  let pdfView = null;
  function openPdf(url, name, from) { if (!pdfView) { const holder = document.createElement("div"); holder.innerHTML = ${JSON.stringify(pdfViewHtml())}; const overlay = holder.firstElementChild; document.body.append(overlay); pdfView = attachPdfView(overlay, { hash: PDF_VIEW_HASH.open, onOpen: () => { document.documentElement.style.overflow = "hidden"; }, onClose: () => { document.documentElement.style.overflow = ""; } }); } pdfView.open(url, name, from); }
  async function hydratePdf(holder) { const attachment = attachmentsById.get(holder.dataset.attachmentPdf); if (!attachment) return; const url = await shownUrl("pdf", attachment, (bytes) => pdfDisplayUrl(bytes)); if (!url) return; const preview = holder.closest("figure")?.dataset.pdfView === "preview"; const frame = document.createElement("iframe"); frame.title = attachment.name; frame.src = url + (preview ? PDF_VIEW_HASH.pdf : PDF_VIEW_HASH["pdf-read"]); holder.append(frame); holder.classList.add("is-ready"); if (!preview) return; frame.tabIndex = -1; holder.tabIndex = 0; holder.setAttribute("role", "button"); holder.setAttribute("aria-label", "Open " + attachment.name); const hint = document.createElement("span"); hint.className = "pdf-open-hint"; hint.textContent = "押すと大きく開く"; holder.append(hint); holder.addEventListener("click", () => openPdf(url, attachment.name, holder)); holder.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openPdf(url, attachment.name, holder); } }); }
  document.querySelectorAll("[data-attachment-pdf]").forEach((holder) => { if (navigator.pdfViewerEnabled === false) markUnplayable(holder); else whenNear(holder, hydratePdf); });`;
  }

  function meshViewerSource() {
    return typeof window !== "undefined" && window.MeshViewer?.moduleSource ? window.MeshViewer.moduleSource() : "";
  }
  function portableMeshRuntimePart() {
    const source = meshViewerSource();
    if (!source) return "";
    return `
  const MeshViewer = ${source};
  const MESH_AUTO_OPEN_BYTES = ${MESH_AUTO_OPEN_BYTES};
  function hydrateMesh(holder) { const attachment = attachmentsById.get(holder.dataset.attachmentMesh); if (!attachment) return; MeshViewer.mount(holder, { orientation: holder.dataset.meshOrientation || "", name: attachment.name, label: "3D: " + attachment.name, autoOpen: Number(attachment.size) <= MESH_AUTO_OPEN_BYTES, source: async () => { const bytes = await verifiedBytes(attachment); if (!bytes) { const error = new Error("ファイルの中身を確かめられませんでした"); error.meshUserMessage = true; throw error; } return { buffer: bytes.slice().buffer, name: attachment.name }; } }); }
  document.querySelectorAll("[data-attachment-mesh]").forEach((holder) => whenNear(holder, hydrateMesh));`;
  }

  function portableAudioRuntimePart() {
    return `
  const AUDIO_EXTENSIONS = ${JSON.stringify(AUDIO_EXTENSIONS)};
  const fileExtensionOf = ${embeddedSource(fileExtensionOf)};
  const audioDisplayUrl = ${embeddedSource(audioDisplayUrl)};
  function markAudioUnplayable(audio) { const card = audio.closest(".audio-attachment"); if (!card || card.classList.contains("is-unplayable")) return; card.classList.add("is-unplayable"); const note = document.createElement("div"); note.className = "video-unplayable"; note.textContent = audio.dataset.unplayable || "この環境では再生できませんでした。"; audio.replaceWith(note); }
  async function hydrateAudio(audio) { const attachment = attachmentsById.get(audio.dataset.attachmentAudio); if (!attachment) return; const url = await shownUrl("audio", attachment, (bytes) => audioDisplayUrl(bytes, attachment.mime, attachment.name)); if (!url) return; audio.addEventListener("error", () => markAudioUnplayable(audio), { once: true }); audio.src = url; }
  document.querySelectorAll("[data-attachment-audio]").forEach((audio) => whenNear(audio, hydrateAudio));`;
  }

  function hasPathHeadings(pages) {
    return pages.some((page) => blocksInOrder(page.blocks).some((block) => isHeadingType(block.type)));
  }



  function portableZoomRuntime() {
    return `(() => {
  const attachZoomPan = ${embeddedSource(attachZoomPan)};
  const svgNaturalSize = ${embeddedSource(svgNaturalSize)};
  const moveZoomFocus = ${embeddedSource(moveZoomFocus)};
  const markZoomFigure = ${embeddedSource(markZoomFigure)};
  const overlay = document.createElement("div");
  overlay.className = "doc-zoom";
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.tabIndex = -1;
  // 道具は zoomToolbarHtml(エディタと同じ HTML。見た目は SHARED_CSS.zoomBar)
  overlay.innerHTML = ${JSON.stringify(zoomToolbarHtml())};
  document.body.append(overlay);
  const button = (name) => overlay.querySelector('[data-zoom="' + name + '"]');
  let viewer = null;
  let content = null;
  let returnFocus = null;
  function close() {
    if (overlay.hidden) return;
    viewer?.destroy();
    viewer = null;
    content?.remove();
    content = null;
    markZoomFigure(overlay, null, null);
    overlay.hidden = true;
    document.documentElement.style.overflow = "";
    returnFocus?.focus?.();
  }
  function open(node, size, label, from) {
    close();
    content = node;
    returnFocus = from;
    overlay.setAttribute("aria-label", label);
    overlay.append(node);
    // 拡大表示の中でも、図を取り出すメニュー(Issue #294)が元の図(from)の操作として受ける
    markZoomFigure(overlay, node, from);
    overlay.hidden = false;
    document.documentElement.style.overflow = "hidden";
    viewer = attachZoomPan(overlay, node, size, { zoomIn: button("in"), zoomOut: button("out"), fit: button("fit"), actual: button("actual"), label: overlay.querySelector(".doc-zoom-level"), bar: [overlay.querySelector(".doc-zoom-bar"), button("close")] });
    // 開いた直後は拡大表示そのものを選ぶ(エディタと同じ。図を一度押した状態)。Tab でボタンへ移る
    overlay.focus({ preventScroll: true });
  }
  function openFrom(target) {
    const image = target.closest?.("figure.image-attachment img");
    if (image) {
      if (!image.naturalWidth || !image.naturalHeight) return false;
      const copy = new Image();
      copy.src = image.src;
      copy.alt = image.alt;
      copy.draggable = false;
      open(copy, { width: image.naturalWidth, height: image.naturalHeight }, "Image preview", image);
      return true;
    }
    const svg = target.closest?.(".doc-chart-canvas")?.querySelector("svg");
    if (!svg) return false;
    const holder = document.createElement("div");
    holder.className = "doc-chart doc-zoom-svg";
    const copy = svg.cloneNode(true);
    copy.removeAttribute("width");
    copy.removeAttribute("height");
    copy.style.maxWidth = "none";
    copy.style.width = "100%";
    copy.style.height = "100%";
    holder.append(copy);
    open(holder, svgNaturalSize(svg), "Diagram preview", target.closest(".doc-chart-canvas"));
    return true;
  }
  document.querySelectorAll("figure.image-attachment img, .doc-chart-canvas").forEach((item) => {
    if (!item.hasAttribute("tabindex")) item.tabIndex = 0;
  });
  document.addEventListener("dblclick", (event) => {
    if (!overlay.hidden || !openFrom(event.target)) return;
    event.preventDefault();
  });
  button("close").addEventListener("click", close);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay && !viewer?.wasDragged()) close();
  });
  document.addEventListener("keydown", (event) => {
    if (overlay.hidden) {
      if (event.key === "Enter" && openFrom(event.target)) event.preventDefault();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if ((event.key === "Tab" || event.code === "Tab")) {
      event.preventDefault();
      moveZoomFocus(overlay, event.shiftKey);
    } else viewer?.handleKey(event);
  });
  addEventListener("resize", () => viewer?.resize());
})();`;
  }

  function portableHeadingPathRuntime() {
    return `(() => {
  const headingPathOf = ${embeddedSource(headingPathOf)};
  const placeHeadingPath = ${embeddedSource(placeHeadingPath)};
  const fillHeadingPath = ${embeddedSource(fillHeadingPath)};
  const main = document.querySelector("main");
  if (!main) return;
  const HEIGHT = 30;
  const LEVEL = { H2: 1, H3: 2, H4: 3, H5: 4, H6: 5 };
  const FOLD_ICON = ${JSON.stringify(iconSvg("caret-down"))};
  const bar = document.createElement("nav");
  bar.className = "doc-heading-path";
  bar.hidden = true;
  bar.setAttribute("aria-label", "いま読んでいる所の見出し");
  document.body.append(bar);
  let key = "";
  let frame = 0;
  const topOf = () => { const pageBar = document.querySelector("#doc-page-bar"); return pageBar && pageBar.getClientRects().length ? Math.max(0, pageBar.getBoundingClientRect().bottom) : 0; };
  function update() {
    frame = 0;
    const top = topOf();
    const candidates = [...main.querySelectorAll('h2[id^="block-"], h3[id^="block-"], h4[id^="block-"], h5[id^="block-"], h6[id^="block-"]')].map((heading) => {
      const toggle = heading.parentElement?.tagName === "SUMMARY" ? heading.parentElement.parentElement : null;
      return { level: LEVEL[heading.tagName], box: heading, fold: toggle?.classList.contains("toggle") && toggle.open ? toggle : null };
    });
    const path = headingPathOf(candidates, top + HEIGHT);
    if (!path.length) { bar.hidden = true; key = ""; return; }
    const column = (document.querySelector(".doc-view") || document.body).getBoundingClientRect();
    placeHeadingPath(bar, top, column, main.getBoundingClientRect().left + parseFloat(getComputedStyle(main).paddingLeft || "0"));
    bar.hidden = false;
    // 見出しの番号(v217。span.heading-number)は名前の前に空白を挟んで載せる(textContent のままだと「1.1目的」とつながる)。
    const names = path.map((item) => {
      const number = item.box.querySelector(".heading-number");
      const text = (number ? item.box.textContent.slice(number.textContent.length) : item.box.textContent).trim() || "無題の見出し";
      return number ? number.textContent + " " + text : text;
    });
    const next = path.map((item) => item.box.id + (item.fold ? "+" : "")).join("/") + "|" + JSON.stringify(names);
    if (next === key) return;
    key = next;
    const back = (item) => { scrollTo(0, Math.max(0, scrollY + item.box.getBoundingClientRect().top - (topOf() + HEIGHT + 8))); schedule(); };
    // 閉じると中身が縮んで今の位置を見失うので、閉じた見出しへ戻す(Issue #363)。
    fillHeadingPath(bar, path, names, back, null, (item) => { item.fold.open = false; back(item); }, FOLD_ICON);
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  // ページの切り替え(押す操作)・トグルの開閉でも見える見出しが変わる。
  document.addEventListener("click", () => setTimeout(schedule, 0));
  document.addEventListener("toggle", schedule, true);
  schedule();
})();`;
  }

  // 正規化はここ1か所だけ。2か所で書くと、片方だけ新形式に対応して静かにずれる。
  function pagesOf(doc) {
    if (Array.isArray(doc.pages) && doc.pages.length) return doc.pages;
    return [{
      id: newId(),
      title: doc.title || "Untitled",
      blocks: doc.blocks || [],
    }];
  }

  // 見出しの番号・図表の番号・保存HTMLと印刷のページの並びはこの順にする(v253。Issue #105。ユーザー決定「推奨で」。以前は作った順(pagesOf)で、
  // 子ページを後から足すと番号が飛び、印刷の順もページ一覧と違った)。保存する manifest の pages の並びは変えない(作った順のまま。開いたときの先頭ページ・互換のため)。
  function pagesInReadingOrder(doc) {
    const pages = pagesOf(doc);
    if (pages.length < 2) return pages;
    const byId = new Map(pages.map((page) => [page.id, page]));
    const ordered = pagesInTreeOrder(pages).map((id) => byId.get(id)).filter(Boolean);
    const seen = new Set(ordered);
    return [...ordered, ...pages.filter((page) => !seen.has(page))];
  }

  // 文書の名前は先頭ページの題名にする。**文書の題名という別の値は持たない**(各ページが自分の題名を独立して持つ。ユーザー指示)。
  function documentTitleOf(doc) {
    return pageTitleOf(pagesOf(doc)[0]);
  }

  // ---- 題名・名前の候補の並べ方(ユーザー指示「一律で。打った語で始まる題名を先に並べる」。Issue #174 のレビュー) ----
  //   0: 全部一致 → 1: 打った語で始まる → 2: 打った語を(そのままの並びで)含む → 3: 打った語の文字を全部含む(並びは違う)
  // 以前は「含む」だけで元の並びのままだったので、完全に一致する題名が後ろに出ることがあった。
  function queryRank(text, query) {
    const normalize = (value) => String(value || "").normalize("NFKC").toLowerCase();
    const target = normalize(text);
    const needle = normalize(query).trim();
    if (!needle) return 0;
    if (target === needle) return 0;
    if (target.startsWith(needle)) return 1;
    if (target.includes(needle)) return 2;
    const left = [...target];
    const chars = [...needle.replace(/\s+/g, "")];
    const all = chars.every((char) => {
      const at = left.indexOf(char);
      if (at < 0) return false;
      left.splice(at, 1);
      return true;
    });
    return all && chars.length ? 3 : Infinity;
  }

  // maxRank を渡すと、その順位までの候補だけにする(絵文字の候補は 2 =「含む」まで。字がばらばらに入っているだけの名前まで拾うと、
  // 2文字打っただけで何百も合ってしまう。Issue #175)。
  function rankByQuery(items, query, textsOf, { maxRank = 3 } = {}) {
    if (!String(query || "").trim()) return [...items];
    return items
      .map((item, index) => {
        const texts = [].concat(textsOf(item)).filter((value) => value !== undefined && value !== null);
        return { item, index, rank: Math.min(Infinity, ...texts.map((value) => queryRank(value, query))) };
      })
      .filter((entry) => entry.rank <= maxRank)
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((entry) => entry.item);
  }

  // **題名の導出はここだけ**(P25)。エディタの題名欄・目次・ページリンク・保存ファイルの <title> がすべてこれを通る(2か所で書くと、空白だけの題名の扱いなどが片方だけずれる)。
  function pageTitleOf(page) {
    return (page?.title || "").trim() || "Untitled";
  }

  // 保存はページを1つでも落とすと内容が失われるので、**必ず全ページ**を見る。
  function allPageBlocks(doc) {
    return pagesOf(doc).flatMap((page) => blocksInOrder(page.blocks));
  }

  function isSafeId(value) {
    return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
  }

  function newId() {
    return crypto.randomUUID ? crypto.randomUUID() : "p-" + Math.random().toString(36).slice(2);
  }

  // ライセンスの表記(Issue #234)。この HTML に写す Monolio のスクリプト・スタイルは MIT-0(条件なし)で出す。アプリ本体は GPL-3.0-or-later のまま
  // (ユーザー決定 2026-12-13「生成物は、ライセンスが何もないのと同じくらい自由にしたい。会社の文書を取引先に送るときに困らないように」。
  // GPL のままだと、文書を配る人がコピーレフトの条件を気にすることになる)。文書の中身は作った人のもので、このライセンスは及ばないと書き分ける
  // (「ファイル全体が自由に使える」と読まれると、社外秘の文書で困る)。図(Mermaid)の絵があるときは、描いた Mermaid(MIT)の表記を足す
  // (Mermaid の条件なので、こちらで外せない)。
  function portableLicenseNote(hasMermaid) {
    return "License: the scripts and styles in this file come from Monolio (Copyright (C) woodenCaliper) and are licensed under MIT-0 "
      + "(MIT No Attribution, https://spdx.org/licenses/MIT-0.html): anyone may use, copy, modify and distribute them for any purpose, with no conditions. "
      + "The document content itself belongs to its author and is not covered by that license. "
      + "Embedded fonts keep their own licenses: the standard fonts (Noto, STIX Two Math) are under the SIL Open Font License, stated next to them; "
      + "fonts taken from the author's computer are under their makers' licenses. "
      + (hasMermaid ? "Diagram pictures were drawn with Mermaid (MIT License, Copyright (c) 2014 - 2022 Knut Sveidqvist). " : "")
      + "The Monolio app itself is GPL-3.0-or-later; source: https://github.com/woodenCaliper/Monolio\n";
  }
  // ユーザー決定: 「AI の方へ」のような宛先は書かず、構成だけを英語で。読み方・直し方の決まりはファイルに書かず、公開する案内(docs/format/。GitHub Pages)への
  // リンク1行にする(ユーザー決定 2026-10-23: 「ドキュメントはあくまで出力の結果であって指示書ではない」「指示がアップデートされても対応できる」)。
  // リンクを読めない AI のために、構成の事実(中身は JSON だけ・後ろは写し)だけは残す。
  function portableLayoutNote(hasTrash, hasMermaid, hasComments = false) {
    const trashLine = hasTrash
      ? '4. "trash" in the JSON holds deleted pages that can be restored in Monolio; they are not part of the document and are not shown.\n'
      : "";
    // コメントのある文書だけに書く(無い文書の注釈は変えない)。
    const commentLine = hasComments
      ? (hasTrash ? "5" : "4") + '. "comments" in the JSON holds review comments (threads with replies) on blocks or on text; text with a comment carries the thread id in the "comments" mark of its run. They are not shown in the rendered part.\n'
      : "";
    return `<!--
Monolio document (SingleHtmlTechnicalDocument ${VERSION}, saved by Monolio ${APP_VERSION})
File layout:
1. The JSON right below (script element with id "document-manifest") is the document itself: pages, nested blocks, text, tables (formulas), diagram sources, TeX, attachment records. "derived" at its end holds display values computed from it (table results, table/figure numbers, heading numbers); Monolio does not read it and rebuilds it on save.
2. Everything after it renders the same content for viewing in a browser (styles, HTML, diagram pictures, attachment data). Monolio reads the JSON and the attachment data; diagram pictures are used only until the diagrams are redrawn. The rendered part is rebuilt on save.
3. "suggestions" in the JSON holds proposed changes awaiting review; they are not applied to "pages".
${trashLine}${commentLine}Format and editing guide: https://woodencaliper.github.io/Monolio/format/
${portableLicenseNote(hasMermaid)}-->`;
  }

  // ---- ページのゴミ箱(0.8.20。Issue #187) ----
  // 添付の掃除と書体の収集(エディタの allBlocks)だけはゴミ箱のページも数える(数えないと、元に戻したページの添付が消えている)。
  function trashOf(doc) {
    return Array.isArray(doc?.trash) ? doc.trash : [];
  }

  function normalizeTrash(raw) {
    if (!Array.isArray(raw)) return [];
    const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
    const out = [];
    raw.forEach((entry) => {
      const page = entry?.page;
      if (!isObject(page)) return;
      const blocks = (Array.isArray(page.blocks) ? page.blocks : []).filter(isObject);
      const links = (Array.isArray(entry.links) ? entry.links : [])
        .filter((link) => isObject(link) && isSafeId(link.pageId) && isObject(link.block))
        .map((link) => ({ pageId: link.pageId, afterId: isSafeId(link.afterId) ? link.afterId : null, block: { ...link.block, type: "page" } }));
      const cells = (Array.isArray(entry.cells) ? entry.cells : [])
        .filter((cell) => isObject(cell) && isSafeId(cell.pageId) && isSafeId(cell.blockId)
          && Number.isInteger(cell.row) && Number.isInteger(cell.col) && cell.row >= 0 && cell.col >= 0)
        .map(({ pageId, blockId, row, col }) => ({ pageId, blockId, row, col }));
      out.push({
        id: isSafeId(entry.id) ? entry.id : newId(),
        deletedAt: typeof entry.deletedAt === "string" ? entry.deletedAt.slice(0, 40) : "",
        ...(Number.isInteger(entry.index) && entry.index > 0 ? { index: entry.index } : {}),
        page: {
          id: page.id === undefined ? newId() : page.id,
          title: typeof page.title === "string" ? page.title : "Untitled",
          blocks,
          ...(page.locked === true ? { locked: true } : {}),
          ...(page.icon !== undefined ? { icon: page.icon } : {}),
          ...(page.cover !== undefined ? { cover: page.cover } : {}),
        },
        links,
        cells,
      });
    });
    // 項目の id は、エディタが一覧の項目と結ぶ鍵。重なっていたら2つ目からは振り直す。
    const seen = new Set();
    out.forEach((entry) => {
      if (seen.has(entry.id)) entry.id = newId();
      seen.add(entry.id);
    });
    return out;
  }

  function derivedOfBlock(block, options) {
    if (!block || typeof block !== "object") return null;
    const derived = {};
    const target = options.refTargets?.get(block.id);
    if (target && target.kind !== "heading" && target.label) derived.label = target.label;
    const headingNumber = options.headings?.get(block.id);
    if (headingNumber) derived.number = headingNumber;
    if (block.type === "table" && options.tableCellDisplay && Array.isArray(block.rows)) {
      // 本文の表の描画と同じ判定にする(options.isTableFormula。全角の「＝」・先頭の空白も扱う。v226)。
      const isFormula = (text) => (options.isTableFormula ? options.isTableFormula(text) : text.trim().startsWith("="));
      const hasFormula = block.rows.some((row) => Array.isArray(row) && row.some((cell) => isFormula(String((cell && typeof cell === "object" ? cell.text : cell) ?? ""))));
      if (hasFormula) {
        // 数の見せ方(桁区切り・百分率・小数の桁)も通す(v251。Issue #113。§4.31 の「人間に見えるのと同じ値」。以前は生の値で、画面の 25.0% が 0.25 になっていた)。
        derived.values = block.rows.map((row, rowIndex) => (Array.isArray(row) ? row : []).map((cell, cellIndex) => {
          const value = String(options.tableCellDisplay(block, rowIndex, cellIndex) ?? "");
          return cell && typeof cell === "object" && cell.numberFormat ? formatTableNumber(value, cell.numberFormat) : value;
        }));
      }
    }
    if (block.type === "table" && block.tableGroupBy && Array.isArray(block.rows)) {
      const valueOf = (rowIndex, cellIndex) => {
        if (options.tableCellDisplay) return options.tableCellDisplay(block, rowIndex, cellIndex);
        const cell = block.rows[rowIndex]?.[cellIndex];
        return cell && typeof cell === "object" ? cell.text : cell;
      };
      const plan = tableGroupPlan(block, valueOf, tableRowFilter(block, valueOf));
      if (plan) derived.groups = plan.groups.map((group) => ({ value: group.key, rows: group.rows, ...(group.collapsed ? { collapsed: true } : {}) }));
    }
    return Object.keys(derived).length ? derived : null;
  }

  // ---- 保存形式 2.0 の部品(PR3。docs/format-2.0-design.md §3・§4・§6・§7) ----
  // 決まった形(§3.3): 隣り合う同じ印の区切りはつなぐ・空の区切りは書かない・印の無い区切りは文字列・全体が印の無い文字列1つなら文字列。
  // comments はコメント(Issue #185。保存形式 2.5)の id の並び。重なったコメントがあるので1つではなく並び。
  const FORMAT2_MARKS = ["bold", "italic", "underline", "strike", "color", "background", "size", "weight", "font", "link", "comments"];
  const FORMAT2_PARTS = ["ref", "blockLink", "pageLink", "date"];
  const FORMAT2_SIZE_MIN = 6;
  const FORMAT2_SIZE_MAX = 96;
  const FORMAT2_SOURCE_TYPES = new Set(["code", "math", "mermaid", "chart", "diagram"]);
  const FORMAT2_TEXTLESS_TYPES = new Set(["table", "attachment", "page", "divider", "pagebreak", "toc"]);
  const FORMAT2_INLINE_PATTERN = /`([^`\n]+)`|\$\$([^$\n]+?)\$\$/g;

  // rgb() と #rgb は自分で読み、色の名前・hsl() などはブラウザに読ませる。
  let colorProbeContext = null;
  function hexColorOf(value) {
    const text = String(value ?? "").trim();
    if (!text) return "";
    const hex = (parts) => "#" + parts.map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, "0")).join("");
    let match = /^#([0-9a-f]{6})$/i.exec(text);
    if (match) return "#" + match[1].toLowerCase();
    match = /^#([0-9a-f]{3})$/i.exec(text);
    if (match) return "#" + [...match[1]].map((digit) => digit + digit).join("").toLowerCase();
    match = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+)(%?)\s*)?\)$/i.exec(text);
    if (match) {
      if (match[4] !== undefined && Number(match[4]) === 0) return "";
      return hex([match[1], match[2], match[3]].map(Number));
    }
    if (typeof document === "undefined") return "";
    colorProbeContext ||= document.createElement("canvas").getContext("2d");
    if (!colorProbeContext) return "";
    // 読めない値は fillStyle を変えない。2つの目印のどちらでも変わらなければ読めない値。
    const results = ["#010203", "#030201"].map((probe) => {
      colorProbeContext.fillStyle = probe;
      colorProbeContext.fillStyle = text;
      return colorProbeContext.fillStyle;
    });
    if (results[0] === "#010203" && results[1] === "#030201") return "";
    return /^#[0-9a-f]{6}$/.test(results[0]) || /^rgba?\(/i.test(results[0]) ? hexColorOf(results[0]) : "";
  }

  // 外から貼った色も寄せない(パレットの値とちょうど同じ色だけパレットの名前にする。ユーザー決定 2026-10-28)。
  function format2ColorOfCss(value, kind) {
    const hex = hexColorOf(value);
    if (!hex) return "";
    const named = COLOR_PALETTE.find((item) => item[kind] === hex);
    return named ? named.name : hex;
  }

  function normalizeFormat2Color(value, kind) {
    if (typeof value !== "string") return "";
    if (COLOR_PALETTE.some((item) => item.name === value)) return value;
    return /^#[0-9a-f]{6}$/i.test(value) ? format2ColorOfCss(value, kind) : "";
  }

  function cssColorOfFormat2(value, kind) {
    const named = COLOR_PALETTE.find((item) => item.name === value);
    if (named) return named[kind];
    return typeof value === "string" && /^#[0-9a-f]{6}$/.test(value) ? value : "";
  }

  function fontFamilyNames(value) {
    return String(value ?? "").split(",").map((name) => name.trim().replace(/^["']|["']$/g, "").trim().toLowerCase()).filter(Boolean);
  }
  function format2FontOfCss(family, fonts) {
    const names = fontFamilyNames(family);
    if (!names.length || names[0] === FONT_FAMILY_SENTINEL.toLowerCase()) return "";
    const same = (stack) => fontFamilyNames(stack).join(",") === names.join(",");
    if (same(DOCUMENT_FONT_STACKS.serif) || same(OLD_DOCUMENT_FONT_STACKS.serif) || names[0] === "serif") return "serif";
    if (same(DOCUMENT_FONT_STACKS.mono) || same(OLD_DOCUMENT_FONT_STACKS.mono) || names[0] === "monospace") return "mono";
    const font = (Array.isArray(fonts) ? fonts : []).find((item) => item && isSafeId(item.id) && fontFamilyNames(item.family)[0] === names[0]);
    return font ? font.id : "";
  }
  function cssFontOfFormat2(font, fonts) {
    if (font === "serif" || font === "mono") return DOCUMENT_FONT_STACKS[font];
    const entry = (Array.isArray(fonts) ? fonts : []).find((item) => item && item.id === font);
    return entry ? cssFontFamilyValue(entry.family) : "";
  }

  function format2SizeOfCss(value) {
    const match = /^([\d.]+)(px|pt)$/i.exec(String(value ?? "").trim());
    if (!match) return 0;
    const px = Number(match[1]) * (match[2].toLowerCase() === "pt" ? 4 / 3 : 1);
    return Number.isFinite(px) && px > 0 ? Math.max(FORMAT2_SIZE_MIN, Math.min(FORMAT2_SIZE_MAX, Math.round(px))) : 0;
  }

  // 文字の太さ(W1〜W9。2026-12-13 ユーザー指示「Mac の標準のアプリのように W1、W2 という呼び方で」)。100 刻みの 100〜900 に丸める(書体の太さの段がその刻み)。
  // 太字(bold)とは同じ文字に重ねない: 内側の指定が勝つので、読むときに外側を捨てる(保存形式 2.8)。
  function format2WeightOfCss(value) {
    const text = String(value ?? "").trim().toLowerCase();
    const number = text === "bold" ? 700 : text === "normal" ? 400 : Number(text);
    if (!text || !Number.isFinite(number) || number <= 0) return 0;
    return Math.max(100, Math.min(900, Math.round(number / 100) * 100));
  }

  function canonicalFormat2Text(items) {
    const out = [];
    const markKey = (value) => (Array.isArray(value) ? value.join(" ") : value);
    const sameMarks = (a, b) => FORMAT2_MARKS.every((key) => markKey(a[key]) === markKey(b[key]));
    items.forEach((item) => {
      const marks = {};
      FORMAT2_MARKS.forEach((key) => {
        const value = key === "comments" && Array.isArray(item[key]) ? [...new Set(item[key])].sort() : item[key];
        if (Array.isArray(value) && !value.length) return;
        if (value !== undefined && value !== false && value !== "" && value !== 0) marks[key] = value;
      });
      const part = FORMAT2_PARTS.find((key) => item[key] !== undefined);
      if (part) {
        out.push({ [part]: item[part], ...marks });
        return;
      }
      const text = String(item.text ?? "");
      if (!text) return;
      const last = out[out.length - 1];
      if (last && last.text !== undefined && sameMarks(last, marks)) last.text += text;
      else out.push({ text, ...marks });
    });
    const shaped = out.map((item) => (item.text !== undefined && Object.keys(item).length === 1 ? item.text : item));
    if (!shaped.length) return "";
    return shaped.length === 1 && typeof shaped[0] === "string" ? shaped[0] : shaped;
  }

  function format2TextOfInlineHtml(html, ctx = {}) {
    const template = document.createElement("template");
    template.innerHTML = String(html ?? "");
    const items = [];
    const pushText = (value, marks) => {
      const text = String(value ?? "").replaceAll("​", "");
      if (text) items.push({ text, ...marks });
    };
    const walk = (node, marks) => {
      node.childNodes.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) return pushText(child.nodeValue, marks);
        if (child.nodeType !== Node.ELEMENT_NODE) return pushText(child.textContent, marks);
        if (child.classList.contains("inline-math")) return pushText("$$" + inlineMathSource(child) + "$$", marks);
        if (child.classList.contains("figure-ref")) {
          const id = child.getAttribute("data-ref") || "";
          if (!isSafeId(id)) return pushText(child.textContent, marks);
          const part = refKindOf(child) === REF_KIND_BLOCK ? { blockLink: id }
            : ctx.pageIds?.has(id) && !ctx.blockIds?.has(id) ? { pageLink: id } : { ref: id };
          items.push({ ...part, ...marks });
          return;
        }
        if (child.classList.contains("date-mention")) {
          const iso = dateOfMention(child);
          if (isIsoDate(iso)) items.push({ date: iso, ...marks });
          else pushText(child.textContent, marks);
          return;
        }
        const name = child.nodeName;
        const next = { ...marks };
        if (name === "A") {
          const href = safeLinkHref(child.getAttribute("href"));
          if (!href) return pushText(child.textContent, marks);
          next.link = href;
          return walk(child, next);
        }
        if (!INLINE_ALLOWED_TAGS.has(name)) return pushText(child.textContent, marks);
        if (name === "BR") return pushText("\n", marks);
        if (name === "CODE") return pushText("`" + inlineCodeSource(child) + "`", marks);
        if (name === "B" || name === "STRONG") {
          next.bold = true;
          delete next.weight;
        }
        if (name === "I" || name === "EM") next.italic = true;
        if (name === "U") next.underline = true;
        if (name === "S" || name === "STRIKE" || name === "DEL") next.strike = true;
        if (name === "FONT" || (name === "SPAN" && (child.hasAttribute("style") || hasPaletteClass(child)))) {
          // 色は style(rgb()・#rrggbb)でも、1つの形のパレットのクラス(c-red・bg-yellow)でも同じ区切りになる(style が強い)。
          const color = format2ColorOfCss(name === "FONT" ? child.getAttribute("color") || child.style.color : child.style.color || paletteCssOfClass(child, "c-", "text"), "text");
          const background = format2ColorOfCss(child.style.backgroundColor || (name === "SPAN" ? paletteCssOfClass(child, "bg-", "background") : ""), "background");
          const font = format2FontOfCss(name === "FONT" ? child.getAttribute("face") || child.style.fontFamily : child.style.fontFamily, ctx.fonts);
          const size = format2SizeOfCss(child.style.fontSize);
          const weight = name === "SPAN" ? format2WeightOfCss(child.style.fontWeight) : 0;
          if (weight) {
            next.weight = weight;
            delete next.bold;
          }
          if (color) next.color = color;
          if (background) next.background = background;
          if (font) next.font = font;
          if (size) next.size = size;
        }
        if (name === "SPAN") {
          const ids = commentIdsOf(child);
          if (ids.length) next.comments = [...new Set([...(marks.comments || []), ...ids])];
        }
        return walk(child, next);
      });
    };
    walk(template.content, {});
    const last = items[items.length - 1];
    if (last && last.text !== undefined && last.text.endsWith("\n")) last.text = last.text.slice(0, -1);
    return canonicalFormat2Text(items);
  }

  function normalizeFormat2Text(value, ctx = {}) {
    if (typeof value === "string") return value;
    // 数・真偽は文字にする(手で書いた JSON の 12345 を消さない)。
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    if (!Array.isArray(value)) return "";
    const items = [];
    value.forEach((raw) => {
      if (typeof raw === "string") {
        items.push({ text: raw });
        return;
      }
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
      const item = {};
      const part = FORMAT2_PARTS.find((key) => raw[key] !== undefined);
      if (part === "date") {
        if (!isIsoDate(raw.date)) return;
        item.date = raw.date;
      } else if (part) {
        if (!isSafeId(raw[part])) return;
        item[part] = raw[part];
      } else {
        if (typeof raw.text !== "string") return;
        item.text = raw.text;
      }
      ["bold", "italic", "underline", "strike"].forEach((key) => { if (raw[key] === true) item[key] = true; });
      const color = normalizeFormat2Color(raw.color, "text");
      if (color) item.color = color;
      const background = normalizeFormat2Color(raw.background, "background");
      if (background) item.background = background;
      const size = Math.round(Number(raw.size));
      if (raw.size !== undefined && Number.isFinite(size) && size > 0) item.size = Math.max(FORMAT2_SIZE_MIN, Math.min(FORMAT2_SIZE_MAX, size));
      const weight = typeof raw.weight === "number" ? format2WeightOfCss(raw.weight) : 0;
      if (weight && !item.bold) item.weight = weight;
      if (raw.font === "serif" || raw.font === "mono"
        || (isSafeId(raw.font) && (!Array.isArray(ctx.fonts) || ctx.fonts.some((font) => font?.id === raw.font)))) item.font = raw.font;
      const link = safeLinkHref(raw.link);
      if (link) item.link = link;
      const comments = Array.isArray(raw.comments) ? raw.comments.filter(isSafeId) : [];
      if (comments.length) item.comments = comments;
      items.push(item);
    });
    return canonicalFormat2Text(items);
  }

  function appendFormat2Notation(host, text) {
    String(text).split("\n").forEach((line, index) => {
      if (index) host.append(document.createElement("br"));
      let cursor = 0;
      let match;
      FORMAT2_INLINE_PATTERN.lastIndex = 0;
      while ((match = FORMAT2_INLINE_PATTERN.exec(line))) {
        if (match.index > cursor) host.append(line.slice(cursor, match.index));
        host.append(match[1] !== undefined ? inlineMarks.code(match[1]) : inlineMarks.inlineMath(match[2]));
        cursor = match.index + match[0].length;
      }
      if (cursor < line.length) host.append(line.slice(cursor));
    });
  }

  function inlineOfFormat2Text(value, ctx = {}) {
    if (typeof value === "string") return { text: value, html: "" };
    const container = document.createElement("div");
    let text = "";
    (Array.isArray(value) ? value : []).forEach((raw) => {
      const item = typeof raw === "string" ? { text: raw } : raw;
      if (!item || typeof item !== "object") return;
      let host = container;
      const wrap = (element) => {
        host.append(element);
        host = element;
      };
      if (Array.isArray(item.comments) && item.comments.length) wrap(inlineMarks.comment(item.comments));
      if (item.link) wrap(exportLink(item.link));
      const style = {
        color: item.color ? cssColorOfFormat2(item.color, "text") : "",
        background: item.background ? cssColorOfFormat2(item.background, "background") : "",
        family: item.font ? cssFontOfFormat2(item.font, ctx.fonts) : "",
        size: item.size ? item.size + "px" : "",
        weight: item.weight && !item.bold ? String(item.weight) : "",
      };
      if (style.color || style.background || style.family || style.size || style.weight) {
        const span = document.createElement("span");
        copyInlineStyle(span, style);
        paletteClassesOfSpan(span);
        wrap(span);
      }
      [["bold", "b"], ["italic", "i"], ["underline", "u"], ["strike", "s"]].forEach(([key, tag]) => {
        if (item[key]) wrap(document.createElement(tag));
      });
      const part = FORMAT2_PARTS.find((key) => item[key] !== undefined);
      if (part) {
        const mark = part === "date" ? inlineMarks.dateMention(item.date)
          : inlineMarks.figureRef(item[part], part === "blockLink" ? REF_KIND_BLOCK : "", ctx.targets || null);
        host.append(mark);
        text += mark.textContent;
      } else {
        appendFormat2Notation(host, item.text ?? "");
        text += item.text ?? "";
      }
    });
    // 最後の改行の後ろに、見えない <br> をもう1つ足す。足さないと、末尾の <br> 1つは見えないので、行末の Shift+Enter で見えていた空の行が開き直すと消え、次の保存で改行も消えた(Issue #330)。
    if (text.endsWith("\n")) container.append(document.createElement("br"));
    return { text, html: container.innerHTML };
  }

  function format2TextHasParts(value) {
    return Array.isArray(value) && value.some((item) => item && typeof item === "object" && FORMAT2_PARTS.some((key) => item[key] !== undefined));
  }

  function format2CellOf(cell) {
    if (!cell || typeof cell !== "object") return String(cell ?? "");
    if (cell.covered) return null;
    const out = { text: String(cell.text ?? "") };
    const align = tableCellAlign(cell);
    if (align) out.align = align;
    const numberFormat = normalizeNumberFormat(cell.numberFormat);
    if (numberFormat) out.numberFormat = numberFormat;
    const color = format2ColorOfCss(cell.color, "text");
    if (color) out.color = color;
    const background = format2ColorOfCss(cell.background, "background");
    if (background) out.background = background;
    if (typeof cell.link === "string" && cell.link) out.link = cell.link;
    const colSpan = Math.floor(Number(cell.colSpan) || 1);
    const rowSpan = Math.floor(Number(cell.rowSpan) || 1);
    if (colSpan > 1) out.colSpan = colSpan;
    if (rowSpan > 1) out.rowSpan = rowSpan;
    return Object.keys(out).length === 1 ? out.text : out;
  }

  // 表の端を越える値は意味が無く、ループの回数だけが増える(v346)。保存・開く・エディタの表(table-model.js)で同じ決まりにする。
  function tableSpanWithin(value, room) {
    return Math.max(1, Math.min(Math.max(1, room), Math.floor(Number(value) || 1)));
  }

  // 覆う相手のいない covered のセル(古い文書・手で書いた JSON)は、文字だけの普通のセルにする(エディタの表(table-model.js の tableRows)と同じ)。
  function format2RowsOf(rows) {
    const source = (Array.isArray(rows) ? rows : []).map((row) => (Array.isArray(row) ? row : []));
    const hidden = new Set();
    const columnCount = Math.max(0, ...source.map((row) => row.length));
    source.forEach((row, r) => row.forEach((cell, c) => {
      if (!cell || typeof cell !== "object" || cell.covered || hidden.has(r + ":" + c)) return;
      // 結合の広さは表の端まで(tableSpanWithin)。巨大な値(rowSpan: 1e9)で回り続けない(v346)。
      const colSpan = tableSpanWithin(cell.colSpan, columnCount - c);
      const rowSpan = tableSpanWithin(cell.rowSpan, source.length - r);
      for (let dr = 0; dr < rowSpan; dr++) for (let dc = 0; dc < colSpan; dc++) if (dr || dc) hidden.add((r + dr) + ":" + (c + dc));
    }));
    return source.map((row, r) => row.map((cell, c) => {
      if (hidden.has(r + ":" + c)) return null;
      if (cell && typeof cell === "object" && cell.covered) return String(cell.text ?? "");
      return format2CellOf(cell);
    }));
  }

  // 隠れたセル(null)は、覆う左上のセルのミラー({ text, colSpan: 1, rowSpan: 1, covered: true, 書式… })にする(table-model.js の tableRows が作るのと同じ形・同じ鍵の並び)。
  // 覆う相手の無い null は空のセル。
  function rowsOfFormat2(rows) {
    const source = (Array.isArray(rows) ? rows : []).map((row) => (Array.isArray(row) ? row : []));
    const columnCount = Math.max(0, ...source.map((row) => row.length));
    const cells = source.map((row, r) => row.map((cell, c) => {
      if (cell === null) return null;
      const item = cell && typeof cell === "object" ? cell : { text: cell };
      const out = {
        text: String(item.text ?? ""),
        // 結合の広さは表の端まで(v346)。細工した文書の rowSpan: 1e9 で、開くときに固まらない。
        colSpan: tableSpanWithin(item.colSpan, columnCount - c),
        rowSpan: tableSpanWithin(item.rowSpan, source.length - r),
      };
      const color = cssColorOfFormat2(normalizeFormat2Color(item.color, "text"), "text");
      if (color) out.color = color;
      const background = cssColorOfFormat2(normalizeFormat2Color(item.background, "background"), "background");
      if (background) out.background = background;
      const align = tableCellAlign(item);
      if (align) out.align = align;
      const numberFormat = normalizeNumberFormat(item.numberFormat);
      if (numberFormat) out.numberFormat = numberFormat;
      if (typeof item.link === "string" && item.link) out.link = item.link;
      return out;
    }));
    cells.forEach((row, r) => row.forEach((cell, c) => {
      if (!cell) return;
      for (let dr = 0; dr < cell.rowSpan; dr++) {
        for (let dc = 0; dc < cell.colSpan; dc++) {
          if ((dr || dc) && cells[r + dr] && cells[r + dr][c + dc] === null) {
            const mirror = { text: cell.text, colSpan: 1, rowSpan: 1, covered: true };
            ["color", "background", "align", "numberFormat"].forEach((key) => {
              if (cell[key]) mirror[key] = typeof cell[key] === "object" ? { ...cell[key] } : cell[key];
            });
            cells[r + dr][c + dc] = mirror;
          }
        }
      }
    }));
    return cells.map((row) => row.map((cell) => cell || { text: "", colSpan: 1, rowSpan: 1 }));
  }

  // 種類に関係の無い欄(段落に残った listStyle など)は書かない(§10 の 6)。
  function format2BlockOf(block, ctx = {}) {
    const type = String(block.type || "paragraph");
    const out = { id: block.id, type };
    if (FORMAT2_SOURCE_TYPES.has(type)) {
      if (block.text) out.text = String(block.text);
    } else if (!FORMAT2_TEXTLESS_TYPES.has(type)) {
      const text = block.html ? format2TextOfInlineHtml(block.html, ctx) : String(block.text ?? "");
      if (text !== "") out.text = text;
    }
    if (type === "numbered" && NUMBERED_LIST_STYLES.includes(block.listStyle)) out.listStyle = block.listStyle;
    if (type === "todo" && block.checked === true) out.checked = true;
    if ((type === "toggle" || type.startsWith("toggleHeading")) && block.open === false) out.open = false;
    if (type === "callout" && isCalloutIcon(block.icon)) out.icon = block.icon;
    if (type === "code" && CODE_LANGUAGE_IDS.has(block.language)) out.language = block.language;
    if (["table", "mermaid", "chart", "diagram", "attachment"].includes(type) && typeof block.caption === "string" && block.caption) out.caption = block.caption;
    if (type === "table") {
      if (block.tableHeader) out.headerRow = true;
      if (block.tableHeaderColumn) out.headerColumn = true;
      if (Array.isArray(block.tableColumnWidths)) out.columnWidths = block.tableColumnWidths;
      if (Array.isArray(block.tableRowHeights)) out.rowHeights = block.tableRowHeights;
      const maxHeight = tableViewHeight(block);
      if (maxHeight) out.maxHeight = maxHeight;
      out.rows = format2RowsOf(block.rows);
      if (Array.isArray(block.tableFilter) && block.tableFilter.length) {
        out.filter = { columns: block.tableFilter, ...(block.tableFilterJoin === "or" ? { join: "or" } : {}) };
      }
      if (block.tableGroupBy) out.groupBy = block.tableGroupBy;
      // データベースにする前のヘッダー行の控え(headerBefore)は残す(設計 §6 は外す案。外すにはデータベースにしてもヘッダー行を書き換えないエディタの直しが要る)。
      if (block.database && typeof block.database === "object") out.database = block.database;
    }
    if (type === "attachment") {
      if (block.attachmentId !== undefined) out.attachmentId = block.attachmentId;
      if (Number.isFinite(Number(block.imageWidth)) && block.imageWidth !== undefined && block.imageWidth !== "") out.width = Number(block.imageWidth);
      if (["left", "center", "right"].includes(block.imageAlign)) out.align = block.imageAlign;
      if (block.attachmentView === "file") out.display = "file";
      if (block.attachmentView === "read") out.display = "reader";
      const height = tableViewHeight(block);
      if (height) out.height = height;
      if (meshOrientation(block)) out.orientation = meshOrientation(block);
    }
    if (type === "page" && block.pageId !== undefined) out.pageId = block.pageId;
    if (RICH_TEXT_BLOCK_TYPES.has(type)) {
      const names = blockColorNames(block);
      const color = normalizeFormat2Color(names.text, "text");
      if (color) out.color = color;
      const background = normalizeFormat2Color(names.background, "background");
      if (background) out.background = background;
    }
    return out;
  }

  // 値の検査は文字の書式(normalizeFormat2Text)と色だけ。ほかの欄は開くときの無害化(sanitizeImportedContent)が今の名前のまま確かめる。
  function blockOfFormat2(item, ctx = {}) {
    const type = typeof item.type === "string" ? item.type : "paragraph";
    // id の無いブロック(AI が id を付けずに書いた・提案の足すブロック)には新しい id を付ける。形の悪い id は開くときの検査が振り直す。
    const block = { id: item.id === undefined || item.id === null ? newId() : item.id, type };
    if (FORMAT2_SOURCE_TYPES.has(type)) {
      block.text = typeof item.text === "string" ? item.text : typeof item.text === "number" ? String(item.text) : "";
    } else if (FORMAT2_TEXTLESS_TYPES.has(type)) {
      block.text = "";
    } else {
      const text = normalizeFormat2Text(item.text, ctx);
      const inline = inlineOfFormat2Text(text, ctx);
      block.text = inline.text;
      if (inline.html) block.html = inline.html;
      if (format2TextHasParts(text)) ctx.partBlocks?.push({ block, text });
    }
    if (type === "numbered" && NUMBERED_LIST_STYLES.includes(item.listStyle)) block.listStyle = item.listStyle;
    if (type === "todo") block.checked = item.checked === true;
    if ((type === "toggle" || type.startsWith("toggleHeading")) && item.open === false) block.open = false;
    if (type === "callout" && item.icon !== undefined) block.icon = item.icon;
    if (type === "code" && item.language !== undefined) block.language = item.language;
    if (["table", "mermaid", "chart", "diagram", "attachment"].includes(type) && typeof item.caption === "string" && item.caption) block.caption = item.caption;
    if (type === "table") {
      if (item.headerRow === true) block.tableHeader = true;
      if (item.headerColumn === true) block.tableHeaderColumn = true;
      block.rows = rowsOfFormat2(item.rows);
      if (Array.isArray(item.columnWidths)) block.tableColumnWidths = item.columnWidths;
      if (Array.isArray(item.rowHeights)) block.tableRowHeights = item.rowHeights;
      if (item.maxHeight !== undefined) block.viewHeight = item.maxHeight;
      if (item.filter && typeof item.filter === "object" && Array.isArray(item.filter.columns)) {
        block.tableFilter = item.filter.columns;
        if (item.filter.join === "or") block.tableFilterJoin = "or";
      }
      if (item.groupBy !== undefined) block.tableGroupBy = item.groupBy;
      if (item.database && typeof item.database === "object") block.database = item.database;
    }
    if (type === "attachment") {
      if (item.attachmentId !== undefined) block.attachmentId = item.attachmentId;
      if (item.width !== undefined) block.imageWidth = item.width;
      if (item.align !== undefined) block.imageAlign = item.align;
      if (item.display === "file") block.attachmentView = "file";
      if (item.display === "reader") block.attachmentView = "read";
      if (item.height !== undefined) block.viewHeight = item.height;
      if (item.orientation !== undefined) block.meshOrientation = item.orientation;
    }
    if (type === "page" && item.pageId !== undefined) block.pageId = item.pageId;
    if (RICH_TEXT_BLOCK_TYPES.has(type)) {
      const color = normalizeFormat2Color(item.color, "text");
      const background = normalizeFormat2Color(item.background, "background");
      if (color) block.color = color;
      if (background) block.bgColor = background;
    }
    return block;
  }

  function format2BlocksOf(blocks, ctx = {}) {
    // 番号の形(listStyle)は続きの最初の項目だけに書く(設計 §7.3。形は続きの最初の項目で決まるので、ほかの項目の値は見た目に効かない)。
    const runStarts = new Set([...numberedListInfo(blocks).values()].map((item) => item.runStart));
    const emit = (nodes) => nodes.map((node) => {
      if (node.columns) {
        const out = { id: node.group, type: "columns" };
        out.columns = node.columns.map((column) => ({ ...(column.width !== 1 ? { width: column.width } : {}), blocks: emit(column.nodes) }));
        if (node.extraIndent) out.extraIndent = node.extraIndent;
        return out;
      }
      const out = format2BlockOf(node.block, ctx);
      if (out.listStyle && !runStarts.has(node.block.id)) delete out.listStyle;
      if (node.extraIndent) out.extraIndent = node.extraIndent;
      if (node.children.length) out.children = emit(node.children);
      return out;
    });
    return emit(treeNodesOf(blocks));
  }

  function blocksOfFormat2(nodes, ctx = {}) {
    return flatBlocksOfTree(nodes, (node) => blockOfFormat2(node, ctx), ctx);
  }

  // **兄弟の深さの決まり**(保存形式 2.0): 兄弟の見た目の深さ(親の深さ + 1 + extraIndent)は、前の兄弟より深くできない。
  // 前の兄弟より深い兄弟は、平らな並びでは前の兄弟(かその子孫)の子に読まれ、木が元に戻らない(往復で親が変わる。閉じたトグルの中に
  // 隠れることもある)。そのような兄弟は**前の兄弟と同じ深さまで浅くする**(親子は木に書いたとおりに保ち、余分な字下げだけを捨てる)。
  // 段組みは平らな並びで子を持たない(blockTreeOf)ので、後ろの兄弟の深さを縛らない。段組み自身の深さは列の中の一番浅いブロックの深さで、
  // これも前の兄弟より深くできない(深ければ列の中身ごと浅くする)。
  function flatBlocksOfTree(nodes, blockOf, report = null) {
    const out = [];
    const extraOf = (node) => {
      const value = Math.floor(Number(node.extraIndent));
      return Number.isFinite(value) && value > 0 ? value : 0;
    };
    const repaired = () => {
      if (report && typeof report.treeRepairs === "number") report.treeRepairs += 1;
    };
    const visit = (list, parentDepth, column, siblings = { limit: Infinity }) => {
      (Array.isArray(list) ? list : []).forEach((node) => {
        if (!node || typeof node !== "object" || Array.isArray(node)) return;
        const depth = Math.min(MAX_INDENT, parentDepth + 1 + extraOf(node));
        if (node.type === "columns") {
          let columns = (Array.isArray(node.columns) ? node.columns : []).filter((entry) => entry && typeof entry === "object");
          if (columns.length > MAX_COLUMNS) {
            const rest = columns.slice(MAX_COLUMNS - 1).flatMap((entry) => (Array.isArray(entry.blocks) ? entry.blocks : []));
            columns = [...columns.slice(0, MAX_COLUMNS - 1), { ...columns[MAX_COLUMNS - 1], blocks: rest }];
          }
          if (columns.length >= 2 && !column) {
            const group = isSafeId(node.id) ? node.id : newId();
            const start = out.length;
            columns.forEach((entry, index) => visit(entry.blocks, depth - 1, { group, index, width: columnWidthOf(entry.width) }));
            const members = out.slice(start);
            const shallowest = members.length ? Math.min(...members.map((block) => block.indent || 0)) : depth;
            if (shallowest > siblings.limit) {
              const shift = shallowest - siblings.limit;
              members.forEach((block) => {
                const next = (block.indent || 0) - shift;
                if (next > 0) block.indent = next;
                else delete block.indent;
              });
              repaired();
            }
            // 段組みは前の兄弟(とその子孫)を閉じる(平らな並びで、段組みの後ろのブロックは段組みより前のブロックの子に読まれない)。
            // だから段組みの後ろの兄弟は、段組みより前の兄弟の深さに縛られない(Issue #330。以前は縛ったままで、段組みの直後で Tab で
            // 下げたブロックの字下げが、保存して開き直すと消えた)。
            siblings.limit = Infinity;
          } else {
            columns.forEach((entry) => visit(entry.blocks, depth - 1, column, siblings));
          }
          visit(node.children, parentDepth, column, siblings);
          return;
        }
        let at = depth;
        if (at > siblings.limit) {
          at = siblings.limit;
          repaired();
        }
        siblings.limit = Math.min(siblings.limit, at);
        const block = blockOf(node);
        if (at > 0) block.indent = at;
        if (column) {
          block.columnGroup = column.group;
          block.columnIndex = column.index;
          block.columnWidth = column.width;
        }
        out.push(block);
        visit(node.children, at, column);
      });
    };
    visit(nodes, -1, null);
    return out;
  }

  function format2ContextOf(doc) {
    const pages = pagesOf(doc);
    return {
      pageIds: new Set(pages.map((page) => page.id)),
      blockIds: new Set(pages.flatMap((page) => blocksInOrder(page.blocks).map((block) => block?.id))),
      fonts: doc.fonts || [],
    };
  }
  function format2PagesOf(doc) {
    const pages = pagesOf(doc);
    const ctx = format2ContextOf(doc);
    return pages.map((page) => ({
      id: page.id,
      title: page.title,
      ...(page.locked ? { locked: true } : {}),
      ...pageAppearanceFields(page),
      blocks: format2BlocksOf(page.blocks || [], ctx),
    }));
  }

  // 参照の部品の見えている文字は、組み上がった文書から数え直して入れる(見出しの題に参照があると、その文字も数えるので2回数える)。
  function pagesOfFormat2(pages, base = {}, shared = null) {
    const ctx = shared || { fonts: base.fonts || [], partBlocks: [] };
    const out = (Array.isArray(pages) ? pages : []).filter((page) => page && typeof page === "object").map((page) => pageOfFormat2(page, ctx));
    if (!shared) relabelFormat2Parts(ctx, { ...base, pages: out, attachments: base.attachments || [] });
    return out;
  }

  function pageOfFormat2(page, ctx) {
    return {
      id: page.id,
      title: typeof page.title === "string" ? page.title : "Untitled",
      blocks: blocksOfFormat2(page.blocks, ctx),
      ...(page.locked === true ? { locked: true } : {}),
      ...(page.icon !== undefined ? { icon: page.icon } : {}),
      ...(page.cover !== undefined ? { cover: page.cover } : {}),
    };
  }

  function relabelFormat2Parts(ctx, doc) {
    if (!ctx.partBlocks.length) return;
    for (let round = 0; round < 2; round++) {
      const labels = { fonts: ctx.fonts, targets: referenceTargets(doc) };
      ctx.partBlocks.forEach(({ block, text }) => {
        const inline = inlineOfFormat2Text(text, labels);
        block.text = inline.text;
        block.html = inline.html;
      });
    }
  }

  // ---- 保存形式 2.0 の文書(PR4。設計 §7.1・§7.7・§7.8) ----
  function subtreeCountOf(blocks, index) {
    if (index < 0 || index >= blocks.length) return 0;
    const indent = blocks[index].indent || 0;
    const columnGroup = blocks[index].columnGroup || "";
    const columnIndex = blocks[index].columnIndex || 0;
    let end = index + 1;
    while (end < blocks.length) {
      const block = blocks[end];
      if (columnGroup) {
        if ((block.indent || 0) <= indent || (block.columnGroup || "") !== columnGroup || (block.columnIndex || 0) !== columnIndex) break;
        end++;
      } else if (block.columnGroup) {
        const run = columnRun(blocks, end);
        if (run.indent <= indent) break;
        end = run.end;
      } else {
        if ((block.indent || 0) <= indent) break;
        end++;
      }
    }
    return end - index;
  }

  function format2PlaceOf(blocks, target) {
    let place = null;
    const visit = (nodes, parentId, columnsId) => {
      let prev = null;
      for (const node of nodes) {
        if (place) return;
        if (node.columns) {
          node.columns.forEach((column) => { if (!place) visit(column.nodes, null, node.group); });
          prev = node.group;
          continue;
        }
        if (node.block === target) {
          const extra = node.extraIndent ? { extraIndent: node.extraIndent } : {};
          if (prev) place = { after: prev, ...extra };
          else if (parentId) place = { parent: parentId, ...extra };
          else if (columnsId) place = { after: columnsId };
          else place = { ...extra };
          return;
        }
        visit(node.children, node.block.id, columnsId);
        prev = node.block.id;
      }
    };
    visit(blockTreeOf(blocks), null, null);
    return place;
  }

  function flatPlaceOf(blocks, place = {}) {
    const extra = Math.max(0, Math.floor(Number(place.extraIndent)) || 0);
    if (place.after) {
      const index = blocks.findIndex((block) => block?.id === place.after);
      if (index >= 0) {
        const node = treeNodeOf(blocks, blocks[index]);
        const parentDepth = node ? node.depth - node.extraIndent - 1 : (blocks[index].indent || 0) - 1;
        return { index: index + subtreeCountOf(blocks, index), indent: clampIndent(parentDepth + 1 + extra), columnFrom: blocks[index].columnGroup ? blocks[index] : null };
      }
      const first = blocks.findIndex((block) => block?.columnGroup === place.after);
      if (first < 0) return null;
      const run = columnRun(blocks, first);
      const node = treeNodeOf(blocks, null, place.after);
      const parentDepth = node ? node.depth - node.extraIndent - 1 : run.indent - 1;
      return { index: run.end, indent: clampIndent(parentDepth + 1 + extra), columnFrom: null };
    }
    if (place.parent) {
      const index = blocks.findIndex((block) => block?.id === place.parent);
      if (index < 0) return null;
      return { index: index + 1, indent: clampIndent((blocks[index].indent || 0) + 1 + extra), columnFrom: blocks[index].columnGroup ? blocks[index] : null };
    }
    return { index: 0, indent: clampIndent(extra), columnFrom: null };
  }

  function treeNodeOf(blocks, block, groupId = null) {
    let found = null;
    const visit = (nodes) => nodes.forEach((node) => {
      if (found) return;
      if (node.columns) {
        if (groupId && node.group === groupId) found = node;
        else node.columns.forEach((column) => visit(column.nodes));
        return;
      }
      if (block && node.block === block) found = node;
      else visit(node.children);
    });
    visit(blockTreeOf(blocks));
    return found;
  }

  function format2SuggestionsOf(suggestions, ctx) {
    return suggestions.map((suggestion) => ({
      ...suggestion,
      changes: (suggestion.changes || []).map((change) => {
        const { item, descendants, text, html, ...rest } = change;
        if (change.op === "setText") {
          if (typeof html !== "string") return { ...rest, text };
          // 空の html は「書式の無い置き換え」(2.0 の書式の無い並び ["…"] を開くと、こうなる)。文字は text にある
          // (エディタの中の形の決まり。書式の無い文字は html を持たない。以前は空の html から文字を読み、保存し直すと置き換えの文字が消えた)。
          const runs = html ? format2TextOfInlineHtml(html, ctx) : String(text ?? "");
          return { ...rest, text: Array.isArray(runs) ? runs : runs ? [runs] : [] };
        }
        if (change.op === "setCell") return { ...rest, text };
        if (change.op === "insertBlock") {
          const { indent, columnGroup, columnIndex, columnWidth, ...root } = item || {};
          const [node] = format2BlocksOf([root, ...(Array.isArray(descendants) ? descendants : [])], ctx);
          const out = { ...rest, item: node };
          if (!out.after) delete out.after;
          return out;
        }
        return { ...rest };
      }),
    }));
  }

  function suggestionsOfFormat2(raw, ctx) {
    if (!Array.isArray(raw)) return [];
    return raw.filter((suggestion) => suggestion && typeof suggestion === "object").map((suggestion) => ({
      ...suggestion,
      changes: (Array.isArray(suggestion.changes) ? suggestion.changes : []).map((change) => {
        if (!change || typeof change !== "object") return change;
        if (change.op === "setText" && Array.isArray(change.text)) {
          const runs = normalizeFormat2Text(change.text, ctx);
          const holder = { ...change, ...inlineOfFormat2Text(runs, ctx) };
          if (typeof holder.html !== "string" || !holder.html) holder.html = "";
          if (format2TextHasParts(runs)) ctx.partBlocks.push({ block: holder, text: runs });
          return holder;
        }
        if (change.op === "insertBlock" && change.item && typeof change.item === "object" && !Array.isArray(change.item)) {
          const { extraIndent, ...item } = change.item;
          const [root, ...descendants] = blocksOfFormat2([item], ctx);
          if (!root) return { ...change, item: null };
          delete root.indent;
          return { ...change, item: root, ...(descendants.length ? { descendants } : {}) };
        }
        return change;
      }),
    }));
  }

  function format2TrashOf(trash, pages, ctx) {
    return trash.map((entry) => ({
      id: entry.id,
      deletedAt: entry.deletedAt,
      ...(entry.index ? { index: entry.index } : {}),
      page: {
        id: entry.page.id,
        title: entry.page.title,
        ...(entry.page.locked ? { locked: true } : {}),
        ...pageAppearanceFields(entry.page),
        blocks: format2BlocksOf(entry.page.blocks || [], ctx),
      },
      links: (entry.links || []).map((link) => {
        const host = pages.find((page) => page.id === link.pageId);
        const blocks = flatCopiesOf(host?.blocks || []);
        const block = { ...link.block };
        if (block.columnGroup && !blocks.some((item) => item.columnGroup === block.columnGroup)) {
          delete block.columnGroup;
          delete block.columnIndex;
          delete block.columnWidth;
        }
        const at = link.afterId === null || link.afterId === undefined ? 0 : blocks.findIndex((item) => item.id === link.afterId) + 1;
        blocks.splice(link.afterId === null || link.afterId === undefined || at > 0 ? at : blocks.length, 0, block);
        const { extraIndent, ...place } = format2PlaceOf(blocks, block) || {};
        const [node] = format2BlocksOf([{ ...block, indent: 0, columnGroup: undefined }], ctx);
        return { pageId: link.pageId, ...place, block: { ...node, ...(extraIndent ? { extraIndent } : {}) } };
      }),
      cells: entry.cells || [],
    }));
  }

  function trashOfFormat2(raw, pages, ctx) {
    if (!Array.isArray(raw)) return [];
    return raw.filter((entry) => entry && typeof entry === "object" && entry.page && typeof entry.page === "object").map((entry) => ({
      ...entry,
      page: pageOfFormat2(entry.page, ctx),
      links: (Array.isArray(entry.links) ? entry.links : []).filter((link) => link && typeof link === "object" && link.block && typeof link.block === "object").map((link) => {
        const host = pages.find((page) => page.id === link.pageId);
        const blocks = host?.blocks || [];
        const { extraIndent, ...item } = link.block;
        const [block] = blocksOfFormat2([item], ctx);
        const place = flatPlaceOf(blocks, { parent: link.parent, after: link.after, extraIndent }) || { index: blocks.length, indent: 0, columnFrom: null };
        if (place.indent > 0) block.indent = place.indent;
        else delete block.indent;
        if (place.columnFrom) {
          block.columnGroup = place.columnFrom.columnGroup;
          block.columnIndex = place.columnFrom.columnIndex || 0;
          block.columnWidth = columnWidthOf(place.columnFrom.columnWidth);
        }
        return { pageId: link.pageId, afterId: blocks[place.index - 1]?.id ?? null, block };
      }),
    }));
  }

  function attachmentStoreOf(attachments, omitData = false) {
    const data = {};
    // 中身(chunks)の無い添付は書かない(開くときに「読み込めない添付」として外れる。空の中身にすると、壊れた添付が中身0の添付に化ける)。
    if (!omitData) attachments.forEach((attachment) => { if (Array.isArray(attachment.chunks)) data[attachment.id] = attachment.chunks; });
    return { chunkSize: CHUNK_SIZE, data };
  }

  function innerOfFormat2(manifest, store) {
    const fonts = Array.isArray(manifest.fonts) ? manifest.fonts : [];
    const data = store && typeof store.data === "object" && store.data && !Array.isArray(store.data) ? store.data : {};
    const chunkSize = Number.isInteger(store?.chunkSize) && store.chunkSize > 0 ? store.chunkSize : CHUNK_SIZE;
    const attachments = (Array.isArray(manifest.attachments) ? manifest.attachments : [])
      .filter((record) => record && typeof record === "object" && !Array.isArray(record))
      .map((record) => ({
        id: record.id, name: record.name, mime: record.mime, size: record.size, sha256: record.sha256,
        encoding: "base64-chunks", chunkSize,
        chunks: typeof record.id === "string" && Object.prototype.hasOwnProperty.call(data, record.id) ? data[record.id] : undefined,
      }));
    const ctx = { fonts, partBlocks: [], treeRepairs: 0 };
    const pages = pagesOfFormat2(manifest.pages, {}, ctx);
    const trash = trashOfFormat2(manifest.trash, pages, ctx);
    const suggestions = suggestionsOfFormat2(manifest.suggestions, ctx);
    relabelFormat2Parts(ctx, { pages, fonts, attachments, settings: normalizeDocumentSettings(manifest.settings) });
    return {
      manifest: { formatVersion: manifest.formatVersion, pages, fonts, settings: manifest.settings, suggestions, comments: manifest.comments, trash },
      attachmentStore: { attachments },
      treeRepairs: ctx.treeRepairs,
    };
  }

  // ---- 保存形式 1.0 以前のファイルの取り込み(2026-10-29 ユーザー指示「1.0 のファイルを開くときは、自動で 2.0 に変換してほしい」) ----
  // 2.0 の読み込み(innerOfFormat2)とは混ぜない: 呼ぶのは documentOf の1か所だけで、この後は 2.0 と同じ共通の検査(無害化・id の振り直し・平らな並びの決まり・添付の検査)を通る。
  // 保存は常に 2.0 なので、開いただけではファイルを書き換えない。
  // 1.0 を読む道を足す・直すときは、この関数だけを触る(2.0 の読み込みに 1.0 の形の分岐を足さない)。
  function isLegacyFormat(manifest) {
    const version = typeof manifest?.formatVersion === "string" ? manifest.formatVersion.trim() : "";
    return !version || compareFormatVersions(version, "2.0") < 0;
  }

  function innerOfLegacyFormat(source, store, parsed) {
    const manifest = JSON.parse(JSON.stringify(source && typeof source === "object" ? source : {}));
    const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
    // 0.7.0 以前は題名が文書に1つだけなので、それを先頭ページの題名にする。0.8.0 以降は pages[]、それ以前は blocks[](1ページに包む)。
    const title = (typeof manifest.title === "string" && manifest.title) || parsed?.title || "Untitled";
    const pages = Array.isArray(manifest.pages) && manifest.pages.some(isObject)
      ? manifest.pages.filter(isObject).map((page) => ({ ...page, blocks: Array.isArray(page.blocks) ? page.blocks : [] }))
      : [{
        id: newId(),
        title,
        blocks: Array.isArray(manifest.blocks) ? manifest.blocks : [{ id: newId(), type: "paragraph", text: parsed ? readableBodyText(parsed) : "" }],
      }];
    // 0.8.0(Step 1 の版)のファイルは、本当の題名を manifest.title にだけ持ち、先頭ページの題名は "Untitled" のままのことがある。
    // **そのときだけ** manifest.title を先頭ページの題名として採る(0.8.1 以降の manifest.title は先頭ページの題名から導いた値)。
    if (manifest.formatVersion === "0.8.0" && isUntitled(pages[0].title) && !isUntitled(manifest.title)) pages[0].title = manifest.title;
    const trash = Array.isArray(manifest.trash) ? manifest.trash : [];
    const suggestions = Array.isArray(manifest.suggestions) ? manifest.suggestions : [];
    const blocks = [
      ...pages.flatMap((page) => page.blocks),
      ...trash.filter(isObject).flatMap((entry) => [
        ...(Array.isArray(entry.page?.blocks) ? entry.page.blocks : []),
        ...(Array.isArray(entry.links) ? entry.links.filter(isObject).map((link) => link.block) : []),
      ]),
      ...suggestions.filter(isObject).flatMap((suggestion) => (Array.isArray(suggestion.changes) ? suggestion.changes : [])
        .filter((change) => isObject(change) && change.op === "insertBlock")
        .flatMap((change) => [change.item, ...(Array.isArray(change.descendants) ? change.descendants : [])])),
    ].filter(isObject);
    blocks.forEach((block) => {
      delete block.derived;
      const color = normalizeBlockColor(block.color);
      if (color.endsWith(BACKGROUND_SUFFIX) && block.bgColor === undefined) {
        block.bgColor = color.slice(0, -BACKGROUND_SUFFIX.length);
        delete block.color;
      }
    });
    return {
      manifest: {
        formatVersion: typeof manifest.formatVersion === "string" ? manifest.formatVersion : null,
        pages,
        fonts: Array.isArray(manifest.fonts) ? manifest.fonts : [],
        settings: manifest.settings,
        suggestions,
        trash,
      },
      // 1.0 の添付の JSON は { attachments: [{ id, name, mime, size, sha256, encoding, chunkSize, chunks }] }(記録と中身が一緒)。
      attachmentStore: { attachments: Array.isArray(store?.attachments) ? store.attachments : [] },
      treeRepairs: 0,
    };
  }

  function isUntitled(title) {
    const text = String(title || "").trim();
    return !text || text === "Untitled";
  }

  // スクリプト・スタイル・添付やマニフェストの JSON(<script>)・テンプレートは除く。DOMParser の文書は描画しないので innerText が
  // textContent と同じになり、以前はランタイムの JS と添付の base64 まで段落に入っていた。
  function readableBodyText(parsed) {
    const body = parsed.body?.cloneNode(true);
    if (!body) return "";
    body.querySelectorAll("script, style, template, noscript").forEach((node) => node.remove());
    return (body.textContent || "").replace(/[ \t]*\n[ \t\n]*/g, "\n").trim();
  }

  // ---- 保存形式の境目(保存形式 2.0 の PR1。docs/format-2.0-design.md §8・§9) ----
  // manifest(保存HTMLの先頭の JSON。保存形式そのもの)の形を知っているのは、次の関数とその部品だけにする。
  // 境目の外で manifest の形を知っている所(保存HTMLのランタイムが fonts・添付の記録と添付の JSON を読む・AI 向けの注釈の文など)は
  // HANDOVER §4.58・§4.61 に一覧がある。

  // 題名の写し・保存した日時・integrity は書かない(設計 §6)。
  function manifestOf(doc, options = {}) {
    const headings = options.headings || headingNumbers(doc);
    const refTargets = options.refTargets || referenceTargets(doc, figureNumbers(doc), headings);
    const pages = pagesOf(doc);
    const trash = trashOf(doc);
    const ctx = {
      pageIds: new Set([...pages, ...trash.map((entry) => entry.page)].map((page) => page?.id)),
      blockIds: new Set([...pages, ...trash.map((entry) => entry.page)].flatMap((page) => blocksInOrder(page?.blocks).map((block) => block?.id))),
      fonts: doc.fonts || [],
    };
    const settings = normalizeDocumentSettings(doc.settings);
    const suggestions = Array.isArray(doc.suggestions) ? doc.suggestions : [];
    const comments = normalizeComments(doc.comments);
    const fonts = doc.fonts || [];
    // 計算した値は本文のページのブロックだけ(ゴミ箱のページは描かないので、番号も計算の結果も無い)。
    const derived = {};
    pages.forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      const values = derivedOfBlock(block, { ...options, headings, refTargets });
      if (values && isSafeId(block.id)) derived[block.id] = values;
    }));
    return {
      format: FORMAT,
      formatVersion: VERSION,
      // このファイルを作ったアプリ(参考。開くときには使わない)。
      generator: "Monolio " + APP_VERSION,
      ...(settings ? { settings } : {}),
      // 本文。ページを1つでも落とすと内容が失われるため、必ず全ページを載せる。
      pages: format2PagesOf(doc),
      ...(suggestions.length ? { suggestions: format2SuggestionsOf(suggestions, ctx) } : {}),
      ...(comments.length ? { comments } : {}),
      ...(trash.length ? { trash: format2TrashOf(trash, pages, ctx) } : {}),
      ...(fonts.length ? { fonts } : {}),
      attachments: (doc.attachments || []).map(({ id, name, mime, size, sha256 }) => ({ id, name, mime, size, sha256 })),
      // 人間に見えるのと同じ計算した値(開くときには読まない。設計 §5)。
      ...(Object.keys(derived).length ? { derived: { blocks: derived } } : {}),
    };
  }

  // omitAttachmentData: 添付の中身(chunks)を書かない(Issue #220。印刷の枠では画像・フォントをエディタの側から入れるので添付の JSON を読まない。
  // 以前は印刷のたびに全添付の base64 を入れた HTML を作り、置換と解析をかけて捨てていた)。保存には使わない。
  function buildPortableHtml(doc, options = {}) {
    const scriptClose = "<" + "/script>";
    const pages = pagesOf(doc);
    const trash = trashOf(doc);
    const numbers = figureNumbers(doc);
    // 番号と参照の行き先は文書全体で1回だけ数え、ページごとの印の文字は referenceTargetsForPage で引き直す(ページごとに数え直すと、別のページの行き先が引けない)。
    const headings = headingNumbers(doc);
    const refTargets = referenceTargets(doc, numbers, headings);
    const blockLinkTargets = blockLinkTargetIds(doc);
    // 目次ブロックの走査範囲を、そのページのブロックに限るため、ページごとに書き出して連結する。
    const multiPage = pages.length > 1;
    // 被リンク(v341)の一覧の行の行き先(リンクのある所)には錨が要るので、ブロックへのリンクの行き先と同じく包む。
    const backlinksByPage = new Map();
    if (multiPage) {
      pageLinkEdges(doc, { targets: refTargets }).forEach((edge) => {
        if (!backlinksByPage.has(edge.to)) backlinksByPage.set(edge.to, []);
        backlinksByPage.get(edge.to).push(edge);
        if (!refTargets.has(edge.block.id)) blockLinkTargets.add(edge.block.id);
      });
    }
    const blockHtml = pagesInReadingOrder(doc)
      .map((page, index) => {
        const body = renderPortableBlocks(page.blocks || [], doc, { ...options, figureNumbers: numbers, headingNumbers: headings, refTargets: referenceTargetsForPage(refTargets, page.id), blockLinkTargets, tocScope: blocksInOrder(page.blocks || []) });
        if (!multiPage) return body;
        const title = escapeHtml(pageTitleOf(page));
        const heading = renderPortablePageHead(page, title, index === 0 ? "" : "page-title", doc.attachments, renderPortableBacklinks(backlinksByPage.get(page.id), refTargets));
        const path = '<template class="doc-page-path-src">' + renderPortablePagePath(pages, page) + "</template>";
        return '<section class="doc-page" id="' + pageAnchor(page) + '" data-page-id="' + escapeHtml(page.id) + '">'
          + path + heading + body + "</section>";
      })
      .join("");
    // manifest は本文を描いた後に組み立てる(v226)。表は描くときに整う(行の長さをそろえる・結合で隠れたセルを片付ける。table-model.js の tableRows)ので、
    // 先に組み立てると、一度も画面に出していないページの表が整える前の形で書かれ、本文の表示や2回目の保存と食い違った。
    const manifest = manifestOf(doc, { ...options, headings, refTargets });
    options.onManifest?.(manifest);
    const headingPath = hasPathHeadings(pages);
    const hasAudio = /data-attachment-audio=/.test(blockHtml);
    const hasPdf = /data-attachment-pdf=/.test(blockHtml);
    const hasMesh = /data-attachment-mesh=/.test(blockHtml);
    const css = window.DocumentStyle.portableCss({
      multiPage,
      headingPath,
      headingNumbers: headingNumbersOn(doc),
      zoom: /data-attachment-image=|class="doc-chart-canvas/.test(blockHtml),
      pdf: hasPdf,
      mesh: hasMesh,
      blockLink: /class="figure-ref is-block"|class="block-target"/.test(blockHtml),
      backlinks: /class="doc-backlinks"/.test(blockHtml),
      blockColor: / style="--block-(?:fg|bg):|class="[^"]*\bblock-(?:fg|bg)\b/.test(blockHtml),
      paletteColors: paletteColorsUsed(blockHtml),
      audio: hasAudio,
      date: /<time class="date-mention"/.test(blockHtml),
      pageHead: pages.some((page) => pageIconOf(page) || pageCoverOf(page, doc.attachments)),
      documentText: { fontStack: documentFontStack(doc), small: smallTextOn(doc) },
      code: /<span class="tok-/.test(blockHtml),
      math: /class="doc-math /.test(blockHtml),
    });
    const bodyHtml = multiPage
      ? '<div class="doc-app">\n' + renderPortablePageTree(pages) + '\n<div class="doc-view">\n' + PORTABLE_PAGE_BAR
        + '\n<main class="doc-body">\n' + blockHtml + '\n<div class="status" id="status"></div>\n</main>\n</div>\n</div>'
      : '<main class="doc-body">\n' + renderPortablePageHead(pages[0], escapeHtml(documentTitleOf(doc)), "", doc.attachments) + "\n" + blockHtml + '\n<div class="status" id="status"></div>\n</main>';
    const zoomable = /data-attachment-image=|class="doc-chart-canvas/.test(blockHtml);
    const pagesScript = (multiPage ? "\n<script>\n" + portablePagesRuntime() + "\n" + scriptClose : "")
      + (headingPath ? "\n<script>\n" + portableHeadingPathRuntime() + "\n" + scriptClose : "")
      + (zoomable ? "\n<script>\n" + portableZoomRuntime() + "\n" + scriptClose : "");
    return `<!doctype html>
${portableLayoutNote(trash.length > 0, blockHtml.includes('class="doc-chart doc-mermaid"') && blockHtml.includes("doc-mermaid-canvas"), normalizeComments(doc.comments).length > 0)}
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Monolio ${APP_VERSION}">
<title>${escapeHtml(documentTitleOf(doc))}</title>
<script type="application/vnd.single-html-doc.manifest+json" id="document-manifest">
${escapeScriptJson(manifest)}
${scriptClose}
<style>
${css}
</style>
</head>
<body>
${bodyHtml}
<script type="application/vnd.single-html-doc.attachments+json" id="document-attachments">
${escapeScriptJson(attachmentStoreOf(doc.attachments || [], options.omitAttachmentData))}
${scriptClose}
<script>
${portableRuntime({ audio: hasAudio, pdf: hasPdf, figures: zoomable, mesh: hasMesh })}
${scriptClose}${pagesScript}
</body>
</html>`;
  }

  function compareFormatVersions(a, b) {
    const left = String(a ?? "").split(".").map((part) => Number.parseInt(part, 10) || 0);
    const right = String(b ?? "").split(".").map((part) => Number.parseInt(part, 10) || 0);
    for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
      const diff = (left[index] || 0) - (right[index] || 0);
      if (diff) return diff;
    }
    return 0;
  }

  // ---- 提案(suggestions。0.8.14・v240) ----
  const SUGGESTION_OPS = new Set(["setText", "setCell", "insertBlock", "deleteBlock"]);
  const SUGGESTION_RESULTS = new Set(["accepted", "rejected", "partial"]);

  function suggestionText(value, max) {
    return typeof value === "string" ? value.slice(0, max) : "";
  }

  // 行き先の id(block・after・page)はエディタが CSS セレクタへ入れる値なので、安全な形でなければ変更ごと捨てる(v241。P25・v159)。
  function normalizeSuggestionChange(change) {
    if (!change || typeof change !== "object" || !SUGGESTION_OPS.has(change.op)) return null;
    const out = { id: isSafeId(change.id) ? change.id : newId(), op: change.op };
    if (change.op === "insertBlock") {
      const item = change.item;
      if (!item || typeof item !== "object" || typeof item.type !== "string") return null;
      if (change.after && !isSafeId(change.after)) return null;
      if (change.parent && !isSafeId(change.parent)) return null;
      if (change.page && !isSafeId(change.page)) return null;
      const strip = ({ mermaidSvg, chartSvg, derived, columnGroup, columnIndex, columnWidth, indent, ...block }) => ({ ...block, id: isSafeId(block.id) ? block.id : newId() });
      out.item = strip(item);
      const descendants = (Array.isArray(change.descendants) ? change.descendants : [])
        .filter((block) => block && typeof block === "object" && typeof block.type === "string")
        .map((block) => ({ ...strip(block), indent: Math.max(1, clampIndent(block.indent)) }));
      if (descendants.length) out.descendants = descendants;
      out.after = change.after ? change.after : null;
      if (!change.after && change.parent) out.parent = change.parent;
      if (change.page) out.page = change.page;
    } else {
      if (!isSafeId(change.block)) return null;
      out.block = change.block;
    }
    if (change.op === "setCell") {
      const row = Number(change.row);
      const col = Number(change.col);
      if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) return null;
      out.row = row;
      out.col = col;
    }
    if (change.op === "setText" || change.op === "setCell") {
      if (typeof change.text !== "string") return null;
      out.text = change.text.slice(0, 200000);
      if (typeof change.before === "string") out.before = change.before.slice(0, 200000);
      if (change.op === "setText" && typeof change.html === "string") out.html = change.html.slice(0, 400000);
    }
    if (SUGGESTION_RESULTS.has(change.result)) out.result = change.result;
    // 足したブロックの id は、採用済みの追加だけが持つ(足す位置の決め方に使う。採用していない変更に書いてあっても受けない。v242)。
    if (out.op === "insertBlock" && out.result === "accepted" && isSafeId(change.insertedId)) out.insertedId = change.insertedId;
    if (Array.isArray(change.hunkResults)) out.hunkResults = change.hunkResults.map((value) => (SUGGESTION_RESULTS.has(value) ? value : null));
    return out;
  }

  // 開くとき(parsePortableHtml)は、本文のブロックと一緒に直すので sanitize は false にする(一緒でないと、添付の id を付け直したときに、提案のブロックの参照が付け替わらない。v242)。
  function normalizeSuggestions(raw, { sanitize = true } = {}) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    // 提案・変更の id は、エディタが項目と本文の印・仮の行を結ぶ鍵。重なっていたら2つ目からは振り直す(v241)。
    const seen = new Set();
    const unique = (value) => {
      const fresh = seen.has(value) ? newId() : value;
      seen.add(fresh);
      return fresh;
    };
    raw.forEach((suggestion) => {
      if (!suggestion || typeof suggestion !== "object") return;
      const changes = (Array.isArray(suggestion.changes) ? suggestion.changes : []).map(normalizeSuggestionChange).filter(Boolean);
      if (!changes.length) return;
      changes.forEach((change) => { change.id = unique(change.id); });
      const kind = ["human", "ai", "tool"].includes(suggestion.author?.kind) ? suggestion.author.kind : "tool";
      out.push({
        id: unique(isSafeId(suggestion.id) ? suggestion.id : newId()),
        author: { name: suggestionText(suggestion.author?.name, 80) || "名前なし", kind },
        title: suggestionText(suggestion.title, 300),
        reason: suggestionText(suggestion.reason, 4000),
        createdAt: suggestionText(suggestion.createdAt, 40),
        ...(suggestion.status === "done" ? { status: "done" } : {}),
        changes,
      });
    });
    // 足すブロックは、開いたページのブロック・貼り付けのブロックと同じ直しを通す(字下げ・id・図の絵。v241。通さないと、
    // 字下げがマイナスのブロックを採用して保存したとき、保存HTMLでその後ろの本文が消えた)。
    const items = out.flatMap((suggestion) => suggestion.changes.filter((change) => change.op === "insertBlock").flatMap((change) => [change.item, ...(change.descendants || [])]));
    if (sanitize && items.length) sanitizeImportedContent([{ blocks: items }], [], []);
    return out;
  }

  // ---- コメント(Issue #185。保存形式 2.5) ----
  // 文字に付けたコメントの居場所は、本文の文字の印(区切りの comments)が持つ。ここには持たない(文字を動かす・分けるたびに居場所の写しを直さずに済む)。
  // block はブロック全体に付けたコメントだけが持つ。人・AI・道具の誰が書いても同じ形(提案と同じく author.kind で分ける)。
  const COMMENT_TEXT_MAX = 10000;
  function normalizeCommentAuthor(raw) {
    const kind = ["human", "ai", "tool"].includes(raw?.kind) ? raw.kind : "human";
    return { name: suggestionText(raw?.name, 80) || "名前なし", kind };
  }
  function normalizeComments(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const unique = (value) => {
      const fresh = isSafeId(value) && !seen.has(value) ? value : newId();
      seen.add(fresh);
      return fresh;
    };
    const out = [];
    raw.forEach((thread) => {
      if (!thread || typeof thread !== "object" || Array.isArray(thread)) return;
      const messages = (Array.isArray(thread.messages) ? thread.messages : [])
        .filter((message) => message && typeof message === "object" && typeof message.text === "string" && message.text.trim())
        .map((message) => ({
          id: unique(message.id),
          author: normalizeCommentAuthor(message.author),
          createdAt: suggestionText(message.createdAt, 40),
          text: message.text.slice(0, COMMENT_TEXT_MAX),
          ...(typeof message.editedAt === "string" && message.editedAt ? { editedAt: message.editedAt.slice(0, 40) } : {}),
        }));
      if (!messages.length) return;
      // 文字の印が指す id なので、重なっても振り直さない(振り直すと印と離れる)。2つ目からは捨てる。
      if (!isSafeId(thread.id) || seen.has(thread.id)) return;
      seen.add(thread.id);
      out.push({
        id: thread.id,
        ...(isSafeId(thread.block) ? { block: thread.block } : {}),
        ...(typeof thread.quote === "string" && thread.quote ? { quote: thread.quote.slice(0, 300) } : {}),
        ...(thread.resolved === true ? {
          resolved: true,
          ...(typeof thread.resolvedAt === "string" && thread.resolvedAt ? { resolvedAt: thread.resolvedAt.slice(0, 40) } : {}),
          ...(thread.resolvedBy && typeof thread.resolvedBy === "object" ? { resolvedBy: normalizeCommentAuthor(thread.resolvedBy) } : {}),
        } : {}),
        messages,
      });
    });
    return out;
  }

  // manifest はファイルに書いてあるとおりの値(直さない)。
  // 文書の印(#document-manifest)が無い HTML は null。窓に落としたファイルを、開くか添付するかの見分けにも使う(Issue #347。ふつうの HTML は添付のまま)。
  function readPortableHtmlIfDocument(html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const manifestNode = parsed.querySelector("#document-manifest");
    if (!manifestNode) return null;
    const attachmentsNode = parsed.querySelector("#document-attachments");
    const manifest = JSON.parse(manifestNode.textContent);
    const attachmentStore = attachmentsNode ? JSON.parse(attachmentsNode.textContent) : { attachments: [] };
    return { manifest, attachmentStore, parsed };
  }

  function readPortableHtml(html) {
    const read = readPortableHtmlIfDocument(html);
    if (!read) throw new Error("No document manifest found");
    return read;
  }

  function parsePortableHtml(html) {
    const { manifest, attachmentStore, parsed } = readPortableHtml(html);
    return documentOf(manifest, attachmentStore, parsed);
  }

  function manifestTitleOf(manifest) {
    return String(manifest?.pages?.[0]?.title ?? "").trim();
  }

  // 2.0 から保存した日時(createdAt)を書かないので、同じ中身なら同じ印になる(そのときは控えの中身も同じなので、どちらの控えでも正しい)。
  function writtenManifestMark(manifest) {
    return escapeScriptJson(manifest);
  }

  // 保存のあと、書いた HTML を丸ごと読み直さずに比べる元を作るため(Issue #217。以前は 140MB の HTML を DOMParser にかけ、JSON の解析・base64 の検査・SVG の無害化まで走らせていた。約 0.9 秒)。
  function documentFromWrittenManifest(manifest) {
    const copy = JSON.parse(JSON.stringify(manifest));
    return documentOf(copy, { chunkSize: CHUNK_SIZE, data: {} }, null);
  }

  // ---- クリップボードのブロック(境目。v147) ----
  // 形式名は旧名(doc-editor)のまま(版の違うタブの間でもブロックを貼り合えるように。CLAUDE.md の「内部の識別子は変えない」)。
  // blocks は 2.0 の木で書く。読むときは version 1(エディタの中の形のまま)も読む(版の違うタブの間で貼り合えるように)。
  // version は保存形式の版(VERSION)の文字列で書く。新しい版でコピーしたブロックを貼るときに確かめるため(Issue #282。ファイルを開くときの「新しい版の Monolio で作られています」と同じ考え)。
  // 文字列にしても、数として読む公開版 v1.0.0(Number(version) >= 2)はそのまま貼れる。前の版が書いた数の 2 は "2" として比べる。
  const CLIPBOARD_FORMAT = "doc-editor-blocks";
  function clipboardJsonOf(payload, doc = null) {
    const blocks = Array.isArray(payload.blocks) ? payload.blocks : [];
    const ctx = doc ? format2ContextOf(doc) : {
      pageIds: new Set(Object.keys(payload.pageTitles || {})),
      blockIds: new Set(blocks.map((block) => block?.id)),
      fonts: [],
    };
    return JSON.stringify({
      format: CLIPBOARD_FORMAT,
      version: VERSION,
      documentId: payload.documentId,
      blocks: format2BlocksOf(blocks, ctx),
      attachments: payload.attachments,
      pageTitles: payload.pageTitles,
    });
  }

  // **外から来た値なので信用しない**: 形を確かめ、開いたファイルと同じ無害化(sanitizeImportedContent)を通す。
  function clipboardPayloadOf(json, doc = null) {
    if (!json) return null;
    let payload;
    try {
      payload = JSON.parse(json);
    } catch {
      return null;
    }
    if (payload?.format !== CLIPBOARD_FORMAT || !Array.isArray(payload.blocks) || !payload.blocks.length) return null;
    const blocks = Number(payload.version) >= 2
      ? blocksOfFormat2(payload.blocks, { fonts: doc ? doc.fonts || [] : undefined, targets: doc ? referenceTargets(doc) : null, partBlocks: [] })
        .filter((block) => block && typeof block === "object" && typeof block.type === "string")
      : payload.blocks.filter((block) => block && typeof block === "object" && typeof block.type === "string");
    if (!blocks.length) return null;
    const attachments = Array.isArray(payload.attachments) ? payload.attachments.filter((item) => item && typeof item === "object") : [];
    sanitizeImportedContent([{ blocks }], [], attachments);
    const pageTitles = payload.pageTitles && typeof payload.pageTitles === "object" ? payload.pageTitles : {};
    const documentId = typeof payload.documentId === "string" ? payload.documentId : "";
    const newer = compareFormatVersions(String(payload.version ?? ""), VERSION) > 0;
    return { blocks, attachments, pageTitles, documentId, ...(newer ? { newerVersion: String(payload.version) } : {}) };
  }

  // manifest はその場で書き換えない(innerOfFormat2 が新しく組む)。
  // **開くときの検査を足すときは、この共通の道に足す**(図の絵を本文から拾う・無害化・id の振り直し・平らな並びの決まりが通る所)。
  function documentOf(source, store, parsed) {
    if (isLegacyFormat(source)) return documentOfLegacyFormat(source, store, parsed);
    return documentOfInner(innerOfFormat2(source, store), parsed);
  }

  // **2.0 に変換してから、2.0 のファイルとして開く**(2026-10-29): 開いた文書は、変換した 2.0 のファイルを開いたのと同じ形になる(保存して開き直しても同じ。
  // 外での書き換えの見張りが、2.0 で書いたファイルと比べても、同じ中身なら違いが出ない)。表を整えるのも保存と同じ書き出し(buildPortableHtml)を通す。
  function documentOfLegacyFormat(source, store, parsed) {
    const imported = documentOfInner(innerOfLegacyFormat(source, store, parsed), parsed);
    const { formatVersion, treeRepairs, ...inner } = imported;
    let manifest = null;
    buildPortableHtml(inner, { omitAttachmentData: true, onManifest: (value) => { manifest = value; } });
    const converted = documentOfInner(innerOfFormat2(JSON.parse(JSON.stringify(manifest)), attachmentStoreOf(inner.attachments)), parsed);
    // 図の絵(chartSvg・mermaidSvg)は manifest に書かないので、取り込んだときの絵を同じ id のブロックへ写す(0.8.8 以前は絵を manifest に持ち、
    // 元の本文には無い。描き直せるものだが、開いた直後に空にしない)。
    const pictures = new Map();
    imported.pages.forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      if (block.chartSvg !== undefined || block.mermaidSvg !== undefined) pictures.set(block.id, block);
    }));
    converted.pages.forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      const from = pictures.get(block.id);
      if (!from || from.type !== block.type) return;
      if (block.type === "chart" && block.chartSvg === undefined && from.chartSvg !== undefined) block.chartSvg = from.chartSvg;
      if (block.type === "mermaid" && block.mermaidSvg === undefined && from.mermaidSvg !== undefined) block.mermaidSvg = from.mermaidSvg;
    }));
    // 開いた版は元のファイルの版(新しい版の注意は出さない。2.0 より前なので)。
    return { ...converted, formatVersion, legacyImport: { formatVersion } };
  }

  function documentOfInner({ manifest, attachmentStore, treeRepairs }, parsed) {
    // ページが1つも無い文書は、空のページを1つ持たせる(エディタは文書に必ずページがある前提)。
    const pages = manifest.pages.length
      ? manifest.pages.map((page) => ({
        id: page.id || newId(),
        title: page.title || "Untitled",
        blocks: page.blocks || [],
        ...(page.locked === true ? { locked: true } : {}),
        ...(page.icon !== undefined ? { icon: page.icon } : {}),
        ...(page.cover !== undefined ? { cover: page.cover } : {}),
      }))
      : [{ id: newId(), title: "Untitled", blocks: [] }];
    // 取り出しは XML の書き方で(HTML の outerHTML だと &nbsp; などの名前付きの文字がそのまま残り、無害化が XML として読めずに絵が消える)。
    const bodySvgs = new Map();
    const serializer = parsed ? new XMLSerializer() : null;
    parsed?.querySelectorAll("[data-svg-for]").forEach((node) => {
      const svg = node.querySelector(":scope > svg");
      if (svg && !bodySvgs.has(node.getAttribute("data-svg-for"))) bodySvgs.set(node.getAttribute("data-svg-for"), serializer.serializeToString(svg));
    });
    pages.forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      if (!block || typeof block !== "object") return;
      const svg = bodySvgs.get(block.id);
      if (!svg) return;
      if (block.type === "chart" && block.chartSvg === undefined) block.chartSvg = svg;
      if (block.type === "mermaid" && block.mermaidSvg === undefined) block.mermaidSvg = svg;
    }));
    const fonts = manifest.fonts || [];
    // 添付は物(オブジェクト)だけを受ける(null などが混ざると、下の検査で落ちて「開けませんでした」になる)。
    const attachments = (Array.isArray(attachmentStore.attachments) ? attachmentStore.attachments : [])
      .filter((attachment) => attachment && typeof attachment === "object");
    // 足すブロックは本文のブロックと一緒に直す(添付の id の付け直しが提案のブロックにも届く。ブロックの id が本文と重なれば振り直す。v242)。
    const suggestions = normalizeSuggestions(manifest.suggestions, { sanitize: false });
    const suggestionItems = suggestions.flatMap((suggestion) => suggestion.changes.filter((change) => change.op === "insertBlock").flatMap((change) => [change.item, ...(change.descendants || [])]));
    // ゴミ箱は本文のページと一緒に直す(ページ・ブロックの id が本文と重なれば振り直し、添付の id の付け直しも届く)。本文のページを先に並べるので、重なったときに振り直されるのはゴミ箱の側。
    const trash = normalizeTrash(manifest.trash);
    const trashLinks = trash.flatMap((entry) => entry.links.map((link) => link.block));
    sanitizeImportedContent([
      ...pages,
      ...trash.map((entry) => entry.page),
      ...(trashLinks.length ? [{ blocks: trashLinks }] : []),
      ...(suggestionItems.length ? [{ blocks: suggestionItems }] : []),
    ], fonts, attachments);
    trash.forEach((entry) => {
      // 外したリンクはそのページへのリンク(ページの id を振り直したときも、ここで合わせる)。
      entry.links.forEach((link) => { link.block.pageId = entry.page.id; });
    });
    // 開いていないページ・ゴミ箱のページにも平らな並びの決まり(normalizeBlockTree)を通す(エディタは開いたページだけを描くときに直すので、通さないと開かずに保存したページだけ形が違った)。
    // 決まりを通した平らな並びを、ここで木にする(エディタの中の文書は木)。読み込みの途中は平らな並びで行い、最後に1回だけ木へ(兄弟の深さの決まり・段組みの決まりが木 ⇄ 平らの1対1を守る)。
    [...pages, ...trash.map((entry) => entry.page)].forEach((page) => { page.blocks = treeOfFlatBlocks(normalizeBlockTree(page.blocks || [])); });
    dropUnreadableAttachments(attachments);
    [...pages, ...trash.map((entry) => entry.page)].forEach((page) => normalizePageAppearance(page, attachments));
    let settings = normalizeDocumentSettings(manifest.settings);
    // 2.7 より前のアプリは書体を丸ごと入れていた。その文書は「丸ごと」の設定で開く(保存し直しただけで書体が一部に減り、
    // 開いた先で続きが書けなくなるのを防ぐ。ユーザー決定 2026-12-13。Issue #400)。2.7 からは、丸ごとでない書体には subset が付く。
    const savedBefore27 = typeof manifest.formatVersion !== "string" || compareFormatVersions(manifest.formatVersion, "2.7") < 0;
    if (savedBefore27 && fonts.some((font) => font?.attachmentId && !font.subset) && settings?.fontEmbed !== "full") {
      settings = { ...(settings || {}), fontEmbed: "full" };
    }
    const comments = normalizeComments(manifest.comments);
    // 文書の題名は返さない(持たない)。返すと doc に3つ目の題名が入り、どこからも編集されずに残る。
    return {
      pages,
      // どのページを開くかは UI 状態なので返さない(エディタ側が先頭ページへ落とす)。
      fonts,
      attachments,
      ...(settings ? { settings } : {}),
      ...(suggestions.length ? { suggestions } : {}),
      ...(comments.length ? { comments } : {}),
      ...(trash.length ? { trash } : {}),
      formatVersion: typeof manifest.formatVersion === "string" ? manifest.formatVersion : null,
      ...(treeRepairs ? { treeRepairs } : {}),
    };
  }

  // 中身(chunks)を読めない添付を外す(v221)。chunks が無い・base64 でない添付を開くと、エディタの描画(画像の表示)で
  // 落ちて「開けませんでした」と出るのに文書は差し替わっていて、保存も入力もできない状態になった。画像でない添付は
  // 開けても、保存の前の検査で落ちて黙って保存できなかった。外した添付を使うブロックは「Missing attachment」と出る
  // (黙って消さない)。ファイルを開くときだけ行う: 貼り付け(クリップボード)の添付はもともと中身を持たない。
  function dropUnreadableAttachments(attachments) {
    for (let index = attachments.length - 1; index >= 0; index--) {
      if (!isReadableAttachment(attachments[index])) attachments.splice(index, 1);
    }
  }

  function isReadableAttachment(attachment) {
    if (!Array.isArray(attachment.chunks)) return false;
    return attachment.chunks.every((chunk) => {
      if (typeof chunk !== "string") return false;
      // 保存した形(btoa の出力)はこれで通る。通らないもの(空白入りなど)は、読む関数(atob)が受けるかで決める。
      if (chunk.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(chunk)) return true;
      try {
        atob(chunk);
        return true;
      } catch {
        return false;
      }
    });
  }

  // 字下げの上限は文書全体で1つにする(v259。Issue #139。ユーザー決定「20で統一」)。以前は Tab が 6 段・開くときが 20 段・貼り付けとドラッグは上限なしで
  // ばらばらだったので、21 段以上を作って保存すると、開き直したときに 20 段へ切り詰められて親子の形が変わった。
  const MAX_INDENT = 20;
  function clampIndent(value) {
    const level = Math.floor(Number(value));
    return Number.isFinite(level) ? Math.max(0, Math.min(MAX_INDENT, level)) : 0;
  }

  // 段組みの列の数の上限(v262。Issue #142。ユーザー決定「8」。以前は 3)。上限より右の列の中身は最後の列の下に並べ、文字は消さない。
  const MAX_COLUMNS = 8;

  // ---- 平らな並びの決まり(保存形式 2.0 の PR2。docs/format-2.0-design.md §4.2 の不変条件) ----
  // エディタの中の平らな並び(字下げ・段組みの印)が、保存形式 2.0 の木(blockTreeOf)と1対1に対応するための決まり。
  //   1. 字下げは 0〜MAX_INDENT(20)段の整数。**字下げを飛ばすこと(0 段の次に 3 段)は許す**(ユーザー決定 2026-10-28。Tab の動きは変えない)。木では extraIndent で表す(§4.3)。
  //   2. 段組みの組のブロックは続いて並び、列の順に並ぶ。列は 2〜MAX_COLUMNS(8)。列が1つだけの組は段組みを外す。
  //      列の幅は列の全員で同じ値(列の最初のブロックの値)。段組みの中の段組みは、平らな並びでは書けない(印が1組だけ)。
  function normalizeBlockTree(blocks) {
    if (!Array.isArray(blocks)) return blocks;
    blocks.forEach((block) => {
      if (!block || typeof block !== "object" || block.indent === undefined) return;
      const level = clampIndent(block.indent);
      if (level === block.indent) return;
      if (level > 0) block.indent = level;
      else delete block.indent;
    });
    normalizeColumnLayouts(blocks);
    return blocks;
  }

  function normalizeColumnLayouts(blocks) {
    const clear = (block) => {
      delete block.columnGroup;
      delete block.columnIndex;
      delete block.columnWidth;
    };
    const groupIds = [...new Set(blocks.map((block) => block?.columnGroup).filter(Boolean))];
    groupIds.forEach((groupId) => {
      let entries = blocks
        .map((block, index) => ({ block, index }))
        .filter((entry) => entry.block?.columnGroup === groupId);
      const columns = [...new Set(entries.map((entry) => entry.block.columnIndex || 0))].sort((a, b) => a - b);
      if (columns.length < 2) {
        entries.forEach(({ block }) => clear(block));
        return;
      }
      const columnMap = new Map();
      columns.forEach((columnIndex, index) => columnMap.set(columnIndex, Math.min(index, MAX_COLUMNS - 1)));
      const widths = new Map();
      entries.forEach(({ block }) => {
        const columnIndex = columnMap.get(block.columnIndex || 0) || 0;
        if (!widths.has(columnIndex)) widths.set(columnIndex, columnWidthOf(block.columnWidth));
        block.columnIndex = columnIndex;
      });
      entries.forEach(({ block }) => {
        block.columnWidth = widths.get(block.columnIndex || 0) || 1;
      });
      const firstIndex = Math.min(...entries.map((entry) => entry.index));
      entries = entries.sort((a, b) => (a.block.columnIndex || 0) - (b.block.columnIndex || 0) || a.index - b.index);
      for (let index = blocks.length - 1; index >= 0; index--) {
        if (blocks[index]?.columnGroup === groupId) blocks.splice(index, 1);
      }
      blocks.splice(firstIndex, 0, ...entries.map((entry) => entry.block));
    });
    return blocks;
  }

  // **外から来た内容は信用しない**。開いたファイル(parsePortableHtml)と、クリップボードから貼り付けたブロック(v147)の両方がここを通る
  // (入口ごとに書くと、片方だけ無害化が抜ける。P25)。その場で書き換える。
  function sanitizeImportedContent(pages, fonts, attachments) {
    // chartSvg は保存HTMLにそのまま載るので無害化する。**全ページに対して**行う(現在ページだけだと、
    // 他ページの細工が生き残る)。
    pages.forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      if (block && block.attachmentView !== undefined && !(block.type === "attachment" && ["file", "read"].includes(block.attachmentView))) delete block.attachmentView;
      if (block && block.meshOrientation !== undefined) {
        const orientation = block.type === "attachment" ? meshOrientation(block) : "";
        if (orientation) block.meshOrientation = orientation;
        else delete block.meshOrientation;
      }
      // 種類は問わない(番号付きから別の種類へ変えても値は残し、戻したら効く。開き直しで消すと、画面と開き直した文書で形が変わるため)。
      if (block && block.listStyle !== undefined && !NUMBERED_LIST_STYLES.includes(block.listStyle)) delete block.listStyle;
      // 種類と文字は文字列に直す(v244)。文字列でないと、開けたあと、まだ描いていないページへ移ったときに描画が例外で止まった
      // (type.startsWith・text.slice)。種類が無い・分からない形のブロックは段落として受ける。
      if (block && typeof block === "object") {
        if (typeof block.type !== "string") block.type = "paragraph";
        if (block.text != null && typeof block.text !== "string") block.text = typeof block.text === "object" ? "" : String(block.text);
        // 種類は問わずに値だけ見る(新しい版の種類の値も残す。描くのは色を持てる種類だけ)。
        if (block.color !== undefined && !normalizeBlockColor(block.color)) delete block.color;
        if (block.bgColor !== undefined && !normalizeBlockColor(block.bgColor)) delete block.bgColor;
        if (block.icon !== undefined && !isCalloutIcon(block.icon)) delete block.icon;
        // 種類は問わない(番号の形と同じ。コードから別の種類へ変えても値は残し、コードへ戻したら効く)。
        if (block.language !== undefined && !CODE_LANGUAGE_IDS.has(block.language)) delete block.language;
      }
      if (block && block.tableRowHeights !== undefined) {
        const heights = block.type === "table" ? normalizeTableRowHeights(block.tableRowHeights, (block.rows || []).length) : null;
        if (heights) block.tableRowHeights = heights;
        else delete block.tableRowHeights;
      }
      if (block && (block.tableFilter !== undefined || block.tableFilterJoin !== undefined)) {
        const filters = block.type === "table" && Array.isArray(block.rows)
          ? normalizeTableFilter(block.tableFilter, block.rows.reduce((most, row) => Math.max(most, Array.isArray(row) ? row.length : 0), 0)) : [];
        if (filters.length) block.tableFilter = filters;
        else delete block.tableFilter;
        if (filters.length && normalizeTableFilterJoin(block.tableFilterJoin) === "or") block.tableFilterJoin = "or";
        else delete block.tableFilterJoin;
      }
      if (block && block.tableGroupBy !== undefined) {
        const groupBy = block.type === "table" && Array.isArray(block.rows)
          ? normalizeTableGroupBy(block.tableGroupBy, block.rows.reduce((most, row) => Math.max(most, Array.isArray(row) ? row.length : 0), 0)) : null;
        if (groupBy) block.tableGroupBy = groupBy;
        else delete block.tableGroupBy;
      }
      if (block && block.viewHeight !== undefined) {
        const height = tableViewHeight(block);
        if (height && (block.type === "table" || block.type === "attachment")) block.viewHeight = height;
        else delete block.viewHeight;
      }
      if (block && block.type === "chart" && block.chartSvg !== undefined) {
        block.chartSvg = sanitizeChartSvg(block.chartSvg);
      }
      // Mermaid の図の SVG も同じ(v194)。種類を問わず mermaidSvg を持っていれば無害化する(種類を書き換えて
      // 素通りさせられないように。今は mermaid 以外のブロックは使わない値)。
      if (block && block.mermaidSvg !== undefined) {
        block.mermaidSvg = sanitizeMermaidSvg(block.mermaidSvg);
      }
    }));
    // 添付の ID は HTML の属性に書き出す値(v144)。エディタが作る ID(UUID か "b-…")と同じ文字だけなら
    // 残し、それ以外は新しい ID に振り直して、**全ページのブロックと埋め込みフォントからの参照も同じ
    // 対応表で付け替える**(付け替えないと、添付がどのブロックからも見えなくなり、次の掃除で消える)。
    const renamed = new Map();
    attachments.forEach((attachment) => {
      if (isSafeId(attachment.id)) return;
      const fresh = newId();
      renamed.set(attachment.id, fresh);
      attachment.id = fresh;
    });
    if (renamed.size) {
      pages.forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
        if (block && renamed.has(block.attachmentId)) block.attachmentId = renamed.get(block.attachmentId);
      }));
      pages.forEach((page) => {
        const cover = page?.cover;
        if (cover && typeof cover === "object" && renamed.has(cover.attachmentId)) page.cover = { ...cover, attachmentId: renamed.get(cover.attachmentId) };
      });
      fonts.forEach((font) => {
        if (font && renamed.has(font.attachmentId)) font.attachmentId = renamed.get(font.attachmentId);
      });
    }
    sanitizeStructureIds(pages);
    // 字下げは 0〜MAX_INDENT の整数に直す(v227)。マイナスだと保存HTMLでその後ろの本文が消え、極端な値だと画面からはみ出した。
    pages.forEach((page) => blocksInOrder(page.blocks).forEach((block) => {
      if (!block || block.indent === undefined) return;
      const level = Math.floor(Number(block.indent));
      if (!Number.isFinite(level) || level <= 0) delete block.indent;
      else block.indent = clampIndent(level);
    }));
  }

  // ページの id・ブロックの id・段組みの組の id(columnGroup)も、エディタが CSS セレクタ(data-id など)や HTML の
  // 属性へ連結する値(v159。添付の id と同じ扱い)。細工した id(例 x"],[data-id="y)だと要素の検索が落ちたり、別の
  // ブロックに操作が効いたりする。**安全な形でない id と、文書の中で重複した id は新しい id に振り直し、参照を同じ
  // 対応表で付け替える**:
  //   - ページの id ← ページのリンクのブロックの pageId
  //   - ブロックの id ← グラフの table(id="…")
  //   - 段組みの組の id は組の全員で共有する値なので、同じ値は同じ新しい id へ(重複は正常)
  //   - 段組みの列の番号(columnIndex)も data-column-index のセレクタに入る。0 以上の整数でない値は、組の中で
  //     使われていない番号へ振り直す(同じ値は同じ番号へ。0 に丸めると、別の列が1つにまとまってしまう)
  // 重複した id の2つ目以降は新しい id にするが、参照は1つ目を指したまま(どちらを指すつもりかは分からない)。
  // 貼り付けの入れ物(ページの id を持たない)はページの検査を飛ばす。
  function sanitizeStructureIds(pages) {
    const renameAll = (items, read, write) => {
      const renamed = new Map();
      const seen = new Set();
      items.forEach((item) => {
        const value = read(item);
        if (value === undefined) return;
        if (!isSafeId(value)) {
          if (renamed.has(value)) {
            write(item, newId());
          } else {
            const fresh = newId();
            renamed.set(value, fresh);
            write(item, fresh);
          }
        } else if (seen.has(value)) {
          write(item, newId());
        }
        seen.add(read(item));
      });
      return renamed;
    };
    const pageRenamed = renameAll(pages.filter(Boolean), (page) => page.id, (page, value) => { page.id = value; });
    const blocks = pages.flatMap((page) => blocksInOrder(page?.blocks).filter((block) => block && typeof block === "object"));
    const blockRenamed = renameAll(blocks, (block) => block.id, (block, value) => { block.id = value; });
    const groupRenamed = new Map();
    blocks.forEach((block) => {
      if (block.columnGroup === undefined || block.columnGroup === null || isSafeId(block.columnGroup)) return;
      if (!groupRenamed.has(block.columnGroup)) groupRenamed.set(block.columnGroup, newId());
      block.columnGroup = groupRenamed.get(block.columnGroup);
    });
    const validIndex = (value) => Number.isInteger(value) && value >= 0 && value < 1000;
    const nextFree = new Map();
    const indexRenamed = new Map();
    blocks.forEach((block) => {
      if (!block.columnGroup || validIndex(block.columnIndex)) return;
      nextFree.set(block.columnGroup, nextFree.get(block.columnGroup) ?? Math.max(-1, ...blocks
        .filter((item) => item.columnGroup === block.columnGroup && validIndex(item.columnIndex))
        .map((item) => item.columnIndex)) + 1);
    });
    blocks.forEach((block) => {
      if (block.columnIndex === undefined || validIndex(block.columnIndex)) return;
      if (!block.columnGroup) {
        delete block.columnIndex;
        return;
      }
      const key = block.columnGroup + "\u0000" + String(block.columnIndex);
      if (!indexRenamed.has(key)) {
        indexRenamed.set(key, nextFree.get(block.columnGroup));
        nextFree.set(block.columnGroup, nextFree.get(block.columnGroup) + 1);
      }
      block.columnIndex = indexRenamed.get(key);
    });
    blocks.forEach((block) => {
      if (block.type === "page" && pageRenamed.has(block.pageId)) block.pageId = pageRenamed.get(block.pageId);
      if (block.type === "chart" && blockRenamed.size) block.text = retargetChartTables(block.text, blockRenamed);
    });
  }

  function retargetChartTables(text, renamed) {
    return String(text || "").split("\n").map((line) => line.replace(
      /^(\s*table\s*\(\s*id\s*=\s*")([^"]*)("\s*\)\s*)$/i,
      (whole, head, oldId, tail) => (renamed.has(oldId) ? head + renamed.get(oldId) + tail : whole),
    )).join("\n");
  }

  // ---- 数式の焼き込み ----
  // TeX → MathML の変換は tex-math.js の1つ(Issue #207。このファイルより前に読む)。
  const { texToMathML } = window.TexMath;

  // インライン数式の焼き込み。MathML は data-tex(ソース)から都度作り直すため、
  // 開いた文書由来の MathML をそのまま信用しない。
  function renderInlineMathHtml(tex) {
    const source = String(tex ?? "");
    const math = texToMathML(source, false);
    if (!math) {
      return '<span class="inline-math math-error" data-tex="' + escapeHtml(source) + '">'
        + escapeHtml("$$" + source + "$$") + "</span>";
    }
    return '<span class="inline-math" data-tex="' + escapeHtml(source) + '">' + math + "</span>";
  }

  // ---- 数式のブロックの中身(Issue #268 の 5。HANDOVER §4.57) ----
  // できなければ TeX をそのまま、改行を保って枠に出す(以前はエディタだけ1行に詰めて出し、改行が消えて読みにくかった。保存HTMLの形にそろえた。
  // 2026-10-29 ユーザー決定)。以前の保存HTMLは、空の数式にも中身の無い誤りの枠を出していた。
  function mathBlockHtml(tex) {
    const text = String(tex || "");
    if (!text.trim()) return "";
    // 文字を枠(横にスクロールする)の直下に置かず span で包む。直下の文字は不透明な背景の上に置けない(Issue #384。document-style.js の fillScrolled)。
    return texToMathML(text, true) || '<pre class="math-error"><span>' + escapeHtml(text) + "</span></pre>";
  }

  function renderPortableMath(block) {
    return '<div class="doc-math math-block">' + mathBlockHtml(block.text) + "</div>";
  }

  // ---- Markdown の書き出しと読み込み(Issue #192) ----
  // markdown.js に分けた(Issue #207 の4回目)。このファイルの窓口(window.SingleHtmlFormat)の関数を使うので、このファイルの後に読む。

  return {
    // markdown.js が使う(Issue #207 の4回目)。
    isHeadingType,
    headingRefTitle,
    FORMAT,
    VERSION,
    format2WeightOfCss,
    APP_VERSION,
    CHUNK_SIZE,
    RICH_TEXT_BLOCK_TYPES,
    EDITOR_UNIFIED_TYPES,
    renderEditorBlock,
    columnWidthOf,
    columnGridTemplate,
    renderEditorCaption,
    portableBlockHtmlOf,
    missingPageLinkText,
    COLOR_PALETTE,
    TEXT_COLOR_ORDER,
    BACKGROUND_COLOR_ORDER,
    DEFAULT_TEXT_COLOR,
    normalizeBlockColor,
    blockColorOf,
    blockColorNames,
    CALLOUT_DEFAULT_ICON,
    CALLOUT_ICONS,
    CODE_LANGUAGES,
    CODE_PLAIN_LABEL,
    CODE_TOKEN_KINDS,
    codeLanguageId,
    codeLanguageOf,
    codeLanguageLabel,
    codeTokens,
    highlightedCodeHtml,
    isCalloutIcon,
    calloutIcon,
    buildPortableHtml,
    parsePortableHtml,
    documentFromWrittenManifest,
    // 保存形式の境目(保存形式 2.0 の PR1。manifestOf の上の説明)
    manifestOf,
    documentOf,
    readPortableHtml,
    readPortableHtmlIfDocument,
    mimeTypeOfName,
    writtenManifestMark,
    clipboardJsonOf,
    clipboardPayloadOf,
    normalizeSuggestions,
    normalizeComments,
    commentIdsOf,
    withoutCommentMarks,
    COMMENT_MARK_CLASS,
    normalizeTrash,
    trashOf,
    compareFormatVersions,
    sanitizeImportedContent,
    isSafeId,
    retargetChartTables,
    renderPortableBlocks,
    renderInlineMarkdown,
    escapeHtml,
    cssFontFamilyValue,
    sanitizeInlineHtml,
    inlineMarks,
    dateOfMention,
    isUserLink,
    inlineMathSource,
    inlineCodeSource,
    FONT_FAMILY_SENTINEL,
    cssFontFamilyName,
    PAGE_LINK_ICON_SVG,
    iconSvg,
    iconMaskUrl,
    figureNumbers,
    headingNumbers,
    headingNumbersOn,
    DOCUMENT_FONT_STYLES,
    DOCUMENT_FONT_STACKS,
    normalizeDocumentSettings,
    documentFontStyle,
    documentFontStack,
    smallTextOn,
    PAGE_COVER_HEIGHT,
    NARROW_LAYOUT_WIDTH,
    NARROW_LAYOUT_QUERY,
    isImageAttachment,
    pageIconOf,
    pageCoverOf,
    blockAttachmentIds,
    clampCoverPosition,
    normalizePageAppearance,
    numberedHeadingLevel,
    referenceTargets,
    referenceTargetsForPage,
    resolveReference,
    refKindOf,
    REF_KIND_BLOCK,
    blockLinkLabel,
    blockLinkTargetIds,
    pageLinkEdges,
    BACKLINK_KIND_LABELS,
    backlinkDescription,
    figureKind,
    captionText,
    derivePageTree,
    pageTreeBodyHtml,
    pageNavButtonsHtml,
    pagePathNavHtml,
    renderPortablePagePath,
    pageSubtreeIds,
    pagesInTreeOrder,
    pagesInReadingOrder,
    pageChildrenMap,
    pagesReachableFromFirst,
    createPageHistory,
    documentTitleOf,
    pageTitleOf,
    queryRank,
    rankByQuery,
    isIsoDate,
    dateMentionText,
    isoDateOf,
    parseDateQuery,
    addDaysIso,
    fileToAttachment,
    verifyDocument,
    repairAttachmentRecords,
    verifyAttachment,
    joinChunks,
    bytesToBase64,
    imageDisplayUrl,
    videoDisplayUrl,
    videoType,
    audioDisplayUrl,
    isAudioAttachment,
    attachmentView,
    isPdfAttachment,
    isMeshAttachment,
    MESH_AUTO_OPEN_BYTES,
    meshOrientation,
    attachmentWidth,
    pdfReadHeight,
    tableViewHeight,
    TABLE_VIEW_MIN_HEIGHT,
    clampPageTreeWidth,
    markCurrentPageTreeItems,
    syncPageTreeToggle,
    togglePageTreePanel,
    closePageTreeOverlay,
    syncPageNavButtons,
    attachPageTreeResizer,
    attachPaneResizer,
    paneWidthClamp,
    showCutPageTreeTitles,
    headingPathOf,
    placeHeadingPath,
    fillHeadingPath,
    PDF_VIEW_HASH,
    pdfDisplayUrl,
    pdfViewerAvailable,
    pdfUnavailableText,
    unplayableVideoText,
    attachZoomPan,
    mathBlockHtml,
    zoomToolbarHtml,
    moveZoomFocus,
    pdfViewHtml,
    attachPdfView,
    svgNaturalSize,
    // 図を取り出す(Issue #294)
    figureTargetOf,
    markZoomFigure,
    figureFileBase,
    figureSvgText,
    figurePngBlob,
    imagePngBlob,
    copyPngToClipboard,
    runFigureAction,
    figureMenuHtml,
    placePopoverNear,
    attachFigureMenu,
    numberedListMarkers,
    numberedListInfo,
    // 木の核(render-unify ②)
    blocksInOrder,
    flatCopyOf,
    flatJsonOf,
    flatDocumentOf,
    flatCopiesOf,
    treeOfFlatBlocks,
    treeNodesOf,
    treeIndexOf,
    visibleBlocksOf,
    subtreeEndOf,
    isDescendantOf,
    editTree,
    recordsOfFlat,
    recordsOfTree,
    treeOfRecords,
    insertRecordsAt,
    isFlatForm,
    NUMBERED_LIST_STYLES,
    blockTreeOf,
    normalizeBlockTree,
    // 保存形式 2.0 の部品
    format2TextOfInlineHtml,
    inlineOfFormat2Text,
    normalizeFormat2Text,
    normalizeFormat2Color,
    format2ColorOfCss,
    format2CellOf,
    rowsOfFormat2,
    format2BlocksOf,
    blocksOfFormat2,
    flatBlocksOfTree,
    format2PagesOf,
    pagesOfFormat2,
    subtreeCountOf,
    format2PlaceOf,
    flatPlaceOf,
    MAX_INDENT,
    clampIndent,
    MAX_COLUMNS,
    columnRun,
    formatBytes,
    safeFilename,
    sanitizeChartSvg,
    sanitizeMermaidSvg,
    MERMAID_SVG_ID_PREFIX,
    safeCssColor,
    safeLinkHref,
    parseTableNumberText,
    formatNumberValue,
    roundHalfAwayFromZero,
    TABLE_CELL_ALIGNS,
    tableCellAlign,
    normalizeNumberFormat,
    formatTableNumber,
    shownDecimals,
    normalizeTableFilter,
    normalizeTableRowHeights,
    TABLE_MIN_ROW_HEIGHT,
    tableDataFirstRow,
    tableHasVerticalMerge,
    tableRowFilter,
    tableRowFilteredOut,
    normalizeTableFilterCondition,
    normalizeTableFilterJoin,
    tableFilterConditionTest,
    parseTableDateText,
    TABLE_FILTER_OPS,
    TABLE_FILTER_VALUELESS_OPS,
    tableFilterNote,
    DB_COLUMN_TYPES,
    DB_TIME_TYPES,
    DB_STATUS_GROUPS,
    dbColumnType,
    dbMultiValues,
    dbStatusGroup,
    dbStatusRank,
    dbUrlHref,
    dbEmailHref,
    dbPhoneHref,
    dbTimeText,
    blockIdOfLinkHref,
    normalizeTableGroupBy,
    tableGroupPlan,
    tableGroupLabelHtml,
    dbSelectColor,
    dbChecked,
    safeDbLinkHref,
    dbCellLinkHref,
    pageLinkHref,
    isPageLinkHref,
    pageIdOfLinkHref,
    dbCellHtml,
    htmlDocumentTitle,
    texToMathML,
    pageAncestors,
  };
})();
