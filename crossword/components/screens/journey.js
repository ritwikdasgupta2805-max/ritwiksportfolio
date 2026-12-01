import { h, toast } from '../dom.js?v=mx46k5ok';
import { ICONS } from '../icons.js?v=mx46k5ok';
import { worldScenery } from '../scenery.js?v=mx46k5ok';
import { BANDS, JOURNEY_COUNT } from '../../data/index.js?v=mx46k5ok';

// Each difficulty band gets one of GRID POP's painted worlds and accent colours.
export const BAND_WORLDS = [
  { id: 'garden', accent: '#8FDB3A' },
  { id: 'ocean', accent: '#35CBEF' },
  { id: 'candy', accent: '#FF596D' },
  { id: 'autumn', accent: '#FF9B45' },
  { id: 'dream', accent: '#A978F4' },
  { id: 'dream', accent: '#7F52D9' },
];
export const worldForLevel = (n) => BAND_WORLDS[Math.max(0, BANDS.findIndex((b) => n >= b.from && n <= b.to))];

export function JourneyScreen(app) {
  const st = app.storage;
  const cur = st.currentLevel(JOURNEY_COUNT);
  const solved = st.journeyCount();

  const tile = (n) => {
    const done = st.levelDone(n);
    const open = st.isUnlocked(n);
    const state = done ? 'done' : open ? 'open' : 'locked';
    const isCur = n === cur && !done;
    const label = done ? `Level ${n}, solved. Play again` : open ? `Level ${n}, play` : `Level ${n}, locked`;
    const b = h('button', {
      class: `cw-level is-${state}${isCur ? ' is-current' : ''}`, type: 'button', 'aria-label': label,
      'aria-disabled': state === 'locked' ? 'true' : null,
      onclick: () => {
        if (state === 'locked') {
          b.classList.remove('cw-nope'); void b.offsetWidth; b.classList.add('cw-nope');
          toast(`Solve level ${cur} to unlock more`);
          return;
        }
        app.openLevel(n);
      },
    },
    isCur ? h('span', { class: 'cw-level-flag' }, 'PLAY') : null,
    state === 'locked' ? h('span', { class: 'cw-level-lock', html: ICONS.lock }) : h('span', { class: 'cw-level-n' }, n),
    done ? h('span', { class: 'cw-level-badge', html: ICONS.check }) : null,
    state === 'locked' ? h('span', { class: 'cw-level-num' }, n) : null);
    return b;
  };

  const list = h('div', { class: 'cw-journey-list' }, ...BANDS.map((b, bi) => {
    const world = BAND_WORLDS[bi];
    const count = b.to - b.from + 1;
    const got = Array.from({ length: count }, (_, i) => b.from + i).filter((n) => st.levelDone(n)).length;
    const rows = Math.ceil(count / 5);
    const fieldH = rows * 86 + 40;
    const locked = !st.isUnlocked(b.from);
    return h('section', { class: `cw-band${locked ? ' is-locked' : ''}`, style: { '--wa': world.accent } },
      h('div', { class: 'cw-band-head' },
        h('span', { class: 'cw-band-badge' }, bi + 1),
        h('div', { class: 'cw-band-title' }, h('h2', {}, b.name), h('small', {}, `Levels ${b.from}–${b.to}`)),
        h('div', { class: 'cw-band-prog' },
          h('div', { class: 'cw-band-bar' }, h('i', { style: { width: `${(100 * got) / count}%` } })),
          h('span', { class: 'cw-band-count' }, `${got}/${count}`))),
      h('div', { class: 'cw-band-field', style: { minHeight: `${fieldH}px` } },
        h('div', { class: 'cw-band-scene', 'aria-hidden': 'true', html: worldScenery({ id: world.id }, fieldH + 120) }),
        h('div', { class: 'cw-level-grid' }, ...Array.from({ length: count }, (_, i) => tile(b.from + i)))));
  }));

  const el = h('section', { class: 'cw-screen cw-journey' },
    h('header', { class: 'cw-bar' },
      h('button', { class: 'cw-icon-btn', type: 'button', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.back() }),
      h('h1', { class: 'cw-bar-title' }, 'Journey'),
      h('span', { class: 'cw-pill cw-bar-count' }, `${solved}/${JOURNEY_COUNT}`)),
    list);
  return {
    el,
    mounted() {
      const target = list.querySelector('.is-current') || list.querySelector('.is-open');
      if (target) target.scrollIntoView({ block: 'center' });
    },
  };
}
