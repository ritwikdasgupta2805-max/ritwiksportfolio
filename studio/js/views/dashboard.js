import { api } from '../api.js';
import { h, paise, inr, fmtDate, dueText, relDay, skeleton, simg, clear, statusTag, ORDER_STATUS, MONTHS_LONG, todayISO, plural } from '../ui.js';
import { icon } from '../icons.js';
import { stageTiles } from './project-bits.js';

const open = (mod, fn, ...a) => import(`../forms/${mod}.js`).then((m) => m[fn](...a));

function greeting() {
  const hr = +new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' }).format(new Date());
  return hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
}

export async function render(page) {
  const head = h('div', { class: 'today' }, h('h1', null, greeting()), h('p', { class: 'muted' }, 'Loading the studio…'));
  page.append(head, skeleton(5));
  const d = await api.rpc('dashboard');
  page.lastChild.remove();

  const overdue = d.overdue.length, due = paise(d.outstanding);
  const bits = [];
  if (overdue) bits.push([h('b', null, `${plural(overdue, 'stage')} ${overdue === 1 ? 'is' : 'are'} overdue`)]);
  if (d.upcoming.length) bits.push([h('b', null, plural(d.upcoming.length, 'deadline')), ' in the next two weeks']);
  if (due > 0) bits.push([h('b', null, inr(due)), ' still due from clients']);
  const today = todayISO();
  const dateLine = `${fmtDate(today, { year: false })}, ${new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(new Date())}`;
  clear(head, h('p', { class: 'muted', style: { margin: '0 0 6px', fontWeight: 600 } }, dateLine), h('h1', null, greeting()),
    h('p', null, bits.length ? [...sentence(bits), '.'] : d.active_project_count ? 'Nothing needs your attention right now.' : 'Start by adding a client, a project or today’s first transaction.'));

  const qa = h('div', { class: 'quick-actions' },
    h('button', { class: 'btn primary', onclick: () => open('transaction', 'openTransactionForm') }, icon('plus'), 'Add transaction'),
    h('button', { class: 'btn', onclick: () => open('order', 'openOrderForm') }, icon('order'), 'Create order'),
    h('button', { class: 'btn', onclick: () => open('project', 'openProjectForm') }, icon('projects'), 'Add project'),
    h('button', { class: 'btn', onclick: () => open('product', 'openProductForm') }, icon('inventory'), 'Add inventory item'),
    h('button', { class: 'btn', onclick: () => open('client', 'openClientForm') }, icon('clients'), 'Add client'));

  // ---------------------------------------------------------------- attention
  const attnRows = [
    ...d.overdue.map((s) => h('a', { class: 'row', href: `#/projects/${s.project_id}` }, h('span', { class: 'dir-dot out' }, icon('alert')),
      h('div', { class: 'grow' }, h('div', { class: 't' }, `${s.name}`), h('div', { class: 's' }, `${s.project_name}`)),
      h('div', { class: 'end when out' }, dueText(s.planned_date)))),
    ...d.upcoming.map((s) => h('a', { class: 'row', href: `#/projects/${s.project_id}` }, h('span', { class: 'dir-dot', style: { background: 'var(--cobalt-wash)', color: 'var(--cobalt)' } }, icon('clock')),
      h('div', { class: 'grow' }, h('div', { class: 't' }, s.name), h('div', { class: 's' }, s.project_name)),
      h('div', { class: 'end when ink2' }, relDay(s.planned_date)))),
    ...d.outstanding_orders.map((o) => h('a', { class: 'row', href: `#/orders/${o.id}` }, h('span', { class: 'dir-dot', style: { background: 'var(--ochre-wash)', color: 'var(--ochre)' } }, icon('finance')),
      h('div', { class: 'grow' }, h('div', { class: 't' }, o.client_name), h('div', { class: 's' }, `${o.code} ${o.name}`)),
      h('div', { class: 'end' }, h('div', { class: 'tx-amt' }, inr(paise(o.outstanding))), h('div', { class: 's' }, 'still due')))),
  ];
  const attention = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Needs attention')),
    attnRows.length ? h('div', { class: 'panel list attn' }, attnRows)
      : h('div', { class: 'panel pad muted' }, 'No overdue stages, deadlines this fortnight or unpaid orders.'));

  const projects = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Active projects'), h('a', { class: 'link', href: '#/projects' }, `All ${d.active_project_count}`)),
    d.active_projects.length ? h('div', { class: 'panel list' }, d.active_projects.map((p) => h('a', { class: 'row', href: `#/projects/${p.id}` },
      h('div', { class: 'grow' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, [p.client_name, p.current_stage ? `now: ${p.current_stage}` : 'all stages done'].filter(Boolean).join(', '))),
      h('div', { class: 'end', style: { display: 'grid', justifyItems: 'end', gap: '6px' } }, stageTiles(p.progress, true),
        h('div', { class: 's ' + (p.is_delayed ? 'out' : ''), style: { fontWeight: 600 } }, p.is_delayed ? 'Delayed' : p.next_due ? relDay(p.next_due) : p.deadline ? `Deadline ${fmtDate(p.deadline)}` : `${p.progress}%`)))))
      : h('div', { class: 'panel pad muted' }, 'No active projects. ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); open('project', 'openProjectForm'); } }, 'Start one')));

  // ---------------------------------------------------------------- money
  const m = d.month;
  const inc = paise(m.income), exp = paise(m.expense), pinc = paise(m.prev_income);
  const monthName = MONTHS_LONG[+today.slice(5, 7) - 1];
  const change = pinc > 0 ? Math.round(((inc - pinc) / pinc) * 100) : null;
  const money = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, monthName), h('a', { class: 'link', href: '#/finance' }, 'Finance')),
    h('div', { class: 'figures', style: { gridTemplateColumns: 'repeat(2, 1fr)' } },
      h('div', null, h('div', { class: 'k' }, 'Received'), h('div', { class: 'v in' }, inr(inc)), h('div', { class: 'd' }, change == null ? 'So far this month' : `${change >= 0 ? 'Up' : 'Down'} ${Math.abs(change)}% on last month`)),
      h('div', null, h('div', { class: 'k' }, 'Spent'), h('div', { class: 'v out' }, inr(exp)), h('div', { class: 'd' }, 'So far this month')),
      h('div', null, h('div', { class: 'k' }, 'Net cash flow'), h('div', { class: 'v' }, inr(inc - exp, { sign: true }))),
      h('div', null, h('div', { class: 'k' }, 'Due from clients'), h('div', { class: 'v' }, inr(due)))));

  const recentTx = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Recent transactions'), h('a', { class: 'link', href: '#/finance?tab=ledger' }, 'Ledger')),
    d.recent_transactions.length ? h('div', { class: 'panel list' }, d.recent_transactions.map((t) => h('div', { class: 'row', onclick: async () => {
      const full = await api.rpc('transaction_get', { tid: t.id });
      if (full) open('transaction', 'openTransactionForm', full);
    } },
      h('span', { class: 'dir-dot ' + t.direction }, icon(t.direction)),
      h('div', { class: 'grow' }, h('div', { class: 't' }, t.person_name || t.client_name || t.description || (t.direction === 'in' ? 'Money received' : 'Money sent')),
        h('div', { class: 's' }, [t.category_name, t.description, relDay(t.occurred_on)].filter(Boolean).join(', '))),
      h('div', { class: 'end tx-amt ' + t.direction }, (t.direction === 'in' ? '+' : '−') + inr(paise(t.amount))))))
      : h('div', { class: 'panel pad muted' }, 'No transactions yet.'));

  const orders = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Recent orders'), h('a', { class: 'link', href: '#/clients' }, 'Clients')),
    d.recent_orders.length ? h('div', { class: 'panel list' }, d.recent_orders.map((o) => h('a', { class: 'row', href: `#/orders/${o.id}` },
      h('div', { class: 'grow' }, h('div', { class: 't' }, `${o.client_name}`), h('div', { class: 's' }, `${o.code} ${o.name}, ${plural(o.pieces, 'piece')}`)),
      h('div', { class: 'end' }, statusTag(ORDER_STATUS, o.status)))))
      : h('div', { class: 'panel pad muted' }, 'No orders yet.'));

  const inv = d.inventory;
  const shelf = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Inventory'), h('a', { class: 'link', href: '#/gallery' }, 'Gallery')),
    h('div', { class: 'panel' },
      h('div', { style: { padding: '14px 16px 0', color: 'var(--ink-2)' } }, `${plural(inv.products, 'product')}, ${plural(inv.pieces, 'piece')}, ${plural(inv.images, 'photo')}`),
      inv.recent.length ? h('div', { class: 'mini-shelf' }, inv.recent.map((p) => h('a', { href: `#/inventory/${p.id}`, title: p.name }, simg(p.image_thumb, { alt: p.name }))))
        : h('div', { style: { padding: '8px 16px 16px' } }, h('a', { href: '#/inventory' }, 'Add the first piece'))));

  page.append(head, qa, h('div', { class: 'grid2' }, h('div', null, attention, projects, orders), h('div', null, money, recentTx, shelf)));
}

// Joins phrases (arrays of text and <b> nodes) into one sentence: "a, b and c".
function sentence(parts) {
  const out = [];
  parts.forEach((p, i) => { if (i) out.push(i === parts.length - 1 ? ' and ' : ', '); out.push(...p); });
  const first = out[0];
  if (first instanceof Node) first.textContent = first.textContent[0].toUpperCase() + first.textContent.slice(1);
  else out[0] = first[0].toUpperCase() + first.slice(1);
  return out;
}
