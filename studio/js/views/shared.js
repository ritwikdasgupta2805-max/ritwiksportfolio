// Pieces shared by several pages: an order summary block and transaction rows.
import { fold } from '../motion.js';
import { h, paise, inr, fmtDate, relDay, statusTag, ORDER_STATUS, METHODS, plural, txSigned } from '../ui.js';
import { icon } from '../icons.js';

const forms = (m) => import(`../forms/${m}.js`);

// Repeat a past order: same pieces, sizes and rates, new date, nothing paid yet.
export function repeatOrder(o) {
  const items = (o.items || []).map(({ id, order_id, created_at, position, ...rest }) => rest);
  forms('order').then((m) => m.openOrderForm(null, { client_id: o.client_id, client_name: o.client_name, items, kind: o.kind, navigate: false }));
}

export function orderBlock(o, { showClient = true, repeat = false } = {}) {
  const total = paise(o.total_value), paid = paise(o.paid), due = paise(o.outstanding);
  const ratio = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
  return h('div', { class: 'order-block' },
    h('div', { class: 'order-top' },
      h('div', null, h('a', { href: `#/orders/${o.id}`, style: { fontWeight: 700, color: 'var(--ink)', fontSize: '16px' } }, o.name),
        h('div', { class: 'muted', style: { fontSize: '13.5px' } }, [o.code, showClient && o.client_name, `placed ${fmtDate(o.placed_on)}`, o.expected_on && `due ${fmtDate(o.expected_on)}`].filter(Boolean).join(', '))),
      h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, o.kind && h('span', { class: 'tag ' + (o.kind === 'sample' ? 'ochre' : 'blue') }, o.kind === 'sample' ? 'Sample' : 'Commission'), statusTag(ORDER_STATUS, o.status))),
    o.items?.length > 0 && h('div', { class: 'order-items' }, o.items.map((i) => h('div', { class: 'oi' },
      i.quantity ? h('span', { class: 'q' }, `${i.quantity}×`) : '',
      h('span', null, i.name, h('span', { class: 'muted' }, [i.size, i.capacity_ml && `${i.capacity_ml} ml`, i.dimensions, i.product_type && i.product_type !== i.name ? i.product_type : null].filter(Boolean).map((x) => `, ${x}`).join(''))),
      i.product_id && h('a', { href: `#/inventory/${i.product_id}`, class: 'muted', title: 'Open in inventory', style: { marginLeft: 'auto', display: 'inline-flex' } }, icon('link'))))),
    h('div', { class: 'paybar' },
      total > 0 ? [h('div', { class: 'progress' }, h('i', { style: { width: ratio + '%' } })),
        h('div', { class: 'nums' }, h('span', null, `${inr(paid)} paid of ${inr(total)}`), h('b', { class: due > 0 ? '' : 'in' }, due > 0 ? `${inr(due)} due` : due < 0 ? `${inr(-due)} overpaid` : 'Paid in full'))]
        : h('div', { class: 'nums' }, h('span', null, paid ? `${inr(paid)} received` : 'No order value set'), o.items?.length ? h('span', null, plural(o.pieces || 0, 'piece')) : null)),
    h('div', { style: { display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' } },
      o.status !== 'cancelled' && (paise(o.outstanding) > 0 || !paise(o.total_value)) && h('button', { class: 'btn sm', onclick: () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'in', order_id: o.id, client_id: o.client_id, project_id: o.project_id })) }, icon('plus'), 'Record payment'),
      repeat && h('button', { class: 'btn sm', onclick: () => repeatOrder(o) }, icon('undo'), 'Repeat this order'),
    ));
}

export function txRows(list, { hideProject = false, hideClient = false } = {}) {
  const row = (t, part = false) => h('div', { class: 'row' + (part ? ' tx-part-row' : ''), onclick: () => forms('transaction').then((m) => m.openTransactionForm(t)) },
    h('span', { class: 'dir-dot ' + t.direction + (part ? ' tx-spacer' : '') }, part ? null : icon(t.direction)),
    h('div', { class: 'grow' },
      h('div', { class: 't' + (part ? ' tx-part-name' : '') }, part ? (t.category_name || 'Other') : (t.description || t.category_name || (hideClient ? null : t.person_name) || (t.direction === 'in' ? 'Money earned' : 'Money spent'))),
      !part && h('div', { class: 's' }, [relDay(t.occurred_on), METHODS[t.method], t.category_name !== (t.description || t.category_name) ? t.category_name : null,
        !hideClient && t.person_name, !hideProject && t.project_name, t.order_code].filter(Boolean).join(', '))),
    t.attachments?.length > 0 && h('span', { class: 'muted', title: 'Has attachment' }, icon('file')),
    h('div', { class: 'end tx-amt ' + t.direction + (part ? ' sm' : '') }, txSigned(t.direction, paise(t.amount))));
  // lines of one invoice payment (same invoice, day and method) show as one payment that opens to the split
  const groups = [], seen = new Map();
  for (const t of list) {
    const key = t.invoice_id && !t.reverses_id && t.direction === 'in' ? `${t.invoice_id}|${t.occurred_on}|${t.method}` : null;
    if (key && seen.has(key)) { seen.get(key).push(t); continue; }
    const g = [t]; groups.push(g); if (key) seen.set(key, g);
  }
  return groups.map((g) => {
    if (g.length === 1) return row(g[0]);
    const t = g[0], total = g.reduce((n, x) => n + paise(x.amount), 0);
    const box = h('div', { class: 'tx-split' });
    const head = h('div', { class: 'row tx-split-head', role: 'button', onclick: () => { const on = !box.classList.contains('open'); fold(box.lastChild, on, () => box.classList.toggle('open', on)); } },
      h('span', { class: 'dir-dot ' + t.direction }, icon(t.direction)),
      h('div', { class: 'grow' }, h('div', { class: 't' }, t.description || 'Payment'),
        h('div', { class: 's' }, [relDay(t.occurred_on), METHODS[t.method], `${g.length} services`, !hideProject && t.project_name].filter(Boolean).join(', '))),
      h('div', { class: 'end tx-amt ' + t.direction }, txSigned(t.direction, total)), icon('down', 'tx-split-chev'));
    box.append(head, h('div', { class: 'tx-split-parts' }, g.sort((a, b) => b.amount - a.amount).map((x) => row(x, true))));
    return box;
  });
}
