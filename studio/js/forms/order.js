// Create or edit an order: client, products with quantities and sizes, value, references.
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, sheet, field, input, textarea, select, seg, chipChoice, toast, toastError, paise, toRupeeString, todayISO, inr, autocomplete, ORDER_STATUS, confirmSheet, METHODS } from '../ui.js';
import { clientPicker } from './pickers.js';
import { imagePicker } from '../images.js';
import { indexProduct, searchProducts } from '../search.js';
import { icon } from '../icons.js';

const SIZE_PRESETS = ['Small', 'Medium', 'Large'];

export async function openOrderForm(existing = null, preset = {}) {
  let lk;
  try { lk = await store.lookups(); } catch (e) { return toastError(e); }
  const o = existing ? { ...existing } : { placed_on: todayISO(), status: 'placed', client_id: preset.client_id || null, project_id: preset.project_id || null, items: preset.items || [], kind: preset.kind || null };
  if (o.project_id && !o.client_id) o.client_id = lk.projects.find((p) => p.id === o.project_id)?.client_id || null;
  const indexed = lk.products.map(indexProduct);
  const types = lk.product_types.map((t) => t.name);

  return new Promise((resolve) => {
    let saved = null;
    let client = o.client_id ? lk.clients.find((c) => c.id === o.client_id) || { id: o.client_id, name: o.client_name } : null;
    const picker = clientPicker({ clientId: o.client_id, name: client?.name || '', onChange: (v) => { client = v.client; renderProject(); }, autofocus: !existing && !o.client_id });
    const fClient = field('Client', picker.el, { full: true });

    const nameI = input({ value: o.name || '', placeholder: 'e.g. Café Rumi mugs', autocapitalize: 'sentences' });
    const fName = field('Order name', nameI, { full: true, optional: true, hint: 'Leave blank to name it after the products.' });
    let projectId = o.project_id;
    const projBox = h('div', { class: 'full' });
    function renderProject() {
      const list = lk.projects.filter((p) => !client || p.client_id === client.id || p.id === projectId);
      const sel = select([['', 'Not part of a project'], ...list.map((p) => [p.id, p.name])], projectId || '');
      sel.onchange = () => { projectId = sel.value || null; };
      clear(projBox, field('Project', sel, { optional: true }));
    }
    renderProject();
    // sample or commission: asked every time a new order is entered
    let kind = o.kind || null;
    const kindSeg = seg([['sample', 'Sample'], ['commission', 'Commission']], kind || '', (v) => { kind = v; fKind.setError(''); });
    const fKind = field('This order is a', kindSeg, { full: true });

    // paid already? then the money goes into Finance as a payment from this client
    let paidMode = 'no', payMethod = 'upi';
    const paidAmtI = h('input', { inputmode: 'decimal', placeholder: '0' });
    const paidOnI = input({ type: 'date', value: todayISO() });
    const paidDetails = h('div', { class: 'fields' });
    const fPaidAmt = field('Amount paid (₹)', paidAmtI);
    function renderPaid() {
      clear(paidDetails, paidMode === 'no' ? '' : [
        paidMode === 'part' && fPaidAmt,
        field('How they paid', chipChoice(Object.entries(METHODS), payMethod, (v) => { payMethod = v || 'upi'; }, { allowClear: false }), { full: paidMode !== 'part' }),
        field('Paid on', paidOnI),
      ]);
    }
    const paidSeg = seg([['no', 'Not yet'], ['full', 'Paid in full'], ['part', 'Part paid']], paidMode, (v) => { paidMode = v; renderPaid(); });
    renderPaid();
    const placedI = input({ type: 'date', value: o.placed_on || todayISO() });
    const expectedI = input({ type: 'date', value: o.expected_on || '' });
    const deliveredI = input({ type: 'date', value: o.delivered_on || '' });

    // ---------------------------------------------------------------- items
    let items = (o.items || []).map((i) => ({ ...i }));
    if (!items.length) items.push({});
    const itemsBox = h('div', { class: 'items' });
    const sumLine = h('div', { class: 'hint' });
    const totalI = h('input', { inputmode: 'decimal', value: o.total_value ? toRupeeString(paise(o.total_value)).replace(/\.00$/, '') : '', placeholder: '0' });
    const fTotal = field('Order value (₹)', totalI);
    fTotal.append(sumLine);
    let totalTouched = !!o.total_value;
    totalI.addEventListener('input', () => { totalTouched = true; });

    // no quantity means one lot at the given rate
    function itemsSum() { return items.reduce((s, i) => s + (+i.quantity || 1) * (paise(i.unit_price) || 0), 0); }
    function updateSum() {
      const sum = itemsSum();
      const pieces = items.reduce((s, i) => s + (+i.quantity || 0), 0);
      clear(sumLine, pieces ? `${pieces} piece${pieces === 1 ? '' : 's'}` : '', sum ? `${pieces ? '; items' : 'Items'} add up to ${inr(sum)} ` : '',
        sum && paise(totalI.value) !== sum ? h('button', { type: 'button', class: 'btn ghost sm', onclick: () => { totalI.value = toRupeeString(sum).replace(/\.00$/, ''); updateSum(); } }, 'Use this') : null);
      if (sum && !totalTouched) totalI.value = toRupeeString(sum).replace(/\.00$/, '');
    }

    function itemCard(it, idx) {
      const nameIn = input({ value: it.name || '', placeholder: 'Piece, e.g. Mug', autocapitalize: 'sentences', 'aria-label': 'Piece' });
      const linkNote = h('div');
      const showLink = () => clear(linkNote, it.product_id ? h('span', { class: 'linked' }, icon('link'), `From inventory: ${it.product_name || 'product'}`,
        h('button', { type: 'button', class: 'btn ghost sm', style: { height: '26px', padding: '0 8px' }, onclick: () => { it.product_id = null; showLink(); } }, 'Unlink')) : null);
      const ac = autocomplete(nameIn, {
        source: (q) => q.length < 2 ? [] : searchProducts(indexed, q).slice(0, 6).map((p) => ({ label: p.name, sub: [p.product_type, p.colour, p.code].filter(Boolean).join(', '), value: p })),
        onPick: (pick) => {
          if (!pick) return;
          const p = pick.value;
          Object.assign(it, { product_id: p.id, product_name: p.name, name: p.name, product_type: p.product_type || it.product_type, size: it.size || (p.size_class ? p.size_class[0].toUpperCase() + p.size_class.slice(1) : '') });
          nameIn.value = p.name; typeSel.value = it.product_type || ''; sizeI.value = it.size || ''; showLink();
        },
      });
      nameIn.classList.add('input');   // styled like the other fields
      nameIn.addEventListener('input', () => { it.name = nameIn.value; });
      const typeSel = select([['', 'Type'], ...types.map((t) => [t, t])], it.product_type || '');
      typeSel.onchange = () => { it.product_type = typeSel.value; };
      // quantity is optional: blank means not counted
      const qtyIn = h('input', { inputmode: 'numeric', value: it.quantity || '', placeholder: 'Qty', 'aria-label': 'Quantity' });
      const setQty = (n) => { it.quantity = n < 1 ? null : Math.min(9999, n | 0); qtyIn.value = it.quantity || ''; updateSum(); };
      qtyIn.addEventListener('input', () => { const n = parseInt(qtyIn.value, 10); it.quantity = n > 0 ? n : null; updateSum(); });
      const qty = h('div', { class: 'qty' }, h('button', { type: 'button', 'aria-label': 'Fewer', onclick: () => setQty((it.quantity || 0) - 1) }, '−'), qtyIn,
        h('button', { type: 'button', 'aria-label': 'More', onclick: () => setQty((it.quantity || 0) + 1) }, '+'));
      const sizeI = input({ value: it.size || '', placeholder: 'Size', list: 'size-presets' });
      sizeI.addEventListener('input', () => { it.size = sizeI.value; });
      const dimI = input({ value: it.dimensions || '', placeholder: 'e.g. 9 cm × 8 cm, 300 ml' });
      dimI.addEventListener('input', () => { it.dimensions = dimI.value; });
      const priceI = input({ inputmode: 'decimal', value: it.unit_price ? toRupeeString(paise(it.unit_price)).replace(/\.00$/, '') : '', placeholder: 'Optional' });
      priceI.addEventListener('input', () => { it.unit_price = priceI.value; updateSum(); });
      const specsI = textarea({ value: it.specs || '', rows: 2, placeholder: 'Glaze, colour, finish, handle style…' });
      specsI.addEventListener('input', () => { it.specs = specsI.value; });
      const instrI = textarea({ value: it.instructions || '', rows: 2 });
      instrI.addEventListener('input', () => { it.instructions = instrI.value; });
      const notesI = textarea({ value: it.notes || '', rows: 2 });
      notesI.addEventListener('input', () => { it.notes = notesI.value; });
      showLink();
      return h('div', { class: 'item-card' },
        h('div', { class: 'top' }, h('div', { class: 'grow' }, ac), qty),
        linkNote,
        h('div', { class: 'fields' }, field('Size', sizeI, { optional: true }), field('Rate per piece (₹)', priceI, { optional: true })),
        h('details', { class: 'more', open: !!(it.product_type || it.dimensions || it.specs || it.instructions || it.notes) || undefined }, h('summary', null, 'Type, dimensions and instructions', icon('down')),
          h('div', { class: 'fgroup' }, h('div', { class: 'fields' }, field('Type', typeSel), field('Dimensions', dimI, { optional: true })),
            field('Specifications', specsI, { optional: true }), field('Special instructions', instrI, { optional: true }), field('Notes', notesI, { optional: true }))),
        h('div', { style: { display: 'flex', gap: '6px', justifyContent: 'flex-end' } },
          h('button', { type: 'button', class: 'btn ghost sm', onclick: () => { items.splice(idx + 1, 0, { ...it, id: undefined, size: '' }); renderItems(); } }, 'Duplicate for another size'),
          items.length > 1 && h('button', { type: 'button', class: 'btn ghost sm danger', onclick: () => { items.splice(idx, 1); renderItems(); } }, icon('trash'), 'Remove')));
    }
    function renderItems() { clear(itemsBox, items.map(itemCard)); updateSum(); }
    renderItems();

    const instrI = textarea({ value: o.special_instructions || '', rows: 2 });
    const delivI = textarea({ value: o.delivery_notes || '', rows: 2 });
    const notesI = textarea({ value: o.notes || '', rows: 2 });
    const refs = imagePicker({ existing: o.references || [], kind: 'reference', links: o.id ? { order_id: o.id } : null, label: 'Add photos' });

    const form = h('form', { id: 'order-form', class: 'form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('datalist', { id: 'size-presets' }, SIZE_PRESETS.map((s) => h('option', { value: s }))),
      h('div', { class: 'fields' }, fClient, fKind),
      h('div', { class: 'fgroup' }, h('h3', null, 'Pieces'), itemsBox,
        h('button', { type: 'button', class: 'btn', onclick: () => { items.push({}); renderItems(); itemsBox.lastChild?.querySelector('input')?.focus(); } }, icon('plus'), 'Add another piece')),
      h('div', { class: 'field' }, h('span', null, 'Photos', h('em', null, ' optional')), refs.el),
      h('div', { class: 'fields' }, fTotal, field('Expected delivery', expectedI, { optional: true })),
      !existing && h('div', { class: 'fgroup paid-box' }, field('Has the client paid?', paidSeg, { full: true }), paidDetails),
      h('details', { class: 'more', open: !!(existing && (o.special_instructions || o.delivery_notes || o.notes)) || undefined },
        h('summary', null, 'More details', icon('down')),
        h('div', { class: 'fgroup' }, h('div', { class: 'fields' }, fName, projBox, field('Order placed', placedI),
          existing?.status === 'delivered' && field('Delivered on', deliveredI, { optional: true })),
          field('Special instructions', instrI, { optional: true }), field('Delivery notes', delivI, { optional: true }), field('Notes', notesI, { optional: true }))));

    const saveBtn = h('button', { class: 'btn primary', type: 'submit', form: 'order-form' }, existing ? 'Save order' : 'Create order');
    async function submit() {
      const { client: c, name } = picker.get();
      fClient.setError(c ? '' : name ? 'Pick a client from the list, or choose “Add as a new client”.' : 'Choose who the order is for.');
      const nm = nameI.value.trim() || items.filter((i) => i.name).map((i) => (i.quantity ? `${i.quantity} ${i.name}` : i.name)).join(', ');
      fName.setError(nm ? '' : 'Add a product or an order name.');
      if (!nm) fName.closest('details').open = true;
      const total = totalI.value.trim() === '' ? 0 : paise(totalI.value);
      fTotal.setError(Number.isNaN(total) || total < 0 ? 'Enter the value in rupees, like 5400.' : '');
      const cleanItems = items.filter((i) => (i.name || '').trim());
      fKind.setError(kind ? '' : 'Choose Sample or Commission.');
      const paidNow = paidMode === 'full' ? total : paidMode === 'part' ? paise(paidAmtI.value) : 0;
      fPaidAmt.setError(paidMode === 'part' && !(paidNow > 0) ? 'Enter how much they paid.' : '');
      if (paidMode === 'full' && !(total > 0)) { fTotal.setError('Add the order value (or rates) so the payment can be recorded.'); return; }
      if (!c || !nm || !kind || Number.isNaN(total) || total < 0 || (paidMode === 'part' && !(paidNow > 0))) return;
      if (refs.busy()) { toast('Wait for the images to finish uploading.'); return; }
      saveBtn.disabled = true;
      try {
        const rec = { id: o.id, client_id: c.id, project_id: projectId || null, name: nm, kind, placed_on: placedI.value || todayISO(), expected_on: expectedI.value || null,
          total_value: toRupeeString(total), special_instructions: instrI.value, delivery_notes: delivI.value, notes: notesI.value };
        if (existing?.status === 'delivered') rec.delivered_on = deliveredI.value || null;
        const payload = cleanItems.map((i) => ({ id: i.id, product_id: i.product_id || null, name: i.name, product_type: i.product_type || null, quantity: i.quantity || null,
          size: i.size || null, dimensions: i.dimensions || null, unit_price: i.unit_price ? toRupeeString(paise(i.unit_price)) : null, specs: i.specs || null, instructions: i.instructions || null, notes: i.notes || null }));
        saved = await api.rpc('save_order', { o: rec, items: payload });
        if (refs.pending()) await refs.flush({ order_id: saved.id });
        if (!existing && paidNow > 0) {
          await api.save('transactions', { direction: 'in', amount: toRupeeString(paidNow), method: payMethod, occurred_on: paidOnI.value || todayISO(),
            client_id: c.id, person_name: c.name, order_id: saved.id, project_id: projectId || null, description: `Payment for ${nm}` });
        }
        toast(existing ? 'Order saved' : paidNow > 0 ? `Order created; ${inr(paidNow)} added to Finance` : 'Order created');
        await s.close();
        store.changed();
        if (!existing && preset.navigate !== false) location.hash = '#/orders/' + saved.id;
      } catch (e) { toastError(e); saveBtn.disabled = false; }
    }
    const s = sheet({ title: existing ? `Edit ${existing.name || 'order'}` : 'New order', body: form,
      foot: [saveBtn], onClose: () => resolve(saved) });
  });
}
