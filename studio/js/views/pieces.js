// Pieces: the studio's inventory, shown as photos (the gallery) or as a list. One place, two views.
import { api } from '../api.js';
import { h, clear, skeleton, empty, fmtDate, debounce, simg, filterBar, seg, paise, inr, MONTHS_LONG, PIECE_STATUS } from '../ui.js';
import { icon } from '../icons.js';
import { indexProduct, searchProducts, describeQuery } from '../search.js';
import { lightbox } from '../images.js';
import { shrinkageText } from '../ceramics.js';
import { loadWebsite, suggestions, nudge, openSuggestions, openReview, showPhotos, availabilityText, sizeOf, webPrice, SITE_NAME } from '../website.js';

export const SWATCH = { black: '#26211e', white: '#f4f2ec', blue: '#2f56a6', green: '#6f9a80', brown: '#7a4a2a', red: '#9c3d33', grey: '#8f8f8a', yellow: '#d4a72c', pink: '#e1a3a8', orange: '#d27a3e', purple: '#7a5a8c', terracotta: '#b5643c', beige: '#d9c7a7' };
export function swatchFor(colour) {
  const c = String(colour || '').toLowerCase();
  const key = Object.keys(SWATCH).find((k) => c.includes(k)) || (/(cobalt|navy|indigo)/.test(c) ? 'blue' : /(celadon|sage|olive|jade)/.test(c) ? 'green' : /(ivory|cream|off)/.test(c) ? 'white' : /(rust|iron)/.test(c) ? 'brown' : null);
  return key ? h('span', { class: 'swatch', style: { background: SWATCH[key] } }) : null;
}
export const sizeLabel = (p) => [p.size_class && p.size_class[0].toUpperCase() + p.size_class.slice(1), p.height_cm && `${+p.height_cm} cm tall`].filter(Boolean).join(', ');
export const dims = (p) => [p.width_cm && `W ${+p.width_cm}`, p.height_cm && `H ${+p.height_cm}`, p.length_cm && `L ${+p.length_cm}`].filter(Boolean).join(' × ') + (p.width_cm || p.height_cm || p.length_cm ? ' cm' : '');

const state = { tab: 'gallery', q: '', view: 'photos', source: '', status: '', type: '', colour: '', clay: '', glaze: '', size: '', month: '', sort: 'made', dir: -1 };
const inv = { q: '' };
const cap = (v) => v[0].toUpperCase() + v.slice(1);

export async function render(page, _p, query) {
  if (query.view) state.view = query.view;
  if (query.tab) state.tab = query.tab;
  const addBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/product.js').then((m) => m.openProductForm()) }, icon('plus'), 'Add piece');
  page.append(h('header', { class: 'head' }, h('h1', null, 'Pieces'), h('div', { class: 'actions' }, addBtn)));
  const tabs = seg([['gallery', 'Gallery'], ['inventory', 'Inventory']], state.tab, (v) => { state.tab = v; history.replaceState(history.state, '', `#/pieces?tab=${v}`); show(true); }, { cls: 'big' });
  const body = h('div', null, skeleton(4, 120));
  page.append(h('div', { class: 'pieces-tabs' }, tabs), body);
  const [list, media, web] = await Promise.all([api.rpc('product_list'), api.rpc('gallery'), loadWebsite()]);
  // Website pieces not in the inventory yet sit in the Gallery too, marked as coming from parulsao.com.
  const webRows = web.filter((w) => !w.in_studio).map((w) => ({ id: 'w-' + w.id, _web: w, name: w.name, product_type: w.product_type, colour: w.colour,
    clay_type: w.clay_type, made_on: null, created_at: w.first_seen, pieces: w.pieces,
    width_cm: w.width_cm, height_cm: w.height_cm, length_cm: w.length_cm }));
  const suggested = suggestions(web);
  const reviewWebsite = () => openSuggestions(web);
  if (query.website === '1') {
    history.replaceState(history.state, '', '#/pieces?tab=inventory');
    if (suggested.length) setTimeout(reviewWebsite, 350);
  }
  const galleryBody = h('div'), inventoryBody = h('div');
  function show(anim) {
    clear(body, state.tab === 'inventory' ? inventoryBody : galleryBody);
    if (anim) { body.firstChild.classList.remove('page-enter'); void body.offsetWidth; body.firstChild.classList.add('page-enter'); }
    if (state.tab === 'inventory') drawInventory();
  }

  if (!list.length && !webRows.length) {
    clear(body, h('div', { class: 'panel' }, empty('No pieces yet', 'Add each piece you make, with its photos. Everything you add stays in the Gallery; pieces that aren’t sold also appear in Inventory.', null, 'inventory')));
    return;
  }
  const photosOf = new Map();
  for (const m of media) { if (!photosOf.has(m.product.id)) photosOf.set(m.product.id, []); photosOf.get(m.product.id).push(m); }
  const all = [...list, ...webRows];
  const indexed = all.map(indexProduct);

  // ---------------------------------------------------------------- controls
  const searchI = h('input', { type: 'search', placeholder: 'Search pieces', value: state.q, 'aria-label': 'Search pieces' });
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));
  const uniq = (f) => [...new Set(list.map(f).filter(Boolean).map((x) => String(x).trim()))].sort((a, b) => a.localeCompare(b));
  const opts = (vals, fmt = (v) => v) => vals.map((v) => [v, fmt(v)]);
  const uniqAll = (f) => [...new Set(all.map(f).filter(Boolean).map((x) => String(x).trim()))].sort((a, b) => a.localeCompare(b));
  const defs = [
    webRows.length && list.length ? { key: 'source', label: 'Source', options: [['studio', 'Made in the studio'], ['website', `On ${SITE_NAME}`]] } : null,
    { key: 'status', label: 'Status', options: Object.entries(PIECE_STATUS).filter(([k]) => list.some((p) => p.status === k)).map(([k, [l]]) => [k, l]) },
    { key: 'type', label: 'Type', options: opts(uniqAll((p) => p.product_type)) },
    { key: 'colour', label: 'Colour', options: opts(uniqAll((p) => p.colour)) },
    { key: 'size', label: 'Size', options: opts(['small', 'medium', 'large'], cap) },
    { key: 'clay', label: 'Clay', options: opts(uniq((p) => p.clay_type)) },
    { key: 'glaze', label: 'Glaze', options: opts(uniq((p) => p.glaze)) },
    { key: 'month', label: 'Made in', options: opts(uniq((p) => p.made_on?.slice(0, 7)).reverse(), (v) => `${MONTHS_LONG[+v.slice(5) - 1]} ${v.slice(0, 4)}`) },
  ].filter((d) => d && (d.options.length > 1 || state[d.key]));
  const filters = filterBar(defs, state, () => draw());
  const toggle = h('div', { class: 'view-toggle', role: 'tablist', 'aria-label': 'View' });
  const drawToggle = () => clear(toggle, [['photos', 'grid', 'Exhibition'], ['list', 'list', 'List']].map(([v, ic, label]) =>
    h('button', { class: state.view === v ? 'on' : '', role: 'tab', 'aria-label': label, 'aria-selected': state.view === v, onclick: () => { state.view = v; drawToggle(); draw(true); } }, icon(ic))));
  drawToggle();
  const understood = h('div', { class: 'hint', style: { margin: '-6px 2px 12px' } });
  const out = h('div');
  clear(galleryBody, h('div', { class: 'search-row' }, h('label', { class: 'search' }, icon('search'), searchI), defs.length ? filters.button : null, toggle),
    filters.pills, understood, out);

  const SORTS = {
    made: (a, b) => String(a.made_on || '').localeCompare(String(b.made_on || '')) || a.created_at.localeCompare(b.created_at),
    name: (a, b) => a.name.localeCompare(b.name), pieces: (a, b) => a.pieces - b.pieces,
    type: (a, b) => String(a.product_type || '').localeCompare(String(b.product_type || '')),
    clay: (a, b) => String(a.clay_type || '').localeCompare(String(b.clay_type || '')),
    colour: (a, b) => String(a.colour || '').localeCompare(String(b.colour || '')),
    glaze: (a, b) => String(a.glaze || '').localeCompare(String(b.glaze || '')),
  };

  function draw(anim) {
    let rows = state.q.trim() ? searchProducts(indexed, state.q) : [...all];
    if (state.source) rows = rows.filter((p) => (state.source === 'website') === !!p._web);
    clear(understood, state.q.trim() && describeQuery(state.q) ? `Looking for ${describeQuery(state.q)}` : '');
    rows = rows.filter((p) => (!state.status || p.status === state.status) && (!state.type || p.product_type === state.type) && (!state.colour || (p.colour || '').trim() === state.colour)
      && (!state.clay || (p.clay_type || '').trim() === state.clay) && (!state.glaze || (p.glaze || '').trim() === state.glaze)
      && (!state.size || p.size_class === state.size) && (!state.month || (p.made_on || '').startsWith(state.month)));
    if (!state.q.trim()) rows.sort((a, b) => state.dir * SORTS[state.sort](a, b));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('Nothing matches', state.q ? `No pieces match “${state.q}”. Try fewer words, or remove a filter.` : 'Try removing a filter.', null, 'search')));
    const wrap = h('div', { class: anim ? 'page-enter' : '' });
    clear(out, wrap);
    if (state.view === 'photos') wrap.append(photos(rows)); else wrap.append(table(rows));
  }

  function openPhotos(p, start = 0) {
    if (p._web) return showPhotos(p._web, start);
    const pics = photosOf.get(p.id) || [];
    if (!pics.length) { location.hash = `#/inventory/${p.id}`; return; }
    lightbox(pics.map((x) => ({ ...x, title: p.name, attrs: [p.product_type, p.colour, p.glaze, dims(p), p.clay_type], link: { href: `#/inventory/${p.id}`, label: 'Open details' } })), start);
  }
  // The photo view is an exhibition: each piece gets its own wall, every photo on show,
  // with a museum-style label (number, name, material, size, year).
  function photos(rows) {
    const wall = h('div', { class: 'exhibition' }, rows.map((p, i) => {
      if (p._web) return webExhibit(p, i);
      const pics = photosOf.get(p.id) || [];
      const [main, ...rest] = pics;
      const year = p.made_on ? p.made_on.slice(0, 4) : '';
      const material = [p.clay_type, p.glaze && `${p.glaze} glaze`].filter(Boolean).join(', ');
      const size = dims(p) || sizeLabel(p);
      const label = h('div', { class: 'ex-label' },
        h('div', { class: 'ex-top' }, h('span', { class: 'ex-no' }, `No. ${String(i + 1).padStart(2, '0')}`), statusPill(p)),
        h('h2', { class: 'ex-title' }, p.name),
        material && h('div', { class: 'ex-line' }, material),
        h('div', { class: 'ex-line muted' }, [size, year, p.pieces > 1 ? `${p.pieces} pieces` : null].filter(Boolean).join(', ')),
        shrinkageText(p.size_before, p.size_after) && h('div', { class: 'ex-line muted' }, shrinkageText(p.size_before, p.size_after)),
        p.notes && h('p', { class: 'ex-note' }, p.notes),
        h('a', { class: 'ex-link', href: `#/inventory/${p.id}` }, 'View piece', icon('right')));
      const frame = main
        ? h('figure', { class: 'ex-main', onclick: () => openPhotos(p, 0), style: main.width && main.height ? { aspectRatio: `${main.width} / ${main.height}`, '--fw': `${Math.round(560 * main.width / main.height)}px` } : null },
            simg(main.path, { alt: p.name }))
        : h('a', { class: 'ex-main ex-empty', href: `#/inventory/${p.id}` }, icon('camera'), 'Add photos to show this piece');
      const more = rest.length > 0 && h('div', { class: 'ex-more' }, rest.map((m, j) =>
        h('figure', { onclick: () => openPhotos(p, j + 1), style: m.width && m.height ? { aspectRatio: `${m.width} / ${m.height}` } : null }, simg(m.thumb_path || m.path, { alt: `${p.name}, photo ${j + 2}` }))));
      return h('section', { class: 'exhibit' + (i % 2 ? ' flip' : '') }, h('div', { class: 'ex-art' }, frame, more), label);
    }));
    // A quiet reveal as each piece comes into view.
    if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('shown'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
      requestAnimationFrame(() => wall.querySelectorAll('.exhibit').forEach((el) => io.observe(el)));
    } else wall.querySelectorAll('.exhibit').forEach((el) => el.classList.add('shown'));
    return wall;
  }
  // A website piece on the wall: its photos, the website's details, and a way to add it to the inventory.
  function webExhibit(p, i) {
    const w = p._web;
    const [main, ...rest] = w.images || [];
    const canAdd = w.availability !== 'sold_out';
    const price = webPrice(w);
    const label = h('div', { class: 'ex-label' },
      h('div', { class: 'ex-top' }, h('span', { class: 'ex-no' }, `No. ${String(i + 1).padStart(2, '0')}`), webTag(w)),
      h('h2', { class: 'ex-title' }, w.name),
      w.clay_type && h('div', { class: 'ex-line' }, w.clay_type),
      h('div', { class: 'ex-line muted' }, [sizeOf(w), price != null ? inr(paise(price)) : null].filter(Boolean).join(', ')),
      w.colour && h('div', { class: 'ex-line muted' }, w.colour),
      h('div', { class: 'ex-links' },
        canAdd && h('button', { class: 'ex-link link-btn', onclick: () => openReview(w) }, icon('plus'), 'Add to Inventory'),
        h('a', { class: 'ex-link', href: w.url, target: '_blank', rel: 'noopener' }, `See on ${SITE_NAME}`, icon('right'))));
    const frame = main
      ? h('figure', { class: 'ex-main', onclick: () => openPhotos(p, 0), style: main.width && main.height ? { aspectRatio: `${main.width} / ${main.height}`, '--fw': `${Math.round(560 * main.width / main.height)}px` } : null },
          simg(main.path, { alt: w.name }))
      : h('a', { class: 'ex-main ex-empty', href: w.url, target: '_blank', rel: 'noopener' }, icon('gallery'), 'No photo on the website');
    const more = rest.length > 0 && h('div', { class: 'ex-more' }, rest.map((m, j) =>
      h('figure', { onclick: () => openPhotos(p, j + 1), style: m.width && m.height ? { aspectRatio: `${m.width} / ${m.height}` } : null }, simg(m.thumb_path || m.path, { alt: `${w.name}, photo ${j + 2}` }))));
    return h('section', { class: 'exhibit web' + (i % 2 ? ' flip' : '') }, h('div', { class: 'ex-art' }, frame, more), label);
  }
  function table(rows) {
    const th = (label, key, cls = '') => key ? h('th', { class: 'sortable ' + cls, onclick: () => { if (state.sort === key) state.dir *= -1; else { state.sort = key; state.dir = 1; } draw(); } },
      label, state.sort === key && !state.q ? h('span', { class: 'arr' }, state.dir > 0 ? '▲' : '▼') : null) : h('th', { class: cls }, label);
    return h('div', null,
      h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, th(''), th('Piece', 'name'), th('Status'), th('Type', 'type'), th('Qty', 'pieces', 'r'), th('Colour', 'colour'), th('Glaze', 'glaze'), th('Clay', 'clay'), th('Size'), th('Made', 'made'))),
        h('tbody', null, rows.map((p) => p._web ? webTr(p._web) : h('tr', { onclick: () => (location.hash = `#/inventory/${p.id}`) },
          h('td', { style: { width: '62px' } }, simg(p.image_thumb, { cls: 'thumb', alt: p.name })),
          h('td', null, h('a', { href: `#/inventory/${p.id}`, style: { color: 'var(--ink)', fontWeight: 600 } }, p.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, p.code)),
          h('td', null, statusPill(p)),
          h('td', null, p.product_type || '–'), h('td', { class: 'r num' }, p.pieces),
          h('td', null, p.colour ? [swatchFor(p.colour), p.colour] : '–'), h('td', null, p.glaze || '–'),
          h('td', null, [p.clay_type, p.clay_amount && `${+p.clay_amount} ${p.clay_unit || 'kg'}`].filter(Boolean).join(', ') || '–'),
          h('td', null, sizeLabel(p) || dims(p) || '–'),
          h('td', { class: 'muted', style: { whiteSpace: 'nowrap' } }, fmtDate(p.made_on))))))),
      h('div', { class: 'panel list only-mob' }, rows.map((p) => p._web ? webRow(p._web) : h('a', { class: 'row', href: `#/inventory/${p.id}` },
        simg(p.image_thumb, { cls: 'thumb lg', alt: p.name }),
        h('div', { class: 'grow' }, h('div', { class: 't' }, p.name),
          h('div', { class: 's' }, [p.product_type, p.colour, sizeLabel(p)].filter(Boolean).join(', ')),
          h('div', { style: { marginTop: '6px' } }, statusPill(p)))))));
  }
  const webTr = (w) => h('tr', { onclick: () => openReview(w) },
    h('td', { style: { width: '62px' } }, simg(w.images?.[0]?.thumb_path || w.images?.[0]?.path, { cls: 'thumb', alt: w.name })),
    h('td', null, h('b', { style: { fontWeight: 600 } }, w.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, `From ${SITE_NAME}`)),
    h('td', null, webTag(w)), h('td', null, w.product_type || '–'), h('td', { class: 'r num' }, w.pieces || 1),
    h('td', null, w.colour ? [swatchFor(w.colour), w.colour] : '–'), h('td', null, '–'), h('td', null, w.clay_type || '–'),
    h('td', null, sizeOf(w) || '–'), h('td', { class: 'muted' }, '–'));
  const webRow = (w) => h('button', { class: 'row', onclick: () => openReview(w) },
    simg(w.images?.[0]?.thumb_path || w.images?.[0]?.path, { cls: 'thumb lg', alt: w.name }),
    h('div', { class: 'grow' }, h('div', { class: 't' }, w.name),
      h('div', { class: 's' }, [w.product_type, w.colour, sizeOf(w)].filter(Boolean).join(', ')),
      h('div', { style: { marginTop: '6px' } }, webTag(w))));
  // ---------------------------------------------------------------- inventory: what's in the studio to sell
  function drawInventory() {
    // everything still in the studio: all but sold pieces
    const qty = (p) => p.in_stock > 0 ? p.in_stock : p.status === 'for_sale' ? 0 : (p.pieces || 1);
    // commission pieces made for a project (samples, finished work) live in the Gallery only
    const stock = list.filter((p) => p.status !== 'sold' && !(p.project_id && p.status === 'commission') && qty(p) > 0).map((p) => ({ ...p, in_stock: qty(p) }))
      .sort((a, b) => (a.status !== 'for_sale') - (b.status !== 'for_sale') || a.name.localeCompare(b.name));
    const count = stock.reduce((a, p) => a + p.in_stock, 0);
    const forSale = stock.filter((p) => p.status === 'for_sale');
    const value = forSale.reduce((a, p) => a + p.in_stock * (paise(p.price) || 0), 0);
    const unpriced = forSale.filter((p) => !p.price).length;
    const tip = suggested.length ? nudge(suggested.length, { onReview: reviewWebsite }) : null;
    if (!stock.length) {
      clear(inventoryBody, tip, h('div', { class: 'panel' }, empty('Nothing in the studio right now', 'Every piece that isn’t sold shows up here. Change a piece’s status from the Gallery.', null, 'inventory')));
      return;
    }
    const qI = h('input', { type: 'search', placeholder: 'Search the studio', value: inv.q, 'aria-label': 'Search inventory' });
    const out = h('div');
    const draw = () => {
      const rows = inv.q.trim() ? searchProducts(stock.map(indexProduct), inv.q) : stock;
      if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('Nothing matches', 'Try fewer words.', null, 'search')));
      const sell = (p) => p.status !== 'for_sale' ? statusPill(p) : h('button', { class: 'btn sm primary', onclick: (e) => { e.preventDefault(); e.stopPropagation(); import('../forms/piece-status.js').then((m) => m.openSellSheet(p)); } }, 'Sell');
      clear(out,
        h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
          h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Piece'), h('th', null, 'Type'), h('th', { class: 'r' }, 'In the studio'), h('th', { class: 'r' }, 'Price each'), h('th', { class: 'r' }, 'Value'), h('th', null, ''))),
          h('tbody', null, rows.map((p) => h('tr', { onclick: () => (location.hash = `#/inventory/${p.id}`) },
            h('td', { style: { width: '62px' } }, simg(p.image_thumb, { cls: 'thumb', alt: p.name })),
            h('td', null, h('b', { style: { fontWeight: 600 } }, p.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, [p.colour, p.glaze].filter(Boolean).join(', '))),
            h('td', null, p.product_type || '–'),
            h('td', { class: 'r num' }, p.in_stock),
            h('td', { class: 'r num' }, p.price ? inr(paise(p.price)) : h('span', { class: 'muted' }, 'Not set')),
            h('td', { class: 'r num' }, p.price ? inr(paise(p.price) * p.in_stock) : '–'),
            h('td', { class: 'r' }, sell(p))))))),
        h('div', { class: 'panel list only-mob' }, rows.map((p) => h('a', { class: 'row', href: `#/inventory/${p.id}` },
          simg(p.image_thumb, { cls: 'thumb lg', alt: p.name }),
          h('div', { class: 'grow' }, h('div', { class: 't' }, p.name),
            h('div', { class: 's' }, `${p.in_stock} in the studio${p.status === 'for_sale' && p.price ? `, ${inr(paise(p.price))} each` : ''}`)),
          sell(p)))));
    };
    qI.addEventListener('input', debounce(() => { inv.q = qI.value; draw(); }, 120));
    clear(inventoryBody, tip,
      h('div', { class: 'stock-line' }, h('b', null, `${count} piece${count === 1 ? '' : 's'}`), ' in the studio across ', h('b', null, `${stock.length} design${stock.length === 1 ? '' : 's'}`),
        value ? [', for sale worth ', h('b', null, inr(value))] : '', unpriced ? h('span', { class: 'muted' }, ` (${unpriced} without a price)`) : '', '.'),
      stock.length > 6 ? h('div', { class: 'search-row' }, h('label', { class: 'search' }, icon('search'), qI)) : null,
      out);
    draw();
  }

  draw();
  show(false);
}

// Tappable status, so a piece found in the Gallery can be marked sold or for sale on the spot.
function statusPill(p) {
  const [label, color] = PIECE_STATUS[p.status] || PIECE_STATUS.for_sale;
  const text = p.status === 'for_sale' ? (p.in_stock > 0 ? `For sale, ${p.in_stock} left` : 'For sale, none left') : label;
  return h('button', { class: `tag status-pill ${color}`, 'aria-label': `Status: ${text}. Change`, onclick: (e) => { e.preventDefault(); e.stopPropagation(); import('../forms/piece-status.js').then((m) => m.openStatusSheet(p)); } },
    text, icon('down'));
}

// Where a website piece stands: still on sale, a pre-order, or sold out on parulsao.com.
function webTag(w) {
  const color = w.availability === 'sold_out' ? 'red' : w.availability === 'pre_order' ? 'ochre' : 'blue';
  return h('span', { class: `tag web-tag ${color}`, title: availabilityText(w) },
    w.availability === 'sold_out' ? 'Website, sold out' : w.availability === 'pre_order' ? 'Website, pre-order' : w.stock_qty ? `Website, ${w.stock_qty} left` : 'On the website');
}
