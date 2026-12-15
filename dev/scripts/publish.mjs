// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper

// 公開の手順(開発用 Monolio-dev → 公開用 woodenCaliper/Monolio)。2段に分ける。
//
//   node scripts/publish.mjs build [--skip-tests]
//     main の今の中身で、全テスト → Windows のインストーラー(exe)・入れずに使う exe と Ubuntu の .deb を作る → 公開する中身と配布物を
//     ../_publish/v<版>/ に書き出す。ここで止まる(公開用には何も送らない)。書き出した中身をユーザーが確かめる。
//
//   MONOLIO_PUBLISH=1 node scripts/publish.mjs push
//     **ユーザーの許可を得たときだけ流す**(CLAUDE.md「Git」)。build で書き出したものと同じ中身を公開用の main に1コミット足し、
//     タグ v<版> を付けて push し、配布物を付けたリリースを下書きで作る。下書きを確かめて公開するのはユーザー。
//     --replace: 公開する前(公開用が非公開で、リリースがすべて下書き)に限り、前の下書き・タグ・コミットを捨てて作り直す。
//
//   node scripts/publish.mjs pages <docs/…> [--push]
//     版を出さずに、挙げた docs/ の下のファイル(GitHub Pages のページ)だけを公開用の main へ写す。--push が無ければ差分を見せて止まる。
//     --push で写すときも MONOLIO_PUBLISH=1 とユーザーの許可が要る。
//
// 公開用の中身は、開発用のコミットの木から scripts/public-files.mjs の PRIVATE_PATHS を除いたもの(手で直さない)。
// 公開用の履歴は開発用とつながない(開発用の履歴は送らない)。公開用の main は上書きしない(前の公開の上に足すだけ)。

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PRIVATE_PATHS } from "./public-files.mjs";

// ROOT = 開発の置き場(dev/。npm・テスト・exe はここ)。REPO = リポジトリのいちばん上(git・公開する木はここから)。
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(ROOT, "..");
const PUBLIC_REPO = "woodenCaliper/Monolio";
const PUBLIC_URL = `https://github.com/${PUBLIC_REPO}.git`;
// 公開用のコミットの作者。手元の git のメールアドレスを公開しないよう、GitHub の noreply を使う。
const PUBLIC_AUTHOR = { name: "woodenCaliper", email: "35729492+woodenCaliper@users.noreply.github.com" };
// exe はいつもの作り場所(src-tauri/target)を上書きしないよう、別の場所で作る。
const WIN_TARGET_DIR = path.resolve(REPO, "..", "_build-release");
const PUBLISH_ROOT = path.resolve(REPO, "..", "_publish");

const [command, ...flags] = process.argv.slice(2);

function fail(message) {
  console.error(`止めました: ${message}`);
  process.exit(1);
}

function git(args, options = {}) {
  return execFileSync("git", args, { cwd: REPO, encoding: "utf8", ...options }).trim();
}

function run(cmd, args, options = {}) {
  console.log(`> ${cmd} ${args.join(" ")}`);
  const result = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" && cmd === "npm", ...options });
  if (result.status !== 0) fail(`${cmd} ${args.join(" ")} が失敗しました(終了コード ${result.status})`);
}

function readVersion() {
  const fromFormat = fs.readFileSync(path.join(ROOT, "editor-pwa/document-format.js"), "utf8").match(/const APP_VERSION = "([^"]+)"/)?.[1];
  const versions = {
    "document-format.js APP_VERSION": fromFormat,
    "package.json": JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version,
    "src-tauri/tauri.conf.json": JSON.parse(fs.readFileSync(path.join(ROOT, "src-tauri/tauri.conf.json"), "utf8")).version,
    "src-tauri/Cargo.toml": fs.readFileSync(path.join(ROOT, "src-tauri/Cargo.toml"), "utf8").match(/^version = "([^"]+)"/m)?.[1],
  };
  const distinct = new Set(Object.values(versions));
  if (distinct.size !== 1 || !fromFormat) fail(`アプリの版数がそろっていません: ${JSON.stringify(versions)}`);
  return fromFormat;
}

function readBuildNumber() {
  return fs.readFileSync(path.join(ROOT, "editor-pwa/service-worker.js"), "utf8").match(/CACHE = "doc-editor-pwa-v(\d+)"/)?.[1] ?? "?";
}

// 開発用の main の今のコミットであること(手元の変更や、push していないコミットを公開しない)。
function checkSource() {
  if (git(["status", "--porcelain"])) fail("手元に未コミットの変更があります");
  if (git(["rev-parse", "--abbrev-ref", "HEAD"]) !== "main") fail("main で流してください");
  git(["fetch", "-q", "origin", "main"]);
  const head = git(["rev-parse", "HEAD"]);
  if (head !== git(["rev-parse", "origin/main"])) fail("手元の main が開発用(origin)の main と違います");
  return head;
}

// 公開する木 = コミットの木から PRIVATE_PATHS を除いたもの。一時の索引で作るので、手元の索引・作業中のファイルには触れない。
function publicTree(commit) {
  const indexFile = path.join(PUBLISH_ROOT, `index-${process.pid}`);
  fs.mkdirSync(PUBLISH_ROOT, { recursive: true });
  const env = { ...process.env, GIT_INDEX_FILE: indexFile };
  try {
    git(["read-tree", commit], { env });
    const privates = PRIVATE_PATHS.map((entry) => entry.replace(/\/$/, ""));
    git(["rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", ...privates], { env });
    return git(["write-tree"], { env });
  } finally {
    fs.rmSync(indexFile, { force: true });
  }
}

function sha256(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function toWslPath(p) {
  return p.replace(/^([A-Za-z]):[\\/]/, (_, d) => `/mnt/${d.toLowerCase()}/`).replace(/\\/g, "/");
}

function buildWindows(version, assetsDir) {
  run("npm", ["run", "tauri:build"], { env: { ...process.env, CARGO_TARGET_DIR: WIN_TARGET_DIR } });
  // tauri build は Cargo.toml を書き直し、改行だけが変わって「変更あり」に見える(中身は同じ)。次に流すとき止まらないよう戻す。
  if (!git(["diff", "--", "dev/src-tauri/Cargo.toml"])) git(["checkout", "--", "dev/src-tauri/Cargo.toml"]);
  const name = `Monolio_${version}_x64-setup.exe`;
  const built = path.join(WIN_TARGET_DIR, "release/bundle/nsis", name);
  if (!fs.existsSync(built)) fail(`exe ができていません: ${built}`);
  fs.copyFileSync(built, path.join(assetsDir, name));
  // 入れずに使う exe も載せる(2026-12-03 ユーザー指示「実行ファイルも載せられるようにしたい」)。インストーラーと同じビルドの exe を、
  // 見分けがつく名前で置く。完全な持ち運び型ではない(起動すると monolio:// の関連付けを書き込み、WebView2 が要る)ことは README に書く。
  const portable = path.join(WIN_TARGET_DIR, "release", "Monolio.exe");
  if (!fs.existsSync(portable)) fail(`exe ができていません: ${portable}`);
  fs.copyFileSync(portable, path.join(assetsDir, `Monolio_${version}_x64-portable.exe`));
}

function buildDeb(commit, version, assetsDir) {
  const name = `Monolio_${version}_amd64.deb`;
  const script = path.join(PUBLISH_ROOT, "build-deb.sh");
  fs.writeFileSync(script, [
    "#!/bin/bash",
    "set -e",
    "source ~/.nvm/nvm.sh >/dev/null",
    "source ~/.cargo/env 2>/dev/null || true",
    "cd ~/Monolio",
    "git fetch -q origin +refs/heads/main:refs/remotes/gh/main",
    `git checkout -q --detach ${commit}`,
    "cd dev",
    "ls node_modules/@tauri-apps/cli-linux-x64-gnu >/dev/null 2>&1 || npm i --no-save @tauri-apps/cli-linux-x64-gnu >/dev/null",
    "node node_modules/@tauri-apps/cli/tauri.js build --bundles deb",
    `cp src-tauri/target/release/bundle/deb/${name} "${toWslPath(assetsDir)}/"`,
    "",
  ].join("\n"), { encoding: "utf8" });
  console.log("> wsl -d Ubuntu -- bash build-deb.sh");
  const result = spawnSync("wsl", ["-d", "Ubuntu", "--", "bash", toWslPath(script)], { stdio: "inherit", env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
  if (result.status !== 0) fail(".deb を作れませんでした");
  if (!fs.existsSync(path.join(assetsDir, name))) fail(`.deb ができていません: ${name}`);
}

function build() {
  const skipTests = flags.includes("--skip-tests");
  const commit = checkSource();
  const version = readVersion();
  const outDir = path.join(PUBLISH_ROOT, `v${version}`);
  const sourceDir = path.join(outDir, "source");
  const assetsDir = path.join(outDir, "assets");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(sourceDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });

  if (!skipTests) {
    run("npm", ["run", "pwa:test"]);
    const report = JSON.parse(fs.readFileSync(path.join(ROOT, "editor-pwa/out/test-report.json"), "utf8"));
    if (report.ok !== true) fail(`全テストが緑ではありません(ok: ${JSON.stringify(report.ok)})`);
  }
  buildWindows(version, assetsDir);
  buildDeb(commit, version, assetsDir);

  const tree = publicTree(commit);
  const tar = path.join(outDir, "source.tar");
  git(["archive", "--format=tar", "-o", tar, tree]);
  // 相対の名前で渡す(Git の tar は「C:\…」を「C という機械の上のファイル」と読んで失敗する)。
  run("tar", ["-xf", path.relative(sourceDir, tar)], { cwd: sourceDir });
  fs.rmSync(tar);

  const assets = fs.readdirSync(assetsDir).sort();
  fs.writeFileSync(path.join(assetsDir, "SHA256SUMS.txt"), assets.map((name) => `${sha256(path.join(assetsDir, name))}  ${name}\n`).join(""));
  const manifest = { version, build: readBuildNumber(), devCommit: commit, publicTree: tree, tested: !skipTests, assets: [...assets, "SHA256SUMS.txt"], createdAt: new Date().toISOString() };
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`\n書き出しました: ${outDir}\n${JSON.stringify(manifest, null, 2)}\n公開用にはまだ何も送っていません。中身を確かめて、ユーザーの許可を得てから push を流します。`);
}

function replaceUnreleased(tag) {
  const { visibility } = JSON.parse(execFileSync("gh", ["repo", "view", PUBLIC_REPO, "--json", "visibility"], { encoding: "utf8" }));
  if (visibility !== "PRIVATE") fail(`公開用はもう公開されています(${visibility})。作り直しはできません`);
  const releases = JSON.parse(execFileSync("gh", ["release", "list", "--repo", PUBLIC_REPO, "--json", "tagName,isDraft"], { encoding: "utf8" }));
  if (releases.some((release) => !release.isDraft)) fail("公開済みのリリースがあります。作り直しはできません");
  if (releases.some((release) => release.tagName === tag)) run("gh", ["release", "delete", tag, "--repo", PUBLIC_REPO, "--yes"]);
  if (git(["ls-remote", PUBLIC_URL, `refs/tags/${tag}`])) run("git", ["push", PUBLIC_URL, `:refs/tags/${tag}`]);
}

function push() {
  if (process.env.MONOLIO_PUBLISH !== "1") fail("公開用への push です。ユーザーの許可を得てから MONOLIO_PUBLISH=1 を付けて流してください");
  const commit = checkSource();
  const version = readVersion();
  const tag = `v${version}`;
  const outDir = path.join(PUBLISH_ROOT, tag);
  const manifestFile = path.join(outDir, "manifest.json");
  if (!fs.existsSync(manifestFile)) fail(`先に build を流してください(${manifestFile} がありません)`);
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  if (!manifest.tested) fail("テストを飛ばした書き出しは公開しません。build を --skip-tests なしで流し直してください");
  // 確かめてもらった書き出しと同じ中身であること(build のあとに main が進んでいたら、書き出し直す)。
  if (manifest.devCommit !== commit) fail(`書き出しのあとに main が進みました(書き出し ${manifest.devCommit.slice(0, 7)}、今 ${commit.slice(0, 7)})。build から流し直してください`);
  const tree = publicTree(commit);
  if (tree !== manifest.publicTree) fail("公開する中身が書き出しと違います");

  const replace = flags.includes("--replace");
  if (replace) replaceUnreleased(tag);
  const remoteHeads = git(["ls-remote", PUBLIC_URL, "refs/heads/main", `refs/tags/${tag}`]);
  if (remoteHeads.includes(`refs/tags/${tag}`)) fail(`公開用にタグ ${tag} がもうあります`);
  let parent = null;
  if (!replace && remoteHeads.includes("refs/heads/main")) {
    git(["fetch", "-q", PUBLIC_URL, "+refs/heads/main:refs/remotes/public/main"]);
    parent = git(["rev-parse", "refs/remotes/public/main"]);
  }
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: PUBLIC_AUTHOR.name, GIT_AUTHOR_EMAIL: PUBLIC_AUTHOR.email,
    GIT_COMMITTER_NAME: PUBLIC_AUTHOR.name, GIT_COMMITTER_EMAIL: PUBLIC_AUTHOR.email,
  };
  const message = `Monolio ${tag}(build ${manifest.build})`;
  const publicCommit = git(["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", message], { env });
  run("git", ["push", PUBLIC_URL, `${replace ? "+" : ""}${publicCommit}:refs/heads/main`, `${publicCommit}:refs/tags/${tag}`]);

  const assets = manifest.assets.map((name) => path.join(outDir, "assets", name));
  const notes = [
    `Monolio ${tag}(build ${manifest.build})`,
    "",
    "| 環境 | ファイル |",
    "|---|---|",
    `| Windows 10 / 11(インストーラー) | \`Monolio_${version}_x64-setup.exe\` |`,
    `| Windows 10 / 11(入れずに使う) | \`Monolio_${version}_x64-portable.exe\` |`,
    `| Ubuntu など(Debian 系) | \`Monolio_${version}_amd64.deb\` |`,
    "",
    "入れ方と注意は README の「ダウンロード」を見てください。変更の記録は CHANGELOG.md にあります。",
  ].join("\n");
  run("gh", ["release", "create", tag, "--repo", PUBLIC_REPO, "--draft", "--verify-tag", "--title", `Monolio ${tag}`, "--notes", notes, ...assets]);
  console.log(`\n公開用の main に ${publicCommit.slice(0, 7)} を足し、${tag} のリリースを下書きで作りました。下書きを確かめて公開するのはユーザーです。`);
}

// GitHub Pages のページだけを、版を出さずに公開用へ写す。リリースのたびに全部を写す道しか無く、ページのリンク切れ
// (2026-12-15。保存ファイルの注釈が指す docs/format/ が 404)を直すだけで、出していない機能のソースまで公開することになったため。
// 写すのは名前を挙げた docs/ の下のファイルだけ(docs/ を丸ごと写すと、出した版より新しい機能見本・操作ガイドが出てしまう)。
// 写す元は開発用の origin/main(作業用フォルダから流せるよう、手元の main は見ない)。公開用の main に1コミット足すだけで、タグ・リリースは作らない。
function pages() {
  const files = flags.filter((flag) => !flag.startsWith("--"));
  if (!files.length) fail("写すファイルを挙げてください(例: docs/format/index.md)");
  const outside = files.filter((file) => !/^docs\/[^]+/.test(file) || file.includes(".."));
  if (outside.length) fail(`docs/ の下のファイルだけを写せます: ${outside.join(", ")}`);
  git(["fetch", "-q", "origin", "main"]);
  const source = git(["rev-parse", "origin/main"]);
  git(["fetch", "-q", PUBLIC_URL, "+refs/heads/main:refs/remotes/public/main"]);
  const parent = git(["rev-parse", "refs/remotes/public/main"]);
  const indexFile = path.join(PUBLISH_ROOT, `index-${process.pid}`);
  fs.mkdirSync(PUBLISH_ROOT, { recursive: true });
  const indexEnv = { ...process.env, GIT_INDEX_FILE: indexFile };
  let tree;
  try {
    git(["read-tree", parent], { env: indexEnv });
    for (const file of files) {
      const entry = git(["ls-tree", source, "--", file]);
      const match = entry.match(/^(\d+) blob ([0-9a-f]+)\t/);
      if (!match) fail(`開発用の main に ${file} がありません`);
      git(["update-index", "--add", "--cacheinfo", `${match[1]},${match[2]},${file}`], { env: indexEnv });
    }
    tree = git(["write-tree"], { env: indexEnv });
  } finally {
    fs.rmSync(indexFile, { force: true });
  }
  const changed = git(["diff", "--stat", parent, tree]);
  if (!changed) { console.log("公開用と同じ中身です。写すものはありません"); return; }
  console.log(`写す元: 開発用 ${source.slice(0, 7)} / 公開用の main ${parent.slice(0, 7)} に足す差分:\n${changed}`);
  if (!flags.includes("--push")) { console.log("\nまだ何も送っていません。ユーザーの許可を得てから MONOLIO_PUBLISH=1 と --push を付けて流します。"); return; }
  if (process.env.MONOLIO_PUBLISH !== "1") fail("公開用への push です。ユーザーの許可を得てから MONOLIO_PUBLISH=1 を付けて流してください");
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: PUBLIC_AUTHOR.name, GIT_AUTHOR_EMAIL: PUBLIC_AUTHOR.email,
    GIT_COMMITTER_NAME: PUBLIC_AUTHOR.name, GIT_COMMITTER_EMAIL: PUBLIC_AUTHOR.email,
  };
  const publicCommit = git(["commit-tree", tree, "-p", parent, "-m", `公開ページを更新: ${files.join(", ")}`], { env });
  run("git", ["push", PUBLIC_URL, `${publicCommit}:refs/heads/main`]);
  console.log(`\n公開用の main に ${publicCommit.slice(0, 7)} を足しました(タグ・リリースは作っていません)。`);
}

if (command === "build") build();
else if (command === "push") push();
else if (command === "pages") pages();
else fail("使い方: node scripts/publish.mjs build [--skip-tests] / MONOLIO_PUBLISH=1 node scripts/publish.mjs push [--replace] / node scripts/publish.mjs pages <docs/…> [--push]");
