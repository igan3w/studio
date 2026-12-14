// 상세 스튜디오 Service Worker (v6)
const CACHE_NAME = 'ora-pwa-studio-v6-0f67011a2c51';
const APP_KEY = 'studio';
const PRECACHE_URLS = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./studio-review.css?v=2a03158f9bcb51", "./studio-review.js?v=cca063d1fc88c9", "./studio-commerce.js?v=c727bf7aca46d1", "./studio-workspace.css?v=0b3ac4e23febf1", "./studio-workspace.js?v=55eeb8d29e103c", "./studio-file-proof.js?v=cb7472435eba8d", "./studio-w1.js?v=00b7f7f98cf511"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null))
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('ora-pwa-' + APP_KEY + '-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ora_assets/')) return;
  // For root Kimdaeri SW, never hijack sub-app scopes (/notes/, /erp/, /studio/, /sourcing/, /orawinch/, /strategy/, /apps/)
  if (APP_KEY === 'kimdaeri') {
    if (/^\/(erp|studio|sourcing|orawinch|strategy|notes|apps|workspace|market-radar)(\/|$)/.test(url.pathname)) return;
  }

  // Always network-first so new deployments appear right away; fallback to cache only when offline
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
