// Create or edit a project, with a deadline for each of the eight stages.
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, sheet, field, input, textarea, select, toast, toastError, todayISO, PROJECT_STATUS, confirmSheet, daysBetween, fmtDate } from '../ui.js';
import { clientPicker } from './pickers.js';
import { imagePicker } from '../images.js';
import { icon } from '../icons.js';

export const STAGES = ['Project Brief', 'Reference Images', 'Sample', 'Order Details', 'Bisque Firing', 'Glazing', 'Glaze Firing', 'Order Delivered'];
// Typical share of a project's time each stage takes (used for "Plan for me").
const WEIGHTS = [1, 1, 3, 1, 3, 2, 2, 1];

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
    const statusSel = select(Object.entries(PROJECT_STATUS).map(([k, [l]]) => [k, l]), p.status);
    const expectedI = textarea({ value: p.expected_order || '', rows: 2, placeholder: 'e.g. About 40 mugs and 20 plates' });
    const notesI = textarea({ value: p.notes || '', rows: 2 });
    const refs = imagePicker({ existing: detail?.references || [], kind: 'reference', links: p.id ? { project_id: p.id } : null, label: 'Add references' });

    const stageBox = h('div', { class: 'fields' });
    function renderStages() {
      clear(stageBox, stages.map((s) => {
        const d = input({ type: 'date', value: s.planned_date || '' });
        d.onchange = () => { s.planned_date = d.value || null; };
        return field(`${s.position}. ${s.name}`, d, { cls: s.status === 'completed' ? 'muted' : '' });
      }));
    }
    renderStages();
    const planBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => {
      const start = startI.value || todayISO();
      const end = deadlineI.value;
      if (!end) { toast('Set the overall deadline first.', { error: true }); deadlineI.focus(); return; }
      const span = daysBetween(start, end);
      if (span < 8) { toast('The deadline is too close to plan eight stages.', { error: true }); return; }
      const total = WEIGHTS.reduce((a, b) => a + b, 0);
      let acc = 0;
      stages.forEach((s, i) => { acc += WEIGHTS[i]; if (s.status !== 'completed') s.planned_date = addDays(start, Math.round((span * acc) / total)); });
      renderStages();
      toast(`Stages spread from ${fmtDate(start)} to ${fmtDate(end)}`);
    } }, icon('calendar'), 'Plan for me');

    const form = h('form', { id: 'project-form', class: 'form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('div', { class: 'fields' }, fName, fClient,
        field('Start date', startI), field('Overall deadline', deadlineI, { optional: true }),
        detail && field('Status', statusSel),
        field('Description', descI, { full: true, optional: true }),
        field('Expected order', expectedI, { full: true, optional: true })),
      h('div', { class: 'fgroup' },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' } }, h('h3', { style: { margin: 0, font: '600 17px var(--display)' } }, 'Stage deadlines'), planBtn),
        h('div', { class: 'hint', style: { marginTop: '-6px' } }, 'Optional. “Plan for me” spreads them between the start date and the deadline.'),
        stageBox),
      h('div', { class: 'field' }, h('span', null, 'Reference images and inspiration', h('em', null, ' optional')), refs.el),
      field('Notes', notesI, { optional: true }));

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
        if (detail) rec.status = statusSel.value;
        const st = stages.map((s) => ({ id: s.id, position: s.position, planned_date: s.planned_date || null }));
        saved = await api.rpc('save_project', { p: rec, stages: st });
        if (refs.pending()) await refs.flush({ project_id: saved.project.id });
        toast(detail ? 'Project saved' : `Project ${saved.project.code} created`);
        await s.close();
        store.changed();
        if (!detail) location.hash = '#/projects/' + saved.project.id;
      } catch (e) { toastError(e); saveBtn.disabled = false; }
    }
    const s = sheet({ title: detail ? 'Edit project' : 'New project', body: form,
      foot: [h('button', { class: 'btn ghost', type: 'button', onclick: () => s.close() }, 'Cancel'), saveBtn], onClose: () => resolve(saved) });
    if (detail) s.headActions.append(h('button', { class: 'icon-btn', 'aria-label': 'Archive project', onclick: async () => {
      if (!(await confirmSheet('Archive this project?', 'It will be hidden from the project list. Its orders and payments stay in Finance and in the client’s history.', { confirm: 'Archive' }))) return;
      try {
        await api.remove('projects', p.id); await s.close(); store.changed();
        toast('Project archived', { undo: async () => { await api.restore('projects', p.id); store.changed(); } });
        location.hash = '#/projects';
      } catch (e) { toastError(e); }
    } }, icon('trash')));
  });
}
