// Me: the studio's own work – kiln firings and invoices.
import { api } from '../api.js';
import { icon } from '../icons.js';
import { h, clear, put, skeleton, seg, paise, inr, todayISO, fmtDate, relDay, METHODS, viewPicker, toast, toastError } from '../ui.js';
import { FIRING_TYPES, CONES, SPEEDS, label, fmtDur } from '../forms/firing.js';
import { STATUS, money } from '../invoice/model.js';
import { todoRow, quickAddBar, groupTodos } from '../todo.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const today = todayISO();
const state = { tab: 'todo', showDone: false, mode: 'month', y: +today.slice(0, 4), m: +today.slice(5, 7), inv: 'all' };
const TYPE_GLAZE = { bisque: 'honey', glaze: 'cobalt', on_glaze: 'iris' };
let last = null;   // data from the last render, for the + button

export function fab() {
  if (state.tab === 'todo') return import('../forms/todo.js').then((m) => m.openTodoForm());
  if (state.tab === 'invoices') return import('../forms/invoice.js').then((m) => m.openInvoiceForm(null, { numbers: last?.numbers }));
  return import('../forms/firing.js').then((m) => m.openFiringForm());
}

export async function render(page, _params, query = {}) {
  if (['todo', 'invoices', 'firings', 'tips'].includes(query.tab)) state.tab = query.tab;
  const tabs = seg([['todo', 'To do'], ['firings', 'Kiln firings'], ['invoices', 'Invoices'], ['tips', 'Saved']], state.tab, (t) => {
    state.tab = t; history.replaceState(null, '', `#/me?tab=${t}`); draw();
  }, { cls: 'big' });
  // The top of Me: Parul's photo as a big card fading into deep indigo, with the greeting, what's waiting,
  // and two quick actions on it.
  const summary = h('p', { class: 'me-sum' });
  put(page,
    h('section', { class: 'me-hero' },
      h('img', { class: 'me-hero-img', src: 'assets/parul-hero.jpg', alt: '' }),
      h('div', { class: 'me-hero-body' },
        h('h1', null, 'Hi Parul'), summary,
        h('div', { class: 'me-hero-actions' },
          h('button', { type: 'button', class: 'me-pill solid', onclick: () => import('../forms/todo.js').then((m) => m.openTodoForm()) }, 'Add to-do'),
          h('a', { class: 'me-pill ghost', href: '#/settings' }, 'Settings')))),
    h('div', { class: 'seg-row' }, tabs));
  const body = h('div', null, skeleton(5));
  page.append(body);
  let data;
  try {
    const [md, todos] = await Promise.all([api.rpc('me_data'), api.rpc('todo_list')]);
    data = last = { ...md, todos };
    // what's waiting, in one quiet line under the greeting
    const g = groupTodos(todos);
    const unpaid = (md.invoices || []).filter((i) => i.status !== 'paid').length;
    const bits = [g.overdue.length && `${g.overdue.length} overdue`, g.today.length && `${g.today.length} due today`,
      unpaid && `${unpaid} invoice${unpaid > 1 ? 's' : ''} unpaid`].filter(Boolean);
    summary.textContent = bits.length ? bits.join(', ') : 'Nothing waiting. Nice.';
  }
  catch (e) {
    if (/me_data|todo_list|PGRST202|does not exist|schema cache/i.test(e.message || '')) {
      clear(body, h('div', { class: 'err-box' }, 'To-dos, kiln firings and invoices need a one-time database update. Run the latest studio/supabase/schema.sql in the Supabase SQL editor, then reload.'));
      return;
    }
    throw e;
  }

  function draw() {
    // nothing to add on Tips (tips are saved from Today), so the + steps aside there
    import('../app.js').then((m) => m.setPageFab(state.tab === 'tips' ? null : fab));
    if (state.tab === 'tips') { clear(body, skeleton(3)); tipsView().then((el) => { if (state.tab === 'tips') clear(body, el); }); return; }
    clear(body, state.tab === 'todo' ? todoView(data.todos, draw) : state.tab === 'firings' ? firingsView(data.firings, draw) : invoicesView(data.invoices, data.numbers, draw));
  }
  draw();
}

// ================================================================ to do
function todoView(list, redraw) {
  const g = groupTodos(list);
  const open = g.overdue.length + g.today.length + g.upcoming.length + g.someday.length;
  const group = (title, items, cls = '') => items.length ? h('section', { class: 'todo-group ' + cls },
    h('h3', null, title, h('span', { class: 'n' }, String(items.length))), h('div', { class: 'todo-list panel' }, items.map((t) => todoRow(t)))) : '';
  return h('div', { class: 'todo-page' },
    h('div', { class: 'panel todo-add-card desk-add' }, quickAddBar({ placeholder: 'Add a to-do and press return' })),
    open ? '' : h('div', { class: 'empty soft' }, h('p', null, g.done.length ? 'All done. Nothing left on the list.' : 'Nothing on the list yet.', h('span', { class: 'only-mob-inline' }, ' Tap + to add one.')),
      h('p', { class: 'muted small' }, 'Link a to-do to a project stage, an invoice or a firing, and ticking it updates that too.')),
    group('Overdue', g.overdue, 'late'),
    group('Today', g.today, 'today'),
    group('Upcoming', g.upcoming, 'soon'),
    group('Someday', g.someday, 'someday'),
    g.done.length ? h('section', { class: 'todo-group done-group' },
      h('button', { type: 'button', class: 'todo-done-toggle', 'aria-expanded': String(state.showDone), onclick: () => { state.showDone = !state.showDone; redraw(); } },
        icon(state.showDone ? 'down' : 'right'), 'Done in the last 30 days', h('span', { class: 'n' }, String(g.done.length))),
      state.showDone ? h('div', { class: 'todo-list panel' }, g.done.map((t) => todoRow(t))) : '') : '');
}

// ================================================================ firings
function inPeriod(f, y, m) { return f.fired_on.slice(0, 4) === String(y) && (m == null || +f.fired_on.slice(5, 7) === m); }
function stats(list) {
  const by = Object.fromEntries(FIRING_TYPES.map(([k]) => [k, { n: 0, p: 0 }]));
  let p = 0, missing = 0; const speeds = {};
  for (const f of list) {
    const e = f.earned != null ? paise(f.earned) : 0;
    by[f.firing_type].n++; by[f.firing_type].p += e; p += e;
    if (f.earned == null) missing++;
    if (f.speed) speeds[f.speed] = (speeds[f.speed] || 0) + 1;
  }
  return { n: list.length, p, by, speeds, missing };
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function insights(cur, prev, prevName, mode, list, y) {
  const out = [];
  if (prev && (prev.n || cur.n)) {
    const d = cur.n - prev.n, dp = cur.p - prev.p;
    const a = d === 0 ? `Same number of firings as ${prevName}` : `${Math.abs(d)} ${d > 0 ? 'more' : 'fewer'} firing${Math.abs(d) === 1 ? '' : 's'} than ${prevName}`;
    const b = dp === 0 || (!cur.p && !prev.p) ? '' : `, ${inr(Math.abs(dp))} ${dp > 0 ? 'more' : 'less'} in cost of firing`;
    out.push(a + b + '.');
  }
  const earning = FIRING_TYPES.filter(([k]) => cur.by[k].p > 0);
  if (earning.length >= 2) {
    const [k] = earning.reduce((a, b) => (cur.by[b[0]].p > cur.by[a[0]].p ? b : a));
    out.push(`${label(FIRING_TYPES, k)} firings made up ${Math.round((cur.by[k].p / cur.p) * 100)}% of the cost of firing.`);
  }
  if (cur.p && cur.n - cur.missing > 1) out.push(`${inr(Math.round(cur.p / (cur.n - cur.missing) / 100) * 100)} per firing on average.`);
  const top = Object.entries(cur.speeds).sort((a, b) => b[1] - a[1])[0];
  if (top && cur.n >= 3 && top[1] / cur.n >= 0.5) out.push(`Most were ${label(SPEEDS, top[0]).toLowerCase()} firings (${top[1]} of ${cur.n}).`);
  if (mode === 'year' && list.length) {
    const per = {}; list.forEach((f) => { const mm = +f.fired_on.slice(5, 7); per[mm] = (per[mm] || 0) + 1; });
    const [bm, bn] = Object.entries(per).sort((a, b) => b[1] - a[1])[0];
    out.push(`Busiest month: ${MONTHS[bm - 1]}, with ${plural(bn, 'firing')}.`);
  }
  if (cur.missing) out.push(`${plural(cur.missing, 'firing')} ${cur.missing === 1 ? 'has' : 'have'} no cost entered yet.`);
  return out.slice(0, 3);
}

function firingsView(all, redraw) {
  const { mode, y, m } = state;
  const list = all.filter((f) => inPeriod(f, y, mode === 'month' ? m : null));
  const cur = stats(list);
  const py = mode === 'month' ? (m === 1 ? y - 1 : y) : y - 1, pm = mode === 'month' ? (m === 1 ? 12 : m - 1) : null;
  const prevList = all.filter((f) => inPeriod(f, py, pm));
  const prevName = mode === 'month' ? MONTHS[pm - 1] : String(py);
  const prev = prevList.length || mode === 'month' ? stats(prevList) : null;

  const step = (d) => {
    if (mode === 'year') state.y += d;
    else { state.m += d; if (state.m < 1) { state.m = 12; state.y--; } if (state.m > 12) { state.m = 1; state.y++; } }
    redraw();
  };
  const atNow = mode === 'year' ? y >= +today.slice(0, 4) : (y > +today.slice(0, 4) || (y === +today.slice(0, 4) && m >= +today.slice(5, 7)));
  // arrows step through time; tapping the month or year switches between a month and the whole year
  const period = h('div', { class: 'period' },
    h('div', { class: 'stepper-nav' },
      h('button', { class: 'icon-btn', 'aria-label': 'Earlier', onclick: () => step(-1) }, icon('left')),
      viewPicker(mode === 'month' ? `${MONTHS[m - 1]} ${y}` : String(y), 'Show', [
        { options: [['month', 'One month'], ['year', 'Whole year']], value: mode, onPick: (v) => { state.mode = v; redraw(); } }]),
      h('button', { class: 'icon-btn', 'aria-label': 'Later', disabled: atNow || undefined, onclick: () => step(1) }, icon('right'))));

  const maxN = Math.max(1, ...FIRING_TYPES.map(([k]) => cur.by[k].n));
  const summary = h('section', { class: 'panel fire-sum' },
    h('div', { class: 'fire-top' },
      h('div', null, h('div', { class: 'k' }, 'Firings'), h('div', { class: 'v' }, cur.n)),
      h('div', null, h('div', { class: 'k' }, 'Cost of firing'), h('div', { class: 'v in' }, inr(cur.p)))),
    h('div', { class: 'fire-types' }, FIRING_TYPES.map(([k, l]) => h('div', { class: 'ft', style: { '--c': `var(--g-${TYPE_GLAZE[k]})` } },
      h('span', { class: 'ft-name' }, l),
      h('span', { class: 'ft-bar' }, h('i', { style: { width: `${(cur.by[k].n / maxN) * 100}%` } })),
      h('span', { class: 'ft-n' }, cur.by[k].n),
      h('span', { class: 'ft-p' }, inr(cur.by[k].p))))),
    cur.n || prev?.n ? h('ul', { class: 'insights' }, insights(cur, prev, prevName, mode, list, y).map((t) => h('li', null, t))) : '');

  const record = h('button', { class: 'btn primary desk-add', onclick: () => import('../forms/firing.js').then((mm) => mm.openFiringForm()) }, icon('plus'), 'Record a firing');

  // month by month (year view)
  const months = mode === 'year' ? h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Month by month')),
    h('div', { class: 'panel list' }, MONTHS.map((name, i) => {
      const ml = list.filter((f) => +f.fired_on.slice(5, 7) === i + 1);
      if (!ml.length) return '';
      const st = stats(ml);
      return h('button', { class: 'row', onclick: () => { state.mode = 'month'; state.m = i + 1; redraw(); } },
        h('div', { class: 'grow' }, h('div', { class: 't' }, name), h('div', { class: 's' },
          FIRING_TYPES.filter(([k]) => st.by[k].n).map(([k, l]) => `${st.by[k].n} ${l.toLowerCase()}`).join(', '))),
        h('div', { class: 'end' }, h('b', null, inr(st.p)), h('small', { class: 'muted' }, plural(st.n, 'firing'))));
    }).filter(Boolean))) : '';

  return h('div', { class: 'me-firings' },
    period, summary,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Firing log'), record),
    list.length ? firingLog(list) : h('p', { class: 'empty-line' }, mode === 'month' ? `No firings recorded in ${MONTHS[m - 1]}.` : `No firings recorded in ${y}.`),
    months);
}

// Dates down the left (they stay put while you scroll sideways), details across.
function firingLog(list) {
  const rows = [...list].sort((a, b) => b.fired_on.localeCompare(a.fired_on) || String(b.created_at).localeCompare(String(a.created_at)));
  const total = rows.reduce((a, f) => a + (f.earned != null ? paise(f.earned) : 0), 0);
  const d = (iso) => { const dt = new Date(iso + 'T00:00:00'); return h('span', null, h('b', null, fmtDate(iso)), h('small', null, dt.toLocaleDateString('en-IN', { weekday: 'short' }))); };
  const open = (f) => import('../forms/firing.js').then((m) => m.openFiringForm(f));
  return h('div', { class: 'log-wrap' }, h('table', { class: 'log' },
    h('thead', null, h('tr', null, ['Date', 'No.', 'Firing', 'Cone', 'Speed', 'Preheat', 'Hold', 'Firing time', 'Cost of firing'].map((t, i) => h('th', { class: i === 0 ? 'stick' : i === 8 ? 'num' : '' }, t)))),
    h('tbody', null, rows.map((f) => h('tr', { tabindex: 0, onclick: () => open(f), onkeydown: (e) => { if (e.key === 'Enter') open(f); } },
      h('th', { class: 'stick', scope: 'row' }, d(f.fired_on)),
      h('td', null, f.firing_no || '–'),
      h('td', null, h('span', { class: 'type-pill', style: { '--c': `var(--g-${TYPE_GLAZE[f.firing_type]})` } }, label(FIRING_TYPES, f.firing_type))),
      h('td', null, f.cone ? label(CONES, f.cone) : '–'),
      h('td', null, f.speed ? label(SPEEDS, f.speed) : '–'),
      h('td', null, fmtDur(f.preheat_min) || '–'),
      h('td', null, fmtDur(f.hold_min) || '–'),
      h('td', null, fmtDur(f.firing_min) || '–'),
      h('td', { class: 'num' }, f.earned != null ? inr(paise(f.earned)) : '–')))),
    h('tfoot', null, h('tr', null, h('th', { class: 'stick' }, plural(rows.length, 'firing')), h('td', { colspan: 7 }), h('td', { class: 'num' }, h('b', null, inr(total)))))));
}

// ================================================================ invoices
function invoicesView(all, numbers, redraw) {
  const unpaid = all.filter((i) => i.status !== 'paid');
  const due = unpaid.reduce((a, i) => a + Math.max(0, paise(i.total) - paise(i.received || 0)), 0);
  const F = [['all', 'All', all.length], ['unpaid', 'Unpaid', unpaid.length], ['paid', 'Paid', all.length - unpaid.length]];
  const list = all.filter((i) => state.inv === 'all' || (state.inv === 'paid') === (i.status === 'paid'));
  const newBtn = h('button', { class: 'btn primary desk-add', onclick: () => import('../forms/invoice.js').then((m) => m.openInvoiceForm(null, { numbers })) }, icon('plus'), 'New invoice');
  return h('div', { class: 'me-invoices' },
    h('div', { class: 'inv-top' },
      unpaid.length ? h('p', { class: 'lede' }, h('b', null, inr(due)), ` waiting on ${unpaid.length === 1 ? 'one invoice' : `${unpaid.length} invoices`}.`) : h('p', { class: 'lede muted' }, all.length ? 'Every invoice is paid.' : 'No invoices yet.'),
      newBtn),
    all.length ? h('div', { class: 'toolbar chips' }, F.map(([k, l, n]) => h('button', { class: 'chip' + (state.inv === k ? ' on' : ''), onclick: () => { state.inv = k; redraw(); } }, l, h('span', { class: 'n' }, n)))) : '',
    list.length ? invoiceLog(list) : '');
}

// Every invoice in one table: the number stays put while the rest scrolls sideways.
function invoiceLog(rows) {
  const short = (iso) => (iso ? fmtDate(iso) : '–');
  const open = (i) => { location.hash = `#/me/invoices/${i.id}`; };
  const total = rows.reduce((a, i) => a + paise(i.total), 0);
  return h('div', { class: 'log-wrap inv-log' }, h('table', { class: 'log' },
    h('thead', null, h('tr', null, ['Invoice', 'Client', 'Date', 'Amount', 'Received', 'Status', 'Sent', 'Paid', 'Paid by'].map((t, i) => h('th', { class: i === 0 ? 'stick' : i === 3 || i === 4 ? 'num' : '' }, t)))),
    h('tbody', null, rows.map((i) => h('tr', { tabindex: 0, onclick: () => open(i), onkeydown: (e) => { if (e.key === 'Enter') open(i); } },
      h('th', { class: 'stick', scope: 'row' }, i.number),
      h('td', null, i.bill_name),
      h('td', null, short(i.issued_on)),
      h('td', { class: 'num' }, inr(paise(i.total))),
      h('td', { class: 'num' }, inr(paise(i.received || 0))),
      h('td', null, h('span', { class: `status-pill st-${i.status}` }, STATUS[i.status])),
      h('td', null, short(i.sent_on)),
      h('td', null, short(i.paid_on)),
      h('td', null, i.paid_method ? METHODS[i.paid_method] : '–')))),
    h('tfoot', null, h('tr', null, h('th', { class: 'stick' }, plural(rows.length, 'invoice')), h('td', { colspan: 2 }), h('td', { class: 'num' }, h('b', null, inr(total))), h('td', { class: 'num' }, h('b', null, inr(rows.reduce((a, i) => a + paise(i.received || 0), 0)))), h('td', { colspan: 4 })))));
}

// ---------------------------------------------------------------- saved tips (hearted on Today)
async function tipsView() {
  const sm = await import('../saved-tips.js');
  const { TIP_GLAZE } = await import('./dashboard.js');
  let list, pieces;
  try { [list, pieces] = await Promise.all([sm.list(), sm.pieceList()]); }
  catch (e) {
    if (/saved_tip_list|saved_piece_list|PGRST202|does not exist|schema cache/i.test(e.message || '')) return h('div', { class: 'err-box' }, 'Saved tips need a one-time database update. Run the latest studio/supabase/schema.sql in the Supabase SQL editor, then reload.');
    throw e;
  }
  if (!list.length && !pieces.length) return h('div', { class: 'panel pad empty-tips' }, h('div', { class: 'et-heart' }, icon('heart')),
    h('p', null, 'Tap the heart on a tip or the inspiration piece on Today and it stays here.'));
  const wrap = h('div', { class: 'saved-tips' });
  const card = (t) => {
    const heart = h('button', { type: 'button', class: 'tip-heart on', 'aria-pressed': 'true', 'aria-label': 'Remove from saved tips' }, icon('heart'));
    const el = h('article', { class: 'tip saved', style: { '--tip': `var(--g-${TIP_GLAZE[t.subject] || 'cobalt'})` } },
      h('div', { class: 'tip-top' }, h('span', { class: 'tip-subject' }, t.subject || 'Tip'), heart),
      h('p', null, t.text),
      h('div', { class: 'tip-when' }, `Saved ${relDay(t.saved_at.slice(0, 10)).toLowerCase()}`));
    heart.onclick = async () => {
      try {
        await sm.setHeart(t, false);
        el.classList.add('leaving'); setTimeout(() => { el.remove(); if (!wrap.children.length) clear(wrap, h('div', { class: 'panel pad empty-tips' }, h('p', null, 'No saved tips.'))); }, 250);
        toast('Removed from saved tips', { undo: async () => { await sm.setHeart(t, true); wrap.prepend(card(t)); } });
      } catch (e) { toastError(e); }
    };
    return el;
  };
  list.forEach((t) => wrap.append(card(t)));
  const out = h('div', { class: 'saved-all' });
  if (pieces.length) out.append(h('h2', { class: 'sec' }, 'Pieces', h('span', { class: 'count' }, String(pieces.length))), savedPieces(sm, pieces));
  if (list.length) out.append(h('h2', { class: 'sec' }, 'Tips', h('span', { class: 'count' }, String(list.length))), wrap);
  return out;
}

// Hearted inspiration pieces: two across, each opens on the V&A site; the heart takes it off.
function savedPieces(sm, pieces) {
  const grid = h('div', { class: 'saved-pieces' });
  const tile = (p) => {
    const heart = h('button', { type: 'button', class: 'dp-heart on small', 'aria-pressed': 'true', 'aria-label': 'Remove from saved' }, icon('heart'));
    const img = h('img', { alt: `${p.title} by ${p.artist}`, decoding: 'async' });
    import('../images.js').then((m) => m.loadWhole(img, p.image.replace('/full/!900,900/', '/full/!600,600/')));
    const el = h('figure', { class: 'sp-tile' },
      h('div', { class: 'dp-wrap' }, h('a', { class: 'sp-frame', href: p.url, target: '_blank', rel: 'noopener' }, img), heart),
      h('figcaption', null, h('i', null, p.title), h('span', null, [p.artist, p.year].filter(Boolean).join(', '))));
    heart.onclick = async () => {
      try {
        await sm.setPieceHeart(p, false);
        el.classList.add('leaving'); setTimeout(() => { el.remove(); }, 250);
        toast('Removed from saved', { undo: async () => { await sm.setPieceHeart(p, true); grid.prepend(tile(p)); } });
      } catch (e) { toastError(e); }
    };
    return el;
  };
  pieces.forEach((p) => grid.append(tile(p)));
  return grid;
}
