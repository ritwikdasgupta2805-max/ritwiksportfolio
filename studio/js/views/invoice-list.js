// Invoices list, shown in Finance beside Transactions. Phones get one card per invoice
// (number and client, date and status, amount on the right); computers keep the full table.
import { h, clear, quietMoney, paise, inr, fmtDate, METHODS, plural } from '../ui.js';
import { icon } from '../icons.js';
import { STATUS } from '../invoice/model.js';

export function invoicesView(all) {
  // One list: anything still owed ranks first, then everything paid. No section headings.
  if (!all.length) return h('div', { class: 'me-invoices' }, quietMoney('No invoices yet', 'The receipt book is enjoying the peace and quiet.'));
  const rows = [...all.filter((i) => i.status !== 'paid'), ...all.filter((i) => i.status === 'paid')];
  // Three, then "See N more", like Transactions.
  const box = h('div', { class: 'me-invoices' });
  const draw = () => {
    const shown = expanded ? rows : rows.slice(0, 3), hidden = rows.length - shown.length;
    const more = (cls) => rows.length > 3 ? h('button', { type: 'button', class: cls, onclick: () => { expanded = !expanded; draw(); } },
      expanded ? 'Show less' : `See ${hidden} more`, icon(expanded ? 'up' : 'down')) : null;
    clear(box, invoiceCards(shown, more('tx-more')), invoiceLog(shown, rows), more('tx-more tx-more-desk'));
  };
  draw();
  return box;
}
let expanded = false;

const open = (i) => { location.hash = `#/me/invoices/${i.id}`; };

function invoiceCards(rows, more) {
  return h('div', { class: 'panel inv-cards tx-list only-mob' }, rows.map((i) => {
    const total = paise(i.total), owed = Math.max(0, total - paise(i.received || 0)), isPaid = i.status === 'paid';
    return h('a', { class: 'inv-card', href: `#/me/invoices/${i.id}` },
      h('div', { class: 'grow' },
        h('div', { class: 'inv-c-t' }, i.bill_name || 'Invoice'),
        h('div', { class: 'inv-c-s' }, h('span', null, `${i.number}, ${fmtDate(i.issued_on)}`),
          !isPaid && i.status !== 'created' ? h('span', { class: `status-pill st-${i.status}` }, STATUS[i.status]) : null)),
      isPaid ? h('div', { class: 'inv-c-amt paid' }, h('b', null, inr(total)))
        : h('div', { class: 'inv-c-amt' }, h('b', { class: 'due' }, inr(owed)), owed !== total ? h('span', null, `of ${inr(total)}`) : null));
  }), more);
}

// Every invoice in one table (computers): the number stays put while the rest scrolls sideways.
function invoiceLog(rows, all = rows) {
  const short = (iso) => (iso ? fmtDate(iso) : '–');
  const total = all.reduce((a, i) => a + paise(i.total), 0);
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
    h('tfoot', null, h('tr', null, h('th', { class: 'stick' }, plural(all.length, 'invoice')), h('td', { colspan: 2 }), h('td', { class: 'num' }, h('b', null, inr(total))), h('td', { class: 'num' }, h('b', null, inr(all.reduce((a, i) => a + paise(i.received || 0), 0)))), h('td', { colspan: 4 })))));
}
