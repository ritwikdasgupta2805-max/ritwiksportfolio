import { h, fmt } from '../dom.js?v=mx269yjw';
import { ICONS, LOGO_COLORS } from '../icons.js?v=mx269yjw';
import { WORLDS } from '../../levels/worlds.js?v=mx269yjw';
import { getLevel } from '../../levels/levels.js?v=mx269yjw';
import { ARTWORKS, artForLevel } from '../../data/artworks.js?v=mx269yjw';
import { dateKey } from '../../engine/rng.js?v=mx269yjw';
import { drawArt } from '../art.js?v=mx269yjw';

export function HomeScreen(app) {
  const st = app.storage;
  const next = st.unlockedLevel();
  const level = getLevel(next);
  const world = WORLDS[level.world];
  const dailyBest = st.dailyBest(dateKey());
  const { art } = artForLevel(next);

  const top = h('div', { class: 'pw-home-top' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'How to play', html: ICONS.help, onclick: () => app.howTo() }),
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Settings', html: ICONS.gear, onclick: () => app.settings() }));

  const logo = h('div', { class: 'pw-logo' },
    h('h1', { class: 'pw-logo-word', 'aria-label': 'Patchwork' },
      ...'PATCHWORK'.split('').map((ch, i) => h('span', { class: 'pw-logo-tile', 'aria-hidden': 'true', style: { background: LOGO_COLORS[i], animationDelay: `${i * 0.04}s`, '--tilt': `${[-4, 3, -2, 4, -3, 2, -4, 3, -2][i]}deg` } }, ch))),
    h('p', { class: 'pw-tagline' }, 'A tiny puzzle. A growing masterpiece.'));

  // Hero: the next level and the picture it is stitching
  const thumb = h('canvas', { width: 160, height: 160, 'aria-hidden': 'true' });
  const hero = h('div', { class: 'pw-hero' },
    h('button', { class: 'pw-hero-info', onclick: () => { app.fx.click(); app.show('map'); }, 'aria-label': 'Open the Journey map' },
      h('div', { class: 'pw-hero-thumb' }, thumb),
      h('div', { class: 'pw-hero-text' },
        h('span', {}, world.name),
        h('b', {}, `Level ${next}`)),
      h('span', { class: 'pw-hero-chev', html: ICONS.back })),
    h('button', { class: 'pw-btn pw-play-btn pw-display', onclick: () => app.startLevel(next) }, 'PLAY', h('span', { html: ICONS.play })));

  const tile = (kind, title, stat, icon, onclick) => h('button', { class: `pw-mode pw-mode--${kind}`, onclick: () => { app.fx.click(); onclick(); } },
    h('span', { class: 'pw-mode-badge', html: icon }),
    h('span', { class: 'pw-mode-text' }, h('b', {}, title), h('small', {}, stat)));

  const grid = h('div', { class: 'pw-mode-grid' },
    tile('journey', 'Journey', `★ ${st.totalStars()}/180`, ICONS.map, () => app.show('map')),
    tile('endless', 'Endless', st.data.endless.best ? `Best ${fmt(st.data.endless.best)}` : 'No limits', ICONS.grid, () => app.startEndless()),
    tile('daily', 'Daily', dailyBest != null ? `Best ${fmt(dailyBest)}` : 'New today', ICONS.calendar, () => app.startDaily()),
    tile('gallery', 'Gallery', `${st.artCount()}/${ARTWORKS.length}`, ICONS.image, () => app.show('gallery')),
  );

  const el = h('section', { class: 'pw-screen pw-home' }, top, h('div', { class: 'pw-home-body' }, logo, hero, grid));
  return {
    el,
    mounted() {
      drawArt(thumb, art, st.isArtUnlocked(art.id) ? 144 : (st.artMaskFor(art.id) || 0), { size: 64, silhouette: true });
    },
  };
}
