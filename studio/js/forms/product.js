// Add or edit an inventory piece. Photos saved here are the same records the Gallery shows.
import { fold } from '../motion.js';
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, sheet, field, input, textarea, select, chipChoice, toast, toastError, todayISO, confirmSheet, paise, toRupeeString, PIECE_STATUS } from '../ui.js';
import { stepper } from './piece-status.js';
import { imagePicker } from '../images.js';
import { shrinkageText } from '../ceramics.js';
import { icon } from '../icons.js';

const CLAYS = ['Stoneware', 'Porcelain', 'Earthenware', 'Terracotta', 'Raku', 'Speckled stoneware'];
const COLOURS = ['White', 'Off-white', 'Black', 'Blue', 'Cobalt blue', 'Celadon green', 'Green', 'Brown', 'Rust', 'Grey', 'Yellow', 'Pink', 'Terracotta', 'Speckled'];
const numStr = (v) => (v == null || v === '' ? '' : String(+v));

export async function openProductForm(detail = null) {
  let lk;
  try { lk = await store.lookups(); } catch (e) { return toastError(e); }
  const p = detail?.product ? { ...detail.product } : { pieces: 1, in_stock: 1, status: 'for_sale', made_on: todayISO(), clay_unit: 'kg' };

  return new Promise((resolve) => {
    let saved = null;
    let primary = p.primary_media_id || null;
    const nameI = input({ value: p.name || '', autofocus: !detail, placeholder: 'e.g. Black small planter', autocapitalize: 'sentences' });
    const fName = field('Product name', nameI, { full: true });

    let types = lk.product_types;
    const typeWrap = h('div');
    let typeId = p.product_type_id || null;
    function renderType() {
      const sel = select([['', 'Choose a type'], ...types.map((t) => [t.id, t.name]), ['__new', 'Add a new type…']], typeId || '');
      sel.onchange = async () => {
        if (sel.value !== '__new') { typeId = sel.value ? +sel.value : null; return; }
        const nameIn = input({ placeholder: 'e.g. Soap dish', autofocus: true });
        const add = h('button', { type: 'button', class: 'btn primary sm', onclick: async () => {
          if (!nameIn.value.trim()) return;
          try {
            const t = await api.save('product_types', { name: nameIn.value });
            types = [...types, t]; typeId = t.id; renderType(); store.invalidate();
            toast(`${t.name} added to product types`);
          } catch (e) { toastError(e); }
        } }, 'Add');
        clear(typeWrap, h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, nameIn, add,
          h('button', { type: 'button', class: 'btn ghost sm', onclick: renderType }, 'Cancel')));
        nameIn.focus();
      };
      clear(typeWrap, sel);
    }
    renderType();
    const piecesI = input({ inputmode: 'numeric', value: p.pieces ?? 1 });
    // Status: where the piece stands. For sale pieces also have a stock count and price (the Inventory).
    let status = p.status || 'for_sale';
    let piecesTouched = !!detail;
    piecesI.addEventListener('input', () => { piecesTouched = true; });
    const stock = stepper(p.in_stock ?? 1, { onChange: (v) => { if (!piecesTouched) piecesI.value = Math.max(v, 1); } });
    const priceI = input({ inputmode: 'decimal', value: p.price ? toRupeeString(paise(p.price)).replace(/\.00$/, '') : '', placeholder: 'e.g. 450' });
    const fPrice = field('Price each (₹)', priceI, { optional: true });
    const saleBox = h('div', { class: 'fields' }, h('div', { class: 'field' }, h('span', null, 'In the studio'), stock), fPrice);
    const showSale = () => { const on = status === 'for_sale'; if (saleBox.classList.contains('hidden') === on) fold(saleBox, on); };
    const statusChips = chipChoice(Object.entries(PIECE_STATUS).map(([k, [l]]) => [k, l]), status, (v) => { status = v; showSale(); }, { allowClear: false });
    showSale();
    const madeI = input({ type: 'date', value: p.made_on || '' });
    const size = chipChoice([['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], p.size_class || null);

    const clayI = input({ value: p.clay_type || '', list: 'clay-list', placeholder: 'e.g. Stoneware' });
    const clayAmtI = input({ inputmode: 'decimal', value: numStr(p.clay_amount ?? ''), placeholder: 'e.g. 1.5' });
    const clayUnit = select([['kg', 'kg'], ['g', 'grams']], p.clay_unit || 'kg');
    const beforeI = input({ value: p.size_before || '', placeholder: 'e.g. 14 × 12 cm' });
    const afterI = input({ value: p.size_after || '', placeholder: 'e.g. 12.5 × 10.8 cm' });
    const wI = input({ inputmode: 'decimal', value: numStr(p.width_cm ?? '') });
    const hI = input({ inputmode: 'decimal', value: numStr(p.height_cm ?? '') });
    const lI = input({ inputmode: 'decimal', value: numStr(p.length_cm ?? '') });
    const vI = input({ inputmode: 'decimal', value: numStr(p.volume_ml ?? '') });
    const glazeI = input({ value: p.glaze || '', placeholder: 'e.g. Tenmoku, satin white' });
    const colourI = input({ value: p.colour || '', list: 'colour-list', placeholder: 'e.g. Black' });
    const finishI = input({ value: p.finish || '', placeholder: 'e.g. Matte outside, glossy inside' });
    const notesI = textarea({ value: p.notes || '', rows: 3 });

    const photos = imagePicker({
      existing: detail?.media || [], kind: 'product', links: p.id ? { product_id: p.id } : null, primaryId: primary,
      onPrimary: async (id) => { primary = id; if (p.id) { await api.save('products', { id: p.id, primary_media_id: id }); store.changed(); } },
    });

    // Shrinkage is worked out as soon as both sizes are typed.
    const fAfter = field('Size after firing', afterI, { optional: true });
    const shrinkHint = h('div', { class: 'shrink' });
    fAfter.append(shrinkHint);
    const updateShrink = () => { const t = shrinkageText(beforeI.value, afterI.value); shrinkHint.textContent = t; shrinkHint.classList.toggle('hidden', !t); };
    beforeI.addEventListener('input', updateShrink); afterI.addEventListener('input', updateShrink); updateShrink();
    const numFields = [[wI, 'Width'], [hI, 'Height'], [lI, 'Length'], [vI, 'Volume'], [clayAmtI, 'Clay amount']];
    const numField = (inp, label, unit) => { const f = field(`${label} (${unit})`, inp, { optional: true }); inp._f = f; return f; };
    const hasClay = p.clay_type || p.clay_amount;
    const hasMeasure = p.size_before || p.size_after || p.width_cm || p.height_cm || p.length_cm || p.volume_ml;

    const form = h('form', { id: 'product-form', class: 'form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('datalist', { id: 'clay-list' }, CLAYS.map((c) => h('option', { value: c }))),
      h('datalist', { id: 'colour-list' }, COLOURS.map((c) => h('option', { value: c }))),
      h('div', { class: 'field' }, h('span', null, 'Photos'), photos.el),
      h('div', { class: 'fields' }, fName, field('Type', typeWrap), field('Colour', colourI, { optional: true }), field('Size', size, { full: true })),
      h('div', { class: 'fgroup' }, h('div', { class: 'field' }, h('span', null, 'Status'), statusChips), saleBox),
      h('details', { class: 'more', open: !!(hasClay || hasMeasure || p.glaze || p.finish || p.notes || (p.pieces ?? 1) !== 1) || undefined },
        h('summary', null, 'More details', icon('down')),
        h('div', { class: 'fgroup' }, h('div', { class: 'fields' },
          field('Pieces made', piecesI), field('Date made', madeI),
          field('Glaze', glazeI, { optional: true }), field('Finish', finishI, { optional: true }),
          field('Clay type', clayI, { optional: true }),
          h('div', { class: 'field' }, h('span', null, 'Clay used', h('em', null, ' optional')), h('div', { style: { display: 'flex', gap: '8px' } }, clayAmtI, h('div', { style: { width: '110px', flex: 'none' } }, clayUnit))),
          field('Size before firing', beforeI, { optional: true }), fAfter,
          numField(wI, 'Width', 'cm'), numField(hI, 'Height', 'cm'), numField(lI, 'Length', 'cm'), numField(vI, 'Volume', 'ml'),
          field('Notes', notesI, { optional: true, full: true })))));

    const cpField = clientPricesField(lk, detail?.client_prices);
    form.insertBefore(cpField.el, form.querySelector('details.more'));

    const saveBtn = h('button', { class: 'btn primary', type: 'submit', form: 'product-form' }, detail ? 'Save changes' : 'Add piece');
    async function submit() {
      fName.setError(nameI.value.trim() ? '' : 'Give the piece a name.');
      let bad = false;
      for (const [inp] of numFields) {
        const v = inp.value.trim();
        const ok = v === '' || (/^\d*\.?\d+$/.test(v) && +v >= 0);
        (inp._f || inp.closest('.field'))?.setError?.(ok ? '' : 'Numbers only, like 12.5.');
        if (!ok) bad = true;
      }
      const pieces = piecesI.value.trim() === '' ? 1 : parseInt(piecesI.value, 10);
      if (!(pieces >= 0)) bad = true;
      if (bad) toast('Some measurements aren’t numbers. Use digits only, like 12.5.', { error: true });
      if (!nameI.value.trim() || bad) return;
      if (photos.busy()) { toast('Wait for the photos to finish uploading.'); return; }
      saveBtn.disabled = true;
      try {
        if (!cpField.valid()) { toast('Client prices are numbers only, like 450.', { error: true }); saveBtn.disabled = false; return; }
        const price = priceI.value.trim() ? paise(priceI.value) : null;
        if (price != null && !(price >= 0)) { fPrice.setError('Enter the price in rupees, like 450.'); saveBtn.disabled = false; return; }
        const rec = { id: p.id, name: nameI.value, product_type_id: typeId, pieces, made_on: madeI.value || null,
          status, in_stock: status === 'for_sale' ? stock.get() : status === 'sold' ? 0 : (p.in_stock ?? 0), price: price != null ? toRupeeString(price) : null, size_class: size.get() || null,
          clay_type: clayI.value, clay_amount: clayAmtI.value || null, clay_unit: clayUnit.value, size_before: beforeI.value, size_after: afterI.value,
          width_cm: wI.value || null, height_cm: hI.value || null, length_cm: lI.value || null, volume_ml: vI.value || null,
          glaze: glazeI.value, colour: colourI.value, finish: finishI.value, notes: notesI.value };
        saved = await api.save('products', rec);
        await cpField.save(saved.id);
        if (photos.pending()) {
          const cover = await photos.flush({ product_id: saved.id });
          if (cover && cover !== saved.primary_media_id) saved = await api.save('products', { id: saved.id, primary_media_id: cover });
        }
        toast(detail ? 'Piece saved' : `${saved.name} added`);
        s.clearDraft(); await s.close();
        store.changed();
        if (!detail) location.hash = '#/inventory/' + saved.id;
      } catch (e) { toastError(e); saveBtn.disabled = false; }
    }
    const s = sheet({ draft: detail ? null : 'piece', title: detail ? 'Edit piece' : 'New piece', body: form,
      foot: [saveBtn], onClose: () => resolve(saved) });
    if (detail) addDelete(s, 'Delete piece', (sh) => DELETE.piece(p, sh));
  });
}

// Prices for particular clients, each optional: a client and what they pay for this piece.
// Used by the piece form and by the review sheet for a website piece.
export function clientPricesField(lk, initial = []) {
  const cp = (initial || []).map((x) => ({ client_id: x.client_id, price: numStr(x.price) }));
  const had = cp.length > 0;
  const list = h('div', { class: 'cp-list' });
  const add = h('button', { type: 'button', class: 'link-btn cp-add' }, icon('plus'), 'Add a client price');
  function draw() {
    clear(list, cp.map((row, k) => {
      const sel = select([['', 'Choose a client'], ...(lk.clients || []).map((c) => [c.id, c.name])], row.client_id || '', { 'aria-label': 'Client', onchange: () => { row.client_id = sel.value || null; } });
      const pr = input({ inputmode: 'decimal', value: row.price || '', placeholder: '₹', 'aria-label': 'Price for this client', oninput: () => { row.price = pr.value; } });
      return h('div', { class: 'cp-row' }, sel, pr,
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove this client price', onclick: () => { cp.splice(k, 1); draw(); } }, icon('x')));
    }));
  }
  add.onclick = () => { cp.push({ client_id: null, price: '' }); draw(); list.lastElementChild?.querySelector('select')?.focus(); };
  draw();
  const rows = () => cp.filter((r) => r.client_id && String(r.price).trim() !== '');
  return {
    el: h('div', { class: 'fgroup cp' }, h('div', { class: 'field' }, h('span', null, 'Client prices', h('em', null, ' optional')), list, add)),
    valid: () => rows().every((r) => /^\d*\.?\d+$/.test(String(r.price).trim())),
    async save(pid) {
      const r = rows();
      if (r.length || had) await api.rpc('save_client_prices', { pid, rows: r.map((x) => ({ client_id: x.client_id, price: String(x.price).trim() })) });
    },
  };
}
