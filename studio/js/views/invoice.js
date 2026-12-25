// One invoice: the page as it will be sent, downloads, and Created → Sent → Payment received.
import { DELETE } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, clear, put, sheet, field, input, chipChoice, toast, toastError, todayISO, paise, inr, fmtDate, confirmSheet, moreButton, METHODS, errorBox } from '../ui.js';
import { tonePage } from '../backdrop.js';
import { STATUS, money } from '../invoice/model.js';

export async function render(page, [id]) {
  tonePage(page, 'mint');
  const data = await api.rpc('me_data');
  const inv = data.invoices.find((i) => i.id === id);
  if (!inv) { put(page, h('a', { class: 'back', href: '#/finance?view=invoices' }, icon('left'), 'Invoices'), errorBox('That invoice was deleted or doesn’t exist.')); return; }
  const total = paise(inv.total);

  const edit = () => import('../forms/invoice.js').then((m) => m.openInvoiceForm(inv, { numbers: data.numbers }));
  const del = () => DELETE.invoice({ ...inv, total: inv.total });

  put(page,
    h('a', { class: 'back', href: '#/finance?view=invoices' }, icon('left'), 'Invoices'),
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
// Created → Sent → Payment received, with part payments in between. Money is recorded, never edited away:
// moving back from paid adds visible reversals in Finance.
function statusPanel(inv, total) {
  const got = paise(inv.received || 0);
  const due = Math.max(0, total - got);
  const set = async (status, date, method) => {
    const r = await api.rpc('invoice_status', { iid: inv.id, new_status: status, on_date: date || null, pay_method: method || null });
    store.changed();
    return r;
  };
  const undoPaid = (to) => confirmSheet('Mark as not paid?',
    `${inr(got)} received will be reversed in Finance. The original payment${got && inv.status === 'paid' ? '' : 's'} stay visible with a matching reversal.`, { confirm: `Mark as ${to}` });

  async function recordPayment() {
    try {
      const ans = await askPayment(inv, due, { partial: true });
      if (!ans) return;
      await api.rpc('invoice_payment', { iid: inv.id, amount: ans.amount, on_date: ans.date, pay_method: ans.method });
      store.changed();
      toast(paise(ans.amount) >= due ? `Paid in full: ${inr(paise(ans.amount))} added to Finance` : `${inr(paise(ans.amount))} received. ${inr(due - paise(ans.amount))} still due.`);
    } catch (e) { toastError(e); }
  }

  async function choose(next) {
    if (next === inv.status && next !== 'paid') return;
    try {
      if (next === 'paid') {
        if (inv.status === 'paid') return;
        return recordPayment();
      } else if (next === 'sent') {
        if (got > 0 && !(await undoPaid('sent'))) return;
        const d = got > 0 ? inv.sent_on : await askDate('When was it sent?', inv.sent_on || todayISO(), 'Mark as sent');
        if (got === 0 && !d) return;
        await set('sent', d);
        toast(got > 0 ? `Payments reversed. ${inv.number} is back to Sent.` : `${inv.number} marked as sent`);
      } else {
        if (got > 0 && !(await undoPaid('created'))) return;
        await set('created');
      }
    } catch (e) { toastError(e); }
  }

  const steps = ['created', 'sent', 'paid'];
  const at = inv.status === 'part_paid' ? 1 : steps.indexOf(inv.status);
  const track = h('div', { class: 'status-track', role: 'group', 'aria-label': 'Invoice status' }, steps.map((s, i) =>
    h('button', { type: 'button', class: 'st' + (i <= at ? ' done' : '') + (i === at ? ' now' : ''), 'aria-pressed': String(i === at), onclick: () => choose(s) },
      h('span', { class: 'dot' }, i < at || (i === at && s === 'paid') ? icon('check') : ''), h('span', null, STATUS[s]))));

  const dateField = (lbl, value, onChange, hint) => {
    const i = input({ type: 'date', value: value || '' });
    i.addEventListener('change', async () => { try { await onChange(i.value); } catch (e) { toastError(e); } });
    return field(lbl, i, { hint });
  };
  const saveDate = (k) => async (v) => { await api.save('invoices', { id: inv.id, [k]: v || null }); toast('Date saved'); store.changed(); };

  const money = h('div', { class: 'inv-money' },
    h('div', null, h('span', { class: 'muted' }, 'Received'), h('b', { class: got ? 'in' : '' }, inr(got))),
    h('div', null, h('span', { class: 'muted' }, 'Still due'), h('b', { class: due ? 'due' : '' }, inr(due))),
    due > 0 ? h('button', { class: 'btn primary sm', onclick: recordPayment }, icon('plus'), got ? 'Record another payment' : 'Record payment') : '');

  return h('section', { class: 'panel inv-status' }, track, money,
    h('div', { class: 'grid3' },
      dateField('Created on', inv.created_on, saveDate('created_on')),
      inv.status !== 'created' ? dateField('Sent on', inv.sent_on, saveDate('sent_on')) : h('div', { class: 'muted small-note' }, 'Not sent yet. Tap Sent when you send it.'),
      inv.status === 'paid'
        ? h('div', { class: 'small-note' }, h('span', { class: 'muted' }, 'Paid on '), fmtDate(inv.paid_on), inv.paid_method ? ` · ${METHODS[inv.paid_method]}` : '', h('br'), h('a', { href: '#/finance' }, 'See it in Finance'))
        : h('div', { class: 'muted small-note' }, inv.status === 'part_paid' ? `${inr(due)} still to come.` : inv.status === 'sent' ? `Waiting for ${inr(total)}.` : '')));
}

function askDate(title, value, cta) {
  return new Promise((resolve) => {
    let ans = null;
    const d = input({ type: 'date', value });
    const s = sheet({ title, body: h('div', { class: 'form' }, field('Date', d)),
      foot: [h('button', { class: 'btn primary', onclick: () => { ans = d.value || todayISO(); s.close(); } }, cta)], onClose: () => resolve(ans) });
  });
}

// Asks when and how a payment came in. With { partial: true } it also asks how much (defaults to all that's due).
export function askPayment(inv, total, { partial = false } = {}) {
  return new Promise((resolve) => {
    let ans = null, method = inv.paid_method || 'upi';
    const d = input({ type: 'date', value: todayISO() });
    const amt = input({ type: 'number', inputmode: 'decimal', step: '0.01', min: '0.01', value: (total / 100).toFixed(total % 100 ? 2 : 0) });
    const m = chipChoice(Object.entries(METHODS), method, (v) => { method = v || 'upi'; }, { allowClear: false });
    const fAmt = field('Amount (₹)', amt, { hint: `${inr(total)} is due. Enter less for a part payment.` });
    const s = sheet({ title: partial ? 'Record payment' : 'Payment received',
      body: h('div', { class: 'form' },
        h('p', { class: 'muted' }, `From ${inv.bill_name}. It will be added to Finance${inv.client_id ? ' and their client profile' : ''}.`),
        partial ? fAmt : '',
        field('Received on', d), field('Paid by', m, { full: true })),
      foot: [h('button', { class: 'btn primary', onclick: () => {
        const a = Number(amt.value);
        if (partial && !(a > 0)) { fAmt.setError('Enter an amount above zero.'); return; }
        if (partial && Math.round(a * 100) > total) { fAmt.setError(`Only ${inr(total)} is due.`); return; }
        ans = { date: d.value || todayISO(), method, amount: partial ? a : total / 100 }; s.close();
      } }, 'Payment received')],
      onClose: () => resolve(ans) });
  });
}
