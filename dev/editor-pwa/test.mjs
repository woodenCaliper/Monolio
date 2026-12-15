// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { chromePath, DOWNLOADS, FALLBACK_FONT_SOURCES, FIXTURE, FONT_FIXTURE, OUT, PORT, UNUSED_FONT_FIXTURE, waitForServer } from "./tests/lib.mjs";
import { buildReport } from "./tests/report.mjs";
import coreSuite from "./tests/core.mjs";
import tableSuite from "./tests/suites/tableSuite.mjs";
import enterBackspaceSuite from "./tests/suites/enterBackspaceSuite.mjs";
import codeChartEditSuite from "./tests/suites/codeChartEditSuite.mjs";
import tableStructureSuite from "./tests/suites/tableStructureSuite.mjs";
import tableFormulaRefSuite from "./tests/suites/tableFormulaRefSuite.mjs";
import blockMoveCopySuite from "./tests/suites/blockMoveCopySuite.mjs";
import undoGroupingSuite from "./tests/suites/undoGroupingSuite.mjs";
import listMarkSuite from "./tests/suites/listMarkSuite.mjs";
import boldFormatSuite from "./tests/suites/boldFormatSuite.mjs";
import saveErrorSuite from "./tests/suites/saveErrorSuite.mjs";
import tocJumpSuite from "./tests/suites/tocJumpSuite.mjs";
import multilinePasteSuite from "./tests/suites/multilinePasteSuite.mjs";
import searchSuite from "./tests/suites/searchSuite.mjs";
import cellArrowSuite from "./tests/suites/cellArrowSuite.mjs";
import chartPaneSuite from "./tests/suites/chartPaneSuite.mjs";
import fillSuite from "./tests/suites/fillSuite.mjs";
import wholeRefSuite from "./tests/suites/wholeRefSuite.mjs";
import wholeRefAxisSuite from "./tests/suites/wholeRefAxisSuite.mjs";
import wholeRefPointSuite from "./tests/suites/wholeRefPointSuite.mjs";
import headerRefSuite from "./tests/suites/headerRefSuite.mjs";
import colWidthSuite from "./tests/suites/colWidthSuite.mjs";
import headerMergeSuite from "./tests/suites/headerMergeSuite.mjs";
import mergedLogicalSuite from "./tests/suites/mergedLogicalSuite.mjs";
import mergedMirrorSuite from "./tests/suites/mergedMirrorSuite.mjs";
import escCancelSuite from "./tests/suites/escCancelSuite.mjs";
import markdownSpaceSuite from "./tests/suites/markdownSpaceSuite.mjs";
import blockMenuSuite from "./tests/suites/blockMenuSuite.mjs";
import pagesSuite from "./tests/suites/pagesSuite.mjs";
import pageNavSuite from "./tests/suites/pageNavSuite.mjs";
import portablePagesSuite from "./tests/suites/portablePagesSuite.mjs";
import searchScopeSuite from "./tests/suites/searchScopeSuite.mjs";
import blockClipboardSuite from "./tests/suites/blockClipboardSuite.mjs";
import foreignPasteSuite from "./tests/suites/foreignPasteSuite.mjs";
import zoomViewerSuite from "./tests/suites/zoomViewerSuite.mjs";
import figureExportSuite from "./tests/suites/figureExportSuite.mjs";
import underlineSuite from "./tests/suites/underlineSuite.mjs";
import pageMentionSuite from "./tests/suites/pageMentionSuite.mjs";
import pageBacklinksSuite from "./tests/suites/pageBacklinksSuite.mjs";
import pageGraphSuite from "./tests/suites/pageGraphSuite.mjs";
import meshViewerSuite from "./tests/suites/meshViewerSuite.mjs";
import blockLinkSuite from "./tests/suites/blockLinkSuite.mjs";
import documentCheckSuite from "./tests/suites/documentCheckSuite.mjs";
import licenseSuite from "./tests/suites/licenseSuite.mjs";
import emojiDateSuite from "./tests/suites/emojiDateSuite.mjs";
import edgeScrollSuite from "./tests/suites/edgeScrollSuite.mjs";
import listShortcutSuite from "./tests/suites/listShortcutSuite.mjs";
import chartSelectSuite from "./tests/suites/chartSelectSuite.mjs";
import chartLayoutSuite from "./tests/suites/chartLayoutSuite.mjs";
import importIdSuite from "./tests/suites/importIdSuite.mjs";
import importSanitizeSuite from "./tests/suites/importSanitizeSuite.mjs";
import cspSuite from "./tests/suites/cspSuite.mjs";
import chartRangePickSuite from "./tests/suites/chartRangePickSuite.mjs";
import chartSourceSuite from "./tests/suites/chartSourceSuite.mjs";
import chartStyleSuite from "./tests/suites/chartStyleSuite.mjs";
import chartTrendSuite from "./tests/suites/chartTrendSuite.mjs";
import desktopAttachmentSuite from "./tests/suites/desktopAttachmentSuite.mjs";
import recentFilesSuite from "./tests/suites/recentFilesSuite.mjs";
import standardFontsSuite from "./tests/suites/standardFontsSuite.mjs";
import pcFontsSuite from "./tests/suites/pcFontsSuite.mjs";
import fontWeightSuite from "./tests/suites/fontWeightSuite.mjs";
import desktopLinkSuite from "./tests/suites/desktopLinkSuite.mjs";
import documentDropSuite from "./tests/suites/documentDropSuite.mjs";
import tabsSuite from "./tests/suites/tabsSuite.mjs";
import pageBreakSuite from "./tests/suites/pageBreakSuite.mjs";
import linkSuite from "./tests/suites/linkSuite.mjs";
import mermaidSuite from "./tests/suites/mermaidSuite.mjs";
import diagramSuite from "./tests/suites/diagramSuite.mjs";
import diagramGroupSuite from "./tests/suites/diagramGroupSuite.mjs";
import diagramSnapSuite from "./tests/suites/diagramSnapSuite.mjs";
import diagramColorSuite from "./tests/suites/diagramColorSuite.mjs";
import diagramDrawioSuite from "./tests/suites/diagramDrawioSuite.mjs";
import diagramImageSuite from "./tests/suites/diagramImageSuite.mjs";
import diagramImageEditSuite from "./tests/suites/diagramImageEditSuite.mjs";
import diagramCalloutSuite from "./tests/suites/diagramCalloutSuite.mjs";
import diagramTextSuite from "./tests/suites/diagramTextSuite.mjs";
import headingPathSuite from "./tests/suites/headingPathSuite.mjs";
import pageTreeWidthSuite from "./tests/suites/pageTreeWidthSuite.mjs";
import paneResizeSuite from "./tests/suites/paneResizeSuite.mjs";
import textPaintLayerSuite from "./tests/suites/textPaintLayerSuite.mjs";
import chartAxisSuite from "./tests/suites/chartAxisSuite.mjs";
import chartBarhSuite from "./tests/suites/chartBarhSuite.mjs";
import chartPieSuite from "./tests/suites/chartPieSuite.mjs";
import appNameSuite from "./tests/suites/appNameSuite.mjs";
import draftRecoverySuite from "./tests/suites/draftRecoverySuite.mjs";
import helpMenuSuite from "./tests/suites/helpMenuSuite.mjs";
import sidePaneLayoutSuite from "./tests/suites/sidePaneLayoutSuite.mjs";
import unexpectedErrorSuite from "./tests/suites/unexpectedErrorSuite.mjs";
import usageGuideSuite from "./tests/suites/usageGuideSuite.mjs";
import chartEditFlowSuite from "./tests/suites/chartEditFlowSuite.mjs";
import openInDesktopSuite from "./tests/suites/openInDesktopSuite.mjs";
import versionSuite from "./tests/suites/versionSuite.mjs";
import documentStyleSuite from "./tests/suites/documentStyleSuite.mjs";
import hoverStateSuite from "./tests/suites/hoverStateSuite.mjs";
import appSplitSuite from "./tests/suites/appSplitSuite.mjs";
import scriptNamesSuite from "./tests/suites/scriptNamesSuite.mjs";
import architectureMapSuite from "./tests/suites/architectureMapSuite.mjs";
import parallelJobsSuite from "./tests/suites/parallelJobsSuite.mjs";
import suiteRegistrySuite from "./tests/suites/suiteRegistrySuite.mjs";
import listAlignSuite from "./tests/suites/listAlignSuite.mjs";
import forwardDeleteSuite from "./tests/suites/forwardDeleteSuite.mjs";
import mathSuite from "./tests/suites/mathSuite.mjs";
import mathParitySuite from "./tests/suites/mathParitySuite.mjs";
import colorPickerSuite from "./tests/suites/colorPickerSuite.mjs";
import iconSuite from "./tests/suites/iconSuite.mjs";
import editKeysSuite from "./tests/suites/editKeysSuite.mjs";
import fontDeleteSuite from "./tests/suites/fontDeleteSuite.mjs";
import pageLockSuite from "./tests/suites/pageLockSuite.mjs";
import noticeSuite from "./tests/suites/noticeSuite.mjs";
import fontPickerSuite from "./tests/suites/fontPickerSuite.mjs";
import printSuite from "./tests/suites/printSuite.mjs";
import layoutParitySuite from "./tests/suites/layoutParitySuite.mjs";
import captionSuite from "./tests/suites/captionSuite.mjs";
import captionEditSuite from "./tests/suites/captionEditSuite.mjs";
import figureRefSuite from "./tests/suites/figureRefSuite.mjs";
import saveEscapeSuite from "./tests/suites/saveEscapeSuite.mjs";
import chartNumberEdgeSuite from "./tests/suites/chartNumberEdgeSuite.mjs";
import pageCrumbSuite from "./tests/suites/pageCrumbSuite.mjs";
import blockSelectSuite from "./tests/suites/blockSelectSuite.mjs";
import replaceInChipSuite from "./tests/suites/replaceInChipSuite.mjs";
import slashConvertSuite from "./tests/suites/slashConvertSuite.mjs";
import blockTreeEditSuite from "./tests/suites/blockTreeEditSuite.mjs";
import toggleColumnsSuite from "./tests/suites/toggleColumnsSuite.mjs";
import roundTripPropertySuite from "./tests/suites/roundTripPropertySuite.mjs";
import softLineBreakSuite from "./tests/suites/softLineBreakSuite.mjs";
import columnLimitSuite from "./tests/suites/columnLimitSuite.mjs";
import bigTableSuite from "./tests/suites/bigTableSuite.mjs";
import bigTableOpsSuite from "./tests/suites/bigTableOpsSuite.mjs";
import htmlPasteSuite from "./tests/suites/htmlPasteSuite.mjs";
import chartStaleSvgSuite from "./tests/suites/chartStaleSvgSuite.mjs";
import pageLockDeleteSuite from "./tests/suites/pageLockDeleteSuite.mjs";
import chartFollowTableSuite from "./tests/suites/chartFollowTableSuite.mjs";
import tableMergeDeleteSuite from "./tests/suites/tableMergeDeleteSuite.mjs";
import cellRangeClipboardSuite from "./tests/suites/cellRangeClipboardSuite.mjs";
import richPasteSuite from "./tests/suites/richPasteSuite.mjs";
import searchInputShortcutSuite from "./tests/suites/searchInputShortcutSuite.mjs";
import titleUndoSuite from "./tests/suites/titleUndoSuite.mjs";
import markdownLineStartSuite from "./tests/suites/markdownLineStartSuite.mjs";
import slashMenuTrailingSuite from "./tests/suites/slashMenuTrailingSuite.mjs";
import todoEnterStartSuite from "./tests/suites/todoEnterStartSuite.mjs";
import groupDragSuite from "./tests/suites/groupDragSuite.mjs";
import tableToolbarShiftSuite from "./tests/suites/tableToolbarShiftSuite.mjs";
import formatWarnSuite from "./tests/suites/formatWarnSuite.mjs";
import tableDbSuite from "./tests/suites/tableDbSuite.mjs";
import tableMoveSuite from "./tests/suites/tableMoveSuite.mjs";
import tableWideSuite from "./tests/suites/tableWideSuite.mjs";
import tableExcelSuite from "./tests/suites/tableExcelSuite.mjs";
import tableHeightSuite from "./tests/suites/tableHeightSuite.mjs";
import tableFocusSuite from "./tests/suites/tableFocusSuite.mjs";
import tableRowHeightSuite from "./tests/suites/tableRowHeightSuite.mjs";
import tableKeepCellSuite from "./tests/suites/tableKeepCellSuite.mjs";
import suggestSuite from "./tests/suites/suggestSuite.mjs";
import commentsSuite from "./tests/suites/commentsSuite.mjs";
import suggestModeSuite from "./tests/suites/suggestModeSuite.mjs";
import suggestReviewSuite from "./tests/suites/suggestReviewSuite.mjs";
import fileWatchSuite from "./tests/suites/fileWatchSuite.mjs";
import saveFlowSuite from "./tests/suites/saveFlowSuite.mjs";
import aiGuideSuite from "./tests/suites/aiGuideSuite.mjs";
import tableCutSortSuite from "./tests/suites/tableCutSortSuite.mjs";
import attachmentRecordSuite from "./tests/suites/attachmentRecordSuite.mjs";
import pageSelectImeSuite from "./tests/suites/pageSelectImeSuite.mjs";
import tableRangeEditSuite from "./tests/suites/tableRangeEditSuite.mjs";
import tableCalcEdgeSuite from "./tests/suites/tableCalcEdgeSuite.mjs";
import tableRowsIdentitySuite from "./tests/suites/tableRowsIdentitySuite.mjs";
import keyboardEditSuite from "./tests/suites/keyboardEditSuite.mjs";
import pasteFormatSuite from "./tests/suites/pasteFormatSuite.mjs";
import replaceNewlineSuite from "./tests/suites/replaceNewlineSuite.mjs";
import markdownSameTypeSuite from "./tests/suites/markdownSameTypeSuite.mjs";
import findPopoverSuite from "./tests/suites/findPopoverSuite.mjs";
import pageLinkShiftTabSuite from "./tests/suites/pageLinkShiftTabSuite.mjs";
import savedContentSuite from "./tests/suites/savedContentSuite.mjs";
import viewLayoutSuite from "./tests/suites/viewLayoutSuite.mjs";
import pageBackScrollSuite from "./tests/suites/pageBackScrollSuite.mjs";
import chartLongTitleSuite from "./tests/suites/chartLongTitleSuite.mjs";
import readingOrderSuite from "./tests/suites/readingOrderSuite.mjs";
import selectionAcrossSuite from "./tests/suites/selectionAcrossSuite.mjs";
import treeOpsSuite from "./tests/suites/treeOpsSuite.mjs";
import treeCoreSuite from "./tests/suites/treeCoreSuite.mjs";
import selectionWalkSuite from "./tests/suites/selectionWalkSuite.mjs";
import contentWidthSuite from "./tests/suites/contentWidthSuite.mjs";
import dbPageLinkSuite from "./tests/suites/dbPageLinkSuite.mjs";
import cellLinkSuite from "./tests/suites/cellLinkSuite.mjs";
import enterUndoKeysSuite from "./tests/suites/enterUndoKeysSuite.mjs";
import figureRefSlashSuite from "./tests/suites/figureRefSlashSuite.mjs";
import replaceAllCountSuite from "./tests/suites/replaceAllCountSuite.mjs";
import blockMoveDropSuite from "./tests/suites/blockMoveDropSuite.mjs";
import slashMenuCloseSuite from "./tests/suites/slashMenuCloseSuite.mjs";
import undoMemorySuite from "./tests/suites/undoMemorySuite.mjs";
import typingPerfSuite from "./tests/suites/typingPerfSuite.mjs";
import partialRenderSuite from "./tests/suites/partialRenderSuite.mjs";
import renderShareSuite from "./tests/suites/renderShareSuite.mjs";
import redrawCountSuite from "./tests/suites/redrawCountSuite.mjs";
import aiReadableSuite from "./tests/suites/aiReadableSuite.mjs";
import tocFollowSuite from "./tests/suites/tocFollowSuite.mjs";
import pageOpenSuite from "./tests/suites/pageOpenSuite.mjs";
import searchBarNarrowSuite from "./tests/suites/searchBarNarrowSuite.mjs";
import numberTextSuite from "./tests/suites/numberTextSuite.mjs";
import attachmentFilesSuite from "./tests/suites/attachmentFilesSuite.mjs";
import japaneseInputSuite from "./tests/suites/japaneseInputSuite.mjs";
import tablePerfSuite from "./tests/suites/tablePerfSuite.mjs";
import headingNumberSuite from "./tests/suites/headingNumberSuite.mjs";
import videoSuite from "./tests/suites/videoSuite.mjs";
import serviceWorkerSuite from "./tests/suites/serviceWorkerSuite.mjs";
import layerOrderSuite from "./tests/suites/layerOrderSuite.mjs";
import ruleUnifySuite from "./tests/suites/ruleUnifySuite.mjs";
import pdfSuite from "./tests/suites/pdfSuite.mjs";
import searchUndoFontSuite from "./tests/suites/searchUndoFontSuite.mjs";
import attachViewSuite from "./tests/suites/attachViewSuite.mjs";
import attachHashSuite from "./tests/suites/attachHashSuite.mjs";
import filterConditionSuite from "./tests/suites/filterConditionSuite.mjs";
import dbMoreSuite from "./tests/suites/dbMoreSuite.mjs";
import calloutColorSuite from "./tests/suites/calloutColorSuite.mjs";
import countListAudioSuite from "./tests/suites/countListAudioSuite.mjs";
import moveTrashSuite from "./tests/suites/moveTrashSuite.mjs";
import markdownSuite from "./tests/suites/markdownSuite.mjs";
import appearanceSuite from "./tests/suites/appearanceSuite.mjs";
import codeHighlightSuite from "./tests/suites/codeHighlightSuite.mjs";
import format2Suite from "./tests/suites/format2Suite.mjs";
import format2CoverageSuite from "./tests/suites/format2CoverageSuite.mjs";
import format1ImportSuite from "./tests/suites/format1ImportSuite.mjs";
import blockTreeSuite from "./tests/suites/blockTreeSuite.mjs";
import renderUnifySuite from "./tests/suites/renderUnifySuite.mjs";
import renderUnify3Suite from "./tests/suites/renderUnify3Suite.mjs";

// 絞ったランの report は ok:"filtered" になり、安定点の根拠には使えない(最後の確認は必ずフィルタ無しのフルで1回行う)。
const SUITE_ONLY = new Set(
  (process.argv.find((arg) => arg.startsWith("--only="))?.slice(7) ?? "")
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean),
);
const SHARD_OUT = process.argv.find((arg) => arg.startsWith("--shard-out="))?.slice(12) || "";
const suiteWanted = (name) => !SUITE_ONLY.size || [...SUITE_ONLY].some((token) => name.startsWith(token));
// 待ち行列(#230)は、走らせるスイートを親が1つずつ決める(手の空いた組が次を取る)ので、所要時間の目安がずれていても組の長さがそろう。やり取りに IPC は使わない(IPC のある子プロセスで、Playwright のブラウザとのパイプの読み取りが落ちたことがあった)。
const QUEUE = process.argv.includes("--queue");
const QUEUE_ASK = "@@monolio-queue-next@@";

const SUITES = [
  coreSuite,
  tableSuite,
  enterBackspaceSuite,
  codeChartEditSuite,
  tableStructureSuite,
  tableFormulaRefSuite,
  blockMoveCopySuite,
  undoGroupingSuite,
  listMarkSuite,
  boldFormatSuite,
  saveErrorSuite,
  tocJumpSuite,
  multilinePasteSuite,
  searchSuite,
  cellArrowSuite,
  chartPaneSuite,
  fillSuite,
  wholeRefSuite,
  wholeRefAxisSuite,
  wholeRefPointSuite,
  headerRefSuite,
  colWidthSuite,
  headerMergeSuite,
  mergedLogicalSuite,
  mergedMirrorSuite,
  escCancelSuite,
  markdownSpaceSuite,
  blockMenuSuite,
  pagesSuite,
  pageNavSuite,
  portablePagesSuite,
  searchScopeSuite,
  blockClipboardSuite,
  foreignPasteSuite,
  zoomViewerSuite,
  figureExportSuite,
  underlineSuite,
  pageMentionSuite,
  pageBacklinksSuite,
  pageGraphSuite,
  meshViewerSuite,
  blockLinkSuite,
  documentCheckSuite,
  licenseSuite,
  emojiDateSuite,
  edgeScrollSuite,
  listShortcutSuite,
  chartSelectSuite,
  chartLayoutSuite,
  importIdSuite,
  importSanitizeSuite,
  cspSuite,
  chartRangePickSuite,
  chartSourceSuite,
  chartStyleSuite,
  chartAxisSuite,
  chartBarhSuite,
  chartPieSuite,
  appNameSuite,
  draftRecoverySuite,
  helpMenuSuite,
  sidePaneLayoutSuite,
  unexpectedErrorSuite,
  usageGuideSuite,
  chartEditFlowSuite,
  openInDesktopSuite,
  versionSuite,
  documentStyleSuite,
  hoverStateSuite,
  appSplitSuite,
  scriptNamesSuite,
  architectureMapSuite,
  parallelJobsSuite,
  suiteRegistrySuite,
  listAlignSuite,
  forwardDeleteSuite,
  mathSuite,
  mathParitySuite,
  colorPickerSuite,
  iconSuite,
  editKeysSuite,
  fontDeleteSuite,
  pageLockSuite,
  noticeSuite,
  fontPickerSuite,
  printSuite,
  layoutParitySuite,
  captionSuite,
  captionEditSuite,
  figureRefSuite,
  saveEscapeSuite,
  chartNumberEdgeSuite,
  chartTrendSuite,
  desktopAttachmentSuite,
  recentFilesSuite,
  standardFontsSuite,
  pcFontsSuite,
  fontWeightSuite,
  desktopLinkSuite,
  documentDropSuite,
  tabsSuite,
  pageBreakSuite,
  mermaidSuite,
  diagramSuite,
  diagramGroupSuite,
  diagramSnapSuite,
  diagramColorSuite,
  diagramDrawioSuite,
  diagramImageSuite,
  diagramImageEditSuite,
  diagramCalloutSuite,
  diagramTextSuite,
  headingPathSuite,
  pageTreeWidthSuite,
  paneResizeSuite,
  textPaintLayerSuite,
  linkSuite,
  pageCrumbSuite,
  blockSelectSuite,
  replaceInChipSuite,
  slashConvertSuite,
  chartStaleSvgSuite,
  pageLockDeleteSuite,
  chartFollowTableSuite,
  tableMergeDeleteSuite,
  cellRangeClipboardSuite,
  richPasteSuite,
  searchInputShortcutSuite,
  titleUndoSuite,
  markdownLineStartSuite,
  slashMenuTrailingSuite,
  todoEnterStartSuite,
  blockTreeEditSuite,
  toggleColumnsSuite,
  roundTripPropertySuite,
  softLineBreakSuite,
  columnLimitSuite,
  bigTableSuite,
  bigTableOpsSuite,
  htmlPasteSuite,
  groupDragSuite,
  tableToolbarShiftSuite,
  enterUndoKeysSuite,
  figureRefSlashSuite,
  replaceAllCountSuite,
  tocFollowSuite,
  pageOpenSuite,
  searchBarNarrowSuite,
  numberTextSuite,
  blockMoveDropSuite,
  slashMenuCloseSuite,
  undoMemorySuite,
  attachmentFilesSuite,
  japaneseInputSuite,
  typingPerfSuite,
  tablePerfSuite,
  headingNumberSuite,
  partialRenderSuite,
  renderShareSuite,
  redrawCountSuite,
  aiReadableSuite,
  formatWarnSuite,
  tableDbSuite,
  tableMoveSuite,
  tableWideSuite,
  tableExcelSuite,
  tableHeightSuite,
  tableFocusSuite,
  tableRowHeightSuite,
  tableKeepCellSuite,
  suggestSuite,
  commentsSuite,
  suggestModeSuite,
  suggestReviewSuite,
  fileWatchSuite,
  saveFlowSuite,
  aiGuideSuite,
  tableCutSortSuite,
  attachmentRecordSuite,
  pageSelectImeSuite,
  tableRangeEditSuite,
  tableCalcEdgeSuite,
  tableRowsIdentitySuite,
  keyboardEditSuite,
  pasteFormatSuite,
  replaceNewlineSuite,
  markdownSameTypeSuite,
  findPopoverSuite,
  pageLinkShiftTabSuite,
  savedContentSuite,
  viewLayoutSuite,
  pageBackScrollSuite,
  chartLongTitleSuite,
  readingOrderSuite,
  selectionAcrossSuite,
  treeOpsSuite,
  treeCoreSuite,
  selectionWalkSuite,
  contentWidthSuite,
  dbPageLinkSuite,
  cellLinkSuite,
  videoSuite,
  ruleUnifySuite,
  serviceWorkerSuite,
  layerOrderSuite,
  pdfSuite,
  searchUndoFontSuite,
  attachViewSuite,
  attachHashSuite,
  filterConditionSuite,
  dbMoreSuite,
  calloutColorSuite,
  countListAudioSuite,
  moveTrashSuite,
  markdownSuite,
  appearanceSuite,
  codeHighlightSuite,
  format2Suite,
  format2CoverageSuite,
  format1ImportSuite,
  blockTreeSuite,
  renderUnifySuite,
  renderUnify3Suite,
];

// stdout は report の JSON だけにしておくため stderr へ。
console.error(`browser: ${chromePath ?? "playwright-core の chromium"}`);

await rm(OUT, { recursive: true, force: true });
await mkdir(DOWNLOADS, { recursive: true });
await writeFile(FIXTURE, "attached from pwa editor\n", "utf8");
{
  // 2つの試験用フォントは中身が別のファイルにする(同じ中身だと区別の検査が甘くなる)。
  const sources = FALLBACK_FONT_SOURCES.map((path) => resolve(path)).filter((path) => existsSync(path));
  for (const target of [FONT_FIXTURE, UNUSED_FONT_FIXTURE]) {
    if (existsSync(target)) continue;
    const source = sources.shift();
    if (!source) throw new Error(`font fixture not found: ${target}`);
    await mkdir(join(OUT, "fonts"), { recursive: true });
    await copyFile(source, target);
  }
}

const server = spawn(process.execPath, ["editor-pwa/server.mjs"], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: ["ignore", "pipe", "inherit"],
});

try {
  await waitForServer(server);
  // LANG・LC_ALL が空(C ロケール。クラウドの Linux)だと、Chrome は日本語のファイル名を保存できず
  // 「download」になる(Issue #267)。空のときだけ UTF-8 のロケールを渡す(起動はここ1か所。並列・絞ったランもここを通る)。
  const browserEnv = { ...process.env };
  if (!browserEnv.LC_ALL && !browserEnv.LANG) browserEnv.LANG = browserEnv.LC_ALL = "C.UTF-8";
  const browserArgs = ["--disable-gpu", "--disable-gpu-compositing", "--in-process-gpu", "--disable-dev-shm-usage", "--no-first-run"];
  const launchBrowser = (args = browserArgs) => chromium.launch({ executablePath: chromePath, env: browserEnv, headless: true, args });
  // GL を初期化できない環境(Claude Code の web 版のクラウド。2026-11 の chromium)では、--in-process-gpu の Chrome が最初のページを開く前に
  // 丸ごと落ち、全部のスイートが「Target page, context or browser has been closed」になった。立ててすぐページを1つ開いて確かめ、
  // 落ちるときだけ --in-process-gpu を外して立て直す(立つ環境の引数は変えない)。
  let browser = await launchBrowser();
  try {
    await (await browser.newPage()).close();
  } catch {
    await browser.close().catch(() => {});
    console.log("browser: --in-process-gpu では立たない環境なので、外して立て直す");
    browser = await launchBrowser(browserArgs.filter((arg) => arg !== "--in-process-gpu"));
  }
  const context = await browser.newContext({ acceptDownloads: true });
  // OSフォント一覧の読み込みには権限が必要なので、テストでは先に許可しておく。
  let localFontsPermitted = true;
  try {
    await context.grantPermissions(["local-fonts"], { origin: `http://127.0.0.1:${PORT}` });
  } catch {
    localFontsPermitted = false;
  }
  await context.addInitScript(() => {
    // 未保存の控え(落ちたときの復旧)は、みんなで使うこの文脈では切る: スイートは編集したページを保存せずに閉じるので、切らないと
    // 後のスイートのページすべてに「未保存の控え」のボタンと知らせが出る。控えそのものは draftRecoverySuite が自分の文脈で確かめる。
    try {
      localStorage.setItem("monolio-draft-recovery", "off");
    } catch {
    }
    Object.defineProperty(window, "showSaveFilePicker", { value: undefined, configurable: true });
    Object.defineProperty(window, "showOpenFilePicker", { value: undefined, configurable: true });
  });

  // スイートの途中で例外が出ても、そのスイートを「落ちた」と記録して次へ進む(1か所の例外で全体が止まると report も書かれず、どこまで通ったか分からない)。
  const results = {};
  // 名前 → エラー。配列にしないのは、空の配列が「真偽値の配列」として不合格に数えられるため。
  const crashedSuites = {};
  // スイートごとの所要時間(秒)は、並列ランの組分けに使う。
  const suiteSeconds = {};
  async function runSuite(suite) {
    const started = Date.now();
    try {
      results[suite.name] = await suite({ browser, context, localFontsPermitted });
    } catch (error) {
      crashedSuites[suite.name] = String(error?.stack || error);
      console.error(`suite crashed: ${suite.name}\n${error?.stack || error}`);
    }
    suiteSeconds[suite.name] = Math.round((Date.now() - started) / 100) / 10;
  }
  if (QUEUE) {
    const suiteByName = new Map(SUITES.map((suite) => [suite.name, suite]));
    const { createInterface } = await import("node:readline");
    const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
    const nextName = async () => {
      process.stdout.write(QUEUE_ASK + "\n");
      const line = await lines.next();
      return line.done ? null : line.value.trim() || null;
    };
    for (let name = await nextName(); name; name = await nextName()) {
      const suite = suiteByName.get(name);
      if (suite) await runSuite(suite);
      else crashedSuites[name] = "test.mjs の SUITES に無い";
    }
  } else {
    for (const suite of SUITES) {
      if (suiteWanted(suite.name)) await runSuite(suite);
    }
  }

  if (SHARD_OUT) await writeFile(SHARD_OUT, JSON.stringify({ results, crashedSuites, suiteSeconds }));
  const report = buildReport(SUITES.map((suite) => suite.name), results, crashedSuites, { filtered: SUITE_ONLY.size > 0 || QUEUE, extra: { suiteSeconds } });
  await writeFile(join(OUT, "test-report.json"), JSON.stringify(report, null, 2));
  // 待ち行列のときは標準出力をやり取りに使うので、report を出さない(親が生の結果からまとめる)
  if (!QUEUE) console.log(JSON.stringify(report, null, 2));
  await browser.close();
  if (report.ok !== true && !SUITE_ONLY.size && !QUEUE) process.exitCode = 1;
} finally {
  server.kill();
  // 待ち行列のときは標準入力を閉じる(開いたままだとプロセスが終わらない)
  if (QUEUE) process.stdin.destroy();
}
