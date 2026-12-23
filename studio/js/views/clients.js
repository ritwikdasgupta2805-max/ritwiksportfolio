import { api } from '../api.js';
import { h, clear, skeleton, empty, paise, inr, fmtPhone, relDay, debounce, initials, glazeFor, select, searchTool, waHref } from '../ui.js';
import { icon } from '../icons.js';
import { textMatch } from '../search.js';

const state = { q: '', filter: 'all', sort: 'name' };

export async function render(page) {
  const newBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/client.js').then((m) => m.openClientForm()) }, icon('plus'), 'New client');
  const tools = h('div', { class: 'head-tools' });
  page.append(h('header', { class: 'head with-tools' }, h('div', null, h('h1', null, 'Clients'), ), h('div', { class: 'actions with-tools' }, tools, newBtn)));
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

// Phones, phone-book style. Whoever owes money comes first, as rose colour cards (largest amount at
// the top) with the amount and call / WhatsApp buttons. Everyone else follows A to Z under letter
// headings, as plain rows with the same buttons, and an A–Z index on the right jumps to a letter.
function mobileList(rows) {
  const detail = (c) => c.active_orders ? `${c.active_orders} active order${c.active_orders > 1 ? 's' : ''}`
    : paise(c.received) > 0 ? `${inr(Math.round(paise(c.received) / 100) * 100)} paid in total` : (fmtPhone(c.phone) || 'No orders yet');
  const go = (c) => () => (location.hash = `#/clients/${c.id}`);
  const acts = (c, cls) => {
    if (!c.phone) return null;
    const a = (href, ic, label, extra) => h('a', { class: cls, href, 'aria-label': `${label} ${c.name}`, onclick: (e) => e.stopPropagation(), ...extra }, icon(ic));
    return h('div', { class: 'ct-acts' }, a(`tel:${c.phone}`, 'phone', 'Call'), a(waHref(c.phone), 'chat', 'WhatsApp', { target: '_blank', rel: 'noopener' }));
  };
  const link = (c, cls, ...kids) => h('div', { class: cls, role: 'link', tabindex: '0', onclick: go(c), onkeydown: (e) => { if (e.key === 'Enter') go(c)(); } }, ...kids);

  const owe = rows.filter((c) => paise(c.outstanding) > 0).sort((a, b) => paise(b.outstanding) - paise(a.outstanding));
  const rest = rows.filter((c) => !(paise(c.outstanding) > 0));
  const total = owe.reduce((a, c) => a + paise(c.outstanding), 0);
  const oweCards = owe.map((c) => link(c, 'ct-owe',
    h('div', { class: 'ct-owe-name' }, c.name),
    h('div', { class: 'ct-owe-amt' }, inr(Math.round(paise(c.outstanding) / 100) * 100)),
    h('div', { class: 'ct-owe-sub' }, detail(c)),
    acts(c, 'ct-act on-colour') || h('span'), h('i', { class: 'ct-ring' })));

  const letterOf = (c) => { const ch = (c.name || '').trim()[0]?.toUpperCase() || '#'; return /[A-Z]/.test(ch) ? ch : '#'; };
  const byLetter = new Map();
  [...rest].sort((a, b) => a.name.localeCompare(b.name)).forEach((c) => { const l = letterOf(c); if (!byLetter.has(l)) byLetter.set(l, []); byLetter.get(l).push(c); });
  const letters = [...byLetter.keys()].sort((a, b) => (a === '#') - (b === '#') || a.localeCompare(b));
  const book = letters.map((l) => h('section', { class: 'ct-sec', id: `ct-${l}` },
    h('div', { class: 'ct-letter' }, l),
    h('div', { class: 'panel ct-book' }, byLetter.get(l).map((c) => link(c, 'ct-row',
      h('div', { class: 'ct-row-main' }, h('div', { class: 'ct-name' }, c.name), h('div', { class: 'ct-sub' }, detail(c))),
      acts(c, 'ct-act'))))));
  const wrap = h('div', { class: 'only-mob ct' },
    owe.length ? [h('div', { class: 'ct-head' }, h('span', { class: 'ct-dot' }), 'Owes you', h('span', { class: 'ct-total' }, inr(Math.round(total / 100) * 100))), oweCards] : null,
    rest.length && owe.length ? h('div', { class: 'ct-head ct-head-all' }, 'Everyone') : null,
    book);
  // the A–Z index lives on the screen edge (outside the page, which may be moving), and goes when the page does
  document.querySelectorAll('.ct-index').forEach((n) => n.remove());
  const index = letters.length > 4 ? h('nav', { class: 'ct-index', 'aria-label': 'Jump to letter' }, letters.map((l) => h('button', { type: 'button', onclick: () => document.getElementById(`ct-${l}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, l))) : null;
  if (index) {
    document.body.append(index);
    const gone = () => { if (!wrap.isConnected) { index.remove(); removeEventListener('hashchange', gone); } };
    addEventListener('hashchange', () => setTimeout(gone, 50));
  }

  if (index) wrap.classList.add('has-index');
  return wrap;
}
