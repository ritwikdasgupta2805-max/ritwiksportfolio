// Today's background takes its colour from the day's inspiration piece.
// We look at a small copy of the museum photo, ignore the studio backdrop around
// the piece, and use the piece's own dominant colour. Text on it is pure white
// or pure black, whichever reads better. The colour is remembered per piece so
// it appears instantly on the next visit.

import { h } from './ui.js';

const KEY = 'studio.backdrop.v1';
let el = null, originalTheme;

const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const toneFor = (rgb) => { const L = lum(rgb); return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? 'dark' : 'light'; };
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const hue = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, s, l];
}
function hslToRgb([hh, s, l]) {
  const k = (n) => (n + hh / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const shade = (rgb, dl) => { const [hh, s, l] = rgbToHsl(rgb); return hslToRgb([hh, s, Math.max(0, Math.min(1, l + dl))]); };

// The piece's colour: pixels in the middle of the photo that differ from the backdrop
// (taken from the photo's edges), grouped by colour; the biggest group wins.
function pieceColour(img) {
  const S = 64, cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data;
  const px = (x, y) => { const i = (y * S + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // the backdrop changes down the photo (light falls off), so judge each pixel
  // against the backdrop at its own height: the two side edges of that row
  const rowBg = [];
  for (let y = 0; y < S; y++) {
    const l = [px(0, y), px(1, y), px(2, y)], r = [px(S - 1, y), px(S - 2, y), px(S - 3, y)];
    rowBg[y] = [l, r];
  }
  const top = Array.from({ length: S }, (_, x) => px(x, 1));
  const groups = new Map();
  for (let y = Math.floor(S * 0.08); y < S * 0.96; y++) {
    for (let x = Math.floor(S * 0.1); x < S * 0.9; x++) {
      const p = px(x, y);
      if (rowBg[y].some((side) => side.some((q) => dist(p, q) < 34))) continue;   // backdrop at this height
      if (dist(p, top[x]) < 26) continue;
      const [hh, s, l] = rgbToHsl(p);
      if (l > 0.96) continue;                          // hard highlight
      const key = s < 0.14 ? `n${Math.round(l * 6)}` : `${Math.round(hh / 20)}-${Math.round(l * 4)}`;
      const gr = groups.get(key) || { n: 0, r: 0, g: 0, b: 0, w: 0 };
      const w = 1 + s * 3;                              // a glaze's colour beats grey shading
      gr.n++; gr.w += w; gr.r += p[0] * w; gr.g += p[1] * w; gr.b += p[2] * w;
      groups.set(key, gr);
    }
  }
  let best = null;
  for (const gr of groups.values()) if (!best || gr.w > best.w) best = gr;
  if (!best || best.n < 12) return null;
  return [best.r / best.w, best.g / best.w, best.b / best.w];
}

function remembered(id) { try { return JSON.parse(localStorage.getItem(KEY) || '{}')[id] || null; } catch { return null; } }
function remember(id, rgb) {
  try { const all = JSON.parse(localStorage.getItem(KEY) || '{}'); all[id] = rgb.map(Math.round); localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* ignore */ }
}

function setThemeColour(c) {
  const m = document.querySelector('meta[name="theme-color"]');
  if (!m) return;
  if (originalTheme === undefined) originalTheme = m.content;
  m.content = c ?? originalTheme;
}

function paint(rgb) {
  const dull = Math.max(...rgb) - Math.min(...rgb) < 30;   // a greyish piece gives a plain white page, never a grey one
  if (dull) rgb = [255, 255, 255];
  el.classList.toggle('plain', dull);
  const top = toHex(dull ? rgb : shade(rgb, 0.07)), mid = toHex(rgb), bottom = toHex(dull ? rgb : shade(rgb, -0.08));
  el.style.setProperty('--bd-top', top);
  el.style.setProperty('--bd-mid', mid);
  el.style.setProperty('--bd-bottom', bottom);
  document.body.dataset.skyTone = toneFor(rgb);
  setThemeColour(top);
  el.classList.add('on');
}

// piece: { id, image } from pieceOfTheDay
export function mountBackdrop(piece) {
  if (!el) {
    // two soft pools of light at different depths; they drift at different speeds as Today scrolls
    el = h('div', { class: 'backdrop', 'aria-hidden': 'true' }, h('i', { class: 'bd-orb a' }), h('i', { class: 'bd-orb b' }));
    document.body.prepend(el);
  }
  document.body.classList.add('has-sky');
  const known = piece.tint || remembered(piece.id);
  if (known) { paint(known); return; }
  paint([255, 255, 255]);   // white until the photo has been read
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try { const c = pieceColour(img); if (c) { remember(piece.id, c); paint(c); } } catch { /* photo not readable: stay neutral */ }
  };
  img.src = piece.image.replace('/full/!900,900/', '/full/!160,160/');
}

export function unmountBackdrop() {
  detach?.();
  document.body.classList.remove('has-sky');
  delete document.body.dataset.skyTone;
  if (originalTheme !== undefined) setThemeColour(null);
}

// ---------------------------------------------------------------- parallax on Today
// Layers move at different speeds as the page scrolls: the light behind slowest, the greeting
// sinking and fading as the cards pass over it, the day's piece shifting inside its frame.
let detach = null;
export function parallax(page) {
  detach?.();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const greet = page.querySelector('.today h1');
  let ticking = false;
  const frame = () => {
    ticking = false;
    if (!page.isConnected) { detach?.(); return; }
    const y = Math.max(0, window.scrollY), vh = innerHeight;
    if (el) {
      el.style.setProperty('--px-a', `${(-y * 0.12).toFixed(1)}px`);
      el.style.setProperty('--px-b', `${(-y * 0.32).toFixed(1)}px`);
    }
    if (greet) {
      const k = Math.min(1, y / 120);                     // gone before the cards reach it
      greet.style.transform = `translate3d(0, ${(Math.min(y, 160) * 0.22).toFixed(1)}px, 0) scale(${(1 - k * 0.05).toFixed(3)})`;
      greet.style.opacity = (1 - k).toFixed(3);
    }
    const img = page.querySelector('.dp-frame img');
    if (img) {
      const r = img.parentElement.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        const t = ((r.top + r.height / 2) - vh / 2) / vh;        // -1 … 1 across the screen
        img.style.transform = `translate3d(0, ${(t * -7).toFixed(2)}%, 0) scale(1.16)`;
      }
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  detach = () => {
    removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); detach = null;
    if (el) { el.style.removeProperty('--px-a'); el.style.removeProperty('--px-b'); }
  };
  frame();
  // the piece's photo arrives a moment later
  setTimeout(onScroll, 400);
}
