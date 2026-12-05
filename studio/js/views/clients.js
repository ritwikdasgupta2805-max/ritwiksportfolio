import { api } from '../api.js';
import { h, clear, skeleton, empty, paise, inr, fmtPhone, relDay, debounce, initials, select } from '../ui.js';
import { icon } from '../icons.js';
import { textMatch } from '../search.js';

const state = { q: '', filter: 'all', sort: 'name' };

export async function render(page) {
  const newBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/client.js').then((m) => m.openClientForm()) }, icon('plus'), 'New client');
  page.append(h('header', { class: 'head' }, h('div', null, h('h1', null, 'Clients'), h('p', { class: 'sub' }, 'Everyone the studio works with, and what they’ve ordered and paid.')), h('div', { class: 'actions' }, newBtn)));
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
  const sortSel = select([['name', 'Sort: name'], ['recent', 'Sort: recent activity'], ['due', 'Sort: amount due'], ['received', 'Sort: total paid']], state.sort, { class: 'chip', 'aria-label': 'Sort clients' });
  sortSel.onchange = () => { state.sort = sortSel.value; draw(); };
  const out = h('div');
  clear(body, h('div', { class: 'toolbar' }, h('label', { class: 'search' }, icon('search'), searchI)), h('div', { class: 'toolbar' }, chips, sortSel), out);

  // Nothing to search or filter yet: show only the empty state.
  if (!list.length) [...body.children].forEach((c) => c !== out && c.remove());

  function draw() {
    const rows = list.filter((c) => (state.filter !== 'owing' || paise(c.outstanding) > 0) && (state.filter !== 'active' || c.active_orders > 0)
      && textMatch(state.q, c.name, c.phone, c.code, c.email, c.order_codes, c.project_names));
    rows.sort({
      name: (a, b) => a.name.localeCompare(b.name),
      recent: (a, b) => String(b.last_activity).localeCompare(String(a.last_activity)),
      due: (a, b) => paise(b.outstanding) - paise(a.outstanding),
      received: (a, b) => paise(b.received) - paise(a.received),
    }[state.sort]);
    if (!list.length) return clear(out, empty('No clients yet', 'Add clients here, or straight from a transaction, order or project.', null, 'clients'));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('No matching clients', 'Search works on names, phone numbers, order IDs and project names.', null, 'search')));
    clear(out,
      h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, h('th', null, 'Client'), h('th', null, 'Phone'), h('th', { class: 'r' }, 'Active orders'), h('th', { class: 'r' }, 'Due'), h('th', { class: 'r' }, 'Paid in total'), h('th', null, 'Last activity'))),
        h('tbody', null, rows.map((c) => h('tr', { onclick: () => (location.hash = `#/clients/${c.id}`) },
          h('td', null, h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } }, h('span', { class: 'avatar', style: { width: '36px', height: '36px', fontSize: '15px', borderRadius: '11px' } }, initials(c.name)),
            h('div', null, h('a', { href: `#/clients/${c.id}`, style: { color: 'var(--ink)', fontWeight: 650 } }, c.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, c.code)))),
          h('td', { class: 'num' }, fmtPhone(c.phone) || h('span', { class: 'muted' }, '–')),
          h('td', { class: 'r num' }, c.active_orders || h('span', { class: 'muted' }, '0')),
          h('td', { class: 'r' }, paise(c.outstanding) > 0 ? h('b', { class: 'out num' }, inr(paise(c.outstanding))) : h('span', { class: 'muted' }, '–')),
          h('td', { class: 'r num' }, inr(paise(c.received))),
          h('td', { class: 'muted' }, relDay(c.last_activity))))))),
      h('div', { class: 'panel list only-mob' }, rows.map((c) => h('a', { class: 'row', href: `#/clients/${c.id}` },
        h('span', { class: 'avatar' }, initials(c.name)),
        h('div', { class: 'grow' }, h('div', { class: 't' }, c.name), h('div', { class: 's' }, [fmtPhone(c.phone), c.active_orders ? `${c.active_orders} active order${c.active_orders > 1 ? 's' : ''}` : null].filter(Boolean).join(', ') || c.code)),
        paise(c.outstanding) > 0 && h('div', { class: 'end' }, h('div', { class: 'tx-amt out' }, inr(paise(c.outstanding))), h('div', { class: 's' }, 'due'))))));
  }
  draw();
}
