import { enter } from '../motion.js';
import { api } from '../api.js';
import { DELETE } from '../delete.js';
import { h, clear, skeleton, paise, inr, fmtPhone, fmtDate, telHref, waHref, initials, glazeFor, seg, simg, statusTag, PROJECT_STATUS, METHODS, relDay, plural, toast, toastError, confirmSheet, moreButton, put, todayISO, sheet, autoGrow } from '../ui.js';
import { tonePage } from '../backdrop.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { orderBlock, txRows } from './shared.js';
const newOrder = (c) => import('../forms/order.js').then((m) => m.openOrderForm(null, { client_id: c.id, client_name: c.name, navigate: false }));
import { stageIcon, dueLine, startedText } from './project-bits.js';

const forms = (m) => import(`../forms/${m}.js`);
// Opening a client shows the tab with the latest activity; a refresh of the same client keeps the tab she is on.
let shown = { id: null, tab: null };
export function forgetTab() { shown = { id: null, tab: null }; }

const rupees = (v) => Math.round(paise(v) / 100) * 100;

export async function render(page, [id], query) {
  tonePage(page, 'pink');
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
    // the figures in one strip; each one opens its detail
    h('div', { class: 'cl-stats cl-grid' },
      h('button', { type: 'button', onclick: () => paidSheet() }, h('div', { class: 'k' }, 'Paid in total'), h('div', { class: 'v in' }, inr(rupees(t.received)))),
      paise(t.outstanding) > 0 && h('button', { type: 'button', onclick: () => dueSheet() }, h('div', { class: 'k' }, 'Still due'), h('div', { class: 'v out' }, inr(rupees(t.outstanding)))),
      h('button', { type: 'button', onclick: () => goTab('projects') }, h('div', { class: 'k' }, 'Projects'), h('div', { class: 'v' }, d.projects.length,
        h('span', { class: 'd' }, `${d.projects.filter((p) => ['active', 'on_hold'].includes(p.status)).length} active`))),
      services.length > 0 && h('button', { type: 'button', onclick: () => goTab('services') }, h('div', { class: 'k' }, 'Studio services'), h('div', { class: 'v' }, inr(rupees(t.services)),
        h('span', { class: 'd' }, plural(services.length, 'visit'))))),
    // whole rupees in the summary; exact amounts live in the breakdowns
    // tap the note to edit it; no note yet → a quiet "Add a note"
    c.notes ? h('button', { type: 'button', class: 'cl-notes', onclick: () => editNote() }, h('div', { class: 'k' }, icon('edit'), 'Notes'), h('div', { class: 'txt' }, c.notes))
      : h('button', { type: 'button', class: 'rv-link cl-addnote', onclick: () => editNote() }, icon('plus'), 'Add a note'));

  function editNote() {
    const ta = autoGrow(h('textarea', { rows: 5, value: c.notes || '', placeholder: 'Shipping, preferences, anything to remember', autocapitalize: 'sentences' }));
    ta.value = c.notes || '';
    const save = h('button', { class: 'btn primary' }, 'Save');
    const s = sheet({ title: 'Notes', tone: 'notes', body: h('div', { class: 'form' }, ta), foot: [h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Cancel'), save] });
    setTimeout(() => ta.focus(), 60);
    save.onclick = async () => {
      save.disabled = true;
      try { await api.save('clients', { id: c.id, notes: ta.value.trim() || null }); await s.close(); toast('Notes saved'); store.changed(); }
      catch (e) { toastError(e); save.disabled = false; }
    };
  }

  // Paid in total: what it was for, how it came in, and the latest payments
  function paidSheet() {
    const ins = d.transactions.filter((x) => x.direction === 'in');
    const sum = (list) => list.reduce((a, x) => a + paise(x.amount), 0);
    const byFor = new Map();
    for (const x of ins) {
      const key = x.order_id ? `o:${x.order_id}` : x.project_id ? `p:${x.project_id}` : x.is_service ? 's' : 'x';
      const label = x.order_id ? (x.order_name || 'Order') : x.project_id ? (x.project_name || 'Project') : x.is_service ? 'Studio services' : 'Other payments';
      const href = x.order_id ? `#/orders/${x.order_id}` : x.project_id ? `#/projects/${x.project_id}` : null;
      const e = byFor.get(key) || { label, href, sum: 0, n: 0 };
      e.sum += paise(x.amount); e.n += 1; byFor.set(key, e);
    }
    const byHow = new Map();
    for (const x of ins) byHow.set(x.method || 'other', (byHow.get(x.method || 'other') || 0) + paise(x.amount));
    const total = sum(ins);
    const bar = (v) => h('div', { class: 'cb-bar' }, h('span', { style: { width: `${total ? Math.max(3, Math.round((v / total) * 100)) : 0}%` } }));
    const row = (label, v, sub, href) => h(href ? 'a' : 'div', { class: 'cb-row', ...(href ? { href, onclick: () => s.close() } : {}) },
      h('div', { class: 'cb-top' }, h('span', null, label), h('b', null, inr(v))), bar(v), sub && h('div', { class: 'cb-sub' }, sub));
    const s = sheet({ title: `Paid in total: ${inr(total)}`, body: ins.length ? h('div', { class: 'cb' },
      h('h3', { class: 'cb-h' }, 'What it was for'),
      [...byFor.values()].sort((a, b) => b.sum - a.sum).map((e) => row(e.label, e.sum, plural(e.n, 'payment'), e.href)),
      h('h3', { class: 'cb-h' }, 'How it was paid'),
      [...byHow.entries()].sort((a, b) => b[1] - a[1]).map(([m, v]) => row(METHODS[m] || 'Other', v)),
      h('h3', { class: 'cb-h' }, 'Latest payments'),
      h('div', { class: 'panel list' }, txRows(ins.slice(0, 5))),
      ins.length > 5 && h('button', { class: 'rv-link', onclick: () => { s.close(); goTab('payments'); } }, `See all ${ins.length} payments`))
      : h('p', { class: 'muted' }, 'Nothing received from this client yet.') });
  }

  // Still due: each order or project with money outstanding
  // Everything billed to the client, less everything they've paid, however it was recorded.
  function dueSheet() {
    const billed = (t.billed || []).map((x) => ({ label: x.name, sub: { order: 'Order', project: 'Project', invoice: 'Invoice' }[x.kind] + (x.on ? ` · ${fmtDate(x.on)}` : ''),
      v: paise(x.amount), href: x.kind === 'order' ? `#/orders/${x.id}` : x.kind === 'project' ? `#/projects/${x.id}` : `#/me/invoices/${x.id}` }));
    const billedTotal = billed.reduce((n, x) => n + x.v, 0);
    const s = sheet({ title: `Still due: ${inr(paise(t.outstanding))}`, body: h('div', null,
      h('div', { class: 'panel list' }, billed.map((x) => h('a', { class: 'row', href: x.href, onclick: () => s.close() },
        h('div', { class: 'grow' }, h('div', { class: 't' }, x.label), h('div', { class: 's' }, x.sub)),
        h('div', { class: 'end' }, inr(x.v)), icon('right', 'chev')))),
      h('div', { class: 'panel due-sum' },
        h('div', null, h('span', null, 'Billed'), h('b', null, inr(billedTotal))),
        h('div', null, h('span', null, 'Received'), h('b', { class: 'in' }, '− ' + inr(paise(t.paid_toward ?? t.received)))),
        h('div', { class: 'due-total' }, h('span', null, 'Still due'), h('b', null, inr(paise(t.outstanding)))))) });
  }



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
    import('../app.js').then((m) => m.setPageFab(fabAction, tab === 'orders' ? 'copper' : tab === 'projects' ? 'turquoise' : 'jade'));
  };
  shown = { id, tab };
  const tabs = seg(shownTabs, tab, (v, dir) => { tab = v; shown = { id, tab }; draw(dir); setFab(); });
  setFab();
  page.append(h('div', { class: 'tabs-bar' }, tabs), panel);
  function goTab(k) {
    if (!shownTabs.some(([x]) => x === k)) return;
    tab = k; shown = { id, tab }; tabs.set(k); draw(0); setFab();
    tabs.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function draw(dir = null) {
    const wrap = h('div');
    if (tab === 'orders') {
      wrap.append(d.orders.length ? h('div', { class: 'order-list panel' }, d.orders.map((o) => orderBlock(o, { showClient: false, repeat: true })))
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
    if (dir != null) enter(wrap, dir);
  }
  draw();

  void relDay;
}

function emptyLine(text) {
  return h('div', { class: 'panel pad muted' }, text);
}
