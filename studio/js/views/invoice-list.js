// Invoices list, shown in Finance beside Transactions. Phones get one card per invoice
// (number and client, date and status, amount on the right); computers keep the full table.
import { h, paise, inr, fmtDate, METHODS, plural } from '../ui.js';
import { STATUS } from '../invoice/model.js';

export function invoicesView(all) {
  // Unpaid first, with what's still due in the heading; then everything paid. No filters needed.
  const unpaid = all.filter((i) => i.status !== 'paid'), paid = all.filter((i) => i.status === 'paid');
  const due = unpaid.reduce((a, i) => a + Math.max(0, paise(i.total) - paise(i.received || 0)), 0);
  if (!all.length) return h('div', { class: 'me-invoices' }, h('p', { class: 'lede muted inv-empty' }, 'No invoices yet. Tap + to make one.'));
  const group = (title, note, list, isPaid) => list.length ? h('section', { class: 'inv-group' },
    h('div', { class: 'cl-head' }, h('span', null, title), note ? h('span', { class: 'cl-note' }, note) : null),
    invoiceCards(list, isPaid), invoiceLog(list)) : null;
  return h('div', { class: 'me-invoices' },
    group('Unpaid', `${inr(due)} due`, unpaid, false),
    group('Paid', plural(paid.length, 'invoice'), paid, true));
}

const open = (i) => { location.hash = `#/me/invoices/${i.id}`; };

function invoiceCards(rows, isPaid) {
  return h('div', { class: 'panel inv-cards only-mob' }, rows.map((i) => {
    const total = paise(i.total), owed = Math.max(0, total - paise(i.received || 0));
    return h('a', { class: 'inv-card', href: `#/me/invoices/${i.id}` },
      h('div', { class: 'grow' },
        h('div', { class: 'inv-c-t' }, i.bill_name || 'Invoice'),
        h('div', { class: 'inv-c-s' }, h('span', null, `${i.number}, ${fmtDate(i.issued_on)}`),
          !isPaid && i.status !== 'created' ? h('span', { class: `status-pill st-${i.status}` }, STATUS[i.status]) : null)),
      isPaid ? h('div', { class: 'inv-c-amt paid' }, h('b', null, inr(total)))
        : h('div', { class: 'inv-c-amt' }, h('b', { class: 'due' }, inr(owed)), owed !== total ? h('span', null, `of ${inr(total)}`) : null));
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
