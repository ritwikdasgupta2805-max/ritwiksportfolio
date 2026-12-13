// Create or edit a project.
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { h, sheet, field, input, textarea, chipChoice, toast, toastError, todayISO } from '../ui.js';
import { clientPicker } from './pickers.js';
import { imagePicker } from '../images.js';

export const CATEGORIES = [['small', 'Small'], ['bulk', 'Bulk'], ['art', 'Art']];

// New or edit: client, name, brief, references, kind of project, and whether work has started. Nothing else.
export async function openProjectForm(detail = null, preset = {}) {
  let lk;
  try { lk = await store.lookups(); } catch (e) { return toastError(e); }
  const p = detail?.project ? { ...detail.project } : { client_id: preset.client_id || null, start_date: todayISO() };

  return new Promise((resolve) => {
    let saved = null;
    const picker = clientPicker({ clientId: p.client_id, name: p.client_name || lk.clients.find((c) => c.id === p.client_id)?.name || '' });
    const fClient = field('Client name', picker.el, { full: true });
    const nameI = input({ value: p.name || '', autofocus: !detail, placeholder: 'e.g. Café Rumi tableware', autocapitalize: 'sentences' });
    const fName = field('Project name', nameI, { full: true });
    const briefI = textarea({ value: p.description || '', rows: 4, placeholder: 'What the client wants, in a few lines' });
    const refs = detail ? null : imagePicker({ existing: [], kind: 'reference', links: null, label: 'Add references' });
    let category = p.category || null;
    const fCat = field('Type', chipChoice(CATEGORIES, category, (v) => { category = v; fCat.setError(''); }, { allowClear: false }), { full: true });
    const started = toggleSwitch('Has the project started?', !!p.start_date);

    const form = h('form', { id: 'project-form', class: 'form', onsubmit: (e) => { e.preventDefault(); submit(); } },
      h('div', { class: 'fields' }, fClient, fName,
        field('Project brief', briefI, { full: true, optional: true }),
        refs && h('div', { class: 'field full' }, h('span', null, 'Reference images', h('em', null, ' optional')), refs.el),
        fCat, h('div', { class: 'field full' }, started.el)));

    const saveBtn = h('button', { class: 'btn primary', type: 'submit', form: 'project-form' }, detail ? 'Save project' : 'Create project');
    async function submit() {
      const { client, name } = picker.get();
      fName.setError(nameI.value.trim() ? '' : 'Give the project a name.');
      fClient.setError(!client && name ? 'Pick a client from the list, or choose “Add as a new client”.' : '');
      fCat.setError(category ? '' : 'Choose small, bulk or art.');
      if (!nameI.value.trim() || (!client && name) || !category) return;
      if (refs?.busy()) { toast('Wait for the images to finish uploading.'); return; }
      saveBtn.disabled = true;
      try {
        const on = started.get();
        const rec = { id: p.id, name: nameI.value, client_id: client?.id || null, description: briefI.value, category,
          start_date: on ? (p.start_date || todayISO()) : null };
        saved = await api.rpc('save_project', { p: rec });
        if (refs?.pending()) await refs.flush({ project_id: saved.project.id });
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

// An on/off switch with its question beside it.
export function toggleSwitch(label, on = false, onChange) {
  const box = h('input', { type: 'checkbox', role: 'switch', class: 'sw-input', checked: on || undefined });
  box.onchange = () => onChange?.(box.checked);
  const el = h('label', { class: 'sw-row' }, h('span', null, label), h('span', { class: 'sw' }, box, h('span', { class: 'sw-knob' })));
  return { el, get: () => box.checked };
}
