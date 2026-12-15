// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DOWNLOADS, PORT } from "../lib.mjs";

// ---- 標準の書体(Issue #387) ----
// 標準の書体はアプリに同梱し、保存 HTML には使っている字・使っている太さだけを切り出して埋め込む(ユーザー決定 2026-12-13)。
export default async function standardFontsSuite({ context }) {
  const page = await context.newPage();
  const result = {};
  const evidence = {};
  result.standardFontsEvidence = evidence;
  const doc = (blocks) => ({ pages: [{ id: "P", title: "書体の確かめ", blocks }], fonts: [], attachments: [] });
  const open = async (name, data) => {
    const html = await page.evaluate((d) => window.SingleHtmlFormat.buildPortableHtml(d), data);
    await page.setInputFiles("#open-input", { name, mimeType: "text/html", buffer: Buffer.from(html, "utf8") });
    await page.waitForFunction((title) => document.querySelector("#doc-title")?.textContent === title, data.pages[0].title);
  };
  const save = async (file) => {
    const download = page.waitForEvent("download");
    const started = Date.now();
    await page.keyboard.press("Control+s");
    const path = join(DOWNLOADS, file);
    await (await download).saveAs(path);
    return { html: await readFile(path, "utf8"), path, ms: Date.now() - started };
  };
  const faces = (html) => [...html.matchAll(/@font-face\{font-family:"([^"]+)";src:url\(data:font\/woff;base64,([^)]+)\)[^}]*?(?:;font-weight:(\d+) (\d+))?\}/g)]
    .map((m) => ({ family: m[1], kb: Math.round(m[2].length / 1024), weight: m[3] ? [Number(m[3]), Number(m[4])] : null }));
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");

    // エディタは同梱の書体で描く(OS の書体ではない)。
    evidence.editor = await page.evaluate(() => ({
      family: getComputedStyle(document.querySelector("#blocks .block-content")).fontFamily,
      sans: document.fonts.check("15px 'Noto Sans JP'"),
      bundled: [...document.fonts].filter((font) => /fonts\/|Noto|STIX/.test(font.family)).map((font) => font.family),
    }));
    result.editorUsesBundledNoto = /^"Noto Sans JP"/.test(evidence.editor.family) && evidence.editor.sans
      && ["Noto Sans JP", "Noto Serif JP", "Noto Sans Mono CJK JP", "STIX Two Math", "Noto Color Emoji"].every((family) => evidence.editor.bundled.includes(family));

    // 本文だけの文書: 本文の書体が入り、題名の太さ(760)まで入る。等幅・数式・明朝は入らない(絵文字は、保存 HTML の CSS が添付のリンクに 📎 を出すので入りうる)。
    await open("plain.html", doc([{ id: "p1", type: "paragraph", text: "本文だけの文書です。" }]));
    const plain = await save("standard-fonts-plain.html");
    evidence.plain = { faces: faces(plain.html), ms: plain.ms, kb: Math.round(plain.html.length / 1024) };
    const sans = evidence.plain.faces.find((face) => face.family === "Noto Sans JP");
    result.savedEmbedsOnlyUsedFonts = evidence.plain.faces.every((face) => ["Noto Sans JP", "Noto Color Emoji"].includes(face.family))
      && Boolean(sans) && sans.weight[0] === 400 && sans.weight[1] >= 760 && sans.kb < 120;
    result.savedFontsCarryLicense = plain.html.includes("Noto Sans JP: SIL Open Font License 1.1")
      && plain.html.includes("Embedded fonts keep their own licenses");

    // 保存した文書を開き直し、前に無かった字を書き足して保存し直すと、その字も書体に入る。エディタは保存 HTML の中の一部だけの書体を使わず、
    // 同梱の書体を丸ごと使うので、書き足した字も描け、保存のときに切り出し直す。書体がその字を持つかは、その書体だけで描いた絵と、
    // 持っていないときに代わりに使われる書体の絵が違うかで見る。
    const NEW_CHAR = "鬱";
    const subsetHas = (html, char) => page.evaluate(async ({ html, char }) => {
      const src = /@font-face\{font-family:"Noto Sans JP";src:url\((data:font\/woff;base64,[^)]+)\)/.exec(html)?.[1];
      if (!src) return null;
      const face = new FontFace("Probe Subset", "url(" + src + ")");
      await face.load();
      document.fonts.add(face);
      const draw = (font) => {
        const canvas = document.createElement("canvas");
        canvas.width = 48;
        canvas.height = 48;
        const context = canvas.getContext("2d");
        context.font = font;
        context.fillText(char, 4, 36);
        return [...context.getImageData(0, 0, 48, 48).data].join();
      };
      const drawn = draw("32px 'Probe Subset', monospace") !== draw("32px monospace");
      document.fonts.delete(face);
      return drawn;
    }, { html, char });
    evidence.reedit = { before: await subsetHas(plain.html, NEW_CHAR) };
    await page.setInputFiles("#open-input", plain.path);
    await page.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "書体の確かめ");
    await page.locator("#blocks .block-content").last().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type(NEW_CHAR + "を書き足した");
    evidence.reedit.editorFont = await page.evaluate(() => getComputedStyle([...document.querySelectorAll("#blocks .block-content")].pop()).fontFamily.slice(0, 16));
    const reedited = await save("standard-fonts-reedited.html");
    evidence.reedit.after = await subsetHas(reedited.html, NEW_CHAR);
    result.reopenedDocumentEmbedsNewChars = evidence.reedit.before === false && evidence.reedit.after === true
      && reedited.html.includes(NEW_CHAR + "を書き足した") && evidence.reedit.editorFont.startsWith("\"Noto Sans JP\"");

    // コード・数式・絵文字がある文書: その書体も入る。保存は待たせない。
    await open("mixed.html", doc([
      { id: "p1", type: "paragraph", text: "絵文字 🙂 と本文" },
      { id: "c1", type: "code", language: "python", text: "# 日本語のコメント\nprint(1)" },
      { id: "m1", type: "math", text: "x = \\frac{a}{b}" },
    ]));
    const mixed = await save("standard-fonts-mixed.html");
    evidence.mixed = { faces: faces(mixed.html), ms: mixed.ms };
    const families = evidence.mixed.faces.map((face) => face.family);
    result.savedEmbedsCodeMathEmojiFonts = ["Noto Sans JP", "Noto Sans Mono CJK JP", "STIX Two Math", "Noto Color Emoji"].every((family) => families.includes(family))
      && !families.includes("Noto Serif JP") && mixed.ms < 5000;

    // 保存 HTML をブラウザで開くと、埋め込んだ書体で描く(ネットにつながず、OS の書体も使わない)。数式・コードもエディタと同じ書体。
    const viewer = await context.newPage();
    try {
      await viewer.goto(pathToFileURL(mixed.path).href);
      await viewer.evaluate(() => document.fonts.ready);
      evidence.viewer = await viewer.evaluate(() => ({
        loaded: [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family),
        code: getComputedStyle(document.querySelector("main pre")).fontFamily,
        math: getComputedStyle(document.querySelector("main math")).fontFamily,
      }));
    } finally {
      await viewer.close();
    }
    result.savedHtmlRendersWithEmbeddedFonts = ["Noto Sans JP", "Noto Sans Mono CJK JP", "STIX Two Math"].every((family) => evidence.viewer.loaded.includes(family))
      && /^"Noto Sans Mono CJK JP"/.test(evidence.viewer.code) && /^"STIX Two Math"/.test(evidence.viewer.math);
  } finally {
    await page.close();
  }
  return result;
}
