import { h, fmt } from '../dom.js?v=mx535jvd';
import { ICONS, LOGO_COLORS } from '../icons.js?v=mx535jvd';
import { WORLDS } from '../../levels/worlds.js?v=mx535jvd';
import { getLevel } from '../../levels/levels.js?v=mx535jvd';
import { dateKey } from '../../engine/rng.js?v=mx535jvd';
import { drawShapeThumb } from '../shape.js?v=mx535jvd';
import { worldScenery } from '../scenery.js?v=mx535jvd';

export function HomeScreen(app) {
  const st = app.storage;
  const next = st.unlockedLevel();
  const level = getLevel(next);
  const world = WORLDS[level.world];

  const top = h('div', { class: 'pw-home-top' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'How to play', html: ICONS.help, onclick: () => app.howTo() }),
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Settings', html: ICONS.gear, onclick: () => app.settings() }));

  const logo = h('div', { class: 'pw-logo' },
    h('h1', { class: 'pw-logo-word', 'aria-label': 'Grid Pop' },
      ...'GRID POP'.split('').map((ch, i) => ch === ' '
        ? h('span', { class: 'pw-logo-gap', 'aria-hidden': 'true' })
        : h('span', { class: 'pw-logo-tile', 'aria-hidden': 'true', style: { '--c': ['#FF5E73', '#FFC93A', '#3CCBF0', '#8FDB3A', null, '#A97CF5', '#FF9B45', '#FF5E73'][i], animationDelay: `${i * 0.05}s`, '--tilt': `${[-4, 3, -2, 4, 0, -3, 4, -2][i]}deg` } }, ch))),
    h('p', { class: 'pw-tagline' }, 'Every level is a different puzzle.'));

  // Hero: the next level and the picture it is stitching
  const thumb = h('canvas', { 'aria-hidden': 'true' });
  const hero = h('div', { class: 'pw-hero' },
    h('button', { class: 'pw-hero-info', onclick: () => { app.fx.click(); app.show('map'); }, 'aria-label': 'Open the Journey map' },
      h('div', { class: 'pw-hero-thumb' }, thumb),
      h('div', { class: 'pw-hero-text' },
        h('span', {}, world.name),
        h('b', {}, `Level ${next}`),
        h('small', {}, level.shapeName)),
      h('span', { class: 'pw-hero-chev', html: ICONS.back })),
    h('button', { class: 'pw-btn pw-play-btn pw-display', onclick: () => app.startLevel(next) }, 'PLAY', h('span', { html: ICONS.play })));

  const tile = (kind, title, stat, icon, onclick) => h('button', { class: `pw-mode pw-mode--${kind}`, onclick: () => { app.fx.click(); onclick(); } },
    h('span', { class: 'pw-mode-badge', html: icon }),
    h('b', { class: 'pw-mode-title' }, title),
    h('small', { class: 'pw-mode-stat' }, stat),
    h('span', { class: 'pw-mode-go', html: ICONS.back }));

  const today = st.daily(dateKey());
  const grid = h('div', { class: 'pw-mode-list' },
    tile('journey', 'Journey', `★ ${st.totalStars()}/180`, ICONS.map, () => app.show('map')),
    tile('endless', 'Endless', st.data.endless.best ? `Best ${fmt(st.data.endless.best)}` : 'Shape-shifting', ICONS.grid, () => app.startEndless()),
    tile('daily', 'Daily', today?.done ? `Done ${'★'.repeat(today.stars)}` : 'New puzzle today', ICONS.calendar, () => app.startDaily()),
  );

  const scene = h('div', { class: 'pw-scene', 'aria-hidden': 'true', html: worldScenery(WORLDS[0], 900) });
  const el = h('section', { class: 'pw-screen pw-home' }, scene, top, h('div', { class: 'pw-home-body' }, logo, hero, grid));
  return {
    el,
    mounted() {
      drawShapeThumb(thumb, level.board, 64);
    },
  };
}
