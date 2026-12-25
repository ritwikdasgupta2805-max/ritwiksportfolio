import { api } from '../api.js';
import { store } from '../store.js';
import { moreButton, confirmSheet, put } from '../ui.js';
import { tonePage } from '../backdrop.js';
import { h, skeleton, fmtDate, paise, inr, simg, toast, toastError, ORDER_STATUS, METHODS, seg, plural } from '../ui.js';
import { icon } from '../icons.js';
import { lightbox } from '../images.js';

const forms = (m) => import(`../forms/${m}.js`);

export async function render(page, [id]) {
  tonePage(page, 'pink');
  page.append(skeleton(6));
  const o = await api.rpc('order_detail', { oid: id });
  page.replaceChildren();
  const total = paise(o.total_value), paid = paise(o.paid), due = paise(o.outstanding);
  const ratio = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

  // Progress through the order in one control; cancelling lives in the ⋯ menu.
  const setStatus = async (v) => {
    try { await api.rpc('save_order', { o: { id: o.id, status: v } }); toast(`Marked ${ORDER_STATUS[v][0].toLowerCase()}`); store.changed(); }
    catch (e) { toastError(e); }
  };
  const status = o.status === 'cancelled'
    ? h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, h('span', { class: 'tag' }, 'Cancelled'), h('button', { class: 'btn sm', onclick: () => setStatus('placed') }, 'Reopen'))
    : seg([['placed', 'Placed'], ['in_progress', 'Making'], ['ready', 'Ready'], ['delivered', 'Delivered']], o.status, setStatus, { cls: 'big' });

  put(page,
    h('a', { class: 'back', href: `#/clients/${o.client_id}` }, icon('left'), o.client_name),
    h('header', { class: 'head' },
      h('div', null, h('h1', null, o.name), h('p', { class: 'sub' }, 'For ', h('a', { href: `#/clients/${o.client_id}` }, o.client_name),
        o.project_id ? [', part of ', h('a', { href: `#/projects/${o.project_id}` }, o.project_name)] : '',
        o.kind && [' · ', o.kind === 'sample' ? 'Sample' : 'Commission'])),
      h('div', { class: 'actions' },
        moreButton(o.name, [
          { label: 'Repeat this order', icon: 'undo', onClick: () => import('./shared.js').then((m) => m.repeatOrder(o)) },
          { label: 'Edit order', icon: 'edit', onClick: () => forms('order').then((m) => m.openOrderForm(o)) },
          o.status !== 'cancelled' && { label: 'Cancel order', icon: 'x', danger: true, onClick: async () => {
            if (await confirmSheet('Cancel this order?', 'It stops counting towards what clients owe. You can reopen it later.', { confirm: 'Cancel order' })) setStatus('cancelled');
          } },
          { label: 'Archive order', icon: 'archive', danger: true, onClick: async () => {
            if (!(await confirmSheet('Archive this order?', 'It will be hidden from lists. Payments already recorded stay in Finance.', { confirm: 'Archive' }))) return;
            try { await api.remove('orders', o.id); store.changed(); toast('Order archived', { undo: async () => { await api.restore('orders', o.id); store.changed(); } }); location.hash = '#/clients/' + o.client_id; }
            catch (e) { toastError(e); }
          } },
        ]),
        o.status !== 'cancelled' && h('button', { class: 'btn primary', onclick: () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'in', order_id: o.id })) }, icon('plus'), 'Record payment'))),
    h('div', { style: { marginBottom: '18px', maxWidth: '560px' } }, status),
    h('div', { class: 'facts', style: { marginBottom: '22px' } },
      h('span', null, 'Placed ', h('b', null, fmtDate(o.placed_on))),
      h('span', null, 'Expected ', h('b', null, o.expected_on ? fmtDate(o.expected_on) : 'not set')),
      o.delivered_on && h('span', null, 'Delivered ', h('b', null, fmtDate(o.delivered_on))),
      h('span', null, h('b', null, plural(o.pieces, 'piece')), ` in ${plural(o.item_count, 'line')}`)));

  // value + payments with running balance
  const sorted = [...o.payments].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at));
  let left = total;
  const payRows = sorted.map((t) => { left -= paise(t.amount); return { t, left }; }).reverse();
  const value = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Payments')),
    h('div', { class: 'panel pad' },
      h('div', { class: 'figures', style: { gridTemplateColumns: 'repeat(3, 1fr)', border: 0, borderRadius: 0, background: 'none', gap: '0' } },
        h('div', { style: { padding: '0', background: 'none' } }, h('div', { class: 'k' }, 'Order value'), h('div', { class: 'v' }, inr(total))),
        h('div', { style: { padding: '0', background: 'none' } }, h('div', { class: 'k' }, 'Paid'), h('div', { class: 'v in' }, inr(paid))),
        h('div', { style: { padding: '0', background: 'none' } }, h('div', { class: 'k' }, due < 0 ? 'Overpaid' : 'Still due'), h('div', { class: 'v ' + (due > 0 ? 'out' : '') }, inr(Math.abs(due))))),
      total > 0 && h('div', { class: 'progress', style: { marginTop: '16px', height: '8px' } }, h('i', { style: { width: ratio + '%', background: 'var(--celadon)' } }))),
    payRows.length ? h('div', { class: 'panel list', style: { marginTop: '12px' } }, payRows.map(({ t, left: bal }) => h('div', { class: 'row', onclick: () => forms('transaction').then((m) => m.openTransactionForm(t)) },
      t.attachments?.[0]?.thumb_path ? h('div', { class: 'thumb', onclick: (e) => { e.stopPropagation(); lightbox(t.attachments.filter((a) => a.thumb_path), 0); } }, simg(t.attachments[0].thumb_path, { cls: 'thumb' }))
        : h('span', { class: 'dir-dot in' }, icon(t.attachments?.length ? 'file' : 'in')),
      h('div', { class: 'grow' }, h('div', { class: 't' }, inr(paise(t.amount)), h('span', { class: 'muted', style: { fontWeight: 500 } }, ` by ${METHODS[t.method]}`)),
        h('div', { class: 's' }, [fmtDate(t.occurred_on), t.description, t.code].filter(Boolean).join(', '))),
      total > 0 && h('div', { class: 'end' }, h('div', { class: 's' }, 'Balance after'), h('div', { class: 'tx-amt' }, bal > 0 ? inr(bal) : 'Paid'))))) :
      h('div', { class: 'panel pad muted', style: { marginTop: '12px' } }, 'No payments yet. Use “Record payment” for each instalment; the balance updates by itself.'));

  const items = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Products')),
    o.items.length ? h('div', { class: 'panel list' }, o.items.map((i) => h('div', { class: 'row', style: { cursor: 'default', alignItems: 'flex-start' } },
      i.image_thumb ? h('a', { href: `#/inventory/${i.product_id}` }, simg(i.image_thumb, { cls: 'thumb' })) : h('div', { class: 'thumb', style: { display: 'grid', placeItems: 'center', font: '600 17px var(--display)', color: 'var(--ink-2)' } }, i.quantity ? `${i.quantity}` : '·'),
      h('div', { class: 'grow' },
        h('div', { class: 't', style: { whiteSpace: 'normal' } }, i.quantity ? `${i.quantity} × ${i.name}` : i.name),
        h('div', { class: 's', style: { whiteSpace: 'normal' } }, [i.product_type, i.size, i.capacity_ml && `${i.capacity_ml} ml`, i.dimensions].filter(Boolean).join(', ') || 'No size given'),
        (i.specs || i.instructions || i.notes) && h('div', { style: { marginTop: '6px', fontSize: '14px', color: 'var(--ink-2)', whiteSpace: 'pre-wrap' } }, [i.specs, i.instructions, i.notes].filter(Boolean).join('\n')),
        i.product_id && h('a', { href: `#/inventory/${i.product_id}`, class: 'linked' }, icon('link'), `Inventory ${i.product_code}`)),
      i.unit_price != null && h('div', { class: 'end' }, h('div', { class: 'tx-amt' }, inr(paise(i.unit_price) * (i.quantity || 1))), i.quantity && h('div', { class: 's' }, `${inr(paise(i.unit_price))} each`)))))
      : h('div', { class: 'panel pad muted' }, 'No products listed. Edit the order to add them.'));

  const extra = (o.special_instructions || o.delivery_notes || o.notes) && h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Instructions and notes')),
    h('div', { class: 'panel pad', style: { display: 'grid', gap: '12px', whiteSpace: 'pre-wrap' } },
      o.special_instructions && h('div', null, h('div', { class: 'muted', style: { fontSize: '13.5px', fontWeight: 600 } }, 'Special instructions'), o.special_instructions),
      o.delivery_notes && h('div', null, h('div', { class: 'muted', style: { fontSize: '13.5px', fontWeight: 600 } }, 'Delivery notes'), o.delivery_notes),
      o.notes && h('div', null, h('div', { class: 'muted', style: { fontSize: '13.5px', fontWeight: 600 } }, 'Notes'), o.notes)));

  const refs = o.references.length > 0 && h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Reference images')),
    h('div', { class: 'gallery', style: { columns: '3 120px' } }, o.references.map((m, i) => h('div', { class: 'g-item', onclick: () => lightbox(o.references.map((x) => ({ ...x, title: o.name })), i) }, h('div', { class: 'ph' }, simg(m.thumb_path || m.path))))));

  page.append(h('div', { class: 'grid2' }, h('div', null, items, extra, refs), h('div', null, value)));
}
