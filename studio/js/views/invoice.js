// One invoice: the page as it will be sent, downloads, and Created → Sent → Payment received.
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, clear, put, sheet, field, input, chipChoice, toast, toastError, todayISO, paise, inr, fmtDate, confirmSheet, moreButton, METHODS, errorBox } from '../ui.js';
import { STATUS, money } from '../invoice/model.js';

export async function render(page, [id]) {
  const data = await api.rpc('me_data');
  const inv = data.invoices.find((i) => i.id === id);
  if (!inv) { put(page, h('a', { class: 'back', href: '#/me?tab=invoices' }, icon('left'), 'Invoices'), errorBox('That invoice was deleted or doesn’t exist.')); return; }
  const total = paise(inv.total);

  const edit = () => import('../forms/invoice.js').then((m) => m.openInvoiceForm(inv, { numbers: data.numbers }));
  const del = async () => {
    if (!(await confirmSheet(`Delete ${inv.number}?`, inv.status === 'paid' ? `Its ${inr(total)} payment will also come out of Finance. You can undo this right after.` : 'You can undo this right after.'))) return;
    try {
      await api.remove('invoices', inv.id);
      toast(`${inv.number} deleted`, { undo: async () => { await api.restore('invoices', inv.id); store.changed(); location.hash = `#/me/invoices/${inv.id}`; } });
      location.hash = '#/me?tab=invoices'; store.changed();
    } catch (e) { toastError(e); }
  };

  put(page,
    h('a', { class: 'back', href: '#/me?tab=invoices' }, icon('left'), 'Invoices'),
    h('header', { class: 'head' },
      h('div', null, h('h1', null, inv.number), h('p', { class: 'sub' }, `${inv.bill_name} · ${inr(total)}`)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: edit }, icon('edit'), 'Edit'),
        moreButton(inv.number, [{ label: 'Edit invoice', icon: 'edit', onClick: edit }, { label: 'Delete invoice', icon: 'trash', danger: true, onClick: del }]))),
    statusPanel(inv, total),
    h('div', { class: 'inv-actions' },
      h('button', { class: 'btn primary', onclick: (e) => out(e.currentTarget, 'pdf', inv) }, icon('download'), 'PDF'),
      h('button', { class: 'btn', onclick: (e) => out(e.currentTarget, 'jpg', inv) }, icon('download'), 'JPG'),
      navigator.share ? h('button', { class: 'btn', onclick: (e) => out(e.currentTarget, 'share', inv) }, icon('share'), 'Share') : ''),
    preview(inv));
}

async function out(btn, kind, inv) {
  btn.disabled = true;
  try {
    const r = await import('../invoice/render.js');
    if (kind === 'share') { await r.shareOrDownload(await r.invoicePdf(inv)); }
    else { const f = kind === 'pdf' ? await r.invoicePdf(inv) : await r.invoiceJpg(inv); r.download(f); toast(`${f.name} downloaded`); }
  } catch (e) { toastError(e); } finally { btn.disabled = false; }
}

function preview(inv) {
  const box = h('div', { class: 'inv-preview', 'aria-label': `Preview of invoice ${inv.number}` }, h('div', { class: 'inv-loading' }, 'Preparing preview…'));
  import('../invoice/render.js').then((r) => r.invoicePreview(inv)).then((cv) => clear(box, cv)).catch((e) => clear(box, errorBox(e)));
  return box;
}

// ---------------------------------------------------------------- status
function statusPanel(inv, total) {
  const set = async (status, date, method) => {
    const r = await api.rpc('invoice_status', { iid: inv.id, new_status: status, on_date: date || null, pay_method: method || null });
    store.changed();
    return r;
  };

  async function choose(next) {
    if (next === inv.status && next !== 'paid') return;
    try {
      if (next === 'paid') {
        const ans = await askPayment(inv, total);
        if (!ans) return;
        await set('paid', ans.date, ans.method);
        toast(`Payment received: ${inr(total)} added to Finance`);
      } else if (next === 'sent') {
        if (inv.status === 'paid' && !(await confirmSheet('Mark as not paid?', `${inr(total)} will come out of Finance.`, { confirm: 'Mark as sent' }))) return;
        const d = inv.status === 'paid' ? inv.sent_on : await askDate('When was it sent?', inv.sent_on || todayISO(), 'Mark as sent');
        if (inv.status !== 'paid' && !d) return;
        await set('sent', d);
        toast(`${inv.number} marked as sent`);
      } else {
        if (inv.status === 'paid' && !(await confirmSheet('Mark as not paid?', `${inr(total)} will come out of Finance.`, { confirm: 'Mark as created' }))) return;
        await set('created');
      }
    } catch (e) { toastError(e); }
  }

  const steps = ['created', 'sent', 'paid'];
  const at = steps.indexOf(inv.status);
  const track = h('div', { class: 'status-track', role: 'group', 'aria-label': 'Invoice status' }, steps.map((s, i) =>
    h('button', { type: 'button', class: 'st' + (i <= at ? ' done' : '') + (i === at ? ' now' : ''), 'aria-pressed': String(i === at), onclick: () => choose(s) },
      h('span', { class: 'dot' }, i < at || (i === at && s === 'paid') ? icon('check') : ''), h('span', null, STATUS[s]))));

  const dateField = (lbl, value, onChange, hint) => {
    const i = input({ type: 'date', value: value || '' });
    i.addEventListener('change', async () => { try { await onChange(i.value); } catch (e) { toastError(e); } });
    return field(lbl, i, { hint });
  };
  const saveDate = (k) => async (v) => { await api.save('invoices', { id: inv.id, [k]: v || null }); toast('Date saved'); store.changed(); };

  return h('section', { class: 'panel inv-status' }, track,
    h('div', { class: 'grid3' },
      dateField('Created on', inv.created_on, saveDate('created_on')),
      inv.status !== 'created' ? dateField('Sent on', inv.sent_on, saveDate('sent_on')) : h('div', { class: 'muted small-note' }, 'Not sent yet. Tap Sent when you send it.'),
      inv.status === 'paid'
        ? dateField('Paid on', inv.paid_on, async (v) => { await set('paid', v, inv.paid_method); toast('Payment date updated in Finance'); }, `${METHODS[inv.paid_method] || ''} · in Finance`)
        : h('div', { class: 'muted small-note' }, inv.status === 'sent' ? `Waiting for ${inr(total)}.` : '')));
}

function askDate(title, value, cta) {
  return new Promise((resolve) => {
    let ans = null;
    const d = input({ type: 'date', value });
    const s = sheet({ title, body: h('div', { class: 'form' }, field('Date', d)),
      foot: [h('button', { class: 'btn primary', onclick: () => { ans = d.value || todayISO(); s.close(); } }, cta)], onClose: () => resolve(ans) });
  });
}

export function askPayment(inv, total) {
  return new Promise((resolve) => {
    let ans = null, method = inv.paid_method || 'upi';
    const d = input({ type: 'date', value: inv.paid_on || todayISO() });
    const m = chipChoice(Object.entries(METHODS), method, (v) => { method = v || 'upi'; }, { allowClear: false });
    const s = sheet({ title: 'Payment received',
      body: h('div', { class: 'form' },
        h('p', { class: 'muted' }, `${inr(total)} from ${inv.bill_name} will be added to Finance${inv.client_id ? ' and their client profile' : ''}.`),
        field('Received on', d), field('Paid by', m, { full: true })),
      foot: [h('button', { class: 'btn primary', onclick: () => { ans = { date: d.value || todayISO(), method }; s.close(); } }, 'Payment received')],
      onClose: () => resolve(ans) });
  });
}
