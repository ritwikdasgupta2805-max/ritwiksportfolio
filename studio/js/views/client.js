import { api } from '../api.js';
import { DELETE } from '../delete.js';
import { h, clear, skeleton, paise, inr, fmtPhone, fmtDate, telHref, waHref, initials, glazeFor, seg, simg, statusTag, PROJECT_STATUS, METHODS, relDay, plural, toast, toastError, confirmSheet, moreButton, put, todayISO } from '../ui.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { orderBlock, txRows } from './shared.js';
const newOrder = (c) => import('../forms/order.js').then((m) => m.openOrderForm(null, { client_id: c.id, client_name: c.name, navigate: false }));
import { stageIcon, dueLine, startedText } from './project-bits.js';

const forms = (m) => import(`../forms/${m}.js`);
// Opening a client shows the tab with the latest activity; a refresh of the same client keeps the tab she is on.
let shown = { id: null, tab: null };
export function forgetTab() { shown = { id: null, tab: null }; }

export async function render(page, [id], query) {
  page.append(skeleton(6));
  const d = await api.rpc('client_detail', { cid: id });
  const c = d.client;
  page.replaceChildren();
  const t = d.totals;
  const services = d.transactions.filter((x) => x.is_service && x.direction === 'in');

  // on a computer the + button isn't shown: one header button does the same job, named for the open tab
  const deskAdd = h('button', { class: 'btn primary desk-only', onclick: () => fabAction?.() }, icon('plus'), h('span'));
  let fabAction = null;
  put(page,
    h('a', { class: 'back', href: '#/clients' }, icon('left'), 'Clients'),
    h('header', { class: 'head tight cl-head' },
      h('div', null, h('h1', null, c.name),
        h('p', { class: 'cl-since' }, `Client since ${fmtDate(c.created_at.slice(0, 10))}`, c.archived_at ? ', archived' : '', h('span', { class: 'cl-code' }, ` · ${c.code}`))),
      h('div', { class: 'actions' },
        moreButton(c.name, [
          { label: 'Edit details', icon: 'edit', onClick: () => forms('client').then((m) => m.openClientForm(c)) },
          { label: 'Add payment', icon: 'finance', onClick: () => addPayment() },
          { label: 'New order', icon: 'order', onClick: () => newOrder(c) },
          { label: 'New project', icon: 'projects', onClick: () => forms('project').then((m) => m.openProjectForm(null, { client_id: c.id })) },
          c.archived_at ? { label: 'Restore client', icon: 'undo', onClick: async () => { await api.restore('clients', c.id); toast('Client restored'); store.changed(); } }
            : { label: 'Delete client', icon: 'trash', danger: true, onClick: () => DELETE.client(c) },
        ]),
        deskAdd)),
    // ways to reach them: easy-to-tap pills
    (c.phone || c.email || c.address) && h('div', { class: 'cl-contact' },
      c.phone && h('a', { class: 'cl-pill', href: telHref(c.phone) }, icon('phone'), fmtPhone(c.phone)),
      c.phone && h('a', { class: 'cl-pill wa', href: waHref(c.phone), target: '_blank', rel: 'noopener' }, icon('chat'), 'WhatsApp'),
      c.email && h('a', { class: 'cl-pill', href: `mailto:${c.email}` }, icon('mail'), c.email),
      c.address && h('span', { class: 'cl-pill plain' }, icon('pin'), c.address)),
    // the figures in one strip
    h('div', { class: 'cl-stats' },
      h('div', null, h('div', { class: 'k' }, 'Paid in total'), h('div', { class: 'v in' }, inr(paise(t.received)))),
      paise(t.outstanding) > 0 && h('div', null, h('div', { class: 'k' }, 'Still due'), h('div', { class: 'v out' }, inr(paise(t.outstanding)))),
      h('div', null, h('div', { class: 'k' }, 'Projects'), h('div', { class: 'v' }, d.projects.length,
        h('span', { class: 'd' }, `${d.projects.filter((p) => ['active', 'on_hold'].includes(p.status)).length} active`))),
      services.length > 0 && h('div', null, h('div', { class: 'k' }, 'Studio services'), h('div', { class: 'v' }, inr(paise(t.services)),
        h('span', { class: 'd' }, plural(services.length, 'visit'))))),
    c.notes && h('div', { class: 'cl-notes' }, h('div', { class: 'k' }, icon('edit'), 'Notes'), h('div', { class: 'txt' }, c.notes)));

  // ---------------------------------------------------------------- tabs
  const TABS = [['orders', `Orders ${d.orders.length}`], ['projects', `Projects ${d.projects.length}`], ['payments', `Payments ${d.transactions.length}`], ['services', `Services ${services.length}`], ['products', `Products ${d.products.length}`]];
  const counts = { orders: d.orders.length, projects: d.projects.length, payments: d.transactions.length, services: services.length, products: d.products.length };
  const shownTabs = TABS.filter(([k]) => k === 'orders' || k === 'payments' || counts[k] > 0);
  const newest = (list, ...keys) => list.reduce((m, x) => { for (const k of keys) if (x[k] && x[k] > m) m = x[k]; return m; }, '');
  const latest = { orders: newest(d.orders, 'updated_at', 'created_at'), projects: newest(d.projects, 'updated_at', 'created_at'), payments: newest(d.transactions, 'updated_at', 'created_at') };
  const busiest = shownTabs.map(([k]) => k).filter((k) => latest[k]).sort((a, b) => latest[b].localeCompare(latest[a]))[0];
  let tab = query.tab || (shown.id === id && shown.tab) || busiest || shownTabs[0][0];
  if (!shownTabs.some(([k]) => k === tab)) tab = shownTabs[0][0];
  const panel = h('div');
  const addPayment = () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'in', client_id: c.id }));
  // the + button follows the open tab
  const setFab = () => {
    fabAction = tab === 'orders' ? () => newOrder(c)
      : tab === 'projects' ? () => forms('project').then((f) => f.openProjectForm(null, { client_id: c.id }))
        : addPayment;
    deskAdd.lastChild.textContent = tab === 'orders' ? 'New order' : tab === 'projects' ? 'New project' : 'Add payment';
    import('../app.js').then((m) => m.setPageFab(fabAction));
  };
  shown = { id, tab };
  const tabs = seg(shownTabs, tab, (v) => { tab = v; shown = { id, tab }; draw(true); setFab(); });
  setFab();
  page.append(h('div', { class: 'tabs-bar' }, tabs), panel);

  function draw(anim) {
    const wrap = h('div', { class: anim ? 'page-enter' : '' });
    if (tab === 'orders') {
      wrap.append(d.orders.length ? h('div', { class: 'order-list' }, d.orders.map((o) => orderBlock(o, { showClient: false, repeat: true })))
          : emptyLine('No orders yet. Tap + to add one. Repeat orders can then be entered in one tap.'));
    } else if (tab === 'projects') {
      // the same row as Today and the Projects list: the stage in hand, and when it's due
      const today = todayISO();
      wrap.append(d.projects.length ? h('div', { class: 'panel list' }, d.projects.map((p) => {
        const live = p.current_stage && p.status !== 'completed';
        return h('a', { class: 'row dp-row', href: `#/projects/${p.id}` },
          h('span', { class: 'tl-node' + (live ? ' now' : ' done') }, icon(live ? stageIcon(p.current_stage) : 'check')),
          h('div', { class: 'grow' },
            h('div', { class: 't' }, p.name),
            h('div', { class: 's' }, live ? p.current_stage : 'All stages done'),
            live && h('div', { class: 'dp-when' }, p.current_stage_due ? dueLine(p.current_stage_due, today) : startedText(p.current_stage_started, today))),
          ['on_hold', 'cancelled'].includes(p.status) && h('div', { class: 'end' }, statusTag(PROJECT_STATUS, p.status)),
          icon('right', 'chev'));
      }))
        : emptyLine('No projects for this client yet.'));
    } else if (tab === 'payments') {
      wrap.append(d.transactions.length ? h('div', { class: 'panel list' }, txRows(d.transactions, { hideClient: true }))
        : emptyLine('No payments recorded.'));
    } else if (tab === 'services') {
      wrap.append(services.length ? h('div', { class: 'panel list' }, services.map((s) => h('div', { class: 'row', onclick: () => forms('transaction').then((m) => m.openTransactionForm(s)) },
        h('span', { class: 'dir-dot', style: { background: 'var(--cobalt-wash)', color: 'var(--cobalt)' } }, icon('kiln')),
        h('div', { class: 'grow' }, h('div', { class: 't' }, s.category_name), h('div', { class: 's' }, [fmtDate(s.occurred_on), METHODS[s.method], s.description, s.project_name].filter(Boolean).join(', '))),
        h('div', { class: 'end tx-amt in' }, inr(paise(s.amount))))))
        : emptyLine('No studio services yet. Firings, glazing and open-studio payments for this client show up here.'));
    } else if (tab === 'products') {
      wrap.append(d.products.length ? h('div', { class: 'prod-cards', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' } }, d.products.map((p) => h('a', { class: 'prod-card', href: `#/inventory/${p.id}` },
        h('div', { class: 'ph' }, simg(p.image_thumb)), h('div', null, h('div', { class: 't' }, p.name), h('div', { class: 'attrs' }, p.product_type, p.code)))))
        : h('div', { class: 'panel pad muted' }, 'Pieces this client has bought appear here.'));
    }
    clear(panel, wrap);
  }
  draw(false);

  void relDay;
}

function emptyLine(text) {
  return h('div', { class: 'panel pad muted' }, text);
}
