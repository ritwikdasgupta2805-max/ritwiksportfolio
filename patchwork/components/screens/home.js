import { h, svg, fmt } from '../dom.js';
import { ICONS, MODE_ART, LOGO_COLORS } from '../icons.js';
import { WORLDS } from '../../levels/worlds.js';
import { getLevel } from '../../levels/levels.js';
import { ARTWORKS } from '../../data/artworks.js';
import { dateKey } from '../../engine/rng.js';

export function HomeScreen(app) {
  const st = app.storage;
  const next = st.unlockedLevel();
  const level = getLevel(next);
  const world = WORLDS[level.world];
  const allDone = st.completedCount() >= 60;
  const today = dateKey();
  const dailyBest = st.dailyBest(today);
  const artTotal = ARTWORKS.length;

  const logo = h('div', { class: 'pw-logo' },
    h('h1', { class: 'pw-logo-word', 'aria-label': 'Patchwork' },
      ...'PATCHWORK'.split('').map((ch, i) => h('span', { class: 'pw-logo-tile', 'aria-hidden': 'true', style: { background: LOGO_COLORS[i], animationDelay: `${i * 0.04}s` } }, ch))),
    h('p', { class: 'pw-tagline' }, 'A tiny puzzle. A growing masterpiece.'));

  const play = h('button', { class: 'pw-btn pw-play-btn pw-display', onclick: () => app.startLevel(next) },
    'PLAY', h('small', {}, allDone ? 'Replay the finale' : `${world.name} · Level ${next}`));

  const modeIcon = (n) => { const e = svg(MODE_ART[n]); e.classList.add('pw-mode-icon'); return e; };

  const grid = h('div', { class: 'pw-mode-grid' },
    tile('journey', 'JOURNEY', `${st.totalStars()} of 180 stars`, () => app.show('map')),
    tile('endless', 'ENDLESS', st.data.endless.best ? `Best ${fmt(st.data.endless.best)}` : 'Play forever', () => app.startEndless()),
    tile('daily', 'DAILY', dailyBest != null ? `Today: ${fmt(dailyBest)}` : 'New puzzle today', () => app.startDaily()),
    tile('gallery', 'GALLERY', `${st.artCount()} of ${artTotal} artworks`, () => app.show('gallery')),
  );
  function tile(kind, title, sub, onclick) {
    return h('button', { class: `pw-mode pw-mode--${kind}`, onclick: () => { app.fx.click(); onclick(); } },
      modeIcon(kind), h('h3', {}, title), h('p', {}, sub));
  }

  const stats = h('div', { class: 'pw-stats' },
    h('span', { class: 'pw-pill', html: ICONS.map }, `World ${level.world + 1}: ${world.name}`),
    h('span', { class: 'pw-pill', html: ICONS.grid }, `${st.artCount()}/${artTotal} art`),
    h('span', { class: 'pw-pill', html: ICONS.trophy }, `Best ${fmt(st.data.endless.best)}`),
  );

  const top = h('div', { class: 'pw-home-top' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'How to play', html: ICONS.help, onclick: () => app.howTo() }),
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Settings', html: ICONS.gear, onclick: () => app.settings() }));

  const el = h('section', { class: 'pw-screen pw-home' }, top, logo, h('div', { class: 'pw-home-hero' }, play, grid), stats);
  return { el };
}
