// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DOWNLOADS, insertBlock, PORT, seedStarterBlocks } from "../lib.mjs";

// ---- 作図の画像(Issue #372) ----
// ユーザー指示(2026-12-10)「そもそも機能で、画像は貼れるようにしたい」。画像は文書の添付として持ち、作図のコードは添付の id で指す(ユーザー決定)。
export default async function diagramImageSuite({ context }) {
  const result = {};
  const evidence = {};
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error?.message || error)));
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");
    await seedStarterBlocks(page);

    // 1) 描く関数(画面を使わない)。絵の中身は入れず、添付の id の印だけを出す。文字は絵の下。
    const pure = await page.evaluate(() => {
      const D = window.DocumentDiagram;
      const one = D.renderSvg('box("p", "写真", x=0, y=0, w=100, h=50, shape="image", file="att-1")', { id: "t" });
      const bad = D.parse('box("p", x=0, y=0, shape="image", file="a b")');
      const empty = D.renderSvg('box("p", x=0, y=0, w=100, h=50, shape="image")', { id: "t" }).svg;
      const textY = Number(/<text[^>]* y="([\d.]+)"/.exec(one.svg)?.[1] ?? /<tspan[^>]* y="([\d.]+)"/.exec(one.svg)?.[1]);
      return {
        image: /<image data-attachment-image="att-1" x="0" y="0" width="100" height="50"/.test(one.svg) && !/href=/.test(one.svg),
        textY, problems: one.problems.length,
        badRejected: bad.problems.length === 1 && !D.renderSvg('box("p", x=0, y=0, shape="image", file="a b")', { id: "t" }).svg.includes("data-attachment-image"),
        emptyPlaceholder: /stroke-dasharray="4 3"/.test(empty) && !empty.includes("<image"),
        ids: D.imageIdsOf('style("pic", shape="image", file="att-2")\nbox("a", cls="pic")\nbox("b", shape="image", file="att-1")\nbox("c")').sort().join(","),
        serialized: D.serialize(D.parseRaw('box("p", x=0, y=0, shape="image", file="att-1")').model),
      };
    });
    evidence.pure = pure;
    result.diagramImageDrawsAttachmentMark = pure.image && pure.problems === 0;
    result.diagramImageLabelBelow = pure.textY > 50;
    result.diagramImageRejectsUnsafeId = pure.badRejected;
    result.diagramImageEmptyShowsPlaceholder = pure.emptyPlaceholder;
    result.diagramImageIdsIncludeStyles = pure.ids === "att-1,att-2";
    result.diagramImageCodeRoundTrips = pure.serialized.includes('shape="image", file="att-1"');

    // 2) 作図の編集画面に画像を貼ると、文書の添付になり、コードは添付の id で指す。同じ画像は同じ添付を使う。
    await insertBlock(page, "作図");
    await page.waitForSelector("#blocks .block.type-diagram .doc-diagram-canvas svg", { timeout: 5000 });
    await page.locator("#blocks .block.type-diagram .doc-diagram-canvas").dblclick();
    await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
    const firePasteImage = () => page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 80;
      canvas.height = 40;
      const g = canvas.getContext("2d");
      g.fillStyle = "#0b6bcb";
      g.fillRect(0, 0, 80, 40);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const data = new DataTransfer();
      data.items.add(new File([blob], "blue.png", { type: "image/png" }));
      document.querySelector(".dge").dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await firePasteImage();
    await page.waitForSelector(".dge .dge-svg image[data-attachment-image]", { timeout: 5000 }).catch(() => {});
    const editor = await page.evaluate(() => {
      const image = document.querySelector(".dge .dge-svg image[data-attachment-image]");
      return { id: image?.getAttribute("data-attachment-image") || "", href: image?.getAttribute("href") || "", w: Number(image?.getAttribute("width")), h: Number(image?.getAttribute("height")) };
    });
    await firePasteImage();
    await page.waitForFunction(() => document.querySelectorAll(".dge .dge-svg image[data-attachment-image]").length === 2, null, { timeout: 5000 }).catch(() => {});
    const second = await page.evaluate(() => [...document.querySelectorAll(".dge .dge-svg image[data-attachment-image]")].map((image) => image.getAttribute("data-attachment-image")));
    evidence.editor = { ...editor, second };
    result.diagramImagePasteAddsImage = Boolean(editor.id) && /^(blob|data):/.test(editor.href) && editor.w === 80 && editor.h === 40;
    result.diagramImageSameFileSameAttachment = second.length === 2 && second[0] === second[1];

    // 3) 落とした画像も作図に置く(文書への添付のブロックにはしない)。
    const blocksBefore = await page.evaluate(() => document.querySelectorAll("#blocks .block").length);
    await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 30;
      canvas.height = 30;
      canvas.getContext("2d").fillRect(0, 0, 30, 30);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const data = new DataTransfer();
      data.items.add(new File([blob], "black.png", { type: "image/png" }));
      const stage = document.querySelector(".dge .dge-canvas");
      stage.dispatchEvent(new DragEvent("dragover", { dataTransfer: data, bubbles: true, cancelable: true }));
      stage.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(() => document.querySelectorAll(".dge .dge-svg image[data-attachment-image]").length === 3, null, { timeout: 5000 }).catch(() => {});
    const dropped = await page.evaluate(() => document.querySelectorAll(".dge .dge-svg image[data-attachment-image]").length);
    evidence.dropped = dropped;

    // 4) 閉じると文書の作図にも絵が出る。
    await page.keyboard.press("Escape");
    await page.locator(".dge-close").click();
    await page.waitForSelector(".dge", { state: "detached", timeout: 5000 }).catch(() => {});
    const inDoc = await page.evaluate(() => {
      const images = [...document.querySelectorAll("#blocks .block.type-diagram .doc-diagram-canvas image[data-attachment-image]")];
      return { count: images.length, hrefs: images.filter((image) => /^(blob|data):/.test(image.getAttribute("href") || "")).length, blocks: document.querySelectorAll("#blocks .block").length };
    });
    evidence.inDoc = inDoc;
    result.diagramImageDropAddsImageNotBlock = dropped === 3 && inDoc.blocks === blocksBefore;
    result.diagramImageShownInDocument = inDoc.count === 3 && inDoc.hrefs === 3;

    // 4b) 添付の一覧では、作図の中でだけ使う画像を「作図の画像」の1つのまとまりに入れ、閉じておく。
    // ユーザー指示(2026-12-10)「他の添付と同じレベルで扱うと、数が多すぎてユーザーがとても見づらくなる。作図の画像はまとめて、トグルで閉じておきたい」。
    await page.locator("#menu-files-button").click();
    const list = await page.evaluate(() => {
      const summary = document.querySelector("#attachment-summary");
      const group = summary.querySelector("details.attachment-group");
      return {
        group: Boolean(group), open: group?.open, title: group?.querySelector("summary")?.textContent || "",
        inside: [...(group?.querySelectorAll(".attachment-meta") || [])].map((row) => row.textContent),
        outside: [...summary.children].filter((child) => child.matches(".attachment-meta")).map((row) => row.textContent),
      };
    });
    await page.keyboard.press("Escape");
    evidence.list = list;
    result.diagramImagesGroupedAndClosed = list.group && list.open === false && /^作図の画像 2 個/.test(list.title)
      && list.inside.length === 2 && list.inside.some((t) => t.startsWith("blue.png")) && list.outside.every((t) => !/blue\.png|black\.png/.test(t));

    // 5) 保存しても画像の添付は消えない(添付の掃除が作図の画像を数える)。保存HTMLでは開いたときに絵が入る。
    const download = page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
    await page.keyboard.press("Control+s");
    const done = await download;
    let html = "";
    if (done) {
      const path = join(DOWNLOADS, "diagram-image-saved.html");
      await done.saveAs(path);
      html = await readFile(path, "utf8");
    }
    const saved = await page.evaluate((text) => {
      if (!text) return null;
      const parsed = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(text));
      const diagram = parsed.pages.flatMap((p) => p.blocks).find((block) => block.type === "diagram");
      const ids = window.DocumentDiagram.imageIdsOf(diagram?.text || "");
      return { ids, attachments: parsed.attachments.map((a) => ({ id: a.id, name: a.name, mime: a.mime })), formatVersion: /"formatVersion":\s*"([^"]+)"/.exec(text)?.[1] };
    }, html);
    evidence.saved = saved;
    result.diagramImageKeptOnSave = Boolean(saved) && saved.ids.length === 2 && saved.ids.every((id) => saved.attachments.some((a) => a.id === id && a.mime === "image/png"));
    result.diagramImageFormatVersion = saved?.formatVersion === "2.8";
    if (done) {
      const viewer = await context.newPage();
      await viewer.goto(pathToFileURL(join(DOWNLOADS, "diagram-image-saved.html")).href);
      await viewer.waitForFunction(() => {
        const images = [...document.querySelectorAll(".doc-diagram-canvas image[data-attachment-image]")];
        return images.length === 3 && images.every((image) => /^(blob|data):/.test(image.getAttribute("href") || ""));
      }, null, { timeout: 8000 }).catch(() => {});
      result.diagramImageShownInSavedHtml = await viewer.evaluate(() => {
        const images = [...document.querySelectorAll(".doc-diagram-canvas image[data-attachment-image]")];
        return images.length === 3 && images.every((image) => /^(blob|data):/.test(image.getAttribute("href") || ""));
      });
      await viewer.close();
    } else result.diagramImageShownInSavedHtml = false;

    // 6) draw.io の図形に埋め込まれた画像(data:)は画像に、URL の画像は四角にする。
    await page.locator("#blocks .block.type-diagram .doc-diagram-canvas").dblclick();
    await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
    const drawio = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 20;
      canvas.height = 20;
      canvas.getContext("2d").fillRect(0, 0, 20, 20);
      const base64 = canvas.toDataURL("image/png").split(",")[1];
      const xml = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
        + '<mxCell id="p" value="図" style="shape=image;verticalLabelPosition=bottom;verticalAlign=top;imageAspect=0;aspect=fixed;image=data:image/png,' + base64 + ';" vertex="1" parent="1"><mxGeometry x="0" y="0" width="40" height="40" as="geometry"/></mxCell>'
        + '<mxCell id="u" value="" style="image;html=1;image=img/lib/azure2/compute/Virtual_Machine.svg;" vertex="1" parent="1"><mxGeometry x="80" y="0" width="40" height="40" as="geometry"/></mxCell>'
        + "</root></mxGraphModel>";
      const before = document.querySelectorAll(".dge .dge-svg image[data-attachment-image]").length;
      const data = new DataTransfer();
      data.setData("text/plain", encodeURIComponent(xml));
      document.querySelector(".dge").dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      for (let i = 0; i < 50 && !/draw\.io から/.test(document.querySelector(".dge .dge-status")?.textContent || ""); i++) await new Promise((r) => setTimeout(r, 50));
      const images = [...document.querySelectorAll(".dge .dge-svg image[data-attachment-image]")];
      return { before, after: images.length, status: document.querySelector(".dge .dge-status")?.textContent || "", href: images.at(-1)?.getAttribute("href") || "" };
    });
    evidence.drawio = drawio;
    result.diagramImageFromDrawioData = drawio.after === drawio.before + 1 && /^(blob|data):/.test(drawio.href) && /1 個は四角/.test(drawio.status);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    result.diagramImageNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.diagramImageCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.diagramImageEvidence = JSON.stringify(evidence).slice(0, 6000);
    await page.close();
  }
  return result;
}
