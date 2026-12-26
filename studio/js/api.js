// Talks to Supabase over plain HTTPS: password login, database functions (/rest/v1/rpc),
// and the private "studio" file bucket. No SDK needed; the same calls work in a
// Capacitor/Android build because they are ordinary fetch() requests.
import { CONFIG } from '../config.js';

const SESSION_KEY = 'studio.session.v1';
const BUCKET = 'studio';
let session = readSession();
let refreshing = null;
const listeners = new Set();

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
}
function writeSession(s) {
  if (!s) { forgetReads(); forgetSigned(); }
  session = s;
  try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch {}
  listeners.forEach((fn) => fn(s));
}

// the login service puts its reason in error_code, next to a plain status number
const why = (e) => String(e.raw?.error_code || e.code || '');
export class ApiError extends Error {
  constructor(message, { code, status, raw } = {}) { super(message); this.code = code; this.status = status; this.raw = raw; }
}

const FIELD_NAMES = {
  name: 'Name', amount: 'Amount', client_id: 'Client', direction: 'Money earned or spent', quantity: 'Quantity',
  occurred_on: 'Date', total_value: 'Order value', placed_on: 'Order date',
};
function friendly(body, status) {
  const code = body?.code || body?.error_code;
  const msg = body?.message || body?.msg || body?.error_description || '';
  if (status === 401 || code === 'PGRST301') return 'Your session has ended. Please log in again.';
  if (code === '42501') return 'You are not authorised to do that.';
  if (code === '23502') {
    const col = (msg.match(/column "([^"]+)"/) || [])[1];
    return `${FIELD_NAMES[col] || 'A required field'} is required.`;
  }
  if (code === '23503') return 'This is still linked to other records, so it can’t be removed.';
  if (code === '23505') return 'That already exists.';
  if (code === '23514') {
    if (/amount_check/.test(msg)) return 'Amount must be more than zero.';
    if (/name_check/.test(msg)) return 'Name is required.';
    if (/quantity_check/.test(msg)) return 'Quantity must be at least 1.';
    return /check constraint/.test(msg) ? 'Some values aren’t valid. Please check the form.' : msg;
  }
  if (code === '22P02' || code === '22007' || code === '22008') return 'A date or number isn’t in the right format.';
  if (code === 'P0002') return msg || 'That record no longer exists.';
  return msg || `Something went wrong (${status}).`;
}

async function request(path, { method = 'POST', body, headers = {}, auth = true, raw = false, retried = false } = {}) {
  if (!CONFIG.url) throw new ApiError('The studio is not connected to its database yet.');
  const h = { apikey: CONFIG.key, ...headers };
  if (auth) {
    const token = await accessToken();
    if (token) h.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined && !(body instanceof ArrayBuffer) && !(body instanceof Blob) && !h['Content-Type']) h['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(CONFIG.url + path, { method, headers: h, body: body === undefined ? undefined : (body instanceof ArrayBuffer || body instanceof Blob) ? body : JSON.stringify(body) });
  } catch (e) {
    throw new ApiError(navigator.onLine === false ? 'You’re offline. Check the connection and try again.' : 'Couldn’t reach the studio database. Please try again.', { code: 'network' });
  }
  if (res.status === 401 && auth && session?.refresh_token && !retried) {
    await refresh(true);
    return request(path, { method, body, headers, auth, raw, retried: true });
  }
  if (raw) return res;
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    if (res.status === 401 && auth) writeSession(null);
    throw new ApiError(friendly(data, res.status), { code: data?.code || data?.error_code, status: res.status, raw: data });
  }
  return data;
}

async function refresh(force = false) {
  if (!session?.refresh_token) return null;
  if (!force && session.expires_at * 1000 - Date.now() > 60_000) return session.access_token;
  refreshing ||= (async () => {
    try {
      const s = await request('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token }, auth: false });
      writeSession(s);
      return s.access_token;
    } catch (e) {
      if (e.code !== 'network') writeSession(null);
      throw e;
    } finally { refreshing = null; }
  })();
  return refreshing;
}
async function accessToken() {
  if (!session) return null;
  return refresh(false);
}

// ------------------------------------------------------------------ public API
// Money coming in, however it was recorded, gets a moment of celebration.
// Only new money: edits, undos and restores don't count.
function moneyIn(fn, args, r) {
  const rec = args?.rec || {};
  if (fn === 'save_record' && args.tbl === 'transactions' && !rec.id && r?.direction === 'in' && +r.amount > 0) return +r.amount;
  if (fn === 'invoice_payment') return +args.amount || -1;
  if (fn === 'invoice_status' && args.new_status === 'paid') return -1;
  if (fn === 'sell_piece') return (+args.qty || 1) * (+args.unit_price || 0) || -1;
  if (fn === 'todo_check' && args.done && /paid/i.test(r?.changed || '')) return -1;
  return 0;
}
// Deliveries get the same moment: an order marked delivered, or a delivery stage finished from a to-do.
function delivered(fn, args, r) {
  if (fn === 'save_order' && args.o?.status === 'delivered') return r?.order?.name || r?.name || 'Order';
  if (fn === 'todo_check' && args.done) { const m = /^([^;]*deliver[^;]*) marked done in ([^;]+)/i.exec(r?.changed || ''); if (m) return m[2]; }
  return null;
}
function noticeMoney(fn, args, r) {
  let amt = 0, what = null;
  try { amt = moneyIn(fn, args, r); what = delivered(fn, args, r); } catch { return; }
  if (what) { import('./confetti.js').then((m) => m.celebrate('Delivered', what)).catch(() => {}); return; }
  if (!amt) return;
  const text = amt > 0 ? '+ ₹' + amt.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '';
  import('./confetti.js').then((m) => m.celebrate(text)).catch(() => {});
}

// ------------------------------------------------------------------ instant pages
// A page seen before opens at once from its last copy, while a fresh copy loads; if anything changed the
// page quietly redraws. Any save, delete or other change clears every copy, so nothing stale shows after it.
// Copies are kept on this device (like the login) so the app opens straight to Today; logging out clears them.
const READS = new Set(['dashboard', 'todo_list', 'project_list', 'project_detail', 'client_list', 'client_detail', 'transaction_list',
  'product_list', 'product_detail', 'gallery', 'me_data', 'saved_tip_list', 'saved_piece_list', 'website_list', 'order_detail', 'lookups', 'note_list', 'studio_photos']);
const NEUTRAL = new Set(['claim_studio', 'schema_version', 'paths_in_use', 'export_all', 'transaction_get']);   // neither kept nor clearing
// stamped with the release, so an update never draws a page from data shaped for the old code
const READS_KEY = 'studio.reads.' + ((typeof document !== 'undefined' && document.querySelector('link[href*="studio.css"]')?.href.match(/v=(\d+)/)?.[1]) || '0');
const reads = new Map();          // key -> { json, at }
const inflight = new Map();       // key -> { gen, p }: a request on its way
let readsGen = 0;                 // bumped by every change, so a copy fetched before it is thrown away
let persistTimer;
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(READS_KEY) || '{}'))) reads.set(k, { json: v.json, at: 0 });   // always refreshed on open
  for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k?.startsWith('studio.reads.') && k !== READS_KEY) localStorage.removeItem(k); }
} catch {}
function persistReads() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const o = {};
      for (const [k, v] of reads) if (v.json.length < 400_000) o[k] = { json: v.json };
      localStorage.setItem(READS_KEY, JSON.stringify(o));
    } catch { try { localStorage.removeItem(READS_KEY); } catch {} }
  }, 400);
}
function forgetReads() { readsGen++; reads.clear(); clearTimeout(persistTimer); try { localStorage.removeItem(READS_KEY); } catch {} }
let staleTimer;
function pageChanged() { clearTimeout(staleTimer); staleTimer = setTimeout(() => api.onStale?.(), 50); }

async function readRpc(fn, args, quiet = false) {
  const key = fn + ':' + JSON.stringify(args);
  const have = reads.get(key);
  // one request at a time per page: a page opened while its data is already on the way (a touch on the
  // link started it) waits for that request instead of sending a second one
  const fetchFresh = () => {
    const gen = readsGen, going = inflight.get(key);
    if (going && going.gen === gen) return going.p;
    const p = (async () => {
      try {
        const r = await request(`/rest/v1/rpc/${fn}`, { body: args });
        const json = JSON.stringify(r ?? null);
        if (gen === readsGen) { reads.set(key, { json, at: Date.now() }); persistReads(); }
        return { r, json };
      } finally { if (inflight.get(key)?.p === p) inflight.delete(key); }
    })();
    inflight.set(key, { gen, p });
    return p;
  };
  if (quiet) { if (!have?.at || Date.now() - have.at > 3000) await fetchFresh(); return; }   // prefetch: keep a fresh copy, redraw nothing
  if (!have) return (await fetchFresh()).r;
  // shown from the copy; refresh it (at most every 3 s per page) and redraw only if something differs
  if (Date.now() - have.at > 3000 && !have.loading) {
    have.loading = true;
    fetchFresh().then(({ json }) => { if (json !== have.json) pageChanged(); }).catch(() => {}).finally(() => { have.loading = false; });
  }
  return JSON.parse(have.json);
}

export const api = {
  onStale: null,
  forgetReads,
  configured: () => Boolean(CONFIG.url && CONFIG.key),
  get session() { return session; },
  onAuth(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  async login(email, password) {
    try {
      const s = await request('/auth/v1/token?grant_type=password', { body: { email: email.trim(), password }, auth: false });
      writeSession(s);
      return s;
    } catch (e) {
      if (e.status === 400) throw new ApiError('That email and password don’t match.');
      throw e;
    }
  },
  // Emails a link for choosing a new password. The link comes back to this page (see takeRecovery).
  async forgotPassword(email) {
    const back = location.origin + location.pathname;
    try { await request(`/auth/v1/recover?redirect_to=${encodeURIComponent(back)}`, { body: { email: email.trim() }, auth: false }); }
    catch (e) {
      if (why(e) === 'email_address_not_authorized' || /not authori[sz]ed/i.test(e.raw?.msg || '')) throw new ApiError('Reset emails aren’t set up for this address yet. On a phone that’s still logged in, open Settings and tap Change password.', { code: e.code });
      if (e.status === 429) throw new ApiError('Too many reset emails just now. Please wait an hour and try again.', { code: e.code });
      throw e;
    }
  },
  // Sets a new password: with the one-time token from the emailed link, or for whoever is logged in.
  async setPassword(password, token) {
    try {
      const user = await request('/auth/v1/user', { method: 'PUT', body: { password }, ...(token ? { auth: false, headers: { Authorization: `Bearer ${token}` } } : {}) });
      if (token && user?.email) await api.login(user.email, password);   // straight in, no second form
    } catch (e) {
      if (why(e) === 'same_password') throw new ApiError('That’s the current password. Choose a different one.');
      if (why(e) === 'weak_password') throw new ApiError('That password is too easy to guess. Try a longer one.');
      if (/^(reauthentication_needed|current_password)/.test(why(e))) throw new ApiError('For safety, log out and in again first, then change the password.');
      if (token && (e.status === 401 || e.status === 403)) throw new ApiError('This link has expired. Ask for a new one.', { code: 'expired' });
      throw e;
    }
  },
  async logout() {
    try { await request('/auth/v1/logout', { body: {} }); } catch {}
    writeSession(null);
  },

  // Fetch a page's data ahead of time (kept as its copy) without redrawing the page on screen.
  prefetch: (fn, args = {}) => (READS.has(fn) ? readRpc(fn, args, true) : Promise.resolve()),
  rpc: async (fn, args = {}) => {
    if (READS.has(fn)) return readRpc(fn, args);
    const change = !NEUTRAL.has(fn);
    if (change) forgetReads();
    try {
      const r = await request(`/rest/v1/rpc/${fn}`, { body: args });
      noticeMoney(fn, args, r);
      return r;
    } finally { if (change) forgetReads(); }   // again after: a page that loaded meanwhile may hold the old data
  },
  save: (tbl, rec) => api.rpc('save_record', { tbl, rec }),
  remove: (tbl, id) => api.rpc('delete_record', { tbl, rid: String(id) }),
  restore: (tbl, id) => api.rpc('restore_record', { tbl, rid: String(id) }),

  // ------------------------------------------------ files
  async upload(path, data, type) {
    const buf = data instanceof ArrayBuffer ? data : await data.arrayBuffer();
    await request(`/storage/v1/object/${BUCKET}/${path}`, { body: buf, headers: { 'Content-Type': type, 'x-upsert': 'false', 'cache-control': 'max-age=31536000' } });
    return path;
  },
  async deleteFiles(paths) {
    const list = paths.filter(Boolean);
    if (list.length) await request(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: list } });
  },
  // Signed photo links last 3 days and are kept on this phone (like the login) and reused for 2½ of them.
  // The same link each time means the browser and the app's photo store find the photo already saved,
  // and no request is needed before a photo can start loading. Logging out forgets them.
  async signedUrls(paths) {
    const now = Date.now();
    const need = [...new Set(paths.filter((p) => p && !(signed.get(p)?.exp > now)))];
    if (need.length) {
      for (let i = 0; i < need.length; i += 100) {
        const chunk = need.slice(i, i + 100);
        const out = await request(`/storage/v1/object/sign/${BUCKET}`, { body: { expiresIn: 3 * 86400, paths: chunk } });
        for (const r of out || []) if (r.signedURL) signed.set(r.path, { url: CONFIG.url + '/storage/v1' + r.signedURL, exp: now + 2.5 * 86400_000 });
      }
      saveSigned();
    }
    const map = {};
    for (const p of paths) if (signed.get(p)) map[p] = signed.get(p).url;
    return map;
  },
};
const SIGNED_KEY = 'studio.signed.v1';
const signed = new Map();
try {
  const now = Date.now();
  for (const [p, v] of Object.entries(JSON.parse(localStorage.getItem(SIGNED_KEY) || '{}'))) if (v.exp > now) signed.set(p, v);
} catch {}
let signedTimer;
function saveSigned() {
  clearTimeout(signedTimer);
  signedTimer = setTimeout(() => {
    try {
      const now = Date.now(), o = {};
      [...signed].filter(([, v]) => v.exp > now).slice(-1500).forEach(([p, v]) => (o[p] = v));
      localStorage.setItem(SIGNED_KEY, JSON.stringify(o));
    } catch {}
  }, 300);
}
function forgetSigned() {
  signed.clear(); clearTimeout(signedTimer);
  try { localStorage.removeItem(SIGNED_KEY); } catch {}
  try { caches.delete('studio-photos'); } catch {}
}

// Batches every <img> that needs a signed URL in the same tick into one request.
let pending = new Map();
let timer = null;
export function signedSrc(path) {
  if (!path) return Promise.resolve(null);
  const hit = signed.get(path);
  if (hit && hit.exp > Date.now()) return Promise.resolve(hit.url);
  return new Promise((resolve) => {
    if (!pending.has(path)) pending.set(path, []);
    pending.get(path).push(resolve);
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const batch = pending; pending = new Map();
      let map = {};
      try { map = await api.signedUrls([...batch.keys()]); } catch {}
      for (const [p, fns] of batch) fns.forEach((fn) => fn(map[p] || null));
    }, 0);
  });
}
