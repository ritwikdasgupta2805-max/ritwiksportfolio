// Record a kiln firing: date (today, editable), the number you use, then pills.
// Durations are set on hour and minute wheels; costs and durations start empty.
import { DELETE, addDelete } from '../delete.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { icon } from '../icons.js';
import { h, clear, sheet, field, input, textarea, seg, chipChoice, toast, toastError, todayISO, paise, toRupeeString, confirmSheet, inr, METHODS } from '../ui.js';
import { clientPicker } from './pickers.js';
import { resolveClient } from './same-person.js';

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

// A time you tap to set: shows "8 h 30 min", opens hour and minute wheels.
function durationInput(minutes, title) {
  let val = minutes ?? null;
  const btn = h('button', { type: 'button', class: 'dur-btn' });
  const show = () => {
    btn.classList.toggle('empty', val == null);
    clear(btn, val == null ? 'Set' : fmtDur(val), icon('clock'));
    btn.setAttribute('aria-label', `${title}: ${val == null ? 'not set' : fmtDur(val)}. Change`);
  };
  btn.onclick = async () => { const v = await pickDuration(title, val); if (v !== undefined) { val = v; show(); } };
  show();
  btn.get = () => val;
  return btn;
}

function wheel(values, cur, fmt) {
  const ROW = 44;
  const list = h('div', { class: 'wheel-list', tabindex: 0, role: 'listbox' },
    h('div', { class: 'wheel-pad' }), values.map((v) => h('div', { class: 'wheel-item', role: 'option', dataset: { v } }, fmt(v))), h('div', { class: 'wheel-pad' }));
  let idx = Math.max(0, values.indexOf(cur));
  const mark = () => list.querySelectorAll('.wheel-item').forEach((el, i) => { el.classList.toggle('on', i === idx); el.setAttribute('aria-selected', i === idx); });
  let t;
  list.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { idx = Math.min(values.length - 1, Math.max(0, Math.round(list.scrollTop / ROW))); mark(); }, 60); });
  list.addEventListener('click', (e) => { const it = e.target.closest('.wheel-item'); if (it) list.scrollTo({ top: [...list.querySelectorAll('.wheel-item')].indexOf(it) * ROW, behavior: 'smooth' }); });
  list.addEventListener('keydown', (e) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (d) { e.preventDefault(); list.scrollTo({ top: Math.min(values.length - 1, Math.max(0, idx + d)) * ROW, behavior: 'smooth' }); } });
  requestAnimationFrame(() => requestAnimationFrame(() => { list.scrollTop = idx * ROW; mark(); }));
  return { el: list, get: () => values[idx] };
}

// Resolves to minutes, null (cleared) or undefined (closed without changing).
function pickDuration(title, minutes) {
  return new Promise((resolve) => {
    let out;
    const m0 = minutes ?? 0;
    const mins = Array.from({ length: 12 }, (_, i) => i * 5);
    if (!mins.includes(m0 % 60)) mins.push(m0 % 60), mins.sort((a, b) => a - b);
    const H = wheel(Array.from({ length: 37 }, (_, i) => i), Math.floor(m0 / 60), (v) => String(v));
    const M = wheel(mins, m0 % 60, (v) => String(v).padStart(2, '0'));
    const body = h('div', { class: 'dur-pick' },
      h('div', { class: 'wheels' }, h('div', { class: 'wheel-band', 'aria-hidden': 'true' }),
        h('div', { class: 'wheel' }, H.el, h('span', { class: 'wheel-unit' }, 'hours')),
        h('div', { class: 'wheel' }, M.el, h('span', { class: 'wheel-unit' }, 'min'))));
    const s = sheet({ title, body,
      foot: [h('button', { type: 'button', class: 'btn primary', onclick: () => { out = H.get() * 60 + M.get(); s.close(); } }, 'Done')],
      onClose: () => resolve(out) });
    if (minutes != null) s.headActions.append(h('button', { type: 'button', class: 'btn sm', onclick: () => { out = null; s.close(); } }, 'Clear'));
  });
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
    const preheat = durationInput(f.preheat_min, 'Preheat');
    const hold = durationInput(f.hold_min, 'Hold');
    const time = durationInput(f.firing_min, 'Firing time');
    const costI = input({ inputmode: 'decimal', placeholder: '–', value: f.earned != null ? toRupeeString(paise(f.earned)).replace(/\.00$/, '') : '' });
    // money earned goes to Finance as money received, from whoever paid
    let person = { client: f.client_id ? { id: f.client_id, name: f.person_name } : null, name: f.person_name || '' };
    let method = f.pay_method || 'upi';
    let toFinance = existing ? (f.to_finance ?? true) : true;
    const picker = clientPicker({ clientId: f.client_id, name: f.person_name || '', allowFreeText: true, onChange: (v) => { person = v; } });
    const methodC = chipChoice(Object.entries(METHODS), method, (v) => { method = v || 'upi'; }, { allowClear: false });
    const finI = h('input', { type: 'checkbox', checked: toFinance, onchange: () => { toFinance = finI.checked; } });
    const moneyBox = h('div', { class: 'firing-money' },
      field('Paid by', picker.el, { full: true, optional: true, hint: 'Who the firing was for. New names are added to Clients.' }),
      field('How they paid', methodC, { full: true }),
      h('label', { class: 'check-row' }, finI, h('span', null, 'Add to Finance as money received',
        existing && f.earned > 0 && !f.transaction_id && !f.to_finance ? h('small', null, 'Logged before firings went to Finance. Tick only if it isn’t there already.') : '')));
    const showMoney = () => { moneyBox.hidden = !costI.value.trim() || !(Number(costI.value) > 0); };
    costI.addEventListener('input', showMoney);
    showMoney();
    const notesI = textarea({ value: f.notes || '', rows: 2 });
    const fType = field('Firing', typeC, { full: true });

    const save = h('button', { class: 'btn primary', type: 'submit', form: 'firing-form' }, existing ? 'Save changes' : 'Save firing');
    const form = h('form', { id: 'firing-form', class: 'form', onsubmit: async (e) => {
      e.preventDefault();
      if (!type) { fType.setError('Choose bisque, glaze or on-glaze.'); return; }
      save.disabled = true;
      try {
        const earned = costI.value.trim() ? toRupeeString(paise(costI.value)) : null;
        const typed = (person.name || '').trim();
        if (earned && toFinance && !person.client && typed) {        // a new name becomes a client, like money received elsewhere
          const r = await resolveClient(typed);
          if (!r) { save.disabled = false; return; }
          person = { client: r.client, name: r.client.name };
        }
        saved = await api.save('firings', {
          id: f.id, fired_on: dateI.value || todayISO(), firing_no: noI.value, firing_type: type, cone, speed,
          preheat_min: preheat.get(), hold_min: hold.get(), firing_min: time.get(),
          earned, notes: notesI.value,
          client_id: person.client?.id || null, person_name: typed ? person.name : null, pay_method: method, to_finance: toFinance,
        });
        toast(earned && toFinance ? `${existing ? 'Firing updated' : 'Firing saved'}. ${inr(paise(earned))} is in Finance.` : existing ? 'Firing updated' : 'Firing saved');
        s.clearDraft(); await s.close();
        store.changed();
      } catch (err) { toastError(err); save.disabled = false; }
    } },
      h('div', { class: 'grid2' }, field('Date', dateI), field('Firing no.', noI, { optional: true })),
      fType,
      field('Cone', coneC, { full: true, optional: true }),
      field('Speed', speedC, { full: true, optional: true }),
      h('div', { class: 'grid2' }, field('Preheat', preheat, { optional: true }), field('Hold', hold, { optional: true })),
      h('div', { class: 'grid2' }, field('Firing time', time, { optional: true }), field('Earned (₹)', costI, { optional: true })),
      moneyBox,
      field('Notes', notesI, { optional: true, full: true }));

    const s = sheet({ draft: existing || Object.keys(preset || {}).length ? null : 'firing', title: existing ? 'Edit firing' : 'Record a firing', body: form, foot: [save], onClose: () => resolve(saved) });
    if (existing) addDelete(s, 'Delete firing', (sh) => DELETE.firing(f, sh));
  });
}
