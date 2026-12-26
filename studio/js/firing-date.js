// After a firing stage (bisque / glaze / on-glaze) is marked done, ask when the kiln was really fired: the
// stage is often ticked when the kiln is opened, the morning after. The firing log then uses that day.
// Closing without choosing keeps the day it was marked done.
import { api } from './api.js';
import { store } from './store.js';
import { h, sheet, todayISO, toast, toastError } from './ui.js';
import { icon } from './icons.js';

export const isFiringStage = (name) => /on[- ]?glaze|lustre|luster|decal|bisque|biscuit|glaze\s*fir|glost/i.test(name || '');

export function askFiringDate(stage) {
  if (!isFiringStage(stage?.name)) return;
  const today = todayISO(), yesterday = todayISO(-1);
  const D = (d) => new Date(d + 'T00:00');
  const dayName = (d) => D(d).toLocaleDateString('en-IN', { weekday: 'short' });
  const mon = (d) => D(d).toLocaleDateString('en-IN', { month: 'short' });
  const short = (d) => D(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  let picked = null, s;
  const save = async (d, tile) => {
    if (!d || picked) return;
    picked = d;
    tile?.classList.add('on');
    try {
      if (d !== today) await api.rpc('stage_firing_date', { sid: stage.id, d });   // today is where it already is
      toast(`In Kiln firings for ${d === today ? 'today' : d === yesterday ? 'yesterday' : short(d)}`);
      store.changed();
      setTimeout(() => s.close(), 260);   // let the tick show
    } catch (e) { picked = null; tile?.classList.remove('on'); toastError(e); }
  };
  // a day as a little calendar leaf
  const leaf = (label, d) => {
    const b = h('button', { type: 'button', class: 'fd-leaf', onclick: () => save(d, b) },
      h('span', { class: 'fd-label' }, label),
      h('span', { class: 'fd-num' }, String(D(d).getDate())),
      h('span', { class: 'fd-sub' }, `${dayName(d)}, ${mon(d)}`),
      h('span', { class: 'fd-tick' }, icon('check')));
    return b;
  };
  // Another day: picking only fills the date in (the phone's picker can report a day while still turning);
  // "Use this day" commits it.
  const other = h('input', { type: 'date', max: today, class: 'fd-input', 'aria-label': 'Another day' });
  const pickLbl = h('span', { class: 'fd-pick' }, 'Pick', icon('right'));
  const otherRow = h('label', { class: 'fd-other' }, icon('calendar'), h('span', { class: 'grow' }, 'Another day'), pickLbl, other);
  const use = h('button', { type: 'button', class: 'btn primary block fd-use', onclick: () => save(other.value, otherRow) }, 'Use this day');
  const useWrap = h('div', { class: 'fd-use-wrap' }, use);
  other.addEventListener('change', () => {
    const ok = !!other.value && other.value <= today;
    pickLbl.replaceChildren(ok ? D(other.value).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Pick', icon('right'));
    otherRow.classList.toggle('chosen', ok);
    if (ok) use.textContent = `Use ${short(other.value)}`;
    useWrap.classList.toggle('on', ok);
  });
  otherRow.addEventListener('click', () => { try { other.showPicker?.(); } catch {} });
  s = sheet({
    title: 'When was it fired?', tone: 'kiln',
    body: h('div', { class: 'fd' },
      h('div', { class: 'fd-what' }, h('span', { class: 'fd-flame' }, icon('flame')),
        h('div', null, h('b', null, stage.name), stage.project_name ? h('span', null, stage.project_name) : '')),
      h('div', { class: 'fd-row' }, leaf('Yesterday', yesterday), leaf('Today', today)),
      otherRow, useWrap,
      h('p', { class: 'fd-note' }, 'It goes into Kiln firings under this day.')),
    onClose: () => { if (!picked) store.changed(); },
  });
}
