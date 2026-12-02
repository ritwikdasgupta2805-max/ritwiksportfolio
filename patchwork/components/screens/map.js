// Journey map: one bold card per world, a winding road, and level tiles that preview each board shape.
import { h } from '../dom.js?v=mx5khs0u';
import { ICONS } from '../icons.js?v=mx5khs0u';
import { WORLDS } from '../../levels/worlds.js?v=mx5khs0u';
import { LEVELS } from '../../levels/levels.js?v=mx5khs0u';
import { mapScene } from '../art.js?v=mx5khs0u';

const XS = [30, 52, 70, 62, 40, 24, 36, 60, 76, 62, 40, 50]; // tile x positions (% of card width)
const PIN = '<svg viewBox="0 0 40 52"><defs><linearGradient id="pwPin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8BEA5A"/><stop offset="1" stop-color="#2E9E2A"/></linearGradient></defs><ellipse cx="20" cy="49" rx="9" ry="3" fill="rgba(0,0,0,.25)"/><path d="M20 48 C 8 34 2 26 2 18 A 18 18 0 0 1 38 18 C 38 26 32 34 20 48Z" fill="url(#pwPin)"/><circle cx="20" cy="18" r="7.5" fill="#fff"/><ellipse cx="13" cy="9" rx="5" ry="3" fill="#fff" opacity=".45" transform="rotate(-30 13 9)"/></svg>';
const GAP = 104;   // vertical distance between tiles
const TOP = 92;    // first tile centre, below the banner

export function MapScreen(app) {
  const st = app.storage;
  const current = st.unlockedLevel();
  const scroll = h('div', { class: 'pw-map-scroll' });
  let currentTile = null;
  const draws = [];

  WORLDS.forEach((world, w) => {
    const levels = LEVELS.filter((l) => l.world === w);
    const open = st.isUnlocked(levels[0].id);
    const stars = levels.reduce((a, l) => a + st.starsFor(l.id), 0);
    const done = levels.filter((l) => st.starsFor(l.id)).length;
    const height = TOP + GAP * 11 + 90;

    const field = h('div', { class: 'pw-wfield', style: { height: height + 'px' } });
    // the painted ground, river and path are drawn once the card's real width is known
    draws.push(() => {
      const W = Math.round(field.clientWidth || 360);
      const nodes = levels.map((_, i) => [(XS[i] / 100) * W, TOP + i * GAP]);
      field.insertAdjacentHTML('afterbegin', mapScene(world, W, height, nodes, w + 1));
    });

    levels.forEach((lv, i) => {
      const s = st.starsFor(lv.id);
      const unlocked = st.isUnlocked(lv.id);
      const isCurrent = lv.id === current && !s;
      const tile = h('button', {
        class: `pw-lv${s ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}${unlocked ? '' : ' is-locked'}`,
        style: { left: XS[i] + '%', top: TOP + i * GAP + 'px' },
        'aria-label': `Level ${lv.id}, ${lv.shapeName}${unlocked ? '' : ', locked'}${s ? `, ${s} stars` : ''}`,
        onclick: () => {
          if (!unlocked) { app.fx.invalid(); app.toast('Finish the previous level first'); return; }
          app.fx.click();
          app.levelIntro(lv.id);
        },
      });
      tile.append(h('span', { class: 'pw-lv-num' }, String(lv.id)));
      if (s || isCurrent || unlocked) tile.append(h('span', { class: `pw-lv-stars${s ? '' : ' is-empty'}`, html: [1, 2, 3].map((k) => `<span class="${k <= s ? 'pw-star-on' : 'pw-star-off'}">${ICONS.star}</span>`).join('') }));
      if (isCurrent) { tile.append(h('span', { class: 'pw-lv-pin', 'aria-hidden': 'true', html: PIN })); currentTile = tile; }
      if (lv.introduces && !s && !isCurrent) tile.append(h('span', { class: 'pw-lv-new' }, 'NEW'));
      field.append(tile);
    });

    const banner = h('div', { class: 'pw-wbanner' },
      h('span', { class: 'pw-wbadge' }, String(w + 1)),
      h('div', { class: 'pw-wtitle' }, h('h2', {}, world.name), h('small', {}, world.mechanic)),
      h('div', { class: 'pw-wprog' },
        h('div', { class: 'pw-wbar', 'aria-label': `${done} of 12 levels done` }, h('i', { style: { width: `${(done / 12) * 100}%` } })),
        h('span', { class: 'pw-wstars', html: ICONS.star }, `${stars}/36`)));

    const card = h('section', {
      class: `pw-wcard${open ? '' : ' is-locked'}`,
      'aria-label': world.name,
      style: { '--wa': world.accent, '--wt': world.tint },
    }, banner, field);
    if (!open) card.append(h('div', { class: 'pw-wlock' }, h('span', { html: ICONS.lock }), h('b', {}, `Finish ${WORLDS[w - 1].name}`)));
    scroll.append(card);
  });

  const bar = h('div', { class: 'pw-bar' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.show('home') }),
    h('div', { class: 'pw-bar-title' }, h('h2', {}, 'Journey')),
    h('span', { class: 'pw-pill pw-map-total', html: ICONS.star }, `${st.totalStars()}/180`));

  const el = h('section', { class: 'pw-screen pw-map' }, bar, scroll);
  return {
    el,
    mounted() {
      draws.forEach((f) => f());
      const target = currentTile || [...scroll.querySelectorAll('.pw-lv.is-done')].pop();
      if (target) {
        const r = target.getBoundingClientRect();
        scroll.scrollTop = Math.max(0, r.top - scroll.clientHeight / 2);
      }
    },
  };
}
