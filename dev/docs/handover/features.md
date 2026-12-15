# 引き継ぎ資料 §4: そのほかの機能(名前・Mermaid・提案・段組み・文書チェック・拡大表示・図の取り出し)

[HANDOVER.md](../../HANDOVER.md) の §4(アーキテクチャ上の重要な前提)のうち、この分野の節。節の番号は HANDOVER.md の頃のまま
(コードのコメントの「HANDOVER §4.57」などは、この番号で引く。どのファイルにあるかは HANDOVER.md の §4 の索引)。

---

### 4.26 アプリ名 Monolio（v222。ユーザー確定。旧名 Pagelith は v171〜v221）

読み: モノリオ。正式表記は英字の **Monolio**。由来（mono + biblio =「1つのファイルに、すべての知識を収められる」）と、検討して外した
候補は [NAME_ORIGIN.md](../../NAME_ORIGIN.md)。商標とドメインは未確認。旧称は Pagelith（v171〜v221。読み: ページリス）、その前は Doc Editor
（PWA の題名は Doc Editor PWA、manifest は Single HTML Document Editor）。

- **変えた（利用者の目に触れる名前。v171 で Pagelith にしたときと同じ範囲）**: 画面の題名（`<title>`）・PWA の manifest（name / short_name /
  description）・デスクトップ版の productName とウィンドウの題名（tauri.conf.json）・確認ダイアログの題名（main.rs）・インストーラーの名前
  （productName から付く。`Monolio_0.1.0_x64-setup.exe`）・Cargo のパッケージ名（`monolio`）と実行ファイルの名前（`[[bin]]` の name で
  `Monolio.exe`。v171〜v221 は `pagelith` / `Pagelith.exe`、その前は `doc-editor-desktop`。v171 のユーザー指示「リポジトリ名など、いろいろ
  それに合わせて変えておいてほしい」に倣って揃えた。Cargo.lock も合わせ、`cargo metadata --no-deps --offline` で読めることを確認。exe はビルドして
  いない）・package.json と package-lock.json の name（`monolio`。npm スクリプトはそのまま）・Cargo.toml の description・開けなかったときの
  知らせ（「開けませんでした: Monolio の文書ではありません」）・README（ルートと editor-pwa）・機能見本（`sample/monolio-features.html` に
  改名して作り直した(今は `../docs/sample/`(いちばん上の docs/) に日本語版と英語版 `monolio-features.en.html` を置く)。中のリポジトリへのリンクは実在の URL `woodenCaliper/Pagelith` のまま）・この資料・CHANGELOG・FEATURE_TEST_CHECKLIST・
  CLAUDE.md の冒頭。保存HTMLにはアプリ名が出ていない（閲覧画面のフッター等は無い）ので、1ページの golden は変わらない
- **変えない（互換のための内部の識別子。理由はコードのコメントにも）**:
  - 保存ファイルの形式名 `SingleHtmlTechnicalDocument`（と manifest の script の型 `application/vnd.single-html-doc+json`）: 変えると既存の
    ファイルが開けなくなる
  - Tauri の bundle identifier `com.doceditor.desktop`: 変えると別アプリとしてインストールされ、既存の設定・保存場所と切れる
  - Service Worker のキャッシュ名の接頭辞 `doc-editor-pwa-`: 画面右下の版数の表示と古いキャッシュの掃除が、この接頭辞で見分ける
    （版数は通常どおり上げる）
  - クリップボードの形式 `application/x-doc-editor-blocks+json`・`doc-editor-blocks`・`data-doc-editor-blocks`: 版の違うタブの間でも
    ブロックを貼り合えるように
  - 内部の目印（`__doc-editor-load-local-fonts__`・`__doc-editor-mixed__`・`__doc-editor-font__`・`window.__docEditorPages`）・フォルダ名
    （`editor-pwa/`・`src-tauri/`）
  - localStorage のキー `pagelith-page-tree-width`（v199。目次の幅）と `pagelith-heading-path`（v205。見出しの道筋の入/切。切ったときだけ "off"）と
    `pagelith-content-width`（v260。本文の幅。px の数か "full"。既定の 920px のときは消す）: 変えると利用者の好みが忘れられる
  - 保存HTMLの Mermaid の図の id の接頭辞 `pagelith-mermaid-`（v194〜。`fmt.MERMAID_SVG_ID_PREFIX`）: 保存HTMLに入っていて、読み込むときに
    `MERMAID_ROOT_ID` がこの接頭辞で確かめる。変えると、それまでに保存した文書の図が取り込みで捨てられる
  - Mermaid を読み込む `<script data-pagelith-mermaid>` の目印と、テストのポート・出力先の環境変数 `PAGELITH_TEST_PORT`・`PAGELITH_TEST_OUT`:
    内部の目印で、目に触れない。変えても得が無いので据え置き
  - リポジトリ名（GitHub の `woodenCaliper/Pagelith`）とリポジトリのフォルダ名: GitHub での改名はユーザーの操作（改名しても GitHub は旧い URL
    から転送する）。アカウント名・組織名の `Monolio` は他人が使っている（NAME_ORIGIN.md）
  - `.claude/launch.json` の構成名（`editor-pwa`・`editor-pwa-4173`）: Claude Code の設定なので、実装者はほかのセッションの依頼では
    変えない（ユーザーの判断・操作を待つ。変えるなら preview_start の名前も合わせて変わる）
  - ファイルの保存・開くダイアログの種類の説明「Single HTML document」（アプリ名ではなく、ファイルの種類の説明）
- **まだ確かめていないこと**: exe をビルドしていないので、旧版（Pagelith.exe・doc-editor-desktop.exe）から更新インストールしたとき、
  古いフォルダ・ショートカット・実行ファイルが残るかどうかは未確認（bundle identifier は同じ）。次に exe をビルドするときに確かめる
- テスト（`appNameSuite`）: 目に触れる名前と Cargo の名前がすべて Monolio であること（`appNameIsMonolio`。v221 までは `appNameIsPagelith`）と、
  変えない識別子が変わっていないこと（`appRenameKeepsInternalIds`。v222 から Mermaid の id の接頭辞と localStorage のキーも見る）

---

### 4.27 Mermaid の図（v194。形式 0.8.5）

ユーザー「Mermaid は導入済みか」→「はい、図は SVG です」。設計は PdM 決定（グラフのブロックにそろえる）。

- **モデル**: `{ type: "mermaid", text: コード, mermaidSvg: 最後に描けた SVG }`。コードが正で、SVG は描いた結果（グラフの `chartSvg` と同じ）。
  保存HTMLは SVG を載せる（`renderPortableMermaid`。`.doc-chart.doc-mermaid` の中に畳んだコードの `<details>`・SVG・題名）。Mermaid を読まずに図が出て、印刷にも出る
- **Mermaid 本体**: `editor-pwa/vendor/mermaid/mermaid.min.js`（12.2.0 の IIFE 版。v223 で 12.1.0 から上げた。MIT。約4MB）。**npm には入れない**（パッケージが 122MB で、
  node_modules はコミットしている）。**v291 から npm の配布物そのままではなく、elkjs を取り除いて作り直したもの**（§4.53。`npm run mermaid:build`）
  - **脆弱性の確認（2026-10-15）**: 公表済みの4件（CVE-2026-41159 書体の指定からの CSS の入り込み・CVE-2026-41148 classDef からの
    CSS の入り込み・GHSA-6x64-9x62-f2gx 兄弟セレクタで図の外へ効く CSS・CVE-2026-71438 設定のプロトタイプ汚染）は、どれも 11.16.0 以前が対象。
    同梱の 12.1.0 にアプリと同じ設定で攻撃を描かせ、効かないことを確かめた（書体の指定は攻撃の値だけ落ち、アプリの設定の themeCSS まで
    Mermaid が無害化する）。mermaidSuite の `mermaidLib…` の項目がこれを見張る。最新の 12.2.0 は他のプラグインへの対応だけで、セキュリティ修正は無い
  - **版を上げるとき**: ①`editor-pwa/vendor/mermaid/build/build-mermaid.mjs` の版・integrity(`npm view mermaid@<版> dist.integrity`)を直して作り直し（§4.53）、LICENSE を差し替え、README の版数を直す ②全テスト（mermaidSuite の攻撃の項目と、種類ごとの描き方の
    項目が通ること）③`node sample/build-sample.mjs` で全種類が ok か（v196 で全種類を描いて無害化の前後を比べた見本）④SW の版数を上げる。
    クラウドの環境は npm・CDN・GitHub への通信が塞がれていて、ここではファイルを取れない（環境のネットワーク設定で許可するか、手元で取って渡す）
- **遅延読み込み**: `loadMermaid()` が `<script data-pagelith-mermaid>` を足す。呼ぶのは `refreshMermaidBlocks()`（`render()` の最後）だけで、
  **文書のどのページにも図が無ければ何もしない**（mermaidSuite `mermaidNotLoadedWithoutDiagram`・`…ForDocumentWithoutDiagram`）。
  読み込みに失敗したら次の描画で読み直す。設定は `securityLevel: "strict"`・`htmlLabels: false`（文字も SVG の text。foreignObject なし）・
  `suppressErrorRendering: true`（誤りのとき Mermaid が body にエラーの図を描かない）。v196 で `themeCSS`（ジャーニーの区切りの控えの
  文字を本文の色に）と `sankey.linkColor: "source"`（既定の gradient は図の外の id を指し、無害化で流れが消える）を足した
- **id**: 描くたびに `pagelith-mermaid-連番-乱数`（`fmt.MERMAID_SVG_ID_PREFIX`）。Mermaid は id で要素を探すので、画面に同じ id の図が
  あると描きかけではなくそちらを拾う。描く場所も描くたびに作って捨てる見えない箱（`.mermaid-sandbox`）。描き終えたら、Mermaid が
  body へ置いたかもしれない `#d…`・`#i…` も消す
- **描き直し**: 結果はコードの文字列ごとに控える（`mermaidResults`。64件まで）。どのブロックに当て済みかはブロックの物に結ぶ
  （`mermaidShownFor` は WeakMap）ので、Undo・貼り付け・複製で物が替わっても控えからすぐ当たる（描き直さない）。入力は 300ms 待つ。
  保存・印刷の前は `settleMermaidRenders()` で描き終えるまで待つ（最大 15 秒）。ほかのページの図も描く（保存に載る図を新しくしておくため）
- **誤り**: 図の下に Mermaid の文言（`.mermaid-errors`）。前に描けた図は薄くして残し、保存HTMLにもその図が載る（コードは誤りのまま）
- **無害化**（`fmt.sanitizeMermaidSvg`。開く・貼り付ける＝`sanitizeImportedContent`、描いた直後、画面に出す前、保存の4か所）: XML として読み
  （`&nbsp;` は `&#160;` に。v177 の罠）、許可リストの要素と属性だけで組み立て直す。`a`・`switch` は中身だけ。根の id は
  `pagelith-mermaid-` で始まるものだけ、中の id は根の id を**含む**ものだけ（アプリの要素の id と重ねさせない。v196 まで「始まる」だったが、
  特性要因図などは `ishikawa-arrow-根の id` の形で矢印が消えていた）。入れ子の `<svg>` は許す（v196。アーキテクチャ図のアイコン）。`href` と `url(…)` は
  図の中の id だけ。`<style>` は `CSSStyleSheet` で読み直し、「#根 の中の要素」（#根 の直後が空白か `>`。`~` `+` は外を選ぶので捨てる）の規則と、
  #根 の文字の指定（書体・大きさ・色）と `@keyframes` だけ残す（`<svg>` の中の `<style>` はページ全体に効くため）。根の `class` は捨て、
  `style` は `max-width` の数だけ（アプリの CSS のクラスや固定配置で画面を覆わせない。v196 から、後ろに CSS 変数が並んでいても拾う）。
  v196 で同梱の全種類を描き、無害化の前後を画素で比べた（機能見本の「図(Mermaid)の全種類」。差はジャーニーの書体だけ）。
  eventmodeling だけは箱の文字が foreignObject でしか出ないため描けない（見本から外した）。Mermaid の実際の出力（流れ図・シーケンス・クラス・状態・
  ER・円・ガント・ジャーニー・マインドマップ）で、規則は1つも落ちないことを確かめた（落ちるのは根の class と、シーケンス図の接頭辞なしの id 2つ）
- **ロック**: `lockContentKey` から `mermaidSvg` を外した（描くたびに id が変わるので、入れるとロックしたページで描いただけで戻される）
- **コピー**: text/plain はコード（SVG の文字には `<style>` の CSS が混ざる）
- テスト: `mermaidSuite`（34項目。挿入・/図・描き直し・誤り・漏れなし・保存と読み直し・保存HTMLの表示と印刷・細工した SVG・ロック・複製・コピー・形式）

---

### 4.37 提案(v240。形式 0.8.14)

- **AI 向けの案内は ../docs/format/index.md**(いちばん上の docs/。GitHub Pages で配るため)(英語。ファイルの形・ブロックの値・提案の書き方・書き戻し方。保存ファイルの注釈のリンク先)。
  保存の形(manifest・ブロックの値・提案の形)を変えたら案内も直すこと。aiGuideSuite が案内の書き戻しの例と提案の例をそのまま実行して、
  Monolio で開けることを確かめる(案内が古くなると赤になる)。
- **提案は中身(pages)の外**(manifest の suggestions)。採用したときだけ pages を書き換える。だから「AI がファイルを直接書き換えて、開いて
  いる人の編集と食い違う」ことが起きない。AI に頼む書き方は「pages を書き換えずに suggestions に足す」(先頭の注釈 3 に書いた)。
- 外から来る内容なので、開くときに normalizeSuggestions(document-format.js)で決まった形に直す。id・before は AI が書かなくてよい
  (id は振り、before は prepareSuggestions が開いた時点の値で埋める)。足すブロック(insertBlock の item)からは図の絵を捨てる。
  文字の書式(html)は本文と同じく描くときに無害化する。
- **決めた結果は消さずに残す**(result・hunkResults・status "done")。提案した側へのフィードバックになる。決め終わった提案はパネルにも本文にも出さない。
- **差分を見せている段落の中身(.sg-text)は本文ではない**。DOM から本文へ読み戻す処理(syncEditableBlock・つなぐ処理など)を
  足すときは、提案中の行を読まないこと(v241。読むと消える文字と増える文字の両方が本文に入った)。
- **ブロックを選んで行う操作(書式・書式のクリアなど)も、提案中の行を飛ばす**(suggestionHoldsEditable。v242)。選んだブロックの
  中身を DOM から読む新しい操作を足すときも同じにすること。
- **決めていない「足す」提案のブロックは、文書のブロックと同じに扱う**: 添付の掃除(removeUnusedAttachments)は「使われている」に数え、
  開くときの直し(sanitizeImportedContent)は本文のブロックと一緒に通す(添付の id の付け直しが届くように。v242)。
- 段落ごとの書き換え(html つき)は、html の文字(suggestHtmlText)が text と合うときだけ採用できる(合わなければ「中身が合わない」)。
- 提案のパネルは body 直下の固定の欄(z-index 25)で、ツールバー(z-index 5 の重なり)の中に浮かぶものより上に来る。パネルの上端は
  ツールバーの下端、検索・置換のバーが開いている間はその下(placeSuggestPane。帯とバーの大きさが変わるたびに置き直す。v243・v285)。
  **上端を数字で決め打ちしない**(96px と決め打ちしていて、複数ページで高くなった帯(124px)にかぶり、狭い画面で色のボタンが押せなかった。#243)。
  帯の書体・大きさ・色の一覧は、開いている間だけ帯ごと z-index 26 にしてパネルより上に出す(.toolbar:has(...))。**ツールバーから右側へ浮かぶ
  ものを足したら、パネルと重ならないかを見ること**。
- DOM の文字位置とモデルの文字位置を合わせる処理(searchDomRange など)は、差分の増える側(.sg-ins・.sg-new)を数えない(v243)。
- **まとめて当てるときは、1つ当てるたびに文書が変わる**。当てる直前に suggestChangeState で確かめ直す(順は 文字・セル → 足す → 消す)。
  同じ所への2つの提案は、先のものだけが入り、後は「古い」で残る(v241)。
- 本文の差分は renderBlock の後の decorateSuggestionRow で付ける(renderBlockCore は元のまま)。描き直しの鍵(blockRenderKey)に提案の状態を
  入れてあるので、部分の描き直しでも差分が付け直される。**提案の見え方を変える状態を足したら、suggestBlockRenderKey にも足すこと**
  (足さないと、部分の描き直しで古い差分が残る)。足すブロックは仮の行(id "sg-"+変更の id)で、文書には入っていない。
- 提案中の段落・セルは contentEditable=false(差分の印が文字に混ざらないように)。式のセルの描き直し(paintTableCell)は sg-cell を飛ばす。
- 語句の分け方は suggestHunks: 共通の頭と尻を除いて LCS、数・英字・単位(℃ ± % . など)の途中なら広げ、4字以内で句読点の無い隙間はつなぐ。
  書式のある段落も語句ごと。採用は applyHunksToInlineHtml で html の文字の節へ当てる(書式はそのまま。文字の数え方は
  serializeInlineMarkdown と同じ。参照の印・コード・数式・改行は1つの塊で、途中にかかる語句は当てない)。段落ごとになるのは、
  書き換え後の html を持つ変更だけ。
- 足す位置は suggestInsertIndex: 同じ after の、前に並ぶ採用済みの追加(insertedId)が前のブロックの後ろに続いていれば、その後ろ。
  仮の行も同じ位置に出す。
- Undo の控え(snapshotDocument)では、提案を1つの文字列(snapshot.suggestions)で持ち、同じなら前の控えの文字列を使い回す。
- 古い判定: 今の値が before と違えば古い(setText は、採った語句を当てた後の値と比べる)。古いものは採用できない(戻すだけ)。
- 次の段(未着手。ユーザーと合意した方向): ① AI・道具が使う小さなコマンド(monolio の CLI。提案を足す・結果を読む)と使い方の文書
  ② 開いているファイルが外で書き換わったら読み直して、新しい提案をその場で見せる(ユーザーの案。本文を直接書き換えられたときは、
  その差分を提案として見せて、戻せるようにする) ③ 版の履歴・枝分かれ。

---

### 4.39 トグルの中の段組み(v256。Issue #133)

- **段組みの組(同じ columnGroup が続く範囲)は、まるごと1つのブロックとして、組の中で一番浅い字下げにあるものと見なす**
  (`fmt.columnRun(blocks, start)` → `{ end, indent }`)。トグルより深い組はトグルの中身。以前は「段組みが違うブロックは親子に
  ならない」で、トグルの中に段組みを置けるのに(段組みを作るドラッグは字下げを見ない)、閉じても隠れず、保存HTMLではトグルの外に出た。
- 親子は2段で見る: 段組みの列の中のブロックの親は同じ列の中だけ(列の中の子も同じ列の中だけ)。段組みの外のブロックの子には、
  自分より深い組がまるごと入る。この規則を使う所: `visibleBlocks`(閉じたトグルの積みを段組みの外と列の中で別に持つ。段組みを出ても
  外の積みは捨てない)・`subtreeRangeIn`・`revealBlock`・保存HTMLの `renderPortableBlockSequence`(P25。1つの columnRun を使う)。
- **段組みの中に段組みは作らない**。段組みを含む部分木(`nestedColumnIds`)は、段組みの列の中へ動かさず(`notifyNestedColumns` で
  知らせる)、段組みにもしない(`canCreateColumn`)。動かす・複製するときは、部分木の中の組は印を保って組のまま運ぶ(複製は新しい組の id)。
  段組みの列の中へ写す貼り付けは、これまでどおり全部をその列に入れる(組は崩れる)。
- 保存HTML: トグルの中の組は、そのトグルの `<details>` の中に書き出し、列の中身は組を置いた段から数えた字下げで書く。トグルの外の組は、
  以前と同じく字下げの入れ物から抜けて一番上の段に書き出す(以前の出力のまま。エディタも段組みは幅いっぱいで、字下げは列の中の行に付く)。
- 「上へ移動」で段組みのすぐ下のブロックが段組みの列の中へ入るのは以前のまま(組を1つのブロックとして飛び越えるようにはしていない)。

---

### 4.48 v283 で足した機能の決まり(形式 0.8.20)

- 表の絞り込み: 1列に「値の一覧(hide)」と「条件(condition)」を両方持てる(両方に合う行を見せる)。列どうしは表ごとに AND か OR の1つ
  (`tableFilterJoin`)。判定は `fmt.tableRowFilter` だけ(エディタと保存HTMLで同じ)。大小の条件は数どうし・日付どうしのときだけ合う(Excel と同じ)。
- ブロックへのリンクは参照の印(span.figure-ref)に `data-ref-kind="block"`。行き先の引き方は `fmt.resolveReference` の1か所。印の無い参照は
  「題名を外したら参照先なし」のまま(ブロックへのリンクは題名に関係なく残る)。被リンクは描き直しのときに数える(編集画面だけ。保存HTMLには出さない)。
- 色の値は `COLOR_PALETTE`(document-format.js)だけ。ブロックの色は文字の色か背景の色のどちらか1つ(Notion と同じ)。効くのは
  RICH_TEXT_BLOCK_TYPES のブロックだけ。呼び出しは1つの文だけを持つ(Notion の中身の子ブロックは、段落なら文につなぎ、ほかは1段下に並べる)。
- 番号の形(listStyle)は、続いている同じ深さの最初の項目の値で決まる。英字・ローマ数字の番号の幅は本文の書体で測る(1字 8px の見積もりだと
  エディタだけずれた)。音声の CSS とランタイムは、音声のある文書にだけ足す。
- 打って変えない塊(参照の印・日付の印)は `MARK_SELECTOR` 1つで扱う(末尾の文字を消す・置換・提案の語句・書式のクリア)。日付の印の正は
  `data-date`(ISO)で、文字は開くとき・書き出すときに作り直す。絵文字の候補は「:」が行頭・空白・開きかっこの後のときだけ(「単位:mm」で出さない)。
- ゴミ箱(`doc.trash`)のページは `doc.pages` に入らない。`doc.pages` に書き込む所は3つになった(`restoreFromTrash` が足す側に加わった。§4.10)。
  `allBlocks` はゴミ箱のページのブロックも数える(ゴミ箱のページだけが使う添付を、保存のときに捨てないため)。ページの削除は今までどおり連鎖しない。
- つまみのメニューの段は `blockMenuMode` 1つ("actions" / "color" / "move")。

---

### 4.49 v284 で足した機能の決まり(形式 0.8.21)

- Markdown の読み込みは貼り付けと同じ `blocksFromPastedHtml` を通す(Markdown → HTML は document-format.js の `markdownToPages`、書き出しは
  `documentToMarkdown`)。Markdown 用に別のブロック化を書かないこと。
- コードの色は CSS Custom Highlight API で塗る(本文の DOM に span を入れない。P11)。**Highlight の Range は DOM が変わるたびに全部見直される**ので、
  塗るのは見えている所の近くだけにする(2,000 行を全部塗ると1打鍵が約4倍になった)。色の値は document-format.js の1つの表から、エディタと
  保存HTMLの両方を作る。保存HTMLは `<span class="tok-…">` を書き込む(スクリプトなし)。
- データベースの新しい列の種類も、中身はセルの文字(作成日時・更新日時も)。グループ分けは見せ方だけで、行の保存の順・式・グラフ・AI 用の rows は
  変えない。複数選択の行は両方の組に出る(2つ目は写しで打てない)。
- 文書の書体・小さい文字は文書の設定(View メニュー。見出しに番号と同じ形)。ページのアイコンの一覧は呼び出しの絵文字の一覧と同じ部品。

---

### 4.52 文書チェック(v289。Issue #236)

- **判定は document-check.js に書かない**。どの項目も、本文の表示が使っている窓口を呼ぶだけ(参照 `fmt.resolveReference`・表の式 `tableFormula.tableCellError`・
  グラフ `buildChart` の errors・数式 `fmt.texToMathML`・図 `mermaidJob`)。表示の判定を変えたらチェックも同じに変わる。新しい種類のエラー表示を足したら、
  チェックにもその窓口を足すこと(足さないと「問題なし」と出る)。
- **チェックは文書を書き換えない**。`refreshMermaidBlocks`・`settleChartSvgs`(描いた絵を文書に書く)は呼ばない。図は `mermaidJob` で描くだけ(控えに入るので、
  あとで画面の描き直しもそれを使う)。項目を選んで移るときの `revealBlock`(閉じたトグルを開く)だけは文書を変える(目次から移るのと同じ。Undo できる)。
  これは「チェックのあとで変わりました」に数えない(移る前に結果が新しければ、移ったあとの編集の番号を控え直す)。
- 待ちと確定の区別: 図は描き終えるまで「確かめています」。Mermaid を読み込めない(`transient`)・15 秒で描けないものは問題に数えず「確かめられなかった項目」。
- 右のパネルは提案のパネルと同じ `.suggest-pane` の箱で、同時には開かない(片方を開くともう片方を閉じる)。上端は `keepBelowToolbar` が帯・検索のバーの下に置く
  (右に浮かぶパネルを足すときも、これを通す)。結果は文書に保存しない。別の文書を開いたら捨てる(`resetDocumentCheck`)。

---

### 4.55 拡大表示の2本指のピンチ(v297。Issue #258)
- 拡大表示の操作は `attachZoomPan` の1か所(エディタの openZoomViewer と保存HTMLの portableZoomRuntime が共用)。ピンチもそこにあり、拡大率の上限・下限はホイールと同じ `limits()`。別の値を作らない。
- 枠は `touch-action: none`(エディタは style.css の .image-lightbox、保存HTMLは document-style.js の PORTABLE_ZOOM_CSS の .doc-zoom)。**拡大表示を開いている間だけ**ページのピンチを止め、閉じたあとは何も残さない。保存HTMLの viewport の meta は拡大を止めていない。ページ(html・body)の touch-action や meta を触らないこと。
- 2本目の指が触れたら `state.dragged = true` にして、ピンチの終わりの click で「背景を押した」と見なして閉じないようにする(次の1本目の押し下げで戻る)。
- テストは PointerEvent(pointerType "touch")を合成する。実際の Chrome の Input.dispatchTouchEvent(CDP。hasTouch の画面 390px)でも、拡大・縮小・2本指の移動・1本指のドラッグが効くことを確かめた(touchMove のあと、描画の反映に少し待ちが要る)。Android 実機は未確認。

---

### 4.56 拡大表示の見る位置の範囲と右上の道具(v298。Issue #264)
- 見る位置の範囲は `attachZoomPan` の `edges()`・`place()` の1か所。上の余白は、渡された道具(`controls.bar`。エディタは倍率の帯と閉じるボタン、保存HTMLは .doc-zoom-bar)の下の端をその都度測って決める。道具の位置・高さを CSS で変えても、数字を合わせ直す必要はない。道具を新しく足したら `bar` に渡す。
- 右上の道具の HTML は `fmt.zoomToolbarHtml()`、見た目は `DocumentStyle.SHARED_CSS.zoomBar` の1か所(Issue #268)。エディタの index.html には置き場だけがある。道具を変えるときはここだけを直す(style.css や PORTABLE_ZOOM_CSS に道具の規則を書かない)。クラス名は保存HTMLの部品の決まりどおり `doc-zoom-` で始める。Tab でボタンを回る処理も `fmt.moveZoomFocus()` の1か所(保存HTMLへはソースを埋め込む)。
- **エディタと保存HTMLの両方に出る部品は、組み立て(HTML)と見た目(CSS)を1か所に置く**(Issue #268)。操作だけを共通にして見た目を二重に作ると、片方だけ直したときにずれる(拡大表示の道具がそうだった)。見た目は SHARED_CSS(エディタにも保存HTMLにも入る)に書き、両方の土台の button などの規則に負けないよう寸法・枠・地・字をすべて書く。同じかどうかはテストで計算された値を比べる(`zoomToolbarSameInEditorAndSaved` の形)。
- PDF を大きく開いた画面も同じ形(v299。Issue #268 の 2): HTML は `fmt.pdfViewHtml()`、閉じるボタンは拡大表示と同じ `fmt.zoomCloseHtml()`、見た目は `SHARED_CSS.pdfView`・`zoomClose`、動き(開く・閉じる・Esc・Tab・フォーカスの戻し先)は `fmt.attachPdfView()`。エディタは画像の拡大表示(#image-lightbox)とは別の要素(#pdf-view)で、後ろの画面を止める処理(inert・コピー・貼り付け・キー)は app.js の `onOpen`/`onClose` と `lightboxIsOpen()` が受け持つ。保存HTMLでは PDF のある文書にだけランタイム(`portablePdfRuntimePart`)と CSS を足す。style.css や PORTABLE_PDF_CSS に大きく開いた画面の規則を書かない。
- 図と余白が枠に収まるときは真ん中(今までどおり)。収まらないときだけ、端より 16px 先まで、上は道具の下の端 + 8px まで動かせる。「収まる大きさ」(Fit)は真ん中のまま。狭い画面(800px 以下)で高さで収めた図は、Fit のときは道具と重なりうるが、下へ少し動かせば外れる。

---

### 4.74 図を右クリックで取り出す(v325。Issue #294)

- **動きの核は document-format.js の1か所**(figureTargetOf〜attachFigureMenu)。保存HTMLのランタイムは embeddedSource で埋め込む(portableFigureRuntimePart)。
  埋め込むので、核の関数は外の名前を svgNaturalSize と核どうしの名前だけ使う(§4.73 と同じ)。側ごとに書くのは入出力(io: saveFile・imageBytes・saveImage・report)だけ。
- **メニューの規則(.popover・.popover.page-menu・.menu-item・.menu-icon・.menu-title・.menu-desc)は document-style.js の SHARED_CSS.menu**。エディタには
  style.css より前に入るので、style.css に同じ詳細度の規則を書くと後勝ちで上書きする(個別のメニューの .popover.xxx は今までどおり style.css)。
   `.popover[hidden]` も前に入ったので、style.css で .popover.xxx(詳細度 0,2,0)に display を書くメニューは、自分の [hidden] の規則も書く(code-lang-picker などと同じ)。
  保存HTMLには全体の button の規則が無いので、項目のボタンの土台は :where() で書いてある(エディタでは style.css の全体の button の規則が同じ値で勝つ)。
- **図の上の右ボタンは「図を選ぶ」操作にしない**: エディタはグラフの中の pointerdown・focusin で設定のペインを開く(v157)。右クリックでもペインが開き、
  狭い画面ではペインが図に重なってメニューが出なかった。pointerdown の受け手で右ボタン + 図を除き、核の mousedown で図へフォーカスを移さない。閉じたあとは開く前に選んでいた所へ戻す
  (図へ戻すと、フォーカスでペインが開く)。キーから開いたときは図に選ばれているので図へ戻る。
- **拡大表示の中**: 拡大表示は写し(エディタの #image-lightbox-image・#image-lightbox-svg、保存HTMLの .doc-zoom の中身)を出すので、開くときに fmt.markZoomFigure で
  元の図(画像の img・図の箱)を拡大表示に覚えさせ、figureTargetOf が元の図を対象にする(中身は元の図から作る)。拡大表示そのものを対象にするのはキーから開くときだけ(背景の右クリックはふだんのまま)。
  メニューは拡大表示(エディタ z-index 80)の上に出す(.popover.page-menu.figure-menu の 90)。Esc は window の capture で先に受けるので、メニューを閉じる Esc は拡大表示へ届かない。
- **スクロールの知らせは遅れて届く**: 図へフォーカスを移した直後に開くと、その前のスクロールの知らせがメニューを開いた後に届く。スクロールで閉じるのは、図の位置が開いたときから動いたときだけ。
- **取り出した SVG**: 描いてある要素ごとに、計算された値(INHERITED・OWN の性質)を style に書く。グラフの字の大きさ・色は本文の CSS(.chart-tick など)、書体はページから来ているため、
  そのまま取り出すと別の場所(と、PNG にするとき Image に読ませた SVG)ではページの CSS が効かない。添付のフォント(文書に入れた書体)は SVG に入れていない(PNG ではその環境の書体になる)。
  SVG の地は透明(PNG だけ白)。PNG は SVG の width・height を出来上がりの大きさに書き換えてから描く(小さく描いて引き伸ばすとぼやける)。1辺 16384px・1 億 2 千万画素を超える図は細かさを下げる。
- **クリップボード**: 入れられる画像は PNG だけ(Chrome の非同期クリップボード)。ClipboardItem に約束(Promise)を渡し、押した操作の中で write を呼ぶ(作り終えてから書くと、操作の中ではないとして断られることがある)。
  テストは Clipboard.prototype.write を差し替えて中身を測る(OS のクリップボードは使わない)。
- **デスクトップ版(未確認)**: 保存は添付の Download と同じ save_attachment。クリップボードへの画像の書き込みは、WebView2(Windows)は Chrome と同じ作りなので動く見込み、WebKitGTK(Linux)は
  ClipboardItem の対応が版によるので、書けなければ「コピーできませんでした」の一言が出る。exe・Linux の実機では確かめていない。
- 見た目の確認用の画像(メニューを開いた所・保存した PNG と SVG の見本)は `.claude/review-294/`(リポジトリの外)。

## §4.75 保存の状態の表示と、未保存の控え(v337)

- **変更ありの印(`dirty`)を変えたら、必ず表示を合わせる**: 変更ありにするのは `setEdited` だけ(中で `syncFileState` と `scheduleDraft`)。
  変更なしにする所(保存できた・文書を替えた・変換を取り消した)は `fileStateCleared` を呼ぶ(表示を直し、控えを消す)。新しく `dirty = false` を書くときも同じ
- **控えの中身は保存形式(単一HTML)**。画面の中の文書の形(`doc`)のまま入れない: アプリが新しくなると形が変わり、古い控えを戻せなくなる。
  戻すときは「開く」と同じ読み込み(`fmt.parsePortableHtml` → `adoptOpenedDocument`)を通す。作るときは `portableHtmlWithTables({ draft: true })`
  (見張りの控え `lastWrittenFile` に触れない。控えはファイルへ書いたものではない)
- **控えは勝手に消さない**(P26)。消えるのは、保存できた・捨てる確認に答えた(新規・開く)・一覧の「捨てる」。確認で「閉じる」を選んで閉じた文書の控えも残り、次に開いたときに出る
- **ほかのタブが編集中の控えは出さない**: タブごとに id を持ち、同じ名前の鍵(Web Locks の `monolio-draft-<id>`)を持ち続ける。鍵の無い控えだけが戻す相手。
  Web Locks の無い環境では、自分のもの以外をすべて出す
- 書く間隔は、最初の編集から 2 秒後(その間の編集は1回にまとまる)。作るのに時間のかかる文書では、かかった時間の 20 倍(上限 60 秒)。
  日本語の変換中・保存の途中は待つ。大きな添付(数十MB)の文書では、控えのたびに文書1つ分を書くので、間隔が空く
- 戻した文書は保存先を持たない(元のファイルの名前は「(控えから復元)」を付けて見せるだけ。上書きで元のファイルを書き換えない)
- **自動テストでは控えを切る**: `localStorage` の `monolio-draft-recovery` が `"off"` なら控えを使わない(`test.mjs` がみんなで使う文脈に入れる)。
  スイートは編集したページを保存せずに閉じるので、切らないと後のページすべてに「未保存の控え」が出る。自分の文脈(`browser.newContext`)を作るスイートは、
  その文脈の中で前に閉じたページの控えが出うる(出て困るときは、同じ値を入れる)
- 未確認: デスクトップ版(exe・Linux)での控え(WebView の IndexedDB と Web Locks)

## §4.76 思いがけない誤りの知らせ(v338)

- 受ける所は app.js のいちばん先(`window` の error・unhandledrejection)。中身は `reportUnexpectedError`。ブラウザの既定の扱い(コンソール)は止めない
  (preventDefault しない)。自動テストの `pageerror` も今までどおり届く
- **知らせるだけで、編集は止めない**: 止めると、書いた中身を保存する道まで塞ぐ。変更ありなら、未保存の控え(§4.75)をすぐ書いておき、
  「保存してから開き直してください」と伝える。開き直せば控えから戻せる
- 出さないもの: ResizeObserver の知らせ(誤りではない)・AbortError(保存の場所を聞く画面を閉じたなど、やめた操作)・ほかの所(拡張機能など)のスクリプトの誤り。
  **新しく「わざと投げて、どこかで受けない」Promise を足すときは、AbortError にするか、自分で catch する**(そうしないと、この知らせが出る)
- 3 秒(`UNEXPECTED_ERROR_QUIET_MS`)の間に続けて起きた誤りでは出し直さない(描き直しのたびに同じ誤りが出ると、知らせが点滅する)

## 4.78 ページどうしのつながりの数え方は1か所(v341)

- **ページどうしのつながり(どのページのどのブロックが、どのページを何で指しているか)は `fmt.pageLinkEdges` だけで数える**。
  エディタの被リンク(Issue #188)・保存HTMLの被リンク・つながりの図(page-graph.js)がこれを使う。前はエディタの被リンクが app.js で自分で数えていた。
  新しいリンクの種類(ページを指す部品)を足したら、ここに足す(3つが一度に追いつく)。一覧の行の説明も `fmt.backlinkDescription` の1か所
- 数えないもの: 同じページの中のリンク・「参照先なし」の印。種類は page-block・mention(「@」「[[」)・cell-link・block-link・reference
- 保存HTMLの被リンクの行は、リンクのある所(ブロック)の錨へ飛ぶ。錨が無いブロックは、ブロックへのリンクの行き先と同じく `div.block-target` で包む
  (被リンクのある文書は、包みのぶん出力が変わる)。被リンクのボタンは details なので、スクリプトが無くても開ける
- 「[[」は空白も語に含める(題名に空白がある)ので、Esc で閉じても続けて打つと一覧が開き直していた。Esc で閉じた「[[」の位置を覚え(`dismissedMention`)、その続きでは開かない。
  「@」には効かせない(空白で語が切れるので困らず、日本語入力で「@」の後に Esc してから変換する使い方を emojiDateSuite が守っている)
## §4.79 操作ガイドをアプリの中で読む(v342)

- **正は ../docs/usage.md(いちばん上の docs/)**。アプリに同梱する `editor-pwa/guide/usage.md` はその写し(usageGuideSuite の `guideBundledMatchesDocs` が同じ中身かを見る)。
  **../docs/usage.md を直したら、`cp ../docs/usage.md editor-pwa/guide/usage.md` で写す**(写し忘れはテストが落ちて知らせる)。アプリのファイルなので通し番号も上げる
- 描き方は Markdown の読み込みと同じ `DocumentMarkdown.markdownToPages`。これは「# 題名」をページの題名にして、残りの見出しを1段上げる
  (ガイドの「## 章」が h1 になる)。目次はその h1 から作る。ガイドの見出しの段を変えたら、目次の作り方と見た目(style.css の `.guide-body h1`)も合わせる
- 中身はアプリに同梱した文なので、文書の無害化は通さない(script などだけ外す)。リンクは、http・https を開き、`#…` はパネルの中で移り、ほかの相対リンクは文字だけにする
- 置き場は提案・文書チェックと同じ(`.suggest-pane` の地・幅。§4.75 の後の `syncSidePaneLayout` が、広い画面は右・狭い画面は下を決める)。3つのうち同時に開くのは1つ。
  右のパネルを足すときは、`syncSidePaneLayout`・ほかのパネルを開く所で閉じる処理・`placeTableToolbar` の判定の3か所に足す
## §4.81 3D のメッシュの窓(mesh-viewer.js。v345。Issue #336)

- **エディタと保存HTMLで同じ物**: `mesh-viewer.js` は外の何にも頼らない(app.js・document-format.js を使わない)。保存HTMLへは `window.MeshViewer.moduleSource()`(このファイルの工場の関数の文字)を
  `portableMeshRuntimePart` がそのまま入れる。**mesh-viewer.js の中で外の変数を使うと、保存HTMLで動かなくなる**。読み取りの部分(`meshParsers`)は、さらに Worker にも文字で渡すので、
  その関数の外の変数(window・document も)を使わない
- **Worker は Blob の URL で作る**(CSP の `worker-src 'self' blob:` が許している。exe・ブラウザ版・保存HTML(CSP なし)で同じ)。作れないときは画面の側で読む(遅いが動く)
- **ブロックの種類は増やしていない**: 添付の見せ方の1つ(`attachmentView` が "mesh"。拡張子 .stl・.3mf・.glb、拡張子が無ければ種類で見る)。保存形式は変わらない。
  「ファイルとして表示」(`attachmentView: "file"`)にもできる
- **エディタの行との付き合い**(作るときに踏んだ):
  - 枠の中の input・change をブロックへ渡さない(`hydrateMeshHolder`)。渡すと `onBlockInput` が行の文字を読み、添付のブロックの文字に枠の中の文字が入った
  - 枠の中の DOM の変化・入力は行の汚れに数えない(`insideMeshFrame`。`markMutatedRows` と input・change の見張りの2か所)
  - 行を作り直すときは、動画・PDF と同じく枠を新しい行へ移す(`REUSABLE_MEDIA`。鍵はブロックと添付の id)。中も属性もそのまま使う
  - テストで行に目印を付けるときは属性にしない(属性を付けるのも行の変化になり、行が作り直される)。ページの最後の行は、3D と関係なく作り直されることがある
- **見せる向き**(`block.meshOrientation`。エディタだけで変える): ファイルの座標は変えず、開くたびに位置の写しを回す(`orientMesh`。外枠・断面の軸・大きさの並びは回したあとで数える)。
  値の確かめは document-format.js の `meshOrientation`、回し方の中身は mesh-viewer.js の `orientationMatrix`(書き方 "+Y 90" はこの2か所が同じ形を読む)。
  帯で変えると `onOrient` → `setMeshOrientation`(Undo 1手。行は作り直さない)。Undo・やり直しで値が戻ったときは、行を作り直すときに新しい枠の `data-mesh-orientation` と比べて、使い回す枠の `setOrientation` を呼ぶ(`restoreRowMedia`)。
  そのため、帯で変えたときは使い回す枠の `data-mesh-orientation` も書き換える(書き換えないと、Undo で元の値に戻ったときに違いが見えない)。向きを変えると WebGL の窓は canvas ごと作り直す(捨てた窓は使い直せない)
- **同時に動かす窓は4つまで**(`MAX_ACTIVE`。WebGL の窓の数にはブラウザの上限がある)。超えたら古い窓を閉じる(WEBGL_lose_context)
- **大きさ**: 8 MB(`fmt.MESH_AUTO_OPEN_BYTES`)までは、画面に近づいたら自分で開く。超えたら押すまで読まない。添付の大きさの上限・知らせは、ほかの添付と同じく無い
- **まだ無いもの**: 圧縮した GLB(Draco は部品が数百 KB、meshopt は自前で書く必要がある。どちらも CSP で wasm が使えない)、GLB の模様、開く前の静止画(印刷では名前の囲み)、添付を圧縮して入れること

## §4.86 draw.io でコピーしたものを作図に貼る・作図の画像(diagram-drawio.js。v367。Issue #372)

- **draw.io のクリップボードの形**(2026-12-10 に実物で確かめた。テストの元は `editor-pwa/tests/fixtures/drawio-clipboard.json`):
  - デスクトップ版(32.8.0)の Ctrl+C: `encodeURIComponent` した mxGraphModel の XML が **text/plain**(`%3CmxGraphModel%3E…`)。text/html にも同じ文字が span で入る
  - ブラウザ版(app.diagrams.net)のメニューの「コピー」: 生の XML を `navigator.clipboard.writeText` で書く(`Editor.enableNativeClipboard`)。Ctrl+C は、隠した入力欄に符号化した XML を置いて選び、ブラウザのコピーで写す(draw.io の `EditorUi.copyCells`)
  - 圧縮(deflate + base64)した形は、今の版のコピーでは出ない。`.drawio` ファイルの中身(`<mxfile><diagram>`)を貼られたとき用に読めるようにしてある
  - **Claude in Chrome の Ctrl+C(CDP のキー)では、draw.io のコピーがクリップボードに入らない**(コピーの出来事は起きるが中身が空)。試すときはメニューの「コピー」か、本物のキー(PowerShell の SendKeys でデスクトップ版)を使う
- **作図の Ctrl+V はブラウザの paste を待つ**: クリップボードの文字は paste の出来事でしか読めない(`navigator.clipboard.readText` は許可が要る)。keydown では `preventDefault` せず、
  paste が来たら draw.io の文字かを見て変換し、違えば作図の中で写したものを貼る。paste が来なかったとき(クリップボードが空など)のために、keydown から `setTimeout(0)` でも作図の中の貼り付けを走らせる(paste が先に来たら取り消す)
- **変換の決まり**(ユーザー決定 2026-12-10): 作図に無い形は文字・色・位置を残した四角にする(数を「作図に無い形 N 個は四角にしました」と出す)。作図の外(本文)に貼ったときは変換しない。
  色は本文の色の一覧のいちばん近い色(Lab の色相で選ぶ。明るさで比べると淡い黄が橙に、中くらいの青の線がグレーになった)。文字の大きさは draw.io の既定の 12。
  曲線の途中の点は捨てる(作図の曲線に点を付けると折れ線になる)。カギ線の途中の点も捨てる(draw.io では曲がり方の目安で、作図の via とは意味が違う)
- draw.io のグループ(style が group の見えない図形)と、中に図形を持つ図形(スイムレーンなど)は、作図のグループにする。中の図形の位置は親からの相対なので、親をたどって足す
- draw.io の画像は style の `image=`。埋め込んだ画像は `image=data:image/png,<base64>` の形(style の区切りが「;」なので `;base64` を書かない)。
  URL の画像(Azure・クリップアートなどの `img/lib/…`)は取りに行かない: アプリの CSP(connect-src・img-src)が外へ通信させないため。広げないとユーザーが決めた(2026-12-10)
- **作図の画像は文書の添付**: コードは `file="<添付の id>"` で指すだけ。**「ブロックが使う添付」は `fmt.blockAttachmentIds` の1か所で数える**(添付の掃除・ゴミ箱だけの添付・提案・ブロックの写し・足りない添付・文書チェック)。
  添付を指す新しい欄を足したら、ここに足す(数え忘れると、開いて保存しただけで添付が消える)
- 作図を描く関数(diagram.js)は添付を知らないので、`<image data-attachment-image="id">` だけを出し、絵(href)は描いたあとに入れる: 文書は app.js の `fillDiagramImages`、編集画面は `options.imageUrl`、保存HTMLは添付の画像と同じ `hydrateImage`(SVG の image は src ではなく href)。
  編集画面が開いている間にデスクトップ版の窓へ落としたファイルは、文書に添付せず作図に置く(`diagramEditorHandle.dropFiles`)
- 添付の一覧(添付メニュー)では、作図の中でだけ使う画像を「作図の画像」の閉じたまとまりに入れる(ユーザー指示 2026-12-10「他の添付と同じレベルで扱うと、数が多すぎて見づらくなる」)。作図の画像を一覧に並べる別の場所を作るときも、同じくまとめる
### 4.87 コメント(comments.js。v368。保存形式 2.5。Issue #185)
ユーザー指示「Notion のコメントのような感じ」「コメントは幅を取るので、文章を読みたいだけのときに畳んで小さくできるようにしたい」(2026-12-10)。見た目は画像で確認をもらった案。
- **居場所は本文の印が持つ**: 文字に付けたコメントは、本文の `span.comment-mark`(`data-comment` に id を空白区切り。保存では区切りの `comments` の並び)。
  `doc.comments` は話の中身(書き込み・解決)だけで、文字の位置を持たない。文字を打つ・分ける・つなぐ・Undo しても、位置の写しを直さずに済むため。
  ブロック全体へのコメントだけが `block` を持つ。印の無い話(元の文字を消した)は、一覧の下の「元の文字が消えたコメント」に出す(黙って消さない)。
- **印は無害化(`sanitizeInlineHtml`)を通る形にした**: `comment-mark` の span は id(`isSafeId`)だけを残し、並べ替えて1つの形にする。書式のクリア(`stripInlineFormatting`)は印を残す。
  貼り付け(ブロック・1行とも)は印を外す(`fmt.withoutCommentMarks`。同じ文書なら1つの話が2か所を指し、別の文書なら行き先の無い印になるため。Notion も持っていかない)。
- **付ける・返信・解決・編集・削除は、どれも Undo の1手**(`saveHistory` してから変える)。コメントは控えの meta(`doc` の残り)に入る。
  1手にしないと、打った後に返信して Ctrl+Z したとき、控えの古いコメントで返信が消える。
- **印の見え方は行に手を入れずに変える**: 選んだ話の濃い色・解決した話の印の色消しは、`<style id="comment-active-style">` の規則(`data-comment` の値で選ぶ)で付ける。
  行の DOM を変えると、部分の描き直し(§4 の rowMutations)が行を作り直す理由になる。印の色は style.css だけ(保存HTMLの document-style.js には入れない。読む人には見せない)。
- **畳む**: 一覧(`.suggest-pane.comment-pane`。提案・文書チェック・ガイドと同じ置き場で、同時に1つ)を畳むと、行の右に 💬 件数(`.comment-rail`)。
  💬 と小さな窓は `.doc` の先頭に置いた高さ0の `.comment-layer` から測る(`.doc` に position を付けない)。畳んだかは localStorage の `monolio-comments-folded`、書いた人の名前は `monolio-comment-name`(文書には入れない。ユーザー確認)。
  ほかの右の窓を開いている間は、畳む設定を変えずに一覧を隠して 💬 で見せる(`closePane` → `suppressed`)。
- **書きかけの文字は描き直しで消さない**: 一覧・小さな窓は描き直すたびに作り直すので、欄の文字を `composerValues` に持ち、焦点も戻す。新しい欄へは置いた直後に焦点を移す(次の描画まで待つと、Ctrl+Shift+M の直後に打った字が本文に入った)。
- **外の書き足しの取り込み**: 開いているファイルに AI などがコメント・返信を足したら、提案の取り込み(`incorporateExternalDocument`)と同じ入口で取り込む(`planExternal`)。
  足すだけ(消した・直したものは取り込まない)。id の無い書き込みは読むたびに id が振られるので、書いた人・日時・文でも同じものを見分ける(見分けないと、ファイルが変わるたびに増えた)。
  外で文字に付けた印は本文の書き換え(提案)として別に出るので、印がまだこちらに無い話はそのブロックへのコメントとして足す。
- 表のセルの文字にはまだ付けられない(セルは html を持たない)。表にはブロック全体へのコメントで付ける。

### 4.88 提案モード(suggest-mode.js。v369)
ユーザー指示「人も修正提案できる仕組みがほしい。そのほうが統一感が出るし、仕組みとして良い」(2026-12-10)。見た目は画像で確認をもらった案。
- **人の書き換えも AI の提案と同じ形にする**: 表示・採用・戻す・保存は提案の道をそのまま使い、提案モードは「書き換えを提案に変える」だけを持つ。
  変え方は外の書き換えの取り込みと同じ比べ方(`externalContentChanges`): 入れた時の本文(基準。木の写しと平らな写し)と今を比べ、差分を提案にして本文を基準へ戻す。
  提案の変更で表せない書き換え(ページの増減・題名・並べ替え)は戻して知らせる。題名は提案モードの間は書けなくする
- **いつ変えるか**: 打っている間(キャレットが、書き換えたブロックか基準に無い新しいブロックにある間)は待つ。ほかのブロック・本文の外へ移ったら変える。
  見張るのは本文の focusin / focusout・キャレットのブロックの移り・描き直しの後(ブロックのメニューで消したなど、キャレットが動かない書き換えも拾う)。保存とコメントを付ける前にも変える
- **基準を書き換えと見ないもの**: 提案を決めた後・コメントを足した後は基準を今の本文にする(`rebase`)。Undo の段は、その時の基準を一緒に持つ(`suggestBase`)。
  持たないと、採用の前へ Undo したとき、採用前の本文を「書き換え」と見て提案にしてしまう
- **比べない値**: 描くときに付く値は比べない。参照の番号とトグルの開閉(ページのロックと同じ `lockBlockKey`)、本文の html は保存形式の形(`format2TextOfInlineHtml`)で比べる。
  html の無いブロックは、開いたあとに文字から html を作ることがある(文中のコード・数式。機能見本で、渡り歩くだけで提案ができた)ので、文字と比べる
- **Undo の段**: 提案に変えるとき、打っていた間の段(今の基準を持つ段)を捨て、戻した姿(打つ前)を1段積んでから提案を足す。Ctrl+Z でその提案が消える。
  打った姿の段を残すと、Undo で打った姿に戻ったとたんに(キャレットがほかのブロックにあるので)また提案になり、Undo が効かないように見えた
- 提案中のブロックは書けない(提案の差分を出している行は contentEditable=false)。同じブロックを続けて直すには、提案を決めてからにする


### 4.89 画像を図として編集する(diagram.js・diagram-editor.js。v424。保存形式 2.6)
ユーザー決定(2026-12-11): 画像の注釈・切り抜きは別の機能にせず、作図に寄せる(画像の外に説明を置きたくなるので、画像と図の境目を作らない)。
- **入口は型の変更**: 画像のブロック(attachment)を作図のブロック(diagram)に変え、画像を1つ置いたコードを書く。添付の見せ方の鍵(imageWidth など)は消す。Undo は変えた1手で戻る。逆(作図を画像に戻す)は作らない(作図には画像に戻せないものが置けるため)
- **切り抜きは割合**: `crop=(x, y, w, h)` は元の画像を 1 とした割合。図形の x・y・w・h は見えている部分の枠。描くときは、中に 1×1 の画像を置いた svg の viewBox で切る(id が要らない)。切り抜きの無い画像の絵は前と同じ(meet)なので、保存の指紋は形式の版のぶんだけ変わる
- **ぼかしは画像の写し**: 下の絵をそのままぼかす仕組みはブラウザに無い(BackgroundImage が無い)。自分より先に描く画像のうち重なるものを写して feGaussianBlur をかけ、自分の枠の svg で切る。フィルタの id は図ごとの接頭辞(renderSvg の options.id)で、文書の中の別の図とぶつからない。ぼかしの枠は文書では透明で、編集画面だけ CSS で破線にする
- **焼き込み**: renderSvg に options.view(画像の枠)を渡して描き、選んでいない図形を外し、画像の href を data: URL(options.imageDataUrl)にして、<img> で読んで canvas で PNG にする(<img> の中の SVG は blob: を読めない)。回した画像は回す前の向きで描き、新しい画像を同じ角度で置く。細かさは元の画像の画素(切り抜いた範囲)に合わせ、8192px・4000 万画素で止める
- **元の画像を残さない**: 焼き込んだあと元の画像はどこからも指されなくなり、保存のとき(buildSaveHtml の pruneUnusedAttachments)に文書から消える。手もとの Undo の履歴には残るので、保存のあとでも Ctrl+Z で戻せる
- **蛍光ペン・ペンは図形**: 手描きの線は線の命令ではなく `shape="marker"`(蛍光ペン)・`shape="pen"`(ペン)の図形にし、点を枠の割合(`path=`)で持つ。線の命令は両端を図形につなぐ前提の作りで、移動・大きさ・回転・グループ・焼き込みを1つずつ足すことになるため。蛍光ペンの色の名前は parse で本文の背景の色(明るい色)に置き換え、乗算(mix-blend-mode)で重ねる(文字の色は濃く、下の文字が読めない)。なぞっている間の線は、置いたあとと同じ色・太さを属性で直に書く(CSS の変数は編集画面に無い色があり、なぞっている間に見えなかった)
- **切り抜きの入り方**: 右クリックと設定欄だけ(ダブルクリックは文字を直すまま。ユーザー指示)。切り抜き中に中をドラッグすると、大きさを変えずに範囲を動かす(元の画像の外へは出ない)
- **編集画面の作り**: 道具と書式は上の帯(.dge-bar)。図形・線・ペンは .dge-tool-group を押すと .dge-tool-menu が開く(道具のボタン .dge-tool[data-tool] は一覧の中にあり、隠れていても DOM にある)。帯は高さを決め、1段のまま横に送る: キャンバスの大きさが描き直しなしに変わると、押した所(toModel は svgHost の大きさと view から計算)と図(viewBox は描いたときの大きさ)がずれる。右の欄(書式オプション)を開け閉めするときは描き直す
- **図形の文字を直す欄**: はみ出さない図形(fitText で置く形)は、textarea ではなく contenteditable(plaintext-only)の欄にし、左右に float を置いて shape-outside の polygon で図形の中の形(textFrame の edges)をなぞる。textarea は行ごとに幅を変えられず、ひし形の上下の行が図形からはみ出して見えたため。キーの処理(Delete で図形を消すなど)は isContentEditable も「打っている」とみなす
- **回した図形**: 選んだ枠・取っ手は図形と同じだけ回す。大きさを変える・切り抜くときは、押した点を回す前の向きに戻して計算し、新しい枠の中心を元の中心のまわりに回した所へ置く(図形は自分の中心で回るので、こうしないと反対側の辺がずれる)。つなぐ点(線の端)は今も回転を見ない
