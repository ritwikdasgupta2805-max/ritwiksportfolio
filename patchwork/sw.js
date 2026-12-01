// GRID POP offline support. After the first visit every game file is kept on the device,
// so the game opens and plays with no connection. Online, the page still checks
// version.json first and picks up new releases.
const VERSION = 'mx535jvd'; // stamped by tools/bump-version.mjs
const CACHE = 'gridpop-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const { v, files = [] } = await res.json();
    const urls = ['./', 'index.html', 'manifest.webmanifest',
      ...files.map((f) => (/\.(js|css)$/.test(f) ? `${f}?v=${v}` : f))];
    await cache.addAll(urls.map((u) => new Request(u, { cache: 'reload' })));
    await cache.put('version.json', new Response(JSON.stringify({ v, files }), { headers: { 'Content-Type': 'application/json' } }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('gridpop-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;

  // The page and the version file: network first so updates arrive, cache when offline.
  if (req.mode === 'navigate' || url.pathname.endsWith('/version.json') || url.pathname.endsWith('/index.html')) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res.ok && req.mode === 'navigate') (await caches.open(CACHE)).put('./', res.clone());
        return res;
      } catch {
        const cache = await caches.open(CACHE);
        return (await cache.match(req.mode === 'navigate' ? './' : 'version.json', { ignoreSearch: true }))
          || (await cache.match('index.html')) || Response.error();
      }
    })());
    return;
  }

  // Everything else is versioned or static: cache first, then network (and keep a copy).
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      return (await caches.match(req, { ignoreSearch: true })) || Response.error();
    }
  })());
});
