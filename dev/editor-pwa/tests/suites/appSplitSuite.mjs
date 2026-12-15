// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { PORT } from "../lib.mjs";

// ---- app.js を役割ごとのファイルに分ける(Issue #207) ----
//     (どれかが抜けると、その場所だけでアプリが起動しない・オフラインで開けない)
const FILES = ["tex-math.js", "table-formula.js", "chart.js", "foreign-paste.js", "suggest-diff.js", "code-highlight.js", "markdown.js", "table-model.js", "diagram.js", "diagram-editor.js", "diagram-drawio.js"];

function functionNames(source) {
  const names = new Set([...source.matchAll(/^ {2}(?:async )?function\*? ?([A-Za-z0-9_$]+)\(/gm)].map((m) => m[1]));
  const create = source.indexOf("\n  function create(");
  if (create >= 0) [...source.slice(create).matchAll(/^ {4}(?:async )?function\*? ?([A-Za-z0-9_$]+)\(/gm)].forEach((m) => names.add(m[1]));
  return names;
}

function functionBody(source, name) {
  const match = new RegExp("^( *)function " + name + "\\(", "m").exec(source);
  if (!match) return "";
  const end = source.indexOf("\n" + match[1] + "}", match.index);
  return source.slice(match.index, end < 0 ? undefined : end);
}

export default async function appSplitSuite({ context }) {
  const fresh = await context.newPage();
  const result = {};
  const evidence = {};
  try {
    await fresh.goto("http://127.0.0.1:" + PORT + "/");
    await fresh.waitForSelector("#blocks .block-content");
    const text = (path) => readFile(resolve(path), "utf8");
    const [appJs, formatJs, indexHtml, worker, tabsHtml, ...moduleSources] = await Promise.all([
      text("editor-pwa/app.js"), text("editor-pwa/document-format.js"), text("editor-pwa/index.html"),
      text("editor-pwa/service-worker.js"), text("editor-pwa/tabs.html"),
      ...FILES.map((file) => text("editor-pwa/" + file)),
    ]);

    // 1) 配る場所の全部に入っている。読み込みの順: tex-math.js → document-format.js(読んだその場で window.TexMath を使う)、
    //    table-formula.js → chart.js(表の計算を使う)→ app.js。foreign-paste.js・suggest-diff.js・markdown.js は document-format.js の後、app.js の前。
    //    code-highlight.js は document-format.js より前(document-format.js が読み込んだその場で create を呼ぶ)。
    const staged = await (await import(pathToFileURL(resolve("src-tauri/stage-frontend.mjs")).href)).stagedAssets();
    const scripts = [...indexHtml.matchAll(/<script src="\.\/([^"]+)"><\/script>/g)].map((m) => m[1]);
    const at = (file) => scripts.indexOf(file);
    evidence.scripts = scripts;
    evidence.missing = FILES.flatMap((file) => [
      worker.includes('"./' + file + '"') ? null : "service-worker.js:" + file,
      staged.includes(file) ? null : "stage-frontend.mjs:" + file,
      at(file) >= 0 ? null : "index.html:" + file,
    ]).filter(Boolean);
    result.splitFilesAreShipped = evidence.missing.length === 0
      && at("tex-math.js") < at("document-format.js")
      && at("document-format.js") < at("table-formula.js") && at("table-formula.js") < at("chart.js") && at("chart.js") < at("app.js")
      && at("document-format.js") < at("foreign-paste.js") && at("foreign-paste.js") < at("app.js")
      && at("document-format.js") < at("suggest-diff.js") && at("suggest-diff.js") < at("app.js")
      && at("code-highlight.js") < at("document-format.js")
      && at("document-format.js") < at("markdown.js") && at("markdown.js") < at("app.js")
      && at("document-format.js") < at("table-model.js") && at("table-model.js") < at("table-formula.js");

    // 画面が読むファイル(スクリプトとスタイル)は全部、オフラインの控え(SW)とデスクトップ版の同梱に入る。デスクトップ版は同梱の一覧を画面から読み取る
    // (手で並べた一覧に comments.js・suggest-mode.js を書き忘れ、exe が起動の途中で止まった。2026-12-12。Issue #384)。
    const loaded = [...new Set([...(indexHtml + tabsHtml).matchAll(/<(?:script[^>]*\ssrc|link rel="stylesheet" href)="\.\/([^"]+)"/g)].map((m) => m[1]))];
    const workerAssets = [...worker.matchAll(/^\s*"\.\/([^"]+)",/gm)].map((m) => m[1]);
    evidence.loadedNotShipped = loaded.flatMap((file) => [
      workerAssets.includes(file) ? null : "service-worker.js:" + file,
      staged.includes(file) ? null : "stage-frontend.mjs:" + file,
    ]).filter(Boolean);
    // SW はブラウザ版のオフライン、stage はデスクトップ版の中身。片方だけに足すと、もう片方だけで動かない。service-worker.js はデスクトップ版が版の表示に読むので stage にだけある。
    evidence.workerOnly = workerAssets.filter((file) => !staged.includes(file));
    // 標準の書体(fonts/。約 60MB)は SW の先読みに入れない(製品はデスクトップ版で、ブラウザ版は作るための途中のもの。テストのたびに 60MB を先読みさせない)。
    evidence.stageOnly = staged.filter((file) => !workerAssets.includes(file) && file !== "service-worker.js" && !file.startsWith("fonts/"));
    result.loadedFilesAreShipped = loaded.length > 20 && workerAssets.length > 20
      && evidence.loadedNotShipped.length === 0 && evidence.workerOnly.length === 0 && evidence.stageOnly.length === 0;

    const WRAPPERS = { buildChart: "chartTools.buildChart(", chartSourceTable: "window.DocumentChart.chartSourceTable(", chartSampleText: "chartTools.chartSampleText(" };
    const appNames = functionNames(appJs);
    const formatNames = functionNames(formatJs);
    evidence.duplicated = moduleSources.flatMap((source, index) => [...functionNames(source)]
      .filter((name) => appNames.has(name) || formatNames.has(name))
      .filter((name) => !(WRAPPERS[name] && functionBody(appJs, name).includes(WRAPPERS[name]) && functionBody(appJs, name).split("\n").length <= 3))
      .map((name) => FILES[index] + ":" + name));
    result.splitHasNoCopies = evidence.duplicated.length === 0
      && !/function (evaluateTableFormula|renderChartSvg|buildChartUnguarded|withTableCalcPass)\(/.test(appJs)
      && !/function (texToMathML|tokenizeTex)\(/.test(formatJs + appJs)
      && !/function (blocksFromPastedHtml|blocksFromNotionClipboard|pastedInlineWalker|pastedCodeLanguage)\(/.test(appJs)
      && !/function (suggestHunks|applySuggestHunks|applyHunksToInlineHtml)\(/.test(appJs)
      && !/function (codeTokens|highlightedCodeHtml|scanCode|scanMarkup|cLikeRules|codeLanguageId)\(/.test(formatJs + appJs)
      && !/function (documentToMarkdown|markdownToPages|markdownInlineHtml|mdBlocksHtml|mdEmitNode)\(/.test(formatJs + appJs)
      && !/function (tableRows|normalizeTableCell|tableMirrorIsExact|normalizeTableDatabase|emptyTableCell)\(/.test(appJs);

    const standalone = await fresh.evaluate(() => {
      const tableRows = (block) => block.rows.map((row) => row.map((cell) => ({ colSpan: 1, rowSpan: 1, ...cell })));
      const tableFormula = window.TableFormula.create({ tableRows });
      const table = { id: "t1", type: "table", rows: [[{ text: "a" }, { text: "2" }], [{ text: "b" }, { text: "=B1*3" }], [{ text: "合計" }, { text: "=SUM(B1:B2)" }]] };
      const chartBlock = { id: "c1", type: "chart", text: 'bar(A1:A2, B1:B2)\ntitle("見本")' };
      const charts = window.DocumentChart.create({ tableFormula });
      const chart = charts.buildChart(chartBlock, [table, chartBlock]);
      const svg = window.DocumentChart.renderChartSvg(chart);
      const before = "温度は25℃です";
      const after = "温度は23±2℃です";
      const hunks = window.SuggestDiff.suggestHunks(before, after);
      const diff = window.SuggestDiff.create({
        sanitizeInlineHtml: (html) => window.SingleHtmlFormat.sanitizeInlineHtml(html), MARK_SELECTOR: ".figure-ref, .date-mention",
      });
      // 英字は語の途中で割らない(1語まるごとの固まりになる)ので、仮名で「太字の中に入る」ことを見る。
      const inlineHunks = window.SuggestDiff.suggestHunks("あいう", "あかいう");
      const code = window.CodeHighlight.create({ escapeHtml: (v) => window.SingleHtmlFormat.escapeHtml(v) });
      const sourceCode = 'const a = "<b>"; // 注\nreturn a + 1;';
      const mdPages = window.DocumentMarkdown.markdownToPages("# 一章\n\n本文の **太字**\n\n# 二章\n\n- 項目", "");
      const mdDoc = { pages: [{ id: "P1", title: "見本", blocks: [{ id: "b1", type: "paragraph", text: "本文" }] }] };
      const forgotten = [];
      const model = window.TableModel.create({ forgetTableCalc: (block) => forgotten.push(block.id) });
      const broken = { id: "m1", type: "table", rows: [[{ text: "x", colSpan: 2 }], [{ text: "1" }, { text: "2" }]] };
      const fixedRows = model.tableRows(broken);
      const forgottenAfterFix = forgotten.length;
      model.tableRows(broken);
      const modelCalc = window.TableFormula.create({ tableRows: model.tableRows });
      const modelTable = { id: "m2", type: "table", rows: [[{ text: "2" }, { text: "=A1*5" }]] };
      return {
        hunks,
        diffApplied: window.SuggestDiff.applySuggestHunks(before, hunks, () => true),
        diffSkipped: window.SuggestDiff.applySuggestHunks(before, hunks, () => false),
        diffHtml: diff.applyHunksToInlineHtml("<b>あい</b>う", "あいう", inlineHunks, "あかいう"),
        codeTokens: code.codeTokens(sourceCode, "javascript").length,
        codeSame: JSON.stringify(code.codeTokens(sourceCode, "javascript")) === JSON.stringify(window.SingleHtmlFormat.codeTokens(sourceCode, "javascript"))
          && code.highlightedCodeHtml(sourceCode, "javascript") === window.SingleHtmlFormat.highlightedCodeHtml(sourceCode, "javascript"),
        codeEscaped: code.highlightedCodeHtml(sourceCode, "javascript").includes("&lt;b&gt;"),
        codeLanguages: code.CODE_LANGUAGES.length,
        mdTitles: mdPages.map((p) => p.title),
        mdHtml: mdPages[0]?.html || "",
        mdOut: window.DocumentMarkdown.documentToMarkdown(mdDoc).markdown,
        sum: tableFormula.tableCellResult(table, 2, 1),
        modelShape: fixedRows.map((row) => row.length).join(","),
        modelMirror: Boolean(fixedRows[0][1]?.covered) && fixedRows[0][1].text === "x",
        modelForgot: forgottenAfterFix === 1 && forgotten.length === 1,
        modelCalc: modelCalc.tableCellResult(modelTable, 0, 1),
        modelEmpty: model.emptyTable(2, 3).map((row) => row.length).join(","),
        cycle: tableFormula.tableCellResult({ rows: [[{ text: "=A1" }]] }, 0, 0),
        series: chart.series.length,
        errors: chart.errors,
        bars: (svg.match(/class="chart-bar"/g) || []).length,
        title: svg.includes("見本"),
        math: window.TexMath.texToMathML("\\frac{a}{b}", true),
        sameMath: window.TexMath.texToMathML === window.SingleHtmlFormat.texToMathML,
      };
    });
    evidence.standalone = standalone;
    result.splitFilesWorkWithoutApp = standalone.sum === "8" && standalone.cycle === "#CYCLE"
      && standalone.series === 1 && standalone.errors.length === 0 && standalone.bars === 2 && standalone.title
      && /^<math[^>]*display="block"/.test(standalone.math || "") && standalone.math.includes("<mfrac>") && standalone.sameMath;
    result.suggestDiffWorksWithoutApp = standalone.hunks.length === 1 && standalone.hunks[0].start === 3
      && standalone.diffApplied === "温度は23±2℃です" && standalone.diffSkipped === "温度は25℃です"
      && standalone.diffHtml === "<b>あかい</b>う";
    result.codeHighlightWorksWithoutApp = standalone.codeTokens > 0 && standalone.codeSame && standalone.codeEscaped && standalone.codeLanguages > 5;
    result.tableModelWorksWithoutApp = standalone.modelShape === "2,2" && standalone.modelMirror && standalone.modelForgot
      && standalone.modelCalc === "10" && standalone.modelEmpty === "3,3";
    result.markdownWorksWithoutApp = JSON.stringify(standalone.mdTitles) === JSON.stringify(["一章", "二章"]) && /<(strong|b)>太字<\/(strong|b)>/.test(standalone.mdHtml)
      && /^# 見本$/m.test(standalone.mdOut || "") && /本文/.test(standalone.mdOut || "");

    result.appSplitEvidence = JSON.stringify(evidence);
    return result;
  } finally {
    await fresh.close();
  }
}
