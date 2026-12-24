// Stores the app's files so it can open without a network. API data is never cached here:
// the app keeps its own last scorecard in localStorage.
const CACHE = 'krikbuzz-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch('/', { cache: 'no-store' });
      const html = await page.clone().text();
      await cache.put('/', page);
      const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll([...assets, '/manifest.webmanifest', '/icon-192.png', '/icon-512.png']);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/ws')) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (request.mode === 'navigate') {
        // Network first, so a new deployment is picked up straight away
        try {
          const fresh = await fetch(request);
          if (fresh.ok) await cache.put('/', fresh.clone());
          return fresh;
        } catch {
          return (await cache.match('/')) ?? Response.error();
        }
      }
      const saved = await cache.match(request, { ignoreVary: true });
      if (saved) return saved;
      const fresh = await fetch(request);
      if (fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    })()
  );
});
