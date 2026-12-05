import { api } from '../api.js';
import { h, clear, skeleton, empty, fmtDate, debounce, select, simg, seg } from '../ui.js';
import { icon } from '../icons.js';
import { indexProduct, searchProducts, describeQuery } from '../search.js';

const state = { q: '', type: '', colour: '', clay: '', size: '', sort: 'made', dir: -1 };
export const SWATCH = { black: '#26211e', white: '#f4f2ec', blue: '#2f56a6', green: '#6f9a80', brown: '#7a4a2a', red: '#9c3d33', grey: '#8f8f8a', yellow: '#d4a72c', pink: '#e1a3a8', orange: '#d27a3e', purple: '#7a5a8c', terracotta: '#b5643c', beige: '#d9c7a7' };
export function swatchFor(colour) {
  const c = String(colour || '').toLowerCase();
  const key = Object.keys(SWATCH).find((k) => c.includes(k)) || (/(cobalt|navy|indigo)/.test(c) ? 'blue' : /(celadon|sage|olive|jade)/.test(c) ? 'green' : /(ivory|cream|off)/.test(c) ? 'white' : /(rust|iron)/.test(c) ? 'brown' : null);
  return key ? h('span', { class: 'swatch', style: { background: SWATCH[key] } }) : null;
}
export const sizeLabel = (p) => [p.size_class && p.size_class[0].toUpperCase() + p.size_class.slice(1), p.height_cm && `${+p.height_cm} cm tall`].filter(Boolean).join(', ');
export const dims = (p) => [p.width_cm && `W ${+p.width_cm}`, p.height_cm && `H ${+p.height_cm}`, p.length_cm && `L ${+p.length_cm}`].filter(Boolean).join(' × ') + (p.width_cm || p.height_cm || p.length_cm ? ' cm' : '');

export function piecesSwitch(active) {
  return h('div', { class: 'only-mob', style: { marginBottom: '14px' } }, seg([['inventory', 'Inventory'], ['gallery', 'Gallery']], active, (v) => { location.hash = '#/' + v; }, { cls: 'big' }));
}

export async function render(page) {
  const newBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/product.js').then((m) => m.openProductForm()) }, icon('plus'), 'Add piece');
  page.append(piecesSwitch('inventory'),
    h('header', { class: 'head' }, h('div', null, h('h1', null, 'Inventory'), h('p', { class: 'sub' }, 'Every piece the studio has made, with clay, glaze and measurements.')), h('div', { class: 'actions' }, newBtn)));
  const body = h('div', null, skeleton(6, 70));
  page.append(body);
  const list = await api.rpc('product_list');
  const indexed = list.map(indexProduct);

  const searchI = h('input', { type: 'search', placeholder: 'Try “black small planter” or “tall vase”', value: state.q, 'aria-label': 'Search inventory' });
  const understood = h('div', { class: 'hint', style: { margin: '-8px 2px 12px', minHeight: '18px' } });
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));
  const uniq = (f) => [...new Set(list.map(f).filter(Boolean).map((x) => x.trim()))].sort((a, b) => a.localeCompare(b));
  const mkSel = (key, label, values) => {
    const s = select([['', label], ...values.map((v) => [v, v])], state[key], { class: 'chip' + (state[key] ? ' on' : ''), 'aria-label': label });
    s.onchange = () => { state[key] = s.value; s.classList.toggle('on', !!s.value); draw(); };
    return s;
  };
  const sizeSel = mkSel('size', 'Any size', ['small', 'medium', 'large']);
  [...sizeSel.options].forEach((o) => { if (o.value) o.textContent = o.value[0].toUpperCase() + o.value.slice(1); });
  const sortSel = select([['made', 'Sort: date made'], ['name', 'Sort: name'], ['pieces', 'Sort: quantity'], ['type', 'Sort: type']], state.sort, { class: 'chip', 'aria-label': 'Sort' });
  sortSel.onchange = () => { state.sort = sortSel.value; state.dir = sortSel.value === 'name' || sortSel.value === 'type' ? 1 : -1; draw(); };
  const out = h('div');
  clear(body,
    h('div', { class: 'toolbar' }, h('label', { class: 'search' }, icon('search'), searchI)), understood,
    h('div', { class: 'toolbar chips', style: { flexWrap: 'nowrap' } }, mkSel('type', 'All types', uniq((p) => p.product_type)), mkSel('colour', 'All colours', uniq((p) => p.colour)),
      mkSel('clay', 'All clays', uniq((p) => p.clay_type)), sizeSel, h('span', { class: 'only-mob' }, sortSel)),
    out);

  const SORTS = {
    made: (a, b) => String(a.made_on || '').localeCompare(String(b.made_on || '')) || a.created_at.localeCompare(b.created_at),
    name: (a, b) => a.name.localeCompare(b.name), pieces: (a, b) => a.pieces - b.pieces,
    type: (a, b) => String(a.product_type || '').localeCompare(String(b.product_type || '')),
    clay: (a, b) => String(a.clay_type || '').localeCompare(String(b.clay_type || '')),
    colour: (a, b) => String(a.colour || '').localeCompare(String(b.colour || '')),
    glaze: (a, b) => String(a.glaze || '').localeCompare(String(b.glaze || '')),
  };
  // Nothing to search or filter yet: show only the empty state.
  if (!list.length) [...body.children].forEach((c) => c !== out && c.remove());

  function draw() {
    let rows = state.q.trim() ? searchProducts(indexed, state.q) : [...list];
    const desc = state.q.trim() ? describeQuery(state.q) : '';
    clear(understood, desc ? `Looking for: ${desc}` : '');
    rows = rows.filter((p) => (!state.type || p.product_type === state.type) && (!state.colour || (p.colour || '').trim() === state.colour)
      && (!state.clay || (p.clay_type || '').trim() === state.clay) && (!state.size || p.size_class === state.size));
    if (!state.q.trim()) rows.sort((a, b) => state.dir * SORTS[state.sort](a, b));
    if (!list.length) return clear(out, empty('Inventory is empty', 'Add a piece with its photos; they’ll appear in the Gallery too.'));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('Nothing matches', state.q ? `No pieces match “${state.q}”. Try fewer words, or check the filters.` : 'Try clearing a filter.', null, 'search')));
    const th = (label, key, cls = '') => key ? h('th', { class: 'sortable ' + cls, onclick: () => { if (state.sort === key) state.dir *= -1; else { state.sort = key; state.dir = 1; } sortSel.value = SORTS[key] && ['made', 'name', 'pieces', 'type'].includes(key) ? key : sortSel.value; draw(); } },
      label, state.sort === key && !state.q ? h('span', { class: 'arr' }, state.dir > 0 ? '▲' : '▼') : null) : h('th', { class: cls }, label);
    clear(out,
      h('div', { class: 'muted', style: { margin: '0 2px 10px', fontSize: '13.5px' } }, `${rows.length} of ${list.length} pieces`),
      h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, th(''), th('Product', 'name'), th('Type', 'type'), th('Qty', 'pieces', 'r'), th('Clay', 'clay'), th('Clay used'), th('Size'), th('Glaze', 'glaze'), th('Colour', 'colour'), th('Made', 'made'))),
        h('tbody', null, rows.map((p) => h('tr', { onclick: () => (location.hash = `#/inventory/${p.id}`) },
          h('td', { style: { width: '62px' } }, simg(p.image_thumb, { cls: 'thumb', alt: p.name })),
          h('td', null, h('a', { href: `#/inventory/${p.id}`, style: { color: 'var(--ink)', fontWeight: 650 } }, p.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, p.code)),
          h('td', null, p.product_type || '–'),
          h('td', { class: 'r num' }, p.pieces),
          h('td', null, p.clay_type || '–'),
          h('td', { class: 'num' }, p.clay_amount ? `${+p.clay_amount} ${p.clay_unit || 'kg'}` : '–'),
          h('td', null, sizeLabel(p) || dims(p) || '–'),
          h('td', null, p.glaze || '–'),
          h('td', null, p.colour ? [swatchFor(p.colour), p.colour] : '–'),
          h('td', { class: 'muted', style: { whiteSpace: 'nowrap' } }, fmtDate(p.made_on))))))),
      h('div', { class: 'prod-cards only-mob' }, rows.map((p) => h('a', { class: 'prod-card', href: `#/inventory/${p.id}` },
        h('div', { class: 'ph' }, simg(p.image_thumb, { alt: p.name })),
        h('div', { style: { minWidth: 0 } }, h('div', { class: 't' }, p.name),
          h('div', { class: 'attrs' }, h('span', null, p.product_type || 'Piece'), h('span', null, `${p.pieces} pc`), sizeLabel(p) && h('span', null, sizeLabel(p))),
          h('div', { class: 'attrs' }, p.colour && h('span', null, swatchFor(p.colour), p.colour), p.glaze && h('span', null, p.glaze), p.clay_type && h('span', null, p.clay_type)))))));
  }
  draw();
}
