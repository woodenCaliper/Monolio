# 機能テスト用メモ: 開発の土台(ライセンス・版の表示・PWA・デスクトップ版・テストの待ち方・コード全体のレビューの直し)

[FEATURE_TEST_CHECKLIST.md](../../FEATURE_TEST_CHECKLIST.md) の機能ごとの節のうち、この分野のもの(2026-11-02 に文を変えずに移した)。
節の並びは元のファイルの順。どの節がどのファイルにあるかは、FEATURE_TEST_CHECKLIST.md の索引。

## ライセンス表記(v290。Issue #234)

- LICENSE は GPL v3 の全文で、配る場所の写し(editor-pwa/legal/LICENSE.txt)と同じ → `licenseIsGplV3FullText` `licenseCopyForDistributionIsIdentical`
- package.json・Cargo.toml の license が GPL-3.0-or-later → `licenseManifestsSayGplOrLater`
- README に「または それ以降」・著作権表示・無保証・LICENSE へのリンク・ソースの入手方法 → `licenseReadmeStatesOrLaterCopyrightWarrantySource`
- 本体のソースの先頭に SPDX の表記。同梱のライブラリには付けず、元のライセンスのまま → `licenseSpdxOnOwnSources` `licenseVendorCodeKeepsOwnLicense`
- ライセンスのファイルが、ブラウザ版の配り方(Service Worker の一覧・サーバー)とデスクトップ版(stage-frontend)の全部に入っている → `licenseFilesExist` `licenseInServiceWorkerList` `licenseInDesktopStage` `licenseServedToBrowser`
- 第三者の表記が、同梱の Mermaid の版と合っている・バンドルの部品(dompurify など)・Apache の全文・Rust の部品を持つ → `licenseNoticeMatchesBundledMermaid` `licenseNoticeListsBundledParts` `licenseDesktopNoticeListsRustParts`
- 同梱の Mermaid に elkjs(EPL-2.0。GPL v3 と組み合わせられない)が入っていない(npm の配布物を置き直すと赤)。第三者の表記は elkjs を載せず、取り除いたことを書く。作り直しのスクリプトの版が同梱の版と合う → `licenseBundledMermaidHasNoElkjs` `licenseNoticeSaysElkjsRemoved` `licenseMermaidBuildScriptMatchesBundle`
- ELK の並べ方(`layout: elk`・`elk.stress`・`flowchart-elk`)を指定した図も、エラーにならずふつうの並べ方(dagre)と同じ絵で描かれる → `mermaidElkLayoutRendersWithoutError` `mermaidElkLayoutFallsBackToDagre`
- アプリの中(File → ライセンス情報…)で要約と全文・第三者の表記を読める。画面に収まり、Esc で閉じる(1280px・800px) → `licenseInAppDialog1280` `licenseInAppDialog800`
- 保存HTMLの先頭の注釈に、写した Monolio の部分は MIT-0(条件なし)で、文書の中身には及ばず、アプリ本体は GPL のままという表記。Mermaid の表記は図のある文書だけ → `licenseSavedHtmlNoteStatesMit0` `licenseSavedHtmlNoteCreditsMermaidOnlyWithDiagram`
- 既知の制限: ELK の並べ方は使えない(v291 で elkjs を取り除いたため。dagre で描く)。emoji-data.js は出典が不明のため SPDX を付けていない。
  デスクトップ版(exe・Linux)の「ライセンス情報…」と同梱の確認は、この版では実機で確かめていない(ブラウザ版で確認。stage-frontend の出力は確認済み)。

## バージョン表示

- 画面右下に「v1.0.0 · build 293」が小さく常時表示される(v の後ろ = アプリの版、build の後ろ = 内部の通し番号。HANDOVER §4.54)
- アプリの版の正は `document-format.js` の `APP_VERSION` ただ1つ(上げるのは公開のリリースのときだけ)。
  package.json・package-lock.json・Cargo.toml・Cargo.lock・tauri.conf.json は同じ値で、versionSuite が一致を見張る
- 通し番号の実体は `service-worker.js` の `CACHE` 文字列ただ1つで、app 側は起動時に
  稼働中のキャッシュ名(オフラインでも読める)か service-worker.js 自体から読む。
  SW の番号を上げれば表示も自動で揃う(数字がズレる事故を防ぐ)
- 保存HTML(Ctrl+S)には画面のバージョン表示は出ない。代わりに manifest の `formatVersion`(保存形式の版 `1.0`)と
  `generator`(`Monolio 1.0.0`)、`<meta name="generator">`、先頭の注釈に両方の版が入る
- 対応するテスト: versionSuite(`appVersionIsSemver`・`appVersionMatchesPackages`・`badgeShowsAppVersionAndBuild`・
  `savedHtmlHasBothVersions`・`formatVersionIs20`(保存形式 2.0 から。1.0 の頃は formatVersionIs10))、`versionBadgeMatchesServiceWorker`(mathSuite)、
  `exportedMathRoundtrip` 内で保存HTMLへの非混入を確認

## PWA

- ローカルサーバーから起動できる
- Service Worker が登録される
- アプリの基本画面が表示される

## デスクトップ版(exe)

- exe を起動するとエディタ画面が表示される
- `Ctrl+S` でネイティブの保存ダイアログが開き、選んだ場所へ単一HTMLを保存できる
- 2回目以降の `Ctrl+S` は同じファイルへ上書き保存される
- New document のあとは、次の `Ctrl+S` で再び保存先を選び直せる
- ブラウザ版の保存挙動はデスクトップ版の変更に影響されない
- File > Open でネイティブのファイル選択ダイアログが開き、単一HTMLを読み込める
- 開いたファイルが保存先として記憶され、次の `Ctrl+S` で同じファイルへ上書きされる
- 未保存の変更があるときの確認は、ネイティブのメッセージダイアログで表示される

## テストの待ち方(Issue #229 の第1段)
- 時間で決まる動作(Undo のまとまり 1.5 秒・通知 4 秒)は `skipTime`(`page.clock`)で進める。出るのを待つものは `waitUntil`、描画待ちは `nextFrames`。決め打ちの `waitForTimeout` は、スクロールし続ける時間など「時間そのもの」が判定に効くときだけ。
- 例: undoCoalescesTypingBurst(undoGroupingSuite)・noticeAutoHides(noticeSuite)・newerFormatWarningStays(formatWarnSuite)・videoUnplayableShowsNote(videoSuite)。

## コード全体のレビューの直し(v279。#198・#204・#205・#206)
- 表を読むたびに作り直さない・手元の rows に書いた値が消えない・ミラーと古い文書の移行は前と同じ(#198)
  → `tableRowsReadKeepsIdentity` `tableRowsHeldReferenceSurvivesEditing` `tableRowsMirrorFollowsOrigin` `tableRowsMirrorMigrated` `tableRowsOrphanCoveredBecomesPlain` `tableRowsCellKeysCanonical`
- 長い文書の後ろでまたいで選んでも大きさの混在・下線の点灯が正しい・見直しは速く1フレーム1回・ドラッグ選択の予約は1回(#204)
  → `selectionWalkMixedSizeAtDocEnd` `selectionWalkUnderlineAtDocEnd` `selectionWalkFastAtDocEnd` `selectionWalkCoalescedPerFrame` `selectionWalkDragSyncOncePerFrame`
- 描き直し1回で番号・行き先を数えるのは1回・提案の索引・ロックの確かめは2回まで・変換で文書全体を文字列にしない・題名の打鍵はフレームで1回(#205)
  → renderShareSuite
- つまみ(段組みの幅・画像の幅)を押しただけでは Undo を積まない・最後が目次/ページでも下を押すと段落を足す・データベースの列のメニューが下の端で上に出る(#206)
  → ruleUnifySuite
- 大きな表(1500 行)で、同じ終点のドラッグ・行の入れ替え・絞り込み・全画面のスクロール・複数行の挿入削除・セルの移動の手間が小さく、結果は前と同じ(v280。#203)
  → bigTableOpsSuite

## コード全体のレビュー(2回目)の直し(v282。#212〜#228)
- 保存の途中の編集は変更ありのまま・保存は一度に1つ・開く失敗で見張りが止まらない・名前を付けて保存の失敗が見える(#212〜#215) → saveFlowSuite
- 動画・PDF を選んでも再生・読む位置が戻らない・ページを替えても添付を作り直さない・同じファイルは1つ・base64 は速い1つの変換(#216・#218・#221・#222) → attachViewSuite
- 保存のたびに添付をハッシュし直さない・保存HTMLは添付を必要なときに読む・大文字の sha256 も出る・印刷の枠に添付の中身を入れない(#217・#219・#220) → attachHashSuite
- Mermaid の図・二重の描き直し・グラフの描き直しが1回(#223〜#225) → redrawCountSuite
- 検索の色付け・Undo の控えの大きさ・フォントの読み直しと残り(#226〜#228) → searchUndoFontSuite

## 文字を描く層(Linux のデスクトップ版で文字が太く見えない。v371。Issue #384)
- 本文・欄・メニューの文字が、焦点の有無・スクロールの有無で太さが変わらない・見出しが二重の太字に見えない(WebKitGTK。サブピクセルの設定の Ubuntu)。手での確かめ方は HANDOVER §4.90
- sticky・fixed の部品は z-index が正 → `stickiesPaintAboveBodyInEditor` `stickiesPaintAboveBodyInSavedHtml`
- スクロールする箱の中の文字の下に、箱の内側の不透明な背景がある → `scrolledTextHasOpaqueBackdropInEditor` `scrolledTextHasOpaqueBackdropInSavedHtml`
- 本文を包む箱で、位置の指定と切り抜きを重ねない → `bodyTextHasNoClippingPositionedBoxInEditor` `bodyTextHasNoClippingPositionedBoxInSavedHtml`
- (いずれも textPaintLayerSuite。エディタは欄・メニューを開いた状態と 800px、作図の画面(開いた・設定欄・道具のメニュー・図形の文字を直す・800px の帯に入らない書式・あふれたコードの誤り。`textPaintLayerDiagramEditorChecked`)、保存HTMLは同梱の見本・保存し直した見本・ページの多い文書を 1280/800px)
- index.html・tabs.html が読むファイルが、SW とデスクトップ版の同梱の両方にあり、2つの一覧が同じ → `loadedFilesAreShipped`(appSplitSuite)

## 最近使ったファイル(v429。Issue #380)
- デスクトップ版では、ファイル メニューの「最近使ったファイル ›」に乗せると右に一覧が出て(→ で入り ← で戻る)、押すと開く。見つからないファイルは知らせを出して開かない。「一覧を消す」で消える。ブラウザ版では出さない
  → `recentMenuListsFiles` `recentItemOpensDocument` `recentMissingFileWarns` `recentClearEmptiesMenu` `recentMenuHiddenInBrowser` `recentSubmenuKeys`(recentFilesSuite。Rust の側はコマンドを模す)
- Rust の側(一覧に入る・再起動しても残る・一覧に無い場所は開かない)は exe で確かめる(HANDOVER §4.91)
