// Record a kiln firing: date (today, editable), the number you use, then pills.
// Durations take minutes or hours; costs and durations start empty.
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, sheet, field, input, textarea, seg, chipChoice, toast, toastError, todayISO, paise, toRupeeString, confirmSheet, inr } from '../ui.js';

export const FIRING_TYPES = [['bisque', 'Bisque'], ['glaze', 'Glaze'], ['on_glaze', 'On-glaze']];
export const CONES = [['4', 'Cone 4'], ['6', 'Cone 6']];
export const SPEEDS = [['fast', 'Fast'], ['medium', 'Medium'], ['medium_slow', 'Medium slow'], ['slow', 'Slow']];
export const label = (list, v) => list.find(([k]) => k === v)?.[1] || '';

// 90 → "1 h 30 min", 45 → "45 min", 120 → "2 h"
export function fmtDur(min) {
  if (min == null || min === '') return '';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}

// A number with a min / hrs switch. get() returns minutes (or null when empty).
function durationInput(minutes) {
  const startInHours = minutes != null && minutes >= 60 && minutes % 30 === 0;
  let unit = startInHours ? 'h' : 'min';
  const inp = input({ inputmode: 'decimal', placeholder: '–', value: minutes == null ? '' : String(startInHours ? minutes / 60 : minutes) });
  const unitSeg = seg([['min', 'min'], ['h', 'hrs']], unit, (v) => { unit = v; }, { cls: 'unit-seg' });
  const wrap = h('div', { class: 'dur' }, inp, unitSeg);
  wrap.get = () => {
    const n = parseFloat(String(inp.value).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.round(unit === 'h' ? n * 60 : n);
  };
  wrap.input = inp;
  return wrap;
}

export function openFiringForm(existing = null, preset = {}) {
  return new Promise((resolve) => {
    let saved = null;
    const f = existing || preset || {};
    const dateI = input({ type: 'date', value: f.fired_on || todayISO() });
    const noI = input({ value: f.firing_no || '', placeholder: 'e.g. 24', inputmode: 'text' });
    let type = f.firing_type || null, cone = f.cone || null, speed = f.speed || null;
    const typeC = chipChoice(FIRING_TYPES, type, (v) => { type = v; fType.setError(''); }, { allowClear: false });
    const coneC = chipChoice(CONES, cone, (v) => { cone = v; });
    const speedC = chipChoice(SPEEDS, speed, (v) => { speed = v; });
    const preheat = durationInput(f.preheat_min);
    const hold = durationInput(f.hold_min);
    const time = durationInput(f.firing_min);
    const costI = input({ inputmode: 'decimal', placeholder: '–', value: f.earned != null ? toRupeeString(paise(f.earned)).replace(/\.00$/, '') : '' });
    const notesI = textarea({ value: f.notes || '', rows: 2 });
    const fType = field('Firing', typeC, { full: true });

    const save = h('button', { class: 'btn primary', type: 'submit', form: 'firing-form' }, existing ? 'Save changes' : 'Save firing');
    const form = h('form', { id: 'firing-form', class: 'form', onsubmit: async (e) => {
      e.preventDefault();
      if (!type) { fType.setError('Choose bisque, glaze or on-glaze.'); return; }
      save.disabled = true;
      try {
        saved = await api.save('firings', {
          id: f.id, fired_on: dateI.value || todayISO(), firing_no: noI.value, firing_type: type, cone, speed,
          preheat_min: preheat.get(), hold_min: hold.get(), firing_min: time.get(),
          earned: costI.value.trim() ? toRupeeString(paise(costI.value)) : null, notes: notesI.value,
        });
        toast(existing ? 'Firing updated' : 'Firing saved');
        await s.close();
        store.changed();
      } catch (err) { toastError(err); save.disabled = false; }
    } },
      h('div', { class: 'grid2' }, field('Date', dateI), field('Firing no.', noI, { optional: true })),
      fType,
      field('Cone', coneC, { full: true, optional: true }),
      field('Speed', speedC, { full: true, optional: true }),
      h('div', { class: 'grid2' }, field('Preheat', preheat, { optional: true }), field('Hold', hold, { optional: true })),
      h('div', { class: 'grid2' }, field('Firing time', time, { optional: true }), field('Cost (₹)', costI, { optional: true })),
      field('Notes', notesI, { optional: true, full: true }));

    const s = sheet({ title: existing ? 'Edit firing' : 'Record a firing', body: form, foot: [save], onClose: () => resolve(saved) });
    if (existing) s.headActions.append(h('button', { class: 'icon-btn', 'aria-label': 'Delete firing', onclick: async () => {
      if (!(await confirmSheet('Delete this firing?', `The ${label(FIRING_TYPES, f.firing_type).toLowerCase()} firing on ${f.fired_on}${f.earned ? ` (${inr(paise(f.earned))})` : ''} will be removed from the log.`))) return;
      try {
        await api.remove('firings', f.id);
        toast('Firing deleted', { undo: async () => { await api.restore('firings', f.id); store.changed(); } });
        s.close(); store.changed();
      } catch (err) { toastError(err); }
    } }, icon('trash')));
  });
}
