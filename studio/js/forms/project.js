// Create or edit a project, with a deadline for each stage.
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, sheet, field, input, textarea, select, toast, toastError, todayISO, PROJECT_STATUS, confirmSheet, daysBetween, fmtDate, paise, toRupeeString } from '../ui.js';
import { clientPicker } from './pickers.js';
import { imagePicker } from '../images.js';
import { icon } from '../icons.js';

export const STAGES = ['Project Brief', 'Reference Images', 'Sample', 'Order Details', 'Bisque Firing', 'Glazing', 'Glaze Firing', 'Order Delivered'];
// Typical share of a project's time each stage takes (used for "Plan for me"); new stages count as 1.
const WEIGHTS = { 'project brief': 1, 'reference images': 1, sample: 3, 'order details': 1, 'bisque firing': 3, glazing: 2, 'glaze firing': 2, 'order delivered': 1 };
const weight = (s) => WEIGHTS[s.name.toLowerCase()] || 1;

function addDays(iso, n) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

export async function openProjectForm(detail = null, preset = {}) {
  let lk;
  try { lk = await store.lookups(); } catch (e) { return toastError(e); }
  const p = detail?.project ? { ...detail.project } : { start_date: todayISO(), status: 'active', client_id: preset.client_id || null };
  const stages = detail?.stages?.map((s) => ({ ...s })) || STAGES.map((name, i) => ({ position: i + 1, name, planned_date: null }));

  return new Promise((resolve) => {
    let saved = null;
    const nameI = input({ value: p.name || '', autofocus: !detail, placeholder: 'e.g. Café Rumi tableware', autocapitalize: 'sentences' });
    const fName = field('Project name', nameI, { full: true });
    const picker = clientPicker({ clientId: p.client_id, name: p.client_name || lk.clients.find((c) => c.id === p.client_id)?.name || '' });
    const fClient = field('Client', picker.el, { full: true, hint: 'Type to search, or add a new client from the list.' });
    const descI = textarea({ value: p.description || '', rows: 3, placeholder: 'What the client wants, in a few lines' });
    const startI = input({ type: 'date', value: p.start_date || todayISO() });
    const deadlineI = input({ type: 'date', value: p.deadline || '' });
    const quotedI = input({ inputmode: 'decimal', value: p.quoted != null ? toRupeeString(paise(p.quoted)).replace(/\.00$/, '') : '', placeholder: 'e.g. 5400' });
    const statusSel = select(Object.entries(PROJECT_STATUS).map(([k, [l]]) => [k, l]), p.status);
    const expectedI = textarea({ value: p.expected_order || '', rows: 2, placeholder: 'e.g. About 40 mugs and 20 plates' });
    const notesI = textarea({ value: p.notes || '', rows: 2 });
    const refs = imagePicker({ existing: detail?.references || [], kind: 'reference', links: p.id ? { project_id: p.id } : null, label: 'Add references' });

    const stageBox = h('div', { class: 'fields' });
    function renderStages() {
      clear(stageBox, stages.filter((s) => s.status !== 'skipped').map((s, i) => {
        const d = input({ type: 'date', value: s.planned_date || '' });
        d.onchange = () => { s.planned_date = d.value || null; };
        return field(`${i + 1}. ${s.name}`, d, { cls: s.status === 'completed' ? 'muted' : '' });
      }));
    }
    renderStages();
    // Spreads the stage deadlines between the start date and the overall deadline.
    function planStages(quiet = false) {
      const start = startI.value || todayISO();
      const end = deadlineI.value;
      if (!end) { if (!quiet) { toast('Set the deadline first.', { error: true }); deadlineI.focus(); } return false; }
      const span = daysBetween(start, end);
      const live = stages.filter((s) => s.status !== 'skipped');
      if (span < live.length) { if (!quiet) toast(`The deadline is too close to plan ${live.length} stages.`, { error: true }); return false; }
      const total = live.reduce((a, s) => a + weight(s), 0);
      let acc = 0;
      live.forEach((s) => { acc += weight(s); if (s.status !== 'completed') s.planned_date = addDays(start, Math.round((span * acc) / total)); });
      renderStages();
      if (!quiet) toast(`Stages spread from ${fmtDate(start)} to ${fmtDate(end)}`);
      return true;
    }
    const planBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => planStages() }, icon('calendar'), 'Plan for me');

    const anyStageDates = stages.some((x) => x.planned_date);
    const form = h('form', { id: 'project-form', class: 'form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('div', { class: 'fields' }, fName, fClient,
        field('Deadline', deadlineI, { optional: true, hint: detail ? null : 'Stage deadlines are planned from this; change them any time.' }),
        field('Quoted (₹)', quotedI, { optional: true, hint: 'What you quoted the client. Payments you record on this project count against it.' }),
        detail && field('Status', statusSel)),
      h('details', { class: 'more', open: !!(detail && (p.description || p.expected_order || p.notes)) || undefined }, h('summary', null, 'More details', icon('down')),
        h('div', { class: 'fgroup' }, h('div', { class: 'fields' },
          field('Start date', startI),
          field('Description', descI, { full: true, optional: true }),
          field('Expected order', expectedI, { full: true, optional: true }),
          field('Notes', notesI, { full: true, optional: true })),
          h('div', { class: 'field' }, h('span', null, 'Reference images', h('em', null, ' optional')), refs.el))),
      h('details', { class: 'more', open: (detail && anyStageDates) || undefined }, h('summary', null, 'Stage deadlines', icon('down')),
        h('div', { class: 'fgroup' }, h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' } },
          h('span', { class: 'hint' }, 'Spread evenly from start to deadline, or set each one.'), planBtn), stageBox)));

    const saveBtn = h('button', { class: 'btn primary', type: 'submit', form: 'project-form' }, detail ? 'Save project' : 'Create project');
    async function submit() {
      const { client, name } = picker.get();
      fName.setError(nameI.value.trim() ? '' : 'Give the project a name.');
      fClient.setError(!client && name ? 'Pick a client from the list, or choose “Add as a new client”.' : '');
      if (!nameI.value.trim() || (!client && name)) return;
      if (refs.busy()) { toast('Wait for the images to finish uploading.'); return; }
      saveBtn.disabled = true;
      try {
        const rec = { id: p.id, name: nameI.value, client_id: client?.id || null, description: descI.value, start_date: startI.value || null,
          deadline: deadlineI.value || null, expected_order: expectedI.value, notes: notesI.value };
        // only send Quoted when it's used, so projects still save before the database update is run
        if (quotedI.value.trim() || p.quoted != null) rec.quoted = quotedI.value.trim() ? toRupeeString(paise(quotedI.value)) : null;
        if (detail) rec.status = statusSel.value;
        if (deadlineI.value && !stages.some((x) => x.planned_date)) planStages(true);
        const st = stages.map((s) => ({ id: s.id, position: s.position, planned_date: s.planned_date || null }));
        saved = await api.rpc('save_project', { p: rec, stages: st });
        if (refs.pending()) await refs.flush({ project_id: saved.project.id });
        toast(detail ? 'Project saved' : 'Project created');
        s.clearDraft(); await s.close();
        store.changed();
        if (!detail) location.hash = '#/projects/' + saved.project.id;
      } catch (e) { toastError(e); saveBtn.disabled = false; }
    }
    const s = sheet({ draft: detail || Object.keys(preset || {}).length ? null : 'project', title: detail ? 'Edit project' : 'New project', body: form,
      foot: [saveBtn], onClose: () => resolve(saved) });
    if (detail) addDelete(s, 'Delete project', (sh) => DELETE.project(p, sh));
  });
}
