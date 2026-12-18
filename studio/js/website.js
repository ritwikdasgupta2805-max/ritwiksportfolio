// Pieces from Parul's website (parulsao.com). A daily job reads the shop and keeps them in `website_pieces`
// with their photos. Nothing joins the inventory on its own: every website piece is shown in the Gallery,
// and the unsold ones are offered in Inventory as suggestions she can check and add with one tap.
import { api } from './api.js';
import { store } from './store.js';
import { h, clear, sheet, field, input, select, simg, toast, toastError, paise, inr, toRupeeString } from './ui.js';
import { icon } from './icons.js';
import { stepper } from './forms/piece-status.js';
import { lightbox } from './images.js';

export const SITE_NAME = 'parulsao.com';

// Every website piece the app knows about (empty if the database hasn't been updated for this yet).
export const loadWebsite = () => api.rpc('website_list').catch(() => []);

// Still on sale on the website and not in the studio's inventory yet.
export const suggestions = (list) => list.filter((w) => !w.in_studio && !w.dismissed_at && w.availability === 'in_stock');

const num = (v) => (v == null || v === '' ? null : +v);
export const webPrice = (w) => num(w.sale_price) ?? num(w.price);
export function availabilityText(w) {
  if (w.availability === 'sold_out') return 'Sold out on the website';
  if (w.availability === 'pre_order') return 'Pre-order on the website';
  return w.stock_qty ? `${w.stock_qty} left on the website` : 'On sale on the website';
}
const dimsOf = (w) => [w.width_cm && `W ${+w.width_cm}`, w.height_cm && `H ${+w.height_cm}`, w.length_cm && `L ${+w.length_cm}`].filter(Boolean).join(' × ');
export const sizeOf = (w) => (dimsOf(w) ? `${dimsOf(w)} cm` : '');
const priceLine = (w) => {
  const now = webPrice(w);
  if (now == null) return null;
  const was = num(w.sale_price) != null && num(w.price) > num(w.sale_price) ? num(w.price) : null;
  return h('span', { class: 'wp-price' }, inr(paise(now)), was ? h('s', null, inr(paise(was))) : null);
};

// ------------------------------------------------------------------ the suggestion card ("AI" nudge)
export function nudge(count, { onReview, onLater, compact = false } = {}) {
  return h('div', { class: 'web-nudge' + (compact ? ' compact' : '') },
    h('span', { class: 'wn-ic' }, icon('sparkle')),
    h('div', { class: 'grow' },
      h('div', { class: 'wn-kicker' }, 'Suggestion'),
      h('b', null, count === 1 ? '1 piece from your website isn’t in Inventory yet' : `${count} pieces from your website aren’t in Inventory yet`),
      !compact && h('p', null, `Found on ${SITE_NAME} with their photos, sizes and prices. Add the ones in the studio with a tap.`)),
    h('div', { class: 'wn-acts' },
      h('button', { class: 'btn primary sm', onclick: onReview }, 'Review'),
      onLater && h('button', { class: 'btn ghost sm', onclick: onLater }, 'Later')));
}

// Today shows the card once for each new batch; "Later" hides it until more pieces turn up.
const SEEN_KEY = 'studio.website.seen.v1';
export function nudgeForToday(list) {
  const s = suggestions(list);
  let seen = 0;
  try { seen = +(localStorage.getItem(SEEN_KEY) || 0); } catch {}
  if (!s.length || s.length <= seen) return null;
  const card = nudge(s.length, {
    compact: true,
    onReview: () => { location.hash = '#/pieces?tab=inventory&website=1'; },
    onLater: () => { try { localStorage.setItem(SEEN_KEY, String(s.length)); } catch {} card.remove(); },
  });
  return card;
}

// ------------------------------------------------------------------ turning a website piece into an inventory piece
function typeIdFor(name, types) {
  if (!name) return null;
  const key = (s) => String(s).toLowerCase().trim().replace(/e?s$/, '');
  return types.find((t) => !t.archived && key(t.name) === key(name))?.id ?? null;
}
// Only the piece's own fields: nothing else from the product page is copied.
export function recordFor(w, types = []) {
  const sold = w.availability === 'sold_out';         // sold out: kept as a sold piece, none in the studio
  const qty = sold ? 0 : w.stock_qty > 0 ? w.stock_qty : 1;
  return {
    name: w.name, product_type_id: typeIdFor(w.product_type, types), status: sold ? 'sold' : 'for_sale', in_stock: qty, pieces: Math.max(qty, 1),
    price: num(w.price) != null ? toRupeeString(paise(w.price)) : null, made_on: null,
    width_cm: num(w.width_cm), height_cm: num(w.height_cm), length_cm: num(w.length_cm), volume_ml: num(w.volume_ml),
    colour: w.colour || null, clay_type: w.clay_type || null,
  };
}

async function ensureType(name, types) {
  const id = typeIdFor(name, types);
  if (id || !name) return id;
  try { const t = await api.save('product_types', { name }); store.invalidate(); return t.id; } catch { return null; }
}

// Adds one website piece to the inventory (photos are shared with the website copy, not uploaded again).
export async function addToInventory(w, overrides = {}) {
  const lk = await store.lookups().catch(() => ({ product_types: [] }));
  const rec = { ...recordFor(w, lk.product_types || []), ...overrides };
  if (!rec.product_type_id && w.product_type && !('product_type_id' in overrides)) rec.product_type_id = await ensureType(w.product_type, lk.product_types || []);
  const p = await api.rpc('website_add', { wid: w.id, rec });
  w.in_studio = p.id;
  return p;
}
const undoAdd = (w, p) => async () => {
  try { await api.remove('products', p.id); w.in_studio = null; toast(`${p.name} taken out of Inventory`); store.changed(); }
  catch (e) { toastError(e); }
};

// ------------------------------------------------------------------ review list: tap, tap, tap
export function openSuggestions(list, { onChange } = {}) {
  const items = suggestions(list);
  let changed = false;
  const box = h('div', { class: 'wp-list' });
  const intro = h('p', { class: 'wp-intro' });
  const left = () => [...box.querySelectorAll('.wp-card:not(.done)')].length;
  const setIntro = () => clear(intro, left()
    ? `These are on sale on ${SITE_NAME} but not in your inventory. Tap Add for each piece that’s in the studio. Check opens the details first.`
    : 'All done. Every website piece is in your inventory or set aside.');
  function card(w) {
    const pic = w.images?.[0];
    const status = h('div', { class: 'wp-meta' }, [sizeOf(w), w.stock_qty ? `${w.stock_qty} left` : null].filter(Boolean).join(' · '));
    const addBtn = h('button', { class: 'btn primary sm wp-add' }, icon('plus'), 'Add');
    const reviewBtn = h('button', { class: 'btn ghost sm' }, 'Check');
    const skipBtn = h('button', { class: 'icon-btn wp-skip', 'aria-label': `Not for the inventory: ${w.name}`, title: 'Not for the inventory' }, icon('x'));
    const acts = h('div', { class: 'wp-acts' }, addBtn, reviewBtn, skipBtn);
    const el = h('div', { class: 'wp-card' },
      h('button', { class: 'wp-pic', 'aria-label': `Photos of ${w.name}`, onclick: () => showPhotos(w) },
        pic ? simg(pic.thumb_path || pic.path, { alt: w.name }) : icon('gallery')),
      h('div', { class: 'wp-body' },
        h('div', { class: 'wp-name' }, w.name),
        h('div', { class: 'wp-sub' }, [w.product_type, w.colour].filter(Boolean).join(', ')),
        h('div', { class: 'wp-line' }, priceLine(w), status),
        acts));
    const done = (text, undo) => {
      el.classList.add('done'); changed = true;
      clear(acts, h('span', { class: 'wp-done' }, icon('check'), text), undo && h('button', { class: 'btn ghost sm', onclick: async () => { await undo(); el.classList.remove('done'); clear(acts, addBtn, reviewBtn, skipBtn); addBtn.disabled = false; clear(addBtn, icon('plus'), 'Add'); setIntro(); } }, 'Undo'));
      setIntro();
    };
    addBtn.onclick = async () => {
      addBtn.disabled = true; clear(addBtn, 'Adding…');
      try {
        const p = await addToInventory(w);
        done('Added to Inventory', async () => { await api.remove('products', p.id); w.in_studio = null; });
      } catch (e) { toastError(e); addBtn.disabled = false; clear(addBtn, icon('plus'), 'Add'); }
    };
    reviewBtn.onclick = () => openReview(w, { onAdded: () => done('Added to Inventory') });
    skipBtn.onclick = async () => {
      try {
        await api.rpc('website_dismiss', { wid: w.id, dismissed: true }); w.dismissed_at = new Date().toISOString();
        done('Not for the inventory', async () => { await api.rpc('website_dismiss', { wid: w.id, dismissed: false }); w.dismissed_at = null; });
      } catch (e) { toastError(e); }
    };
    return el;
  }
  clear(box, items.map(card));
  setIntro();
  const s = sheet({
    title: 'From your website', wide: true,
    body: h('div', { class: 'wp-sheet' }, h('div', { class: 'wp-source' }, icon('sparkle'), `Suggested from ${SITE_NAME}`), intro, box),
    foot: [h('button', { class: 'btn primary', onclick: () => s.close() }, 'Done')],
    onClose: () => { if (changed) { onChange?.(); store.changed(); } },
  });
  return s;
}

// The details before adding: everything the website says, with the few things worth changing.
export async function openReview(w, { onAdded } = {}) {
  let lk;
  try { lk = await store.lookups(); } catch (e) { return toastError(e); }
  const types = lk.product_types || [];
  const rec = recordFor(w, types);
  const canAdd = !w.in_studio;
  const soldOut = w.availability === 'sold_out';
  const nameI = input({ value: rec.name });
  const typeSel = select([['', w.product_type && !rec.product_type_id ? `${w.product_type} (new type)` : 'Choose a type'], ...types.filter((t) => !t.archived).map((t) => [t.id, t.name])], rec.product_type_id || '');
  const priceI = input({ inputmode: 'decimal', value: rec.price ? String(rec.price).replace(/\.00$/, '') : '', placeholder: 'e.g. 450' });
  const qty = stepper(rec.in_stock);
  const colourI = input({ value: rec.colour || '' });
  const clayI = input({ value: rec.clay_type || '' });
  const numStr = (v) => (v == null ? '' : String(+v));
  const wI = input({ inputmode: 'decimal', value: numStr(rec.width_cm) });
  const hI = input({ inputmode: 'decimal', value: numStr(rec.height_cm) });
  const lI = input({ inputmode: 'decimal', value: numStr(rec.length_cm) });
  const pics = (w.images || []).map((m, i) => h('button', { class: 'wp-thumb', onclick: () => showPhotos(w, i) }, simg(m.thumb_path || m.path, { alt: `${w.name}, photo ${i + 1}` })));
  const addLabel = soldOut ? 'Save' : 'Add to Inventory';
  const addBtn = h('button', { class: 'btn primary', type: 'button' }, addLabel);
  const body = h('div', { class: 'wp-review' },
    pics.length ? h('div', { class: 'wp-thumbs' }, pics) : null,
    h('div', { class: 'wp-stock' }, availabilityText(w)),
    h('div', { class: 'form' }, h('div', { class: 'fields' },
      field('Name', nameI, { full: true }), field('Type', typeSel),
      field('Price each (₹)', priceI, { optional: true, hint: num(w.sale_price) != null ? `On sale for ${inr(paise(w.sale_price))} on the website.` : null }),
      soldOut ? null : h('div', { class: 'field' }, h('span', null, 'In the studio'), qty), field('Colour', colourI, { optional: true }), field('Clay type', clayI, { optional: true }),
      field('Width (cm)', wI, { optional: true }), field('Height (cm)', hI, { optional: true }), field('Length (cm)', lI, { optional: true }))));
  const { clientPricesField } = await import('./forms/product.js');
  const cpField = clientPricesField(lk);
  if (canAdd) body.querySelector('.form').append(cpField.el);
  if (!canAdd) body.querySelectorAll('input, select, button:not(.wp-thumb)').forEach((el) => { el.disabled = true; });
  addBtn.onclick = async () => {
    if (!nameI.value.trim()) return toast('Give the piece a name.', { error: true });
    const price = priceI.value.trim() ? paise(priceI.value) : null;
    if (price != null && !(price >= 0)) return toast('Enter the price in rupees, like 450.', { error: true });
    if (!cpField.valid()) return toast('Client prices are numbers only, like 450.', { error: true });
    addBtn.disabled = true; addBtn.textContent = 'Adding…';
    try {
      const n = (i) => (i.value.trim() && /^\d*\.?\d+$/.test(i.value.trim()) ? i.value.trim() : null);
      const over = { name: nameI.value, price: price != null ? toRupeeString(price) : null, in_stock: soldOut ? 0 : qty.get(), pieces: soldOut ? rec.pieces : Math.max(qty.get(), 1),
        colour: colourI.value, clay_type: clayI.value, width_cm: n(wI), height_cm: n(hI), length_cm: n(lI) };
      if (typeSel.value) over.product_type_id = +typeSel.value;
      const p = await addToInventory(w, over);
      await cpField.save(p.id);
      toast(soldOut ? `${p.name} saved` : `${p.name} added to Inventory`, { undo: undoAdd(w, p) });
      await s.close();
      onAdded ? onAdded(p) : store.changed();
    } catch (e) { toastError(e); addBtn.disabled = false; addBtn.textContent = addLabel; }
  };
  const s = sheet({
    title: w.name, body,
    foot: canAdd ? [addBtn] : [h('a', { class: 'btn primary', href: w.url, target: '_blank', rel: 'noopener' }, `Open on ${SITE_NAME}`)],
  });
  return s;
}

export function showPhotos(w, start = 0) {
  const pics = w.images || [];
  if (!pics.length) { openReview(w); return; }
  lightbox(pics.map((m) => ({ ...m })), start);   // just the photos: the details live in the piece view
}
