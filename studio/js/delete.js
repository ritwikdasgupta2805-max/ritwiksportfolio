// One way to delete anything: ask, delete, offer Undo, refresh. Returns true when deleted.
import { api } from './api.js';
import { store } from './store.js';
import { icon } from './icons.js';
import { h, toast, toastError, confirmSheet, inr, paise } from './ui.js';

async function run({ tbl, id, title, text, done, back, reopen }, sheet) {
  if (!(await confirmSheet(title, text + ' You can undo this right after.'))) return false;
  await sheet?.close();
  try {
    await api.remove(tbl, id);
    toast(done, { undo: async () => { await api.restore(tbl, id); store.changed(); if (reopen) location.hash = reopen; } });
    if (back && location.hash.includes(id)) location.hash = back;
    store.changed();
    return true;
  } catch (e) { toastError(e); return false; }
}

export const DELETE = {
  note: (n, sheet) => run({ tbl: 'notes', id: n.id, title: 'Delete this idea?', text: `${n.title ? `“${n.title}”` : 'This idea'} and its photos will be removed.`, done: 'Idea deleted' }, sheet),
  todo: (t, sheet) => run({ tbl: 'todos', id: t.id, title: 'Delete this to-do?', text: `“${t.title}” will be removed.`, done: 'To-do deleted' }, sheet),
  firing: (f, sheet) => run({ tbl: 'firings', id: f.id, title: 'Delete this firing?', text: `The firing on ${f.fired_on}${f.earned ? ` (${inr(paise(f.earned))})` : ''} will be removed from the log.`, done: 'Firing deleted' }, sheet),
  invoice: (inv, sheet) => run({ tbl: 'invoices', id: inv.id, title: `Delete ${inv.number}?`,
    text: Number(inv.received) > 0 ? `The ${inr(paise(inv.received))} it received stays in Finance.` : 'It will be removed from your invoices.',
    done: `${inv.number} deleted`, back: '#/finance?view=invoices', reopen: `#/me/invoices/${inv.id}` }, sheet),
  project: (p, sheet) => run({ tbl: 'projects', id: p.id, title: `Delete ${p.name}?`, text: 'It will be removed from Projects. Its payments stay in Finance and in the client’s history.',
    done: 'Project deleted', back: '#/projects', reopen: `#/projects/${p.id}` }, sheet),
  client: (c, sheet) => run({ tbl: 'clients', id: c.id, title: `Delete ${c.name}?`, text: 'They’ll be removed from Clients and suggestions. Their projects and payments stay in your records.',
    done: `${c.name} deleted`, back: '#/clients', reopen: `#/clients/${c.id}` }, sheet),
  piece: (p, sheet) => run({ tbl: 'products', id: p.id, title: `Delete ${p.name}?`, text: 'It will be removed from Pieces. Its sales stay in Finance.',
    done: 'Piece deleted', back: '#/pieces', reopen: `#/inventory/${p.id}` }, sheet),
  transaction: (tx, sheet) => run({ tbl: 'transactions', id: tx.id, title: 'Delete this transaction?', text: `${inr(paise(tx.amount))} on ${tx.occurred_on} will be removed from all totals.`, done: 'Transaction deleted' }, sheet),
};

// A clear "Delete …" button at the bottom of an edit sheet.
export function addDelete(s, label, fn) {
  const b = h('button', { type: 'button', class: 'btn-delete', onclick: async () => {
    b.disabled = true;
    if (!(await fn(s))) b.disabled = false;
  } }, icon('trash'), label);
  s.el.querySelector('.sheet-body').append(h('div', { class: 'delete-row' }, b));
}
