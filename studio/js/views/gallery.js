import { api } from '../api.js';
import { h, clear, skeleton, empty, debounce, select, simg, seg, MONTHS_LONG } from '../ui.js';
import { icon } from '../icons.js';
import { indexProduct, searchProducts, describeQuery } from '../search.js';
import { lightbox } from '../images.js';
import { piecesSwitch, dims } from './inventory.js';

const state = { q: '', type: '', colour: '', clay: '', glaze: '', size: '', month: '', mode: 'pieces' };

export async function render(page) {
  page.append(piecesSwitch('gallery'),
    h('header', { class: 'head' }, h('div', null, h('h1', null, 'Gallery'), h('p', { class: 'sub' }, 'Every photo from Inventory, in one place.')),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/product.js').then((m) => m.openProductForm()) }, icon('plus'), 'Add piece'))));
  const body = h('div', null, skeleton(3, 180));
  page.append(body);
  const media = await api.rpc('gallery');

  // Group photos by product.
  const byProduct = new Map();
  for (const m of media) {
    if (!byProduct.has(m.product.id)) byProduct.set(m.product.id, { product: m.product, photos: [] });
    byProduct.get(m.product.id).photos.push(m);
  }
  const groups = [...byProduct.values()];
  const indexed = groups.map((g) => ({ ...indexProduct(g.product), g }));

  const searchI = h('input', { type: 'search', placeholder: 'Try “blue mug” or “terracotta sculpture”', value: state.q, 'aria-label': 'Search the gallery' });
  const understood = h('div', { class: 'hint', style: { margin: '-8px 2px 12px', minHeight: '18px' } });
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));
  const uniq = (f) => [...new Set(groups.map((g) => f(g.product)).filter(Boolean).map((x) => String(x).trim()))].sort();
  const mkSel = (key, label, values, fmt = (v) => v) => {
    const s = select([['', label], ...values.map((v) => [v, fmt(v)])], state[key], { class: 'chip' + (state[key] ? ' on' : ''), 'aria-label': label });
    s.onchange = () => { state[key] = s.value; s.classList.toggle('on', !!s.value); draw(); };
    return s;
  };
  const months = uniq((p) => p.made_on?.slice(0, 7)).reverse();
  const mode = seg([['pieces', 'One per piece'], ['all', 'All photos']], state.mode, (v) => { state.mode = v; draw(); });
  const out = h('div');
  clear(body,
    h('div', { class: 'toolbar' }, h('label', { class: 'search' }, icon('search'), searchI)), understood,
    h('div', { class: 'toolbar chips', style: { flexWrap: 'nowrap' } },
      mkSel('type', 'All types', uniq((p) => p.product_type)), mkSel('colour', 'All colours', uniq((p) => p.colour)),
      mkSel('clay', 'All clays', uniq((p) => p.clay_type)), mkSel('glaze', 'All glazes', uniq((p) => p.glaze)),
      mkSel('size', 'Any size', ['small', 'medium', 'large'], (v) => v[0].toUpperCase() + v.slice(1)),
      mkSel('month', 'Any date', months, (v) => `${MONTHS_LONG[+v.slice(5) - 1]} ${v.slice(0, 4)}`)),
    h('div', { style: { marginBottom: '16px' } }, mode),
    out);

  // Nothing to search or filter yet: show only the empty state.
  if (!media.length) [...body.children].forEach((c) => c !== out && c.remove());

  function draw() {
    let rows = state.q.trim() ? searchProducts(indexed.map((x) => ({ ...x, p: x.g })), state.q) : groups;
    clear(understood, state.q.trim() ? `Looking for: ${describeQuery(state.q)}` : '');
    rows = rows.filter(({ product: p }) => (!state.type || p.product_type === state.type) && (!state.colour || (p.colour || '').trim() === state.colour)
      && (!state.clay || (p.clay_type || '').trim() === state.clay) && (!state.glaze || (p.glaze || '').trim() === state.glaze)
      && (!state.size || p.size_class === state.size) && (!state.month || (p.made_on || '').startsWith(state.month)));
    if (!media.length) return clear(out, empty('No photos yet', 'Photos added to Inventory pieces appear here automatically.', null, 'gallery'));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('Nothing matches', 'Try fewer words, or clear a filter.', null, 'search')));
    const tiles = [];
    for (const g of rows) {
      const p = g.product;
      const pics = state.mode === 'pieces' ? [g.photos[0]] : g.photos;
      pics.forEach((m) => {
        const startAt = g.photos.indexOf(m);
        const photos = g.photos.map((x) => ({ ...x, title: p.name, attrs: [p.product_type, p.colour, p.glaze, dims(p), p.clay_type], link: { href: `#/inventory/${p.id}`, label: 'Open in inventory' } }));
        tiles.push(h('figure', { class: 'g-item', onclick: () => lightbox(photos, startAt) },
          h('div', { class: 'ph', style: m.width && m.height ? { aspectRatio: `${m.width} / ${m.height}` } : null }, simg(m.thumb_path || m.path, { alt: p.name })),
          state.mode === 'pieces' && g.photos.length > 1 && h('span', { class: 'count' }, g.photos.length),
          h('figcaption', { class: 'cap' }, h('b', null, p.name), h('span', null, [p.product_type, p.colour, p.glaze, dims(p)].filter(Boolean).join(', ')))));
      });
    }
    clear(out, h('div', { class: 'gallery' }, tiles));
  }
  draw();
}
