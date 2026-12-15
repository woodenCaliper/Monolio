// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PORT, manifestOfHtml, editManifestInHtml } from "../lib.mjs";

// ---- AI 向けの案内(いちばん上の docs/format/index.md。保存ファイルの注釈のリンク先)の例が、そのまま動くこと ----
// ユーザー「AI 向けのドキュメントを用意してほしい。MONOLIO の操作方法のようなもの」→「リンクのようなものを一つ書いておいて、それを読んでもらう形」。
// 保存の形が変わって手引きが古くなったら、ここが赤になる(手引きも直すこと)。
export default async function aiGuideSuite({ context }) {
  const result = {};
  // 改行は LF にそろえて読む(Windows の作業フォルダでは CRLF で取り出され、下の ```json\n などの読み取りが外れていた)。
  const guide = (await readFile(fileURLToPath(new URL("../../../../docs/format/index.md", import.meta.url)), "utf8")).replace(/\r\n/g, "\n");
  // GitHub Pages が配るのは公開用リポジトリのいちばん上の docs/ だけ。v347 のフォルダ分けで案内が dev/docs/ へ移り、
  // 保存したファイルすべての注釈のリンク(…/Monolio/format/)が 404 になっていた。リンクを持つ所が指す先が docs/ にあるかを見る。
  const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
  const pagesLinks = [];
  for (const source of ["dev/editor-pwa/document-format.js", "README.md", "README.en.md", "docs/index.md"]) {
    const text = await readFile(join(repoRoot, source), "utf8");
    for (const match of text.matchAll(/https:\/\/woodencaliper\.github\.io\/Monolio\/([\w./-]*)/g)) pagesLinks.push({ source, path: match[1] });
  }
  const pagesFileOf = (path) => {
    const candidates = path === "" || path.endsWith("/") ? [path + "index.md", path + "index.html"]
      : path.endsWith(".html") ? [path, path.replace(/\.html$/, ".md")] : [path, path + ".md", path + "/index.md"];
    return candidates.find((candidate) => existsSync(join(repoRoot, "docs", candidate))) || "";
  };
  const missingPages = pagesLinks.filter((link) => !pagesFileOf(link.path));
  result.pagesLinksPointIntoDocs = pagesLinks.some((link) => link.path === "format/") && missingPages.length === 0;
  result.pagesLinksMissing = missingPages.map((link) => link.source + ": " + link.path).join(" | ");
  const work = await mkdtemp(join(tmpdir(), "monolio-guide-"));
  const file = join(work, "文書.html").replace(/\\/g, "/");
  const fresh = await context.newPage();
  const errors = [];
  fresh.on("pageerror", (error) => errors.push(error.message));
  fresh.on("dialog", (dialog) => dialog.accept());
  await fresh.setViewportSize({ width: 1440, height: 900 });
  try {
    await fresh.goto("http://127.0.0.1:" + PORT + "/");
    await fresh.waitForSelector("#blocks .block-content");
    await writeFile(file, await fresh.evaluate(() => window.SingleHtmlFormat.buildPortableHtml({ pages: [{ id: "G", title: "手引きの確かめ", blocks: [
      { id: "p1", type: "paragraph", text: "The test was run at 25℃, measuring each case three times." },
      { id: "t1", type: "table", tableHeader: true, rows: [[{ text: "条件" }, { text: "電圧" }, { text: "合計" }], [{ text: "A" }, { text: "12" }, { text: "=B2*2" }]] },
      { id: "p2", type: "paragraph", text: "Results are written down by hand." },
    ] }], fonts: [], attachments: [] })), "utf8");

    const snippet = guide.match(/```js\n([\s\S]*?)```/)?.[1] || "";
    const runnable = snippet.replace('const file = "document.html";', "const file = " + JSON.stringify(file) + ";");
    await writeFile(join(work, "snippet.mjs"), runnable, "utf8");
    let snippetError = "";
    try {
      execFileSync(process.execPath, [join(work, "snippet.mjs")], { cwd: work, stdio: "pipe" });
    } catch (error) {
      snippetError = String(error.stderr || error.message).slice(0, 300);
    }
    const afterSnippet = { doc: manifestOfHtml(await readFile(file, "utf8")) };
    result.aiGuideSnippetAddsSuggestion = runnable !== snippet && !snippetError && afterSnippet.doc.suggestions?.length === 1
      && afterSnippet.doc.suggestions[0].changes[0].op === "setCell";
    result.aiGuideSnippetEvidence = snippetError || JSON.stringify(afterSnippet.doc.suggestions?.[0]?.title ?? null);

    const fragment = guide.match(/```json\n("suggestions": \[[\s\S]*?\])\n```/)?.[1] || "";
    const example = JSON.parse("{" + fragment + "}").suggestions;
    const html = await readFile(file, "utf8");
    await writeFile(file, editManifestInHtml(html, (doc) => { doc.suggestions = [...(doc.suggestions || []), ...example]; }), "utf8");

    const text = await readFile(file, "utf8");
    await fresh.evaluate((value) => {
      window.showOpenFilePicker = async () => [{ kind: "file", name: "文書.html", getFile: async () => new File([value], "文書.html", { type: "text/html" }) }];
    }, text);
    await fresh.locator("#menu-file-button").click();
    await fresh.locator("#menu-open-document").click();
    await fresh.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "手引きの確かめ", null, { timeout: 5000 }).catch(() => {});
    await fresh.waitForTimeout(400);
    const view = await fresh.evaluate(() => ({
      sections: [...document.querySelectorAll("#suggest-pane .sg-title")].map((node) => node.textContent),
      toggle: document.querySelector("#suggest-toggle")?.textContent,
      ghost: [...document.querySelectorAll(".block.sg-block-ins .block-content")].map((node) => node.textContent),
      deleted: Boolean(document.querySelector('.block[data-id="p2"].sg-block-del')),
      p1Diff: document.querySelectorAll('.block[data-id="p1"] .sg-ins').length,
      stale: [...document.querySelectorAll("#suggest-pane .sg-count")].some((node) => /古い|合わない/.test(node.textContent)),
    }));
    result.aiGuideExampleOpensAsSuggestions = example.length === 1 && example[0].changes.length === 4
      && view.sections.join(",") === "Show voltages with one decimal place,Align the test conditions with the standard" && view.toggle === "提案 6"
      && view.ghost.join(",") === "Warm up the unit before measuring." && view.deleted && view.p1Diff === 2 && !view.stale;
    result.aiGuideEvidence = view;
    const head = text.slice(0, text.indexOf("-->") + 3);
    result.aiGuideLinkInFile = head.includes("Format and editing guide: https://woodencaliper.github.io/Monolio/format/")
      && head.includes("Monolio reads the JSON") && head.includes('"derived" at its end') && !head.includes("To propose edits");
    result.aiGuideHeadEvidence = head.length + " chars";

    const docExample = JSON.parse(guide.match(/```json\n(\{\n  "format": "SingleHtmlTechnicalDocument"[\s\S]*?\})\n```/)?.[1] || "{}");
    const examplePath = join(work, "例.html");
    await writeFile(examplePath, editManifestInHtml(text, () => docExample), "utf8");
    const exampleText = await readFile(examplePath, "utf8");
    await fresh.evaluate((value) => {
      window.showOpenFilePicker = async () => [{ kind: "file", name: "例.html", getFile: async () => new File([value], "例.html", { type: "text/html" }) }];
    }, exampleText);
    await fresh.locator("#menu-file-button").click();
    await fresh.locator("#menu-open-document").click();
    await fresh.waitForFunction(() => document.querySelector("#doc-title")?.textContent === "Test report", null, { timeout: 5000 }).catch(() => {});
    await fresh.waitForTimeout(400);
    const exampleView = await fresh.evaluate(() => {
      const row = (id) => document.querySelector('.block[data-id="' + id + '"]');
      return {
        bold: row("p1")?.querySelector("b")?.textContent || "",
        ref: row("p1")?.querySelector(".figure-ref")?.textContent || "",
        nested: getComputedStyle(row("l2") || document.body).getPropertyValue("--indent").trim(),
        code: row("l2")?.querySelector(".inline-code")?.textContent || "",
        power: row("t1")?.querySelector('[data-row="1"][data-cell="2"]')?.textContent || "",
      };
    });
    result.aiGuideDocumentExampleOpens = docExample.formatVersion === "2.8" && exampleView.bold === "25℃" && exampleView.ref === "表1"
      && exampleView.nested === "1" && exampleView.code === "v2.1" && exampleView.power === "6";
    result.aiGuideDocumentExampleEvidence = exampleView;
    result.aiGuideNoPageErrors = errors.length === 0;
    result.aiGuideErrors = errors.slice(0, 3).join(" | ");
    return result;
  } finally {
    await fresh.close();
  }
}
