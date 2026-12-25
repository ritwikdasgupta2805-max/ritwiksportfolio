// Today's background takes its colour from the day's inspiration piece.
// We look at a small copy of the museum photo, ignore the studio backdrop around
// the piece, and use the brightest colour on it. Text on it is white,
// or black when the colour is a light one. The colour is remembered per piece so
// it appears instantly on the next visit.

import { h } from './ui.js';

const KEY = 'studio.backdrop.v2';
let el = null, originalTheme;

const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const onWhite = (rgb) => 1.05 / (lum(rgb) + 0.05);          // how clearly white text reads on a colour
const toneFor = (rgb) => (onWhite(rgb) >= 4.4 ? 'dark' : 'light');   // white text on every deeper colour, black only on light ones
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

const vivid = (p) => Math.max(...p) - Math.min(...p);
// Blues, greens and purples still read as a clear colour when they are dark; browns and ochres only turn muddy.
const cool = (p) => { const hue = rgbToHsl(p)[0]; return hue > 80 && hue < 335; };
// The piece's colour: pixels in the middle of the photo that differ from the backdrop
// (taken from the photo's edges), grouped by colour; the brightest colour wins, never an average.
export function pieceColour(img) {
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
  // group what is left by hue; how vivid a pixel is counts far more than how much of it there is
  const groups = new Map(); let seen = 0;
  for (let y = Math.floor(S * 0.06); y < S * 0.96; y++) {
    for (let x = Math.floor(S * 0.08); x < S * 0.92; x++) {
      const p = px(x, y);
      if (rowBg[y].some((side) => side.some((q) => dist(p, q) < 34)) || dist(p, top[x]) < 26) continue;   // backdrop
      seen++;
      const c = vivid(p), key = Math.round(rgbToHsl(p)[0] / 24) % 15;
      if (c < (cool(p) ? 26 : 40)) continue;                              // clay, cream, grey, black
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push([c, p]);
    }
  }
  let best = null;
  for (const list of groups.values()) {
    if (list.length < Math.max(8, seen * 0.012)) continue;   // a speck or a reflection
    list.sort((a, b) => b[0] - a[0]);
    const lead = list.slice(0, Math.max(6, Math.ceil(list.length * 0.3)));   // the brightest part of that colour, out of the shadows
    const rgb = [0, 1, 2].map((i) => lead.reduce((t, q) => t + q[1][i], 0) / lead.length);
    const score = vivid(rgb) * Math.min(1, list.length / (seen * 0.06)) ** 0.35;
    if (!best || score > best.score) best = { rgb, score };
  }
  return best && best.rgb;
}

function remembered(id) { try { return JSON.parse(localStorage.getItem(KEY) || '{}')[id] || null; } catch { return null; } }
function remember(id, rgb) {
  try { const all = JSON.parse(localStorage.getItem(KEY) || '{}'); all[id] = rgb.map(Math.round); localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* ignore */ }
}

// The browser's own bars and the area behind the page: Android reads the theme colour, Safari on newer iPhones reads the
// page's own background, so both are set. (Chrome on iPhone keeps its bar white whatever a page asks for.)
function setThemeColour(c, page = c) {
  document.documentElement.style.backgroundColor = c || ''; document.body.style.backgroundColor = page || '';
  const m = document.querySelector('meta[name="theme-color"]');
  if (!m) return;
  if (originalTheme === undefined) originalTheme = m.content;
  m.content = c || originalTheme;
}

// Museum light dims a glaze a little, so its colour is brought back up before it fills the page.
export function pageColour(rgb) {
  if (cool(rgb) ? vivid(rgb) < 34 || rgbToHsl(rgb)[1] < 0.28 : vivid(rgb) < 72) return [255, 255, 255];           // clay, cream, grey: a clean white page, never a muddy one
  const [hh, s, l] = rgbToHsl(rgb);
  let page = hslToRgb([hh, Math.min(0.95, Math.max(s, s * 1.3 + 0.04)), Math.max(0.42, Math.min(0.68, l))]);
  // a colour that is nearly deep enough for white text is deepened just until small white text is easy to read
  if (onWhite(page) >= 2.95) while (onWhite(page) < 4.75) page = shade(page, -0.01);
  return page;
}
function paint(found) {
  const rgb = pageColour(found), plain = vivid(rgb) === 0;
  el.classList.toggle('plain', plain);
  const top = toHex(plain ? rgb : shade(rgb, 0.03)), mid = toHex(rgb), bottom = toHex(plain ? rgb : shade(rgb, -0.03));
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
    // a pool of light and two long ribbons at different depths; they drift at different speeds as Today scrolls
    el = h('div', { class: 'backdrop', 'aria-hidden': 'true' }, h('i', { class: 'bd-orb a' }), h('i', { class: 'bd-wave far' }), h('i', { class: 'bd-wave near' }));
    document.body.prepend(el);
  }
  document.body.classList.add('has-sky');
  const known = piece.tint || remembered(piece.id);
  if (known) { paint(known); return; }
  paint([255, 255, 255]);   // white until the photo has been read
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try { const c = pieceColour(img); if (c) remember(piece.id, c); paint(c || [255, 255, 255]); } catch { /* photo not readable: stay neutral */ }
  };
  img.src = piece.image.replace('/full/!900,900/', '/full/!160,160/');
}

// A page opened from a coloured card wears that card's pastel and wave at the top (css/glass.css, "pages opened from a card").
const TONES = { coral: '#FFBFB2', peach: '#FFCFA1', purple: '#D6BEFF', sky: '#A8E0FF', pink: '#FFB9D5', mint: '#A6EDD0' };
const LIST_TONE = { late: 'coral', week: 'peach', next: 'purple', later: 'sky' };
const hints = new Map();                                  // the colour a project's card had, so its page opens in it at once
export const hintTone = (id, group) => hints.set(id, LIST_TONE[group]);
export const hintedTone = (id) => hints.get(id);
export function projectTone(daysLeft) { return LIST_TONE[daysLeft < 0 ? 'late' : daysLeft < 7 ? 'week' : daysLeft < 14 ? 'next' : 'later']; }
export function tonePage(page, tone) { page.dataset.tone = tone; setThemeColour(TONES[tone], '#fff'); }

export function unmountBackdrop() {
  detach?.();
  document.body.classList.remove('has-sky');
  delete document.body.dataset.skyTone;
  setThemeColour(null);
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
