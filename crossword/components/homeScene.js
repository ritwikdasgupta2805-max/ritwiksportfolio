// Home-screen illustration: a crossword world. A giant crossword board stretches back to the
// horizon under a soft sky, with glossy letter tiles drifting overhead. Same painted, soft style
// as GRID POP's scenery (gradients and highlights, no outlines), built as one SVG string.

const W = 400, H = 900;
const TILE_COLORS = [
  ['#FF8C99', '#FF5E73', '#EC3D55', '#B82640'],
  ['#FFE57A', '#FFC93A', '#FFAE1A', '#D9840A'],
  ['#7FE2FF', '#3CCBF0', '#1BA9DE', '#127FB0'],
  ['#C9A8FF', '#A97CF5', '#7F52D9', '#5A35A8'],
  ['#93EE5A', '#62D63A', '#3FB926', '#2C8F1A'],
  ['#FFB070', '#FF9B45', '#F07A1E', '#C25A12'],
];

// The crossword lying on the ground (row 0 is the far edge). '#' = black square, '.' = empty.
const FLOOR = [
  '#..#.....#.',
  '#.ACROSS.#.',
  '#..L#.#..#.',
  '..#U.DAILY.',
  '#.#E#.#.#.#',
  '.#..WORD.#.',
  '#.#.#.#.#..',
  '.#..YES..#.',
  '#.#.#..#.#.',
];

const r1 = (n) => Math.round(n * 10) / 10;

function floor() {
  const rows = FLOOR.length, cols = FLOOR[0].length;
  // simple perspective: depth z grows toward the horizon
  const horizon = 500, vx = W / 2, A = 560, B = 170, zNear = 1.5, zFar = 1.5 + rows * 0.62;
  const proj = (u, z) => [vx + (u * B) / z, horizon + A / z];
  const zAt =(r) => zFar - (r * (zFar - zNear)) / rows; // r = 0 far edge … rows = near edge
  let cells = '', letters = '';
  for (let r = 0; r < rows; r++) {
    const zf = zAt(r), zn = zAt(r + 1);
    const depth = r / rows; // 0 far … 1 near
    for (let c = 0; c < cols; c++) {
      const ch = FLOOR[r][c];
      const u0 = c - cols / 2, u1 = u0 + 1, g = 0.07;
      const pts = [proj(u0 + g, zf - g * 0.6), proj(u1 - g, zf - g * 0.6), proj(u1 - g, zn + g * 0.6), proj(u0 + g, zn + g * 0.6)];
      const poly = pts.map((p) => p.map(r1).join(',')).join(' ');
      if (ch === '#') { cells += `<polygon points="${poly}" fill="#B9874F" opacity="${0.35 + depth * 0.4}"/>`; continue; }
      cells += `<polygon points="${poly}" fill="url(#cwh-cell)" opacity="${0.55 + depth * 0.45}"/>`;
      // a soft bottom edge so each square reads as a raised tile
      cells += `<polyline points="${[pts[3], pts[2]].map((p) => p.map(r1).join(',')).join(' ')}" stroke="#E2C493" stroke-width="${r1(1 + depth * 3)}" stroke-linecap="round" fill="none" opacity="${0.5 + depth * 0.5}"/>`;
      if (ch !== '.') {
        const [cx, cy] = proj((u0 + u1) / 2, (zf + zn) / 2);
        const size = (B / ((zf + zn) / 2)) * 0.62;
        const squash = Math.max(0.45, Math.min(0.8, (pts[3][1] - pts[0][1]) / (pts[1][0] - pts[0][0])));
        letters += `<text x="0" y="0" transform="translate(${r1(cx)} ${r1(cy + size * squash * 0.36)}) scale(1 ${r1(squash)})" font-size="${r1(size)}" fill="#7A4E28" opacity="${0.55 + depth * 0.45}">${ch}</text>`;
      }
    }
  }
  return `<g>${cells}</g><g font-family="Fredoka, Nunito, Arial Rounded MT Bold, sans-serif" font-weight="700" text-anchor="middle">${letters}</g>`;
}

function tile(x, y, s, rot, ch, k, delay) {
  const [top, mid, bot, base] = TILE_COLORS[k % TILE_COLORS.length];
  const rad = s * 0.26;
  return `<g class="cwh-float" style="animation-delay:${delay}s" transform="translate(${x} ${y}) rotate(${rot})">
    <ellipse cx="0" cy="${r1(s * 0.78)}" rx="${r1(s * 0.42)}" ry="${r1(s * 0.09)}" fill="#1E4C8C" opacity=".12"/>
    <rect x="${-s / 2}" y="${-s / 2 + s * 0.09}" width="${s}" height="${s}" rx="${rad}" fill="${base}"/>
    <rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="${rad}" fill="url(#cwh-g${k % TILE_COLORS.length})"/>
    <rect x="${r1(-s * 0.36)}" y="${r1(-s * 0.44)}" width="${r1(s * 0.72)}" height="${r1(s * 0.32)}" rx="${r1(s * 0.16)}" fill="#fff" opacity=".5"/>
    <text x="0" y="${r1(s * 0.2)}" font-size="${r1(s * 0.6)}" fill="#fff" stroke="${base}" stroke-opacity=".35" stroke-width="${r1(s * 0.03)}">${ch}</text>
  </g>`;
}

function cloud(x, y, s, o = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}">
    <ellipse cx="0" cy="8" rx="46" ry="16" fill="#fff"/>
    <circle cx="-18" cy="0" r="17" fill="#fff"/><circle cx="6" cy="-8" r="22" fill="#fff"/><circle cx="28" cy="2" r="14" fill="#fff"/>
    <ellipse cx="0" cy="14" rx="44" ry="7" fill="#D6EEFF" opacity=".8"/>
  </g>`;
}

export function homeScene() {
  const grads = TILE_COLORS.map(([t, m, b], i) => `<linearGradient id="cwh-g${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t}"/><stop offset=".5" stop-color="${m}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('');
  // a faint crossword printed across the sky, like a watermark, with a few words in it
  const SKY = [
    '#....#....#.',
    '.W..#.HINT.#',
    '.O.#.#....#.',
    'GRID.#..#...',
    '.D..#...#.#.',
    '#..#....#...',
    '.#...#PLAY.#',
    '..#.#.....#.',
    '#.SOLVED.#..',
  ]
  let ghost = '';
  const G = 34, ox = -4, oy = 112;
  SKY.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '#') return;
    const x = ox + c * G, y = oy + r * G;
    ghost += `<rect x="${x}" y="${y}" width="${G - 5}" height="${G - 5}" rx="8" fill="#fff" opacity="${ch === '.' ? 0.08 : 0.2}"/>`;
    if (ch !== '.') ghost += `<text x="${x + (G - 5) / 2}" y="${y + G * 0.62}" font-size="${G * 0.5}" fill="#fff" opacity=".42">${ch}</text>`;
  }));
  const tiles = [
    // x, y, size, rotation, letter, colour, delay
    [42, 120, 40, -12, 'A', 0, 0], [362, 96, 34, 10, 'Z', 3, 0.6], [26, 300, 30, 8, 'Q', 2, 1.1],
    [374, 262, 42, -8, 'K', 1, 0.3], [70, 440, 26, 14, 'E', 4, 1.6], [344, 430, 30, -14, 'J', 5, 0.9],
    [196, 46, 24, 6, 'M', 4, 1.3], [128, 200, 18, -10, 'I', 5, 2], [282, 182, 20, 12, 'O', 0, 1.8],
  ].map(([x, y, s, rot, ch, k, d]) => tile(x, y, s, rot, ch, k, d)).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cwh-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55BDFF"/><stop offset=".5" stop-color="#A7E2FF"/><stop offset=".56" stop-color="#E4F6FF"/></linearGradient>
    <linearGradient id="cwh-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6E3C1"/><stop offset="1" stop-color="#E9C99A"/></linearGradient>
    <linearGradient id="cwh-cell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF6"/><stop offset="1" stop-color="#FFF1D8"/></linearGradient>
    <linearGradient id="cwh-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EAF8FF" stop-opacity=".95"/><stop offset="1" stop-color="#EAF8FF" stop-opacity="0"/></linearGradient>
    <radialGradient id="cwh-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF6C8"/><stop offset=".55" stop-color="#FFE58A" stop-opacity=".9"/><stop offset="1" stop-color="#FFE58A" stop-opacity="0"/></radialGradient>
    ${grads}
  </defs>
  <rect width="${W}" height="${H}" fill="url(#cwh-sky)"/>
  <circle cx="318" cy="168" r="70" fill="url(#cwh-sun)"/>
  <circle cx="318" cy="168" r="30" fill="#FFF3B0"/>
  <g font-family="Fredoka, Nunito, Arial Rounded MT Bold, sans-serif" font-weight="700" text-anchor="middle">${ghost}</g>
  ${cloud(70, 250, 0.85, 0.9)}${cloud(330, 360, 1, 0.85)}${cloud(150, 455, 0.75, 0.75)}
  <rect x="0" y="500" width="${W}" height="${H - 500}" fill="url(#cwh-ground)"/>
  ${floor()}
  <rect x="0" y="492" width="${W}" height="60" fill="url(#cwh-haze)"/>
  <g font-family="Fredoka, Nunito, Arial Rounded MT Bold, sans-serif" font-weight="700" text-anchor="middle">${tiles}</g>
  <g fill="#fff">
    <path d="M100 360l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" opacity=".8"/>
    <path d="M300 60l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z" opacity=".75"/>
    <path d="M250 400l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" opacity=".7"/>
    <path d="M24 520l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" opacity=".6"/>
  </g>
</svg>`;
}
