// To-dos: rows, quick add, ticking (with the linked change it makes elsewhere),
// and link suggestions read from what you type.
import { api } from './api.js';
import { store } from './store.js';
import { icon } from './icons.js';
import { h, toast, toastError, todayISO, inr, paise, fmtDate, dueText, relDay } from './ui.js';

export const FIRING_NAMES = { bisque: 'bisque', glaze: 'glaze', on_glaze: 'on-glaze' };

export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// "Today", "Tomorrow", "Overdue · 3 Dec", "Fri", "12 Dec"
export function dueLabel(iso) {
  if (!iso) return '';
  const t = todayISO();
  if (iso === t) return 'Today';
  if (iso === addDays(t, 1)) return 'Tomorrow';
  if (iso < t) return `Overdue · ${fmtDate(iso, { year: false })}`;
  if (iso <= addDays(t, 6)) return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });
  return fmtDate(iso, { year: false });
}

// What ticking this to-do will also do.
export function linkText(t) {
  switch (t.link_kind) {
    case 'stage': return t.stage_name ? `Completes ${t.stage_name}${t.project_name ? ` in ${t.project_name}` : ''}` : '';
    case 'invoice_sent': return t.invoice_number ? `Marks ${t.invoice_number} as sent` : '';
    case 'invoice_paid': return t.invoice_number ? `Records payment for ${t.invoice_number}` : '';
    case 'firing': return `Logs the ${FIRING_NAMES[t.firing_type] || ''} firing`.replace('  ', ' ');
    default: return '';
  }
}

// Tick or untick. Applies the linked change, shows what changed, offers Undo.
export async function setDone(t, done) {
  try {
    let args = { tid: t.id, done };
    if (done && t.link_kind === 'invoice_paid' && t.invoice_id && t.invoice_status !== 'paid') {
      const { askPayment } = await import('./views/invoice.js');
      const ans = await askPayment({ id: t.invoice_id, bill_name: t.invoice_bill_name || 'the client', client_id: t.client_id }, paise(t.invoice_total || 0));
      if (!ans) return false;
      args = { ...args, on_date: ans.date, pay_method: ans.method };
    }
    const r = await api.rpc('todo_check', args);
    const msg = done ? (r.changed ? `Done. ${r.changed}` : 'Done') : (r.changed ? `Reopened. ${r.changed}` : 'Reopened');
    toast(msg, { undo: async () => { await api.rpc('todo_check', { tid: t.id, done: !done }); store.changed(); } });
    store.changed();
    if (done && t.link_kind === 'firing') {
      const { openFiringForm } = await import('./forms/firing.js');
      openFiringForm(null, { firing_type: t.firing_type, notes: t.title });
    }
    return true;
  } catch (e) { toastError(e); return false; }
}

const lateText = (iso, t0) => { const n = Math.round((Date.parse(t0) - Date.parse(iso)) / 864e5); return n === 1 ? '1 day late' : `${n} days late`; };
export function todoRow(t, { compact = false } = {}) {
  const t0 = todayISO();
  const overdue = !t.done && t.due_on && t.due_on < t0;
  const box = h('button', { type: 'button', class: 'todo-check' + (t.done ? ' on' : ''), 'aria-label': t.done ? `Mark “${t.title}” as not done` : `Mark “${t.title}” as done`,
    onclick: async (e) => {
      e.stopPropagation();
      row.classList.add('ticking');
      box.classList.toggle('on', !t.done);
      const ok = await setDone(t, !t.done);
      if (!ok) { row.classList.remove('ticking'); box.classList.toggle('on', t.done); }
    } }, icon('check'));
  // One quiet line: who it's for, then (in the full list) the first line of the notes. When it's due sits on the right.
  const who = (t.tag_clients || []).map((c) => c.name).join(', ');
  const sub = [who && h('span', { class: 'td-clients' }, who), !compact && t.notes ? h('span', { class: 'td-note' }, t.notes.split('\n')[0]) : null].filter(Boolean);
  const when = t.due_on && !t.done
    ? h('span', { class: 'td-due' + (overdue ? ' is-late' : t.due_on === t0 ? ' is-today' : '') }, overdue ? lateText(t.due_on, t0) : relDay(t.due_on))
    : null;
  const row = h('div', { class: 'todo' + (t.done ? ' done' : '') },
    box,
    h('button', { type: 'button', class: 'todo-body', onclick: () => import('./forms/todo.js').then((m) => m.openTodoForm(t)) },
      h('span', { class: 'todo-main' },
        h('span', { class: 'todo-title' }, t.title),
        sub.length ? h('span', { class: 'todo-meta' }, sub.flatMap((x, i) => (i ? [h('span', { class: 'td-sep' }, ', '), x] : [x]))) : ''),
      when));
  return row;
}

// One line to add a to-do; Enter saves. `due` is applied to new to-dos (e.g. today on Today).
export function quickAddBar({ due = null, placeholder = 'Add a to-do' } = {}) {
  const inp = h('input', { type: 'text', placeholder, 'aria-label': 'New to-do', enterkeyhint: 'done', autocomplete: 'off' });
  const more = h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'More options', onclick: () => import('./forms/todo.js').then((m) => m.openTodoForm(null, { title: inp.value, due_on: due })) }, icon('more'));
  const form = h('form', { class: 'todo-add', onsubmit: async (e) => {
    e.preventDefault();
    const title = inp.value.trim();
    if (!title) return;
    inp.disabled = true;
    try {
      const lk = await store.lookups();
      const tagged = clientsInTitle(title, store.peek()?.clients || lk.clients || []).found;
      await api.save('todos', { title, due_on: due, tag_client_ids: tagged.map((c) => c.id) });
      inp.value = '';
      toast('Added');
      store.changed();
    } catch (err) { toastError(err); } finally { inp.disabled = false; inp.focus(); }
  } }, h('span', { class: 'todo-plus' }, icon('plus')), inp, more);
  return form;
}

// Read the title for things this to-do could finish. Strong matches name something specific.
export function suggestLinks(title, lk) {
  const q = ` ${String(title || '').toLowerCase()} `;
  const has = (w) => q.includes(w);
  const out = [];
  const payWords = /\b(pay|paid|payment|collect|money|received|dues?)\b/.test(q);
  const sendWords = /\b(send|sent|share|mail|whatsapp|bill)\b/.test(q);
  const invoiceWord = /\b(invoice|bill)\b/.test(q);
  for (const inv of lk?.open_invoices || []) {
    const named = has(inv.number.toLowerCase()) || (inv.bill_name && inv.bill_name.toLowerCase().split(/\s+/).some((w) => w.length >= 3 && has(` ${w}`)));
    if (!named && !invoiceWord) continue;
    const kind = payWords ? 'invoice_paid' : (sendWords || invoiceWord) && inv.status === 'created' ? 'invoice_sent' : payWords || inv.status === 'sent' ? 'invoice_paid' : null;
    if (!kind) continue;
    out.push({ strong: named && (payWords || sendWords || invoiceWord), rec: { link_kind: kind, invoice_id: inv.id, client_id: inv.client_id },
      label: kind === 'invoice_sent' ? `Marks ${inv.number} (${inv.bill_name}) as sent` : `Records payment for ${inv.number} (${inv.bill_name}, ${inr(paise(inv.total))})` });
  }
  for (const st of lk?.open_stages || []) {
    const stageHit = st.name && has(st.name.toLowerCase());
    const projHit = st.project_name && st.project_name.toLowerCase().split(/\s+/).some((w) => w.length >= 4 && has(` ${w}`));
    if (stageHit && projHit) {
      out.push({ strong: true, rec: { link_kind: 'stage', project_stage_id: st.id, client_id: st.client_id }, label: `Completes ${st.name} in ${st.project_name}` });
    } else if (stageHit || (projHit && st.status === 'in_progress')) {
      out.push({ strong: false, rec: { link_kind: 'stage', project_stage_id: st.id, client_id: st.client_id }, label: `Completes ${st.name} in ${st.project_name}` });
    }
  }
  const firing = /on[- ]?glaze|overglaze|lustre|luster/.test(q) ? 'on_glaze' : /bisque/.test(q) ? 'bisque' : /glaze (firing|fire)|fire (the )?glaze|glaze kiln/.test(q) ? 'glaze' : /\b(kiln|firing|fire)\b/.test(q) ? 'glaze' : null;
  if (firing && !out.some((o) => o.strong && o.rec.link_kind === 'stage')) {
    out.push({ strong: /bisque|glaze|on[- ]?glaze|firing/.test(q) && /\b(fire|firing|load|unload|kiln)\b/.test(q), rec: { link_kind: 'firing', firing_type: firing }, label: `Logs a ${FIRING_NAMES[firing]} firing when done` });
  }
  return out.sort((a, b) => b.strong - a.strong).slice(0, 4);
}

// Overdue / Today / Upcoming / Someday, then recently done.
export function groupTodos(list) {
  const t0 = todayISO();
  const open = list.filter((t) => !t.done);
  return {
    overdue: open.filter((t) => t.due_on && t.due_on < t0),
    today: open.filter((t) => t.due_on === t0),
    upcoming: open.filter((t) => t.due_on && t.due_on > t0),
    someday: open.filter((t) => !t.due_on),
    done: list.filter((t) => t.done).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at))),
  };
}

// Read client names out of a to-do ("200 mugs for Natalia"). Returns clients already on file, and a
// name after "for" that isn't a client yet, so the form can offer to add it.
const NOT_NAMES = new Set(['today', 'tomorrow', 'tonight', 'now', 'next', 'this', 'that', 'the', 'a', 'an', 'my', 'me', 'her', 'him', 'them', 'us', 'it',
  'studio', 'sale', 'sales', 'website', 'kiln', 'firing', 'show', 'exhibition', 'market', 'order', 'orders', 'stock', 'week', 'weekend', 'monday',
  'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'workshop', 'class', 'gallery', 'photos', 'photo', 'shoot', 'later', 'all', 'everyone', 'some', 'two', 'both', 'each', 'gift', 'gifts', 'diwali', 'christmas', 'cafe', 'restaurant', 'hotel', 'home', 'drying', 'glazing', 'bisque', 'sample', 'samples', 'testing', 'test']);
export function clientsInTitle(title, clients = []) {
  const text = ` ${String(title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const firstCount = {};
  for (const c of clients) { const f = (c.name || '').toLowerCase().split(/\s+/)[0]; if (f) firstCount[f] = (firstCount[f] || 0) + 1; }
  const found = clients.filter((c) => {
    const full = (c.name || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (full.length >= 3 && text.includes(` ${full} `)) return true;
    const f = full.split(' ')[0];
    return f.length >= 3 && firstCount[f] === 1 && !NOT_NAMES.has(f) && text.includes(` ${f} `);
  });
  // a name after "for", one or two words, when no client by that name exists
  let newName = null;
  const m = String(title || '').match(/\bfor\s+([\p{L}][\p{L}'.-]*)(?:\s+([\p{L}][\p{L}'.-]*))?/iu);
  if (m && !NOT_NAMES.has(m[1].toLowerCase())) {
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    const words = [m[1]];
    if (m[2] && /^\p{Lu}/u.test(m[2]) && !NOT_NAMES.has(m[2].toLowerCase())) words.push(m[2]);   // "for Natalia Rao"
    const nm = words.map(cap).join(' ');
    const known = found.some((c) => c.name.toLowerCase().startsWith(m[1].toLowerCase()))
      || clients.some((c) => c.name.toLowerCase().split(/\s+/)[0] === m[1].toLowerCase());
    if (!known && /\p{L}{2,}/u.test(m[1])) newName = nm;
  }
  return { found, newName };
}
