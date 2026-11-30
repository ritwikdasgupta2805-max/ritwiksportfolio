// Reusable clue components: the active-clue bar and the full Across/Down lists.
import { h } from './dom.js?v=mx383a3k';
import { ICONS } from './icons.js?v=mx383a3k';

const DIR_NAME = { A: 'Across', D: 'Down' };

export function createClueBar({ onPrev, onNext, onToggle }) {
  const num = h('span', { class: 'cw-cluebar-num' });
  const text = h('span', { class: 'cw-cluebar-text' });
  const body = h('button', { class: 'cw-cluebar-body', type: 'button', onclick: onToggle, 'aria-label': 'Switch between across and down' }, num, text);
  const el = h('div', { class: 'cw-cluebar', 'aria-live': 'polite' },
    h('button', { class: 'cw-cluebar-arrow', type: 'button', 'aria-label': 'Previous clue', html: ICONS.back, onclick: onPrev }),
    body,
    h('button', { class: 'cw-cluebar-arrow', type: 'button', 'aria-label': 'Next clue', html: ICONS.next, onclick: onNext }));
  let lastKey = '';
  return {
    el,
    render(entry) {
      if (!entry) return;
      const key = entry.id;
      num.textContent = `${entry.n} ${DIR_NAME[entry.d]}`;
      num.dataset.dir = entry.d;
      text.textContent = entry.clue;
      body.setAttribute('aria-label', `${entry.n} ${DIR_NAME[entry.d]}: ${entry.clue}, ${entry.answer.length} letters. Tap to switch direction.`);
      if (key !== lastKey) {
        lastKey = key;
        el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new');
      }
    },
  };
}

export function createClueList(model, { onPick }) {
  const items = [];
  const col = (d) => h('section', { class: 'cw-clues-col' },
    h('h3', { class: 'cw-clues-head' }, DIR_NAME[d]),
    h('ol', { class: 'cw-clues-ol' }, ...model.entries.filter((e) => e.d === d).map((e) => {
      const li = h('li', {}, h('button', { class: 'cw-clue', type: 'button', onclick: () => onPick(e.k) },
        h('b', {}, e.n), h('span', {}, e.clue, h('small', {}, ` (${e.answer.length})`))));
      items[e.k] = li.firstChild;
      return li;
    })));
  const el = h('div', { class: 'cw-clues' }, col('A'), col('D'));
  return {
    el,
    render(state) {
      const cur = state.current();
      const other = cur && state.entryOf(state.sel.cell, cur.d === 'A' ? 'D' : 'A');
      for (const e of model.entries) {
        const b = items[e.k];
        const active = cur && e.k === cur.k;
        b.classList.toggle('is-active', !!active);
        b.classList.toggle('is-cross', !!other && e.k === other.k);
        b.classList.toggle('is-done', e.cells.every((i) => state.isLocked(i)));
        if (active && b.dataset.scrolled !== '1') {
          items.forEach((x) => { if (x) x.dataset.scrolled = ''; });
          b.dataset.scrolled = '1';
          b.scrollIntoView({ block: 'nearest' });
        }
      }
    },
  };
}
