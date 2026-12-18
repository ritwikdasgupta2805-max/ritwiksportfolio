// A piece up close, opened from the Gallery feed: big swipeable photos, the name and price, the piece's
// fields in a tidy list, and one clear action. Works for studio pieces and pieces found on the website.
import { api } from './api.js';
import { store } from './store.js';
import { h, clear, sheet, simg, toast, toastError, paise, inr, fmtDate, PIECE_STATUS } from './ui.js';
import { icon } from './icons.js';
import { lightbox } from './images.js';

const n = (v) => (v == null || v === '' ? null : +v);
const dimsText = (x) => {
  const d = [n(x.width_cm) && `W ${+x.width_cm}`, n(x.height_cm) && `H ${+x.height_cm}`, n(x.length_cm) && `L ${+x.length_cm}`].filter(Boolean).join(' × ');
  return d ? `${d} cm${n(x.volume_ml) ? `, ${+x.volume_ml} ml` : ''}` : (n(x.volume_ml) ? `${+x.volume_ml} ml` : null);
};
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// p: a studio piece (v_products row) with photos, or { _web: websitePiece }.
export function openPiece(p, photos = []) {
  const w = p._web;
  const pics = w ? (w.images || []) : photos;
  const name = w ? w.name : p.name;

  // ---------------------------------------------------------------- photos
  const first = pics[0];
  const ratio = first?.width && first?.height ? Math.min(1.25, Math.max(0.75, first.height / first.width)) : 1;
  const media = h('div', { class: 'pv-media', style: { aspectRatio: `1 / ${ratio}` } });
  const showFull = (k) => lightbox(pics.map((m) => ({ ...m })), k);
  if (pics.length) {
    const track = h('div', { class: 'pv-track' }, pics.map((m, k) => {
      const fig = h('figure', { onclick: () => showFull(k) });
      // the small copy shows at once, the full photo replaces it when it arrives
      const im = simg(m.thumb_path || m.path, { alt: k ? `${name}, photo ${k + 1}` : name });
      fig.append(im);
      if (m.thumb_path && m.path !== m.thumb_path) {
        const full = simg(m.path, { alt: '', cls: 'pv-full' });
        full.addEventListener('load', () => fig.classList.add('sharp'), { once: true });
        fig.append(full);
      }
      return fig;
    }));
    media.append(track);
    if (pics.length > 1) {
      const dots = h('div', { class: 'pv-dots' }, pics.slice(0, 10).map((_, k) => h('i', { class: k ? '' : 'on' })));
      const count = h('span', { class: 'pv-count' }, `1 / ${pics.length}`);
      let cur = 0;
      track.addEventListener('scroll', () => {
        const k = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        if (k === cur) return;
        cur = k;
        [...dots.children].forEach((d, j) => d.classList.toggle('on', j === Math.min(k, 9)));
        count.textContent = `${k + 1} / ${pics.length}`;
      }, { passive: true });
      media.append(dots, count);
    }
  } else {
    media.append(h('div', { class: 'pv-nophoto' }, icon('camera'), h('span', null, 'No photos yet')));
  }

  // ---------------------------------------------------------------- name, price, stock
  const price = w ? (n(w.sale_price) ?? n(w.price)) : (n(p.price));
  const was = w && n(w.sale_price) != null && n(w.price) > n(w.sale_price) ? n(w.price) : null;
  let stock;
  if (w) {
    stock = w.availability === 'sold_out' ? h('span', { class: 'pv-stock out' }, 'Sold out')
      : w.availability === 'pre_order' ? h('span', { class: 'pv-stock pre' }, 'Pre-order')
      : w.stock_qty ? h('span', { class: 'pv-stock' }, `${w.stock_qty} left`) : null;
  } else {
    const [label] = PIECE_STATUS[p.status] || PIECE_STATUS.for_sale;
    stock = h('span', { class: 'pv-stock' + (p.status === 'sold' ? ' out' : '') },
      p.status === 'for_sale' ? (p.in_stock > 0 ? `${p.in_stock} in the studio` : 'None left') : label);
  }

  // ---------------------------------------------------------------- the piece's fields
  const rows = (w
    ? [['Type', w.product_type], ['Size', dimsText(w)], ['Clay', w.clay_type], ['Colour', cap(w.colour)], ['Pieces', w.pieces > 1 ? `Set of ${w.pieces}` : null]]
    : [['Type', p.product_type], ['Size', dimsText(p) || cap(p.size_class)], ['Clay', p.clay_type], ['Glaze', p.glaze], ['Colour', cap(p.colour)],
       ['Finish', p.finish], ['Pieces', p.pieces > 1 ? String(p.pieces) : null], ['Made', p.made_on ? fmtDate(p.made_on) : null]]
  ).filter(([, v]) => v);

  const body = h('div', { class: 'pv' },
    media,
    h('div', { class: 'pv-card' },
      h('h2', { class: 'pv-name' }, name),
      h('div', { class: 'pv-price' },
        price != null ? h('b', null, inr(paise(price))) : h('span', { class: 'muted' }, 'No price yet'),
        was ? h('s', null, inr(paise(was))) : null, stock),
      rows.length ? h('dl', { class: 'pv-specs' }, rows.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))) : null,
      // a website piece can be deleted from the Gallery (it stays on the website; Undo brings it back)
      w ? h('button', { class: 'pv-delete', onclick: async () => {
        try {
          await api.rpc('website_hide', { wid: w.id, hidden: true });
          await s.close(); store.changed();
          toast(`${name} deleted from the Gallery`, { undo: async () => { await api.rpc('website_hide', { wid: w.id, hidden: false }); store.changed(); } });
        } catch (e) { toastError(e); }
      } }, icon('trash'), 'Delete from Gallery') : null));

  // a studio piece's prices for particular clients, fetched with its details
  if (!w && p?.id) api.rpc('product_detail', { pid: p.id }).then((d) => {
    if (!d.client_prices?.length) return;
    body.querySelector('.pv-specs, .pv-price')?.after(h('dl', { class: 'pv-specs pv-cp' }, h('div', { class: 'pv-cp-h' }, h('dt', null, 'Client prices')),
      d.client_prices.map((c) => h('div', null, h('dt', null, c.client_name), h('dd', null, inr(paise(c.price)))))));
  }).catch(() => {});

  // ---------------------------------------------------------------- one clear action
  const foot = [];
  if (w) {
    const canAdd = !w.in_studio && w.availability !== 'sold_out';
    if (canAdd) {
      const add = h('button', { class: 'btn primary' }, icon('plus'), 'Add to Inventory');
      const edit = h('button', { class: 'btn' }, 'Edit first');
      add.onclick = async () => {
        add.disabled = true; clear(add, 'Adding…');
        try {
          const { addToInventory } = await import('./website.js');
          const piece = await addToInventory(w);
          toast(`${piece.name} added to Inventory`, { undo: async () => { await api.remove('products', piece.id); w.in_studio = null; store.changed(); } });
          await s.close(); store.changed();
        } catch (e) { toastError(e); add.disabled = false; clear(add, icon('plus'), 'Add to Inventory'); }
      };
      edit.onclick = async () => { await s.close(); (await import('./website.js')).openReview(w); };
      foot.push(edit, add);
    } else if (!w.in_studio) {
      // sold out on the website: Edit keeps a studio copy (as sold) so its name, price and client prices can change
      foot.push(h('button', { class: 'btn', onclick: async () => { await s.close(); (await import('./website.js')).openReview(w); } }, icon('edit'), 'Edit'));
    }
  } else {
    foot.push(editBtn(p.id),
      h('button', { class: 'btn primary', onclick: async () => { await s.close(); location.hash = `#/inventory/${p.id}`; } }, 'Open piece'));
  }
  // Edit the studio piece right from here: name, price, client prices, details.
  function editBtn(id) {
    return h('button', { class: 'btn', onclick: async () => {
      try {
        const d = await api.rpc('product_detail', { pid: id });
        await s.close();
        const m = await import('./forms/product.js');
        if (await m.openProductForm(d)) store.changed();
      } catch (e) { toastError(e); }
    } }, icon('edit'), 'Edit');
  }
  if (w?.in_studio && !foot.length) foot.push(editBtn(w.in_studio));
  const close = h('button', { class: 'pv-close', 'aria-label': 'Close', onclick: () => s.close() }, icon('down'));
  body.prepend(close);
  const s = sheet({ title: name, body, foot: foot.length ? foot : null });
  s.el.classList.add('piece-view');
  return s;
}
