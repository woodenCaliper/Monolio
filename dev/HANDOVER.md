# 引き継ぎ資料（Monolio）

このファイルは、会話のコンテキストが尽きたあとに作業を続けるための資料です。
「何があるか」はコードと [FEATURE_TEST_CHECKLIST.md](./FEATURE_TEST_CHECKLIST.md) を読めば分かるので、
ここには **コードから読み取れないこと**（作業のやり方、過去に踏んだ罠、判断の理由、未決事項）を書きます。
版ごとの変更の記録（何を・なぜ変えたか）は [CHANGELOG.md](./CHANGELOG.md) にある（新しい順）。ここには版ごとの変更を書かない。

**読み方(2026-11-02 に整理)**: このファイルは「今も効くこと」だけにして、まず全部を読める長さにした。
- §4(アーキテクチャの前提)は、分野ごとのファイル `docs/handover/*.md` に分けた。**触る分野のファイルだけ読む**。節の番号(§4.57 など)は前のまま。
  コードのコメントや文書の「HANDOVER §4.NN」は、下の §4 の索引でファイルを引く
- 整理の前の §1〜§3・§6〜§9 の文(テックリード・PdM の体制、松竹梅のテスト、バッチ・サイクル、古い報告の様式など、今は使っていない進め方を含む)は、
  そのまま [docs/handover/history.md](./docs/handover/history.md) に残した。「HANDOVER §8」「§9.1」などの古い参照はそちらにある
- 作業の決まり(テストの流し方・番号・Git・返答)の正は [CLAUDE.md](../CLAUDE.md)。ここでは繰り返さない
- **書き足すとき**: §4 の新しい節は、分野のファイルの末尾に次の番号(§4.85 から)で足し、下の索引に1行足す。経緯だけになった文は history.md へ移す

---

## 1. これは何のプロジェクトか

**Monolio**（読み: モノリオ。由来は NAME_ORIGIN.md。旧称 Pagelith（v171〜v221）、その前は Doc Editor）。1つの HTML ファイルで完結する技術文書エディタ。
ブロック単位の編集（Notion 風）、ローカル完結の PWA。保存形式は自己完結した1枚の HTML（`SingleHtmlTechnicalDocument`。形式の版は `document-format.js` の `VERSION`）で、
添付ファイルもその中に埋め込む。デスクトップ版は Tauri v2 で同じフロントエンドを包んだもの。

### ファイル構成（実装の中心。行数は 2026-11 の目安）

このファイル(`dev/HANDOVER.md`)と `dev/docs/` の中の道筋は、`dev/` から見たもの。npm・node のコマンドも `dev/` で流す(いちばん上は使う人の置き場。§4.83)。


| ファイル | 行数 | 役割 |
| --- | --- | --- |
| `editor-pwa/app.js` | 約2.5万 | エディタ本体（1つの IIFE）。分けたファイルは §4.51 |
| `editor-pwa/document-format.js` | 約6700 | 保存形式・無害化・保存HTMLの読む動き（`portableRuntime`）。エディタと保存HTMLで共用 |
| `editor-pwa/document-style.js` | 約600 | 本文の見た目の正（§4.50） |
| `editor-pwa/tex-math.js`・`code-highlight.js`・`table-formula.js`・`chart.js`・`foreign-paste.js`・`suggest-diff.js`・`markdown.js` | | app.js / document-format.js から分けたファイル（§4.51。どれが何の機能かは docs/architecture の構成図） |
| `editor-pwa/style.css` | 約2300 | エディタの見た目 |
| `editor-pwa/service-worker.js` | | オフライン用。**アプリのファイルを変えたら `CACHE` を上げる**（§4.54） |
| `editor-pwa/test.mjs`・`test-parallel.mjs`・`tests/` | | テスト（§5） |
| `src-tauri/` | | デスクトップ版。`stage-frontend.mjs` が配布ファイルを選ぶ |
| `docs/` | | 設計の文書（`format-2.0-design.md`・`render-unify-design.md`）・引き継ぎの §4（`handover/`）・機能ごとの確かめ（`checklist/`）・保存形式（`format/`）・**JS の構成図（`architecture/monolio-architecture.html`。どのファイルが何の機能で、どれを使うか。`node scripts/build-architecture.mjs` で作り直す）** |

### コマンド

```bash
cd dev              # npm・node のコマンドは dev/ で流す(§4.83)
npm run pwa:serve   # http://127.0.0.1:4173/ で起動(ユーザー用・確認用は Claude アプリのプレビューで立てる。CLAUDE.md)
npm run pwa:test    # 全テスト(組に分けて同時に)。結果は editor-pwa/out/test-report.json
npm run pwa:test:serial # 全テストを1つずつ順に(並列で様子がおかしいときの確かめ用)
npm run tauri:build # exe とインストーラ(時間がかかる。ユーザーが頼んだときだけ)
```

---

## 2. 現在の状態

- 最新の版は CHANGELOG.md の先頭。番号は3つ（アプリの版・通し番号・保存形式の版。§4.54）。
  デスクトップ版（exe）では SW を使わない（v195。WebView2 からは更新できず、古い SW が残ったため）
  - 画面右下の「v1.0.0 · build NNN」の build は SW の `CACHE` の文字列を読むだけなので、通し番号を上げれば表示も揃う
  - 教訓: **どんな小さな差分でも、配信済みの番号のままファイルを書き換えない**（v103 配信後に同じ版のまま入れてしまい、v104 で上げ直した）
- 太字は「インラインの太さだけ」で判定する（computed を見ると見出しを誤認する）。見出しで当てるときは、コマンドの間だけ編集領域の
  font-weight を 400 に固定して execCommand の逆転を防いでいる（`runInlineCommand`）
- 表示の開閉を `:focus-within` で駆動しない。クリックの最中にフォーカスが一瞬 #blocks へ移ってレイアウトが変わり、キャレットの位置がずれた。
  開閉は app.js のクラス付け（`.source-open` など）で駆動する（表示の切り替えはアプリの状態で決める）
- 互換のための読み替えは、読み込み（app.js）と保存（document-format.js）の両方に要る。片側だけ直すと非対称の欠落が残る
- 表のセルの中のリッチ書式（太字や色）は未対応。セルを編集している間は書式の道具を disabled にしてある
- **exe のビルド**（ユーザーが頼んだときだけ。CLAUDE.md）:
  - 実行中のアプリがバイナリをつかむので、先に `Stop-Process -Name Monolio`
  - **E0463 や「アプリケーション制御ポリシーによってブロック (os error 4551)」で落ちるときは、Windows の Smart App Control が原因**
    （`HKLM\SYSTEM\CurrentControlSet\Control\CI\Policy` の `VerifiedAndReputablePolicyState` が 1 なら強制オン）。cargo のビルドスクリプトの実行が止められ、
    汚れたキャッシュが残ると E0463 に化ける。ユーザーが SAC をオフにしたあと `cargo clean` → 再ビルドで直った

---

## 3. 作業のやり方（失敗から固まったもの）

ユーザーは品質に厳しく、「直った」と言ったのに直っていないことを何度も指摘している。決まりの本体は CLAUDE.md の「必ず守ること」。ここはその補足。

### 3.1 進め方の補足

- **コンテキストの記憶ではなく、その場でファイルを読む**。別のセッションが並行して変えていることがある
- **再現は使い捨てのスクリプトで実測する**（Playwright の `probe-*.mjs` など）。置くのは scratchpad。終わったら消す
- **赤確認はメインのチェックアウトで行わない**。作業用フォルダ（worktree）で壊して確かめ、メインには最終形だけを置く
  （2026-09-06。赤確認の途中を別の人が実測して食い違った）
- **表のセルから来るイベントをブロック層で扱う呼び出しを足すときは、既存のハンドラ（input / beforeinput / compositionend）の table ガードを確かめる**。
  ガードの意味は「ブロック層は表のセルの入力に関わらない」。v120 で compositionend に処理を足したとき、隣の2つのハンドラのガードを見ずに書き、
  表のセルの IME 確定で**表が丸ごと見出しに化けて消えた**（New-27）。ガードは呼び出し元ごとではなく、**根（`syncEditableBlock`）でも守る**
- 速いモード・通常モード（CLAUDE.md）の境目の実例: 保存HTMLの **CSS の文字列**をいじるのは速いモードでよい。**出力 HTML の構造**（要素を足すなど）は通常モード
  （v126 で ToDo に `<span class="todo-mark">` を足したのがこれ）。速いモードのつもりで始めても、通常モードの領域に触る必要が出たら、そこで切り替える
- `editor-pwa/out/test-report.json` は毎回上書きされる。報告では「どのランの値か」（全テストか絞ったランか・`okJudgedCount`）を書く

### 3.2 不具合とテストの対応表

`FEATURE_TEST_CHECKLIST.md` の冒頭に **「指摘された不具合とテストの対応」** という表がある。
報告された症状 → それを守るテスト名、の対応。**新しい指摘を直したら1行足す。**

表に書いたテスト名が実在してパスしているかは、機械的に突き合わせられる:

```bash
node -e "
const fs=require('fs');
const md=fs.readFileSync('FEATURE_TEST_CHECKLIST.md','utf8');
const report=JSON.parse(fs.readFileSync('editor-pwa/out/test-report.json','utf8'));
const start=md.indexOf('| 報告された症状');
const rows=md.slice(start, md.indexOf('\n## ', start)).split('\n').filter(l=>l.startsWith('| ') && !l.startsWith('| ---') && !l.startsWith('| 報告'));
let bad=0;
rows.forEach(row=>{
  const [,symptom,tests]=row.split('|').map(x=>x.trim());
  const names=[...tests.matchAll(/\`([^\`]+)\`/g)].map(m=>m[1]);
  const problems=names.filter(nm=>report[nm]!==true);
  if(problems.length){bad++;console.log('NG:',symptom,problems);}
});
console.log('対応表', rows.length, '行 | 問題行:', bad);
"
```

### 3.3 ファイル編集のコツ（実務上の罠）

- `app.js` / `tests/core.mjs` は巨大なので、**Node スクリプトで文字列置換**して編集することが多い。スクリプトは scratchpad に置く。
- 作業用のファイルは CRLF（`core.autocrlf=true`）。**複数行のパターンは改行を許す正規表現にする**（`\r?\n`）。読んで照合するスクリプトは先に `\r\n` を `\n` にそろえる:

  ```js
  function step(from, to) {
    const pattern = new RegExp(
      from.split("\n").map((line) => line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\r?\\n")
    );
    if (!pattern.test(s)) throw new Error("missing");
    s = s.replace(pattern, () => to);
  }
  ```
- **Bash のヒアドキュメントに正規表現を書くとバックスラッシュが壊れる**。パッチのスクリプトは Write ツールでファイルとして書く。何度もこれで失敗している。
- コメントは日本語で、**「なぜそう書いたか」**を書く（既存のコードの流儀）。
- **コメントの版の番号と「以前は〜」の説明は消さない**。「(v206)」のような番号は CHANGELOG の節を引く手がかり（理由・ユーザー指示はそこにある）、
  「以前は〜で不具合が出た」は同じ不具合を作り直さないための理由。2026-11-02 に整理を検討した（app.js の版の番号を含むコメント 516 行のうち約9割は説明に番号を添えただけ、
  約1割が以前の不具合の説明）。消しても行は減らず、理由をたどれなくなるだけなので、ユーザーと合意して見送った

---

## 4. アーキテクチャ上の重要な前提（索引）

ここを知らないと踏む、コードから読めない前提。中身は分野ごとのファイルにある（触る分野のファイルを読む）:
[編集・選択・キー・貼り付け](./docs/handover/editing.md) /
[ページ・参照・検索](./docs/handover/pages.md) /
[表・グラフ](./docs/handover/tables-charts.md) /
[描き方・描き直し・見た目](./docs/handover/rendering.md) /
[保存形式・安全・添付](./docs/handover/format-safety.md) /
[そのほかの機能](./docs/handover/features.md) /
[開発の土台](./docs/handover/platform.md)

| 節 | 題 | ファイル |
| --- | --- | --- |
| §4.1 | ブロックごとに contenteditable が分かれている | [editing.md](./docs/handover/editing.md) |
| §4.2 | 本文の中に余計な要素を入れてはいけない | [editing.md](./docs/handover/editing.md) |
| §4.3 | 選択範囲は「文字数」で覚える | [editing.md](./docs/handover/editing.md) |
| §4.4 | 書式コマンドはトグルではない | [editing.md](./docs/handover/editing.md) |
| §4.5 | font-family は `cssFontFamilyValue()` を通す（引用符は「付ける」ではなく「正しく判断する」） | [editing.md](./docs/handover/editing.md) |
| §4.6 | 表のセルモデル | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.7 | グラフ | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.8 | マーカーの位置は「本文カラムの左端」が基準（v125 で方向が変わった） | [rendering.md](./docs/handover/rendering.md) |
| §4.9 | ページ越しの参照は `currentBlocks()` / `allBlocks()` で分ける（複数ページ Step1） | [pages.md](./docs/handover/pages.md) |
| §4.10 | ページの実体とナビゲーション（複数ページ Step 2） | [pages.md](./docs/handover/pages.md) |
| §4.11 | ポップオーバーの置き場所は2種類ある（名前が衝突する） | [editing.md](./docs/handover/editing.md) |
| §4.12 | 検索の3スコープ（複数ページ Step 5。v145） | [pages.md](./docs/handover/pages.md) |
| §4.13 | ブロックのコピー・切り取り・貼り付けと、矩形選択のスクロール（v147） | [editing.md](./docs/handover/editing.md) |
| §4.14 | ドラッグ中の端での自動スクロール（v151。共通の1実装） | [editing.md](./docs/handover/editing.md) |
| §4.15 | 行頭の Markdown 変換は「最初の行の先頭」だけを見る（v154） | [editing.md](./docs/handover/editing.md) |
| §4.16 | 選んでいるグラフと右ペインの開閉（v157。グラフ編集GUI 段1） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.17 | データの表の選択と、本文の右にペインの幅を空ける（v158。グラフ編集GUI 段2） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.18 | 開いたファイルのブロック・ページ・段組みの id の検査（v159） | [format-safety.md](./docs/handover/format-safety.md) |
| §4.19 | 系列の範囲を表からドラッグで選ぶ（v160。グラフ編集GUI 段3） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.20 | グラフのコードを既定で畳む（v161。グラフ編集GUI 段4） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.21 | 分類の軸・系列の色・凡例・目盛線（v163。グラフ編集GUI 段5a） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.22 | 軸の最小・最大とデータラベル（v165。グラフ編集GUI 段5b） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.23 | 横棒 barh（v167。グラフ編集GUI 段5c） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.24 | 円グラフ pie（v168。グラフ編集GUI 段5d。段5 の最終） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.25 | グラフ編集の区切りの片付け（v170。TL の棚卸し・PdM 判断） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.26 | アプリ名 Monolio（v222。ユーザー確定。旧名 Pagelith は v171〜v221） | [features.md](./docs/handover/features.md) |
| §4.27 | Mermaid の図（v194。形式 0.8.5） | [features.md](./docs/handover/features.md) |
| §4.28 | 細工したファイルを開いたときの安全（無害化の全体像とデスクトップ版の保存先） | [format-safety.md](./docs/handover/format-safety.md) |
| §4.29 | 見出しに番号・見出しへの参照（v218。形式 0.8.8） | [pages.md](./docs/handover/pages.md) |
| §4.29b | 空の最後の行の印と、矢印キーのキャレット(v249) | [editing.md](./docs/handover/editing.md) |
| §4.29c | 貼り付けの書式と、execCommand の履歴(v250) | [editing.md](./docs/handover/editing.md) |
| §4.29d | キーボードでブロックをまたぐ選択(v254。Issue #100 b) | [editing.md](./docs/handover/editing.md) |
| §4.30 | 部分の描き直し（v225） | [rendering.md](./docs/handover/rendering.md) |
| §4.31 | AI が読みやすい保存の形(v226。形式 0.8.9) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.32 | 表のデータベース（v229。形式 0.8.10） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.33 | 広い表の横スクロール（v231） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.34 | 表の Excel の基本機能（v232。形式 0.8.11） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.35 | 表を見せる高さ（v235。形式 0.8.12） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.36 | 表の全画面の編集（v238） | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.37 | 提案(v240。形式 0.8.14) | [features.md](./docs/handover/features.md) |
| §4.38 | 外での書き換えの取り込み(v245) | [pages.md](./docs/handover/pages.md) |
| §4.39 | トグルの中の段組み(v256。Issue #133) | [features.md](./docs/handover/features.md) |
| §4.40 | 表の上の印は、測ってからまとめて足す(v261。Issue #146) | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.41 | 外から貼ったブロック(Notion の形・HTML)をブロックに分ける(v263・v264。Issue #141) | [editing.md](./docs/handover/editing.md) |
| §4.42 | 動画の添付と添付の見せ方(v273。形式 0.8.16) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.43 | PDF をその場で見る(v277。形式 0.8.19) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.44 | Linux で動かす・確かめる(v278。WSL2 の Ubuntu) | [platform.md](./docs/handover/platform.md) |
| §4.45 | 描き直し1回の中で共有する値・まとめた決まり(v279。#204・#205・#206) | [rendering.md](./docs/handover/rendering.md) |
| §4.46 | 大きな表の手間(v280。#203) | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.47 | 保存・開く・添付・描き直しの決まり(v282。#212〜#228) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.48 | v283 で足した機能の決まり(形式 0.8.20) | [features.md](./docs/handover/features.md) |
| §4.49 | v284 で足した機能の決まり(形式 0.8.21) | [features.md](./docs/handover/features.md) |
| §4.50 | 本文の見た目の正は document-style.js(v286。#201) | [rendering.md](./docs/handover/rendering.md) |
| §4.51 | app.js から分けたファイル(v287。#207 の1回目) | [platform.md](./docs/handover/platform.md) |
| §4.52 | 文書チェック(v289。Issue #236) | [features.md](./docs/handover/features.md) |
| §4.53 | ライセンス・第三者の表記(v290。Issue #234) | [platform.md](./docs/handover/platform.md) |
| §4.54 | 番号の役割(v293。2026-10-27 ユーザー合意。OSS 公開の準備) | [platform.md](./docs/handover/platform.md) |
| §4.55 | 拡大表示の2本指のピンチ(v297。Issue #258) | [features.md](./docs/handover/features.md) |
| §4.56 | 拡大表示の見る位置の範囲と右上の道具(v298。Issue #264) | [features.md](./docs/handover/features.md) |
| §4.57 | 描き方を1つにする(v300。Issue #268 の 2・3。DESIGN_PRINCIPLES P28) | [rendering.md](./docs/handover/rendering.md) |
| §4.58 | 保存形式の境目(v302。保存形式 2.0 の PR1。docs/format-2.0-design.md §8・§9) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.59 | 平らな並びと木(v303。保存形式 2.0 の PR2。docs/format-2.0-design.md §4) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.60 | 保存形式 2.0 の部品(v304。PR3。docs/format-2.0-design.md §3・§4・§6・§7) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.61 | 保存形式 2.0 への切り替え(v305。PR4。docs/format-2.0-design.md §5〜§7・§9) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.62 | 保存HTMLの色を名前で描く(v306。PR5。docs/format-2.0-design.md §7.9) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.63 | クリップボードのブロックは 2.0 の木(v307。PR6。docs/format-2.0-design.md §9) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.64 | 機能見本の文書は 2.0 の JSON(v308。PR7。docs/format-2.0-design.md §8・§9) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.65 | 1.0 の読み込みを外した・兄弟の深さの決まり(v309。PR8。docs/format-2.0-design.md §4.3・§9) (読み込みは §4.68 で自動の変換として戻した)| [format-safety.md](./docs/handover/format-safety.md) |
| §4.66 | ブロックの文字色と背景色を両方持つ(v310。docs/format-2.0-design.md §10 の 5) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.67 | 変換の網羅の見張り(v311。format2CoverageSuite) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.68 | 1.0 以前のファイルを 2.0 に変換して開く(v312。2026-10-29 ユーザー指示「1.0 のファイルを開くときは、自動で 2.0 に変換してほしい」) | [format-safety.md](./docs/handover/format-safety.md) |
| §4.69 | 文の中の部品を1つの形に・本文の CSS を絞る(v314。Issue #287 の ①。docs/render-unify-design.md §5) | [rendering.md](./docs/handover/rendering.md) |
| §4.70 | エディタの中の文書と画面を木にした(v315〜v316。render-unify ②。docs/render-unify-design.md §6) | [rendering.md](./docs/handover/rendering.md) |
| §4.71 | 行の中身を保存HTMLと同じ描き方にする(v317。render-unify ③ の前半。docs/render-unify-design.md §7) | [rendering.md](./docs/handover/rendering.md) |
| §4.72 | 行の中身を保存HTMLと同じ描き方にする・後半(v318。render-unify ③ の後半。docs/render-unify-design.md §7) | [rendering.md](./docs/handover/rendering.md) |
| §4.73 | ページの枠・段組みの枠も保存HTMLと同じ要素・同じ規則に(v320。render-unify ③ の続き。docs/render-unify-design.md §7) | [rendering.md](./docs/handover/rendering.md) |
| §4.74 | 図を右クリックで取り出す(v325。Issue #294) | [features.md](./docs/handover/features.md) |
| §4.75 | 保存の状態の表示と、未保存の控え(v337) | [features.md](./docs/handover/features.md) |
| §4.76 | 思いがけない誤りの知らせ(v338) | [features.md](./docs/handover/features.md) |
| §4.77 | 保存HTMLの「Monolio で開く」と、デスクトップ版が外から文書を受けること(v340。Issue #329) | [platform.md](./docs/handover/platform.md) |
| §4.78 | ページどうしのつながりの数え方は1か所(v341。被リンク・保存HTMLの被リンク・つながりの図) | [features.md](./docs/handover/features.md) |
| §4.79 | 操作ガイドをアプリの中で読む(v342) | [features.md](./docs/handover/features.md) |
| §4.80 | グラフの設定のペインの部品と、表の無いグラフの案内(v343) | [tables-charts.md](./docs/handover/tables-charts.md) |
| §4.81 | 3D のメッシュの窓(mesh-viewer.js。エディタと保存HTMLで同じ物・行との付き合い。v345。Issue #336) | [features.md](./docs/handover/features.md) |
| §4.82 | デスクトップ版の窓を閉じるときの確認は Rust 側が出す(v346) | [platform.md](./docs/handover/platform.md) |
| §4.83 | 使う人と開発する人でフォルダを分けた(いちばん上 = 使う人、`dev/` = 開発する人。v347) | [platform.md](./docs/handover/platform.md) |
| §4.84 | デスクトップ版の窓へのドロップは Tauri の知らせで受ける(v356。Issue #347) | [platform.md](./docs/handover/platform.md) |
| §4.85 | タブは外枠(tabs.html)が文書ごとに iframe で開く(v357。Issue #356) | [platform.md](./docs/handover/platform.md) |
| §4.86 | draw.io でコピーしたものを作図に貼る・作図の画像(クリップボードの形・paste を待つ Ctrl+V・変換の決まり・添付の数え方は blockAttachmentIds の1か所・添付の一覧では閉じたまとまり。v367。Issue #372) | [features.md](./docs/handover/features.md) |
| §4.87 | コメント(comments.js。居場所は本文の印・Undo の1手・畳む・外の書き足しの取り込み。v368。Issue #185) | [features.md](./docs/handover/features.md) |
| §4.88 | 提案モード(suggest-mode.js。基準と比べて差分を提案に・基準を書き換えと見ないもの・Undo の段。v369) | [features.md](./docs/handover/features.md) |
| §4.89 | 画像を図として編集する(蛍光ペン・ペンは図形・切り抜きは割合・ぼかしは画像の写し・焼き込みは画像の枠の中だけ PNG に・回した図形の大きさは回す前の向きで。v424) | [features.md](./docs/handover/features.md) |
| §4.90 | WebKitGTK で文字が太く見える(透明な層ができる3つの道と決まり: sticky・fixed は z-index を正に・スクロールする箱の中の文字の下に不透明な背景・本文の箱で位置の指定と切り抜きを重ねない)・クラウドで Linux のデスクトップ版を作って測る(v371。Issue #384) | [platform.md](./docs/handover/platform.md) |
| §4.91 | 最近使ったファイルの一覧は Rust の側が持ち、一覧にある場所しか開かない(上書きの許しと同じ入口で入れる。確かめ用の exe も同じ一覧を使う)(v429。Issue #380) | [platform.md](./docs/handover/platform.md) |
| §4.92 | 標準の書体(Noto など)は同梱し、保存 HTML には使っている字・太さだけを切り出して入れる(hb-subset。数式は MathML が置き換える斜体の字も入れる。最初の描画は本文の書体が届いてから。'wasm-unsafe-eval')(v431。Issue #387) | [rendering.md](./docs/handover/rendering.md) |
| §4.93 | 標準のほかの書体は PC の書体(デスクトップ版は Rust の fontdb)。保存では使っている字だけを入れ、PC にあれば PC の書体で描く。無い PC では保存されていた字で描いて注意。丸ごとは文書ごとの設定(v432。Issue #400) | [rendering.md](./docs/handover/rendering.md) |
| §4.94 | 文字の太さ(W1〜W9)は、選んだ字を太さの span で包む(execCommand を使わない)。太字とは重ねず、内側の指定が勝つ。太さのある字の太字ボタンは太さで付け外し(v433) | [rendering.md](./docs/handover/rendering.md) |

---

## 5. テストについて

- **保存形式の版数(document-format.js の VERSION)を上げたとき、テストで直すのは pagesSuite の `formatVersionBumpedForPages` の1か所と黄金ハッシュ
  (portablePagesSuite)だけ**(2026-10-24 のテストの圧縮)。ほかのテストは `lib.mjs` の `FORMAT_VERSION`(ページの中は `SingleHtmlFormat.VERSION`)と比べる。
  テストに版の数字を直に書かない(以前は版を上げるたびに十数か所を直していた)。
- **テストの待ち方**(#229 第1段。`tests/lib.mjs`): 描画を待つ → `nextFrames(page)`。何かが出る・できるのを待つ → `waitUntil(page, "何を待つか", fn, arg, { timeout, soft })`(`soft: true` は投げずに false。そのあとの判定で赤にしたいとき)。時間で決まるもの(Undo のまとまり 1.5 秒・通知 4 秒)→ `skipTime(page, ms)`(`page.clock.fastForward`)。
  **罠**: `page.clock` は context の時計で、同じ context の全ページ・後に走るスイートにも効く(`installClock` は context ごとに1回)。install のあとも時計は実時間どおり流れる(止まらない)。install より前に張られた本物のタイマー(通知の 4 秒など)は進まないので、進めたい動作より前に `installClock` する。`Date.now()` を呼ぶ側(saveHistory のまとまり)は install より後なら効く。決め打ちの `waitForTimeout` は、スクロールし続ける時間など時間そのものが判定に効くときだけ残す。
- 全テストは **`npm run pwa:test` = `editor-pwa/test-parallel.mjs`**（2026-10-12〜。ユーザー要望で時間を短く）。スイートを組に分け（14コアでは10組。2026-10-18〜。それまでは6組）、
  組ごとに別のプロセス・ポート（4181〜）・出力先（`out/shard-N`）で `test.mjs --queue --shard-out=…` を同時に流し、
  生の結果を集めて `tests/report.mjs` の `buildReport`（`test.mjs` と同じ判定）で `out/test-report.json` を作る。
  **組分けは先に決めない**（#230。2026-10-26）: スイートを長いものから並べた待ち行列を作り、手の空いた組が次の1つを取る（標準出力の1行で聞き、
  標準入力の1行で名前を返す。IPC は使わない: IPC のある子プロセスで Playwright のブラウザとのパイプの読み取りが落ちたことがあった）。
  並べる順の目安は、前回の全テストで測った `tests/.suite-seconds.local.json`（全テストのたびに書き直す。git に入れない）、無ければ
  `tests/suite-seconds.json`。目安を手で直す必要は無い。以前は目安で先に組を決めていて、目安がずれると組が 114〜173 秒とばらついた
  （今は組の差が数秒。全テストは 160〜170 秒。124 スイート・1984 項目）。
  **スイートは同じブラウザの文脈で、毎回違う順・違う組の後に走る**ので、前のスイートの状態に頼らない（頼っていると、組み合わせ次第で揺れる）。
  計測（14コアの Windows）: 順に 552秒 → 4組 147秒・6組 104秒・8組 84秒、どれも全緑。
  2026-10-18（94スイート・1818項目）: 6組 195秒・8組 約170秒・10組 146〜160秒・12組 135秒（12組は1本ずつの遅れが大きい）。いちばん長い coreSuite（約72秒）より短くはならない。
  report には `suiteSeconds`（各スイートの秒）と `parallel`（組の数・かかった秒・組分け）が証拠として入る
- **新しいページで確かめる手伝い**は `tests/fresh-page.mjs`(`freshPageRunner(context)` が返す `withPage(async (fresh) => …)` と、最初の表を操作する `setCell`・`useTool`・`dragCells` など)。
  1つの確かめごとにページを開き直すので、文書全体の状態に頼らない(2026-11-02 に bugFixSuite を分けたとき、その中から移した)
- **組の数はメモリでも決める**(2026-11-02。`tests/parallel-jobs.mjs` の `chooseJobs`): コアの数で決まる上限(10)と、始める時点の空きメモリ
  (`os.freemem()`。1組あたり 0.75 GB・ほかのために 1 GB 残す)で決まる上限の小さい方。組ごとに Chrome が1つ立ち約 0.8〜0.95 GB 使うので、
  空きが少ない機械で組を増やすと、メモリが足りなくなって機械が数秒止まり、時間に敏感なテスト(押す操作の 2 秒・知らせの 5 秒など)が落ちる。
  Chrome や組のプロセスごと落ちて、その組の残りのスイートが全部「止まった」になることもある。
  14 コア・空き約 6.6 GB の機械で 10 組 → 空きが最小 0.2 GB・全テスト 4 回中 2 回揺れた。7 組 → 空きが最小 1.3 GB・4 回とも揺れず(約 50 秒遅い)。
  全テストがときどき1件だけ落ちるときは、まず最初の行の組の数と、ほかのアプリでメモリを使っていないかを見る。決めた数は report の `parallel.jobsPlan`
- 1つずつ順に流すのは `npm run pwa:test:serial`（約9分）。**バックグラウンド実行を使う**（`run_in_background`）と待ち時間を活かせる
- **構成（2026-10-07 に分割）**: 入口は `editor-pwa/test.mjs`。中身は `editor-pwa/tests/` にある。
  `core.mjs` は1つのページで文書を育てながら確かめる通しのスモーク（`coreSuite`。後半が前半の状態を引き継ぐので分けていない）。
  `suites/*.mjs` は機能ごとのスイートで、それぞれ `context.newPage()` の新しいページで始まり、**互いにも coreSuite にも依存しない**
  （coreSuite なしで全スイートを流して全緑を確認済み）。スイートを足すときはファイルを置き、`test.mjs` で import して `SUITES` に加える(忘れると黙って流れないので、suiteRegistrySuite が全ファイルの登録を見張る。2026-11-02)
- **スイートの途中で例外が出ても止まらない**。そのスイートを `report.crashedSuites`（名前 → エラー）に記録して次へ進み、
  `noSuiteCrashed` が不合格になる。以前は1か所の例外で全体が止まり、report も書かれなかった
- テスト用ブラウザは `tests/lib.mjs` の `chromePath` が探す（CHROME_PATH → Windows の Chrome → Linux/mac の定番 →
  クラウドの `/opt/pw-browsers/chromium`）
- 結果は `editor-pwa/out/test-report.json`。**`ok` は report の全項目を自動で畳んだ結果**（v124〜）。
  判定は値の形で決まる: 真偽値は `true` を要求、**真偽値の配列は「空でない かつ 全 true」**、
  それ以外（数値・文字列・寸法などの証拠）は判定しない。
  **新しい観点は report に真偽値で入れるだけで `ok` に効く**（手で `&&` へ繋ぐ必要はない）
- 判定から外すものは `OK_EXEMPT` に**理由つきで**書く（既定が安全側）。結果の内訳は
  `report.okFailures`（落ちた項目名）/ `report.okJudgedCount`（判定した件数）/
  `report.okEvidenceOnly`（証拠として外した項目名）
- 真偽値でない観点（キャレット位置の列など）を守りたいときは、**期待値との一致を真偽値にして**
  report に入れる。列そのものは証拠にしかならない
- **書体の幅で結果が変わるテストに注意**（v224）: `headingPathStaysOneLine` は Linux（クラウドの chromium）でだけ落ち、Windows では
  緑だった。原因はアプリの CSS（縮む割合の合計が1未満だと、はみ出した分の一部しか縮めない決まり。style.css の .heading-path の
  コメント）で、親の見出しが「…」に詰めきるかどうかが書体の幅で変わるため、環境で差が出た。書体の幅に左右されない形（帯より長い
  見出し1つ・ごく短い親の下の長い見出し）で再現する項目を足した。**ほかの環境で緑でも、クラウドで落ちるものは本物の不具合のことがある**
  - 未確認: ページの道筋（`.page-path-current` も割合 .25）にも同じ形がある。今のページの名前だけが縮むときにはみ出すかは確かめていない
- **控え(黄金の答え)と比べるテストで、字の幅や環境で答えが変わる所**(2026-11-04): 控えを Windows で取ると、Linux では字の幅・PDF の表示の有無で答えが変わる。
  アプリが正しく違う答えを出す所は、環境を測って比べ方を変える(treeOpsSuite は文字の幅を測り、控えと違えばブロックだけ比べる。renderUnify3Suite は PDF を表示できない環境で保存HTMLにもランタイムと同じ置き換えを当てる)。
  操作で答えを決められる所は、字の幅によらない操作にする(Shift+↓ のあとに Shift+End)。控えを書き直して環境に合わせることはしない
- coreSuite は1つのページを使い回して約310項目を順に流すので、**後半のテストは文書が育った状態で動く**
- **文書全体の状態に依存するテストは書かない。** DOM の並び順は段組みがあるとモデル順とずれる。
  独立させたい検証は `context.newPage()` で新しいページを開いて行う
  （`arrowRightAtLastBlockStays`、表とグラフの一式`tableSuite` がこの方式）
- `.every(Boolean)` だけの判定は**空配列で素通り**する。v124 の自動集計は空配列を不合格と
  するので、件数を手で書き足す必要はなくなった（`report` に配列で入れるだけでよい）
- **「テストを書いた」は「守られている」ではない**（P13）。赤確認でガードを1つずつ壊し、
  **狙ったテストだけが赤になる**ことまで見る。v124 では2件が「壊しても緑のまま」だった:
  番号の桁テストは `textContent` を差し替えても箱（`--number-marker-width`）が動かず無意味、
  引用の除外テストは `border-left` の3pxで必ず成り立っていた。どちらも作り直した
- ヘッダー行にすると `td` が `th` になる。セレクタは `[data-row=...]` のように種類を問わない形に

### よく使う確認スニペット

```bash
npm run pwa:test >/dev/null 2>&1; node -e "
const r=JSON.parse(require('fs').readFileSync('editor-pwa/out/test-report.json','utf8'));
const keys=Object.keys(r).filter(k=>typeof r[k]==='boolean' && k!=='ok');
console.log('ok =', r.ok, '| checks:', keys.length, '| false:', keys.filter(k=>!r[k]).length);
keys.filter(k=>!r[k]).forEach(k=>console.log(' -',k));
"
```

---

---

## 6. 未決事項・残っている課題

### 6.0 ユーザーが戻ったら見直すもの（ユーザー委任下の PdM 判断で既定を変えたもの）

グラフの編集GUI（§4.16〜§4.21）は、ユーザーが返答できない間 PdM の判断で進めた。そのうち**既存の見た目の既定を変えたもの**。
ユーザーが戻ったら、このままでよいかを確かめる（戻し方も書いておく）。

- **凡例の既定**（v163）: 以前は「ラベルのある系列が1つでもあれば表示」。いまは「**系列が2つ以上でラベルがあれば**、右に表示」
  （Excel 風）。1系列のグラフでも凡例を出したいときは、コードに `legend()`（位置は `legend(loc="bottom")` など）を書く
- **目盛線の既定**（v163）: 以前は縦横。いまは**横だけ**（Excel と同じ）。縦横に戻したいときは `grid("both")` を書く
- **自動の値の軸の上端**（v164・v167）: 上端は常に目盛りの値にする。最大値が最後の目盛りを越えるときは次の目盛りまで（v167。
  売上 210・目盛り間隔 50 なら 250）、ちょうど目盛りに乗るときはもう1目盛り外まで（v164。いちばん高い棒が上端に付かない。Excel と
  同じ）。横棒では右端。0 は跨がない。付けたくないときは `ylim(下, 上)`（横棒は `xlim`）を書く。片側だけ `ylim(top=上)` も書ける
  （ペインの「Y の最大」の欄でも同じ）。数の X の軸（位置の軸）の端は、目盛りの値に揃えていない（データの端まで）
- データラベルの重なり（v165）: 間引かない。点が密なグラフでは重なる
- **横棒の分類の並び**（v167。参照先からの意図した逸脱）: このアプリは表の順に**上から**。matplotlib・Excel の既定は**下から**。
  AI が matplotlib のつもりで書いたコード（P6: コードは上級者と AI 向け）の結果は、matplotlib と上下逆になる。matplotlib で上から並べる
  ために `invert_yaxis()` を書いたコードも、このアプリでは下からになる（どちらも matplotlib と逆）。matplotlib と同じ並びにしたい
  ときは `invert_yaxis()` を書く／書かないを入れ替える。ylim の逆書きは「下 ≥ 上」のエラーなので使えない
- **円グラフは 12時から時計回り**（v168。参照先からの意図した逸脱）: Excel と同じ。matplotlib の既定は 3時から反時計回り。matplotlib で
  同じ見た目にするコードは `startangle=90, counterclock=False`（このアプリはこの2つを同じ意味で読むので、書いてあっても同じに描く）
- **円グラフの引数の順**（v168）: `pie(分類, 値)` を正にした（このアプリのほかの種類と同じ順）。matplotlib は `pie(値, labels=分類)`
  （これも読む）。円では軸まわりの設定を書いてあっても使わない（エラーにしない）。割合の既定の桁は整数（`autopct=True`）
- アプリ全体の表示言語は**日本語にそろえた**（v337。ユーザー指示「1から4を順にやってください」の 3）。新しい画面の文言は日本語で書く。
  ブロックの一覧などの項目は、日本語の名前 `ja`（コマンドパレットで `ja` が検索用の語の並びのときは `label`）と日本語の説明 `jd` を付ける
  （英語の `title`・`desc` は絞り込みにだけ使う。`menuDisplay`）。保存HTMLにも出る文字（「Table of contents」など）は英語のまま。言語の切り替え（#13）は保留のまま

### 6.1 ユーザーの判断待ち

- **保留中(ユーザーが名指しするまで手を付けない)**: #13(言語の切り替え。「最後にするので、しばらくやらない」2026-10-23)・#229(テストの決め打ちの待ち時間。「また今度」)・形式の説明の公開(docs/format。repo が private で Pages が使えないため「後回し」)・PR ごとに GitHub で全テストを自動で流すこと(2026-11-12 ユーザー判断「意図的に保留にしている。時間がかかり、容量の制限があるため」。全テストは手元で流す決まりのまま)。イシューをまとめて対応するときも飛ばす

### 6.2 既知の制約（直していない）

- **ブロックをまたぐ選択に書式を当てた直後、選択範囲が先頭ブロック分に縮む**ことがある。
  複数の編集領域にまたがる選択をブラウザが保持できないため。書式自体は全ブロックに正しく付く
- グラフは保存HTMLでは静止画（値が変わらないので意図的）
- 文書の端への移動は Ctrl+Home / Ctrl+End（v176）。Shift を付けた範囲の選択は無い

### 6.3 改善プール（単独の作業にするほどではない小粒。関連する変更のときに一緒に入れる）

- **Serif を選んだ文書での P7 一致テスト1件**。いまの `editorAndExportShareFontStack` は本文（sans）と等幅を見ている。
  明朝を選んだ本文でも、エディタと保存HTMLの computed font-family が一致することを足す
- **矩形の正規化（min/max）の共通化**。表まわりで「`top/bottom/left/right` を min/max でそろえる」処理が4か所ほど重なっている
  （`setTableCellRange` / `tableFillSourceRect` / `formulaRangeRef` / `rectNumberValues` 周辺）
- **段組みをまたぐ結合のガードにテストが無い**（Backspace / Delete の両方向）。結合の核が `mergeBlockPair` 1か所なので、1件で両方向を守れる
- 文字のアイコンの小さなずれ（2026-10-07 に Linux で実測。v174 で文字のアイコンを図形にしたので、今も残るかは未確認）。測り方と結果は history.md の §6.3

---

## 7. ユーザーの好み・指示（記憶しておくこと）

- 参照実装として Notion と Google ドキュメントを見て合わせることを好む
  - ただし **Chrome の既存のタブを参照できない**ことがある。その場合は一般的な標準の挙動で作り、違っていたら指摘してもらう
- 指摘は短く要点だけ（「まだおかしい」「直ってない」）。**そのときは自分の診断が間違っている前提で測り直す**。過去に3回、最初の診断が外れている
- フォント選択の既定表示は `Default (書体名)` の形を明示的に指示されている（Google ドキュメントは書体名だけだが、この形を維持している）
- 返答・報告・exe のビルド・マージなどの決まりは CLAUDE.md
