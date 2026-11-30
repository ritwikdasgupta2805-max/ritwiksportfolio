import { h, toast } from '../dom.js?v=mx34fsq7';
import { ICONS } from '../icons.js?v=mx34fsq7';
import { BANDS, JOURNEY_COUNT } from '../../data/index.js?v=mx34fsq7';

export function JourneyScreen(app) {
  const st = app.storage;
  const cur = st.currentLevel(JOURNEY_COUNT);
  const solved = st.journeyCount();

  const tile = (n) => {
    const done = st.levelDone(n);
    const open = st.isUnlocked(n);
    const state = done ? 'done' : open ? 'open' : 'locked';
    const label = done ? `Level ${n}, solved. Play again` : open ? `Level ${n}, play` : `Level ${n}, locked`;
    const b = h('button', {
      class: `cw-level is-${state}${n === cur && !done ? ' is-current' : ''}`, type: 'button', 'aria-label': label,
      'aria-disabled': state === 'locked' ? 'true' : null,
      onclick: () => {
        if (state === 'locked') {
          b.classList.remove('cw-nope'); void b.offsetWidth; b.classList.add('cw-nope');
          toast(`Solve level ${cur} to unlock more`);
          return;
        }
        app.openLevel(n);
      },
    }, h('span', { class: 'cw-level-n' }, n),
    done ? h('span', { class: 'cw-level-badge', html: ICONS.check }) : state === 'locked' ? h('span', { class: 'cw-level-badge', html: ICONS.lock }) : null);
    return b;
  };

  const list = h('div', { class: 'cw-journey-list' }, ...BANDS.map((b) => {
    const got = Array.from({ length: b.to - b.from + 1 }, (_, i) => b.from + i).filter((n) => st.levelDone(n)).length;
    return h('section', { class: 'cw-band' },
      h('div', { class: 'cw-band-head' }, h('h2', {}, b.name), h('span', {}, `${got}/${b.to - b.from + 1}`)),
      h('div', { class: 'cw-level-grid' }, ...Array.from({ length: b.to - b.from + 1 }, (_, i) => tile(b.from + i))));
  }));

  const el = h('section', { class: 'cw-screen cw-journey' },
    h('header', { class: 'cw-bar' },
      h('button', { class: 'cw-icon-btn cw-icon-btn--glass', type: 'button', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.back() }),
      h('h1', { class: 'cw-bar-title' }, 'Journey'),
      h('span', { class: 'cw-bar-count' }, `${solved}/${JOURNEY_COUNT}`)),
    list);
  return {
    el,
    mounted() {
      const target = list.querySelector('.is-current') || list.querySelector('.is-open');
      if (target) target.scrollIntoView({ block: 'center' });
    },
  };
}
