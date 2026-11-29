import { h } from '../dom.js?v=mx25q41t';
import { ICONS } from '../icons.js?v=mx25q41t';
import { WORLDS } from '../../levels/worlds.js?v=mx25q41t';
import { ARTWORKS, QUILT, QUILT_PATCHES } from '../../data/artworks.js?v=mx25q41t';
import { drawArt } from '../art.js?v=mx25q41t';
import { openModal } from '../modal.js?v=mx25q41t';

export function GalleryScreen(app) {
  const st = app.storage;
  const draws = [];
  const scroll = h('div', { class: 'pw-gallery-scroll' });
  const quiltDone = st.data.quiltLines >= QUILT_PATCHES;


  const item = (art, revealed, unlocked, sub) => {
    const c = h('canvas', { width: 200, height: 200 });
    draws.push(() => drawArt(c, art, revealed, { silhouette: !unlocked }));
    return h('button', {
      class: `pw-gal-item${unlocked ? '' : ' is-locked'}`,
      'aria-label': unlocked ? art.title : 'Locked artwork',
      onclick: () => {
        app.fx.click();
        if (!unlocked) { app.toast(sub || 'Keep playing to stitch this artwork'); return; }
        const big = h('canvas', { width: 480, height: 480 });
        let close = null;
        close = openModal([
          h('div', { class: 'pw-art-frame' }, big),
          h('p', { class: 'pw-art-title' }, art.title),
          h('button', { class: 'pw-btn pw-btn--block', onclick: () => close() }, 'Close'),
        ], { dismissible: true, label: art.title });
        requestAnimationFrame(() => drawArt(big, art, 144));
      },
    }, c, unlocked ? h('p', {}, art.title) : null);
  };

  WORLDS.forEach((world, w) => {
    const arts = ARTWORKS.filter((a) => a.world === w);
    const have = arts.filter((a) => st.isArtUnlocked(a.id)).length;
    scroll.append(h('div', { class: 'pw-gal-world' },
      h('h3', {}, world.name, h('span', {}, `${have}/6`)),
      h('div', { class: 'pw-gal-grid' }, ...arts.map((a, i) => item(a, st.isArtUnlocked(a.id) ? 144 : st.isArtHalf(a.id) ? 72 : 0, st.isArtUnlocked(a.id), `Finish levels ${w * 12 + i * 2 + 1}–${w * 12 + i * 2 + 2} to stitch this`))),
    ));
  });

  const ql = Math.min(QUILT_PATCHES, st.data.quiltLines);
  scroll.append(h('div', { class: 'pw-gal-world' },
    h('h3', {}, 'Bonus', h('span', {}, `${ql}/${QUILT_PATCHES} patches`)),
    h('div', { class: 'pw-gal-grid' }, item(QUILT, ql, quiltDone, `Every line in Endless or Daily adds a patch (${ql}/${QUILT_PATCHES})`))));

  const bar = h('div', { class: 'pw-bar' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.back() }),
    h('div', { class: 'pw-bar-title' }, h('h2', {}, 'Gallery'), null),
    h('div', { class: 'pw-bar-spacer' }));

  return { el: h('section', { class: 'pw-screen pw-gallery' }, bar, scroll), mounted() { draws.forEach((f) => f()); } };
}
