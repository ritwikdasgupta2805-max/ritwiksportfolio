// CROSSWORD offline support. Scope is /crossword/ only, and every cache this worker creates is
// named "crossword-…", so it never touches GRID POP's, KAGE's or the portfolio's files.
// After the first visit every game file (code, styles, fonts, icons and all puzzle packs) is kept
// on the device, so Daily and Journey both open and play with no connection.
const VERSION = 'mx3jm2yn'; // stamped by tools/bump-version.mjs
const CACHE = 'crossword-' + VERSION;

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
    // only our own old caches; progress lives in localStorage and is never touched here
    for (const k of await caches.keys()) if (k.startsWith('crossword-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL('./', location).pathname;
  if (url.origin !== location.origin || !url.pathname.startsWith(scope)) return;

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
      // any cached copy of the same file (e.g. a different ?v=) beats failing
      return (await cache.match(req, { ignoreSearch: true })) || Response.error();
    }
  })());
});
