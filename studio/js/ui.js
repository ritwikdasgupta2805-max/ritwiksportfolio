// Small UI toolkit: element builder, formatting, sheets, toasts, form controls.
import { fold, glide, glideOn } from './motion.js';
import { icon } from './icons.js';
import { signedSrc } from './api.js';

// ------------------------------------------------------------------ elements
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && k !== 'list' && k !== 'form' && typeof v !== 'string') el[k] = v;
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const clear = (el, ...kids) => { el.replaceChildren(); append(el, kids); return el; };
// Like el.append, but skips false/null so conditional pieces never print "false".
export const put = (el, ...kids) => { append(el, kids); return el; };
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const esc = (s) => String(s ?? '');

// ------------------------------------------------------------------ money (integer paise; never floats)
export function paise(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return Math.round(v * 100);
  const s = String(v).replace(/[,₹\s]/g, '');
  if (!/^-?\d*(\.\d{0,2})?$/.test(s) || s === '' || s === '-') return NaN;
  const neg = s.startsWith('-');
  const [r, d = ''] = s.replace('-', '').split('.');
  const p = (+r || 0) * 100 + +(d + '00').slice(0, 2);
  return neg ? -p : p;
}
export const toRupeeString = (p) => `${p < 0 ? '-' : ''}${Math.trunc(Math.abs(p) / 100)}.${String(Math.abs(p) % 100).padStart(2, '0')}`;
const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
// "+₹500" for money in, "−₹500" for money out; a reversal (negative amount) shows the opposite sign.
export function txSigned(direction, p) {
  const out = direction === 'out';
  return ((p < 0) !== out ? '−' : '+') + inr(Math.abs(p));
}
export function inr(p, { sign = false, compact = false } = {}) {
  if (p == null || Number.isNaN(p)) return '–';
  p = Math.round(p);
  const neg = p < 0; const a = Math.abs(p);
  let body;
  if (compact && a >= 100_000_00) body = (a / 100_000_00).toFixed(a >= 1_000_000_00 ? 0 : 1).replace(/\.0$/, '') + 'L';
  else if (compact && a >= 1000_00) body = (a / 1000_00).toFixed(a >= 10_000_00 ? 0 : 1).replace(/\.0$/, '') + 'k';
  else body = nf0.format(Math.trunc(a / 100)) + (a % 100 ? '.' + String(a % 100).padStart(2, '0') : '');
  return `${neg ? '−' : sign && p > 0 ? '+' : ''}₹${body}`;
}
export const pct = (n) => `${Math.round(n)}%`;

// ------------------------------------------------------------------ dates (studio time = India)
const TZ = 'Asia/Kolkata';
// India has one time zone and no daylight saving, so India time is simply UTC + 5:30.
// Working from the offset (rather than the phone's own zone) keeps dates and greetings right anywhere.
const IST_MS = 5.5 * 3600 * 1000;
export const istNow = () => new Date(Date.now() + IST_MS); // read with getUTC… methods
export function todayISO(offsetDays = 0) {
  return new Date(Date.now() + IST_MS + offsetDays * 864e5).toISOString().slice(0, 10);
}
export function partOfDay() {
  const hr = istNow().getUTCHours();
  return hr >= 5 && hr < 12 ? 'morning' : hr >= 12 && hr < 17 ? 'afternoon' : hr >= 17 && hr < 23 ? 'evening' : 'night';
}
export function greeting() {
  return { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Hello, night owl' }[partOfDay()];
}
// What Today says when nothing is waiting: an invitation, not a dismissal.
export function freeLine() {
  return {
    morning: 'You’re all caught up. What’s on the wheel today?',
    afternoon: 'You’re all caught up. What are you working on?',
    evening: 'You’re all caught up. Anything from today to note down?',
    night: 'You’re all caught up. Jot it down before you sleep.',
  }[partOfDay()];
}
const dOnly = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const daysBetween = (a, b) => Math.round((dOnly(b) - dOnly(a)) / 864e5);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function fmtDate(iso, { year } = {}) {
  if (!iso) return '';
  const d = dOnly(iso);
  // Indian style, everywhere: dd/mm/yy
  const two = (n) => String(n).padStart(2, '0');
  return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${two(d.getUTCFullYear() % 100)}`;
}
export function fmtDateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const time = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${fmtDate(date)}, ${time}`;
}
export const isoOfTs = (ts) => ts ? new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts)) : null;
export function relDay(iso) {
  if (!iso) return '';
  const n = daysBetween(todayISO(), iso);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return `In ${n} days`;
  if (n < -1 && n > -7) return `${-n} days ago`;
  return fmtDate(iso);
}
export function dueText(iso) {
  if (!iso) return '';
  const n = daysBetween(todayISO(), iso);
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} overdue`;
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  return `Due in ${n} days`;
}

// ------------------------------------------------------------------ phone
export function fmtPhone(p) {
  if (!p) return '';
  const m = p.match(/^\+91(\d{5})(\d{5})$/);
  return m ? `+91 ${m[1]} ${m[2]}` : p;
}
export const telHref = (p) => `tel:${p}`;
export const waHref = (p) => `https://wa.me/${String(p).replace(/\D/g, '')}`;

// ------------------------------------------------------------------ images from the private bucket
export function simg(path, { alt = '', cls = '', onclick, fallback, now = false } = {}) {
  const im = h('img', { alt, class: cls, loading: now ? 'eager' : 'lazy', decoding: 'async', onclick });   // now: on the first screen, fetched straight away
  if (!path) { if (fallback) return fallback; im.style.visibility = 'hidden'; return im; }
  signedSrc(path).then((url) => { if (url) { im.src = url; im.addEventListener('load', () => im.classList.add('loaded'), { once: true }); } });
  return im;
}

// ------------------------------------------------------------------ toasts
let toastBox;
// Only messages that need you show on screen: errors, an Undo, or instructions (show: true).
// Plain "Saved" or "Added" confirmations stay quiet: the screen already shows the change, and a
// screen reader still hears them.
export function toast(msg, { undo, error, show, ms = 3800 } = {}) {
  toastBox ||= document.body.appendChild(h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }));
  const quiet = !undo && !error && !show;
  const t = h('div', { class: 'toast' + (error ? ' error' : '') + (quiet ? ' quiet' : '') },
    h('span', { class: 'tick' }, icon(error ? 'x' : 'check')),
    h('span', { class: 'grow' }, msg),
    undo && h('button', { onclick: async () => { dismiss(); await undo(); } }, 'Undo'));
  const dismiss = () => { if (t.classList.contains('out-anim')) return; t.classList.add('out-anim'); setTimeout(() => t.remove(), 260); };
  t._dismiss = dismiss;
  // one message on screen at a time: a new one replaces whatever is showing
  if (!quiet) for (const old of toastBox.querySelectorAll('.toast:not(.quiet)')) (old._dismiss ? old._dismiss() : old.remove());
  toastBox.append(t);
  setTimeout(dismiss, undo ? 6500 : ms);
}
export const toastError = (e) => toast(e?.message || String(e), { error: true, ms: 6000 });

// ------------------------------------------------------------------ sheets
const stack = [];
const ignorePop = [];
window.addEventListener('popstate', () => { if (ignorePop.length) { ignorePop.shift()(); return; } const top = stack[stack.length - 1]; if (top && !top.closing) top.close(true); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });

// Phone bottom sheets close with a swipe down: the sheet follows the finger from its top edge, or from anywhere
// once its content is scrolled to the top. Sideways swipes (photo strips) and typing are left alone.
function swipeToClose(el, scrim, api) {
  const phone = () => matchMedia('(max-width: 959px)').matches;
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, raf = 0, tall = 600, state = 0;   // 0 idle, 1 undecided, 2 dragging, 3 ignored
  const scroller = () => el.querySelector('.sheet-body');
  el.addEventListener('touchstart', (e) => {
    if (!phone() || e.touches.length > 1 || e.target.closest('input, textarea, select, [contenteditable]')) { state = 3; return; }
    const fromTop = e.target.closest('.grab, .sheet-head');
    const atTop = (scroller()?.scrollTop || 0) <= 0;
    state = fromTop || atTop ? 1 : 3;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = Date.now(); dy = 0;
  }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (state !== 1 && state !== 2) return;
    const ddy = e.touches[0].clientY - y0, ddx = e.touches[0].clientX - x0;
    if (state === 1) {
      if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return;
      if (ddy <= 0 || Math.abs(ddx) > Math.abs(ddy)) { state = 3; return; }
      state = 2; el.classList.add('dragging'); scrim.classList.add('dragging');
      y0 = e.touches[0].clientY; tall = el.offsetHeight || 600;   // start from here, so it doesn't hop
    }
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (e.cancelable) e.preventDefault();   // stop the page from scrolling under the finger
    raf ||= requestAnimationFrame(() => {
      raf = 0; if (state !== 2) return;
      el.style.transform = `translate3d(0, ${dy}px, 0)`;
      scrim.style.opacity = String(Math.max(0, 1 - dy / tall));
    });
  }, { passive: false });
  const end = () => {
    if (state !== 2) { state = 0; return; }
    state = 0;
    el.classList.remove('dragging'); scrim.classList.remove('dragging');
    const fast = dy / Math.max(1, Date.now() - t0) > 0.6;
    if (dy > Math.min(160, el.offsetHeight * 0.25) || (fast && dy > 40)) {
      el.style.transform = 'translate3d(0, calc(100% + 40px), 0)'; scrim.style.opacity = '';   // carry on sliding down from where the finger let go
      api.close();
    } else { el.style.transform = ''; scrim.style.opacity = ''; }
  };
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
}

export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// tone: 'in', 'out', 'net' or 'notes' gives the pop-up the look of the coloured card that opened it (css/glass.css).
export function sheet({ title, body, foot, onClose, wide, draft, tone }) {
  const scrim = h('div', { class: 'scrim' });
  const headActions = h('div');
  const el = h('section', { class: 'sheet' + (wide ? ' wide' : '') + (tone ? ` toned tone-${tone}` : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'grab' }),
    h('header', { class: 'sheet-head' }, h('h2', null, title), h('div', { style: { display: 'flex', gap: '4px' } }, headActions,
      h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => { api.clearDraft(); api.close(); } }, icon('x')))),   // closing on purpose drops the draft
    h('div', { class: 'sheet-body', onscroll: (e) => e.currentTarget.classList.toggle('under', e.currentTarget.scrollTop > 4) }, body),
    foot && h('footer', { class: 'sheet-foot' }, foot));
  // On a phone the keyboard waits until a field is tapped; with a mouse and keyboard the first field is ready to type in.
  if (TOUCH) el.querySelectorAll('[autofocus]').forEach((f) => f.removeAttribute('autofocus'));
  document.body.append(scrim, el);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => { scrim.classList.add('on'); el.classList.add('on'); }));
  scrim.onclick = () => api.close();
  history.pushState({ sheet: stack.length + 1 }, '');
  const api = {
    el, headActions, closing: false,
    setTitle(t) { el.querySelector('.sheet-head h2').textContent = t; },
    close(fromPop = false) {
      if (api.closing) return Promise.resolve();
      api.closing = true;
      stack.splice(stack.indexOf(api), 1);
      scrim.classList.remove('on'); el.classList.remove('on');
      setTimeout(() => { scrim.remove(); el.remove(); if (!stack.length) document.body.style.overflow = ''; }, 380);
      onClose?.();
      if (!fromPop && history.state?.sheet) {
        return new Promise((res) => { ignorePop.push(res); history.back(); setTimeout(res, 400); });
      }
      return Promise.resolve();
    },
  };
  api.clearDraft = () => {};
  if (draft) keepDraft(api, draft);
  swipeToClose(el, scrim, api);
  stack.push(api);
  if (!TOUCH) setTimeout(() => el.querySelector('[autofocus]')?.focus({ preventScroll: true }), 420);
  return api;
}

// Unsaved typing survives a reload, a crash or an accidental swipe: the sheet's text boxes, menus and dates are
// kept in this phone's storage until the form is saved (the form calls clearDraft), closed with ✕ or Cancel, or Discard is tapped.
const DRAFT_DAYS = 7;
function keepDraft(api, key) {
  const k = 'studio.draft.' + key;
  const fields = () => [...api.el.querySelectorAll('.sheet-body input, .sheet-body textarea, .sheet-body select')]
    .filter((f) => !['file', 'hidden', 'checkbox', 'radio'].includes(f.type));
  const sig = (f) => [f.tagName, f.type, f.placeholder, f.getAttribute('aria-label'), f.name].join('|');
  const read = () => fields().map((f) => ({ s: sig(f), v: f.value }));
  let initial;
  let t;
  const save = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const now = read();
      const changed = now.some((x, i) => x.v !== initial[i]?.v);
      try { changed ? localStorage.setItem(k, JSON.stringify({ at: Date.now(), f: now })) : localStorage.removeItem(k); } catch { /* storage full or blocked */ }
    }, 250);
  };
  api.clearDraft = () => { clearTimeout(t); try { localStorage.removeItem(k); } catch { /* ignore */ } };
  requestAnimationFrame(() => {          // after the form has filled in its own defaults
    initial = read();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(k) || 'null'); } catch { /* ignore */ }
    if (saved && Date.now() - saved.at < DRAFT_DAYS * 864e5) {
      const fs = fields();
      let restored = 0;
      saved.f.forEach((x, i) => {
        const f = fs[i];
        if (!f || sig(f) !== x.s || f.value === x.v) return;
        f.value = x.v; restored++;
        f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true }));
      });
      if (restored) {
        const bar = h('div', { class: 'draft-bar', role: 'status' }, h('span', null, 'Restored what you typed earlier.'),
          h('button', { type: 'button', class: 'link', onclick: () => {
            fields().forEach((f, i) => { if (initial[i] && f.value !== initial[i].v) { f.value = initial[i].v; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); } });
            api.clearDraft(); bar.remove();
          } }, 'Discard'));
        api.el.querySelector('.sheet-body').prepend(bar);
      }
    } else if (saved) api.clearDraft();
    api.el.addEventListener('input', save); api.el.addEventListener('change', save);
  });
}
export const closeAllSheets = () => [...stack].reverse().forEach((s) => s.close());

export function confirmSheet(title, text, { confirm = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const s = sheet({
      title,
      body: h('div', { class: 'confirm' }, h('p', null, text)),
      foot: [
        h('button', { class: 'btn ghost', onclick: async () => { done = true; await s.close(); resolve(false); } }, 'Cancel'),
        h('button', { class: 'btn ' + (danger ? 'primary' : 'primary'), style: danger ? { background: 'var(--iron)', borderColor: 'var(--iron)' } : null, onclick: async () => { done = true; await s.close(); resolve(true); } }, confirm),
      ],
      onClose: () => { if (!done) resolve(false); },
    });
  });
}

// ------------------------------------------------------------------ form controls
export function field(label, control, { hint, optional, full, cls = '', group = false } = {}) {
  const errEl = h('div', { class: 'errmsg hidden' });
  // A <label> only around a single text box or menu. Around chips or buttons, a label re-sends taps to the
  // first button inside it (Safari does this when a tapped chip redraws), so those fields use a <div>.
  const FORM = ['INPUT', 'SELECT', 'TEXTAREA'];
  const single = !group && (FORM.includes(control?.tagName) || (control?.querySelectorAll && control.querySelectorAll('input,select,textarea').length === 1 && !control.querySelector('button')));
  const f = h(single ? 'label' : 'div', { class: `field ${full ? 'full' : ''} ${cls}` },
    h('span', null, label, optional ? h('em', null, ' optional') : null), control, hint && h('div', { class: 'hint' }, hint), errEl);
  f.setError = (msg) => { f.classList.toggle('err', !!msg); errEl.textContent = msg || ''; errEl.classList.toggle('hidden', !msg); };
  return f;
}
export const input = (attrs = {}) => h('input', { type: 'text', autocomplete: 'off', ...attrs });
// Text boxes grow to show all their text (the sheet around them scrolls), so long notes can be read
// and edited whole. `rows` is the smallest height.
export function autoGrow(ta) {
  let w = 0;
  const fit = () => {
    if (!ta.isConnected) return;
    const st = getComputedStyle(ta);
    const edge = parseFloat(st.borderTopWidth) + parseFloat(st.borderBottomWidth);
    ta.style.height = 'auto';
    ta.style.height = Math.max(ta.scrollHeight + edge, ta.offsetHeight) + 'px';
  };
  ta.addEventListener('input', fit);
  new ResizeObserver(([e]) => { const nw = Math.round(e.contentRect.width); if (nw && nw !== w) { w = nw; fit(); } }).observe(ta);
  ta.fit = fit;
  return ta;
}
export const textarea = (attrs = {}) => autoGrow(h('textarea', { rows: 3, ...attrs }));
export function select(options, value, attrs = {}) {
  const s = h('select', attrs, options.map((o) => {
    const [v, label] = Array.isArray(o) ? o : [o.value ?? o.id ?? o, o.label ?? o.name ?? o];
    return h('option', { value: v ?? '' }, label);
  }));
  s.value = value ?? '';
  return s;
}

// Segmented control with a sliding indicator.
export function seg(options, value, onChange, { cls = '' } = {}) {
  const ind = h('span', { class: 'ind' });
  const wrap = h('div', { class: 'seg ' + cls, role: 'tablist' }, ind);
  let cur = value;
  const btns = options.map(([v, label]) => {
    const b = h('button', { type: 'button', role: 'tab', dataset: { v }, onclick: () => set(v, true) }, label);
    wrap.append(b);
    return b;
  });
  function place() {
    const b = btns.find((x) => x.dataset.v === String(cur));
    btns.forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    if (b && b.offsetWidth) { ind.style.left = b.offsetLeft + 'px'; ind.style.width = b.offsetWidth + 'px'; }
  }
  // the pill glides over; whoever listens also learns which way it went (1 right, -1 left)
  function set(v, user) {
    const at = (x) => btns.findIndex((b) => b.dataset.v === String(x)), dir = Math.sign(at(v) - at(cur)), same = String(v) === String(cur);
    const from = !same && ind.offsetWidth ? { x: parseFloat(getComputedStyle(ind).left), w: ind.offsetWidth } : null;
    cur = v; place();
    if (from) glide(ind, from, { x: parseFloat(ind.style.left), w: parseFloat(ind.style.width) });
    if (user) onChange?.(v, dir);
  }
  new ResizeObserver(place).observe(wrap);
  requestAnimationFrame(place);
  wrap.set = set; wrap.get = () => cur;
  return wrap;
}

// Chip choice (single); clicking the selected chip clears it when allowClear.
export function chipChoice(options, value, onChange, { allowClear = true } = {}) {
  let cur = value;
  const wrap = h('div', { class: 'choice-row' });
  const render = () => glideOn(wrap, () => paint());
  const paint = () => clear(wrap, options.map(([v, label]) => h('button', {
    type: 'button', class: 'chip' + (String(cur) === String(v) ? ' on' : ''),
    onclick: (e) => { e.stopPropagation(); cur = (allowClear && String(cur) === String(v)) ? null : v; render(); onChange?.(cur); },
  }, label)));
  render();
  wrap.get = () => cur; wrap.set = (v) => { cur = v; render(); };
  return wrap;
}

// Autocomplete on a text input. source(q) → [{label, sub, value}]; onPick(item|null for new text).
export function autocomplete(inp, { source, onPick, newLabel }) {
  const wrap = h('div', { class: 'ac' });
  inp.replaceWith?.(wrap);
  wrap.append(inp);
  let list = null; let items = []; let active = -1;
  const close = () => { list?.remove(); list = null; active = -1; };
  const pick = (it) => { close(); onPick(it); };
  const render = () => {
    const q = inp.value.trim();
    items = source(q).slice(0, 8);
    close();
    if (!q && !items.length) return;
    list = h('div', { class: 'ac-list', role: 'listbox' },
      items.map((it, i) => h('div', { class: 'ac-item' + (i === active ? ' on' : ''), role: 'option', onmousedown: (e) => { e.preventDefault(); pick(it); } },
        h('span', null, it.label), it.sub && h('small', null, it.sub))),
      q && newLabel && newLabel(q) && !items.some((it) => it.label.toLowerCase() === q.toLowerCase()) &&
        h('div', { class: 'ac-item new', onmousedown: (e) => { e.preventDefault(); close(); onPick(null, q); } }, newLabel(q)));
    if (!list.children.length) { close(); return; }
    wrap.append(list);
  };
  inp.addEventListener('input', () => { active = -1; render(); });
  inp.addEventListener('focus', render);
  inp.addEventListener('blur', () => setTimeout(close, 120));
  inp.addEventListener('keydown', (e) => {
    if (!list) return;
    if (e.key === 'ArrowDown') { active = Math.min(active + 1, items.length - 1); e.preventDefault(); render(); }
    else if (e.key === 'ArrowUp') { active = Math.max(active - 1, 0); e.preventDefault(); render(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(items[active]); }
  });
  return wrap;
}

// ------------------------------------------------------------------ states
export function empty(title, text, action, art = 'inventory') {
  return h('div', { class: 'empty' }, icon(art, 'art'), h('h3', null, title), text && h('p', null, text), action);
}
export const skeleton = (n = 4, height = 58) => h('div', { class: 'panel' }, Array.from({ length: n }, () =>
  h('div', { style: { padding: '12px 18px' } }, h('div', { class: 'skel', style: { height: height - 24 + 'px' } }))));
export const errorBox = (e) => h('div', { class: 'err-box' }, e?.message || String(e));

// ------------------------------------------------------------------ status labels
export const PROJECT_STATUS = { active: ['Active', 'blue'], on_hold: ['On hold', 'ochre'], completed: ['Completed', 'green'], cancelled: ['Cancelled', ''] };
export const STAGE_STATUS = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed', on_hold: 'On hold' };
export const ORDER_STATUS = { placed: ['Placed', 'blue'], in_progress: ['Making', 'blue'], ready: ['Ready', 'ochre'], delivered: ['Delivered', 'green'], cancelled: ['Cancelled', ''] };
export const PIECE_STATUS = { for_sale: ['For sale', 'green'], sold: ['Sold', ''], not_for_sale: ['Not for sale', 'ochre'], commission: ['Commission', 'blue'] };
export const METHODS = { upi: 'UPI', cash: 'Cash', card: 'Card', bank: 'Bank transfer' };
export const tag = (text, color = '', plain = false) => h('span', { class: `tag ${color} ${plain ? 'plain' : ''}` }, text);
export const statusTag = (map, key) => { const [t, c] = map[key] || [key, '']; return tag(t, c); };

// A steady glaze per person, picked from their name.
export const glazeFor = (name = '') => { const g = ['cobalt', 'turquoise', 'jade', 'chun', 'copper', 'honey', 'iris', 'midnight']; let n = 0; for (const ch of name) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return `var(--g-${g[n % g.length]})`; };
// Letters for a client's circle: from the person's name only, so "Arunima - Maati sona" gives "A" and
// "Neelima, Ignite Candle Bar" gives "N" (anything after a dash, comma, bar, slash or bracket is the business).
export const initials = (name = '') => {
  const person = name.split(/\s[-–—|/]\s|[,(|]/)[0];
  const words = person.trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || name.trim().match(/\p{L}/u)?.[0].toUpperCase() || '·';
};
export function plural(n, one, many = one + 's') { return `${n} ${n === 1 ? one : many}`; }

// ------------------------------------------------------------------ "⋯" actions (an iOS-style action sheet)
// actions: [{ label, icon, onClick, danger }]
export function moreButton(title, actions) {
  return h('button', { class: 'btn icon-only', 'aria-label': 'More actions', onclick: () => actionSheet(title, actions) }, iconEl('more'));
}
export function actionSheet(title, actions) {
  const s = sheet({
    title,
    body: h('div', { class: 'actions-list' }, actions.filter(Boolean).map((a) => h('button', {
      class: a.danger ? 'danger' : '', onclick: async () => { await s.close(); a.onClick(); },
    }, a.icon && iconEl(a.icon), h('span', null, a.label)))),
  });
  return s;
}
const iconEl = (n) => icon(n);

// A quiet "what am I looking at" line (e.g. "Last 12 months · by month ⌄") that opens one sheet
// of choices — used instead of a second row of tabs under the page's tabs.
// groups: [{ label, options: [[value, label]], value, onPick(value) }]
export function viewPicker(text, title, groups) {
  return h('button', { type: 'button', class: 'view-pick', onclick: () => {
    const s = sheet({ title, body: h('div', { class: 'vp-body' }, groups.map((g) => h('div', { class: 'vp-group' },
      g.label && h('div', { class: 'vp-label' }, g.label),
      h('div', { class: g.compact ? 'vp-chips' : 'actions-list' }, g.options.map(([v, l]) => h('button', { class: (g.compact ? 'chip' : '') + (String(v) === String(g.value) ? ' on' : ''),
        onclick: async () => { await s.close(); if (String(v) !== String(g.value)) g.onPick(v); } },
        h('span', null, l), !g.compact && String(v) === String(g.value) ? iconEl('check') : '')))))) });
  } }, h('span', null, text), iconEl('down'));
}

// ------------------------------------------------------------------ filters: one button, a sheet, removable pills
// defs: [{ key, label, options: [[value, label]] }]; state: object holding the chosen values.
// Colours as round swatches (tap again to clear), each with its name underneath.
function swatchChoice(d, value, onChange) {
  let cur = value;
  const wrap = h('div', { class: 'swatch-row', role: 'radiogroup' });
  const render = () => clear(wrap, d.options.map(([v, label]) => h('button', {
    type: 'button', class: 'sw' + (String(cur) === String(v) ? ' on' : ''), role: 'radio', 'aria-checked': String(cur) === String(v), 'aria-label': label,
    onclick: (e) => { e.stopPropagation(); cur = String(cur) === String(v) ? null : v; render(); onChange?.(cur); },
  }, h('i', { style: { background: d.swatches[v] } }), h('span', null, label))));
  render();
  return wrap;
}
export function filterBar(defs, state, onChange) {
  const btn = h('button', { class: 'chip filter-btn', onclick: open });
  const pills = h('div', { class: 'pills' });
  function active() { return defs.filter((d) => state[d.key] != null && state[d.key] !== ''); }
  function render() {
    const n = active().length;
    clear(btn, icon('filter'), h('span', { class: 'fl' }, 'Filters'), n ? h('span', { class: 'fn' }, n) : null);
    btn.setAttribute('aria-label', n ? `Filters, ${n} on` : 'Filters');
    btn.classList.toggle('on', n > 0);
    const was = pills.childElementCount;
    if (!n && was) return fold(pills, false, () => { pills.classList.add('hidden'); }, { late: true });
    clear(pills, active().map((d) => {
      const label = d.type === 'date' ? `${d.label} ${fmtDate(state[d.key], { year: true })}` : d.options.find(([v]) => String(v) === String(state[d.key]))?.[1] ?? state[d.key];
      const dot = d.type === 'swatch' && h('i', { class: 'sw-dot', style: { background: d.swatches[state[d.key]] } });
      return h('button', { class: 'pill', 'aria-label': `Remove ${label}`, onclick: () => { state[d.key] = ''; render(); onChange(); } }, dot, label, icon('x'));
    }));
    if (n && pills.classList.contains('hidden')) fold(pills, true); else pills.classList.toggle('hidden', !n);
  }
  function open() {
    const body = h('div', { class: 'form' }, defs.map((d) => {
      if (d.type === 'date') {
        const inp = input({ type: 'date', value: state[d.key] || '' });
        inp.onchange = () => { state[d.key] = inp.value; render(); onChange(); };
        return h('label', { class: 'field' }, h('span', null, d.label), inp);
      }
      if (d.type === 'swatch') return h('div', { class: 'field' }, h('span', null, d.label), swatchChoice(d, state[d.key] || null, (v) => { state[d.key] = v ?? ''; render(); onChange(); }));
      return h('div', { class: 'field' }, h('span', null, d.label),
        chipChoice(d.options, state[d.key] || null, (v) => { state[d.key] = v ?? ''; render(); onChange(); }));
    }));
    const s = sheet({ title: 'Filters', body, foot: [
      h('button', { class: 'btn', onclick: () => { defs.forEach((d) => (state[d.key] = '')); render(); onChange(); s.close(); } }, 'Clear all'),
      h('button', { class: 'btn primary', onclick: () => s.close() }, 'Done')] });
  }
  render();
  return { button: btn, pills, refresh: render };
}

// Compact search: a round search button (put wherever the page wants it, usually next to the title)
// that opens a search field in `drop`. The field stays open while it holds text.
export function searchTool(input, label = 'Search') {
  const drop = h('div', { class: 'search-drop' + (input.value ? ' on' : '') });
  const close = () => {
    if (input.value) { input.value = ''; input.dispatchEvent(new Event('input')); }
    btn.classList.remove('on'); btn.focus(); fold(drop, false, () => drop.classList.remove('on'));
  };
  const btn = h('button', { class: 'icon-round search-btn' + (input.value ? ' on' : ''), 'aria-label': label, 'aria-expanded': String(!!input.value),
    onclick: () => {
      if (drop.classList.contains('on')) return close();
      fold(drop, true, () => drop.classList.add('on')); btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true');
      input.focus({ preventScroll: true });              // within the tap itself, so the phone's keyboard comes up with the bar
    } }, icon('search'));
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  drop.append(h('label', { class: 'search' }, icon('search'), input), h('button', { class: 'link-btn sd-cancel', type: 'button', onclick: close }, 'Cancel'));
  return { button: btn, drop };
}

// Nothing to list: the pot, the coin bowl and a receipt in the window light (same layout as the empty To do)
export const quietMoney = (title, text) => h('div', { class: 'todo-zero money-zero' },
  h('img', { class: 'tz-art', src: 'assets/money-quiet.webp', alt: '', width: 720, height: 538, decoding: 'async' }),
  h('h3', null, title), h('p', null, text));
