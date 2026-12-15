// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { resolve } from "node:path";
import { PORT } from "../lib.mjs";

// ---- 左右の欄の幅(DESIGN_PRINCIPLES P29) ----
// 目次は pageTreeWidthSuite、作図の設定の欄は diagramImageEditSuite が見る。ここは右の欄(4つで1つの幅)とグラフの設定の欄。
export default async function paneResizeSuite({ context }) {
  const page = await context.newPage();
  const result = {};
  const evidence = {};
  result.paneResizeEvidence = evidence;
  const width = (selector) => page.evaluate((sel) => Math.round(document.querySelector(sel).getBoundingClientRect().width), selector);
  const drag = async (selector, dx) => {
    const box = await page.locator(selector).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + Math.min(box.height / 2, 200);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y, { steps: 3 });
    await page.mouse.move(x + dx, y, { steps: 3 });
    await page.mouse.up();
  };
  const click = (selector) => page.evaluate((sel) => document.querySelector(sel).click(), selector);
  const openGuide = async () => {
    await click("#menu-guide");
    await page.waitForSelector(".guide-pane:not([hidden])");
  };
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.waitForSelector("#blocks .block-content");
    await page.evaluate(() => ["monolio-side-pane-width", "monolio-chart-pane-width"].forEach((key) => localStorage.removeItem(key)));

    // 右の欄: 境目を左へ引くと広がり、本文の右の余白も同じだけ広がる。
    await openGuide();
    const before = await width(".guide-pane");
    await drag(".side-pane-resizer", -100);
    const after = await width(".guide-pane");
    const padding = await page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.querySelector(".doc")).paddingRight)));
    evidence.side = { before, after, padding };
    result.sidePaneWidthFollowsDrag = before === 320 && after === 420 && padding === 22 + 420;
    await click("#menu-check-document");
    await page.waitForSelector(".check-pane:not([hidden])");
    evidence.checkWidth = await width(".check-pane");
    result.sidePanesShareOneWidth = evidence.checkWidth === 420;

    await page.reload();
    await page.waitForSelector("#blocks .block-content");
    await openGuide();
    evidence.afterReload = await width(".guide-pane");
    result.sidePaneWidthIsRemembered = evidence.afterReload === 420;

    await page.locator(".side-pane-resizer").focus();
    await page.keyboard.press("ArrowLeft");
    evidence.afterKey = await width(".guide-pane");
    await page.locator(".side-pane-resizer").dblclick();
    evidence.afterDoubleClick = await width(".guide-pane");
    evidence.storedAfterReset = await page.evaluate(() => localStorage.getItem("monolio-side-pane-width"));
    result.sidePaneKeysAndDoubleClick = evidence.afterKey === 436 && evidence.afterDoubleClick === 320 && evidence.storedAfterReset === null;

    // 狭い画面では欄を本文の下に出すので、境目は出さない。
    await page.setViewportSize({ width: 800, height: 800 });
    await page.waitForTimeout(200);
    result.sidePaneResizerHiddenWhenBelow = await page.evaluate(() => document.querySelector(".side-pane-resizer").hidden);
    await page.setViewportSize({ width: 1280, height: 800 });
    // 右の欄を閉じる(開いたままだと、グラフの設定の欄の上に重なる)。
    if (await page.evaluate(() => !document.querySelector(".guide-pane").hidden)) await click("#menu-guide");

    // グラフの設定の欄: 欄の左の縁に境目があり、引くと広がる。
    await page.setInputFiles("#open-input", resolve("../docs/sample/monolio-features.html"));
    await page.waitForFunction(() => document.querySelectorAll("#blocks .type-chart .doc-chart-canvas").length > 0);
    // 見本には提案があり、提案の欄が右に開く。グラフの設定の欄はその下に重なるので閉じる。
    await page.evaluate(() => document.querySelector(".suggest-pane:not([hidden]) .sg-pane-close")?.click());
    await page.evaluate(() => document.querySelector("#blocks .type-chart .doc-chart-canvas").dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await page.waitForSelector("#chart-pane:not([hidden])");
    await page.waitForSelector(".chart-pane-resizer:not([hidden])");
    const chartBefore = await width("#chart-pane");
    const edge = await page.evaluate(() => {
      const pane = document.querySelector("#chart-pane").getBoundingClientRect();
      const bar = document.querySelector(".chart-pane-resizer").getBoundingClientRect();
      return Math.round(bar.left + bar.width / 2 - pane.left);
    });
    await drag(".chart-pane-resizer", -80);
    const chartAfter = await width("#chart-pane");
    evidence.chart = { chartBefore, chartAfter, edge };
    result.chartPaneWidthFollowsDrag = chartBefore === 268 && chartAfter === 348 && Math.abs(edge) <= 1;
  } finally {
    await page.close();
  }
  return result;
}
