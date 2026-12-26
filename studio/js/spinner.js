// "Spin an idea": a glass slot machine at the top of Ideas. Three reels (shape, colour, texture)
// spin and stop one after another; any reel can be locked. The result can be saved as an idea
// or turned into a ChatGPT prompt for a picture of the piece.
import { h, toast, toastError } from './ui.js';
import { api } from './api.js';
import { icon } from './icons.js';
import { fold, calm } from './motion.js';
import { store } from './store.js';

const ROW = 44, LOOPS = 12, KEY = 'studio.spin.v1';

// [what the reel shows, how the sentence says it, colour swatch]
// Shapes are sculptural: an art piece needn't be anything useful.
export const REELS = [
  { key: 'shape', label: 'Shape', items: [
    ['Split orb', 'split orb'], ['Folded slab', 'folded slab'], ['Coil tower', 'coiled tower'], ['Spiral', 'rising spiral'],
    ['Pebble', 'smooth pebble form'], ['Open arch', 'open arch'], ['Stack', 'stack of stones'], ['Torn edge', 'torn-edged slab'],
    ['Ripple', 'rippling wave form'], ['Ring', 'hollow ring'], ['Moon jar', 'moon jar'], ['Shell', 'open shell form'],
    ['Twist', 'twisted column'], ['Pinched bud', 'pinched bud form']] },
  { key: 'colour', label: 'Colour', items: [
    ['Celadon', 'celadon', '#8DB89F'], ['Tenmoku', 'tenmoku brown', '#5A3A22'], ['Ash white', 'ash white', '#E9E4D8'], ['Cobalt', 'cobalt blue', '#2F4FA8'],
    ['Rust red', 'rust red', '#A9472E'], ['Shino', 'shino orange', '#E8B58A'], ['Amber', 'honey amber', '#C98A2E'], ['Matte black', 'matte black', '#2B2B2B'],
    ['Turquoise', 'turquoise', '#3FA7A0'], ['Oatmeal', 'speckled oatmeal', '#D9CBB0'], ['Oxblood', 'oxblood red', '#7E2424'], ['Sage', 'sage green', '#9AAE8C']] },
  { key: 'texture', label: 'Texture', items: [
    ['Fluting', 'carved fluting'], ['Sgraffito', 'sgraffito lines'], ['Crackle', 'crackle'], ['Slip trail', 'slip trailing'],
    ['Wax dots', 'wax resist dots'], ['Combed', 'combed lines'], ['Faceted', 'cut facets'], ['Dimpled', 'thumb dimples'],
    ['Stamped', 'stamped patterns'], ['Burnished', 'a burnished skin'], ['Inlay', 'mishima inlay'], ['Brushwork', 'loose brushwork']] },
];

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const st = Object.assign({ open: false, idx: [0, 0, 0], locked: [false, false, false] }, load());
st.idx = REELS.map((r, i) => ((st.idx?.[i] ?? 0) % r.items.length + r.items.length) % r.items.length);
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ open: st.open, idx: st.idx, locked: st.locked })); } catch {} };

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

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const LOCK_OPEN = '<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>';
const LOCK_SHUT = '<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>';
const raw = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

export function spinner() {
  let spinning = 0;
  const reels = REELS.map((r, i) => {
    const strip = h('div', { class: 'spin-strip' });
    for (let l = 0; l < LOOPS; l++) r.items.forEach((it) => strip.append(h('span', { class: 'spin-item' },
      it[2] ? h('i', { class: 'spin-dot', style: { background: it[2] } }) : null, it[0])));
    const win = h('button', { type: 'button', class: 'spin-win' },
      h('span', { class: 'spin-slot', 'aria-hidden': 'true' }),
      h('span', { class: 'spin-mask', 'aria-hidden': 'true' }, strip),
      h('span', { class: 'spin-gloss', 'aria-hidden': 'true' }));
    const knob = h('span', { class: 'spin-knob' });
    const lockTxt = h('span');
    const lock = h('button', { type: 'button', class: 'spin-lock' }, knob, lockTxt);
    const col = h('div', { class: 'spin-reel' }, win, lock);
    const box = h('div', { class: 'spin-col', dataset: { k: r.key } }, h('div', { class: 'spin-label' }, r.label), col);
    const R = { r, i, strip, win, lock, knob, lockTxt, col, box, pos: r.items.length * 2 + st.idx[i] };
    const place = (animate, ms) => {
      strip.style.transition = animate ? `transform ${ms}ms cubic-bezier(.12,.72,.22,1.06)` : 'none';
      strip.style.transform = `translateY(${-(R.pos - 1) * ROW + 2}px)`;
    };
    R.place = place;
    R.paintLock = () => {
      const on = st.locked[i];
      col.classList.toggle('locked', on);
      lock.setAttribute('aria-pressed', String(on));
      lock.setAttribute('aria-label', on ? `Unlock ${r.label.toLowerCase()}` : `Lock ${r.label.toLowerCase()} so it stays`);
      knob.replaceChildren(raw(svg(on ? LOCK_SHUT : LOCK_OPEN)));
      lockTxt.textContent = on ? 'Locked' : 'Lock';
      win.setAttribute('aria-label', `${r.label}: ${r.items[st.idx[i]][0]}.${on ? ' Locked.' : ' Tap to spin this reel.'}`);
    };
    lock.onclick = () => { st.locked[i] = !st.locked[i]; keep(); R.paintLock(); paintResult(); };
    win.onclick = () => { if (!R.busy && !st.locked[i]) spin([i]); };
    place(false);
    R.paintLock();
    return R;
  });

  // ---- result card
  const label = h('span', { class: 'spin-rk' });
  const note = h('span', { class: 'spin-note' });
  const text = h('p', { class: 'spin-text' });
  const shim = h('div', { class: 'spin-shim', 'aria-hidden': 'true' }, h('span', null, h('i', { class: 'a' }), h('i', { class: 'b' })), h('i', { class: 'c' }));
  const card = h('div', { class: 'spin-result', 'aria-live': 'polite' }, h('div', { class: 'spin-rhead' }, label, note), shim, text);
  function paintResult(landed) {
    const busy = spinning > 0;
    card.classList.toggle('busy', busy);
    label.textContent = busy ? 'Spinning…' : 'Your idea';
    const kept = REELS.filter((r, i) => st.locked[i]).map((r) => r.label.toLowerCase());
    note.textContent = !busy && kept.length ? `Keeping ${kept.join(' and ')}` : '';
    if (busy) return;
    const c = pick();
    text.replaceChildren(`${article(c[0][1])} `, h('span', { class: 'spin-chip s' }, c[0][1]), ' in ', h('span', { class: 'spin-chip c' }, c[1][1]), ', with ', h('span', { class: 'spin-chip t' }, c[2][1]));
    if (landed && !calm()) text.animate([{ opacity: 0, transform: 'translateY(6px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    sub.textContent = st.open ? 'Shape, colour and texture' : `Last: ${c[0][0]}, ${c[1][0]}, ${c[2][0]}`;
  }

  function spin(which) {
    const quiet = calm();
    let k = 0;
    which.forEach((i) => {
      const R = reels[i];
      if (st.locked[i] || R.busy) return;
      const len = R.r.items.length, step = 1 + Math.floor(Math.random() * (len - 1));
      st.idx[i] = (st.idx[i] + step) % len;
      if (quiet) { R.pos = len * 2 + st.idx[i]; R.place(false); return; }
      const ms = 1300 + k * 420;
      R.pos = len * 2 + (R.pos % len) + (5 + k * 2) * len + step;
      R.busy = true; spinning++;
      R.strip.classList.add('blur');
      R.place(true, ms);
      setTimeout(() => R.strip.classList.remove('blur'), ms - 380);
      setTimeout(() => {
        R.pos = len * 2 + st.idx[i]; R.place(false); R.busy = false; spinning--;
        R.paintLock();
        if (!spinning) { go.disabled = false; goTxt.textContent = 'Spin'; paintResult(true); }
      }, ms + 60);
      k++;
    });
    keep();
    if (!k) { reels.forEach((R) => R.paintLock()); paintResult(true); return; }
    go.disabled = true; goTxt.textContent = 'Spinning';
    paintResult();
  }

  // ---- actions
  const goTxt = h('span', null, 'Spin');
  const go = h('button', { type: 'button', class: 'spin-go', onclick: () => {
    if (st.locked.every(Boolean)) { toast('Everything is locked. Unlock a reel to spin it.'); return; }
    spin([0, 1, 2]);
  } }, icon('spin'), goTxt);
  const vis = h('button', { type: 'button', class: 'spin-btn vis', onclick: () => {
    const prompt = spinPrompt();
    // copy and open inside the tap, before anything is awaited
    const copied = navigator.clipboard?.writeText(prompt).then(() => true, () => false) ?? Promise.resolve(false);
    window.open('https://chatgpt.com/', '_blank', 'noopener');
    copied.then((ok) => toast(ok ? 'Prompt copied. Paste it in ChatGPT and send.' : 'Couldn’t copy the prompt. Try again.', { show: true, error: !ok }));
  } }, icon('sparkle'), 'Visualise');
  const save = h('button', { type: 'button', class: 'spin-btn save', onclick: async () => {
    const c = pick();
    save.disabled = true;
    try {
      await api.save('notes', { title: sentence(c), body: `Shape: ${c[0][0]}\nColour: ${c[1][0]}\nTexture: ${c[2][0]}\n\nFrom Spin an idea.` });
      toast('Saved to your ideas');
      store.changed();
    } catch (e) { toastError(e); }
    save.disabled = false;
  } }, icon('bookmark'), 'Save');

  // ---- head (the thin bar) and body
  const sub = h('span', { class: 'spin-sub' });
  const chev = h('span', { class: 'spin-chev', 'aria-hidden': 'true' }, icon('down'));
  const body = h('div', { class: 'spin-body' + (st.open ? '' : ' hidden') },
    h('div', { class: 'spin-reels' }, reels.map((R) => R.box)),
    card, go, h('div', { class: 'spin-acts' }, vis, save));
  const head = h('button', { type: 'button', class: 'spin-head', 'aria-expanded': String(st.open), onclick: () => {
    st.open = !st.open; keep();
    head.setAttribute('aria-expanded', String(st.open));
    wrap.classList.toggle('open', st.open);
    fold(body, st.open);
    paintResult();
  } },
    h('span', { class: 'spin-ic', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
    h('span', { class: 'spin-tt' }, h('b', null, 'Spin an idea'), sub), chev);
  const wrap = h('section', { class: 'idea-spin' + (st.open ? ' open' : '') },
    h('div', { class: 'spin-glow', 'aria-hidden': 'true' }, h('i', { class: 'g1' }), h('i', { class: 'g2' }), h('i', { class: 'g3' }), h('i', { class: 'g4' }), h('i', { class: 'g5' })),
    h('div', { class: 'spin-panel' }, head, body));
  paintResult();
  return wrap;
}
