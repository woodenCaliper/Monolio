// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { insertBlock, PORT, seedStarterBlocks } from "../lib.mjs";

const FIXTURE = fileURLToPath(new URL("../fixtures/drawio-clipboard.json", import.meta.url));

// ---- 作図: draw.io でコピーした図形・線を貼る(Issue #372) ----
// ユーザー指示(2026-12-10)「draw.io の中のブロックや図形をコピーして Monolio に貼り付けたら、うまく変換して貼り付けられる機能があると理想」。
// 作図に無い形は文字入りの四角にする・作図の中に貼ったときだけ変換する(ユーザー決定 2026-12-10)。
export default async function diagramDrawioSuite({ context }) {
  const result = {};
  const evidence = {};
  const fixture = JSON.parse(await readFile(FIXTURE, "utf8"));
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error?.message || error)));
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");
    await seedStarterBlocks(page);

    // 1) 変換だけ(画面を使わない)。ブラウザ版のメニューのコピー(生の XML)・デスクトップ版の Ctrl+C(URL 符号化)・.drawio の圧縮した形。
    const pure = await page.evaluate(async ({ browserMenuCopy, desktopCtrlC }) => {
      const X = window.DocumentDiagramDrawio;
      const summary = (r) => r && {
        lost: r.lost,
        boxes: r.items.filter((i) => i.kind === "box").map((i) => ({ text: i.text, shape: i.shape || "rect", fill: i.fill, stroke: i.stroke, x: i.x, y: i.y, w: i.w, h: i.h, size: i.size, group: (i.group || []).length })),
        lines: r.items.filter((i) => i.kind === "line").map((i) => ({ route: i.route, start: i.start, end: i.end, dash: i.dash, label: i.label, size: i.size, from: i.from.id ? "id" : "point", to: i.to.id ? "id" : "point", via: (i.via || []).length, group: (i.group || []).length })),
      };
      const raw = summary(await X.fromText(browserMenuCopy));
      const encoded = summary(await X.fromText(desktopCtrlC));
      // 古い版の .drawio の中身: encodeURIComponent → deflate-raw → base64。
      const xml = decodeURIComponent(desktopCtrlC);
      const packed = new Uint8Array(await new Response(new Blob([new TextEncoder().encode(encodeURIComponent(xml))]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
      const mxfile = '<mxfile host="app.diagrams.net"><diagram id="p" name="Page-1">' + btoa(String.fromCharCode(...packed)) + "</diagram></mxfile>";
      const compressed = summary(await X.fromText(mxfile));
      // draw.io の右の欄の既定の色の組(塗り/線)と、よく使う濃い色。
      const sets = {
        fill: { "#dae8fc": "blue", "#d5e8d4": "green", "#fff2cc": "yellow", "#f8cecc": "red", "#e1d5e7": "purple", "#ffe6cc": "orange", "#f5f5f5": "gray", "#ffffff": null },
        stroke: { "#6c8ebf": "blue", "#82b366": "green", "#d6b656": "yellow", "#b85450": "red", "#9673a6": "purple", "#666666": "gray", "#000000": null,
          "#fa6800": "orange", "#0050ef": "blue", "#00aba9": "teal", "#d80073": "pink", "#a0522d": "brown" },
      };
      const wrongColors = Object.entries(sets).flatMap(([part, set]) => Object.entries(set).filter(([hex, name]) => X.nearestName(hex, part) !== name).map(([hex]) => part + hex + "→" + X.nearestName(hex, part)));
      return {
        raw, encoded, compressed, wrongColors,
        plainIsNot: X.looksLikeDrawio("ただの文字") === false && (await X.fromText("<html>")) === null,
        brokenIsNull: (await X.fromText("<mxGraphModel><root><mxCell")) === null,
      };
    }, fixture);
    evidence.pure = pure;
    const box = (r, text) => r?.boxes.find((b) => b.text === text);
    const r = pure.raw;
    result.drawioReadsBrowserMenuCopy = r && r.boxes.length === 8 && r.lines.length === 5;
    result.drawioReadsDesktopCtrlC = pure.encoded && pure.encoded.boxes.length === 8 && pure.encoded.lines.length === 5;
    result.drawioReadsCompressedFile = pure.compressed && pure.compressed.boxes.length === 8 && pure.compressed.lines.length === 5;
    result.drawioIgnoresOtherText = pure.plainIsNot && pure.brokenIsNull;
    result.drawioShapesMapped = box(r, "判断")?.shape === "diamond" && box(r, "終了")?.shape === "ellipse" && box(r, "メモ")?.shape === "text"
      && box(r, "DB")?.shape === "cylinder" && box(r, "処理太字")?.shape === "rounded" && box(r, "開始")?.shape === "rect";
    // 作図に無い形(雲・AWS のアイコン)は四角にして数える。
    result.drawioUnknownShapesBecomeRects = r?.lost === 2 && r.boxes.filter((b) => !b.text && b.shape === "rect").length === 2;
    // HTML の文字は飾りを落として文字だけ。
    result.drawioHtmlLabelToPlainText = Boolean(box(r, "処理太字"));
    // draw.io の既定の色の組(青・緑・黄・赤)は、本文の色の一覧の同じ色になる。
    result.drawioColorsToNearestPalette = pure.wrongColors.length === 0 && box(r, "開始")?.fill === "blue" && box(r, "開始")?.stroke === "blue" && box(r, "処理太字")?.fill === "green"
      && box(r, "判断")?.fill === "yellow" && box(r, "終了")?.fill === "red" && box(r, "終了")?.stroke === "red";
    // グループの中の図形は、グループの位置を足した所に置き、作図のグループにする。グループの中の線も同じグループ。
    result.drawioGroupKeepsPositionAndGroup = box(r, "開始")?.x === 40 && box(r, "開始")?.y === 40 && box(r, "処理太字")?.x === 240
      && box(r, "開始")?.group === 1 && box(r, "処理太字")?.group === 1 && r.lines.filter((l) => l.group === 1).length === 1;
    // 曲線の途中の点は捨てて曲線のままにし、文字の大きさは draw.io と同じ 12(ユーザー決定 2026-12-10)。
    result.drawioFontSizeLikeDrawio = box(r, "開始")?.size === 12 && box(r, "メモ")?.size === 12 && r.boxes.filter((b) => !b.text).every((b) => b.size === undefined)
      && r.lines.find((l) => l.label === "はい")?.size === 12 && r.lines.filter((l) => !l.label).every((l) => l.size === undefined);
    const line = (l) => r?.lines.find(l);
    result.drawioLineKinds = Boolean(line((l) => l.route === "ortho" && l.end === "arrow" && l.from === "id" && l.to === "id"))
      && Boolean(line((l) => l.route === "ortho" && l.end === "open" && l.dash === true && l.label === "はい"))
      && Boolean(line((l) => l.route === "curve" && l.start === "dot" && l.end === "triangle" && l.via === 0))
      && Boolean(line((l) => l.route === "straight" && l.from === "point" && l.to === "point"));

    // 2) 三角の向き・枠(スイムレーン)・線の辺の割合・線の子の文字。
    const extra = await page.evaluate(async () => {
      const X = window.DocumentDiagramDrawio;
      const xml = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
        + '<mxCell id="t" value="" style="triangle;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="60" height="80" as="geometry"/></mxCell>'
        + '<mxCell id="s" value="レーン" style="swimlane;whiteSpace=wrap;html=1;fillColor=#dae8fc;" vertex="1" parent="1"><mxGeometry x="200" y="0" width="200" height="200" as="geometry"/></mxCell>'
        + '<mxCell id="c" value="中" style="rounded=0;whiteSpace=wrap;html=1;" vertex="1" parent="s"><mxGeometry x="20" y="40" width="80" height="40" as="geometry"/></mxCell>'
        + '<mxCell id="e" value="" style="edgeStyle=orthogonalEdgeStyle;html=1;exitX=1;exitY=0.25;entryX=0.5;entryY=0;" edge="1" parent="1" source="t" target="c"><mxGeometry relative="1" as="geometry"/></mxCell>'
        + '<mxCell id="el" value="名前" style="edgeLabel;html=1;" vertex="1" connectable="0" parent="e"><mxGeometry x="-0.5" relative="1" as="geometry"><mxPoint as="offset"/></mxGeometry></mxCell>'
        + "</root></mxGraphModel>";
      const { items } = await X.fromText(xml);
      const tri = items.find((i) => i.shape === "triangle");
      const frame = items.find((i) => i.shape === "frame");
      const inner = items.find((i) => i.text === "中");
      const edge = items.find((i) => i.kind === "line");
      return { tri, frame, inner, edge };
    });
    evidence.extra = extra;
    result.drawioTriangleDirection = extra.tri?.rotate === 90 && extra.tri.w === 80 && extra.tri.h === 60 && extra.tri.x === -10 && extra.tri.y === 10;
    result.drawioSwimlaneToFrameGroup = extra.frame?.text === "レーン" && extra.frame.fill === undefined && extra.inner?.x === 220 && extra.inner.y === 40
      && extra.frame.group?.length === 1 && extra.frame.group[0] === extra.inner.group?.[0];
    result.drawioEdgeSidesAndLabel = extra.edge?.from.side === "right" && extra.edge.from.at === 0.25 && extra.edge.to.side === "top" && extra.edge.to.at === 0.5
      && extra.edge.label === "名前" && extra.edge.label_at === 0.25;

    // 3) 作図の編集画面に貼る。今見ている所の真ん中に入り、貼ったものが選ばれ、1回で戻せる。
    await insertBlock(page, "作図");
    await page.waitForSelector("#blocks .block.type-diagram .doc-diagram-canvas svg", { timeout: 5000 });
    await page.locator("#blocks .block.type-diagram .doc-diagram-canvas").dblclick();
    await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
    const codeOf = () => page.evaluate(() => {
      const button = [...document.querySelectorAll(".dge .dge-button")].find((b) => b.textContent.includes("コード"));
      button.click();
      const value = document.querySelector(".dge .dge-code").value;
      button.click();
      return value;
    });
    const itemsOf = (code) => page.evaluate((c) => window.DocumentDiagram.parse(c).model.items.length, code);
    const before = await codeOf();
    const beforeCount = await itemsOf(before);
    const firePaste = (text) => page.evaluate((t) => {
      const data = new DataTransfer();
      data.setData("text/plain", t);
      document.querySelector(".dge").dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, text);
    await firePaste(fixture.desktopCtrlC);
    await page.waitForFunction(() => /draw\.io から/.test(document.querySelector(".dge .dge-status")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
    const pasted = await page.evaluate(() => ({ status: document.querySelector(".dge .dge-status")?.textContent || "" }));
    const after = await codeOf();
    const afterCount = await itemsOf(after);
    evidence.pasted = { ...pasted, beforeCount, afterCount, after };
    result.drawioPasteAddsItemsToDiagram = afterCount === beforeCount + 13 && /shape="diamond"/.test(after) && /"判断"/.test(after) && /fill="blue"/.test(after);
    result.drawioPasteTellsCountAndLost = /draw\.io から 13 個/.test(pasted.status) && /2 個は四角/.test(pasted.status);
    await page.keyboard.press("Control+z");
    result.drawioPasteUndoInOneStep = (await itemsOf(await codeOf())) === beforeCount;

    // 4) draw.io でない文字が入っているときの Ctrl+V は、今までどおり作図の中で写したものを貼る。
    const first = await page.locator(".dge .dge-svg [data-diagram-id]").first().boundingBox();
    await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Control+v");
    await page.waitForTimeout(100);
    const keyCount = await itemsOf(await codeOf());
    await firePaste("ただの文字");
    await page.waitForTimeout(100);
    const plainCount = await itemsOf(await codeOf());
    evidence.internal = { beforeCount, keyCount, plainCount };
    result.drawioInternalPasteStillWorks = keyCount === beforeCount + 1 && plainCount === beforeCount + 2;

    // 5) コードの欄に貼ったときは変換しない(XML を文字として書ける)。
    const codeState = await page.evaluate(() => {
      const button = [...document.querySelectorAll(".dge .dge-button")].find((b) => b.textContent.includes("コード"));
      button.click();
      const area = document.querySelector(".dge .dge-code");
      const data = new DataTransfer();
      data.setData("text/plain", "<mxGraphModel></mxGraphModel>");
      const event = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
      area.dispatchEvent(event);
      button.click();
      return { prevented: event.defaultPrevented };
    });
    await page.waitForTimeout(100);
    evidence.codeState = codeState;
    result.drawioCodeAreaPasteUntouched = codeState.prevented === false && (await itemsOf(await codeOf())) === beforeCount + 2;
    result.drawioNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.drawioCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.drawioEvidence = JSON.stringify(evidence).slice(0, 6000);
    await page.close();
  }
  return result;
}
