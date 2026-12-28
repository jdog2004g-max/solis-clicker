/* =========================================================================
   Solis Clicker v54 — Offline-First Service Worker
   Relative ./ paths ensure full compatibility with GitHub Pages subpaths
   (/solis-clicker/) as well as root localhost hosting.
   ========================================================================= */
const CACHE_NAME = 'solis-clicker-v54';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon-180.png',
  './icon-512.png',
  './src/bonuses/apollo.js',
  './src/bonuses/camelot.js',
  './src/bonuses/egypt-helpers.js',
  './src/bonuses/egypt.js',
  './src/bonuses/greece.js',
  './src/bonuses/industrial.js',
  './src/bonuses/modern.js',
  './src/bonuses/norse.js',
  './src/bonuses/rome.js',
  './src/bonuses/wwii.js',
  './src/casino/baccarat-engine.js',
  './src/casino/baccarat-ui.js',
  './src/casino/blackjack-engine.js',
  './src/casino/blackjack-ui.js',
  './src/casino/craps-engine.js',
  './src/casino/craps-ui.js',
  './src/casino/resort-engine.js',
  './src/casino/resort-ui.js',
  './src/casino/roulette-engine.js',
  './src/casino/roulette-ui.js',
  './src/casino/videopoker-engine.js',
  './src/casino/videopoker-ui.js',
  './src/core/artwork-egypt.js',
  './src/core/audio.js',
  './src/core/dom.js',
  './src/core/economy.js',
  './src/core/hooks.js',
  './src/core/pwa.js',
  './src/core/state.js',
  './src/engine/celebrations.js',
  './src/engine/fx-bounties.js',
  './src/engine/overlays.js',
  './src/engine/reels.js',
  './src/engine/spin.js',
  './src/eras/artwork.js',
  './src/eras/data-ancient.js',
  './src/eras/data-modern.js',
  './src/eras/evaluators.js',
  './src/eras/hold-specials.js',
  './src/eras/index.js',
  './src/eras/simulators.js',
  './src/eras/thresholds.js',
  './src/main.js',
  './src/math/index.js',
  './src/ui/events.js',
  './src/ui/panels.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE_ASSETS.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('solis-clicker-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./')))
    );
    return;
  }

  if (/\.(?:js|mjs|css|json)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
