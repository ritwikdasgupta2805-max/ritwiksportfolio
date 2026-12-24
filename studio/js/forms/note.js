// A note: a title, free text and photos. Opens straight into editing, like a paper notebook.
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, sheet, toastError, autoGrow } from '../ui.js';
import { imagePicker } from '../images.js';

export function openNoteForm(existing = null, { onSaved } = {}) {
  const n = existing || {};
  const titleI = h('input', { class: 'note-title-in', placeholder: 'Title', value: n.title || '', 'aria-label': 'Title', autocapitalize: 'sentences' });
  const bodyI = autoGrow(h('textarea', { class: 'note-body-in', placeholder: 'Write anything…', 'aria-label': 'Idea', rows: 6 }, n.body || ''));
  const grow = () => { bodyI.style.height = 'auto'; bodyI.style.height = Math.max(140, bodyI.scrollHeight) + 'px'; };
  bodyI.addEventListener('input', grow);
  const photos = imagePicker({ existing: n.media || [], kind: 'note', links: n.id ? { note_id: n.id } : null, label: 'Add photos' });
  let pinned = !!n.pinned;
  const pinBtn = h('button', { type: 'button', class: 'icon-btn note-pin' + (pinned ? ' on' : ''), 'aria-pressed': String(pinned), 'aria-label': pinned ? 'Unpin idea' : 'Pin idea',
    onclick: () => { pinned = !pinned; pinBtn.classList.toggle('on', pinned); pinBtn.setAttribute('aria-pressed', String(pinned)); pinBtn.setAttribute('aria-label', pinned ? 'Unpin idea' : 'Pin idea'); } }, icon('pushpin'));
  const save = h('button', { class: 'btn primary', type: 'submit', form: 'note-form' }, n.id ? 'Save' : 'Add idea');
  const form = h('form', { id: 'note-form', class: 'note-form', onsubmit: async (e) => {
    e.preventDefault();
    const title = titleI.value.trim(), body = bodyI.value.trim();
    if (!title && !body && !photos.pending() && !(n.media || []).length && !n.id) { s.close(); return; }   // nothing written: nothing saved
    save.disabled = true;
    try {
      const rec = await api.save('notes', { id: n.id, title: title || null, body: body || null, pinned });
      if (photos.pending()) await photos.flush({ note_id: rec.id });
      s.clearDraft?.(); await s.close();
      store.changed(); onSaved?.(rec);
    } catch (err) { toastError(err); save.disabled = false; }
  } }, titleI, bodyI, h('div', { class: 'note-photos' }, photos.el));
  const s = sheet({ title: n.id ? 'Idea' : 'New idea', body: form, foot: [h('button', { class: 'btn ghost', type: 'button', onclick: () => s.close() }, 'Cancel'), save] });
  s.headActions.append(pinBtn);
  if (n.id) addDelete(s, 'Delete idea', (sh) => DELETE.note(n, sh));
  requestAnimationFrame(grow);
  return s;
}
