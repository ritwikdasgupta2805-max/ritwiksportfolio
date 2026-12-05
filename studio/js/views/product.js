import { api } from '../api.js';
import { store } from '../store.js';
import { moreButton, confirmSheet, toast, toastError } from '../ui.js';
import { h, clear, skeleton, fmtDate, simg, statusTag, ORDER_STATUS, PIECE_STATUS, plural, paise, inr } from '../ui.js';
import { icon } from '../icons.js';
import { lightbox, chooseFiles, uploadMedia } from '../images.js';
import { swatchFor, dims } from './pieces.js';
import { shrinkageText } from '../ceramics.js';

const forms = (m) => import(`../forms/${m}.js`);

export async function render(page, [id]) {
  page.append(skeleton(6));
  const d = await api.rpc('product_detail', { pid: id });
  const p = d.product;
  page.replaceChildren();
  const photos = d.media.map((m) => ({ ...m, title: p.name, attrs: [p.product_type, p.colour, p.glaze, dims(p)] }));

  let cur = 0;
  const main = h('div', { class: 'prod-main-img', onclick: () => photos.length && lightbox(photos, cur) });
  const strip = h('div', { class: 'prod-strip' });
  const show = (i) => {
    cur = i;
    clear(main, photos.length ? simg(photos[i].path, { alt: p.name }) : h('div', { style: { height: '100%', display: 'grid', placeItems: 'center', color: 'var(--ink-3)' } }, 'No photos yet'));
    [...strip.children].forEach((im, j) => im.classList.toggle('on', j === i));
  };
  if (photos.length > 1) strip.append(...photos.map((m, i) => simg(m.thumb_path || m.path, { alt: '', onclick: () => show(i) })));
  // Add photos straight from the piece page, several at once; they appear in the exhibition too.
  const isPhone = matchMedia('(pointer: coarse)').matches;
  async function addPhotos(camera) {
    const files = await chooseFiles({ camera, multiple: !camera });
    if (!files.length) return;
    const note = h('span', { class: 'muted', style: { fontSize: '14px' } }, `Uploading ${files.length} photo${files.length > 1 ? 's' : ''}…`);
    photoBar.append(note);
    let cover = p.primary_media_id, n = 0;
    try {
      for (const f of files) {
        const m = await uploadMedia(f, 'product', { product_id: p.id }, photos.length + n);
        n++; note.textContent = `Uploaded ${n} of ${files.length}…`;
        if (!cover) { cover = m.id; await api.save('products', { id: p.id, primary_media_id: cover }); }
      }
      toast(`${n} photo${n > 1 ? 's' : ''} added`);
    } catch (e) { toastError(e); }
    store.changed();
  }
  const photoBar = h('div', { class: 'photo-bar' },
    h('button', { class: 'btn sm', onclick: () => addPhotos(false) }, icon('gallery'), 'Add photos'),
    isPhone && h('button', { class: 'btn sm', onclick: () => addPhotos(true) }, icon('camera'), 'Take a photo'));
  show(0);

  const row = (k, v) => v ? [h('dt', null, k), h('dd', null, v)] : [];
  const group = (title, rows) => { const items = rows.flat(); return items.length ? h('div', { class: 'spec-group' }, h('h3', null, title), h('dl', { class: 'spec' }, items)) : null; };
  const size = p.size_class ? p.size_class[0].toUpperCase() + p.size_class.slice(1) : null;
  const canSell = p.status === 'for_sale' && p.in_stock > 0;

  page.append(
    h('a', { class: 'back', href: '#/pieces' }, icon('left'), 'Pieces'),
    h('header', { class: 'head' },
      h('div', null, h('h1', null, p.name), h('p', { class: 'sub' }, [p.code, p.product_type, plural(p.pieces, 'piece')].filter(Boolean).join(', '))),
      h('div', { class: 'actions' },
        moreButton(p.name, [
          canSell && { label: 'Add to an order', icon: 'order', onClick: () => forms('order').then((m) => m.openOrderForm(null, { items: [{ product_id: p.id, product_name: p.name, name: p.name, product_type: p.product_type, quantity: 1, size: size || '' }] })) },
          { label: 'Change status', icon: 'edit', onClick: () => forms('piece-status').then((m) => m.openStatusSheet(p)) },
          { label: 'Remove from Pieces', icon: 'archive', danger: true, onClick: async () => {
            if (!(await confirmSheet('Remove this piece?', 'It will be hidden from Pieces. Orders that include it keep their details.', { confirm: 'Remove' }))) return;
            try { await api.remove('products', p.id); store.changed(); toast('Piece removed', { undo: async () => { await api.restore('products', p.id); store.changed(); } }); location.hash = '#/pieces'; }
            catch (e) { toastError(e); }
          } },
        ]),
        h('button', { class: 'btn', onclick: () => forms('product').then((m) => m.openProductForm(d)) }, icon('edit'), 'Edit'),
        canSell ? h('button', { class: 'btn primary', onclick: () => forms('piece-status').then((m) => m.openSellSheet(p)) }, 'Sell')
          : h('button', { class: 'btn primary', onclick: () => forms('order').then((m) => m.openOrderForm(null, { items: [{ product_id: p.id, product_name: p.name, name: p.name, product_type: p.product_type, quantity: 1, size: size || '' }] })) }, icon('order'), 'Add to an order'))),
    h('div', { class: 'facts', style: { margin: '-10px 0 22px', alignItems: 'center' } },
      h('button', { class: `tag status-pill ${(PIECE_STATUS[p.status] || [])[1] || ''}`, onclick: () => forms('piece-status').then((m) => m.openStatusSheet(p)) }, (PIECE_STATUS[p.status] || ['For sale'])[0], icon('down')),
      p.status === 'for_sale' && h('span', null, h('b', null, p.in_stock), ' in the studio'),
      p.price && h('span', null, h('b', null, inr(paise(p.price))), ' each'),
      canSell && p.price && h('span', { class: 'muted' }, `worth ${inr(paise(p.price) * p.in_stock)}`)),
    h('div', { class: 'prod-hero' },
      h('div', null, main, strip, photoBar),
      h('div', { class: 'panel pad' },
        group('Piece', [row('Type', p.product_type), row('Pieces made', String(p.pieces)), row('Size', size), row('Made on', p.made_on && fmtDate(p.made_on, { year: true }))]),
        group('Glaze and colour', [row('Glaze', p.glaze), row('Colour', p.colour && [swatchFor(p.colour), p.colour]), row('Finish', p.finish)]),
        group('Clay', [row('Clay', p.clay_type), row('Clay used', p.clay_amount && `${+p.clay_amount} ${p.clay_unit || 'kg'}`)]),
        group('Measurements', [row('Before firing', p.size_before), row('After firing', p.size_after), row('Shrinkage', shrinkageText(p.size_before, p.size_after)), row('Width', p.width_cm && `${+p.width_cm} cm`),
          row('Height', p.height_cm && `${+p.height_cm} cm`), row('Length', p.length_cm && `${+p.length_cm} cm`), row('Volume', p.volume_ml && `${+p.volume_ml} ml`)]),
        p.notes && h('div', { class: 'spec-group' }, h('h3', null, 'Notes'), h('div', { style: { whiteSpace: 'pre-wrap', color: 'var(--ink-2)' } }, p.notes)))),
    d.sales.length > 0 && h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Sales')),
    d.sales.length > 0 && h('div', { class: 'panel list' }, d.sales.map((t) => h('div', { class: 'row', onclick: () => forms('transaction').then((m) => m.openTransactionForm(t)) },
      h('span', { class: 'dir-dot in' }, icon('in')),
      h('div', { class: 'grow' }, h('div', { class: 't' }, `${t.quantity || ''} sold${t.person_name ? ` to ${t.person_name}` : ''}`), h('div', { class: 's' }, fmtDate(t.occurred_on))),
      h('div', { class: 'end tx-amt in' }, inr(paise(t.amount)))))),
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'In orders')),
    d.uses.length ? h('div', { class: 'panel list' }, d.uses.map((u) => h('a', { class: 'row', href: `#/orders/${u.order_id}` },
      h('div', { class: 'grow' }, h('div', { class: 't' }, `${u.client_name}`), h('div', { class: 's' }, [`${u.quantity} in ${u.order_code} ${u.order_name}`, u.size, u.project_name, fmtDate(u.placed_on)].filter(Boolean).join(', '))),
      h('div', { class: 'end' }, statusTag(ORDER_STATUS, u.status)))))
      : h('div', { class: 'panel pad muted' }, 'Not part of any client order yet. Use “Add to an order” to link it.'));
}
