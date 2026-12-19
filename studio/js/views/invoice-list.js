// Invoices list, shown in Finance beside Transactions. Phones get one card per invoice
// (number and client, date and status, amount on the right); computers keep the full table.
import { icon } from '../icons.js';
import { h, paise, inr, fmtDate, METHODS, plural } from '../ui.js';
import { STATUS } from '../invoice/model.js';

export function invoicesView(all, numbers, st, redraw) {
  const unpaid = all.filter((i) => i.status !== 'paid');
  const due = unpaid.reduce((a, i) => a + Math.max(0, paise(i.total) - paise(i.received || 0)), 0);
  const F = [['all', 'All', all.length], ['unpaid', 'Unpaid', unpaid.length], ['paid', 'Paid', all.length - unpaid.length]];
  const list = all.filter((i) => st.inv === 'all' || (st.inv === 'paid') === (i.status === 'paid'));
  const newBtn = h('button', { class: 'btn sm inv-new', onclick: () => import('../forms/invoice.js').then((m) => m.openInvoiceForm(null, { numbers })) }, icon('plus'), 'New');
  return h('div', { class: 'me-invoices' },
    h('div', { class: 'inv-top' },
      unpaid.length ? h('p', { class: 'lede' }, h('b', null, inr(due)), ` waiting on ${unpaid.length === 1 ? 'one invoice' : `${unpaid.length} invoices`}.`) : h('p', { class: 'lede muted' }, all.length ? 'Every invoice is paid.' : 'No invoices yet.'),
      newBtn),
    all.length ? h('div', { class: 'toolbar chips' }, F.map(([k, l, n]) => h('button', { class: 'chip' + (st.inv === k ? ' on' : ''), onclick: () => { st.inv = k; redraw(); } }, l, h('span', { class: 'n' }, n)))) : '',
    list.length ? [invoiceCards(list), invoiceLog(list)] : '');
}

const open = (i) => { location.hash = `#/me/invoices/${i.id}`; };

function invoiceCards(rows) {
  return h('div', { class: 'panel inv-cards only-mob' }, rows.map((i) => {
    const owed = Math.max(0, paise(i.total) - paise(i.received || 0));
    return h('a', { class: 'inv-card', href: `#/me/invoices/${i.id}` },
      h('div', { class: 'grow' },
        h('div', { class: 'inv-c-t' }, i.bill_name || 'Invoice'),
        h('div', { class: 'inv-c-s' }, h('span', null, `${i.number}, ${fmtDate(i.issued_on)}`), h('span', { class: `status-pill st-${i.status}` }, i.status === 'paid' ? 'Paid' : STATUS[i.status]))),
      h('div', { class: 'inv-c-amt' }, h('b', null, inr(paise(i.total))),
        i.status !== 'paid' && owed > 0 && owed !== paise(i.total) ? h('span', null, `${inr(owed)} due`) : null));
  }));
}

// Every invoice in one table (computers): the number stays put while the rest scrolls sideways.
function invoiceLog(rows) {
  const short = (iso) => (iso ? fmtDate(iso) : '–');
  const total = rows.reduce((a, i) => a + paise(i.total), 0);
  return h('div', { class: 'log-wrap inv-log only-desk' }, h('table', { class: 'log' },
    h('thead', null, h('tr', null, ['Invoice', 'Client', 'Date', 'Amount', 'Received', 'Status', 'Sent', 'Paid', 'Paid by'].map((t, i) => h('th', { class: i === 0 ? 'stick' : i === 3 || i === 4 ? 'num' : '' }, t)))),
    h('tbody', null, rows.map((i) => h('tr', { tabindex: 0, onclick: () => open(i), onkeydown: (e) => { if (e.key === 'Enter') open(i); } },
      h('th', { class: 'stick', scope: 'row' }, i.number),
      h('td', null, i.bill_name),
      h('td', null, short(i.issued_on)),
      h('td', { class: 'num' }, inr(paise(i.total))),
      h('td', { class: 'num' }, inr(paise(i.received || 0))),
      h('td', null, h('span', { class: `status-pill st-${i.status}` }, STATUS[i.status])),
      h('td', null, short(i.sent_on)),
      h('td', null, short(i.paid_on)),
      h('td', null, i.paid_method ? METHODS[i.paid_method] : '–')))),
    h('tfoot', null, h('tr', null, h('th', { class: 'stick' }, plural(rows.length, 'invoice')), h('td', { colspan: 2 }), h('td', { class: 'num' }, h('b', null, inr(total))), h('td', { class: 'num' }, h('b', null, inr(rows.reduce((a, i) => a + paise(i.received || 0), 0)))), h('td', { colspan: 4 })))));
}
