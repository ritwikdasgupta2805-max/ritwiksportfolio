// Quick actions on a piece without opening the full form: change its status, or sell from stock.
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, sheet, field, input, chipChoice, toast, toastError, paise, toRupeeString, inr, todayISO, METHODS, PIECE_STATUS } from '../ui.js';
import { clientPicker } from './pickers.js';

export function stepper(value, { min = 0, max = 9999, onChange } = {}) {
  let v = value;
  const inp = h('input', { inputmode: 'numeric', value: v, 'aria-label': 'Quantity' });
  const set = (n) => { v = Math.max(min, Math.min(max, n | 0)); inp.value = v; onChange?.(v); };
  inp.addEventListener('input', () => { v = Math.max(min, Math.min(max, parseInt(inp.value, 10) || 0)); onChange?.(v); });
  const el = h('div', { class: 'qty' }, h('button', { type: 'button', 'aria-label': 'Fewer', onclick: () => set(v - 1) }, '−'), inp,
    h('button', { type: 'button', 'aria-label': 'More', onclick: () => set(v + 1) }, '+'));
  el.get = () => v; el.set = set;
  return el;
}

export function openStatusSheet(p) {
  let status = p.status || 'for_sale';
  const stock = stepper(p.in_stock ?? 0);
  const priceI = input({ inputmode: 'decimal', value: p.price ? toRupeeString(paise(p.price)).replace(/\.00$/, '') : '', placeholder: 'e.g. 450' });
  const saleBox = h('div', { class: 'fields' }, h('div', { class: 'field' }, h('span', null, 'In the studio'), stock), field('Price each (₹)', priceI, { optional: true }));
  const show = () => saleBox.classList.toggle('hidden', status !== 'for_sale');
  const chips = chipChoice(Object.entries(PIECE_STATUS).map(([k, [l]]) => [k, l]), status, (v) => {
    status = v;
    if (v === 'for_sale' && stock.get() === 0) stock.set(Math.max(1, p.pieces || 1));
    show();
  }, { allowClear: false });
  show();
  const save = h('button', { class: 'btn primary', onclick: async () => {
    const price = priceI.value.trim() ? paise(priceI.value) : null;
    if (price != null && !(price >= 0)) { toast('Enter the price in rupees, like 450.', { error: true }); return; }
    save.disabled = true;
    try {
      await api.save('products', { id: p.id, status, in_stock: status === 'for_sale' ? stock.get() : status === 'sold' ? 0 : p.in_stock ?? 0, price: price != null ? toRupeeString(price) : null });
      toast(`${p.name}: ${PIECE_STATUS[status][0].toLowerCase()}`);
      await s.close(); store.changed();
    } catch (e) { toastError(e); save.disabled = false; }
  } }, 'Save');
  const s = sheet({ title: p.name, body: h('div', { class: 'form' }, h('div', { class: 'field' }, h('span', null, 'Status'), chips), saleBox), foot: [save] });
}

export async function openSellSheet(p) {
  try { await store.lookups(); } catch (e) { return toastError(e); }
  const qty = stepper(1, { min: 1, max: Math.max(1, p.in_stock), onChange: () => total() });
  const priceI = input({ inputmode: 'decimal', value: p.price ? toRupeeString(paise(p.price)).replace(/\.00$/, '') : '', placeholder: 'Price each' });
  priceI.addEventListener('input', () => total());
  const method = chipChoice(Object.entries(METHODS), 'upi', null, { allowClear: false });
  const picker = clientPicker({ allowFreeText: true });
  const totalLine = h('div', { class: 'sell-total' });
  const save = h('button', { class: 'btn primary' }, 'Record sale');
  function total() {
    const each = paise(priceI.value);
    const t = each > 0 ? each * qty.get() : 0;
    clear(totalLine, t ? [h('span', null, 'Total'), h('b', null, inr(t))] : h('span', { class: 'muted' }, 'Enter the price to see the total'));
    save.textContent = t ? `Record sale of ${inr(t)}` : 'Record sale';
  }
  total();
  save.onclick = async () => {
    const each = paise(priceI.value);
    if (!(each > 0)) { toast('Enter the price each.', { error: true }); priceI.focus(); return; }
    save.disabled = true;
    const who = picker.get();
    try {
      await api.rpc('sell_piece', { pid: p.id, qty: qty.get(), unit_price: toRupeeString(each), method: method.get(), client: who.client?.id || null, person: who.name || null, sold_on: todayISO() });
      const left = p.in_stock - qty.get();
      toast(left > 0 ? `Sold ${qty.get()}; ${left} left in the studio` : `Sold ${qty.get()}; that was the last one`);
      await s.close(); store.changed();
    } catch (e) { toastError(e); save.disabled = false; }
  };
  const s = sheet({ title: `Sell ${p.name}`, body: h('div', { class: 'form' },
    h('p', { class: 'muted', style: { margin: '-6px 0 0' } }, `${p.in_stock} in the studio`),
    h('div', { class: 'fields' }, h('div', { class: 'field' }, h('span', null, 'How many'), qty), field('Price each (₹)', priceI)),
    field('Buyer', picker.el, { optional: true, hint: 'Pick a client to add it to their history, or just type a name.' }),
    h('div', { class: 'field' }, h('span', null, 'Paid by'), method),
    totalLine), foot: [save] });
}
