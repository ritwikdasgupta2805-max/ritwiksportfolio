// Pieces: the studio's inventory, shown as photos (the gallery) or as a list. One place, two views.
import { enter, glideOn } from '../motion.js';
import { api } from '../api.js';
import { h, clear, skeleton, empty, fmtDate, debounce, simg, filterBar, seg, paise, inr, MONTHS_LONG, PIECE_STATUS, searchTool } from '../ui.js';
import { icon } from '../icons.js';
import { indexProduct, searchProducts, describeQuery, colourFamilies, COLOUR_FAMILIES } from '../search.js';
import { loadWebsite, suggestions, nudge, openSuggestions, availabilityText, sizeOf, webPrice, SITE_NAME } from '../website.js';

export const SWATCH = { black: '#26211e', white: '#f4f2ec', blue: '#2f56a6', green: '#6f9a80', brown: '#7a4a2a', red: '#9c3d33', grey: '#8f8f8a', yellow: '#d4a72c', pink: '#e1a3a8', orange: '#d27a3e', purple: '#7a5a8c', terracotta: '#b5643c', beige: '#d9c7a7' };
const FAMILY_SWATCH = { ...SWATCH, assorted: 'conic-gradient(#2f56a6, #6f9a80, #d4a72c, #b5643c, #9c3d33, #7a5a8c, #2f56a6)' };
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

// Run quietly after the app has opened: the photos on this tab's first screen are fetched ahead, so they are there on landing.
export async function warm() {
  const [list, media, web] = await Promise.all([api.rpc('product_list'), api.rpc('gallery'), loadWebsite()]);
  const day = (p) => [String(p.made_on || ''), p.created_at || p.first_seen || ''], first = new Map();
  for (const m of media) if (!first.has(m.product.id)) first.set(m.product.id, m);
  const top = [...list, ...web.filter((w) => !w.in_studio)].sort((a, b) => day(b)[0].localeCompare(day(a)[0]) || day(b)[1].localeCompare(day(a)[1])).slice(0, 6);
  const paths = top.map((p) => first.get(p.id) || p.images?.[0]).filter(Boolean).map((m) => m.thumb_path || m.path);
  const urls = await api.signedUrls(paths);
  for (const p of paths) if (urls[p]) { const im = new Image(); im.decoding = 'async'; im.src = urls[p]; }
}

export async function render(page, _p, query) {
  if (query.view) state.view = query.view;
  if (query.tab) state.tab = query.tab;
  const addBtn = h('button', { class: 'btn primary desk-only', onclick: () => import('../forms/product.js').then((m) => m.openProductForm()) }, icon('plus'), 'Add piece');
  page.append(h('header', { class: 'head' }, h('h1', null, 'Pieces'), h('div', { class: 'actions' }, addBtn)));
  const tabs = seg([['gallery', 'Gallery'], ['inventory', 'Inventory'], ['studio', 'Studio']], state.tab, (v, dir) => { state.tab = v; history.replaceState(history.state, '', `#/pieces?tab=${v}`); show(dir); }, { cls: 'big' });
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
  const galleryBody = h('div'), inventoryBody = h('div'), studioBody = h('div', { class: 'studio-body' });
  let noPieces = false;
  // Studio tab: studio photos and project work in progress; its + uploads photos
  const studioMod = import('./studio-photos.js');
  function setFab() {
    import('../app.js').then((m) => state.tab === 'studio'
      ? m.setPageFab(() => studioMod.then((x) => x.addStudioPhotos(studioBody)))
      : m.setPageFab(() => import('../forms/product.js').then((x) => x.openProductForm())));
  }
  function show(dir = null) {
    setFab();
    if (state.tab === 'studio') {
      if (!studioBody.childElementCount) studioBody.append(skeleton(4, 160));
      clear(body, studioBody);
      studioMod.then((x) => x.studioView(studioBody)).catch((e) => clear(studioBody, h('div', { class: 'panel' }, empty('Couldn’t load studio photos', e.message))));
    } else if (noPieces) {
      clear(body, h('div', { class: 'panel' }, empty('No pieces yet', 'Add each piece you make, with its photos. Everything you add stays in the Gallery; pieces that aren’t sold also appear in Inventory.', null, 'inventory')));
    } else {
      clear(body, state.tab === 'inventory' ? inventoryBody : galleryBody);
      if (state.tab === 'inventory') drawInventory();
    }
    if (dir != null) enter(body.firstChild, dir);
  }

  if (!list.length && !webRows.length) { noPieces = true; show(); return; }
  const photosOf = new Map();
  for (const m of media) { if (!photosOf.has(m.product.id)) photosOf.set(m.product.id, []); photosOf.get(m.product.id).push(m); }
  const all = [...list, ...webRows];
  const indexed = all.map(indexProduct);

  // ---------------------------------------------------------------- controls
  const searchI = h('input', { type: 'search', placeholder: 'Search pieces', value: state.q, 'aria-label': 'Search pieces' });
  searchI.addEventListener('input', debounce(() => { state.q = searchI.value; draw(); }, 120));
  const uniq = (f) => [...new Set(list.map(f).filter(Boolean).map((x) => String(x).trim()))].sort((a, b) => a.localeCompare(b));
  const opts = (vals, fmt = (v) => v) => vals.map((v) => [v, fmt(v)]);
  const familiesOf = all.map((p) => colourFamilies([p.colour, p.glaze].filter(Boolean).join(' ')));
  const famIndex = new Map(all.map((p, k) => [p, familiesOf[k]]));
  const uniqAll = (f) => [...new Set(all.map(f).filter(Boolean).map((x) => String(x).trim()))].sort((a, b) => a.localeCompare(b));
  const defs = [
    webRows.length && list.length ? { key: 'source', label: 'Source', options: [['studio', 'Made in the studio'], ['website', `On ${SITE_NAME}`]] } : null,
    { key: 'status', label: 'Status', options: Object.entries(PIECE_STATUS).filter(([k]) => list.some((p) => p.status === k)).map(([k, [l]]) => [k, l]) },
    { key: 'type', label: 'Type', options: opts(uniqAll((p) => p.product_type)) },
    { key: 'colour', label: 'Colour', type: 'swatch', swatches: FAMILY_SWATCH,
      options: [...COLOUR_FAMILIES, 'assorted'].filter((f) => familiesOf.some((s) => s.has(f))).map((f) => [f, cap(f)]) },
    { key: 'size', label: 'Size', options: opts(['small', 'medium', 'large'], cap) },
    { key: 'clay', label: 'Clay', options: opts(uniq((p) => p.clay_type)) },
    { key: 'glaze', label: 'Glaze', options: opts(uniq((p) => p.glaze)) },
    { key: 'month', label: 'Made in', options: opts(uniq((p) => p.made_on?.slice(0, 7)).reverse(), (v) => `${MONTHS_LONG[+v.slice(5) - 1]} ${v.slice(0, 4)}`) },
  ].filter((d) => d && (d.options.length > 1 || state[d.key]));
  const filters = filterBar(defs, state, () => draw(0));
  const toggle = h('div', { class: 'view-toggle', role: 'tablist', 'aria-label': 'View' });
  const drawToggle = () => glideOn(toggle, () => clear(toggle, [['photos', 'grid', 'Feed'], ['list', 'list', 'List']].map(([v, ic, label]) =>
    h('button', { class: state.view === v ? 'on' : '', role: 'tab', 'aria-label': label, 'aria-selected': state.view === v, onclick: () => { const dir = v === state.view ? null : v === 'list' ? 1 : -1; state.view = v; drawToggle(); draw(dir); } }, icon(ic)))));
  drawToggle();
  const understood = h('div', { class: 'hint', style: { margin: '-6px 2px 12px' } });
  const out = h('div');
  // view switch on the left; search and filters as round buttons on the right
  const search = searchTool(searchI, 'Search pieces');
  clear(galleryBody, h('div', { class: 'tool-row' }, toggle, h('div', { class: 'head-tools' }, search.button, defs.length ? filters.button : null)),
    search.drop, filters.pills, understood, out);

  const SORTS = {
    made: (a, b) => String(a.made_on || '').localeCompare(String(b.made_on || '')) || a.created_at.localeCompare(b.created_at),
    name: (a, b) => a.name.localeCompare(b.name), pieces: (a, b) => a.pieces - b.pieces,
    type: (a, b) => String(a.product_type || '').localeCompare(String(b.product_type || '')),
    clay: (a, b) => String(a.clay_type || '').localeCompare(String(b.clay_type || '')),
    colour: (a, b) => String(a.colour || '').localeCompare(String(b.colour || '')),
    glaze: (a, b) => String(a.glaze || '').localeCompare(String(b.glaze || '')),
  };

  function draw(dir = null) {
    let rows = state.q.trim() ? searchProducts(indexed, state.q) : [...all];
    if (state.source) rows = rows.filter((p) => (state.source === 'website') === !!p._web);
    clear(understood, state.q.trim() && describeQuery(state.q) ? `Looking for ${describeQuery(state.q)}` : '');
    rows = rows.filter((p) => (!state.status || p.status === state.status) && (!state.type || p.product_type === state.type) && (!state.colour || famIndex.get(p)?.has(state.colour))
      && (!state.clay || (p.clay_type || '').trim() === state.clay) && (!state.glaze || (p.glaze || '').trim() === state.glaze)
      && (!state.size || p.size_class === state.size) && (!state.month || (p.made_on || '').startsWith(state.month)));
    if (!state.q.trim()) rows.sort((a, b) => state.dir * SORTS[state.sort](a, b));
    if (!rows.length) return clear(out, h('div', { class: 'panel' }, empty('Nothing matches', state.q ? `No pieces match “${state.q}”. Try fewer words, or remove a filter.` : 'Try removing a filter.', null, 'search')));
    const wrap = h('div');
    clear(out, wrap);
    if (state.view === 'photos') wrap.append(photos(rows)); else wrap.append(table(rows));
    if (dir != null) enter(wrap, dir);
  }


  // The photo view is a feed, like a Pinterest board: two columns of cards, each with its photos to swipe through.
  // Tap a card to see the piece up close (photos full width, its details, one action).
  const FEED_COLS = () => (innerWidth >= 1500 ? 4 : innerWidth >= 1100 ? 3 : 2);   // two on phones and tablets
  function photos(rows) {
    // The first screenful is built with the page and is simply there; the rest follows once the page has come to rest,
    // a few cards per frame, so opening the tab never waits for a long gallery.
    const feed = h('div', { class: 'feed' }), first = !out._seen; out._seen = true;
    const cards = rows.slice(0, 8).map((p, i) => pin(p, i));
    cards.forEach((c) => c.classList.add('shown', 'here'));
    const io = 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('shown'); io.unobserve(e.target); } }), { rootMargin: '0px 0px 12% 0px' }) : null;
    let cols = 0, colEls = [], heights = [];
    // each card goes to the shortest column (by photo shape), so both columns stay even like a board
    const place = (c) => { const k = heights.indexOf(Math.min(...heights)); colEls[k].append(c); heights[k] += c._ratio + 0.32; };
    const layout = () => {
      const n = FEED_COLS();
      if (n === cols) return;
      cols = n; colEls = Array.from({ length: n }, () => h('div', { class: 'feed-col' })); heights = new Array(n).fill(0);
      cards.forEach(place);
      clear(feed, colEls);
    };
    layout();
    const more = () => {
      if (!out.contains(feed)) return;                                 // a newer search or view has replaced this one
      rows.slice(cards.length, cards.length + 4).forEach((p) => { const c = pin(p, cards.length); cards.push(c); place(c); if (io) io.observe(c); else c.classList.add('shown'); });
      if (cards.length < rows.length) requestAnimationFrame(more);
    };
    if (rows.length > cards.length) setTimeout(more, first ? 480 : 60);
    const onResize = debounce(() => { if (!feed.isConnected) return removeEventListener('resize', onResize); layout(); }, 150);
    addEventListener('resize', onResize);
    return feed;
  }

  // One card: swipeable photos, then the name and a line of what matters.
  function pin(p, i) {
    const w = p._web;
    const pics = w ? (w.images || []) : (photosOf.get(p.id) || []);
    const first = pics[0];
    const ratio = first?.width && first?.height ? Math.min(1.6, Math.max(0.8, first.height / first.width)) : 1.2;
    const tint = swatchFor(p.colour)?.style.background || null;
    const open = () => import('../piece-view.js').then((m) => m.openPiece(p, photosOf.get(p.id) || []));
    const media = h('div', { class: 'pin-media', style: { aspectRatio: `1 / ${ratio}`, ...(tint ? { '--tint': tint } : {}) } });
    if (pics.length) {
      const track = h('div', { class: 'pin-track' }, pics.map((m, j) =>
        h('figure', { onclick: open }, simg(m.thumb_path || m.path, { alt: j ? `${p.name}, photo ${j + 1}` : p.name, now: i < 4 && !j }))));
      media.append(track);
      if (pics.length > 1) {
        const dots = h('div', { class: 'pin-dots', 'aria-hidden': 'true' }, pics.slice(0, 8).map((_, j) => h('i', { class: j ? '' : 'on' })));
        let cur = 0;
        track.addEventListener('scroll', () => {
          const k = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
          if (k === cur) return;
          cur = k;
          [...dots.children].forEach((d, j) => d.classList.toggle('on', j === Math.min(k, 7)));
        }, { passive: true });
        media.append(dots);
      }
    } else {
      media.append(h('button', { class: 'pin-empty', onclick: open }, icon('camera'), h('span', null, w ? 'No photo yet' : 'Add photos')));
    }
    if (w && w.availability === 'pre_order') media.append(h('span', { class: 'pin-badge' }, 'Pre-order'));
    const price = w ? webPrice(w) : (p.status === 'for_sale' && p.price ? +p.price : null);
    const size = w ? sizeOf(w) : (dims(p) || sizeLabel(p));
    const card = h('article', { class: 'pin' + (w ? ' web' : '') },
      media,
      h('button', { class: 'pin-text', onclick: open },
        h('span', { class: 'pin-name' }, p.name),
        h('span', { class: 'pin-meta' },
          price != null ? h('b', null, inr(paise(price))) : null,
          [p.product_type, size].filter(Boolean).join(' · '))),
      w ? null : h('div', { class: 'pin-status' }, statusPill(p)));
    card._ratio = ratio;
    return card;
  }
  const openPieceView = (p) => import('../piece-view.js').then((m) => m.openPiece(p, p._web ? [] : photosOf.get(p.id) || []));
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
  const webTr = (w) => h('tr', { onclick: () => openPieceView({ _web: w }) },
    h('td', { style: { width: '62px' } }, simg(w.images?.[0]?.thumb_path || w.images?.[0]?.path, { cls: 'thumb', alt: w.name })),
    h('td', null, h('b', { style: { fontWeight: 600 } }, w.name), h('div', { class: 'muted', style: { fontSize: '13px' } }, w.colour || '')),
    h('td', null, webTag(w)), h('td', null, w.product_type || '–'), h('td', { class: 'r num' }, w.pieces || 1),
    h('td', null, w.colour ? [swatchFor(w.colour), w.colour] : '–'), h('td', null, '–'), h('td', null, w.clay_type || '–'),
    h('td', null, sizeOf(w) || '–'), h('td', { class: 'muted' }, '–'));
  const webRow = (w) => h('button', { class: 'row', onclick: () => openPieceView({ _web: w }) },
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
  show();
}

// Tappable status, so a piece found in the Gallery can be marked sold or for sale on the spot.
function statusPill(p) {
  const [label, color] = PIECE_STATUS[p.status] || PIECE_STATUS.for_sale;
  const text = p.status === 'for_sale' ? (p.in_stock > 0 ? `For sale, ${p.in_stock} left` : 'For sale, none left') : label;
  return h('button', { class: `tag status-pill ${color}`, 'aria-label': `Status: ${text}. Change`, onclick: (e) => { e.preventDefault(); e.stopPropagation(); import('../forms/piece-status.js').then((m) => m.openStatusSheet(p)); } },
    text, icon('down'));
}

// A website piece's stock: how many are left, a pre-order, or sold out (no "website" label).
function webTag(w) {
  if (w.availability === 'in_stock') return w.stock_qty ? h('span', { class: 'tag web-tag', title: availabilityText(w) }, `${w.stock_qty} left`) : null;
  return h('span', { class: `tag web-tag ${w.availability === 'sold_out' ? 'red' : 'ochre'}`, title: availabilityText(w) },
    w.availability === 'sold_out' ? 'Sold out' : 'Pre-order');
}
