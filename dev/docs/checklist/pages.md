# 機能テスト用メモ: 複数ページと、外での書き換えの取り込み

[FEATURE_TEST_CHECKLIST.md](../../FEATURE_TEST_CHECKLIST.md) の機能ごとの節のうち、この分野のもの(2026-11-02 に文を変えずに移した)。
節の並びは元のファイルの順。どの節がどのファイルにあるかは、FEATURE_TEST_CHECKLIST.md の索引。

## 複数ページ(Step 2: 実体とナビゲーション)

- `/page` で子ページを作り、その位置にページへのリンクが残り、新しいページへ移る
  (「設計メモ /page」と打てば題名は「設計メモ」)
- **左のページ目次**: 親の下に子を字下げして全階層を常に表示。**今いるページは強調**
  (複数の場所に出ていればそのすべて)。☰ で畳める。狭い画面(900px 以下)ではオーバーレイで、既定は閉じている
  (閉じているときは ☰ が常に見えて押せる。開いたオーバーレイは**外側のタップか Escape で閉じる**)
- **目次の幅は右端の境目をドラッグで変えられる**(v199。160px〜600px か画面の半分。ダブルクリックで 240px、←/→ でも)。
  幅は次に開いたときも覚えている。名前が「…」で切れているときは、マウスを乗せると全文が出る。保存HTMLの目次も同じ(幅は覚えない)
  → `pageTreeWidthSuite`
- **右の欄(提案・コメント・文書チェック・操作ガイド)とグラフの設定の欄も、左の縁の境目で幅を変えられる**(v427。DESIGN_PRINCIPLES P29)。
  右の欄は 4つで1つの幅(240px〜720px か画面の半分)で、本文の右の余白も同じだけ広がる。グラフの設定は 220px〜560px か画面の 45%。
  ダブルクリックで元の幅、←/→ でも。幅は次に開いたときも覚えている。欄が本文の下に回る狭い画面では境目を出さない
  → `paneResizeSuite`(作図の設定の欄は `diagramImageEditSuite`)
- **いま読んでいる所の見出し**(v205): スクロールで見出し1〜3が上へ隠れると、ツールバーの下に「見出し1 › 見出し2 › 見出し3」が1行で出る。
  一部でも見えている見出しは載せない・見出し4/5も載せる(v360。Issue #363)・長い名前は「…」で1行・押すとその見出しへ戻る。
  トグル見出しは名前の前に ▼(開いているものだけ)。▼ を押すと閉じて、その見出しへ戻る(Undo で開く。名前を押したときは閉じない)。View → Sticky headings で入/切(覚える)。
  保存HTMLにも同じ帯(見出し1〜3がある文書だけ。印刷には出ない) → `headingPathSuite`
- **本文の幅**(v260): 表示 → 本文の幅… の窓のスライダーで変える(標準 920px。600px〜画面いっぱい)・「標準に戻す」「画面いっぱい」・開き直しても覚える
  (この画面の好み。localStorage)・保存した HTML には入らない・Esc と外のクリックで閉じる
  → `contentWidthDefaultIs920` `contentWidthSliderChangesAndRemembers` `contentWidthFullAndReset` `contentWidthPopoverCloses` `contentWidthNotSaved`
  - 帯より長い見出し1つや、ごく短い親の下の長い見出しでも、帯の右端からはみ出さない(v224。書体の幅によらず確かめる)
    → `headingPathStaysOneLine` `headingPathLongAloneFits` `headingPathShortParentFits` `savedHeadingPathLongAloneFits` `savedHeadingPathShortParentFits`
  - ページの場所の行(「… › 親 › 自分」)も、長い題名で行の右端からはみ出さず「…」で詰まる(v224。エディタと保存HTML)
    → `pagePathLongTitleStaysInRow` `savedPagePathLongTitleStaysInRow`
- 目次のページ名・本文のページリンクを押すと、そのページへ移る
- **題名は各ページが独立して持つ**。画面上部の題名欄は今いるページの題名を編集し、ほかのページの題名は変わらない。
  保存ファイルの名前(`<title>`・ファイル名)は**先頭ページの題名**になる
- **ページを移っただけでは未保存にならない**(開き直しても破棄の確認が出ない)
- **ページの戻る/進む**(ツールバー左端の ← / → ボタン。キーボードやマウスの戻るボタンには割り当てない)
  - A→B→C と移って 戻る×2 で A、進むで B。戻った状態で D へ移ると、進むは押せなくなる
  - 戻る/進むで来たページは、最後に見ていた位置(スクロール・キャレット)に戻る
  - 戻る/進むでは未保存にならず、Undo の履歴も増えない。Undo でページが切り替わっても移動の履歴には積まない
  - ただし Undo で切り替わった先に合わせて「戻る/進む」の位置も動く: A 編集 → B → Undo(A 表示)→ 進むで B へ行ける。
    今いるページを削除 → Undo でそのページへ戻ったら、戻るはちょうど1つ前のページへ行く(飛ばさない)
  - ファイルを開く・新規作成で移動の履歴は空になる(戻るが押せない)。行き先が無いボタンは薄く表示され押せない
- A を編集 → B へ移動 → **Undo で A に戻って変更が消える**。そのあと B へ移って **Redo すると A に戻って変更が戻る**
- ページ作成を Undo すると、ページが消えて先頭ページへ戻る
- 保存して開き直すと、全ページとリンクが残る。**ページ B を見たまま同じファイルを開き直すと、先頭ページで開く**
- **目次には、どんなリンク構造でもすべてのページが1回以上出る**
  - **ルートは先頭ページだけ**。先頭ページから辿れないページ(どこからもリンクされないページも)は「未分類」に出る
  - 目次の最上位は先頭ページ(ホーム)1つで、その下に階層が出る
  - 未分類の中は、未分類の中でどこからもリンクされないページが頭になり、その下に子が出る
  - 未分類の中の循環ペア(P↔Q)は頭が1つだけ(相手はその下。戻りのリンクは薄い字の葉で出る)
  - 親が2つあるページは両方の下に出る(2回目は中を開かない)
  - 同じページの中に同じ子ページへのリンクが2つあっても、目次ではその親の下に1回だけ出る
  - 自己リンクだけのページ・外から切れた循環ペアも「未分類」に出る(目次から消えない)
  - **先頭ページは常にルート**(子からリンクし返されても「未分類」に入らない。文書の入口を見失わないため)
- ページブロックを本文から消しても、ページ自体は消えない(目次に残る。消せるのは目次の「削除」だけ)
- **ページの削除**(目次のページ名の横の ⋯、または右クリック →「削除」)
  - **先頭ページには ⋯ が出ず、右クリックしてもメニューが出ない**(削除できない)
  - 確認ダイアログが出る: 「このページを削除しますか(子ページ K 件は未分類に移ります。
    他のページの N 箇所のリンクも取り除かれます)」。K は先頭から辿れなくなるページの数(ほかの親から辿れる子は
    数えない)。K=0 なら前半、N=0 なら後半は出ない。**キャンセルすると何も変わらない**
  - **子ページは消えない**(先頭から辿れなくなった子は「未分類」に出る。ほかの親があればそのまま)
  - 削除したページへのリンクは**全ページから**消える。リンクの下に字下げしてあった本文は残る
  - 今いるページを消すと、移動の履歴で1つ前のページへ移る(無ければ先頭ページ)。「戻る」と同じ扱いで、
    消したページは進む側に残る(削除中は進むで飛ばされる)。Undo のあと、別ページへ戻ってから進むでそのページへ行ける
  - **Undo 1回**でページ・リンク・添付がすべて戻り、消したページへ戻る。添付も開ける
  - 戻る/進むは消したページを飛ばす。Undo でページが戻れば、また辿れる
  - 検索バーを開いたまま消しても、検索結果が消えたページを指したまま残らない
  - 狭い画面(目次がオーバーレイ)でも ⋯ のメニューは目次の上に出て押せる。押しても目次は閉じない
- 同じファイルを2回続けて開けること(以前は2回目が無反応だった)
- **Step 1 の版(形式 0.8.0)で保存したファイルを開いても題名が残る**(題名欄と目次に本当の題名が出て、
  保存し直しても消えない)。保存形式は 0.8.1 になる

## 保存HTMLの複数ページ(Step 4)

- 2ページ以上の文書を保存したHTMLを開くと、**最初は先頭ページだけ**が見え、左にエディタと同じページ目次
  (全階層・今いるページの強調・未分類)が出る
- 目次のページ名・本文のページリンクを押すとそのページへ切り替わる。左上の ☰ ← → はエディタと同じ
  (← → は戻る/進む。行き先が無ければ押せない)
- 狭い画面では目次がオーバーレイになり、☰ で開く。外側のタップ・Escape・ページを選ぶと閉じる
- **スクリプトが動かない環境**(スクリプト無効・一部のプレビュー)では、全ページが縦に並ぶ従来の表示のまま読める。
  目次は本文の上にリンクの箱として出て、押すと縦に並んだそのページへ飛ぶ(← → のバーは出ない)
- ページの題名に `<img src=x onerror=…>` のような文字列があっても、保存HTMLではそのまま文字として出る(実行されない)
- **印刷すると全ページ**が出る(2ページ目以降は改ページ。PDF として保存も同じ)。目次と ← → は印刷されない
- **1ページの文書を保存したHTMLは従来と同じ**(目次もボタンも出ない)
- ブラウザで保存HTMLを直接開いて(file://)動く
- 対応するテスト: `portableTreeMatchesEditor` `portableShowsFirstPageOnly` `portableTreeAndLinkSwitchPages`
  `portableBackForward` `portableRuntimeHasNoErrors` `portableNarrowTreeIsOverlay` `portableWorksWithoutScript`
  `portableSinglePageUnchanged` `portableEscapesPageTitles` `portablePrintsEveryPage` `portableSinglePageMatchesStep3Output`

### 複数ページの暫定挙動

- なし(Step 5 まですべて入った。v145)

### ページのロック(v178。Issue #6)

- 題名の横の鍵のボタン、または目次の「⋯」メニューの「ロック / ロック解除」で付け外しする(パスワードは無い。誤って書き換えないためのもの)
- ロック中のページは、ロックを外すまで編集できない: 本文と題名の入力、ブロックの追加・削除・移動・種類の変更、書式の変更、貼り付け、
  表・グラフ・数式の編集、ToDo のチェック、置換(ほかのページは置き換わる)、Undo / Redo でロック中のページの中身を変えること、ページの削除
- ロック中もできる: 読む・選んでコピー・検索・トグルの開閉・リンクでの移動・保存
- ロック中は、つまみ・表の取っ手・画像の操作を出さず、書式・数式・色・添付の道具を無効にする。目次のそのページに鍵の印
- 編集しようとしたときは、画面下に「このページはロックされています…」と少しの間出す
- 何かの経路で中身が変わっても、ロックした時点の中身へ戻す(安全網。トグルの開閉は除く)
- ロックはファイルに保存され(形式 0.8.2 の `pages[].locked`)、開き直してもロックのまま。旧いファイルはロックなしで開く
- ロックの付け外しは Undo の対象にしない
- ロックしても本文の並び(幅・位置)は変わらない(つまみの列は見えなくするだけ)
- 対応するテスト: `lockButtonLocksPage` `lockKeepsLayout` `lockedPageDisablesTools` `lockedPageIgnoresTyping` `lockedPageShowsNotice` `lockedPageIgnoresPaste`
  `undoKeepsLockedPage` `lockedPageAllowsSelection` `lockedPageAllowsToggle` `lockSafetyNetRestoresContent` `replaceSkipsLockedPage`
  `lockIsSavedInFile` `lockSurvivesReopen` `oldFileOpensUnlocked` `pageMenuLocksPage` `lockedPageCannotBeDeleted` `unlockAllowsEditing`

### 図表の題名と番号(v191。形式 0.8.3)

- 表・グラフ・画像のブロックのメニューの「題名を付ける」で題名の欄が出て、そこへ移る。打つと「表n:」「図n:」の番号が付く
  (グラフと画像は「図」。題名の無いものには番号も付かない)。「題名を外す」で外せる。空のまま欄を離れると外れる
- 番号はページごとに 1 から(v353。Issue #349。以前は文書全体の通し)。並べ替え・追加・削除・別のページへの移動で振り直される
- 別のページの表・図・見出しを指す参照の印は「ページ名 › 表1」(同じページなら「表1」だけ)。エディタ・保存HTML・印刷・Markdown の書き出しで同じ
  (印の文字は document-format.js の referenceTargetsForPage で、印を置いたページから見た形にする)
- 表の題名は表のすぐ上(上のブロックより下の表に近い)。セルを編集している間だけ、題名と表のあいだに列の記号 A・B・C が出る(題名が上へずれて場所を空ける。表は動かない)。図の題名は図の下。画像の題名は画像の寄せ(左・中央・右)に合わせる
- 題名の無い表の左上の呼び名は「(表 n)」(このページの中の順)。題名のある表は題名の行が呼び名を兼ねる
- グラフの設定欄の表の一覧も同じ呼び名(題名のある表は「表n: 題名」)
- 保存HTML・印刷・コピーした HTML にも同じ番号で出る。題名は文字のまま(HTML として解釈しない)。ロック中は題名を編集できない
- 対応するテスト: `untitledTablesShowParenLabel` `menuAddsCaptionAndFocuses` `tableCaptionNumbered` `tableCaptionAboveTable` `tableCaptionHugsItsTable` `columnLettersBetweenCaptionAndTable` `editingDoesNotMoveTable` `captionReturnsAfterEditing`
  `figureCaptionsNumbered` `figureCaptionsBelow` `renumberAfterMove` `emptyCaptionRemoved` `undoRestoresOrderAndNumbers`
  `numbersAreDocumentWide` `savedHtmlShowsNumbers` `savedCaptionPlacement` `captionsRoundTrip` `captionIsEscaped`
  `lockedCaptionDisabled` `chartPaneUsesTableLabels`(位置の一致は layoutParitySuite)
- 編集している間も触っていない題名と同じ段落・幅・折り返し(横にスクロールしない。表・グラフ・Mermaid・中央寄せの画像、1280px・800px。v319)。Enter・Esc で終える・貼った改行は空白・Undo・欄の中のキーとドラッグは欄のもの: `captionEditSameBox1280_*` `captionEditSameBox800_*` `captionEditOneLine` `captionEditUndo` `captionEditKeysStayInField`
- 既知の制限: 本文の検索・置換は題名を対象にしない

### 本文の中の図表の参照(v198。形式 0.8.6)

- 本文で「/参照」を選ぶと、題名の付いた表・図の一覧(文書全体。別のページのものは「ページ「…」」と添える)が出る。
  選ぶと「/参照」が消えて「表n」「図n」の印が入り、そのまま続けて打てる
- 印が持つのは行き先の id だけ。番号は描くたびに数える(並べ替え・題名の付け外しに追従)。行き先が無い(消えた・
  題名を外した)ときは赤い「参照先なし」。Undo で戻る
- 印を押すと行き先へ移る(別のページなら切り替える)。置換しても印の文字は変わらない
- 番号が変わると、検索・目次・保存HTMLの目次も今の番号を使う(v213。`syncFigureRefTexts`)。ロック中のページに印があっても、
  ほかのページで番号が変わる編集はふつうにでき、Undo もできる(ロックは印を id だけで比べる。`lockBlockKey`)
- 保存HTMLでは題名の段落(id="fig-…")へのリンク。別のページの表・図でも、押すとそのページへ切り替わる。細工した id は使わない
- 対応するテスト: `slashOffersReference` `referenceListShowsCaptionedFigures` `referenceInsertedAsChip` `referenceFollowsRenumbering`
  `referenceShowsMissing` `undoRestoresReferenceTarget` `chipClickJumpsToTarget` `replaceLeavesChipIntact` `savedReferenceIsLink`
  `savedReferenceStoresIdOnly` `savedReferenceSwitchesPage` `unsafeReferenceIsNeutralized`
  `searchFindsCurrentNumber` `tocShowsCurrentNumber` `savedTocShowsCurrentNumber` `lockedPageRefAllowsRenumbering`
- 既知の制限: 開いたファイルのブロックの id を振り直したとき(細工した id のときだけ)、その id への印は付け替えない(「参照先なし」になる)

### 見出しに番号・見出しへの参照(v218。形式 0.8.8)

- View →「見出しに番号」(✓ で入。コマンドパレットにも同じ項目)。**文書の設定**で保存される(manifest の `settings.headingNumbers`。
  入のときだけ書く)。既定は切。0.8.7 以前のファイル・おかしな値は切で開く。切り替えは Undo の1手で、変更あり(dirty)になる。
  ページの中身は変えないので、ロック中のページを見ていても切り替えられる
- 入なら見出し1〜3(トグル見出し1〜3も)に「1」「1.1」「1.1.1」。見出し4・5には付けない。数え方は図表の番号と同じ
  ページごとに 1 から(v353。Issue #349。ページの中の並び。閉じたトグルの中の見出しも数える)。上の段が無いまま下の段が来たら
  上の段は 0(見出し1の直下の見出し3は「1.0.1」、最初の見出し1より前の見出し2は「0.1」。Word の多段階リスト・LaTeX と同じ)
- 番号は見出しの文字ではない: block.text に入らない・検索に当たらない・選べない・キャレットが入らない(エディタは
  `data-heading-number` を ::before で描く)。並べ替え・削除・段の変更・ページの移動で振り直される
- 番号はエディタの見出し・目次ブロック・見出しの道筋の帯・保存HTML(`<span class="heading-number">`。目次は `.toc-number`)・
  印刷に出る。切の文書の保存HTMLは番号も CSS も設定の項目も出ない(形式の版の文字だけ変わる)
- 「/参照」の一覧に「見出し」のまとまり(文書全体の見出し1〜5。別のページのものはページ名を添える)。表・図は「表・図」のまとまり。
  印は図表と同じ `span.figure-ref`(行き先の id だけを持つ)で、文字は「番号 名前」(番号が切・見出し4・5は名前だけ)。
  番号・名前の変更に追従し(打っている見出しのキャレットは動かない)、見出しでなくなる・消えると「参照先なし」。押すと見出しへ移る
  (別のページへも)。保存HTMLでは見出し(`#block-…`)へのリンクで、別のページの見出しなら押すとそのページへ切り替わる
- 見出しの名前には、見出しの中の参照の印の文字を入れない(自分や互いを参照しても名前が伸びない)
- ロック中のページに見出しへの参照があっても、ほかのページの番号・名前が変わる編集はふつうにでき、Undo もできる(`lockBlockKey`)
- 対応するテスト(headingNumberSuite): `headingNumbersOffByDefault` `numberingRule` `headingRefTitleExcludesChips` `offOutputHasNoNumbers`
  `oldFileOpensWithNumbersOff` `openedFileStartsOff` `toggleShowsNumbersInEditor` `toggleMarksDirtyAndChecksMenu` `editorTocShowsNumbers`
  `numbersNotInTextOrSearch` `numberingIsDocumentWide` `stickyBarShowsNumbers` `referenceMenuListsHeadings` `headingRefInserted`
  `headingRefAcrossPagesShowsNumber` `headingRefFollowsTitleEdit` `renumberOnLevelChange` `renumberOnDelete` `renumberOnReorder`
  `headingRefShowsMissing` `headingRefRestoredByUndo` `headingRefClickJumps` `savedHtmlHasNumbers` `savedManifestHasSetting`
  `savedHeadingRefIsLink` `savedStickyBarShowsNumbers` `savedHeadingRefSwitchesPage` `reopenedFileKeepsNumbers` `printShowsNumbers`
  `headingRefWithoutNumbersShowsTitle` `toggleIsOneUndoStep` `lockedPageHeadingRefAllowsRenumbering` `noPageErrors`
- 既知の制限: 番号の書式(「1.」「第1章」など)・始まりの番号・見出し4・5の番号は選べない。古い版の Pagelith で開くと
  見出しへの参照は「参照先なし」に見える(印と id は残るので、新しい版で開き直せば戻る)

### 不具合探しで直したもの(v213)

- 保存: 本文などに `</SCRIPT>`・`<!--<script>` があっても保存したファイルが開け、保存HTMLで文字がスクリプトとして動かない
  (manifest の JSON の `<` を `\u003c` にする)。テスト: saveEscapeSuite
- グラフ・表の式: 小さい値(1e-12 など)の目盛りで落ちない・描けないグラフがあっても文書は開ける・式の極小/極大の値を
  有効数字で出す・ヒストグラムの区間は 1000 まで。テスト: chartNumberEdgeSuite
- グラフ: 画面に出ていないグラフ(閉じたトグル・別のページ)も、保存・印刷の前に今の表で描き直す。テスト: chartStaleSvgSuite
- 編集: 置換が数式・コードのチップの中のソースを置き換える・スラッシュコマンドは打った「/…」だけを消して書式を残す・
  文字のあるブロックで区切り線/改ページ/表/目次/グラフを選ぶと下に新しいブロックを入れる。テスト: replaceInChipSuite・slashConvertSuite
- 中の不具合(同じ v213): 行頭の Markdown 変換とスラッシュメニューはキャレットの位置で判定・チェック済み ToDo の先頭の Enter・
  子を持つ親の直後への挿入/移動で子を奪わない・段組みの列をまたがない(markdownLineStartSuite・slashMenuTrailingSuite・todoEnterStartSuite / blockTreeEditSuite)。書式付き1行の
  貼り付けは画面と保存が同じ・検索欄でも Ctrl+S/O/P・題名の変更は Undo の1手(richPasteSuite・searchInputShortcutSuite・titleUndoSuite)。ロック中のページに関わる削除は
  断る・グラフの範囲が表の行列に追随・結合の文字の二重/色の消失・行列削除時のエラー(pageLockDeleteSuite・chartFollowTableSuite・tableMergeDeleteSuite)。表のセル範囲の
  コピー/切り取り/削除と TSV の貼り付け(cellRangeClipboardSuite。切り取りは v246 から貼ったときに移す。tableCutSortSuite)
- 低の不具合(同じ v213): Undo の単位・選択+Enter・コード類で /参照 を出さない・置換の件数(enterUndoKeysSuite・figureRefSlashSuite・replaceAllCountSuite)。目次の追随と
  インライン描画・360px の検索バー・#見出しで別ページを開く・本文の無いページ(tocFollowSuite・pageOpenSuite・searchBarNarrowSuite)。0x10 は文字・目盛りの文字・
  全角「＝」の式(読めるときだけ式)・連番の小さい値(numberTextSuite)
- 既知の制限: 全角「＝」の判定は構文と関数名だけ(「＝Z99」のような範囲外の参照は式として 0)。印の中の一致は検索では数えるが置換しない
- 既知の制限: 範囲を選んだあとセル内の文字を選んでも Ctrl+C は範囲のコピー。TSV の貼り付けで足す行数に上限は無い
  (「上へ移動」でトグルの中に入る・後ろへのドロップの線のずれは v221 で直した)
- 既知の制限: 1e17 付近の幅の狭いデータでは目盛りの文字が同じに見える(有効数字2桁)。±1e308 のような値は棒が描かれない
  (落ちずに開けるところまで)。連続データの自動入力(`formatFillNumber`)には 1e-10 の丸めが残っている

### 不具合探し第2弾と速さ(v221)

- 細かい点: 「上へ移動」は子を持つ親の前へ(子にならない)・後ろへのドロップの線は実際の行き先に出る・まとめ移動も子を奪わない・
  スラッシュメニューはキャレットが「/…」を離れたら閉じる・コード類で候補の無い「/…」は Enter を取らない。テスト: blockMoveDropSuite・slashMenuCloseSuite
- 日本語入力: つまみのメニューの検索欄で変換が壊れない・書体/サイズを選んだ直後の変換で1文字目が重ならない・変換1回 = Undo 1手
  (Esc で取り消したら何も残さない)・変換中の Enter / Esc を全体の処理が拾わない・表のセルの全角数字は数・スラッシュメニューと
  コマンドパレットで全角英数字と日本語名が当たる・「/参照」の一覧中の入力位置・日本語の文中では「/参照」の前後に空白を残さない
  (「結果は表1に示す」)・全角空白だけのリスト項目の Backspace。テスト: japaneseInputSuite
- 画像・添付・フォント: 印刷・PDF で画像と埋め込みフォントが出る・添付の読み込み中にページ/文書を切り替えても元の所へ入る
  (文書が替わったら入れない)・ロック中のページには入れない・使われていない添付は保存の前に外す・入力欄への画像の貼り付けは
  添付しない・子を持つ親への添付は子を奪わない・読めない添付は外して開く(開けなかったら前の文書のまま)・フォント名の「,」と
  総称名・拡大表示中のキーは本文を変えない。テスト: attachmentFilesSuite
- 速さ: Undo の履歴は添付の中身を写さない(20MB の添付で1手 +53MB → ほぼ 0。undoMemorySuite)・表の計算は1回の通しで行を
  1回だけ整え、セルの結果を控える(100×20 の表を開く 37秒 → 0.45秒。tablePerfSuite)・セルの入力は1フレーム1回で、その表を読む
  グラフだけ描き直す・本文の並びは grid をやめて flow-root(見た目は同じ)・見出しの帯/目次/グラフのコード/すべて置換の
  打鍵の負担を減らした(typingPerfSuite)
- 既知の制限: セルの入力のあと、次のフレームまで他の式とグラフは古い表示(保存・印刷・セルを離れたときは計算し直す)
  (Enter・Backspace・Undo でページ全体を描き直していたのは v225 で直した)

### 構造の編集の部分の描き直し(v225)

- 構造の編集(Enter・行頭 Backspace / 行末 Delete の結合・Tab / Shift+Tab・行頭の Markdown・スラッシュメニュー・つまみのメニューの
  変換/上へ/下へ/複製/削除/題名を外す・ドラッグ・ブロックの貼り付け・トグルの開閉・段組みの中の Enter・Undo / Redo)のあと、本文の
  画面は丸ごと描き直したときと同じ(番号付きリストの番号・見出しの番号・目次・表と図の番号と参照の印・グラフが読む表・段組み・
  トグルの開閉・ロックしたページ)。変わっていない行は作り直さない(遠くのグラフの絵・表・数式は同じ要素のまま)
- テスト: partialRenderSuite。手順ごとに `partialRender…` の1つ(丸ごと描き直した結果と同じ、かつ行の多くが同じ要素のまま残った =
  部分の描き直しを通った。どちらが崩れたかは証拠 `partialRenderEvidence` の same・keptEnough で分かる)。手順は EnterAtEnd・EnterUndo・EnterRedo・EnterSplit・SplitUndo・BackspaceMerge・
  MergeUndo・DeleteMerge・DeleteMergeUndo・TabNumbered・ShiftTabNumbered・TabUndo・MarkdownHeading・MarkdownHeadingUndo・
  SlashHeading・SlashHeadingUndo・MenuConvertHeading・MenuConvertUndo・MenuMoveDown・MenuMoveUp・MoveUndo・MenuDuplicate・
  MenuDelete・DeleteUndo・CaptionRemove・CaptionRemoveUndo・ChartSourceChange・ChartSourceUndo・DragDrop・DragUndo・BlockPaste・
  PasteUndo・ToggleOpen・ToggleClose・ToggleUndo・ColumnEnter・ColumnUndo・LockedToggleClose
  (例: `partialRenderTabNumbered`)。ほかに
  `partialRenderSelectionMarksMovedBlock` `partialRenderLockedPageStaysReadOnly` `partialRenderKeepsFarRowsOnEnter`
  `partialRenderKeepsFarRowsOnUndo` `partialRenderKeptRowHandlersWorkAfterUndo`(Undo の後も残した行の ToDo のチェックが文書に効く)
  `partialRenderRebuildsRowChangedInPlace`(描いた後に DOM を書き換えた行は作り直す) `partialRenderRowInsertRestylesLocally`
  (行の出し入れで全行のスタイルを計算し直さない) `partialRenderEnterOn5000IsFast` `partialRenderUndoOn5000IsFast`
  `partialRenderKeyHandlingOn5000IsFast` `partialRenderEnterOnMixed1000IsFast` `partialRenderNoPageErrors`
- 既知の制限: 行の多いページでは、行を1つ入れるだけでもブラウザの1フレームの処理に時間がかかる(5000 ブロックで 0.15〜0.2秒。
  HANDOVER §4.30)。段組みの中の1行が変わると段組みごと作り直す。目次は描き直しのたびに作り直す

### エディタと保存HTMLの見た目(v190。P7)

- 同じ文書をエディタと保存HTMLで開くと、ブロックの種類ごとに本文の位置(左右・上下の間隔)・文字の大きさ/太さ/行の高さ/色・
  記号(点・番号・箱・三角)の位置・長い段落の折り返し・表/グラフ/数式/目次/ページリンク/添付/画像/段組み/区切り線の位置と大きさが
  そろう(差は 1.5px 以内。箱は 2px 以内)
- 題名は本文より 50px 左に出る(エディタ・保存HTMLとも。印刷では本文の左端)。ユーザー決定
- 済んだ ToDo は灰色で取り消し線(エディタ・保存HTMLとも)。エディタの箱は OS 標準のチェックボックスではなく、保存HTMLと同じ図形。ユーザー決定
- グラフのコードの帯は、グラフの上(エディタと同じ順)
- エディタの表の上の「表 n」は編集用の印なので、保存HTML・印刷には出さない(間隔だけそろえる)。ユーザー決定
- 保存HTMLの画像の名前とダウンロードのボタンは、マウスを乗せたとき・フォーカスしたときに出る(エディタは選んだときに出る)
- 対応するテスト: `parityTextPositions` `parityFonts` `parityMarkers` `parityBoxes` `parityLineWraps` `parityTitle` `parityCheckedTodo` `parityToggleNestedIndent`(トグルの中の入れ子も1段ごとに 28px。#132) `parityTableCellNewline`(セルの中の改行。#136)
  (ずれがあると `parityEvidence` に「どの文字・どの箱が何 px ずれたか」が出る)

### 本文の見た目の正は1つ(v286。Issue #201)

- 色・寸法・書体の値は document-style.js のトークン(`--doc-…`)だけ。エディタも保存HTMLも同じ値を使い、同じ部品(書式の印・データベースの札・
  グラフの絵など)は同じ規則の文を使う。style.css と document-format.js に本文の色を直に書かない
- 本文の書式の無害化(残す書式・書体の目印・コードの中身・行き先の無い参照)はエディタと保存HTMLで同じ決まり
- 対応するテスト(documentStyleSuite): `portableCssUsesTokensOnly` `savedHtmlCssComesFromDocumentStyle` `editorUsesSameTokens`
  `styleCssHasNoPaletteLiterals` `formatHasNoPortableCss` `noDuplicatedFunctions` `sanitizerRulesShared` `documentStyleIsShipped`
  (理由は `documentStyleEvidence`。直書きの色は「→ var(--doc-…)」の形で出る)

### 文の中の部品と色をエディタと保存HTMLで1つの形に・本文の CSS を絞る(v314。render-unify ①。Issue #287)

- 参照・ブロックへのリンク・ページへのリンク・日付・インラインコード・インライン数式・リンク・文中の色は、エディタ(画面・`block.html`)と保存HTMLで同じ HTML
  (`a.figure-ref[data-ref]`・`time.date-mention[datetime]`・`code[data-code]`・`a.doc-link`・パレットの色は `c-…`・`bg-…`)。エディタは
  contenteditable=false・spellcheck・title を足すだけ。無害化は冪等
- ブロックをまたいだコピー・切り取り・Undo で、参照・日付が落ちない(以前は文字になっていた)。保存HTMLからコピーして貼っても、参照・日付・コードが印のまま
- 参照の印はリンクではない(リンクの小窓が「外す」を出さない)。黒を選ぶと文中の色が外れる(クラスの色の上でも以前と同じ)
- 保存HTMLの本文の部品の CSS は `:where(.doc-body)` の下(`<main class="doc-body">`)。見た目は変わらない(`node editor-pwa/tests/scope-compare.mjs` で全要素の計算値を比べた)
- 対応するテスト(renderUnifySuite): `inlineSanitizeIdempotent` `inlinePartsSameInEditorAndSaved` `inlinePlainPartsSameInEditorAndSaved` `userLinkSkipsFigureRef`
  `crossSelectCopyKeepsParts` `savedHtmlPartsReadBack` `portableCssScoped` `colorClassesInEditor` `colorCommandOverClass` `colorTypingKeepsCaret`

### エディタの中の文書と画面を木にする(v315。render-unify ②。Issue #287)

- 中の文書・画面(DOM)は保存形式 2.0 と同じ木。操作の結果・キャレット・Undo・行の位置・保存HTMLと manifest は木にする前と同じ
- 木の操作の網羅(treeOpsSuite): 入れ子・字下げの飛ばし・閉じたトグル・トグルの中の段組み・段組み・番号・20 段の文書で、Tab・Shift+Tab・Enter(頭・途中・末尾)・
  Backspace・Delete・矢印・またぐ選択の削除・切り取り・コピーと貼り付け・ドラッグ(上・下・深さ・列へ)・複数選択の字下げ・トグルの開閉・提案の採用を
  1つずつ行い、manifest の形・画面の行(本文の左端・番号)・キャレット・Undo / Redo を控え(`tests/fixtures/tree-ops-golden.json`。②-0 の平らな実装で取った)と比べる。
  moveBefore の無いページ(Linux のデスクトップ版の WebKit のまね)でも一部を同じに。控えを作り直すのは挙動を意図して変えたときだけ(`TREE_OPS_WRITE=1`)
- 木の核(treeCoreSuite): 平ら ⇄ 木の往復、木からの 2.0・番号・保存HTMLの本文が平らな並びからと同じ、木のブロックは字下げ・段組みの印を持たない(v316)、
  木の核 `fmt.editTree` で窓だけを書いた結果がページ全体を平らにして書いたときと同じ(`treeCoreEditSameAsFlat`。乱数 約 380 通り。v316)、`.blocks` を直に回す所の静的な見張り
  (`treeCoreNoDirectBlocksLoop`。ゴミ箱から戻すときの入れ子の表のリンクのセルの見落としを捕まえた)
- 手で流す確かめ: 機能見本の全行の位置(`node editor-pwa/tests/row-positions.mjs --out=… [--compare=…]`。1280px・800px)、速さ(`node editor-pwa/tests/tree-perf.mjs`)

### 行の中身を保存HTMLと同じ描き方にする(v317。render-unify ③ の前半。Issue #287)

- 区切り線・改ページ・ページ・目次・段落・引用・見出し1〜5・呼び出し・箇条書き・番号・ToDo・トグル・トグル見出しの行の中身は、保存HTMLと同じ HTML
  (`fmt.renderEditorBlock`)。エディタは編集の芯に属性を足し、押す所(ToDo の箱・トグルの三角)を重ねるだけ
- 対応するテスト(renderUnify3Suite): `notYetUnifiedListCurrent`(まだ移していない種類の一覧が app と合う) `unifiedRowsMatchSaved`(a: 機能見本(日・英)と
  全種類の文書の全行) `styleCssLeavesBodyAlone`(b) `unifiedLookSame`(c: 種類ごと・色つき、1280px・800px) `toggleTitleEditsWithoutOpening`
  `todoBoxPaintsDrawnMark` `calloutIconOpensPickerByKey`(編集の層の動き。赤確認済み)
- 既存: layoutParitySuite(エディタと保存HTMLの位置・記号)、listAlignSuite(記号の位置。点・三角は ::before を測る)、treeOpsSuite(木の操作。Shift+↓ の
  またぐ選択の2件を v317 で書き直した)、blockSelectSuite(空の案内は ::after)
- 既知の制限: まだ移していない種類(コード・数式・グラフ・Mermaid・表・添付)は前の描き方 → v318 で全種類を移した(下の節)

### 行の中身を保存HTMLと同じ描き方にする・後半(v318。render-unify ③ の後半。Issue #287)

- コード(pre が芯)・数式(div.doc-math。TeX のソースは描いた中身の外)・グラフ・Mermaid(div.doc-chart。コードは details の中の pre、開閉は
  summary)・添付(figure.image-attachment・section.attachment。中身は保存HTMLのランタイムと同じ形で入れる。幅・寄せ・高さの道具は外に重ねる)・
  表・データベース(table.doc-table。セルに編集の層の属性)も、保存HTMLと同じ HTML。`NOT_YET_UNIFIED` は空
- 図表の題名: 触っていない題名は保存HTMLと同じ段落、押すとその場で入力欄(離れると戻る)
- 段組みの列の幅・列の間・縦に積む幅、狭い画面の境目(900px)・カバーの帯の高さは、エディタと保存HTMLで1か所の値
- 保存HTMLの本文は、文書の木をそのまま前から順にたどって書く(出力は以前と同じ)
- 対応するテスト(renderUnify3Suite): `unifiedRowsMatchSaved`(a。全種類) `styleCssLeavesBodyAlone`(b) `unifiedLookSame`(c。表・添付・数式・グラフ・図も)
  `columnsStackAtSameWidth`(段組みを積む幅・間・線) `pageFrameSameValues`(目次を重ねる境目・カバーの高さ) `portableTreeWalkSameAsFlatOrder`
  (木のままたどる書き方と以前の書き方の出力が同じ。乱数の 400 文書の SHA-256)。どれも赤確認済み
- 既存のスイートを新しい組みに合わせた: chartSourceSuite(開閉は summary。畳んだコードには入れない)・captionSuite(題名の段落・入力欄)・
  pdfSuite・videoSuite・countListAudioSuite(再生できない・PDF を出せないときは保存HTMLと同じ一言)・dbMoreSuite(組の頭は tr.doc-group-head)・
  tableHeightSuite・tableWideSuite(箱は .doc-table-scroll・.doc-table-view)・bigTableOpsSuite(表を描いた回数は fmt.renderEditorBlock で数える)
- 既知の制限: エディタの段組みの要素(.column-layout・.column・つまみ)は保存HTMLの .doc-columns と別のまま(値は1か所)。ページの切り替え・目次・
  見出しの位置の読む動きはエディタと保存HTMLで別々のまま。#268 の G・I は未確認 → v320 で1つにした(下の節)

### ページの枠・段組みの枠も保存HTMLと同じ要素・同じ規則に(v320。render-unify ③ の続き。Issue #287)

- ページ目次: 中身は保存HTMLと同じ `fmt.pageTreeBodyHtml`(a.doc-page-tree-item)、見た目は document-style.js の `PAGE_TREE_CSS`(エディタは html に
  doc-pages-ready)。エディタは編集の層(今いるページ・鍵の印・「…」・ゴミ箱)だけ。#268 の G は保存HTMLの 7px。親子の線の └ は項目の真ん中
- 段組みの枠: エディタも section.doc-columns・div.doc-column。並べ方・列の間・縦に積む規則は `COLUMNS_CSS`(:where(.doc-body,.blocks))。列の間の幅の
  つまみは列の後ろにまとめ、grid-column で列の間に重ねる。列の中の余白(行のつまみの欄の分)だけは組みごと
- ページの帯: ☰ ← → は `fmt.pageNavButtonsHtml`(button.doc-page-nav)、場所は `fmt.renderPortablePagePath`(a.doc-page-path-item に data-page-id)。
  見た目は `PAGE_NAV_CSS`。エディタのボタンは 32px 四方に(前は 36px 幅)
- 読む動きの核: 目次の強調・開閉・戻る/進む・幅のつまみ・切れた名前・見出しの位置(載せる見出し・帯の置き方・中身)は document-format.js の関数で、
  保存HTMLのランタイムはソースを埋め込み、エディタは呼ぶ。見出しの位置の帯もエディタが nav.doc-heading-path・同じ規則(地は #fff)
- 対応するテスト(renderUnify3Suite): `pageTreeMarkupSame`・`pageTreeLookSame`(1280px・800px)・`styleCssLeavesPageTreeAlone`、
  `columnsSameElementsAndRules`・`columnResizersSitInGaps`、`pageBarSameElementsAndLook`・`styleCssLeavesPageBarAlone`、
  `headingPathSameElementsAndLook`・`styleCssLeavesHeadingPathAlone`、`pageRuntimeCoreShared`(核の関数が保存HTMLに埋め込まれ、app.js が同じ関数を呼び、
  書き直しを持たない)。どれも赤確認済み
- 既存のスイートのセレクタを新しいクラスに合わせた(目次の項目・「…」の探し方・段組みの列・場所の項目・見出しの位置のボタン)
- 手で流す確かめ: 行の位置は前と同じ(`tests/row-positions.mjs`。0.5px 以内)
- 残したもの(HANDOVER §4.73): エディタだけの部品(ページのメニュー・ゴミ箱・鍵・ツールバーのメニューと書式バー)、目次を置く枠(グリッドの列)、
  保存HTMLの帯の枠、列の中の余白、どのページへ移ってよいか・Undo・ロック・ゴミ箱の関わる動き、外を押して目次を閉じるときの除外、見出しの行の一覧の作り方

### app.js を役割ごとのファイルに分ける(v287。Issue #207 の1回目)

- 表の計算は table-formula.js、グラフ(コードの読み方・組み立て・絵)は chart.js、数式の変換(TeX → MathML)は tex-math.js。
  挙動は変えていない(移しただけ)。3つとも PWA のキャッシュ・デスクトップ版の同梱・index.html の読み込みに入っている
- 2回目(v329): 外から貼ったもの(Notion・HTML)をブロックにする部分は foreign-paste.js。挙動は foreignPasteSuite・htmlPasteSuite・
  markdownSuite がそのまま確かめる。appSplitSuite の一覧と読み込みの順(document-format.js の後、app.js の前)にも入れた
- 3回目(v330): 提案の文字の差分は suggest-diff.js。挙動は suggestSuite・suggestReviewSuite がそのまま確かめる。appSplitSuite の
  `suggestDiffWorksWithoutApp` が、app.js を通さずに差分を作って当てる(数と単位を途中で割らない・全部当てると書き換え後・太字の中に入る)
- 4回目(v331): document-format.js からコードの色分け(code-highlight.js)と Markdown(markdown.js)。挙動は codeHighlightSuite・markdownSuite がそのまま確かめる。
  appSplitSuite の `codeHighlightWorksWithoutApp`(逃がし方だけを渡して作った道具が、窓口の fmt.codeTokens・fmt.highlightedCodeHtml と同じ結果)、
  `markdownWorksWithoutApp`(app.js を通さずに、題名の「# 」ごとにページに分ける・太字・書き出すと題名が「# 」の行)
- 対応するテスト(appSplitSuite): `splitFilesAreShipped`(配る場所の全部と読み込みの順) `splitHasNoCopies`(app.js・document-format.js に
  関数の写しが無い) `splitFilesWorkWithoutApp`(app.js を通さず、ファイルの窓口だけで式・グラフ・数式を作れる)。理由は `appSplitEvidence`
- 挙動は既存の表・グラフ・数式のスイート(tableSuite・tableExcelSuite・chart*Suite・mathSuite など)がそのまま確かめる
- JS の構成図(architectureMapSuite): `architectureMapIsCurrent`(docs/architecture/monolio-architecture.html に書いた構成の指紋が、今のソースから求め直した指紋と同じ。JS のファイル・窓口・つながりを変えて作り直し忘れると落ちる)、`architectureMapHasRoles`(読む全ファイルに scripts/architecture-map.mjs の役割の説明があり、もう読まないファイルの説明が残っていない)
- 分割の安全網(scriptNamesSuite): `scriptNamesAllDefined`(index.html が読む全スクリプトを TypeScript で読み、定義の無い名前・宣言より前の
  使用が0件。関数を別のファイルへ移して元の変数を見失うと落ちる) `scriptNamesReadsAppScripts`(読むスクリプトが取れている)。理由は
  `scriptNamesEvidence`。型の誤りは見ない(HANDOVER §4.51)

### 印刷・PDF(v182)

- File の「Print / PDF」と `Ctrl+P` は、エディタの画面ではなく保存HTMLと同じ形を見えない枠(`.print-frame`)で開いて刷る
  (全ページ・ページごとに改ページ)。PDF はブラウザの印刷の「PDF に保存」。PDF の既定のファイル名は文書の題名
- 保存HTMLの `@media print`: 色と点は「背景のグラフィック」によらず出す(`print-color-adjust:exact`)・閉じたトグルも開く
  (`::details-content`。エディタからの印刷は枠の中で open も付ける)・グラフのコードとダウンロードのボタンは刷らない・
  見出しの直後や表の行・図・コードの途中で改ページしにくくする
- 表の見出しの行は `<thead>` に入れ、ページをまたぐと次のページの先頭にも出る(見出しの意匠の指定も thead に変えた)
- ブラウザのメニューから直接エディタを刷った場合も、道具・目次・つまみは刷らない(本文は表示中のページだけ)
- 保存HTML(と印刷)でも、トグルの中身はトグルの文字の頭にそろえて字下げする(v182。それまでは左端に出ていた。エディタと同じに)
- 対応するテスト: `ctrlPPrintsPortableDocument` `printIncludesAllPages` `printOpensClosedToggles` `printUsesDocumentTitle`
  `printFrameRemovedAfter` `printRestoresTabTitle` `menuPrintWorks` `editorPrintHidesChrome` `printKeepsBulletDots`
  `printOpensToggleByCss` `printHidesChartSource` `printRepeatsTableHeader` `tableHeaderStyleOnlyOnHeaderRow` `printShowsEveryPage` `toggleChildIndentedLikeEditor`
- 既知の制限: 印刷の画面はブラウザのもの(用紙・余白・ヘッダーとフッターはそこで選ぶ)。デスクトップ版(exe)での印刷は未確認

### 画面の知らせ(v179)

- 注意(保存や添付の失敗、表の操作ができないときなど)は、画面の下に4秒ほど出す。クリックで消える。続けて出たら文面を差し替える
- 成功などの知らせは画面に出さない(読み上げ用の `#status` にだけ書く。頻繁でうるさいため)
- 読み上げは `#status` が受け持ち、画面の知らせ `#notice` は読み上げない(二重に読まれないように)
- ロック中のページを編集しようとしたときの知らせも、この仕組みで出る
- 注意の文言は日本語(v181)。エラーの中身をそのまま出すときも「保存できませんでした: …」のように日本語の前置きを付ける。
  Monolio の文書でない HTML を開いたときは「開けませんでした: Monolio の文書ではありません」(v221 までは Pagelith)
  - テストはソースの `setStatus(…, "warn")` をすべて拾って、日本語を含むことを確かめる(足した注意が英語だと赤になる)
- 対応するテスト(v181): `warnMessagesAreJapanese` `openNonDocumentExplains`
- 対応するテスト: `noticeHiddenAtStart` `warnShowsNotice` `noticeMatchesStatus` `noticeNotAnnouncedTwice` `noticeClickDismisses` `okStaysQuiet` `noticeAutoHides`

### 複数ページの決まり(暫定ではない)

- **表の参照 `table(n)`・`table(id="…")` と目次ブロックはページの中で閉じる**(n はそのページの中で数える。id で指す表もそのページの中だけを探す／
  目次ブロックはそのページの見出しだけを並べる)
- ページブロックを本文から消しても、ページは残る(消すのは目次の「削除」だけ)

### 解消した暫定挙動(記録)

- 保存HTMLが全ページの本文を切り替え無しで縦に並べて出していた(P7 の一時的な不一致)→ **v142(Step 4)で解消**。
  保存HTMLでも1ページずつ表示して切り替える。全ページが縦に並ぶのは、スクリプトが動かない環境と印刷のときだけ
  (意図した段階的な強化。上の「保存HTMLの複数ページ(Step 4)」を参照)
- ページの削除が無かった → **v138(Step 3)で解消**(目次の「削除」)
- 検索が現在ページだけだった → **v145(Step 5)で解消**(検索バーで「このページ/このページと子ページ/全ページ」を選ぶ。
  上の「検索・置換」を参照)

複数ページ(Step 2〜3)のテスト:
- 対応するテスト: `slashPageCreatesPageAndMovesThere` `pageTreeNestsChildUnderParent`
  `parentKeepsLinkToNewPage` `pageLinkClickSwitchesPage` `undoPageCreationFallsBackToFirstPage`
  `saveReopenKeepsPagesAndLinks` `undoReturnsToEditedPage` `redoReturnsToEditedPage`
  `pageSwitchDoesNotDirtyDocument` `reopeningSameFileStartsAtFirstPage` `everyPageAppearsInTree`
  `unclassifiedCollectsUnreachablePages` `unclassifiedStartsFromUnlinkedPages`
  `treeTopIsFirstPageOnly` `unclassifiedCycleShownOnce` `multiParentPageShownUnderBothParents`
  `documentTitleComesFromFirstPage` `pageTitlesAreIndependent` `firstPageStaysRootEvenWhenLinkedBack`
  `narrowPageTreeToggleVisibleWhenClosed` `narrowPageTreeClosesWithEscapeAndOutsideTap`
  `pageBackForwardFollowsHistory` `pageBackRestoresScrollPosition` `navigatingAfterBackClearsForward`
  `pageBackForwardDoesNotDirtyDocument` `pageBackForwardAddsNoUndoHistory` `openingFileClearsPageHistory`
  `undoPageSwitchIsNotPageHistory` `childListedOncePerParent`(0.8.0 の題名の読み込みの確かめは、v312 から format1ImportSuite の `format1ImportOlderVersions`)
  Step 3: `firstPageHasNoDeleteMenu` `firstPageDeleteCallIsNoop` `deleteDialogCountsLinksOnOtherPages`
  `cancelDeleteChangesNothing` `deletingCurrentPageMovesToPreviousPage` `childPagesMoveToUnclassified`
  `everyPageAppearsAfterDeletion` `deleteRemovesLinksFromAllPages` `deleteKeepsLinkChildBlocks`
  `deleteNormalizesColumnsOnEveryPage` `undoDeleteRestoresPageAndLinks` `undoDeleteRestoresAttachment`
  `pageHistorySkipsDeletedPageUntilUndo` `searchScopeFollowsPageDeletion` `narrowPageMenuIsAboveOverlay`
  `deletingCurrentPageKeepsItOnForwardSide` `undoPageSwitchAlignsHistoryPosition`

## 複数ページ(器のみ・Step1)

- 本文は `doc.pages[]` が持つ(**いまは常に1ページ**。ページを増やすUIは Step2)
- **振る舞いは変わらない**: 画面の見た目も、保存した単一HTMLの中身も従来どおり
- 保存形式は **0.8.0**(v137 で 0.8.1 へ。manifest.title の意味が変わったため)。マニフェストは `pages[]` を載せる
- 旧形式(0.7.0 以前の `blocks[]`)のファイルは、1ページに包んで 2.0 に変換して開く(v309 でいったん外し、v312 で変換の入口として戻した) → `format1ImportOlderVersions`
- **添付の掃除と埋め込み書体の掃除は全ページを見る**(現在ページだけだと、他ページが使っている
  添付・書体が「未使用」と判定されて消える)
- 目次ブロックが並べるのは**そのページの見出し**だけ
- 対応するテスト: `pagesRoundTripKeepsEveryPage`
  `exportedBodyKeepsEveryPage` `formatVersionBumpedForPages` `tocBlockListsOnlyItsOwnPage`
  `openedFileKeepsPagesAndShowsFirst` `attachmentOfOtherPageSurvivesCleanup`
  `fontUsedOnlyByOtherPageSurvivesSave`

## 外での書き換えの取り込み(v245)

- AI がファイルの本文を直接書き換える(段落・表のセル・足す・消す)→ 提案「ファイルの外の変更」として出る。本文は採用するまで変わらない
  → `watchImportsDirectEdits`
- 一部だけ採用して保存 → ファイルは採用した所だけ変わり、戻した所は元に戻る → `watchSaveKeepsOnlyAccepted`
- 自分の保存は取り込まない → `watchIgnoresOwnSave`
- AI が id 無しで足した提案はそのまま出る。もう1つ足しても前の提案は二重にならない → `watchImportsAppendedSuggestion`
- こちらで打った所を外でも書き換えた(本文の書き換え・前の値の無い提案の両方)→「古い」 → `watchConflictIsStale`
- 外で書き換わった直後に保存しても、書き換えを黙って消さない(取り込んで保存を止める) → `watchSaveDoesNotLoseExternalEdit`
- 読めないファイル(書いている途中)は何もしない。読めるようになったら取り込む → `watchSkipsUnreadableFile`
- 書式はそのままで語句だけの書き換えは語句ごと、書式の書き換えは段落ごと、種類の変わったブロックは足して元を消す → `watchFormattingAndTypeChanges`
- デスクトップ版(exe の橋渡しを真似る): 取り込み・保存・自分の保存は取り込まない → `watchDesktopImportsAndSaves`
- デスクトップ版の見張りは目印(更新時刻と大きさ)が変わったときだけ全文を読む・目印が取れない古い exe では毎回読む(v275。#199)
  → `watchDesktopReadsOnlyWhenChanged` `watchDesktopFallsBackWithoutStamp`
- 既知の制限: ページの増減・題名・ブロックの並べ替えは取り込まない。input で開いた・ダウンロードで保存した文書は見張れない。
  デスクトップ版は見るたびにファイル全体を読む(大きな文書では重くなりうる。実機の exe では確かめていない)
