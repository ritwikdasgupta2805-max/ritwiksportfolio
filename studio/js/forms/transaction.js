// Quick transaction entry: amount first, everything else one tap away.
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store, categoriesFor } from '../store.js';
import { h, clear, sheet, field, input, textarea, select, seg, chipChoice, toast, toastError, paise, toRupeeString, todayISO, METHODS, confirmSheet, inr } from '../ui.js';
import { clientPicker } from './pickers.js';
import { resolveClient } from './same-person.js';
import { imagePicker } from '../images.js';
import { icon } from '../icons.js';

export async function openTransactionForm(existing = null, preset = {}) {
  let lk;
  try { lk = await store.lookups(); } catch (e) { return toastError(e); }
  const t = existing ? { ...existing } : {
    direction: preset.direction || 'in', occurred_on: todayISO(), method: 'upi',
    client_id: preset.client_id || null, project_id: preset.project_id || null, order_id: preset.order_id || null,
    amount: preset.amount || '', category_id: preset.category_id || null, description: preset.description || '',
  };
  if (t.order_id && !t.client_id) {
    const o = lk.orders.find((x) => x.id === t.order_id);
    if (o) { t.client_id = o.client_id; t.project_id ||= o.project_id; }
  }
  if (t.project_id && !t.client_id) t.client_id = lk.projects.find((p) => p.id === t.project_id)?.client_id || null;
  const clientName = t.client_name || lk.clients.find((c) => c.id === t.client_id)?.name || t.person_name || '';

  return new Promise((resolve) => {
    let saved = null;
    let dir = t.direction;
    let setFromLabel;
    const dirSeg = seg([['in', 'Money received'], ['out', 'Money sent']], dir, (v) => { dir = v; renderCats(); renderLinks(); setFromLabel?.(); }, { cls: 'big in-out' });

    const amountI = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: t.amount ? toRupeeString(paise(t.amount)).replace(/\.00$/, '') : '', autofocus: !existing, 'aria-label': 'Amount in rupees' });
    const fAmount = field('Amount', h('div', { class: 'amount-input' }, h('b', null, '₹'), amountI), { full: true });

    const dateI = input({ type: 'date', value: t.occurred_on, max: todayISO(60) });
    const isQuick = (v) => v === todayISO() || v === todayISO(-1);
    const dateWrap = h('div', { class: isQuick(t.occurred_on) ? 'hidden' : '', style: { flex: '1 1 160px' } }, dateI);
    const dateChips = chipChoice([[todayISO(), 'Today'], [todayISO(-1), 'Yesterday'], ['other', 'Other date']], isQuick(t.occurred_on) ? t.occurred_on : 'other', (v) => {
      if (v === 'other') { dateWrap.classList.remove('hidden'); dateI.focus(); dateI.showPicker?.(); }
      else { dateI.value = v; dateWrap.classList.add('hidden'); }
    }, { allowClear: false });
    const method = chipChoice(Object.entries(METHODS), t.method, null, { allowClear: false });

    let person = { client: t.client_id ? { id: t.client_id, name: clientName } : null, name: clientName };
    const picker = clientPicker({ clientId: t.client_id, name: clientName, allowFreeText: true, onChange: (v) => { person = v; renderLinks(); } });

    const catBox = h('div');
    let cat = t.category_id;
    function renderCats() {
      const cats = categoriesFor(lk, dir);
      if (!cats.some((c) => c.id === cat)) cat = null;
      const label = dir === 'in' ? 'Service or source' : 'Spent on';
      const cc = chipChoice(cats.map((c) => [c.id, c.name]), cat, (v) => { cat = v; });
      clear(catBox, h('div', { class: 'field' }, h('span', null, label, h('em', null, ' optional')), cc));
    }

    // Project / order links, filtered to the selected client.
    const linkBox = h('div', { class: 'fields' });
    let projectId = t.project_id, orderId = t.order_id;
    function renderLinks() {
      const cid = person.client?.id;
      const projects = lk.projects.filter((p) => !cid || p.client_id === cid || p.id === projectId);
      const orders = lk.orders.filter((o) => (!cid || o.client_id === cid || o.id === orderId) && (o.status !== 'cancelled' || o.id === orderId));
      const pSel = select([['', 'No project'], ...projects.map((p) => [p.id, p.name])], projectId || '');
      const oSel = select([['', 'No order'], ...orders.map((o) => [o.id, `${o.name}${dir === 'in' && o.outstanding > 0 ? ` – ${inr(paise(o.outstanding))} due` : ''}`])], orderId || '');
      pSel.onchange = () => { projectId = pSel.value || null; };
      oSel.onchange = () => {
        orderId = oSel.value || null;
        const o = lk.orders.find((x) => x.id === orderId);
        if (o) {
          if (o.project_id) { projectId = o.project_id; }
          if (!person.client || person.client.id !== o.client_id) {
            const c = lk.clients.find((x) => x.id === o.client_id);
            if (c) { person = { client: c, name: c.name }; picker.input.value = c.name; picker.input.dispatchEvent(new Event('input')); person = { client: c, name: c.name }; }
          }
          if (dir === 'in' && !amountI.value && o.outstanding > 0) amountI.value = toRupeeString(paise(o.outstanding)).replace(/\.00$/, '');
        }
        renderLinks();
      };
      clear(linkBox, field('Project', pSel, { optional: true }));
    }

    const descI = input({ value: t.description || '', placeholder: dir === 'in' ? 'e.g. Glaze firing – ¾ kiln' : 'e.g. 25 kg stoneware clay' });
    const notesI = textarea({ value: t.notes || '', rows: 2 });
    const proof = imagePicker({ existing: t.attachments || [], kind: 'proof', links: t.id ? { transaction_id: t.id } : null, allowPdf: true });

    renderCats(); renderLinks();
    // Linked from an order or project: say so in one line instead of showing the pickers.
    const linkedOrder = lk.orders.find((o) => o.id === t.order_id);
    const linkedProject = lk.projects.find((p) => p.id === t.project_id);
    const linkLine = (linkedOrder || linkedProject) && h('div', { class: 'linked', style: { marginTop: '-6px' } }, icon('link'),
      linkedOrder ? `For order ${linkedOrder.code}, ${linkedOrder.name}` : `For project ${linkedProject.name}`);
    const fFrom = field(dir === 'in' ? 'From' : 'To', picker.el, { hint: 'Pick a client to add it to their profile, or just type a name.' });
    setFromLabel = () => { fFrom.querySelector('span').textContent = dir === 'in' ? 'From' : 'To'; };
    const hasMore = !!(t.description || t.notes || ((t.project_id || t.order_id) && !linkLine));
    const form = h('form', { id: 'tx-form', class: 'form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      dirSeg, fAmount, fFrom, linkLine, catBox,
      h('div', { class: 'field' }, h('span', null, 'Paid'), method,
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '4px' } }, dateChips, dateWrap)),
      h('div', { class: 'field' }, h('span', null, 'Receipt', h('em', null, ' optional')), proof.el),
      h('details', { class: 'more', open: hasMore || undefined }, h('summary', null, 'More details', icon('down')),
        h('div', { class: 'fgroup' }, field('Description', descI, { optional: true }), linkBox, field('Notes', notesI, { optional: true }))));

    const saveBtn = h('button', { class: 'btn primary', type: 'submit', form: 'tx-form' }, existing ? 'Save changes' : 'Save');

    async function submit() {
      const p = paise(amountI.value);
      if (!(p > 0)) { fAmount.setError('Enter an amount above zero, like 2000 or 1499.50.'); amountI.focus(); return; }
      fAmount.setError('');
      if (proof.busy()) { toast('Wait for the attachment to finish uploading.'); return; }
      saveBtn.disabled = true;
      try {
        // Money received from a name that isn't a client yet: add them as a client (name only),
        // or link to the client who already has that name.
        let added = null;
        const typed = (person.name || '').trim();
        if (dir === 'in' && !person.client && typed) {
          const r = await resolveClient(typed);
          if (!r) { saveBtn.disabled = false; return; }   // closed the same-person question: stay on the form
          person = { client: r.client, name: r.client.name };
          if (r.created) added = r.client;
        }
        const rec = {
          id: t.id, direction: dir, amount: toRupeeString(p), occurred_on: dateI.value || todayISO(), method: method.get(),
          client_id: person.client?.id || null, person_name: person.name || null,
          project_id: projectId || null, order_id: orderId || null, category_id: cat || null,
          description: descI.value, notes: notesI.value,
        };
        saved = await api.save('transactions', rec);
        if (proof.pending()) await proof.flush({ transaction_id: saved.id });
        toast(`${dir === 'in' ? 'Received' : 'Sent'} ${inr(p)} saved${added ? `; ${added.name} added to Clients` : ''}`);
        s.clearDraft(); await s.close();
        store.changed();
      } catch (e) { toastError(e); saveBtn.disabled = false; }
    }

    const s = sheet({ draft: existing || Object.keys(preset || {}).length ? null : 'transaction',   // drafts only for a blank new form
      // the person, not the reference number, is the title; TX-… sits small underneath
      title: existing ? (existing.person_name || existing.client_name ? `${existing.direction === 'out' ? 'Paid to' : 'Payment from'} ${existing.person_name || existing.client_name}` : existing.direction === 'out' ? 'Money sent' : 'Money received') : 'New transaction', body: form,
      foot: [saveBtn],
      onClose: () => resolve(saved),
    });
    if (existing) { const t = s.el.querySelector('.sheet-head h2'); const w = h('div', { class: 'sheet-title' }); t.replaceWith(w); w.append(t, h('p', { class: 'ref' }, existing.code)); }
    if (existing) addDelete(s, 'Delete transaction', (sh) => DELETE.transaction(existing, sh));
  });
}

export async function deleteTransaction(tx) {
  await api.remove('transactions', tx.id);
  store.changed();
  toast('Transaction deleted', { undo: async () => { await api.restore('transactions', tx.id); toast('Transaction restored'); store.changed(); } });
}
