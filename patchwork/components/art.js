// Painted backgrounds, in the style of casual mobile puzzle games:
//  • a calm, bright "stage" in the middle (where the board or the level path sits),
//  • chunky, rounded clay-like props framing the edges, darker and closer at the corners,
//  • everything shaded from a top-left light: a lit top, a darker belly, a soft contact shadow,
//  • shapes overlap in clusters so every curve tucks into the next one,
//  • haze and cooler colours in the distance, a soft vignette to settle the eye in the centre.
// No outlines, no houses, no mountains.

let DEFS = [];
let NS = 'a';
let GID = 0;
let SERIAL = 0; // every drawing gets its own id space, so two scenes on one page never clash
const begin = (prefix) => { DEFS = []; GID = 0; NS = `${prefix}${++SERIAL}`; };

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const f = (n) => Math.round(n * 10) / 10;

function grad(type, stops, attrs) {
  const id = `${NS}-g${GID++}`;
  const st = stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
  DEFS.push(type === 'l' ? `<linearGradient id="${id}" ${attrs}>${st}</linearGradient>` : `<radialGradient id="${id}" ${attrs}>${st}</radialGradient>`);
  // fallback colour if a browser can't resolve the gradient (never paint black)
  const mid = stops[Math.floor(stops.length / 2)];
  return (mid[2] ?? 1) < 0.5 ? `url(#${id}) none` : `url(#${id}) ${mid[1]}`;
}
const lin = (stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => grad('l', stops, `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`);
const rad = (stops, cx = 0.5, cy = 0.5, r = 0.5, fx = cx, fy = cy) => grad('r', stops, `cx="${cx}" cy="${cy}" r="${r}" fx="${fx}" fy="${fy}"`);
// shared radial "clay ball" shading for a colour: light top-left → base → dark belly
const clay = (light, base, dark) => rad([[0, light], [0.55, base], [1, dark]], 0.36, 0.3, 0.75);

// (no blur filters: large filtered layers can render black on iPhone; softness comes from opacity instead)

// smooth closed curve through points (Catmull-Rom → cubic Bézier)
function smooth(pts, closed = true) {
  const n = pts.length;
  const P = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? d + 'Z' : d;
}
function blobPts(cx, cy, rx, ry, n, jit, r) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.2;
    const k = 1 + (r() - 0.5) * jit;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return pts;
}

// ── props ────────────────────────────────────────────────────────────────
const contact = (x, y, rx, o = 0.28) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(rx * 0.26)}" fill="${rad([[0, '#14301A', o], [1, '#14301A', 0]])}"/>`;

// a cluster of round bush balls with spots and a lit rim
function bush(x, y, s, pal, r, spots = true) {
  const balls = [[-0.55, -0.15, 0.62], [0.5, -0.12, 0.6], [0, -0.55, 0.78], [-0.1, 0.05, 0.6]];
  let out = contact(x, y + s * 0.42, s * 1.25);
  const g = clay(pal[0], pal[1], pal[2]);
  for (const [dx, dy, rr] of balls) {
    const cx = x + dx * s, cy = y + dy * s, R = rr * s;
    out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="${g}"/>`;
    if (spots) for (let k = 0; k < 2; k++) out += `<circle cx="${f(cx + (r() - 0.3) * R)}" cy="${f(cy + (r() - 0.1) * R * 0.8)}" r="${f(R * (0.08 + r() * 0.06))}" fill="${pal[2]}" opacity=".35"/>`;
  }
  out += `<path d="M${f(x - s * 0.55)} ${f(y - s * 0.9)} Q${f(x - s * 0.1)} ${f(y - s * 1.45)} ${f(x + s * 0.45)} ${f(y - s * 1.05)}" stroke="#fff" stroke-opacity=".28" stroke-width="${f(s * 0.12)}" fill="none" stroke-linecap="round"/>`;
  return out;
}

// a big round canopy tree with a curvy trunk
function tree(x, y, s, pal, trunk, r) {
  const tp = [x - s * 0.08, y];
  let out = contact(x, y + 2, s * 0.9, 0.32);
  out += `<path d="M${f(x - s * 0.14)} ${f(y)} C${f(x - s * 0.2)} ${f(y - s * 0.6)} ${f(x + s * 0.12)} ${f(y - s * 0.9)} ${f(x + s * 0.05)} ${f(y - s * 1.25)} L${f(x + s * 0.24)} ${f(y - s * 1.2)} C${f(x + s * 0.3)} ${f(y - s * 0.8)} ${f(x + s * 0.1)} ${f(y - s * 0.4)} ${f(x + s * 0.16)} ${f(y)} Z" fill="${lin([[0, trunk[0]], [1, trunk[1]]], 0, 0, 1, 0)}"/>`;
  const cy = y - s * 1.75;
  const pts = blobPts(x, cy, s * 0.95, s * 0.82, 9, 0.18, r);
  out += `<path d="${smooth(pts)}" fill="${clay(pal[0], pal[1], pal[2])}"/>`;
  for (let k = 0; k < 6; k++) out += `<circle cx="${f(x + (r() - 0.5) * s * 1.3)}" cy="${f(cy + (r() - 0.4) * s)}" r="${f(s * (0.05 + r() * 0.06))}" fill="${pal[2]}" opacity=".35"/>`;
  out += `<ellipse cx="${f(x - s * 0.32)}" cy="${f(cy - s * 0.42)}" rx="${f(s * 0.32)}" ry="${f(s * 0.16)}" fill="#fff" opacity=".18" transform="rotate(-25 ${f(x - s * 0.32)} ${f(cy - s * 0.42)})"/>`;
  void tp;
  return out;
}

// tiered pine with scalloped skirts, lit on the left
function pine(x, y, s, pal) {
  let out = contact(x, y + 2, s * 0.6, 0.3) + `<rect x="${f(x - s * 0.07)}" y="${f(y - s * 0.3)}" width="${f(s * 0.14)}" height="${f(s * 0.32)}" rx="${f(s * 0.04)}" fill="#8A5A2E"/>`;
  [[0.62, 0.55, 0.62], [0.95, 0.46, 0.55], [1.25, 0.34, 0.46]].forEach(([ty, w, hgt]) => {
    const by = y - s * ty + s * 0.28, top = by - s * hgt * 1.4;
    const W = s * w;
    const skirt = `Q${f(x + W * 0.75)} ${f(by + s * 0.1)} ${f(x + W * 0.5)} ${f(by)} Q${f(x + W * 0.25)} ${f(by + s * 0.1)} ${f(x)} ${f(by)} Q${f(x - W * 0.25)} ${f(by + s * 0.1)} ${f(x - W * 0.5)} ${f(by)} Q${f(x - W * 0.75)} ${f(by + s * 0.1)} ${f(x - W)} ${f(by - s * 0.02)}`;
    out += `<path d="M${f(x)} ${f(top)} Q${f(x + W * 0.5)} ${f(by - s * 0.35)} ${f(x + W)} ${f(by - s * 0.02)} ${skirt} Q${f(x - W * 0.5)} ${f(by - s * 0.35)} ${f(x)} ${f(top)}Z" fill="${lin([[0, pal[0]], [1, pal[2]]], 0, 0, 1, 0.3)}"/>`;
  });
  return out;
}

// chunky rock: lit top face, darker side
function rock(x, y, s, pal, r) {
  const w = s * (0.9 + r() * 0.4);
  let out = contact(x, y + 2, w * 0.75, 0.3);
  out += `<path d="M${f(x - w * 0.6)} ${f(y)} Q${f(x - w * 0.68)} ${f(y - s * 0.45)} ${f(x - w * 0.35)} ${f(y - s * 0.62)} L${f(x + w * 0.3)} ${f(y - s * 0.66)} Q${f(x + w * 0.66)} ${f(y - s * 0.5)} ${f(x + w * 0.62)} ${f(y)} Z" fill="${lin([[0, pal[1]], [1, pal[2]]])}"/>`;
  out += `<path d="M${f(x - w * 0.5)} ${f(y - s * 0.42)} Q${f(x - w * 0.42)} ${f(y - s * 0.7)} ${f(x - w * 0.1)} ${f(y - s * 0.74)} L${f(x + w * 0.32)} ${f(y - s * 0.72)} Q${f(x + w * 0.55)} ${f(y - s * 0.56)} ${f(x + w * 0.42)} ${f(y - s * 0.42)} Q${f(x)} ${f(y - s * 0.32)} ${f(x - w * 0.5)} ${f(y - s * 0.42)}Z" fill="${pal[0]}"/>`;
  return out;
}

function stump(x, y, s) {
  return contact(x, y + 2, s * 0.8, 0.32)
    + `<path d="M${f(x - s * 0.55)} ${f(y - s * 0.6)} L${f(x - s * 0.62)} ${f(y - s * 0.05)} Q${f(x - s * 0.85)} ${f(y + s * 0.1)} ${f(x - s * 0.72)} ${f(y + s * 0.14)} Q${f(x)} ${f(y + s * 0.3)} ${f(x + s * 0.72)} ${f(y + s * 0.12)} Q${f(x + s * 0.88)} ${f(y + s * 0.05)} ${f(x + s * 0.6)} ${f(y - s * 0.05)} L${f(x + s * 0.55)} ${f(y - s * 0.6)}Z" fill="${lin([[0, '#C98A4A'], [1, '#8E5A2C']], 0, 0, 1, 0)}"/>`
    + `<ellipse cx="${f(x)}" cy="${f(y - s * 0.6)}" rx="${f(s * 0.55)}" ry="${f(s * 0.22)}" fill="#F4D7A0"/>`
    + `<ellipse cx="${f(x)}" cy="${f(y - s * 0.6)}" rx="${f(s * 0.36)}" ry="${f(s * 0.14)}" fill="none" stroke="#D9A866" stroke-width="${f(s * 0.05)}"/>`
    + `<ellipse cx="${f(x)}" cy="${f(y - s * 0.6)}" rx="${f(s * 0.16)}" ry="${f(s * 0.06)}" fill="none" stroke="#D9A866" stroke-width="${f(s * 0.05)}"/>`;
}

function fence(x, y, s) {
  const post = (px) => `<rect x="${f(px - s * 0.07)}" y="${f(y - s * 0.75)}" width="${f(s * 0.14)}" height="${f(s * 0.8)}" rx="${f(s * 0.05)}" fill="${lin([[0, '#E0A868'], [1, '#B07338']], 0, 0, 1, 0)}"/><ellipse cx="${f(px)}" cy="${f(y - s * 0.75)}" rx="${f(s * 0.07)}" ry="${f(s * 0.035)}" fill="#F6D39A"/>`;
  const plank = (py) => `<rect x="${f(x - s * 0.55)}" y="${f(py)}" width="${f(s * 1.1)}" height="${f(s * 0.16)}" rx="${f(s * 0.05)}" fill="${lin([[0, '#EDB574'], [1, '#C1844A']])}" transform="rotate(8 ${f(x)} ${f(py)})"/>`;
  return contact(x, y + 2, s * 0.6, 0.25) + post(x - s * 0.4) + post(x + s * 0.4) + plank(y - s * 0.62) + plank(y - s * 0.32);
}

function tuft(x, y, s, c) {
  return `<path d="M${f(x - s * 0.5)} ${f(y)} Q${f(x - s * 0.55)} ${f(y - s * 0.6)} ${f(x - s * 0.8)} ${f(y - s * 0.9)} Q${f(x - s * 0.15)} ${f(y - s * 0.55)} ${f(x)} ${f(y - s)} Q${f(x + s * 0.15)} ${f(y - s * 0.55)} ${f(x + s * 0.8)} ${f(y - s * 0.85)} Q${f(x + s * 0.55)} ${f(y - s * 0.5)} ${f(x + s * 0.5)} ${f(y)}Z" fill="${c}"/>`;
}
function flower(x, y, s, c) {
  let out = '';
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; out += `<circle cx="${f(x + Math.cos(a) * s * 0.5)}" cy="${f(y + Math.sin(a) * s * 0.5)}" r="${f(s * 0.42)}" fill="${c}"/>`; }
  return out + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.32)}" fill="#FFE27A"/>`;
}
function patch(x, y, rx, c, o = 0.35) { return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(rx * 0.28)}" fill="${c}" opacity="${o}"/>`; }

// big foreground leaf (frames the bottom corners)
function leaf(x, y, s, ang, pal) {
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"><path d="M0 0 C${f(s * 0.35)} ${f(-s * 0.25)} ${f(s * 0.45)} ${f(-s * 0.8)} 0 ${f(-s * 1.2)} C${f(-s * 0.45)} ${f(-s * 0.8)} ${f(-s * 0.35)} ${f(-s * 0.25)} 0 0Z" fill="${lin([[0, pal[0]], [1, pal[2]]], 0, 0, 1, 0)}"/><path d="M0 0 Q${f(s * 0.05)} ${f(-s * 0.6)} 0 ${f(-s * 1.1)}" stroke="${pal[2]}" stroke-width="${f(s * 0.04)}" fill="none" opacity=".6"/></g>`;
}

function lollipopTree(x, y, s, a, b) {
  return contact(x, y + 2, s * 0.5) + `<rect x="${f(x - s * 0.06)}" y="${f(y - s * 1.2)}" width="${f(s * 0.12)}" height="${f(s * 1.2)}" rx="${f(s * 0.05)}" fill="#FFF6F0"/>`
    + `<circle cx="${f(x)}" cy="${f(y - s * 1.5)}" r="${f(s * 0.55)}" fill="${clay('#fff', a, b)}"/>`
    + `<path d="M${f(x)} ${f(y - s * 1.5)} m${f(-s * 0.32)} 0 a${f(s * 0.32)} ${f(s * 0.32)} 0 1 1 ${f(s * 0.32)} ${f(s * 0.32)} a${f(s * 0.2)} ${f(s * 0.2)} 0 1 1 ${f(-s * 0.2)} ${f(-s * 0.2)}" stroke="#fff" stroke-opacity=".75" stroke-width="${f(s * 0.1)}" fill="none" stroke-linecap="round"/>`;
}
function gumdrop(x, y, s, a, b) {
  let out = contact(x, y + 1, s * 0.6) + `<path d="M${f(x - s * 0.6)} ${f(y)} Q${f(x - s * 0.62)} ${f(y - s)} ${f(x)} ${f(y - s)} Q${f(x + s * 0.62)} ${f(y - s)} ${f(x + s * 0.6)} ${f(y)}Z" fill="${clay('#fff', a, b)}"/>`;
  for (let k = 0; k < 5; k++) out += `<circle cx="${f(x + (k - 2) * s * 0.2)}" cy="${f(y - s * (0.3 + (k % 2) * 0.3))}" r="${f(s * 0.05)}" fill="#fff" opacity=".8"/>`;
  return out;
}
function seaweed(x, y, s, c) {
  let out = `<path d="M${f(x)} ${f(y)} C${f(x - s * 0.2)} ${f(y - s * 0.5)} ${f(x + s * 0.2)} ${f(y - s)} ${f(x)} ${f(y - s * 1.5)}" stroke="${c}" stroke-width="${f(s * 0.06)}" fill="none"/>`;
  for (let k = 1; k <= 6; k++) { const yy = y - s * k * 0.23, side = k % 2 ? 1 : -1; out += `<ellipse cx="${f(x + side * s * 0.12)}" cy="${f(yy)}" rx="${f(s * 0.11)}" ry="${f(s * 0.07)}" fill="${c}" transform="rotate(${side * 30} ${f(x + side * s * 0.12)} ${f(yy)})"/>`; }
  return out;
}
function coral(x, y, s, c) {
  const arm = (dx, h) => `<path d="M${f(x + dx * s)} ${f(y)} Q${f(x + (dx - 0.1) * s)} ${f(y - h * 0.5 * s)} ${f(x + (dx + 0.06) * s)} ${f(y - h * s)}" stroke="${c}" stroke-width="${f(s * 0.16)}" fill="none" stroke-linecap="round"/>`;
  return arm(-0.25, 0.7) + arm(0, 1) + arm(0.25, 0.6) + arm(0.1, 0.45);
}
function shell(x, y, s) {
  return `<path d="M${f(x - s * 0.5)} ${f(y)} Q${f(x)} ${f(y - s * 1.1)} ${f(x + s * 0.5)} ${f(y)} Z" fill="${lin([[0, '#FFE9C9'], [1, '#F2B98A']])}"/>` + [-0.25, 0, 0.25].map((d) => `<path d="M${f(x)} ${f(y - s * 0.05)} L${f(x + d * s * 1.2)} ${f(y - s * 0.7)}" stroke="#E7A274" stroke-width="${f(s * 0.06)}"/>`).join('');
}
function bubbles(x, y, r) {
  let out = '';
  for (let k = 0; k < 4; k++) out += `<circle cx="${f(x + (r() - 0.5) * 20)}" cy="${f(y - k * 18)}" r="${f(2 + r() * 4)}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/>`;
  return out;
}
function mushroom(x, y, s, cap, glow = false) {
  return (glow ? `<circle cx="${f(x)}" cy="${f(y - s * 0.7)}" r="${f(s * 1.2)}" fill="${rad([[0, cap, 0.45], [1, cap, 0]])}"/>` : '') + contact(x, y + 1, s * 0.5)
    + `<path d="M${f(x - s * 0.15)} ${f(y)} Q${f(x - s * 0.18)} ${f(y - s * 0.4)} ${f(x - s * 0.1)} ${f(y - s * 0.6)} L${f(x + s * 0.1)} ${f(y - s * 0.6)} Q${f(x + s * 0.18)} ${f(y - s * 0.4)} ${f(x + s * 0.15)} ${f(y)}Z" fill="#FFF3E2"/>`
    + `<path d="M${f(x - s * 0.55)} ${f(y - s * 0.55)} Q${f(x - s * 0.5)} ${f(y - s * 1.15)} ${f(x)} ${f(y - s * 1.15)} Q${f(x + s * 0.5)} ${f(y - s * 1.15)} ${f(x + s * 0.55)} ${f(y - s * 0.55)} Q${f(x)} ${f(y - s * 0.45)} ${f(x - s * 0.55)} ${f(y - s * 0.55)}Z" fill="${clay('#fff', cap, cap)}"/>`
    + `<circle cx="${f(x - s * 0.2)}" cy="${f(y - s * 0.85)}" r="${f(s * 0.09)}" fill="#fff" opacity=".85"/><circle cx="${f(x + s * 0.18)}" cy="${f(y - s * 0.95)}" r="${f(s * 0.07)}" fill="#fff" opacity=".85"/>`;
}
function pumpkin(x, y, s) {
  return contact(x, y + 1, s * 0.6) + [[-0.28, 0.42], [0.28, 0.42], [0, 0.48]].map(([dx, rx], k) => `<ellipse cx="${f(x + dx * s)}" cy="${f(y - s * 0.4)}" rx="${f(rx * s)}" ry="${f(s * 0.42)}" fill="${k === 2 ? '#FFA23A' : '#F2861C'}"/>`).join('')
    + `<rect x="${f(x - s * 0.05)}" y="${f(y - s * 0.95)}" width="${f(s * 0.1)}" height="${f(s * 0.2)}" rx="${f(s * 0.03)}" fill="#6B8A2E"/>`;
}
function cloud(x, y, s, base, under) {
  return [[-0.6, 0.1, 0.42], [-0.15, -0.15, 0.55], [0.35, 0, 0.45], [0.7, 0.15, 0.3]].map(([dx, dy, r]) => `<circle cx="${f(x + dx * s)}" cy="${f(y + dy * s)}" r="${f(r * s)}" fill="${base}"/>`).join('')
    + `<ellipse cx="${f(x + s * 0.05)}" cy="${f(y + s * 0.3)}" rx="${f(s * 0.85)}" ry="${f(s * 0.16)}" fill="${under}"/>`;
}
function rays(W, H, o = 0.16) {
  const c = rad([[0, '#ffffff', o], [1, '#ffffff', 0]], 0.1, 0, 1);
  return `<g opacity=".8">${[[-40, 90], [40, 70], [120, 60]].map(([x, w]) => `<path d="M${x} -20 L${x + w} -20 L${x + w + W * 0.55} ${H * 0.55} L${x + W * 0.45} ${H * 0.55}Z" fill="${c}"/>`).join('')}</g>`;
}
function vignette(W, H, c, o) {
  return `<rect width="${W}" height="${H}" fill="${rad([[0, c, 0], [0.62, c, 0], [1, c, o]], 0.5, 0.5, 0.75)}"/>`;
}
function stars(W, H, r, n, color = '#BFF4FF') {
  let out = '';
  for (let k = 0; k < n; k++) out += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${f(0.8 + r() * 1.8)}" fill="${color}" opacity="${f(0.4 + r() * 0.6)}"/>`;
  return out;
}
function fireflies(x0, y0, w, h, r, n) {
  let out = '';
  for (let k = 0; k < n; k++) { const x = x0 + r() * w, y = y0 + r() * h; out += `<circle cx="${f(x)}" cy="${f(y)}" r="5" fill="${rad([[0, '#E9FF9A', 0.9], [1, '#E9FF9A', 0]])}"/><circle cx="${f(x)}" cy="${f(y)}" r="1.4" fill="#F7FFD0"/>`; }
  return out;
}

// ── world palettes ────────────────────────────────────────────────────────
const P = {
  garden: {
    sky: ['#38B6FF', '#9BE8FF'], far: '#6FCB8C', ground: ['#C6F04A', '#8FD62A', '#5DB022'],
    bush: ['#9BE05A', '#4FB52E', '#2B7A22'], bush2: ['#7ED957', '#3DA234', '#1F6B2A'], dark: ['#4AA84A', '#2B7F3A', '#155A2A'],
    trunk: ['#C9833F', '#8A4F22'], rock: ['#F2D3A2', '#C29466', '#8A6448'], path: ['#FFF0C8', '#F2D59A', '#D9B577'], flower: '#FFB3D1',
    water: ['#5FD3FF', '#2EA6E8'], vig: '#0F4A20', mood: 'day',
  },
  ocean: {
    sky: ['#1E6FB8', '#3FB4E6'], far: '#2A8CC4', ground: ['#D8F28A', '#A9DB6A', '#6FB87A'],
    bush: ['#7EDB9A', '#3FAE7A', '#1F7A5E'], bush2: ['#6FC7C9', '#2F9AA6', '#1A6A7A'], dark: ['#3E9C8A', '#256E6A', '#14484C'],
    trunk: ['#7AA88C', '#3E6A5A'], rock: ['#B9D2CF', '#7FA6A6', '#567A80'], path: ['#FFF3CF', '#F6DFA8', '#D9BD82'], flower: '#FF7FB8',
    water: ['#7FE8FF', '#38B8E8'], vig: '#0A2A55', mood: 'sea',
  },
  candy: {
    sky: ['#FF9CC8', '#FFE1EF'], far: '#F7B4D6', ground: ['#FFE3EF', '#FFC1DC', '#F29AC2'],
    bush: ['#FFD1E6', '#FF8DC0', '#D9529A'], bush2: ['#E3C9FF', '#B98AF0', '#8A55D0'], dark: ['#F08ABF', '#C95A98', '#963C74'],
    trunk: ['#FFF6F0', '#F2D6E2'], rock: ['#FFF3DA', '#F3C995', '#C9925E'], path: ['#FFFDF7', '#FFE7F1', '#F7C3D9'], flower: '#FFFFFF',
    water: ['#FFC4E2', '#F38DBF'], vig: '#8A2A5C', mood: 'candy',
  },
  autumn: {
    sky: ['#FFB25C', '#FFE6B0'], far: '#E8A46A', ground: ['#FFD27A', '#F5AE4E', '#D9842E'],
    bush: ['#FFB04A', '#F07A22', '#B84A14'], bush2: ['#FF8A5C', '#E2483A', '#9E2A22'], dark: ['#C97A4A', '#8E4A3A', '#5E2E2E'],
    trunk: ['#9A6A4A', '#5E3E2E'], rock: ['#E9B9A8', '#9E6E7A', '#6A4A5E'], path: ['#FFF0CF', '#FAD79A', '#E2B36E'], flower: '#FFE27A',
    water: ['#8FE0F0', '#4AB4D4'], vig: '#5A2410', mood: 'day',
  },
  dream: {
    sky: ['#1B1B5E', '#4A3AA8'], far: '#3E3A9A', ground: ['#6E8A3A', '#4E6E2E', '#2E4A22'],
    bush: ['#4FD1B5', '#2A8F8E', '#1A5560'], bush2: ['#5B8AE0', '#3A55B8', '#24307A'], dark: ['#2E4A8A', '#1E2E66', '#121A44'],
    trunk: ['#4A3A7A', '#2A2050'], rock: ['#8A86D8', '#5A55A8', '#3A3478'], path: ['#E9E4FF', '#C9BFFF', '#9A8CE0'], flower: '#C9A8FF',
    water: ['#8FA8FF', '#5A6AE0'], vig: '#0A0A30', mood: 'night',
  },
};

// ── gameplay / home backdrop: a clearing framed by big shapes ─────────────
export function stageScene(world, W = 400, H = 860) {
  const p = P[world.id] || P.garden;
  begin('st');
  const r = rng([...world.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 11));
  let back = '', mid = '', front = '';
  const sky = `<rect width="${W}" height="${H}" fill="${lin([[0, p.sky[0]], [0.42, p.sky[1]], [1, p.sky[1]]])}"/>`;
  const groundTop = H * 0.4;
  const ground = `<path d="M-20 ${groundTop + 30} C ${W * 0.3} ${groundTop - 10} ${W * 0.7} ${groundTop + 10} ${W + 20} ${groundTop - 5} L ${W + 20} ${H + 20} L -20 ${H + 20}Z" fill="${lin([[0, p.ground[1]], [1, p.ground[2]]])}"/>`
    + `<ellipse cx="${W / 2}" cy="${H * 0.62}" rx="${W * 0.62}" ry="${H * 0.36}" fill="${rad([[0, p.ground[0]], [0.65, p.ground[0], 0.6], [1, p.ground[0], 0]])}"/>`;
  let patches = '';
  for (let k = 0; k < 9; k++) patches += patch(W * (0.1 + r() * 0.8), groundTop + 60 + r() * (H - groundTop - 120), 16 + r() * 26, p.ground[2], 0.22);

  if (p.mood === 'day' || p.mood === 'candy') {
    back += p.mood === 'candy'
      ? cloud(80, 120, 60, '#FFFFFF', '#FFD3E6') + cloud(310, 70, 44, '#FFFFFF', '#FFD3E6')
      : cloud(90, 140, 56, '#FFFFFF', '#D8F1FF') + `<circle cx="${W - 70}" cy="80" r="90" fill="${rad([[0, '#FFF6C2', 0.7], [1, '#FFF6C2', 0]])}"/>`;
    // far tree line, hazy
    let far = '';
    for (let x = -20; x < W + 40; x += 34 + r() * 20) far += `<circle cx="${f(x)}" cy="${f(groundTop - 8 + r() * 10)}" r="${f(26 + r() * 18)}" fill="${p.far}"/>`;
    back += `<g opacity=".7">${far}</g>`;
    // horizon bushes, bigger at the sides
    for (let x = -10; x < W + 30; x += 46 + r() * 30) {
      const edge = Math.abs(x - W / 2) / (W / 2);
      if (edge < 0.35 && r() < 0.6) continue;
      mid += bush(x, groundTop + 18 + r() * 12, 22 + edge * 26 + r() * 8, r() < 0.5 ? p.bush : p.bush2, r);
    }
    if (p.mood === 'candy') {
      mid += lollipopTree(46, groundTop + 40, 46, '#FF6FA8', '#D9407E') + lollipopTree(W - 40, groundTop + 30, 54, '#7FD0FF', '#3E8FD9');
      front += gumdrop(36, H - 120, 30, '#B98AF0', '#7E4FC9') + gumdrop(W - 46, H - 150, 34, '#FFD25A', '#E89A1A');
    } else {
      // big framing canopies at the top corners
      front += `<path d="${smooth(blobPts(-10, 70, 150, 150, 10, 0.16, r))}" fill="${clay(p.dark[0], p.dark[1], p.dark[2])}"/>`;
      front += `<path d="${smooth(blobPts(W + 30, 120, 140, 170, 10, 0.16, r))}" fill="${clay(p.dark[0], p.dark[1], p.dark[2])}"/>`;
      front += tree(W - 30, groundTop + 70, 52, p.bush2, p.trunk, r);
      front += stump(W - 70, H - 230, 40);
      front += fence(70, groundTop + 80, 36);
    }
    front += bush(10, H - 70, 64, p.dark, r) + bush(W - 6, H - 40, 70, p.dark, r);
    front += leaf(40, H + 10, 120, -24, p.dark) + leaf(W - 40, H + 16, 130, 28, p.dark);
    for (let k = 0; k < 8; k++) {
      const x = r() < 0.5 ? 20 + r() * 80 : W - 100 + r() * 80, y = groundTop + 70 + r() * (H - groundTop - 180);
      front += r() < 0.5 ? tuft(x, y, 10 + r() * 6, p.bush[1]) : flower(x, y, 4, p.flower);
    }
  } else if (p.mood === 'sea') {
    // underwater: deep blue above, kelp silhouettes, a bright sandy-green seabed
    back += `<rect width="${W}" height="${H * 0.6}" fill="${lin([[0, '#1A5FA8'], [1, '#3FB4E6', 0]])}"/>`;
    let kelp = '';
    for (let k = 0; k < 6; k++) { const x = 30 + k * 70 + r() * 20; kelp += `<path d="M${f(x)} ${groundTop + 40} C${f(x - 30)} ${groundTop - 80} ${f(x + 40)} ${groundTop - 180} ${f(x)} ${groundTop - 300}" stroke="#2A78B8" stroke-width="${f(18 + r() * 14)}" fill="none" stroke-linecap="round"/>`; }
    back += `<g opacity=".45">${kelp}</g>`;
    for (let k = 0; k < 5; k++) back += `<path d="M${f(r() * W)} 0 l${f(40 + r() * 40)} 0 l${f(60 + r() * 60)} ${H * 0.5} l-30 0Z" fill="#BFF0FF" opacity=".08"/>`;
    mid += bush(-6, groundTop + 30, 52, p.bush, r) + bush(W + 4, groundTop + 10, 60, p.bush2, r);
    mid += rock(70, groundTop + 50, 34, p.rock, r) + rock(W - 80, groundTop + 60, 30, p.rock, r);
    front += seaweed(52, H - 160, 120, '#E06AB8') + seaweed(W - 70, H - 260, 140, '#C05AE0') + seaweed(W - 40, H - 120, 100, '#E06AB8');
    front += coral(40, H - 90, 60, '#FF8A6A') + coral(W - 30, H - 70, 70, '#FFB24A');
    front += shell(110, H - 60, 22) + shell(W - 120, H - 40, 18);
    front += rock(20, H - 30, 60, p.rock, r) + rock(W - 10, H - 10, 70, p.rock, r);
    for (let k = 0; k < 4; k++) front += bubbles(40 + r() * (W - 80), groundTop + r() * 300, r);
    // caustic light ripples on the seabed
    let ca = '';
    for (let k = 0; k < 10; k++) { const y = groundTop + 80 + k * 46; ca += `<path d="M-10 ${f(y)} Q ${W * 0.25} ${f(y - 14 + r() * 28)} ${W / 2} ${f(y)} T ${W + 10} ${f(y)}" stroke="#ffffff" stroke-opacity=".14" stroke-width="2" fill="none"/>`; }
    patches += ca;
  } else {
    // night: moon glow, layered violet clouds, glowing leaves and fireflies
    back += stars(W, H * 0.45, r, 50) + `<circle cx="${W - 60}" cy="90" r="150" fill="${rad([[0, '#FFF9B8', 0.85], [0.35, '#FFF3A0', 0.4], [1, '#FFF3A0', 0]])}"/><circle cx="${W - 60}" cy="90" r="46" fill="#FFF7C4"/>`;
    back += `<g opacity=".9">${cloud(80, 150, 90, '#3A3AA0', '#2E2E86')}${cloud(300, 230, 110, '#4A3AB0', '#3A2E96')}${cloud(140, 320, 120, '#3E35A6', '#30288A')}</g>`;
    mid += bush(-10, groundTop + 30, 70, p.bush, r, false) + bush(W + 10, groundTop + 10, 80, p.bush2, r, false);
    front += leaf(30, H - 120, 160, -30, p.bush) + leaf(90, H - 60, 120, 10, p.bush2) + leaf(W - 30, H - 100, 170, 32, p.bush) + leaf(W - 90, H - 40, 120, -8, p.bush2);
    front += mushroom(120, H - 140, 26, '#8A7CFF', true) + mushroom(W - 140, H - 180, 30, '#5FD6FF', true);
    front += fireflies(20, groundTop, W - 40, H - groundTop - 100, r, 10);
  }
  if (world.id === 'autumn') for (let k = 0; k < 10; k++) { const x = r() * W, y = r() * H * 0.9; front += `<path d="M${f(x)} ${f(y)} q 6 -8 0 -14 q -6 6 0 14Z" fill="${['#FF8C3A', '#E8503A', '#FFC93A'][k % 3]}" transform="rotate(${f(r() * 360)} ${f(x)} ${f(y - 7)})"/>`; }
  const light = p.mood === 'night' ? '' : rays(W, H, p.mood === 'sea' ? 0.12 : 0.18);
  return `<svg class="pw-wdecor" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>${DEFS.join('')}</defs>`
    + sky + back + ground + patches + mid + front + light + vignette(W, H, p.vig, p.mood === 'night' ? 0.55 : 0.4) + `</svg>`;
}

// ── Journey map field: a winding path through the world with props around it ──
export function mapScene(world, W, H, nodes, seed = 1) {
  const p = P[world.id] || P.garden;
  begin('mp');
  const r = rng(seed * 7919 + [...world.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 3));
  const night = p.mood === 'night';
  let out = `<rect width="${W}" height="${H}" fill="${lin([[0, p.ground[1]], [0.5, p.ground[0]], [1, p.ground[1]]])}"/>`;
  if (night) out += stars(W, H, r, 60, '#9FF4FF');
  for (let k = 0; k < 14; k++) out += patch(r() * W, r() * H, 30 + r() * 50, k % 2 ? p.ground[2] : '#ffffff', k % 2 ? 0.18 : 0.12);

  // sample the level path densely so props can keep clear of it
  const path = smooth(nodes, false);
  const samples = [];
  for (let i = 0; i < nodes.length - 1; i++) for (let t = 0; t <= 1; t += 0.1) samples.push([nodes[i][0] + (nodes[i + 1][0] - nodes[i][0]) * t, nodes[i][1] + (nodes[i + 1][1] - nodes[i][1]) * t]);
  const clear = (x, y, d) => samples.every(([sx, sy]) => (sx - x) ** 2 + (sy - y) ** 2 > d * d);

  // a river crossing the path twice, with bridges where they meet
  const rivers = [];
  [3, 8].forEach((i) => {
    if (i + 1 >= nodes.length) return;
    const y = (nodes[i][1] + nodes[i + 1][1]) / 2;
    const bx = (nodes[i][0] + nodes[i + 1][0]) / 2;
    const pts = [[-30, y + 30], [W * 0.25, y - 18 + r() * 20], [bx, y], [W * 0.75, y + 14 - r() * 20], [W + 30, y - 26]];
    const d = smooth(pts, false);
    rivers.push({ d, bx, by: y, ang: Math.atan2(nodes[i + 1][1] - nodes[i][1], nodes[i + 1][0] - nodes[i][0]) * 180 / Math.PI });
  });
  for (const rv of rivers) {
    out += `<path d="${rv.d}" stroke="${p.ground[2]}" stroke-opacity=".7" stroke-width="58" fill="none" stroke-linecap="round"/>`;
    out += `<path d="${rv.d}" stroke="${lin([[0, p.water[0]], [1, p.water[1]]])}" stroke-width="44" fill="none" stroke-linecap="round"/>`;
    out += `<path d="${rv.d}" stroke="#ffffff" stroke-opacity=".35" stroke-width="3" stroke-dasharray="18 26" fill="none" transform="translate(0 -8)"/>`;
    out += `<path d="${rv.d}" stroke="#ffffff" stroke-opacity=".25" stroke-width="2" stroke-dasharray="10 40" fill="none" transform="translate(0 9)"/>`;
  }

  // the level path: soft dark rim, sand, lighter centre
  out += `<path d="${path}" stroke="${p.ground[2]}" stroke-opacity=".45" stroke-width="62" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 4)"/>`;
  out += `<path d="${path}" stroke="${p.path[2]}" stroke-width="56" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += `<path d="${path}" stroke="${p.path[1]}" stroke-width="48" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += `<path d="${path}" stroke="${p.path[0]}" stroke-width="26" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>`;
  for (let k = 0; k < samples.length; k += 3) { const [x, y] = samples[k]; out += `<ellipse cx="${f(x + (r() - 0.5) * 34)}" cy="${f(y + (r() - 0.5) * 10)}" rx="${f(2 + r() * 3)}" ry="${f(1.5 + r() * 2)}" fill="${p.path[2]}" opacity=".7"/>`; }

  // bridges over the river
  for (const rv of rivers) {
    let br = `<g transform="translate(${f(rv.bx)} ${f(rv.by)}) rotate(${f(rv.ang - 90)})">`;
    br += `<rect x="-34" y="-36" width="68" height="72" rx="6" fill="rgba(40,25,10,.25)" transform="translate(0 5)"/>`;
    for (let k = 0; k < 6; k++) br += `<rect x="-32" y="${-34 + k * 11.6}" width="64" height="10" rx="3" fill="${lin([[0, '#E8B074'], [1, '#B97A42']])}"/>`;
    br += `<rect x="-38" y="-40" width="8" height="80" rx="3" fill="#9A6236"/><rect x="30" y="-40" width="8" height="80" rx="3" fill="#9A6236"/>`;
    br += `<circle cx="-34" cy="-40" r="5" fill="#C98A4A"/><circle cx="34" cy="-40" r="5" fill="#C98A4A"/><circle cx="-34" cy="40" r="5" fill="#C98A4A"/><circle cx="34" cy="40" r="5" fill="#C98A4A"/></g>`;
    out += br;
  }

  // props, placed back-to-front, kept off the path
  const props = [];
  const tries = Math.round(H / 26);
  for (let k = 0; k < tries; k++) {
    const side = r() < 0.5;
    const x = side ? r() * W * 0.3 : W - r() * W * 0.3;
    const y = 40 + r() * (H - 60);
    const s = 18 + r() * 22;
    if (!clear(x, y, 48 + s * 0.6)) continue;
    if (rivers.some((rv) => Math.abs(y - rv.by) < 46)) continue;
    props.push([y, x, s, r()]);
  }
  props.sort((a, b) => a[0] - b[0]);
  for (const [y, x, s, t] of props) {
    if (p.mood === 'candy') out += t < 0.35 ? lollipopTree(x, y, s * 1.1, t < 0.17 ? '#FF6FA8' : '#7FD0FF', t < 0.17 ? '#D9407E' : '#3E8FD9') : t < 0.7 ? gumdrop(x, y, s * 0.8, ['#B98AF0', '#FFD25A', '#7FE0B0'][Math.floor(t * 10) % 3], '#7E4FC9') : bush(x, y, s * 0.8, p.bush, r);
    else if (p.mood === 'sea') out += t < 0.3 ? coral(x, y, s * 1.2, ['#FF8A6A', '#FFB24A', '#E06AB8'][Math.floor(t * 10) % 3]) : t < 0.55 ? seaweed(x, y, s * 2.2, '#E06AB8') : t < 0.8 ? rock(x, y, s, p.rock, r) : bush(x, y, s * 0.8, p.bush2, r);
    else if (night) out += t < 0.4 ? bush(x, y, s, t < 0.2 ? p.bush : p.bush2, r, false) : t < 0.7 ? mushroom(x, y, s * 0.6, t < 0.55 ? '#8A7CFF' : '#5FD6FF', true) : rock(x, y, s * 0.8, p.rock, r);
    else out += t < 0.25 ? tree(x, y, s * 0.9, t < 0.12 ? p.bush : p.bush2, p.trunk, r) : t < 0.5 ? bush(x, y, s, t < 0.37 ? p.bush : p.bush2, r) : t < 0.62 ? (world.id === 'autumn' ? pumpkin(x, y, s * 0.6) : pine(x, y, s * 1.4, p.dark)) : t < 0.74 ? rock(x, y, s * 0.9, p.rock, r) : t < 0.82 ? stump(x, y, s * 0.6) : t < 0.88 ? fence(x, y, s * 0.8) : flower(x, y, 4, p.flower) + flower(x + 10, y + 4, 3.5, '#FFFFFF');
  }
  if (night) out += fireflies(0, 0, W, H, r, 18);
  return `<svg class="pw-wdecor" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><defs>${DEFS.join('')}</defs>${out}${vignette(W, H, p.vig, 0.28)}</svg>`;
}
