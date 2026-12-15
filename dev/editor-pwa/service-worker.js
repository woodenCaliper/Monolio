// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// キャッシュ名の接頭辞 doc-editor-pwa- は旧名のまま(Pagelith・Monolio に改名しても変えない): 画面右下の版数の表示とデスクトップ版のキャッシュの掃除が、app.js でこの接頭辞で見分けているため(HANDOVER §4.26)。
const CACHE = "doc-editor-pwa-v435";
const ASSETS = [
  "./",
  "./index.html",
  "./tabs.html",
  "./tabs.js",
  "./tabs.css",
  "./style.css",
  "./tex-math.js",
  "./table-model.js",
  "./table-formula.js",
  "./chart.js",
  "./document-check.js",
  "./foreign-paste.js",
  "./suggest-diff.js",
  "./comments.js",
  "./suggest-mode.js",
  "./code-highlight.js",
  "./markdown.js",
  "./draft-store.js",
  "./page-graph.js",
  "./mesh-viewer.js",
  "./diagram.js",
  "./diagram-editor.js",
  "./diagram-drawio.js",
  "./document-format.js",
  "./document-style.js",
  "./font-subset.js",
  "./vendor/harfbuzz/harfbuzz-subset.wasm",
  "./vendor/harfbuzz/LICENSE",
  "./vendor/harfbuzz/COPYING-harfbuzz",
  "./app.js",
  // 絵文字の候補の表。「:」で初めて候補を出すときに読み込むが、オフラインでも出せるように先に入れておく。
  "./emoji-data.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-maskable.svg",
  // Mermaid の図。図のある文書を開いたときだけ読み込むが、オフラインでも描けるように先に入れておく。
  "./vendor/mermaid/mermaid.min.js",
  "./sample/monolio-features.html",
  // 操作ガイド・機能見本・ライセンス(Issue #234)は、オフラインでも開けるように先に入れておく。
  "./guide/usage.md",
  "./legal/LICENSE.txt",
  "./legal/THIRD_PARTY_NOTICES.txt",
  "./vendor/mermaid/LICENSE",
];

async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(ASSETS);
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

// 控えへ入れるのは正常な応答(2xx)だけ(Issue #202。404・500 の応答も入れると、一時的な誤りが良い控えを上書きし、オフラインのときに壊れた画面が出た)。
// 控えへ入れる処理は waitUntil に渡す(外だと、Service Worker が止められたときに途中で切れる)。
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(event.request);
    } catch {
      return (await caches.match(event.request)) || Response.error();
    }
    if (response.ok) {
      const copy = response.clone();
      // 控えへは、install で作った控えが残っているときだけ足す(無ければ作り直さない)。デスクトップ版は登録を外して控えを消すが、その画面が閉じるまで SW は動き続け、消したあとの読み込みで控えを作り直してしまう(Issue #284)。
      event.waitUntil(caches.has(CACHE).then((kept) => kept && caches.open(CACHE).then((cache) => cache.put(event.request, copy))));
      return response;
    }
    return (await caches.match(event.request)) || response;
  })());
});
