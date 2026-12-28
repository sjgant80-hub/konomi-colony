// sw.js — written by scripts/make-page.mjs. The game works with no network after the first visit: the page and its faces
// are cached on install, the downloads when first asked for. Nothing is ever sent anywhere.
const CACHE = 'konomi-colony-942b9f7221e9bf10';
const SHELL = ["./","index.html","manifest.webmanifest","icon.svg","vendor/house-standard/fonts/fraunces-italic.woff2","vendor/house-standard/fonts/fraunces.woff2","vendor/house-standard/fonts/hanken-grotesk.woff2","vendor/house-standard/fonts/jetbrains-mono.woff2"];
const LATER = ["docs/white-paper.pdf","docs/white-paper.md","docs/brochure.pdf","docs/brochure.md","docs/blueprint.pdf","docs/blueprint.md","data/run.json","data/gates.json","data/science.json","data/fps.json","CLAIMS.md"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).then(() => Promise.allSettled(LATER.map((u) => c.add(u))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })));
});
