// Painted world landscapes, copied from GRID POP (patchwork/components/scenery.js) so CROSSWORD
// shares its look without importing across games.
// Travel-Town style: no outlines. Depth comes from layered terrain, each layer with its own
// gradient, a soft rim light along its top edge and darker, cooler tones in the distance.
// Every world mixes several silhouette types (round hills, peaks, mesas, dunes, frosting,
// waves, floating islands) so no two bands repeat. No houses, buildings or mountains anywhere.

const W = 400;
const BAND = 300; // one terrace of scenery; bands stack down the card

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const f = (n) => Math.round(n * 10) / 10;

// ── gradients (collected per svg, ids namespaced by world) ───────────────
let DEFS = [];
let NS = 'w';
let GID = 0;
function vgrad(top, bottom, mid = null) {
  const id = `${NS}-g${GID++}`;
  const stops = mid
    ? `<stop offset="0" stop-color="${top}"/><stop offset=".5" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/>`
    : `<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>`;
  DEFS.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>`);
  return `url(#${id})`;
}
function rgrad(inner, outer, innerOpacity = 1) {
  const id = `${NS}-r${GID++}`;
  DEFS.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${inner}" stop-opacity="${innerOpacity}"/><stop offset="1" stop-color="${outer}" stop-opacity="0"/></radialGradient>`);
  return `url(#${id})`;
}

// ── terrain silhouettes ─────────────────────────────────────────────────
// Each returns the top edge as a list of path commands starting at x=-20, so it can be both
// filled (closed down to the bottom) and stroked (rim light).
function ridge(kind, y, amp, r) {
  let d = `M -20 ${f(y)}`;
  let x = -20;
  const peaks = [];
  if (kind === 'round') {
    while (x < W + 20) {
      const nx = x + 110 + r() * 90;
      const top = y - amp * (0.5 + r() * 0.7);
      d += ` C ${f(x + (nx - x) * 0.25)} ${f(top)} ${f(x + (nx - x) * 0.75)} ${f(top)} ${f(nx)} ${f(y + (r() - 0.5) * amp * 0.3)}`;
      x = nx;
    }
  } else if (kind === 'peak') {
    while (x < W + 20) {
      const w = 70 + r() * 80;
      const px = x + w * (0.4 + r() * 0.2);
      const py = y - amp * (0.6 + r() * 0.7);
      peaks.push([px, py, x, x + w]);
      d += ` Q ${f((x + px) / 2 - 6)} ${f((y + py) / 2 - 4)} ${f(px - 5)} ${f(py + 4)} Q ${f(px)} ${f(py - 3)} ${f(px + 5)} ${f(py + 4)} Q ${f((px + x + w) / 2 + 6)} ${f((y + py) / 2 - 4)} ${f(x + w)} ${f(y + (r() - 0.5) * 10)}`;
      x += w;
    }
  } else if (kind === 'mesa') {
    while (x < W + 20) {
      const gap = 30 + r() * 40, w = 60 + r() * 80;
      const top = y - amp * (0.6 + r() * 0.5);
      d += ` L ${f(x + gap)} ${f(y)} Q ${f(x + gap + 8)} ${f(top)} ${f(x + gap + 22)} ${f(top)} L ${f(x + gap + w - 22)} ${f(top)} Q ${f(x + gap + w - 8)} ${f(top)} ${f(x + gap + w)} ${f(y)}`;
      x += gap + w;
    }
  } else if (kind === 'dune') {
    while (x < W + 20) {
      const nx = x + 120 + r() * 90;
      const crest = x + (nx - x) * (0.65 + r() * 0.15);
      const top = y - amp * (0.5 + r() * 0.6);
      d += ` Q ${f(x + (crest - x) * 0.5)} ${f(top + amp * 0.1)} ${f(crest)} ${f(top)} Q ${f(crest + 10)} ${f(top + 4)} ${f(nx)} ${f(y)}`;
      x = nx;
    }
  } else if (kind === 'wave') {
    const len = 46 + r() * 20;
    while (x < W + 20) {
      d += ` q ${f(len / 4)} ${f(-amp)} ${f(len / 2)} 0 q ${f(len / 4)} ${f(amp * 0.6)} ${f(len / 2)} 0`;
      x += len;
    }
  } else if (kind === 'canopy') { // distant tree line: uneven soft bumps
    while (x < W + 20) {
      const w = 26 + r() * 34;
      d += ` a ${f(w / 2)} ${f(amp * (0.35 + r() * 0.65))} 0 0 1 ${f(w)} 0`;
      x += w;
    }
  } else if (kind === 'frost') { // candy frosting: scallops
    while (x < W + 20) {
      const w = 38 + r() * 30;
      d += ` a ${f(w / 2)} ${f(amp * (0.6 + r() * 0.5))} 0 0 1 ${f(w)} 0`;
      x += w;
    }
  } else if (kind === 'pines') { // forest silhouette: jagged tree tops
    while (x < W + 20) {
      const w = 16 + r() * 18, h = amp * (0.5 + r() * 0.9);
      d += ` L ${f(x + w / 2)} ${f(y - h)} L ${f(x + w)} ${f(y - r() * 8)}`;
      x += w;
    }
  }
  return { d, peaks };
}

// a full terrain layer: gradient body, mountain shading, rim light
function layer(kind, y, amp, r, top, bottom, { rim = 'rgba(255,255,255,.55)', shade = true, snow = null, depth = 700 } = {}) {
  const { d, peaks } = ridge(kind, y, amp, r);
  let out = `<path d="${d} L ${W + 20} ${f(y + depth)} L -20 ${f(y + depth)} Z" fill="${vgrad(top, bottom)}"/>`;
  if (shade && peaks.length) {
    for (const [px, py, , x1] of peaks) {
      out += `<path d="M ${f(px)} ${f(py)} Q ${f((px + x1) / 2 + 4)} ${f((py + y) / 2)} ${f(x1)} ${f(y + 2)} L ${f(px + 8)} ${f(y + 40)} Z" fill="rgba(30,20,60,.10)"/>`;
      if (snow) out += `<path d="M ${f(px - 14)} ${f(py + 22)} Q ${f(px - 6)} ${f(py + 2)} ${f(px)} ${f(py)} Q ${f(px + 6)} ${f(py + 2)} ${f(px + 14)} ${f(py + 22)} q -5 -4 -9 2 q -5 -6 -10 0 q -5 -5 -9 -2 Z" fill="${snow}"/>`;
    }
  }
  if (rim) out += `<path d="${d}" fill="none" stroke="${rim}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  return out;
}

// soft horizontal mist band to separate depth
const mist = (y, h = 60, color = '#FFFFFF', o = 0.45) => `<ellipse cx="${W / 2}" cy="${f(y)}" rx="${W * 0.8}" ry="${f(h / 2)}" fill="${rgrad(color, color, o)}"/>`;

// ── props (all shaded, no outlines) ─────────────────────────────────────
const shadowE = (x, y, rx, o = 0.18) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(rx * 0.28)}" fill="rgba(30,30,60,${o})"/>`;

function cloud(x, y, s = 1, base = '#FFFFFF', under = '#DCEBFA') {
  const parts = [[-26, 6, 18], [-6, -6, 24], [20, 0, 20], [36, 8, 13], [-40, 10, 11]];
  const body = parts.map(([dx, dy, r]) => `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(r * s)}" fill="${base}"/>`).join('');
  return `<ellipse cx="${f(x)}" cy="${f(y + 14 * s)}" rx="${f(50 * s)}" ry="${f(10 * s)}" fill="${under}"/>` + body
    + `<ellipse cx="${f(x - 2 * s)}" cy="${f(y + 15 * s)}" rx="${f(44 * s)}" ry="${f(6 * s)}" fill="${under}" opacity=".7"/>`;
}

function sunGlow(x, y, s, core, glow) {
  return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(90 * s)}" fill="${rgrad(glow, glow, 0.55)}"/>`
    + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(30 * s)}" fill="${vgrad('#FFF6C8', core)}"/>`
    + `<circle cx="${f(x - 9 * s)}" cy="${f(y - 10 * s)}" r="${f(9 * s)}" fill="#FFFFFF" opacity=".55"/>`;
}

function roundTree(x, y, s, dark, light, trunk = '#8A5A35') {
  return shadowE(x, y + 2, 26 * s)
    + `<rect x="${f(x - 4 * s)}" y="${f(y - 26 * s)}" width="${f(8 * s)}" height="${f(28 * s)}" rx="${f(3 * s)}" fill="${trunk}"/>`
    + [[-14, -38, 17], [12, -40, 18], [0, -56, 20], [-2, -36, 18]].map(([dx, dy, r]) => `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(r * s)}" fill="${dark}"/>`).join('')
    + [[-10, -46, 12], [4, -60, 13]].map(([dx, dy, r]) => `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(r * s)}" fill="${light}"/>`).join('')
    + `<circle cx="${f(x - 6 * s)}" cy="${f(y - 64 * s)}" r="${f(4 * s)}" fill="#FFFFFF" opacity=".35"/>`;
}

function pine(x, y, s, dark, light, trunk = '#7A4A2A') {
  let out = shadowE(x, y + 2, 18 * s) + `<rect x="${f(x - 3 * s)}" y="${f(y - 12 * s)}" width="${f(6 * s)}" height="${f(14 * s)}" fill="${trunk}"/>`;
  [[0, 34, 22], [-18, 28, 18], [-34, 22, 13]].forEach(([dy, w, h]) => {
    const by = y - 8 * s + dy * s, ty = by - h * 1.6 * s;
    out += `<path d="M ${f(x - w * s)} ${f(by)} Q ${f(x)} ${f(by + 6 * s)} ${f(x + w * s)} ${f(by)} L ${f(x)} ${f(ty)} Z" fill="${dark}"/>`;
    out += `<path d="M ${f(x - w * s)} ${f(by)} Q ${f(x - w * 0.4 * s)} ${f(by + 4 * s)} ${f(x)} ${f(by + 3 * s)} L ${f(x)} ${f(ty)} Z" fill="${light}"/>`;
  });
  return out;
}

function bush(x, y, s, dark, light, berry = null) {
  let out = shadowE(x, y + 1, 24 * s, 0.14)
    + [[-14, -8, 12], [0, -14, 15], [15, -8, 12]].map(([dx, dy, r]) => `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(r * s)}" fill="${dark}"/>`).join('')
    + `<circle cx="${f(x - 4 * s)}" cy="${f(y - 19 * s)}" r="${f(7 * s)}" fill="${light}"/>`;
  if (berry) [[-10, -10], [6, -16], [13, -6]].forEach(([dx, dy]) => { out += `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(2.6 * s)}" fill="${berry}"/>`; });
  return out;
}

function flowerDots(x, y, r, colors, n = 7, spread = 40) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const fx = x + (r() - 0.5) * spread * 2, fy = y + (r() - 0.5) * 14;
    out += `<circle cx="${f(fx)}" cy="${f(fy)}" r="${f(2.4 + r() * 1.6)}" fill="${colors[i % colors.length]}"/>`;
  }
  return out;
}

const grass = (x, y, c) => `<path d="M ${f(x - 7)} ${f(y)} Q ${f(x - 6)} ${f(y - 8)} ${f(x - 9)} ${f(y - 13)} Q ${f(x - 2)} ${f(y - 8)} ${f(x)} ${f(y - 15)} Q ${f(x + 2)} ${f(y - 8)} ${f(x + 9)} ${f(y - 12)} Q ${f(x + 6)} ${f(y - 6)} ${f(x + 7)} ${f(y)} Z" fill="${c}"/>`;

function butterfly(x, y, a, b) {
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(-12)"><ellipse cx="-6" cy="-4" rx="7" ry="9" fill="${a}"/><ellipse cx="6" cy="-4" rx="7" ry="9" fill="${a}"/><ellipse cx="-5" cy="6" rx="5" ry="6" fill="${b}"/><ellipse cx="5" cy="6" rx="5" ry="6" fill="${b}"/><rect x="-1.2" y="-8" width="2.4" height="18" rx="1.2" fill="#5A3E5E"/></g>`;
}

function palmIsland(x, y, s, water) {
  let out = `<ellipse cx="${f(x)}" cy="${f(y + 4 * s)}" rx="${f(62 * s)}" ry="${f(10 * s)}" fill="${water}" opacity=".5"/>`
    + `<path d="M ${f(x - 56 * s)} ${f(y)} Q ${f(x)} ${f(y - 30 * s)} ${f(x + 56 * s)} ${f(y)} Z" fill="${vgrad('#FFF0C2', '#F2CD86')}"/>`
    + `<path d="M ${f(x - 4 * s)} ${f(y - 14 * s)} Q ${f(x + 6 * s)} ${f(y - 50 * s)} ${f(x + 18 * s)} ${f(y - 78 * s)}" stroke="#A8743F" stroke-width="${f(7 * s)}" fill="none" stroke-linecap="round"/>`;
  const cx = x + 18 * s, cy = y - 78 * s;
  [[-40, 8], [-22, -14], [6, -20], [30, -6], [38, 14]].forEach(([dx, dy], i) => {
    out += `<path d="M ${f(cx)} ${f(cy)} Q ${f(cx + dx * 0.5 * s)} ${f(cy + (dy - 18) * s)} ${f(cx + dx * s)} ${f(cy + dy * s)} Q ${f(cx + dx * 0.45 * s)} ${f(cy + (dy - 4) * s)} ${f(cx)} ${f(cy)} Z" fill="${i % 2 ? '#4FB84A' : '#6DD15A'}"/>`;
  });
  return out + `<circle cx="${f(cx - 3 * s)}" cy="${f(cy + 4 * s)}" r="${f(4 * s)}" fill="#8A5A2B"/><circle cx="${f(cx + 4 * s)}" cy="${f(cy + 5 * s)}" r="${f(4 * s)}" fill="#7A4A22"/>`;
}

function rockArch(x, y, s) {
  return `<path d="M ${f(x - 40 * s)} ${f(y)} Q ${f(x - 44 * s)} ${f(y - 60 * s)} ${f(x)} ${f(y - 66 * s)} Q ${f(x + 46 * s)} ${f(y - 62 * s)} ${f(x + 40 * s)} ${f(y)} L ${f(x + 18 * s)} ${f(y)} Q ${f(x + 16 * s)} ${f(y - 30 * s)} ${f(x)} ${f(y - 32 * s)} Q ${f(x - 16 * s)} ${f(y - 30 * s)} ${f(x - 18 * s)} ${f(y)} Z" fill="${vgrad('#C9B8A6', '#8E7C6C')}"/>`
    + `<path d="M ${f(x - 32 * s)} ${f(y - 48 * s)} Q ${f(x - 10 * s)} ${f(y - 60 * s)} ${f(x + 14 * s)} ${f(y - 58 * s)}" stroke="#E6DACB" stroke-width="${f(4 * s)}" fill="none" stroke-linecap="round" opacity=".8"/>`;
}

function sailboat(x, y, s) {
  return `<path d="M ${f(x - 26 * s)} ${f(y - 8 * s)} L ${f(x + 26 * s)} ${f(y - 8 * s)} Q ${f(x + 20 * s)} ${f(y + 4 * s)} ${f(x)} ${f(y + 4 * s)} Q ${f(x - 20 * s)} ${f(y + 4 * s)} ${f(x - 26 * s)} ${f(y - 8 * s)} Z" fill="#FF6B7E"/>`
    + `<path d="M ${f(x + 2 * s)} ${f(y - 12 * s)} L ${f(x + 2 * s)} ${f(y - 60 * s)} L ${f(x + 26 * s)} ${f(y - 14 * s)} Z" fill="#FFFFFF"/>`
    + `<path d="M ${f(x - 2 * s)} ${f(y - 14 * s)} L ${f(x - 2 * s)} ${f(y - 48 * s)} L ${f(x - 20 * s)} ${f(y - 14 * s)} Z" fill="#FFE9A8"/>`
    + `<path d="M ${f(x - 30 * s)} ${f(y + 6 * s)} q 10 -4 20 0 t 20 0 t 20 0" stroke="#FFFFFF" stroke-width="2.5" fill="none" opacity=".8" stroke-linecap="round"/>`;
}

function coral(x, y, s, c) {
  const br = (dx, h) => `<path d="M ${f(x + dx * s)} ${f(y)} Q ${f(x + (dx - 4) * s)} ${f(y - h * 0.5 * s)} ${f(x + (dx + 2) * s)} ${f(y - h * s)}" stroke="${c}" stroke-width="${f(6 * s)}" fill="none" stroke-linecap="round"/>`;
  return br(-10, 26) + br(0, 38) + br(10, 22) + br(-4, 16);
}

function fish(x, y, s, c, flip = false) {
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${flip ? -s : s} ${s})"><ellipse cx="0" cy="0" rx="12" ry="7" fill="${c}"/><path d="M 10 0 L 20 -7 L 20 7 Z" fill="${c}"/><circle cx="-6" cy="-2" r="1.8" fill="#2A2A40"/><path d="M -2 -6 q 4 -3 8 0" fill="none" stroke="#fff" stroke-width="1.5" opacity=".6"/></g>`;
}

function lollipop(x, y, s, a, b) {
  return shadowE(x, y + 2, 14 * s) + `<rect x="${f(x - 2.5 * s)}" y="${f(y - 46 * s)}" width="${f(5 * s)}" height="${f(48 * s)}" rx="2" fill="#FFFFFF"/>`
    + `<circle cx="${f(x)}" cy="${f(y - 62 * s)}" r="${f(22 * s)}" fill="${a}"/>`
    + `<path d="M ${f(x)} ${f(y - 62 * s)} m ${f(-14 * s)} 0 a ${f(14 * s)} ${f(14 * s)} 0 1 1 ${f(14 * s)} ${f(14 * s)} a ${f(9 * s)} ${f(9 * s)} 0 1 1 ${f(-9 * s)} ${f(-9 * s)}" stroke="${b}" stroke-width="${f(5 * s)}" fill="none" stroke-linecap="round"/>`
    + `<circle cx="${f(x - 9 * s)}" cy="${f(y - 72 * s)}" r="${f(5 * s)}" fill="#FFFFFF" opacity=".55"/>`;
}

function gumdrop(x, y, s, c, light) {
  return shadowE(x, y + 1, 18 * s) + `<path d="M ${f(x - 18 * s)} ${f(y)} Q ${f(x - 18 * s)} ${f(y - 30 * s)} ${f(x)} ${f(y - 30 * s)} Q ${f(x + 18 * s)} ${f(y - 30 * s)} ${f(x + 18 * s)} ${f(y)} Z" fill="${c}"/>`
    + `<ellipse cx="${f(x - 6 * s)}" cy="${f(y - 20 * s)}" rx="${f(5 * s)}" ry="${f(7 * s)}" fill="${light}"/>`
    + [[-8, -8], [6, -14], [10, -4], [-2, -22]].map(([dx, dy]) => `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(1.4 * s)}" fill="#FFFFFF" opacity=".8"/>`).join('');
}

function iceCreamHill(x, y, s) {
  return `<path d="M ${f(x - 46 * s)} ${f(y)} Q ${f(x - 50 * s)} ${f(y - 40 * s)} ${f(x - 20 * s)} ${f(y - 48 * s)} Q ${f(x - 10 * s)} ${f(y - 80 * s)} ${f(x + 12 * s)} ${f(y - 64 * s)} Q ${f(x + 44 * s)} ${f(y - 60 * s)} ${f(x + 46 * s)} ${f(y)} Z" fill="${vgrad('#FFF4E8', '#FFD9C2')}"/>`
    + `<path d="M ${f(x - 46 * s)} ${f(y - 14 * s)} q 10 12 20 0 q 10 14 22 2 q 10 12 24 0 q 10 10 26 -4 L ${f(x + 46 * s)} ${f(y)} L ${f(x - 46 * s)} ${f(y)} Z" fill="${vgrad('#FF9CC2', '#F06E9F')}"/>`
    + `<circle cx="${f(x + 8 * s)}" cy="${f(y - 74 * s)}" r="${f(8 * s)}" fill="#FF4D6A"/><circle cx="${f(x + 5 * s)}" cy="${f(y - 77 * s)}" r="${f(2.5 * s)}" fill="#fff" opacity=".7"/>`;
}

function candyCane(x, y, s) {
  const d = `M ${f(x)} ${f(y)} L ${f(x)} ${f(y - 50 * s)} a ${f(11 * s)} ${f(11 * s)} 0 0 1 ${f(22 * s)} 0`;
  return shadowE(x + 4, y + 2, 12 * s) + `<path d="${d}" stroke="#FFFFFF" stroke-width="${f(8 * s)}" fill="none" stroke-linecap="round"/>`
    + `<path d="${d}" stroke="#FF5E73" stroke-width="${f(8 * s)}" fill="none" stroke-linecap="round" stroke-dasharray="${f(6 * s)} ${f(6 * s)}"/>`;
}

function sprinkles(x0, y0, w, h, r, n = 10) {
  const cs = ['#FFFFFF', '#FFC93A', '#3CCBF0', '#A97CF5', '#8FDB3A'];
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * w, y = y0 + r() * h, a = r() * 180;
    out += `<rect x="${f(x - 5)}" y="${f(y - 1.6)}" width="10" height="3.2" rx="1.6" fill="${cs[i % cs.length]}" transform="rotate(${f(a)} ${f(x)} ${f(y)})" opacity=".85"/>`;
  }
  return out;
}

function mushroom(x, y, s) {
  return shadowE(x, y + 1, 14 * s) + `<path d="M ${f(x - 6 * s)} ${f(y)} Q ${f(x - 7 * s)} ${f(y - 14 * s)} ${f(x - 4 * s)} ${f(y - 18 * s)} L ${f(x + 4 * s)} ${f(y - 18 * s)} Q ${f(x + 7 * s)} ${f(y - 14 * s)} ${f(x + 6 * s)} ${f(y)} Z" fill="#FFF1DC"/>`
    + `<path d="M ${f(x - 18 * s)} ${f(y - 16 * s)} Q ${f(x - 16 * s)} ${f(y - 38 * s)} ${f(x)} ${f(y - 38 * s)} Q ${f(x + 16 * s)} ${f(y - 38 * s)} ${f(x + 18 * s)} ${f(y - 16 * s)} Q ${f(x)} ${f(y - 12 * s)} ${f(x - 18 * s)} ${f(y - 16 * s)} Z" fill="#E8503A"/>`
    + [[-8, -28, 3.5], [6, -31, 3], [10, -22, 2.4]].map(([dx, dy, rr]) => `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(rr * s)}" fill="#FFF3E4"/>`).join('');
}

function pumpkin(x, y, s) {
  return shadowE(x, y + 1, 18 * s) + [[-9, 13], [9, 13], [0, 15]].map(([dx, rx]) => `<ellipse cx="${f(x + dx * s)}" cy="${f(y - 12 * s)}" rx="${f(rx * s)}" ry="${f(13 * s)}" fill="${dx ? '#F28C28' : '#FFA040'}"/>`).join('')
    + `<rect x="${f(x - 2 * s)}" y="${f(y - 30 * s)}" width="${f(4 * s)}" height="${f(7 * s)}" rx="1.5" fill="#6B8A2E"/>`
    + `<ellipse cx="${f(x - 4 * s)}" cy="${f(y - 18 * s)}" rx="${f(3 * s)}" ry="${f(5 * s)}" fill="#FFD08A" opacity=".6"/>`;
}

function leaf(x, y, a, c) {
  return `<path d="M ${f(x)} ${f(y)} q 6 -8 0 -14 q -6 6 0 14 Z" fill="${c}" transform="rotate(${f(a)} ${f(x)} ${f(y - 7)})"/>`;
}

function starShape(x, y, rr, c, o = 1) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? rr * 0.45 : rr;
    d += `${i ? 'L' : 'M'} ${f(x + Math.cos(a) * rad)} ${f(y + Math.sin(a) * rad)} `;
  }
  return `<path d="${d}Z" fill="${c}" opacity="${o}"/>`;
}

function floatIsland(x, y, s, top, side, r) {
  let out = `<ellipse cx="${f(x)}" cy="${f(y + 40 * s)}" rx="${f(40 * s)}" ry="${f(8 * s)}" fill="${rgrad('#C9A8FF', '#C9A8FF', 0.4)}"/>`
    + `<path d="M ${f(x - 46 * s)} ${f(y)} Q ${f(x - 30 * s)} ${f(y + 30 * s)} ${f(x - 6 * s)} ${f(y + 52 * s)} Q ${f(x + 2 * s)} ${f(y + 58 * s)} ${f(x + 8 * s)} ${f(y + 46 * s)} Q ${f(x + 34 * s)} ${f(y + 26 * s)} ${f(x + 46 * s)} ${f(y)} Z" fill="${vgrad(side, '#3B2C7A')}"/>`
    + `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(48 * s)}" ry="${f(12 * s)}" fill="${top}"/>`
    + `<ellipse cx="${f(x - 10 * s)}" cy="${f(y - 3 * s)}" rx="${f(26 * s)}" ry="${f(5 * s)}" fill="#FFFFFF" opacity=".25"/>`;
  if (r() > 0.4) out += `<circle cx="${f(x + 18 * s)}" cy="${f(y - 18 * s)}" r="${f(12 * s)}" fill="#7FE0C8"/><circle cx="${f(x + 10 * s)}" cy="${f(y - 12 * s)}" r="${f(9 * s)}" fill="#5CC9B0"/><rect x="${f(x + 15 * s)}" y="${f(y - 8 * s)}" width="${f(4 * s)}" height="${f(9 * s)}" fill="#6A4A8A"/>`;
  return out;
}

function planet(x, y, s, a, b) {
  return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(60 * s)}" fill="${rgrad(a, a, 0.35)}"/>`
    + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(24 * s)}" fill="${vgrad(a, b)}"/>`
    + `<ellipse cx="${f(x)}" cy="${f(y + 2 * s)}" rx="${f(40 * s)}" ry="${f(8 * s)}" fill="none" stroke="#FFE7A8" stroke-width="${f(3.5 * s)}" opacity=".85" transform="rotate(-14 ${f(x)} ${f(y)})"/>`
    + `<circle cx="${f(x - 8 * s)}" cy="${f(y - 9 * s)}" r="${f(6 * s)}" fill="#FFFFFF" opacity=".35"/>`;
}

function moon(x, y, s) {
  return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(80 * s)}" fill="${rgrad('#FFF3C4', '#FFF3C4', 0.35)}"/>`
    + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(28 * s)}" fill="#FFF1B8"/><circle cx="${f(x + 12 * s)}" cy="${f(y - 8 * s)}" r="${f(24 * s)}" fill="#3A2F86"/>`;
}

// ── worlds ──────────────────────────────────────────────────────────────
// Each world: sky gradient, a top scene, and a list of band builders used in turn.
// Side props sit at the edges (x < 70 or x > 330); the middle stays calm for the level path.
const WORLDS = {
  garden: {
    sky: ['#7CCBFF', '#D9F3FF'],
    top: (r) => sunGlow(330, 70, 1, '#FFD34D', '#FFF2A8') + cloud(90, 70, 1) + cloud(250, 120, 0.6) + cloud(360, 170, 0.5),
    bands: [
      (y, r) => layer('canopy', y + 80, 34, r, '#A9D9B8', '#C4E7CC', { rim: 'rgba(255,255,255,.6)' })
        + layer('round', y + 150, 50, r, '#BDE77C', '#A6DA5E')
        + layer('round', y + 230, 40, r, '#8ED24C', '#70BD36')
        + roundTree(30, y + 250, 1.1, '#4FA82E', '#7ACB46') + roundTree(372, y + 236, 0.9, '#5DB536', '#8AD653')
        + bush(345, y + 285, 0.8, '#59B233', '#86D24E', '#FF5E73') + flowerDots(200, y + 280, r, ['#FFFFFF', '#FF8FB1', '#FFD34D'], 9, 160),
      (y, r) => layer('round', y + 80, 40, r, '#B6E3A8', '#CDEDBF', { rim: 'rgba(255,255,255,.6)' })
        + layer('dune', y + 160, 46, r, '#A8DD5E', '#8CCB45')
        + `<path d="M -20 ${y + 205} C 120 ${y + 185} 260 ${y + 240} 420 ${y + 215} L 420 ${y + 240} C 260 ${y + 262} 120 ${y + 212} -20 ${y + 232} Z" fill="${vgrad('#8FE3FF', '#4CC2F0')}"/>`
        + `<path d="M 10 ${y + 214} q 30 -6 60 -2 M 300 ${y + 226} q 30 -5 60 0" stroke="#FFFFFF" stroke-width="2.5" fill="none" opacity=".75" stroke-linecap="round"/>`
        + layer('round', y + 250, 34, r, '#7DCB42', '#5DB22E')
        + pine(28, y + 200, 0.9, '#3E8E3A', '#5BB04A') + pine(56, y + 214, 0.7, '#3E8E3A', '#5BB04A')
        + butterfly(360, y + 120, '#FF8FB1', '#FFC93A') + bush(370, y + 280, 0.9, '#4FA82E', '#7ACB46', '#FFC93A')
        + grass(150, y + 290, '#4FA82E') + grass(260, y + 285, '#4FA82E'),
      (y, r) => layer('pines', y + 90, 60, r, '#7FB7A0', '#9CCBB6', { rim: null })
        + mist(y + 110, 70, '#FFFFFF', 0.45)
        + layer('round', y + 170, 56, r, '#B2E268', '#96D24C')
        + layer('round', y + 250, 30, r, '#86D04A', '#66B934')
        + roundTree(368, y + 180, 1.2, '#4FA82E', '#7ACB46') + roundTree(26, y + 262, 0.95, '#5DB536', '#8AD653')
        + flowerDots(120, y + 290, r, ['#FFFFFF', '#FF8FB1', '#A97CF5'], 8, 70) + flowerDots(300, y + 286, r, ['#FFD34D', '#FFFFFF'], 6, 50)
        + cloud(330, y + 40, 0.55),
    ],
  },
  ocean: {
    sky: ['#68C8F5', '#CFF2FF'],
    top: (r) => sunGlow(70, 70, 0.95, '#FFD34D', '#FFF2A8') + cloud(300, 66, 0.9) + cloud(200, 140, 0.5),
    bands: [
      (y, r) => cloud(320, y + 40, 0.6) + layer('wave', y + 80, 6, r, '#A8E4F8', '#8ED8F2', { rim: 'rgba(255,255,255,.7)', shade: false })
        + layer('wave', y + 120, 8, r, '#7FD8F5', '#4FC0EC', { rim: 'rgba(255,255,255,.8)', shade: false })
        + palmIsland(330, y + 190, 0.9, '#2E9FD6') + sailboat(70, y + 175, 0.9)
        + layer('wave', y + 235, 9, r, '#45B6E6', '#2D97D2', { rim: 'rgba(255,255,255,.85)', shade: false })
        + fish(40, y + 280, 0.9, '#FFB547') + fish(360, y + 270, 0.8, '#FF7A8C', true),
      (y, r) => layer('dune', y + 90, 40, r, '#FFE6B0', '#F7D08A', { rim: 'rgba(255,255,255,.8)' })
        + rockArch(350, y + 120, 0.9)
        + layer('wave', y + 150, 8, r, '#6CD0F2', '#3FB3E6', { rim: 'rgba(255,255,255,.85)', shade: false })
        + coral(36, y + 250, 1, '#FF7A8C') + coral(60, y + 256, 0.7, '#FFB547') + coral(370, y + 252, 0.9, '#A97CF5')
        + fish(330, y + 200, 0.8, '#FFD34D', true) + fish(80, y + 210, 0.7, '#7FE0C8')
        + layer('wave', y + 260, 7, r, '#3AA9DD', '#2489C4', { rim: 'rgba(255,255,255,.7)', shade: false }),
      (y, r) => layer('wave', y + 70, 7, r, '#86DBF6', '#5CC6EE', { rim: 'rgba(255,255,255,.8)', shade: false })
        + palmIsland(50, y + 140, 0.75, '#2E9FD6')
        + rockArch(350, y + 152, 0.7)
        + layer('wave', y + 170, 8, r, '#4CBCEA', '#2F9FD6', { rim: 'rgba(255,255,255,.85)', shade: false })
        + sailboat(350, y + 230, 0.7)
        + layer('dune', y + 270, 22, r, '#FFE6B0', '#F2C67E', { rim: 'rgba(255,255,255,.8)' })
        + `<circle cx="60" cy="${y + 290}" r="5" fill="#FF8FA3"/><circle cx="330" cy="${y + 288}" r="4" fill="#FFFFFF"/>`,
    ],
  },
  candy: {
    sky: ['#FFC1DA', '#FFF0F6'],
    top: (r) => `<circle cx="320" cy="80" r="70" fill="${rgrad('#FFFFFF', '#FFFFFF', 0.6)}"/>` + cloud(90, 70, 1, '#FFFFFF', '#FFD9E8') + cloud(320, 90, 0.7, '#FFFFFF', '#FFD9E8'),
    bands: [
      (y, r) => layer('round', y + 80, 70, r, '#E9C6F5', '#F3DBFA', { rim: 'rgba(255,255,255,.7)' })
        + iceCreamHill(200, y + 150, 1.1)
        + layer('frost', y + 170, 18, r, '#FFB3CF', '#FF94BA')
        + lollipop(34, y + 250, 1, '#FF6B8F', '#FFFFFF') + gumdrop(370, y + 250, 1, '#A97CF5', '#C9A8FF')
        + layer('frost', y + 255, 14, r, '#FF8DB8', '#F0679C')
        + sprinkles(20, y + 260, 360, 40, r, 12),
      (y, r) => layer('canopy', y + 90, 26, r, '#FFD6B8', '#FFE7D4', { rim: 'rgba(255,255,255,.7)' })
        + layer('frost', y + 140, 16, r, '#B58A6A', '#8E5E44', { rim: 'rgba(255,255,255,.35)' })
        + `<path d="M -20 ${y + 150} ${Array.from({ length: 12 }, (_, i) => `L ${i * 38} ${y + 150} q 6 ${18 + (i % 3) * 10} 12 0`).join(' ')} L 420 ${y + 150} L 420 ${y + 140} L -20 ${y + 140} Z" fill="#8E5E44"/>`
        + candyCane(40, y + 230, 1) + candyCane(362, y + 222, 0.9)
        + layer('frost', y + 230, 16, r, '#C9A3F0', '#AE82E6')
        + gumdrop(300, y + 280, 0.9, '#3CCBF0', '#9FE6FA') + gumdrop(80, y + 284, 0.8, '#FFC93A', '#FFE58A')
        + sprinkles(20, y + 240, 360, 50, r, 10),
      (y, r) => layer('dune', y + 80, 60, r, '#FFC7DD', '#FFDCEA', { rim: 'rgba(255,255,255,.75)' })
        + cloud(70, y + 60, 0.6, '#FFFFFF', '#FFD9E8')
        + layer('frost', y + 160, 20, r, '#FFE59A', '#FFCF5C')
        + lollipop(360, y + 230, 1.1, '#3CCBF0', '#FFFFFF') + lollipop(30, y + 220, 0.8, '#A97CF5', '#FFFFFF')
        + layer('frost', y + 240, 16, r, '#FF9CC2', '#F27AA8')
        + sprinkles(20, y + 250, 360, 40, r, 12),
    ],
  },
  autumn: {
    sky: ['#FFC98A', '#FFF0DA'],
    top: (r) => sunGlow(320, 80, 1, '#FFB547', '#FFE2A8') + cloud(90, 70, 0.9, '#FFF8EE', '#FFE2C4'),
    bands: [
      (y, r) => layer('canopy', y + 80, 36, r, '#EDB896', '#F4CDB4', { rim: 'rgba(255,255,255,.6)' })
        + mist(y + 110, 60, '#FFF4E4', 0.55)
        + layer('pines', y + 150, 46, r, '#8EA35A', '#A9B86C', { rim: null })
        + layer('round', y + 210, 40, r, '#F4A85C', '#E48A3C')
        + roundTree(36, y + 250, 1.1, '#E8662E', '#FF9A4A') + pine(360, y + 252, 1, '#5E7E3A', '#7C9E48')
        + pumpkin(330, y + 290, 0.9) + mushroom(80, y + 292, 0.8)
        + leaf(150, y + 180, 30, '#FF8C3A') + leaf(250, y + 120, -20, '#E8503A') + leaf(200, y + 260, 60, '#FFC93A'),
      (y, r) => layer('round', y + 90, 44, r, '#EFB088', '#F5C8A6', { rim: 'rgba(255,255,255,.55)' })
        + layer('dune', y + 170, 44, r, '#E9C46A', '#D9A848')
        + roundTree(362, y + 190, 1.2, '#D9472E', '#F2733E') + roundTree(330, y + 206, 0.8, '#F2A03A', '#FFC56A')
        + layer('round', y + 250, 30, r, '#D9823F', '#BF6A2E')
        + pine(30, y + 262, 1.1, '#5E7E3A', '#7C9E48') + pine(62, y + 272, 0.8, '#5E7E3A', '#7C9E48')
        + mushroom(300, y + 292, 0.9) + leaf(120, y + 140, 10, '#E8503A') + leaf(280, y + 120, -40, '#FFC93A'),
      (y, r) => layer('pines', y + 80, 70, r, '#B98A6A', '#CFA486', { rim: null })
        + mist(y + 100, 80, '#FFF4E4', 0.6)
        + layer('round', y + 160, 50, r, '#F7B870', '#EE9C4E')
        + layer('dune', y + 240, 30, r, '#E58A3A', '#C96F2A')
        + roundTree(30, y + 180, 1.1, '#F2A03A', '#FFC56A') + pine(372, y + 250, 1.1, '#5E7E3A', '#7C9E48')
        + pumpkin(60, y + 290, 1) + pumpkin(96, y + 294, 0.7)
        + leaf(220, y + 200, 120, '#FF8C3A') + leaf(170, y + 70, 20, '#FFC93A'),
    ],
  },
  dream: {
    sky: ['#24215E', '#5A3EA6'],
    top: (r) => moon(320, 70, 1.1) + `<circle cx="80" cy="130" r="120" fill="${rgrad('#FF8FD8', '#FF8FD8', 0.25)}"/>`,
    bands: [
      (y, r) => layer('dune', y + 120, 50, r, '#4A3A9A', '#5B47B0', { rim: 'rgba(200,180,255,.45)' })
        + planet(60, y + 60, 0.9, '#FF9AD5', '#C45AA8')
        + floatIsland(340, y + 150, 0.9, '#7FE0C8', '#6A55C8', r)
        + layer('round', y + 230, 40, r, '#6B55C9', '#5240A8', { rim: 'rgba(220,200,255,.5)' })
        + starShape(200, y + 40, 7, '#FFF1B8', 0.9) + starShape(150, y + 110, 4, '#FFFFFF', 0.8),
      (y, r) => `<circle cx="200" cy="${y + 120}" r="160" fill="${rgrad('#7FD4FF', '#7FD4FF', 0.18)}"/>`
        + floatIsland(60, y + 110, 0.8, '#FF9AD5', '#7A5AD0', r) + floatIsland(320, y + 70, 0.6, '#FFE07A', '#6A55C8', r)
        + layer('canopy', y + 200, 30, r, '#5A46B8', '#4A38A0', { rim: 'rgba(220,200,255,.45)' })
        + planet(360, y + 250, 0.7, '#7FE0FF', '#4A9AD0')
        + starShape(110, y + 30, 5, '#FFF1B8') + starShape(250, y + 160, 6, '#FFFFFF', 0.85),
      (y, r) => layer('dune', y + 110, 60, r, '#3E3090', '#4C3BA6', { rim: 'rgba(200,180,255,.4)' })
        + floatIsland(60, y + 180, 1, '#7FE0C8', '#6A55C8', r)
        + `<path d="M 300 ${y + 80} q 40 -30 90 -10" stroke="#FFE7A8" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/><circle cx="296" cy="${y + 82}" r="5" fill="#FFF1B8"/>`
        + layer('round', y + 250, 34, r, '#6550C2', '#4F3DA6', { rim: 'rgba(220,200,255,.5)' })
        + starShape(350, y + 200, 6, '#FFF1B8') + starShape(200, y + 60, 4, '#FFFFFF', 0.7),
    ],
  },
};

function starfield(height, r) {
  let out = '';
  for (let i = 0; i < height / 12; i++) out += `<circle cx="${f(r() * W)}" cy="${f(r() * height)}" r="${f(0.8 + r() * 1.6)}" fill="#FFFFFF" opacity="${f(0.3 + r() * 0.6)}"/>`;
  return out;
}

export function worldScenery(world, height) {
  const art = WORLDS[world.id] || WORLDS.garden;
  NS = 'cw-' + world.id + '-' + height;
  DEFS = [];
  GID = 0;
  const r = rng([...world.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  let body = art.top(r);
  if (world.id === 'dream') body = starfield(height, r) + body;
  const n = Math.ceil(height / BAND);
  for (let i = 0; i < n; i++) body += art.bands[i % art.bands.length](i * BAND, r);
  // a soft light veil down the middle keeps level tiles crisp against busy scenery
  const veil = `<linearGradient id="${NS}-veil" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset=".5" stop-color="#FFFFFF" stop-opacity="${world.id === 'dream' ? 0.06 : 0.16}"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`;
  const sky = vgrad(art.sky[0], art.sky[1]);
  return `<svg class="cw-wdecor" viewBox="0 0 ${W} ${height}" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs>${DEFS.join('')}${veil}</defs>`
    + `<rect width="${W}" height="${height}" fill="${sky}"/>${body}<rect x="40" width="${W - 80}" height="${height}" fill="url(#${NS}-veil)"/></svg>`;
}
