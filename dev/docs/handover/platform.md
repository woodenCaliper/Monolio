# 引き継ぎ資料 §4: 開発の土台(Linux・ファイルの分割・ライセンス・番号の役割)

[HANDOVER.md](../../HANDOVER.md) の §4(アーキテクチャ上の重要な前提)のうち、この分野の節。節の番号は HANDOVER.md の頃のまま
(コードのコメントの「HANDOVER §4.57」などは、この番号で引く。どのファイルにあるかは HANDOVER.md の §4 の索引)。

---

### 4.44 Linux で動かす・確かめる(v278。WSL2 の Ubuntu)

- **環境**: Windows の機械の WSL2 に Ubuntu 26.04(`wsl -d Ubuntu`)。入れたもの: apt で `build-essential` `libwebkit2gtk-4.1-dev` `libxdo-dev`
  `libssl-dev` `libayatana-appindicator3-dev` `librsvg2-dev` `libnss3` `libgbm1` `libasound2t64` `fonts-noto-cjk`(sudo が要るのでユーザーが入れた)、
  自分のホームに Node(nvm の 24 系)・Rust(rustup)。リポジトリは `~/Monolio` に複製(Windows の本体を origin にした git clone)。
  最新にするのは `git fetch origin +refs/remotes/origin/main:refs/remotes/gh/main && git checkout --detach gh/main`(Windows の本体で先に fetch しておく)。npm・node のコマンドは `~/Monolio/dev` で流す(v347。§4.83)。
  **Ubuntu の複製ではコミットしない**(Linux 用に `node_modules` を入れ替えているため)。直しは Windows の作業用フォルダで書き、確かめるときだけ写す。
- **罠**:
  - `node_modules/.bin` の実行の許可が Windows から来て落ちているので、`npx` ではなく `node node_modules/playwright-core/cli.js install chromium`・
    `node node_modules/@tauri-apps/cli/tauri.js build --no-bundle` のように node で直接呼ぶ。
  - Tauri の道具は Linux 用の `@tauri-apps/cli-linux-x64-gnu` を `npm i --no-save` で入れる(コミットしてあるのは Windows 用だけ)。
  - Playwright を上げた main に追いつくと、ブラウザの版も入れ直す(`Executable doesn't exist … chromium_headless_shell-NNNN` が出る)。
  - PowerShell から `wsl -- bash -lc "…"` に `|` や `$` や引用符を渡すと崩れる。スクリプトのファイルを書いて `wsl -d Ubuntu -- bash /mnt/c/…/x.sh` で流す。
- **日本語のファイル名・ロケール**(#267): `LANG`・`LC_ALL` が空の Linux では、Chrome が日本語のファイル名でダウンロードを保存できない(`download` になる)。
  テストは `test.mjs` のブラウザ起動で、両方が空のときだけ `C.UTF-8` を渡す(クラウドと同じ空の条件で流しても、ここで補われる)。
- **Shift+Tab のキーの名前**(#291): WebKitGTK(Linux のデスクトップ版)は Shift+Tab(X の ISO_Left_Tab)を `key: "Unidentified"`・`code: "Tab"` で渡す。`event.key === "Tab"` だけで見ると
  受け取れず、ブラウザが焦点を次の欄へ動かす。app.js は Tab をみな `keyOf(event)` で読む。保存HTMLの読む動き(拡大表示の焦点の輪)は `code` も見る。
- **見た目の違い**: Linux の OS の書体は system-ui → DejaVu Sans(幅が広い)、日本語 → Noto Sans CJK。字の幅・高さで決まるレイアウトは Windows と
  1〜数 px 変わる。狭い画面の帯は折り返せるようにしておく(v278 でメニューの帯がはみ出した)。
- **デスクトップ版**: `tauri build --no-bundle` で `src-tauri/target/release/Monolio`。WSLg で Windows の画面に窓が出る(GPU が使えない警告は出るが動く)。
  WSLg の窓では Windows の IME がつながらない(日本語入力は Linux 側に IME を入れないと使えない)。リンクを開くのは GIO(`gio::AppInfo::
  launch_default_for_uri`)。WSL の Ubuntu には既定のブラウザが無いので、そのままでは開けない(ふつうの Linux の画面では既定のブラウザが開く)。
- **Ubuntu の既定のブラウザ(2026-10-27)**: リンクを開く先を、Ubuntu の中の Chromium(Playwright が入れたもの)にした。`~/.local/bin/linux-browser`(いちばん新しい `chromium-NNNN` を選ぶ)と
  `~/.local/share/applications/linux-browser.desktop`、`~/.config/mimeapps.list` の3行。sudo 不要。戻すときは mimeapps.list の3行を消す。これで `linux-e2e.mjs` の openUrl も ok になる。
- **インストーラー(v281)**: `src-tauri/tauri.linux.conf.json`(Linux のときだけ tauri.conf.json に重なる)で deb・appimage。作るには apt の `patchelf`
  も要る(AppImage に GStreamer を同梱する道具が使う。無いと「failed to run linuxdeploy」)。AppImage は動画の部品を同梱する(`bundleMediaFramework`)。
  同梱しないと AppImage は自分の中だけを探すので、動画が再生できない(「GStreamer element appsink not found」)。
- **OS の画面を出す Rust のコマンドは async にする**(v281): ふつうの `#[tauri::command] fn` は主な糸で動き、ダイアログの部品の blocking_* は
  画面を主な糸に頼んで待つので、Linux(GTK)では互いに待ち合ってアプリが固まった(Windows は画面が自分で回るので気づかなかった)。
- **保存まわりを確かめる**: Linux は `node src-tauri/linux-save-e2e.mjs <アプリ>`(apt の `xdotool` も要る。アプリを GDK_BACKEND=x11 で立て、
  OS の画面は xdotool で打つ。WSLg では窓を前に出す命令が効かないので、窓の上の帯をマウスで押して焦点を移す。`--window` で送る打鍵は GTK が無視する。
  日本語は速く打つと字を落とすので、ゆっくり打つ)。Windows は `node src-tauri/windows-save-e2e.mjs <exe>`(WebView2 のデバッグの口と、
  `windows-dialog.ps1` で OS の画面を、確かめのために立てた exe のプロセスに絞って探し、窓のメッセージ(WM_SETTEXT・BM_CLICK・IDCANCEL・既定のボタン)で操作する。前に出してキーを打つ形は、ほかの窓を使っている間は Windows が前に出すのを止め、キーがほかの窓に入るのでやめた(v320)。窓と OS の画面は `windows-offscreen.ps1` が画面の外へ移し続ける(隠すのは Tauri が窓を出し直すので効かない)。流している間もマウスで PC を使ってよいが、キーボードでは打たない(OS の画面(開く・保存・確認)は、出るたびに焦点(キー入力の先)を約1〜1.5秒取る(画面の外にあっても。1回の確かめで5回。2026-12-13 に 20ms ごとに測った)。その間に打った字はその画面に入るので、流している間はマウスだけ使い、キーボードでは打たない(ユーザー決定 2026-12-13「メインはマウスなので、キーボードを使わない前提でよい」)。焦点を元の窓へ取り返す形は、OS の画面がすぐ取り直すので効かなかった)。古い PowerShell は BOM の無い日本語のスクリプトを読み違えるので pwsh で動かす)。
- **入れたアプリを確かめる**: `node src-tauri/linux-e2e.mjs /usr/bin/Monolio 撮る画面.png`(AppImage の場所でもよい)。Tauri の自動操作で、起動・版の表示・
  文字の入力・表と式・動画の再生・リンクを開く処理を見て、画面を撮る。要るもの: `cargo install tauri-driver`、apt の `webkitgtk-webdriver`
  (Ubuntu 26.04 の名前。古い名前は webkit2gtk-driver)。.deb を入れる・外すのは sudo が要るのでユーザーに頼む。

---

### 4.51 app.js から分けたファイル(v287。#207 の1回目)

- **表の計算は `table-formula.js`、グラフ(コードの読み方・組み立て・絵)は `chart.js`、TeX → MathML は `tex-math.js`**。app.js・
  document-format.js に同じ関数の写しを置かない(appSplitSuite が見る)。画面に結びつくもの(編集中のセルの見せ方・グラフの絵の置き場と
  描き直し・右ペインの GUI・数式のブロックの画面)は app.js。
- **形は「普通のスクリプトが window に載せる」**(`window.TableFormula`・`window.DocumentChart`・`window.TexMath`。document-format.js・
  document-style.js と同じ)。ES modules にしなかった理由: (1) app.js は1つの IIFE の普通のスクリプトで、module にすると読み込みが遅延
  (defer)になり、実行の順と時機が変わる。(2) 一部だけ module にすると、module の中身が普通のスクリプトの後に動くので、`window` で渡す
  橋が要り、結局同じ形になる。(3) file:// で index.html を開いたとき module は読み込めない(CORS)。
  全部を module にするなら、2回目以降に app.js ごと切り替える(そのときは index.html・SW・stage-frontend の一覧も見直す)。
- **表を読む部分は「道具」を作って使う**: `TableFormula.create({ tableRows })` が、式の計算・セルの値・範囲の列挙と表の計算の通しの覚えを
  持つ道具を返す(tableRows は表の行を整える app.js の関数。結合の形・列の数を直すのは表の編集の決まりなので app.js に残した)。
  グラフは `DocumentChart.create({ tableFormula })` で同じ道具を受け取り、読むページのブロックは引数 `blocks` で受け取る(app.js の
  呼び口 buildChart などが、いまのページを既定で渡す)。表を読まないもの(列の名前・参照の書き方・コードの読み方・目盛り・絵
  `renderChartSvg(chart)` など)は窓口にそのまま載せる。app.js は先頭で道具を作り、使う名前を取り出して今までの名前のまま呼ぶ。
- 読み込みの順: index.html の `<head>` で tex-math.js → document-format.js(読んだその場で `window.TexMath` を読む)→ document-style.js、
  `<body>` の最後で table-formula.js → chart.js(`window.TableFormula` を読む)→ app.js。**ファイルを足したら index.html と
  service-worker.js の ASSETS の2つに足す**(デスクトップ版の同梱 `src-tauri/stage-frontend.mjs` は、画面の `<script src>`・`<link rel="stylesheet">` から読み取るので書かない。
  抜けるとその場所だけで起動しない。appSplitSuite の `splitFilesAreShipped`・`loadedFilesAreShipped` が見る)。
- **2回目(v329)は foreign-paste.js**: 外から貼ったもの(Notion・HTML。Markdown の読み込みも HTML を経てここ)をブロックの並びにする
  部分。`ForeignPaste.create({ newId, inlineBlockFields, sanitizeInlineHtml, refTargetExists, blockExists, textColors, backgroundColors })`
  で文書・画面の決まりを受け取る。書式つきの文字を text と html にする `inlineBlockFields` は、打ったブロックと同じ直列化
  (serializeBlockText など。画面の編集の決まり)を使うので app.js に残した。道具は書式ツールバーの色(`textColors`)を受け取るので、
  app.js の中でそれより後(元の場所)で作る。先頭へ動かすと、const の宣言前の参照で起動が止まる。
  分けやすい所の見つけ方: 候補の関数の群を1つの IIFE に入れて TypeScript で読むと、外から要る名前(依存)が数で出る。少ない群から分ける。
- **3回目(v330)は suggest-diff.js**: 提案の文字の差分(`suggestHunks`・`applySuggestHunks`・`applyHunksToInlineHtml`)。
  `SuggestDiff.create({ sanitizeInlineHtml, MARK_SELECTOR })`。これも const を受け取るので、MARK_SELECTOR の宣言の後で作る。
  英字・数・単位の記号は語の途中で割らない(1語まるごとの固まり)ので、差分のテストで「太字の中に入る」などを見るときは仮名の例を使う。
  残りの提案の機能(状態・採用・木・右ペイン)は、文書(doc)と画面の状態(展開・選択)に強く結びつくので、まだ app.js。
  2026-11-02 時点の残りの候補は、どれも数十行と小さいか、画面の状態に結びつく(検索・フィルタ・フォント・Mermaid は依存が多い)。
- **4回目(v331)は document-format.js から2つ**。app.js の残りと違い、document-format.js は画面の状態をほとんど持たない(外側の変数 11 個。app.js は 189 個)ので、
  役割の違う部分を分けやすい。分ける前に、その範囲が外から借りる名前を TypeScript で数え、保存HTMLに埋め込む関数(`embeddedSource`)が入っていないことを確かめた。
  - `code-highlight.js`(コードの言語と色分け。約 380 行)は document-format.js **より前**に読む。document-format.js が読み込んだその場で
    `window.CodeHighlight.create({ escapeHtml })` を呼び、同じ名前(`codeTokens`・`highlightedCodeHtml`・`CODE_LANGUAGES` など)で窓口に載せ直す。
    app.js・テストは今までどおり `fmt.codeTokens` などで使う。借りるのは逃がし方(`escapeHtml`)だけ。関数の宣言なので、create の呼び出しの位置で使える
  - `markdown.js`(Markdown の書き出しと読み込み。約 800 行)は document-format.js の**後**に読む。document-format.js の窓口の関数を26個使う
    (読み込んだその場で分割代入する。足りなかった `isHeadingType`・`headingRefTitle` は窓口に足した)。app.js は `window.DocumentMarkdown` を直に呼ぶ(2か所)。
    窓口から `documentToMarkdown`・`markdownToPages`・`markdownInlineHtml` を外した(後から読むファイルは、先に読むファイルの窓口に載せられない)
  - document-format.js に残る大きなまとまり: 保存形式 2.0 の部品と文書・保存HTMLの書き出し・保存HTMLの中で動く部分(拡大表示・PDF・図のメニュー)・無害化。
    どれも互いをよく使い、保存HTMLに埋め込む関数を含むので、分けるならつながりを数えてから
  次に大きく分けるなら、状態の持ち方(画面の状態を1つの入れ物にまとめる)から考える必要がある。
- **分割の安全網は scriptNamesSuite**: index.html の `<script src>` の全部を TypeScript(開発用の依存。`typescript` 5.9.3)で読み、
  「名前が見つからない」「宣言より前に使っている」だけを数える(0件が緑)。関数を app.js から移したとき、移した関数が app.js の変数・関数を
  見失っても、普通はその処理を動かすまで ReferenceError にならない。これを全テストで捕まえる。
  型の誤りは見ない: 全部を型で確かめると約690件出て、ほぼ画面の部品の型が分からないという形の上の指摘(読んだ範囲に本物の不具合は
  無かった)。消すには数百か所に注釈が要り、並行する PR とぶつかるのでやめた(2026-11-02)。
  **型の検査の種類を選んで見張る(v338)**: 同じスイートの `scriptTypeChecksClean` が、使われていない変数・関数(6133 など。使わない引数は数えない)・
  届かない処理(7027)・case の書き落とし(7029)・window の窓口の名前の書き違い(2339・2551 のうち Window の上のもの)を 0 件に保つ。
  窓口(`window.名前 = …`)を足したら、tests/browser-globals.d.ts の `interface Window` にも1行足す(足さないと、使った所が書き違いとして出る)。
  全部の型は今も見ない(2026-11-12 に数え直した: 約700件のうち約670件が「window の窓口・画面の部品の型が分からない」、残りの23件も推論の外れで、本物の不具合は無かった)
- **5回目(v338)は table-model.js**: 表のセルを作る・整える(`tableRows`・`emptyTable` など)と、データベースの列の種類(`dbCellType`)。
  文書の表の決まりで画面に触らないので、外から借りるのは `fmt` と `forgetTableCalc`(表の形を直したときに、表の計算の通しの覚えを捨てる)の2つだけ。
  `forgetTableCalc` は後で作る表の計算の道具が持つので、`TableModel.create({ forgetTableCalc: (block) => forgetTableCalc(block) })` と、呼ぶときに探す形で渡す。
  画面のセル(td)に書式を映す `paintTableCellStyle` は app.js に残した。読み込みは document-format.js の後・table-formula.js の前。
  分けやすい所の見つけ方は、`// ---- 名前 ----` の区切りごとに範囲を IIFE で包んで TypeScript で読み、外から借りる名前を数える(少ない順に見る)。
  2026-11-12 時点で借りる名前が少ない区切りは、ほかに「コードの言語と色分けの画面の側」「いま読んでいる所の見出し」(どちらも画面に結びつく)くらい
  TypeScript の型の一覧(lib.dom)にまだ無いブラウザの関数(`showSaveFilePicker` など)を使うときは `editor-pwa/tests/browser-globals.d.ts`
  に宣言を足す。新しいファイルは index.html に足せば自動で読む。

---

### 4.53 ライセンス・第三者の表記(v290。Issue #234)

- 本体は **GPL-3.0-or-later**(公開名は woodenCaliper。本名・メールは書かない)。**保存 HTML に写す部分(ランタイムのスクリプトとスタイル)は MIT-0 でも出す**(2026-12-13 ユーザー決定。
  生成物は Excel のファイルのように自由に配れるべきで、GPL のままだと文書を配る人がコピーレフトの条件を気にする。作者が全部のコードの権利者なのでできる。
  外からの寄稿のコードを保存 HTML に写す部分へ取り込むときは、寄稿者にも MIT-0 を認めてもらう)。表記は `portableLicenseNote`。公開は「新しい公開用リポジトリに今の中身を1コミットで入れる」方式(履歴・イシュー・PR は持っていかない)なので、
  今のファイルの中身がそのまま公開物になる。判断が要るものは `THIRD_PARTY_NOTICES.md` の最後の節(emoji-data.js の出典・アイコンの出どころ・URL。elkjs は v291 で取り除いて解決)。
- **新しい第三者のコード・画像・アイコン・ライブラリ・依存を足したら**: ①元のライセンスを確かめる(GPL v3 と両立するか)②`THIRD_PARTY_NOTICES.md` と `editor-pwa/legal/THIRD_PARTY_NOTICES.txt`
  (デスクトップ版の Rust なら `src-tauri/legal/DESKTOP_THIRD_PARTY_NOTICES.txt`)に、版・ライセンス・著作権表示・全文を足す ③第三者のコードに SPDX の GPL の表記を付けない(元の条件のまま)。
  **新しい本体のソースファイル**には、先頭に `SPDX-License-Identifier: GPL-3.0-or-later` と `Copyright (C) woodenCaliper` を付ける(licenseSuite の `licenseSpdxOnOwnSources` が赤になる)。
- ライセンスの文書は配る場所の全部に入れる: SW の ASSETS・`src-tauri/stage-frontend.mjs`(ブラウザ版の `editor-pwa/legal/` と、デスクトップ版にだけ入る `src-tauri/legal/`)。
  アプリの窓(File → ライセンス情報…)は `legal/` の文を fetch で読む(`showLicenseDoc`)。LICENSE(ルート)と `editor-pwa/legal/LICENSE.txt` は同じ中身で、片方を変えたらもう片方も(テストが一致を見る)。
  `.gitattributes` で `LICENSE`・`legal/` は `-text`(改行を変えない)。
- **一覧の作り方(再現手順。版を上げる・依存を足すとき)**:
  - Mermaid: `npm pack` ではなく、空のフォルダで `npm install mermaid@<版> --ignore-scripts`。`node_modules/mermaid/dist/mermaid.js`(展開版)には、まとめた部品ごとに
    `// ../../node_modules/.pnpm/<名前>@<版>/…` の印があるので、その名前・版を拾う(`grep -o '^  // \.\./.*'`)。パーサ(`@mermaid-js/parser` の dist)に内包された langium・vscode-* と、roughjs が内包する
    points-on-curve・path-data-parser・points-on-path・hachure-fill は印が無いので別に足す。拾った名前・版を `package.json` の dependencies に並べて(同名の別版は `npm:名前@版` の別名で)入れ、
    各パッケージの LICENSE・COPYING・NOTICE と、`package.json` の `license` を集める。ファイルが無い部品(fastdom など)は README・上流の LICENSE で補い、補ったことを書く。同梱の `mermaid.min.js` が npm の
    `dist/mermaid.min.js` と SHA-256 で一致することも確かめる。
  - Rust: `cargo metadata --format-version 1 --locked --filter-platform <ターゲット>` を Windows(`x86_64-pc-windows-msvc`)と Linux(`x86_64-unknown-linux-gnu`)で。`resolve` の依存のうち
    `dep_kinds` に `kind: null`(通常の依存)があるものを根からたどった集合が実行時の依存(`kind: "build"` は実行ファイルに入らない)。各クレートのフォルダ(`~/.cargo/registry/src/`)の
    LICENSE 類を集め、同じ文はまとめる(約150種類)。クレートにファイルが無いものは上流のリポジトリの LICENSE で補う。
  - 全文の長さが大きい(Rust 側 約 520KB)のは、同じ文でも著作権者が違うものを分けているため。
- **GPL との関係の整理**(2026-10-27): Apache-2.0 は GPL v3 と両立(GPL v2 とは両立しない)。MPL-2.0 は第3.3条で GPL との組み合わせを認める。EPL-2.0 は、第二ライセンスの指定が無いと両立しない(elkjs が該当。v291 で同梱の Mermaid から取り除いた。下)。
  「A OR B」の部品は、GPL と矛盾しない側を使うと書いている(DOMPurify は Apache-2.0 を選ぶ)。
- **実行ファイルを配るとき(GPL の義務)**: その版のタグを切り、Releases の Source code(zip・tar.gz)が、そのまま対応するソース(ビルドに必要な `package-lock.json`・`Cargo.lock`・`stage-frontend.mjs`
  を含む)になるようにする。リリースの文章に「ソースはこのリリースの Source code。GPL-3.0-or-later」と書く。タグ・リリースは消さない。AppImage は GTK・WebKitGTK・GStreamer(LGPL 等)を同梱するので、
  そのソースの入手先の案内(`DESKTOP_THIRD_PARTY_NOTICES.txt` の冒頭にある)を残す。exe のビルドはユーザーが頼んだときだけ(CLAUDE.md)。この PR では exe を作っていない。
- **同梱の Mermaid は elkjs を取り除いて作り直したもの**(v291。2026-10-27 ユーザー決定「elk の並べ方は使えなくてよい」)。npm の `mermaid` の配布物(12.x)は
  elkjs 0.9.3(EPL-2.0)を依存に持ち、`dist/mermaid.min.js` に常に入っている(Mermaid 11 の頃のような別パッケージではない)。
  - 作り方: `editor-pwa/vendor/mermaid/build/build-mermaid.mjs`(`npm run mermaid:build`。`--check` は書かずに同梱のものと比べるだけ)。OS の一時フォルダに
    `npm pack mermaid@12.2.0`(integrity を確かめる)と `esbuild@0.28.2` を取り、`dist/mermaid.js`(縮めていない IIFE)の elkjs の部品を空の部品(呼ばれたら投げる)に差し替え、
    `src/rendering-util/render.ts` の並べ方の登録から `...elkLayoutLoaders()` を外して、esbuild で縮める。取ってきたものはリポジトリに入れない。結果は決まった中身になる
    (同じ版・同じ esbuild なら同じバイト列)。Mermaid のソースから全部をビルドし直さないのは、pnpm の monorepo 全体を入れる必要があり重いため
    (配布物の `dist/mermaid.js` は部品ごとに取り込み元の印が付いた束で、外す範囲を印で決められる)。
  - `layout: elk`・`elk.*`・`flowchart-elk` の図: ELK の並べ方が登録されていないので、Mermaid の `getRegisteredLayoutAlgorithm` が警告を出して dagre に戻す
    (Mermaid が tiny 版で elk を外すときと同じ仕組み)。エラーにはならない(mermaidSuite `mermaidElkLayout…`)。
  - 上流の形が変わって置き換える場所が1か所に決まらないと、スクリプトは黙って作らずに止まる。版を上げたら licenseSuite(`licenseBundledMermaidHasNoElkjs`)と
    mermaidSuite の全項目、機能見本の全種類を確かめる。第三者の表記の部品の一覧から elkjs を外したままにする。
- 保存HTMLの注釈(`portableLicenseNote`)は、アプリが読まない(JSON だけ読む)。URL を変えるときは、README・`index.html` の窓・この注釈の3か所。

---

### 4.54 番号の役割(v293。2026-10-27 ユーザー合意。OSS 公開の準備)

番号は3つ混ざっていたので、役割を分けた。決まりは CLAUDE.md の 3・4。

| 番号 | 正の置き場所 | 例 | 役割・上げ方 |
|---|---|---|---|
| **アプリの版**(セマンティック バージョニング) | `document-format.js` の `APP_VERSION` | 1.0.0 | 公開用の版。exe・インストーラー(`Monolio_1.0.0_x64-setup.exe`)・Releases・タグ・画面の「v1.0.0」。**公開のリリースのときだけ上げる**。機能を足したら真ん中、直しだけなら右、互換が崩れる大きな変更は左 |
| **通し番号**(build) | `service-worker.js` の `CACHE`(`doc-editor-pwa-vNNN`) | 293 | 内部用。SW の仕組み上、変更のたびに上げる(接頭辞は変えない。§4.26)。画面には「build 293」と小さく出る。CHANGELOG の節(`## v293`)もこの番号 |
| **保存形式の版** | `document-format.js` の `VERSION` | 1.0 | 保存HTMLの `formatVersion`。開くときに読む(新しい版のファイルを開くと注意を出す。`compareFormatVersions`)。足すだけなら 1.1…、古い版で読めなくなるなら 2.0。**1.0 が「ここから先は互換を守る」起点** |

- **アプリの版の同期**: `package.json`・`package-lock.json`(2か所)・`src-tauri/Cargo.toml`・`src-tauri/Cargo.lock`(`monolio`)・`src-tauri/tauri.conf.json` は `APP_VERSION` と同じ値にする。
  versionSuite(`appVersionMatchesPackages`)が一致を見張る。上げるときは、これらと CHANGELOG・README のインストーラー名(`Monolio_1.0.0_amd64.deb`)をまとめて直す。
- **画面**: 右下に「v1.0.0 · build 293」(`#version-badge`。`showAppVersion`)。通し番号は稼働中のキャッシュ名(デスクトップ版は `service-worker.js` の文字列)から読む。
  これを読むもの: mathSuite(`versionBadgeMatchesServiceWorker`)・desktopAttachmentSuite・`src-tauri/linux-e2e.mjs`(`^v\d+\.\d+\.\d+ · build \d+$`)。
- **保存HTMLに両方を書く**: manifest の `formatVersion: "1.0"`(開くときに使う)と `generator: "Monolio 1.0.0"`(参考。読み込みでは使わず、文書にも入れない)、
  `<meta name="generator" content="Monolio 1.0.0">`、先頭の注釈(`SingleHtmlTechnicalDocument 1.0, saved by Monolio 1.0.0`)。リリースのたびに保存HTMLのバイト列が変わる。
  docs/format にも書いてある。
- **公開前の旧版(0.8.x)**: 今の読み込みは版で分岐せず、持っている項目を読む(`compareFormatVersions` は新しい版の警告にだけ使う。0.8.0 だけ題名の拾い方が違う)ので、0.8.x のファイルはそのまま開ける。
  公開後に形式を変えるときは、旧版の読み込みを残す(CLAUDE.md 4)。

## §4.77 保存HTMLの「Monolio で開く」と、デスクトップ版が外から文書を受けること(v340。Issue #329)

- 流れ: 保存HTML(file: で開いたときだけ)のボタン → `monolio://open?file=<file: の場所>` → OS がデスクトップ版を起動(起動中なら single-instance が今の窓へ渡す) →
  Rust の `requested_path_from_args` が確かめて持つ → 画面が `take_requested_document` で受け取って開く(起動の終わりと、`monolio-open-request` の知らせのとき)
- **受け口は Rust 側で絞る**: monolio:// はどの Web ページからも踏ませられるので、引数1つで実在する .html / .htm だけを受ける。画面(JS)は場所を渡さず「受け取る/捨てる」だけを言う
  (任意の場所を読ませる口にしない)。受けたファイルは「開く」で選んだのと同じく、次の Ctrl+S の保存先(AllowedPaths)になる
- **登録は起動のたびに今の exe へ向け直す**(`register_all`。Windows は HKCUSoftwareClassesmonolio、Linux は .desktop)。インストーラーも登録する。
  そのため、**確かめ用に作った exe を一度でも起動すると、monolio:// がその exe を指す**。確かめが済んだら、いつもの exe を一度起動して向け直す(入っていなければ登録を消す)
- **single-instance は identifier で見分ける**: 確かめ用の exe を立てたとき、利用者の Monolio が起動していると、そちらへ渡って確かめ用の窓が立たない。先に Monolio が動いていないかを見る
- 「入っていない」の案内は決めつけない: Chrome は「開きますか」と聞いている間も画面から離れない(blur も visibilitychange も起きない)ので、入っているのに答えている途中と見分けられない。
  しばらく離れなければ「開かないときは、入っているか確かめて」と出し、アプリが開いて画面から離れたら消す
- 部品の版: `tauri-plugin-deep-link`・`tauri-plugin-single-instance` は ~2.4(今の tauri 2.11 のまま入る版)。2.5 以降は tauri 2.12 を要るので、上げるときは tauri ごと上げる。
  tauri.conf.json に `plugins` を書くと `generate_context!` が serde_json を要るので、依存に足してある
- 未確認: Linux(.deb・AppImage)での monolio:// の登録と受け取り、macOS(配らない)

### 4.82 デスクトップ版の窓を閉じるときの確認は Rust 側が出す(v346)
- Tauri の窓を × で閉じても、ページの `beforeunload` の確認は出ない(v343 までは、未保存でも確認なしで閉じていた)。確認は Rust の
  `confirm_close`(`on_window_event` の CloseRequested)が出す。未保存かどうかは、エディタが状態の変わるたびに `set_unsaved` で知らせる
  (`syncFileState` の中の `syncDesktopUnsaved`)。**`dirty` を変える新しい道を足すときは、`syncFileState`(か `fileStateCleared`)を通す**。通さないと、
  Rust 側の「未保存」がずれて、確認が出ない・出すぎる
- 確認をページ(JS)ではなく Rust で出すのは、ページが固まっていても窓を閉じられるようにするため。× のときは `monolio-close-request` をページへ送り、
  ページは待っている控えをすぐ書く(`flushDraft`)
- exe での確かめ: 何か打って × → 確認が出る・「キャンセル」で残る・「OK」で閉じる。保存した直後の × は確認なしで閉じる

---

### 4.83 使う人と開発する人でフォルダを分けた(v347)

- 2026-11-29 ユーザー指示「このリポジトリを使う人・見る人には、開発者の目線で使いたい人と、ただ使うだけの人がいる。それぞれに向けてフォルダの構成を作りたい」。HarnessRoutingDesigner と同じ決まり(CLAUDE.md「フォルダ」)。
- **いちばん上 = 使う人**: README・LICENSE・THIRD_PARTY_NOTICES と `docs/`(入口 `docs/index.md`・操作ガイド `docs/usage.md`・機能見本 `docs/sample/`・保存ファイルの注釈が指す形式の案内 `docs/format/`)。GitHub Pages は `main` のいちばん上の `/docs` を配る(Pages が選べるのはいちばん上か `/docs` だけ)ので、使う人の文書はここに残した。**Pages で配るもの(保存ファイル・README からリンクするページ)を `dev/docs/` へ移さない**(v347 で形式の案内を移してしまい、保存したファイルすべての注釈のリンクが 404 になっていた。aiGuideSuite の `pagesLinksPointIntoDocs` が見張る)。
  **`dev/` = 開発する人**: ソース・テスト・道具・`node_modules`・`package.json`・開発の文書と `dev/docs/`。`dev/` の中の互いの位置は前のいちばん上と同じにしたので、`dev/` の中の道筋・コマンドは前のまま通る。
- **罠**:
  - npm・node のコマンドは `dev/` で流す。セッションはいちばん上で始まるので、`cd dev` を忘れると「package.json が無い」で止まる。
  - 確認用のサーバー(`editor-pwa/server.mjs`)は、配る場所を今いるフォルダではなく自分のファイルの場所から決める。プレビュー(`.claude/launch.json`)はいちばん上で動くため。
  - `git show <ref>:<道筋>` は、どこで流してもいちばん上から見る(`origin/main:dev/editor-pwa/service-worker.js`)。今いるフォルダから見るなら `:./<道筋>`。
  - 公開のスクリプト(`scripts/publish.mjs`)は、npm・exe は `dev/`(ROOT)で、git と公開する木はいちばん上(REPO)で扱う。作り場所(`_build-release`・`_publish`)はリポジトリの外(いちばん上の隣)のまま。版を出さずに公開ページだけを直すときは `pages <docs/…>`(挙げたファイルだけを写す。スキル monolio-publish)。
    公開用リポジトリも同じ形(いちばん上 = 使う人、`dev/` = 開発する人)になる。入れないのは `dev/node_modules/` と `.claude/`。
  - テストからいちばん上のもの(機能見本・操作ガイド・LICENSE・README)を読むときは `../` を付ける(テストは `dev/` に移ってから流れる。`tests/lib.mjs` の chdir)。
  - WSL の Ubuntu の複製(`~/Monolio`。§4.44)でも、npm・node のコマンドは `~/Monolio/dev` で流す。

### 4.84 デスクトップ版の窓へのドロップは Tauri の知らせで受ける(v356。Issue #347)
- Tauri は窓へのファイルのドロップを自分で受ける(設定 `dragDropEnabled` の既定)。Windows の WebView2 には、ファイルつきの HTML の drop が来ない(Tauri の説明書。HTML の drop を使うには切るように書いてある)。
  切らないのは、切るとファイルの場所が分からず、落として開いた文書へ上書き保存できなくなるため
- 画面は `tauri://drag-over`・`tauri://drag-drop`(場所と位置。位置は物理ピクセル)を聞き、中身は Rust の `read_dropped_file` で読み戻す。Rust はその回に落とされたファイル(`DroppedFiles`。OS の知らせだけが入れる)しか読まない。
  上書き保存の先(`AllowedPaths`)に入れるのは、文書と分かって開くときだけ(`open_dropped_document`)
- デスクトップ版では HTML の drop を受けない(`onExternalFileDrop`)。来る環境があっても、二重に入らないように
- 運んでいるファイルの場所は `tauri://drag-enter` にだけ付く(drag-over は位置だけ)。落とす場所の決まり(枠は開く・文書の中は添付)は `fileDropPlan` の1か所で、ブラウザ版と共用
- 本物の OS のドラッグは、画面がロックされていると送れない(2026-12-03。送った入力が窓に届かない)

### 4.85 タブは外枠(tabs.html)が文書ごとに iframe で開く(v357。Issue #356)
- エディタ(app.js)は「開いている文書は1つ」の作り。タブごとに別の画面を持たせるため、外枠(`tabs.html`・`tabs.js`)が `index.html` を iframe で開く。
  デスクトップ版で窓の中に画面(WebView)を並べる作りは Tauri の unstable の機能が要り、ブラウザ版と別の作りになるので採らなかった(ユーザー指示「アプリ版と PWA 版で大きな差分を作りたくない」)
- エディタと外枠は同じ出どころなので、関数を直に呼び合う(`window.parent.monolioTabs`・iframe の `window.monolioTab`)。外枠の中かどうかは `tabHost`(app.js)。`index.html` を直に開いたときは null で、今までどおり動く
- 窓どうし(タブの移動・切り離し・同じファイルの見つけ)は BroadcastChannel。デスクトップ版の窓どうしも同じ出どころなので届く(Windows で確かめた)。窓の位置は `window.screenX/screenY` と、外と内の大きさの差で見積もる。
  WebView2 では外と内の大きさがほぼ同じで、`screenX/screenY` は画面(WebView)の左上を返す。重なった窓の上下は分からないので、いちばん最近に使った窓に落とす
- タブを窓の外へ出したかは、押し下げたまま窓の外へ出た点(pointer capture のまま届く)で見る。窓の中の文書の上で放したときは何もしない(ブラウザと違い、窓の中では切り離さない)
- Tauri の知らせ(`tauri://drag-*`・`monolio-open-request`・`monolio-close-request`)は外枠が `getCurrentWebviewWindow().listen` で受ける。全体の `event.listen` はほかの窓あての知らせも受ける。
  Tauri は知らせを iframe へは届けない(窓の画面の上の階層で `eval` する)ので、外枠が今のタブへ回す
- iframe の中のエディタは外枠の `__TAURI__` を使う。Windows の WebView2 は iframe にも Tauri の部品を入れるが、Linux の WebKitGTK は入れない(Tauri は上の階層だけと指定している)。道を1つにするため、どちらも外枠のものを使う
- 保存していない変更の印(`UnsavedChanges`)と閉じるときの確かめは窓ごと(窓の名前で持つ)。外枠が窓のタブをまとめて `set_unsaved` する(エディタは送らない)。窓を作るコマンドは同期で書くと Windows で止まるので async
- 新しい窓へ、どのタブを受け取るかは、デスクトップ版は窓の初めのスクリプト(`window.__MONOLIO_TRANSFER__`)、ブラウザ版は URL(`?transfer=`)で渡す
- exe で Playwright(CDP)に iframe の中の表のセルを押させると、窓の下の端(画面の外)のときに隣のセルが押されることがあった(押す位置の要素は正しいセル。表示の倍率 125%)。exe の確かめのスクリプトは、画面の上の方を押す

---

### 4.90 WebKitGTK で文字が太く見える(透明な層)・クラウドで Linux のデスクトップ版を確かめる(v371。Issue #384)

- **WebKitGTK(Linux のデスクトップ版。2.46 から Skia で描く)は、透明な層に描いた文字をサブピクセルで描けず、濃い灰色の描き方にする**。太字のように見え、見出しは二重の太字に見える。
  文字のなめらかさがサブピクセル(Ubuntu の既定。GTK の `gtk-xft-rgba=rgb`)のときだけ差が出る。Chromium・WebView2・灰色の設定では起きないので、ふだんのテストや Windows では気づかない。
  不透明な背景の上の文字は透明な層でも普通に描ける(焦点のあるブロックは白い背景が付くので普通だった)。
- **透明な層ができる道は3つ。それぞれの決まりを守る**(textPaintLayerSuite が、隠れている要素も含めて計算済みのスタイルで見る):
  1. sticky・fixed の部品より後(上)に描く要素は、重なりうるとして透明な層へ上げられる → **sticky・fixed の部品は z-index を正にする**(本文より上に描く。z-index:0 では描く順が変わらない)
  2. 中があふれてスクロールする箱は、中身を別の層に分け、箱の背景はその層に入らない(`background-attachment: local` も効かない) → **スクロールする箱の中の文字の下に、箱の内側の不透明な背景を置く**。
     スクロールする箱は(透明なら親の背景を)、直下の子は箱の背景を引き継ぐ規則に入れる(保存HTMLにもある箱は document-style.js の `fillScrolled` を定義の隣で使う。保存HTMLは使う機能の CSS だけを入れるので、共通の部分(SHARED_CSS.base)にまとめて置かない。エディタだけの箱は style.css の先頭の規則に足す)。
     箱の直下の子の背景は transparent・none にせず inherit にする(明示の透明が勝つ)。文字を箱の直下に置かない(内側の要素で包む)。あふれようがない箱にスクロールの指定を書かない
  3. 位置の指定がある箱がはみ出しを切り抜くと、中の位置の指定がある本文(箇条書き)が透明な層へ回される → **本文を包む箱で、位置の指定と切り抜き(overflow: hidden・clip)を重ねない**
- **確かめ方**: クラウド(Claude Code の web 版)でも作れる(2026-12-11・12 は apt が通った。通らなければ HANDOVER §4.44 の WSL2 で)。入れたもの: `libwebkit2gtk-4.1-dev` `libxdo-dev` `libssl-dev`
  `libayatana-appindicator3-dev` `librsvg2-dev` `xvfb` `imagemagick` `webkit2gtk-driver` `fonts-noto-cjk` `fonts-ubuntu`、`cargo install tauri-driver`。
  Tauri の CLI は Windows 用しかコミットしていないので、`npm run tauri:stage` のあと `src-tauri` で `cargo build --release --features tauri/custom-protocol` を直接流す
  (`CARGO_TARGET_DIR` を作業用の置き場に。初回 3 分ほど)。`Xvfb :99` の上で `tauri-driver` から立て(`tauri:options` の `args` に文書の道筋)、WebDriver の画面の撮り方で撮る。
  文書は外枠の iframe の中なので、`#tab-frames iframe:not([hidden])` へ入ってから操作する(linux-e2e.mjs と同じ)。保存HTMLは WebDriver で `file://…` へ移って開ける。
  `~/.config/gtk-3.0/settings.ini` に `gtk-xft-antialias=1`・`gtk-xft-rgba=rgb`・`gtk-xft-hintstyle=hintslight` を書いてから立てる。
  太さの判定は、文字の行の箱で、字の縁(半端な濃さの画素)の色の付き方を測る(R・G・B の差の平均。普通の描き方は 80〜110、透明な層の描き方は 10〜15)。インクの量や「色 ÷ インク」は字の大きさで変わるので使わない。
  箱の端で切れた字は誤って低く出る
- **クラウドの書体は Ubuntu と違う**: 既定で Inter が system-ui・sans-serif に、日本語は WenQuanYi に当たる(`/etc/fonts/conf.d/56-prefer-inter.conf`)。Ubuntu に寄せるには、
  Inter・WenQuanYi・IPA の書体のファイルを書体の置き場の外へ移して `fc-cache -f`(DejaVu Sans・Noto Sans CJK になる)。終わったら戻す(全テストは元の書体で流す)。この状態で機能見本を作り直すと Mermaid の図などが変わるので、見本は作り直さない
- **起動して文書が出ないとき**: 同梱(`src-tauri/stage-frontend.mjs` の `stagedAssets()`。画面が読むファイルは画面から読み取り、それ以外は `OTHER_ASSETS` に並べる)の漏れを疑う。WebDriver の execute で `<script src="x.js?again=…">` を足し、error を拾うと、どのファイルが無い(HTML が返る)かが分かる
  (CSP で eval は使えない)。appSplitSuite の loadedFilesAreShipped が、index.html・tabs.html の読むファイルと SW・stage の一覧を照らし合わせる

### 4.91 最近使ったファイルの一覧は Rust の側が持つ(v429。Issue #380)

- 一覧は `src-tauri/src/main.rs` の `RecentDocuments` が持ち、アプリの設定のフォルダの `recent-documents.json` に書く(10 件。新しい順)。画面は `recent_documents` で一覧を読み、`open_recent_document` に場所を渡して開く
- **一覧にある場所しか開かない**: 画面のスクリプトが好きな場所を渡して読めると、`AllowedPaths`(このセッションで開いたか保存したファイルだけ上書きできる)と同じ穴になる。一覧に入るのは、ダイアログ・ドロップ・リンク・コマンドラインで開いたか保存した文書だけ(`remember_document` の1か所で、上書きの許しと一覧の両方に入れる)
- 見つからなくなったファイルは、開こうとしたときに一覧から外す(メニューには「(見つかりません)」と出す)
- 確かめ用の exe も、いつもの exe と同じ設定のフォルダを使う(identifier が同じ)。確かめで開いたファイルが一覧に残るので、済んだら「一覧を消す」か `recent-documents.json` を消す(スキル monolio-exe-check)
- ブラウザ版では出さない(製品はデスクトップ版だけ。CLAUDE.md)
