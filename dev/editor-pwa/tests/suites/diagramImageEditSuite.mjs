// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DOWNLOADS, FORMAT_VERSION, PORT } from "../lib.mjs";

// ---- 画像を図として編集する(切り抜き・回転・ぼかし・透明度・焼き込み) ----
// ユーザー決定(2026-12-11): 画像の注釈・切り抜きは別の機能にせず作図に寄せる。入口は「図として編集する」、回転は取っ手で 90° ごとに吸い付く、
// 焼き込みは画像と図形をまとめて選んで右クリック。
export default async function diagramImageEditSuite({ context }) {
  const result = {};
  const evidence = {};
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error?.message || error)));
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");

    // 1) 描く関数: 切り抜きは割合の (x, y, w, h) で、コードに書き戻せる。おかしな値は読まない。切り抜きの無い画像の絵は今までと同じ。
    const pure = await page.evaluate(() => {
      const D = window.DocumentDiagram;
      const cropped = 'box("p", x=10, y=20, w=100, h=50, shape="image", file="att-1", crop=(0.1, 0.2, 0.5, 0.25))';
      const parsed = D.parseRaw(cropped);
      const svg = D.renderSvg(cropped, { id: "t" }).svg;
      const plain = D.renderSvg('box("p", x=0, y=0, w=100, h=50, shape="image", file="att-1")', { id: "t" }).svg;
      const bad = ["(0.8, 0, 0.5, 1)", "(0, 0, 0, 1)", "(0, 0, 1)", '"a"'].map((v) => D.parse('box("p", shape="image", file="a", crop=' + v + ")").problems.length);
      const blur = D.renderSvg('box("p", x=0, y=0, w=200, h=100, shape="image", file="att-1")\nbox("z", x=50, y=20, w=60, h=40, shape="blur")', { id: "t" }).svg;
      const pen = D.renderSvg('box("k", x=0, y=0, w=100, h=20, shape="marker", path=[(0, 0.5), (0.5, 0), (1, 1)], stroke="yellow", width=10)', { id: "t" }).svg;
      const plainPen = D.renderSvg('box("k", x=0, y=0, w=100, h=20, shape="pen", path=[(0, 0.5), (1, 1)], stroke="red")', { id: "t" }).svg;
      const penCode = D.serialize(D.parseRaw('box("k", x=0, y=0, w=100, h=20, shape="marker", path=[(0, 0.5), (0.5, 0), (1, 1)], stroke="yellow", width=10)').model);
      // ぼかしは下のものを全部(文字・線も)ぼかし、前のぼかしの写しは写さない(写すと、ぼかしを足すごとに描く量が倍になった)。
      // 写しには、編集画面が見分ける目印を付けない。
      const stack = (k) => D.renderSvg('box("a", "秘密", x=0, y=0, w=120, h=60)\narrow("a", (300, 30))\n' + Array.from({ length: k }, (_, i) => 'box("z' + i + '", x=' + i * 5 + ', y=0, w=60, h=40, shape="blur")').join("\n"), { id: "t" }).svg;
      const four = stack(4);
      // 焼き込みは描いた絵を XML(image/svg+xml)として読み直すので、どの形も XML として正しい形で書く(値の無い属性で読めず、
      // 引き出し線を含めて焼き込むと「画像を読めない」で止まった。2026-12-12)。
      const every = D.renderSvg(['box("i", x=0, y=0, w=200, h=100, shape="image", file="att-1", crop=(0, 0, 0.5, 0.5))',
        'box("c", "説明", x=220, y=10, w=90, h=26, shape="callout", leader="side", boxed=True, to=(50, 50))',
        'box("u", "下", x=220, y=60, w=90, h=26, shape="callout", leader="under", to="i")',
        'text("t", "文字", x=0, y=120, w=90, h=26, stroke="blue", strike=True, valign="top")',
        'box("k", x=0, y=150, w=100, h=20, shape="pen", path=[(0, 0.5), (1, 1)])', 'box("m", x=0, y=170, w=100, h=20, shape="marker", path=[(0, 0.5), (1, 1)])',
        'box("z", x=10, y=10, w=60, h=40, shape="blur")', 'arrow("t", "u", start="triangle", end="open", dash="8 3 2 3", width=4)'].join("\n"), { id: "t" }).svg;
      const xmlProblem = new DOMParser().parseFromString(every, "image/svg+xml").querySelector("parsererror")?.textContent || "";
      const lonely = D.renderSvg('box("z", x=50, y=20, w=60, h=40, shape="blur")\nbox("p", x=0, y=0, w=200, h=100, shape="image", file="att-1")', { id: "t" }).svg;
      return {
        serialized: D.serialize(parsed.model), problems: parsed.problems.length,
        cropView: /<svg x="10" y="20" width="100" height="50" viewBox="0.1 0.2 0.5 0.25" preserveAspectRatio="none" overflow="hidden"><image data-attachment-image="att-1" x="0" y="0" width="1" height="1"/.test(svg),
        plainSame: /<image data-attachment-image="att-1" x="0" y="0" width="100" height="50" preserveAspectRatio="xMidYMid meet"\/>/.test(plain) && !plain.includes("viewBox=\"0"),
        bad,
        blurFilter: /<filter id="dgm-t-blur-z"[^>]*><feGaussianBlur/.test(blur),
        blurCopies: (blur.match(/data-attachment-image="att-1"/g) || []).length,
        blurFrame: /class="doc-diagram-blur"[^>]*fill="transparent"/.test(blur),
        pen: /<path d="M0 10 L50 0 L100 20" fill="none" stroke="#fff1a8" stroke-width="10" stroke-linecap="round"[^>]*mix-blend-mode:multiply/.test(pen),
        penCode: penCode.includes('shape="marker", path=[(0, 0.5), (0.5, 0), (1, 1)], stroke="yellow", width=10'),
        plainPen: /<path d="M0 10 L100 20" fill="none" stroke="#c4554d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"\/>/i.test(plainPen) || /<path d="M0 10 L100 20" fill="none" stroke="#[0-9a-f]{6}" stroke-width="2.5"[^>]*\/>/.test(plainPen) && !plainPen.includes("multiply"),
        xmlProblem,
        blurStack: (four.match(/filter="url\(#/g) || []).length,
        blurMarks: [(four.match(/data-diagram-id="a"/g) || []).length, (four.match(/data-diagram-line=/g) || []).length],
        blurText: (four.match(/秘密/g) || []).length,
        lonelyNoFilter: !lonely.includes("feGaussianBlur") && (lonely.match(/data-attachment-image/g) || []).length === 1,
      };
    });
    evidence.pure = pure;
    result.imageEditCropCodeRoundTrips = pure.problems === 0 && pure.serialized.includes('file="att-1", crop=(0.1, 0.2, 0.5, 0.25)');
    result.imageEditCropDrawsPart = pure.cropView;
    result.imageEditPlainImageUnchanged = pure.plainSame;
    result.imageEditCropRejectsBadValues = pure.bad.every((count) => count === 1);
    result.imageEditBlurCopiesImageUnder = pure.blurFilter && pure.blurCopies === 2 && pure.blurFrame;
    result.imageEditBlurIgnoresImagesAbove = pure.lonelyNoFilter;
    result.imageEditBlurCoversTextAndLines = pure.blurText === 5 && pure.blurMarks.join(",") === "1,1";
    result.imageEditBlurDoesNotCopyBlurs = pure.blurStack === 4;
    result.imageEditDrawingIsValidXml = pure.xmlProblem === "";
    result.imageEditPenDrawsLightStroke = pure.pen;
    result.imageEditPlainPenDrawsDarkStroke = pure.plainPen;
    result.imageEditPenCodeRoundTrips = pure.penCode;

    // 2) 画像のブロックを開く(600×400 の画像。右下に隠したい文字)。
    await page.evaluate(async () => {
      const fmt = window.SingleHtmlFormat;
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 400;
      const g = canvas.getContext("2d");
      g.fillStyle = "#2f5d45";
      g.fillRect(0, 0, 600, 400);
      g.fillStyle = "#ffffff";
      g.fillRect(380, 280, 170, 60);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const attachment = await fmt.fileToAttachment(new File([blob], "board.png", { type: "image/png" }), "att-board");
      const pages = [{ id: "P", title: "画像", blocks: [{ id: "img", type: "attachment", attachmentId: "att-board", text: "", html: "" }] }];
      const html = fmt.buildPortableHtml({ pages, fonts: [], attachments: [attachment] });
      const input = document.querySelector("#open-input");
      const data = new DataTransfer();
      data.items.add(new File([html], "image-edit.html", { type: "text/html" }));
      input.files = data.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForSelector('#blocks .block.type-attachment img[data-attachment-image="att-board"]', { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector("#blocks .block.type-attachment img")?.complete, null, { timeout: 5000 }).catch(() => {});
    const shown = await page.evaluate(() => {
      const r = document.querySelector("#blocks .block.type-attachment img").getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });

    // 3) 拡大表示の「図として編集する」で、作図のブロックに変わり、編集画面が開く。画像は本文で見えていた大きさ。
    await page.locator("#blocks .block.type-attachment img").dblclick();
    await page.waitForSelector(".image-lightbox-edit-bar:not([hidden]) .image-lightbox-edit", { timeout: 5000 });
    await page.locator(".image-lightbox-edit").click();
    await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
    const opened = await page.evaluate(() => {
      const image = document.querySelector('.dge .dge-svg [data-diagram-id="image"] image');
      return {
        diagram: Boolean(document.querySelector("#blocks .block.type-diagram")), attachmentBlocks: document.querySelectorAll("#blocks .block.type-attachment").length,
        file: image?.getAttribute("data-attachment-image"), w: Number(image?.getAttribute("width")), h: Number(image?.getAttribute("height")),
        href: /^(blob|data):/.test(image?.getAttribute("href") || ""),
      };
    });
    evidence.opened = { ...opened, shown };
    result.imageEditEntryMakesDiagram = opened.diagram && opened.attachmentBlocks === 0 && opened.file === "att-board" && opened.href;
    result.imageEditEntryKeepsShownSize = Math.abs(opened.w - shown.w) <= 1 && Math.abs(opened.h - shown.h) <= 1;

    // 4) 何も変えずに閉じて Ctrl+Z 1回で、画像のブロックに戻る。
    // Esc では閉じない(ユーザー指示 2026-12-11)。
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    const escKeepsEditor = await page.evaluate(() => Boolean(document.querySelector(".dge")));
    result.imageEditEscDoesNotClose = escKeepsEditor;
    await page.locator(".dge-close").click();
    await page.waitForSelector(".dge", { state: "detached", timeout: 5000 });
    await page.keyboard.press("Control+z");
    const undone = await page.evaluate(() => ({
      attachment: document.querySelectorAll('#blocks .block.type-attachment img[data-attachment-image="att-board"]').length,
      diagram: document.querySelectorAll("#blocks .block.type-diagram").length,
    }));
    evidence.undone = undone;
    result.imageEditEntryUndoesInOneStep = undone.attachment === 1 && undone.diagram === 0;

    // もう一度、ブロックのメニューから入る。
    const row = page.locator('#blocks .block[data-id="img"]');
    await row.hover();
    await row.locator(".drag-grip").click();
    const viaMenu = await page.locator('#block-menu [data-action="edit-as-diagram"]').count();
    evidence.viaMenu = viaMenu;
    result.imageEditEntryInBlockMenu = viaMenu === 1;
    if (viaMenu) await page.locator('#block-menu [data-action="edit-as-diagram"]').click();
    else {
      await page.keyboard.press("Escape");
      await page.locator("#blocks .block.type-attachment img").dblclick();
      await page.locator(".image-lightbox-edit").click();
    }
    await page.waitForSelector('.dge .dge-svg [data-diagram-id="image"]', { timeout: 5000 });
    const centerOf = (selector) => page.evaluate((s) => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
    }, selector);
    const imageBox = () => page.evaluate(() => {
      const g = document.querySelector('.dge .dge-svg [data-diagram-id="image"]');
      const inner = g?.querySelector("svg");
      const image = g?.querySelector("image");
      return { transform: g?.getAttribute("transform") || "", opacity: g?.getAttribute("opacity") || "", viewBox: inner?.getAttribute("viewBox") || "", x: Number((inner || image)?.getAttribute("x")), y: Number((inner || image)?.getAttribute("y")), w: Number((inner || image)?.getAttribute("width")), h: Number((inner || image)?.getAttribute("height")), file: image?.getAttribute("data-attachment-image") || "" };
    });
    const before = await imageBox();

    // 4b) 道具は上の帯にまとめ、図形・線・手描きは押すと一覧が開く(Google スライドと同じ置き方。ユーザー指示 2026-12-11)。
    // 線の一覧には引き出し線、手描きの一覧にはペン・蛍光ペン。
    // 図形の一覧には、フローチャートの記号の段もある。右の欄(書式オプション)はふだん閉じていて、ボタンで開く。
    const bar = await page.evaluate(() => {
      const group = (key) => document.querySelector('.dge-bar .dge-tool-group[data-group="' + key + '"]');
      const menuOf = (key) => [...document.querySelectorAll(".dge-tool-menu")].find((m) => m.getAttribute("aria-label") === { shape: "図形", line: "線", ink: "手描き" }[key]);
      group("shape").click();
      const shapeMenu = menuOf("shape");
      const shapes = { open: shapeMenu && !shapeMenu.hidden, titles: [...shapeMenu.querySelectorAll(".dge-tool-menu-title")].map((t) => t.textContent), terminator: Boolean(shapeMenu.querySelector('[data-tool="terminator"]')) };
      group("shape").click();
      return {
        groups: [...document.querySelectorAll(".dge-bar .dge-tool-group")].map((g) => g.dataset.group),
        shapes, closed: shapeMenu.hidden,
        lines: [...menuOf("line").querySelectorAll(".dge-tool")].map((t) => t.dataset.tool),
        inks: [...menuOf("ink").querySelectorAll(".dge-tool")].map((t) => t.dataset.tool),
        inBar: ["select", "text", "image", "blur"].every((n) => document.querySelector('.dge-bar > .dge-tool[data-tool="' + n + '"]')),
        noLeftTools: !document.querySelector(".dge-tools"),
        paneHidden: document.querySelector(".dge-pane").hidden,
      };
    });
    evidence.bar = bar;
    result.imageEditToolsInTopBar = bar.groups.join(",") === "shape,line,ink" && bar.shapes.open && bar.shapes.titles.join(",") === "図形,フローチャート" && bar.shapes.terminator && bar.closed
      && bar.lines.join(",") === "line,arrow-straight,arrow,arrow-curve,callout-under,callout-side" && bar.inks.join(",") === "pen,marker" && bar.inBar && bar.noLeftTools && bar.paneHidden;

    // 4c) 書式オプションを開くと右に欄が出て、境目をドラッグで幅が変わる。幅は覚え、ダブルクリックで元の幅。
    await page.locator(".dge .dge-format-toggle").click();
    const paneWidth = () => page.evaluate(() => Math.round(document.querySelector(".dge-pane").getBoundingClientRect().width));
    const widthBefore = await paneWidth();
    const paneSplit = await page.locator(".dge-splitter-pane").boundingBox();
    if (paneSplit) {
      await page.mouse.move(paneSplit.x + paneSplit.width / 2, paneSplit.y + 200);
      await page.mouse.down();
      await page.mouse.move(paneSplit.x + paneSplit.width / 2 - 30, paneSplit.y + 200, { steps: 3 });
      await page.mouse.move(paneSplit.x + paneSplit.width / 2 - 60, paneSplit.y + 200, { steps: 3 });
      await page.mouse.up();
    }
    const widthAfter = await paneWidth();
    const savedWidths = await page.evaluate(() => localStorage.getItem("monolio-diagram-editor-widths"));
    await page.locator(".dge-splitter-pane").dblclick();
    const widthReset = await paneWidth();
    evidence.widths = { widthBefore, widthAfter, savedWidths, widthReset };
    result.imageEditPaneWidthsResizable = widthAfter >= widthBefore + 50 && /"pane":3\d\d/.test(savedWidths || "") && widthReset === widthBefore;

    // 5) 画像を選ぶと、上に回転の取っ手が出る。右へ回すと 90° の近くで吸い付き、斜めでは吸い付かない。
    const imageCenter = await centerOf('.dge .dge-svg [data-diagram-id="image"]');
    await page.mouse.click(imageCenter.x - imageCenter.w / 4, imageCenter.y);
    const knob = await centerOf('.dge [data-handle="rotate"]');
    const drag = async (from, to) => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 3 });
      await page.mouse.move(to.x, to.y, { steps: 3 });
      await page.mouse.up();
    };
    // 中心から見て右、少し上(約 86°)。
    await drag(knob, { x: imageCenter.x + 150, y: imageCenter.y - 10 });
    const snapped = await imageBox();
    await page.keyboard.press("Control+z");
    const knob2 = await centerOf('.dge [data-handle="rotate"]');
    await drag(knob2, { x: imageCenter.x + 100, y: imageCenter.y - 100 });
    const slanted = await imageBox();
    await page.keyboard.press("Control+z");
    evidence.rotate = { knob, snapped: snapped.transform, slanted: slanted.transform };
    result.imageEditRotateHandleShown = Boolean(knob);
    result.imageEditRotateSnapsTo90 = /^rotate\(90 /.test(snapped.transform);
    result.imageEditRotateFreeAwayFromSnap = /^rotate\(4[3-7](\.\d+)? /.test(slanted.transform);

    // 6) 画像の大きさを横の取っ手で変えると、縦も同じ比で変わる(画像は比を保つ)。
    const east = await centerOf('.dge [data-handle="e"]');
    await drag(east, { x: east.x - 60, y: east.y });
    const resized = await imageBox();
    await page.keyboard.press("Control+z");
    evidence.resize = { before, resized };
    result.imageEditResizeKeepsRatio = resized.w < before.w && Math.abs(resized.w / resized.h - before.w / before.h) < 0.02;

    // 7) 切り抜きは右クリックから(ダブルクリックでは入らない。ユーザー指示 2026-12-11)。右下の取っ手を左上へ動かすと、見える範囲が減り、
    // 画像の倍率は変わらない(割合 = 新しい幅 / 元の幅)。中をドラッグすると、大きさを変えずに範囲ごと動く。
    await page.mouse.dblclick(imageCenter.x - imageCenter.w / 4, imageCenter.y);
    // 画像のダブルクリックでは、切り抜きにも文字を直す欄にも入らない(ユーザー指示 2026-12-11)。
    const noCropByDouble = await page.evaluate(() => !document.querySelector(".dge [data-crop]") && !document.querySelector(".dge-text-edit"));
    await page.mouse.click(imageCenter.x - imageCenter.w / 4, imageCenter.y, { button: "right" });
    const cropEntry = await page.locator('.dge-menu [data-key="crop"]').count();
    if (cropEntry) await page.locator('.dge-menu [data-key="crop"]').click();
    await page.waitForSelector('.dge [data-crop="se"]', { timeout: 3000 }).catch(() => {});
    const se = await centerOf('.dge [data-crop="se"]');
    const outside = await page.evaluate(() => Boolean(document.querySelector(".dge .dge-crop-outside")));
    if (se) await drag(se, { x: se.x - imageCenter.w / 2, y: se.y - imageCenter.h / 2 });
    const cropped = await imageBox();
    const view = cropped.viewBox.split(" ").map(Number);
    const inside = await centerOf('.dge .dge-crop-frame');
    if (inside) await drag(inside, { x: inside.x + 40, y: inside.y + 30 });
    const moved = await imageBox();
    const movedView = moved.viewBox.split(" ").map(Number);
    await page.keyboard.press("Enter");
    const ended = await page.evaluate(() => !document.querySelector(".dge [data-crop]"));
    evidence.crop = { noCropByDouble, cropEntry, se: Boolean(se), outside, cropped, moved, ended };
    result.imageEditCropFromRightClickNotDoubleClick = noCropByDouble && cropEntry === 1 && Boolean(se) && outside;
    result.imageEditCropMovesWithoutResize = movedView.length === 4 && movedView[0] > 0.04 && movedView[1] > 0.04
      && Math.abs(movedView[2] - view[2]) < 0.001 && Math.abs(movedView[3] - view[3]) < 0.001 && Math.abs(moved.w - cropped.w) < 0.2 && Math.abs(moved.h - cropped.h) < 0.2
      && moved.x > cropped.x && moved.y > cropped.y;
    result.imageEditCropKeepsScale = view.length === 4 && view[0] === 0 && view[1] === 0 && Math.abs(view[2] - cropped.w / before.w) < 0.01 && Math.abs(view[3] - cropped.h / before.h) < 0.01 && cropped.w < before.w * 0.6;
    result.imageEditCropEndsWithEnter = ended;
    await page.keyboard.press("Control+z");
    await page.keyboard.press("Control+z");

    // 8) 透明度(%)を 40 にすると、不透明度 0.6 で描く。
    await page.mouse.click(imageCenter.x - imageCenter.w / 4, imageCenter.y);
    const opacityInput = page.locator('.dge-pane input[aria-label="透明度 (%)"]').first();
    await opacityInput.fill("40");
    await opacityInput.press("Enter");
    await opacityInput.evaluate((input) => input.dispatchEvent(new Event("change", { bubbles: true })));
    const faded = await imageBox();
    evidence.opacity = faded.opacity;
    result.imageEditOpacityField = faded.opacity === "0.6";
    await page.locator(".dge-canvas").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+z");

    // 8b) 蛍光ペン: なぞっている間も同じ色で見え、離すと手描きの線になり、明るい黄で下に重ねて描く(乗算)。続けて引けるよう、道具のまま。
    // ふつうのペンは濃い色の細い線。
    const area = await centerOf('.dge .dge-svg [data-diagram-id="image"]');
    const scribble = async (tool, dy) => {
      await page.evaluate((s) => document.querySelector(s).click(), '.dge-tool[data-tool="' + tool + '"]');
      await page.mouse.move(area.x - 120, area.y + dy);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(area.x - 120 + i * 18, area.y + dy + (i % 2 ? 14 : -14));
      const during = await page.evaluate(() => {
        const ink = document.querySelector(".dge .dge-ink");
        return ink ? { stroke: getComputedStyle(ink).stroke, width: getComputedStyle(ink).strokeWidth } : null;
      });
      await page.mouse.up();
      const after = await page.evaluate((t) => {
        const g = [...document.querySelectorAll(".dge .dge-svg [data-diagram-id]")].at(-1);
        const path = g?.querySelector("path");
        return { stroke: path?.getAttribute("stroke") || "", blend: path?.getAttribute("style") || "", width: path?.getAttribute("stroke-width") || "", points: (path?.getAttribute("d") || "").split("L").length, toolOn: document.querySelector('.dge-tool[data-tool="' + t + '"]')?.classList.contains("is-on") };
      }, tool);
      await page.keyboard.press("Escape");
      return { during, after };
    };
    const marker = await scribble("marker", -60);
    const pen = await scribble("pen", 40);
    evidence.ink = { marker, pen };
    result.imageEditInkShowsWhileDrawing = Boolean(marker.during && marker.during.stroke !== "none" && pen.during && pen.during.stroke !== "none");
    result.imageEditPenDrawsStroke = marker.after.stroke === "#fff1a8" && /multiply/.test(marker.after.blend) && marker.after.points >= 6 && marker.after.toolOn;
    result.imageEditPlainPenTool = pen.after.stroke === "#444441" && !pen.after.blend && pen.after.width === "2.5" && pen.after.points >= 6 && pen.after.toolOn;

    // 9) ぼかしを右下の文字の上に置き、画像と一緒に選んで右クリックの「画像に焼き込む」。図形が消え、画像は新しい添付になる。
    await page.evaluate((s) => document.querySelector(s).click(), '.dge-tool[data-tool="blur"]');
    const box = await centerOf('.dge .dge-svg [data-diagram-id="image"]');
    const left = box.x - box.w / 2, top = box.y - box.h / 2;
    await drag({ x: left + box.w * 0.62, y: top + box.h * 0.68 }, { x: left + box.w * 0.93, y: top + box.h * 0.87 });
    const blurred = await page.evaluate(() => Boolean(document.querySelector(".dge .dge-svg feGaussianBlur")) && Boolean(document.querySelector(".dge-pane .dge-warn")));
    await page.keyboard.press("Control+a");
    await page.mouse.click(box.x - box.w / 4, box.y, { button: "right" });
    const menuHasBake = await page.locator('.dge-menu [data-key="bake"]').count();
    if (menuHasBake) await page.locator('.dge-menu [data-key="bake"]').click();
    await page.waitForFunction(() => /焼き込みました|焼き込めませんでした/.test(document.querySelector(".dge .dge-status")?.textContent || ""), null, { timeout: 8000 }).catch(() => {});
    const baked = await page.evaluate(() => ({
      status: document.querySelector(".dge .dge-status")?.textContent || "",
      items: document.querySelectorAll(".dge .dge-svg [data-diagram-id]").length,
      blur: document.querySelectorAll(".dge .dge-svg feGaussianBlur").length,
      file: document.querySelector('.dge .dge-svg [data-diagram-id="image"] image')?.getAttribute("data-attachment-image") || "",
    }));
    evidence.baked = { blurred, menuHasBake, ...baked };
    result.imageEditBlurToolAndWarning = blurred;
    result.imageEditBakeReplacesImage = menuHasBake === 1 && /焼き込みました/.test(baked.status) && baked.items === 1 && baked.blur === 0 && baked.file && baked.file !== "att-board";

    // 10) 閉じて保存すると、元の画像は文書から消え、焼き込んだ画像だけが残る(ぼかしの下を残さない)。保存形式は今の版。
    await page.keyboard.press("Escape");
    await page.locator(".dge-close").click();
    await page.waitForSelector(".dge", { state: "detached", timeout: 5000 }).catch(() => {});
    const download = page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
    await page.keyboard.press("Control+s");
    const done = await download;
    let html = "";
    if (done) {
      const path = join(DOWNLOADS, "image-edit-saved.html");
      await done.saveAs(path);
      html = await readFile(path, "utf8");
    }
    const saved = await page.evaluate((text) => {
      if (!text) return null;
      const parsed = window.SingleHtmlFormat.flatDocumentOf(window.SingleHtmlFormat.parsePortableHtml(text));
      const diagram = parsed.pages.flatMap((p) => p.blocks).find((block) => block.type === "diagram");
      return { ids: window.DocumentDiagram.imageIdsOf(diagram?.text || ""), attachments: parsed.attachments.map((a) => ({ id: a.id, mime: a.mime })), formatVersion: /"formatVersion":\s*"([^"]+)"/.exec(text)?.[1] };
    }, html);
    evidence.saved = saved;
    result.imageEditBakeDropsOriginalOnSave = Boolean(saved) && saved.ids.length === 1 && saved.ids[0] === baked.file
      && saved.attachments.length === 1 && saved.attachments[0].id === baked.file && saved.attachments[0].mime === "image/png";
    result.imageEditFormatVersion = saved?.formatVersion === FORMAT_VERSION && FORMAT_VERSION === "2.8";

    // 11) 保存したあとでも、Ctrl+Z で焼き込む前の画像に戻せる(元の画像が手もとの履歴に残る)。
    await page.keyboard.press("Control+z");
    await page.waitForFunction(() => document.querySelector("#blocks .block.type-diagram image")?.getAttribute("data-attachment-image") === "att-board", null, { timeout: 5000 }).catch(() => {});
    const restored = await page.evaluate(() => {
      const image = document.querySelector("#blocks .block.type-diagram image");
      return { file: image?.getAttribute("data-attachment-image") || "", href: /^(blob|data):/.test(image?.getAttribute("href") || "") };
    });
    evidence.restored = restored;
    result.imageEditUndoBakeAfterSave = restored.file === "att-board" && restored.href;
    result.imageEditNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.imageEditCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.imageEditEvidence = JSON.stringify(evidence).slice(0, 6000);
    await page.close();
  }
  return result;
}
