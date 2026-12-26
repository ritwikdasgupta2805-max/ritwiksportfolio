// Keeps the app's own files on the device, one complete set per release, so the app opens without
// asking GitHub for each of its ~50 files. A new release (a new VERSION) downloads its whole set in
// the background, then takes over and the app reloads into it once nothing is open.
// Never caches database calls. Photos are kept in a separate store on this phone, so a photo seen once opens
// at once next time (the app clears that store when someone logs out).
const VERSION = 'v331';           // bump on every release (dev/bump.sh) so phones pick up the new set
const CACHE = 'studio-' + VERSION;
// FILES-START (written by dev/bump.sh)
const FILES = [
  'index.html',
  'config.js',
  'manifest.webmanifest',
  'css/studio.css',
  'css/glass.css',
  'assets/all-quiet.webp',
  'assets/fonts/inter-latin-wght-normal.woff2',
  'assets/icons/logo.png',
  'assets/icons/parul-180.png',
  'assets/icons/parul-192.png',
  'assets/icons/parul-512.png',
  'assets/icons/tab-64.png',
  'js/api.js',
  'js/app.js',
  'js/backdrop.js',
  'js/bars.js',
  'js/ceramics.js',
  'js/charts.js',
  'js/confetti.js',
  'js/delete.js',
  'js/depth.js',
  'js/firing-date.js',
  'js/forms/client.js',
  'js/forms/firing.js',
  'js/forms/invoice.js',
  'js/forms/note.js',
  'js/forms/order.js',
  'js/forms/password.js',
  'js/forms/pickers.js',
  'js/forms/piece-status.js',
  'js/forms/product.js',
  'js/forms/project.js',
  'js/forms/same-person.js',
  'js/forms/todo.js',
  'js/forms/transaction.js',
  'js/icons.js',
  'js/ideas.js',
  'js/images.js',
  'js/invoice/model.js',
  'js/invoice/render.js',
  'js/motion.js',
  'js/piece-of-day.js',
  'js/piece-view.js',
  'js/quotes.js',
  'js/refract.js',
  'js/saved-tips.js',
  'js/search.js',
  'js/spinner.js',
  'js/store.js',
  'js/tips.js',
  'js/to-gallery.js',
  'js/todo.js',
  'js/ui.js',
  'js/views/client.js',
  'js/views/clients.js',
  'js/views/dashboard.js',
  'js/views/finance.js',
  'js/views/import.js',
  'js/views/invoice-list.js',
  'js/views/invoice.js',
  'js/views/me.js',
  'js/views/order.js',
  'js/views/pieces.js',
  'js/views/product.js',
  'js/views/project-bits.js',
  'js/views/project.js',
  'js/views/projects.js',
  'js/views/settings.js',
  'js/views/shared.js',
  'js/views/studio-photos.js',
  'js/website.js',
];
// FILES-END
const SCOPE = new URL('./', self.location).href;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  // ?v= makes every file a new address for this release, so GitHub's servers can't hand over a copy
  // they kept from a few minutes ago (that mixed old and new files when releases came close together).
  // The app asks for files without ?v=, and the lookup below ignores it.
  await c.addAll(FILES.map((f) => new Request(SCOPE + f + '?v=' + VERSION, { cache: 'reload' })));   // all or nothing
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== PHOTOS && k.startsWith('studio')).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

// Studio photos (signed links: the same photo keeps its address without the ?token) and the museum
// pictures on Today. Kept across releases; the oldest go once there are more than PHOTO_MAX.
const PHOTOS = 'studio-photos', PHOTO_MAX = 600;
const isPhoto = (u) => u.pathname.includes('/storage/v1/object/sign/studio/') ||
  ['ids.si.edu', 'framemark.vam.ac.uk'].includes(u.hostname);   // not the Met: its redirect won't share, so it can't be kept
async function photo(req, url) {
  const c = await caches.open(PHOTOS);
  const key = url.hostname === 'ids.si.edu' ? url.href : url.origin + url.pathname;   // the Smithsonian's id is in the query
  const hit = await c.match(key);
  if (hit) return hit;
  let res;
  try { res = await fetch(url.href, { mode: 'cors', credentials: 'omit' }); }
  catch { return fetch(req); }                       // a site that won't share (e.g. a redirect without permission): load it normally
  if (res.ok) {
    c.put(key, res.clone()).then(async () => {
      const keys = await c.keys();
      for (const k of keys.slice(0, Math.max(0, keys.length - PHOTO_MAX))) await c.delete(k);
    }).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'GET' && isPhoto(url)) { e.respondWith(photo(e.request, url)); return; }
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.includes('/studio/')) return;
  if (url.pathname.includes('/studio/dev/') || url.pathname.includes('/storage/') || url.pathname.includes('/rest/')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const key = e.request.mode === 'navigate' ? SCOPE + 'index.html' : e.request;
    const hit = await c.match(key, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.ok && e.request.mode !== 'navigate') c.put(e.request, res.clone());   // e.g. the invoice fonts, kept once fetched
      return res;
    } catch {
      return (await c.match(SCOPE + 'index.html', { ignoreSearch: true })) || Response.error();
    }
  })());
});
