import { api } from '../api.js';
import { h, clear, skeleton, paise, inr, fmtPhone, fmtDate, telHref, waHref, initials, seg, simg, statusTag, PROJECT_STATUS, METHODS, relDay, plural, toast, toastError, confirmSheet } from '../ui.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { orderBlock, txRows } from './shared.js';
import { stageTiles } from './project-bits.js';

const forms = (m) => import(`../forms/${m}.js`);
const tabMemory = {};

export async function render(page, [id], query) {
  page.append(skeleton(6));
  const d = await api.rpc('client_detail', { cid: id });
  const c = d.client;
  page.replaceChildren();
  const t = d.totals;
  const services = d.transactions.filter((x) => x.is_service && x.direction === 'in');

  page.append(
    h('a', { class: 'back', href: '#/clients' }, icon('left'), 'Clients'),
    h('header', { class: 'head', style: { alignItems: 'center' } },
      h('div', { style: { display: 'flex', gap: '16px', alignItems: 'center' } }, h('span', { class: 'avatar lg' }, initials(c.name)),
        h('div', null, h('h1', null, c.name), h('p', { class: 'sub', style: { marginTop: '2px' } }, `${c.code}, client since ${fmtDate(c.created_at.slice(0, 10))}`, c.archived_at ? ', archived' : ''))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => forms('client').then((m) => m.openClientForm(c)) }, icon('edit'), 'Edit'),
        h('button', { class: 'btn', onclick: () => forms('order').then((m) => m.openOrderForm(null, { client_id: c.id })) }, icon('order'), 'New order'),
        h('button', { class: 'btn primary', onclick: () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'in', client_id: c.id })) }, icon('plus'), 'Add payment'))),
    h('div', { class: 'contact-line', style: { marginBottom: '20px' } },
      c.phone && h('a', { href: telHref(c.phone) }, icon('phone'), fmtPhone(c.phone)),
      c.phone && h('a', { href: waHref(c.phone), target: '_blank', rel: 'noopener' }, 'WhatsApp'),
      c.email && h('a', { href: `mailto:${c.email}` }, icon('mail'), c.email),
      c.address && h('span', null, icon('pin'), c.address)),
    h('div', { class: 'figures' },
      h('div', null, h('div', { class: 'k' }, 'Paid in total'), h('div', { class: 'v in' }, inr(paise(t.received)))),
      h('div', null, h('div', { class: 'k' }, 'Still due'), h('div', { class: 'v ' + (paise(t.outstanding) > 0 ? 'out' : '') }, inr(paise(t.outstanding)))),
      h('div', null, h('div', { class: 'k' }, 'Orders'), h('div', { class: 'v' }, d.orders.length), h('div', { class: 'd' }, `${inr(paise(t.order_value))} in value`)),
      h('div', null, h('div', { class: 'k' }, 'Studio services'), h('div', { class: 'v' }, inr(paise(t.services))), h('div', { class: 'd' }, plural(services.length, 'visit')))),
    c.notes ? h('div', { class: 'panel pad', style: { marginTop: '14px', whiteSpace: 'pre-wrap', color: 'var(--ink-2)' } }, c.notes) : null);

  // ---------------------------------------------------------------- tabs
  const TABS = [['orders', `Orders ${d.orders.length}`], ['projects', `Projects ${d.projects.length}`], ['payments', `Payments ${d.transactions.length}`], ['services', `Services ${services.length}`], ['products', `Products ${d.products.length}`]];
  let tab = query.tab || tabMemory[id] || 'orders';
  const panel = h('div');
  const tabs = seg(TABS, tab, (v) => { tab = v; tabMemory[id] = v; draw(true); });
  page.append(h('div', { class: 'tabs-bar' }, tabs), panel);

  function draw(anim) {
    const wrap = h('div', { class: anim ? 'page-enter' : '' });
    if (tab === 'orders') {
      wrap.append(d.orders.length ? h('div', { class: 'panel' }, d.orders.map((o) => orderBlock(o, { showClient: false })))
        : emptyLine('No orders yet.', 'Create order', () => forms('order').then((m) => m.openOrderForm(null, { client_id: c.id }))));
    } else if (tab === 'projects') {
      wrap.append(d.projects.length ? h('div', { class: 'panel list' }, d.projects.map((p) => h('a', { class: 'row', href: `#/projects/${p.id}` },
        h('div', { class: 'grow' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, [p.code, p.current_stage ? `now: ${p.current_stage}` : 'all stages done', p.deadline && `deadline ${fmtDate(p.deadline)}`].filter(Boolean).join(', '))),
        h('div', { class: 'end', style: { display: 'grid', gap: '6px', justifyItems: 'end' } }, p.is_delayed ? h('span', { class: 'tag red' }, 'Delayed') : statusTag(PROJECT_STATUS, p.status), stageTiles(p.progress, true)))))
        : emptyLine('No projects for this client.', 'New project', () => forms('project').then((m) => m.openProjectForm(null, { client_id: c.id }))));
    } else if (tab === 'payments') {
      wrap.append(d.transactions.length ? h('div', { class: 'panel list' }, txRows(d.transactions, { hideClient: true }))
        : emptyLine('No payments recorded.', 'Add payment', () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'in', client_id: c.id }))));
    } else if (tab === 'services') {
      wrap.append(services.length ? h('div', { class: 'panel list' }, services.map((s) => h('div', { class: 'row', onclick: () => forms('transaction').then((m) => m.openTransactionForm(s)) },
        h('span', { class: 'dir-dot', style: { background: 'var(--cobalt-wash)', color: 'var(--cobalt)' } }, icon('kiln')),
        h('div', { class: 'grow' }, h('div', { class: 't' }, s.category_name), h('div', { class: 's' }, [fmtDate(s.occurred_on), METHODS[s.method], s.description, s.project_name].filter(Boolean).join(', '))),
        h('div', { class: 'end tx-amt in' }, inr(paise(s.amount))))))
        : emptyLine('No studio services yet. Firings, glazing and open-studio payments recorded in Finance for this client show up here.', 'Record a service', () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'in', client_id: c.id }))));
    } else if (tab === 'products') {
      wrap.append(d.products.length ? h('div', { class: 'prod-cards', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' } }, d.products.map((p) => h('a', { class: 'prod-card', href: `#/inventory/${p.id}` },
        h('div', { class: 'ph' }, simg(p.image_thumb)), h('div', null, h('div', { class: 't' }, p.name), h('div', { class: 'attrs' }, p.product_type, p.code)))))
        : h('div', { class: 'panel pad muted' }, 'Inventory pieces linked to this client’s orders appear here.'));
    }
    clear(panel, wrap);
  }
  draw(false);

  page.append(h('div', { style: { marginTop: '40px', display: 'flex', justifyContent: 'center' } },
    c.archived_at
      ? h('button', { class: 'btn ghost', onclick: async () => { await api.restore('clients', c.id); toast('Client restored'); store.changed(); } }, 'Restore client')
      : h('button', { class: 'btn ghost danger', onclick: async () => {
        if (!(await confirmSheet(`Archive ${c.name}?`, 'They’ll be hidden from lists and suggestions. Their orders, projects and payments stay in your records.', { confirm: 'Archive' }))) return;
        try { await api.remove('clients', c.id); store.changed(); toast(`${c.name} archived`, { undo: async () => { await api.restore('clients', c.id); store.changed(); } }); location.hash = '#/clients'; }
        catch (e) { toastError(e); }
      } }, icon('trash'), 'Archive client')));
  void relDay;
}

function emptyLine(text, label, fn) {
  return h('div', { class: 'panel pad', style: { display: 'flex', gap: '14px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' } },
    h('span', { class: 'muted' }, text), h('button', { class: 'btn sm', onclick: fn }, icon('plus'), label));
}
