// Journey map: one bold card per world, a winding road, and level tiles that preview each board shape.
import { h } from '../dom.js?v=mx52qvdv';
import { ICONS } from '../icons.js?v=mx52qvdv';
import { WORLDS } from '../../levels/worlds.js?v=mx52qvdv';
import { LEVELS } from '../../levels/levels.js?v=mx52qvdv';
import { worldScenery } from '../scenery.js?v=mx52qvdv';
import { drawShapeThumb } from '../shape.js?v=mx52qvdv';

const XS = [50, 76, 64, 34, 22, 44, 70, 80, 58, 30, 22, 50]; // tile x positions (% of card width)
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

    // road
    const pts = levels.map((_, i) => [XS[i], TOP + i * GAP]);
    const d = pts.map(([x, y], i) => {
      if (i === 0) return `M ${x} ${y}`;
      const [px, py] = pts[i - 1];
      const my = (py + y) / 2;
      return `C ${px} ${my}, ${x} ${my}, ${x} ${y}`;
    }).join(' ');
    const road = `<svg class="pw-road" viewBox="0 0 100 ${height}" preserveAspectRatio="none" aria-hidden="true">
      <path d="${d}" fill="none" stroke="rgba(60,40,15,.18)" stroke-width="26" stroke-linecap="round" vector-effect="non-scaling-stroke" transform="translate(0 4)"/>
      <path d="${d}" fill="none" stroke="#FFF4DC" stroke-width="20" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <path d="${d}" fill="none" stroke="${world.accent}" stroke-width="4" stroke-dasharray="1 12" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    </svg>`;

    const field = h('div', { class: 'pw-wfield', style: { height: height + 'px' } });
    field.insertAdjacentHTML('afterbegin', worldScenery(world, height) + road);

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
      if (unlocked) {
        const c = h('canvas', { class: 'pw-lv-shape', 'aria-hidden': 'true' });
        tile.append(c);
        draws.push(() => drawShapeThumb(c, lv.board, 46, { solid: isCurrent ? '#FFFFFF' : world.accent }));
      } else {
        tile.append(h('span', { class: 'pw-lv-lock', html: ICONS.lock }));
      }
      tile.append(h('span', { class: 'pw-lv-num' }, String(lv.id)));
      if (s) tile.append(h('span', { class: 'pw-lv-stars', html: [1, 2, 3].map((k) => `<span class="${k <= s ? 'pw-star-on' : 'pw-star-off'}">${ICONS.star}</span>`).join('') }));
      if (isCurrent) { tile.append(h('span', { class: 'pw-lv-flag' }, 'PLAY')); currentTile = tile; }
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
