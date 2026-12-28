// Record a kiln firing: date (today, editable), the number you use, then pills.
// Durations are typed as hours and minutes; costs and durations start empty. A new firing gets the next number.
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, sheet, field, input, textarea, seg, chipChoice, toast, toastError, todayISO, paise, toRupeeString, confirmSheet } from '../ui.js';

export const FIRING_TYPES = [['bisque', 'Bisque'], ['glaze', 'Glaze'], ['on_glaze', 'On-glaze']];
export const CONES = [['04', 'Cone 04'], ['06', 'Cone 06'], ['6', 'Cone 6'], ['018', 'Cone 018']];
export const SPEEDS = [['fast', 'Fast'], ['medium', 'Medium'], ['medium_slow', 'Medium slow'], ['slow', 'Slow']];
export const label = (list, v) => list.find(([k]) => k === v)?.[1] || '';

// 90 → "1 h 30 min", 45 → "45 min", 120 → "2 h"
export function fmtDur(min) {
  if (min == null || min === '') return '';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}

// A time typed as hours and minutes, in two small boxes: "8" h "30" min. Both empty means not filled in.
function durationInput(minutes, title) {
  const digits = (el) => el.addEventListener('input', () => { const v = el.value.replace(/\D/g, '').slice(0, 3); if (v !== el.value) el.value = v; });
  const hI = input({ inputmode: 'numeric', placeholder: '–', 'aria-label': `${title}, hours`, value: minutes != null ? String(Math.floor(minutes / 60)) : '' });
  const mI = input({ inputmode: 'numeric', placeholder: '–', 'aria-label': `${title}, minutes`, value: minutes != null ? String(Math.round(minutes % 60)) : '' });
  digits(hI); digits(mI);
  const el = h('div', { class: 'dur-fields' },
    h('label', { class: 'dur-part' }, hI, h('span', null, 'h')),
    h('label', { class: 'dur-part' }, mI, h('span', null, 'min')));
  el.get = () => {
    const a = hI.value.trim(), b = mI.value.trim();
    if (!a && !b) return null;
    return (parseInt(a || '0', 10) || 0) * 60 + (parseInt(b || '0', 10) || 0);
  };
  return el;
}

export function openFiringForm(existing = null, preset = {}) {
  return new Promise((resolve) => {
    let saved = null, s = null;
    const f = existing || preset || {};
    const dateI = input({ type: 'date', value: f.fired_on || todayISO() });
    const noI = input({ value: f.firing_no || '', placeholder: '–', inputmode: 'numeric' });
    let type = f.firing_type || null, cone = f.cone || null, speed = f.speed || null;
    const typeC = chipChoice(FIRING_TYPES, type, (v) => { type = v; fType.setError(''); }, { allowClear: false });
    const coneC = chipChoice(CONES, cone, (v) => { cone = v; });
    const speedC = chipChoice(SPEEDS, speed, (v) => { speed = v; });
    const preheat = durationInput(f.preheat_min, 'Preheat');
    const hold = durationInput(f.hold_min, 'Hold');
    const time = durationInput(f.firing_min, 'Time taken');
    const costI = input({ inputmode: 'decimal', placeholder: '–', value: f.earned != null ? toRupeeString(paise(f.earned)).replace(/\.00$/, '') : '' });
    const notesI = textarea({ value: f.notes || '', rows: 2 });
    const fType = field('Firing', typeC, { full: true });

    const save = h('button', { class: 'btn primary', type: 'submit', form: 'firing-form' }, existing ? 'Save changes' : 'Save firing');
    const form = h('form', { id: 'firing-form', class: 'form', onsubmit: async (e) => {
      e.preventDefault();
      if (!type) { fType.setError('Choose bisque, glaze or on-glaze.'); return; }
      save.disabled = true;
      try {
        const earned = costI.value.trim() ? toRupeeString(paise(costI.value)) : null;
        // earnings stay in the firing log; they are not added to Finance
        saved = await api.save('firings', {
          id: f.id, fired_on: dateI.value || todayISO(), firing_no: noI.value, firing_type: type, cone, speed,
          preheat_min: preheat.get(), hold_min: hold.get(), firing_min: time.get(),
          earned, notes: notesI.value, to_finance: false,
        });
        toast(existing ? 'Firing updated' : 'Firing saved');
        s.clearDraft(); await s.close();
        store.changed();
      } catch (err) { toastError(err); save.disabled = false; }
    } },
      // logged by project stages: which projects were in this kiln load (the rest is hers to fill in)
      existing?.projects?.length ? h('div', { class: 'firing-from' },
        h('p', null, existing.projects.length === 1 ? 'In this firing' : `${existing.projects.length} projects in this firing`),
        existing.projects.map((pj) => h('a', { href: `#/projects/${pj.id}`, onclick: () => s?.close() },
          h('span', null, h('b', null, pj.name), h('small', null, pj.stage)), icon('right')))) : '',
      h('div', { class: 'grid2' }, field('Date', dateI), field('Firing no.', noI, { optional: true })),
      fType,
      field('Cone', coneC, { full: true, optional: true }),
      field('Speed', speedC, { full: true, optional: true }),
      h('div', { class: 'grid2' }, field('Preheat', preheat, { optional: true }), field('Hold', hold, { optional: true })),
      h('div', { class: 'grid2' }, field('Time taken', time, { optional: true }), field('Cost of firing (₹)', costI, { optional: true })),
      field('Notes', notesI, { optional: true, full: true }));

    s = sheet({ draft: existing || Object.keys(preset || {}).length ? null : 'firing', title: existing ? 'Edit firing' : 'Record a firing', body: form, foot: [save], onClose: () => resolve(saved) });
    // a new firing: the studio's numbers count up, so offer the next one (she can change it)
    if (!existing && !f.firing_no) api.rpc('firing_next_no').then((n) => { if (n && !noI.value) noI.value = n; }).catch(() => {});
    if (existing) addDelete(s, 'Delete firing', (sh) => DELETE.firing(f, sh));
  });
}
