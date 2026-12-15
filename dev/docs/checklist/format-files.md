# 機能テスト用メモ: 保存形式(2.0)・添付と保存

[FEATURE_TEST_CHECKLIST.md](../../FEATURE_TEST_CHECKLIST.md) の機能ごとの節のうち、この分野のもの(2026-11-02 に文を変えずに移した)。
節の並びは元のファイルの順。どの節がどのファイルにあるかは、FEATURE_TEST_CHECKLIST.md の索引。

## 保存形式の境目と往復(v302。保存形式 2.0 の PR1。HANDOVER §4.58)

- (v305 から保存は 2.0。機能見本はまだ 1.0 のファイル)機能見本(日本語・英語)を関数だけで「1.0 を読む → 中の形 → 2.0 を書いた HTML →
  読み直す」と、意味が同じ(CANON で比べる)・添付の中身も読める → `format2PureJaMeaningSame` `format2PureEnMeaningSame`
- 「中の形 → 2.0 → 中の形 → 2.0」で 2.0 の manifest も、2.0 から読んだ中の形も変わらない
  → `format2PureJaManifestStable` `format2PureJaInnerStable` `format2PureEnManifestStable` `format2PureEnInnerStable`
- アプリで開いて保存すると 2.0(計算した値は文書の最後の derived.blocks、題名の写し・createdAt・integrity・1.0 の欄の名前が無い)。開き直して保存しても同じ
  → `format2AppJaSaves20` `format2AppEnSaves20` `format2AppJaManifestStable` `format2AppEnManifestStable`
- 開いたあとの画面(メモリ上)の文書: 1.0 から開いたものと 2.0 から開いたものの意味が同じ、2.0 から開いた2回は同じ(開くときの無害化で不具合が隠れないように)
  → `format2AppJaMemoryStable` `format2AppEnMemoryStable`
- 既知の制限: 見る文書は機能見本の2つだけ(全機能を使っているが、すべての値の組み合わせではない)。字下げを飛ばした並びなどの決まった形の確かめは
  下の「2.0 の部品」で見る。
- 2.0 の部品(v304。PR3。まだ保存には使わない): 機能見本の「中の形 → 2.0 → 中の形」で意味が同じ(書式は区切りにして比べる)
  → `format2V2JaMeaningSame` `format2V2EnMeaningSame`
- 2.0 の JSON と2回目の中の形が決まった形(もう一度回しても変わらない) → `format2V2JaCanonical` `format2V2EnCanonical`
- 保存HTMLの本文が同じ(見本の総称の `serif` は明朝の並びに寄せる) → `format2V2JaBodySame` `format2V2EnBodySame`
- 2.0 の形(段組み・子・区切り・自由な色・4 種類の部品があり、1.0 の欄の名前が無い) → `format2V2JaShape` `format2V2EnShape`
- 字下げを飛ばした並び・トグルの中の段組み(列の先頭の飛ばし)・番号付きの子・書式の、木の形と往復(字下げ・段組み・番号)
  → `format2V2TreeShape` `format2V2TreeRoundTrip`
- 区切りの検査(色・大きさ・リンク・部品・決まった形)・html からの読み方・木の検査(extraIndent・列の数・段組みの中の段組み)
  → `format2V2RunsChecked` `format2V2RunsFromHtml` `format2V2TreeChecked`
- 兄弟の深さの決まり(v309。PR8): 前の兄弟より深い兄弟(平らな並びに戻すと前の兄弟の子に読まれ、木が元に戻らない)は、前の兄弟と同じ深さにして開く。
  親子は木のとおり・段組みは列の中身ごと浅くする・決まりを守った木は変えない・直した数を開いたときに知らせる・保存し直すと決まった形
  → `format2SiblingDepthRepaired` `format2SiblingDepthValidUntouched` `format2SiblingDepthReportedInApp`
- 既知の制限(2.0 の部品): 機能見本に字下げを飛ばした所は無い(飛ばしは上の例だけで見る)。

## 保存形式 2.0 の変換の網羅(v311。HANDOVER §4.67)

- テストの網羅の文書が、コードから取った一覧(ブロックの種類・ブロックの欄・文字の印と部品・本文に残す要素・セル・ページ・設定・番号の形・提案の op と欄・ゴミ箱の欄)を
  全部使い、文字色と背景色の両方・パレットと自由な色・3種の書体・字下げの飛ばし・段組みの幅も使う → `format2CoverageListsFromCode` `format2CoverageDocumentUsesAll`
- 関数だけの往復(中の形 → 保存HTML → 中の形 を2回)で意味が元と同じ・2回目からはそのまま同じ → `format2CoveragePureMeaningSame` `format2CoveragePureStable`
- クリップボード(2.0 の木)の往復で意味が同じ → `format2CoverageClipboardSame`
- 書式の無い文字を並び(`["…"]`・`[{ "text": "…" }]`)で書いた 2.0 のファイルも同じ意味で開け、保存し直しても提案の書き換えの文字が残る(v311 で直した)
  → `format2CoverageRunsSpellingSame` `format2CoverageRunsSpellingResaves`
- アプリで「開く → 保存 → 開き直す」を2回: 画面(メモリ上)の文書が元と同じ意味・開き直した文書どうしがそのまま同じ・2回の保存の manifest が同じ
  → `format2CoverageAppMeaningSame` `format2CoverageAppStable` `format2CoverageNoPageErrors`
- 既知の制限: 一覧は「…block.欄 =」などの書き方から拾うので、オブジェクトの書き方({ id, type, 新しい欄: … })でだけ作る欄は拾えない。
  意味の比べ方は format2Suite の `CANON_SOURCE`(既定値・種類に関係の無い欄・番号の形は続きの最初だけ、を同じと見なす。設計 §10 の 6 の決まり)。
  書式つきの文の中の文字そのままの `` ` ``・`$$` は、2.0 では記法(コード・数式)として読まれる(設計 P4。書式の無い文と同じ扱い)ので、この網羅には入れていない。

## 保存→開き直しの往復の性質テスト(ランダムな文書。v339。Issue #330)

- 人が考えた文書ではなく、種(seed)から作ったランダムな文書(`editor-pwa/tests/randomDocument.mjs`)で往復を見る(roundTripPropertySuite)。
  混ぜるもの: ブロックの全種類に近い種類・書式(html)・字下げ(0〜上限超え・飛ばし)・段組み(列の数・幅の比・列番号の飛び・9 列以上)・トグルの中の段組み・
  複数ページ・表の結合セルと式・添付・特殊な文字(`<`・`&`・`</script>`・絵文字・改行・空文字)
- 往復: 文書 → 保存HTML → 読み込み の意味が「期待する形」(元の文書に、開くときの決まり — 字下げは 0〜MAX_INDENT、段組みは 2〜MAX_COLUMNS 列で多い列は最後の列へ —
  だけを当てたもの。期待はテストの側で決まりから作る)と同じ → `roundTripPropertyBackToSame`
- 冪等: 読み込んだ文書をもう一度保存して読むと、中の形も manifest もそのまま同じ → `roundTripPropertyIdempotent`
- 無害化の決まり: 上限を超える値は上限に寄り、ブロックが消えない・並びが期待どおり・保存した自分のファイルの木を開くときに直さない → `roundTripPropertyLimitsKeepBlocks`
- アプリで開いた後の画面(メモリ上)の文書と、Ctrl+S で保存したファイルが期待する形と同じ → `roundTripPropertyAppMemorySame`
- 生成器の見張り: 狙った組み合わせ(上限超え・列番号の飛び・トグルの中の段組み・結合セル・末尾の改行など)を、今の種の並びで1件以上作っている → `roundTripPropertyCoversCases`
- 種は既定で決まった並び(330001 から 300 件。アプリで 12 件)。落ちた例は小さくして(shrinkDocument)、種と最小の文書を `roundTripPropertyFailures` に出す。
  探すときは `MONOLIO_PROPERTY_SEED=<最初の種> MONOLIO_PROPERTY_RUNS=<数> MONOLIO_PROPERTY_APP_RUNS=<数> node editor-pwa/test.mjs --only=roundTripProperty`
- 既知の限り: 比べるのは文書の意味(format2Suite の `CANON_SOURCE`)なので、見た目だけの違い(平文の末尾の改行が見えるか)は見ない(softLineBreakSuite が見る)。
  表のセルの末尾の改行・提案・ゴミ箱・埋め込み書体は生成していない

## 保存形式 2.0 への切り替え(v305。PR4。HANDOVER §4.61)

- 2.0 の形で書いた提案を開くと、足すブロック(子ごと)は前のブロックの部分木の後ろに同じ段で・`parent` は最初の子として仮の行に出て、
  消すブロックは子にも消す印。すべて採用すると、その形になり、書式ごとの書き換え(text の並び)も入る。保存し直しても 2.0 の形
  → `format2SuggestGhostsAndDeleteMarks` `format2SuggestAcceptedAsTree` `format2SuggestSavedAs20`
- ゴミ箱の外したリンクの場所は木の中の場所(`after`・`parent`)で書き、開くと元の平らな位置に戻る → `format2TrashLinksAsTreePlace`
- ブロックの自由な色(`#rrggbb`)は寄せずに残り、エディタでもその色で描く(パレットと同じ値は名前) → `format2BlockFreeColorKept` `colorImportDropsUnknown`
- 文書の欄の並び(題名の写し・createdAt・integrity が無い。中身があるものだけ) → `format2DocumentKeys`
- 外の書き換え(ファイルの見張り)の木の扱い: 子ごと消したブロックは1か所の削除、子の下に足したブロックは親の最初の子・前の兄弟の後ろ、
  親の変わったブロックは新しい場所に足して元を消す。子を残して消した所・子のあるブロックの種類の変更は取り込まない(子まで消えるため) → `watchTreeEditsAsSubtrees`
- 形式の版は 2.0。黄金ハッシュ(1ページの保存HTML)を更新 → `formatVersionIs20` `formatVersionBumpedForPages` `portableSinglePageMatchesStep3Output`
- AI 向けの案内(../docs/format/index.md)の 2 章の文書の JSON の例をそのまま開ける(書式・参照・入れ子・式) → `aiGuideDocumentExampleOpens`
- 保存ファイルの注釈・README・公開ページの入口が指す GitHub Pages のリンク先(形式の案内 `…/Monolio/format/` など)が、いちばん上の `docs/` にある(Pages はそこだけを配る。v347 で案内が dev/docs/ へ移って 404 になっていた) → `pagesLinksPointIntoDocs`
- 文書チェック: 書式の無い段落(html なし。2.0 で開いた文書はすべて)の文中の数式の誤りも見つける → `checkFindsMathErrors`
- ブロックの文字色と背景色は両方持てる(エディタの中は color・bgColor の2つの欄。開いて保存し直しても両方残る。色のメニューは選んだ側だけを変える) → `format2BlockBothColorsKept` `colorBothVisibleOnScreen` `colorChangingOneKeepsOther` `colorBothSurviveSave`
- 既知の制限: 番号の形(listStyle)は続きの最初の項目にだけ書くので、開き直したあと最初の項目を消すと、続きの形は既定に戻る。
  1.0 のファイルの提案の insertBlock(`after` は平らな並びの前のブロック)も、2.0 の決まり(after の部分木の後ろ)で当てる。
  データベースの `headerBefore` は残した(設計 §6 は外す案)。

## 保存HTMLの色を名前で描く(v306。保存形式 2.0 の PR5。HANDOVER §4.62)

- 文中のパレットの色・背景はクラス(`c-red`・`bg-yellow`)で、パレットの値と同じ色で見える → `format2PaletteInlineByClass`
- 自由な色は style の `#rrggbb`(`rgb()` はそろえる。パレットに寄せない) → `format2PaletteFreeColorByStyle`
- ブロックの色・呼び出しの既定の背景・自由なブロックの色 → `format2PaletteBlocks`
- 表のセルの色(クラスと style。見出し・データベースの規則に負けない) → `format2PaletteCells`
- CSS は文書が使った色の分だけ、値は COLOR_PALETTE の1か所から → `format2PaletteCssOnlyUsed`
- 保存した manifest は、パレットは名前・自由な色は `#rrggbb` → `format2PaletteManifestNames`

## クリップボードのブロックは 2.0 の木(v307。保存形式 2.0 の PR6。HANDOVER §4.63)

- コピーの JSON は version が保存形式の版・形式名そのまま・blocks が 2.0 の木(区切り・自由な色・部品・段組み・字下げの飛ばし) → `format2ClipboardIs20`
- コピー → 貼り付けの往復で、字下げ・段組み・番号・書式・色が変わらない(version 1 も読める。別の形式名は読まない) → `format2ClipboardRoundTrip`
- アプリへの貼り付け(paste イベント)でも同じ → `format2ClipboardPastesInApp`
- コピーの version は保存形式の版の文字列。今までの版(数の 2 を含む)は確かめずに貼り、新しい版は貼る前に確かめる(このまま貼る・文字だけで貼る。v358。Issue #282) → `clipboardCarriesFormatVersion` `knownClipboardVersionsPasteWithoutAsking` `newerClipboardAsksBeforePasting` `newerClipboardCancelPastesText`
- Notion・HTML・Markdown・表のセルの貼り付けは今までどおり → `foreignPasteSuite`・`htmlPasteSuite`・`cellRangeClipboardSuite` ほか

## 機能見本は 2.0 の JSON(v308。保存形式 2.0 の PR7。HANDOVER §4.64)

- 見本(日本語・英語)のファイルが 2.0 で、木(children)を持つ → `format2SampleJaIs20` `format2SampleEnIs20`
- 見本に足した例: 字下げを飛ばした項目(extraIndent)・番号の続き(2. → 子の段落 → 3.)・パレットの色と自由な色(保存HTMLは c-red クラスと #rrggbb の style) → `format2SampleJaExamples` `format2SampleEnExamples`
- 見本の往復(2.0 → 2.0)は変わらない(関数だけ・アプリ) → `format2PureJaMeaningSame` ほか(「保存形式の境目と往復」の項)
- 作り直し(`node sample/build-sample.mjs`)で、図(Mermaid 35 種)・グラフ・表の式が ok(スクリプトの出力。英語の表に抜けがあると警告して止まる)

## 平らな並びの決まりと番号の続き方(v303。保存形式 2.0 の PR2。HANDOVER §4.59)

- 番号付きの項目の子(段落・箇条書き・表など、内側に字下げしたブロック)の後ろでも、次の項目の番号が続く(以前は 1 に戻った)
  → `blockTreeChildDoesNotBreak`
- 同じ段で間にほかのブロック(段落・段組み)が入ると切れる(次はまた 1 から) → `blockTreeSameLevelBreaks`
- 同じ親の下でも、見た目の深さ(字下げ)が違う項目は別々に数える(設計 §4.4 の案イ) → `blockTreeDepthSeparate`
- 子の段組みは続きを切らない・列の中は別々に数える・番号付きでない親の下では親の番号を頭に付けない → `blockTreeColumnsAndParents`
- 番号の形(1. → a. → i.)は子をはさんでも続く → `blockTreeStyleCycle`
- エディタの番号と保存HTMLの番号が同じ(数え方は `fmt.numberedListInfo` の1か所) → `blockTreeEditorNumbers` `blockTreeSavedNumbersMatch`
- 平らな並びを木として読む(`fmt.blockTreeOf`): 字下げを飛ばした所は extraIndent、段組みは1つの節で列の中は組の深さから数える
  → `blockTreeExtraIndent` `blockTreeColumns`
- 決まり(`fmt.normalizeBlockTree`): 字下げは 0〜20 段(飛ばしは残す)、段組みの組は続いて列の順、列が1つの組は段組みを外す、列は 8 まで
  → `blockTreeNormalizeIndent` `blockTreeNormalizeColumns`
- ファイルを開くときにも決まりを通す(開いていないページも) → `blockTreeOpenNormalizes`
- 既知の制限: 字下げを飛ばした兄弟(深さ 3 と 1 の項目が同じ親の下)は、どちらも同じ番号(「2.1」)になる(深さが違うので見た目では分かれる。
  設計 §4.4)。Markdown の書き出しの番号は Markdown の中の数え方のまま(読む側が振り直す。PR6 で木の変換をそろえる)。

## 添付ファイルと保存

- PDF をその場で見る(v277。形式 0.8.19): 添付すると1ページ目の見本(幅 35%・上の帯なし・application/pdf の blob) → `pdfPreviewByDefault`。
  ビューアが枠の中に描く → `pdfViewerRendersInFrame`(PDF ビューアの無い環境、または環境の chromium がアプリを介さない iframe でもビューアを描けない環境では、理由付きの skipped)。見本を押すと画面いっぱいに開き、Esc で閉じる(開いた直後は画面そのものを選び、閉じたら見本へ戻る) → `pdfOpensLarge`。
  大きく開いた画面はエディタと保存HTMLで同じ作り・見た目(題名・閉じるボタン・PDF の枠。1280px・800px・375px。Tab で閉じるボタンへ) → `pdfViewSameInEditorAndSaved`。
  マウスを乗せると幅のバー → `pdfResizeOnHover`。つまみのメニューの「中で読む」(attachmentView: "read")→ `pdfReadInPlace`。中で読むの高さを表と同じ下の端のつまみで変える(viewHeight。
  ダブルクリックで 300px に戻す。保存HTMLにも出る) → `pdfReadHeightAdjustable`。「ファイルとして表示」と Undo
  → `pdfShowAsFileAndUndo`。保存HTMLでも見本・中で読む・ファイル・大きく開く・印刷の囲み → `pdfWorksInSavedHtml`。PDF を出せない環境では一言を出してファイルの
  カード(エディタ・保存HTML) → `pdfUnavailableShowsNote`。図になる・開くときの attachmentView の直し・幅の既定 → `pdfIsFigureAndSanitized`
  - 既知の制限: 上の帯・縮小版の列を消す指定(#toolbar=0&navpanes=0)は Chrome・Edge の PDF ビューアのもの。Firefox などでは帯が出ることがある。
    中で読むの枠の上では、文書ではなく PDF がスクロールする。大きく開いた PDF の中にフォーカスがあると Esc では閉じない(× で閉じる)。
- 動画の添付(v273。形式 0.8.16): その場で再生できる → `videoPlaysInEditor`。マウスを乗せると幅のバーが出て、ドラッグで幅が変わる(選ばなくてよい) → `videoResizeOnHover`。
  Download できる → `videoDownloads`。
  つまみのメニューの「ファイルとして表示」/「動画として表示」・保存に attachmentView・Undo → `videoShowAsFileToggle` `videoShowAsFileUndo`。
  保存した HTML をブラウザで開いても再生できる → `videoPlaysInSavedHtml`。再生できない動画は一言を出してファイルのカード(保存HTMLも同じ。
  文書の中身は動画のまま) → `videoUnplayableShowsNote`。画像も「ファイルとして表示」にできる・動画は図(題名を付けられる)
  → `videoImageAlsoShowAsFile`。開くときの attachmentView の直し → `videoViewSanitizedOnOpen`
  - 既知の制限: 再生できる形式はブラウザで決まる(Chrome・Edge では mp4(H.264・AV1)と webm。H.265・mov・avi・wmv などはファイルのカードに
    なる)。動画は文書の中に入るので、文書がその分(約1.3倍)大きくなる。全体の描き直しでは動画が読み直される(再生中なら止まる)

- 新しい版の Monolio で作られた文書(保存形式の版がアプリより新しい)を開くと、押すまで消えない注意が出る。同じ版では出ない。
  保存し直すと今の版で書く(v228)
  → `formatVersionCompareIsNumeric` `newerFormatWarns` `newerFormatWarningStays` `newerFormatWarningClosesOnClick` `resavedUsesAppFormat` `sameFormatDoesNotWarn`
- 保存形式 2.0 より前(1.0・0.8.x)と版の無いファイルは、2.0 に変換して開き、「保存形式 1.0 のファイルを 2.0 に変換して開きました。保存すると 2.0 の形で書きます」と
  知らせる。「新しい版」の注意は出さない(v312。v309 では開かずに断っていた)
  → `olderFormatOpensConverted`
- 保存形式 1.0 のファイル(1.0 を書く最後のアプリで書いた網羅の見本 tests/fixtures/format1-coverage.html)を開くと、1.0 のアプリが開いたのと同じ意味。
  保存すると 2.0(1.0 の欄が残らない)で、開き直しても同じ意味。同じ文書を 2.0 で書いたものとも同じ。1.0 の色の1つの欄("…_background")は2つの欄になる(v312)
  → `format1ImportMeaningSame` `format1ImportResavesAs2` `format1ImportSameAs2Written` `format1ImportBlockColorsSplit`
- 0.7.0 の `blocks`(1ページに包む)・0.8.0 の題名(先頭ページが Untitled のときだけ manifest の題名)・0.8.8 の manifest の中の図の絵・版の無いファイル(本文の文字を拾う)も
  同じ入口で開ける。2.0 以降(3.0 も)は入口を通らない(v312) → `format1ImportOlderVersions` `format1ImportNotFor2AndLater`
- 開く経路ごとに変換して知らせ、開いただけではファイルを書き換えない: ファイルを選ぶ欄・PWA のファイルの手がかり(保存すると同じファイルへ 2.0 で書く)・
  デスクトップ版の開く・デスクトップ版のリンク先の文書(v312)
  → `format1ImportChooserOpens` `format1ImportChooserResaves` `format1ImportHandleOpensWithoutWriting` `format1ImportHandleSavesAs2` `format1ImportDesktopOpen` `format1ImportDesktopLinked`
- 外での書き換えの見張り: 開いている 2.0 のファイルが外で同じ中身の 1.0 に書き直されても、取り込む書き換えは無い。1.0 のまま段落を書き換えると、その所(と、そこを指す参照の文字)
  だけが提案になる(v312) → `format1ImportWatchSameContentNoChange` `format1ImportWatchEditBecomesOneChange`

- Files欄または上部ツールバーの追加ボタンからファイルを添付できる
- 画像や一般ファイルを本文へドラッグ＆ドロップして、挿入線の位置へ添付できる
- クリップボード内の画像を貼り付けて添付できる
- 添付画像が縦横比を保った本文プレビューとして表示される
- 添付画像の端をドラッグして、縦横比を保ったまま表示幅を20%から100%まで変更できる
- ID に `"` や `<` を含む添付がある文書(細工されたファイル)を開いて保存し直しても、添付はそのまま開け、
  保存HTMLに属性の外へ出る文字は残らない(開いたときに ID を振り直す)
- ブロック・ページ・段組みの id に `"` `]` などを含む文書(細工されたファイル)を開いても、id は安全な形・重複なしに振り直され、
  参照が付け替わる(v159): ブロックを選んで消せる/同じ id だった2つを別々に消せる/グラフは振り直した表を読み続ける/
  段組みは並んだまま幅も変えられる(列の番号の細工も含む)/ページのリンクが辿れる/
  保存したファイルそのものに細工した id が残らない
  (`importedBlockIdsAreSafeAndUnique` `importedChartStillReadsRenamedTable` `importedColumnGroupIsSafeAndIntact`
  `importedColumnLayoutCanBeResized` `importedHostileBlockIsOperable` `importedDuplicateIdBlocksAreSeparate`
  `importedPageLinkFollowsRenamedPage` `savedFileHasNoHostileIds`)
- 本文・グラフ・図に `<script>`・`on*`・`javascript:` リンク・`<img onerror>`・`<iframe>`・`foreignObject` を仕込んだ文書(細工されたファイル)を
  開いても、何も実行されず(開く＝DOMParser で読むだけ・本文は描画時に無害化)、本文にも図にも危険な要素が残らない。無害化しても図そのものは残る
  (`openedHostileFileRunsNothing` `openedHostileFileIsClean` `openedHostileFileKeepsText`
  `savedHtmlHasNoScriptOrHandlers` `savedHtmlKeepsFigures` `openPathHadNoInjectedErrors`。`importSanitizeSuite`。HANDOVER §4.28)
- (v227)細工した文書を開いても: SVG の画像を新しいタブで開いて中のスクリプトがアプリ(保存HTMLならそのファイル)のオリジンで動かない
  (SVG は data: URL で見せる。PNG などは今までどおり見える)/行の種類から画面の枠のクラスを足せない/図表の参照を含む本文 HTML の画像を
  読みに行かない/字下げはマイナス・極端な値が 0〜20 に直り、保存HTMLで本文が消えない/画像の題名の `$` で保存HTMLが崩れない/
  グラフの SVG の塗りの `url(…)` が残らない
  (`hostileTypeAddsNoClasses` `figureRefHtmlNotLoadedLive` `importedIndentNormalized` `imageAttachmentsStillShown`
  `editorSvgImageCannotRunInAppOrigin` `savedHtmlKeepsBlocksAfterBadIndent` `savedImageCaptionDollarKeepsMarkup`
  `savedHtmlImagesShown` `savedSvgImageCannotRunInOrigin` `chartSvgDropsUrlPaint`。`importSanitizeSuite`)
- (v244)ブロックの `type`・`text` が文字列でないファイルを開いても、ほかのページへ移って描画が止まらない(段落・文字列に直る)/
  保存HTMLを `#%` 付きで開いてもページの切り替えが動く/開発用サーバーが `/%` で落ちず、隣の `editor-pwa-…` フォルダを読ませない
  (`brokenValuesPageRenders` `brokenValuesNormalized` `savedHtmlBadHashKeepsPaging` `devServerRejectsSiblingFolder`
  `devServerSurvivesBadPercent`。`importSanitizeSuite`)
- デスクトップ版(Tauri): `write_document`(ダイアログ無しの上書き)は、このセッションでダイアログから開いた/保存したパスだけを上書きできる
  (`src-tauri/src/main.rs` の `AllowedPaths`)。無害化がすり抜けても、任意の場所への書き込みにはつながらない。※デスクトップ版はこの環境でビルドできず自動テスト対象外
- デスクトップ版の保存は置き換え(一時ファイルに書いてから rename。途中で落ちても元のファイルが残る。v275。#200)
  → Rust の `cargo test`(`save_tests`: 置き換えて一時ファイルが残らない・失敗しても元を触らない・目印が変わる)
- Service Worker は正常な応答だけを控えに入れ、誤りの応答・オフラインでは控えを返す(v275。#202)
  → `swCachesOnlyOkResponses` `swKeepsGoodCopyOnServerError` `swServesCopyWhenOffline`
- 消された控えは作り直さない(デスクトップ版は控えを消すが、その画面が閉じるまで SW が動き、あとの読み込みで作り直していた。v323。#284)
  → `swDoesNotRecreateDroppedCache` `desktopDropsServiceWorker`
- デスクトップ版でリンクを開く(v270。#67): 細工したリンク(`http://…/?q=1,<PC のファイル>` など)で PC のファイルが動かない・カンマを含む URL が
  そのままブラウザへ届く → `open_url_keeps_commas_and_runs_no_local_file`(`src-tauri/src/main.rs`。ブラウザが開くので `cargo test -- --ignored`。Windows だけ)
- デスクトップ版で Linux のリンクを開く(v278): GIO が URL を1つの値のまま既定のブラウザへ渡し、ローカルのファイルを動かさない
  → `open_url_gives_the_whole_url_to_the_browser_and_runs_no_local_file`(`src-tauri/src/main.rs`。Linux だけ。代わりのブラウザを使うので毎回流せる)
- デスクトップ版の保存まわり(v281。実機で外から操作。Linux・Windows): 開く・上書き保存・名前を付けて保存(日本語とスペースの名前)・添付の保存・
  リンク先の文書・変更を捨てる確認・外での書き換え(Linux)。Linux で画面を出すと固まっていたのを直した → `src-tauri/linux-save-e2e.mjs`・
  `src-tauri/windows-save-e2e.mjs`(全テストには入らない。手順は HANDOVER §4.44)
- デスクトップ版の CSP(v214): 実機相当の CSP を被せても、アプリが起動し、グラフ・Mermaid・数式が描け、印刷でも CSP 違反が1件も出ない。
  印刷の枠には実行されるインラインスクリプトが無く、保存HTMLの目印(`#document-manifest`)と全ページが残る
  (`cspRendersChartMermaidMath` `cspPrintFrameHasNoExecutableScripts` `cspNoViolations`。`cspSuite`。HANDOVER §4.28)
  ※Tauri の IPC(保存・開く・添付・リンク)の CSP 下での動作は実機で確認済み(v214)。この環境ではビルド不可なので、CSP を変えたら実機で確認
- ブラウザ版の CSP(v217): `index.html` の meta で、exe の CSP から IPC だけ除いた CSP が効く。そのまま開いても、グラフ・Mermaid・数式・印刷で
  CSP 違反が出ず、差し込んだインラインスクリプトは実行されない。exe へ同梱するときは meta が外れる(exe の CSP は tauri.conf.json が正)。
  3か所(tauri.conf.json・index.html・cspSuite)の CSP がそろっている
  (`pwaIndexHasCspMeta` `pwaCspIsExeCspWithoutIpc` `stagedExeIndexHasNoCspMeta` `pwaCspRendersChartMermaidMath`
  `pwaCspPrintFrameHasNoExecutableScripts` `pwaCspNoViolations` `pwaCspBlocksInjectedInlineScript`
  `exeCspMatchesSuite` `exeCspAllowsTauriIpc`。`cspSuite`)

## 窓に落とした文書を開く・落とす場所で決まる動き(v356。Issue #347。HANDOVER §4.84)
- ブラウザ版: 枠(ページの一覧・メニューの帯)へ落とした文書を開く。変更があれば「今の変更は消えます」と確かめ、キャンセルなら今の文書のまま、OK なら開く。
  文書の中へ落とした文書は添付(段の上・下)、題名はいちばん上、本文の下はいちばん下。枠へ落としたほかのファイル・ふつうの HTML・複数のファイルはカーソルの所へ添付。
  カーソルの近くの知らせの文言と、窓を出たら消えること
  (`dropOnFrameOpensDocument` `dropHintSaysOpen` `dropAsksBeforeDiscarding` `dropCancelKeepsDocument` `dropAcceptOpensDocument` `dropOnBodyAttachesDocument` `dropHintSaysAttachHere`
  `dropOnTitleAttachesAtTop` `dropBelowBodyAttachesAtBottom` `dropPlainHtmlOnFrameAttaches` `dropFileOnFrameAttachesAtCursor` `dropSeveralFilesAttach` `dropHintHidesOnLeave`)
- デスクトップ版(Tauri の知らせのまね): 枠へ落とした文書を開き、その場所へ上書き保存する。変更があれば確かめる。本文へ落とした文書と画像は添付で、画像は名前から種類を補う。
  知らせの文言と消えること。HTML の drop は受けない(二重に入れない)
  (`desktopDropOnFrameOpensDocument` `desktopHintSaysOpen` `desktopDropSavesInPlace` `desktopDropAsksWhenDirty` `desktopDropOnBodyAttaches` `desktopDropGuessesType`
  `desktopHintSaysAttachOnBody` `desktopHintHidesOnLeave` `desktopIgnoresHtmlDrop`。`documentDropSuite`)
- Rust: 読めるのはその回に落とされたファイルだけ(`dropped_files_tests`。cargo test)
- ※OS の本物のドラッグは自動テストに無い。exe で `src-tauri/windows-os-drop.ps1` で確かめる

## タブ(複数の文書を開く・窓の切り離しと移動。v357。Issue #356。HANDOVER §4.85)
- 外枠(tabs.html)は空のタブ1つで始まる。打つとタブに変更の印が付き、窓の題名も今のタブのもの。書いてあるタブで開くと、確かめずに新しいタブで開く(元のタブはそのまま)。
  空のタブで開くと、タブを増やさずにそこで開く。Ctrl+Tab・Ctrl+Shift+Tab(文書の中で押しても)でタブを回る。同じファイル(OPFS のファイルの手がかり)は、開いているタブへ切り替える。
  変更のあるタブを閉じるときは確かめる(キャンセルで残る・OK で閉じる)。直に開いた index.html はタブなしで、開くと入れ替える
  (`shellOpensOneBlankTab` `typingMarksTabDirty` `openWhileWrittenOpensNewTab` `openInBlankTabReusesIt` `ctrlTabCyclesTabs` `sameFileFocusesOpenTab` `closingWrittenTabAsks` `plainEditorHasNoTabs`)
- 窓をまたぐ: ほかの窓の帯へ落としたタブは移り(変更の印つき)、Undo の履歴も移る。控えは移した先の1つだけ。窓の外へ出したタブは新しい窓で開き(保存していない変更つき)、
  最後のタブを閉じた窓は閉じる(`dropOnOtherStripMovesTab` `movedTabKeepsUndoHistory` `movedTabKeepsOneDraft` `dragOutOpensNewWindow` `closingLastTabClosesWindow` `noPageErrors`。`tabsSuite`)
- Rust: 保存していない変更の印は窓ごと。切り離した窓へ渡す印は英数字だけ(`tab_window_tests`。cargo test)
- ※デスクトップ版の窓を作る・窓ごとの閉じる確かめ・OS のドラッグは自動テストに無い。exe で確かめる(スキル monolio-exe-check)

## 標準の書体(v431。Issue #387)
- エディタは同梱の Noto(本文 Noto Sans JP・明朝 Noto Serif JP・等幅 Noto Sans Mono CJK JP・数式 STIX Two Math・絵文字 Noto Color Emoji)で描く → `editorUsesBundledNoto`
- 保存 HTML には、使っている書体だけを、使っている字・太さだけ入れる(本文だけの文書に等幅・数式・明朝は入らない。題名の太さ 760 まで入る) → `savedEmbedsOnlyUsedFonts` `savedEmbedsCodeMathEmojiFonts`
- 保存 HTML をブラウザで開くと、埋め込んだ書体で描く(コード・数式も) → `savedHtmlRendersWithEmbeddedFonts`。保存 HTML に書体ごとのライセンスの表記 → `savedFontsCarryLicense`
- 数式はエディタと保存 HTML で同じ位置(数学用の斜体の字も入る) → `mathBlockSameInEditorAndSaved`(mathParitySuite)
- 第三者の表記に書体と HarfBuzz → `licenseNoticeListsStandardFonts`(licenseSuite)
  - 開き直して前に無かった字を書き足し、保存し直すと、その字も書体に入る → `reopenedDocumentEmbedsNewChars`
  (いずれも standardFontsSuite。ほかは書いたスイート)

## PC の書体(v432。Issue #400)
- 標準のほかの書体は PC の書体から選ぶ。「フォントを埋め込む」(ファイルを選んで丸ごと入れる)は無い → `fontFileMenuIsGone`。一覧の「PC のフォント」から付けると「この文書の書体」へ移る → `pcFontListed` `embeddedFontGrouped`(fontPickerSuite)
- 保存すると、その書体で書いた字だけを WOFF で入れる(書いていない字は入らない)。同じ字のまま保存し直すと中身は同じ → `pcFontSavedAsUsedCharsOnly` `resavingSameCharsKeepsFont`
- PC にある書体は、文書の中身ではなく PC の書体で描く → `pcFontNotRegisteredWhenInstalled`
- 添付メニューの「書体の埋め込み…」で書体と大きさを出し、「書体を丸ごと」を選べる。文書ごとの設定 → `fontEmbedPopoverListsFonts` `fullEmbedKeepsAllChars` `fontEmbedSettingIsPerDocument`
- PC に無い書体: 保存されていた字で描き、注意を出す。保存し直しても中身を残す → `missingPcFontWarns` `missingPcFontDrawsSavedChars` `missingPcFontKeptOnResave`
- 前の作りで書体を丸ごと入れた文書は「丸ごと」の設定になり、保存し直しても丸ごと → `legacyWholeFontDocumentIsFull` `legacyWholeFontKeptOnResave`
- 埋め込み禁止の書体(fsType)は入れずに知らせる。一部不可の書体は、使っている字だけでは入れず、丸ごとなら入れる → `restrictedFontNotEmbedded` `restrictedFontWarns` `noSubsetFontNotEmbeddedAsSubset` `noSubsetFontEmbeddedWhole`。「書体の埋め込み…」の窓も同じ判定で見せ、禁止の書体を合計に数えない・窓がスクロールせずに収まる → `restrictedFontShownAsNotEmbeddable` `fontEmbedPopoverFitsWithoutScroll`(v434)
  (いずれも pcFontsSuite。ほかは書いたスイート)
- デスクトップ版は Rust(fontdb)が OS の書体を読む。exe で確かめる(テストは偽の PC の書体を使う。lib.mjs の `usePcFonts`)

## 文字の太さ(W1〜W9。v433)
- 書式バーの「W4 ▼」の一覧は W1〜W9。選んだ字だけがその太さになり、保存形式の `weight` に入る → `weightMenuListsW1ToW9` `weightAppliesToSelectionOnly` `weightSavedAsFormatMark`
- 保存して開き直しても同じ太さ。保存 HTML の本文の書体はその太さまで入る → `weightSurvivesReopen` `savedSubsetCoversWeight`
- 太字の字に W4 → W4(保存形式に太字と太さを重ねない)。太さを付けた字に太字ボタン → W7、もう一度 → W4 → `weightOverridesBold` `boldButtonOnWeightIsW7`
- 手で書いた `weight` は 100 刻みに丸め、太字と重ねない → `weightMarkNormalized`
  (いずれも fontWeightSuite)
