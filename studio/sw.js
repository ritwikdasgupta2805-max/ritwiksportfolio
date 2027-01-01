// Keeps the app's own files on the device, one complete set per release, so the app opens without
// asking GitHub for each of its ~50 files. A new release (a new VERSION) downloads its whole set in
// the background, then takes over and the app reloads into it once nothing is open.
// Never caches database calls. Photos are kept in a separate store on this phone, so a photo seen once opens
// at once next time (the app clears that store when someone logs out).
const VERSION = 'v361';           // bump on every release (dev/bump.sh) so phones pick up the new set
const CACHE = 'studio-' + VERSION;
// FILES-START (written by dev/bump.sh)
const FILES = [
  ['index.html', '9ba5477cb6096c89'],
  ['config.js', 'cc3882b450aaed8a'],
  ['manifest.webmanifest', '8d9925a1913f507c'],
  ['css/studio.css', 'c43818d5aec0af0f'],
  ['css/glass.css', '388b76954497dba7'],
  ['assets/all-quiet.webp', '4f980a38942b6d26'],
  ['assets/fonts/inter-latin-wght-normal.woff2', '3100e775e8616cd2'],
  ['assets/icons/logo.png', '08059791f96ec9ea'],
  ['assets/icons/parul-180.png', '78ffc7623f03ac49'],
  ['assets/icons/parul-192.png', '6bca434a2ce3d0dc'],
  ['assets/icons/parul-512.png', '26bad1786ccea30f'],
  ['assets/icons/tab-64.png', 'e7ebb7ea8c250d0b'],
  ['assets/kiln-quiet.webp', '075d61e74a9d96b2'],
  ['assets/money-quiet.webp', '3bd7f92774bfb4a3'],
  ['js/api.js', '2b42a6894ca557ef'],
  ['js/app.js', 'ee36fdb141b8aece'],
  ['js/backdrop.js', '3fbfdb95a0fa4244'],
  ['js/bars.js', '10a161bcf8b7cc3b'],
  ['js/ceramics.js', '7cc454d6e58fa233'],
  ['js/charts.js', 'f5cb47ea948214a5'],
  ['js/confetti.js', '42b675ca6f700cfa'],
  ['js/delete.js', '66f42dad3b969c49'],
  ['js/depth.js', 'c8f81dbd7b8c58ae'],
  ['js/firing-date.js', '0a55cc74aecc2d46'],
  ['js/forms/client.js', 'a6ecc76311e711b5'],
  ['js/forms/firing.js', '7b5b8b217ab642ed'],
  ['js/forms/invoice.js', '5473b4c52b493683'],
  ['js/forms/note.js', '923613776c30b8ae'],
  ['js/forms/order.js', '1cea7fb9da363657'],
  ['js/forms/password.js', 'b10a6a07a5bdea25'],
  ['js/forms/pickers.js', 'e05482c18e16cc84'],
  ['js/forms/piece-status.js', '30b2f15b75c900fa'],
  ['js/forms/product.js', '17136240f42a60de'],
  ['js/forms/project.js', '6c368420c8adfbbe'],
  ['js/forms/same-person.js', 'b6d9ab9237d19d0e'],
  ['js/forms/todo.js', '2d90dc3c5ace4126'],
  ['js/forms/transaction.js', 'e66ce475ead19d6f'],
  ['js/icons.js', '7004135f362b3557'],
  ['js/ideas.js', '4d99b4c7a173b73c'],
  ['js/images.js', '8f7b743f0a3a65b6'],
  ['js/invoice/model.js', '79f7dd9bd2697da0'],
  ['js/invoice/render.js', 'd9660c4e03921a05'],
  ['js/motion.js', 'c4a5b6836b6c974c'],
  ['js/piece-of-day.js', 'f5979686d2bc11d2'],
  ['js/piece-view.js', '3ce224a018eaa57f'],
  ['js/quotes.js', '2b610ce5261fbca3'],
  ['js/refract.js', 'e26aae8c3e1da475'],
  ['js/saved-tips.js', 'a2f4ea1faf648811'],
  ['js/search.js', '4d65222ed02ae3c7'],
  ['js/spinner.js', 'c0758618589a99fa'],
  ['js/store.js', 'c0d36f34cb2c70ee'],
  ['js/tips.js', 'c5ac1a409354ca0a'],
  ['js/to-gallery.js', 'be8f0f3ca17d37a2'],
  ['js/todo.js', 'ae178bc582f89113'],
  ['js/ui.js', 'beaa13031971974e'],
  ['js/views/client.js', '27a0aae905d203ae'],
  ['js/views/clients.js', '5dadfd001270d7f5'],
  ['js/views/dashboard.js', '79ce38da305a6e4e'],
  ['js/views/finance.js', 'b21d1f9979853db5'],
  ['js/views/import.js', '730b181e549948dc'],
  ['js/views/invoice-list.js', '89e9bdbe5041771d'],
  ['js/views/invoice.js', '68709705e0eee316'],
  ['js/views/me.js', '4c2db58d2e25a54f'],
  ['js/views/order.js', 'bd7c327383b68911'],
  ['js/views/pieces.js', 'cf42c1d069aec9e4'],
  ['js/views/product.js', 'd2c3d577d007f1fc'],
  ['js/views/project-bits.js', 'fc4105ee253ca3f4'],
  ['js/views/project.js', '4a8318afb1c12804'],
  ['js/views/projects.js', '0696b5d9d7b8f83b'],
  ['js/views/settings.js', '56d771698af4222e'],
  ['js/views/shared.js', '1208121ca8cd846f'],
  ['js/views/studio-photos.js', 'ca50ab680c8d39b3'],
  ['js/website.js', '377dc2f154c27514'],
];
// FILES-END
const SCOPE = new URL('./', self.location).href;

// GitHub's servers keep copies of files for up to ten minutes and pay no attention to ?v=, so a release
// that follows another closely could be handed some of the old files. Every file is checked against the
// fingerprint written at release time; a stale one is fetched again a little later, and if it still
// isn't current the update waits for the next visit (the phone keeps the complete set it has).
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function current([f, want]) {
  for (let i = 0; i < 6; i++) {
    const res = await fetch(new Request(SCOPE + f + '?v=' + VERSION + (i ? '&t=' + Date.now() : ''), { cache: 'reload' }));
    if (!res.ok) throw new Error('missing ' + f);
    const got = hex(await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer())).slice(0, 16);
    if (!want || got === want) return [f, res];
    await wait(10000);
  }
  throw new Error('stale ' + f);
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const got = await Promise.all(FILES.map(current));   // all or nothing
  const c = await caches.open(CACHE);
  await Promise.all(got.map(([f, res]) => c.put(SCOPE + f + '?v=' + VERSION, res)));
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
