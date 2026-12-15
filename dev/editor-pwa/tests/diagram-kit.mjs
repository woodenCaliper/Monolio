// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { insertBlock } from "./lib.mjs";

// 作図のスイートで使う手順。

// 作図のブロックを足して編集画面を開き、コードを code に置き換える。
export async function openDiagramWith(page, code) {
  await insertBlock(page, "作図");
  await page.waitForSelector("#blocks .block.type-diagram .doc-diagram-canvas svg", { timeout: 5000 });
  await page.locator("#blocks .block.type-diagram .doc-diagram-canvas").last().dblclick();
  await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
  await setDiagramCode(page, code);
}

const codeButton = (page) => page.locator(".dge .dge-button", { hasText: "コード" });

export async function setDiagramCode(page, code) {
  await codeButton(page).click();
  await page.locator(".dge .dge-code").fill(code);
  await codeButton(page).click();
  await page.waitForSelector(".dge .dge-svg [data-diagram-id]", { timeout: 5000 });
}

export function diagramCode(page) {
  return page.evaluate(() => {
    const button = [...document.querySelectorAll(".dge .dge-button")].find((b) => b.textContent.includes("コード"));
    button.click();
    const value = document.querySelector(".dge .dge-code").value;
    button.click();
    return value;
  });
}

// 作図の座標 (x, y) の、画面の上の位置。
export function screenPoint(page, x, y) {
  return page.evaluate(([px, py]) => {
    const svg = document.querySelector(".dge .dge-svg");
    const point = svg.createSVGPoint();
    point.x = px;
    point.y = py;
    const q = point.matrixTransform(svg.getScreenCTM());
    return { x: q.x, y: q.y };
  }, [x, y]);
}

export async function clickAt(page, x, y, options) {
  const p = await screenPoint(page, x, y);
  await page.mouse.click(p.x, p.y, options);
}

