// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, OUT, PORT, openMenu, pickFont, usePcFonts } from "../lib.mjs";

// ---- PC の書体(Issue #400) ----
// 標準以外の書体は PC に入っている書体から選び、保存のときに使っている字だけを切り出して入れる。文書の設定で「丸ごと」も選べる。
// PC にその書体が無いところで開くと、保存されていた字はその形で描き、注意を出す(ユーザー決定 2026-12-13)。
// 偽の PC の書体には、同梱の STIX Two Math(ラテン文字・ギリシャ文字を持つ)を別の名前で使う。
const PC_FAMILY = "Test PC Serif";
const PC_FONT = "editor-pwa/fonts/STIXTwoMath-Regular.ttf";

// 埋め込みの許し(OS/2 の fsType)を書き換えた写しを作る(#387 の項目5の確かめ)
async function fontWithFsType(fsType, name) {
  const bytes = Buffer.from(await readFile(PC_FONT));
  const tables = bytes.readUInt16BE(4);
  for (let i = 0; i < tables; i += 1) {
    const record = 12 + 16 * i;
    if (bytes.toString("latin1", record, record + 4) === "OS/2") bytes.writeUInt16BE(fsType, bytes.readUInt32BE(record + 8) + 8);
  }
  await mkdir(join(OUT, "fonts"), { recursive: true });
  const path = join(OUT, "fonts", name);
  await writeFile(path, bytes);
  return path;
}

export default async function pcFontsSuite({ context }) {
  const result = {};
  const evidence = {};
  result.pcFontsEvidence = evidence;
  let saved = 0;
  const pages = [];
  const openEditor = async ({ pcFonts }) => {
    const page = await context.newPage();
    pages.push(page);
    page.on("dialog", (dialog) => dialog.accept());
    if (pcFonts) await usePcFonts(page, [{ family: PC_FAMILY, path: PC_FONT }]);
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");
    return page;
  };
  const save = async (page) => {
    await page.evaluate(() => document.activeElement?.blur?.());
    const download = page.waitForEvent("download");
    await page.keyboard.press("Control+s");
    const path = join(DOWNLOADS, "pc-fonts-" + (saved += 1) + ".html");
    await (await download).saveAs(path);
    return readFile(path, "utf8");
  };
  const openHtml = async (page, html, title) => {
    await page.setInputFiles("#open-input", { name: "pc-fonts-open.html", mimeType: "text/html", buffer: Buffer.from(html, "utf8") });
    await page.waitForFunction((title) => document.querySelector("#doc-title")?.textContent === title, title);
    await page.waitForTimeout(500);
  };
  // 保存したファイルのその書体の記録と、中身に字があるか(中身を別の名前で読み込み、字の幅が代わりの書体と違えば、その字を持つ)。
  const fontOf = (page, html, chars) => page.evaluate(async ({ html, family, chars }) => {
    const parsed = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(html));
    const fonts = (parsed.fonts || []).filter((font) => font.family === family);
    const font = fonts[0];
    const attachment = font && parsed.attachments.find((item) => item.id === font.attachmentId);
    if (!attachment) return { fonts: fonts.length, settings: parsed.settings || null };
    const bytes = window.SingleHtmlFormat.joinChunks(attachment);
    const probe = "Probe-" + Math.random().toString(36).slice(2);
    const face = new FontFace(probe, bytes);
    await face.load();
    document.fonts.add(face);
    const context = document.createElement("canvas").getContext("2d");
    const width = (fontFamily, char) => {
      context.font = "40px " + fontFamily;
      return context.measureText(char).width;
    };
    const has = Object.fromEntries([...chars].map((char) => [char, width(`"${probe}", "Courier New", monospace`, char) !== width(`"Courier New", monospace`, char)]));
    document.fonts.delete(face);
    return {
      fonts: fonts.length, subset: font.subset === true, size: attachment.size, magic: String.fromCharCode(...bytes.slice(0, 4)),
      sha256: attachment.sha256, has, settings: parsed.settings || null,
    };
  }, { html, family: PC_FAMILY, chars });
  const selectText = (page, needle) => page.evaluate((needle) => {
    const editable = [...document.querySelectorAll("#blocks .block-content")].find((node) => node.textContent.includes(needle));
    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(editable);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }, needle);
  const notice = (page) => page.evaluate(() => {
    const node = document.querySelector("#notice");
    return node && !node.hidden ? node.textContent : "";
  });
  const registered = (page) => page.evaluate((family) => [...document.fonts].some((face) => face.family.replace(/^["']|["']$/g, "") === family), PC_FAMILY);
  const literal = (title, text) => ({ title, fonts: [], attachments: [], pages: [{ id: "P-" + title, title, blocks: [{ id: "b1", type: "paragraph", text }] }] });
  try {
    // ---- 1) PC の書体を付けて保存すると、使っている字だけが WOFF で入る ----
    const page = await openEditor({ pcFonts: true });
    result.fontFileMenuIsGone = await page.evaluate(() => !document.querySelector("#embed-font") && !document.querySelector("#font-input")
      && Boolean(document.querySelector("#menu-font-embedding")));
    await openHtml(page, await page.evaluate((doc) => window.SingleHtmlFormat.buildPortableHtml(doc), literal("PcFonts", "ΩΣ sample")), "PcFonts");
    await selectText(page, "ΩΣ sample");
    await pickFont(page, PC_FAMILY);
    await page.waitForTimeout(150);
    const subsetHtml = await save(page);
    const subset = await fontOf(page, subsetHtml, "ΩΣé");
    evidence.subset = subset;
    const sourceSize = (await readFile(PC_FONT)).length;
    result.pcFontSavedAsUsedCharsOnly = Boolean(subset.fonts === 1 && subset.subset && subset.magic === "wOFF"
      && subset.has?.["Ω"] && subset.has?.["Σ"] && !subset.has?.["é"] && subset.size < sourceSize / 10);
    // PC にある書体は、文書の中身ではなく PC の書体で描く(中身を読み込むと、新しく書いた字が欠ける)。
    await openHtml(page, subsetHtml, "PcFonts");
    result.pcFontNotRegisteredWhenInstalled = Boolean(subset.sha256) && !(await registered(page));
    // 同じ字のまま保存し直しても、中身は変わらない
    const again = await fontOf(page, await save(page), "Ω");
    result.resavingSameCharsKeepsFont = Boolean(subset.sha256) && again.sha256 === subset.sha256;

    // ---- 2) 書体の埋め込みの設定で「丸ごと」にすると、書体を丸ごと入れる ----
    await openMenu(page, "files");
    await page.locator("#menu-font-embedding").click();
    await page.locator("#font-embed-popover").waitFor({ state: "visible" });
    evidence.popover = await page.locator("#font-embed-popover").innerText();
    result.fontEmbedPopoverListsFonts = evidence.popover.includes(PC_FAMILY) && /MB|KB/.test(evidence.popover)
      && await page.locator('#font-embed-popover input[value="subset"]').isChecked();
    await page.locator('#font-embed-popover input[value="full"]').check();
    await page.keyboard.press("Escape");
    const fullHtml = await save(page);
    const full = await fontOf(page, fullHtml, "Ωé");
    evidence.full = full;
    result.fullEmbedKeepsAllChars = Boolean(full.fonts === 1 && !full.subset && full.has?.["é"] && full.size > subset.size * 5
      && full.settings?.fontEmbed === "full");
    // 設定は文書ごと: 開き直しても「丸ごと」のまま
    await openHtml(page, fullHtml, "PcFonts");
    await openMenu(page, "files");
    await page.locator("#menu-font-embedding").click();
    result.fontEmbedSettingIsPerDocument = await page.locator('#font-embed-popover input[value="full"]').isChecked();
    await page.keyboard.press("Escape");

    // ---- 3) PC にその書体が無いところで開くと、保存されていた字で描き、注意を出す。保存し直しても中身を残す ----
    const other = await openEditor({ pcFonts: false });
    await openHtml(other, subsetHtml, "PcFonts");
    await other.waitForFunction((family) => [...document.fonts].some((face) => face.family.replace(/^["']|["']$/g, "") === family && face.status === "loaded"), PC_FAMILY, { timeout: 5000 }).catch(() => {});
    evidence.missingNotice = await notice(other);
    result.missingPcFontWarns = evidence.missingNotice.includes("この PC に無い書体") && evidence.missingNotice.includes(PC_FAMILY);
    result.missingPcFontDrawsSavedChars = await registered(other);
    await other.locator("#blocks .block-content", { hasText: "ΩΣ sample" }).click();
    await other.keyboard.press("End");
    await other.keyboard.type("é");
    const kept = await fontOf(other, await save(other), "ΩΣ");
    evidence.kept = kept;
    result.missingPcFontKeptOnResave = Boolean(kept.fonts === 1 && subset.sha256 && kept.sha256 === subset.sha256 && kept.subset);

    // ---- 4) 前の作りで書体を丸ごと入れた文書は、設定が「丸ごと」になる ----
    const fontBase64 = (await readFile(PC_FONT)).toString("base64");
    const legacyHtml = await other.evaluate(async ({ base64, family }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const attachment = await window.SingleHtmlFormat.fileToAttachment(new File([bytes], "legacy.ttf", { type: "font/ttf" }), "att-legacy");
      return window.SingleHtmlFormat.buildPortableHtml({
        title: "Legacy", fonts: [{ id: "font-legacy", family, attachmentId: attachment.id }], attachments: [attachment],
        pages: [{ id: "PL", title: "Legacy", blocks: [{ id: "l1", type: "paragraph", text: "legacy", html: '<span style="font-family: &quot;' + family + '&quot;">legacy</span>' }] }],
      });
    }, { base64: fontBase64, family: PC_FAMILY });
    // 2.7 より前の版で保存したファイルとして開く(2.7 からは、丸ごとでない書体に subset が付く)
    await openHtml(other, legacyHtml.replace(/("formatVersion"\s*:\s*)"[\d.]+"/, '$1"2.6"'), "Legacy");
    await openMenu(other, "files");
    await other.locator("#menu-font-embedding").click();
    result.legacyWholeFontDocumentIsFull = await other.locator('#font-embed-popover input[value="full"]').isChecked();
    await other.keyboard.press("Escape");
    const legacySaved = await fontOf(other, await save(other), "é");
    evidence.legacySaved = legacySaved;
    result.legacyWholeFontKeptOnResave = Boolean(legacySaved.fonts === 1 && legacySaved.has?.["é"] && legacySaved.settings?.fontEmbed === "full");

    // ---- 5) 埋め込み禁止の書体は入れずに知らせる。「一部は不可」の書体は、使っている字だけでは入れず、丸ごとなら入れる ----
    const fonts = [
      { family: "Test Restricted", path: await fontWithFsType(0x0002, "restricted.ttf") },
      { family: "Test No Subset", path: await fontWithFsType(0x0108, "no-subset.ttf") },
      { family: "Test Editable", path: await fontWithFsType(0x0008, "editable.ttf") },
    ];
    const guarded = await context.newPage();
    pages.push(guarded);
    guarded.on("dialog", (dialog) => dialog.accept());
    await usePcFonts(guarded, fonts);
    await guarded.goto(`http://127.0.0.1:${PORT}/`);
    await guarded.waitForSelector("#blocks .block-content");
    const lines = fonts.map((font, index) => ({ id: "g" + index, type: "paragraph", text: "Ω sample " + index }));
    await openHtml(guarded, await guarded.evaluate((blocks) => window.SingleHtmlFormat.buildPortableHtml({ title: "Guard", fonts: [], attachments: [], pages: [{ id: "PG", title: "Guard", blocks }] }), lines), "Guard");
    for (const [index, font] of fonts.entries()) {
      await selectText(guarded, "Ω sample " + index);
      await pickFont(guarded, font.family);
      await guarded.waitForTimeout(150);
    }
    const recordOf = (html, family) => guarded.evaluate(({ html, family }) => {
      const parsed = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(html));
      const entries = (parsed.fonts || []).filter((font) => font.family === family);
      return { listed: entries.length, attached: entries.filter((font) => parsed.attachments.some((item) => item.id === font.attachmentId)).length,
        styled: parsed.pages[0].blocks.some((block) => (block.html || "").includes(family)) };
    }, { html, family });
    const guardedHtml = await save(guarded);
    evidence.guardNotice = await notice(guarded);
    evidence.guard = { restricted: await recordOf(guardedHtml, "Test Restricted"), noSubset: await recordOf(guardedHtml, "Test No Subset"), editable: await recordOf(guardedHtml, "Test Editable") };
    result.restrictedFontNotEmbedded = evidence.guard.restricted.attached === 0 && evidence.guard.restricted.listed === 1 && evidence.guard.restricted.styled
      && evidence.guard.editable.attached === 1;
    result.restrictedFontWarns = evidence.guardNotice.includes("埋め込みが許されていない") && evidence.guardNotice.includes("Test Restricted")
      && evidence.guardNotice.includes("Test No Subset") && !evidence.guardNotice.includes("Test Editable");
    result.noSubsetFontNotEmbeddedAsSubset = evidence.guard.noSubset.attached === 0;
    await openMenu(guarded, "files");
    await guarded.locator("#menu-font-embedding").click();
    await guarded.waitForFunction(() => document.querySelectorAll("#font-embed-list li").length === 3);
    // 窓も保存と同じ判定で見せる: 禁止の書体は丸ごとの大きさに数えない。窓の中身は(ライセンスの注意まで)スクロールせずに見える
    evidence.guardPopover = await guarded.evaluate(() => {
      const popover = document.querySelector("#font-embed-popover");
      return { rows: [...popover.querySelectorAll("#font-embed-list li")].map((row) => row.textContent), total: popover.querySelector("#font-embed-total").textContent,
        overflow: popover.scrollHeight - popover.clientHeight };
    });
    const rowOf = (family) => evidence.guardPopover.rows.find((row) => row.startsWith(family)) || "";
    const sizeOf = (row) => Number(/約 ([\d.]+)/.exec(row)?.[1] || 0);
    result.restrictedFontShownAsNotEmbeddable = rowOf("Test Restricted").includes("禁止") && !rowOf("Test Restricted").includes("約")
      && rowOf("Test No Subset").includes("使っている字だけでは") && sizeOf(evidence.guardPopover.total) > 0
      && Math.abs(sizeOf(evidence.guardPopover.total) - sizeOf(rowOf("Test No Subset")) - sizeOf(rowOf("Test Editable"))) < 0.2;
    result.fontEmbedPopoverFitsWithoutScroll = evidence.guardPopover.overflow <= 1;
    await guarded.locator('#font-embed-popover input[value="full"]').check();
    await guarded.keyboard.press("Escape");
    const fullGuarded = await save(guarded);
    evidence.guardFull = { restricted: await recordOf(fullGuarded, "Test Restricted"), noSubset: await recordOf(fullGuarded, "Test No Subset") };
    result.noSubsetFontEmbeddedWhole = evidence.guardFull.noSubset.attached === 1 && evidence.guardFull.restricted.attached === 0;
    return result;
  } finally {
    for (const page of pages) await page.close();
  }
}
