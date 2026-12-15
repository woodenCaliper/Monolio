// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// ---- 標準の書体(Issue #387) ----
// 標準の書体はアプリに同梱し、保存 HTML には使っている字・使っている太さだけを切り出して埋め込む(ユーザー決定 2026-12-13)。
// どの PC で開いても同じ見た目にするため(OS の書体だと PC ごとに字形が変わった)。書体を丸ごと入れると重い(2026-09 に同梱をやめた理由。
// DESIGN_PRINCIPLES P24)ので、字の種類の数だけの大きさにする。切り出しは HarfBuzz の hb-subset(WebAssembly。ネットなしで動く)。
window.FontSubset = (() => {
  // 名前は保存 HTML の CSS(document-style.js の書体の並び)と同じにする。太さは可変版の軸の範囲(書体のファイルの fvar)。
  const FONTS = [
    { family: "Noto Sans JP", file: "fonts/NotoSansJP-VF.ttf", weight: [100, 900], license: "SIL Open Font License 1.1, Copyright 2014-2021 Adobe" },
    { family: "Noto Serif JP", file: "fonts/NotoSerifJP-VF.ttf", weight: [200, 900], license: "SIL Open Font License 1.1, Copyright 2012 Google Inc." },
    { family: "Noto Sans Mono CJK JP", file: "fonts/NotoSansMonoCJKjp-VF.otf", weight: [400, 700], license: "SIL Open Font License 1.1, Copyright 2014-2021 Adobe" },
    { family: "STIX Two Math", file: "fonts/STIXTwoMath-Regular.ttf", weight: null, license: "SIL Open Font License 1.1, Copyright 2001-2021 The STIX Fonts Project Authors" },
    { family: "Noto Color Emoji", file: "fonts/NotoColorEmoji-COLRv1.ttf", weight: null, license: "SIL Open Font License 1.1, Copyright 2021 Google Inc." },
  ];
  const WASM = "vendor/harfbuzz/harfbuzz-subset.wasm";

  // エディタは同梱の書体をそのまま読む。保存 HTML と同じ名前なので、エディタと保存 HTML の見た目がそろう(P7)。
  // font-display: block は、書体が届く前の別の書体で一度組んでから組み直す(行がずれる)のを避けるため。
  function editorFontFaceCss(base = document.baseURI) {
    return FONTS.map((font) => "@font-face{font-family:\"" + font.family + "\";src:url(\"" + new URL(font.file, base).href + "\");font-display:block"
      + (font.weight ? ";font-weight:" + font.weight[0] + " " + font.weight[1] : "") + "}").join("\n");
  }

  function installEditorFonts() {
    if (document.getElementById("monolio-bundled-fonts")) return;
    const style = document.createElement("style");
    style.id = "monolio-bundled-fonts";
    style.textContent = editorFontFaceCss();
    document.head.prepend(style);
  }

  // 本文の書体が届くまで待つ(届く前に組んだ行の位置で、ほかの処理が測ってしまわないように)。届かなくても先へ進む。
  function editorFontsReady() {
    return Promise.race([
      document.fonts.load("15px \"Noto Sans JP\"").catch(() => null),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
  }

  // ---- 切り出し(hb-subset) ----
  let hbPromise = null;
  const fontBytes = new Map();
  function harfbuzz() {
    if (!hbPromise) {
      hbPromise = fetch(new URL(WASM, document.baseURI)).then((response) => {
        if (!response.ok) throw new Error("書体を切り出す部品を読めません(" + response.status + ")");
        return response.arrayBuffer();
      }).then((buffer) => WebAssembly.instantiate(buffer)).then(({ instance }) => {
        if (instance.exports._initialize) instance.exports._initialize();
        return instance.exports;
      });
      hbPromise.catch(() => { hbPromise = null; });
    }
    return hbPromise;
  }
  function bytesOf(font) {
    if (!fontBytes.has(font.file)) {
      const loading = fetch(new URL(font.file, document.baseURI)).then((response) => {
        if (!response.ok) throw new Error(font.family + " を読めません(" + response.status + ")");
        return response.arrayBuffer();
      }).then((buffer) => new Uint8Array(buffer));
      loading.catch(() => fontBytes.delete(font.file));
      fontBytes.set(font.file, loading);
    }
    return fontBytes.get(font.file);
  }

  const tagOf = (text) => [...text].reduce((value, char) => ((value << 8) | char.charCodeAt(0)) >>> 0, 0);
  // hb_subset_sets_t の NAME_ID。書体の名前・著作権・ライセンスの文(name の 0〜14)を残す(OFL は、配る写しに著作権とライセンスを付けることを求める)。
  const SETS_NAME_ID = 4;

  // index は書体の束(TTC。1つのファイルに複数の書体)の中の番号。keepAll は「丸ごと」(全部の字と表を残し、束から1つを取り出すだけ)。
  function subsetFont(hb, bytes, codepoints, weight, { index = 0, keepAll = false } = {}) {
    const heap = () => new Uint8Array(hb.memory.buffer);
    const source = hb.malloc(bytes.length);
    heap().set(bytes, source);
    const blob = hb.hb_blob_create(source, bytes.length, 2, 0, 0);
    const face = hb.hb_face_create(blob, index);
    const input = hb.hb_subset_input_create_or_fail();
    let result = null;
    try {
      const unicodes = hb.hb_subset_input_unicode_set(input);
      if (keepAll) {
        hb.hb_subset_input_keep_everything(input);
        hb.hb_set_invert(unicodes);
      } else {
        for (const codepoint of codepoints) hb.hb_set_add(unicodes, codepoint);
      }
      const names = hb.hb_subset_input_set(input, SETS_NAME_ID);
      for (let id = 0; id <= 14; id += 1) hb.hb_set_add(names, id);
      if (weight) hb.hb_subset_input_set_axis_range(input, face, tagOf("wght"), weight[0], weight[1], weight[0]);
      const subset = hb.hb_subset_or_fail(face, input);
      if (subset) {
        const outBlob = hb.hb_face_reference_blob(subset);
        const length = hb.hb_blob_get_length(outBlob);
        const lengthPointer = hb.malloc(4);
        const data = hb.hb_blob_get_data(outBlob, lengthPointer);
        result = heap().slice(data, data + length);
        hb.free(lengthPointer);
        hb.hb_blob_destroy(outBlob);
        hb.hb_face_destroy(subset);
      }
    } finally {
      hb.hb_subset_input_destroy(input);
      hb.hb_face_destroy(face);
      hb.hb_blob_destroy(blob);
      hb.free(source);
    }
    return result;
  }

  // ---- WOFF(1.0)に包む ----
  // 切り出した書体を表ごとに zlib で縮める。保存 HTML は base64 で持つので、縮めた分だけ軽くなる(WOFF2 は圧縮の部品が要るので使わない)。
  async function deflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function toWoff(sfnt) {
    const view = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
    const count = view.getUint16(4);
    const tables = [];
    for (let index = 0; index < count; index += 1) {
      const at = 12 + index * 16;
      const offset = view.getUint32(at + 8);
      const length = view.getUint32(at + 12);
      const data = sfnt.subarray(offset, offset + length);
      const packed = await deflate(data);
      tables.push({ tag: view.getUint32(at), checksum: view.getUint32(at + 4), origLength: length, data: packed.length < length ? packed : data });
    }
    const pad = (n) => (n + 3) & ~3;
    let size = 44 + 20 * count;
    const offsets = tables.map((table) => { const at = size; size += pad(table.data.length); return at; });
    const out = new Uint8Array(size);
    const w = new DataView(out.buffer);
    const totalSfnt = 12 + 16 * count + tables.reduce((sum, table) => sum + pad(table.origLength), 0);
    w.setUint32(0, 0x774f4646);
    w.setUint32(4, view.getUint32(0));
    w.setUint32(8, size);
    w.setUint16(12, count);
    w.setUint32(16, totalSfnt);
    tables.forEach((table, index) => {
      const at = 44 + index * 20;
      w.setUint32(at, table.tag);
      w.setUint32(at + 4, offsets[index]);
      w.setUint32(at + 8, table.data.length);
      w.setUint32(at + 12, table.origLength);
      w.setUint32(at + 16, table.checksum);
      out.set(table.data, offsets[index]);
    });
    return out;
  }

  function base64(bytes) {
    let text = "";
    for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    return btoa(text);
  }

  // 保存 HTML に出てくる字(本文・題名・表・コード・数式、実行時に出す画面の言葉も含む)。数の参照(&#…;)はほどく。
  // ASCII の字はいつも入れる(数が少なく、後から打つ字の見た目を保つ)。
  function codepointsOf(html) {
    const text = html.replace(/&#x([0-9a-f]+);/gi, (m, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/&#(\d+);/g, (m, dec) => String.fromCodePoint(Number(dec)));
    const set = new Set();
    for (let code = 0x20; code < 0x7f; code += 1) set.add(code);
    for (const char of text) {
      const code = char.codePointAt(0);
      if (code >= 0x20) set.add(code);
    }
    return set;
  }

  // 書体ごとに、その書体で描く字。本文の書体と絵文字は、保存 HTML に出てくる字の全部(実行時に出す言葉・CSS の content も含む)。
  // 等幅・明朝・数式は、その書体で描く所の字だけ(全部の字を入れると、日本語の書体3つ分で保存 HTML が倍ほどになった)。
  // 文書の書体の設定(main の書体)がその書体なら、全部の字。
  function codepointsByFont(html) {
    const all = codepointsOf(html);
    const split = html.indexOf("</head>");
    const main = /main\{font-family:"([^"]+)"/.exec(split < 0 ? "" : html.slice(0, split))?.[1] || "";
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const ascii = () => { const set = new Set(); for (let code = 0x20; code < 0x7f; code += 1) set.add(code); return set; };
    const sets = { "Noto Serif JP": ascii(), "Noto Sans Mono CJK JP": ascii(), "STIX Two Math": ascii() };
    const fontOf = (element) => {
      for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
        const tag = node.localName;
        if (tag === "math" || tag === "script" || tag === "style" || tag === "template") return tag === "math" ? "STIX Two Math" : null;
        const family = node.getAttribute("style")?.match(/font-family\s*:\s*"?([^",;]+)/)?.[1];
        if (family && sets[family]) return family;
        if (tag === "pre" || tag === "code" || node.classList?.contains("inline-code")) return "Noto Sans Mono CJK JP";
      }
      return sets[main] ? main : null;
    };
    const walker = parsed.createTreeWalker(parsed.body || parsed.documentElement, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const family = fontOf(node.parentElement);
      if (!family) continue;
      for (const char of node.data) { const code = char.codePointAt(0); if (code >= 0x20) sets[family].add(code); }
    }
    // MathML が文字としては書かず、組むときに書体から取る字。根号の √・∛・∜、見えない演算子と、1文字の変数を置き換える数学用の斜体
    // (E → U+1D438 など。英字は U+1D434〜1D467 と、斜体の h の U+210E、ギリシャ文字は U+1D6E2〜1D71B)。無いと保存 HTML だけ別の書体で補われ、数式の幅がずれた。
    const mathImplicit = [0x221a, 0x221b, 0x221c, 0x2061, 0x2062, 0x2063, 0x2064, 0x210e];
    for (let code = 0x1d434; code <= 0x1d467; code += 1) mathImplicit.push(code);
    for (let code = 0x1d6e2; code <= 0x1d71b; code += 1) mathImplicit.push(code);
    for (const code of mathImplicit) sets["STIX Two Math"].add(code);
    for (const family of Object.keys(sets)) if (main === family) for (const code of all) sets[family].add(code);
    return { "Noto Sans JP": all, "Noto Color Emoji": all, ...sets };
  }

  // 使っている太さ(CSS と本文の font-weight。書体の変数 --doc-…-weight も)。可変版の軸を、使っている一番細い太さから一番太い太さまでに絞る。
  function weightRangeOf(html, axis) {
    const found = [400];
    for (const match of html.matchAll(/weight\s*:\s*(\d{3}|bold|bolder)/gi)) found.push(/^\d+$/.test(match[1]) ? Number(match[1]) : 700);
    if (/<(b|strong|th|h[1-6])[\s>]/i.test(html)) found.push(700);
    const low = Math.max(axis[0], Math.min(...found));
    const high = Math.min(axis[1], Math.max(...found));
    return [Math.min(low, high), Math.max(low, high)];
  }

  // 書体ごとに、その書体を使う所が保存 HTML にあるか。CSS の書体の並びには等幅・明朝がいつも書いてあるので、CSS ではなく
  // 本文(本文に付いた書体の指定・コード・数式)と、文書の書体の設定(main の書体)で見る。本文の書体はいつも。
  // 絵文字は、切り出して字が入ったときだけ(fontFaceRule)。
  function fontIsUsed(font, html) {
    const split = html.indexOf("</head>");
    const head = split < 0 ? "" : html.slice(0, split);
    const body = split < 0 ? html : html.slice(split);
    const main = /main\{font-family:"([^"]+)"/.exec(head)?.[1] || "";
    if (font.family === "Noto Sans JP" || font.family === "Noto Color Emoji") return true;
    if (font.family === "STIX Two Math") return /<math[\s>]/.test(body);
    if (font.family === "Noto Sans Mono CJK JP") return main === font.family || /<(pre|code)[\s>]/.test(body) || body.includes(font.family);
    return main === font.family || body.includes(font.family);
  }

  const emptySubsetSize = new Map();
  async function fontFaceRule(hb, font, html, codepoints) {
    const bytes = await bytesOf(font);
    const weight = font.weight ? weightRangeOf(html, font.weight) : null;
    const sfnt = subsetFont(hb, bytes, codepoints, weight);
    if (!sfnt) throw new Error(font.family + " を切り出せません");
    if (font.family === "Noto Color Emoji") {
      if (!emptySubsetSize.has(font.file)) emptySubsetSize.set(font.file, subsetFont(hb, bytes, [], null)?.length ?? 0);
      if (sfnt.length <= emptySubsetSize.get(font.file)) return "";
    }
    const woff = await toWoff(sfnt);
    return "/* " + font.family + ": " + font.license + " (https://openfontlicense.org). Not covered by the MIT-0 license of the scripts and styles. */\n"
      + "@font-face{font-family:\"" + font.family + "\";src:url(data:font/woff;base64," + base64(woff) + ") format(\"woff\");font-display:block"
      + (weight ? ";font-weight:" + weight[0] + " " + weight[1] : "") + "}\n";
  }

  // 書き出した保存 HTML に、使っている書体の切り出しを入れる(最初の <style> の前)。JavaScript が動かなくても効くよう、@font-face の data: で入れる。
  async function embed(html) {
    const hb = await harfbuzz();
    const codepoints = codepointsByFont(html);
    const rules = [];
    for (const font of FONTS) {
      if (fontIsUsed(font, html)) rules.push(await fontFaceRule(hb, font, html, codepoints[font.family]));
    }
    const css = rules.join("");
    if (!css) return html;
    const at = html.indexOf("<style>");
    const block = "<style id=\"document-standard-fonts\">\n" + css + "</style>\n";
    return at < 0 ? html : html.slice(0, at) + block + html.slice(at);
  }

  // ---- 埋め込みの許し(OS/2 の fsType) ----
  // 書体が名乗る埋め込みの許し(https://learn.microsoft.com/en-us/typography/opentype/spec/os2#fstype)。#387 の項目5「埋め込み禁止の印があれば、
  // 埋め込まずに知らせる」。印は技術的な目安で、守るべき条件は書体ごとのライセンス(Monolio では判定できない)。
  // 返す値: "allowed"(入れてよい)・"restricted"(埋め込み禁止、または画像だけ)・"noSubset"(一部だけの埋め込みは不可。丸ごとなら可)。
  // 表が読めない書体は、印が無いのと同じに扱う(OpenType の既定は 0 = 入れてよい)。
  function embeddingPermission(bytes, index = 0) {
    const fsType = fsTypeOf(bytes, index);
    if (fsType === null) return "allowed";
    // 0x0002 は、ほかの許しの印(0x0004・0x0008)が無いときだけ禁止(仕様では、いちばん緩い印に従う)
    if (((fsType & 0x000e) === 0x0002) || (fsType & 0x0200)) return "restricted";
    if (fsType & 0x0100) return "noSubset";
    return "allowed";
  }

  function fsTypeOf(bytes, index = 0) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tag = (at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
    try {
      let offset = 0;
      if (tag(0) === "ttcf") {
        if (index >= view.getUint32(8)) return null;
        offset = view.getUint32(12 + 4 * index);
      }
      const tables = view.getUint16(offset + 4);
      for (let i = 0; i < tables; i += 1) {
        const record = offset + 12 + 16 * i;
        if (tag(record) === "OS/2") return view.getUint16(view.getUint32(record + 8) + 8);
      }
    } catch {
      return null;
    }
    return null;
  }

  // PC の書体(Issue #400)を、保存 HTML に入れる形(WOFF)にする。既定は使っている字だけ。keepAll なら丸ごと。
  async function subsetToWoff(bytes, codepoints, { index = 0, keepAll = false } = {}) {
    const hb = await harfbuzz();
    const sfnt = subsetFont(hb, bytes, codepoints, null, { index, keepAll });
    if (!sfnt) throw new Error("書体を切り出せません");
    return toWoff(sfnt);
  }

  return { FONTS, subsetToWoff, embeddingPermission, editorFontFaceCss, installEditorFonts, editorFontsReady, embed, codepointsOf, codepointsByFont, weightRangeOf };
})();
