// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { PORT, seedStarterBlocks } from "../lib.mjs";
import { clickAt, diagramCode, openDiagramWith, screenPoint } from "../diagram-kit.mjs";

// ---- 作図の文字と書式の置き場 ----
// 文字の配置は 3×3 から一度に選ぶ、取り消し線、文字(テキストボックス)の塗り・枠線、文字の自動縮小。
// 書式の置き場は Google スライドと同じ: 見た目は上の帯、上の帯に無いものだけを右の欄(書式オプション)、形の変更と削除は右クリック。
// 塗りの無い形も内側で選べる(Google スライドと同じ)。いずれもユーザー指示(2026-12-11・12)。
export default async function diagramTextSuite({ context }) {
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

    const pure = await page.evaluate(() => {
      const D = window.DocumentDiagram;
      const svg = (code) => D.renderSvg(code, { id: "t" }).svg;
      const textY = (valign) => {
        const out = svg('box("a", "A", x=0, y=0, w=100, h=100' + (valign ? ', valign="' + valign + '"' : "") + ")");
        return Number(/<tspan x="[\d.]+" y="([\d.]+)"/.exec(out)?.[1]);
      };
      const strike = 'box("a", "A", x=0, y=0, w=100, h=40, strike=True)';
      return {
        strikeDraws: svg(strike).includes('text-decoration="line-through"'),
        strikeCode: D.serialize(D.parse(strike).model),
        ys: [textY("top"), textY(""), textY("bottom")],
        textFrame: /<rect x="0" y="0" width="100" height="40" fill="none" stroke="#[0-9a-f]{6}"/i.test(svg('text("t", "T", x=0, y=0, w=100, h=40, stroke="blue")')),
        textNoFrame: !svg('text("t", "T", x=0, y=0, w=100, h=40)').includes("<rect"),
        shrinks: ["rect", "ellipse", "callout", "person", "image", "frame", "pen"].map((shape) => D.shrinksText(shape)),
      };
    });
    evidence.pure = pure;
    result.diagramTextStrikeDraws = pure.strikeDraws && pure.strikeCode.includes("strike=True");
    result.diagramTextValignMovesText = pure.ys[0] < pure.ys[1] && pure.ys[1] < pure.ys[2];
    result.diagramTextBoxFrameOnlyWhenSet = pure.textFrame && pure.textNoFrame;
    result.diagramTextShrinkOnlyInsideShapes = pure.shrinks.join(",") === "true,true,true,false,false,false,false";

    // 編集画面。塗りの無い四角・文字と、ふつうの四角。
    await openDiagramWith(page, 'box("r", "R", x=0, y=0, w=160, h=80, fill="none")\ntext("t", "T", x=0, y=140, w=160, h=80)\nbox("b", "B", x=260, y=0, w=160, h=80)\nbox("p", "P", x=260, y=140, w=60, h=80, shape="person")');

    // 塗りの無い四角・文字も、内側の何も無い所を押して選べる。
    const pickInside = async (x, y) => {
      await clickAt(page, 600, 300);
      await clickAt(page, x, y);
      return page.evaluate(() => document.querySelectorAll(".dge .dge-handle").length > 0);
    };
    const inside = [await pickInside(20, 70), await pickInside(150, 210)];
    evidence.inside = inside;
    result.diagramTextNoFillInsideSelects = inside.every(Boolean);

    // 3×3 の「文字の配置」で右下を押すと、横と縦を一度に決める。
    await clickAt(page, 340, 40);
    await page.locator('.dge [aria-label^="文字の配置"]').first().evaluate((b) => b.click());
    const cells = await page.locator(".dge-align-menu .dge-align-cell").count();
    await page.locator('.dge-align-menu [aria-label="右下"]').click();
    const aligned = await diagramCode(page);
    evidence.aligned = { cells, aligned };
    result.diagramTextAlignGridSetsBoth = cells === 9 && /box\("b"[^\n]*align="right", valign="bottom"/.test(aligned);

    // 上の帯の取り消し線。
    await clickAt(page, 340, 40);
    await page.locator('.dge [aria-label="取り消し線"]').first().evaluate((b) => b.click());
    result.diagramTextStrikeButtonWritesCode = /box\("b"[^\n]*strike=True/.test(await diagramCode(page));

    // 右の欄(書式オプション)には、上の帯と同じものを置かない。形の一覧も「消す」も無い。文字の自動縮小はチェック1つで、
    // 文字を縮められない形(人)では出さない。
    await clickAt(page, 340, 40);
    await page.locator(".dge .dge-format-toggle").click();
    const pane = await page.evaluate(() => {
      const pane = document.querySelector(".dge .dge-pane");
      return {
        text: pane.textContent,
        colorButtons: pane.querySelectorAll(".color-tool").length,
        shapeButtons: pane.querySelectorAll(".dge-icon-button").length,
        shrink: Boolean(pane.querySelector(".dge-checkbox input:checked")),
      };
    });
    await page.locator(".dge .dge-checkbox input").click();
    const unshrunk = await diagramCode(page);
    await clickAt(page, 290, 180);
    const personPane = await page.evaluate(() => document.querySelectorAll(".dge .dge-pane .dge-checkbox").length);
    evidence.pane = { ...pane, personPane };
    result.diagramTextPaneHasNoDuplicates = pane.colorButtons === 0 && pane.shapeButtons === 0 && !pane.text.includes("消す") && !pane.text.includes("線の太さ");
    result.diagramTextAutoShrinkCheckbox = pane.shrink && pane.text.includes("文字の自動縮小") && /box\("b"[^\n]*overflow=True/.test(unshrunk) && personPane === 0;

    // 右クリックの「図形を変更」で形を変え、「削除」で消す。
    const at = await screenPoint(page, 340, 40);
    await page.mouse.click(at.x, at.y, { button: "right" });
    await page.locator('.dge [data-key="change-shape"]').click();
    await page.locator('.dge-shape-menu [aria-label^="楕円"]').click();
    const changed = await diagramCode(page);
    await page.mouse.click(at.x, at.y, { button: "right" });
    const deleteItem = await page.locator('.dge [data-key="delete"]').count();
    await page.locator('.dge [data-key="delete"]').click();
    const deleted = await diagramCode(page);
    evidence.menu = { changed, deleted };
    result.diagramTextChangeShapeInContextMenu = /box\("b"[^\n]*shape="ellipse"/.test(changed);
    result.diagramTextDeleteInContextMenu = deleteItem === 1 && !deleted.includes('box("b"');

    result.diagramTextNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.diagramTextCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.diagramTextEvidence = JSON.stringify(evidence).slice(0, 4000);
    await page.close();
  }
  return result;
}
