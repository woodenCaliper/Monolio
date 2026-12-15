# 引き継ぎ資料 §4: 保存形式・開くときの安全・添付

[HANDOVER.md](../../HANDOVER.md) の §4(アーキテクチャ上の重要な前提)のうち、この分野の節。節の番号は HANDOVER.md の頃のまま
(コードのコメントの「HANDOVER §4.57」などは、この番号で引く。どのファイルにあるかは HANDOVER.md の §4 の索引)。

---

### 4.18 開いたファイルのブロック・ページ・段組みの id の検査（v159）

- 背景（TL 指摘・PdM 依頼。範囲外の既存のセキュリティ）: app.js には id を CSS セレクタへ連結する箇所が多数ある
  （`'.block[data-id="' + id + '"]'` など）。細工した id（例 `x"],[data-id="y`）を持つファイルを開くと、要素の検索が落ちたり
  別のブロックに操作が効いたりしうる。グラフが表を id で参照するようになり（v158）重要度が上がった
- **`sanitizeImportedContent`（開いたファイルと貼り付けの両方が通る1か所）の `sanitizeStructureIds` で、ページの id・ブロックの id・
  段組みの組の id（`columnGroup`）を検査する**。安全な形（`isSafeId` = `[A-Za-z0-9_-]{1,128}`。添付の id と同じ規則）でない id と、
  文書の中で重複した id は新しい id に振り直し、参照を同じ対応表で付け替える（添付の id の正規化と同じ形）
  - ページの id ← ページのリンクのブロックの `pageId`（目次の親子もページのリンクから導くので、これで辿れる）
  - ブロックの id ← グラフの `table(id="…")`（`retargetChartTables`。v158 の貼り付けの組の付け替えと同じ関数を共有。P25）
  - 段組みの組の id は組の全員で共有する値なので、同じ値は同じ新しい id へ（重複は正常なので振り直さない）
  - 段組みの列の番号（`columnIndex`）も `data-column-index` のセレクタに入る。0 以上の整数でない値は、組の中で使われていない
    番号へ振り直す（同じ値は同じ番号へ。0 に丸めると別の列が1つにまとまる）。組に属さないブロックの列の番号は消す（TL 指摘）
    表示中のページは描き直しの `normalizeColumnLayouts` も番号を詰めるが、一度も開かないページはそこを通らず、そのまま保存すると
    細工が残る。だから取り込み時に必ず直す（テストは開かないページで確かめる）
  - 重複した id の2つ目以降は新しい id にするが、参照は1つ目を指したまま（どちらを指すつもりかは分からない）
  - 貼り付けの入れ物はページの id を持たないので、ページの検査は飛ばす
- 検査の対象外（確認済み）: 埋め込みフォントの id は Map のキーにしか使わない（セレクタや属性に入らない）。添付の id は v144 から検査済み
- **「安全な id」の規則は1つ**（P25）: document-format.js の `isSafeId` を公開し、貼り付けの id の規則（`insertBlockCopies`）もそれを呼ぶ

---

### 4.28 細工したファイルを開いたときの安全（無害化の全体像とデスクトップ版の保存先）

ユーザー質問「このアプリはハッキングのベースにされたりするか」「HTML に何か仕込んで、エディタで開くとハックされる、といったもの」への整理。
**結論: 「普通に開くだけで即乗っ取り」にはならない作り。**ただし無害化のすり抜け（XSS）が1つでもあると、デスクトップ版は被害が大きくなりうる。

- **開く経路で何が守るか**: `parsePortableHtml` は `DOMParser`（`text/html`）で読み、`#document-manifest`（JSON）だけを使う。
  DOMParser はスクリプトを実行しないので、**ファイル本体の `<script>` は開いても動かない**（本文の描画結果は再利用せず、モデルから描き直す）。
  - マニフェストは本文モデルを**生のまま**持つ（`buildPortableHtml` は `block.html`・`chartSvg`・`mermaidSvg` を無害化せずに載せる）。攻撃者はここを手書きできる前提。
  - `block.html`（装飾つき本文）は**描画のたびに** `sanitizeInlineHtml` を通す（`setEditableBlockContent`。許可タグだけ残し、`on*`・`<script>`・`<img>`・`javascript:` リンクを落とす）。
    解析に使う入れ物は不活性な `<template>` なので、`innerHTML` に入れても `img` の `onerror` 等は発火しない。
  - `chartSvg`・`mermaidSvg` は取り込み時（`sanitizeImportedContent`）と表示時に `sanitizeChartSvg` / `sanitizeMermaidSvg`（§4.27）を通す。どちらも
    **XML として厳密に読み、許可リストから作り直す**。壊れた XML（未クオート属性など）は図ごと捨てる（安全側）。
  - 回帰テスト: `importSanitizeSuite`。細工ファイルを**開く**経路と**書き出す**経路の両方で、`window.__pwned` が立たず（＝何も実行されない）、
    本文・図に `script`・`on*`・`javascript:`・`iframe`・`img`・`foreignObject` が残らないことを確かめる。図そのものは残ることも確認（無害化＝全消しではない）。
    赤確認: 3つの無害化関数を素通しに戻すと、`openedHostileFileRunsNothing` を含む3項目が赤（＝実際にスクリプトが走る）。

- **デスクトップ版（Tauri）の被害の上限**: もし無害化がすり抜けると、注入スクリプトから `window.__TAURI__`（`withGlobalTauri: true`）経由で
  コマンドを呼べてしまう。二段で抑える:
  - 入口（v214）: `tauri.conf.json` の `security.csp` に CSP を入れた（`csp: null` をやめた）。`script-src 'self'` で、注入された
    インラインスクリプトも `eval` も実行させない。アプリは外部scriptのみ・`eval`/`new Function` 不使用なので `script-src 'self'` で動く。
    値は `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:;
    connect-src 'self' blob: ipc: http://ipc.localhost; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-src 'self'`。
    `style-src 'unsafe-inline'` は本文の色・書体の inline style と Mermaid の `<style>` のため（script は 'unsafe-inline' にしない＝ここが要）。
    `img-src`/`font-src` の `data:`・`blob:` は添付画像・プレビュー・埋め込みフォントのため。
    - **印刷の注意**: 印刷の枠は `srcdoc`（親の CSP を継承）で、保存HTMLの実行されるインラインスクリプト（ページ移動・見出し追従の
      ランタイム）が CSP で止まる。そこで `printDocument` で**属性なしの `<script>` だけ外して**から srcdoc に入れる（刷り方は `@media print` が
      決めるのでランタイム無しでも全ページ正しく刷れる。manifest の `<script type="application/…+json">` は実行されず違反も出さないので残す）。
    - 検証: `cspSuite` が、exe と同じ形（meta を外した index.html + ヘッダの CSP）で、起動・グラフ/Mermaid/数式・印刷で違反ゼロを確かめる（赤確認済み）。
    - 実機（Windows の exe）で確認済み（v214）。そのとき `connect-src` に Tauri の IPC（`ipc: http://ipc.localhost`）が足りず、呼ぶたびに
      違反が出て予備の postMessage へ落ちていたので足した。この環境では exe をビルドできないので、CSP を変えたら実機で
      保存・開く・添付の保存・リンクを開く・印刷を一通り確かめること（足りない source は実機のコンソールの違反を見てから足す。推測で広げない）。
    - v273（`media-src` を足した）も実機で確認（開く・動画の再生・添付の保存・Ctrl+S の上書きで違反ゼロ。リンクを開く・印刷は未確認）。
      **exe を外から操作して確かめるやり方**: 環境変数 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<番号>` と
      `WEBVIEW2_USER_DATA_FOLDER=<別のフォルダ>`（いつもの exe のデータと分ける。動いている exe とも混ざらない）を付けて起動し、
      Playwright の `chromium.connectOverCDP` でつなぐ。開く・保存のダイアログ（ネイティブ）は、EnumWindows で exe の pid の `#32770` を探し、
      名前の欄（クラス `Edit`。開くは id 1148、保存は 1001）に WM_SETTEXT、ボタン id 1 に BM_CLICK を送る。UI Automation で画面全体から
      探すと、ほかの窓のせいで 30 秒以上かかる。名前の欄も ValuePattern の無い Pane に見えるので、値を入れられない。
      **PDF の枠(PDF ビューア)は、CDP の画面撮り(page.screenshot)では暗い灰色に写る**(実際は描けている。v277 で誤って「描けない」と見かけた)。
      見た目は窓そのものを撮って確かめる(PrintWindow に PW_RENDERFULLCONTENT。exe の窓のクラスは `Tauri Window`)。
  - **ブラウザ版（PWA）の CSP（v217）**: `editor-pwa/index.html` の `<meta http-equiv="Content-Security-Policy">`。中身は exe の CSP から
    IPC の2つ（`ipc: http://ipc.localhost`。ブラウザ版は使わない）だけ除いたもの。サーバーのヘッダではなく meta にしたのは、配信先を問わず効くため
    （meta の CSP は、それより前に読み始めたものには効かないので、`<meta charset>` の直後・CSS と script より前に置く）。
    - **exe へ同梱するときは meta を外す**（`src-tauri/strip-csp-meta.mjs`。`stage-frontend.mjs` が呼び、外せなければ同梱を止める）。
      meta が残ると exe では CSP が2つ両方効き（厳しい側が勝つ）、meta 側に IPC が無いので保存・開くが止まる。exe の CSP は tauri.conf.json が正
    - **CSP を変えるときは3か所をそろえる**: `tauri.conf.json`（exe）・`index.html` の meta（ブラウザ版＝exe から IPC を除いたもの）・
      `cspSuite` の `EXE_CSP`。cspSuite が3か所の一致と、同梱で meta が外れること（実際に `stage-frontend.mjs` を走らせる）を確かめる
    - 効いている証拠: cspSuite がブラウザ版で、差し込んだインラインスクリプトが実行されないことを確かめる（meta を外すと実行される＝赤確認済み）
    - 書き出した保存HTML（文書ファイル）には CSP を入れていない。ページ移動・見出し追従のランタイムがインラインスクリプトのため
      （入れるとランタイムが止まる）。保存HTMLの中身は書き出し時に無害化済みで、開く側（ブラウザ）の責任範囲
  - 出口: `write_document`（ダイアログ無しで上書きする唯一の口）を**このセッションでダイアログから得たパスだけに限定**した
    （`src-tauri/src/main.rs` の `AllowedPaths`。`save_document_as`・`read_document` が返したパスだけ覚え、それ以外は拒否）。
    「任意の場所に書き込む（例: スタートアップにスクリプトを置く）」経路を塞ぎ、最悪でも「今開いている1ファイルの破壊」までに抑える。
    `save_attachment` は毎回ネイティブの保存ダイアログ（ユーザーが行き先を選ぶ）、`open_url` は http/https/mailto のみ。
  - **文書の値を外のプログラムのコマンドラインに渡さない**（v270。#67）。`open_url` は以前 `explorer.exe <URL>` だったが、explorer は引数を
    カンマで区切って読むので、`http://…/?q=1,<PC のファイル>` の形のリンクでそのファイルが実行された（Windows 11 で再現）。シェルを通さない
    （`Command::new(...).arg()`）だけでは足りない。URL は OS の「URL を開く」（ShellExecuteW）で開く。外のプログラムを起動する所を足すときも同じ。
  - 注意（アプリの不具合ではない）: 保存ファイルはスクリプトを含む `.html`。「.html 添付をダブルクリックで開く」習慣は、Monolio 文書を装う偽 HTML を
    開かせやすくする。怪しいファイルはアプリの「開く」から開けば本体スクリプトは動かない。
  - 点検の残り(#67)は v270 で決着: `open_url` は上のとおり直した。埋め込みフォントの名前は、Windows の Chrome でもアプリの画面の文字は
    変わらない(`system-ui` で OS の書体)。名前を Consolas にすると文書のコードの欄の書体は変わるが、文書が自分の見た目を変えるだけで害は無い。

- **2026-10 の点検（v227）**: ユーザー「ほかに脆弱性は本当にないのか」で、編集画面側（文書の値が入る表示の口）・保存HTML側（書き出しの
  エスケープ）・デスクトップ版を見直した。CSP の下でスクリプトが動く穴は無かったが、次を直した（どれも `importSanitizeSuite` の (C) が見張る）
  - **画像の添付を見せる URL は `fmt.imageDisplayUrl` だけで作る**（エディタのプレビュー・拡大表示・印刷の枠、保存HTMLのランタイム）。
    以前は添付の mime（文書の値）のまま blob にしていて、image/svg+xml の blob を「新しいタブで開く」と SVG がアプリと同じオリジンの
    文書として開き、中のスクリプトが動いた。**blob の文書は index.html の meta の CSP を引き継がなかった**（CSP があっても動いた）。
    SVG は data: URL（開いても別のオリジン）、ほかは知っているラスターの種類の blob か application/octet-stream。
    ダウンロード（`a.download`）は開かないので mime のままでよい
  - **文書の値をクラス名・CSS 変数に入れるときは形を確かめる**: 行の種類（`block.type`）に空白を入れると、画面を覆う枠（`image-lightbox`）
    などのクラスを足せた。クラスには `[A-Za-z0-9_-]` の形のときだけ使い、ほかは `type-unknown`（モデルの値は残す＝新しい版の種類を
    古い版で開いても消さない）。字下げは取り込み（`sanitizeImportedContent`。開く・貼り付け）で 0〜20 の整数へ直す
  - **無害化の前の本文 HTML を読むときは、画面と切り離した文書（`INERT_DOCUMENT`）の要素で読む**。画面の document の要素だと、
    つながっていなくても中の画像を読みに行く（`<template>` か別の文書なら行かない）。図表の参照の付け直しとロックの比較で使っている
  - `String.prototype.replace` の置き換えに文書の値を渡さない（`$&` `` $` `` `$'` が働く）。関数で渡す
  - 残り（issue #67 に記録）は v244・v270 で決着(デスクトップ版のリンクを開く口は v270 で直した。ほかは v244。埋め込みフォントの名前は害なし)

- **リンク先の文書を読む口(v236)**: `read_linked_document` は、基準(今の文書)が AllowedPaths にあるときだけ、そのフォルダからの相対パスの
  .html / .htm を読み、読んだ文書を AllowedPaths に足す(次の Ctrl+S の保存先になる)。基準を確かめないと、文書の中のスクリプトが勝手な
  フォルダを基準に読めてしまう。表のリンクを Ctrl+クリックしたとき(人の操作)だけ呼ぶ。

- **添付の記録(sha256・size)は、開いたときに中身へ合わせる(v247。Issue #111)**。保存の前の検査(`verifyDocument`)は「開いた後にアプリが
  中身を壊していないか」を見るためのもの。開いたファイルの記録が最初から違うと、この検査が毎回止めて二度と保存できなかった。開いた中身が
  そのファイルの中身なので、`reportOpened` が `repairAttachmentRecords` で記録の方を直して知らせる(中身は変えない)。**新しく文書を開く口を
  作るときは reportOpened を通すこと**(通さないと、記録の違うファイルが保存できなくなる)。

---

### 4.31 AI が読みやすい保存の形(v226。形式 0.8.9)

保存HTMLは「先頭の構成の注釈 → <head> の先頭の中身の JSON(manifest)→ CSS → 本文の HTML → 添付 → スクリプト」の順。AI や道具は
先頭から JSON の終わりまでを読めば中身がすべて分かる(全機能の見本で 52KB)。

- **写しは2つだけ**: 人間用の本文の HTML と、アプリ用の JSON。**図の絵(SVG)は本文だけ**が持ち(`data-svg-for="ブロックid"`)、JSON は
  コードだけ。開くときに本文から拾い、描き直すまでの仮の絵にする(`documentOf`。保存形式 2.0 でも同じ)。JSON に絵を戻すと重複が復活する(aiReadableSuite が守る)。
- **添付**(保存形式 2.0): 記録(名前・種類・大きさ・sha256)は manifest の `attachments` だけ、添付の JSON(`document-attachments`)は中身だけ
  `{ chunkSize, data: { 添付の id: [base64 の塊…] } }`。開くときも manifest の記録を使う。保存HTMLのランタイム(`portableRuntime`)も manifest の記録と
  添付の JSON の中身を合わせて読む(ファイルの中で動くので fmt を呼べない。形を変えるときはランタイムも直す)。
- **derived は表示用の写し**: 人間に見えるのと同じ計算済みの値(表の計算結果・図表の番号・見出しの番号・表のグループ)。保存形式 2.0 では
  **ブロックの中に置かず、manifest の最後の `derived.blocks`(ブロックの id ごと)**に集める(本体 `pages` に古い値が残らない。見出しを1つ足しても
  本体の差分が出ない)。開くときは読まず、保存のたびに作り直す。**表示のときに計算して見せる値を新しく足したら、derived にも足す**
  (`derivedOfBlock`。足さないと、AI だけがその値を知らない)。derived を読み込みに使わないこと(中身の正は rows・text など。derived を正にすると、
  写しが2つになり、ずれたときにどちらが正か分からなくなる)。
- 先頭の注釈は英語で、構成の事実だけ(ユーザー決定。「AI の方へ」のような宛先は書かない)。文面は `PORTABLE_LAYOUT_NOTE`。
  **読み方・直し方の決まりはファイルに書かない**。公開する案内(いちばん上の `../docs/format/index.md` → `https://woodencaliper.github.io/Monolio/format/`)への
  リンク1行だけを置く(ユーザー決定 2026-10-23「ドキュメントはあくまで出力の結果であって指示書ではない」「指示がアップデートされても対応できる」)。
  この URL は保存したファイルすべてに残るので、変えないこと(リポジトリ名・Pages の場所を変えるなら、転送を用意する)。リンクを読めない AI の
  ために、構成の事実(中身は JSON だけ・後ろは写しで Monolio は読まない)だけは注釈に残す。
- 本文から絵を取り出すのは XMLSerializer で(outerHTML だと HTML の部品が閉じずに XML として読めず、無害化で絵が空になる)。
- **manifest は本文を描いた後に組み立てる**(表は描くときに整うため。先に組み立てると、見ていないページの表が整える前の形で書かれる)。
  derived の「式のある表」の判定は本文と同じ isTableFormula(全角の「＝」も式)。
- **古い版で保存し直したファイルの derived は古いまま**(古い版は知らない項目をそのまま書く)。そのファイルは formatVersion 0.8.8 で
  先頭の注釈も無い。derived を信じてよいのは formatVersion 0.8.9 以上のときだけ。
- 先頭の注釈(`portableLayoutNote`)は 2.0 で「JSON は入れ子のブロック・添付の記録も持つ。derived は最後にあり Monolio は読まない。Monolio が読むのは
  JSON と添付の中身で、図の絵は描き直すまでだけ使う」に直した。文面を変えると全文書の黄金ハッシュが変わる(portablePagesSuite)。

---

### 4.42 動画の添付と添付の見せ方(v273。形式 0.8.16)

- **添付を画像・動画・ファイルのどれで見せるかは fmt.attachmentView の1か所で決める**(エディタのカード・保存HTML・図の番号 figureKind が
  同じ判定を使う)。添付の見せ方に関わる処理を足すときも、mime を直に見ずにこれを使うこと。
- 動画は種類(video/…)で決め打ちせず、再生はブラウザに試させる。再生できるかは環境で変わる(H.265 の mp4 は Windows の拡張で再生できる
  ことがある、など)。再生できなかったら unplayableVideos(画面だけの状態。文書には書かない)に入れて、一言つきのファイルのカードに描き直す。
  **この覚えは別の文書を開くとき(replaceDocument)だけ捨てる**。描き直しのたびに捨てると、試す→だめ→描き直す→また試す、になる
  (全体の描き直しでは clearAttachmentPreviewUrls が毎回動く)。描く鍵(blockRenderKey)にも入れてある(部分の描き直しで作り直すため)。
- 幅のバー(.image-resize-handle)は、画像では「ブロックを選ぶと出る」(押すと選ばれる)。動画は押すと再生になって選べないので、
  **マウスを乗せたら出す**(style.css の .video-attachment-card …:hover)。プレーヤーの操作と取り合わないよう、押しても選ばない作りは変えない。
- 動画の blob の種類は video/… の形のものだけ、ほかは application/octet-stream(fmt.videoDisplayUrl。保存HTMLのランタイムにも埋め込む)。
  動画として開くだけなので、SVG のように文書として開いてスクリプトが動く心配は無い。
- 動画は blob の URL で再生するので、CSP に media-src が要る(index.html と tauri.conf.json)。無いと default-src 'self' で止まり、
  画面では「再生できませんでした」になる(見た目では CSP のせいと分からない)。
- テストの動画は、ページの中で MediaRecorder で作る。まれに空に近い(100 バイトほどの)ファイルになるので、大きさを見て作り直す。
  機能見本は、毎回中身が変わらないよう sample/sample-video.webm を使う。

---

### 4.43 PDF をその場で見る(v277。形式 0.8.19)

- 見せ方は fmt.attachmentView に足した(4.42 と同じ1か所): PDF は "pdf"(1ページ目の見本。既定)・"pdf-read"(中で読む。attachmentView: "read")・
  "file"。PDF かどうかは fmt.isPdfAttachment(種類が application/pdf。種類が分からないときだけ名前の .pdf)。
- **幅の既定は fmt.attachmentWidth の1か所**(見本だけ 35%、ほかは 100%。imageWidth があればそれ)。エディタのカード・幅のバー・保存HTMLが同じものを使う。
  imageWidth を添付のときに書き込む形にしなかったのは、古い文書の PDF(imageWidth なし)が 100% の幅(とても縦長)の見本になるため。
- 中身はブラウザの PDF ビューア(blob の URL を iframe に入れる)。PDF.js などは同梱していない(アプリが重くなる。保存HTMLにも入れることになる)。
  見本・中で読むの「上の帯を消す」「縮小版の列を消す」は URL の後ろの #toolbar=0&navpanes=0(fmt.PDF_VIEW_HASH)。Chrome・Edge の PDF ビューアは読むが、
  Firefox などでは効かないことがある(帯が出るだけで、見ることはできる)。
- blob の種類は必ず application/pdf(fmt.pdfDisplayUrl)。PDF ビューアが開くので、中身が何であっても文書としてスクリプトが動くことは無い。
- **CSP の frame-src に blob: が要る**(index.html と tauri.conf.json)。無いと iframe が止まり、見本が空の枠になる(エラーは出ない)。
- 出せるかは navigator.pdfViewerEnabled で見る(false = スマートフォンのブラウザなど)。出せないときは「再生できない動画」と同じく、一言を出してファイルの
  カードにする(文書の値は変えない)。クラウドの chromium(テスト)には PDF ビューアが無いことがあり、pdfSuite はそのとき、画面の作りの確かめのために
  「ある」ことにして、ビューアが描くかの確かめ(pdfViewerRendersInFrame)だけを証拠に回す。
- exe の PDF ビューア(WebView2 = Edge)は #view=Fit を読まず、見本でもページを幅に合わせる(右にスクロールの棒、下に次のページの頭)。
  帯は隠れていて、上にマウスを持っていくと出る(大きく開いたとき、ページ送り・拡大はここ)。
- 中で読むの高さは、表を見せる高さと同じ block.viewHeight(px)。値の確かめ方も表と同じ portableTableViewHeight(fmt.pdfReadHeight。決めて
  いなければ 300px)。開くときの直しは、表と添付のブロックの viewHeight を残す。つまみは表の高さのつまみと同じ見た目(.table-height-grip)。
- **PDF の枠(PDF ビューア)の上にマウスがあると、エディタの文書には :hover が付かない**(ブロックにも枠にも。PDF ビューアは別の文書)。
  マウスを乗せると出す道具は、枠の上では出ない。高さのつまみ・幅のバーは枠のすぐ外(下の端・右の端)に来たら出る(つまみは枠の入れ物の子なので、
  つまみの上で入れ物が :hover になる)。
- 見本の iframe は pointer-events: none(押すと大きく開く。枠の中の PDF は操作させない)。中で読むは操作できるので、文書をスクロールしていて
  枠の上に来ると、PDF の方がスクロールする(ユーザーに伝えて了承済みの案)。
- 大きく開くのは画像の拡大表示(#image-lightbox)に .is-pdf を付けて使う。倍率の道具は隠す(PDF ビューアの帯で拡大する)。PDF の中にフォーカスが
  あるときの Esc は PDF ビューアに届くので閉じない(× か、暗い所を押す)。
- 保存HTMLでは .pdf-frame の中に「PDF: 名前 (大きさ)」の囲み(.pdf-fallback)を書いておき、ランタイムが iframe を入れたら隠す。印刷の枠ではランタイムが
  動かないので、囲みがそのまま刷られる。PDF の CSS・ランタイムは PDF のある文書にだけ足す(無い文書の出力は変わらない)。

---

### 4.47 保存・開く・添付・描き直しの決まり(v282。#212〜#228)

- **保存は `runSave` を通す**(一度に1つ。途中の要求は終わったあとの1回にまとめる)。書けたあとは `finishSave` だけが「変更なし」にする。
  変更ありにするのは `setEdited()` だけ(`editSerial` を進める)。保存の途中の編集は、HTML を作ったときの番号と比べて残す。
- **開くのは `adoptOpenedFile`、保存先・見張り・Undo の切り替えは `startDocumentFile`**。描けてから切り替える(失敗しても前の状態に触れない)。
- 添付の見せ方の URL は `releaseUnusedAttachmentPreviews` が両方の描き直しで片付ける(文書から消えた・中身が替わった添付だけ)。行を作り直すときの
  動画・PDF の要素は `parkRowMedia` / `restoreRowMedia` で移し替える。選択は行の鍵に入れない(印の付け外しだけ)。
- base64 にするのは `bytesToBase64` だけ。保存HTMLのランタイムの添付の処理は `embeddedSource` でエディタの関数を埋め込む(手で写さない)。
- 確かめ済みの添付は `verifiedChunks`(chunks の配列ごと)に覚える。保存のあとの比べる元は、書いた manifest から作る(`documentFromWrittenManifest`)。
- Undo の控えの描いた絵(chartSvg・mermaidSvg)は参照で持つ。検索の色付けを作り直すのは `updateSearchHighlights` だけ、今の1件は `paintCurrentSearchMatch`。
- 描き直し(render)のあとに `refreshCharts()` を呼ばない(変わったグラフは render が描き直している。呼ぶと全グラフを描き直す)。

---

### 4.58 保存形式の境目(v302。保存形式 2.0 の PR1。docs/format-2.0-design.md §8・§9)

保存形式を 2.0 へ作り直す(CLAUDE.md「必ず守ること」4 の、この1回限りの例外)ために、manifest(保存HTMLの先頭の JSON)の形を知っている所を
document-format.js の境目の関数に集めた。**新しく manifest を読み書きするコードは、必ずこの関数を通す**(境目の外で `pages[].blocks` などを
直に読むと、2.0 へ切り替えたときに、そこだけ古い形のまま残る)。

- 境目(すべて `fmt` から出す。説明は document-format.js の `manifestOf` の上):
  - `manifestOf(doc, options)`(中の形 → manifest)・`documentOf(manifest, attachmentStore, parsed)`(manifest → 中の形。旧名 `documentFromManifest`)
  - `readPortableHtml(html)`(保存HTML → `{ manifest, attachmentStore, parsed }`)・`writtenManifestMark(manifest)`(保存の控えの見分け)
  - `clipboardJsonOf(payload)`・`clipboardPayloadOf(json)`(クリップボードのブロックの JSON。形式名 `doc-editor-blocks` もここ)
  - 部品: `manifestBlockOf`・`manifestTrashEntryOf`・`normalizeTrash`・`normalizeSuggestions`・`pageAppearanceFields`・`sanitizeImportedContent`・`manifestTitleOf`
- 経路: 保存・印刷(`buildPortableHtml` → `manifestOf`)/開く・ファイルの見張り(`parsePortableHtml` → `readPortableHtml` + `documentOf`)/
  保存の控え(`documentFromWrittenManifest` → `documentOf`、`writtenManifestMark`)/クリップボード(`clipboardJsonOf`・`clipboardPayloadOf`)/
  別の HTML へのリンクの題名(`htmlDocumentTitle` → `manifestTitleOf`)。
- **テストの読み口**: 保存HTMLから manifest を取り出す・書き換えるのは `tests/lib.mjs` の `manifestOfHtml`・`editManifestInHtml`(Node 側)と、
  ページの中の `SingleHtmlFormat.readPortableHtml(text).manifest` だけにする。テストごとに `id="document-manifest">` を探す書き方をしない。
- **往復の見張り**: `format2Suite`。機能見本(日本語・英語)で、関数だけの往復と、アプリでの「開く → 保存 → 開き直す → 保存」が
  ファイルの manifest と同じこと、画面(メモリ上)の文書が開き直しで変わらないことを見る。2.0 の各 PR の安全網(設計 §8「往復のテスト」)。
- **境目の外に残っているもの**(2026-10-28 の PR1 の時点。PR4(§4.61)でテストの中身・ランタイム・注釈・案内・提案・ゴミ箱・デスクトップ版の
  通しの確かめは 2.0 に直した。残りは §4.61 の「残したもの」):
  - テストの中身の確かめ: 約 25 スイートが manifest の欄(`html`・`derived`・`indent`・`columnGroup` など)を直に見る。読み口は上にそろえたが、
    見る欄は 1.0 の形のまま(設計 §8 のとおり PR4 で書き直す)。
  - テストがページの中で 1.0 の JSON を手で細工して開くもの: appearanceSuite(19 アイコン・カバーの無害化)・moveTrashSuite(13 ゴミ箱の無害化)・
    importSanitizeSuite(壊れた値)。古い形式の HTML を手で組むもの: pagesSuite・pageNavSuite(0.7・0.8.0 の互換)。
  - 保存HTMLのランタイム(`portableRuntime`): `#document-manifest` の `fonts` と `#document-attachments` の添付を読む(ファイルの中で動くので fmt を呼べない)。
  - 保存HTMLの先頭の AI 向けの注釈(`portableLayoutNote`。`derived` の説明)と ../docs/format/index.md(AI 向けの案内。例のコードが manifest を直に読み書きする。
    aiGuideSuite が動かす)。
  - 提案(`suggestions`)とゴミ箱(`trash`)は、エディタの中の形をそのまま manifest に書いている(今は同じ形)。2.0 で形を変えるときは `manifestOf`・
    `documentOf` で変換する(app.js の提案の作り方は中の形のまま)。
  - デスクトップ版の通しの確かめ(src-tauri/windows-save-e2e.mjs・linux-save-e2e.mjs): 自前で manifest を取り出し `pages[].blocks[].text` を見る。

---

### 4.59 平らな並びと木(v303。保存形式 2.0 の PR2。docs/format-2.0-design.md §4)

(v315 で改めた: エディタの中の文書と画面は木になった。平らな並びは「木を前から順に読んだ見え方」として読むだけに残る。§4.70。以下は v303 の記録で、
`blockTreeOf`・`normalizeBlockTree`・番号の続き方・兄弟の深さの決まりは今もこのとおり)

エディタの中の文書は今も**平らな並び**(各ブロックの `indent` と段組みの印 `columnGroup`・`columnIndex`・`columnWidth`)。これを木として読む所と、
木と1対1に対応させる決まりを document-format.js の1か所にした。

- **木として読むのは `fmt.blockTreeOf(blocks)` だけ**。親 = 前にある、自分より浅い、いちばん近いブロック(段組みの列の中は同じ列の中だけ)。
  段組みの組は「組の中で一番浅い字下げ」の深さにある1つの節で、子を持たない。列の中は組の深さを 0 段として数える。字下げを飛ばした所は
  `extraIndent`(親より余分に何段深いか)。エディタの部分木(app.js `subtreeRangeIn`)と同じ読み方なので、片方だけ変えない。
  番号の数え方が使い、PR3 以降の 2.0 の木の変換もこれを使う(新しく親子を読む処理を書くときも、これを使う)。
- **決まりは `fmt.normalizeBlockTree(blocks)`**(字下げ 0〜20 の整数・段組みの組は続いて列の順・列が1つの組は外す・列は 8 まで・列の幅は列に1つ)。
  **字下げの飛ばしは許す**(ユーザー決定 2026-10-28。Tab の動きは変えない)。app.js の `normalizeBlockTree()`(旧 `normalizeColumnLayouts`)が
  構造を変える操作の後と描くたびに呼び、`documentOf`(開く)も全ページ・ゴミ箱のページに通す。貼り付けの断片(クリップボード)には通さない
  (列の一部だけを写した断片だと、列が1つの組として段組みを外してしまう。貼った後のページで通る)。
- **番号の続き方**(`fmt.numberedListInfo`): 続き = 同じ親の兄弟で、見た目の深さ(字下げ)も同じ、続いて並ぶ番号付きの項目(ユーザー決定
  2026-10-28 の案イ)。子では切れない、同じ段の間のブロック(段組みも)で切れる、深さの違う兄弟は別々。以前は平らな並びで「番号付きでない
  ブロックが来たら全部切る」数え方だったため、番号付きの項目の子の段落の後ろで、次の項目が 1 に戻っていた。エディタと保存HTMLの両方がこの
  関数を使う。Markdown の書き出しの番号は別(Markdown の木の中で数える。読む側が振り直すので見た目は同じ)。

---

### 4.60 保存形式 2.0 の部品(v304。PR3。docs/format-2.0-design.md §3・§4・§6・§7)

2.0 の形との行き来の部品を document-format.js に足した(説明は「保存形式 2.0 の部品」の節の頭)。**PR4 までは保存にも読み込みにも使わない**
(format2Suite だけが呼ぶ)。PR4 で `manifestOf`・`documentOf` から使う。

- 文字の書式: エディタの中は今も `text` + `html`。2.0 の区切り(run)との行き来は `format2TextOfInlineHtml`・`inlineOfFormat2Text` だけ。html の
  読み方は本文の無害化(`sanitizeInlineHtml`)と同じにしてある(残す要素の書式だけを読み、ほかの要素は文字だけ)。**無害化で残すものを変えたら、
  ここの読み方も合わせる**(合わないと、保存し直したときに書式が消える・増える)。
- 参照・日付の見えている文字は 2.0 に持たない。中の形へ戻すとき(`pagesOfFormat2`)に、組み上がった文書から数え直して `text`・`html` に入れる。
- 色はパレットの名前か `#rrggbb`。CSS の色をそろえる `hexColorOf` は、`rgb()`・`#rgb` 以外(色の名前・`hsl()`)をキャンバスの `fillStyle` に読ませる
  (ブラウザの中でだけ動く)。
- 2.0 で書かないもの(既定値・種類に関係の無い欄・図の絵・`derived`)は、往復で「意味が同じ」と見なす。比べ方は format2Suite の `CANON_SOURCE`。
- PR4 へ残したもの: 文書の欄(題名の写し・`createdAt`・`integrity`・添付の記録の一本化・`derived` を外へ)、ゴミ箱(`links` の `parent`・`after`)、
  提案の op(`setText` の並び・`insertBlock` の `parent`・`deleteBlock` の部分木)、データベースの `headerBefore`、ブロックの自由な色。→ §4.61

---

### 4.61 保存形式 2.0 への切り替え(v305。PR4。docs/format-2.0-design.md §5〜§7・§9)

**保存は 2.0、開くのも 2.0 だけ**(PR4 の時点は 1.0 も開けた。PR8 で外した。§4.65)。`fmt.VERSION = "2.0"`。2.0 の形を知っているのは境目(`manifestOf`・
`documentOf`)とその部品だけ。

- **読み込みの道**: `documentOf` は 2.0(`formatVersion` が 2.0 以上)なら、まず `innerOfFormat2` で 1.0 と同じ中の形の材料に直し(木 → 平ら、区切り →
  text + html、欄の名前、添付の記録 + 中身、提案・ゴミ箱の場所)、その後は 1.0 と同じ道(図の絵を本文から拾う・無害化・id の振り直し・平らな並びの
  決まり)を通る。**開くときの検査を足すときは、この共通の道に足す**(2.0 だけ・1.0 だけに足すと、片方から開いたファイルだけ通らない)。
- **提案の中の形**(app.js): `insertBlock` は 2.0 の決まりのまま持つ(`after` = その部分木の後ろに同じ段で・`parent` = 最初の子・どちらも無ければ
  `page` の頭)。足すブロックは `item`(根。字下げ・段組みを持たない)と `descendants`(子孫。根からの字下げ 1 以上)。足す位置・字下げ・列は
  `fmt.flatPlaceOf`(ゴミ箱のリンクの場所と同じ1か所)。`after` は段組みの組の id でもよい(2.0 の段組みのブロック)。`deleteBlock` は部分木ごと
  消し、子孫の行にも消す印を付ける。
- **外の書き換えの取り込み**(ファイルの見張り。`externalContentChanges`)も木の言葉で作る: 足したブロックの場所は「前の兄弟のうち前のファイルにも
  あるもの」の後ろ、無ければ親の最初の子。親も足したブロックは根の `descendants` に入れる。消したブロックは部分木の根にだけ出す。部分木ごと消すと
  消えてしまうもの(子を残して親だけ消した所・子のあるブロックの種類の変更)は取り込まずに知らせる。親が変わったブロックは「新しい場所に足して元を消す」。
- **書式ごとの書き換え**(`setText` の text が並び)は、2.0 では text と書式が1つなので食い違えない。中の形は今どおり `text` + `html`(html の文字が正)。
  (「html の文字が text と合わない」守りは 1.0 のファイル用だったので、PR8 で外した)。
- **ゴミ箱のリンク**: 中の形は今どおり `afterId`(平らな並びの前のブロック)。保存のときに、元に戻すときに入る位置から木の中の場所
  (`format2PlaceOf`)を、開くときに平らな位置(`flatPlaceOf`)を作る。段組みの列の先頭にあったリンクは、列を指す書き方が無いので段組みの後ろになる。
- **ブロックの自由な色**: エディタの中でも `#rrggbb`(背景は `#rrggbb_background`)を持てるようにした(`normalizeBlockColor`・`blockColorOf`)。
  メニューはパレットだけ(自由な色のブロックはどの色にも印が付かない)。2.0 の文字色と背景色の両方を持つブロックは、エディタでは文字色だけ(設計 §10 の 5)。
- **番号の形**(`listStyle`)は続きの最初の項目にだけ書く(設計 §7.3)。エディタは続きの全項目に持つので、開き直すと最初の項目だけになる(見た目は同じ)。
- **保存の控えの見分け**(`writtenManifestMark`): `createdAt` が無くなったので、書いた manifest の JSON そのもの(書き方は escapeScriptJson)で見分ける。
- **テストの読み口**: 2.0 の JSON の形そのものを見るときは `manifestOfHtml`(木は `flatBlocksOf`、区切りの文字は `plainTextOf`。tests/lib.mjs)。
  保存して開き直した**意味**を見るときは `innerDocOfHtml(page, html)`(アプリの documentOf を通した中の形)。テストが 1.0 の形の JSON を書いて開くときは
  `formatVersion: "1.0"` の manifest にする(suggestReviewSuite の `{ v1: true }`)。
- **文書チェック**: 書式の無い段落は html を持たない(2.0 で開いた文書はすべて)ので、文中の数式は text の記法から描いて見る(document-check.js)。
- 残したもの: クリップボードの中身(PR6)、保存HTMLの色をクラスで描く(PR5)、機能見本の作り直し(PR7。見本はまだ 1.0 のファイル)、
  1.0 の読み込み(PR8)、データベースの `headerBefore`(設計 §6 は外す案。外すにはデータベースにしても headerRow を書き換えないエディタの直しが要る)。

---

### 4.62 保存HTMLの色を名前で描く(v306。PR5。docs/format-2.0-design.md §7.9)

保存HTMLの本文のパレットの色は、値ではなく**クラスの名前**で描く。見え方は変えない。

- 文中(`span`)・表のセル・ブロックで同じ名前: 文字色 `c-<名前>`・背景 `bg-<名前>`(名前は `fmt.COLOR_PALETTE`)。ブロックは `block-fg c-green`・
  `block-bg bg-gray`(印の `block-fg`・`block-bg` は今までどおり。値は `.c-green{color:…;--block-fg:…}` が入れる)。自由な色(`#rrggbb`)は style
  (文中・セルは `color:#…`・`background-color:#…`、ブロックは `--block-fg`・`--block-bg`)。
- 値の1か所は `COLOR_PALETTE`(document-format.js)。CSS は document-style.js の `paletteColorCss(使った名前の並び)`が作り、`portableCss({ paletteColors })` が足す
  (使った名前は `paletteColorsUsed(本文のHTML)` が class から拾う)。パレットの値を変えると、保存し直した文書がすべて追随する(古い保存HTMLの色は、書いた時の値のまま)。
- 文中の色の整えは、v314 から無害化(`sanitizeInlineHtml` の中の `paletteClassesOfSpan`)に入った。エディタの中の `html` もクラスの色(§4.69)。
  element.style に入れ直すとブラウザが `rgb()` に書き換えるので、自由な色は style 属性の文字として組み立てる。
- 表のセルは、見出しの地(`table.doc-table td.doc-th-col`・`thead td`)に負けないよう `table.doc-table td.bg-…` の規則も出す。データベースの本文のセルの `db-col-number` と
  色のクラスは1つの class 属性にまとめる(以前は class があると列の印が落ちていた)。
- **色の値を style の文字で確かめるテストを書かない**: パレットの色は class。保存HTMLを開いた画面の見える色(computed style)か、class の名前で見る。

---

### 4.63 クリップボードのブロックは 2.0 の木(v307。PR6。docs/format-2.0-design.md §9)

- **形**: `fmt.clipboardJsonOf(payload, doc)` が `{ format: "doc-editor-blocks", version: VERSION(保存形式の版の文字列。v358 から), documentId, blocks(2.0 の木), attachments(記録だけ), pageTitles }` を書く。
  形式名・OS のクリップボードの種類名(`application/x-doc-editor-blocks+json`)・text/html の data 属性は変えない(CLAUDE.md の必ず守ること 5)。
  読む `clipboardPayloadOf(json, doc)` は version 2 なら `blocksOfFormat2` で中の形に戻し(参照・日付の文字・書体は `doc` = 貼る先から)、version 1 ならそのまま(古いタブからの貼り付け)。
  どちらも後は同じ無害化(`sanitizeImportedContent`)を通る。
  **新しい版のブロック**(v358。Issue #282): version がこのアプリの `VERSION` より新しい(`compareFormatVersions`)と、payload に `newerVersion` が付き、アプリは貼る前に確かめる(「このまま貼る」/「文字だけで貼る」= text/plain を段落で)。version を数の 2 で書いていた版の値は "2" として比べる。公開版 v1.0.0 は `Number(version) >= 2` で読むので、"2.1" などの文字列でも貼れる(数にできない形の版にすると v1.0.0 で貼れなくなる)。**PR8 で 1.0 の読み込みを外すとき、クリップボードの version 1 は残してよい**(ファイルではなく、同じアプリの別のタブの間の短い寿命の値)。
- **断片でも木になる**: コピーの断片は `format2BlocksOf` の読み方のまま(段組みの一部だけなら列が1つの組として外れ、貼った後のページで決まりが通る。今までと同じ)。
  ゴミ・図の絵(chartSvg・mermaidSvg)は 2.0 に無いので落ちる(貼った後に描き直す)。番号の形(listStyle)は断片の続きの最初の項目にだけ残る。
- **木 → 平らな並びは `fmt.flatBlocksOfTree(nodes, blockOf)` の1か所**: 2.0 の木(`blocksOfFormat2`)と外から貼った木(Notion の入れ子。app.js `blocksFromNotionClipboard`)が使う。
  親子の読み方(平らな並び → 木)は `blockTreeOf` の1か所で、Markdown の書き出し(`mdTree`)もこれを使う。**新しく入れ子を持つ貼り付け・取り込みを書くときは、字下げの数を持ち回らず、木で組んでこの関数に渡す**。
  HTML の貼り付け(`blocksFromPastedHtml`)は、まだ字下げの数を持ち回る(PR8 以降の整理の候補)。
- 貼り付けのテストの読み口: 貼る側の paste イベントに `application/x-doc-editor-blocks+json` を載せる(format2Suite の `format2ClipboardPastesInApp`)。

---

### 4.64 機能見本の文書は 2.0 の JSON(v308。PR7。docs/format-2.0-design.md §8・§9)

- **文書は `sample/sample-doc.mjs`**(2.0 の JSON。`PAGES`・`TRASH`・`SETTINGS`・`SUGGESTIONS`)。`sample/build-sample.mjs` は添付の中身(画像・CSV・動画・PDF・音声)を作り、manifest に合わせて
  `fmt.documentOf` に通し、アプリで開いて保存する(アプリの保存と同じ道)。**機能を足したら sample-doc.mjs にその機能の例を足す**(スキル monolio-docs-build。ここにはコードから読めない説明だけ)。
- **英語の表(`sample-strings.mjs`)は、文書の文字列ごと**: ブロックの text(文字列)・書式のある文の**区切りの文字**・表のセル・コード・題名・キャプション・添付の名前を、1つずつ表で置き換える。
  句読点だけの区切り(「、」「。」)も数える(`isJa` は U+3000 から)。**同じ文字の区切りは、どの文でも同じ訳になる**(「 を参照。」のように、文によって訳したい形が違うときは、日本語の区切りの文字を変えるか、
  訳を共通の形にする)。部品(参照・日付・ページへのリンク)は文字を持たず、見える文字はアプリが作る(日付はいつも「2026年11月30日」の形。英語版の本文にも日本語の日付が出る。以前と同じ)。
- **スクリプトの警告**: 英語の表に無い日本語の文(止まる)/表にあって文書に無い文(消し忘れ。止まらない)。
- **字下げを飛ばした例の書き方**: 飛ばした子は、親の**最初の子**にする(`l5` → `l6`、`extraIndent: 2`)。前の兄弟が深い子孫を持つと、平らな並びに直したとき、その子孫の子として読まれる
  (木 → 平ら → 木は、兄弟の並びによって元の木に戻らないことがある。設計 §4.3)。
- 以前の見本(PR4〜6)は 1.0 の形で、format2Suite は「1.0 → 2.0」を比べていた。PR7 で「2.0 → 2.0」になった。

---

### 4.65 1.0 の読み込みを外した・兄弟の深さの決まり(v309。PR8。docs/format-2.0-design.md §4.3・§9)

- (v312 で改めた: 1.0 以前のファイルは開くときに 2.0 に変換する。§4.68)PR8 では、2.0 より前(1.0・0.x)と `formatVersion` の無いファイルを
  `assertReadableFormat` で「開けません」と断っていた。**2.0 以降のファイルは必ず開ける**(CLAUDE.md「必ず守ること」4)。
  2.x で形式の意味を変えるときは、`innerOfFormat2` の中で旧版の読み方を残す。
- **テストで古い版の文書を作らない**: `buildPortableHtml` の出力(2.0 の木)の `formatVersion` を 0.x・1.0 に書き換えると、2.0 の木を 1.0 として読む
  (取り込みの入口を通る)ので、意味のある確かめにならない。古い版のファイルは、1.0 のアプリが書いた見本(tests/fixtures/format1-coverage.html)か、
  1.0 の形(平らな並び・text)で手で組んだ manifest を使う(§4.68)。
- **兄弟の深さの決まり**(木 → 平らの1か所 `flatBlocksOfTree`): 同じ親の兄弟の見た目の深さは、前の兄弟より深くできない。深い兄弟は**前の兄弟と同じ深さにする**
  (親子は木のとおり)。段組みは平らな並びで子を持たない(`blockTreeOf` が段組みを親の候補に積まない)ので、後ろの兄弟を縛らない。段組み自身の深さは
  列の中の一番浅いブロックの深さで、前の兄弟より深ければ列の中身ごと浅くする。列が1つ以下の段組み・段組みの中の段組みの中身は、その場の兄弟として同じ決まりを通る。
  直した数は `ctx.treeRepairs`(`innerOfFormat2` が数える)→ `documentOf` の `treeRepairs`(直したときだけ。doc には入れない)→ app.js の `reportOpened` が
  「字下げを直したブロックが N 個あります」と出す。クリップボードの貼り付けも同じ関数を通るが、数えない(アプリが書いた木は決まりを守る)。
  **木の読み方(`blockTreeOf`)と、この決まりは対になっている**: 親の読み方(前にある、自分より浅い、いちばん近いブロック)を変えたら、ここも合わせる。
- 決まりを守った木の書き方(AI 向けの案内 docs/format/index.md にも書いた): 深く飛ばしたい子は親の**最初の子**にするか、前の兄弟にも同じ `extraIndent` を付ける。
- 残したもの: 字下げの上限(20 段)での切り詰めは、今までどおり親子が変わりうる(20 段の親の子は 20 段の兄弟になる)。直した数には入れていない。
  (ブロックの文字色と背景色の両方を持つ 2.0 のファイルで背景色が消える穴は、v310 で直した。§4.66)

---

### 4.66 ブロックの文字色と背景色を両方持つ(v310。docs/format-2.0-design.md §10 の 5)

- エディタの中のブロックは色の欄を2つ持つ: 文字の色 `block.color`、背景の色 `block.bgColor`。値は色の名前(パレットの名前か自由な色 `#rrggbb`)で、背景にも `_background` は付けない。
  以前は欄が1つで背景は `"red_background"` の形だった(Notion と同じ)ので、2.0 の両方持つ文書を開くと背景が落ち、保存し直すと消えていた。
- 読む1か所は `fmt.blockColorNames(block)`(`{ text, background }` の名前)。`color` が `"..._background"` の以前の形もここが読む。画面・保存HTMLが描く値は `blockColorOf`、2.0 への書き出し(`manifestBlockOf` 側)と読み込みも
  この2つの欄を使う。**色を扱う新しい処理は `block.color` を直接読まず `blockColorNames` を通す**。開くときの無害化(`sanitizeImportedContent`)は `bgColor` も検査する。
- 色のメニュー(`setBlockColor`)は、選んだ側の欄だけを変える。以前の形のブロックは、変える前に2つの欄へ直す。Notion の貼り付けの `block_color` も2つの欄に振り分ける。
- テストで色つきのブロックを作るときは `color: "red", bgColor: "yellow"` と書く(以前の形 `color: "yellow_background"` もまだ読めるが、保存して開き直すと `bgColor` に変わる)。

---

### 4.67 変換の網羅の見張り(v311。format2CoverageSuite)

- **欄・種類・書式を足したら、format2CoverageSuite の網羅の文書(`buildCoverageDocument`)にそれを使う例を足す**。足さないと `format2CoverageDocumentUsesAll` が赤になり、
  証拠(`format2CoverageEvidence` の `lacks`)に足りない名前が出る。保存しない欄(図の絵のように開くときに作り直すもの)なら、理由を書いて `NOT_DOCUMENT_FIELDS` に入れる。
- 一覧はコードから取る(`coverageFromCode`): ブロックの欄は「…block.欄 =」「delete …block.欄」の書き方と、2.0 の読み書き(`format2BlockOf`・`blockOfFormat2`)・
  開くときの無害化(`sanitizeImportedContent`)が触る欄。**新しい欄をオブジェクトの書き方({ id, type, 新しい欄: … })でだけ作ると拾えない**ので、
  そのときは変換(`format2BlockOf`・`blockOfFormat2`)にも足すはず — そこで拾われる。変数名が block・cell・page の DOM の要素に欄を書く所は、`NOT_DOCUMENT_FIELDS` で外す。
  関数の本体は「改行 + `  function 名前(`」から「改行 + `  }` + 改行」までで切り出す(関数の書き方・字下げを変えると一覧が空になる → `format2CoverageListsFromCode` が赤)。
- 「意味が同じ」は format2Suite の `CANON_SOURCE` の1か所(export して使う)。設計で落とすと決めたもの(種類に関係の無い欄・続きの最初以外の番号の形など)を足すときは、そちらを直す。
- 2.0 のファイルの書き方の揺れ(書式の無い文字の並び `["…"]` など)は、アプリが書く形だけを見る往復では通らない。手で書いた・AI が書いたファイルの形も
  `format2CoverageRunsSpellingSame`・`…Resaves` の書き換えに足す。

---

### 4.68 1.0 以前のファイルを 2.0 に変換して開く(v312。2026-10-29 ユーザー指示「1.0 のファイルを開くときは、自動で 2.0 に変換してほしい」)

- **入口は1か所**: `documentOf` の頭で `isLegacyFormat`(`formatVersion` が無い・2.0 より前)なら `documentOfLegacyFormat` へ。そこで
  ① `innerOfLegacyFormat`(1.0 の manifest → 中の形の材料。0.7.0 の `blocks`・0.8.0 の題名・本文の文字の拾い・ブロックの `derived` を捨てる・
  色の1つの欄 `"red_background"` → `bgColor`)→ 共通の検査(`documentOfInner`)、② 保存と同じ書き出し(`buildPortableHtml` の `onManifest`。表を整えるのも保存と同じ)
  で 2.0 の manifest と添付の JSON にし、③ 2.0 の道(`innerOfFormat2` → `documentOfInner`)で開き直す。**開いた文書は、変換した 2.0 のファイルを開いたのと同じ形**。
  ③を省くと、外での書き換えの見張り(2.0 で保存した控えと比べる)が、同じ中身の 1.0 のファイルに十数か所の違いを出した(html の書き方・番号の形・表の欄など。
  意味は同じでも中の形が違う)。図の絵(`chartSvg`・`mermaidSvg`)は manifest に書かないので、①の絵を同じ id のブロックへ写す(0.8.8 以前は絵を manifest に持つ)。
- **1.0 の形の分岐を 2.0 の読み込み(`innerOfFormat2`)に足さない**。1.0 を読む道を直すときは `innerOfLegacyFormat` だけを触る。保存は常に 2.0。
- 返す文書に `legacyImport: { formatVersion }`(版の無いファイルは null)を付ける。app.js の `adoptOpenedDocument` が外し(doc には入れない)、`reportOpened` が
  「保存形式 1.0 のファイルを 2.0 に変換して開きました。保存すると 2.0 の形で書きます(開いただけでは、ファイルは書き換えません)」と出す。
  開く経路(ファイルを選ぶ欄・PWA のファイルの手がかり・デスクトップ版の開く・デスクトップ版のリンク先の文書)は、どれも `adoptOpenedFile(fmt.parsePortableHtml(…))` を通る。
  外での書き換えの見張り(`runWatchedFileCheck`)も `parsePortableHtml` を通るので、外で 1.0 に書き直されても 2.0 として比べる(同じ中身なら取り込む書き換えは無い)。
  ファイルのドロップは開かずに添付にする(開く経路ではない)。保存HTMLの中のランタイムは自分の manifest だけを読み、1.0 のファイルは 1.0 のランタイムで動くので、変換は要らない。
- **見本**: `editor-pwa/tests/fixtures/format1-coverage.html` は 1.0 を書く最後のアプリ(8c5404c)が書いた網羅の文書、`format1-coverage.expected.json` は 1.0 のアプリが
  それを開いた文書(メモリ上)。作り直しは `node editor-pwa/tests/fixtures/make-format1-fixture.mjs`(git から 8c5404c のファイルを読んでブラウザで動かす。サーバーは立てない)。
  網羅の文書は format2CoverageSuite の `buildCoverageDocument`。埋め込みの書体は tests/fixtures/fonts の M PLUS 1 Code の切れ端(SIL OFL。Windows の書体を入れない)。
  format1ImportSuite がこれを開いて、1.0 のアプリと意味(`CANON_SOURCE`)が同じこと・保存すると 2.0 で開き直しても同じこと・同じ文書を 2.0 で書いたものと同じことを見る。
- 1.0 のアプリが既に落としていたもの(ブロックの文字色と背景色の両方・自由な色)は、見本にも無い(1.0 のアプリで書いて開き直した形で作った)。
- 1.0 の提案の setText で、html の文字と text が食い違うもの(手で書いた 1.0 のファイルだけ)は、1.0 のアプリでは「中身が合わない」で採用できなかった。今は
  そのまま開き、2.0 への書き出しが html(書式)の側を取る(text は捨てる)。見張りの守り(採用させない)は PR8 で外したまま。
