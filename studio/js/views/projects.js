import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, empty, statusTag, PROJECT_STATUS, debounce, todayISO, filterBar, inr, paise } from '../ui.js';

// The agreed order at a glance, like a small receipt: each piece with its price, and a total when there are several.
const orderItems = (p) => p.final_order || [];
const pieceName = (i) => (Number(i.quantity) === 1 ? i.piece : `${Number(i.quantity)} ${i.piece}`);
const orderPieces = (p) => orderItems(p).map(pieceName).join(', ');
const lineAmount = (i) => (i.unit_price == null ? null : Number(i.quantity) * Number(i.unit_price));
function orderTotal(p) {
  const total = orderItems(p).reduce((t, i) => t + (lineAmount(i) || 0), 0);
  return total > 0 ? h('b', { class: 'pr-amt' }, inr(paise(total))) : '';
}
function receipt(p) {
  const items = orderItems(p);
  if (!items.length) return '';
  const shown = items.length > 3 ? items.slice(0, 2) : items;
  const total = items.reduce((t, i) => t + (lineAmount(i) || 0), 0);
  return h('div', { class: 'pr-receipt' },
    shown.map((i) => h('div', { class: 'rc-line' }, h('span', null, pieceName(i)), lineAmount(i) != null ? h('b', null, inr(paise(lineAmount(i)))) : '')),
    items.length > shown.length && h('div', { class: 'rc-line rc-more' }, h('span', null, `+ ${items.length - shown.length} more`)),
    items.length > 1 && total > 0 && h('div', { class: 'rc-line rc-total' }, h('span', null, 'Total'), h('b', null, inr(paise(total)))));
}
function orderLine(p) {   // the wide table: pieces and total under the project name
  if (!orderItems(p).length) return '';
  return h('div', { class: 'pr-order' }, h('span', null, orderPieces(p)), orderTotal(p));
}
import { icon } from '../icons.js';
import { textMatch } from '../search.js';
import { dueLine, startedText, catTag } from './project-bits.js';

const state = { q: '', filter: 'active', client: '', category: '', sort: 'deadline' };
const FILTERS = [['active', 'Active'], ['delayed', 'Delayed'], ['completed', 'Completed'], ['all', 'All']];

export async function render(page, _p, query) {
  if (query.filter) state.filter = query.filter;
  const newBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/project.js').then((m) => m.openProjectForm()) }, icon('plus'), 'New project');
  page.append(h('header', { class: 'head' }, h('div', null, h('h1', null, 'Projects'), ), h('div', { class: 'actions' }, newBtn)));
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
  const filters = filterBar([{ key: 'category', label: 'Type', options: [['small', 'Small'], ['bulk', 'Bulk'], ['art', 'Art']] },
    ...(clientIds.length > 1 ? [{ key: 'client', label: 'Client', options: clientIds.map((id) => [id, list.find((p) => p.client_id === id).client_name]).sort((a, b) => a[1].localeCompare(b[1])) }] : [])], state, () => draw());
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));

  const out = h('div');
  clear(body, h('div', { class: 'search-row' }, h('label', { class: 'search' }, icon('search'), searchI), list.length ? filters.button : null),
    filters.pills, h('div', { class: 'toolbar chips' }, chips), out);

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
          h('td', null, h('a', { href: `#/projects/${p.id}`, style: { color: 'var(--ink)', fontWeight: 600 } }, p.name), ' ', catTag(p.category), h('div', { class: 'ref' }, p.code), orderLine(p)),
          h('td', null, p.client_name || h('span', { class: 'muted' }, 'No client')),
          h('td', null, whenCell(p)),
          h('td', null, ['on_hold', 'cancelled', 'completed'].includes(p.status) ? statusTag(PROJECT_STATUS, p.status) : h('span', { class: 'muted' }, `${p.done_stages} of ${p.total_stages} done`))))))),
      h('div', { class: 'panel list only-mob' }, rows.map((p) => h('a', { class: 'row pr-row pr-card', href: `#/projects/${p.id}` },
        // name and client, with the type and the chevron on the right
        h('div', { class: 'pr-head' },
          h('div', { class: 'grow' }, h('div', { class: 't pr-title' }, h('span', null, p.name)),
            p.client_name && h('div', { class: 's pr-client' }, p.client_name)),
          ['on_hold', 'cancelled'].includes(p.status) && statusTag(PROJECT_STATUS, p.status),
          p.category && h('div', { class: 'pr-cat' }, catTag(p.category)),
          icon('right', 'chev')),
        receipt(p),
        !finished(p) && h('div', { class: 'pr-when' }, whenCell(p))))));
  }
  draw();
  void lk;
}
