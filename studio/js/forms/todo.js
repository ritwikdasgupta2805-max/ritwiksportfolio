// Add or edit a to-do: title, clients it's for, when, notes. (Older to-dos may still carry a link.)
import { resize } from '../motion.js';
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, clear, sheet, field, input, textarea, select, chipChoice, toast, toastError, todayISO, inr, paise, moreButton, fmtDate } from '../ui.js';
import { addDays, suggestLinks, FIRING_NAMES, setDone, clientsInTitle } from '../todo.js';
import { clientTags } from './pickers.js';

const LINKS = [['', 'Nothing'], ['stage', 'Project stage'], ['invoice_sent', 'Send invoice'], ['invoice_paid', 'Invoice payment'], ['firing', 'Kiln firing']];
const FIRINGS = [['bisque', 'Bisque'], ['glaze', 'Glaze'], ['on_glaze', 'On-glaze']];


export async function openTodoForm(existing = null, preset = {}) {
  const t = existing || {};
  const lk = await store.lookups().catch(() => ({}));
  const t0 = todayISO();
  let due = t.id ? t.due_on || null : (preset.due_on ?? null);
  let link = { link_kind: t.link_kind || '', project_stage_id: t.project_stage_id || null, invoice_id: t.invoice_id || null, firing_type: t.firing_type || null, client_id: t.client_id || null };
  let touchedLink = !!t.id;

  const titleI = input({ value: t.title || preset.title || '', placeholder: 'What needs doing?', autofocus: !t.id, maxlength: 200 });
  const notesI = textarea({ value: t.notes || '', rows: 2, placeholder: 'Details, sizes, who to call…' });
  const fTitle = field('To-do', titleI, { full: true });

  // ---- when
  // Quick choices are chips. "Pick a date" is the phone's own date picker under a chip, so a tap opens it
  // directly and nothing redraws while it is open.
  const DUE = [['today', 'Today'], ['tomorrow', 'Tomorrow']];
  const dueKey = (d) => !d ? null : d === t0 ? 'today' : d === addDays(t0, 1) ? 'tomorrow' : 'pick';
  const dateI = h('input', { type: 'date', value: due || '', 'aria-label': 'Choose date' });
  const dateText = h('span');
  const dateChip = h('label', { class: 'chip date-chip' }, icon('calendar'), dateText, dateI);
  const showDate = () => {
    const custom = dueKey(due) === 'pick';
    dateChip.classList.toggle('on', custom);
    dateText.textContent = custom ? fmtDate(due) : 'Choose date';
  };
  const dueC = chipChoice(DUE, dueKey(due), (k) => {
    due = k === 'today' ? t0 : k === 'tomorrow' ? addDays(t0, 1) : null;
    dateI.value = due || '';
    showDate();
  });
  dateI.addEventListener('change', () => { due = dateI.value || null; const k = dueKey(due); dueC.set(k === 'pick' ? null : k); showDate(); });
  dueC.style.display = 'contents';   // its chips and the date chip share one row
  showDate();

  // ---- clients this is for (a note only; projects and balances are untouched)
  const tags = clientTags(t.tag_clients || preset.tag_clients || []);
  // Names in the to-do tag themselves ("200 mugs for Natalia"). A name that isn't a client yet gets an offer to add it.
  const offerBox = h('div', { class: 'ctag-offer' });
  const skipped = new Set();
  const auto = new Set();               // tags that came from the text, not picked by hand             // tags she removed or offers she dismissed don't come back
  let offerTimer;
  function readNames() {
    const { found, newName } = clientsInTitle(titleI.value, store.peek()?.clients || lk.clients || []);
    const ids = new Set(found.map((c) => c.id));
    for (const id of [...auto]) if (!ids.has(id)) { tags.remove(id); auto.delete(id); }   // name edited out of the text
    for (const c of found) if (!skipped.has(c.id) && !tags.ids().includes(c.id)) { tags.add(c); auto.add(c.id); }
    clearTimeout(offerTimer);
    offerBox.replaceChildren();
    if (!newName || skipped.has('new:' + newName.toLowerCase())) return;
    offerTimer = setTimeout(() => {     // wait for her to finish the word
      offerBox.replaceChildren(h('span', null, `${newName} isn’t a client yet.`),
        h('button', { type: 'button', class: 'btn sm', onclick: async (e) => {
          const btn = e.currentTarget; btn.disabled = true;
          try {
            const c = await api.save('clients', { name: newName });
            tags.add(c); store.changed(); toast(`${c.name} added as a client`); offerBox.replaceChildren();
          } catch (err) { toastError(err); btn.disabled = false; }
        } }, 'Add as client'),
        h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Not a client', onclick: () => { skipped.add('new:' + newName.toLowerCase()); offerBox.replaceChildren(); } }, icon('x')));
    }, 700);
  }
  tags.onRemove = (c) => { skipped.add(c.id); auto.delete(c.id); };
  titleI.addEventListener('input', readNames);

  // ---- link
  const targetBox = h('div');
  const suggBox = h('div', { class: 'todo-sugg' });
  const kindC = chipChoice(LINKS, link.link_kind, (k) => { touchedLink = true; link = { link_kind: k || '' }; resize(() => targetBox, drawTarget); }, { allowClear: false });

  function drawTarget() {
    const k = link.link_kind;
    if (k === 'stage') {
      const opts = (lk.open_stages || []).map((s) => [s.id, `${s.project_name} – ${s.name}${s.status === 'in_progress' ? ' (now)' : ''}`]);
      if (t.project_stage_id && !opts.some(([id]) => id === t.project_stage_id)) opts.unshift([t.project_stage_id, `${t.project_name || 'Project'} – ${t.stage_name || 'stage'}`]);
      if (!opts.length) { clear(targetBox, h('p', { class: 'muted small' }, 'No open project stages.')); return; }
      link.project_stage_id ||= opts[0][0];
      const s = select(opts, link.project_stage_id, { 'aria-label': 'Project stage', onchange: () => { link.project_stage_id = s.value; link.client_id = (lk.open_stages || []).find((x) => x.id === s.value)?.client_id || null; } });
      link.client_id ||= (lk.open_stages || []).find((x) => x.id === link.project_stage_id)?.client_id || null;
      clear(targetBox, field('Stage', s, { full: true, hint: 'Ticking marks this stage done and starts the next one.' }));
    } else if (k === 'invoice_sent' || k === 'invoice_paid') {
      const pool = (lk.open_invoices || []).filter((i) => k === 'invoice_paid' || i.status === 'created');
      const opts = pool.map((i) => [i.id, `${i.number} · ${i.bill_name} · ${inr(paise(i.total))}`]);
      if (t.invoice_id && !opts.some(([id]) => id === t.invoice_id)) opts.unshift([t.invoice_id, `${t.invoice_number || 'Invoice'} · ${t.invoice_bill_name || ''}`]);
      if (!opts.length) { clear(targetBox, h('p', { class: 'muted small' }, k === 'invoice_sent' ? 'No unsent invoices.' : 'No unpaid invoices.')); return; }
      link.invoice_id ||= opts[0][0];
      const s = select(opts, link.invoice_id, { 'aria-label': 'Invoice', onchange: () => { link.invoice_id = s.value; link.client_id = pool.find((x) => x.id === s.value)?.client_id || null; } });
      link.client_id ||= pool.find((x) => x.id === link.invoice_id)?.client_id || null;
      clear(targetBox, field('Invoice', s, { full: true, hint: k === 'invoice_sent' ? 'Ticking marks it sent today.' : 'Ticking asks for the date and method, then records the payment in Finance.' }));
    } else if (k === 'firing') {
      link.firing_type ||= 'glaze';
      clear(targetBox, field('Firing', chipChoice(FIRINGS, link.firing_type, (v) => { link.firing_type = v; }, { allowClear: false }), { full: true, hint: 'Ticking opens the firing log so you can record it.' }));
    } else clear(targetBox);
  }

  function drawSuggestions() {
    if (touchedLink) { clear(suggBox); return; }
    const sug = suggestLinks(titleI.value, lk);
    clear(suggBox, sug.length ? [h('span', { class: 'muted small' }, 'Link it?'), ...sug.map((s) => h('button', { type: 'button', class: 'chip sm', onclick: () => {
      touchedLink = true; link = { link_kind: '', ...s.rec }; kindC.set(link.link_kind); drawTarget(); clear(suggBox);
    } }, icon('link'), s.label))] : []);
  }
  titleI.addEventListener('input', drawSuggestions);
  drawTarget(); drawSuggestions();

  const save = h('button', { class: 'btn primary', type: 'submit', form: 'todo-form' }, t.id ? 'Save changes' : 'Add to-do');
  let thenToggle = false;      // "Mark done" saves any edits first, then ticks it
  const form = h('form', { id: 'todo-form', class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const title = titleI.value.trim();
    if (!title) { fTitle.setError('Write what needs doing.'); titleI.focus(); return; }
    save.disabled = true;
    try {
      await api.save('todos', {
        id: t.id, title, notes: notesI.value.trim() || null, due_on: due, tag_client_ids: tags.ids(),
        link_kind: null, project_stage_id: null, invoice_id: null, firing_type: null, client_id: null,
      });
      s.clearDraft(); await s.close();
      if (thenToggle) setDone({ ...t, title }, !t.done);
      else toast(t.id ? 'Saved' : 'Added');
      store.changed();
    } catch (err) { toastError(err); save.disabled = false; thenToggle = false; }
  } },
    fTitle,
    field('Clients', h('div', { class: 'ctag-field' }, offerBox, tags.el), { full: true, optional: true, group: true }),
    field('When', h('div', { class: 'choice-row' }, dueC, dateChip), { full: true }),
    field('Notes', notesI, { full: true, optional: true }));

  const doneBtn = t.id && h('button', { class: 'btn', type: 'button', onclick: () => { thenToggle = true; form.requestSubmit(); } }, icon(t.done ? 'undo' : 'check'), t.done ? 'Not done' : 'Mark done');
  const s = sheet({ draft: t.id || Object.keys(preset || {}).length ? null : 'todo', title: t.id ? 'To-do' : 'New to-do', body: form,
    foot: [h('button', { class: 'btn ghost', type: 'button', onclick: () => { s.clearDraft(); s.close(); } }, 'Cancel'), doneBtn, save].filter(Boolean) });
  if (t.id) {
    addDelete(s, 'Delete to-do', (sh) => DELETE.todo(t, sh));
  }
  return s;
}
