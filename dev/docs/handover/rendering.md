# 引き継ぎ資料 §4: 描き方・描き直し・見た目

[HANDOVER.md](../../HANDOVER.md) の §4(アーキテクチャ上の重要な前提)のうち、この分野の節。節の番号は HANDOVER.md の頃のまま
(コードのコメントの「HANDOVER §4.57」などは、この番号で引く。どのファイルにあるかは HANDOVER.md の §4 の索引)。

---

### 4.8 マーカーの位置は「本文カラムの左端」が基準（v125 で方向が変わった）

`.block` は `grid-template-columns: 40px minmax(0,1fr)` ＋ `gap: 4px` ＋ `.block-content` の
`padding: 3px var(--content-pad)` で、**本文の左端はブロック左端から 50px**（= `--marker-area-left`）。
リストのマーカーはこの位置から始まり、**リストの本文はマーカーの幅ぶん右へ出る**
（`padding-left: calc(var(--content-pad) + マーカー幅 + var(--marker-text-gap))`）。
ユーザーの要求は「**『・』と『か』が同じ位置**」＝マーカーの左端を本文の左端に合わせること。

**v124 では逆に読んで**「本文の左端どうしをそろえ、マーカーはガター（ハンドルのいる 0..36px）へ
ぶら下げる」形にしていた。そのときはマーカーが使える幅が 36..50px の 14px しかなく、
トグルの箱を 30px にすると **`.drag-grip` のクリックが `toggle-caret intercepts pointer events` で
30秒タイムアウト**した（v124/v125 の赤確認で2回とも実測）。**v125 でマーカーが本文カラムへ
移り、この取り合いは無くなった**（当たり判定を 24px 以上へ戻せたのはこのおかげ）。

- 数値は変数に集約する: `--marker-area-left` / `--marker-text-gap` / `--content-pad` /
  `--bullet-marker-width` / `--todo-marker-width` / `--toggle-marker-width`。
  **マーカーの幅は本文の padding-left も参照する**ので、幅を変えれば本文が自動でついてくる
- 番号は桁で幅が変わる（`--number-marker-width` = `Math.max(24, 文字数 * 8)px`）。**左端をそろえる**
  ので左揃えにし、伸びるぶんは右へ出す（本文も同じ変数を見ているので重ならない）。
  2桁（`"10."`=3文字）では 24px のままで広がらないため、テストは階層番号（`"1.1.1"`=5文字 → 40px）で見る
- 押せるマーカー（ToDo のチェックボックス、トグルの三角）は **WCAG 2.2 Target Size の 24x24 CSS px 以上**
- 飾りのマーカー（`•` と番号）は `pointer-events: none`（本文カラム内にあるので本文のクリックを邪魔しない）
- 引用（`.type-quote`）は `border-left` の意匠があるため**対象外**。段落より 11px 右のまま（テストで固定）
- **「箱の位置」と「絵の位置」は別物**（v127）。グリフは文字枠の中で偏って描かれるので、
  箱をそろえても絵はずれる。実測: 箱の左端からインクの左端まで、本文 0px / `•` 1px /
  `▾` 6px / `▸` 7px（28px・OS標準フォント）。トグルだけ `--toggle-marker-ink-fix` で箱ごと左へ戻す。
  **v173: この余白はフォントで違う**（Linux の DejaVu Sans では ▸ が 1px、Inter の • は 3px）。固定値では
  OS によってずれるので、開いたときに Canvas で測った値で • とトグルの箱を戻していた。
  **v174 で記号そのものを図形にした**（• は円、▸/▾ は絵の左端が枠の左端になる SVG）。補正は不要になり外した
  **`Range.getBoundingClientRect()` が返すのは文字ボックス（送り幅）で、絵の外接矩形ではない**。
  絵の位置を測るときは `canvas.getContext("2d").measureText(...).actualBoundingBoxLeft` を使う
  （v126 はこれを取り違えて「0〜1px の差」と報告し、ユーザーに 6px のずれを指摘された）
- 保存HTML側も同じ規則（記号の幅と間は document-style.js のトークン `--doc-bullet-width` / `--doc-todo-width` /
  `--doc-toggle-width` / `--doc-marker-gap`。v286。§4.50）。
  **`::before` の縦位置に `em` を使わない**: 擬似要素自身の `font-size: 28px` で解決されるため、
  `top:.78em` は 21.8px になり本文1行目の中心（11.6px）から約10px ずれる（v125 で実測して `--marker-line-center` へ）

---

### 4.30 部分の描き直し（v225）

構造の編集のたびに呼ぶ `render()` は、ページの全行を作り直さず、変わった行だけを作り直す（`renderBlockRows` → `renderChangedRows`）。
呼び出し側（52か所）は変えていない。**`render()` の意味は「今のモデルどおりの画面にする」のままで、結果の DOM は丸ごと描き直したときと同じ**
（partialRenderSuite が手順ごとにページを移って戻った結果と比べている）。

- **行を使い回す3つの条件**（1つでも外れたら作り直す）:
  1. 描いたときと同じブロックの**オブジェクト**（添付の行は添付のオブジェクトも）。行のイベントはブロックのオブジェクトを掴んでいる
     （`block.checked = …` など）。中身が同じでも別のオブジェクトなら作り直す。Undo / Redo はこのため、中身（控えの文字列）が今と同じ
     ブロック・添付は今のオブジェクトのまま戻す（`restoreSnapshot` の `reusableObjects`）。
  2. 描いたときと同じ**鍵**（`blockRenderKey`）: ブロックの JSON ＋ 隣や文書全体で決まる見え方（番号付きリストの番号・見出しの番号・
     図表の番号・選択・コードの開閉・グラフが読む表の JSON と番号・ページへのリンクの題名・添付）。目次は毎回作り直す。
     **`renderBlock` が新しいものを読むようになったら、ここへ足す**（足さないと、それが変わっても行が古いまま残る）。鍵は描いた後に取る
     （描くときに表の text・グラフや図の SVG をブロックへ書き戻すため）。
  3. 描いた後に行の **DOM が変わっていない**。`MutationObserver` で `#blocks` を見張り、変わった行に印を付ける（打鍵・その場の描き直し・
     クラスの付け外し・ドラッグの印など、経路を問わない）。入力欄の値とチェックは DOM に出ないので `input` / `change` でも印を付ける。
     `render()` の中の後処理（ロック・検索・図・グラフのペインの印・段組みの直後の印）の変更は「描いた結果」なので、最後に捨てる。
     例外は一時的な `contenteditable` の付け外し（静的選択モード・ページ全体の選択。抜けるときに元へ戻す）。これを数えると、クリック
     1回で全行が作り直しになる。
- **丸ごと描き直すとき**: 最初・ページが替わった・文書を差し替えた（`replaceDocument`）・ロックが変わった・ブロックをまたぐ選択や
  ページ全体の選択の最中・`#blocks` に描いていない要素や同じ id がある・作り直す行が 200 を超えて半分を超える。
- **段組みは段組みごと1つの単位**（中の1行が変われば段組みごと作り直す）。
- **フォーカスとキャレット**: 描き直しはいつも本文からフォーカスと選択を外す（以前の丸ごと作り直しと同じ。外すときの blur の片付けが
  行を変えたら、その行も作り直す）。置き直すのは今までどおり呼び出し側（`focusBlock` など）。
- **CSS: `#blocks` の子に隣接の結合子（`+` `~`）を使わない**。1つでもあると、行を1つ出し入れしただけでブラウザが全行のスタイルを
  計算し直す（5000 ブロックで約 350ms。実測で `+` の規則が原因と切り分けた。`:first-child` / `:last-child` は大丈夫）。
  段組みの直後の行の間隔は app.js が `.after-column-layout` を付けて決める（`markColumnLayoutNeighbours`）。partialRenderSuite の
  `partialRenderRowInsertRestylesLocally` が守る。
- **残っている重さ**: 行の多いページでは、行を1つ入れるだけでもブラウザの1フレームの処理（当たり判定・描画の準備。各行が位置指定の
  要素を数個持つので層が多い）に 0.15〜0.2 秒かかる（5000 ブロック、このクラウドの Linux）。`content-visibility: auto` で半分ほどに
  なるのを確かめたが、行の外へはみ出す要素が切れる・見えていない行の高さが概算になる（スクロールの位置・目次への移動・印刷）ので入れていない。

---

### 4.45 描き直し1回の中で共有する値・まとめた決まり(v279。#204・#205・#206)

- **描き直しの間の控え `renderMemo`**(#205): 図表の番号・見出しの番号・参照の行き先(`referenceTargets`)は render の頭で1回だけ数える。
  描き直しの途中で番号や参照を出すところは控えを使うこと(`fmt.figureNumbers(doc)` などを直に呼ぶと、ブロックの数だけ数え直しになる)。
  提案の状態(`suggestChangeState`)も描き直しの間は控える。描き直しの外で呼ぶときは、その処理の間だけ控えを持つ。
- **選んだ範囲の文字をたどるのは `forEachTextInRange` だけ**(#204)。範囲の頭から歩き、上限は範囲の中の件数で数える。selectionchange からの
  書式の見直しは1フレームに1回なので、テストで selectionchange を送ったら1フレーム待ってから表示を読む。
- **まとめた判定・部品**(#206): 文字を持たない種類 `isTextlessBlockType`、リスト `isListType`、書式つきの本文 `RICH_TEXT_BLOCK_TYPES`、
  ソースの描き直し `afterSourceEdit`、段組みの印 `copyColumnLayout` / `clearColumnLayout`、消した後 `finishBlockRemoval`、ポップアップの置き場所
  `placePopoverNear`、つまみの履歴 `saveDragHistoryOnce`(動かさずに離したら積まない)。同じことを新しく書かずにこれらを使う。
  スラッシュメニューの `SLASH_TEXTLESS_TYPES` は「段落の文字を流し込めない種類」で基準が別(目次・ページを含まない)。

---

### 4.50 本文の見た目の正は document-style.js(v286。#201)

- **本文の色・寸法・書体の値は `document-style.js` の TOKENS だけ**(CSS では `var(--doc-…)`)。style.css に本文の値を直に書かない
  (パレットの色は白を除いて書けない。documentStyleSuite が見る)。保存HTMLの CSS も同じファイルの `portableCss()` が作る。
  document-format.js に CSS の文字列を書かない。
- エディタと保存HTMLで要素とクラスが同じ部品(本文の書式の印・データベースの札・グラフの絵など)の規則は `SHARED_CSS` に1つだけ書く
  (エディタには style.css より前に入るので、編集用の足し(cursor・:hover など)は style.css に書けば勝つ)。DOM が違う所
  (エディタの .block / .block-content と保存HTMLの p・h2…)は、規則は別でも値はトークンを使う。
- 読み込みの順: index.html の `<head>` で document-format.js → document-style.js → style.css。document-style.js は読んだその場で
  `<style id="document-style">` を入れる(最初の描画から値がそろう)。新しい本文の部品を足すときも、色はトークンに足す。
  Highlight の擬似要素(::highlight)には var() を使わず色そのものを書く(`codeTokenCss(…, { literal: true })`)。
- 本文の書式の無害化は `fmt.sanitizeInlineHtml(html, marks)` の1つ。エディタは marks(印の作り方)だけを渡す。app.js と
  document-format.js に同じ名前の関数を置くなら、app.js 側は `fmt.同じ名前(` を呼ぶだけにする(documentStyleSuite が見る)。

---

### 4.57 描き方を1つにする(v300。Issue #268 の 2・3。DESIGN_PRINCIPLES P28)

方針は 2026-10-27〜28 にユーザーと決めた。実装の試作と判断(v300)は、ユーザー不在の間にこちらでした(PR の「判断の記録」)。

**4つの部分**
| 部分 | 中身 | 置き場 | エディタ | 保存HTML |
|---|---|---|---|---|
| 描く | 文書の中身 → ブロック1つ分の HTML(純粋な関数) | document-format.js(`renderPortableBlock` の各部品、`highlightedCodeHtml` など) | 触っていないブロックで使う | 全部 |
| 読む動き | 拡大表示・PDF の画面・ページの切り替え・目次・開閉 | document-format.js(`attachZoomPan`・`attachPdfView`・`moveZoomFocus`…) | 呼ぶ | embeddedSource で埋め込む |
| 編集の層 | 属性・クラス・中身の外に浮かせる道具(つまみ・言語のボタン・表の帯)・キー処理 | app.js・style.css | だけ | 無し |
| 焼き付け | 保存のときだけ(計算結果・グラフの絵・コードの色の印)。同じ入力なら同じ結果 | document-format.js | 無し | 保存のとき |

- 見た目: 文書と閲覧の部分は document-style.js の1か所(TOKENS・SHARED_CSS・PORTABLE_*)。**style.css は編集の道具だけ**を受け持つ。
- **状態で分ける**: 画面に見えているブロックは保存HTMLと同じ描き方。触っている(フォーカスのある)1ブロックだけ編集用の形でよい。
  - コードブロック(v300。試作 A を入れた): 触っていないときは `fmt.highlightedCodeHtml` の色の印の span(保存HTMLの `<pre>` の中身と同じ文字列)。
    触ると素の文字 + CSS Custom Highlight API(以前からの塗り。§4.49)。切り替えは app.js の `enterCodeEditing`/`leaveCodeEditing`。
    - 入るのは **pointerdown(capture)とフォーカス**。押したときはブラウザがキャレットの位置を決める前に入れ替える(フォーカスの時点で入れ替えると、
      ブラウザが掴んでいた文字の節が消えてキャレットが先頭へ飛び、ドラッグの選択も切れた)。capture なのは、行の `onBlockContentPointerDown` が
      押した所の Range を控えるより前に入れ替えるため。
    - 戻すのは blur・pointerup の後の setTimeout。**setTimeout は入力のイベントより後に回ることがある**ので、コードごとの「入った回数」(`codeEditSerials`)を
      控えて、その間に入り直していたら戻さない。押している間(`codePointerBlockId`)も戻さない(ドラッグの最中は静的選択モードでフォーカスが
      #blocks にあるため、フォーカスだけ見ると「離れた」に見える)。
    - 入れ替えは見せ方の変化で編集ではない: 文書・履歴・未保存の印に触れず、MutationObserver の記録を捨てる(行を作り直す理由にしない。
      部分の描き直し §4.45 の「描いた後に DOM が変わっていない」を保つ)。キャレット・選択は文字数で覚えて移す(P27)。
      触っていない形の印は DOM に出さず WeakSet(`staticCodeContents`)で覚える。
    - 色の印の規則は `SHARED_CSS.codeTokens`(エディタにも入る)。触っているコードの Highlight の色(`::highlight(code-…)`)は同じ CODE_TOKEN_COLORS から作る。
    - 触っていないコードは Highlight を使わないので、Range の数は触っているコードの見える所の分だけになる(§4.49 の「見える所だけ塗る」は触っているコードにだけ効く)。
    - 確かめたこと(codeHighlightSuite): 保存HTMLと同じ中身(`codeStaticMatchesSaved`)・触ると素の文字(`codeEditingDomStaysPlain`)・高さが変わらない(`codeSwitchKeepsHeight`)・
      押した所にキャレット(`codeStaticClickPlacesCaret`)・ドラッグの選択(`codeStaticDragSelects`)・Undo・日本語入力・コピー・検索・置換・長いコードの打鍵の速さ(既存の項目)。
    - 未確認: 触っていないコードへ文字をドラッグして落とす(drop)。スマホの長押しの選択。
- **見張り(テスト)**
  - (a) 触っていないブロックは、文書の中身から描いたもの(保存HTML)とエディタの画面が一致: `codeStaticMatchesSaved`(コードだけ。ほかの種類は移したら足す)。
  - (b) style.css が SHARED_CSS の部品に見た目を書かない: documentStyleSuite の `styleCssLeavesSharedPartsAlone`(ゆるい版。同じセレクタか、印だけのセレクタで
    SHARED_CSS の最後の印を含むものに、同じ性質を書いたら落ちる。広い土台の規則 `.ui-icon` などは見ない)。最初に `.math-error` が当たった(インライン数式の
    誤りの見た目を style.css にも書いていた。数式のブロックの誤りだけ `.math-canvas > .math-error` に絞った)。
  - (c) 部品の見た目(計算値)がエディタと保存HTMLで同じ: `tests/parity.mjs` の `partLook`(測る)と `sameLook`(比べる。違った「部分.性質」を diff に並べる)。
    拡大表示の道具(`zoomToolbarSameInEditorAndSaved`)・PDF の画面(`pdfViewSameInEditorAndSaved`)・表のグループの見出し行(`dbGroupHeadSameInEditorAndSaved`。
    要素が違うので側ごとに parts を渡し、位置は box: "offset")がこれを使う。部品を移したら、これで1項目足す。
- **見るだけの部品と Web Components(試作 B。入れていない)**: 拡大表示の右上の道具を `<doc-zoom-bar>`(shadow DOM)にして測った(Chrome 、v300 時点)。
  | 項目 | 結果 |
  |---|---|
  | 保存HTMLの大きさ(拡大表示のある文書1つ) | JS で作る形 +364 バイト(gzip +169)。宣言的 Shadow DOM(DSD)で書き出す形 +87 バイト(gzip +45)/部品1つ |
  | JS なしの見え方 | DSD は描かれる。JS で作る形は何も出ない。ただし**この道具は JS で拡大表示を開いたときにしか出ない**ので、DSD の利点が無い |
  | 印刷 | shadow の中も刷られる(DSD・JS とも) |
  | ページ内検索 | shadow の中の文字も見つかる(window.find で3つとも) |
  | HTML の中の文字(AI が読む) | DSD は `<template>` の中に要素の文字として出る。JS の形は JS の文字列の中だけ |
  | 見た目 | 今の作りと計算値が同じ(枠・地・字・幅 214px・高さ 38px) |
  | 既存の作り・テストとの相性 | `document.querySelector(".doc-zoom-bar")` で見つからない(shadow の外から見えない)。`document.activeElement` は中のボタンでなく `DOC-ZOOM-BAR` になる。直す所: app.js 7・document-format.js 9・テスト 4 ファイル 28 行。`attachZoomPan` の `controls`・`moveZoomFocus` の Tab の回り方も shadow を通す形に変える必要 |
  - 判断: **入れない**。この道具は #266 で HTML(`fmt.zoomToolbarHtml`)と見た目(SHARED_CSS)がもう1か所にまとまっていて、Web Components にしても「1か所」は増えない。
    一方で、フォーカス・選択・セレクタの扱いが shadow をまたぐ分だけ複雑になる(P10・P24)。
  - 次に試すなら: **JS なしでも出る、見るだけの部品**(添付のカード・グラフや図の枠)を DSD で。大きさの増え方は部品1つあたり数十〜百バイト。
    そのときは、shadow の中を読む `partLook` の形(root.shadowRoot から探す)を tests/parity.mjs に足す。
- **移す順番と、今どこまで移したか**(上から順に。移したら表を直す)
  | 順 | 部品 | 描く(HTML) | 見た目 | 動き | 状態 |
  |---|---|---|---|---|---|
  | 1 | 拡大表示の右上の道具 | `fmt.zoomToolbarHtml` | SHARED_CSS.zoomBar・zoomClose | `attachZoomPan`・`moveZoomFocus` | 済(#266) |
  | 2 | PDF を大きく開いた画面 | `fmt.pdfViewHtml` | SHARED_CSS.pdfView | `attachPdfView` | 済(#272) |
  | 3 | コードブロック | `fmt.highlightedCodeHtml`(触っていないとき) | SHARED_CSS.codeTokens | — | 済(v300。状態で分ける) |
  | 4 | 表を見せる高さの上限・目次の幅の数 | — | — | `fmt.tableViewHeight`・`fmt.clampPageTreeWidth` | 済(v300。値だけ) |
  | 5 | 数式のブロック | `fmt.mathBlockHtml`(エディタの `.math-canvas` と保存HTMLの `.doc-math` の中身。どちらにも `.math-block`) | SHARED_CSS.mathBlock(枠の外の置き方だけ style.css と PORTABLE_MATH_CSS) | — | 済(v313。誤りは保存HTMLの形(改行を保つ枠)、空は保存HTMLで案内の分の空き。見張り `mathStaticMatchesSaved`・`mathBlockSameInEditorAndSaved`) |
  | 6 | 表のグループの見出し行 | 保存HTML・エディタとも `tr.doc-group-head`(`fmt.renderPortableTable`) | 1つに(document-style.js) | 開閉(エディタは文書の値で畳む) | 済(v318。§4.72。見張り (c) `dbGroupHeadSameInEditorAndSaved`) |
  | 7 | 添付のカード・音声 | `renderPortableBlock` の attachment(エディタも) | PORTABLE_BASE_CSS・PORTABLE_AUDIO_CSS・PORTABLE_PDF_CSS(エディタにも入る) | ダウンロード(エディタは描いた中身のボタンに動きを足す) | 済(v318。§4.72。Web Components は使っていない) |
  | 8 | ページの切り替え・目次・見出しの位置 | 目次 `fmt.pageTreeBodyHtml`・帯 `fmt.pageNavButtonsHtml`・`renderPortablePagePath`・見出しの位置 `fmt.fillHeadingPath`(エディタも) | `PAGE_TREE_CSS`・`PAGE_NAV_CSS`・`PORTABLE_HEADING_PATH_CSS`(エディタにも入る。style.css は編集の層だけ) | 核の関数(`attachPageTreeResizer`・`togglePageTreePanel`・`headingPathOf` など)を保存HTMLのランタイムが埋め込み、エディタが呼ぶ | 済(v320。§4.73。値は v318 から1か所。見張り renderUnify3Suite の `pageTreeMarkupSame`・`pageTreeLookSame`・`pageBarSameElementsAndLook`・`headingPathSameElementsAndLook`・`pageRuntimeCoreShared` ほか。エディタだけの動き(どのページへ移ってよいか・Undo・ロック・ゴミ箱)は分けたまま) |
  | 9 | 行の中身(全種類) | `renderPortableBlock`(`fmt.renderEditorBlock`) | 本文の規則は document-style.js の1か所(エディタにも入る。style.css は編集の層だけ) | — | 済(v317 で文字のブロック・区切り線など、v318 でコード・数式・グラフ・Mermaid・添付・表。§4.71・§4.72。見張り renderUnify3Suite の (a)(b)(c)。`NOT_YET_UNIFIED` は空) |
  | 10 | 文の中の部品(参照・日付・コード・数式・リンク・色) | `fmt.inlineMarks`・`sanitizeInlineHtml`(1組) | SHARED_CSS(base・blockLink・date・palette) | 編集の層 `decorateInlineForEditing` | 済(v314。§4.69。見張り `inlinePartsSameInEditorAndSaved`) |
- **Issue #268 との関係**: #268 の 1 は #266、2(洗い出し)は #272 とこの節の表、3(ずれを防ぐ仕組み)は見張り (a)(b)(c)。
- **不採用にした案**(2026-10-27〜28 ユーザーと決めたもの)
  - ProseMirror などへの作り替え: 既存の編集の決まり(チップ・表・IME の扱い。P4・P10・P12)を作り直すことになり、得るものより壊すものが大きい。
  - 保存HTMLを開くたびに JS で描き直すだけにする: JS なしで読めない(P1。印刷・AI がファイルを読む・検索の土台が消える)。
  - 1つの定義から2つの実装を変換で作る: 組み立ての手順(ビルド)が増える(P24。今は書いたファイルがそのまま動く)。
  - Mermaid を自前で作る: 大きすぎる。今の同梱(§4.53)のまま。

---

### 4.69 文の中の部品を1つの形に・本文の CSS を絞る(v314。Issue #287 の ①。docs/render-unify-design.md §5)

- **1つの形**: 文の中の部品は、エディタの画面・アプリの中の `block.html`・保存HTMLで同じ HTML。正は保存HTMLの形に、読み戻しに要る属性を足したもの
  (表は document-format.js の `inlineMarks` の上の注釈)。作るのは `fmt.inlineMarks` と `sanitizeInlineHtml`(1組。冪等)だけ。エディタの `createFigureRef` などは
  これに `decorateInlineForEditing`(contenteditable=false・spellcheck・title)を足すだけ。**編集の層は block.html に入れない**(無害化が落とす)。
  画面へ html を入れる所(`setEditableBlockContent`・1行の貼り付け・`cleanupRichPaste`・提案の見せ方)は decorate を通す。足すときも同じ。
- 参照は行き先があれば `a`、無ければ `span.is-missing`(どちらも `data-ref`)。行き先の有無で要素が変わるので、画面の付け直し(`paintFigureRef`)は要素が変わるときだけ
  入れ替える。**参照の印は `a` でもリンクではない**: リンクを扱う所は `a[href]:not(.figure-ref)`(`fmt.isUserLink`)。style.css の本文のリンクの規則も同じ。
  日付は `fmt.dateOfMention`(`datetime`。① より前の `data-date` も読む)。`span.figure-ref`・`dataset.date` を前提に書かない。
- 無害化に行き先を渡す: `sanitizeInlineHtml(html, { refTargets })`(Map か関数。参照があるときだけ呼ぶ)。エディタは `currentRefTargets`(描き直しの間は控え)。
  渡さなければ書き出し中の行き先(`activeRefTargets`)、それも無ければ「参照先なし」(data-ref は残る)。
- **色**: パレットの色は `c-…`・`bg-…`、ほかは style の `#rrggbb`。エディタにも全色の CSS(`SHARED_CSS.palette`)。execCommand の `<font>`・`rgb()` は編集の途中の DOM に
  残ってよい(打鍵のたびの同期 `syncEditableBlock` は DOM を読むだけで作り直さない。キャレットは動かない)。**書式バーの文字色・背景色は、当てる前にクラスを style へ戻す**
  (`paletteClassesToStyle`。ブラウザはクラスの色を外せず、黒を選んでも色が外れなかった)。色のクラスを持つ span を「属性の無い span」として外さない。
  色を読む所は計算値(`getComputedStyle`)で読む(書式バーはもともと計算値)。
- **本文の CSS を絞る**: 保存HTMLの本文の部品の規則は `scoped()`(document-style.js)で `:where(.doc-body)` の下(`<main class="doc-body">`)。頁の枠(body・main・h1・.status)
  は絞らない(`PORTABLE_FRAME_CSS`)。本文の外にある部品(ページの目次・帯・見出しの位置・拡大表示)は、以前は本文の要素名の規則(li・ul・button)から性質を受けていたので、
  それぞれの CSS の頭に同じ値で書いた(`PAGE_TREE_BASE_CSS` など)。**本文の外へ本文の要素を写す部品(拡大表示のグラフの写しなど)を足したら、本文の規則が効かないことに注意**。
  見張り `portableCssScoped`: `:where(.doc-body)` の下で要素名だけのセレクタは決めた要素だけ、絞っていない要素名だけのセレクタは頁の枠だけ。
- 見た目が変わらないことの確かめ: `node editor-pwa/tests/scope-compare.mjs [--base=<git の版>]`(全テストには入れない。前の CSS を git から読むので、値を変えた後では
  意図した変化も食い違いに出る)。見本の保存HTMLを読み、今と前の document-style.js で書き出して、全要素の計算値(疑似要素・位置も)を 1280px・800px、画面・印刷で比べる。
  CSS の組み方を変える作業(③ など)で同じ確かめが要るときに使う。
- 設計の「未確認」の答え: 本文の中の button は添付の Download だけ(機能見本で 8 個)。打鍵のたびの同期は色の span を作り直さない(`colorTypingKeepsCaret`)。

---

### 4.70 エディタの中の文書と画面を木にした(v315〜v316。render-unify ②。docs/render-unify-design.md §6)

- **中の文書は木**(保存形式 2.0 の manifest と同じ形): `page.blocks` は一番上の段の並び。ブロックは `children`・`extraIndent`、段組みは
  `{ id(組の id), type: "columns", columns: [{ width, blocks }] }`。**ブロックは字下げ・段組みの印(`indent`・`columnGroup` など)を持たない**(v316 で
  読むだけの写しも外した。`block.indent` は木のブロックでは常に undefined)。開く(`documentOf`)は読み込みの途中を平らな並びで行い、最後に
  `treeOfFlatBlocks` で木にする。
- **読むときは索引**(`pageIndex(page)` = `fmt.treeIndexOf`。構造の版 `structureSerial` で控える): `flatBlocksOf(page)`・`currentBlocks()` は前から順の並び
  (読むだけ。テストでは凍らせる)。深さ・段組み・親は `depthOf(block)`・`columnOf(block)`・`entryOf(id)`(`parent`・`columns`・`column`・`at`)、部分木は
  `subtreeBlocks(id)`、見えているブロックは `fmt.visibleBlocksOf`。**`page.blocks` を直に回さない**(一番上の段しか回らず子を見落とす。静的な見張り
  `treeCoreNoDirectBlocksLoop`)。fmt の中は `blocksInOrder`・`recordsOfNodes`・`treeNodesOf`(木をたどる。平らな並びなら `blockTreeOf`)。
- **構造を書くのは木の核だけ**(`fmt.editTree`。app.js の入口は `editStructure(page, anchor, edit)`・`spliceFlat(page, start, count, records)`・
  `removeSubtrees`・`removeSingleBlocks`・`ensurePageHasBlock`)。核は操作するブロック(複数なら全部)のまわりの**窓**だけを前から順の**記録**
  `{ block, id, indent, columnGroup?, columnIndex?, columnWidth? }` にして `edit(w)` に渡し、決まり(`normalizeBlockTree`)を通して木へ戻す。
  edit は記録だけを書き換え、**何度呼んでも同じ結果になるように書く**(窓が足りないと核が親の段へ上がって edit を呼び直す。新しいブロックのオブジェクトや
  新しい組の id は edit の外で作る)。記録の字下げ・段組みの印は窓の中で正しい(列の並びの中の窓は印を持たないことがある)ので、印を読んで決める操作は
  `columnAwareAnchors(ids)` で段組みの段を窓に入れる。今までの平らな並びの `splice` は `spliceFlat` で同じ結果になる。書いたら構造の版が上がる。
  窓が正しいことは treeCoreSuite の乱数の比べ合わせ(`treeCoreEditSameAsFlat`)が見張る(窓の選び方を変えたら必ず流す)。
- **平らな並びの形**(字下げ・段組みの印を欄で持つ写し)は、外とやりとりする所だけ: Undo の控え(前から順の文字列。`flatJsonOf(block)` = 索引の印つき)と
  その戻し(`fmt.treeOfRecords`)、クリップボード・複製の写し(`flatCopyOf(block)`)、ゴミ箱のリンク、外の書き換えの比べ方(`fmt.flatCopiesOf`)、
  1.0・Markdown・HTML の取り込み。平らな形を木へ入れるときは `fmt.recordsOfFlat`(ブロックから印の欄を外す)。**木のブロックを `{ ...block }`・JSON で写して
  平らな形の代わりにしない**(印が無く、子の並びが付いてくる)。
- **画面の木**: `#blocks` の中はブロックの入れ物 `.block-node[data-node]` に行 `section.block` と子の入れ物 `.block-children`(閉じたトグルの子は描かない)。
  段組みは `.column-layout.block-node`。**行の左の位置は今までどおり行の `--indent`**(`depthOf`。入れ物は字下げの余白を持たない。持たせると、トグルの中の段組みの
  幅が縮み、列の位置が変わる)。行の間隔は入れ物の上の余白(style.css の .blocks の説明)。部分の描き直しは入れ物ごとに突き合わせ、残す行は全体から引いて
  `moveNode` で動かす。**`#blocks` の直下や行の隣の要素を前提に書かない**(`closest(".block")`・`[data-id]` で探す)。テストで行を数えるときは
  `#blocks .block:not(.column .block)`(段組みの中を除く行)など。
- 保存HTMLの本文(`renderPortableBlockSequence`)は、木から作る前から順の記録(`recordsOfNodes`)を読む(平らな見え方 `flatViewOf` は v316 で消した)。
  木を直にたどる書き方には替えていない(字下げの入れ物 `<div class="indent">` の出し方と、トグルの外の段組みを一番上の段へ出す決まりが字下げの数で
  書かれていて、1バイトも変えずに木の言葉へ移すのは危険が大きいため。③ で描き方を作り直すときに一緒に替える)。
- 速さ(3,000 ブロック): 構造の操作の JS の時間は ② の前と同じ。2 フレームまでの時間のうち、大きい文書の Enter・Backspace・Undo が 50ms を超えるのは
  ブラウザのレイアウト(行の数に比例)と見出しの道筋の計算で、② の前から同じ(docs/render-unify-design.md §6.10)。

---

### 4.71 行の中身を保存HTMLと同じ描き方にする(v317。render-unify ③ の前半。docs/render-unify-design.md §7)

- **移した種類**(`fmt.EDITOR_UNIFIED_TYPES`。v317 で 区切り線・改ページ・ページ・目次・段落・引用・見出し1〜5・呼び出し・箇条書き・番号・ToDo・トグル・
  トグル見出し1〜5)は、行の中身を保存HTMLと同じ `renderPortableBlock` で描く(`fmt.renderEditorBlock`。参照の行き先・番号・目次の範囲はエディタの文脈。
  見出しの番号の span と子は描かない)。行は つまみ + 入れ物 `.block-body.doc-body`(+ 押す所)。**描いた中身にエディタ専用の要素・クラスを入れない**:
  足してよいのは属性(contenteditable・data-id・data-placeholder・data-heading-number・title・role・tabindex・aria-*)と、`.block-content`(芯の印)だけ。
  押す所(ToDo の箱・トグルの三角)は入れ物の外の透明な要素。見張り renderUnify3Suite の (a) が、描いた中身から属性を外した HTML = 保存HTMLの書き出しを見る。
- **編集の芯**(`.block-content`)は描いた要素(p・h2〜h6・li・`.callout-text`・番号の後ろの span・`span.todo-text`・summary の中の要素。`EDITING_CORE_SELECTORS`)。
  文字を持たない種類は入れ物が芯を兼ねる。**芯は行の直下とは限らない**: `.block > .block-content` ではなく `.block .block-content`・`closest(".block")` で探す。
  行の本文の列の箱は `:scope > .block-body`(移していない種類は `.block-content`)。
- **見た目は document-style.js の1か所**: エディタは保存HTMLの本文の規則(`editorBodyCss`)を入れ、入れ物の枠(左右 6px・行の高さ・記号の縦の位置・
  上下の余白 0)は `EDITOR_BODY_FRAME_CSS`。**style.css は描いた中身の要素に見た目を書かない**(見張り (b) `styleCssLeavesBodyAlone`: style.css の規則が
  `.block-body` の中の要素に当たったら落ちる。許すのは状態のセレクタ(:hover・:focus・:empty・選択・提案など)と、カーソル・輪郭などの見た目でない性質)。
  移していない種類にだけ効かせたい style.css の規則は `:where(:not(.block-body, .block-body *))` で絞る(`.block-content` の土台・芯のリンク・参照の色・`.ui-icon`)。
- 空の芯の案内は ::after(::before は保存HTMLの記号と見出しの番号が使う)。選んだときの枠は入れ物(`.block-body:focus-within`)。
- 錨の id(`id="block-…"`)はエディタでは外す(`#block-menu` などエディタの部品の id と重なりうる)。描いた中身の部品のリンク(目次・ページ)は
  人が付けたリンクではない(`USER_LINK_SELECTOR`)。トグルの summary を押したときのブラウザの開閉は止める(開閉は `.toggle-caret` と `.block-children`)。
- 挙動の変化: Shift+↓ でブロックをまたいで選ぶとき、箇条書きの点の要素で1回止まっていたのが止まらなくなった(点が CSS の ::before になったため)。
- 後半(グラフ・Mermaid・添付・表・段組み・ページの枠・数式・コード)は v318 で移した(§4.72)。

---

### 4.72 行の中身を保存HTMLと同じ描き方にする・後半(v318。render-unify ③ の後半。docs/render-unify-design.md §7)

- **全種類が1つの描き方**(`fmt.EDITOR_UNIFIED_TYPES` は全種類。見張り (a) の `NOT_YET_UNIFIED` は空)。新しい種類を足すときは、`renderPortableBlock` に描き方を書き、
  エディタは `EDITING_CORE_SELECTORS`(芯)と編集の層だけを足す(編集の層は、`editLayerOf` に種類を1行足し、`editLayer<種類>` の関数を書く。v333 で renderBlockCore の分岐から分けた)。描いた中身にエディタ専用の要素・クラスを入れない(§4.71)。
- **芯が描いた中身の外にある種類**: 数式の TeX のソース(`SOURCE_OUTSIDE_BODY_TYPES`)。**芯が描いた中身の入れ物そのもの**: 表(打つのはセル)・添付。
  この2つの入れ物の中には題名の入力欄も入るので、芯の listener は題名の欄から来たイベントを受けない(`fromCaptionField`)。文字の位置を数える所
  (`captureCaretState`・`focusBlockAtTextOffset`)は、表なら表の中で数える(題名の段落も入れ物の中にある)。
- **状態で分ける(触っていない形 = 保存HTML、触っている形 = 編集の形)**: コードの文字(v300)に加えて、グラフ・Mermaid のコードの開閉(`details` の open。
  UI 状態 `openChartSources`・`openMermaidSources` を正にし、ブラウザが自分で開け閉めしたとき(toggle)は UI 状態を合わせる)と、図表の題名(段落 ⇄ 同じ段落の中で文字の span だけを編集できる形。
  `editCaptionInPlace`・`showCaptionInPlace`・`captionField`。入れ替えは描き直しを通さない。v319 までは1行の input で、幅・折り返しが保存HTMLとずれた)。
  **題名の文字の欄は input ではない**(`span.block-caption-input[contenteditable=plaintext-only]`)ので、文書全体の受け手で「入力欄の中」を `input, textarea` で見分ける所には `.block-caption-input` も足す
  (全体の keydown は document の capture で受けるので、欄の stopPropagation では止まらない)。**畳んだ `details` の中の要素は大きさを持ったまま描かれず、フォーカスも入らない**
  (見えるかは `checkVisibility()` で見る。`getBoundingClientRect` の高さでは分からない)。
- **保存HTMLのランタイムが足すもの**(添付の src・PDF の枠の iframe と「押すと大きく開く」・再生できないときの一言)は、エディタも同じ形で足す
  (`hydrateAttachmentBody`・`markMediaUnplayable`)。見張り (a) はそれらを外して比べる(`RUNTIME_PARTS`・`RUNTIME_CLASSES`)。
- **外に重ねる道具の置き場所**: 添付の幅・高さのつまみ・寄せのボタンは、ResizeObserver で絵の箱・名前の帯を測って置く(`placeAttachmentTools`)。
  置いたこと(style の書き換え)は行を作り直す理由にしない(MutationObserver の記録を捨てる。コードの見せ方の入れ替えと同じ)。
- **表**は入れ替えではなく、編集の表そのものを保存HTMLと同じ要素にした(`fmt.renderPortableTable` に `cellAttrs`・`rowAttrs`・`groupAttrs` の口)。
  表の芯の印は `.editor-table`(見張りの `EDITING_CLASSES`)。スクロールの入れ物は保存HTMLと同じ `.doc-table-scroll`(列の幅を決めた表・見せる高さを決めた表だけ。
  無い表は箱が無い)。高さのつまみのドラッグの間だけ、箱の無い表を箱に入れる。
- **Mermaid の図の中のクラス**(`g.main`・`g.title`・`marker.block` など)は、エディタの style.css の同じ名前の規則に当たる。描いた中身に入れたので、
  style.css の土台の規則は `:where(:not(svg *))` で図の中を外した。図(SVG)の中の id(`pagelith-mermaid-…`)は図の中の規則が使うので外さない。
- **保存HTMLの本文の書き方**: `treeWalker` で文書の木をそのまま前から順にたどる。トグルの外の段組みを一番上の段へ出す決まり・字下げの入れ物の
  出し方は以前の平らな記録の書き方と同じで、出力は1バイトも同じ(`portableTreeWalkSameAsFlatOrder` が、乱数の 400 文書の出力の SHA-256 を見る)。
- **値を1か所に**: 段組みの列の幅(`fmt.columnWidthOf`・`columnGridTemplate`)・列の間・縦に積む幅(document-style.js の `COLUMN_*`。エディタの規則は
  `EDITOR_COLUMNS_CSS`)、狭い画面の境目(`fmt.NARROW_LAYOUT_QUERY`。エディタの目次を重ねる規則は `EDITOR_FRAME_CSS`)、カバーの高さ(`--doc-cover-height`)。
  エディタに入れる document-style.js の規則は style.css より前に入るので、style.css の同じ強さの規則に負けない形(`.blocks …`・`body …`)で書く。
- 残したもの: エディタの段組みの要素(.column-layout・.column・つまみ)は保存HTMLの .doc-columns と別(行ごとのつまみの欄と列の間のつまみの段があるため)。
  ページの切り替え・目次・見出しの位置の読む動き(§4.57 の表の 8)。#268 の G(目次の「未分類」の下の余白)・I(ページの上の帯)は確かめていない。
  → v320 で段組みの枠・ページ目次・ページの帯・読む動きの核も1つにした(§4.73。G は保存HTMLの値にそろう)。
- 見た目の選択はユーザー不在の間に推す案で決め、画像と理由を `.claude/review-287/README.md`(リポジトリの外)に並べた(5〜7 の行)。

---

### 4.73 ページの枠・段組みの枠も保存HTMLと同じ要素・同じ規則に(v320。render-unify ③ の続き。docs/render-unify-design.md §7)

v318 で「値だけ1か所」にして残した、ページ目次・段組みの枠・ページの帯・読む動きを、行の中身と同じ方針(保存HTMLの形を正にし、エディタは同じ要素・
同じ規則を使い、エディタだけの部品は編集の層に分ける)で1つにした。ユーザー指示「二か所で管理したい理由がなければ一か所でできるように、今までの方針に
合わせて実装してほしい」(2026-10-30。きっかけは #268 の G: 目次の見出しと最初の項目の間がエディタ 4px・保存HTML 7px)。

- **ページ目次**: 中身は `fmt.pageTreeBodyHtml`(見出し・ul・a.doc-page-tree-item。href はページの錨、data-page-id はページの id)。見た目は
  document-style.js の `PAGE_TREE_CSS`(目次・幅のつまみ・狭い画面で重ねる規則)。左に置く規則は「ページを1つずつ見せる状態」html.doc-pages-ready の下にあり、
  **エディタは index.html の html にいつもこの印を付ける**(保存HTMLはランタイムが付ける)。エディタの目次は描き直すたびに innerHTML で作り直し、
  押す・右クリック・乗せるは目次の入れ物で受ける(initPageTreeEvents。項目は a なので、押したら preventDefault してページを切り替える。中ボタン・
  Ctrl+クリックで別の窓に開かない・引きずって本文へ落とさない)。編集の層: 今いるページ・鍵の印(項目の中)・ページのメニューの「…」(項目の後ろの兄弟。
  項目の右端に重ね、出ている間だけ項目の右の余白を広げる)・ゴミ箱(目次の最後)。テストで「…」を探すときは `li` の `:scope > .page-tree-more`。
- **段組みの枠**: エディタも section.doc-columns(②の入れ物 .block-node.is-columns を兼ねる)・div.doc-column。並べ方・列の間・縦に積む規則は
  `COLUMNS_CSS`(`:where(.doc-body,.blocks)` の下)。**列の中の余白は組みごと**(保存HTMLの列の中のブロックは行のつまみの欄を持たないので 54px、エディタは
  行がつまみの欄を持つので 4px。エディタの規則は `:where()` で詳細度 0 にして、積む規則に負けるようにする)。列の間の幅のつまみ(.column-resizer)は
  **列の後ろにまとめて置き**、左の列と同じ升(`grid-area: 1 / k`)の右端から列の間へはみ出させる(外の幅 0。見張り `columnResizersSitInGaps`)。
  つまみが升を使うので**列も升を書いて置く**(書かないと、自動で並ぶ列がつまみのいる升を飛ばす)。列どうしが隣り合うので、保存HTMLと同じ「列 + 列」の規則が効く。
  絶対位置(枠を position: relative にして grid-column で指す形)も試したが、3,000 ブロックの入れ子の文書で構造の操作の描画が約 2ms 遅くなったのでやめた。
- **ページの帯**: ☰ ← → は `fmt.pageNavButtonsHtml(id の頭)`(button.doc-page-nav)、場所は `fmt.pagePathNavHtml`・`renderPortablePagePath`
  (a.doc-page-path-item に data-page-id。エディタは押すとページを切り替える)。見た目は `PAGE_NAV_CSS`。エディタは index.html の置き場(`<i data-page-nav>`・
  `<i data-page-path>`)を app.js の頭で差し替える。1ページの文書の場所は中身が空で :empty で隠れる(hidden は使わない)。style.css の全体の button の規則は
  `.doc-page-nav`・`.doc-heading-path *` を外す(当てると保存HTMLの規則の足りない性質を上書きする)。
- **読む動きの核**(§4.57 の表の 8): document-format.js の `markCurrentPageTreeItems`・`syncPageTreeToggle`・`togglePageTreePanel`・`closePageTreeOverlay`・
  `syncPageNavButtons`・`attachPageTreeResizer`・`showCutPageTreeTitles`・`headingPathOf`・`placeHeadingPath`・`fillHeadingPath`(と以前からの
  `createPageHistory`・`clampPageTreeWidth`)。保存HTMLのランタイムは embeddedSource でソースを埋め込み、エディタは呼ぶ。**埋め込むので、核の関数は外の名前を
  clampPageTreeWidth・NARROW_LAYOUT_QUERY と核どうしの名前だけ使う**(ランタイムは同じ名前で先に置く)。見張り `pageRuntimeCoreShared` が、核が保存HTMLに
  埋め込まれていること・app.js が同じ関数を呼ぶこと・app.js に同じことの書き直し(幅の変数・開閉の印・戻る/進むの計算・帯の置き方)が無いことを見る。
  見出しの位置の帯もエディタが nav.doc-heading-path・`PORTABLE_HEADING_PATH_CSS`(地は保存HTMLの白。前のエディタは画面の地 #fbfbfa)。
- **分けたまま残したもの(理由)**:
  - エディタだけの部品: ページのメニュー・ゴミ箱・鍵の印・ツールバーのメニューと書式バー(保存HTMLに無い)。
  - 置く枠: エディタの目次とつまみはアプリのグリッドの列(保存HTMLは flex の帯)。保存HTMLの帯の枠(sticky・余白・下の線)とエディタのツールバー。
    見出しの位置の帯の上・左・文字の頭の測り方(エディタはツールバーの下端と行の芯、保存HTMLは帯の下端と main の余白。置き方の関数は同じ)。
  - 段組みの列の中の余白(上のとおり)と、エディタが空の列も描くこと(落とし先が要る。保存HTMLは中身の無い列を書かない)。
  - 動き: どのページへ移ってよいか・移ったあとの描き直し・Undo でのページの切り替え・ロック・ゴミ箱(エディタの switchToPage)、外を押して目次を閉じる
    ときの除外(エディタはページのメニューも除く)と Esc(エディタはほかのメニューと同じ受け手)、見出しの行の一覧の作り方と打鍵で計算を省く決まり(v221)、
    幅を覚えること(localStorage)。
- 見た目の選択(ユーザー不在の間に推す案で決めた): `.claude/review-287/README.md` の 10〜13 の行(目次の行の間・線の位置・☰ ← → の幅・見出しの位置の地)。
- 速さ: 作業の前(6887ec4)と同じ(CHANGELOG v320)。段組みのつまみを絶対位置にすると入れ子の大きい文書で描画が遅くなる(上)。

### 4.92 標準の書体は同梱し、保存 HTML には使っている字・太さだけを切り出して入れる(v431。Issue #387)

- 書体の一覧の正は `font-subset.js` の `FONTS`(名前・ファイル・太さの軸)。CSS の書体の並びの正は `document-style.js` の `SIZES`(font・mono・serif・math)。
  `document-format.js` の `DOCUMENT_FONT_STACKS` は `SIZES` を読むだけ(読み込みの順が後なので、使うときに読む)
- **エディタ**: 同梱の書体を `@font-face`(アプリの `fonts/` の URL)で読む。本文の書体(Noto Sans JP)が届いてから最初の描画をする(`editorFontsReady`。届かなくても 3 秒で描く)。
  届く前に描くと、届いたときに行が組み直されて動き、その間に測った位置がずれた。本文を `visibility: hidden` で隠す形は、`innerText` が空になってタブのテストが落ちたのでやめた
- **保存**: `buildSaveHtml` が、書き出した HTML を `FontSubset.embed` に通す。使っている書体だけを、使っている字・太さだけ切り出し(hb-subset の WebAssembly)、
  WOFF(1.0。表ごとに zlib)に包んで、最初の `<style>` の前に `<style id="document-standard-fonts">` の `@font-face`(data:)で入れる。JavaScript が動かなくても効く
  - 字の集め方: 本文の書体と絵文字は HTML に出てくる字の全部(実行時の画面の言葉・CSS の content も入る)。等幅・明朝・数式は、その書体で描く所(コード・その書体を付けた文字・数式)の字だけ。
    全部の字を入れると、日本語の書体3つ分で倍ほどになった
  - **数式の書体には、文字として書かれない字も入れる**: MathML は1文字の変数を数学用の斜体(E → U+1D438 など)に置き換え、根号(√)を書体から取って組む。
    これが無いと保存 HTML だけ別の書体で補われ、数式の幅がずれた(mathParitySuite が見つけた)
  - 太さ: CSS の font-weight と、書体の変数(`--doc-…-weight`。題名の 760 など)から、使っている一番細い〜一番太い太さに軸を絞る
  - 切り出せなかったときは書体なしで保存し、知らせる(保存は止めない)。外での書き換えの見張りの控え(`lastWrittenFile`)は、書体を入れたあとの長さにする
- **印刷**: 印刷の枠には切り出さず、アプリの同梱の書体を URL で読む `@font-face` を同じ id の `<style>` で入れる(印刷のたびに待たせない)
- **CSP**: WebAssembly を動かすため、エディタ(index.html)とデスクトップ版(tauri.conf.json)の script-src に `'wasm-unsafe-eval'` を足した(eval そのものは許さない)
- **同梱**: 書体(約 60MB)はデスクトップ版の同梱(`stage-frontend.mjs` の `fontFiles` が `fonts/` を全部入れる)にだけ入れ、SW の先読みには入れない
  (製品はデスクトップ版。ブラウザ版のテストのたびに 60MB を先読みさせない。appSplitSuite も、`fonts/` だけは SW に無くてよいとしている)
- **テスト**: 測る前に、使う書体が届くのを待つ(`document.fonts.ready`)。等幅・数式・絵文字の書体は、使う所が出たときに読み込むので、届く前に測ると位置がずれる
- OFL の名前の予約: Noto Sans JP・Noto Sans Mono CJK JP は「Source」、STIX Two Math は「TM Math」。使う書体名には入っていないので、切り出した写しも同じ名前でよい
- **開き直して続きを書くとき**: エディタは保存 HTML の中の一部だけの書体を使わず、同梱の書体を丸ごと使う。書き足した字も描け、保存し直すと切り出し直す(standardFontsSuite の `reopenedDocumentEmbedsNewChars`)
- Google Fonts から取る作りは、しないことにした(2026-12-13 ユーザー決定。Issue #387 を閉じた)。標準のほかの書体は PC の書体を使う(§4.93)

### 4.93 標準のほかの書体は PC の書体を使い、保存 HTML には使っている字だけを入れる(v432。Issue #400)
- ユーザー決定(2026-12-13): 書体は PC に入っているものから選ぶ。保存では使っている字だけを入れる。開いた PC に同じ名前の書体があればそれで描く。
  無ければ注意を出し、前に書いた字は保存されていた形で描く(新しく書いた字は別の書体)。保存し直しても前の字の形は捨てない。
  丸ごと入れるかは文書ごとの設定(添付メニューの「書体の埋め込み…」。既定は使っている字だけ。保存のたびには聞かない)
- **読み口**: デスクトップ版は Rust の `fontdb`(MIT)で OS の書体を読む(`system_font_families`・`system_font_face`・`read_system_font`)。
  Linux の WebKitGTK にはブラウザの Local Font Access(`queryLocalFonts`)が無いため。ページは一覧が返した顔の番号でしか書体のファイルを読めない(任意のファイルを読ませない)。
  ブラウザ版は `queryLocalFonts` が使えるときだけ(製品ではないので、それ以上の手当てはしない)
- **文書の記録**: 付けた時点では `doc.fonts` に名前だけ(`{ id, family }`。添付なし)。保存の前(`prepareDocumentFonts`)に PC の書体のファイルを読み、使っている字だけを切り出して(font-subset.js の `subsetToWoff`。TTC は顔の番号で選ぶ)添付にし、
  `subset: true` を付ける。太字に使っていれば太字の顔も入れる(`weight`。可変の書体は1つ)。ASCII はいつも入れる。中身が前と同じ(sha256)なら前の記録をそのまま使う(保存のたびに添付が変わらない)
- **PC にあるとき subset を読み込まない**: 同じ名前の FontFace を足すと、PC の書体より先に使われ、新しく書いた字が欠ける(subset に無い字は別の書体で補われる)
- **前の作りで丸ごと入れた文書**(`subset` の無い添付つきの書体): 開いたときに設定を「丸ごと」(`settings.fontEmbed: "full"`)にする。保存し直しただけで書体が一部に減り、開いた先で続きが書けなくなるのを防ぐ
- 保存形式 2.7(足すだけ): `settings.fontEmbed` と書体の `subset`。古い版のアプリは知らない鍵を読み捨て、添付の書体はそのまま読み込む
- テストは偽の PC の書体を使う(`usePcFonts`。`queryLocalFonts` と権限を差し替える)。Rust の読み口は exe で確かめる
- **埋め込みの許し(fsType)**: 保存の前に書体の OS/2 の fsType を読む(font-subset.js の `embeddingPermission`。TTC は顔の番号で)。禁止(0x0002 で 0x0004・0x0008 が無い)・画像だけ(0x0200)は入れず、一部不可(0x0100)は丸ごとのときだけ入れる(#387 の項目5。v434)。
  印は書体が名乗る目安にすぎず、HTML に入れて配ってよいかはライセンスしだい。Windows の書体の多く(メイリオ・游ゴシック・Arial など)は 0x0008、BIZ UD ゴシックは 0x0004 だった

### 4.94 文字の太さ(W1〜W9)は、選んだ字を太さの span で包む。太字とは重ねない(v433)
- 当て方は execCommand を使わず、範囲の字を `<span style="font-weight: N">` で包む(`setSelectedWeight`)。execCommand の fontSize などを目印に使うと、
  ブラウザが範囲の中の同じ性質(大きさ・書体)を消すため
- 内側の指定が勝つ: `<b>` の中の太さの span は、その太さになる。保存形式では `bold` と `weight` を同じ字に重ねない(読むときに外側を捨てる)。
  太さを付けた字の太字ボタンは、`<b>` では効かないので太さで付け外しする(太字 = W7、外すと W4)
- キャレットだけ(範囲なし)で選んでも何もしない(文字の大きさと違い、打つ字に持ち越さない)
