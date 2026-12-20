import { api } from '../api.js';
import { h, clear, skeleton, empty, paise, inr, fmtPhone, relDay, debounce, initials, glazeFor, select, searchTool } from '../ui.js';
import { icon } from '../icons.js';
import { textMatch } from '../search.js';

const state = { q: '', filter: 'all', sort: 'name' };

export async function render(page) {
  const newBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/client.js').then((m) => m.openClientForm()) }, icon('plus'), 'New client');
  const tools = h('div', { class: 'head-tools' });
  page.append(h('header', { class: 'head' }, h('div', null, h('h1', null, 'Clients'), ), h('div', { class: 'actions' }, tools, newBtn)));
  const body = h('div', null, skeleton(6));
  page.append(body);
  const list = await api.rpc('client_list');

  const searchI = h('input', { type: 'search', placeholder: 'Name, phone, order ID or project', value: state.q, 'aria-label': 'Search clients' });
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));
  const owing = list.filter((c) => paise(c.outstanding) > 0).length;
  const active = list.filter((c) => c.active_orders > 0).length;
  const chips = h('div', { class: 'chips' });
  const F = [['all', 'All', list.length], ['owing', 'Owes money', owing], ['active', 'Active orders', active]];
  const renderChips = () => clear(chips, F.map(([k, l, n]) => h('button', { class: 'chip' + (state.filter === k ? ' on' : ''), onclick: () => { state.filter = k; renderChips(); draw(); } }, l, h('span', { class: 'n' }, n))));
  renderChips();
  const out = h('div');
  const search = searchTool(searchI, 'Search clients');
  clear(tools, search.button);
  clear(body, search.drop, h('div', { class: 'toolbar chips' }, chips), out);

  // Nothing to search or filter yet: show only the empty state.
  if (!list.length) [...body.children].forEach((c) => c !== out && c.remove());

  function draw() {
    const rows = list.filter((c) => (state.filter !== 'owing' || paise(c.outstanding) > 0) && (state.filter !== 'active' || c.active_orders > 0)
      && textMatch(state.q, c.name, c.phone, c.code, c.email, c.order_codes, c.project_names));
    // Anyone with money due always comes first, largest amount at the top; everyone else follows in the usual order.
    const due = (c) => Math.max(0, paise(c.outstanding));
    const rest = state.filter === 'active' ? (a, b) => String(b.last_activity).localeCompare(String(a.last_activity))
      : (a, b) => a.name.localeCompare(b.name);
    rows.sort((a, b) => (due(b) > 0) - (due(a) > 0) || due(b) - due(a) || rest(a, b));
    if (!list.length) return clear(out, empty('No clients yet', 'Add clients here, or straight from a transaction, order or project.', null, 'clients'));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('No matching clients', 'Search works on names, phone numbers, order IDs and project names.', null, 'search')));
    clear(out,
      h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, h('th', null, 'Client'), h('th', null, 'Phone'), h('th', { class: 'r' }, 'Active orders'), h('th', { class: 'r' }, 'Due'), h('th', { class: 'r' }, 'Paid in total'), h('th', null, 'Last activity'))),
        h('tbody', null, rows.map((c) => h('tr', { onclick: () => (location.hash = `#/clients/${c.id}`) },
          h('td', null, h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } }, h('span', { class: 'avatar', style: { width: '36px', height: '36px', fontSize: '15px', borderRadius: '11px' , '--ac': glazeFor(c.name) } }, initials(c.name)),
            h('div', null, h('a', { href: `#/clients/${c.id}`, style: { color: 'var(--ink)', fontWeight: 650 } }, c.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, c.code)))),
          h('td', { class: 'num' }, fmtPhone(c.phone) || h('span', { class: 'muted' }, '–')),
          h('td', { class: 'r num' }, c.active_orders || h('span', { class: 'muted' }, '0')),
          h('td', { class: 'r' }, paise(c.outstanding) > 0 ? h('b', { class: 'out num' }, inr(paise(c.outstanding))) : h('span', { class: 'muted' }, '–')),
          h('td', { class: 'r num' }, inr(paise(c.received))),
          h('td', { class: 'muted' }, relDay(c.last_activity))))))),
      mobileList(rows));
  }
  draw();
}

// Phones: who owes money first, in its own group with the total, then everyone else A to Z.
// One line of detail each (active orders, else the phone), the amount on the right, hairlines from the text.
function mobileList(rows) {
  const owe = rows.filter((c) => paise(c.outstanding) > 0), rest = rows.filter((c) => !(paise(c.outstanding) > 0));
  const row = (c) => {
    const due = paise(c.outstanding);
    const sub = c.active_orders ? `${c.active_orders} active order${c.active_orders > 1 ? 's' : ''}` : fmtPhone(c.phone) || '';
    return h('a', { class: 'cl-row', href: `#/clients/${c.id}` },
      h('span', { class: 'cl-av', style: { '--ac': glazeFor(c.name) } }, initials(c.name)),
      h('div', { class: 'cl-main' }, h('div', { class: 'cl-name' }, c.name), sub ? h('div', { class: 'cl-sub' }, sub) : null),
      due > 0 ? h('div', { class: 'cl-due' }, inr(Math.round(due / 100) * 100)) : null,
      icon('right', 'cl-chev'));
  };
  const group = (title, note, list) => list.length ? h('section', { class: 'cl-group' },
    h('div', { class: 'cl-head' }, h('span', null, title), note ? h('span', { class: 'cl-note' }, note) : null),
    h('div', { class: 'panel cl-list' }, list.map(row))) : null;
  const total = owe.reduce((a, c) => a + paise(c.outstanding), 0);
  return h('div', { class: 'only-mob' },
    group('Money due', owe.length ? `${inr(Math.round(total / 100) * 100)} from ${owe.length}` : '', owe),
    group(owe.length ? 'Everyone else' : '', '', rest));
}

