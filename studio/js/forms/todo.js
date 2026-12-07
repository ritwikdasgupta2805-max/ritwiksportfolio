// Add or edit a to-do: title, when, notes, and what ticking it also finishes.
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, clear, sheet, field, input, textarea, select, chipChoice, toast, toastError, todayISO, inr, paise, moreButton, fmtDate } from '../ui.js';
import { addDays, suggestLinks, FIRING_NAMES, setDone } from '../todo.js';

const LINKS = [['', 'Nothing'], ['stage', 'Project stage'], ['invoice_sent', 'Send invoice'], ['invoice_paid', 'Invoice payment'], ['firing', 'Kiln firing']];
const FIRINGS = [['bisque', 'Bisque'], ['glaze', 'Glaze'], ['on_glaze', 'On-glaze']];

function nextWeekday(iso, dow) { // dow 1 = Monday … 6 = Saturday
  const d = new Date(iso + 'T00:00:00Z'); const cur = d.getUTCDay();
  return addDays(iso, ((dow - cur + 7) % 7) || 7);
}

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
  const DUE = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This weekend'], ['next', 'Next week']];
  const dueKey = (d) => !d ? null : d === t0 ? 'today' : d === addDays(t0, 1) ? 'tomorrow' : d === nextWeekday(t0, 6) ? 'week' : d === nextWeekday(t0, 1) ? 'next' : 'pick';
  const dateI = h('input', { type: 'date', value: due || '', 'aria-label': 'Pick a date' });
  const dateText = h('span');
  const dateChip = h('label', { class: 'chip date-chip' }, icon('calendar'), dateText, dateI);
  const showDate = () => {
    const custom = dueKey(due) === 'pick';
    dateChip.classList.toggle('on', custom);
    dateText.textContent = custom ? fmtDate(due, { year: due.slice(0, 4) !== t0.slice(0, 4) }) : 'Pick a date';
  };
  const dueC = chipChoice(DUE, dueKey(due), (k) => {
    due = k === 'today' ? t0 : k === 'tomorrow' ? addDays(t0, 1) : k === 'week' ? nextWeekday(t0, 6) : k === 'next' ? nextWeekday(t0, 1) : null;
    dateI.value = due || '';
    showDate();
  });
  dateI.addEventListener('change', () => { due = dateI.value || null; const k = dueKey(due); dueC.set(k === 'pick' ? null : k); showDate(); });
  dueC.style.display = 'contents';   // its chips and the date chip share one row
  showDate();

  // ---- link
  const targetBox = h('div');
  const suggBox = h('div', { class: 'todo-sugg' });
  const kindC = chipChoice(LINKS, link.link_kind, (k) => { touchedLink = true; link = { link_kind: k || '' }; drawTarget(); }, { allowClear: false });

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
  const form = h('form', { id: 'todo-form', class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const title = titleI.value.trim();
    if (!title) { fTitle.setError('Write what needs doing.'); titleI.focus(); return; }
    save.disabled = true;
    try {
      const k = link.link_kind || null;
      await api.save('todos', {
        id: t.id, title, notes: notesI.value.trim() || null, due_on: due,
        link_kind: k,
        project_stage_id: k === 'stage' ? link.project_stage_id : null,
        invoice_id: k === 'invoice_sent' || k === 'invoice_paid' ? link.invoice_id : null,
        firing_type: k === 'firing' ? link.firing_type : null,
        client_id: k ? link.client_id || null : null,
      });
      s.clearDraft(); await s.close();
      toast(t.id ? 'Saved' : 'Added');
      store.changed();
    } catch (err) { toastError(err); save.disabled = false; }
  } },
    fTitle, suggBox,
    field('When', h('div', { class: 'choice-row' }, dueC, dateChip), { full: true }),
    field('Ticking it also', h('div', null, kindC, targetBox), { full: true }),
    field('Notes', notesI, { full: true, optional: true }));

  const s = sheet({ draft: t.id || Object.keys(preset || {}).length ? null : 'todo', title: t.id ? 'To-do' : 'New to-do', body: form, foot: [h('button', { class: 'btn ghost', type: 'button', onclick: () => { s.clearDraft(); s.close(); } }, 'Cancel'), save] });
  if (t.id) {
    s.headActions.append(h('button', { type: 'button', class: 'btn sm', onclick: async () => { await s.close(); setDone(t, !t.done); } }, t.done ? 'Not done' : 'Mark done'));
    addDelete(s, 'Delete to-do', (sh) => DELETE.todo(t, sh));
  }
  return s;
}
