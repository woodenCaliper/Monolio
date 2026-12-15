// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// 図(図形・文字・線)のコードを読み、SVG の文字列を描く。設計は docs/diagram-design.md。
// コードが正で、編集画面はこのコードを書き換える操作盤(DESIGN_PRINCIPLES P6)。描く関数は DOM を使わない純粋な関数にし、
// エディタと保存HTMLで同じ SVG を出す(P28)。保存HTMLには描いた結果の SVG だけが入るので、このファイルは保存HTMLに埋め込まない。
// 出す SVG は、ここで検査した数・色・文字(エスケープ済み)だけで組み立てる(開いた文書のコードは何でも入り得るため)。
window.DocumentDiagram = (() => {
  "use strict";

  // ---- 値 ----
  const DEFAULT_SIZE = { w: 120, h: 50 };
  const DEFAULT_FONT_SIZE = 14;
  const MAX_ITEMS = 2000;
  const MAX_COORD = 20000;
  const MARGIN = 20;
  // 線の端を図形から外へ出す長さ。曲がる線が図形に沿って走らないように。
  const STUB = 20;

  // 色の名前と値は、本文の色の一覧(fmt.COLOR_PALETTE)をそのまま使う(ユーザー指示 2026-12-10「本文の色をマスターにして、作図の色を合わせてほしい」。Issue #368)。
  // 塗りは本文の背景の色、文字の色は本文の文字の色。線は文字の色と同じ値にする(本文の文字の色は、線に使っても見分けがつく濃さのため)。
  const PALETTE = Object.fromEntries(window.SingleHtmlFormat.COLOR_PALETTE.map((c) => [c.name, { fill: c.background, stroke: c.text, text: c.text }]));
  // 本文に合わせる前の作図だけの名前。前に保存した図を、いちばん近い本文の色で描く。
  const OLD_COLOR_NAMES = { amber: "yellow", coral: "orange" };
  const SHAPES = ["rect", "rounded", "ellipse", "diamond", "triangle", "hexagon", "parallelogram", "trapezoid", "cylinder", "person", "frame", "text",
    "terminator", "predefined", "document", "documents", "manual-input", "manual-op", "off-page", "loop-start", "loop-end", "delay", "display",
    "stored-data", "internal-storage", "merge", "card", "image", "blur", "pen", "marker", "callout"];
  // 画像は文書の添付を名前(添付の id)で指す。コードに画像のデータを書かない(コードを短いまま AI にも書かせやすくするため。ユーザー決定 2026-12-10。Issue #372)。
  // 添付の id は HTML の属性に書く値なので、文書の添付と同じ形の文字だけ受け付ける(document-format.js の isSafeId)。
  const isAttachmentId = (v) => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  // 文字を図形の中ではなく下に置く形。
  const LABEL_BELOW = ["person", "image"];
  // 形のほかに中身を持つ形。ほかの形に変えると中身が消えるので、形の変更の一覧には出さない。
  const CONTENT_SHAPES = ["image", "blur", "pen", "marker", "callout"];
  // 文字を形に合わせて折り返し・縮められる形(下に文字を添える形・枠・文字を持たない形を除く)。
  const shrinksText = (shape) => !LABEL_BELOW.includes(shape) && !["frame", "blur", "pen", "marker"].includes(shape);
  const MARKERS = ["none", "arrow", "open", "triangle", "dot", "circle", "diamond", "diamond-open", "box", "bar"];
  const ROUTES = ["straight", "ortho", "elbow-h", "elbow-v", "curve"];
  const SIDES = ["top", "right", "bottom", "left"];

  // ---- コードを読む ----
  // 1行1命令: 名前(引数, …)。引数は "文字"・数・(x, y)・[…]・True/False と、名前=値。# から行末は注釈。
  function tokenize(text) {
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "#") break;
      if (c === '"' || c === "'") {
        let j = i + 1, value = "";
        while (j < text.length && text[j] !== c) {
          if (text[j] === "\\" && j + 1 < text.length) {
            const n = text[j + 1];
            value += n === "n" ? "\n" : n;
            j += 2;
          } else value += text[j++];
        }
        if (j >= text.length) throw new Error("文字の閉じ「" + c + "」がありません");
        tokens.push({ t: "str", v: value });
        i = j + 1;
        continue;
      }
      const num = /^-?\d+(\.\d+)?/.exec(text.slice(i));
      if (num) { tokens.push({ t: "num", v: Number(num[0]) }); i += num[0].length; continue; }
      const word = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(text.slice(i));
      if (word) { tokens.push({ t: "word", v: word[0] }); i += word[0].length; continue; }
      if ("()[],=".includes(c)) { tokens.push({ t: c }); i++; continue; }
      throw new Error("読めない文字「" + c + "」");
    }
    return tokens;
  }

  function parseLine(line) {
    const tokens = tokenize(line);
    if (!tokens.length) return null;
    let k = 0;
    const peek = () => tokens[k];
    const take = (type) => {
      const token = tokens[k];
      if (!token || (type && token.t !== type)) throw new Error((type === "word" ? "命令の名前" : "「" + type + "」") + "がありません");
      k++;
      return token;
    };
    const value = () => {
      const token = peek();
      if (!token) throw new Error("値がありません");
      if (token.t === "str" || token.t === "num") { k++; return token.v; }
      if (token.t === "word") {
        k++;
        if (token.v === "True") return true;
        if (token.v === "False") return false;
        if (token.v === "None") return null;
        return token.v;
      }
      if (token.t === "(" || token.t === "[") {
        const close = token.t === "(" ? ")" : "]";
        k++;
        const items = [];
        while (peek() && peek().t !== close) {
          items.push(value());
          if (peek() && peek().t === ",") k++;
          else break;
        }
        take(close);
        return token.t === "(" ? { point: items } : items;
      }
      throw new Error("値がありません");
    };
    const name = take("word").v;
    take("(");
    const args = [];
    const kw = {};
    while (peek() && peek().t !== ")") {
      if (peek().t === "word" && tokens[k + 1]?.t === "=") {
        const key = take("word").v;
        take("=");
        kw[key] = value();
      } else args.push(value());
      if (peek() && peek().t === ",") k++;
      else break;
    }
    take(")");
    if (k < tokens.length) throw new Error("「)」のあとに余計なものがあります");
    return { name, args, kw };
  }

  const finite = (v, lo = -MAX_COORD, hi = MAX_COORD) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
  const isPoint = (v) => v && Array.isArray(v.point) && v.point.length === 2 && v.point.every((n) => typeof n === "number" && Number.isFinite(n));
  const pointOf = (v) => ({ x: finite(v.point[0]), y: finite(v.point[1]) });

  function colorOf(v, part) {
    if (v === null || v === "none") return "none";
    if (typeof v !== "string") return undefined;
    if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(v)) return v;
    const name = OLD_COLOR_NAMES[v] || v;
    if (PALETTE[name]) return PALETTE[name][part];
    return undefined;
  }

  // 図形・線の見た目の欄。名前と、値を確かめる関数。
  const BOX_FIELDS = {
    x: (v) => finite(v), y: (v) => finite(v), w: (v) => finite(v, 1), h: (v) => finite(v, 1),
    shape: (v) => (SHAPES.includes(v) ? v : undefined),
    file: (v) => (isAttachmentId(v) ? v : undefined),
    fill: (v) => colorOf(v, "fill"), stroke: (v) => colorOf(v, "stroke"), color: (v) => colorOf(v, "text"),
    width: (v) => finite(v, 0, 40), dash: (v) => dashOf(v), size: (v) => finite(v, 4, 200),
    bold: (v) => (typeof v === "boolean" ? v : undefined), italic: (v) => (typeof v === "boolean" ? v : undefined),
    // 取り消し線(ユーザー指示 2026-12-12)。
    strike: (v) => (typeof v === "boolean" ? v : undefined),
    align: (v) => (["left", "center", "right"].includes(v) ? v : undefined),
    valign: (v) => (["top", "middle", "bottom"].includes(v) ? v : undefined),
    overflow: (v) => (typeof v === "boolean" ? v : undefined),
    round: (v) => finite(v, 0, 500), rotate: (v) => finite(v, -360, 360), opacity: (v) => finite(v, 0, 1),
    cls: (v) => (typeof v === "string" ? v : undefined),
    group: (v) => groupOf(v),
    crop: (v) => cropOf(v),
    path: (v) => penPathOf(v),
    // 引き出し線(文字・水平な線・矢印の1組)。leader は水平な線の付き方(under: 文字の下、side: 文字の横)、to は矢印の先、end は矢印の先の形。
    leader: (v) => (["under", "side"].includes(v) ? v : undefined),
    // 引き出し線の文字を四角で囲む(枠は引き出し線と同じ色・太さ・種類)。
    boxed: (v) => (typeof v === "boolean" ? v : undefined),
    to: (v) => calloutEndOf(v),
    end: (v) => (MARKERS.includes(v) ? v : undefined),
  };
  const LINE_FIELDS = {
    route: (v) => (ROUTES.includes(v) ? v : undefined),
    start: (v) => (MARKERS.includes(v) ? v : undefined), end: (v) => (MARKERS.includes(v) ? v : undefined),
    color: (v) => colorOf(v, "stroke"), width: (v) => finite(v, 0.5, 40), dash: (v) => dashOf(v),
    round: (v) => finite(v, 0, 200), opacity: (v) => finite(v, 0, 1),
    label: (v) => (typeof v === "string" ? v : undefined), label_at: (v) => finite(v, 0, 1),
    size: (v) => finite(v, 4, 200),
    shift: (v) => (Array.isArray(v) ? v.map((n) => finite(n) ?? 0).slice(0, 8) : finite(v) !== null ? [finite(v)] : undefined),
    via: (v) => (Array.isArray(v) && v.every(isPoint) ? v.map(pointOf).slice(0, 64) : undefined),
    split: (v) => (typeof v === "boolean" ? v : undefined),
    bundle: (v) => (typeof v === "string" ? v : undefined),
    jump: (v) => (["arc", "gap", "none"].includes(v) ? v : undefined),
    cls: (v) => (typeof v === "string" ? v : undefined),
    group: (v) => groupOf(v),
  };

  // グループは外側から並べた名前の列(入れ子。Issue #366)。1段なら名前1つの文字でも書ける。
  const MAX_GROUP_DEPTH = 16;
  function groupOf(v) {
    const names = typeof v === "string" ? [v] : Array.isArray(v) ? v : null;
    if (!names || !names.length || names.length > MAX_GROUP_DEPTH || !names.every((name) => typeof name === "string" && name)) return undefined;
    return names.slice();
  }

  // 画像の切り抜き: 元の画像の中の範囲を、幅・高さを 1 とした割合 (x, y, w, h) で持つ。画像の画素数を知らなくても描け、
  // 画像を差し替えても同じ所を指す。図形の x・y・w・h は切り抜いた範囲が載る枠(PowerPoint のトリミングと同じ形)。
  function cropOf(v) {
    const list = v && Array.isArray(v.point) ? v.point : Array.isArray(v) ? v : null;
    if (!list || list.length !== 4 || !list.every((k) => typeof k === "number" && Number.isFinite(k))) return undefined;
    const [x, y, w, h] = list.map((k) => Math.round(Math.min(1, Math.max(0, k)) * 10000) / 10000);
    if (w < 0.001 || h < 0.001 || x + w > 1.0001 || y + h > 1.0001) return undefined;
    return [x, y, w, h];
  }

  // 手描きの線(蛍光ペン): 点の並びを、図形の枠の幅・高さを 1 とした割合で持つ。枠を動かす・大きさを変える・回す・グループにするのが、
  // ほかの図形と同じ仕組みでそのまま効くように(線の命令にすると、端をつなぐ前提の作りと合わない)。
  const MAX_PEN_POINTS = 2000;
  function penPathOf(v) {
    if (!Array.isArray(v) || v.length < 2 || v.length > MAX_PEN_POINTS || !v.every(isPoint)) return undefined;
    return v.map((p) => ({ x: Math.round(Math.min(1, Math.max(0, p.point[0])) * 1000) / 1000, y: Math.round(Math.min(1, Math.max(0, p.point[1])) * 1000) / 1000 }));
  }

  // 引き出し線の矢印の先: (x, y) か、図形の名前(線の端と同じ書き方 "id"・"id.side"・"id.side@割合")。
  function calloutEndOf(raw) {
    if (isPoint(raw)) return { point: pointOf(raw) };
    if (typeof raw !== "string") return undefined;
    const m = /^([^.@]+)(?:\.(top|right|bottom|left))?(?:@(\d+(?:\.\d+)?))?$/.exec(raw);
    if (!m) return undefined;
    const end = { id: m[1] };
    if (m[2]) end.side = m[2];
    if (m[3] !== undefined) end.at = Math.min(1, Math.max(0, Number(m[3])));
    return end;
  }

  function dashOf(v) {
    if (v === true) return "6 4";
    if (v === false || v === null || v === "none") return "none";
    if (v === "dot") return "2 3";
    if (typeof v === "string" && /^\d+(\.\d+)?( \d+(\.\d+)?){1,7}$/.test(v)) return v;
    return undefined;
  }

  function readFields(kw, fields, into, problems, line) {
    for (const [key, raw] of Object.entries(kw)) {
      if (!fields[key]) { problems.push({ line, message: "知らない設定「" + key + "」" }); continue; }
      const value = fields[key](raw);
      if (value === undefined || value === null && raw !== null) problems.push({ line, message: "「" + key + "」の値が読めません" });
      else into[key] = value;
    }
  }

  // 端: "id"・"id.side"・"id.side@割合"・(x, y)。
  function endOf(raw, line, problems) {
    if (isPoint(raw)) return { point: pointOf(raw) };
    if (typeof raw !== "string") { problems.push({ line, message: "線の端が読めません" }); return null; }
    const m = /^([^.@]+)(?:\.(top|right|bottom|left))?(?:@(\d+(?:\.\d+)?))?$/.exec(raw);
    if (!m) { problems.push({ line, message: "線の端「" + raw + "」が読めません" }); return null; }
    const end = { id: m[1] };
    if (m[2]) end.side = m[2];
    if (m[3] !== undefined) end.at = Math.min(1, Math.max(0, Number(m[3])));
    return end;
  }

  function parse(code) {
    const model = { canvas: {}, styles: {}, items: [] };
    const problems = [];
    const ids = new Set();
    let autoId = 0;
    const freshId = (prefix) => {
      let id;
      do id = prefix + ++autoId; while (ids.has(id));
      return id;
    };
    String(code || "").split(/\r?\n/).forEach((text, index) => {
      const line = index + 1;
      let call;
      try {
        call = parseLine(text);
      } catch (error) {
        problems.push({ line, message: error.message });
        return;
      }
      if (!call) return;
      if (model.items.length >= MAX_ITEMS) { problems.push({ line, message: "要素が多すぎます" }); return; }
      const { name, args, kw } = call;
      if (name === "canvas") {
        for (const [key, raw] of Object.entries(kw)) {
          if (key === "width" || key === "height") model.canvas[key] = finite(raw, 10);
          else if (key === "grid") model.canvas.grid = finite(raw, 1, 200);
          else if (key === "jump") model.canvas.jump = ["arc", "gap", "none"].includes(raw) ? raw : undefined;
          else problems.push({ line, message: "知らない設定「" + key + "」" });
        }
        return;
      }
      if (name === "style") {
        if (typeof args[0] !== "string") { problems.push({ line, message: "style の名前がありません" }); return; }
        const style = {};
        // グループは図形ごとのまとまりなので、見た目をそろえる style には書けない(書けると cls を付けた図形が知らないうちに1つのグループになる)。
        const { group, ...look } = kw;
        if (group !== undefined) problems.push({ line, message: "style には group を書けません" });
        readFields(look, { ...BOX_FIELDS, ...LINE_FIELDS }, style, problems, line);
        model.styles[args[0]] = style;
        return;
      }
      if (name === "box" || name === "text") {
        const item = { kind: "box", line };
        let rest = args;
        if (typeof rest[0] === "string" && (rest.length > 1 || name === "box")) {
          item.id = rest[0];
          rest = rest.slice(1);
        }
        if (typeof rest[0] === "string") item.text = rest[0];
        if (name === "text") item.shape = "text";
        readFields(kw, BOX_FIELDS, item, problems, line);
        // 蛍光ペン(marker)の色の名前は、本文の背景の色(明るい色)で描く(文字の色は濃く、重ねると下の文字が読めない)。ふつうのペン(pen)は線と同じ文字の色。
        const penColor = item.shape === "marker" && typeof kw.stroke === "string" ? PALETTE[OLD_COLOR_NAMES[kw.stroke] || kw.stroke] : null;
        if (penColor) item.stroke = penColor.fill;
        if (!item.id) item.id = freshId(name === "text" ? "t" : "b");
        if (ids.has(item.id)) problems.push({ line, message: "名前「" + item.id + "」が2回使われています" });
        ids.add(item.id);
        model.items.push(item);
        return;
      }
      if (name === "arrow" || name === "line") {
        if (args.length < 2) { problems.push({ line, message: "線には始まりと終わりが要ります" }); return; }
        const from = endOf(args[0], line, problems);
        const to = endOf(args[1], line, problems);
        if (!from || !to) return;
        const item = { kind: "line", line, from, to, end: name === "arrow" ? "arrow" : "none" };
        if (typeof args[2] === "string") item.label = args[2];
        readFields(kw, LINE_FIELDS, item, problems, line);
        item.id = freshId("l");
        model.items.push(item);
        return;
      }
      problems.push({ line, message: "知らない命令「" + name + "」" });
    });
    return { model, problems };
  }

  // ---- 形を決める ----
  function resolvedBox(item, styles) {
    const style = item.cls && styles[item.cls] ? styles[item.cls] : {};
    const box = { ...style, ...item };
    box.shape = box.shape || "rect";
    const def = box.shape === "text" ? { w: 80, h: 24 } : box.shape === "person" ? { w: 40, h: 70 } : DEFAULT_SIZE;
    box.x = box.x ?? 0;
    box.y = box.y ?? 0;
    box.w = box.w ?? def.w;
    box.h = box.h ?? def.h;
    return box;
  }

  function resolvedLine(item, styles) {
    const style = item.cls && styles[item.cls] ? styles[item.cls] : {};
    const line = { ...style, ...item };
    line.route = line.route || "ortho";
    return line;
  }

  // ---- 図形の形 ----
  // 外形(outline)は箱の左上を原点にした点の並び(曲線は細かく区切る)。絵・線のつく所・文字の入る所を、この1つの形から決める
  // (ユーザー指示「文字が入るエリアを、ただの四角ではなく図形に合わせてほしい。三角は上と下で入る幅が全然違う」2026-12-02)。
  // inner は文字を入れてよい所。飾りの線(定義済み処理の縦線など)や円筒のふたを避けるときだけ外形と別に持つ。
  const ARC_STEPS = 24;
  function arcPoints(cx, cy, rx, ry, from, to, steps = ARC_STEPS) {
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
      out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    return out;
  }
  const rectOutline = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
  // 書類の下の波。左寄りで下へ、右寄りで上へふくらむ(フローチャートの書類の記号)。
  function wavePoints(w, h, a) {
    const out = [];
    for (let i = 0; i <= ARC_STEPS; i++) {
      const x = w - (w * i) / ARC_STEPS;
      out.push([x, h - a + a * Math.sin((2 * Math.PI * x) / w)]);
    }
    return out;
  }
  const docWave = (h) => Math.min(h * 0.12, 12);
  const docOutline = (w, h) => [[0, 0], [w, 0], ...wavePoints(w, h, docWave(h))];
  const stackGap = (w, h) => Math.min(6, w / 10, h / 10);
  const cylCap = (h) => Math.min(h / 4, 12);

  const SHAPE_GEOMETRY = {
    rect: { outline: rectOutline },
    rounded: { outline: rectOutline },
    frame: { outline: rectOutline },
    text: { outline: rectOutline },
    person: { outline: rectOutline },
    image: { outline: rectOutline },
    ellipse: { outline: (w, h) => arcPoints(w / 2, h / 2, w / 2, h / 2, 0, 360, 48) },
    diamond: { outline: (w, h) => [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]] },
    triangle: { outline: (w, h) => [[w / 2, 0], [w, h], [0, h]] },
    merge: { outline: (w, h) => [[0, 0], [w, 0], [w / 2, h]] },
    hexagon: { outline: (w, h) => { const k = Math.min(w / 4, h / 2); return [[k, 0], [w - k, 0], [w, h / 2], [w - k, h], [k, h], [0, h / 2]]; } },
    parallelogram: { outline: (w, h) => { const k = Math.min(w / 4, h); return [[k, 0], [w, 0], [w - k, h], [0, h]]; } },
    trapezoid: { outline: (w, h) => { const k = Math.min(w / 4, h); return [[k, 0], [w - k, 0], [w, h], [0, h]]; } },
    "manual-op": { outline: (w, h) => { const k = Math.min(w / 4, h); return [[0, 0], [w, 0], [w - k, h], [k, h]]; } },
    "manual-input": { outline: (w, h) => [[0, Math.min(h * 0.3, 20)], [w, 0], [w, h], [0, h]] },
    "off-page": { outline: (w, h) => [[0, 0], [w, 0], [w, h * 0.65], [w / 2, h], [0, h * 0.65]] },
    "loop-start": { outline: (w, h) => { const c = Math.min(w / 5, h / 3); return [[c, 0], [w - c, 0], [w, c], [w, h], [0, h], [0, c]]; } },
    "loop-end": { outline: (w, h) => { const c = Math.min(w / 5, h / 3); return [[0, 0], [w, 0], [w, h - c], [w - c, h], [c, h], [0, h - c]]; } },
    card: { outline: (w, h) => { const c = Math.min(w / 5, h / 3); return [[c, 0], [w, 0], [w, h], [0, h], [0, c]]; } },
    terminator: { outline: (w, h) => { const r = Math.min(h / 2, w / 2); return [...arcPoints(w - r, h / 2, r, h / 2, -90, 90), ...arcPoints(r, h / 2, r, h / 2, 90, 270)]; } },
    delay: { outline: (w, h) => { const r = Math.min(w / 2, h / 2); return [[0, 0], ...arcPoints(w - r, h / 2, r, h / 2, -90, 90), [0, h]]; } },
    display: { outline: (w, h) => { const k = Math.min(w / 6, h / 2); return [[0, h / 2], [k, 0], ...arcPoints(w - k, h / 2, k, h / 2, -90, 90), [k, h]]; } },
    "stored-data": { outline: (w, h) => { const k = Math.min(w / 6, h / 2); return [...arcPoints(w, h / 2, k, h / 2, -90, -270), ...arcPoints(k, h / 2, k, h / 2, 90, 270)]; } },
    document: { outline: docOutline, inner: (w, h) => rectOutline(w, h - 2 * docWave(h)) },
    documents: {
      outline: rectOutline,
      inner: (w, h) => { const o = stackGap(w, h); const fh = h - 2 * o; return [[0, 2 * o], [w - 2 * o, 2 * o], [w - 2 * o, 2 * o + fh - 2 * docWave(fh)], [0, 2 * o + fh - 2 * docWave(fh)]]; },
    },
    predefined: { outline: rectOutline, inner: (w, h) => { const k = Math.min(w * 0.1, 14); return [[k, 0], [w - k, 0], [w - k, h], [k, h]]; } },
    "internal-storage": { outline: rectOutline, inner: (w, h) => { const kx = Math.min(w * 0.15, 14), ky = Math.min(h * 0.25, 12); return [[kx, ky], [w, ky], [w, h], [kx, h]]; } },
    cylinder: {
      outline: (w, h) => { const ry = cylCap(h); return [...arcPoints(w / 2, ry, w / 2, ry, 180, 360), ...arcPoints(w / 2, h - ry, w / 2, ry, 0, 180)]; },
      inner: (w, h) => { const ry = cylCap(h); return [[0, 2 * ry], [w, 2 * ry], [w, h - ry], [0, h - ry]]; },
    },
  };
  const absolute = (b, points) => points.map(([px, py]) => ({ x: b.x + px, y: b.y + py }));
  const outlineOf = (b) => absolute(b, (SHAPE_GEOMETRY[b.shape] || SHAPE_GEOMETRY.rect).outline(b.w, b.h));
  const innerOf = (b) => { const g = SHAPE_GEOMETRY[b.shape] || SHAPE_GEOMETRY.rect; return absolute(b, (g.inner || g.outline)(b.w, b.h)); };

  // o から向き d へ進んで、多角形の辺に最初に当たる点(当たらなければ null)。
  function rayHit(poly, o, d) {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ex = b.x - a.x, ey = b.y - a.y;
      const den = d.x * ey - d.y * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((a.x - o.x) * ey - (a.y - o.y) * ex) / den;
      const u = ((a.x - o.x) * d.y - (a.y - o.y) * d.x) / den;
      if (t >= -1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
    }
    return best === Infinity ? null : { x: o.x + d.x * best, y: o.y + d.y * best };
  }

  // 高さ y で、多角形の中にある横の範囲 [左, 右](無ければ null)。
  function spanAt(poly, y) {
    let left = Infinity, right = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a.y - y) * (b.y - y) > 0 || a.y === b.y) continue;
      const x = a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    return right > left ? [left, right] : null;
  }

  const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const DIR = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };

  // 辺の上の点。箱の辺から内へ進んで外形に当たる所にする(三角の左の辺は斜めの辺の上になる)。
  function sidePoint(b, side, at = 0.5) {
    const p = side === "top" ? { x: b.x + b.w * at, y: b.y } : side === "bottom" ? { x: b.x + b.w * at, y: b.y + b.h }
      : side === "left" ? { x: b.x, y: b.y + b.h * at } : { x: b.x + b.w, y: b.y + b.h * at };
    const d = DIR[side] || DIR.right;
    return rayHit(outlineOf(b), { x: p.x + d.x * 0.01, y: p.y + d.y * 0.01 }, { x: -d.x, y: -d.y }) || p;
  }

  // 向かう先が主に横なら左右の辺、縦なら上下の辺から出入りする。
  function autoSides(a, b) {
    const ca = center(a), cb = center(b);
    const dx = cb.x - ca.x, dy = cb.y - ca.y;
    if (Math.abs(dx) * (a.h + b.h) >= Math.abs(dy) * (a.w + b.w)) return dx >= 0 ? ["right", "left"] : ["left", "right"];
    return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"];
  }

  // 線の端を吸い付かせる点(Issue #367)。角・辺の真ん中・辺の 1/4 と 3/4。どれも辺と割合(side・at)で表すので、図形の大きさを変えても辺に対する割合を保つ。
  // 角は PowerPoint の結合点に合わせる(ユーザー指示 2026-12-09「機能は PowerPoint を参考に」): 頂点のある形はその頂点、
  // 楕円のように頂点の無い形は、中心から外枠の四角の角へ向かう線が縁に当たる点(楕円なら斜め 45° の4点)。
  const CORNER_TURN = 0.5;
  function snapPoints(b) {
    const out = [];
    const seen = new Set();
    const add = (kind, side, at) => {
      const p = sidePoint(b, side, at);
      const key = Math.round(p.x * 10) + "," + Math.round(p.y * 10);
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ kind, side, at, x: p.x, y: p.y });
    };
    for (const p of cornersOf(b)) {
      const end = sideAtOf(b, p);
      if (end) add("corner", end.side, end.at);
    }
    for (const side of SIDES) add("mid", side, 0.5);
    for (const side of SIDES) for (const at of [0.25, 0.75]) add("quarter", side, at);
    return out;
  }

  // 輪郭の上で向きが大きく変わる点(半径の大きな弧を細かく刻んだ点は角にしない)。無ければ、中心から外枠の角へ向かって縁に当たる点。
  function cornersOf(b) {
    const poly = outlineOf(b);
    const sharp = poly.filter((p, i) => {
      const a = poly[(i + poly.length - 1) % poly.length], c = poly[(i + 1) % poly.length];
      const u = { x: p.x - a.x, y: p.y - a.y }, v = { x: c.x - p.x, y: c.y - p.y };
      const lu = Math.hypot(u.x, u.y), lv = Math.hypot(v.x, v.y);
      if (lu < 1e-6 || lv < 1e-6) return false;
      const turn = Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (lu * lv))));
      return turn >= CORNER_TURN;
    });
    if (sharp.length) return sharp;
    return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => boundaryToward(b, { x, y }));
  }

  // point にいちばん近い輪郭の上の点と、その辺と割合。楕円の斜めの縁のように、外枠の四角の辺から離れた縁にも付けられるようにする。
  function outlinePointNear(b, point) {
    const poly = outlineOf(b);
    let best = null;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      const ex = c.x - a.x, ey = c.y - a.y;
      const len2 = ex * ex + ey * ey || 1;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * ex + (point.y - a.y) * ey) / len2));
      const q = { x: a.x + ex * t, y: a.y + ey * t };
      const d = Math.hypot(q.x - point.x, q.y - point.y);
      if (!best || d < best.d) best = { ...q, d };
    }
    const end = best && sideAtOf(b, best);
    return end ? { ...end, x: best.x, y: best.y, d: best.d } : null;
  }

  // 輪郭の上の点を、辺と割合(sidePoint でその点に戻るもの)で表す。線はその辺の向きに出入りするので、中心から見てその点の向きに近い辺を先に試す
  // (ひし形の右の頂点を「上の辺の右端」にすると、線が上へ出てしまう)。
  function sideAtOf(b, p) {
    const c = center(b);
    const ux = (p.x - c.x) / (b.w || 1), uy = (p.y - c.y) / (b.h || 1);
    const order = [...SIDES].sort((s, t) => (DIR[t].x * ux + DIR[t].y * uy) - (DIR[s].x * ux + DIR[s].y * uy));
    for (const side of order) {
      const horizontal = side === "top" || side === "bottom";
      const at = Math.min(1, Math.max(0, horizontal ? (p.x - b.x) / (b.w || 1) : (p.y - b.y) / (b.h || 1)));
      const q = sidePoint(b, side, at);
      if (Math.hypot(q.x - p.x, q.y - p.y) < 0.5) return { side, at: Math.round(at * 1000) / 1000 };
    }
    return null;
  }

  // 図形の輪郭の上で、中心から point へ向かう線が交わる点(直線の経路で、辺の真ん中ではなく形に当てる)。
  // ---- 引き出し線 ----
  // 文字の枠(x・y・w・h)に水平な線を付け、矢印の先(to)の側の端から矢印を引く(ユーザー指示 2026-12-11「矢印の先に説明を入れることが多く、
  // 矢印と文字がいつも1組になる。文字の下か横に水平な線があり、その線が矢印につながる形をプリセットでほしい」)。
  // 返すのは、水平な線の両端・矢印が出る角(joint)・矢印の先(target)。矢印の先の図形が無いときは target を null にする。
  const CALLOUT_SHELF = 40;
  function calloutGeometry(b, boxes) {
    const side = b.leader === "side";
    const y = side ? b.y + b.h / 2 : b.y + b.h;
    const to = b.to || {};
    const tb = to.id ? boxes.get(to.id) : null;
    const hint = to.point || (tb ? center(tb) : { x: b.x - CALLOUT_SHELF, y });
    const left = hint.x < b.x + b.w / 2;
    const shelf = side
      // 横の線は文字の枠の縁まで引く(すき間を空けると、四角で囲んだときに線と四角が離れて見えた。ユーザー指摘 2026-12-11)。
      ? (left ? [{ x: b.x - CALLOUT_SHELF, y }, { x: b.x, y }] : [{ x: b.x + b.w + CALLOUT_SHELF, y }, { x: b.x + b.w, y }])
      : (left ? [{ x: b.x, y }, { x: b.x + b.w, y }] : [{ x: b.x + b.w, y }, { x: b.x, y }]);
    const joint = shelf[0];
    let target = null;
    if (to.point) target = to.point;
    else if (tb) target = to.side ? sidePoint(tb, to.side, to.at ?? 0.5) : boundaryToward(tb, joint);
    return { shelf, joint, target };
  }

  function boundaryToward(b, toward) {
    const c = center(b);
    const dx = toward.x - c.x, dy = toward.y - c.y;
    if (!dx && !dy) return c;
    const len = Math.hypot(dx, dy);
    return rayHit(outlineOf(b), c, { x: dx / len, y: dy / len }) || c;
  }

  function simplify(points) {
    const out = [];
    for (const p of points) {
      const last = out[out.length - 1];
      if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
      if (out.length >= 2) {
        const a = out[out.length - 2], b = last;
        const cross = (b.x - a.x) * (p.y - b.y) - (b.y - a.y) * (p.x - b.x);
        const dot = (b.x - a.x) * (p.x - b.x) + (b.y - a.y) * (p.y - b.y);
        if (Math.abs(cross) < 0.01 && dot >= 0) out.pop();
      }
      out.push(p);
    }
    return out;
  }

  // 水平・垂直に曲がる経路。出る向きに STUB だけ出て、間を真ん中で曲がってつなぐ。shift は真ん中の曲がりのずれ(P27: 自動の経路からのずれで覚える)。
  function orthoPath(p0, d0, p1, d1, shift, mid, avoid = []) {
    const s0 = { x: p0.x + d0.x * STUB, y: p0.y + d0.y * STUB };
    const s1 = { x: p1.x + d1.x * STUB, y: p1.y + d1.y * STUB };
    const off = shift?.[0] || 0;
    const horizontalFirst = d0.x !== 0;
    const ahead = horizontalFirst ? (s1.x - s0.x) * d0.x >= 0 : (s1.y - s0.y) * d0.y >= 0;
    let points;
    if (horizontalFirst && ahead && d1.x !== 0) {
      const mx = (mid ?? (s0.x + s1.x) / 2) + off;
      points = [p0, s0, { x: mx, y: s0.y }, { x: mx, y: s1.y }, s1, p1];
    } else if (!horizontalFirst && ahead && d1.y !== 0) {
      const my = (mid ?? (s0.y + s1.y) / 2) + off;
      points = [p0, s0, { x: s0.x, y: my }, { x: s1.x, y: my }, s1, p1];
    } else if (horizontalFirst && d1.y !== 0) {
      points = [p0, s0, { x: s1.x + off, y: s0.y }, { x: s1.x + off, y: s1.y }, s1, p1];
    } else if (!horizontalFirst && d1.x !== 0) {
      points = [p0, s0, { x: s0.x, y: s1.y + off }, { x: s1.x, y: s1.y + off }, s1, p1];
    } else if (horizontalFirst) {
      const my = (s0.y + s1.y) / 2 + off;
      points = [p0, s0, { x: s0.x, y: my }, { x: s1.x, y: my }, s1, p1];
    } else {
      const mx = (s0.x + s1.x) / 2 + off;
      points = [p0, s0, { x: mx, y: s0.y }, { x: mx, y: s1.y }, s1, p1];
    }
    if (!avoid.length || !crossesBoxes(points, avoid)) return simplify(points);
    return simplify(detourAround(p0, s0, s1, p1, avoid) || points);
  }

  // 自動の経路が、つないだ図形の中を突き抜けるときの回り道(上の辺から出て下の方の図形へ行く線が、出た図形を縦に貫いていた)。
  // 図形の外の縦・横の通り道を組み合わせた候補から、図形を通らず、曲がりが少なく短いものを選ぶ。
  function detourAround(p0, s0, s1, p1, boxes) {
    const xs = [s0.x, s1.x, (s0.x + s1.x) / 2, ...boxes.flatMap((b) => [b.x - STUB, b.x + b.w + STUB])];
    const ys = [s0.y, s1.y, (s0.y + s1.y) / 2, ...boxes.flatMap((b) => [b.y - STUB, b.y + b.h + STUB])];
    const candidates = [];
    for (const x of xs) candidates.push([p0, s0, { x, y: s0.y }, { x, y: s1.y }, s1, p1]);
    for (const y of ys) candidates.push([p0, s0, { x: s0.x, y }, { x: s1.x, y }, s1, p1]);
    for (const x of xs) for (const y of ys) {
      candidates.push([p0, s0, { x, y: s0.y }, { x, y }, { x: s1.x, y }, s1, p1]);
      candidates.push([p0, s0, { x: s0.x, y }, { x, y }, { x, y: s1.y }, s1, p1]);
    }
    let best = null, bestScore = Infinity;
    for (const c of candidates) {
      if (crossesBoxes(c, boxes, STUB / 2)) continue;
      const pts = simplify(c);
      let length = 0;
      for (let i = 1; i < pts.length; i++) length += Math.abs(pts[i].x - pts[i - 1].x) + Math.abs(pts[i].y - pts[i - 1].y);
      const score = pts.length * 1000 + length;
      if (score < bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  // 出入りの短い線(最初と最後)を除いた区間が、図形の内側を通るか。辺の上を通るのは内側に数えない。
  // 回り道を探すときは margin だけ図形を広げて見る(辺にぴったり沿う線は、図形の枠と見分けにくい)。
  function crossesBoxes(points, boxes, margin = 0) {
    for (let i = 2; i < points.length - 1; i++) {
      const a = points[i - 1], c = points[i];
      const x0 = Math.min(a.x, c.x), x1 = Math.max(a.x, c.x), y0 = Math.min(a.y, c.y), y1 = Math.max(a.y, c.y);
      for (const b of boxes) {
        if (x1 > b.x + 0.5 - margin && x0 < b.x + b.w - 0.5 + margin && y1 > b.y + 0.5 - margin && y0 < b.y + b.h - 0.5 + margin) return true;
      }
    }
    return false;
  }

  // 線ごとの経路(点の並び)。重ねたくない線(split)と、束ねる線(bundle)は、同じ図形の同じ辺に入る線どうしで場所を決め直す。
  function layoutLines(model) {
    const boxes = new Map();
    const lines = [];
    for (const item of model.items) {
      if (item.kind === "box") boxes.set(item.id, resolvedBox(item, model.styles));
    }
    const ends = [];
    for (const item of model.items) {
      if (item.kind !== "line") continue;
      const line = resolvedLine(item, model.styles);
      const a = line.from.id ? boxes.get(line.from.id) : null;
      const b = line.to.id ? boxes.get(line.to.id) : null;
      if ((line.from.id && !a) || (line.to.id && !b)) {
        line.missing = true;
        lines.push(line);
        continue;
      }
      const pa = a ? null : line.from.point;
      const pb = b ? null : line.to.point;
      const ca = a ? center(a) : pa, cb = b ? center(b) : pb;
      let [sa, sb] = a && b ? autoSides(a, b) : [null, null];
      if (a && !b) sa = autoSides(a, { x: pb.x, y: pb.y, w: 0, h: 0 })[0];
      if (b && !a) sb = autoSides({ x: pa.x, y: pa.y, w: 0, h: 0 }, b)[1];
      line.fromSide = line.from.side || sa;
      line.toSide = line.to.side || sb;
      line.boxA = a;
      line.boxB = b;
      line.fromAt = line.from.at ?? 0.5;
      line.toAt = line.to.at ?? 0.5;
      line.ca = ca;
      line.cb = cb;
      lines.push(line);
      ends.push(line);
    }
    // 同じ図形の同じ辺に入る線(終わりの側)を、split なら振り分け、bundle なら同じ所へ集める。
    const groups = new Map();
    for (const line of ends) {
      if (!line.boxB || line.to.at !== undefined || line.via) continue;
      if (!line.split && !line.bundle) continue;
      const key = line.to.id + "|" + line.toSide + "|" + (line.bundle ? "b:" + line.bundle : "split");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(line);
    }
    for (const group of groups.values()) {
      if (group[0].bundle) {
        group.forEach((line) => { line.bundleGroup = group; });
        continue;
      }
      const horizontal = group[0].toSide === "left" || group[0].toSide === "right";
      group.sort((p, q) => (horizontal ? p.ca.y - q.ca.y : p.ca.x - q.ca.x));
      group.forEach((line, i) => {
        line.toAt = (i + 1) / (group.length + 1);
        line.lane = i - (group.length - 1) / 2;
      });
    }
    for (const line of lines) {
      if (line.missing) continue;
      line.points = routeOf(line);
    }
    // 束ねた線は、最初の線の真ん中の曲がりにそろえて引き直す(同じ所で合流して1本で入る)。
    for (const group of groups.values()) {
      if (!group[0].bundle || group.length < 2 || group[0].route !== "ortho") continue;
      const lead = group[0];
      const target = lead.points[lead.points.length - 1];
      const horizontal = lead.toSide === "left" || lead.toSide === "right";
      const d1 = DIR[lead.toSide];
      const joint = horizontal ? target.x + d1.x * STUB * 2 : target.y + d1.y * STUB * 2;
      for (const line of group) {
        const p0 = line.points[0];
        const d0 = line.boxA ? DIR[line.fromSide] : dirToward(p0, target);
        line.points = orthoPath(p0, d0, target, d1, line.shift, joint);
      }
    }
    return { boxes, lines };
  }

  function dirToward(p, q) {
    const dx = q.x - p.x, dy = q.y - p.y;
    if (Math.abs(dx) >= Math.abs(dy)) return { x: Math.sign(dx) || 1, y: 0 };
    return { x: 0, y: Math.sign(dy) || 1 };
  }

  function routeOf(line) {
    const a = line.boxA, b = line.boxB;
    if (line.via) {
      const p0 = a ? (line.from.side ? sidePoint(a, line.fromSide, line.fromAt) : boundaryToward(a, line.via[0])) : line.from.point;
      const p1 = b ? (line.to.side ? sidePoint(b, line.toSide, line.toAt) : boundaryToward(b, line.via[line.via.length - 1])) : line.to.point;
      return simplify([p0, ...line.via, p1]);
    }
    if (line.route === "straight" || line.route === "curve") {
      const p0 = a ? (line.from.side ? sidePoint(a, line.fromSide, line.fromAt) : line.route === "curve" ? sidePoint(a, line.fromSide) : boundaryToward(a, line.cb)) : line.from.point;
      const p1 = b ? (line.to.side ? sidePoint(b, line.toSide, line.toAt) : line.route === "curve" ? sidePoint(b, line.toSide) : boundaryToward(b, line.ca)) : line.to.point;
      return [p0, p1];
    }
    if (line.route === "elbow-h" || line.route === "elbow-v") {
      const firstH = line.route === "elbow-h";
      const ca = line.ca, cb = line.cb;
      const sa = a ? line.from.side || (firstH ? (cb.x >= ca.x ? "right" : "left") : cb.y >= ca.y ? "bottom" : "top") : null;
      const sb = b ? line.to.side || (firstH ? (ca.y <= cb.y ? "top" : "bottom") : ca.x <= cb.x ? "left" : "right") : null;
      const p0 = a ? sidePoint(a, sa, line.fromAt) : line.from.point;
      const p1 = b ? sidePoint(b, sb, line.toAt) : line.to.point;
      return simplify([p0, firstH ? { x: p1.x, y: p0.y } : { x: p0.x, y: p1.y }, p1]);
    }
    const p0 = a ? sidePoint(a, line.fromSide, line.fromAt) : line.from.point;
    const p1 = b ? sidePoint(b, line.toSide, line.toAt) : line.to.point;
    const d0 = a ? DIR[line.fromSide] : b ? dirToward(p0, p1) : dirToward(p0, p1);
    const d1 = b ? DIR[line.toSide] : { x: -dirToward(p0, p1).x, y: -dirToward(p0, p1).y };
    const shift = line.lane ? [(line.shift?.[0] || 0) + line.lane * 10, ...(line.shift || []).slice(1)] : line.shift;
    return orthoPath(p0, d0, p1, d1, shift, undefined, [a, b].filter(Boolean));
  }

  // ---- SVG を書く ----
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const n = (v) => String(Math.round(v * 100) / 100);
  const safeId = (id) => String(id || "d").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60);

  function textLines(text, x, y, box, size) {
    const lines = String(text).split("\n");
    const lh = size * 1.3;
    const valign = box.valign || "middle";
    const top = valign === "top" ? box.y + size + 4 : valign === "bottom" ? box.y + box.h - 4 - lh * (lines.length - 1) : y - (lh * (lines.length - 1)) / 2 + size * 0.35;
    return lines.map((t, i) => '<tspan x="' + n(x) + '" y="' + n(top + i * lh) + '">' + esc(t) + "</tspan>").join("");
  }

  // ---- 図形の中の文字 ----
  // 描く関数は DOM を使わない(P28)ので、字の幅は文字の種類からの見積もり。書体で実際の幅は変わるため、少し広めに見積もる。
  const MIN_FONT_SIZE = 6;
  const LINE_HEIGHT = 1.25;
  function charWidth(c) {
    const code = c.codePointAt(0);
    if (code >= 0x2e80 || (code >= 0xff00 && code <= 0xffef)) return 1;
    if (c === " ") return 0.3;
    if ("il.,:;'|!`".includes(c)) return 0.3;
    if ("fjrtI()[]{}\"".includes(c)) return 0.4;
    if ("mwMW@%".includes(c)) return 0.9;
    if (/[A-Z]/.test(c)) return 0.68;
    return 0.57;
  }
  const textWidth = (s, size, bold) => [...s].reduce((sum, c) => sum + charWidth(c), 0) * size * (bold ? 1.08 : 1.03);

  // 折り返しの単位。英数は語ごと、日本語は1字ごと。閉じかっこ・句読点は行の頭に来ないよう前の字に付ける。
  function wrapUnits(paragraph) {
    const out = [];
    for (const m of paragraph.matchAll(/[\x21-\x7E]+|\s+|./gu)) {
      const u = m[0];
      const last = out[out.length - 1];
      if (last !== undefined && !/^\s/.test(last) && /^[、。，．）」』】〕！？ー…・：；]/.test(u)) out[out.length - 1] = last + u;
      else if (last !== undefined && /[（「『【〔]$/.test(last)) out[out.length - 1] = last + u;
      else out.push(u);
    }
    return out;
  }

  // 行ごとの幅(widths)に、文字を前から詰める。入りきらなければ null。
  function wrapInto(text, widths, size, bold) {
    const lines = [];
    const fits = (s) => textWidth(s, size, bold) <= widths[lines.length];
    for (const paragraph of String(text).split("\n")) {
      let cur = "";
      for (const unit of wrapUnits(paragraph)) {
        if (lines.length >= widths.length) return null;
        if (!cur && /^\s+$/.test(unit)) continue;
        if (fits((cur + unit).trimEnd())) { cur += unit; continue; }
        if (cur.trim()) {
          lines.push(cur.trimEnd());
          if (lines.length >= widths.length) return null;
          cur = "";
          if (/^\s+$/.test(unit)) continue;
          if (fits(unit.trimEnd())) { cur = unit; continue; }
        }
        // 1語が1行に入らないときは、字の途中で切る。
        for (const c of unit) {
          if (fits(cur + c)) { cur += c; continue; }
          if (!cur) return null;
          lines.push(cur);
          if (lines.length >= widths.length) return null;
          cur = fits(c) ? c : null;
          if (cur === null) return null;
        }
      }
      if (lines.length >= widths.length) return null;
      lines.push(cur.trimEnd());
    }
    return lines;
  }

  // はみ出してよいかの既定。文字だけ・人・囲みは図形の外に文字を置く形なので、はみ出してよい。
  const overflowDefault = (shape) => shape === "text" || LABEL_BELOW.includes(shape) || shape === "frame" || shape === "callout";
  const textOverflows = (b) => b.overflow ?? overflowDefault(b.shape);

  // はみ出さないときの置き方: 図形の中の形に合わせて行ごとの幅を決めて折り返し、入らなければ字を小さくする
  // (ユーザー指示「はみ出してよくない場合は、文字の大きさを自動で調整してほしい」2026-12-02)。返すのは字の大きさと、行ごとの文字・位置。
  function fitText(b) {
    const area = innerOf(b);
    const ys = area.map((p) => p.y);
    const yTop = Math.min(...ys) + 3, yBottom = Math.max(...ys) - 3;
    const base = b.size ?? DEFAULT_FONT_SIZE;
    const valign = b.valign || "middle";
    const band = (top, lh, pad) => {
      let left = -Infinity, right = Infinity;
      for (const y of [top + 0.5, top + lh / 2, top + lh - 0.5]) {
        const s = spanAt(area, y);
        if (!s) return null;
        left = Math.max(left, s[0] + pad);
        right = Math.min(right, s[1] - pad);
      }
      return right > left ? [left, right] : null;
    };
    // 1つの大きさで、いちばん少ない行数の置き方。
    const attempt = (size) => {
      const lh = size * LINE_HEIGHT;
      const pad = Math.max(3, size * 0.35);
      for (let count = 1; count * lh <= yBottom - yTop + 1e-6; count++) {
        const blockHeight = count * lh;
        const preferred = valign === "top" ? yTop : valign === "bottom" ? yBottom - blockHeight : (yTop + yBottom) / 2 - blockHeight / 2;
        const tops = [];
        for (let t = yTop; t + blockHeight <= yBottom + 1e-6; t += Math.max(1, lh / 4)) tops.push(t);
        tops.sort((p, q) => Math.abs(p - preferred) - Math.abs(q - preferred));
        for (const top of tops) {
          const spans = [];
          for (let i = 0; i < count; i++) {
            const s = band(top + i * lh, lh, pad);
            if (!s) break;
            spans.push(s);
          }
          if (spans.length < count) continue;
          const widths = spans.map((s) => s[1] - s[0]);
          let lines = wrapInto(b.text, widths, size, b.bold);
          if (!lines || lines.length < count) continue;
          // 行の長さをそろえる(最後の行に1字だけ落ちないように): 行数が変わらない範囲で、幅をいちばん狭めて詰め直す。
          if (count > 1) {
            let lo = 0.3, hi = 1;
            for (let k = 0; k < 10; k++) {
              const mid = (lo + hi) / 2;
              const tried = wrapInto(b.text, widths.map((w) => w * mid), size, b.bold);
              if (tried && tried.length === count) hi = mid; else lo = mid;
            }
            lines = wrapInto(b.text, widths.map((w) => w * hi), size, b.bold) || lines;
          }
          return { size, count, lines: lines.map((t, i) => ({ t, span: spans[i], y: top + i * lh + lh / 2 + size * 0.35 })) };
        }
      }
      return null;
    };
    let found = null;
    for (let size = base; ; size = Math.max(MIN_FONT_SIZE, size - Math.max(0.5, size * 0.08))) {
      found = attempt(size);
      if (found || size <= MIN_FONT_SIZE) break;
    }
    if (!found) return null;
    // 少し(15% まで)小さくすれば行が減るなら、そちらを選ぶ(「定義済み処|理」のように短い名前が割れるのを避ける)。
    for (let size = found.size - 0.5; found.count > 1 && size >= Math.max(MIN_FONT_SIZE, found.size * 0.85); size -= 0.5) {
      const fewer = attempt(size);
      if (fewer && fewer.count < found.count) return fewer;
    }
    return found;
  }

  // 図形の中で文字を書ける形(編集画面が、文字を直す欄を図形の形のまま重ねるため)。はみ出す形・下に置く形は null。
  // 返すのは、書ける範囲を囲む四角(x・y・w・h)、字の大きさ、1行目の上までの高さ(top)、高さごとの左右の端(edges。四角の左上から測る)。
  // 編集画面はこの端に沿って折り返すので、打っている間も、確定したあとと同じ形に折り返して見える。空の文字でも1行ぶんで決める。
  function textFrame(b) {
    if (textOverflows(b) || !shrinksText(b.shape)) return null;
    const fitted = fitText({ ...b, text: b.text || "あ" });
    if (!fitted) return null;
    const area = innerOf(b);
    const xs = area.map((p) => p.x), ys = area.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
    const pad = Math.max(3, fitted.size * 0.35);
    const edges = [];
    for (let i = 0; i <= 40; i++) {
      const at = y + (h * i) / 40;
      const s = spanAt(area, Math.min(y + h - 0.01, Math.max(y + 0.01, at)));
      edges.push(s ? { y: at - y, left: Math.min(w / 2, s[0] + pad - x), right: Math.max(w / 2, s[1] - pad - x) } : { y: at - y, left: w / 2, right: w / 2 });
    }
    const lh = fitted.size * LINE_HEIGHT;
    const top = fitted.lines[0].y - fitted.size * 0.35 - lh / 2 - y;
    return { x, y, w, h, size: fitted.size, lineHeight: LINE_HEIGHT, top: Math.max(0, top), edges };
  }

  // 図形の文字を <text> にする。
  function boxTextSvg(b) {
    const { x, y, w, h } = b;
    const align = b.align || "center";
    const anchor = align === "left" ? "start" : align === "right" ? "end" : "middle";
    const open = (size, a) => '<text text-anchor="' + a + '" font-size="' + n(size) + '" fill="' + (b.color ?? window.SingleHtmlFormat.DEFAULT_TEXT_COLOR) + '"' + (b.bold ? ' font-weight="bold"' : "") + (b.italic ? ' font-style="italic"' : "") + (b.strike ? ' text-decoration="line-through"' : "") + ">";
    const fitted = !textOverflows(b) && shrinksText(b.shape) ? fitText(b) : null;
    if (fitted) {
      const at = (s) => (align === "left" ? s[0] : align === "right" ? s[1] : (s[0] + s[1]) / 2);
      return open(fitted.size, anchor) + fitted.lines.map((l) => '<tspan x="' + n(at(l.span)) + '" y="' + n(l.y) + '">' + esc(l.t) + "</tspan>").join("") + "</text>";
    }
    const size = b.size ?? DEFAULT_FONT_SIZE;
    if (b.shape === "frame") return open(size, "start") + textLines(b.text, x + 8, y, { ...b, valign: "top" }, size) + "</text>";
    if (LABEL_BELOW.includes(b.shape)) return open(size, anchor) + textLines(b.text, x + w / 2, y + h / 2, { ...b, valign: "top", y: y + h + 2 }, size) + "</text>";
    const tx = align === "left" ? x + 6 : align === "right" ? x + w - 6 : x + w / 2;
    return open(size, anchor) + textLines(b.text, tx, y + h / 2, b, size) + "</text>";
  }

  // 編集画面が図形・線を見分ける目印。id が無い(ぼかしの写し)ときは付けない。
  const mark = (name, id) => (id == null ? "" : " " + name + '="' + esc(id) + '"');

  // 四角。round は角の丸み(0 なら角)、rest はほかの属性(塗り・線など)。
  const rectSvg = (r, round, rest) => '<rect x="' + n(r.x) + '" y="' + n(r.y) + '" width="' + n(r.w) + '" height="' + n(r.h) + '"' + (round ? ' rx="' + n(round) + '"' : "") + rest + "/>";

  const pathOf = (points) => "M" + points.map((p) => n(p.x) + " " + n(p.y)).join(" L") + " Z";

  function boxSvg(b) {
    const fill = b.fill ?? (b.shape === "text" || b.shape === "frame" ? "none" : "#FFFFFF");
    const stroke = b.stroke ?? (b.shape === "text" ? "none" : "#444441");
    const sw = b.width ?? 1.2;
    const attrs = ' fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + n(sw) + '"' + dashAttr(b.dash, sw);
    const { x, y, w, h } = b;
    let shape = "";
    // 文字だけの形も、塗り・枠線を付けられる四角として描く(既定は塗りも枠線も無し。枠線を選んでも出なかった。ユーザー指摘 2026-12-11)。
    if (["rect", "frame", "text"].includes(b.shape)) shape = b.shape === "text" && fill === "none" && stroke === "none" ? "" : rectSvg(b, b.round, attrs);
    else if (b.shape === "rounded") shape = rectSvg(b, b.round ?? Math.min(12, h / 2), attrs);
    else if (b.shape === "ellipse") shape = '<ellipse cx="' + n(x + w / 2) + '" cy="' + n(y + h / 2) + '" rx="' + n(w / 2) + '" ry="' + n(h / 2) + '"' + attrs + "/>";
    else if (b.shape === "cylinder") {
      const ry = Math.min(h / 4, 12);
      shape = '<path d="M' + n(x) + " " + n(y + ry) + " A" + n(w / 2) + " " + n(ry) + " 0 0 1 " + n(x + w) + " " + n(y + ry) + " V" + n(y + h - ry) + " A" + n(w / 2) + " " + n(ry) + " 0 0 1 " + n(x) + " " + n(y + h - ry) + ' Z"' + attrs + "/>"
        + '<path d="M' + n(x) + " " + n(y + ry) + " A" + n(w / 2) + " " + n(ry) + " 0 0 0 " + n(x + w) + " " + n(y + ry) + '" fill="none" stroke="' + stroke + '" stroke-width="' + n(sw) + '"/>';
    } else if (b.shape === "terminator") {
      shape = rectSvg(b, Math.min(h / 2, w / 2), attrs);
    } else if (b.shape === "documents") {
      const o = stackGap(w, h);
      const sheet = (dx, dy) => pathOf(absolute({ x: x + dx, y: y + dy }, docOutline(w - 2 * o, h - 2 * o)));
      shape = '<path d="' + sheet(2 * o, 0) + '"' + attrs + "/>" + '<path d="' + sheet(o, o) + '"' + attrs + "/>" + '<path d="' + sheet(0, 2 * o) + '"' + attrs + "/>";
    } else if (b.shape === "predefined") {
      const k = Math.min(w * 0.1, 14);
      shape = rectSvg(b, 0, attrs)
        + '<path d="M' + n(x + k) + " " + n(y) + " V" + n(y + h) + " M" + n(x + w - k) + " " + n(y) + " V" + n(y + h) + '" fill="none" stroke="' + stroke + '" stroke-width="' + n(sw) + '"/>';
    } else if (b.shape === "internal-storage") {
      const kx = Math.min(w * 0.15, 14), ky = Math.min(h * 0.25, 12);
      shape = rectSvg(b, 0, attrs)
        + '<path d="M' + n(x + kx) + " " + n(y) + " V" + n(y + h) + " M" + n(x) + " " + n(y + ky) + " H" + n(x + w) + '" fill="none" stroke="' + stroke + '" stroke-width="' + n(sw) + '"/>';
    } else if (SHAPE_GEOMETRY[b.shape] && !["rect", "frame", "text", "rounded", "ellipse", "cylinder", "person", "image"].includes(b.shape)) {
      shape = '<path d="' + pathOf(outlineOf(b)) + '"' + attrs + "/>";
    } else if (b.shape === "image") {
      // 絵の中身(href)は描く側が添付から入れる(この関数は DOM も添付も使わない純粋な関数のため)。
      // エディタは app.js、保存HTMLは添付の絵を入れる仕組み(data-attachment-image)が入れる。
      shape = (b.fill && b.fill !== "none" ? rectSvg(b, 0, ' fill="' + b.fill + '" stroke="none"') : "")
        + (b.file ? imageOnlySvg(b) : rectSvg(b, 0, ' fill="#F1F1EF" stroke="#B4B2A9" stroke-dasharray="4 3"'))
        + (b.stroke && b.stroke !== "none" ? rectSvg(b, 0, ' fill="none" stroke="' + b.stroke + '" stroke-width="' + n(sw) + '"' + dashAttr(b.dash, sw)) : "");
    } else if (b.shape === "blur") {
      // ぼかしの中身(下の画像のぼけた写し)は renderSvg が作る(ほかの図形を見る必要があるため)。ここは押せる枠だけ。
      // 文書の中では見えない枠で、編集画面だけが CSS で破線にする。
      shape = rectSvg(b, 0, ' class="doc-diagram-blur" fill="transparent" stroke="none"');
    } else if (b.shape === "pen" || b.shape === "marker") {
      const points = b.path || [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }];
      const marker = b.shape === "marker";
      const color = b.stroke && b.stroke !== "none" ? b.stroke : marker ? PALETTE.yellow.fill : "#444441";
      // 蛍光ペンは乗算で重ね、下の絵や文字を消さない。
      shape = '<path d="M' + points.map((p) => n(x + p.x * w) + " " + n(y + p.y * h)).join(" L") + '" fill="none" stroke="' + color
        + '" stroke-width="' + n(b.width ?? (marker ? 14 : 2.5)) + '" stroke-linecap="round" stroke-linejoin="round"' + (marker ? ' style="mix-blend-mode:multiply"' : "") + "/>";
    } else if (b.shape === "person") {
      const r = Math.min(w / 3, h / 6);
      const cx = x + w / 2;
      const neck = y + 2 * r, hip = y + h * 0.62, arm = y + 2 * r + h * 0.12;
      shape = '<circle cx="' + n(cx) + '" cy="' + n(y + r) + '" r="' + n(r) + '"' + attrs + "/>"
        + '<path d="M' + n(cx) + " " + n(neck) + " V" + n(hip) + " M" + n(x) + " " + n(arm) + " H" + n(x + w) + " M" + n(x + w * 0.1) + " " + n(y + h) + " L" + n(cx) + " " + n(hip) + " L" + n(x + w * 0.9) + " " + n(y + h) + '" fill="none" stroke="' + stroke + '" stroke-width="' + n(sw) + '"/>';
    }
    const text = b.text ? boxTextSvg(b) : "";
    return "<g" + mark("data-diagram-id", b.id) + rotateAttr(b) + opacityAttr(b) + ">" + (b.blurred || "") + shape + text + "</g>";
  }
  // 破線・点線の模様は、ふつうの太さ(1.5)までの長さで決めてあり、太い線ではその分だけ伸ばす(伸ばさないと、太い線で目が詰まって
  // 点線が縦の細い線の並びに見えた。ユーザー指摘 2026-12-11)。
  const dashAttr = (dash, width = 1.5) => {
    if (!dash || dash === "none") return "";
    const k = Math.max(1, width / 1.5);
    return ' stroke-dasharray="' + (k === 1 ? dash : dash.split(" ").map((v) => n(Number(v) * k)).join(" ")) + '"';
  };
  const rotateAttr = (b, sign = 1) => (b.rotate ? ' transform="rotate(' + n(sign * b.rotate) + " " + n(b.x + b.w / 2) + " " + n(b.y + b.h / 2) + ')"' : "");
  const opacityAttr = (b) => (b.opacity !== undefined && b.opacity < 1 ? ' opacity="' + n(b.opacity) + '"' : "");

  // 画像の絵だけ(塗り・枠・文字を除く)。ぼかしが下の画像を写すときにも使う。
  function imageOnlySvg(b) {
    const { x, y, w, h } = b;
    const image = '<image data-attachment-image="' + esc(b.file) + '"';
    if (!b.crop) return image + ' x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" preserveAspectRatio="xMidYMid meet"/>';
    // 切り抜きは、元の画像全体を 1×1 に置いた内側の座標で、見せる範囲を viewBox にする(枠の外は svg が切る)。
    const f = (v) => String(Math.round(v * 10000) / 10000);
    return '<svg x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" viewBox="' + b.crop.map(f).join(" ") + '" preserveAspectRatio="none" overflow="hidden">'
      + image + ' x="0" y="0" width="1" height="1" preserveAspectRatio="none"/></svg>';
  }

  // ぼかし: 自分より後ろ(先に描く)にあるものを全部写してぼかし、自分の枠で切る。
  // 下の絵をそのままぼかす仕組み(BackgroundImage・backdrop-filter)は SVG の中では効かないので、写しを使う。画像だけでなく、
  // 矢印・文字・図形もぼかす(画像だけだと、文字の上に置いても何も起きなかった。ユーザー指摘 2026-12-11)。
  // 写しからは選ぶための目印を外す(編集画面が写しを本物と取り違えないように。押すとぼかし自身が選ばれる)。
  function blurredSvg(b, under, prefix, defs) {
    if (!under) return "";
    const amount = Math.max(3, Math.min(24, Math.min(b.w, b.h) / 8));
    const id = prefix + "-blur-" + safeId(b.id);
    defs.set(id, '<filter id="' + id + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="' + n(amount) + '"/></filter>');
    return '<svg x="' + n(b.x) + '" y="' + n(b.y) + '" width="' + n(b.w) + '" height="' + n(b.h) + '" viewBox="' + [b.x, b.y, b.w, b.h].map(n).join(" ") + '" overflow="hidden">'
      // 写しの下に白を敷く(透けると、下の元の文字や線がくっきり見えたままになる)。白は枠より広く敷き、写しと一緒にぼかす
      // (枠ちょうどの白を別に置くと、縁に白い線が出た)。
      + "<g" + rotateAttr(b, -1) + '><g filter="url(#' + id + ')">' + rectSvg({ x: b.x - b.w - b.h, y: b.y - b.w - b.h, w: 3 * (b.w + b.h), h: 3 * (b.w + b.h) }, 0, ' fill="#FFFFFF"') + under + "</g></g></svg>";
  }

  // 両端の形。大きさはキャンバスの単位で、細い線では 10、太い線では太さに合わせて大きくする(太い線に付けた矢印が、
  // 線の中に隠れて見えなかった。ユーザー指摘 2026-12-11)。back は、線の端を手前で止めたぶん(形の中の単位)、形を前へずらす量。
  const markerSize = (width) => Math.max(10, width * 3.5);
  // 太い線は、矢印などの形の下で線の四角い端が形からはみ出すので、端を形の中まで手前で止める(細い線は今までのまま)。
  // 開いた矢印は、線が先まで通るのが自然な形なので、止めない(腕の太さを線に合わせる)。
  // 白抜きの丸・四角は、丸と同じく中心を線の端にする(形の中で線が隠れるので止めない。ユーザー指示 2026-12-11「丸と白抜きの丸で先端の位置が違う」「四角も中心に」)。
  const TRIM_KINDS = ["arrow", "triangle", "diamond", "diamond-open"];
  const trimsEnd = (width, kind) => width > 2.5 && TRIM_KINDS.includes(kind);
  const openArm = (arm) => Math.max(1.5, arm);
  function markerDefs(prefix, color, kind, size = 10, back = 0, arm = 0) {
    const id = prefix + "-" + kind + "-" + color.replace("#", "") + (size !== 10 ? "-s" + Math.round(size * 10) : "") + (back ? "-b" + back : "") + (arm ? "-a" + Math.round(arm * 10) : "");
    // 矢印・開いた矢印・白抜きの三角は、先端を線の端(動かす点)に置く(ユーザー指示 2026-12-11「矢印の先端がドラッグポイントになるように」)。
    let body = "", ref = 10, w = 10;
    if (kind === "arrow") body = '<path d="M0 0 L10 5 L0 10 z" fill="' + color + '"/>';
    else if (kind === "open") {
      // 開いた矢印は、折り曲げた線ではなく、外側の形どおりの塗った山形で描く(線を折ると外の角がとがって伸び、先端が線の端より前に出た。
      // ユーザー指摘 2026-12-11)。t は腕の太さ。外側の縁が (0,0)→(10,5)→(0,10)、内側の縁はそこから t だけ内へ、内側の角は (10 - 2.236t, 5)。
      const t = openArm(arm);
      body = '<path d="M0 0 L10 5 L0 10 L' + n(-0.447 * t) + " " + n(10 - 0.894 * t) + " L" + n(10 - 2.236 * t) + " 5 L" + n(-0.447 * t) + " " + n(0.894 * t) + ' z" fill="' + color + '"/>';
    }
    else if (kind === "triangle") {
      // 白抜きの三角も、縁を線で描かず、外側の三角を塗ってから内側を白で塗る(縁を線で描くと外の角が伸び、先端が線の端より前に出た。
      // ユーザー指摘 2026-12-11)。内側は、外側の三角を内心へ縁の太さぶん縮めたもの。
      // 縁の太さは、中の白が十分に残るよう、腕の太さの半分ほど(三角は小さいので、線と同じ太さにすると中が埋まる)。
      const t = Math.max(0.9, arm * 0.55);
      const outerTri = [[0, 0.5], [10, 5], [0, 9.5]];
      const inc = [2.91, 5], r = 2.91;
      const k = Math.max(0, (r - t) / r);
      const tri = (pts) => "M" + pts.map(([x, y]) => n(x) + " " + n(y)).join(" L") + " z";
      body = '<path d="' + tri(outerTri) + '" fill="' + color + '"/>' + (k > 0 ? '<path d="' + tri(outerTri.map(([x, y]) => [inc[0] + (x - inc[0]) * k, inc[1] + (y - inc[1]) * k])) + '" fill="#FFFFFF"/>' : "");
    }
    else if (kind === "dot") { body = '<circle cx="5" cy="5" r="4" fill="' + color + '"/>'; ref = 5; }
    else if (kind === "circle") { body = '<circle cx="5" cy="5" r="4" fill="#FFFFFF" stroke="' + color + '" stroke-width="' + n(Math.max(1.2, arm)) + '"/>'; ref = 5; }
    else if (kind === "diamond") { body = '<path d="M0 5 L5 1 L10 5 L5 9 z" fill="' + color + '"/>'; ref = 10; }
    else if (kind === "diamond-open") { body = '<path d="M0.5 5 L5 1 L9.5 5 L5 9 z" fill="#FFFFFF" stroke="' + color + '" stroke-width="1.2"/>'; ref = 10; }
    else if (kind === "box") { body = '<rect x="1" y="1" width="8" height="8" fill="' + color + '"/>'; ref = 5; }
    else if (kind === "bar") { body = '<path d="M5 0 V10" stroke="' + color + '" stroke-width="1.5"/>'; ref = 5; }
    ref -= back;
    return { id, svg: '<marker id="' + id + '" viewBox="0 0 ' + w + ' 10" refX="' + n(ref) + '" refY="5" markerWidth="' + n(size * w / 10) + '" markerHeight="' + n(size) + '" markerUnits="userSpaceOnUse" overflow="visible" orient="auto-start-reverse">' + body + "</marker>" };
  }

  // 曲がり角を丸めた path。半径は前後の線の長さの半分まで。
  function polylinePath(points, round, jumps) {
    let d = "M" + n(points[0].x) + " " + n(points[0].y);
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      const prev = points[i - 1];
      const segJumps = jumps?.get(i) || [];
      let start = prev;
      if (i > 1 && round) {
        const q = points[i - 2];
        const r = Math.min(round, dist(q, prev) / 2, dist(prev, p) / 2);
        start = toward(prev, p, r);
      }
      for (const j of segJumps) {
        const r = 5;
        const before = toward(j, start, r), after = toward(j, p, r);
        d += " L" + n(before.x) + " " + n(before.y);
        if (j.kind === "gap") d += " M" + n(after.x) + " " + n(after.y);
        else d += " A" + n(r) + " " + n(r) + " 0 0 1 " + n(after.x) + " " + n(after.y);
      }
      if (i < points.length - 1 && round) {
        const next = points[i + 1];
        const r = Math.min(round, dist(prev, p) / 2, dist(p, next) / 2);
        const a = toward(p, prev, r), b = toward(p, next, r);
        d += " L" + n(a.x) + " " + n(a.y) + " Q" + n(p.x) + " " + n(p.y) + " " + n(b.x) + " " + n(b.y);
      } else d += " L" + n(p.x) + " " + n(p.y);
    }
    return d;
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const toward = (from, to, r) => {
    const d = dist(from, to) || 1;
    return { x: from.x + ((to.x - from.x) * r) / d, y: from.y + ((to.y - from.y) * r) / d };
  };

  function curvePath(line) {
    const [p0, p1] = line.points;
    const k = Math.max(30, dist(p0, p1) / 2.5);
    const d0 = line.boxA ? DIR[line.fromSide] : dirToward(p0, p1);
    const d1 = line.boxB ? DIR[line.toSide] : { x: -dirToward(p0, p1).x, y: -dirToward(p0, p1).y };
    return "M" + n(p0.x) + " " + n(p0.y) + " C" + n(p0.x + d0.x * k) + " " + n(p0.y + d0.y * k) + " " + n(p1.x + d1.x * k) + " " + n(p1.y + d1.y * k) + " " + n(p1.x) + " " + n(p1.y);
  }

  // 交差の飛び越え: あとに描く線が、先に描いた線を横切る所に弧(またはすき間)を入れる。
  function crossings(lines, mode) {
    const result = new Map();
    const drawn = [];
    for (const line of lines) {
      if (!line.points || line.route === "curve") continue;
      const kind = line.jump || mode || "none";
      const map = new Map();
      if (kind !== "none") {
        for (let i = 1; i < line.points.length; i++) {
          const a = line.points[i - 1], b = line.points[i];
          const hits = [];
          for (const other of drawn) {
            for (let k = 1; k < other.length; k++) {
              const hit = intersect(a, b, other[k - 1], other[k]);
              if (hit) hits.push({ ...hit, kind });
            }
          }
          hits.sort((p, q) => dist(a, p) - dist(a, q));
          const room = hits.filter((h) => dist(a, h) > 6 && dist(b, h) > 6);
          if (room.length) map.set(i, room);
        }
      }
      result.set(line, map);
      drawn.push(line.points);
    }
    return result;
  }

  function intersect(p1, p2, p3, p4) {
    const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
    if (Math.abs(d) < 1e-9) return null;
    const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
    const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
    if (t <= 0.001 || t >= 0.999 || u <= 0.001 || u >= 0.999) return null;
    return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
  }

  function pointAlong(points, at) {
    const total = points.slice(1).reduce((s, p, i) => s + dist(points[i], p), 0);
    let left = total * at;
    for (let i = 1; i < points.length; i++) {
      const len = dist(points[i - 1], points[i]);
      if (left <= len) return toward(points[i - 1], points[i], left);
      left -= len;
    }
    return points[points.length - 1];
  }

  // 字の幅は測れない(DOM を使わない)ので、全角は1字、半角は 0.6 字で見積もる。線の文字の地の大きさにだけ使う。

  // 線の端(i は 0 か最後)を、となりの点へ向かって len だけ手前で止める(短すぎる線は半分まで)。
  function trimEnd(points, i, len) {
    const out = points.slice();
    const p = out[i], q = out[i === 0 ? 1 : i - 1];
    if (!p || !q) return out;
    const d = dist(p, q);
    if (d < 1e-6) return out;
    out[i] = toward(p, q, Math.min(len, d / 2));
    return out;
  }

  // 引き出し線の文字の横の配置。選んでいなければ、横の線の形は線の側に寄せ、下の線の形は真ん中(囲む・囲まないで変えない。
  // 囲むと真ん中に変わって見えた。ユーザー指摘 2026-12-11)。
  function calloutAlign(b, boxes) {
    if (b.align) return b.align;
    if (b.leader !== "side") return "center";
    return calloutGeometry(b, boxes).joint.x < b.x + b.w / 2 ? "left" : "right";
  }

  // 引き出し線は、矢印の先 → 角 → 水平な線の向こうの端を1本の線で描き(角が滑らかにつながる)、文字を枠の中に置く。
  // 矢印の形・太さ・色は、ふつうの線と同じ描き方(lineSvg)を使う。
  function calloutSvg(b, boxes, prefix, defs) {
    const g = calloutGeometry(b, boxes);
    const points = g.target ? [g.target, g.joint, g.shelf[1]] : [g.joint, g.shelf[1]];
    const leader = lineSvg({ id: b.id, points, route: "straight", start: g.target ? b.end ?? "arrow" : "none", end: "none", color: b.stroke ?? "#444441", width: b.width ?? 1.5, dash: b.dash, joined: true },
      prefix, defs, undefined, b.id == null ? "" : ' data-callout-leader=""');
    // 横に線を付けた形は、文字を線の側に寄せる(真ん中に置くと、線と文字の間が空いた)。
    const textBox = { ...b, align: calloutAlign(b, boxes) };
    // 囲む・塗るときは、文字の枠に四角を描く(線の色・太さ・種類は引き出し線と同じ)。
    const frame = b.boxed || (b.fill && b.fill !== "none")
      ? rectSvg(b, b.round, ' fill="' + (b.fill ?? "none") + '" stroke="' + (b.boxed ? b.stroke ?? "#444441" : "none") + '" stroke-width="' + n(b.width ?? 1.5) + '"' + dashAttr(b.dash, b.width ?? 1.5)) : "";
    return "<g" + mark("data-diagram-id", b.id) + opacityAttr(b) + ">" + frame + leader + (b.text ? boxTextSvg(textBox) : "") + "</g>";
  }

  // tag は外側の g に付ける目印(編集画面が線を見分ける)。引き出し線は自分の目印を渡し、ぼかしの写しは目印を付けない。
  function lineSvg(line, prefix, defs, jumps, tag = mark("data-diagram-line", line.id)) {
    const color = line.color ?? "#444441";
    const width = line.width ?? 1.5;
    const ends = [["start", line.start ?? "none"], ["end", line.end ?? "none"]];
    const curved = line.route === "curve" && !line.via;
    const size = markerSize(width);
    let markers = "";
    let points = line.points;
    for (const [side, kind] of ends) {
      if (kind === "none") continue;
      // 中が抜けた形の縁は、太い線では線と同じ太さに見えるようにする(形の中の単位に直す)。
      const arm = size > 10 ? (10 * width) / size : 0;
      // 先端を線の端に置く形は、線の四角い端が先からはみ出さないよう、線を形の中で止める(形の大きさに対する割合)。
      // 開いた矢印は、線の縁が腕に入る所まで(腕の中心線は |y| = 5 - x/2)。
      let back = 0;
      if (!curved) {
        if (kind === "arrow" || kind === "triangle") back = 0.6;
        // 開いた矢印は、線を山形の内側の角まで届かせる(手前で止めると、角の中に白いすき間が残った)。
        else if (kind === "open") back = (2.236 * openArm(arm)) / 10;
        else if (trimsEnd(width, kind)) back = 0.6;
      }
      const m = markerDefs(prefix, color, kind, size, Math.round(back * 100) / 10, arm);
      defs.set(m.id, m.svg);
      markers += " marker-" + side + '="url(#' + m.id + ')"';
      const at = side === "start" ? 0 : points.length - 1;
      if (back) points = trimEnd(points, at, size * back);
    }
    const d = curved ? curvePath(line) : polylinePath(points, line.round ?? 0, jumps);
    const caps = line.joined ? ' stroke-linecap="round" stroke-linejoin="round"' : "";
    let svg = '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + n(width) + '"' + caps + dashAttr(line.dash, width) + markers + "/>";
    if (line.label) {
      const size = line.size ?? 12;
      const p = line.route === "curve" && !line.via ? pointAlong([line.points[0], line.points[1]], line.label_at ?? 0.5) : pointAlong(line.points, line.label_at ?? 0.5);
      const rows = String(line.label).split("\n");
      const w = Math.max(...rows.map((r) => textWidth(r, size))) + 6;
      const h = rows.length * size * 1.3 + 2;
      svg += '<rect x="' + n(p.x - w / 2) + '" y="' + n(p.y - h / 2) + '" width="' + n(w) + '" height="' + n(h) + '" fill="#FFFFFF"/>'
        + '<text text-anchor="middle" font-size="' + n(size) + '" fill="' + color + '">' + textLines(line.label, p.x, p.y, { y: p.y - h / 2, h }, size) + "</text>";
    }
    const opacity = line.opacity !== undefined && line.opacity < 1 ? ' opacity="' + n(line.opacity) + '"' : "";
    return "<g" + tag + opacity + ">" + svg + "</g>";
  }

  function bounds(boxes, lines) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    for (const b of boxes.values()) {
      if (b.shape === "callout") {
        const g = calloutGeometry(b, boxes);
        [...g.shelf, g.target].filter(Boolean).forEach((p) => add(p.x, p.y));
      }
      add(b.x, b.y);
      add(b.x + b.w, b.y + b.h + (LABEL_BELOW.includes(b.shape) && b.text ? (b.size ?? DEFAULT_FONT_SIZE) * 1.6 * String(b.text).split("\n").length : 0));
    }
    for (const line of lines) (line.points || []).forEach((p) => add(p.x, p.y));
    if (x0 === Infinity) return { x: 0, y: 0, w: 200, h: 100 };
    return { x: x0 - MARGIN, y: y0 - MARGIN, w: x1 - x0 + MARGIN * 2, h: y1 - y0 + MARGIN * 2 };
  }

  // コードから SVG の文字列を描く。id は図ごとに変え、両端の形(marker)の id が文書の中の別の図とぶつからないようにする。
  function renderSvg(code, options = {}) {
    const { model, problems } = typeof code === "string" ? parse(code) : { model: code, problems: [] };
    const { boxes, lines } = layoutLines(model);
    const prefix = "dgm-" + safeId(options.id);
    const defs = new Map();
    const jumps = crossings(lines.filter((l) => !l.missing), model.canvas.jump);
    // 端どうしが同じ所にある線(太さと色が同じもの)は、端と曲がりを丸くして、1本の線のようにつなげて見せる(四角い端が重なるだけだと、
    // 継ぎ目が欠けて見えた。ユーザー指示 2026-12-11)。
    const drawn = lines.filter((l) => !l.missing && l.points?.length);
    const endsOf = (l) => [l.points[0], l.points[l.points.length - 1]];
    for (const l of drawn) {
      l.joined = drawn.some((o) => o !== l && (o.width ?? 1.5) === (l.width ?? 1.5) && (o.color ?? "#444441") === (l.color ?? "#444441")
        && endsOf(l).some((p) => endsOf(o).some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.75)));
    }
    // id を外して描くと、編集画面が見分ける目印の無い写しになる(ぼかしが下の絵を写すときに使う)。
    const drawItem = (item, withId) => {
      if (item.kind === "box") {
        const b = boxes.get(item.id);
        const box = withId ? b : { ...b, id: null };
        return b.shape === "callout" ? calloutSvg(box, boxes, prefix, defs) : boxSvg(box);
      }
      const line = lines.find((l) => l.id === item.id);
      return line && !line.missing ? lineSvg(withId ? line : { ...line, id: null }, prefix, defs, jumps.get(line)) : "";
    };
    const body = [];
    // ぼかしが写すのは、ぼかし以外のもの(前のぼかしの写しまで写すと、ぼかしを1つ足すごとに描く量が倍になる)。
    const below = [];
    for (const item of model.items) {
      const b = item.kind === "box" ? boxes.get(item.id) : null;
      if (b?.shape === "blur") body.push(boxSvg({ ...b, blurred: blurredSvg(b, below.map((other) => drawItem(other, false)).join(""), prefix, defs) }));
      else {
        body.push(drawItem(item, true));
        below.push(item);
      }
    }
    // options.view は、画像に焼き込むときに画像の枠だけを描くため。
    const view = options.view || (model.canvas.width && model.canvas.height ? { x: 0, y: 0, w: model.canvas.width, h: model.canvas.height } : bounds(boxes, lines));
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" class="doc-diagram-svg" viewBox="' + [view.x, view.y, view.w, view.h].map(n).join(" ") + '" width="' + n(view.w) + '" height="' + n(view.h) + '" role="img" font-family="sans-serif">'
      + (defs.size ? "<defs>" + [...defs.values()].join("") + "</defs>" : "") + body.join("") + "</svg>";
    return { svg, problems, view };
  }

  // ---- コードに書き戻す(編集画面が使う) ----
  const BOX_ORDER = ["x", "y", "w", "h", "shape", "leader", "boxed", "to", "end", "file", "crop", "path", "fill", "stroke", "width", "dash", "round", "color", "size", "bold", "italic", "strike", "align", "valign", "overflow", "rotate", "opacity", "cls", "group"];
  const LINE_ORDER = ["route", "start", "end", "color", "width", "dash", "round", "label_at", "size", "shift", "via", "split", "bundle", "jump", "opacity", "cls", "group"];

  function literal(v) {
    if (typeof v === "string") return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"';
    if (typeof v === "boolean") return v ? "True" : "False";
    if (typeof v === "number") return n(v);
    if (v && v.x !== undefined && v.y !== undefined) return "(" + n(v.x) + ", " + n(v.y) + ")";
    if (Array.isArray(v)) return "[" + v.map(literal).join(", ") + "]";
    return "None";
  }

  const fraction = (k, digits) => String(Math.round(k * digits) / digits);
  const fieldLiteral = (key, value) => (key === "to" && value && typeof value === "object" ? endLiteral(value)
    : key === "crop" && Array.isArray(value) ? "(" + value.map((k) => fraction(k, 10000)).join(", ") + ")"
    : key === "path" && Array.isArray(value) ? "[" + value.map((p) => "(" + fraction(p.x, 1000) + ", " + fraction(p.y, 1000) + ")").join(", ") + "]"
    : literal(key === "group" && Array.isArray(value) && value.length === 1 ? value[0] : value));

  function endLiteral(end) {
    if (end.point) return literal(end.point);
    // 割合は 1000 分の 1 まで書く(座標と同じ 2 桁に丸めると、楕円の斜めの角(0.146)などが縁から外れる)。
    return literal(end.id + (end.side ? "." + end.side : "") + (end.at !== undefined ? "@" + String(Math.round(end.at * 1000) / 1000) : ""));
  }

  // 書き戻すときは色を書いたままの形(名前か #…)で残すため、編集画面は raw の値を持つ items を渡す。
  function serialize(model) {
    const out = [];
    const c = model.canvas || {};
    const canvasArgs = ["width", "height", "grid", "jump"].filter((k) => c[k] !== undefined).map((k) => k + "=" + literal(c[k]));
    if (canvasArgs.length) out.push("canvas(" + canvasArgs.join(", ") + ")");
    for (const [name, style] of Object.entries(model.styles || {})) {
      out.push("style(" + [literal(name), ...[...BOX_ORDER, ...LINE_ORDER].filter((k, i, all) => all.indexOf(k) === i && k !== "group" && style[k] !== undefined).map((k) => k + "=" + literal(style[k]))].join(", ") + ")");
    }
    for (const item of model.items) {
      if (item.kind === "box") {
        const isText = item.shape === "text";
        const args = isText ? [literal(item.id)] : [literal(item.id)];
        if (item.text !== undefined) args.push(literal(item.text));
        for (const k of BOX_ORDER) if (item[k] !== undefined && !(isText && k === "shape")) args.push(k + "=" + fieldLiteral(k, item[k]));
        out.push((isText ? "text(" : "box(") + args.join(", ") + ")");
      } else {
        const isArrow = item.end !== "none";
        const args = [endLiteral(item.from), endLiteral(item.to)];
        if (item.label !== undefined) args.push(literal(item.label));
        for (const k of LINE_ORDER) {
          if (item[k] === undefined) continue;
          if (k === "end" && (item.end === "arrow" || item.end === "none")) continue;
          args.push(k + "=" + fieldLiteral(k, item[k]));
        }
        out.push((isArrow ? "arrow(" : "line(") + args.join(", ") + ")");
      }
    }
    return out.join("\n");
  }

  // 書き戻し用に、色などを書いたままの値で読む(parse は色を #… に直すので、名前で書いた色が消えないように)。
  function parseRaw(code) {
    const { model, problems } = parse(code);
    const lines = String(code || "").split(/\r?\n/);
    for (const item of model.items) {
      let call;
      try { call = parseLine(lines[item.line - 1]); } catch { continue; }
      if (!call) continue;
      for (const key of ["fill", "stroke", "color"]) if (item[key] !== undefined && typeof call.kw[key] === "string") item[key] = call.kw[key];
      if (item.dash !== undefined) item.dash = call.kw.dash;
    }
    for (const [name, style] of Object.entries(model.styles)) {
      const index = lines.findIndex((l) => { try { const c = parseLine(l); return c?.name === "style" && c.args[0] === name; } catch { return false; } });
      if (index < 0) continue;
      const call = parseLine(lines[index]);
      for (const key of ["fill", "stroke", "color"]) if (style[key] !== undefined && typeof call.kw[key] === "string") style[key] = call.kw[key];
      if (style.dash !== undefined) style.dash = call.kw.dash;
    }
    return { model, problems };
  }

  // コードが使う添付(画像)の id。文書の添付の掃除・写し・提案が、ほかのブロックの添付と同じに数えるため(document-format.js の blockAttachmentIds)。
  function imageIdsOf(code) {
    const { model } = parse(code);
    const ids = new Set();
    for (const item of model.items) {
      if (item.kind !== "box") continue;
      const file = item.file ?? model.styles[item.cls]?.file;
      if (file) ids.add(file);
    }
    return [...ids];
  }

  return Object.freeze({ parse, parseRaw, renderSvg, imageIdsOf, serialize, layoutLines, resolvedBox, sidePoint, snapPoints, outlinePointNear, center, textOverflows, textFrame, cropOf, markerSize, calloutGeometry, calloutAlign, shrinksText, PALETTE, SHAPES, CONTENT_SHAPES, MARKERS, ROUTES, SIDES });
})();
