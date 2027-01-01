// Me: the studio's own work – to-dos, kiln firings and saved things. (Invoices are in Finance.)
import { enter, fold, turn } from '../motion.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { museumOf } from '../piece-of-day.js';
import { h, clear, put, skeleton, seg, paise, inr, todayISO, fmtDate, relDay, METHODS, viewPicker, toast, toastError, simg } from '../ui.js';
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
  if (state.tab === 'notes') return import('../forms/note.js').then((m) => m.openNoteForm());
  return import('../forms/firing.js').then((m) => m.openFiringForm());
}

export async function render(page, _params, query = {}) {
  if (query.tab === 'invoices') { location.replace('#/finance?view=invoices'); return; }   // invoices live in Finance now
  if (['todo', 'firings', 'notes', 'tips'].includes(query.tab)) state.tab = query.tab;
  if (state.tab === 'invoices') state.tab = 'todo';
  const tabs = seg([['todo', 'To do'], ['notes', 'Ideas'], ['firings', 'Kiln firings'], ['tips', 'Saved']], state.tab, (t, dir) => {
    state.tab = t; history.replaceState(null, '', `#/me?tab=${t}`); draw(dir);
  }, { cls: 'big' });
  put(page,
    h('header', { class: 'head me-head' },
      h('div', { class: 'me-id' }, h('h1', null, 'Hi Parul')),
      h('a', { class: 'me-gear', href: '#/settings', 'aria-label': 'Settings' }, icon('settings'))),
    h('div', { class: 'seg-row' }, tabs));
  const body = h('div', null, skeleton(5));
  page.append(body);
  let data;
  try {
    const [md, todos] = await Promise.all([api.rpc('me_data'), api.rpc('todo_list')]);
    data = last = { ...md, todos };
  }
  catch (e) {
    if (/me_data|todo_list|PGRST202|does not exist|schema cache/i.test(e.message || '')) {
      clear(body, h('div', { class: 'err-box' }, 'To-dos, kiln firings and invoices need a one-time database update. Run the latest studio/supabase/schema.sql in the Supabase SQL editor, then reload.'));
      return;
    }
    throw e;
  }

  // Saved and Ideas are fetched: what's on screen stays until they're ready (grey bars only if that takes a moment)
  function swapIn(tab, view, dir) {
    const wait = setTimeout(() => { if (state.tab === tab) { clear(body, skeleton(3)); if (dir) enter(body.firstChild, dir); } }, body.querySelector('.skel') ? 0 : 160);
    view().then((el) => { clearTimeout(wait); if (state.tab === tab) { clear(body, el); if (dir != null) enter(body.firstChild, dir); } });
  }
  // dir: which way the new content comes in (null: redrawn in place)
  function draw(dir = null) {
    // nothing to add on Tips (tips are saved from Today), so the + steps aside there
    import('../app.js').then((m) => m.setPageFab(state.tab === 'tips' ? null : fab));
    if (state.tab === 'tips') return swapIn('tips', tipsView, dir);
    if (state.tab === 'notes') return swapIn('notes', notesView, dir);
    clear(body, state.tab === 'todo' ? todoView(data.todos, draw) : firingsView(data.firings, draw));
    if (dir != null) enter(body.firstChild, dir);
  }
  draw();
}

// ================================================================ to do
function todoView(list, redraw) {
  const g = groupTodos(list);
  const open = g.overdue.length + g.today.length + g.upcoming.length + g.someday.length;
  const group = (title, items, cls = '') => items.length ? h('section', { class: 'todo-group ' + cls },
    h('h3', null, title, h('span', { class: 'n' }, String(items.length))), h('div', { class: 'todo-list panel' }, items.map((t) => todoRow(t)))) : '';
  // done to-dos open and close in place
  const doneList = g.done.length ? h('div', { class: 'todo-list done-list' + (state.showDone ? '' : ' hidden') }, g.done.map((t) => todoRow(t))) : null;
  const doneBtn = g.done.length ? h('button', { type: 'button', class: 'todo-done-toggle', 'aria-expanded': String(state.showDone), onclick: () => {
    state.showDone = !state.showDone; doneBtn.setAttribute('aria-expanded', String(state.showDone));
    // a slow, even open (and a little quicker close), so the list unfolds rather than snaps; the arrow keeps pace
    const pace = { duration: state.showDone ? 700 : 500, easing: 'cubic-bezier(.4, 0, .2, 1)' };
    const arrow = icon(state.showDone ? 'up' : 'down'); doneBtn.lastChild.replaceWith(arrow); turn(arrow, 180, pace);
    fold(doneList, state.showDone, undefined, { pace });
  } }, h('span', { class: 'dn-ic' }, icon('check', '', true)),
    h('span', { class: 'dn-t' }, h('b', null, 'Done'), h('small', null, `${g.done.length} in the last 30 days`)), icon(state.showDone ? 'up' : 'down')) : null;
  return h('div', { class: 'todo-page' },
    h('div', { class: 'panel todo-add-card desk-add' }, quickAddBar({ placeholder: 'Add a to-do and press return' })),
    // nothing open: a sleeping studio cat by the window, and a pointer to +
    open ? '' : h('div', { class: 'todo-zero' },
      h('img', { class: 'tz-art', src: 'assets/all-quiet.webp', alt: '', width: 720, height: 484, decoding: 'async' }),
      h('h3', null, g.done.length ? 'All quiet in the studio' : 'Nothing on the list yet'),
      h('p', null, g.done.length ? 'Nothing left on your list.' : 'Your to-dos will live here.')),
    group('Overdue', g.overdue, 'late'),
    group('Today', g.today, 'today'),
    group('Upcoming', g.upcoming, 'soon'),
    group('Someday', g.someday, 'someday'),
    g.done.length ? h('section', { class: 'todo-group done-group' }, h('div', { class: 'panel done-card' }, doneBtn, doneList)) : '');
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

// Highlights, as tiles like Finance's: the label, one big value, a line under it.
function highlights(cur, prev, prevName, mode, list) {
  const tiles = [];
  const tile = (label, value, note, bar, tone) => tiles.push(h('div', { class: 'hl hl-' + tone },
    h('div', { class: 'hl-k' }, label), h('div', { class: 'hl-v' + (String(value).length <= 7 ? ' hl-big' : '') }, value), h('div', { class: 'hl-d' }, note),
    bar != null ? h('div', { class: 'hl-bar' }, h('i', { style: { width: `${Math.min(100, Math.max(2, bar))}%` } })) : null));
  if (prev && (prev.n || cur.n)) {
    const d = cur.n - prev.n, dp = cur.p - prev.p;
    const cost = dp === 0 || (!cur.p && !prev.p) ? 'Same cost of firing' : `${inr(Math.abs(dp))} ${dp > 0 ? 'more' : 'less'} in cost of firing`;
    tile(`vs ${prevName}`, d === 0 ? 'Same' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`, d === 0 ? `firings. ${cost}.` : `${Math.abs(d) === 1 ? 'firing' : 'firings'}, ${cost[0].toLowerCase() + cost.slice(1)}.`, null, 'day');
  }
  const earning = FIRING_TYPES.filter(([k]) => cur.by[k].p > 0);
  if (earning.length >= 2) {
    const [k, l] = earning.reduce((a, b) => (cur.by[b[0]].p > cur.by[a[0]].p ? b : a));
    const pc = Math.round((cur.by[k].p / cur.p) * 100);
    tile('Biggest cost', l, `${pc}% of the cost of firing`, pc, 'svc');
  }
  if (cur.p && cur.n - cur.missing > 1) tile('Per firing', inr(Math.round(cur.p / (cur.n - cur.missing) / 100) * 100), 'on average', null, 'pay');
  const top = Object.entries(cur.speeds).sort((a, b) => b[1] - a[1])[0];
  if (top && cur.n >= 3 && top[1] / cur.n >= 0.5) tile('Mostly', label(SPEEDS, top[0]), `${top[1]} of ${cur.n} firings`, (top[1] / cur.n) * 100, 'client');
  if (mode === 'year' && list.length) {
    const per = {}; list.forEach((f) => { const mm = +f.fired_on.slice(5, 7); per[mm] = (per[mm] || 0) + 1; });
    const [bm, bn] = Object.entries(per).sort((a, b) => b[1] - a[1])[0];
    tile('Busiest month', MONTHS[bm - 1], plural(bn, 'firing'), null, 'people');
    tiles.splice(Math.min(1, tiles.length - 1), 0, tiles.pop());   // the year's own fact goes near the front
  }
  if (cur.missing) tile('No cost yet', String(cur.missing), `${cur.missing === 1 ? 'firing needs' : 'firings need'} the cost entered`, null, 'due');
  if (!tiles.length) return '';
  return h('section', { class: 'fire-hl' }, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Highlights')), h('div', { class: 'hl-grid' }, tiles.slice(0, 4)));
}

function firingsView(all, redraw) {
  const { mode, y, m } = state;
  const list = all.filter((f) => inPeriod(f, y, mode === 'month' ? m : null));
  const cur = stats(list);
  const py = mode === 'month' ? (m === 1 ? y - 1 : y) : y - 1, pm = mode === 'month' ? (m === 1 ? 12 : m - 1) : null;
  const prevList = all.filter((f) => inPeriod(f, py, pm));
  const prevName = mode === 'month' ? MONTHS[pm - 1] : String(py);
  const prev = prevList.length || mode === 'month' ? stats(prevList) : null;

  // The same picker as Finance: one pill ("Dec 2026" or "2026"), a Show sheet with whole years
  // and every month since the first firing as chips.
  const yNow = +today.slice(0, 4);
  const firstYm = all.reduce((acc, f) => (f.fired_on < acc ? f.fired_on : acc), today).slice(0, 7);
  const monthOpts = [];
  for (let yy = yNow, mm = +today.slice(5, 7); `${yy}-${String(mm).padStart(2, '0')}` >= firstYm;) {
    monthOpts.push([`m:${yy}-${mm}`, `${MONTHS[mm - 1]} ${yy}`]);
    if (--mm < 1) { mm = 12; yy--; }
  }
  const yearOpts = [['y:' + yNow, `This year (${yNow})`], ['y:' + (yNow - 1), `Last year (${yNow - 1})`]];
  if (+firstYm.slice(0, 4) < yNow - 1) for (let yy = yNow - 2; yy >= +firstYm.slice(0, 4); yy--) yearOpts.push(['y:' + yy, String(yy)]);
  const cur0 = mode === 'month' ? `m:${y}-${m}` : `y:${y}`;
  const pick = (v) => {
    if (v.startsWith('y:')) { state.mode = 'year'; state.y = +v.slice(2); }
    else { const [yy, mm] = v.slice(2).split('-').map(Number); state.mode = 'month'; state.y = yy; state.m = mm; }
    redraw(0);
  };
  // the first section gets a title like the ones below it (Highlights, Firing log, Calendar), the picker beside it
  const period = h('div', { class: 'fire-period fin-pick' }, h('h2', { class: 'sec' }, 'Overview'), viewPicker(mode === 'month' ? `${MONTHS[m - 1].slice(0, 3)} ${y}` : String(y), 'Show', [
    { label: 'Whole year', options: yearOpts, value: cur0, onPick: pick },
    { label: 'One month', options: monthOpts, value: cur0, compact: true, onPick: pick }]));

  const maxN = Math.max(1, ...FIRING_TYPES.map(([k]) => cur.by[k].n));
  const summary = h('section', { class: 'panel fire-sum' },
    h('div', { class: 'fire-top' },
      h('div', null, h('div', { class: 'k' }, 'Firings'), h('div', { class: 'v' }, cur.n)),
      h('div', null, h('div', { class: 'k' }, 'Cost of firing'), h('div', { class: 'v in' }, inr(cur.p)))),
    h('div', { class: 'fire-types' }, FIRING_TYPES.map(([k, l]) => h('div', { class: 'ft', style: { '--c': `var(--g-${TYPE_GLAZE[k]})` } },
      h('span', { class: 'ft-name' }, l),
      h('span', { class: 'ft-bar' }, h('i', { style: { width: `${(cur.by[k].n / maxN) * 100}%` } })),
      h('span', { class: 'ft-n' }, cur.by[k].n),
      h('span', { class: 'ft-p' }, inr(cur.by[k].p))))));
  const hl = cur.n || prev?.n ? highlights(cur, prev, prevName, mode, list) : '';

  const record = h('button', { class: 'btn primary desk-add', onclick: () => import('../forms/firing.js').then((mm) => mm.openFiringForm()) }, icon('plus'), 'Record a firing');

  // month by month (year view)
  const months = mode === 'year' ? h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Month by month')),
    h('div', { class: 'panel list' }, MONTHS.map((name, i) => {
      const ml = list.filter((f) => +f.fired_on.slice(5, 7) === i + 1);
      if (!ml.length) return '';
      const st = stats(ml);
      return h('button', { class: 'row', onclick: () => { state.mode = 'month'; state.m = i + 1; redraw(0); } },
        h('div', { class: 'grow' }, h('div', { class: 't' }, name), h('div', { class: 's' },
          FIRING_TYPES.filter(([k]) => st.by[k].n).map(([k, l]) => `${st.by[k].n} ${l.toLowerCase()}`).join(', '))),
        h('div', { class: 'end' }, h('b', null, inr(st.p)), h('small', { class: 'muted' }, plural(st.n, 'firing'))));
    }).filter(Boolean))) : '';

  // nothing fired in this period: just the picture, a line and a byline (the picker stays so another period is a tap away)
  if (!list.length) return h('div', { class: 'me-firings' }, period,
    h('div', { class: 'todo-zero kiln-zero' },
      h('img', { class: 'tz-art', src: 'assets/kiln-quiet.webp', alt: '', width: 720, height: 577, decoding: 'async' }),
      h('h3', null, `No firings in ${mode === 'month' ? MONTHS[m - 1] : y}`),
      h('p', null, 'The kiln is catching up on its beauty sleep.')));

  return h('div', { class: 'me-firings' },
    period, summary, hl,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Firing log'), record),
    list.length ? firingLog(list) : h('p', { class: 'empty-line' }, mode === 'month' ? `No firings recorded in ${MONTHS[m - 1]}.` : `No firings recorded in ${y}.`),
    months,
    firingCalendar(list, mode, y, m, (mm) => { state.mode = 'month'; state.m = mm; redraw(0); }));
}

// Which days the kiln was fired: the month as a calendar (a year as twelve small ones), each firing day
// filled in its firing's colour; two kinds on one day share the circle. Tap a day to open its firing.
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
function monthCells(y, m, byDay, small, onDay) {
  const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(h('span', { class: 'kc-d blank', 'aria-hidden': 'true' }));
  for (let d = 1; d <= days; d++) {
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const fs = byDay.get(iso) || [];
    const kinds = [...new Set(fs.map((f) => f.firing_type))];
    const cols = kinds.map((k) => `var(--g-${TYPE_GLAZE[k] || 'cobalt'})`);
    const fill = cols.length > 1 ? `conic-gradient(from 225deg, ${cols.map((c, i) => `${c} ${(i * 100) / cols.length}% ${((i + 1) * 100) / cols.length}%`).join(', ')})` : cols[0];
    const cls = 'kc-d' + (fs.length ? ' on' : '') + (iso === today ? ' now' : '');
    const label = fs.length ? `${d} ${MONTHS[m - 1]}: ${kinds.map((k) => FIRING_TYPES.find(([x]) => x === k)?.[1].toLowerCase()).join(' and ')} firing` : `${d} ${MONTHS[m - 1]}`;
    cells.push(small ? h('span', { class: cls, style: fill ? { '--kc': fill } : null, 'aria-hidden': 'true' })
      : !fs.length ? h('span', { class: cls, 'aria-label': label }, String(d))
      : h('button', { type: 'button', class: cls, style: { '--kc': fill }, 'aria-label': label, onclick: () => onDay(fs) }, String(d)));
  }
  return cells;
}
function firingCalendar(list, mode, y, m, toMonth) {
  const byDay = new Map();
  list.forEach((f) => { if (!byDay.has(f.fired_on)) byDay.set(f.fired_on, []); byDay.get(f.fired_on).push(f); });
  const open = (fs) => import('../forms/firing.js').then((mm) => mm.openFiringForm(fs[0]));
  const legend = h('div', { class: 'kc-legend' }, FIRING_TYPES.map(([k, l]) => h('span', null, h('i', { style: { background: `var(--g-${TYPE_GLAZE[k]})` } }), l)));
  const body = mode === 'month'
    ? h('div', { class: 'panel kc' },
        h('div', { class: 'kc-grid kc-week' }, WEEK.map((w) => h('span', null, w))),
        h('div', { class: 'kc-grid' }, monthCells(y, m, byDay, false, open)), legend)
    : h('div', { class: 'panel kc kc-year' },
        h('div', { class: 'kc-months' }, MONTHS.map((name, i) => {
          const pre = `${y}-${String(i + 1).padStart(2, '0')}`;
          const n = list.filter((f) => f.fired_on.startsWith(pre)).length;
          const future = pre > today.slice(0, 7);
          return h('button', { type: 'button', class: 'kc-mini' + (future ? ' later' : '') + (n ? '' : ' none'), 'aria-label': `${name}: ${plural(n, 'firing')}. Show ${name}`, onclick: () => toMonth(i + 1) },
            h('span', { class: 'kc-mh' }, h('b', null, name.slice(0, 3)), n ? h('small', null, String(n)) : ''),
            h('div', { class: 'kc-grid' }, monthCells(y, i + 1, byDay, true)));
        })), legend);
  return h('section', { class: 'kc-sec' }, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Calendar')), body);
}

// Dates down the left (they stay put while you scroll sideways), details across.
function firingLog(list) {
  const rows = [...list].sort((a, b) => b.fired_on.localeCompare(a.fired_on) || String(b.created_at).localeCompare(String(a.created_at)));
  const total = rows.reduce((a, f) => a + (f.earned != null ? paise(f.earned) : 0), 0);
  const d = (iso) => { const dt = new Date(iso + 'T00:00:00'); return h('span', null, h('b', null, fmtDate(iso)), h('small', null, dt.toLocaleDateString('en-IN', { weekday: 'short' }))); };
  const open = (f) => import('../forms/firing.js').then((m) => m.openFiringForm(f));
  return h('div', { class: 'log-wrap' }, h('table', { class: 'log' },
    h('thead', null, h('tr', null, ['Date', 'No.', 'Firing', 'Cone', 'Speed', 'Preheat', 'Hold', 'Time taken', 'Cost of firing'].map((t, i) => h('th', { class: i === 0 ? 'stick' : i === 8 ? 'num' : '' }, t)))),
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
// ---------------------------------------------------------------- notes: a Pinterest-style grid
// Cards keep their photo's shape, so the columns stagger; text-only notes are paper-coloured cards.
async function notesView() {
  const { spinner } = await import('../spinner.js');
  const top = spinner();
  const inner = await notesInner();
  return h('div', { class: 'notes-view' }, top, inner);
}
async function notesInner() {
  let list;
  try { list = await api.rpc('note_list'); }
  catch (e) {
    if (/note_list|PGRST202|does not exist|schema cache/i.test(e.message || '')) return h('div', { class: 'err-box' }, 'Notes need a one-time database update. Open the app’s update screen and run it.');
    throw e;
  }
  if (!list.length) {
    // a faint preview of the grid it will become, with the invitation on top
    const ghost = (cls, inner) => h('div', { class: 'ng-card ' + cls }, inner);
    const lines = (n) => Array.from({ length: n }, (_, i) => h('i', { style: { width: `${[92, 78, 86, 60, 70][i % 5]}%` } }));
    return h('div', { class: 'notes-zero' },
      h('div', { class: 'ng-grid', 'aria-hidden': 'true' },
        h('div', { class: 'ng-col' },
          ghost('photo', [h('div', { class: 'ng-img a' }), h('div', { class: 'ng-lines' }, lines(2))]),
          ghost('paper', h('div', { class: 'ng-lines' }, lines(4)))),
        h('div', { class: 'ng-col' },
          ghost('paper', h('div', { class: 'ng-lines' }, lines(3))),
          ghost('photo', [h('div', { class: 'ng-img b' }), h('div', { class: 'ng-lines' }, lines(2))]))),
      h('div', { class: 'nz-msg' },
        h('div', { class: 'nz-ic' }, icon('edit')),
        h('h3', null, 'Your ideas'),
        h('p', null, 'Glaze recipes, sketches, kiln notes, ideas to try. Photos welcome.'),
        h('p', { class: 'nz-hint' }, 'Tap ', h('span', { class: 'nz-plus' }, icon('plus')), ' to add the first one.')));
  }
  const open = (n) => import('../forms/note.js').then((m) => m.openNoteForm(n));
  // the grid grows with the ideas: one spans the width, then two columns (up to four on a computer).
  // Real columns (not CSS multi-column, which clips the cards' shadows in Safari): each card goes
  // into the shortest column so far, keeping the order top to bottom.
  const cards = list.map((n) => {
    const photo = (n.media || []).find((m) => m.mime !== 'application/pdf');
    const more = (n.media || []).length - 1;
    return h('button', { type: 'button', class: 'note-card' + (photo ? ' has-photo' : ''), onclick: () => open(n) },
      photo ? h('div', { class: 'nc-img', style: photo.width && photo.height ? { aspectRatio: `${photo.width} / ${photo.height}` } : {} },
        simg(photo.thumb_path || photo.path), more > 0 ? h('span', { class: 'nc-more' }, `+${more}`) : null) : null,
      (n.title || n.body || n.pinned) ? h('div', { class: 'nc-text' },
        n.pinned ? h('span', { class: 'nc-pin' }, icon('pushpin')) : null,
        n.title ? h('div', { class: 'nc-title' }, n.title) : null,
        n.body ? h('div', { class: 'nc-body' + (photo ? ' short' : '') }, n.body) : null) : null,
      h('div', { class: 'nc-date' }, relDay(n.updated_at.slice(0, 10))));
  });
  // rough height of each card in column widths, to balance the columns
  const est = list.map((n) => {
    const photo = (n.media || []).find((m) => m.mime !== 'application/pdf');
    const img = photo ? (photo.width && photo.height ? photo.height / photo.width : 1) : 0;
    const text = ((n.title ? 1 : 0) + Math.min(photo ? 3 : 8, Math.ceil((n.body || '').length / 22))) * 0.12 + 0.22;
    return img + text;
  });
  const grid = h('div', { class: 'notes-grid', dataset: { n: String(Math.min(list.length, 4)) } });
  const colsFor = () => list.length === 1 ? 1 : Math.min(list.length, innerWidth >= 1100 ? 4 : innerWidth >= 720 ? 3 : 2);
  let laid = 0;
  const lay = () => {
    const n = colsFor();
    if (n === laid) return;
    laid = n;
    const cols = Array.from({ length: n }, () => h('div', { class: 'idea-col' })), heights = cols.map(() => 0);
    cards.forEach((c, i) => { const k = heights.indexOf(Math.min(...heights)); cols[k].append(c); heights[k] += est[i]; });
    clear(grid, ...cols);
  };
  lay();
  const onResize = () => { if (!grid.isConnected) { removeEventListener('resize', onResize); return; } lay(); };
  addEventListener('resize', onResize, { passive: true });
  return grid;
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
  if (!list.length && !pieces.length) return h('div', { class: 'panel pad empty-tips tinted' }, h('div', { class: 'et-heart' }, icon('heart')),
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
      h('div', { class: 'dp-wrap' }, h('button', { type: 'button', class: 'sp-frame', 'aria-label': `See ${p.title} full size`,
        onclick: () => import('../images.js').then((m) => m.lightbox([{ url: p.image, title: p.title, attrs: [[p.artist, p.year].filter(Boolean).join(', ')], link: { href: p.url, label: `See it at ${museumOf(p).short}` } }])) }, img), heart),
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
