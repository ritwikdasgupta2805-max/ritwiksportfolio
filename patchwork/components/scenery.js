// Illustrated world landscapes for the Journey map. Everything is original vector art in the
// game's sticker style: flat colours, thick ink outlines, layered terrain stacked down the card.
// Each world is built from "strips" (≈330px tall): far hills, near hills, a big feature on each
// side, and small details, so the whole card reads as one continuous landscape.

const INK = 'rgba(90, 55, 25, .38)';
const W = 400;
const STRIP = 330;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const f = (n) => Math.round(n * 10) / 10;
const ST = (w = 3) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// circles merged into one outlined blob (canopies, clouds, bushes)
function blob(circles, fill, w = 3, shade = null) {
  const outline = circles.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${ST(w)}/>`).join('');
  const inner = circles.map(([x, y, r]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r - w / 2)}" fill="${fill}"/>`).join('');
  const hi = shade ? circles.slice(0, 2).map(([x, y, r]) => `<circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.35)}" fill="${shade}"/>`).join('') : '';
  return outline + inner + hi;
}

// a rolling band of terrain from y, filled down past the strip so layers stack
function hills(y, fill, amp, seed, w = 3) {
  const r = rng(seed);
  let d = `M -20 ${f(y)}`;
  let x = -20;
  while (x < W + 20) {
    const nx = x + 90 + r() * 70;
    const cy = y - amp * (0.4 + r() * 0.8);
    d += ` Q ${f((x + nx) / 2)} ${f(cy)} ${f(nx)} ${f(y + (r() - 0.5) * amp * 0.5)}`;
    x = nx;
  }
  d += ` L ${W + 20} ${f(y + 700)} L -20 ${f(y + 700)} Z`;
  return `<path d="${d}" fill="${fill}" ${ST(w)}/>`;
}

// ── shared props ────────────────────────────────────────────────
const cloud = (x, y, s = 1, fill = '#FFFFFF') => blob([[x - 22 * s, y + 4 * s, 16 * s], [x, y - 8 * s, 22 * s], [x + 24 * s, y + 2 * s, 17 * s], [x + 6 * s, y + 10 * s, 15 * s]], fill, 3);
const sun = (x, y, s = 1) => {
  let rays = '';
  for (let i = 0; i < 10; i++) rays += `<rect x="${f(x - 4 * s)}" y="${f(y - 50 * s)}" width="${f(8 * s)}" height="${f(16 * s)}" rx="${f(4 * s)}" fill="#FFC83F" ${ST(2.5)} transform="rotate(${i * 36} ${f(x)} ${f(y)})"/>`;
  return rays + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(28 * s)}" fill="#FFC83F" ${ST(3)}/><circle cx="${f(x - 9 * s)}" cy="${f(y - 9 * s)}" r="${f(8 * s)}" fill="#FFE58A"/>`;
};
const bird = (x, y, s = 1) => `<path d="M ${f(x - 10 * s)} ${f(y)} Q ${f(x - 5 * s)} ${f(y - 7 * s)} ${f(x)} ${f(y)} Q ${f(x + 5 * s)} ${f(y - 7 * s)} ${f(x + 10 * s)} ${f(y)}" fill="none" ${ST(2.5)}/>`;
const tuft = (x, y, fill) => `<path d="M ${f(x - 8)} ${f(y)} L ${f(x - 4)} ${f(y - 12)} L ${f(x)} ${f(y - 3)} L ${f(x + 4)} ${f(y - 14)} L ${f(x + 8)} ${f(y)} Z" fill="${fill}" ${ST(2.5)}/>`;
const rock = (x, y, s = 1, fill = '#B9B4C9') => `<path d="M ${f(x - 22 * s)} ${f(y)} Q ${f(x - 20 * s)} ${f(y - 22 * s)} ${f(x - 2 * s)} ${f(y - 24 * s)} Q ${f(x + 20 * s)} ${f(y - 22 * s)} ${f(x + 24 * s)} ${f(y)} Z" fill="${fill}" ${ST(3)}/><path d="M ${f(x - 8 * s)} ${f(y - 16 * s)} q ${f(6 * s)} ${f(-4 * s)} ${f(12 * s)} 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`;
const flower = (x, y, petal, s = 1) => {
  let p = `<path d="M ${f(x)} ${f(y)} L ${f(x)} ${f(y - 16 * s)}" stroke="${INK}" stroke-width="3"/>`;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    p += `<circle cx="${f(x + Math.cos(a) * 6 * s)}" cy="${f(y - 20 * s + Math.sin(a) * 6 * s)}" r="${f(5 * s)}" fill="${petal}" ${ST(2)}/>`;
  }
  return p + `<circle cx="${f(x)}" cy="${f(y - 20 * s)}" r="${f(4 * s)}" fill="#FFC83F" ${ST(2)}/>`;
};
const star = (x, y, r, fill = '#FFE58A') => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    d += `${i ? 'L' : 'M'} ${f(x + Math.cos(a) * rr)} ${f(y + Math.sin(a) * rr)} `;
  }
  return `<path d="${d}Z" fill="${fill}" ${ST(2.5)}/>`;
};
const sparkle = (x, y, r, fill = '#FFFFFF') => `<path d="M ${f(x)} ${f(y - r)} Q ${f(x + r * 0.15)} ${f(y - r * 0.15)} ${f(x + r)} ${f(y)} Q ${f(x + r * 0.15)} ${f(y + r * 0.15)} ${f(x)} ${f(y + r)} Q ${f(x - r * 0.15)} ${f(y + r * 0.15)} ${f(x - r)} ${f(y)} Q ${f(x - r * 0.15)} ${f(y - r * 0.15)} ${f(x)} ${f(y - r)} Z" fill="${fill}"/>`;

// ── SUNNY GARDEN ────────────────────────────────────────────────
const leafyTree = (x, y, s, leaf, dark) =>
  `<path d="M ${f(x - 7 * s)} ${f(y)} L ${f(x - 5 * s)} ${f(y - 42 * s)} L ${f(x + 5 * s)} ${f(y - 42 * s)} L ${f(x + 7 * s)} ${f(y)} Z" fill="#9A5B34" ${ST(3)}/>` +
  blob([[x - 20 * s, y - 50 * s, 22 * s], [x + 20 * s, y - 52 * s, 22 * s], [x, y - 74 * s, 27 * s], [x - 4 * s, y - 46 * s, 18 * s]], leaf, 3, dark);
const bush = (x, y, s, fill, berry) => blob([[x - 14 * s, y - 8 * s, 12 * s], [x + 12 * s, y - 8 * s, 12 * s], [x, y - 16 * s, 14 * s]], fill, 3) +
  (berry ? `<circle cx="${f(x - 6 * s)}" cy="${f(y - 16 * s)}" r="${f(3 * s)}" fill="${berry}" ${ST(1.5)}/><circle cx="${f(x + 8 * s)}" cy="${f(y - 10 * s)}" r="${f(3 * s)}" fill="${berry}" ${ST(1.5)}/>` : '');
const cottage = (x, y, s) =>
  `<rect x="${f(x - 30 * s)}" y="${f(y - 44 * s)}" width="${f(60 * s)}" height="${f(44 * s)}" fill="#FFF3D6" ${ST(3)}/>` +
  `<path d="M ${f(x - 40 * s)} ${f(y - 40 * s)} L ${f(x)} ${f(y - 78 * s)} L ${f(x + 40 * s)} ${f(y - 40 * s)} Z" fill="#FF596D" ${ST(3)}/>` +
  `<rect x="${f(x + 14 * s)}" y="${f(y - 80 * s)}" width="${f(10 * s)}" height="${f(20 * s)}" fill="#9A5B34" ${ST(2.5)}/>` +
  `<rect x="${f(x - 8 * s)}" y="${f(y - 26 * s)}" width="${f(16 * s)}" height="${f(26 * s)}" rx="${f(8 * s)}" fill="#9A5B34" ${ST(2.5)}/>` +
  `<rect x="${f(x - 25 * s)}" y="${f(y - 34 * s)}" width="${f(12 * s)}" height="${f(12 * s)}" fill="#35CBEF" ${ST(2.5)}/>` +
  `<rect x="${f(x + 13 * s)}" y="${f(y - 34 * s)}" width="${f(12 * s)}" height="${f(12 * s)}" fill="#35CBEF" ${ST(2.5)}/>`;
const fence = (x, y, n) => {
  let p = `<rect x="${f(x - 4)}" y="${f(y - 18)}" width="${f(n * 16 + 4)}" height="5" fill="#FFF3D6" ${ST(2)}/>`;
  for (let i = 0; i < n; i++) p += `<path d="M ${f(x + i * 16)} ${f(y)} L ${f(x + i * 16)} ${f(y - 26)} L ${f(x + i * 16 + 5)} ${f(y - 31)} L ${f(x + i * 16 + 10)} ${f(y - 26)} L ${f(x + i * 16 + 10)} ${f(y)} Z" fill="#FFF3D6" ${ST(2)}/>`;
  return p;
};
const butterfly = (x, y, s = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(-12) scale(${s})"><ellipse cx="-7" cy="-4" rx="8" ry="10" fill="#A978F4" ${ST(2)}/><ellipse cx="7" cy="-4" rx="8" ry="10" fill="#A978F4" ${ST(2)}/><ellipse cx="-6" cy="8" rx="6" ry="6" fill="#FF8FC7" ${ST(2)}/><ellipse cx="6" cy="8" rx="6" ry="6" fill="#FF8FC7" ${ST(2)}/><rect x="-2" y="-10" width="4" height="22" rx="2" fill="${INK}"/></g>`;

function gardenStrip(y0, i, r) {
  let g = hills(y0 + 150, '#C8F08A', 46, 11 + i) + hills(y0 + 225, '#A5ED35', 40, 23 + i);
  // left feature
  const lx = 46 + r() * 20, rx = 350 - r() * 18;
  g += i % 2 === 0 ? cottage(lx + 8, y0 + 240, 0.95) + bush(lx + 52, y0 + 252, 0.8, '#7DD23A') : leafyTree(lx, y0 + 250, 1.05, '#7DD23A', '#B6F06A') + bush(lx + 40, y0 + 262, 0.75, '#5FBF2E', '#FF596D');
  g += i % 2 === 0 ? leafyTree(rx, y0 + 248, 1.1, '#5FBF2E', '#9BE35E') + leafyTree(rx - 40, y0 + 262, 0.75, '#7DD23A', '#B6F06A') : fence(rx - 52, y0 + 262, 4) + bush(rx + 14, y0 + 266, 0.85, '#5FBF2E');
  g += hills(y0 + 290, '#7DD23A', 24, 37 + i);
  for (let k = 0; k < 6; k++) {
    const x = 20 + r() * 360, y = y0 + 305 + r() * 18;
    g += k % 3 === 0 ? tuft(x, y, '#5FBF2E') : flower(x, y, ['#FF596D', '#FFFFFF', '#A978F4', '#FF9B45'][k % 4], 0.9);
  }
  if (r() > 0.4) g += butterfly(60 + r() * 280, y0 + 90 + r() * 60, 0.9);
  g += cloud(r() > 0.5 ? 70 : 330, y0 + 60 + r() * 30, 0.8);
  return g;
}

// ── OCEAN DAYS ──────────────────────────────────────────────────
function waves(y, fill, seed) {
  const r = rng(seed);
  let d = `M -20 ${f(y)}`;
  for (let x = -20; x < W + 20; x += 40) d += ` q 10 ${f(-10 - r() * 5)} 20 0 t 20 0`;
  d += ` L ${W + 20} ${f(y + 700)} L -20 ${f(y + 700)} Z`;
  let crest = '';
  for (let k = 0; k < 5; k++) { const x = 20 + r() * 360, yy = y + 30 + r() * 50; crest += `<path d="M ${f(x)} ${f(yy)} q 7 -7 14 0 t 14 0" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".85"/>`; }
  return `<path d="${d}" fill="${fill}" ${ST(3)}/>` + crest;
}
const palm = (x, y, s) => {
  let p = `<path d="M ${f(x)} ${f(y)} Q ${f(x - 6 * s)} ${f(y - 40 * s)} ${f(x + 10 * s)} ${f(y - 78 * s)}" fill="none" stroke="${INK}" stroke-width="${f(13 * s)}" stroke-linecap="round"/>` +
    `<path d="M ${f(x)} ${f(y)} Q ${f(x - 6 * s)} ${f(y - 40 * s)} ${f(x + 10 * s)} ${f(y - 78 * s)}" fill="none" stroke="#C98A52" stroke-width="${f(8 * s)}" stroke-linecap="round"/>`;
  const tx = x + 10 * s, ty = y - 80 * s;
  for (const a of [-160, -120, -60, -20, 20]) {
    const rad = (a * Math.PI) / 180, ex = tx + Math.cos(rad) * 44 * s, ey = ty + Math.sin(rad) * 30 * s + 18 * s;
    p += `<path d="M ${f(tx)} ${f(ty)} Q ${f((tx + ex) / 2)} ${f(ty - 24 * s)} ${f(ex)} ${f(ey)} Q ${f((tx + ex) / 2)} ${f(ty - 6 * s)} ${f(tx)} ${f(ty)} Z" fill="#4CC94A" ${ST(2.5)}/>`;
  }
  return p + `<circle cx="${f(tx - 4 * s)}" cy="${f(ty + 6 * s)}" r="${f(5 * s)}" fill="#9A5B34" ${ST(2)}/><circle cx="${f(tx + 6 * s)}" cy="${f(ty + 7 * s)}" r="${f(5 * s)}" fill="#9A5B34" ${ST(2)}/>`;
};
const island = (x, y, s) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(54 * s)}" ry="${f(16 * s)}" fill="#FFE3A3" ${ST(3)}/>` + palm(x - 8 * s, y - 4 * s, s);
const lighthouse = (x, y, s) =>
  rock(x, y + 6 * s, 1.6 * s, '#9C97B0') +
  `<path d="M ${f(x - 16 * s)} ${f(y - 4 * s)} L ${f(x - 11 * s)} ${f(y - 86 * s)} L ${f(x + 11 * s)} ${f(y - 86 * s)} L ${f(x + 16 * s)} ${f(y - 4 * s)} Z" fill="#FFFFFF" ${ST(3)}/>` +
  `<path d="M ${f(x - 14 * s)} ${f(y - 30 * s)} L ${f(x + 14 * s)} ${f(y - 30 * s)} L ${f(x + 13 * s)} ${f(y - 46 * s)} L ${f(x - 13 * s)} ${f(y - 46 * s)} Z" fill="#FF596D" ${ST(2.5)}/>` +
  `<path d="M ${f(x - 12 * s)} ${f(y - 62 * s)} L ${f(x + 12 * s)} ${f(y - 62 * s)} L ${f(x + 11 * s)} ${f(y - 76 * s)} L ${f(x - 11 * s)} ${f(y - 76 * s)} Z" fill="#FF596D" ${ST(2.5)}/>` +
  `<rect x="${f(x - 10 * s)}" y="${f(y - 102 * s)}" width="${f(20 * s)}" height="${f(16 * s)}" fill="#FFC83F" ${ST(2.5)}/>` +
  `<path d="M ${f(x - 14 * s)} ${f(y - 102 * s)} L ${f(x)} ${f(y - 116 * s)} L ${f(x + 14 * s)} ${f(y - 102 * s)} Z" fill="#FF596D" ${ST(2.5)}/>`;
const sailboat = (x, y, s) =>
  `<path d="M ${f(x - 30 * s)} ${f(y - 10 * s)} L ${f(x + 30 * s)} ${f(y - 10 * s)} L ${f(x + 20 * s)} ${f(y + 4 * s)} L ${f(x - 20 * s)} ${f(y + 4 * s)} Z" fill="#FF9B45" ${ST(3)}/>` +
  `<path d="M ${f(x)} ${f(y - 12 * s)} L ${f(x)} ${f(y - 62 * s)} L ${f(x + 26 * s)} ${f(y - 14 * s)} Z" fill="#FFFFFF" ${ST(3)}/>` +
  `<path d="M ${f(x - 3 * s)} ${f(y - 14 * s)} L ${f(x - 3 * s)} ${f(y - 48 * s)} L ${f(x - 22 * s)} ${f(y - 14 * s)} Z" fill="#FFE3A3" ${ST(3)}/>`;
const fish = (x, y, fill, flip) => `<g transform="translate(${f(x)} ${f(y)}) scale(${flip ? -1 : 1} 1)"><ellipse cx="0" cy="0" rx="12" ry="7" fill="${fill}" ${ST(2.5)}/><path d="M 10 0 L 20 -7 L 20 7 Z" fill="${fill}" ${ST(2.5)}/><circle cx="-6" cy="-2" r="1.8" fill="${INK}"/></g>`;
const whaleTail = (x, y) => `<path d="M ${f(x)} ${f(y)} Q ${f(x - 2)} ${f(y - 20)} ${f(x - 22)} ${f(y - 30)} Q ${f(x - 6)} ${f(y - 34)} ${f(x + 2)} ${f(y - 22)} Q ${f(x + 10)} ${f(y - 34)} ${f(x + 26)} ${f(y - 30)} Q ${f(x + 6)} ${f(y - 20)} ${f(x + 6)} ${f(y)} Z" fill="#5B8DEF" ${ST(3)}/>`;

function oceanStrip(y0, i, r) {
  let g = waves(y0 + 140, '#9BE3F7', 51 + i);
  const lx = 58 + r() * 14, rx = 340 - r() * 14;
  g += i % 2 === 0 ? lighthouse(lx, y0 + 230, 1) : island(lx + 4, y0 + 230, 1);
  g += i % 2 === 0 ? island(rx, y0 + 232, 0.95) : sailboat(rx, y0 + 224, 1.15);
  g += waves(y0 + 250, '#5FC8EC', 63 + i);
  g += fish(60 + r() * 100, y0 + 300, '#FFC83F', r() > 0.5) + fish(250 + r() * 110, y0 + 312, '#FF9B45', r() > 0.5);
  if (i % 2 === 1) g += whaleTail(200 + (r() - 0.5) * 120, y0 + 290);
  g += rock(30 + r() * 30, y0 + 322, 0.8) + rock(360 - r() * 30, y0 + 318, 0.7);
  g += cloud(r() > 0.5 ? 90 : 300, y0 + 60 + r() * 30, 0.75) + bird(150 + r() * 100, y0 + 50, 1) + bird(170 + r() * 100, y0 + 70, 0.8);
  return g;
}

// ── CANDY TOWN ──────────────────────────────────────────────────
function gumdrops(y, fill, seed) {
  const r = rng(seed);
  let d = `M -20 ${f(y)}`;
  for (let x = -20; x < W + 20;) { const w = 60 + r() * 40; d += ` a ${f(w / 2)} ${f(26 + r() * 16)} 0 0 1 ${f(w)} 0`; x += w; }
  d += ` L ${W + 40} ${f(y + 700)} L -20 ${f(y + 700)} Z`;
  let dots = '';
  for (let k = 0; k < 14; k++) dots += `<rect x="${f(r() * 400)}" y="${f(y + 6 + r() * 70)}" width="9" height="4" rx="2" fill="${['#FFFFFF', '#FFC83F', '#35CBEF', '#A978F4'][k % 4]}" transform="rotate(${Math.round(r() * 180)} ${f(r() * 400)} ${f(y + 30)})"/>`;
  return `<path d="${d}" fill="${fill}" ${ST(3)}/>` + dots;
}
const lollipop = (x, y, s, c1, c2) => `<rect x="${f(x - 3 * s)}" y="${f(y - 70 * s)}" width="${f(6 * s)}" height="${f(70 * s)}" rx="${f(3 * s)}" fill="#FFFFFF" ${ST(2.5)}/>` +
  `<circle cx="${f(x)}" cy="${f(y - 86 * s)}" r="${f(26 * s)}" fill="${c1}" ${ST(3)}/>` +
  `<path d="M ${f(x)} ${f(y - 86 * s)} m ${f(-16 * s)} 0 a ${f(16 * s)} ${f(16 * s)} 0 1 1 ${f(16 * s)} ${f(16 * s)} a ${f(10 * s)} ${f(10 * s)} 0 1 1 ${f(-10 * s)} ${f(-10 * s)}" fill="none" stroke="${c2}" stroke-width="${f(6 * s)}" stroke-linecap="round"/>`;
const cane = (x, y, s) => {
  const d = `M ${f(x)} ${f(y)} L ${f(x)} ${f(y - 70 * s)} A ${f(14 * s)} ${f(14 * s)} 0 0 1 ${f(x + 28 * s)} ${f(y - 70 * s)}`;
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(16 * s)}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#FFFFFF" stroke-width="${f(10 * s)}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#FF596D" stroke-width="${f(10 * s)}" stroke-dasharray="${f(8 * s)} ${f(8 * s)}"/>`;
};
const cupcakeHouse = (x, y, s) =>
  `<path d="M ${f(x - 34 * s)} ${f(y - 52 * s)} L ${f(x + 34 * s)} ${f(y - 52 * s)} L ${f(x + 26 * s)} ${f(y)} L ${f(x - 26 * s)} ${f(y)} Z" fill="#FFC8DE" ${ST(3)}/>` +
  [-18, -6, 6, 18].map((d) => `<path d="M ${f(x + d * s)} ${f(y - 50 * s)} L ${f(x + d * 0.8 * s)} ${f(y - 2 * s)}" stroke="${INK}" stroke-width="2" opacity=".45"/>`).join('') +
  blob([[x - 26 * s, y - 60 * s, 16 * s], [x + 26 * s, y - 60 * s, 16 * s], [x, y - 70 * s, 24 * s], [x - 10 * s, y - 88 * s, 14 * s], [x + 10 * s, y - 88 * s, 14 * s]], '#FFFFFF', 3) +
  `<circle cx="${f(x)}" cy="${f(y - 106 * s)}" r="${f(8 * s)}" fill="#FF596D" ${ST(2.5)}/>` +
  `<rect x="${f(x - 8 * s)}" y="${f(y - 24 * s)}" width="${f(16 * s)}" height="${f(24 * s)}" rx="${f(8 * s)}" fill="#A978F4" ${ST(2.5)}/>`;
const donut = (x, y, s) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(22 * s)}" fill="#E0A066" ${ST(3)}/><circle cx="${f(x)}" cy="${f(y - 2 * s)}" r="${f(19 * s)}" fill="#FF8FC7"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(7 * s)}" fill="#FFDDE2" ${ST(3)}/>` +
  [0, 1, 2, 3, 4].map((k) => `<rect x="${f(x - 14 * s + k * 7 * s)}" y="${f(y - 14 * s + (k % 2) * 18 * s)}" width="${f(6 * s)}" height="${f(2.5 * s)}" rx="1" fill="${['#FFFFFF', '#FFC83F', '#35CBEF'][k % 3]}"/>`).join('');
const gumdrop = (x, y, fill) => `<path d="M ${f(x - 14)} ${f(y)} Q ${f(x - 14)} ${f(y - 24)} ${f(x)} ${f(y - 24)} Q ${f(x + 14)} ${f(y - 24)} ${f(x + 14)} ${f(y)} Z" fill="${fill}" ${ST(2.5)}/><circle cx="${f(x - 5)}" cy="${f(y - 15)}" r="3" fill="#fff" opacity=".7"/>`;

function candyStrip(y0, i, r) {
  let g = gumdrops(y0 + 160, '#FFB7C9', 71 + i);
  const lx = 50 + r() * 16, rx = 348 - r() * 16;
  g += i % 2 === 0 ? cupcakeHouse(lx + 6, y0 + 250, 1) : lollipop(lx, y0 + 256, 1, '#35CBEF', '#FFFFFF') + lollipop(lx + 36, y0 + 262, 0.7, '#FFC83F', '#FF596D');
  g += i % 2 === 0 ? lollipop(rx, y0 + 254, 1.05, '#FF596D', '#FFFFFF') + cane(rx - 44, y0 + 262, 0.9) : cupcakeHouse(rx - 4, y0 + 252, 0.95);
  g += gumdrops(y0 + 270, '#FF8FB0', 83 + i);
  g += donut(40 + r() * 40, y0 + 312, 0.85) + gumdrop(220 + r() * 40, y0 + 318, '#A5ED35') + gumdrop(320 + r() * 30, y0 + 322, '#A978F4');
  g += cloud(r() > 0.5 ? 80 : 320, y0 + 64, 0.8, '#FFF1F6');
  return g;
}

// ── AUTUMN FOREST ───────────────────────────────────────────────
const pine = (x, y, s, fill) => `<rect x="${f(x - 5 * s)}" y="${f(y - 18 * s)}" width="${f(10 * s)}" height="${f(18 * s)}" fill="#7A4A2E" ${ST(2.5)}/>` +
  [[0, 44, 34], [-26, 36, 28], [-48, 26, 20]].map(([dy, w, hgt]) => `<path d="M ${f(x - w * s)} ${f(y - 16 * s + dy * s)} L ${f(x)} ${f(y - 16 * s + dy * s - hgt * 1.6 * s)} L ${f(x + w * s)} ${f(y - 16 * s + dy * s)} Z" fill="${fill}" ${ST(3)}/>`).join('');
const mushroom = (x, y, s) => `<rect x="${f(x - 7 * s)}" y="${f(y - 20 * s)}" width="${f(14 * s)}" height="${f(20 * s)}" rx="${f(5 * s)}" fill="#FFF3D6" ${ST(2.5)}/><path d="M ${f(x - 22 * s)} ${f(y - 18 * s)} Q ${f(x)} ${f(y - 48 * s)} ${f(x + 22 * s)} ${f(y - 18 * s)} Z" fill="#FF596D" ${ST(3)}/><circle cx="${f(x - 8 * s)}" cy="${f(y - 28 * s)}" r="${f(3.5 * s)}" fill="#fff"/><circle cx="${f(x + 7 * s)}" cy="${f(y - 31 * s)}" r="${f(3 * s)}" fill="#fff"/>`;
const pumpkin = (x, y, s) => `<ellipse cx="${f(x - 9 * s)}" cy="${f(y - 12 * s)}" rx="${f(11 * s)}" ry="${f(12 * s)}" fill="#FF9B45" ${ST(2.5)}/><ellipse cx="${f(x + 9 * s)}" cy="${f(y - 12 * s)}" rx="${f(11 * s)}" ry="${f(12 * s)}" fill="#FF9B45" ${ST(2.5)}/><ellipse cx="${f(x)}" cy="${f(y - 12 * s)}" rx="${f(10 * s)}" ry="${f(13 * s)}" fill="#FFAE5E" ${ST(2.5)}/><rect x="${f(x - 2 * s)}" y="${f(y - 30 * s)}" width="${f(4 * s)}" height="${f(8 * s)}" fill="#4C8C2B" ${ST(2)}/>`;
const leaf = (x, y, a, fill) => `<path d="M 0 -7 Q 6 0 0 7 Q -6 0 0 -7 Z" fill="${fill}" ${ST(2)} transform="translate(${f(x)} ${f(y)}) rotate(${a})"/>`;
const log = (x, y, s) => `<rect x="${f(x - 30 * s)}" y="${f(y - 16 * s)}" width="${f(60 * s)}" height="${f(16 * s)}" rx="${f(8 * s)}" fill="#9A5B34" ${ST(3)}/><ellipse cx="${f(x + 30 * s)}" cy="${f(y - 8 * s)}" rx="${f(6 * s)}" ry="${f(8 * s)}" fill="#E0A066" ${ST(2.5)}/>`;

function autumnStrip(y0, i, r) {
  let g = hills(y0 + 150, '#FFC98F', 44, 91 + i);
  const lx = 44 + r() * 18, rx = 352 - r() * 18;
  g += leafyTree(lx, y0 + 248, 1.05, '#FF9B45', '#FFC07A') + pine(lx + 42, y0 + 262, 0.8, '#3E8F4B');
  g += i % 2 === 0 ? leafyTree(rx, y0 + 246, 1.1, '#FF596D', '#FF8C99') + mushroom(rx - 42, y0 + 266, 1) : pine(rx, y0 + 252, 1.05, '#2F7A3E') + leafyTree(rx - 46, y0 + 262, 0.8, '#FFC83F', '#FFE07A');
  g += hills(y0 + 285, '#F2A35E', 22, 103 + i);
  g += pumpkin(50 + r() * 60, y0 + 318, 0.9) + log(250 + r() * 60, y0 + 322, 0.85) + mushroom(180 + r() * 30, y0 + 320, 0.7);
  for (let k = 0; k < 7; k++) g += leaf(20 + r() * 360, y0 + 100 + r() * 220, Math.round(r() * 360), ['#FF596D', '#FF9B45', '#FFC83F'][k % 3]);
  g += cloud(r() > 0.5 ? 90 : 310, y0 + 60, 0.75, '#FFF6EA');
  return g;
}

// ── DREAMSCAPE ──────────────────────────────────────────────────
const floatIsland = (x, y, s) => `<path d="M ${f(x - 40 * s)} ${f(y)} Q ${f(x - 30 * s)} ${f(y + 30 * s)} ${f(x)} ${f(y + 52 * s)} Q ${f(x + 30 * s)} ${f(y + 30 * s)} ${f(x + 40 * s)} ${f(y)} Z" fill="#8E6BD8" ${ST(3)}/>` +
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(44 * s)}" ry="${f(12 * s)}" fill="#A5ED35" ${ST(3)}/>` + leafyTree(x + 8 * s, y - 2 * s, 0.6 * s, '#35CBEF', '#9BE9FA') +
  `<circle cx="${f(x - 18 * s)}" cy="${f(y - 4 * s)}" r="${f(4 * s)}" fill="#FFC83F" ${ST(2)}/>`;
const planet = (x, y, s, fill) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(44 * s)}" ry="${f(12 * s)}" fill="none" stroke="${INK}" stroke-width="${f(9 * s)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(24 * s)}" fill="${fill}" ${ST(3)}/><path d="M ${f(x - 44 * s)} ${f(y)} A ${f(44 * s)} ${f(12 * s)} 0 0 0 ${f(x + 44 * s)} ${f(y)}" fill="none" stroke="${INK}" stroke-width="${f(9 * s)}"/><path d="M ${f(x - 44 * s)} ${f(y)} A ${f(44 * s)} ${f(12 * s)} 0 0 0 ${f(x + 44 * s)} ${f(y)}" fill="none" stroke="#FFC83F" stroke-width="${f(4 * s)}"/><circle cx="${f(x - 8 * s)}" cy="${f(y - 9 * s)}" r="${f(6 * s)}" fill="#fff" opacity=".45"/>`;
const moon = (x, y, s) => `<path d="M ${f(x + 10 * s)} ${f(y - 30 * s)} A ${f(32 * s)} ${f(32 * s)} 0 1 0 ${f(x + 30 * s)} ${f(y + 14 * s)} A ${f(24 * s)} ${f(24 * s)} 0 1 1 ${f(x + 10 * s)} ${f(y - 30 * s)} Z" fill="#FFE58A" ${ST(3)}/>`;
const comet = (x, y) => `<path d="M ${f(x)} ${f(y)} L ${f(x - 60)} ${f(y + 30)}" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity=".55"/>` + star(x, y, 9, '#FFE58A');

function dreamStrip(y0, i, r) {
  let g = '';
  for (let k = 0; k < 16; k++) g += sparkle(r() * 400, y0 + r() * 330, 3 + r() * 6, '#FFFFFF');
  const lx = 64 + r() * 14, rx = 336 - r() * 14;
  g += i % 2 === 0 ? floatIsland(lx, y0 + 200, 1) + planet(rx, y0 + 120, 0.9, '#FF8FC7') : planet(lx, y0 + 130, 0.85, '#35CBEF') + floatIsland(rx, y0 + 210, 0.95);
  g += i % 3 === 0 ? moon(rx - 10, y0 + 290, 0.9) : star(rx - 20, y0 + 300, 14) + star(lx + 20, y0 + 70, 10, '#FF8FC7');
  g += cloud(lx + 10, y0 + 310, 0.75, '#D9C8FF') + cloud(rx + 10, y0 + 40, 0.6, '#D9C8FF');
  if (r() > 0.5) g += comet(150 + r() * 100, y0 + 80 + r() * 60);
  return g;
}

const WORLDS_ART = {
  garden: { sky: '#BFEFFF', strip: gardenStrip, top: () => sun(335, 70, 1) + cloud(110, 60, 1) },
  ocean: { sky: '#C9F1FF', strip: oceanStrip, top: () => sun(70, 66, 0.9) + cloud(300, 58, 1) },
  candy: { sky: '#FFDDE8', strip: candyStrip, top: () => cloud(110, 56, 1, '#FFF1F6') + cloud(320, 80, 0.8, '#FFF1F6') },
  autumn: { sky: '#FFE2C4', strip: autumnStrip, top: () => sun(330, 70, 0.9) + cloud(100, 60, 0.9, '#FFF6EA') },
  dream: { sky: '#2E2A6E', strip: dreamStrip, top: () => moon(320, 60, 1.1) },
};

/** Full illustrated landscape for one world card's map field. */
export function worldScenery(world, height) {
  const art = WORLDS_ART[world.id] || WORLDS_ART.garden;
  const r = rng([...world.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  let body = '';
  const strips = Math.ceil(height / STRIP);
  for (let i = 0; i < strips; i++) body += art.strip(i * STRIP, i, r);
  const bg = world.id === 'dream'
    ? `<defs><linearGradient id="pw-dream-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E2A6E"/><stop offset="1" stop-color="#5B3FA8"/></linearGradient></defs><rect width="${W}" height="${height}" fill="url(#pw-dream-sky)"/>`
    : `<rect width="${W}" height="${height}" fill="${art.sky}"/>`;
  return `<svg class="pw-wdecor" viewBox="0 0 ${W} ${height}" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${bg}${art.top()}${body}</svg>`;
}
