// Keeps the app's own files on the device so it opens without a connection.
// Tries the network first (so updates arrive at once). Falls back to the stored copy when the network
// is down, slow, or answers with an error — e.g. for the minute GitHub Pages is publishing an update.
// Never caches database calls or photos – those stay private and live.
const VERSION = 'v104';           // bump on every release so phones pick up the new worker
const CACHE = 'studio-shell';    // one lasting store: an update never throws away the last good copy first
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

const stored = (req) => caches.open(CACHE).then((c) => c.match(req).then((r) => r || c.match(req, { ignoreSearch: true })));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.includes('/studio/')) return;
  if (url.pathname.includes('/studio/dev/') || url.pathname.includes('/storage/') || url.pathname.includes('/rest/')) return;
  const isPage = e.request.mode === 'navigate';
  e.respondWith((async () => {
    const net = fetch(e.request, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; }
      throw new Error(String(res.status));
    });
    // a slow network shouldn't hold the app hostage: after 5 s use the stored copy if there is one
    const slow = new Promise((resolve) => setTimeout(async () => resolve(await stored(e.request)), 5000));
    try {
      const r = await Promise.race([net, slow.then((r) => r || net)]);
      return r;
    } catch {
      return (await stored(e.request)) || (isPage && (await stored(new Request('./index.html')))) || Response.error();
    }
  })());
});
void VERSION;
