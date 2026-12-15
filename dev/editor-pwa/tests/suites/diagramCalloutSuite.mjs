// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { PORT, seedStarterBlocks } from "../lib.mjs";
import { clickAt, diagramCode, openDiagramWith } from "../diagram-kit.mjs";

// ---- 作図の引き出し線 ----
// ユーザー指示(2026-12-11)「矢印と文字がいつも1組になる。文字の下か横に水平な線があり、その線が矢印につながる形をプリセットでほしい」
// 「引き出し線の文字を四角で囲みたいこともある」。
export default async function diagramCalloutSuite({ context }) {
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

    // 描く関数: コードの往復、横の線は文字の枠の縁まで、囲む枠は線と同じ色、囲んでも文字の位置は同じ、線は引き出し線の目印で描く。
    const pure = await page.evaluate(() => {
      const D = window.DocumentDiagram;
      const code = 'box("pic", x=0, y=0, w=200, h=100)\nbox("c", "説明", x=300, y=150, w=100, h=30, shape="callout", leader="side", boxed=True, end="dot", stroke="red", to=(150, 50))';
      const parsed = D.parse(code);
      const svg = D.renderSvg(code, { id: "t" }).svg;
      const open = D.renderSvg(code.replace(", boxed=True", ""), { id: "t" }).svg;
      const callout = (text) => text.slice(text.indexOf('data-diagram-id="c"'));
      const anchorOf = (text) => /<text text-anchor="(\w+)"/.exec(callout(text))?.[1];
      const leader = /<g data-callout-leader[^>]*><path d="([^"]+)"/.exec(svg)?.[1] || "";
      const red = D.PALETTE.red.stroke;
      return {
        problems: parsed.problems.length,
        code: D.serialize(parsed.model),
        // 矢印の先 (150, 50) → 角 (300 - 40, 165) → 文字の枠の縁 (300, 165)。
        leader,
        frame: new RegExp('<rect x="300" y="150" width="100" height="30" fill="none" stroke="' + red + '"', "i").test(callout(svg)),
        noFrameWhenOpen: !/<rect x="300" y="150"/.test(callout(open)),
        anchors: [anchorOf(svg), anchorOf(open)],
        leaderNotLine: svg.includes("data-callout-leader") && !svg.includes('data-diagram-line="c"'),
      };
    });
    evidence.pure = pure;
    result.calloutCodeRoundTrips = pure.problems === 0 && pure.code.includes('box("c", "説明", x=300, y=150, w=100, h=30, shape="callout", leader="side", boxed=True, to=(150, 50), end="dot", stroke=');
    result.calloutSideLineReachesTextEdge = /L300 165$/.test(pure.leader.trim());
    result.calloutBoxedFrameUsesLineColor = pure.frame && pure.noFrameWhenOpen;
    result.calloutTextStaysWhenBoxed = pure.anchors[0] === "start" && pure.anchors[1] === "start";
    result.calloutDrawnAsLeaderNotLine = pure.leaderNotLine;

    // 編集画面: 囲んだ文字の内側の、文字の無い所を押しても選べる。引き出し線には回転の取っ手を出さない(回らない)。
    await openDiagramWith(page, 'box("a", "A", x=0, y=0, w=120, h=60)\nbox("c", "説明", x=300, y=150, w=200, h=80, shape="callout", leader="side", boxed=True, align="left", valign="top", to=(60, 30))');
    await clickAt(page, 480, 220);
    const picked = await page.evaluate(() => ({
      handles: document.querySelectorAll(".dge .dge-handle").length,
      rotate: document.querySelectorAll('.dge [data-handle="rotate"]').length,
      boxedToggle: Boolean(document.querySelector('.dge .dge-context [aria-label="文字を四角で囲む"].is-on, .dge .dge-overflow [aria-label="文字を四角で囲む"].is-on')),
    }));
    // 矢印の先(60, 30)を避けて、四角を選ぶ。
    await clickAt(page, 20, 50);
    const shapeRotate = await page.evaluate(() => document.querySelectorAll('.dge [data-handle="rotate"]').length);
    evidence.picked = { ...picked, shapeRotate };
    result.calloutInsideSelects = picked.handles > 0 && picked.boxedToggle;
    result.calloutHasNoRotateHandle = picked.rotate === 0 && shapeRotate === 1;

    // 上の帯の「文字を四角で囲む」を外すと、コードから boxed が消える。
    await clickAt(page, 480, 220);
    await page.evaluate(() => document.querySelector('.dge [aria-label="文字を四角で囲む"]').click());
    const unboxed = await diagramCode(page);
    evidence.unboxed = unboxed;
    result.calloutBoxedToggleWritesCode = /box\("c"[^\n]*shape="callout"/.test(unboxed) && !unboxed.includes("boxed=");

    result.calloutNoPageErrors = pageErrors.length === 0;
  } catch (error) {
    evidence.crash = String(error?.stack || error).slice(0, 500);
    result.calloutCrashed = false;
  } finally {
    evidence.pageErrors = pageErrors.slice(0, 5);
    result.calloutEvidence = JSON.stringify(evidence).slice(0, 4000);
    await page.close();
  }
  return result;
}
