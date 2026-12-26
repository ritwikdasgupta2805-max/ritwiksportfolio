import { enter, glideOn } from '../motion.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, empty, statusTag, PROJECT_STATUS, debounce, todayISO, filterBar, searchTool } from '../ui.js';

import { icon } from '../icons.js';
import { hintTone } from '../backdrop.js';
import { textMatch } from '../search.js';
import { dueLine, startedText, catTag } from './project-bits.js';

const state = { q: '', filter: 'active', client: '', category: '', sort: 'deadline' };
const FILTERS = [['active', 'Active'], ['delayed', 'Delayed'], ['completed', 'Completed'], ['all', 'All']];

export async function render(page, _p, query) {
  if (query.filter) state.filter = query.filter;
  const newBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/project.js').then((m) => m.openProjectForm()) }, icon('plus'), 'New project');
  const tools = h('div', { class: 'head-tools' });
  page.append(h('header', { class: 'head with-tools' }, h('div', null, h('h1', null, 'Projects'), ), h('div', { class: 'actions with-tools' }, tools, newBtn)));
  const body = h('div', null, skeleton(5));
  page.append(body);
  const [list, lk] = await Promise.all([api.rpc('project_list'), store.lookups()]);
  // when the phone is idle, fetch the ongoing projects' pages one by one, so opening one is instant
  (window.requestIdleCallback || ((f) => setTimeout(f, 800)))(async () => {
    for (const p of list.filter((x) => ['active', 'on_hold'].includes(x.status)).slice(0, 12)) {
      if (!document.contains(page)) return;
      await api.prefetch('project_detail', { pid: p.id }).catch(() => {});
    }
  }, { timeout: 2500 });

  const searchI = h('input', { type: 'search', placeholder: 'Search projects, clients or codes', value: state.q, 'aria-label': 'Search projects' });
  const counts = {
    active: list.filter((p) => ['active', 'on_hold'].includes(p.status)).length,
    delayed: list.filter((p) => p.is_delayed).length,
    completed: list.filter((p) => p.status === 'completed').length, all: list.length,
  };
  const chips = h('div', { class: 'chips' });
  const renderChips = () => glideOn(chips, () => clear(chips, FILTERS.map(([k, l]) => h('button', { class: 'chip' + (state.filter === k ? ' on' : ''), onclick: () => { const at = (f) => FILTERS.findIndex(([x]) => x === f), dir = Math.sign(at(k) - at(state.filter)); state.filter = k; renderChips(); if (dir) { draw(); [...out.children].forEach((x) => enter(x, dir)); } } }, l, h('span', { class: 'n' }, counts[k])))));
  renderChips();
  const clientIds = [...new Set(list.map((p) => p.client_id).filter(Boolean))];
  const filters = filterBar([{ key: 'category', label: 'Type', options: [['small', 'Small'], ['bulk', 'Bulk'], ['art', 'Art']] },
    ...(clientIds.length > 1 ? [{ key: 'client', label: 'Client', options: clientIds.map((id) => [id, list.find((p) => p.client_id === id).client_name]).sort((a, b) => a[1].localeCompare(b[1])) }] : [])], state, () => { draw(); [...out.children].forEach((x) => enter(x)); });
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));

  const out = h('div');
  // One row of status pills is the main filter; search and the extra filters are round buttons by the title
  const search = searchTool(searchI, 'Search projects');
  if (list.length) clear(tools, search.button, filters.button);
  clear(body, search.drop, h('div', { class: 'toolbar chips' }, chips), filters.pills, out);

  // Nothing to search or filter yet: show only the empty state.
  if (!list.length) [...body.children].forEach((c) => c !== out && c.remove());

  function draw() {
    let rows = list.filter((p) => {
      if (state.filter === 'active' && !['active', 'on_hold'].includes(p.status)) return false;
      if (state.filter === 'delayed' && !p.is_delayed) return false;
      if (state.filter === 'completed' && p.status !== 'completed') return false;
      if (state.client && p.client_id !== state.client) return false;
      if (state.category && p.category !== state.category) return false;
      return textMatch(state.q, p.name, p.code, p.client_name, p.description, p.current_stage);
    });
    // Late first, then the soonest deadline, then the one touched most recently.
    const far = '9999-12-31';
    const today = todayISO();
    const urgency = (p) => (p.current_stage_due && p.current_stage_due < today ? '0' : '1') + (p.current_stage_due || far);
    rows.sort(state.filter === 'completed' ? (a, b) => b.updated_at.localeCompare(a.updated_at)
      : (a, b) => urgency(a).localeCompare(urgency(b)) || b.updated_at.localeCompare(a.updated_at));
    if (!list.length) return clear(out, empty('No projects yet', 'Add a project to track a commission from brief to delivery.', null, 'projects'));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('No matching projects', 'Try another filter or search.', null, 'search')));
    const finished = (p) => p.status === 'completed' || !p.current_stage;
    const whenCell = (p) => finished(p) ? '' : !p.start_date ? h('span', { class: 'muted' }, 'Not started yet') : p.current_stage_due ? dueLine(p.current_stage_due, today) : h('span', { class: 'muted' }, startedText(p.current_stage_started, today));
    clear(out,
      h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, ['Project', 'Client', 'When', 'Status'].map((c) => h('th', null, c)))),
        h('tbody', null, rows.map((p) => h('tr', { onclick: () => (location.hash = `#/projects/${p.id}`) },
          h('td', null, h('a', { href: `#/projects/${p.id}`, style: { color: 'var(--ink)', fontWeight: 600 } }, p.name), ' ', catTag(p.category), h('div', { class: 'ref' }, p.code)),
          h('td', null, p.client_name || h('span', { class: 'muted' }, 'No client')),
          h('td', null, whenCell(p)),
          h('td', null, ['on_hold', 'cancelled', 'completed'].includes(p.status) ? statusTag(PROJECT_STATUS, p.status) : h('span', { class: 'muted' }, `${p.done_stages} of ${p.total_stages} done`))))))),
      h('div', { class: 'only-mob' }, groupedList(rows, today, finished, whenCell)));
  }
  draw();
  void lk;
}

// Phones: projects grouped by when they're next due. Projects with a date are colour cards (red when
// late, honey this week, violet next week, navy later) with their current stage and progress;
// the rest sit in a plain list. Completed projects stay a plain list.
const DAY = 86400000;
const daysBetween = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function whenTag(due, today) {
  const n = daysBetween(due, today);
  if (n < 0) return `${-n} ${-n === 1 ? 'day' : 'days'} late`;
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  const d = new Date(due + 'T00:00:00');
  return n < 7 ? WEEKDAY[d.getDay()] : `${d.getDate()} ${MON[d.getMonth()]}`;
}
function groupedList(rows, today, finished, whenCell) {
  const dueOf = (p) => (!finished(p) && p.start_date && !['on_hold', 'cancelled'].includes(p.status)) ? (p.current_stage_due || p.deadline || null) : null;
  // order on screen: this week first, then late, then the rest
  const groups = [
    { key: 'week', label: 'This week', tone: 'week', test: (n) => n >= 0 && n < 7 },
    { key: 'late', label: 'Late', tone: 'late', test: (n) => n < 0 },
    { key: 'next', label: 'Next week', tone: 'next', test: (n) => n >= 7 && n < 14 },
    { key: 'later', label: 'Later', tone: 'later', test: (n) => n >= 14 },
  ].map((g) => ({ ...g, items: [] }));
  const plain = [], paused = [], done = [];
  for (const p of rows) {
    const due = dueOf(p);
    if (due) groups.find((g) => g.test(daysBetween(due, today))).items.push([p, due]);
    else if (['on_hold', 'cancelled'].includes(p.status)) paused.push(p);
    else if (finished(p)) done.push(p);
    else plain.push(p);
  }
  const head = (label, tone, n) => h('div', { class: 'pg-head' }, h('span', { class: 'pg-dot ' + tone }), label, n > 1 ? h('span', { class: 'pg-n' }, String(n)) : null);
  const card = (p, due, tone) => {
    const pct = p.total_stages ? Math.round(100 * (p.done_stages || 0) / p.total_stages) : 0;
    hintTone(p.id, tone);
    return h('a', { class: 'pg-card ' + tone, href: `#/projects/${p.id}` },
      h('div', { class: 'pg-top' },
        h('div', { class: 'pg-text' }, h('div', { class: 'pg-name' }, p.name),
          h('div', { class: 'pg-sub' }, [p.client_name, p.current_stage].filter(Boolean).join(' · '))),
        h('span', { class: 'pg-tag' }, whenTag(due, today))),
      h('div', { class: 'pg-bar', role: 'img', 'aria-label': `${p.done_stages || 0} of ${p.total_stages || 0} stages done` }, h('i', { style: { width: pct + '%' } })),
      h('span', { class: 'pg-ring' }));
  };
  const row = (p) => h('a', { class: 'row pr-row pg-row', href: `#/projects/${p.id}` },
    h('span', { class: 'pg-rdot ' + (p.category === 'small' ? 'small' : 'bulk') }),
    h('div', { class: 'grow' }, h('div', { class: 't pr-title' }, h('span', null, p.name)),
      h('div', { class: 's pr-client' }, [p.client_name, finished(p) ? null : (p.current_stage || null)].filter(Boolean).join(' · ')),
      !finished(p) && h('div', { class: 'pr-when' }, whenCell(p))),
    ['on_hold', 'cancelled'].includes(p.status) && statusTag(PROJECT_STATUS, p.status),
    p.category && h('div', { class: 'pr-cat' }, catTag(p.category)));
  const listBox = (items) => h('div', { class: 'panel list pg-list' }, items.map(row));
  return h('div', { class: 'pg' },
    groups.filter((g) => g.items.length).map((g) => [head(g.label, g.tone, g.items.length), g.items.map(([p, due]) => card(p, due, g.tone))]),
    plain.length ? [head('No deadline', 'none', plain.length), listBox(plain)] : null,
    paused.length ? [head('Paused', 'none', paused.length), listBox(paused)] : null,
    done.length ? [head('Completed', 'done', done.length), listBox(done)] : null);
}
