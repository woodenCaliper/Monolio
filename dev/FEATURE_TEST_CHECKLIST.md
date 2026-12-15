# 機能テスト用メモ（Monolio）

このメモは、アプリの機能がちゃんと動いているか、変更で壊れていないかを確認するためのチェックリストです。

ここに書いた機能は、実装変更やリファクタリングのあとに `npm run pwa:test` などで動作確認する対象とします。新しい機能を追加したら、このファイルにも確認観点を追記します。

**読み方(2026-11-02 に整理)**: このファイルには、不具合とテストの対応表と、今も効く方針だけを置いた。機能ごとの確かめの説明は、
分野ごとのファイル `docs/checklist/*.md` に文を変えずに移した(下の索引)。**機能を足したら、その分野のファイルに節を足し、索引に1行足す**。

## 指摘された不具合とテストの対応

報告された不具合は、必ずテスト(`editor-pwa/tests/` の core.mjs か suites/*.mjs)の項目として残します。
同じ症状が別の経路（選択のしかた・操作する道具）でも起きないよう、組み合わせも足しています。

| 報告された症状 | テスト項目 |
| --- | --- |
| `1` `.` `空白` のあと `Enter` `Enter` の挙動がおかしい | `numberedShortcutEnterReturnsParagraph` `bulletShortcutEnterReturnsParagraph` `emptyNumberedEnterReturnsParagraph` |
| 空ブロックで `Backspace` を押してもブロックが消えず前へ移動しない | `staleModelBackspaceRemovesBlock` `tableCellBackspaceKeepsBlock` `tableCellBackspaceKeepsText` |
| ダブルクリック・トリプルクリックの選択がおかしい | `doubleClickSelectsWord` `tripleClickSelectsBlock` `doubleClickSelectionCanBeTyped` `multiClickKeepsBlocksEditable` |
| 選択中のテキストをクリックしても選択が解除されない（最下ブロック） | `clickAfterTripleClickClearsSelection` `clickOnSelectionInLastBlockClears` |
| フォント一覧がOSの認識より少ない | `installedFontsAppearInPicker` `listingInstalledFontsEmbedsNothing` `applyingPcFontAddsItToDocument` |
| `Default` 表示だけでは今の書体が分からない | `defaultFontOptionShowsFontName` `defaultFontOptionFitsSelect` |
| フォントを変えて書いても `Default` に戻される | `pendingFontShownBeforeTyping` `caretFontReachesTypedText` `caretFontKeepsSelectLabel` `noSentinelFontLeaks` |
| フォントを変えるとカーソルより前の文字まで変わる | `caretFontLeavesEarlierTextAlone` |
| 新しいブロックへ書式が引き継がれない(v176 で Notion に合わせ、**引き継がない**のが正しい動きになった) | `newBlockStartsWithoutFontFormat` `newBlockStartsWithoutRichFormat` `demotedBlockStartsWithoutFormat` `shiftEnterKeepsFormat` `plainBlockStaysPlain` |
| 文字サイズの表示が `Size` のままで今の値が分からない | `sizeSelectShowsCurrentSize` |
| Bold ボタンを押しても反応しない（サイズ・フォント変更の直後） | `boldWorksAfterSizeChange` `italicWorksAfterFontChange` `sizeStepperButtonsStepByOne` |
| 複数のサイズ・書体が混ざった選択でも数値や書体名が出てしまう | `mixedSelectionBlanksSizeAndFont` `uniformSelectionShowsItsOwnSize` `removedFeaturesStayGone` `crossBlockMixedBlanksToolbar` `pageWideSelectionBlanksSize` |
| 混在の判定ができていない（マウスで選ぶとツールバー操作が無反応） | `boldWorksAfterMouseDragSelection` `sizeMenuWorksAfterMouseDragSelection` `fontSelectWorksAfterMouseDragSelection` `mouseDragSelectionAcceptsTextColor` |
| 行頭からのクリック・ドラッグがブロックのつまみに取られる（Linux などで「⋮⋮」がはみ出す。v172） | `gripLeavesTextStartClickable` |
| 文字のアイコン（⋮ ▸ ☰ ← × 🗑 など）が OS のフォントではみ出す・ずれる（v174 で図形に） | `uiHasNoGlyphIcons` `blockMarkersAreShapes` `tableToolsAreShapes` `exportedIconsAreShapes` |
| 選択した部分のフォント・サイズを変えても変わらない | `tripleClickSelectionAcceptsSize` `crossBlockSelectionAcceptsSize` `crossBlockSelectionAcceptsFont` `crossBlockSelectionAcceptsBold` `doubleClickSelectionAcceptsFont` `selectAllSelectionAcceptsSize` `keyboardSelectionAcceptsBackgroundColor` |
| Bold を押すと選択範囲が変わる | `boldKeepsSelection` `partialBoldKeepsItsRange` `sizeChangeKeepsSelection` `mousePickKeepsSelection` `sizeMenuAppliesWithoutLosingSelection` |
| ブロックをまたぐ範囲を選んで Bold を押すと選択範囲が変わる(v206 からはブロックの選択が保たれる) | `crossBlockBoldKeepsSelection` `crossBlockBoldSecondPressRemoves` `crossBlockBoldKeepsBlockSelection` |
| ブロックをまたいで選んで Delete を押しても消せない(v206 でブロックの選択に。打っても入らない) | `crossBlockDragSelectsBlocks` `crossBlockTypingIsIgnored` `crossBlockTypingKeepsBlockSelection` `crossBlockBackspaceDeletesBlocks` `crossBlockUndoRestoresBlocks` `crossBlockDeleteDeletesBlocks` `crossBlockImeInputIsIgnored` `crossBlockDragLeavesNoEditableHost` `crossBlockTypingLeavesBlocksIntact` `crossBlockTypingLeavesUnmergeableBlocks` |
| 日本語入力中に複数選択して打つと1文字目だけ英字で残る（`oおおおお`）(v206 からブロックをまたぐ選択はブロックの選択になり、打っても入らない。またぐ場合の4項目はそのとき外した) | `mouseDragKeepsEditableTarget` `crossBlockImeInputIsIgnored` `crossBlockDragLeavesNoEditableHost` |
| 等幅にして文字を打つとフォント設定が戻る | `osFontCaretTypingKeepsFont` `osFontSurvivesRerender` |
| フォント埋め込みで保存HTMLが重い（日本語50文字で500KB超） | `exportEmbedsOnlyChosenFonts` `noFontEmbeddedByDefault` `removedFeaturesStayGone` |
| エディタとブラウザで開いた保存HTMLの見た目が違う | `editorAndExportShareFontStack` |
| Bold がトグルになる（混在した範囲で一部だけ反転する） | `boldAppliesToWholeSelection` `boldRemovesOnlyWhenWholeSelectionHasIt` `italicAppliesToWholeSelection` `strikeAppliesToWholeSelection` |
| 本文の途中で `Enter` を押しても分割されず、空ブロックが挿入されるだけ | `enterSplitsParagraphAtCaret` `enterSplitCaretLandsAtTailStart` |
| コード/グラフ定義の中で `Enter` を押すと、改行ではなく新しい段落ブロックができる | `codeBlockEnterInsertsNewline` `chartBlockEnterAddsCommandLine` |
| ヘッダー行(th)にフォーカスできない（切替直後にフォーカス喪失・Shift+Tab で移動不能） | `tableHeaderToggleKeepsFocus` `tableShiftTabReachesHeaderRow` |
| 空にした親ブロックで `Backspace` すると子ブロックが巻き添えで消える | `emptyParentBackspaceDemotesFirst` `emptyParentBackspaceKeepsChildren` |
| 行・列の挿入削除で数式のセル参照が追随せず、計算結果が黙って変わる | `tableRowInsertKeepsFormulaTargets` `tableRowInsertKeepsFormulaChain` `tableRowDeleteShiftsFormulaRange` `tableRowDeleteRewritesFormulaText` `tableDeletedFormulaRefBecomesError` |
| 結合セルを跨いで列を挿入すると、列が行ごとに別の位置へ入り表が壊れる | `columnInsertAcrossMergeKeepsGrid` |
| 縦結合に覆われた行を削除すると、繰り上がった行のセルが結合に飲み込まれて消える | `rowDeleteUnderVerticalMergeKeepsNextRow` |
| 添付をコピー→元を削除→貼り付けると "Missing attachment" になる | `blockPasteRestoresDeletedAttachment` |
| 文書を開いた・新規作成した直後の `Ctrl+Z` で、前の文書に丸ごと巻き戻る | `undoAfterNewDocumentKeepsNewDocument` |
| タイトル欄で `Enter` を押すと改行がタイトルに入る | `titleEnterCreatesEmptyLineOnTop` |
| 保存HTMLへ `chartSvg` が無サニタイズで埋め込まれる（保存型 XSS の経路） | `savedChartSvgKeepsDrawingAndReopensClean` |
| 画像以外の添付のダウンロードボタンで添付 ID がエスケープされず、開いた文書の ID で属性の外へ出られる（v144） | `attachmentIdEscapedInExport` `openedAttachmentIdsAreNormalized` |
| ブラウザ版 `Ctrl+S` の上書き保存が失敗しても何も表示されない | `fileHandleSaveWorks` `fileHandleSaveFailureWarns` |
| Undo/Redo でキャレットが先頭ブロックへ飛ぶ・履歴が1打鍵ごとに積まれる | `undoCoalescesTypingBurst` `undoReturnsCaretToEditedBlock` `redoRestoresCoalescedBurst` |
| 空のトグルで `Enter` を押しても段落に戻らず、空のトグルが増え続ける | `emptyToggleEnterReturnsParagraph` `emptyToggleBackspaceReturnsParagraph` |
| 表の最終セルで `Tab` を押すと先頭セルへラップする（行が追加されない） | `tableTabAtEndStillMovesToNewRow` `tableFirstCellShiftTabStays` |
| グラフより上に表が無いと、文書の最初の表へ黙ってフォールバックする | `chartWithoutTableAboveShowsError` |
| 表のセルで `Enter` を押すと表の外に空段落が増え、フォーカスが奪われる | `tableCellEnterMovesToRowBelow` `tableCellEnterAddsNoBlock` `tableCellEnterLastRowStays` |
| 保存した単一HTMLで、数式セルが計算結果ではなく生の式で表示される | `exportedFormulaCellUnderlined` `lowFixFullWidthStoredTextKept` |
| 目次から、閉じたトグルの中の見出しへ移動できない | `tocKeepsHiddenHeadingListed` `tocClickOpensClosedToggle` `tocClickFocusesHiddenHeading` |
| 複数行テキストの貼り付けで、行の区切りが失われて1行に潰れる | `multilinePasteKeepsLineBreaks` `multilinePasteSurvivesRerender` |
| 親の無い番号付きリストをインデントすると `1.1` と採番される | `orphanIndentedNumberStartsAtOne` |
| 貼り付けた複数行の段落が、保存した単一HTMLでは1行に潰れる | `exportedParagraphKeepsLineBreaks` |
| 子ブロックを持つブロックをドラッグ移動すると、子が置き去りになる | `dragMovesSubtreeTogether` |
| 表のセル内で書式ツールがサイレントに無反応 | `cellEditingDisablesFormatTools` `formatToolsReenableOutsideTable` |
| コードブロックの Tab がコードの字下げではなくブロックの字下げになる | `codeTabInsertsIndentCharacter` |
| 本文の途中で Tab を押しても、タブで文字の位置をそろえられない(v176。先頭ならインデント) | `tabAtBlockStartIndents` `shiftTabAtBlockStartOutdents` `tabMidTextInsertsTab` `tabStopsAlignText` `tabSurvivesExport` |
| Ctrl+Home / Ctrl+End で文書の端へ移れない(v176) | `ctrlHomeGoesToDocumentStart` `ctrlEndGoesToDocumentEnd` |
| トリプルクリックで選んだ段落(最後でないブロック)で ← → も文字入力も効かない(v204) | `tripleClickStaysInBlock` `tripleClickArrowRightGoesToEnd` `tripleClickArrowLeftGoesToStart` `tripleClickTypingReplacesBlockOnly` |
| 複数のブロックを選んでつまみでドラッグしても1つしか動かない(v210。選んだブロックを子ごとまとめて動かす・選んだまま・Undo 1回) | `groupDragMovesAllSelected` `groupDragKeepsSelection` `groupDragUndoesInOneStep` `groupDragMovesUp` `groupDragOntoSelectionIsNoop` `ungroupedGripMovesOnlyItself` |
| 文字をドラッグで選んで本文の外(下の余白・自動スクロールの先)で離すと選択が消える(v212) | `dragReleasedInBlankKeepsSelection` `mouseDragSelectionAcceptsTextColor` |
| ブロックをまたぐ選択(ドラッグ)で ← → が何も起こさない(v204。v206 からはブロックの選択の最初の頭/最後の末へ) | `crossBlockArrowRightGoesToEnd` `crossBlockArrowLeftGoesToStart` `crossBlockArrowSkipsEmptyEdge` |
| ページのブロックを Tab で上のページの子にできない(v206) | `pageTabNestsUnderPageAbove` `pageTabUndoRestores` `pageShiftTabMovesToParent` |
| ブロックを選んだまま書式を当てられない(v206。ブロックの文字全部に当たる) | `blockSelectionCtrlBBoldsWholeBlock` `blockSelectionToolbarColorAppliesToBlock` `blockSelectionResetClearsWholeBlock` `blockSelectionIgnoresTyping` `crossBlockSelectionAcceptsSize` `crossBlockSelectionAcceptsFont` |
| 空のブロックすべてに「Type / for commands」が出る(v206。カーソルのある所だけに) | `placeholderOnlyOnFocusedEmptyBlock` |
| ＋ボタンで種類のメニューが開く(v206。段落を足すだけに) | `plusAddsParagraphWithoutMenu` `plusParagraphTakesPlainText` `plusParagraphAcceptsSlashCommand` |
| 埋め込みフォントを消せない(v176) | `fontRowHasDeleteButton` `deletingFontRemovesEmbed` `deletingFontResetsTextToDefault` `deletedFontNotSaved` `deletingFontCanBeUndone` |
| デスクトップ版(exe)で添付のダウンロードが「機能しない」(実際は黙ってダウンロードフォルダへ保存され、知らせが見えなかった)。v189 で exe は「名前を付けて保存」の画面で保存する | `desktopAttachmentUsesSaveDialog` `desktopAttachmentSkipsBrowserDownload` `desktopAttachmentCancelIsQuiet` |
| PDF・印刷で好きな位置で改ページできない。v191 で「改ページ」ブロック(/pagebreak・/改ページ)。エディタは点線と「改ページ」の文字、保存HTMLの画面には何も出さず、印刷で次の紙へ。形式 0.8.3 | `pageBreakInsertedFromSlash` `pageBreakHiddenOnScreen` `pageBreakBreaksWhenPrinted` `pageBreakRoundTrips` `pageBreakRemovedByBackspace` |
| 本文の URL にリンクを付けられない。v200 でリンクのボタン(付ける・書き換える・外す)。v202 から自動で付くのは URL だけを貼り付けたときだけ(打った・書いてある URL は文字のまま。外したリンクは描き直しで戻らない)。行き先は http・https・mailto だけ。エディタは Ctrl+クリック、保存HTMLは別のタブ、exe は既定のブラウザで開く。形式 0.8.7 | `linkTypedUrlStaysText` `linkPastedUrlBecomesLink` `linkMixedPasteStaysText` `linkRemovedStaysRemoved` `linkButtonRefusesUnsafe` `linkButtonAddsLink` `linkUndoRedo` `linkCtrlClickOpens` `linkPointerWhileCtrl` `linkRemoveKeepsText` `linkSavedOpensNewTab` `linkSavedIsSafe` `desktopLinkOpensInBrowser` |
| 題名が見出しと見分けにくい・今どのページの下にいるか分からない。v201 で題名から上を薄い灰色に。v207 でページの場所をメニューの下の1行に「… › 親 › 自分」(クリックで移る。保存HTMLも ☰ ← → の下の1行)。題名の上の親のページ名は消した | `crumbHiddenForSinglePage` `pagePathShowsParentAndSelf` `pagePathCollapsesHigherAncestors` `pagePathReplacesTitleCrumb` `crumbShowsAncestorsAndNavigates` `pagePathFollowsTitleEdit` `titleBandIsGray` `savedCrumbLinksToAncestors` `savedTitleBandIsGray` |
| タイトルの末尾で Enter を押すと、先頭の文の末尾へ移ってしまう(v187。本文の一番上に空の行を作ってそこへ移るように。Notion と同じ) | `titleEnterCreatesEmptyLineOnTop` `titleEnterDoesNotStackEmptyLines` `titleEnterNewLineUndoable` |
| 済んだ ToDo に、エディタでは取り消し線が付かない(v188。保存HTMLの .todo.done と同じく取り消し線と薄い色に。Notion と同じ) | `todoDoneIsStruckThrough` `todoDoneStrikeFollowsUndo` |
| ブロック選択中に Tab を押してもまとめてインデントできない | `selectedBlockTabIndentsOnlyThatBlock` `deepIndentSelectedTabStepsOne` |
| Tab で字下げすると、下にぶら下がるブロックまで一緒に下がる(v211。そのブロックだけに。閉じたトグルは子ごと) | `tabIndentsOnlyThatBlock` `shiftTabOutdentsOnlyThatBlock` `selectedBlockTabIndentsOnlyThatBlock` `closedToggleTabCarriesChildren` |
| 字下げの上限が場所ごとに違い(Tab 6 段・開くとき 20 段・貼り付けとドラッグは上限なし)、7 段以上で Tab がおかしい・21 段以上を保存すると開き直したときに形が変わる(v259。#139。上限は文書全体で 20 段の1つ `fmt.MAX_INDENT`。Tab は 1 段ずつ) | `deepIndentSelectedTabStepsOne` `deepIndentCaretTabStopsAtLimit` `deepClosedToggleTabCarriesChildren` `deepPasteStaysWithinLimit` `deepDragStaysWithinLimit` `deepNumberedMarkers` |
| AI が保存HTMLを全部読まないと中身が分からない(重い)。v226 で中身の JSON を先頭へ・図の絵の重複をやめ・計算結果と番号を添えた(形式 0.8.9) | `aiLayoutNoteAtTop` `aiManifestBeforeStyleAndBody` `aiManifestHasNoDiagramPictures` `aiDerivedTableValuesMatchView` `aiDerivedLabelsMatchView` `aiDerivedHeadingNumbersMatchView` `aiOpenDropsDerivedAndTakesPicturesFromBody` `aiForgedDerivedIsRecomputed` `aiBodyPictureWithHtmlPartsSurvives` `aiDerivedValuesForFullWidthFormulas` `aiManifestTablesAreNormalized` |
| 行の多い表でセルを押すと、行数の 2 乗で遅くなり画面が固まる(v261。#146。1000 行で約 5 秒。表の印を「測る → 足す」の交互で作り、行ごとに全セルを探していた。先に全部測ってまとめて足す) | `bigTableClickDoesNotRelayoutPerRow` `bigTableClickIsFast` `bigTableMarksStillComplete` |
| 表のリンク(データベースのリンクの列)を Ctrl+クリックしても開かない(v236。押した時点でセルが編集の形に描き替わっていた) | `tableLinkCtrlClickOpens` `tableLinkCtrlClickOtherDocNotifies` `tableLinkPlainClickEdits` |
| デスクトップ版で、表の別の文書へのリンクを Ctrl+クリックしても知らせが出るだけ(v236。Monolio の中で開く) | `desktopLinkMissingNotifies` `desktopLinkAsksBeforeDiscarding` `desktopLinkOpensLinkedDocument` `desktopLinkSavesToLinkedDocument` |
| 行の右の余白を押すと、どの行でも文書の最後のブロック(表の末など)へ飛ぶ(v215。その行の末尾へ) | `sideClickFocusesThatRow` `sideClickOnTableRowFocusesThatTableRow` `clickBelowLastRowStillGoesToEnd` |
| 自分の子の下へドラッグしても移動できない(落とし先の線は出るのに何も起きない。v211 でそのブロックだけが移る) | `dragIntoOwnChildMovesOnlyThatBlock` `dragIntoOwnChildUndoRestores` |
| 選択中のブロックが Backspace では消せない（Delete のみ） | `selectedBlockBackspaceDeletes` |
| コードブロックで Shift+Tab しても行の字下げが戻らない | `codeShiftTabRemovesLineIndent` |
| ブロック選択中に ↑↓ を押しても選択が隣へ移らない | `selectedBlockArrowMovesSelection` |
| ブロック選択中に Enter を押しても編集に入れない | `selectedBlockEnterEntersEditing` |
| 区切り線の直後の先頭 Backspace で区切り線を消せない | `backspaceAfterDividerRemovesIt` |
| 見出しに太字を押すと逆に細字化される（ボタンも常時点灯） | `headingBoldAddsBold` `headingBoldTogglesOffCleanly` `headingCaretDoesNotLightBold` |
| 全選択+太字で見出しだけ太字にならない | `selectAllBoldsHeadings` |
| 段組み化ドラッグで子ブロックがカラムの外に置き去りになる | `columnDragMovesSubtree` |
| トグルの中の段組みが、閉じても隠れない・保存HTMLでトグルの外に出る・トグルを動かすと置き去りになる(v256。Issue #133) | `closingToggleHidesColumnsInside` `savedHtmlKeepsColumnsInsideToggle` `movingToggleCarriesColumns` |
| 見出しの途中分割で後半が段落に降格する | `headingSplitKeepsHeadingType` `headingEnterAtEndCreatesParagraph` |
| 言語付きコードフェンス(```js)の言語名が本文に残る | `fenceLanguageAtEndIsDropped` |
| 検索バーが初期表示から出っぱなしで、Esc や × で閉じても消えない（hidden 属性が author 側の display 指定に負ける） | `searchBarHiddenByComputedStyle` |
| セル内 `↓` で表の右下(最後)のセルへ移動すると、セルに入らず表の下のブロックへ抜ける（`↑` も空の先頭セル(0,0)で同様。keydown の伝播で moveAcrossBlocks が二重に働く） | `tableArrowDownIntoLastCellStays` `tableArrowUpIntoEmptyTopCellStays` |
| 空の数式ブロックのプレースホルダが1文字ずつ縦一列に表示される（.math-canvas に grid-column 指定が無く、.block の 40px ガター列に自動配置されて幅が潰れる） | `mathPlaceholderIsHorizontal` |
| インライン数式・インラインコードのソース内で先頭・末尾に立てない、行末尾から ← でキャレットが変な動きをする、編集中にキャレットが文字に被る（ZWSP+ミラー構造+シェーピングの対症療法が続いたため、v104 で**チップ方式へ作り直し**: 編集中の範囲は本当にただのテキストになり、プレーン段落と同一DOMなので視覚バグは原理的に出ない） | `inlineMathCaretReachesBothEnds` `inlineCodeCanInsertAtStart` `inlineSourceMatchesPlainTextMetrics` |
| 旧構造(v102以前、data-tex なし)のインライン数式を含む文書を保存すると、出力単一HTMLの本文で数式が空の `$$$$` に化ける（New-21。document-format.js の sanitize 数式ブランチだけ旧構造フォールバックが無かった — コードブランチとの非対称） | `legacyInlineHtmlExportsMath` |
| ブロック数式のソースをクリックしても、クリックした位置にキャレットが立たない（New-22。ソース開閉が :focus-within 駆動で、クリック時の静的選択モードのフォーカス移動でソースがクリック中に1pxへ畳まれていた → .source-open クラス駆動に変更。プレビューの「常に末尾へ」も位置対応に修正） | `mathBlockSourceClickPlacesCaret` `mathBlockCanvasClickEntersAtPosition` |
| クリック押下中にブロック全体を囲むオレンジの広い枠が出る（New-23。静的選択モードで #blocks 自身が contenteditable+focus になり、UA 既定のフォーカスリングが描かれていた → `.blocks[data-static-host] { outline: none }` で抑止。キーボードのフォーカス可視性には触れない） | `staticHostShowsNoFocusRing` |
| 添付の記録(sha256)が中身と合わないファイルが、開けるのに二度と保存できない(v247。Issue #111) | `attachmentMismatchOpensWithWarningAndSaves` `attachmentUppercaseShaIsAccepted` `attachmentWrongSizeIsCorrected` |
| `<font face>` で埋め込みフォントを指すファイルを保存すると、フォントが消える(v247。Issue #112) | `fontFaceKeepsEmbeddedFont` |
| Ctrl+A 2回のあとの日本語入力で題名が上書きされる(v247。Issue #88) | `pageSelectImeKeepsTitle` `pageSelectImeTypesWhereCaretWas` |
| 行・列のドラッグで、表の外まで伸びた範囲の式が NaN に壊れる(v247。Issue #80) | `lineMoveKeepsRangesBeyondTable` |
| Undo のあと見えないセルの範囲が残り、Delete で見えていないセルが消える(v247。Issue #117) | `undoKeepsRangeVisible` `undoRangeIgnoresKeysOutside` |
| 範囲にエラーのセルがあると COUNT・COUNTIF・SUMIF までエラーになる(v248。Issue #81) | `tableCountSkipsErrorCells` |
| 式の中の #REF を IFERROR・IF で受け止められない(v248。Issue #82) | `tableIfErrorCatchesRef` |
| 100万を超える小数の結果に誤差が見える(v248。Issue #83) | `tableLargeDecimalHasNoNoise` |
| 0.1+0.2=0.3 が FALSE になる(v248。Issue #84) | `tableCompareUses15Digits` |
| 逆向きの範囲(A$3:A1)の $ が挿入のあと反対の端へ移る(v248。Issue #85) | `tableReversedRangeKeepsAbsolute` |
| =.5・=1E3・空の引数が #ERR になる(v248。Issue #86) | `tableNumberFormsAndEmptyArgs` `tableExponentNotRewrittenAsRef` |
| ブロックの頭の Tab でキャレットが末尾へ飛び、2回目の Tab でタブ文字が入る(v249。Issue #89) | `tabIndentKeepsCaret` |
| 表のセルで変換中の Tab(Mac 型)で文字が2つのセルに分かれる(v249。Issue #90) | `tableTabDuringImeStaysInCell` |
| Shift+Enter 直後の空の行から ↓ / → / Delete で進めない・繋ぐと改行が増える(v249。Issue #92) | `shiftEnterEmptyLineMovesOn` `shiftEnterDeleteJoinsWithOneNewline` `reopenedTrailingNewlineDeleteJoins` |
| ページのブロック・目次の前後で矢印キーが止まる(v249。Issue #93) | `arrowsSkipPageAndTocBlocks` |
| ↓↑ で1行のブロックごとに2回押す・横の位置が保たれない(v249。Issue #94) | `arrowDownUpOnePressPerLine` `arrowDownUpKeepsColumn` |
| 何も消えない Backspace / Delete で Redo が消える(v249。Issue #118) | `noopDeleteKeepsRedo` |
| 全画面の「2行を挿入」が Ctrl+Z 1回で戻らない(空の1手のあと・履歴が上限)(v249。Issue #119) | `sheetInsertUndoOneStep` |
| Web の表・スプレッドシートの1行を貼るとセルの区切りが消える(v250。Issue #91) | `pasteTabbedRowKeepsTabs` |
| 外から複数のブロック分(見出し・リスト・表など)を貼ると、文字が1つのブロックの中に改行つきで入る(v263。#141。HTML をブロックに分けて貼る。1つの段落・1行の表・コード/セルの中は今までどおり) | `htmlPasteSplitsBlocks` `htmlPasteUndoIsOneStep` `htmlPasteTodoQuoteCodeTable` `htmlPasteToggleCarriesChildren` `htmlPasteGoogleDocsParagraphs` `htmlPasteOneLineStaysInline` `htmlPasteIntoCodeAndCellStaysText` `htmlPasteDropsUnsafe` `htmlPasteKeepsTargetIndent` |
| 貼り付けで要らない書式が付く・太字や斜体が消える・HTML のコメントが文字になる(v250。Issue #96) | `pasteInAppCopyDropsContextStyle` `pasteInAppCopyKeepsBold` `pasteInAppCopyKeepsUserSize` `inlineCutIsOneUndoStep` `pasteGoogleDocsKeepsBoldItalicColor` `pasteHtmlCommentIsDropped` |
| 題名の欄に貼ると改行や書式が入る(v250。Issue #95) | `pasteIntoTitleIsOnePlainLine` |
| 文中にページへのリンクを入れられない(v276。Issue #174。保存形式 0.8.18) | `mentionMenuListsPages` `mentionMenuFilters` `mentionInsertsPageChip` `mentionTypingContinuesAfterChip` `mentionUndo` `mentionMidTextAndFullWidth` `mentionRanksStartsFirst` `mentionNotForEmailOrNoHit` `mentionEscapeKeepsText` `mentionFollowsRename` `mentionClickOpensPage` `mentionSavedAsLink` `mentionSavedLinkOpensPage` `mentionDeletedPageIsMissing` `mentionNoPageErrors` |
| 「[[」(Obsidian などの Wiki の書き方)でページへのリンクを入れられない(v341。全角の「［［」も。「@」と同じ一覧) | `mentionWikiBrackets` |
| 「[[」で、まだ無いページを作ってリンクできない(v341)。Esc で閉じた「[[」の続きを打つと一覧が開き直し、Enter で思わずページを作った | `mentionWikiCreatesPage` |
| 保存HTMLに被リンクが無い(v341。題名の横。エディタと同じ数え方・同じ行) | `savedBacklinksSameAsEditor` `savedBacklinksBesideTitle` `savedBacklinksJumpAndClose` `savedBacklinksNotPrinted` `savedBacklinksNarrow` `savedBacklinksNotForSinglePage` |
| ページどうしのつながりを図で見られない(v341。表示 → ページのつながり) | `pageGraphShowsPagesAndLinks` `pageGraphLayoutFits` `pageGraphSameLayoutEachTime` `pageGraphOpensPage` `pageGraphNarrow` `pageGraphMergesPairs` `pageGraphNoPageErrors` |
| 文の書式に下線が無い(v274。Issue #172。保存形式 0.8.17) | `underlineButtonToggles` `underlineUndoOneStep` `underlineCtrlU` `underlineLinkNotActive` `underlineSelectedBlockCtrlU` `underlineDisabledInCell` `underlinePasteKeeps` `underlineSavedAndReopened` `underlineNotionPaste` `underlineNoPageErrors` |
| 混在範囲の下線操作で取り消し線が広がる(v328。Issue #296) | `underlineMixedPreservesOtherMarks` `underlineMixedPartialRemoval` `underlineMixedStrikePreservesUnderline` `underlineMixedStrikeRemoval` `underlineMixedUndo` `underlineMixedRedo` `underlineMixedSavedAndReopened` |
| 拡大表示で拡大・縮小・100%・移動ができない。Mermaid の図・グラフ・保存HTMLには拡大表示が無い(v271) | `zoomImageOpensFitted` `zoomImageWheelZoomsAtCursor` `zoomImageDragPans` `zoomImageDoubleClickToggles` `zoomImageButtonsAndKeys` `zoomImageBackdropCloses` `zoomNarrowToolbarFits` `zoomChartOpens` `zoomChartWheelZooms` `zoomChartClosesClean` `zoomMermaidOpensAndZooms` `zoomSavedImageZoomsAndPans` `zoomSavedChartAndDiagram` `zoomRuntimeOnlyWhenNeeded` `zoomNoPageErrors` |
| 拡大表示がスマホの2本指のピンチに対応していない(Issue #258。v297)。指の間を中心に拡大・縮小、2本指のままの移動、ピンチの後に閉じない | `zoomEditorPinchZoomsAtMidpoint` `zoomEditorPinchPans` `zoomEditorPinchLimitsSameAsWheel` `zoomEditorPinchDoesNotClose` `zoomEditorOneFingerStillDrags` `zoomEditorViewerBlocksPagePinch` `zoomPagePinchUntouchedAfterClose` `zoomSavedPinchZoomsPansAndLimits` `zoomSavedPinchDoesNotClose` `zoomSavedViewerBlocksPagePinch` `zoomSavedPagePinchUntouchedAfterClose` |
| 拡大表示で、右上の道具(倍率・閉じる)が図の右上の角をいつも隠す(Issue #264。v298)。端より少し先・道具の下まで動かせる | `zoomEditorPansClearOfToolbar` `zoomNarrowPansClearOfToolbar` `zoomSavedPansClearOfToolbar` |
| 拡大表示の右上の道具が、エディタと保存HTMLで違う見た目(閉じるボタンの位置・アイコン・字の大きさ)だった(Issue #268。v298)。作りを1つにした | `zoomToolbarSameInEditorAndSaved` `zoomCloseFocusIsFrameColorOnly` `zoomEditorOpensWithViewerFocused` `zoomSavedOpensWithViewerFocused` |
| 図(Mermaid・グラフ)・画像を右クリックで取り出せない(Issue #294。v325)。図・グラフは「クリップボードにコピー(PNG)」「PNG で保存」「SVG で保存」、画像は「クリップボードにコピー」「保存(元のファイルのまま)」。エディタ・保存HTML・デスクトップ版(保存の画面)・キー(Shift+F10・メニューのキー)・ロック中・拡大表示の中 | `figureMenuOpensOnChart` `figureCopyChartPng` `figureMenuClosesAfterChoice` `figureSaveChartPng` `figureSaveChartSvg` `figureSvgCarriesPageStyles` `figureMermaidExports` `figureMenuOpensOnImage` `figureCopyImageKeepsBytes` `figureSaveImageKeepsFile` `figureMenuLeavesTextAlone` `figureMenuOpensWithShiftF10` `figureMenuOpensWithMenuKey` `figureMermaidFocusable` `figureMenuWorksWhenLocked` `figureCopyUnsupportedSays` `figureMenuFitsNarrow` `figureRuntimeInSavedHtml` `figureMenuInSavedHtml` `figureMenuLooksSameInSavedHtml` `figureSavedHtmlExportsChart` `figureSvgSameInEditorAndSaved` `figureSavedHtmlImageAndKeys` `figureRuntimeOnlyWithFigures` `figureDesktopUsesSaveDialog` `figureMenuInEditorZoom` `figureMenuInSavedZoom` `figureExportNoPageErrors` |
| 書式バーの色の選び方に、見出し・今の色の印・背景の色を消す手段が無かった(JIRA の表現を取り込んだ。文字の色と背景の色は1つのボタン・1つの画面。v322) | `colorPickerOneButtonOnePanel` `colorPickerButtonShowsBothColors` `colorPickerShowsMixedSelection` `colorPickerMixedShowsStripes` `formatButtonsShowMixedSelection` `colorPickerHasTitlesAndOneRow` `colorPickerBackgroundShowsSample` `colorPickerChecksCurrentColor` `colorPickerClearsSelectedBackgroundOnly` `colorPickerClearsCellBackground` |
| 数式のブロックが、エディタと保存HTMLで違う作り・見た目(変換できない数式をエディタだけ1行に詰めて出す・保存HTMLの空の数式に中身の無い誤りの枠)だった(Issue #268 の 5。v313)。作りを1つにした | `mathStaticMatchesSaved` `mathBlockSameInEditorAndSaved` `mathErrorKeepsLineBreaks` `mathErrorClickPlacesCaret` |
| PDF を大きく開いた画面が、エディタと保存HTMLで違う作り・見た目(閉じるボタンが文字の×・題名の置き方・枠の大きさ)だった(Issue #268 の 2。v299)。作りを1つにした(1280px・800px・375px で比べる) | `pdfViewSameInEditorAndSaved` `pdfOpensLarge` `pdfWorksInSavedHtml` |
| 触っていないコードブロックを保存HTMLと同じ描き方(色の印の span)で見せ、触っている間だけ素の文字 + Highlight にする(状態で分ける。Issue #268。v300)。押した所にキャレット・ドラッグの選択・切り替えで高さが変わらない | `codeStaticMatchesSaved` `codeEditingDomStaysPlain` `codeSwitchKeepsHeight` `codeStaticClickPlacesCaret` `codeStaticDragSelects` |
| style.css が、エディタと保存HTMLで共通の部品(SHARED_CSS)に見た目を書かない(見張り (b)。v300。`.math-error` を直した) | `styleCssLeavesSharedPartsAlone` |
| 表のグループの見出し行が、保存HTMLだけ余白が違った(6px 9px。行が 2.7px 低い)。エディタの値にそろえた(v300) | `dbGroupHeadSameInEditorAndSaved` |
| 表を見せる高さの上限・ページ目次の幅の数を、エディタと保存HTMLで1か所(fmt)に(v300) | `tableViewHeightOneRule` `pageTreeWidthOneRule` `noDuplicatedFunctions` |
| PDF を大きく開いた画面で、フォーカスが PDF の iframe にあると Esc で閉じないことがあった(v301)。開いた後に戻し、マウスが PDF の外へ動いたら戻す | `pdfViewEscapeAfterFrameFocus` |
| Notion でコピーしたブロックを貼ると、1つの段落の文字になる(v265。Issue #141。Notion の形 → HTML(v263 の土台) → 文字の順に読む。入口は1つ) | `notionPasteKeepsBlockShape` `notionPasteShowsBlocksOnScreen` `notionPasteKeepsTodoCheck` `notionPasteKeepsCodeAndMath` `notionPasteKeepsTable` `notionPasteKeepsInlineFormat` `notionPasteKeepsInlineMath` `notionPasteKeepsColors` `notionPasteCalloutKeepsIcon` `notionPasteUndoesInOneStep` `notionPasteAfterSelectedBlock` `htmlPasteMakesBlocks` `htmlPasteReadsTodoMarks` `htmlPasteSplitsItemParagraphs` `htmlPasteReadsMathParagraph` `webHtmlPasteMakesBlocks` `webHtmlPasteNotesImage` `htmlPasteOneLineStaysInline` `sheetRowsBecomeTable` `htmlPasteIntoCodeAndCellStaysText` `foreignPasteIsSanitized` |
| ブロックをコピーして表のセルに貼るとブロックの HTML が入る(v250。Issue #98) | `pasteIntoCellIsPlainText` |
| 行末に改行のある段落を置換すると見えない改行が増える(v250。Issue #97) | `replaceKeepsTrailingNewlineCount` |
| 番号リストで「数字. 」と打つともう一度変換されて文字が消える(v250。Issue #99) | `markdownShortcutSkipsSameType` |
| 表の全画面で Ctrl+F を押すと見えない検索欄が開き、文字がセルに入る(v251。Issue #102) | `focusFindOpensVisibleSearch` |
| 親へ戻るリンクで Shift+Tab を押すと親の中に自分自身へのリンクができる(v251。Issue #103) | `pageLinkShiftTabNoSelfLink` |
| パレット・メニューが開いたまま検索欄・パレットと重なる(v251。Issue #106) | `popoversCloseWhenFindOrPaletteOpens` |
| AI 用の写しの値が数の見せ方を付けたセルで画面と違う(v251。Issue #113) | `derivedValuesMatchShownFormat` |
| pages が空のファイルを開くと段落にスクリプトが入る(v251。Issue #115) | `emptyPagesFileHasNoScriptText` |
| コードブロックのゼロ幅スペースが編集で消える(v251。Issue #116) | `codeKeepsZeroWidthSpace` |
| ブラウザのメニューから印刷すると本文が 40px の列に詰め込まれる(v252。Issue #101) | `browserPrintKeepsBodyWidth` |
| 「戻る」で戻ると上に画像があるときスクロールの位置がずれる(v252。Issue #104) | `pageBackRestoresScrollWithImage` |
| 狭い画面でメニューが右へはみ出す(v252。Issue #107) | `narrowMenusStayInView` |
| グラフの長い題名・軸の名前が枠の外へ出て切れる(v252。Issue #108) | `chartLongTitleFitsWithEllipsis` |
| 保存HTMLで空白の無い長い語が右で切れる(v252。Issue #114) | `savedHtmlWrapsLongWords` |
| 見出しの番号・図表の番号・印刷のページの順がページ一覧の並びと違う(v253。Issue #105) | `headingNumbersFollowPageTree` `figureNumbersFollowPageTree` `savedPagesFollowPageTree` |
| Ctrl+A 2回の選択で Delete・Backspace・Ctrl+X が効かない(v254。Issue #100 a) | `pageSelectDeleteRemovesAllBlocks` `pageSelectCutAndCopyAreBlocks` |
| キーボードでブロックをまたいで選べない(v254。Issue #100 b) | `keyboardSelectionCrossesBlocks` `keyboardSelectionWithinBlockStaysNormal` `keyboardSelectionCutAndPaste` |
| リンクの途中から外へ伸ばした範囲にリンクを付けても伸ばした部分に付かない(v254。Issue #100 c) | `linkExtendedRangeBecomesOneLink` |
| 閉じたトグルまでマウスでドラッグして選ぶと、選択が消える(Chromium 141。<summary> の中へのドラッグで、ブラウザが選択を畳む。v327。Issue #301) | `dragIntoClosedToggleSelectsBlocks`(畳むブラウザでだけ赤になる) `treeOpsSameAsBaseline`(その中の multiTab:l2-t1 の場合) |
| スマホの幅で目次の長い項目が折り返すと、次の項目に重なる(v336) | `tocLongItemsWrapWithoutOverlap` |
| 段組みの直後で Tab で下げたブロックの字下げが、保存して開き直すと 0 に戻り「字下げを直したブロックが 1 個」と出る(v339。Issue #330。性質テストで見つかった) | `blockTreeIndentAfterColumnsKept` `roundTripPropertyBackToSame` |
| 行末の Shift+Enter で作った空の行が、保存して開き直すと消える。書式つきの段落では次の保存で改行そのものも消える(v339。Issue #330。性質テストで見つかった) | `softLineBreakPlainKeptOnReopen` `softLineBreakRichKeptOnReopen` `softLineBreakSavedHtmlShowsEmptyLine` `roundTripPropertyIdempotent` |
| グラフの「見本の表を作る」で、手で書いたコード(xlim・grid・色など)が丸ごと書き換わる(v344) | `chartSampleTableKeepsHandWrittenLines` |
| 表の結合の広さが巨大な文書(細工した保存HTML。rowSpan: 1e9)を開くと固まる(v344) | `tablePerfHugeSpanOpensFast` |
| Markdown の取り込みで、閉じない強調の印が多いと固まる。入れ子が深いと例外で取り込みごと失敗する(v344) | `markdownHostileInputIsFast` `markdownDeepNestingKeepsText` |
| 表の式の連鎖が数千段になると #ERR(スタックが溢れる)・再計算が遅い(v344) | `tableCalcDeepChainValues` `tableCalcDeepChainFast` |
| ページのつながりの図が、ページが多いと固まる(2000 ページで約 34 秒。v344) | `pageGraphManyPagesFast` |
| デスクトップ版で、未保存のまま窓の × で閉じても確認が出ない(v344。確認は Rust 側。JS は未保存の状態を知らせる) | `desktopReportsUnsavedForClose`(Rust 側は exe で確かめる) |
| デスクトップ版で、開く要求が重なると、確かめた相手と違う文書を開く(v344) | `openRequestOverlapAsksAgain` |
| 外で書き換わって読めなくなったファイルを、保存で黙って上書きする(v344) | `watchAsksBeforeOverwritingUnreadableFile` |
| Mermaid の図の無害化で、子の要素の xmlns 属性が残る(v344) | `mermaidSvgDropsChildXmlns` |
| デスクトップ版で、ネットワーク共有のファイルを開くと保存できない・保存でシンボリックリンクが普通のファイルになる・権限が既定に戻る(v344) | Rust の `cargo test`(`keeps_network_shares_absolute` `follows_a_symbolic_link_and_keeps_the_permissions`) |

## 機能ごとの確かめ(索引)

| 節 | ファイル |
| --- | --- |
| 基本編集 | [editing.md](./docs/checklist/editing.md) |
| 複数ページ(Step 2: 実体とナビゲーション) | [pages.md](./docs/checklist/pages.md) |
| 保存HTMLの複数ページ(Step 4) | [pages.md](./docs/checklist/pages.md) |
| 複数ページ(器のみ・Step1) | [pages.md](./docs/checklist/pages.md) |
| ブロック種別 | [editing.md](./docs/checklist/editing.md) |
| Markdown風ショートカット | [editing.md](./docs/checklist/editing.md) |
| インライン装飾 | [editing.md](./docs/checklist/editing.md) |
| キーボード操作 | [editing.md](./docs/checklist/editing.md) |
| 検索・置換 | [editing.md](./docs/checklist/editing.md) |
| ツールバー | [editing.md](./docs/checklist/editing.md) |
| 上部メニュー | [editing.md](./docs/checklist/editing.md) |
| Slashコマンド | [editing.md](./docs/checklist/editing.md) |
| ブロック操作 | [editing.md](./docs/checklist/editing.md) |
| 階層番号付きリスト | [editing.md](./docs/checklist/editing.md) |
| 列レイアウト | [editing.md](./docs/checklist/editing.md) |
| トグル | [editing.md](./docs/checklist/editing.md) |
| テーブル | [tables-charts.md](./docs/checklist/tables-charts.md) |
| 提案(v240。形式 0.8.14) | [features.md](./docs/checklist/features.md) |
| コメント(v368。保存形式 2.5。Issue #185) | [features.md](./docs/checklist/features.md) |
| 提案モード(v369) | [features.md](./docs/checklist/features.md) |
| 画像を図として編集する(v424。保存形式 2.6) | [features.md](./docs/checklist/features.md) |
| 文書チェック(v289。Issue #236) | [features.md](./docs/checklist/features.md) |
| ライセンス表記(v290。Issue #234) | [platform.md](./docs/checklist/platform.md) |
| 保存形式の境目と往復(v302。保存形式 2.0 の PR1。HANDOVER §4.58) | [format-files.md](./docs/checklist/format-files.md) |
| 標準の書体(Noto を同梱し、保存 HTML には使っている字だけ。v431) | [format-files.md](./docs/checklist/format-files.md) |
| PC の書体(保存 HTML には使っている字だけ。丸ごとの設定・無い PC での注意。v432) | [format-files.md](./docs/checklist/format-files.md) |
| 文字の太さ(W1〜W9。v433) | [format-files.md](./docs/checklist/format-files.md) |
| 保存形式 2.0 の変換の網羅(v311。HANDOVER §4.67) | [format-files.md](./docs/checklist/format-files.md) |
| 保存→開き直しの往復の性質テスト(ランダムな文書。v339。Issue #330) | [format-files.md](./docs/checklist/format-files.md) |
| 保存形式 2.0 への切り替え(v305。PR4。HANDOVER §4.61) | [format-files.md](./docs/checklist/format-files.md) |
| 保存HTMLの色を名前で描く(v306。保存形式 2.0 の PR5。HANDOVER §4.62) | [format-files.md](./docs/checklist/format-files.md) |
| クリップボードのブロックは 2.0 の木(v307。保存形式 2.0 の PR6。HANDOVER §4.63) | [format-files.md](./docs/checklist/format-files.md) |
| 機能見本は 2.0 の JSON(v308。保存形式 2.0 の PR7。HANDOVER §4.64) | [format-files.md](./docs/checklist/format-files.md) |
| 平らな並びの決まりと番号の続き方(v303。保存形式 2.0 の PR2。HANDOVER §4.59) | [format-files.md](./docs/checklist/format-files.md) |
| 外での書き換えの取り込み(v245) | [pages.md](./docs/checklist/pages.md) |
| 目次 | [editing.md](./docs/checklist/editing.md) |
| 添付ファイルと保存 | [format-files.md](./docs/checklist/format-files.md) |
| 窓に落とした文書を開く・落とす場所で決まる動き(v356。Issue #347) | [format-files.md](./docs/checklist/format-files.md) |
| タブ(複数の文書を開く・窓の切り離しと移動。v357。Issue #356) | [format-files.md](./docs/checklist/format-files.md) |
| 表 | [tables-charts.md](./docs/checklist/tables-charts.md) |
| 表の数式 | [tables-charts.md](./docs/checklist/tables-charts.md) |
| グラフ | [tables-charts.md](./docs/checklist/tables-charts.md) |
| Mermaid の図(v194。形式 0.8.5) | [tables-charts.md](./docs/checklist/tables-charts.md) |
| TeX数式 | [features.md](./docs/checklist/features.md) |
| バージョン表示 | [platform.md](./docs/checklist/platform.md) |
| 表のフィルハンドル(オートフィル) | [tables-charts.md](./docs/checklist/tables-charts.md) |
| グラフ設定GUI(右ペイン) | [tables-charts.md](./docs/checklist/tables-charts.md) |
| PWA | [platform.md](./docs/checklist/platform.md) |
| デスクトップ版(exe) | [platform.md](./docs/checklist/platform.md) |
| 文字を描く層(Linux のデスクトップ版で文字が太く見えない。Issue #384) | [platform.md](./docs/checklist/platform.md) |
| テストの待ち方(Issue #229 の第1段) | [platform.md](./docs/checklist/platform.md) |
| コード全体のレビューの直し(v279。#198・#204・#205・#206) | [platform.md](./docs/checklist/platform.md) |
| コード全体のレビュー(2回目)の直し(v282。#212〜#228) | [platform.md](./docs/checklist/platform.md) |
| Notion との差から足した機能(v283。形式 0.8.20) | [features.md](./docs/checklist/features.md) |
| 保存の状態・未保存の控え・ヘルプ・日本語の画面・右のパネルの置き方(v337) | [features.md](./docs/checklist/features.md) |
| 思いがけない誤りの知らせ・表の形の分割・型の検査の見張り(v338) | [features.md](./docs/checklist/features.md) |
| 保存HTMLの「Monolio で開く」(v340。Issue #329) | [features.md](./docs/checklist/features.md) |
| ページどうしのつながり(「[[」・無いページを作ってリンク・保存HTMLの被リンク・つながりの図。v341) | [features.md](./docs/checklist/features.md) |
| 操作ガイドをアプリの中で読む(v342) | [features.md](./docs/checklist/features.md) |
| グラフの編集の流れ(v343。設定のペイン・表の無いグラフ) | [tables-charts.md](./docs/checklist/tables-charts.md) |
| 3D のメッシュ(STL・3MF・GLB。回す・断面。保存HTMLでも。v344) | [features.md](./docs/checklist/features.md) |
| 作図(図形・文字・線。編集画面・線の追従・Alt で吸い付きを切る・グループ・線の端の吸い付き・色・draw.io から貼る・画像。v350・v361・v362・v363・v367) | [features.md](./docs/checklist/features.md) |

## テスト無しで入れた変更(速いモードの負債)

速いモードは新規テストを書かない。**既存の防衛線は効くが、新しい防衛線は増えない**
(既存機能の回帰は PdM の松ランで捕まる/そのとき入れた挙動は、将来壊れても気づけない)。
どこが守られていないかが分からなくならないよう、1行ずつ残す。

- v153: 本文のページブロック(ページへのリンク)の見た目(太字・リンクの青・濃い輪郭のアイコン・ホバーで下線)。絵文字 📄 を
  SVG(document-format.js の `PAGE_LINK_ICON_SVG`)に替えたので、エディタと保存HTML(2ページ以上のときだけ)の markup も変わった。新規テスト無し

## 既知の方針

- **絞り込みで隠した行も、グラフに描き、式の計算に入れる**(v253。Issue #109。ユーザー決定「隠しているだけなのに結果に影響するのは不適切。削除と非表示はまったく別のもの」。Excel の既定とは違う) → `filteredRowsStillInChartAndFormulas`
- Markdown風ショートカットはブロック変換とインラインコード変換を扱う
- インラインコードのバッククォートはデータとして保持し、編集中だけ表示する
- インラインコードはバッククォートを1文字ずつ削除してMarkdownソースへ戻せるようにする
- 保存形式は単一HTMLを中心にする
- ブロックDOMを作り直している最中に届く `blur` では、文書モデルへ同期しない（変換前のテキストへ巻き戻るため）
- ブロックが空かどうかの判定は、押した瞬間の表示内容を正とする（モデルがずれてもキー操作を死なせない）
- テーブルのセルなど入れ子の編集領域から上がってきたキーで、ブロック自体を操作しない
