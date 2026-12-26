// "Spin an idea": a glass slot machine at the top of Ideas. Three reels (shape, colour, texture)
// spin and stop one after another; tapping one reel spins just that reel. The result can be saved as an idea
// or turned into a ChatGPT prompt for a picture of the piece.
import { h, toast, toastError } from './ui.js';
import { api } from './api.js';
import { icon } from './icons.js';
import { calm } from './motion.js';
import { store } from './store.js';

// the drum: words 34px apart round a cylinder of radius 64px, seven placed at a time
const ITEM = 34, RADIUS = 64, STEP = ITEM / RADIUS, SLOTS = 7, KEY = 'studio.spin.v1';

// [what the reel shows, how the sentence says it, colour swatch]
// Shapes are sculptural: an art piece needn't be anything useful.
export const REELS = [
  { key: 'shape', label: 'Shape', items: [
    ['Split orb', 'split orb'], ['Fold', 'folded slab'], ['Coil tower', 'coiled tower'], ['Spiral', 'rising spiral'],
    ['Pebble', 'smooth pebble form'], ['Open arch', 'open arch'], ['Stack', 'stack of stones'], ['Torn edge', 'torn-edged slab'],
    ['Ripple', 'rippling wave form'], ['Ring', 'hollow ring'], ['Moon jar', 'moon jar'], ['Shell', 'open shell form'],
    ['Twist', 'twisted column'], ['Bud', 'pinched bud form']] },
  { key: 'colour', label: 'Colour', items: [
    ['Celadon', 'celadon', '#8DB89F'], ['Tenmoku', 'tenmoku brown', '#5A3A22'], ['Ash', 'ash white', '#E9E4D8'], ['Cobalt', 'cobalt blue', '#2F4FA8'],
    ['Rust red', 'rust red', '#A9472E'], ['Shino', 'shino orange', '#E8B58A'], ['Amber', 'honey amber', '#C98A2E'], ['Black', 'matte black', '#2B2B2B'],
    ['Teal', 'turquoise', '#3FA7A0'], ['Oat', 'speckled oatmeal', '#D9CBB0'], ['Oxblood', 'oxblood red', '#7E2424'], ['Sage', 'sage green', '#9AAE8C']] },
  { key: 'texture', label: 'Texture', items: [
    ['Fluting', 'carved fluting'], ['Sgraffito', 'sgraffito lines'], ['Crackle', 'crackle'], ['Slip trail', 'slip trailing'],
    ['Wax dots', 'wax resist dots'], ['Combed', 'combed lines'], ['Faceted', 'cut facets'], ['Dimpled', 'thumb dimples'],
    ['Stamped', 'stamped patterns'], ['Burnished', 'a burnished skin'], ['Inlay', 'mishima inlay'], ['Brushed', 'loose brushwork']] },
];

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
// always starts closed; only the last combination is remembered
const st = Object.assign({ idx: [0, 0, 0] }, load(), { open: false });
st.idx = REELS.map((r, i) => ((st.idx?.[i] ?? 0) % r.items.length + r.items.length) % r.items.length);
let keepOpen = false;
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ idx: st.idx })); } catch {} };

const pick = () => REELS.map((r, i) => r.items[st.idx[i]]);
const article = (w) => (/^[aeiou]/i.test(w) ? 'An' : 'A');
export const sentence = (c = pick()) => `${article(c[0][1])} ${c[0][1]} in ${c[1][1]}, with ${c[2][1]}.`;

export function spinPrompt(c = pick()) {
  return [
    `I'm a ceramic artist. Make one photorealistic image of a handmade ceramic art piece: ${article(c[0][1]).toLowerCase()} ${c[0][1]}, glazed in ${c[1][1]}, with ${c[2][1]}.`,
    '',
    "It's a sculptural piece, not a functional object, so let the form be abstract and expressive. It should still be something that can really be built by hand and fired in a kiln.",
    '',
    'Make it look like a real photograph: stoneware or porcelain with visible making marks, glaze that pools and breaks over edges the way real glaze does, a little raw clay showing, soft natural light, a plain background, three-quarter view. No text in the image.',
    '',
    'Below the image, write three short lines: how to build the form, how to make the texture, and how to get the glaze.',
  ].join('\n');
}

export function spinner() {
  // closed every time you land on Ideas; saving an idea redraws the tab, and then it stays open
  st.open = keepOpen; keepOpen = false;
  let spinning = 0;
  // Each reel is a drum, like the iPhone's time picker: the words sit round a cylinder, so the ones above
  // and below the middle turn away, squashing and fading towards the edges. A handful of word slots are
  // placed round the drum for the current position on every frame; the position itself has no end.
  const reels = REELS.map((r, i) => {
    const drum = h('span', { class: 'spin-drum' });
    const slots = Array.from({ length: SLOTS }, () => {
      const dot = h('i', { class: 'spin-dot' }), name = h('span');
      const el = h('span', { class: 'spin-item' }, dot, name);
      drum.append(el);
      return { el, dot, name, shown: null };
    });
    const win = h('button', { type: 'button', class: 'spin-win' },
      h('span', { class: 'spin-mask', 'aria-hidden': 'true' }, drum),
      h('span', { class: 'spin-gloss', 'aria-hidden': 'true' }),
      h('span', { class: 'spin-slot', 'aria-hidden': 'true' }));
    const col = h('div', { class: 'spin-reel' }, win);
    const box = h('div', { class: 'spin-col', dataset: { k: r.key } }, col);
    const len = r.items.length;
    const R = { r, i, win, col, box, pos: st.idx[i] };
    R.draw = () => {
      const base = Math.round(R.pos), half = (SLOTS - 1) / 2;
      slots.forEach((sl, j) => {
        const n = base + j - half, a = (n - R.pos) * STEP;   // its angle round the drum
        if (Math.abs(a) >= Math.PI / 2) { sl.el.style.visibility = 'hidden'; return; }
        const k = ((n % len) + len) % len;
        if (sl.shown !== k) {
          const it = r.items[k]; sl.shown = k;
          sl.name.textContent = it[0];
          sl.dot.style.display = it[2] ? '' : 'none'; if (it[2]) sl.dot.style.background = it[2];
        }
        sl.el.style.visibility = '';
        sl.el.style.transform = `rotateX(${-a}rad) translateZ(${RADIUS}px)`;
        sl.el.style.opacity = String(Math.max(0, Math.cos(a)) ** 1.6);
      });
    };
    R.label = () => win.setAttribute('aria-label', `${r.label}: ${r.items[st.idx[i]][0]}. Drag to choose, or tap to spin just this one.`);

    // Drag it like the iPhone's alarm picker: the drum follows the finger, a flick carries on and slows,
    // and it always comes to rest on a word. A tap (no real movement) spins just this reel.
    const settle = (target, ms) => {
      const from = R.pos, t0 = performance.now(); R.busy = true;
      const step = (now) => {
        const t = Math.min(1, (now - t0) / ms), e = 1 - (1 - t) ** 3;
        R.pos = from + (target - from) * e; R.draw();
        if (t < 1) { R.raf = requestAnimationFrame(step); return; }
        st.idx[i] = ((target % len) + len) % len; R.pos = st.idx[i]; R.draw();
        R.busy = false; keep(); R.label(); paintResult(true);
      };
      R.raf = requestAnimationFrame(step);
    };
    let drag = null;
    win.addEventListener('pointerdown', (e) => {
      if (R.busy && !R.raf) return;              // a full spin is running: let it land
      cancelAnimationFrame(R.raf); R.raf = 0; R.busy = false;
      drag = { id: e.pointerId, y: e.clientY, pos: R.pos, moved: false, last: Math.round(R.pos), trail: [[e.timeStamp, e.clientY]] };
      win.setPointerCapture?.(e.pointerId);
    });
    win.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dy) < 5) return;
      drag.moved = true;
      R.pos = drag.pos - dy / ITEM; R.draw();
      drag.trail.push([e.timeStamp, e.clientY]); if (drag.trail.length > 6) drag.trail.shift();
      const now = Math.round(R.pos);
      if (now !== drag.last) { drag.last = now; try { navigator.vibrate?.(4); } catch {} }   // a small tick per word (Android)
    });
    const release = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (!d.moved) { if (e.type === 'pointerup' && !spinning) spin([i]); else settle(Math.round(R.pos), 200); return; }
      const [t0, y0] = d.trail[0], [t1, y1] = d.trail[d.trail.length - 1];
      const v = t1 - t0 > 0 && e.timeStamp - t1 < 90 ? -(y1 - y0) / ITEM / (t1 - t0) : 0;   // words per ms
      const throwTo = R.pos + Math.max(-1.5 * len, Math.min(1.5 * len, v * 260));
      const target = Math.round(throwTo);
      settle(target, Math.min(1100, 240 + Math.abs(target - R.pos) * 55));
    };
    win.addEventListener('pointerup', release);
    win.addEventListener('pointercancel', release);
    // keyboard: Enter or Space spins it, the arrow keys step one word
    win.addEventListener('click', (e) => { if (e.detail === 0 && !R.busy) spin([i]); });
    win.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault(); if (R.busy && !R.raf) return;
      cancelAnimationFrame(R.raf); settle(Math.round(R.pos) + (e.key === 'ArrowDown' ? 1 : -1), 220);
    });
    R.draw();
    R.label();
    return R;
  });

  // ---- the result, read as one sentence
  const text = h('p', { class: 'spin-text', 'aria-live': 'polite' });
  function paintResult(landed) {
    const busy = spinning > 0;
    text.classList.toggle('busy', busy);
    const c = pick();
    if (busy) return;
    text.replaceChildren(`${article(c[0][1])} `, h('b', { class: 's' }, c[0][1]), ' in ', h('b', { class: 'c' }, c[1][1]), ', with ', h('b', { class: 't' }, c[2][1]), '.');
    if (landed && !calm()) text.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3,1.3,.5,1)' });
  }

  function spin(which) {
    const quiet = calm();
    let k = 0;
    which.forEach((i) => {
      const R = reels[i];
      if (R.busy) return;
      const len = R.r.items.length, step = 1 + Math.floor(Math.random() * (len - 1));
      st.idx[i] = (st.idx[i] + step) % len;
      if (quiet) { R.pos = st.idx[i]; R.draw(); return; }
      // Runs forward a few turns to just past its stop, then eases back into place: a small fixed
      // settle whatever the distance. Each reel stops a little after the one before.
      const ms = 1300 + k * 420, from = R.pos, to = R.pos + (4 + k) * len + step, over = 0.18;
      R.busy = true; spinning++;
      const t0 = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / ms);
        if (t < 0.86) { const u = t / 0.86; R.pos = from + (to + over - from) * (1 - (1 - u) ** 3); }
        else { const u = (t - 0.86) / 0.14; R.pos = to + over * (1 - (u * u * (3 - 2 * u))); }
        R.draw();
        if (t < 1) { requestAnimationFrame(tick); return; }
        R.pos = st.idx[i]; R.draw();
        R.busy = false; spinning--;
        R.label();
        if (!spinning) { go.disabled = false; go.removeAttribute('aria-label'); paintResult(true); }
      };
      requestAnimationFrame(tick);
      k++;
    });
    keep();
    if (!k) { reels.forEach((R) => R.label()); paintResult(true); return; }
    go.disabled = true; go.setAttribute('aria-label', 'Spinning');
    paintResult();
  }

  // ---- actions
  const goTxt = h('span', null, 'Spin');
  const go = h('button', { type: 'button', class: 'spin-go', onclick: () => spin([0, 1, 2]) }, icon('spin'), goTxt);
  // Phones: the share sheet, where ChatGPT appears as an app and gets the prompt straight away
  // (a link to chatgpt.com would open the website instead). Computers: copy it and open the website.
  const vis = h('button', { type: 'button', class: 'spin-btn vis', onclick: async () => {
    const prompt = spinPrompt();
    const copied = navigator.clipboard?.writeText(prompt).then(() => true, () => false) ?? Promise.resolve(false);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ text: prompt }); }
      catch (e) { if (e?.name !== 'AbortError') toastError(e); return; }
      if (await copied) toast('In ChatGPT, send the prompt. It’s also copied if you need to paste it.', { show: true });
      return;
    }
    window.open('https://chatgpt.com/', '_blank', 'noopener');
    copied.then((ok) => toast(ok ? 'Prompt copied. Paste it in ChatGPT and send.' : 'Couldn’t copy the prompt. Try again.', { show: true, error: !ok }));
  } }, icon('sparkle'), h('span', null, 'Visualise'));
  const save = h('button', { type: 'button', class: 'spin-btn save', onclick: async () => {
    const c = pick();
    save.disabled = true;
    try {
      await api.save('notes', { title: sentence(c), body: `Shape: ${c[0][0]}\nColour: ${c[1][0]}\nTexture: ${c[2][0]}\n\nFrom Spin an idea.` });
      toast('Saved to your ideas');
      keepOpen = st.open;
      store.changed();
    } catch (e) { toastError(e); }
    save.disabled = false;
  } }, icon('bookmark'), h('span', null, 'Save'));

  // ---- head (the thin bar) and body
  const chev = h('span', { class: 'spin-chev', 'aria-hidden': 'true' }, icon('down'));
  const body = h('div', { class: 'spin-body' + (st.open ? '' : ' hidden') },
    h('div', { class: 'spin-reels' }, reels.map((R) => R.box)),
    text, h('div', { class: 'spin-acts' }, go, vis, save));
  // Opening and closing: the page's layout changes once. What moves is drawn separately: the glass plate
  // behind the panel (laid out on its own, so growing it touches nothing else) grows or shrinks to the
  // panel's edge, what's below slides with it, and the reels fade in after the edge or out before it.
  const D = 440, EASE = 'cubic-bezier(.32,.72,0,1)';
  let running = [];
  function move(open) {
    running.forEach((a) => a.cancel()); running = [];
    wrap.querySelector('.spin-panel').style.height = '';
    const panel = wrap.querySelector('.spin-panel'), plate = wrap.querySelector('.spin-plate');
    const below = []; for (let n = wrap.nextElementSibling; n; n = n.nextElementSibling) below.push(n);
    if (calm()) { body.classList.toggle('hidden', !open); return; }
    body.classList.remove('hidden');
    const full = panel.offsetHeight, shut = head.offsetHeight, gap = full - shut;   // the reels' part of the panel
    if (gap <= 0) { body.classList.toggle('hidden', !open); return; }
    const [a, b] = open ? [gap, 0] : [0, gap];
    const o = { duration: D, easing: EASE, fill: 'both' };
    wrap.classList.add('moving');
    const bh = body.offsetHeight;
    panel.style.height = `${full}px`;   // its place on the page holds still; only what's drawn inside moves
    running = [
      plate.animate([{ height: `${full - a}px` }, { height: `${full - b}px` }], o),
      clipBox.animate([{ height: `${bh - a}px` }, { height: `${bh - b}px` }], o),
      body.animate(open ? [{ opacity: 0, transform: 'translate3d(0,-10px,0)' }, { opacity: 1, transform: 'none' }]
        : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate3d(0,-10px,0)' }], o),
      ...below.map((n) => n.animate([{ transform: `translate3d(0,${-a}px,0)` }, { transform: `translate3d(0,${-b}px,0)` }], o)),
    ];
    const mine = running;
    running[0].onfinish = () => {
      if (mine !== running) return;
      if (!open) body.classList.add('hidden');
      panel.style.height = '';
      running.forEach((x) => x.cancel()); running = [];
      wrap.classList.remove('moving');
    };
  }
  const clipBox = h('div', { class: 'spin-clip' }, body);   // the reels' part shows only inside the glass as it moves
  const head = h('button', { type: 'button', class: 'spin-head', 'aria-expanded': String(st.open), onclick: () => {
    st.open = !st.open; keep();
    head.setAttribute('aria-expanded', String(st.open));
    wrap.classList.toggle('open', st.open);
    move(st.open);
    paintResult();
  } },
    h('span', { class: 'spin-ic', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
    h('span', { class: 'spin-tt' }, h('b', null, 'Spin an idea')), chev);
  const wrap = h('section', { class: 'idea-spin' + (st.open ? ' open' : '') },
    h('div', { class: 'spin-glow', 'aria-hidden': 'true' }, h('i', { class: 'g1' }), h('i', { class: 'g2' }), h('i', { class: 'g3' }), h('i', { class: 'g4' }), h('i', { class: 'g5' })),
    h('div', { class: 'spin-panel' }, h('div', { class: 'spin-plate', 'aria-hidden': 'true' }), head, clipBox));
  paintResult();
  return wrap;
}
