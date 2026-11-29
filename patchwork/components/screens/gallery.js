import { h } from '../dom.js?v=mx26cokb';
import { ICONS } from '../icons.js?v=mx26cokb';
import { WORLDS } from '../../levels/worlds.js?v=mx26cokb';
import { ARTWORKS, QUILT } from '../../data/artworks.js?v=mx26cokb';
import { THEMES, countMask } from '../../data/reveal.js?v=mx26cokb';
import { drawArt } from '../art.js?v=mx26cokb';
import { openModal } from '../modal.js?v=mx26cokb';

// Gallery = your collection and what it unlocks: finish a world's six pictures → a colour theme.
export function GalleryScreen(app) {
  const st = app.storage;
  const draws = [];
  const scroll = h('div', { class: 'pw-gallery-scroll' });

  // ── themes ──
  const current = st.data.settings.theme || 'blip';
  const themeRow = h('div', { class: 'pw-themes', role: 'radiogroup', 'aria-label': 'Colour theme' });
  THEMES.forEach((t) => {
    const open = app.themeUnlocked(t);
    const btn = h('button', {
      class: `pw-theme${t.id === current ? ' is-on' : ''}${open ? '' : ' is-locked'}`,
      role: 'radio', 'aria-checked': String(t.id === current), 'aria-label': open ? t.name : `${t.name}, locked`,
      style: { background: t.stage },
      onclick: () => {
        if (!open) { app.fx.invalid(); app.toast(`Finish all 6 ${WORLDS[t.world].name} pictures`); return; }
        app.fx.click();
        app.applyTheme(t.id);
        themeRow.querySelectorAll('.pw-theme').forEach((b) => { b.classList.remove('is-on'); b.setAttribute('aria-checked', 'false'); });
        btn.classList.add('is-on'); btn.setAttribute('aria-checked', 'true');
      },
    });
    if (!open) btn.innerHTML = ICONS.lock;
    themeRow.append(btn);
  });
  scroll.append(h('div', { class: 'pw-gal-world' }, h('h3', {}, 'Themes'), themeRow));

  // ── pictures ──
  const item = (art, revealed, unlocked, hint) => {
    const c = h('canvas', { width: 200, height: 200 });
    draws.push(() => drawArt(c, art, revealed, { silhouette: !unlocked }));
    return h('button', {
      class: `pw-gal-item${unlocked ? '' : ' is-locked'}`,
      'aria-label': unlocked ? art.title : 'Locked picture',
      onclick: () => {
        app.fx.click();
        if (!unlocked) { app.toast(hint); return; }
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
    const theme = THEMES.find((t) => t.world === w);
    scroll.append(h('div', { class: 'pw-gal-world' },
      h('h3', {}, world.name, h('span', { class: 'pw-gal-reward' }, h('i', { style: { background: theme.stage } }), `${have}/6`)),
      h('div', { class: 'pw-gal-grid' }, ...arts.map((a, i) => item(a,
        st.isArtUnlocked(a.id) ? 144 : (st.artMaskFor(a.id) || 0),
        st.isArtUnlocked(a.id),
        `Levels ${w * 12 + i * 2 + 1}–${w * 12 + i * 2 + 2}`))),
    ));
  });

  const quiltMask = st.data.quiltMask || '';
  const q = quiltMask ? countMask(quiltMask) : 0;
  scroll.append(h('div', { class: 'pw-gal-world' },
    h('h3', {}, 'Endless', h('span', {}, `${q}/144`)),
    h('div', { class: 'pw-gal-grid' }, item(QUILT, quiltMask || 0, q >= 144, 'Clear lines in Endless or Daily'))));

  const bar = h('div', { class: 'pw-bar' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.back() }),
    h('div', { class: 'pw-bar-title' }, h('h2', {}, 'Gallery')),
    h('div', { class: 'pw-bar-spacer' }));

  return { el: h('section', { class: 'pw-screen pw-gallery' }, bar, scroll), mounted() { draws.forEach((f) => f()); } };
}
