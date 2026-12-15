# 機能テスト用メモ: 編集(基本・ブロック・ショートカット・書式・キー・検索・メニュー・リスト・段組み・トグル・目次)

[FEATURE_TEST_CHECKLIST.md](../../FEATURE_TEST_CHECKLIST.md) の機能ごとの節のうち、この分野のもの(2026-11-02 に文を変えずに移した)。
節の並びは元のファイルの順。どの節がどのファイルにあるかは、FEATURE_TEST_CHECKLIST.md の索引。

## 基本編集

- 段落ブロックに本文を入力できる
- ブロックの端で左右キーを押すと、隣のブロックへ移る
  - 先頭で左キー → 前のブロックの末尾
  - 末尾で右キー → 次のブロックの先頭
  - 何も書いていない新規ブロックでも行き止まりにならない（空ブロックも1回分の立ち寄り先になる）
  - 文字の途中では従来どおり1文字ずつ動く
  - 先頭ブロックの先頭、最後のブロックの末尾では何も起きない
  - `Shift+左` `Shift+右` は選択を伸ばす動作のまま（横取りしない）
  - テーブルのセルなど入れ子の編集領域からは動かさない
- `Enter` で次のブロックを作れる
  - 本文の途中で押すと、キャレット位置で前後のブロックに分割される（書式ごと）。キャレットは後半の先頭へ移る
  - コードブロック・グラフ定義の中では改行になる（ブロックは増えない）
  - タイトル欄では改行にならず、本文の先頭ブロックへ移る
  - 表のセルの中では下の行の同じ列へ移る（表の外にブロックは作られない。最終行では何もしない）
- `Enter` で新しいブロックへ移っても、直前の書式(太字・斜体・取り消し線・色・フォント・文字サイズ)は
  **引き継がない**(Notion と同じ。v176 ユーザー指示。以前は引き継いでいた)。途中で分割したときに
  後ろへ移る文字は、その文字自身の書式のまま
- 引き継ぎ用の目印(幅ゼロの文字)は、文字を入力すると本文に残らない
  (v104 からインラインコード/数式は ZWSP を使わないため、それらのあるブロックも掃除対象)
- 空のリスト項目で `Enter` を押して段落へ戻る場合も、書式は引き継がない
- `Shift+Enter` のブロック内改行でも書式が続く
- 書式のないブロックからの `Enter` では、余計な装飾要素が残らない
- 空の箇条書き、番号付きリスト、チェックボックス、トグルで `Enter` を押すと、普通の段落に戻る
- 空の箇条書きで `Backspace` を押すと、ブロック削除ではなくバレットだけ外れて普通の段落に戻る
- 空の番号付きリストで `Backspace` を押すと、ブロック削除ではなく番号だけ外れて普通の段落に戻る
- 空のチェックボックスで `Backspace` を押すと、ブロック削除ではなくチェックボックスだけ外れて普通の段落に戻る
- 空の通常ブロックで `Backspace` を押すと、そのブロックを削除して一つ手前のブロックへ移動できる
- ブロック末尾 `Delete` で次のブロックを結合（行頭 `Backspace` の鏡。P25）
  - 「改行を消したので次の文がカーソル位置に来る」動き。全ブロック種別で効く一般規則
  - 結合後の種別は**残る側（手前のブロック）**を維持し、キャレットは繋ぎ目に残る。Undo 1手
  - **結合の核は1つ**（`mergeBlockPair`）。行頭 Backspace は `(前, 自分)`、行末 Delete は
    `(自分, 次)` で同じ核を呼ぶ。制約（構造ブロックとは繋がない／段組みをまたがない／
    消える側が子を持つなら触らない／`visibleBlocks()` 基準）は核が1箇所で持つ
  - **Delete 側だけの追加ガード**: 自分が子を持つ場合も不発（このとき「次の可視ブロック」は
    自分の子であり、繋ぐと階層が壊れる。鏡は完全な対称ではない）
  - 表・コード・グラフ・数式・添付・区切り線とは繋がない（中身が寄せ集めテキストにならない）
  - 表のセルの中の Delete はセル内で完結し、ブロック層へ漏れない（New-27 の教訓）
  - 文書末尾では何も起きない。文字の途中では従来どおり1文字だけ消える
  - **Backspace で繋いだ結果と Delete で繋いだ結果が一致する**ことをテストで固定
    （`backspaceAndDeleteMergeAgree`。片方だけ直してずれる事故を防ぐ）
  - （`deleteMergesNextBlock` `deleteMergeKeepsCaretAtJoin` `deleteMergeUndoIsOneStep`
    `deleteMergeKeepsCurrentType` `deleteInsideTextRemovesOneChar` `deleteDoesNotMergeSpecialBlock`
    `deleteDoesNotMergeCodeBlock` `deleteKeepsBlocksWithChildren` `deleteKeepsOwnChildren`
    `deleteAtDocumentEndDoesNothing` `deleteInsideTableCellStaysInCell` `backspaceAndDeleteMergeAgree`）
  - 子ブロックを持っていても子は消えず、インデントを1つ戻して残る
- 画面上が空のブロックなら、内部データが古い内容を持っていても `Backspace` でブロックを削除できる
- `1. ` で番号付きリストへ変換した直後に `Enter` を押すと、`1. ` が本文に残らず普通の段落に戻る
- `- ` で箇条書きへ変換した直後に `Enter` を押すと、`- ` が本文に残らず普通の段落に戻る

## ブロック種別

- **リストのマーカーの左端は、通常段落の本文左端と同じ位置**(v125)
  - 対象: 箇条書き(・) / 番号(1. と階層番号) / ToDo(☐) / トグル(▸)・トグル見出し1〜5
  - リストの本文は**マーカーの幅 + 間隔のぶん右へ出る**(マーカーと重ならない)
  - 番号が長くなっても**マーカーの左端は動かない**(伸びるぶんは右へ出て、本文も一緒に動く)
  - **引用は対象外**(border-left の意匠。段落より 11px 右のまま)
  - 字下げしても、ブロックの中での規則(マーカー左端 = 本文カラムの左端)は変わらない
  - **保存HTMLも同じ規則**(P7)。保存HTMLの「・」は本文1行目の中心に来る
  - トグルの三角の当たり判定は **24x24 CSS px 以上**(WCAG 2.2 Target Size)
  - **そろえるのは「箱」ではなく「実際に描かれた絵」の左端**(v127)。三角は文字枠の中で
    右寄りに描かれるため、箱ごと左サイドベアリングぶん左へ戻してある
    (`--toggle-marker-ink-fix`。保存HTMLは `--toggle-ink-fix`)
  - 余白はフォントで違うので、• とトグルの戻し量は開いたときに使われるフォントで測っていた(v173)。
    **v174 から記号は図形**(• は円、▸/▾ は絵の左端が枠の左端になる SVG)なので、補正なしでそろう
  - 対応するテスト: `listMarkersAlignWithParagraphText` `listMarkerInkMatchesParagraphText`
    `listTextSitsRightOfMarker` `numberedMarkerKeepsItsLeftEdge` `quoteKeepsItsOwnIndent`
    `nestedListKeepsRelativeAlignment` `toggleCaretMeetsMinimumTargetSize`
    `exportedMarkersAlignWithParagraphText` `exportedBulletMarkerSitsOnFirstLine`


- 段落を作れる
- 見出し1から5を作れる
- 箇条書きを作れる
- 階層番号付きリストを作れる
- チェックボックスを作れる
- 引用を作れる
- コードブロックを作れる
- 区切り線を作れる
- テーブルブロックを作れる
- 目次ブロックを作れる
- トグルリストを作れる
- トグル見出し1から5を作れる

## Markdown風ショートカット

- **発火は「区切りのスペースを押した時点」**（Notion と同じ）。`# ` と打った瞬間に空の見出しへ変わり、キャレットはその見出しに残る（続けて打った本文が見出しになる）
  - 記号ごとの特別扱いはしない: 見出し1〜5・`-`/`*`・`1.`・`>`・`[]`/`[ ]` のすべてが同じ時点で発火する（以前は見出し・引用・todo だけ本文1文字を要求し、`# a` まで打たないと変わらなかった）
  - ``` ``` は区切りのスペースを持たない別トリガーなので、従来どおり3文字目で変換する
  - IME 変換中のスペース（候補送り）では発火せず、確定（compositionend）で判定し直す
  - プレフィックスが崩れていれば発火しない（`#x ` は段落のまま）。変換は Undo 1手で「記号+スペース」の段落に戻る
  - コード・グラフ・数式の中身はソースなので変換しない（`# コメント` や `---` でブロックごと化けていた **New-26** の再発防止）
  - （`markdownHeadingFiresOnSpace` `markdownAllPrefixesFireOnSpace` `markdownBrokenPrefixStaysParagraph` `markdownSpaceConversionUndoes` `markdownShortcutSkipsDuringIme` `markdownShortcutSkipsCodeSource` `markdownFenceStillFiresWithoutSpace`）
- **すでに文字がある文の頭に目印を打っても変換できる**（v154。ユーザー原文「文の頭に - をつければ箇条書きになるはずだけど、
  なる場合とならない場合がある」）。判定は最初の行の先頭だけで、本文は2行目以降も残る
  - 本文に見えない末尾の改行（`<br>` 由来。Shift+Enter の後に消した跡・末尾改行つきの貼り付け）があっても `- ` で箇条書きになり、本文はそのまま
  - 複数行の本文を変換しても2行目が残る。先頭の太字・文字色は変換で消えない
  - `-` の次の行に本文があるだけ（`-\nabc`）は変換しない（区切りに改行を含めない）
  - `+ ` `1. ` `> ` `# ` でも同じ。末尾に改行の付いた1行を貼り付けても、本文に見えない改行を足さない
  - 目印が太字の中にあっても（`<b>- 本文</b>`）、目印だけが消えて太字は残る
  - 見た目が空の段落（見えない改行だけ）で `---` と打つと区切り線になる
  - 段落の末尾で Shift+Enter → 別のブロックへ移って戻り、末尾に打つと新しい行に入る（見えている空行は消えない）
  - 段落の末尾で Shift+Enter → そのまま打つと、本文は「元の文字+改行+打った文字」で、画面でも新しい行にある
  - 段落の末尾で Shift+Enter を2回 → ブロックを離れても空行が残る（本文が `\n\n` で終わる）
  - 区切りは Markdown の仕様どおり: `-`+全角スペースでは変換しない／`-`+NBSP では変換する（v155。ユーザー確定）
  - コード・グラフ・数式のソースの末尾の改行は、ブロックを離れても残る（v155）
  - IME の「ー」「－」は目印にしない（対象外）
  - （`markerOnTextWithTrailingNewlineConverts` `markerOnMultilineKeepsSecondLine` `markerConversionKeepsBold` `markerConversionKeepsColor`
    `markerFollowedByNewlineDoesNotConvert` `otherMarkersOnTextWithTrailingNewlineConvert` `markerAfterShiftEnterAndBackspaceConverts`
    `pastedTrailingNewlineIsDropped` `markerInsideBoldKeepsBold` `dividerOnInvisibleNewlineConverts` `shiftEnterAtEndKeepsNewLine`
    `sourceTrailingNewlineSurvivesSync` `shiftEnterThenTypeGoesToNewLine` `doubleShiftEnterKeepsBlankLine`
    `markerWithIdeographicSpaceDoesNotConvert` `markerWithNbspConverts`）
- `# ` で見出し1に変換できる
- `## ` で見出し2に変換できる
- `### ` で見出し3に変換できる
- `#### ` で見出し4に変換できる
- `##### ` で見出し5に変換できる
- `- ` で空の箇条書きに変換でき、そのまま本文を入力できる
- `+ ` でも空の箇条書きに変換できる（Markdown に合わせた3つ目のマーカー。`plusMakesBulletOnSpace`）
- `* ` で空の箇条書きに変換できる
- `1. ` などの数字とピリオドで空の番号付きリストに変換でき、そのまま本文を入力できる
- `[] ` または `[ ] ` でチェックボックスに変換できる
- `> ` で引用に変換できる
- ``` ``` でコードブロックに変換できる
  - 既存の文の頭に ``` を打つと、後ろの本文はコードの中身に残る(複数行も)。既存の文の頭に「```js」を貼ると js だけ捨てる
  - 空の段落に「```js」を貼ると言語名として捨てる(New-20)。空白を含む「```my code」は捨てずに中身にする
  - 変換は Undo 1手で段落に戻る(v157。TL 推奨・PdM 決定)
  - (`fenceAtHeadOfTextKeepsBody` `fenceAtHeadOfMultilineKeepsAllLines` `fencePastedLanguageAtHeadKeepsBody` `fenceLanguageAtEndIsDropped`
    `fenceNonLanguageTextIsKept` `fenceConversionUndoesInOneStep`)
- `---`、`___`、`***` で区切り線に変換できる
- `` `aaa` `` のようにバッククォートで囲んだ文字列をインラインコードに変換できる

## インライン装飾

- 文字色を付けた文字のリンクも、リンクの色(青)で出す(v335。Issue #281。案B)。背景色は残る。文書の文字色のデータは残す(見せ方だけ)。エディタと保存HTMLで同じ → `coloredLinkStaysLinkColor` `coloredLinkKeepsBackground`(linkSuite)

- 太字を適用できる
- 斜体を適用できる
- 取り消し線を適用できる
- 文字色を適用できる
- 背景色を適用できる
- 初期状態では背景色が未設定で、背景色ボタンにも特定の色が表示されない
- 文字色は黒・赤・青・緑、背景色は白・灰・赤・青・緑を先頭にした、それぞれ10色の標準スウォッチから選べる
- 色メニューを操作しても対象テキストの選択範囲が失われない
- 背景色のボタンは Google ドキュメントと同じマーカーのアイコンで、下のバーが現在の色を示す
- 標準色にない色はカスタムカラーピッカーから指定できる
- カスタム色は色選択画面の外をクリックして閉じても、現在の選択範囲または入力位置へ適用される
- 色付きの文字と通常文字の間でカーソルを移動すると、文字色・背景色のボタン表示がカーソル位置の書式へ同期する
- 色付き文字の末尾で別の背景色を選ぶと、入力前からボタンが新しい色を示し、続けて入力する文字にも同じ色が付く
- 背景色を設定した空ブロックをBackspaceで削除して前のブロックへ移動すると、背景色ボタンが移動先の書式へ同期する
- Backspace後の移動先が色付きインライン要素の末尾なら、背景色ボタンと続けて入力する文字の背景色が一致する
- 文字サイズは Google ドキュメントと同じ「− 数値欄 ＋」で操作する
- 数値欄に直接サイズを打ち込み、`Enter` で選択範囲へ適用できる
- 数値欄をクリックすると 6〜96 の一覧が開き、選んだ値がその場で適用される
- 一覧やステッパーを操作しても選択範囲・キャレットを失わない
- `＋` `−` でサイズが 1 ずつ変わる
- `Ctrl+Shift+.` `Ctrl+Shift+,` でもサイズが 1 ずつ変わる
- 数値欄で `↑` `↓` を押してもサイズが 1 ずつ変わる
- 数値欄で `Esc` を押すと、打ちかけた値を捨てて元の表示に戻る
- 起動直後など本文にキャレットが無い間も、数値欄は空にならない
- フォントを選択範囲へ適用できる
- フォント選択の既定項目に、実際に使われている書体名が `Default (書体名)` の形で表示される
- 書体名を判定できない環境では `Default (system-ui)` と表示される
- 文字サイズの表示は、キャレット位置の実際のサイズになる（見出しなら見出しのサイズ）
- サイズを明示指定したテキストでは、その値が表示される
- 範囲選択では、その範囲に効いているサイズ・書体が表示される（選択の先頭だけを見ない）
- 複数のサイズが混ざった選択では、文字サイズの数値欄が空欄になる
- 複数の書体が混ざった選択では、フォント選択が空欄になる
- 見出しと本文をまたぐ選択のようにブロックをまたぐ場合も空欄になる
- タイトルを含むページ全体の選択でも空欄になる
- 混在表示用の空の選択肢は、フォントの一覧には現れない
- 書体の3枠（本文 / 明朝 / 等幅）が **OS・環境の標準**に解決される（v122 で同梱フォントを撤去）
  - 選択肢は `Sans-serif (Noto Sans JP)` `Serif (Noto Serif JP)` `Monospace (Noto Sans Mono CJK JP)`（`枠名(書体名)` の形は維持しつつ、括弧の中で「環境で変わる」ことが読み取れる）。添付フォントを選んだときは従来どおり実際の書体名を表示
  - 同梱フォントの `@font-face` も `fonts/bundled-fonts.css` の読み込みも残っていない
  - **既定では1つも埋め込まない**。3枠の書体を本文へ適用しても埋め込みは増えない
  - 保存HTMLに入るのは「ユーザーが添付して本文に使った書体」だけ（`unicodeRange` 付きのチャンクは1つも入らない）
  - エディタ（style.css）と保存HTML（書き出しCSS）が**同じスタック**を使う＝同じ環境なら見た目が一致する（P7）
  - 失うもの: 環境をまたぐと字形が変わる／日本語の等幅（桁揃え）は保証されない
  - （`osFontStacksAppearInPicker` `removedFeaturesStayGone` `noFontEmbeddedByDefault` `osMonospaceAppliesToText` `exportEmbedsOnlyChosenFonts` `editorAndExportShareFontStack`）
  - キャレットだけの状態で選び、そのまま入力しても書体が残る
    - 引用符を含む書体名（`"Courier New"` など）でも指定が捨てられない。かつて
      "M PLUS 1 Code" の先頭が数字で、引用符の無い font-family 指定が丸ごと無効になった
  - 再描画やサニタイズを通っても指定が残る
- フォント選択は独自のメニュー（v180。Issue #4。`<select>` はやめた）
  - ボタンを押すと、検索欄と一覧が開く。書体名はその書体そのもので表示される
  - 検索欄に打った文字で名前を絞り込む。何も合わなければ「見つかりません」
  - `↑` `↓` で動かして `Enter` で適用、`Esc` で閉じて本文の選択へ戻る。ボタンにフォーカスして `↓` や文字を打っても開く
  - 選んだあとも本文の選択(キャレット)は外れない。外を押すと閉じる
  - 開いても文書はスクロールしない（一覧の中だけを動かす）
  - メニューはボタンの真下に出る。ツールバーの中の一覧(文字サイズの一覧・色)も同じ。v179 までは、左に目次があるとその幅だけ右へずれていた
    （ツールバーの backdrop-filter で position: fixed の基準がツールバーになるため。`positionPopover` が置いた位置を測って戻す）
  - 埋め込みフォントの行に削除ボタン（「Attach Files」メニューの削除と同じ動き）
  - 対応するテスト: `fontNamesShownInOwnFont` `fontMenuOpens` `fontMenuKeepsPageScroll` `mousePickAppliesFont` `mousePickKeepsSelection`
    `triggerShowsChosenFont` `fontSearchFilters` `searchEnterAppliesFont` `searchEnterKeepsSelection` `fontSearchShowsEmpty`
    `escapeClosesAndRestoresSelection` `keyboardOpensMenu` `arrowKeysMoveAndEnterApplies` `typingOnTriggerFilters` `outsideClickCloses`
    `embeddedFontGrouped` `menuEmbeddedFontApplies` `removeFromMenuDeletesFont` `popoversAlignUnderTrigger`
- フォント選択の「PC のフォントを表示…」を選ぶと、OSのフォント一覧が読み込まれる（読み込んだあと、メニューを開き直す）
- 一覧は「文書に埋め込み済み」と「PC のフォント(使うと埋め込み)」に分けて表示される(v181 で日本語に)
  - テストは「PC のフォントの件数 = OS が返すファミリー数」で見る。適用確認は Arial、無い環境(Linux)では一覧の英数字名のフォントを使う
- 権限が既に許可されているセッションでは、起動時に一覧が読み込まれる
- OSフォント一覧を読み込むだけでは、フォントは埋め込まれない
- OSフォントを本文へ適用した時点で、そのフォントファイルが埋め込まれる
- 適用したテキストを削除して保存すると、そのフォントの埋め込みも消える
- 文字サイズとフォントは再描画後も保持される
- キャレットだけの状態でフォントを選び、続けて入力した文字にその書体が付く
- キャレットだけの状態で文字サイズを選び、続けて入力した文字にそのサイズが付く
- 選んだ直後、入力前でもフォント選択と数値欄が選んだ書体・サイズを表示し続ける
- 内部用の目印(書体名やサイズ)が本文へ残らない
- 選択していないテキストの書式が、キャレット位置でのフォント変更に巻き込まれない
- ツールバー操作でフォーカスが外れても、書式は外れる前のキャレット位置へ適用される
- マウスで選択したあとも、編集領域が生きている
  - 編集領域がひとつも無い状態で入力を待つと、日本語入力の1文字目が英字のまま入る
  - 1つのブロックに収まる選択: ブロックへフォーカスが戻る（キーボード選択と同じ状態）
  - ブロックをまたぐドラッグ中: ブロック個別の contenteditable を外し、入れ物 (`#blocks`) を
    ひとつの編集領域にする。別々の編集領域にまたがる選択はブラウザが保持できないため
  - 離すとブロックの選択になり(v206)、入れ物は編集可能のまま残らない
- どの選び方をした範囲にも、ツールバーの操作がキー入力なしで効く
  - マウスのドラッグ選択
  - ダブルクリックの単語選択
  - トリプルクリックの行選択（範囲の終わりが次のブロックまで伸びる）
  - ブロックの選択(ドラッグでまたいだとき・つまみや矩形で選んだとき。選んだブロックの文字全部に当てる。v206)
  - Ctrl+A、Shift+End などのキーボード選択
- ツールバーの操作対象は次のすべて
  - 太字・斜体などのボタン
  - 文字サイズの一覧・＋ − ボタン
  - フォント選択
  - 文字色・背景色
- 書式済みテキストの直後にキャレットを置いて別フォントを選ぶと、続けて入力した文字だけが新しい書体になる
- 太字・斜体・取り消し線はトグルではなく、選択範囲全体への適用か解除になる
  - 一部にしか付いていない範囲では、全体に付ける（解除にならない）
  - 全体に付いている範囲だけが解除される
  - 続けて2回押すと、全体に付く → 全体から外れる
  - 取り消し線も同じ規則（execCommand の効き方が太字と違う）
- 書式を当てても選択範囲が変わらない（部分選択もその範囲のまま残る）
- ブロックをまたいでドラッグすると、両端のブロックまでがブロックの選択になる(v206。Notion と同じ)
  - ドラッグ中から選択の色はブロック単位で見せ、文字の選択の色は隠す
  - 文字を打っても何も入らない(日本語入力も)。`Backspace` `Delete` はブロックを消す(Undo で書式ごと戻る)
  - コピー・切り取り・Tab・↑↓ もブロックの操作になる。← → は最初のブロックの頭/最後のブロックの末へ
  - 書式は選んだブロックの文字全部に当たり、選択はブロックのまま残る(続けて押すと全体から外れる)
  - ダブル・トリプルクリックは文字の選択のまま
- 装飾リセットで通常テキストに戻せる
- 装飾リセット後に空の装飾要素が残らない
- サイズを変えた直後にフォントを変えても、両方が適用される
- サイズやフォントを変えた直後に太字・斜体などを押しても、選択し直さずに適用される
- ＋ − のステッパーは、選択し直さなくても続けて押せる
- インラインコードはチップ方式(v104): キャレットが触れていない `` `x` `` はウィジェット1個
  (表示にバッククォートは出ない)、触れている間は素のテキスト `` `x` `` そのもの
- クリックか、隣接位置からの ←→/Backspace/Delete でウィジェットが素のテキストに見せ替わる
- 素のテキスト状態では、先頭・末尾を含む全キャレット位置に立てて、どこでも文字を挿入できる
- 左右キーは1手1位置で動く(進入・退出も1手として数える)
- バッククォートは普通の文字として `Backspace` / `Delete` で消せる。片側を消すと
  構文が壊れて素のテキストのまま残る(非破壊)。残った側もそのまま消せる

## キーボード操作

- `Ctrl+A` 1回目で現在のブロックを選択できる
- `Ctrl+A` 2回目でページ全体を選択できる
- `Ctrl+Z` で Undo できる
- `Ctrl+Y` または `Ctrl+Shift+Z` で Redo できる
- `Ctrl+S` で単一HTMLとして保存できる
- `Ctrl+K` でコマンドパレットを開ける
- `Tab` / `Shift+Tab` でブロックのインデントを変更できる(本文の `Tab` は**ブロックの先頭のときだけ**。v176)
  - 動くのは**そのブロックだけ**。下にぶら下がる子は動かさない(v211。ユーザー決定。Word・Google ドキュメントと同じ)。閉じたトグルだけは子ごと
- 本文の途中の `Tab` はタブ文字を入れ、後ろの文字の縦の位置をそろえる(タブの幅は文字4つぶん `tab-size:4em`。保存HTMLも同じ。v176)
  - 範囲を選んでいるときの `Tab` と、`Shift+Tab` は、従来どおりブロックのインデント
- `Ctrl+Home` / `Ctrl+End` で文書(いまのページ)の最初のブロックの先頭・最後のブロックの末尾へ移る(v176)
- 日本語入力の変換確定中に `Enter` を押しても、次のブロックを誤作成せず入力中の文字を維持できる
- `Escape` でメニューやパレットを閉じられる

## 検索・置換

- `Ctrl+F` で検索バーが上部ツールバー直下の右端に開き、入力欄へフォーカスが移る
- Edit メニューの Find / Find & replace からも開ける
- 一致箇所がハイライトされ、現在の一致は濃い色で区別される
  - ハイライトは CSS Custom Highlight API で塗るため、本文の DOM に装飾要素を挿し込まない
    (textContent を使うキャレット計算・シリアライズを壊さない)
- 件数と現在位置が `3/12` の形式で表示される。一致なしは `0/0`
- `Enter` / `Shift+Enter`(および ↑ ↓ ボタン)で次・前の一致へ移動し、画面がそこまでスクロールする
- 端まで行くと反対側へ折り返す
- 大文字小文字は区別しない(Notion / Google ドキュメントの既定に合わせる)
- 検索対象は、通常ブロックの本文・コードブロック・グラフ定義・表のセル
  - 数式セルは表示値ではなく式文字列を対象にする。置換で書き換えられるのは式だけで、
    表示値を対象にすると「一致するのに置換できない」ずれが生まれる(Excel の既定の検索対象も式)
  - 数式セルの一致は、計算値の中に塗る範囲が無いためセルの枠線で示す
  - タイトル・目次・添付カード・区切り線は対象外
- 閉じたトグルの中の一致も件数に入り、そこへ移動するとトグルが開く(目次のジャンプと同じ扱い)
- 本文で選択したテキストは `Ctrl+F` の検索語に引き継がれる
- `Ctrl+H` で置換入力欄も開く
- Replace は現在の一致を置き換えて次の一致へ進む。リッチ書式(太字など)は保たれる
- Replace all は検索の範囲の中(表のセル・コード・閉じたトグルの中を含む)を一度に置き換える
- 置換1回・すべて置換とも `Ctrl+Z` 1回で元に戻る
- `Esc` で閉じるとハイライトが消え、現在の一致位置へ選択が戻る
- **検索の範囲**(v145。複数ページ Step 5): 検索バーの2行目で「このページ(既定)/このページと子ページ/全ページ」を選ぶ
  - 既定はこのページだけ(ほかのページの一致は数えない)
  - 「このページと子ページ」は、このページと、ページリンクで辿れる子・孫(親・兄弟・未分類は入らない。循環しても止まる)
  - 全ページ・子ページのときは、件数の横に「今の一致のページ名 ・ N ページに一致」が出る
  - 次/前の一致がほかのページにあると、そのページに切り替わってから一致へ移る。切り替えは「戻る」で戻れる
  - 置換も選んだ範囲に従う。1件置換は、ほかのページの一致ならまずそのページを開いて見せる
  - ほかのページも変わる「すべて置換」は、件数とページ数を確認してから置き換え、`Ctrl+Z` 1回で全ページが戻る
  - 範囲の選択は保存ファイルに入らない。バーを閉じて開き直しても、ページを切り替えても、同じ文書の間は覚えている。
    ファイルを開く・新規作成すると「このページ」に戻る
  - 「このページと子ページ」は、循環や親が2つのページがあっても同じページを2回数えない
  - 表示していないページの一致も、太字などの書式を保ったまま置き換わる
  - すべて置換のあと、件数の横に「N 件を M ページで置換しました」と出る
  - ページをまたいだ移動では「戻る」の行き先が1つだけ増え(同じページの中の移動では増えない)、
    前のページのハイライトは残らない
  - 検索中にページを削除しても、結果が消えたページを指したまま残らない
  - 対応するテスト: `searchDefaultsToCurrentPage` `subtreeScopeCoversDescendantsOnly` `allScopeCountsEveryPage`
    `searchJumpShowsOtherPage` `searchJumpAddsOneHistoryEntry` `replaceAllAcrossPagesIsOneUndo`
    `pageScopeReplaceLeavesOtherPages` `searchScopeIsNotSaved` `searchScopeFollowsPageDeletion`
    `searchScopeResetsOnOpen` `replaceAllReportsPagesChanged` `subtreeScopeCountsEachPageOnce`
    `searchJumpAddsOneHistoryEntry` `searchHighlightsOnlyLivePage` `hiddenPageReplaceKeepsFormatting`
- 本文を編集すると、開いている検索の件数と塗りが追随する

対応するテスト: `searchBarOpensWithCtrlF` `searchCountsMatchesAcrossBlocks` `searchHighlightsMatches`
`searchLeavesBlockTextClean` `searchEnterNavigatesMatches` `searchWrapsAndOpensClosedToggle`
`searchTargetsFormulaSource` `searchFormulaCellShownByOutline` `searchIgnoresFormulaDisplayValue`
`searchCtrlHShowsReplaceRow` `searchReplaceOneReplacesAndAdvances` `searchReplaceUndoRestoresInOneStep`
`searchReplaceAllReplacesEverywhere` `searchReplaceAllUndoIsSingleStep` `searchReplaceKeepsFormatting`
`searchPrefillsFromSelection` `searchEscapeClosesAndClears` `searchBarHiddenByComputedStyle`

## ツールバー

- 編集中も `Unsaved` などの保存状態テキストを表示しない
- 色ボタンには最後に選んだ色が小さく表示される
- 色メニュー以外をクリックするか `Escape` を押すと色メニューが閉じる

## 上部メニュー

- 左ペインは表示されず、本文が画面幅いっぱいに使える
- ブロック種別の一覧は表示されない。ブロックの種類は Slash コマンドで選ぶ(＋ ボタンは段落を足すだけ。v206)
- File メニューから New document、Open、Save、Save As を実行できる
- File > Open で保存済みの単一HTMLを選ぶと、その文書がエディタへ読み込まれる
- 開き直した文書のタイトル、ブロック、添付一覧が復元される
- `Ctrl+O` でもファイルを開ける
- 未保存の変更があるとき、New document と Open は確認ダイアログを出す
- 確認をキャンセルすると、編集中の文書がそのまま残る
- 変更がない状態では確認ダイアログを出さずに実行される
- Edit メニューから Undo、Redo、コマンドパレットを実行できる
- Attach Files メニューからファイルを添付でき、添付一覧が表示される
- メニューを開いた状態で別のメニュー名を押すと、そちらへ切り替わる
- メニュー以外の場所をクリックするか `Escape` を押すとメニューが閉じる
- メニューを操作しても本文のキャレット位置を失わない

## Slashコマンド

- `/` で Slash メニューを開ける
- Slash メニュー以外の場所をクリックすると閉じる
- Slash メニューを開き直すとスクロール位置と選択位置が先頭へ戻る
- 検索文字が変わるとスクロール位置と選択位置が先頭へ戻る
- `/heading` などの入力で候補を絞り込める
- 一致する候補がない場合は該当なし表示になり、`Enter` で別のブロックへ誤変換しない
- キーボードで候補を選択できる
- キーボードで選択中の候補が常にスクロール範囲内へ表示される
- `Tab` で候補選択を進められる
- `Enter` で選択したブロックを作れる
- `Escape` でメニューを閉じられる
- ページスクロール時は入力元へ追従し、画面サイズ変更やウィンドウ切り替えで古い位置に残らない
- 狭い画面でもメニューが画面外にはみ出さない
- 既存ブロックの近くに正しく挿入される
- 候補は日本語ラベル（段落・見出し1 など）で表示され、英語名(/table などの綴り)も説明側に残る
- 日本語入力の変換中（composition 中）はメニューを開閉せず、確定した時点で判定する

## ブロック操作

- **ハンドル(⋮⋮)の左クリックでブロックのメニューが開く**(v125。Notion 準拠)
  - クリックで**ブロックが選ばれる**のは従来どおり。そのうえでメニューが開き、検索欄にフォーカスが入る
  - **ドラッグは従来どおり**。動かさずに離したクリックだけがメニューを開く
    (区別は既存の `onGripPointerUp` の `!active` 判定。新しい閾値は作っていない)
  - 中身: 検索欄 / いまのブロック種別 / **ブロックタイプの変換**(現在の種別に ✓) / 複製 / 上へ・下へ移動 / 削除
  - **変換先は「本文テキストだけで表せる18種」**(段落・見出し1〜5・トグル見出し1〜5・箇条書き・番号・
    ToDo・トグル・引用・コード・数式)。**表・添付・区切り線・グラフは出さない**(内容が失われるため)
  - **構造ブロックでもメニュー自体は出る**(複製・移動・削除は使える)。出さないのは変換の段だけ
  - **仕様: トグル系どうしの変換では必ず開いた状態になる**(閉じたトグル→トグル見出しで中身が見える)。
    変換は種別の付け替えであって開閉状態の記憶ではない。トグル→段落でも**子ブロックは残る**
  - **仕様: コード/数式へ変換すると装飾(太字など)は失われる**(素のテキストしか持てないため)。
    Undo 1手で書式ごと戻る。逆方向(コード→段落)は本文がそのまま残る
  - **メニューが開いている間、修飾キー無しのキーはメニューのもの**。ただし検索欄にまだ何も打っていなければ、
    Delete / Backspace は選んだブロックを消し、Ctrl+C / Ctrl+X はブロックのコピー・切り取りになってメニューが閉じる(v208。ユーザー指示)。
    検索欄に一度打ったら、Backspace / Delete は検索欄のもの(打ち直しの Backspace がブロック削除にならない)
  - **Esc で閉じるとブロックの選択は残る**ので、続けて Delete で消せる
  - 変換・複製・移動・削除はいずれも Undo 1手
  - 対応するテスト: `blockMenuOpensFromGrip` `blockMenuChecksCurrentType` `blockMenuOffersTextTypesOnly`
    `blockMenuHidesConvertForStructuralBlock` `toggleToParagraphKeepsChildren`
    `toggleConversionOpensCollapsedToggle` `blockMenuCodeRoundTripDropsFormat`
    `blockMenuSwallowsDeleteWhileOpen` `blockMenuDeleteWorksAfterEscape` `blockMenuStaysClosedAfterDrag`
    `gripMenuDeleteRemovesBlock` `gripMenuCtrlCCopiesBlock` `gripMenuCtrlXCutsBlock` `gripMenuSearchBackspaceKeepsBlock` ほか


- **移動は常に部分木ごと**(親を動かすと子孫がついてくる。子を動かすと孫はついてきて親は残る)
  - 経路: ドラッグ上下(moveBlockTo)・段組み化/列間ドラッグ(moveBlockToColumn)・
    パレットの Move block up/down(moveBlock)。すべて subtreeRange で範囲を決める
  - 根のインデントは移動先(ターゲット)の階層に合わせ、子孫は相対差を維持する
  - 自分の子の中へ落としたときは、そのブロックだけが移る(子はその場に残る。v211)
    (Notion のドロップと同じ規則。v110)
  - 折りたたんだトグルの移動は、隠れた子ごと動く(見えない子を置き去りにしない)
  - 移動は Undo 1手で順序もインデントも丸ごと戻る
  - ブロック選択中の ↑↓ は「選択の移動」でありブロックは動かない(移動経路ではない)
  - Ctrl+C/Ctrl+V のブロック複製も部分木ごと(selectedBlockRanges)。貼り付け先の
    インデントに根を合わせ、子孫は相対差を維持(既存仕様)
  - 対応するテスト: `subtreeMoveChildCarriesGrandchild` `subtreeMoveUndoRestores`
    `dragMovesSubtreeTogether` `columnDragMovesSubtree`

- ブロックにマウスを乗せると、ドラッグハンドルの左側に ＋ ボタンが現れる
- ＋ を押すとそのブロックの直下に空ブロックが増え、そこへフォーカスが移る
- ＋ で追加したブロックを Undo で取り消せる
- ＋ で足すのは空の段落だけで、種類のメニューは開かない(v206。ユーザー指示)。打った文字は本文になり、`/` で種類を選べる
- 空のブロックの「Type / for commands」は、カーソルのあるブロックだけに見える(v206。ほかでは透明にして高さは変えない)
- ページのブロックを1つ選んで `Tab` で、すぐ上のページの子ページになる。`Shift+Tab` で親のページへ戻る(v206)
- ドラッグハンドルでブロックを移動できる
- ブロック中央へのドラッグでは列化せず、従来どおり上下へ移動できる
- ドラッグハンドルをクリックするとブロックを選択できる
- 本文の外（左の余白など）を押してドラッグすると矩形が出て、重なったブロックをまとめて選択できる
  - ドラッグ中は矩形が表示され、離すと消える。選択はそのまま残る
  - ドラッグ中も、重なったブロックの選択が随時更新される
  - 選択した複数ブロックを `Delete` でまとめて削除でき、`Ctrl+Z` で戻せる
  - 選択した複数ブロックを `Ctrl+C` `Ctrl+V` でまとめて複製できる
  - **ドラッグ中にスクロールしても(ホイール・タッチパッド・スクロールバー)、開始点は始めたブロックに留まる**
  - **ドラッグしたまま画面の下端(上端)の近くへ持っていくと、自動でスクロールして選択が伸びる**。端に近いほど速く、
    端から離すか手を離すと止まる
- **ドラッグ中の端での自動スクロール**(v151)は、次の操作すべてで同じように働く: 矩形選択・ブロックのドラッグ(ハンドル)・
  ブロックをまたぐ文字の選択・表のセル範囲の選択と数式の参照・フィルハンドル・外からのファイルのドラッグ
  - 端の近く(またはその外)で 0.2 秒とどまると始まる(端の近くで素早く離すだけなら、勝手にスクロールしない)
  - スクロールしている間も、落とし先・選択・範囲・フィルの予告がポインタの位置へ追従して伸びる
  - 段組みの幅・画像の幅・表の列幅のドラッグは対象外(横方向の幅の変更)
  - **縦だけ**(仕様)。横に長い表でセル範囲を右へ広げるときの横スクロールは未対応
  - ドラッグ中に窓の外でボタンを離した・別のウィンドウへ移った・タブを切り替えたときは、ドラッグと自動スクロールが
    止まる(選択はそのまま残り、ブロックの移動とフィルは取り消される)
  - 外からのファイルのドラッグで、ブラウザ自身の自動スクロールと二重に速くならないかは**未確認**(実機での確認が必要)
  - 文字の選択でスクロールしても、選択の始まりは始めた位置のまま(別のブロックから選ばれない)
  - 対応するテスト: `blockDragAutoScrollsAtEdge` `textSelectionAutoScrollsAtEdge` `tableRangeAutoScrollsAtEdge`
    `fillHandleAutoScrollsAtEdge` `fileDragAutoScrollsAtEdge` `quickReleaseNearEdgeDoesNotScroll`(矩形選択は `marqueeAutoScrollsAtEdge`)
    `lostReleaseEndsBlockDrag` `lostReleaseEndsMarquee` `blurEndsMarqueeAutoScroll` `hiddenEndsTextSelectionAutoScroll`
  - `Escape` または選択の外をクリックで解除できる
  - 動かさずにクリックしただけのときは矩形選択にならず、従来どおり末尾へフォーカスする
  - 本文の文字の上から始めたドラッグは、従来どおり文字の範囲選択になる
- ブロックを選択している状態の `Ctrl+C` `Ctrl+V` で、そのブロックの複製を直下に作れる
  - **コピーは OS のクリップボードへ**(v147)。キャレットを置いた場所で `Ctrl+V` するとブロックとして貼り付く
    (キャレットのブロックの後ろ。空の段落なら置き換え)。別のページ・別のタブの同じエディタへも貼れる
  - 種類・字下げの階層・書式・表の中身・グラフ・添付がそのまま貼り付く。ID は、文書の中にまだ無ければそのまま使い、あれば新しくする
    (移動では保たれ、複製では新しくなる。同じ貼り付けの組の中の表を読むグラフは、組の中の新しい id へ付け替える。v158)
  - 添付の中身はクリップボードに載せない。同じ文書の中なら、元を消した後でも・切り取った後でも添付ごと戻る。
    別の文書へ貼ると「添付が見つかりません(ファイル名)」と見える形で残る
  - ブロックをコピーした後に文字をコピーすると、次の `Ctrl+V` は文字になる(古いブロックは貼られない)
  - **`Ctrl+V` はコピー元に従う**(v149): ブロックをコピーしていれば、キャレットを置いただけでもブロックとして貼られる
    (ブロックを選択しておく必要は無い)。文字のコピーなら文字として
  - **`Ctrl+Shift+V`(Mac は `Cmd+Shift+V`)は書式なしで貼る**: ブロックをコピーしていても文字として、太字などの
    書式つきの文字をコピーしていても書式を落として、キャレットの位置へ入る。その直後の `Ctrl+V` は元どおりコピー元に従う
  - **注意(P21)**: 書式なしの「印」(keydown で立てて paste で読む)は **macOS・Tauri 向けの保険**。Chromium は
    `Ctrl+Shift+V` のとき自分で text/plain しか渡さないので、印が効いていることは **Chromium のテストでは検証できていない**
    (印を外しても緑のまま)。**macOS と Tauri(WebView2)のイベントの順番は未実測**
  - 書式なし貼り付けの保険(クリップボードの文字を読んで貼る)で貼った直後に、遅れて paste が届いても二重に入らない
  - 消した添付の控えは新しい 20 件まで。それより古い添付を貼ると「添付が見つかりません(ファイル名)」になる
  - 画像を切り取って保存してから貼り付けても、画像は戻る(保存で控えを消さない)
  - `Ctrl+X` で切り取れる。切り取り・貼り付けとも `Ctrl+Z` 1回で戻る
  - ほかのアプリへ貼ると、本文の文字(表はタブ区切り)や HTML として読める
  - ページブロックは、同じ文書なら同じページへのリンクが増えるだけ(新しいページは作らない)。別の文書へ貼ると
    そのページの題名だけの段落になる
  - 貼り付けた内容も、開いたファイルと同じく無害化される(グラフの SVG のスクリプト・添付の ID)
  - 対応するテスト: `blockCopyPasteKeepsStructure` `blockCopyPutsPlainText` `blockPasteWorksInAnotherTab`
    `blockCutPasteUndoRestores` `marqueeKeepsStartWhileScrolling` `marqueeAutoScrollsAtEdge` `pastedBlocksAreSanitized`
    `textCopyAfterBlockCopyPastesText` `cutPasteRestoresImageAttachment` `clipboardOmitsAttachmentData`
    `crossDocumentPasteKeepsVisibleNames` `clipboardEventHasNoShiftKey` `plainPasteInsertsBlocksAsText`
    `normalPasteAfterPlainPasteUsesBlocks` `plainPasteFlagExpiresWithoutPaste` `plainPasteDropsFormatting`
    `latePasteAfterFallbackIsIgnored` `detachedAttachmentsAreCapped` `cutSavePasteRestoresImage`
  - 装飾（太字・色・フォントなど）ごと複製される
  - 子ブロックを持つブロックは、子もまとめて複製される（削除と同じ範囲）
  - 作った複製が選択状態になり、続けて `Ctrl+V` で増やせる
  - `Ctrl+Z` で複製を取り消せる
  - 本文のテキストを選んでいるときは、従来どおりの文字のコピー・貼り付けになる
- 選択したブロックを `Delete` で削除できる
- 削除したブロックを Undo で戻せる
- Redo で削除をやり直せる
- 複数ブロックをまたいでドラッグで選べる(離すとブロックの選択になる。v206)
- ダブルクリックで単語を選択できる
- トリプルクリックで行(ブロック)全体を選択できる
- ダブルクリックで選んだ単語は、続けて入力して置き換えられる
- トリプルクリックの直後に同じ場所をクリックすると選択が解除される
- 選択されているテキストの上をクリックすると、選択が解除されてクリック位置へキャレットが移る
- 最後のブロックでも同じように選択が解除される
- 複数クリックのあともブロックは編集可能なまま保たれる
- 余白クリックで文末にフォーカスできる

## 階層番号付きリスト

- 第1階層は `1.`、`2.`、`3.` の形式で連番になる
- 第2階層は親番号を含む `1.1`、`1.2` の形式で連番になる
- 第3階層以降も `1.2.1` のように親階層の番号をすべて含む
- `Enter` で同じ階層の番号付き項目を続けて作れる
- `Tab` / `Shift+Tab` で階層を変えると、番号がその場で正しく振り直される
- 通常ブロックを挟むと新しい番号付きリストとして `1.` から始まる
- 列レイアウト内では列ごとに番号が独立する
- 保存HTMLと開き直した文書でも階層と番号表示が保持される

## 列レイアウト

- ブロックを別ブロックの左右端へドラッグすると2列に配置できる
- 列内のブロックを左右端へドラッグすると3列に配置できる
- 列は8列まで作れる(v262。#142。以前は3列)。上限は `fmt.MAX_COLUMNS` の1か所(`columnLimitSuite`)
  - 8列の右端へドラッグしても9列目は作らず、その列の中へ入る。ドラッグ中も右に列を作る印を出さない(`rightMarkHiddenAtLimit` `ninthColumnIsPrevented`)
  - 9列以上の文書を開くと、9列目より右の中身は8列目の下に並ぶ(文字は消さない)。保存すると8列(`tenColumnDocumentFoldsIntoEight` `tenColumnDocumentSavesAsEight`)
  - 列が増えると本文はとても細くなる(8列・幅1400pxで本文47px)。細さには手を入れない(ユーザー決定。何列使うかは見やすさで選ぶ)
- 列内で `Enter` を押すと同じ列に次のブロックを作れる
- 列内でブロックを上下に並べ替えられる
- ブロックを列の外へドラッグして通常幅へ戻せる
- 空になった列は自動で削除される
- 1列だけ残った列レイアウトは通常のブロック配置へ戻る
- 列の境界をドラッグまたは矢印キーで動かして列幅を変更できる
- 列の作成、解除、幅変更を Undo / Redo できる
- 狭い画面では列が横にはみ出さず縦に並ぶ
- 保存HTMLでも列構成と列幅が再現される
- 保存HTMLを再読込しても列情報が保持される
- トグルの中にも段組みを置ける(v256。Issue #133)。段組みは組ごと1つのブロックとして、組の中で一番浅い字下げにあるものと見なす
  (`fmt.columnRun`)。トグルを閉じると段組みとその後ろの中身も隠れ、保存HTML・印刷ではトグルの `<details>` の中に書き出す。
  対応するテスト: `closingToggleHidesColumnsInside` `savedHtmlKeepsColumnsInsideToggle`
- トグルの外の段組みは、保存HTMLでは以前と同じく一番上の段に書き出す(字下げは列の中で付く)。対応するテスト: `columnsOutsideToggleExportUnchanged`
- トグルを動かす・複製する・(閉じたトグルを)字下げすると、中の段組みも組のまま一緒に動く(複製は別の組になる)。
  対応するテスト: `movingToggleCarriesColumns` `duplicatingToggleCopiesColumns` `indentingClosedToggleShiftsColumns`
- 目次から段組みの中の見出しへ飛ぶと、外の閉じたトグルが開く。対応するテスト: `tocJumpOpensToggleAroundColumns`
- 段組みの中に段組みは作らない: 段組みを含む部分木は、段組みの列の中へ動かさず(段組みにもしない)、知らせる。
  対応するテスト: `columnsNotNestedInColumns`

## トグル

- 開閉の三角マーク(▸/▾)は本文の約2倍の大きさ(font-size 28px・箱30×30px の
  クリック当たり判定)。縦位置は1行目の中心(`--first-line-center`)に合う。
  対応するテスト: `toggleCaretIsDoubled`
- 箇条書きのドット(•)も同じ流儀で約2倍(font-size 28px)。ドット中心の縦横位置は維持
  (ドットの形は全レベル共通の • なので、レベル別の形状違いは無い)。
  対応するテスト: `bulletMarkerIsDoubled`
- **保存HTML側もエディタと同じ大きさに揃える**(v112): ブラウザ既定マーカーを消し、
  同じグリフ(▸/▾・•)を 28px の ::before で自前描画する。details の開閉機能は標準のまま。
  対応するテスト: `exportedMarkersMatchEditorSize`(書き出しHTMLを実際に描画して
  computed の ::before font-size とグリフを確認)
- 保存HTML側のトグルはネイティブの `<details><summary>`(ブラウザ標準のマーカー)なので
  エディタの三角サイズ変更の対象外

- トグルリストを作れる
- トグル見出しを作れる
- トグルの下にネストしたブロックを作れる
- トグルを閉じると子ブロックが隠れる
- トグルを開くと子ブロックが再表示される
- トグルリストで `Enter` を押すと適切なインデントを維持できる

## 目次

- 目次ブロックを作れる
- 見出しが目次に表示される
- 目次項目をクリックすると対象見出しへフォーカスできる
- 見出しレベルに応じて目次がインデントされる
- 目次が控えめな背景と境界線で本文ブロックから区別できる
