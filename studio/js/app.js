// Studio Manager – boot, login, layout and routing (hash routes work on GitHub Pages and in an APK).
import { calm, springAt, bounce, leavePage, arrivePage, GLIDE as SLIDE } from './motion.js';
import { bendGlass } from './refract.js';
import { api } from './api.js';
import { store } from './store.js';
import { h, clear, field, input, toast, toastError, sheet, closeAllSheets, errorBox } from './ui.js';
import { icon, brandMark, tabIcon } from './icons.js';
import { unmountBackdrop } from './backdrop.js';
import { startDepth } from './depth.js';
import { startBars } from './bars.js';

const root = document.getElementById('root');

const NAV = [
  { path: '', label: 'Today', icon: 'home', glaze: 'cobalt' },
  { path: 'projects', label: 'Projects', icon: 'projects', glaze: 'turquoise' },
  { path: 'finance', label: 'Finance', icon: 'finance', glaze: 'jade' },
  { path: 'pieces', label: 'Pieces', icon: 'inventory', glaze: 'chun' },
  { path: 'clients', label: 'Clients', icon: 'clients', glaze: 'copper' },
  { path: 'me', label: 'Me', icon: 'me', glaze: 'honey' },
];
const MOBILE_NAV = ['', 'projects', 'finance', 'pieces', 'clients', 'me'];

const ROUTES = [
  [/^$/, () => import('./views/dashboard.js')],
  [/^projects$/, () => import('./views/projects.js')],
  [/^projects\/([\w-]+)$/, () => import('./views/project.js')],
  [/^finance$/, () => import('./views/finance.js')],
  [/^(?:pieces|inventory|gallery)$/, () => import('./views/pieces.js')],
  [/^inventory\/([\w-]+)$/, () => import('./views/product.js')],
  [/^clients$/, () => import('./views/clients.js')],
  [/^clients\/([\w-]+)$/, () => import('./views/client.js')],
  [/^orders\/([\w-]+)$/, () => import('./views/order.js')],
  [/^settings$/, () => import('./views/settings.js')],
  [/^me$/, () => import('./views/me.js')],
  [/^me\/invoices\/([\w-]+)$/, () => import('./views/invoice.js')],
  [/^import\/([\w-]+)$/, () => import('./views/import.js')],
];

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = raw.split('?');
  return { path: path.replace(/\/$/, ''), query: Object.fromEntries(new URLSearchParams(qs)) };
}
export const go = (path) => { location.hash = '#/' + path; };

// ------------------------------------------------------------------ screens before the app
function setupScreen() {
  clear(root, h('main', { class: 'login' }, h('div', { class: 'login-card' }, brandMark(),
    h('h1', null, 'Studio isn’t connected yet'),
    h('p', null, 'Add the Supabase project address and publishable key to studio/config.js, then reload this page. The steps are in studio/README.md.'))));
}

function loginScreen(message) {
  const email = input({ type: 'email', autocomplete: 'username', inputmode: 'email', autofocus: true, required: true });
  const pw = input({ type: 'password', autocomplete: 'current-password', required: true });
  const err = h('div', { class: 'errmsg', role: 'alert' }, message || '');
  const btn = h('button', { class: 'btn primary block', type: 'submit', style: { height: '52px', marginTop: '8px' } }, 'Log in');
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    btn.disabled = true; btn.textContent = 'Logging in…'; err.textContent = '';
    try { await api.login(email.value, pw.value); await start(); }
    catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = 'Log in'; }
  } }, field('Email', email), field('Password', pw), err, btn,
    h('button', { class: 'btn ghost block login-link', type: 'button', onclick: () => forgotScreen(email.value) }, 'Forgot password?'));
  clear(root, h('main', { class: 'login' }, h('div', { class: 'login-card page-enter' }, brandMark(),
    h('h1', null, 'Parul Sao Studio'), h('p', null, 'Log in to manage projects, money and pieces.'), form)));
}

const loginCard = (...kids) => clear(root, h('main', { class: 'login' }, h('div', { class: 'login-card page-enter' }, brandMark(), ...kids)));

function forgotScreen(was = '', message = '') {
  const email = input({ type: 'email', autocomplete: 'username', inputmode: 'email', required: true, value: was });
  const err = h('div', { class: 'errmsg', role: 'alert' }, message);
  const btn = h('button', { class: 'btn primary block', type: 'submit', style: { height: '52px', marginTop: '8px' } }, 'Email me a link');
  const back = h('button', { class: 'btn ghost block login-link', type: 'button', onclick: () => loginScreen() }, 'Back to log in');
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    btn.disabled = true; btn.textContent = 'Sending…'; err.textContent = '';
    try {
      await api.forgotPassword(email.value);
      loginCard(h('h1', null, 'Check your email'), h('p', null, `If ${email.value.trim()} has a login here, a link to choose a new password is on its way. It can take a few minutes, so look in Spam too.`), back);
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = 'Email me a link'; }
  } }, field('Email', email), err, btn, back);
  loginCard(h('h1', null, 'Forgot password?'), h('p', null, 'Enter the email you log in with. We’ll send a link to choose a new password.'), form);
}

// The emailed link opens the studio with a one-time token after the #. It is taken out of the address at once.
function takeRecovery() {
  const q = new URLSearchParams(location.hash.slice(1));
  const token = q.get('type') === 'recovery' ? q.get('access_token') : null, failed = q.has('error_code') || q.has('error_description');
  if (!token && !failed) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return { token };
}
async function recoveryScreen({ token }) {
  if (!token) return forgotScreen('', 'That link has expired or was already used. Ask for a new one.');
  const { passwordForm } = await import('./forms/password.js');
  loginCard(h('h1', null, 'New password'), h('p', null, 'Choose a new password for the studio.'),
    passwordForm({ token, big: true, onDone: start, onExpired: (msg) => forgotScreen('', msg) }));
}

function notMemberScreen() {
  clear(root, h('main', { class: 'login' }, h('div', { class: 'login-card' }, brandMark(),
    h('h1', null, 'This login has no studio access'),
    h('p', null, 'Ask the studio owner to add this email as a member, then log in again.'),
    h('button', { class: 'btn block', onclick: async () => { await api.logout(); loginScreen(); } }, 'Log out'))));
}

// The database version this app needs. Bump with every schema.sql change the app depends on.
const NEEDS_SCHEMA = 39;
const SCHEMA_URL = 'https://github.com/ritwikdasgupta2805-max/ritwiksportfolio/blob/main/studio/supabase/schema.sql';
const SQL_EDITOR_URL = 'https://supabase.com/dashboard/project/tsubzipfqfvuglduymqn/sql/new';
// Three steps in one card: copy, open Supabase, paste and run. Each ticks off as it's done.
function updateScreen(have) {
  const row = (n, title, sub, action) => {
    const el = h('li', { class: 'upd-step' },
      h('span', { class: 'upd-n' }, h('span', { class: 'num' }, String(n)), icon('check')),
      h('div', { class: 'upd-txt' }, h('b', null, title), h('span', null, sub)),
      action || '');
    return el;
  };
  const done = (li) => li.classList.add('done');
  const copyBtn = h('button', { class: 'btn primary sm upd-act' }, 'Copy');
  const openBtn = h('a', { class: 'btn sm upd-act', href: SQL_EDITOR_URL, target: '_blank', rel: 'noopener' }, 'Open', icon('out'));
  const s1 = row(1, 'Copy the update', 'All of it, in one tap', copyBtn);
  const s2 = row(2, 'Open Supabase', 'SQL Editor, new query', openBtn);
  const s3 = row(3, 'Paste and tap Run', 'It should say Success');
  copyBtn.onclick = () => copyUpdate().then((ok) => {
    if (!ok) return;
    done(s1); copyBtn.textContent = 'Copied';
    copyBtn.classList.remove('primary'); openBtn.classList.add('primary');   // the next thing to tap
  });
  const check = h('button', { class: 'btn block upd-check', onclick: start }, 'I’ve run it, check again');
  openBtn.addEventListener('click', () => { done(s2); openBtn.classList.remove('primary'); check.classList.add('primary'); });
  clear(root, h('main', { class: 'login upd' }, h('div', { class: 'login-card update-card' }, brandMark(),
    h('span', { class: 'upd-ver' }, `Database ${have || 'old'}`, icon('right'), String(NEEDS_SCHEMA)),
    h('h1', null, 'Update the database'),
    h('p', { class: 'upd-lead' }, 'This version of the app needs it. It takes a minute, and all your records stay as they are.'),
    h('ol', { class: 'upd-steps' }, s1, s2, s3),
    check,
    h('div', { class: 'upd-foot' },
      h('a', { href: SCHEMA_URL, target: '_blank', rel: 'noopener' }, 'Copy from GitHub instead'),
      h('button', { class: 'link-btn', onclick: () => { skipSchemaCheck = true; start(); } }, 'Continue anyway')))));
}
let skipSchemaCheck = false;
// Copies the whole schema.sql in one tap, so nobody has to select a very long page on a phone.
async function copyUpdate() {
  const text = () => fetch('./supabase/schema.sql', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('Couldn’t load the update. Check the connection and try again.'); return r.text(); });
  try {
    // Safari and Chrome on iPhone only allow copying straight from the tap, so hand over the text as it loads
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text().then((t) => new Blob([t], { type: 'text/plain' })) })]);
    } else await navigator.clipboard.writeText(await text());
    toast('Copied. Now open Supabase and paste it into the new query.');
    return true;
  } catch (e) { toastError(e); return false; }
}
// The database's version: a number, 0 when it has no version yet, or null when it couldn't be checked.
async function schemaVersion() {
  if (skipSchemaCheck) return NEEDS_SCHEMA;
  try { return (await api.rpc('schema_version')) || 0; }
  catch (e) { return /PGRST202|42883/.test(e.code || '') || /schema_version/.test(e.message || '') ? 0 : null; }   // offline: don't block
}
async function schemaOk(v) {
  if (v === undefined) v = await schemaVersion();
  if (v == null || v >= NEEDS_SCHEMA) return true;
  updateScreen(v); return false;
}

// ------------------------------------------------------------------ layout
let main, fab, bottomNav, currentSection = '', sideLinks = [], bottomLinks = [];
// What the phone's + button adds on each list page (Today opens the full menu).
const FAB_ACTION = {
  projects: () => import('./forms/project.js').then((m) => m.openProjectForm()),
  finance: () => import('./forms/transaction.js').then((m) => m.openTransactionForm()),
  pieces: () => import('./forms/product.js').then((m) => m.openProductForm()),
  clients: () => import('./forms/client.js').then((m) => m.openClientForm()),
  me: () => import('./views/me.js').then((m) => m.fab()),
};
// A detail page can give the + button its own job (e.g. a client page: new order, project or payment for that
// client, depending on the open tab). Cleared on every route change; the + is hidden on detail pages without one.
let pageFab = null;
export function setPageFab(fn, glaze = null) {
  pageFab = fn;
  fab?.classList.toggle('hidden', !fn);
  // the + takes the colour of what it adds (e.g. jade for a payment, turquoise for a project)
  if (glaze) fab?.style.setProperty('--glaze', `var(--g-${glaze})`); else fab?.style.removeProperty('--glaze');
}
function layout() {
  const link = (n, cls) => h('a', { href: '#/' + n.path, dataset: { path: n.path }, class: cls }, tabIcon(n.icon), h('span', null, n.label));
  const sideLink = (n) => h('a', { href: '#/' + n.path, dataset: { path: n.path } },
    h('span', { class: 'ni', style: { '--c': `var(--g-${n.glaze})` } }, icon(n.icon, '', true)), h('span', null, n.label));
  sideLinks = NAV.map(sideLink);
  bottomLinks = NAV.filter((n) => MOBILE_NAV.includes(n.path)).map((n) => link(n));
  main = h('main', { class: 'main', id: 'main' });
  startDepth(); startBars();
  fab = h('button', { class: 'fab', 'aria-label': 'Add new', onclick: () => (pageFab || FAB_ACTION[currentSection] || (() => quickAdd(fab)))() }, icon('plus'));
  bottomNav = h('nav', { class: 'bottom-nav', 'aria-label': 'Main' }, navLens(), h('i', { class: 'bn-edge', 'aria-hidden': 'true' }), bottomLinks);
  bottomNav.style.setProperty('--n', bottomLinks.length); lensAt = -1; ride = null;
  bendGlass(bottomNav);
  clear(root, h('div', { class: 'app' },
    h('aside', { class: 'side' },
      h('a', { class: 'brand', href: '#/' }, brandMark()),
      h('nav', null, sideLinks),
      h('div', { class: 'side-foot' }, h('nav', null, sideLink({ path: 'settings', label: 'Settings', icon: 'settings', glaze: 'midnight' })))),
    main,
    bottomNav,
    fab));
  sideLinks.push(root.querySelector('.side-foot a'));
}

// The lens is a small window: inside it lie one sheet of colour per tab, and a white copy of the icon row that stays still
// while the window passes over it. So icons turn white exactly where the lens is, and the colour melts from tab to tab on the way.
function navLens() {
  const tabs = NAV.filter((n) => MOBILE_NAV.includes(n.path));
  return h('i', { class: 'bn-lens', 'aria-hidden': 'true' },
    // green to purple goes by way of blue: mixed straight they turn grey halfway
    tabs.flatMap((n, i) => [...(n.path === 'pieces' ? [[i - 0.5, '#2F7BFF']] : []), [i, `var(--g-${n.glaze})`]])
      .map(([at, c]) => h('i', { class: 'bn-col', dataset: { at }, style: { '--c': c } })),
    h('i', { class: 'bn-row on' }, tabs.map((n) => tabIcon(n.icon))));
}
// Slides it to tab number `at` on a soft spring. Only transforms and opacity move, so the phone's graphics chip can run it
// while the page is being built. Returns the direction moved (-1 left, 1 right), or 0 when nothing slid.
let lensAt = -1, ride = null;   // ride: the slide in progress, to carry its place and speed into the next one
const MELT = 8;    // the colour follows a little behind the lens, so the change can be seen
function moveLens(at) {
  if (!bottomNav) return 0;
  const lens = bottomNav.firstChild, cols = [...lens.querySelectorAll('.bn-col')], row = lens.lastChild, was = lensAt;
  bottomNav.classList.toggle('none', at < 0);
  lensAt = at;
  if (at < 0 || at === was) return 0;
  const w = lens.offsetWidth, hh = lens.offsetHeight / 2;
  const t = ride ? (ride.runs[0].currentTime || 0) / 1000 : 0, mid = ride && ride.w === w && t < SLIDE;
  const now = mid ? springAt(ride.gap, ride.v, t, ride.damp) : { x: 0, v: 0 }, hue = mid ? springAt(ride.hueGap, ride.hueV, t, 0.9, MELT) : { x: 0, v: 0 };
  ride?.runs.forEach((a) => a.cancel()); ride = null;
  bottomNav.style.setProperty('--i', at);
  const stop = cols.map((c) => +c.dataset.at);
  cols.forEach((c, j) => { c.style.opacity = stop[j] <= at ? 1 : 0; });   // each sheet covers the ones before it
  if (was < 0 || !w || calm()) return 0;
  const go = { w, gap: (was - at) * w + now.x, v: now.v, hueGap: was - at + hue.x, hueV: hue.v }, N = 64;
  go.damp = bounce(go.gap, at === 0 || at === bottomLinks.length - 1 ? 4 : 7);   // less at the ends, so it stays inside the bar
  const at60 = Array.from({ length: N + 1 }, (_, i) => {
    const s = (i / N) * SLIDE, end = i === N, p = end ? { x: 0, v: 0 } : springAt(go.gap, go.v, s, go.damp), c = end ? 0 : springAt(go.hueGap, go.hueV, s, 0.9, MELT).x;
    const stretch = 1 - Math.exp(-Math.abs(p.v) / (w * 11));
    return { x: at * w + p.x, sx: 1 + stretch * 0.34, sy: 1 + stretch * 0.07, hue: at + c };
  });
  const slide = (el, frames) => el.animate(frames, { duration: SLIDE * 1000 });
  go.runs = [
    slide(lens, at60.map((f) => ({ transform: `translateX(${f.x.toFixed(2)}px) scale(${f.sx.toFixed(4)}, ${f.sy.toFixed(4)})` }))),
    // the opposite of the lens's own move, so the icons keep their place and shape
    slide(row, at60.map((f) => ({ transform: `translate(${(w / 2 - (f.x + w / 2) / f.sx).toFixed(2)}px, ${(hh - hh / f.sy).toFixed(2)}px) scale(${(1 / f.sx).toFixed(4)}, ${(1 / f.sy).toFixed(4)})` }))),
    ...cols.slice(1).map((c, j) => slide(c, at60.map((f) => ({ opacity: Math.max(0, Math.min(1, (f.hue - stop[j]) / (stop[j + 1] - stop[j]))).toFixed(3) })))),
  ];
  row.children[at].animate([{ transform: 'scale(.78)' }, { transform: 'scale(1.18)', offset: 0.42 }, { transform: 'scale(.95)', offset: 0.7 }, { transform: 'none' }],
    { duration: 560, delay: 90, easing: 'ease-in-out', fill: 'backwards' });   // the icon pops as the lens lands on it
  ride = go;
  return Math.sign(at - was);
}
export function quickAdd(fab) {
  // each icon wears the colour of the tab where that thing lives
  const TAB_GLAZE = { check: 'honey', idea: 'honey', kiln: 'honey', invoice: 'jade', finance: 'jade', projects: 'turquoise', inventory: 'chun', clients: 'copper' };
  const opt = (ic, title, sub, fn) => h('button', { onclick: () => { s.close(); setTimeout(fn, 60); } },
    h('span', { class: 'qi', style: TAB_GLAZE[ic] ? { '--qi': `var(--g-${TAB_GLAZE[ic]})` } : null }, icon(ic, '', true)), h('span', null, h('b', null, title), h('small', null, sub)));
  fab?.classList.add('open');
  const s = sheet({
    title: 'Add new',
    onClose: () => fab?.classList.remove('open'),
    body: h('div', { class: 'quick' },
      opt('check', 'To-do', 'Something to remember to do', async () => (await import('./forms/todo.js')).openTodoForm()),
      opt('idea', 'Idea', 'A note, sketch or photo to keep', async () => (await import('./forms/note.js')).openNoteForm(null, { onSaved: () => toast('Saved to Me \u2192 Ideas') })),
      opt('finance', 'Transaction', 'Money earned or spent', async () => (await import('./forms/transaction.js')).openTransactionForm()),
      opt('kiln', 'Firing', 'Record a kiln firing', async () => (await import('./forms/firing.js')).openFiringForm()),
      opt('invoice', 'Invoice', 'Bill a client, as PDF or JPG', async () => (await import('./forms/invoice.js')).openInvoiceForm()),
      opt('projects', 'Project', 'Small, bulk or art, from brief to dispatch', async () => (await import('./forms/project.js')).openProjectForm()),
      opt('inventory', 'Piece', 'Something the studio made, with photos', async () => (await import('./forms/product.js')).openProductForm()),
      opt('clients', 'Client', 'Name, phone and address', async () => (await import('./forms/client.js')).openClientForm())),
  });
}

// ------------------------------------------------------------------ router
let renderToken = 0;
const trail = [];
function goingWay(path) {
  const here = trail[trail.length - 1];
  if (path === here) return 0;
  if (trail[trail.length - 2] === path) { trail.pop(); return -1; }
  trail.push(path); if (trail.length > 40) trail.shift();
  return here == null ? 0 : depthOf(path) >= depthOf(here) ? 1 : -1;
}
let restAt = 0;                 // when the page now arriving will have settled
const depthOf = (p) => (p ? p.split('/').length : 0) + (p === 'settings' ? 1 : 0);
async function route({ animate = true } = {}) {
  if (!main) return;                                     // on the login or update screen there is no page to draw
  const { path, query } = parseHash();
  const raw = path.split('/')[0];
  const section = ['inventory', 'gallery'].includes(raw) ? 'pieces' : path.startsWith('me/invoices') ? 'finance' : raw;   // an invoice belongs to Finance
  // the glass lens slides under the open tab (none on Settings)
  const slide = moveLens(bottomLinks.findIndex((a) => a.dataset.path === section));
  const token = ++renderToken, before = trail[trail.length - 1], went = goingWay(path);
  // between tabs a page comes from the side the lens is heading to; a card opens towards you, and going back settles down again
  const step = before == null || !went ? 0 : Math.sign(Math.min(depthOf(path), 9) - depthOf(before));
  const way = step && (path.includes('/') || before.includes('/') || [path, before].includes('settings')) ? { zoom: step } : { side: slide || went };
  currentSection = section;
  document.body.dataset.section = section;
  if (path !== '') unmountBackdrop();
  pageFab = null; fab?.style.removeProperty('--glaze');
  if (!path.startsWith('clients/')) import('./views/client.js').then((m) => m.forgetTab?.()).catch(() => {});
  fab?.classList.toggle('hidden', path.includes('/') || section === 'settings');
  [...sideLinks, ...bottomLinks].forEach((a) => {
    const p = a.dataset.path;
    a.classList.toggle('on', p === section);
  });
  const hit = ROUTES.find(([re]) => re.test(path));
  const page = h('div', { class: 'page' + (animate ? ' page-enter' : '') });
  if (!hit) { clear(main, clear(page, errorBox('That page doesn’t exist.'))); return; }
  const params = path.match(hit[0]).slice(1);
  try {
    const mod = await hit[1]();
    if (token !== renderToken || !main) return;
    if (animate) {
      const ghost = went ? leavePage(main.querySelector('.page:not(.page-going)'), way) : () => {};
      clear(main, page); window.scrollTo(0, 0); ghost(); arrivePage(page, way); restAt = performance.now() + 560;
    }
    else { const old = main.querySelector('.page'); page.style.minHeight = (old?.offsetHeight || 0) + 'px'; }
    await mod.render(page, params, query);
    if (token !== renderToken || !main) return;
    if (!animate) { clear(main, page); requestAnimationFrame(() => (page.style.minHeight = '')); }
    const title = page.querySelector('h1')?.textContent;
    document.title = title ? `${title} – Studio` : 'Studio';
  } catch (e) {
    if (token !== renderToken || !main) return;
    console.error(e);
    clear(main, clear(page, errorBox(e)));
  }
}

// ------------------------------------------------------------------ start
async function start() {
  if (!api.configured()) return setupScreen();
  const link = takeRecovery();
  if (link) return recoveryScreen(link);
  if (!api.session) return loginScreen();
  // Opened before on this phone with the checks passed: draw Today straight away from the copies kept
  // on the phone, and run the membership and database checks behind it. Only if one fails does the
  // screen change. First open (or after an update that needs a newer database) waits for the checks.
  if (wasOk() >= NEEDS_SCHEMA) {
    open();
    checks().then((ok) => { if (!ok) { main = null; closeAllSheets(); } }).catch(() => {});   // offline: keep going
    return;
  }
  try { if (!(await checks())) return; }
  catch (e) {
    if (!api.session) return loginScreen(e.message);
    clear(root, h('main', { class: 'login' }, h('div', { class: 'login-card' }, brandMark(), h('h1', null, 'Can’t open the studio'),
      h('p', null, e.message), h('button', { class: 'btn primary block', onclick: start }, 'Try again'))));
    return;
  }
  open();
}
const OK_KEY = 'studio.ok.v1';
const userId = () => api.session?.user?.id || '';
function wasOk() { try { const o = JSON.parse(localStorage.getItem(OK_KEY) || 'null'); return o?.user === userId() ? o.schema : 0; } catch { return 0; } }
function rememberOk(v) { try { v ? localStorage.setItem(OK_KEY, JSON.stringify({ user: userId(), schema: v })) : localStorage.removeItem(OK_KEY); } catch {} }
// true when this person is a member and the database is new enough; otherwise shows the right screen
async function checks() {
  let [r, v] = await Promise.all([api.rpc('claim_studio'), schemaVersion()]);   // both at once
  if (!r?.member) { rememberOk(0); notMemberScreen(); return false; }
  if (v != null && v < NEEDS_SCHEMA) v = await schemaVersion();   // a brand-new member's first check can run before they're in
  if (!(await schemaOk(v))) { rememberOk(0); return false; }
  if (v != null) rememberOk(v);
  return true;
}
function open() {
  layout();
  store.rerender = () => route({ animate: false });
  // fresher data may arrive while the page is still moving, or while searching: it waits, so nothing is cut short or closed
  api.onStale = () => { const left = main?.querySelector('.search-drop.on') ? 1500 : restAt - performance.now(); if (left > 0) setTimeout(api.onStale, left); else store.rerender?.(); };
  store.lookups().catch(() => {});
  route().then(warmUp);
}
// Once Today is on screen and the phone is idle, quietly fetch the other tabs' pages and data, so the
// first tap on each opens at once.
let warmed = false;
function warmUp() {
  if (warmed) return; warmed = true;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  idle(() => {
    if (navigator.connection?.saveData) return;
    ['./views/projects.js', './views/clients.js', './views/finance.js', './views/pieces.js', './views/me.js', './views/project.js', './views/client.js']
      .forEach((m) => import(m).catch(() => {}));
    const calls = [['project_list'], ['client_list'], ['transaction_list', { include_deleted: true }], ['me_data'], ['note_list'], ['product_list'], ['gallery'], ['website_list'], ['studio_photos']];
    (async () => { for (const [fn, a] of calls) { if (!main) return; await api.prefetch(fn, a || {}).catch(() => {}); }
      import('./views/pieces.js').then((m) => m.warm()).catch(() => {}); })();
  }, { timeout: 3000 });
}

window.addEventListener('hashchange', () => { if (main) { closeAllSheets(); route(); } });
// A finger touching a link to a project, client, order or piece starts fetching that page's data
// straight away: by the time the tap ends (100–300 ms later) it has often arrived.
const DETAIL = [[/^#\/projects\/([\w-]{36})$/, 'project_detail', 'pid'], [/^#\/clients\/([\w-]{36})$/, 'client_detail', 'cid'],
  [/^#\/orders\/([\w-]{36})$/, 'order_detail', 'oid'], [/^#\/inventory\/([\w-]{36})$/, 'product_detail', 'pid']];
document.addEventListener('pointerdown', (e) => {
  const a = e.target.closest?.('a[href^="#/"]'); if (!a || !main) return;
  const href = a.getAttribute('href');
  for (const [re, fn, arg] of DETAIL) { const m = href.match(re); if (m) { api.prefetch(fn, { [arg]: m[1] }).catch(() => {}); return; } }
}, { passive: true, capture: true });
api.onAuth((s) => { if (!s) rememberOk(0); if (!s && main) { main = null; closeAllSheets(); loginScreen('Your session has ended. Please log in again.'); } });
window.addEventListener('unhandledrejection', (e) => { if (e.reason?.message) toastError(e.reason); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadWorker = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js').then((reg) => {
    // look for a new release whenever the app comes back to the front
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  // a new release has taken over: reload into it when nothing is open (never mid-form)
  let pending = false;
  const reloadIfIdle = () => { if (pending && !document.querySelector('.sheet.on')) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadWorker) return; pending = true; reloadIfIdle(); });
  window.addEventListener('hashchange', reloadIfIdle);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') reloadIfIdle(); });
}
start();
