/**
 * Level 5, the Snow Mountains, painted like a Japanese ink landscape (nihonga / sumi-e): stone pillars
 * rising out of a sea of cloud, each range paler than the one in front, their feet dissolving into fog;
 * gnarled pines in ink on the crests with snow on their pads; a red sun on cold paper.
 *
 * Back to front: far pillars (pale wash) · cloud banks · the sea of cloud · mid cliffs with pines ·
 * near ledges with big pines · a few snowy boughs passing in front. All layers tile over TILE_W.
 */
import { Rng } from "../sim/rng";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const TW = 2048;

const PAPER = "#eef0f0";
const FAR_A = "#aab6c2";
const FAR_B = "#7f8d9b";
const MID = "#3b4652";
const MID_DARK = "#232b33";
const NEAR = "#161b20";
const PINE = "#141a17";
const SNOW = "#f6f8fa";

function canvas(w: number, h: number, res: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = Math.round(w * res);
  c.height = Math.round(h * res);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(res, res);
  g.lineCap = "round";
  g.lineJoin = "round";
  return [c, g];
}
function periodic(seed: number, terms: [number, number][]) {
  const r = new Rng(seed);
  const parts = terms.map(([f, a]) => ({ f, a, p: r.next() * TAU }));
  return (x: number) => parts.reduce((s, q) => s + q.a * Math.sin((q.f * TAU * x) / TW + q.p), 0);
}
const wrapped = (fn: (dx: number) => void) => (fn(0), fn(-TW), fn(TW));
const rgba = (hex: string, a: number) => {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
};

/**
 * A stone pillar in ink wash: a tall ragged column (slightly leaning), dark at the crown and along its
 * edges, the wash fading out to nothing at its foot (where the cloud will be). Brushed vertical texture
 * strokes, snow on the crown and the ledges.
 */
function pillar(g: Ctx, x: number, base: number, w: number, h: number, ink: string, r: Rng, fade = 0.55, snow = 0.8) {
  const lean = r.range(-0.12, 0.12) * w;
  const steps = 18;
  const left: [number, number][] = [], right: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 at the foot, 1 at the crown
    const y = base - h * u;
    // narrower towards the top, bulging a little, with a ragged edge
    const half = (w / 2) * (1 - 0.35 * u) * (1 + 0.12 * Math.sin(u * 7 + x)) + r.range(-w * 0.05, w * 0.05);
    left.push([x + lean * u - half, y]);
    right.push([x + lean * u + half, y]);
  }
  // the crown: a rounded, broken top
  const cx = x + lean, top = base - h;
  g.save();
  g.beginPath();
  g.moveTo(left[0][0], left[0][1]);
  for (const p of left) g.lineTo(p[0], p[1]);
  const cw = right[steps][0] - left[steps][0];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    g.lineTo(left[steps][0] + cw * u, top - Math.sin(u * Math.PI) * cw * 0.32 - r.range(0, cw * 0.1));
  }
  for (let i = steps; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
  g.closePath();
  const gr = g.createLinearGradient(0, top - cw * 0.3, 0, base);
  gr.addColorStop(0, rgba(ink, 1));
  gr.addColorStop(Math.max(0.1, 1 - fade), rgba(ink, 0.85));
  gr.addColorStop(1, rgba(ink, 0));
  g.fillStyle = gr;
  g.fill();
  g.clip();
  // texture: vertical brush strokes, darker down the shadowed (left) side
  for (let i = 0; i < 26; i++) {
    const u = r.range(0, 1);
    const sx = cx - cw / 2 - w * 0.2 + u * (w * 1.1);
    const y0 = top + r.range(0, h * 0.5), len = r.range(h * 0.12, h * 0.45);
    g.strokeStyle = rgba(u < 0.35 ? "#0b0e12" : "#ffffff", u < 0.35 ? r.range(0.12, 0.3) : r.range(0.05, 0.14));
    g.lineWidth = r.range(1.5, 5);
    g.beginPath();
    g.moveTo(sx, y0);
    g.quadraticCurveTo(sx + r.range(-6, 6), y0 + len / 2, sx + r.range(-8, 8), y0 + len);
    g.stroke();
  }
  // ledges with snow lying on them
  if (snow > 0) {
    for (let i = 0; i < 5; i++) {
      const y = top + h * r.range(0.08, 0.6), lx = cx + r.range(-cw * 0.5, cw * 0.3), lw = r.range(cw * 0.15, cw * 0.4);
      g.strokeStyle = rgba(SNOW, snow * r.range(0.5, 0.9));
      g.lineWidth = r.range(2, 4);
      g.beginPath();
      g.moveTo(lx, y);
      g.quadraticCurveTo(lx + lw / 2, y - 3, lx + lw, y + 1);
      g.stroke();
    }
  }
  g.restore();
  // snow on the crown
  if (snow > 0) {
    g.fillStyle = rgba(SNOW, snow);
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const yy = top - Math.sin(u * Math.PI) * cw * 0.3;
      if (i === 0) g.moveTo(left[steps][0] + cw * u, yy);
      else g.lineTo(left[steps][0] + cw * u, yy);
    }
    for (let i = 8; i >= 0; i--) {
      const u = i / 8;
      g.lineTo(left[steps][0] + cw * u, top - Math.sin(u * Math.PI) * cw * 0.3 + 4 + Math.sin(u * 9) * 3);
    }
    g.closePath();
    g.fill();
  }
}

/**
 * An ink pine: a crooked trunk, branches reaching sideways, and flat cloud-shaped needle pads built from
 * many short strokes; snow lying along the top of each pad.
 */
function pine(g: Ctx, x: number, y: number, s: number, r: Rng, ink = PINE, snow = 0.9) {
  const H = 120 * s;
  const lean = r.range(-0.4, 0.4);
  // trunk
  const pts: [number, number][] = [];
  let tx = x;
  for (let i = 0; i <= 6; i++) {
    const u = i / 6;
    tx += r.range(-5, 5) * s + lean * 8 * s;
    pts.push([tx, y - H * u]);
  }
  g.strokeStyle = ink;
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    g.lineWidth = (9 - i * 1.2) * s;
    g.beginPath();
    g.moveTo(pts[i][0], pts[i][1]);
    g.lineTo(pts[i + 1][0], pts[i + 1][1]);
    g.stroke();
  }
  // pads on branches, larger lower down
  const pads = 4 + r.int(0, 2);
  for (let i = 0; i < pads; i++) {
    const u = 0.45 + (i / pads) * 0.55;
    const [bx, by] = pts[Math.min(6, Math.round(u * 6))];
    const dir = i % 2 ? 1 : -1;
    const reach = (1 - u * 0.6) * 46 * s * r.range(0.7, 1.2);
    const px = bx + dir * reach, py = by + r.range(-6, 4) * s;
    g.lineWidth = 2.6 * s;
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo(bx + dir * reach * 0.5, by - 6 * s, px, py);
    g.stroke();
    needlePad(g, px, py, reach * 0.95 + 14 * s, 9 * s, ink, r, snow);
  }
  needlePad(g, pts[6][0], pts[6][1], 26 * s, 9 * s, ink, r, snow);
}

function needlePad(g: Ctx, x: number, y: number, w: number, h: number, ink: string, r: Rng, snow: number) {
  // a flat, slightly domed mass of short needle strokes
  g.fillStyle = ink;
  g.beginPath();
  g.ellipse(x, y, w * 0.55, h * 0.6, 0, 0, TAU);
  g.fill();
  g.strokeStyle = ink;
  g.lineWidth = 1.2;
  for (let i = 0; i < 26; i++) {
    const a = r.range(0, TAU), rr = r.range(0.4, 1);
    const sx = x + Math.cos(a) * w * 0.5 * rr, sy = y + Math.sin(a) * h * 0.55 * rr;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(sx + r.range(-6, 6), sy + r.range(-5, 3));
    g.stroke();
  }
  if (snow > 0) {
    g.fillStyle = rgba(SNOW, snow);
    g.beginPath();
    g.ellipse(x - w * 0.05, y - h * 0.45, w * 0.42, h * 0.28, 0, Math.PI, TAU);
    g.fill();
  }
}

/** a billowing bank of cloud: overlapping soft domes, bright on top, cool grey beneath */
function billows(g: Ctx, x: number, y: number, w: number, h: number, r: Rng, a = 1) {
  const n = Math.max(4, Math.round(w / 60));
  for (let i = 0; i < n; i++) {
    const bx = x - w / 2 + (w * (i + r.range(0.2, 0.8))) / n, br = r.range(h * 0.45, h * 0.9);
    const by = y - r.range(0, h * 0.35);
    const gr = g.createRadialGradient(bx, by - br * 0.25, br * 0.1, bx, by, br);
    gr.addColorStop(0, `rgba(255,255,255,${0.95 * a})`);
    gr.addColorStop(0.6, `rgba(236,240,243,${0.85 * a})`);
    gr.addColorStop(1, `rgba(200,208,216,0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(bx, by, br, 0, TAU);
    g.fill();
  }
}

// ───────────────────────────── layers
/** the far pillars: two ranks of pale wash, fading into the cloud at their feet */
export function paintFar(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 3);
  // the farthest: faint, tall, close together
  for (let x = 20; x < TW; x += r.range(70, 150)) {
    const w = r.range(50, 110), h = r.range(240, 470), rs = r.int(1, 1e6);
    wrapped((dx) => pillar(g, x + dx, H - 60, w, h, FAR_A, new Rng(rs), 0.7, 0.5));
  }
  // a nearer rank, darker, in clusters with gaps between them
  for (let k = 0; k < 6; k++) {
    const cx = (k + r.range(0.1, 0.9)) * (TW / 6);
    const n = r.int(1, 3);
    for (let i = 0; i < n; i++) {
      const x = cx + r.range(-90, 90), w = r.range(80, 150), h = r.range(300, 520), rs = r.int(1, 1e6);
      wrapped((dx) => pillar(g, x + dx, H - 20, w, h, FAR_B, new Rng(rs), 0.6, 0.75));
    }
  }
  return c;
}

/** high cloud banks drifting across the paper */
export function paintClouds(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 9);
  for (let i = 0; i < 7; i++) {
    const x = r.range(0, TW), y = r.range(H * 0.35, H * 0.9), w = r.range(260, 560);
    const rs = r.int(1, 1e6);
    wrapped((dx) => billows(g, x + dx, y, w, r.range(40, 70), new Rng(rs), 0.55));
  }
  return c;
}

/** the sea of cloud the pillars rise out of: a thick rolling band */
export function paintMist(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 13);
  // the body of the sea, then rolling domes along its top
  const gr = g.createLinearGradient(0, H * 0.35, 0, H);
  gr.addColorStop(0, "rgba(236,240,243,0)");
  gr.addColorStop(0.35, "rgba(236,240,243,0.9)");
  gr.addColorStop(1, "rgba(226,231,236,1)");
  g.fillStyle = gr;
  g.fillRect(0, H * 0.35, TW, H * 0.65);
  for (let x = 0; x < TW; x += r.range(140, 220)) {
    const w = r.range(200, 360), rs = r.int(1, 1e6);
    wrapped((dx) => billows(g, x + dx, H * r.range(0.45, 0.6), w, r.range(50, 80), new Rng(rs)));
  }
  return c;
}

/** mid cliffs: dark pillars and ridges in clusters, pines on their crests, fog at their feet */
export function paintMid(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 21);
  for (let k = 0; k < 4; k++) {
    const cx = (k + r.range(0.15, 0.85)) * (TW / 4);
    const n = r.int(2, 3);
    for (let i = 0; i < n; i++) {
      const x = cx + (i - n / 2) * r.range(60, 110), w = r.range(110, 190), h = r.range(260, 470);
      const rs = r.int(1, 1e6), ps = r.int(1, 1e6);
      wrapped((dx) => {
        const rr = new Rng(rs);
        pillar(g, x + dx, H, w, h, i % 2 ? MID : MID_DARK, rr, 0.35, 0.9);
        // pines clinging to the crown and the upper ledges
        const pr = new Rng(ps);
        const top = H - h;
        const m = pr.int(1, 3);
        for (let j = 0; j < m; j++) pine(g, x + dx + pr.range(-w * 0.3, w * 0.3), top + pr.range(-6, h * 0.25), pr.range(0.5, 0.85), pr, PINE, 0.8);
      });
    }
  }
  // fog lying across the feet of the cliffs
  const fog = g.createLinearGradient(0, H * 0.62, 0, H);
  fog.addColorStop(0, "rgba(232,236,240,0)");
  fog.addColorStop(1, "rgba(232,236,240,0.92)");
  g.fillStyle = fog;
  g.fillRect(0, H * 0.62, TW, H * 0.38);
  return c;
}

/** near ledges: dark rock shelves with big ink pines, snow on the rock and the pads */
export function paintNear(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 31);
  const f = periodic(seed + 4, [[3, 34], [7, 16], [13, 6]]);
  const top = (x: number) => H - 70 - f(x);
  // the rock: ink with a ragged snowy crest
  g.beginPath();
  g.moveTo(-4, H + 4);
  for (let x = -4; x <= TW + 4; x += 5) g.lineTo(x, top(x));
  g.lineTo(TW + 4, H + 4);
  g.closePath();
  const gr = g.createLinearGradient(0, H - 130, 0, H);
  gr.addColorStop(0, NEAR);
  gr.addColorStop(1, "#2a333c");
  g.fillStyle = gr;
  g.fill();
  g.strokeStyle = rgba(SNOW, 0.95);
  g.lineWidth = 5;
  g.beginPath();
  for (let x = 0; x <= TW; x += 5) (x === 0 ? g.moveTo(x, top(x) + 1) : g.lineTo(x, top(x) + 1));
  g.stroke();
  // brushed cracks in the rock
  for (let i = 0; i < 40; i++) {
    const x = r.range(0, TW), y = top(x) + r.range(10, 60);
    g.strokeStyle = rgba("#000000", r.range(0.2, 0.4));
    g.lineWidth = r.range(1.5, 3);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + r.range(-20, 20), y + r.range(10, 40));
    g.stroke();
  }
  // pines: a few big ones, leaning out over the drop
  for (let x = 60; x < TW; x += r.range(220, 380)) {
    const rs = r.int(1, 1e6), s = r.range(1.1, 1.7);
    wrapped((dx) => pine(g, x + dx, top(x) + 6, s, new Rng(rs), PINE, 0.95));
  }
  return c;
}

/** foreground: a snowy pine bough now and then, passing close in front */
export function paintForeground(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 41);
  for (let x = 300; x < TW; x += r.range(700, 1100)) {
    const rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs);
      const bx = x + dx, by = H + 10;
      g.strokeStyle = PINE;
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(bx + 40, by - 80, bx + 150, by - 120);
      g.stroke();
      for (let i = 0; i < 4; i++) needlePad(g, bx + 40 + i * 34, by - 70 - i * 14, rr.range(60, 90), 18, PINE, rr, 0.95);
    });
  }
  return c;
}

export const INK_PAPER = PAPER;
