// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// draw.io でコピーした図形・線を、作図の図形・線に変換する(Issue #372)。
// draw.io のクリップボードの形は 2026-12-10 に確かめた(HANDOVER の作図の節): ブラウザ版のメニューの「コピー」は生の mxGraphModel の XML、
// デスクトップ版・ブラウザ版の Ctrl+C は encodeURIComponent した XML。どちらも文字(text/plain)で入る。
// .drawio ファイルの形(<mxfile><diagram>…)と、古い版の圧縮した中身(deflate + base64)も読めるようにしておく。
window.DocumentDiagramDrawio = (() => {
  "use strict";

  // ---- 値 ----
  const MAX_CELLS = 2000;
  const MAX_TEXT = 100000;
  // draw.io の図形の名前 → 作図の形。ここに無い形は四角にして、文字・色・位置を残す(ユーザー決定 2026-12-10「文字入りの四角にする」)。
  const SHAPE_MAP = {
    rhombus: "diamond", ellipse: "ellipse", doubleEllipse: "ellipse", triangle: "triangle", hexagon: "hexagon",
    parallelogram: "parallelogram", trapezoid: "trapezoid", cylinder: "cylinder", cylinder3: "cylinder", datastore: "cylinder",
    umlActor: "person", actor: "person", text: "text", swimlane: "frame", process: "predefined", document: "document",
    manualInput: "manual-input", offPageConnector: "off-page", loopLimit: "loop-start", delay: "delay", display: "display",
    dataStorage: "stored-data", internalStorage: "internal-storage", card: "card",
    "mxgraph.flowchart.start_1": "ellipse", "mxgraph.flowchart.start_2": "ellipse", "mxgraph.flowchart.on-page_reference": "ellipse",
    "mxgraph.flowchart.terminator": "terminator", "mxgraph.flowchart.process": "rect", "mxgraph.flowchart.decision": "diamond",
    "mxgraph.flowchart.data": "parallelogram", "mxgraph.flowchart.document": "document", "mxgraph.flowchart.multi-document": "documents",
    "mxgraph.flowchart.predefined_process": "predefined", "mxgraph.flowchart.stored_data": "stored-data",
    "mxgraph.flowchart.internal_storage": "internal-storage", "mxgraph.flowchart.manual_input": "manual-input",
    "mxgraph.flowchart.manual_operation": "manual-op", "mxgraph.flowchart.delay": "delay", "mxgraph.flowchart.display": "display",
    "mxgraph.flowchart.off-page_reference": "off-page", "mxgraph.flowchart.loop_limit": "loop-start", "mxgraph.flowchart.merge_or_storage": "merge",
    "mxgraph.flowchart.card": "card", "mxgraph.flowchart.extract_or_measurement": "triangle", "mxgraph.flowchart.database": "cylinder",
    "mxgraph.basic.rect": "rect", "mxgraph.basic.ellipse": "ellipse", "mxgraph.basic.triangle": "triangle",
  };
  // 作図の三角は上向き。draw.io の三角は既定で右向きで、direction で向きを変える。
  const DIRECTION_TURN = { east: 90, south: 180, west: 270, north: 0 };
  const ORTHO_STYLES = ["orthogonalEdgeStyle", "segmentEdgeStyle", "entityRelationEdgeStyle", "isometricEdgeStyle", "orthogonal"];

  // ---- クリップボードの文字から mxGraphModel を取り出す ----
  function looksLikeDrawio(text) {
    const head = String(text || "").trimStart().slice(0, 200);
    return /^<(mxGraphModel|mxfile)[\s>]/.test(head) || /^%3C(mxGraphModel|mxfile)(%20|%3E)/i.test(head);
  }

  async function inflate(base64) {
    const bytes = Uint8Array.from(atob(base64.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(stream).text();
  }

  // 返すのは mxGraphModel の要素。読めないときは null。
  async function modelOf(text) {
    let source = String(text || "").trim();
    if (source.length > MAX_TEXT * 10) return null;
    if (/^%3C/i.test(source)) {
      try { source = decodeURIComponent(source); } catch { return null; }
    }
    const doc = new DOMParser().parseFromString(source, "text/xml");
    if (doc.getElementsByTagName("parsererror").length) return null;
    const root = doc.documentElement;
    if (root.nodeName === "mxGraphModel") return root;
    if (root.nodeName !== "mxfile") return null;
    const diagram = root.getElementsByTagName("diagram")[0];
    if (!diagram) return null;
    const inner = diagram.getElementsByTagName("mxGraphModel")[0];
    if (inner) return inner;
    try {
      const packed = await inflate(diagram.textContent || "");
      return modelOf(decodeURIComponent(packed));
    } catch {
      return null;
    }
  }

  // ---- 色 ----
  // draw.io の色は自由なので、本文の色の一覧(作図の色)のいちばん近い色にする(Issue #368 で作図の色は本文の色の一覧から選ぶと決めた)。
  // 本文の色はどれも同じくらいの濃さ(塗りは淡く、文字は濃い)なので、明るさでは比べず、色合い(Lab の色相)で選ぶ。
  // 明るさで比べると、draw.io の淡い黄の塗りが橙に、中くらいの青の線がグレーになった(2026-12-10 に draw.io の既定の色の組で確かめた)。
  // 色相の範囲は、本文の色と draw.io の色の一覧(塗り・線・既定の色の組)を Lab にして、分かれ目を決めた。
  const HUE_RANGES = [
    ["pink", 335, 372], ["red", 12, 45], ["orange", 45, 75], ["yellow", 75, 115], ["green", 115, 168],
    ["teal", 168, 230], ["blue", 230, 306], ["purple", 306, 335],
  ];
  function rgbOf(hex) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return null;
    const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  function lchOf(rgb) {
    const lin = rgb.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const xyz = [
      (lin[0] * 0.4124 + lin[1] * 0.3576 + lin[2] * 0.1805) / 0.95047,
      lin[0] * 0.2126 + lin[1] * 0.7152 + lin[2] * 0.0722,
      (lin[0] * 0.0193 + lin[1] * 0.1192 + lin[2] * 0.9505) / 1.08883,
    ].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
    const a = 500 * (xyz[0] - xyz[1]), b = 200 * (xyz[1] - xyz[2]);
    return { l: 116 * xyz[1] - 16, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
  }
  // 返すのは本文の色の名前。null は作図の既定の色(塗りは白、線・文字は濃いグレー)。
  function nearestName(hex, part) {
    const rgb = rgbOf(hex);
    if (!rgb) return undefined;
    const { l, c, h } = lchOf(rgb);
    const names = new Set(window.SingleHtmlFormat.COLOR_PALETTE.map((item) => item.name));
    const pick = (name) => (names.has(name) ? name : null);
    // 色みの無い色(白・グレー・黒)と、黒に近い暗い色。
    if (c < 6 || l < 25) {
      if (part === "fill") return l >= 99 ? null : pick("gray");
      return l < 35 ? null : pick("gray");
    }
    // 暗くて色みの弱い橙は茶。
    if (h >= 30 && h < 85 && l < 55 && c < 50) return pick("brown");
    const range = HUE_RANGES.find(([, from, to]) => (h >= from && h < to) || (h + 360 >= from && h + 360 < to));
    return pick(range ? range[0] : "gray");
  }
  function colorField(value, part) {
    if (value === undefined || value === "default" || value === "inherit") return undefined;
    if (value === "none") return "none";
    return nearestName(value, part) || undefined;
  }

  // ---- 画像 ----
  // draw.io の画像は style の image= にある。データを埋め込んだもの(data:)だけ画像にする。URL の画像は取りに行かない
  // (アプリの CSP は外へ通信させない。ユーザー決定 2026-12-10「広げない(URL の画像は四角)」)。
  // style は「;」で区切るので、draw.io は「data:image/png;base64,…」を「data:image/png,…」(base64 の印なし)と書く。
  const IMAGE_EXTENSIONS = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg", "image/bmp": "bmp" };
  function imageFileOf(value, index) {
    const m = /^data:(image\/[a-z0-9.+-]+)(;base64)?,([\s\S]*)$/i.exec(String(value || ""));
    if (!m) return null;
    const mime = m[1].toLowerCase();
    if (!IMAGE_EXTENSIONS[mime]) return null;
    let bytes;
    try {
      if (m[2] || /^[A-Za-z0-9+/=\s]+$/.test(m[3])) bytes = Uint8Array.from(atob(m[3].replace(/\s+/g, "")), (c) => c.charCodeAt(0));
      else bytes = new TextEncoder().encode(decodeURIComponent(m[3]));
    } catch {
      return null;
    }
    if (!bytes.length) return null;
    return new File([bytes], "drawio-image-" + index + "." + IMAGE_EXTENSIONS[mime], { type: mime });
  }

  // ---- 文字 ----
  // draw.io の文字は html=1 のとき HTML。行の区切りだけを改行にして、ほかの飾りは落とす。
  function plainText(value, html) {
    const text = String(value || "");
    if (!html) return text.slice(0, MAX_TEXT);
    const marked = text.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(div|p|li|h[1-6])>/gi, "\n");
    const doc = new DOMParser().parseFromString("<body>" + marked + "</body>", "text/html");
    return (doc.body.textContent || "").replace(/ /g, " ").replace(/\n+$/, "").slice(0, MAX_TEXT);
  }

  function styleOf(text) {
    const style = {};
    const parts = String(text || "").split(";").filter(Boolean);
    parts.forEach((part, index) => {
      const at = part.indexOf("=");
      if (at < 0) {
        // 先頭の名前だけの項目は、その形の名前(「ellipse;…」「rhombus;…」)。
        if (index === 0) style.$base = part;
        else style[part] = "1";
      } else style[part.slice(0, at)] = part.slice(at + 1);
    });
    return style;
  }
  // 文字の大きさは draw.io と同じにする(作図の既定は 14 で、draw.io の既定は 12。ユーザー決定 2026-12-10「draw.io と同じ 12 にする」)。
  const DRAWIO_FONT_SIZE = 12;
  const fontSizeOf = (style) => Math.min(200, Math.max(4, num(style.fontSize) ?? DRAWIO_FONT_SIZE));
  const num = (v) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
  const round = (v) => Math.round(v * 100) / 100;

  // ---- 変換 ----
  function cellsOf(model) {
    const cells = new Map();
    const root = model.getElementsByTagName("root")[0];
    if (!root) return cells;
    for (const node of root.children) {
      // ユーザーが値(データ)を付けた図形は <object>・<UserObject> の中に mxCell が入る。文字は label にある。
      let cell = node;
      let id = node.getAttribute("id");
      let value = node.getAttribute("value");
      if (node.nodeName === "object" || node.nodeName === "UserObject") {
        cell = node.getElementsByTagName("mxCell")[0];
        if (!cell) continue;
        value = node.getAttribute("label");
      } else if (node.nodeName !== "mxCell") continue;
      if (!id || cells.size >= MAX_CELLS) continue;
      const geometry = [...cell.children].find((child) => child.nodeName === "mxGeometry");
      const point = (as) => {
        const p = geometry && [...geometry.children].find((child) => child.nodeName === "mxPoint" && child.getAttribute("as") === as);
        return p ? { x: num(p.getAttribute("x")) ?? 0, y: num(p.getAttribute("y")) ?? 0 } : null;
      };
      const array = geometry && [...geometry.children].find((child) => child.nodeName === "Array" && child.getAttribute("as") === "points");
      cells.set(id, {
        id, value, style: styleOf(cell.getAttribute("style")), parent: cell.getAttribute("parent"),
        vertex: cell.getAttribute("vertex") === "1", edge: cell.getAttribute("edge") === "1",
        source: cell.getAttribute("source"), target: cell.getAttribute("target"),
        geo: geometry ? {
          x: num(geometry.getAttribute("x")) ?? 0, y: num(geometry.getAttribute("y")) ?? 0,
          w: num(geometry.getAttribute("width")) ?? 0, h: num(geometry.getAttribute("height")) ?? 0,
          relative: geometry.getAttribute("relative") === "1",
          sourcePoint: point("sourcePoint"), targetPoint: point("targetPoint"),
          points: array ? [...array.children].filter((p) => p.nodeName === "mxPoint").map((p) => ({ x: num(p.getAttribute("x")) ?? 0, y: num(p.getAttribute("y")) ?? 0 })) : [],
        } : null,
      });
    }
    return cells;
  }

  const isGroupCell = (cell) => cell.vertex && (cell.style.$base === "group" || cell.style.group === "1");
  const isEdgeLabel = (cell, cells) => cell.vertex && cells.get(cell.parent)?.edge;

  function shapeOf(style) {
    const name = style.shape || style.$base;
    let shape = SHAPE_MAP[name] || (name === "rect" || name === undefined || name === "label" ? "rect" : null);
    if (style.$base === "text" || style.shape === "text") shape = "text";
    if (style.$base === "swimlane" || style.shape === "swimlane") shape = "frame";
    if (style.$base === "ellipse" && !style.shape) shape = "ellipse";
    if (style.$base === "rhombus" && !style.shape) shape = "diamond";
    if (style.$base === "triangle" && !style.shape) shape = "triangle";
    if ((shape === "rect" || shape === null) && style.rounded === "1") shape = "rounded";
    return shape;
  }

  // draw.io の矢印の名前 → 作図の端の形。endFill=0 は白抜き。
  function markerOf(name, fill) {
    if (!name || name === "none") return "none";
    const hollow = fill === "0";
    if (name === "open" || name === "openThin" || name === "openAsync") return "open";
    if (name === "oval" || name === "circle" || name === "circlePlus") return hollow ? "circle" : "dot";
    if (name === "diamond" || name === "diamondThin") return hollow ? "diamond-open" : "diamond";
    if (name === "box") return "box";
    if (name === "dash" || name === "ERone" || name === "ERmandOne" || name === "halfCircle") return "bar";
    if (name === "block" || name === "classic" || name === "blockThin" || name === "classicThin") return hollow ? "triangle" : "arrow";
    return "arrow";
  }

  function routeOf(style) {
    if (style.curved === "1") return "curve";
    if (style.edgeStyle === "elbowEdgeStyle") return style.elbow === "vertical" ? "elbow-v" : "elbow-h";
    if (ORTHO_STYLES.includes(style.edgeStyle)) return "ortho";
    return "straight";
  }

  // 辺の上の割合(exitX・exitY)を、作図の端(辺と割合)にする。辺の上に無い点(中ほど)は、向きを決めずに作図に任せる。
  function sideOf(x, y) {
    if (x === undefined || y === undefined) return null;
    const near = (a, b) => Math.abs(a - b) < 0.001;
    if (near(x, 0)) return { side: "left", at: round(y) };
    if (near(x, 1)) return { side: "right", at: round(y) };
    if (near(y, 0)) return { side: "top", at: round(x) };
    if (near(y, 1)) return { side: "bottom", at: round(x) };
    return null;
  }

  // 返す items は作図のモデルの要素(id は仮の名前)。貼るときに編集画面が名前を付け直す。
  function convert(model) {
    const cells = cellsOf(model);
    const items = [];
    let lost = 0;
    // 図形の左上は、親(グループ・枠)からの相対の位置なので、親をたどって足す。
    const originCache = new Map();
    function originOf(id) {
      if (originCache.has(id)) return originCache.get(id);
      const cell = cells.get(id);
      let origin = { x: 0, y: 0 };
      if (cell && cell.vertex && cell.geo && !cell.geo.relative) {
        const parent = originOf(cell.parent);
        origin = { x: parent.x + cell.geo.x, y: parent.y + cell.geo.y };
      }
      originCache.set(id, origin);
      return origin;
    }
    // グループの名前の列(外側から)。draw.io のグループ・枠(スイムレーン)の中身を、作図のグループにする。
    function groupPath(id) {
      const path = [];
      for (let cell = cells.get(cells.get(id)?.parent); cell && cell.vertex; cell = cells.get(cell.parent)) {
        if (isGroupCell(cell) || !isEdgeLabel(cell, cells)) path.unshift("g" + cell.id);
      }
      return path;
    }
    const boxIds = new Map();
    let serial = 0;
    for (const cell of cells.values()) {
      if (!cell.vertex || !cell.geo || isGroupCell(cell) || isEdgeLabel(cell, cells)) continue;
      const s = cell.style;
      let shape = shapeOf(s);
      let imageFile = null;
      if (s.$base === "image" || s.shape === "image") {
        imageFile = imageFileOf(s.image, serial + 1);
        shape = imageFile ? "image" : null;
      }
      if (!shape) { shape = "rect"; lost++; }
      const origin = originOf(cell.id);
      const item = { kind: "box", id: "d" + ++serial, x: round(origin.x), y: round(origin.y), w: Math.max(1, round(cell.geo.w)), h: Math.max(1, round(cell.geo.h)) };
      const text = plainText(cell.value, s.html === "1");
      if (text) item.text = text;
      if (shape !== "rect") item.shape = shape;
      // 添付にするのは編集画面(文書の添付を知っている側)。ここでは中身を渡すだけ。
      if (imageFile) item.imageFile = imageFile;
      let rotate = num(s.rotation) || 0;
      if (shape === "triangle") {
        const turn = DIRECTION_TURN[s.direction || "east"] ?? 0;
        rotate += turn;
        // 横に寝かせた三角は、回す前の箱の縦と横を入れ替える(回したあとの外形を draw.io と同じ所に置く)。
        if (turn % 180) {
          const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
          [item.w, item.h] = [item.h, item.w];
          item.x = round(cx - item.w / 2);
          item.y = round(cy - item.h / 2);
        }
      }
      if (rotate % 360) item.rotate = ((rotate + 180) % 360 + 360) % 360 - 180;
      // swimlane の塗りは題の帯の色。作図の枠は中を塗らないので、帯の色は移さない。
      const fill = shape === "frame" ? undefined : colorField(s.fillColor, "fill");
      const stroke = colorField(s.strokeColor, "stroke");
      const color = colorField(s.fontColor, "text");
      if (fill !== undefined && fill !== null) item.fill = fill;
      if (stroke !== undefined && stroke !== null) item.stroke = stroke;
      if (color !== undefined && color !== null) item.color = color;
      const width = num(s.strokeWidth);
      if (width !== undefined && width !== 1) item.width = Math.min(40, Math.max(0, width));
      if (s.dashed === "1") item.dash = s.dashPattern && /^\d+(\.\d+)?( \d+(\.\d+)?)+$/.test(s.dashPattern) ? s.dashPattern : true;
      if (text) item.size = fontSizeOf(s);
      const fontStyle = num(s.fontStyle) || 0;
      if (fontStyle & 1) item.bold = true;
      if (fontStyle & 2) item.italic = true;
      if (["left", "right"].includes(s.align)) item.align = s.align;
      if (["top", "bottom"].includes(s.verticalAlign)) item.valign = s.verticalAlign;
      const opacity = num(s.opacity);
      if (opacity !== undefined && opacity < 100) item.opacity = Math.max(0, opacity) / 100;
      const path = groupPath(cell.id);
      // 枠(スイムレーン)など、中に図形を持つ図形は、中身と同じグループに入れる(draw.io では一緒に動くため)。
      if ([...cells.values()].some((other) => other.parent === cell.id && other.vertex)) path.push("g" + cell.id);
      if (path.length) item.group = path;
      boxIds.set(cell.id, item.id);
      items.push(item);
    }
    for (const cell of cells.values()) {
      if (!cell.edge || !cell.geo) continue;
      const s = cell.style;
      const origin = originOf(cell.parent);
      const abs = (p) => ({ x: round(origin.x + p.x), y: round(origin.y + p.y) });
      const endOf = (id, point, xKey, yKey) => {
        if (id && boxIds.has(id)) {
          const end = { id: boxIds.get(id) };
          const side = sideOf(num(s[xKey]), num(s[yKey]));
          if (side) Object.assign(end, side);
          return end;
        }
        // つながっている先が作図に移らないもの(グループの外枠など)なら、その真ん中を端にする。
        const other = id && cells.get(id);
        if (other && other.geo) {
          const o = originOf(other.id);
          return { point: { x: round(o.x + other.geo.w / 2), y: round(o.y + other.geo.h / 2) } };
        }
        return point ? { point: abs(point) } : null;
      };
      const from = endOf(cell.source, cell.geo.sourcePoint, "exitX", "exitY");
      const to = endOf(cell.target, cell.geo.targetPoint, "entryX", "entryY");
      if (!from || !to) { lost++; continue; }
      const item = { kind: "line", id: "d" + ++serial, from, to };
      item.route = routeOf(s);
      // draw.io の線は、書いていなければ終わりに矢印が付く。
      item.end = markerOf(s.endArrow === undefined ? "classic" : s.endArrow, s.endFill);
      const start = markerOf(s.startArrow, s.startFill);
      if (start !== "none") item.start = start;
      // 途中の点は、まっすぐな線だけ移す。カギ線の点は draw.io では曲がり方の目安で、作図の via(折れ線の点)とは意味が違う。
      // 曲線に点を付けると作図では折れ線になるので、点を捨てて曲線のままにする(ユーザー決定 2026-12-10)。
      if (cell.geo.points.length && item.route === "straight") item.via = cell.geo.points.map(abs).slice(0, 64);
      const color = colorField(s.strokeColor, "stroke");
      if (color !== undefined && color !== null && color !== "none") item.color = color;
      const width = num(s.strokeWidth);
      if (width !== undefined && width !== 1) item.width = Math.min(40, Math.max(0.5, width));
      if (s.dashed === "1") item.dash = s.dashPattern && /^\d+(\.\d+)?( \d+(\.\d+)?)+$/.test(s.dashPattern) ? s.dashPattern : true;
      const opacity = num(s.opacity);
      if (opacity !== undefined && opacity < 100) item.opacity = Math.max(0, opacity) / 100;
      // 線の文字は、線の値と、線の子の文字(edgeLabel)のどちらにもある。子の x は線の上の位置(-1〜1)。
      const labels = [];
      const own = plainText(cell.value, s.html === "1");
      if (own) labels.push({ text: own, at: undefined });
      for (const child of cells.values()) {
        if (child.parent !== cell.id || !child.vertex) continue;
        const text = plainText(child.value, child.style.html === "1");
        if (text) labels.push({ text, at: child.geo?.relative ? (child.geo.x + 1) / 2 : undefined });
      }
      if (labels.length) {
        item.label = labels.map((l) => l.text).join("\n");
        const at = labels.find((l) => l.at !== undefined)?.at;
        if (at !== undefined && Math.abs(at - 0.5) > 0.001) item.label_at = round(Math.min(1, Math.max(0, at)));
        item.size = fontSizeOf(s);
      }
      const path = groupPath(cell.id);
      if (path.length) item.group = path;
      items.push(item);
    }
    // 中身が1つしかないグループは、作図ではまとめる意味が無いので外す(作図の決まり: グループは2つ以上)。
    const counts = new Map();
    for (const item of items) (item.group || []).forEach((name, i) => counts.set(item.group.slice(0, i + 1).join("\u0000"), (counts.get(item.group.slice(0, i + 1).join("\u0000")) || 0) + 1));
    for (const item of items) {
      if (!item.group) continue;
      item.group = item.group.filter((_, i) => counts.get(item.group.slice(0, i + 1).join("\u0000")) > 1);
      if (!item.group.length) delete item.group;
    }
    return { items, lost };
  }

  // クリップボードの文字が draw.io のものなら { items, lost }。違えば null。
  async function fromText(text) {
    if (!looksLikeDrawio(text)) return null;
    const model = await modelOf(text);
    if (!model) return null;
    return convert(model);
  }

  return Object.freeze({ looksLikeDrawio, fromText, nearestName });
})();
