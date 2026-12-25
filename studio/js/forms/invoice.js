// Create or edit an invoice. Everything on it is editable: who it's for, the number
// and date, sections, lines (add, remove, change), extra charges and the note.
import { resize } from '../motion.js';
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, clear, sheet, field, input, textarea, seg, toast, toastError, todayISO, autocomplete, fmtPhone, confirmSheet } from '../ui.js';
import { textMatch } from '../search.js';
import { resolveClient, detailsFromLines } from './same-person.js';
import { nextNumber, blankInvoice, newSection, SECTION_TYPES, PRESETS, CHARGE_PRESETS, NOTES, money, linePaise, totalPaise, cleaned } from '../invoice/model.js';

const copy = (o) => JSON.parse(JSON.stringify(o));
// "Bisque firing – full kiln" → "Bisque, full kiln" for the quick-add chips
const shortName = (d) => d.replace(/^Open studio - /, '').replace(/^Glaze usage – /, 'Glaze ').replace(/^(Bisque|Glaze) firing – /, '$1, ').replace(/^Preheat \(per hour\)$/, 'Preheat / hr');

export async function openInvoiceForm(existing = null, { numbers, preset = null } = {}) {
  numbers ||= (await api.rpc('me_data')).numbers;
  const lk = await store.lookups();
  return new Promise((resolve) => {
    let saved = null;
    const inv = existing ? copy(existing) : { ...blankInvoice('services'), issued_on: todayISO(), bill_name: '', bill_lines: '', ...(preset || {}) };
    let autoNumber = !existing;
    if (!existing) inv.number = nextNumber(numbers, inv.issued_on);

    // ---- who and when ----
    const nameI = input({ value: inv.bill_name || '', placeholder: 'Client or company name', autocapitalize: 'words', autocomplete: 'off' });
    const linked = h('div');
    const showLinked = () => clear(linked, inv.client_id
      ? h('span', { class: 'linked' }, icon('link'), 'Linked to their client profile')
      : (nameI.value.trim() ? h('span', { class: 'hint' }, 'New name: they’ll be added to Clients when you save.') : ''));
    const nameWrap = autocomplete(nameI, {
      source: (q) => (lk.clients || []).filter((c) => !c.archived_at && textMatch(q, c.name, c.phone, c.code))
        .map((c) => ({ label: c.name, sub: fmtPhone(c.phone) || c.code, value: c })),
      onPick: (it) => {
        if (!it) { showLinked(); return; }
        const c = it.value;
        inv.client_id = c.id; inv.bill_name = c.name; nameI.value = c.name;
        if (!linesI.value.trim()) linesI.value = inv.bill_lines = [c.address, c.phone && fmtPhone(c.phone)].filter(Boolean).join('\n');
        showLinked();
      },
    });
    nameI.addEventListener('input', () => { inv.bill_name = nameI.value; if (inv.client_id && !(lk.clients || []).some((c) => c.id === inv.client_id && c.name === nameI.value)) inv.client_id = null; showLinked(); });
    const linesI = textarea({ value: inv.bill_lines || '', rows: 3, placeholder: 'Attn, address, GSTIN – one per line' });
    linesI.addEventListener('input', () => { inv.bill_lines = linesI.value; });
    const numI = input({ value: inv.number, autocapitalize: 'characters' });
    numI.addEventListener('input', () => { inv.number = numI.value; autoNumber = false; });
    const dateI = input({ type: 'date', value: inv.issued_on });
    dateI.addEventListener('change', () => {
      inv.issued_on = dateI.value || todayISO();
      if (autoNumber) { inv.number = nextNumber(numbers, inv.issued_on); numI.value = inv.number; }
    });
    const fName = field('Bill to', nameWrap, { full: true }); fName.append(linked);
    const fNum = field('Invoice no.', numI, { hint: 'Filled in for you. Change it if you need to.' });

    // ---- kind ----
    const kindSeg = seg([['services', 'Studio services'], ['products', 'Products']], inv.kind, async (k) => {
      const hasLines = cleaned(inv).sections.length;
      if (hasLines && !(await confirmSheet('Switch invoice type?', 'The lines you’ve added will be cleared.', { confirm: 'Switch', danger: true }))) { kindSeg.set(inv.kind); return; }
      const b = blankInvoice(k);
      inv.kind = k; inv.sections = b.sections;
      if (inv.note === NOTES.products || inv.note === NOTES.productsShipped || !inv.note) inv.note = b.note;
      noteI.value = inv.note || '';
      resize(() => linesBox, drawLines, { fade: false });
    });

    // ---- lines ----
    const linesBox = h('div', { class: 'inv-sections' });
    const totalOut = h('b', { class: 'inv-total' });
    const updateTotal = () => { totalOut.textContent = '₹ ' + money(totalPaise(inv)); };

    function numberInput(val, onInput, label) {
      const i = input({ inputmode: 'decimal', value: val ?? '', 'aria-label': label, placeholder: label === 'Rate' || label === 'Amount' ? '0' : '' });
      i.addEventListener('input', () => onInput(i.value));
      return i;
    }

    function itemRow(sec, it) {
      const amt = h('span', { class: 'li-amt' });
      const showAmt = () => { amt.textContent = money(linePaise(it)); updateTotal(); };
      const desc = input({ value: it.description || '', placeholder: inv.kind === 'products' ? 'Product' : 'Description', 'aria-label': 'Description' });
      desc.addEventListener('input', () => { it.description = desc.value; });
      const qty = numberInput(it.qty, (v) => { it.qty = v; showAmt(); }, 'Qty');
      const rate = numberInput(it.rate, (v) => { it.rate = v; showAmt(); }, 'Rate');
      showAmt();
      const del = h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Remove line', onclick: () => {
        sec.items.splice(sec.items.indexOf(it), 1); resize(() => linesBox, drawLines, { fade: false });
      } }, icon('x'));
      return h('div', { class: 'li' },
        h('div', { class: 'li-desc' }, desc, del),
        h('div', { class: 'li-nums' },
          h('label', null, h('small', null, sec.qty_label || 'Qty'), qty),
          h('span', { class: 'li-x' }, '×'),
          h('label', null, h('small', null, sec.rate_label || 'Rate'), rate),
          h('span', { class: 'li-eq' }, '='), amt));
    }

    function sectionBlock(sec) {
      const products = inv.kind === 'products';
      const title = input({ value: sec.title || '', 'aria-label': 'Section name', class: 'sec-title-in' });
      title.addEventListener('input', () => { sec.title = title.value; });
      const qtyL = input({ value: sec.qty_label || '', 'aria-label': 'Quantity column name' });
      qtyL.addEventListener('input', () => { sec.qty_label = qtyL.value; });
      const rateL = input({ value: sec.rate_label || '', 'aria-label': 'Rate column name' });
      rateL.addEventListener('input', () => { sec.rate_label = rateL.value; });
      const presets = PRESETS[sec.type] || [];
      return h('div', { class: 'inv-sec' },
        products ? '' : h('div', { class: 'inv-sec-head' }, title,
          inv.sections.length > 1 ? h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Remove section', onclick: () => { inv.sections.splice(inv.sections.indexOf(sec), 1); resize(() => linesBox, drawLines, { fade: false }); } }, icon('trash')) : ''),
        products ? '' : h('details', { class: 'cols' }, h('summary', null, 'Column names'),
          h('div', { class: 'grid2' }, field('Quantity column', qtyL), field('Rate column', rateL))),
        sec.items.map((it) => itemRow(sec, it)),
        h('div', { class: 'add-row' },
          h('button', { type: 'button', class: 'btn ghost sm', onclick: () => { sec.items.push({ description: '', qty: 1, rate: '' }); resize(() => linesBox, () => drawLines(true)); } }, icon('plus'), products ? 'Add product' : 'Add line'),
          presets.length ? h('div', { class: 'choice-row presets' }, presets.map(([d, r]) => h('button', { type: 'button', class: 'chip', onclick: () => {
            const blank = sec.items.find((x) => !String(x.description || '').trim() && !x.rate);
            if (blank) Object.assign(blank, { description: d, qty: 1, rate: r }); else sec.items.push({ description: d, qty: 1, rate: r });
            drawLines();
          } }, shortName(d), h('span', { class: 'n' }, money(r * 100))))) : ''));
    }

    function chargesBlock() {
      const rows = inv.charges.map((c) => {
        const lab = input({ value: c.label || '', placeholder: 'e.g. Shipping', 'aria-label': 'Charge' });
        lab.addEventListener('input', () => { c.label = lab.value; });
        const amt = numberInput(c.amount, (v) => { c.amount = v; updateTotal(); }, 'Amount');
        return h('div', { class: 'charge' }, lab, amt, h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Remove charge', onclick: () => { inv.charges.splice(inv.charges.indexOf(c), 1); drawLines(); } }, icon('x')));
      });
      const add = (label = '') => {
        inv.charges.push({ label, amount: '' });
        if (inv.kind === 'products' && /ship/i.test(label) && inv.note === NOTES.products) { inv.note = NOTES.productsShipped; noteI.value = inv.note; }
        drawLines(true);
      };
      return h('div', { class: 'inv-sec' },
        h('div', { class: 'inv-sec-head' }, h('b', null, 'Extra charges'), h('small', { class: 'muted' }, 'shown after the subtotal')),
        rows,
        h('div', { class: 'add-row' }, h('div', { class: 'choice-row presets' },
          CHARGE_PRESETS.map((l) => h('button', { type: 'button', class: 'chip', onclick: () => add(l) }, '+ ' + l)))));
    }

    function drawLines(focusLast = false) {
      clear(linesBox,
        inv.sections.map(sectionBlock),
        inv.kind === 'services' ? h('div', { class: 'choice-row add-sec' }, h('small', { class: 'muted' }, 'Add a section:'),
          Object.entries(SECTION_TYPES).filter(([k]) => k !== 'products').map(([k, t]) => h('button', { type: 'button', class: 'chip', onclick: () => { inv.sections.push(newSection(k)); drawLines(true); } }, t.title))) : '',
        chargesBlock());
      updateTotal();
      if (focusLast) requestAnimationFrame(() => { const all = linesBox.querySelectorAll('.li-desc input, .charge input'); all[all.length - 1]?.focus(); });
    }

    const noteI = textarea({ value: inv.note || '', rows: 2 });
    noteI.addEventListener('input', () => { inv.note = noteI.value; });

    // ---- save ----
    const save = h('button', { class: 'btn primary', type: 'submit', form: 'invoice-form' }, existing ? 'Save changes' : 'Create invoice');
    const form = h('form', { id: 'invoice-form', class: 'form inv-form', onsubmit: async (e) => {
      e.preventDefault();
      const clean = cleaned(inv);
      fName.setError(inv.bill_name?.trim() ? '' : 'Who is this invoice for?');
      const num = String(inv.number || '').trim().toUpperCase();
      const taken = num && numbers.some((n) => n === num) && num !== existing?.number;
      fNum.setError(!num ? 'Enter an invoice number.' : taken ? `${num} is already used.` : '');
      if (!inv.bill_name?.trim() || !num || taken) return;
      if (!clean.sections.length) { toast('Add at least one line with an amount.', { error: true }); return; }
      save.disabled = true;
      try {
        let added = null;
        if (!inv.client_id) {
          const r = await resolveClient(inv.bill_name, detailsFromLines(inv.bill_lines));
          if (!r) { save.disabled = false; return; }
          inv.client_id = r.client?.id || null;
          if (r.client && !r.created) inv.bill_name = r.client.name;   // confirmed same person: use their name
          if (r.created) added = r.client;
        }
        saved = await api.save('invoices', {
          // a new invoice keeping the suggested number asks the database for the next one, so two saves can't collide
          id: inv.id, number: !existing && autoNumber ? 'AUTO' : num, kind: clean.kind, client_id: inv.client_id, bill_name: inv.bill_name.trim(), bill_lines: inv.bill_lines,
          issued_on: inv.issued_on, sections: clean.sections, charges: clean.charges, note: inv.note, project_id: inv.project_id || null,
          ...(existing ? {} : { created_on: todayISO() }),
        });
        toast(`${existing ? 'Saved' : 'Created'} ${saved.number}${added ? `; ${added.name} added to Clients` : ''}`);
        await s.close();
        store.changed();
        if (!existing) location.hash = `#/me/invoices/${saved.id}`;
      } catch (err) {
        if (err?.code === '23505') fNum.setError(`${num} is already used.`); else toastError(err);
        save.disabled = false;
      }
    } },
      h('div', { class: 'seg-row' }, kindSeg),
      h('div', { class: 'fgroup' }, fName, field('More lines', linesI, { optional: true, full: true }),
        h('div', { class: 'grid2' }, fNum, field('Invoice date', dateI))),
      linesBox,
      field('Note on the invoice', noteI, { optional: true, full: true }));
    drawLines();
    showLinked();

    const s = sheet({
      title: existing ? `Edit ${existing.number}` : 'New invoice', body: form, wide: true,
      foot: [h('div', { class: 'inv-foot-total' }, h('small', null, 'Total'), totalOut), save],
      onClose: () => resolve(saved),
    });
    if (existing?.id) addDelete(s, 'Delete invoice', (sh) => DELETE.invoice(existing, sh));
  });
}
