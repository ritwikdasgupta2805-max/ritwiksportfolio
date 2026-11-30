// Completion celebration: a colour wave across the grid, letters popping, then confetti.
// Variants are picked from the puzzle id so completions don't all feel identical.

const COLORS = ['#A5ED35', '#35CBEF', '#FF596D', '#FFFFFF', '#FFC94A', '#8FB0FF'];

export function variantFor(id) {
  let x = 0;
  for (const ch of id) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x;
}

const WAVES = [
  // diagonal sweep from the top-left
  (c) => (c.r + c.c) * 38,
  // ripple outward from the final letter
  (c, f) => Math.hypot(c.r - f.r, c.c - f.c) * 55,
  // rows cascade
  (c) => c.r * 70 + c.c * 18,
  // from the centre out
  (c, f, m) => Math.hypot(c.r - (m.h - 1) / 2, c.c - (m.w - 1) / 2) * 60,
];

export const MESSAGES = ['Solved!', 'Brilliant!', 'Nailed it!', 'Superb!', 'Well played!', 'Wonderful!', 'Spot on!'];

/**
 * Run the grid part of the celebration. Resolves when it's time to show the result card.
 * grid: createGrid() instance; finalCell: index of the last letter entered.
 */
export function celebrateGrid(grid, model, finalCell, { variant = 0, reduced = false } = {}) {
  const white = model.cells.filter((c) => !c.block);
  if (reduced) {
    grid.flash(white.map((c) => c.i), 'cw-solved-calm', { ms: 600 });
    return new Promise((r) => setTimeout(r, 450));
  }
  const f = model.cells[finalCell] || white[white.length - 1];
  grid.flash([f.i], 'cw-final', { ms: 520 });
  const wave = WAVES[variant % WAVES.length];
  const delays = white.map((c) => 260 + wave(c, f, model));
  grid.flash(white.map((c) => c.i), 'cw-wave', { delays, ms: 700 });
  grid.el.classList.add('cw-grid--solved');
  const longest = Math.max(...delays);
  return new Promise((r) => setTimeout(r, Math.min(1700, longest + 520)));
}

/** Confetti on a full-screen canvas. Three launch styles. */
export function confetti(host, { variant = 0, around = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'cw-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = host.clientWidth, H = host.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const box = around || { x: W / 2, y: H * 0.4, w: 0, h: 0 };
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const parts = [];
  const add = (x, y, vx, vy) => parts.push({
    x, y, vx, vy, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.35,
    size: 5 + Math.random() * 6, color: COLORS[(Math.random() * COLORS.length) | 0],
    shape: Math.random() < 0.6 ? 'rect' : 'dot', life: 0, wob: Math.random() * 6.3,
  });
  const style = variant % 3;
  if (style === 0) { // burst from the grid
    for (let i = 0; i < 120; i++) { const a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 9; add(cx, cy, Math.cos(a) * s, Math.sin(a) * s - 4); }
  } else if (style === 1) { // two side cannons
    for (let i = 0; i < 70; i++) { add(0, H * 0.7, 6 + Math.random() * 9, -10 - Math.random() * 9); add(W, H * 0.7, -6 - Math.random() * 9, -10 - Math.random() * 9); }
  } else { // gentle rain over the grid
    for (let i = 0; i < 130; i++) add(box.x - 20 + Math.random() * (box.w + 40), -20 - Math.random() * H * 0.5, (Math.random() - 0.5) * 2, 2 + Math.random() * 3);
  }
  let raf = 0, last = performance.now();
  const stop = () => { cancelAnimationFrame(raf); canvas.remove(); };
  const tick = (t) => {
    const dt = Math.min(2.5, (t - last) / 16.7); last = t;
    g.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of parts) {
      p.life += dt;
      p.vy += 0.32 * dt; p.vx *= 0.985; p.vy *= 0.985;
      p.x += (p.vx + Math.sin(p.wob + p.life * 0.15) * 0.6) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > H + 30 || p.life > 200) continue;
      alive++;
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, (200 - p.life) / 40));
      g.translate(p.x, p.y); g.rotate(p.rot);
      g.fillStyle = p.color;
      if (p.shape === 'rect') g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else { g.beginPath(); g.arc(0, 0, p.size / 3, 0, 7); g.fill(); }
      g.restore();
    }
    if (alive) raf = requestAnimationFrame(tick); else stop();
  };
  raf = requestAnimationFrame(tick);
  return stop;
}
