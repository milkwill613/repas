// Service worker : cache-first de tous les fichiers de l'app, cache versionné.
// À chaque déploiement, incrémenter CACHE_VERSION (et APP_VERSION dans js/version.js).
const CACHE_VERSION = '1.1.0';
const CACHE_NAME = `repas-${CACHE_VERSION}`;

const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './js/version.js',
  './js/db.js',
  './js/store.js',
  './js/core/rng.js',
  './js/core/dates.js',
  './js/core/units.js',
  './js/core/model.js',
  './js/core/schema.js',
  './js/core/sample.js',
  './js/core/generator.js',
  './js/core/shopping.js',
  './js/ui/dom.js',
  './js/ui/context.js',
  './js/ui/week.js',
  './js/ui/slot.js',
  './js/ui/shopping.js',
  './js/ui/catalog.js',
  './js/ui/ideas.js',
  './js/ui/settings.js',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' contourne le cache HTTP pour prendre les fichiers à jour
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('repas-') && k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// La page demande l'activation de la nouvelle version quand l'utilisateur accepte de recharger.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    return fetch(request);
  })());
});
