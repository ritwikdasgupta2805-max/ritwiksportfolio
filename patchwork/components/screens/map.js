import { h } from '../dom.js';
import { ICONS } from '../icons.js';
import { WORLDS } from '../../levels/worlds.js';
import { LEVELS } from '../../levels/levels.js';
import { ARTWORKS } from '../../data/artworks.js';
import { worldScene } from '../deco.js';
import { drawArt } from '../art.js';

const XS = [50, 74, 70, 46, 24, 32, 56, 78, 72, 48, 26, 42];
const NODE_GAP = 86;
const TOP = 52;

export function MapScreen(app) {
  const st = app.storage;
  const current = st.unlockedLevel();
  const scroll = h('div', { class: 'pw-map-scroll' });
  let currentNode = null;
  const canvases = [];

  WORLDS.forEach((world, w) => {
    const levels = LEVELS.filter((l) => l.world === w);
    const unlockedWorld = st.isUnlocked(levels[0].id);
    const stars = levels.reduce((a, l) => a + st.starsFor(l.id), 0);
    const height = TOP + NODE_GAP * 11 + 60;

    const arts = h('div', { class: 'pw-world-arts' });
    ARTWORKS.filter((a) => a.world === w).forEach((art) => {
      const c = h('canvas', { width: 68, height: 68, 'aria-label': st.isArtUnlocked(art.id) ? art.title : 'Locked artwork' });
      arts.append(c);
      canvases.push(() => drawArt(c, art, st.isArtUnlocked(art.id) ? 144 : st.isArtHalf(art.id) ? 72 : 0, { size: 34, silhouette: true }));
    });

    const path = h('div', { class: 'pw-path', style: { height: height + 'px' } });
    const pts = levels.map((_, i) => [XS[i], TOP + i * NODE_GAP]);
    const d = pts.map(([x, y], i) => {
      if (i === 0) return `M ${x} ${y}`;
      const [px, py] = pts[i - 1];
      const my = (py + y) / 2;
      return `C ${px} ${my}, ${x} ${my}, ${x} ${y}`;
    }).join(' ');
    path.innerHTML = `<svg class="pw-trail" viewBox="0 0 100 ${height}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="7" vector-effect="non-scaling-stroke" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${world.accent}" stroke-opacity=".35" stroke-width="3" stroke-dasharray="2 9" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>`;

    levels.forEach((lv, i) => {
      const s = st.starsFor(lv.id);
      const unlocked = st.isUnlocked(lv.id);
      const isCurrent = lv.id === current && !s;
      const cls = ['pw-node', s ? 'is-done' : '', isCurrent ? 'is-current' : '', !unlocked ? 'is-locked' : ''].join(' ');
      const node = h('button', {
        class: cls,
        style: { left: XS[i] + '%', top: TOP + i * NODE_GAP + 'px', '--pw-node': world.accent },
        'aria-label': `Level ${lv.id}${unlocked ? '' : ', locked'}${s ? `, ${s} stars` : ''}`,
        onclick: () => {
          if (!unlocked) { app.fx.invalid(); app.toast('Finish the previous level first'); return; }
          app.fx.click();
          app.levelIntro(lv.id);
        },
      });
      if (unlocked) node.append(String(lv.id)); else node.innerHTML = ICONS.lock;
      if (s) node.append(h('span', { class: 'pw-node-stars', html: [1, 2, 3].map((k) => `<span class="${k <= s ? 'pw-star-on' : 'pw-star-off'}">${ICONS.star}</span>`).join('') }));
      if (isCurrent) currentNode = node;
      path.append(node);
    });

    const section = h('section', { class: `pw-world${unlockedWorld ? '' : ' is-locked'}`, 'aria-label': world.name },
      h('div', { class: 'pw-world-head' },
        h('div', {}, h('div', { class: 'pw-world-num' }, `World ${w + 1} · ${world.mechanic}`), h('h2', {}, world.name), h('p', {}, world.blurb)),
        h('span', { class: 'pw-pill', html: ICONS.star }, `${stars}/36`)),
      arts, path);
    section.insertAdjacentHTML('afterbegin', worldScene(world, height + 140));
    scroll.append(section);
  });

  const bar = h('div', { class: 'pw-bar' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.show('home') }),
    h('div', { class: 'pw-bar-title' }, h('h2', {}, 'Journey'), h('p', {}, `${st.totalStars()} / 180 stars`)),
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Gallery', html: ICONS.grid, onclick: () => app.show('gallery') }));

  const el = h('section', { class: 'pw-screen pw-map' }, scroll, bar);
  return {
    el,
    mounted() {
      canvases.forEach((f) => f());
      const target = currentNode || scroll.querySelector('.pw-node.is-done:last-of-type');
      if (target) {
        const r = target.getBoundingClientRect();
        scroll.scrollTop = Math.max(0, r.top - scroll.clientHeight / 2);
      }
    },
  };
}
