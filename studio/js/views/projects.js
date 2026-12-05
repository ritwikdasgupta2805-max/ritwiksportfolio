import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, empty, fmtDate, relDay, statusTag, PROJECT_STATUS, debounce, select, todayISO } from '../ui.js';
import { icon } from '../icons.js';
import { textMatch } from '../search.js';
import { stageTiles } from './project-bits.js';

const state = { q: '', filter: 'active', client: '', sort: 'deadline' };
const FILTERS = [['active', 'Active'], ['delayed', 'Delayed'], ['completed', 'Completed'], ['all', 'All']];

export async function render(page, _p, query) {
  if (query.filter) state.filter = query.filter;
  const newBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/project.js').then((m) => m.openProjectForm()) }, icon('plus'), 'New project');
  page.append(h('header', { class: 'head' }, h('div', null, h('h1', null, 'Projects'), h('p', { class: 'sub' }, 'Commissions and their eight stages, from brief to delivery.')), h('div', { class: 'actions' }, newBtn)));
  const body = h('div', null, skeleton(5));
  page.append(body);
  const [list, lk] = await Promise.all([api.rpc('project_list'), store.lookups()]);

  const searchI = h('input', { type: 'search', placeholder: 'Search projects, clients or codes', value: state.q, 'aria-label': 'Search projects' });
  const counts = {
    active: list.filter((p) => ['active', 'on_hold'].includes(p.status)).length,
    delayed: list.filter((p) => p.is_delayed).length,
    completed: list.filter((p) => p.status === 'completed').length, all: list.length,
  };
  const chips = h('div', { class: 'chips' });
  const renderChips = () => clear(chips, FILTERS.map(([k, l]) => h('button', { class: 'chip' + (state.filter === k ? ' on' : ''), onclick: () => { state.filter = k; renderChips(); draw(); } }, l, h('span', { class: 'n' }, counts[k]))));
  renderChips();
  const clientIds = [...new Set(list.map((p) => p.client_id).filter(Boolean))];
  const clientSel = select([['', 'All clients'], ...clientIds.map((id) => [id, list.find((p) => p.client_id === id).client_name]).sort((a, b) => a[1].localeCompare(b[1]))], state.client, { class: 'chip' + (state.client ? ' on' : ''), 'aria-label': 'Filter by client' });
  clientSel.onchange = () => { state.client = clientSel.value; clientSel.classList.toggle('on', !!state.client); draw(); };
  const sortSel = select([['deadline', 'Sort: deadline'], ['recent', 'Sort: newest'], ['progress', 'Sort: progress'], ['name', 'Sort: name']], state.sort, { class: 'chip', 'aria-label': 'Sort projects' });
  sortSel.onchange = () => { state.sort = sortSel.value; draw(); };
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));

  const out = h('div');
  clear(body, h('div', { class: 'toolbar' }, h('label', { class: 'search' }, icon('search'), searchI)),
    h('div', { class: 'toolbar' }, chips, clientSel, sortSel), out);

  // Nothing to search or filter yet: show only the empty state.
  if (!list.length) [...body.children].forEach((c) => c !== out && c.remove());

  function draw() {
    let rows = list.filter((p) => {
      if (state.filter === 'active' && !['active', 'on_hold'].includes(p.status)) return false;
      if (state.filter === 'delayed' && !p.is_delayed) return false;
      if (state.filter === 'completed' && p.status !== 'completed') return false;
      if (state.client && p.client_id !== state.client) return false;
      return textMatch(state.q, p.name, p.code, p.client_name, p.description, p.current_stage);
    });
    const far = '9999-12-31';
    rows.sort({
      deadline: (a, b) => (a.next_due || a.deadline || far).localeCompare(b.next_due || b.deadline || far),
      recent: (a, b) => b.created_at.localeCompare(a.created_at),
      progress: (a, b) => b.progress - a.progress,
      name: (a, b) => a.name.localeCompare(b.name),
    }[state.sort]);
    if (!list.length) return clear(out, empty('No projects yet', 'Add a project to track a commission through brief, sample, firings and delivery.', null, 'projects'));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('No matching projects', 'Try another filter or search.', null, 'search')));
    const today = todayISO();
    const deadlineCell = (p) => p.deadline ? h('span', { class: p.deadline < today && !['completed', 'cancelled'].includes(p.status) ? 'out' : '' }, fmtDate(p.deadline)) : h('span', { class: 'muted' }, 'None');
    const stageCell = (p) => p.status === 'completed' ? 'All stages done' : p.current_stage || 'All stages done';
    clear(out,
      h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, ['Project', 'Client', 'Current stage', 'Progress', 'Deadline', 'Status'].map((c) => h('th', null, c)))),
        h('tbody', null, rows.map((p) => h('tr', { onclick: () => (location.hash = `#/projects/${p.id}`) },
          h('td', null, h('a', { href: `#/projects/${p.id}`, style: { color: 'var(--ink)', fontWeight: 650 } }, p.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, p.code)),
          h('td', null, p.client_name || h('span', { class: 'muted' }, 'No client')),
          h('td', null, stageCell(p), p.is_delayed && p.overdue_stages ? h('div', { class: 'out', style: { fontSize: '13px', fontWeight: 600 } }, `${p.overdue_stages} overdue`) : p.next_due ? h('div', { class: 'muted', style: { fontSize: '13px' } }, `Next due ${relDay(p.next_due).toLowerCase()}`) : null),
          h('td', null, h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } }, stageTiles(p.progress, true), h('span', { class: 'num muted' }, `${p.progress}%`))),
          h('td', null, deadlineCell(p)),
          h('td', null, p.is_delayed ? h('span', { class: 'tag red' }, 'Delayed') : statusTag(PROJECT_STATUS, p.status))))))),
      h('div', { class: 'panel list only-mob' }, rows.map((p) => h('a', { class: 'row', href: `#/projects/${p.id}`, style: { alignItems: 'flex-start' } },
        h('div', { class: 'grow' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, [p.client_name, stageCell(p)].filter(Boolean).join(', ')),
          h('div', { style: { marginTop: '10px', display: 'flex', gap: '10px', alignItems: 'center' } }, stageTiles(p.progress, true), h('span', { class: 'num muted', style: { fontSize: '13px' } }, `${p.progress}%`))),
        h('div', { class: 'end', style: { display: 'grid', gap: '6px', justifyItems: 'end' } },
          p.is_delayed ? h('span', { class: 'tag red' }, 'Delayed') : statusTag(PROJECT_STATUS, p.status),
          p.deadline && h('span', { class: 's' }, fmtDate(p.deadline)))))));
  }
  draw();
  void lk;
}
