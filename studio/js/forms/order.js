// Create or edit an order. Progressive: it opens with one question, "What's the piece?".
// Everything else appears when it's needed: a piece's quantity, size and rate as "+" links once it has a name;
// Sample or Commission and "Has the client paid?" once the first piece is named; photos, delivery and notes as links.
// When editing, anything that already has a value is shown open.
import { fold, resize } from '../motion.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, sheet, field, input, textarea, select, seg, chipChoice, toast, toastError, paise, toRupeeString, todayISO, inr, autocomplete, METHODS, TOUCH } from '../ui.js';
import { clientPicker } from './pickers.js';
import { imagePicker } from '../images.js';
import { indexProduct, searchProducts } from '../search.js';
import { icon } from '../icons.js';

const SIZE_PRESETS = ['Small', 'Medium', 'Large'];
const money = (v) => (v ? toRupeeString(paise(v)).replace(/\.00$/, '') : '');

// A "+ Something" link that turns into its field when tapped (or is open from the start if it has a value).
function reveal(label, build, { open = false, cls = '' } = {}) {
  const box = h('div', { class: 'rv ' + cls });
  const show = (focus) => {
    const el = build();
    clear(box, el);
    if (focus) { fold(box.firstChild, true, () => {}); setTimeout(() => (el.matches?.('input,textarea,select') ? el : el.querySelector?.('input,textarea,select'))?.focus(), 30); }
  };
  if (open) show(false);
  else clear(box, h('button', { type: 'button', class: 'rv-link', onclick: () => show(true) }, icon('plus'), label));
  return box;
}

export async function openOrderForm(existing = null, preset = {}) {
  let lk;
  try { lk = await store.lookups(); } catch (e) { return toastError(e); }
  const o = existing ? { ...existing } : { placed_on: todayISO(), status: 'placed', client_id: preset.client_id || null, project_id: preset.project_id || null, items: preset.items || [], kind: preset.kind || null };
  if (o.project_id && !o.client_id) o.client_id = lk.projects.find((p) => p.id === o.project_id)?.client_id || null;
  const indexed = lk.products.map(indexProduct);
  const types = lk.product_types.map((t) => t.name);

  return new Promise((resolve) => {
    let saved = null;
    let client = o.client_id ? lk.clients.find((c) => c.id === o.client_id) || { id: o.client_id, name: o.client_name || preset.client_name || 'this client' } : null;
    // from a client's page the client is known: no field, just "for Café Rumi" under the title
    const clientKnown = !!(client && !existing && preset.client_id);
    const picker = clientPicker({ clientId: o.client_id, name: client?.name || '', onChange: (v) => { client = v.client; }, autofocus: false });
    const fClient = field('Client', picker.el, { full: true });

    // ---------------------------------------------------------------- pieces
    let items = (o.items || []).map((i) => ({ ...i }));
    if (!items.length) items.push({});
    const itemsBox = h('div', { class: 'items lean' });
    const sumLine = h('div', { class: 'order-sum' });
    let totalTouched = !!(existing && o.total_value && paise(o.total_value) !== itemsSum());
    const totalI = h('input', { inputmode: 'decimal', value: money(o.total_value), placeholder: '0' });
    totalI.addEventListener('input', () => { totalTouched = true; });
    const fTotal = field('Order value (₹)', totalI, { hint: 'Leave it to add up from the rates, or type the agreed total.' });

    // no quantity means one lot at the given rate
    function itemsSum() { return items.reduce((s, i) => s + (+i.quantity || 1) * (paise(i.unit_price) || 0), 0); }
    function updateSum() {
      const sum = itemsSum();
      const pieces = items.reduce((s, i) => s + (+i.quantity || 0), 0);
      if (sum && !totalTouched) totalI.value = money(toRupeeString(sum));
      const total = totalI.value ? paise(totalI.value) : sum;
      clear(sumLine, (pieces || total) ? [pieces ? `${pieces} piece${pieces === 1 ? '' : 's'}` : '', pieces && total ? ' · ' : '', total ? h('b', null, inr(total)) : ''] : '');
      named();
    }

    function itemCard(it, idx) {
      const nameIn = input({ value: it.name || '', placeholder: idx === 0 ? 'What’s the piece? e.g. Beer glass' : 'Another piece', autocapitalize: 'sentences', 'aria-label': 'Piece', class: 'input piece-in' });
      const linkNote = h('div');
      const showLink = () => clear(linkNote, it.product_id ? h('span', { class: 'linked' }, icon('link'), `From inventory: ${it.product_name || 'product'}`,
        h('button', { type: 'button', class: 'btn ghost sm', style: { height: '26px', padding: '0 8px' }, onclick: () => { it.product_id = null; showLink(); } }, 'Unlink')) : null);
      const ac = autocomplete(nameIn, {
        source: (q) => q.length < 2 ? [] : searchProducts(indexed, q).slice(0, 6).map((p) => ({ label: p.name, sub: [p.product_type, p.colour, p.code].filter(Boolean).join(', '), value: p })),
        onPick: (pick) => {
          if (!pick) return;
          const p = pick.value;
          Object.assign(it, { product_id: p.id, product_name: p.name, name: p.name, product_type: p.product_type || it.product_type, size: it.size || (p.size_class ? p.size_class[0].toUpperCase() + p.size_class.slice(1) : '') });
          nameIn.value = p.name; showLink(); renderItems();
        },
      });
      const extras = h('div', { class: 'piece-extras' });
      nameIn.addEventListener('input', () => {
        const had = !!(it.name || '').trim();
        it.name = nameIn.value;
        if (had !== !!it.name.trim()) { drawExtras(); named(); }
      });

      // quantity, size and rate: each a "+" link until used
      const qtyBuild = () => {
        const qtyIn = h('input', { inputmode: 'numeric', value: it.quantity || '', placeholder: 'Qty', 'aria-label': 'Quantity' });
        const setQty = (n) => { it.quantity = n < 1 ? null : Math.min(9999, n | 0); qtyIn.value = it.quantity || ''; updateSum(); };
        qtyIn.addEventListener('input', () => { const n = parseInt(qtyIn.value, 10); it.quantity = n > 0 ? n : null; updateSum(); });
        return field('Quantity', h('div', { class: 'qty' }, h('button', { type: 'button', 'aria-label': 'Fewer', onclick: () => setQty((it.quantity || 0) - 1) }, '−'), qtyIn,
          h('button', { type: 'button', 'aria-label': 'More', onclick: () => setQty((it.quantity || 0) + 1) }, '+')));
      };
      const sizeBuild = () => {
        const sizeI = input({ value: it.size || '', placeholder: 'e.g. Large, 300 ml', list: 'size-presets' });
        sizeI.addEventListener('input', () => { it.size = sizeI.value; });
        return field('Size', sizeI);
      };
      const mlBuild = () => {
        const mlI = h('input', { inputmode: 'numeric', value: it.capacity_ml || '', placeholder: 'e.g. 300', 'aria-label': 'Capacity in ml' });
        mlI.addEventListener('input', () => { const n = parseInt(mlI.value, 10); it.capacity_ml = n > 0 ? n : null; });
        return field('Capacity', h('div', { class: 'unit-in' }, mlI, h('span', null, 'ml')));
      };
      const rateBuild = () => {
        const priceI = input({ inputmode: 'decimal', value: money(it.unit_price), placeholder: '0' });
        priceI.addEventListener('input', () => { it.unit_price = priceI.value; updateSum(); });
        return field('Rate per piece (₹)', priceI);
      };
      const moreBuild = () => {
        const typeSel = select([['', 'Type'], ...types.map((t) => [t, t])], it.product_type || '');
        typeSel.onchange = () => { it.product_type = typeSel.value; };
        const dimI = input({ value: it.dimensions || '', placeholder: 'e.g. 9 cm × 8 cm' });
        dimI.addEventListener('input', () => { it.dimensions = dimI.value; });
        const specsI = textarea({ value: it.specs || '', rows: 2, placeholder: 'Glaze, colour, finish, handle style…' });
        specsI.addEventListener('input', () => { it.specs = specsI.value; });
        const instrI = textarea({ value: it.instructions || '', rows: 2 });
        instrI.addEventListener('input', () => { it.instructions = instrI.value; });
        return h('div', { class: 'fgroup' }, h('div', { class: 'fields' }, field('Type', typeSel), field('Dimensions', dimI)),
          field('Glaze and finish', specsI, { full: true }), field('Instructions', instrI, { full: true }));
      };
      function drawExtras() {
        if (!(it.name || '').trim() && !it.quantity && !it.size && !it.capacity_ml && !it.unit_price) return clear(extras, '');
        clear(extras, h('div', { class: 'rv-row' },
          reveal('Quantity', qtyBuild, { open: !!it.quantity }),
          reveal('Size', sizeBuild, { open: !!it.size }),
          reveal('ml', mlBuild, { open: !!it.capacity_ml }),
          reveal('Rate', rateBuild, { open: !!it.unit_price })),
          reveal('Type, glaze and instructions', moreBuild, { open: !!(it.product_type || it.dimensions || it.specs || it.instructions) }));
      }
      drawExtras(); showLink();
      return h('div', { class: 'piece' },
        h('div', { class: 'piece-top' }, h('div', { class: 'grow' }, ac),
          items.length > 1 && h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove this piece', onclick: () => { items.splice(idx, 1); renderItems(); } }, icon('x'))),
        linkNote, extras);
    }
    function renderItems() { clear(itemsBox, items.map(itemCard)); updateSum(); }

    // ---------------------------------------------------------------- the order (shown once a piece is named)
    let kind = o.kind || null;
    const fKind = field('This order is a', seg([['sample', 'Sample'], ['commission', 'Commission']], kind || '', (v) => { kind = v; fKind.setError(''); }), { full: true });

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
    const paidSeg = seg([['no', 'Not yet'], ['full', 'Paid in full'], ['part', 'Part paid']], paidMode, (v) => { paidMode = v; resize(() => paidDetails, renderPaid); });
    renderPaid();

    const refs = imagePicker({ existing: o.references || [], kind: 'reference', links: o.id ? { order_id: o.id } : null, label: 'Add photos' });
    const expectedI = input({ type: 'date', value: o.expected_on || '' });
    const placedI = input({ type: 'date', value: o.placed_on || todayISO() });
    const deliveredI = input({ type: 'date', value: o.delivered_on || '' });
    const nameI = input({ value: existing ? o.name || '' : '', placeholder: 'Named after the pieces if left blank', autocapitalize: 'sentences' });
    const fName = field('Order name', nameI, { full: true });
    const instrI = textarea({ value: o.special_instructions || '', rows: 2 });
    const delivI = textarea({ value: o.delivery_notes || '', rows: 2 });
    const notesI = textarea({ value: o.notes || '', rows: 2 });
    let projectId = o.project_id;
    const projSel = () => {
      const list = lk.projects.filter((p) => !client || p.client_id === client.id || p.id === projectId);
      const sel = select([['', 'Not part of a project'], ...list.map((p) => [p.id, p.name])], projectId || '');
      sel.onchange = () => { projectId = sel.value || null; };
      return field('Project', sel, { full: true });
    };

    const orderPart = h('div', { class: 'order-part' },
      sumLine,
      fKind,
      !existing && h('div', { class: 'fgroup paid-box' }, field('Has the client paid?', paidSeg, { full: true }), paidDetails),
      h('div', { class: 'rv-list' },
        reveal('Photos', () => h('div', { class: 'field' }, h('span', null, 'Photos'), refs.el), { open: !!o.references?.length }),
        reveal('Delivery date', () => field('Expected delivery', expectedI), { open: !!o.expected_on }),
        reveal('Order value', () => fTotal, { open: totalTouched }),
        reveal('Notes and instructions', () => h('div', { class: 'fgroup' }, field('Special instructions', instrI, { full: true }), field('Delivery notes', delivI, { full: true }), field('Notes', notesI, { full: true })),
          { open: !!(o.special_instructions || o.delivery_notes || o.notes) }),
        reveal('Name, project and dates', () => h('div', { class: 'fgroup' }, fName, projSel(), h('div', { class: 'fields' }, field('Order placed', placedI),
          existing?.status === 'delivered' && field('Delivered on', deliveredI))), { open: !!(existing && (o.project_id || o.delivered_on)) })));
    const addPiece = h('button', { type: 'button', class: 'rv-link add-piece', onclick: () => { items.push({}); renderItems(); itemsBox.lastElementChild?.querySelector('input')?.focus(); } }, icon('plus'), 'Add another piece');
    function named() {
      const any = items.some((i) => (i.name || '').trim()) || !!existing;
      for (const x of [orderPart, addPiece]) if (x.classList.contains('hidden') === any) fold(x, any);
    }
    renderItems();

    const form = h('form', { id: 'order-form', class: 'form lean-form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('datalist', { id: 'size-presets' }, SIZE_PRESETS.map((s) => h('option', { value: s }))),
      !clientKnown && h('div', { class: 'fields' }, fClient),
      itemsBox, addPiece, orderPart);

    const saveBtn = h('button', { class: 'btn primary', type: 'submit', form: 'order-form' }, existing ? 'Save order' : 'Create order');
    async function submit() {
      const { client: c, name } = clientKnown ? { client } : picker.get();
      if (!clientKnown) fClient.setError(c ? '' : name ? 'Pick a client from the list, or choose “Add as a new client”.' : 'Choose who the order is for.');
      const cleanItems = items.filter((i) => (i.name || '').trim());
      const nm = nameI.value.trim() || cleanItems.map((i) => (i.quantity ? `${i.quantity} ${i.name}` : i.name)).join(', ');
      if (!nm) { itemsBox.querySelector('input')?.focus(); toast('Add the piece first.'); return; }
      const total = totalI.value.trim() === '' ? itemsSum() : paise(totalI.value);
      fTotal.setError(Number.isNaN(total) || total < 0 ? 'Enter the value in rupees, like 5400.' : '');
      fKind.setError(kind ? '' : 'Choose Sample or Commission.');
      const paidNow = paidMode === 'full' ? total : paidMode === 'part' ? paise(paidAmtI.value) : 0;
      fPaidAmt.setError(paidMode === 'part' && !(paidNow > 0) ? 'Enter how much they paid.' : '');
      if (paidMode === 'full' && !(total > 0)) { toast('Add a rate or the order value so the payment can be recorded.', { error: true }); return; }
      if (!c || !kind || Number.isNaN(total) || total < 0 || (paidMode === 'part' && !(paidNow > 0))) return;
      if (refs.busy()) { toast('Wait for the photos to finish uploading.'); return; }
      saveBtn.disabled = true;
      try {
        const rec = { id: o.id, client_id: c.id, project_id: projectId || null, name: nm, kind, placed_on: placedI.value || todayISO(), expected_on: expectedI.value || null,
          total_value: toRupeeString(total), special_instructions: instrI.value, delivery_notes: delivI.value, notes: notesI.value };
        if (existing?.status === 'delivered') rec.delivered_on = deliveredI.value || null;
        const payload = cleanItems.map((i) => ({ id: i.id, product_id: i.product_id || null, name: i.name, product_type: i.product_type || null, quantity: i.quantity || null,
          size: i.size || null, capacity_ml: i.capacity_ml || null, dimensions: i.dimensions || null, unit_price: i.unit_price ? toRupeeString(paise(i.unit_price)) : null, specs: i.specs || null, instructions: i.instructions || null, notes: i.notes || null }));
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
    const s = sheet({ title: existing ? `Edit ${existing.name || 'order'}` : 'New order', body: form, foot: [saveBtn], onClose: () => resolve(saved) });
    if (clientKnown) s.el.querySelector('.sheet-title, h2')?.append(h('span', { class: 'ref sheet-for' }, `for ${client.name}`));
    if (!TOUCH) setTimeout(() => (clientKnown || existing ? itemsBox.querySelector('input') : picker.el.querySelector('input'))?.focus(), 60);
  });
}
