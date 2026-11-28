/**
 * Level 1, the Burning Village: the clan's settlement on the night it fell.
 *
 * Every backdrop layer is painted here (instead of the generic village art) in an
 * illustrated manga / graphic-novel language: cool indigo and violet shadow against
 * hot fire, near-black silhouettes rim-lit in magenta, hand-inked detail. The fire
 * itself is animated: the painters record where flames burn (roofs, windows,
 * collapsed frames, distant flare-ups) and the environment places animated flame
 * sprites there, drawn on twos.
 *
 * All layers tile seamlessly over TILE_W units.
 */
import { Rng } from "../sim/rng";
import type { Palette } from "./palettes";

type Ctx = CanvasRenderingContext2D;
type P2 = [number, number];
const TAU = Math.PI * 2;
export const BURN_TILE = 2048;

// ───────────────────────────── palette
export const B = {
  // the reference: a teal-slate night, firelight orange, cream smoke highlights
  ink: "#040c0d",
  night: "#06151a",
  indigo: "#0b2328",
  indigo2: "#123036",
  violet: "#1a3e40",
  violet2: "#2a5a56",
  cobalt: "#1e4a4c",
  // no yellow fire (after the references): the fire is only ever a red glow behind black shapes
  magenta: "#ff2a14",
  crimson: "#a8100a",
  scarlet: "#e8160c",
  vermilion: "#ff2412",
  orange: "#ff3a1a",
  gold: "#ff4a2a",
  cream: "#ff7a5a",
  sil: "#061214",
  sil2: "#0c1c1e",
  window: "#ff2a14",
  smokeHi: "#3a5a52",
  smokeTeal: "#1e443e",
  moss: "#1e3a2c",
  gilt: "#7a1a10",
};

/** Where flames burn in each painted layer (units, from the layer's top-left). */
export interface FireAnchor {
  x: number;
  y: number;
  /** flame height in units */
  s: number;
  /** which flame design */
  v: number;
  /** a distant flare-up that swells and dies away */
  burst?: boolean;
  /** a window fire (small, framed) */
  win?: boolean;
}
export const BURN_ANCHORS: Record<string, FireAnchor[]> = { far: [], mid: [], near: [] };

// ───────────────────────────── helpers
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
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
function mix(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const m = (sh: number) => Math.round(((pa >> sh) & 255) + ((((pb >> sh) & 255) - ((pa >> sh) & 255)) * k));
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, "0")}`;
}
function periodic(seed: number, terms: [number, number][]) {
  const r = new Rng(seed);
  const parts = terms.map(([f, a]) => ({ f, a, p: r.next() * TAU }));
  return (x: number) => parts.reduce((s, q) => s + q.a * Math.sin((q.f * TAU * x) / BURN_TILE + q.p), 0);
}
function wrapped(fn: (dx: number) => void) {
  fn(0);
  fn(-BURN_TILE);
  fn(BURN_TILE);
}
function poly(g: Ctx, pts: P2[], fill?: string, stroke?: string, w = 1) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = w;
    g.stroke();
  }
}
function land(g: Ctx, H: number, top: (x: number) => number, fill: string) {
  g.beginPath();
  g.moveTo(-4, H + 4);
  for (let x = -4; x <= BURN_TILE + 4; x += 6) g.lineTo(x, top(x));
  g.lineTo(BURN_TILE + 4, H + 4);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
/** a line with a brush feel: several passes with slight jitter */
function inkLine(g: Ctx, pts: P2[], color: string, w: number, r: Rng, passes = 2) {
  g.strokeStyle = color;
  for (let k = 0; k < passes; k++) {
    g.lineWidth = w * (k ? 0.55 : 1);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x + r.range(-0.6, 0.6), y + r.range(-0.6, 0.6)) : g.moveTo(x, y)));
    g.stroke();
  }
}
/** hatch a polygon region with diagonal strokes (graphic shadow texture) */
function hatch(g: Ctx, pts: P2[], color: string, gap = 5, w = 1, ang = -0.9) {
  g.save();
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.closePath();
  g.clip();
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - 200, x1 = Math.max(...xs) + 200, y0 = Math.min(...ys), y1 = Math.max(...ys);
  g.strokeStyle = color;
  g.lineWidth = w;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  for (let x = x0; x < x1; x += gap) {
    g.beginPath();
    g.moveTo(x, y1);
    g.lineTo(x + (dx / Math.abs(dy)) * (y1 - y0), y0);
    g.stroke();
  }
  g.restore();
}
function radial(g: Ctx, x: number, y: number, r: number, stops: [number, string][]) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// ───────────────────────────── architecture
interface Lit {
  /** silhouette colour */
  sil: string;
  /** firelit face colour (front walls) */
  face: string;
  /** rim light along edges facing the fire */
  rim: string;
  /** detail scale (line weight) */
  lw: number;
}

/** a tiled roof: curved eaves, ridge with end tiles, tile rows, rim-lit on its upper edge */
function roof(g: Ctx, x: number, y: number, w: number, h: number, L: Lit, r: Rng, hip = false, broken = 0) {
  const ov = w * 0.14;
  const pts: P2[] = [
    [x - w / 2 - ov, y + h * 0.1],
    [x - w / 2 - ov * 0.4, y - h * 0.05],
    [x - w * (hip ? 0.28 : 0.36), y - h],
    [x + w * (hip ? 0.28 : 0.36), y - h * (1 - broken * 0.8)],
    [x + w / 2 + ov * 0.4, y - h * 0.05 + broken * h * 0.6],
    [x + w / 2 + ov, y + h * 0.1 + broken * h * 0.7],
  ];
  // curved eave
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  g.quadraticCurveTo(x - w / 2, y - h * 0.15, pts[2][0], pts[2][1]);
  g.lineTo(pts[3][0], pts[3][1]);
  g.quadraticCurveTo(x + w / 2, y - h * 0.15 + broken * h * 0.5, pts[5][0], pts[5][1]);
  g.closePath();
  g.fillStyle = L.sil;
  g.fill();
  // tile rows: fine lines following the slope
  g.save();
  g.clip();
  g.strokeStyle = rgba(B.violet2, 0.55);
  g.lineWidth = 0.7 * L.lw;
  for (let k = 1; k < 5; k++) {
    const yy = y - h + (h * k) / 5;
    g.beginPath();
    g.moveTo(x - w / 2 - ov, yy + h * 0.05);
    g.lineTo(x + w / 2 + ov, yy + h * 0.05 + broken * h * 0.6 * (k / 5));
    g.stroke();
  }
  for (let xx = x - w / 2 - ov; xx < x + w / 2 + ov; xx += 4 * L.lw + 2) {
    g.beginPath();
    g.moveTo(xx, y + h * 0.1);
    g.lineTo(x + (xx - x) * 0.72, y - h);
    g.stroke();
  }
  g.restore();
  // ridge and end tiles (onigawara)
  g.fillStyle = L.sil;
  g.fillRect(pts[2][0] - 2, pts[2][1] - 3 * L.lw, pts[3][0] - pts[2][0] + 4, 3.2 * L.lw);
  for (const [ex, ey] of [pts[2], pts[3]]) {
    g.beginPath();
    g.moveTo(ex - 2 * L.lw, ey);
    g.quadraticCurveTo(ex, ey - 7 * L.lw, ex + (ex < x ? -4 : 4) * L.lw, ey - 6 * L.lw);
    g.lineTo(ex + (ex < x ? -1 : 1) * L.lw, ey);
    g.fill();
  }
  // rim light along the top edge and eave curl
  g.strokeStyle = L.rim;
  g.lineWidth = 1.4 * L.lw;
  g.beginPath();
  g.moveTo(pts[1][0], pts[1][1]);
  g.quadraticCurveTo(x - w / 2, y - h * 0.15, pts[2][0], pts[2][1] - 3 * L.lw);
  g.lineTo(pts[3][0], pts[3][1] - 3 * L.lw);
  g.stroke();
  if (broken > 0) {
    // broken rafters sticking out of the collapsed side
    g.strokeStyle = L.sil;
    g.lineWidth = 2.2 * L.lw;
    for (let k = 0; k < 4; k++) {
      const bx = x + w * (0.05 + k * 0.1), by = y - h * (0.7 - k * 0.12);
      g.beginPath();
      g.moveTo(bx, by + 6);
      g.lineTo(bx + r.range(-10, 14) * L.lw, by - r.range(10, 22) * L.lw);
      g.stroke();
    }
  }
}

/** a timber-framed wall with sliding doors / lattice windows; firelit or dark */
function wall(g: Ctx, x: number, y: number, w: number, h: number, L: Lit, lit: number, r: Rng, wins: P2[] | null, storehouse = false) {
  const x0 = x - w / 2;
  // firelit face: warm at the bottom (fire light from the street), into deep violet
  const gr = g.createLinearGradient(0, y - h, 0, y);
  gr.addColorStop(0, mix(L.sil, L.face, lit * 0.35));
  gr.addColorStop(1, mix(L.sil, L.face, lit));
  g.fillStyle = storehouse ? mix(L.sil, "#2a4a44", 0.6 + lit * 0.2) : gr;
  g.fillRect(x0, y - h, w, h);
  // timber frame
  g.fillStyle = L.sil;
  const posts = Math.max(2, Math.round(w / (16 * L.lw)));
  for (let i = 0; i <= posts; i++) g.fillRect(x0 + (w * i) / posts - L.lw, y - h, 2.2 * L.lw, h);
  g.fillRect(x0, y - h, w, 2.4 * L.lw);
  g.fillRect(x0, y - h * 0.42, w, 1.6 * L.lw);
  // lattice on the doors (shoji grid)
  g.strokeStyle = rgba(B.ink, 0.55);
  g.lineWidth = 0.6 * L.lw;
  for (let i = 0; i < posts; i++) {
    const cx0 = x0 + (w * i) / posts + 2 * L.lw, cw = w / posts - 4 * L.lw;
    for (let k = 1; k < 3; k++) {
      g.beginPath();
      g.moveTo(cx0 + (cw * k) / 3, y - h * 0.4);
      g.lineTo(cx0 + (cw * k) / 3, y);
      g.stroke();
    }
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      g.moveTo(cx0, y - h * 0.4 + (h * 0.4 * k) / 4);
      g.lineTo(cx0 + cw, y - h * 0.4 + (h * 0.4 * k) / 4);
      g.stroke();
    }
  }
  if (storehouse) {
    // kura: thick plaster, a tiled skirt of namako diamonds
    g.strokeStyle = rgba(B.cream, 0.18);
    g.lineWidth = 0.8 * L.lw;
    for (let xx = x0; xx < x0 + w; xx += 6 * L.lw) {
      g.beginPath();
      g.moveTo(xx, y);
      g.lineTo(xx + 6 * L.lw, y - h * 0.25);
      g.moveTo(xx + 6 * L.lw, y);
      g.lineTo(xx, y - h * 0.25);
      g.stroke();
    }
  }
  // windows lit from the fire inside
  if (wins)
    for (const [wx, wy] of wins) {
      const ww = 7 * L.lw, wh = 6 * L.lw;
      radial(g, wx, wy, 18 * L.lw, [[0, rgba(B.orange, 0.45)], [1, rgba(B.orange, 0)]]);
      g.fillStyle = B.window;
      g.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
      g.fillStyle = L.sil;
      g.fillRect(wx - 0.4 * L.lw, wy - wh / 2, 0.8 * L.lw, wh);
      g.fillRect(wx - ww / 2, wy - 0.4 * L.lw, ww, 0.8 * L.lw);
    }
  // graphic shadow under the eave
  hatch(g, [[x0, y - h], [x0 + w, y - h], [x0 + w, y - h + h * 0.22], [x0, y - h + h * 0.3]], rgba(B.ink, 0.6), 3 * L.lw, 0.7 * L.lw);
  // rim light on the edge facing the brightest fire
  g.fillStyle = L.rim;
  g.fillRect(x0 + w - 1.2 * L.lw, y - h, 1.2 * L.lw, h);
}

type Kind = "house" | "machiya" | "kura" | "tower" | "pagoda" | "temple" | "gate" | "ruin";

/** one building; returns where flames should burn on it */
function building(g: Ctx, kind: Kind, x: number, y: number, s: number, L: Lit, r: Rng, burning: boolean): FireAnchor[] {
  const fires: FireAnchor[] = [];
  const lit = burning ? 1 : 0.45;
  if (kind === "house" || kind === "machiya" || kind === "kura") {
    const w = (kind === "machiya" ? 62 : kind === "kura" ? 40 : 54) * s;
    const h1 = (kind === "kura" ? 34 : 24) * s;
    const two = kind === "machiya";
    const wins: P2[] = [];
    if (burning) wins.push([x - w * 0.2, y - h1 * 0.7], [x + w * 0.22, y - h1 * 0.7]);
    wall(g, x, y, w, h1, L, lit, r, wins, kind === "kura");
    let top = y - h1;
    if (two) {
      // a skirt roof between the storeys, then the upper storey with a lattice window
      roof(g, x, top + 2 * s, w * 1.04, 8 * s, L, r, true);
      const h2 = 16 * s;
      wall(g, x, top - 4 * s, w * 0.86, h2, L, lit, r, burning ? [[x, top - 4 * s - h2 * 0.5]] : null);
      top = top - 4 * s - h2;
    }
    const broken = burning && r.chance(0.35) ? r.range(0.3, 0.6) : 0;
    roof(g, x, top + 2 * s, w * (kind === "kura" ? 1.1 : 1.08), (kind === "kura" ? 14 : 18) * s, L, r, kind !== "kura", broken);
    if (burning) {
      fires.push({ x: x + r.range(-0.2, 0.2) * w, y: top - 6 * s, s: r.range(46, 70) * s, v: r.int(0, 2) });
      if (broken) fires.push({ x: x + w * 0.25, y: top - 2 * s, s: r.range(36, 52) * s, v: r.int(0, 2) });
      for (const [wx, wy] of wins) fires.push({ x: wx, y: wy + 4 * s, s: 16 * s, v: 2, win: true });
    }
  } else if (kind === "tower") {
    // a fire watchtower (hinomi-yagura): splayed legs, cross braces, a ladder, a bell under a small roof
    const h = 86 * s, w = 26 * s;
    g.strokeStyle = L.sil;
    g.lineWidth = 3 * s;
    g.beginPath();
    g.moveTo(x - w * 0.7, y);
    g.lineTo(x - w * 0.4, y - h);
    g.moveTo(x + w * 0.7, y);
    g.lineTo(x + w * 0.4, y - h);
    g.stroke();
    g.lineWidth = 1.4 * s;
    for (let k = 0; k < 4; k++) {
      const y0 = y - (h * k) / 4, y1 = y - (h * (k + 1)) / 4;
      const xa = (t: number) => w * (0.7 - 0.3 * t);
      g.beginPath();
      g.moveTo(x - xa(k / 4), y0);
      g.lineTo(x + xa((k + 1) / 4), y1);
      g.moveTo(x + xa(k / 4), y0);
      g.lineTo(x - xa((k + 1) / 4), y1);
      g.stroke();
    }
    // ladder
    g.lineWidth = 0.9 * s;
    for (let yy = y; yy > y - h; yy -= 5 * s) {
      g.beginPath();
      g.moveTo(x - 3 * s, yy);
      g.lineTo(x + 3 * s, yy);
      g.stroke();
    }
    g.fillStyle = L.sil;
    g.fillRect(x - w * 0.55, y - h - 2 * s, w * 1.1, 4 * s);
    // bell
    g.beginPath();
    g.arc(x, y - h - 8 * s, 3.4 * s, Math.PI, 0);
    g.lineTo(x + 3.4 * s, y - h - 4 * s);
    g.lineTo(x - 3.4 * s, y - h - 4 * s);
    g.fill();
    roof(g, x, y - h - 14 * s, w * 1.1, 10 * s, L, r, true);
    g.strokeStyle = L.rim;
    g.lineWidth = 1 * s;
    g.beginPath();
    g.moveTo(x + w * 0.7, y);
    g.lineTo(x + w * 0.4, y - h);
    g.stroke();
    if (burning) fires.push({ x: x + 4 * s, y: y - h - 6 * s, s: 40 * s, v: 1 });
  } else if (kind === "pagoda") {
    const tiers = 5;
    let yy = y;
    for (let i = 0; i < tiers; i++) {
      const w = (58 - i * 8) * s, h = 13 * s;
      wall(g, x, yy, w * 0.62, h, L, lit * 0.6, r, burning && i === 1 ? [[x, yy - h * 0.5]] : null);
      yy -= h;
      roof(g, x, yy + 2 * s, w, 9 * s, L, r, true);
      yy -= 5 * s;
    }
    // the spire (sorin) with its rings
    g.fillStyle = L.sil;
    g.fillRect(x - 1.2 * s, yy - 30 * s, 2.4 * s, 30 * s);
    for (let k = 0; k < 7; k++) g.fillRect(x - 4 * s, yy - 6 * s - k * 3.4 * s, 8 * s, 1.4 * s);
    g.fillStyle = L.rim;
    g.fillRect(x + 1.2 * s, yy - 30 * s, 0.8 * s, 30 * s);
    if (burning) fires.push({ x: x - 10 * s, y: y - 38 * s, s: 60 * s, v: 0 });
  } else if (kind === "temple") {
    // a temple hall: stone base, a deep veranda, a vast hip-and-gable roof
    const w = 120 * s;
    g.fillStyle = mix(L.sil, B.violet, 0.3);
    g.fillRect(x - w / 2 - 6 * s, y - 6 * s, w + 12 * s, 6 * s);
    for (let k = 0; k < 6; k++) g.fillRect(x - 10 * s - k * 4 * s, y - 6 * s + (k * 6 * s) / 6, 20 * s + k * 8 * s, 1);
    wall(g, x, y - 6 * s, w, 30 * s, L, lit, r, burning ? [[x - 30 * s, y - 26 * s], [x + 30 * s, y - 26 * s]] : null);
    // veranda posts
    g.fillStyle = L.sil;
    for (let k = 0; k <= 8; k++) g.fillRect(x - w / 2 - 6 * s + (k * (w + 12 * s)) / 8, y - 38 * s, 2.6 * s, 32 * s);
    roof(g, x, y - 34 * s, w * 1.18, 34 * s, L, r, false, burning && r.chance(0.5) ? 0.35 : 0);
    // the bracket tiers under the eave
    hatch(g, [[x - w / 2, y - 36 * s], [x + w / 2, y - 36 * s], [x + w / 2, y - 30 * s], [x - w / 2, y - 30 * s]], rgba(B.ink, 0.8), 2.4 * s, 0.8 * s, -1.4);
    if (burning) {
      fires.push({ x: x - 26 * s, y: y - 66 * s, s: 80 * s, v: 0 }, { x: x + 30 * s, y: y - 62 * s, s: 66 * s, v: 1 });
      fires.push({ x: x - 30 * s, y: y - 22 * s, s: 18 * s, v: 2, win: true }, { x: x + 30 * s, y: y - 22 * s, s: 18 * s, v: 2, win: true });
    }
  } else if (kind === "gate") {
    // a village gate (kabuki-mon): two heavy posts, a crossbeam, its own small roof
    const w = 56 * s, h = 44 * s;
    g.fillStyle = L.sil;
    g.fillRect(x - w / 2, y - h, 5 * s, h);
    g.fillRect(x + w / 2 - 5 * s, y - h, 5 * s, h);
    g.fillRect(x - w / 2 - 6 * s, y - h, w + 12 * s, 4 * s);
    g.fillRect(x - w / 2, y - h * 0.72, w, 2.4 * s);
    // doors hanging open, one fallen
    poly(g, [[x - w / 2 + 5 * s, y - h * 0.7], [x - w * 0.12, y - h * 0.6], [x - w * 0.12, y], [x - w / 2 + 5 * s, y]], mix(L.sil, L.face, 0.4));
    hatch(g, [[x - w / 2 + 5 * s, y - h * 0.7], [x - w * 0.12, y - h * 0.6], [x - w * 0.12, y], [x - w / 2 + 5 * s, y]], rgba(B.ink, 0.5), 3 * s, 0.7 * s);
    poly(g, [[x + w * 0.05, y - 3 * s], [x + w * 0.46, y - 9 * s], [x + w * 0.48, y - 4 * s], [x + w * 0.08, y + 1 * s]], L.sil);
    roof(g, x, y - h - 2 * s, w * 1.2, 12 * s, L, r, false);
    g.fillStyle = L.rim;
    g.fillRect(x + w / 2 - 1.2 * s, y - h, 1.2 * s, h);
    if (burning) fires.push({ x: x - w * 0.3, y: y - h - 10 * s, s: 34 * s, v: 1 });
  } else {
    // ruin: a frame burned to its posts and beams, the roof fallen in
    const w = 60 * s, h = 34 * s;
    g.strokeStyle = L.sil;
    g.lineWidth = 3 * s;
    const posts = [-0.5, -0.15, 0.2, 0.5];
    posts.forEach((p, i) => {
      g.beginPath();
      g.moveTo(x + p * w, y);
      g.lineTo(x + p * w + r.range(-3, 3) * s, y - h * (i === 2 ? 0.55 : r.range(0.75, 1.05)));
      g.stroke();
    });
    g.lineWidth = 2.2 * s;
    g.beginPath();
    g.moveTo(x - w * 0.55, y - h);
    g.lineTo(x + w * 0.1, y - h * 0.9);
    g.lineTo(x + w * 0.55, y - h * 0.2);
    g.stroke();
    // the fallen roof as a heap of tiles and beams
    poly(g, [[x - w * 0.2, y], [x + w * 0.05, y - h * 0.5], [x + w * 0.55, y - h * 0.18], [x + w * 0.7, y]], L.sil);
    inkLine(g, [[x - w * 0.1, y - h * 0.2], [x + w * 0.5, y - h * 0.32]], L.rim, 1 * s, r);
    fires.push({ x: x + w * 0.2, y: y - h * 0.25, s: 54 * s, v: r.int(0, 1) }, { x: x - w * 0.35, y: y - 2 * s, s: 30 * s, v: 2 });
  }
  return fires;
}

/** a burnt tree: black trunk, broken branches, a few last embers */
function deadTree(g: Ctx, x: number, y: number, s: number, L: Lit, r: Rng) {
  const branch = (bx: number, by: number, a: number, len: number, w: number, d: number) => {
    const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
    g.strokeStyle = L.sil;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo((bx + ex) / 2 + r.range(-4, 4) * s, (by + ey) / 2, ex, ey);
    g.stroke();
    // rim light on one side of the thick limbs
    if (w > 2.5 * s) {
      g.strokeStyle = rgba(B.magenta, 0.5);
      g.lineWidth = 0.9 * s;
      g.beginPath();
      g.moveTo(bx + w * 0.35, by);
      g.lineTo(ex + w * 0.3, ey);
      g.stroke();
    }
    if (d > 0) for (let i = 0; i < 2; i++) branch(ex, ey, a + r.range(-0.75, 0.75), len * r.range(0.55, 0.78), w * 0.62, d - 1);
    else if (r.chance(0.3)) {
      g.fillStyle = B.orange;
      g.beginPath();
      g.arc(ex, ey, 1.1 * s, 0, TAU);
      g.fill();
    }
  };
  branch(x, y, -Math.PI / 2 + r.range(-0.12, 0.12), 44 * s, 6.5 * s, 4);
}

/** a smoke plume, painted: fire-lit orange and rust at the base, rolling up into teal, each billow lit cream on its upper edge with brush curls */
function plume(g: Ctx, x: number, y: number, s: number, r: Rng, rise = 9, drift = -1) {
  let cx = x, cy = y, rad = 18 * s;
  for (let i = 0; i < rise; i++) {
    const k = i / rise;
    const col = k < 0.22 ? mix(B.orange, "#b83a14", k / 0.22) : k < 0.45 ? mix("#7a2a14", B.violet2, (k - 0.22) / 0.23) : mix(B.violet2, B.indigo2, (k - 0.45) / 0.55);
    const hi = k < 0.3 ? B.gold : k < 0.55 ? mix(B.gold, B.smokeHi, (k - 0.3) / 0.25) : mix(B.smokeHi, B.smokeTeal, (k - 0.55) / 0.45);
    for (let j = 0; j < 3; j++) {
      const bx = cx + r.range(-0.6, 0.6) * rad, by = cy + r.range(-0.3, 0.3) * rad, br = rad * r.range(0.6, 0.95);
      g.globalAlpha = 0.95 - k * 0.35;
      g.fillStyle = col;
      g.beginPath();
      g.arc(bx, by, br, 0, TAU);
      g.fill();
      // the lit side of the billow: low ones lit from the fire below, high ones from the moon above
      g.save();
      g.beginPath();
      g.arc(bx, by, br, 0, TAU);
      g.clip();
      g.globalAlpha = 0.85 - k * 0.2;
      g.fillStyle = hi;
      const ly = k < 0.3 ? br * 0.45 : -br * 0.45;
      g.beginPath();
      g.arc(bx - br * 0.3, by + ly, br * 0.75, 0, TAU);
      g.fill();
      g.restore();
      // an ink edge on the billow
      g.globalAlpha = 0.5;
      g.strokeStyle = B.ink;
      g.lineWidth = 1.2 * s;
      g.beginPath();
      g.arc(bx, by, br, Math.PI * 0.9, Math.PI * 1.6);
      g.stroke();
      // brush curls inside the smoke
      g.globalAlpha = 0.55;
      g.strokeStyle = k < 0.35 ? "#6a1a0a" : B.night;
      g.lineWidth = 1.3 * s;
      g.beginPath();
      g.arc(bx + br * 0.2, by + br * 0.1, br * 0.42, Math.PI * 0.6, Math.PI * 1.9);
      g.stroke();
    }
    cx += drift * r.range(10, 22) * s;
    cy -= r.range(14, 22) * s;
    rad *= 1.13;
  }
  g.globalAlpha = 1;
}

/**
 * A great mass of firelit smoke, painted (after the references): a towering heap of billows in hot
 * vermilion-orange, deeper red where it turns away from the fire, blotched with lighter and darker dabs
 * like gouache, its edges soft against the dark teal sky.
 */
function smokeMass(g: Ctx, x: number, y: number, w: number, h: number, r: Rng) {
  const blobs: [number, number, number][] = [];
  // a column that widens and leans as it rises
  const n = Math.round(10 + w / 30);
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const cx = x + (r.range(-0.5, 0.5) * w) * (0.5 + u * 0.7) - u * w * 0.15;
    const cy = y - u * h + r.range(-0.06, 0.06) * h;
    const rad = (0.18 + 0.22 * u + r.range(0, 0.12)) * w * 0.55;
    blobs.push([cx, cy, rad]);
  }
  // under-layer: the deep red shadow edge, offset down and right
  g.fillStyle = "#a8180a";
  for (const [cx, cy, rad] of blobs) {
    g.beginPath();
    g.arc(cx + rad * 0.12, cy + rad * 0.14, rad * 1.02, 0, TAU);
    g.fill();
  }
  // the body: vermilion-orange
  for (const [cx, cy, rad] of blobs) {
    const gr = g.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.1, cx, cy, rad);
    gr.addColorStop(0, "#ff7a2a");
    gr.addColorStop(0.65, "#ff4e16");
    gr.addColorStop(1, "#e2360e");
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, rad, 0, TAU);
    g.fill();
  }
  // gouache blotches: lighter and darker dabs across the surface
  for (let i = 0; i < n * 7; i++) {
    const [cx, cy, rad] = blobs[r.int(0, blobs.length - 1)];
    const a = r.range(0, TAU), d = r.range(0, rad * 0.9);
    g.globalAlpha = r.range(0.15, 0.4);
    g.fillStyle = r.chance(0.55) ? "#ff9a4a" : "#c8240c";
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r.range(4, 16), r.range(3, 10), r.range(0, TAU), 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

/**
 * The fire as the references paint it: no flames, a red haze welling up from below and mixing into the
 * dark teal night in long, dragged, diagonal brush strokes.
 */
function redHaze(g: Ctx, H: number, r: Rng) {
  const top = H * 0.08;
  const gl = g.createLinearGradient(0, top, 0, H);
  // the red is pure and bright where it is strongest, as in the reference
  gl.addColorStop(0, "rgba(255,26,10,0)");
  gl.addColorStop(0.3, "rgba(255,26,10,0.45)");
  gl.addColorStop(0.55, "rgba(255,26,10,0.92)");
  gl.addColorStop(1, "rgba(255,34,12,1)");
  g.fillStyle = gl;
  g.fillRect(0, top, BURN_TILE, H - top);
  // (no brush strokes: the gradient alone)
  for (let i = 0; i < 0; i++) {
    const x = r.range(-60, BURN_TILE + 60);
    const red = r.chance(0.6);
    const y = red ? r.range(H * 0.3, H * 0.9) : r.range(H * 0.05, H * 0.6);
    const len = r.range(60, 220), w = r.range(10, 34), ang = r.range(-1.25, -0.9);
    g.strokeStyle = red ? `rgba(${r.int(200, 255)},${r.int(16, 40)},${r.int(8, 20)},${r.range(0.18, 0.5)})` : `rgba(${r.int(8, 20)},${r.int(40, 64)},${r.int(52, 60)},${r.range(0.25, 0.55)})`;
    g.lineWidth = w;
    g.lineCap = "round";
    wrapped((dx) => {
      g.beginPath();
      g.moveTo(x + dx, y);
      g.lineTo(x + dx + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    });
  }
}

/** crows over the fire: little ink chevrons, wings up or down */
function crows(g: Ctx, n: number, x0: number, x1: number, y0: number, y1: number, r: Rng) {
  g.strokeStyle = "#040c0d";
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = r.range(x0, x1), y = r.range(y0, y1), s = r.range(3, 7), up = r.chance(0.5) ? -1 : 0.4;
    g.lineWidth = s * 0.45;
    g.beginPath();
    g.moveTo(x - s * 1.6, y + up * s);
    g.quadraticCurveTo(x - s * 0.6, y - s * 0.2, x, y + s * 0.3);
    g.quadraticCurveTo(x + s * 0.6, y - s * 0.2, x + s * 1.6, y + up * s);
    g.stroke();
  }
}

/** a castle keep in silhouette: stacked tiers under sweeping roofs, a few windows burning */
function keep(g: Ctx, x: number, y: number, s: number, r: Rng) {
  const sil = "#05100f";
  let w = 120 * s, yy = y;
  // the stone base
  g.fillStyle = sil;
  g.beginPath();
  g.moveTo(x - w * 0.75, yy);
  g.lineTo(x - w * 0.6, yy - 50 * s);
  g.lineTo(x + w * 0.6, yy - 50 * s);
  g.lineTo(x + w * 0.75, yy);
  g.closePath();
  g.fill();
  yy -= 50 * s;
  const tiers = r.int(3, 5);
  for (let i = 0; i < tiers; i++) {
    const th = (34 - i * 3) * s;
    g.fillStyle = sil;
    g.fillRect(x - w * 0.45, yy - th, w * 0.9, th);
    // windows lit by the fire inside
    for (let j = 0; j < 3; j++) {
      if (!r.chance(0.5)) continue;
      g.fillStyle = r.chance(0.5) ? "#ff3a14" : "#ff8a2a";
      g.fillRect(x - w * 0.3 + j * w * 0.25, yy - th * 0.7, 5 * s, 8 * s);
    }
    yy -= th;
    // the roof: sweeping eaves curling up at the ends
    g.fillStyle = sil;
    g.beginPath();
    g.moveTo(x - w * 0.72, yy + 4 * s);
    g.quadraticCurveTo(x - w * 0.5, yy - 2 * s, x - w * 0.3, yy - 16 * s);
    g.lineTo(x + w * 0.3, yy - 16 * s);
    g.quadraticCurveTo(x + w * 0.5, yy - 2 * s, x + w * 0.72, yy + 4 * s);
    g.closePath();
    g.fill();
    yy -= 14 * s;
    w *= 0.78;
  }
  // the ridge ornaments
  g.fillRect(x - 2 * s, yy - 14 * s, 4 * s, 14 * s);
  g.beginPath();
  g.moveTo(x - 10 * s, yy - 6 * s);
  g.lineTo(x, yy - 22 * s);
  g.lineTo(x + 10 * s, yy - 6 * s);
  g.fill();
}

// ───────────────────────────── layers
/** far: indigo mountains, the horizon on fire, distant roofs and watchtowers, great smoke columns */
export function paintFar(p: Palette, H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(BURN_TILE, H, res);
  const r = new Rng(seed + 3);
  BURN_ANCHORS.far = [];
  // the sky behind everything burns red low down, the fire's light thrown up against the smoke
  const gl = g.createLinearGradient(0, H - 420, 0, H);
  gl.addColorStop(0, rgba("#ff2a10", 0));
  gl.addColorStop(0.45, rgba("#ff2a10", 0.55));
  gl.addColorStop(1, rgba("#ff3a12", 0.95));
  g.fillStyle = gl;
  g.fillRect(0, H - 420, BURN_TILE, 420);
  // the red rises out of the town and bleeds up into the night in broad brush strokes (after the references)
  redHaze(g, H, r);
  // crows wheeling over the fire
  crows(g, 40, 0, BURN_TILE, 30, H - 300, r);
  // the castle on its hill, black against the burning sky
  for (let i = 0; i < 2; i++) {
    const x = (i + r.range(0.25, 0.75)) * (BURN_TILE / 2), rs = r.int(1, 1e6), sc = r.range(1.05, 1.3);
    wrapped((dx) => keep(g, x + dx, H - 150, sc, new Rng(rs)));
  }
  // back range: cobalt-violet, thinly rimmed
  const f1 = periodic(seed, [[2, 90], [5, 40], [11, 16]]);
  const t1 = (x: number) => H - 260 - f1(x);
  // the ranges are near-black, so the red behind them reads as light
  land(g, H, t1, "#0b1e1b");
  g.strokeStyle = rgba(B.magenta, 0.55);
  g.lineWidth = 1.6;
  g.beginPath();
  for (let x = 0; x <= BURN_TILE; x += 6) x ? g.lineTo(x, t1(x)) : g.moveTo(x, t1(x));
  g.stroke();
  // ridges hatched on their shadow sides
  for (let i = 0; i < 40; i++) {
    const x = r.range(0, BURN_TILE), y = t1(x) + r.range(8, 40);
    g.strokeStyle = rgba(B.indigo, 0.5);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + r.range(10, 30), y + r.range(16, 40));
    g.stroke();
  }
  // front range: deep indigo, firelit from below
  const f2 = periodic(seed + 7, [[3, 60], [7, 26], [17, 8]]);
  const t2 = (x: number) => H - 170 - f2(x);
  land(g, H, t2, "#071512");
  const gl2 = g.createLinearGradient(0, H - 230, 0, H);
  gl2.addColorStop(0, rgba(B.magenta, 0));
  gl2.addColorStop(1, rgba(B.crimson, 0.55));
  g.fillStyle = gl2;
  g.fillRect(0, H - 230, BURN_TILE, 230);
  g.strokeStyle = rgba(B.violet2, 0.9);
  g.lineWidth = 1.2;
  g.beginPath();
  for (let x = 0; x <= BURN_TILE; x += 6) x ? g.lineTo(x, t2(x)) : g.moveTo(x, t2(x));
  g.stroke();
  // the distant village on the valley floor: roofs and towers in silhouette, fires dotted through
  const base = (x: number) => H - 96 + Math.sin(x * 0.004) * 6;
  const L: Lit = { sil: "#061214", face: B.crimson, rim: rgba(B.gold, 0.6), lw: 0.5 };
  for (let x = 20; x < BURN_TILE; x += r.range(26, 50)) {
    const kind: Kind = r.chance(0.08) ? "tower" : r.chance(0.06) ? "pagoda" : "house";
    const sc = r.range(0.32, 0.5);
    const y = base(x);
    const fr = building(g, kind, x, y, sc, L, r, r.chance(0.45));
    // only the larger fires show from this far; they flare up now and then
    if (fr.length && r.chance(0.5)) BURN_ANCHORS.far.push({ x, y: y - 10 * sc, s: r.range(60, 110), v: r.int(0, 1), burst: true });
  }
  g.fillStyle = "#061214";
  g.fillRect(0, H - 96, BURN_TILE, 96);
  // pinpricks of fire across the valley
  for (let i = 0; i < 90; i++) {
    const x = r.range(0, BURN_TILE), y = H - 96 + r.range(0, 30);
    radial(g, x, y, r.range(3, 9), [[0, rgba(B.gold, 0.9)], [0.4, rgba(B.orange, 0.5)], [1, rgba(B.scarlet, 0)]]);
  }
  return c;
}

/** smoke rolling across the night sky: banks of firelit orange smoke, and teal billows further off */
export function paintClouds(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(BURN_TILE, H, res);
  const r = new Rng(seed + 9);
  // the night itself is painted: broad dark strokes dragged across it, a little red caught in some
  for (let i = 0; i < 0; i++) {
    const x = r.range(0, BURN_TILE), y = r.range(0, H), len = r.range(120, 360), ang = r.range(-0.5, -0.15);
    const red = r.chance(0.18);
    g.strokeStyle = red ? `rgba(180,20,12,${r.range(0.12, 0.3)})` : `rgba(${r.int(4, 14)},${r.int(26, 46)},${r.int(34, 44)},${r.range(0.3, 0.6)})`;
    g.lineWidth = r.range(14, 40);
    g.lineCap = "round";
    wrapped((dx) => {
      g.beginPath();
      g.moveTo(x + dx, y);
      g.lineTo(x + dx + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    });
  }
  for (let i = 0; i < 0; i++) {
    const x = r.range(0, BURN_TILE), y = r.range(H * 0.35, H * 0.85), rs = r.int(1, 1e6), sc = r.range(1.4, 2.2);
    wrapped((dx) => {
      const rr = new Rng(rs);
      let cx = x + dx, cy = y, rad = 26 * sc;
      for (let k = 0; k < 7; k++) {
        const t = k / 7;
        g.globalAlpha = 0.85;
        g.fillStyle = mix(B.violet, B.indigo2, t);
        g.beginPath();
        g.arc(cx, cy, rad, 0, TAU);
        g.fill();
        g.save();
        g.beginPath();
        g.arc(cx, cy, rad, 0, TAU);
        g.clip();
        g.globalAlpha = 0.75;
        g.fillStyle = mix(B.smokeHi, B.smokeTeal, t * 0.7);
        g.beginPath();
        g.arc(cx - rad * 0.35, cy - rad * 0.45, rad * 0.8, 0, TAU);
        g.fill();
        g.restore();
        g.globalAlpha = 0.5;
        g.strokeStyle = B.night;
        g.lineWidth = 1.4;
        g.beginPath();
        g.arc(cx + rad * 0.15, cy + rad * 0.15, rad * 0.45, Math.PI * 0.5, Math.PI * 1.9);
        g.stroke();
        cx += rr.range(-50, 50) * sc * 0.5 + 30 * sc;
        cy -= rr.range(-12, 22) * sc * 0.5;
        rad *= rr.range(0.92, 1.12);
      }
      g.globalAlpha = 1;
    });
  }
  return c;
}

/** a thin violet haze drifting between the layers */
export function paintMist(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(BURN_TILE, H, res);
  const r = new Rng(seed + 13);
  for (let i = 0; i < 12; i++) {
    const x = r.range(0, BURN_TILE), y = r.range(H * 0.3, H * 0.9), w = r.range(200, 420);
    wrapped((dx) => {
      const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, w / 2);
      gr.addColorStop(0, rgba(B.violet2, 0.35));
      gr.addColorStop(1, rgba(B.violet2, 0));
      g.fillStyle = gr;
      g.save();
      g.translate(x + dx, y);
      g.scale(1, 0.22);
      g.translate(-(x + dx), -y);
      g.fillRect(x + dx - w / 2, y - w / 2, w, w);
      g.restore();
    });
  }
  return c;
}

/** background village: a skyline of varied roofs against the fire, smoke rising out of it */
export function paintMid(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(BURN_TILE, H, res);
  const r = new Rng(seed + 21);
  BURN_ANCHORS.mid = [];
  const f = periodic(seed + 2, [[2, 22], [5, 10]]);
  const top = (x: number) => H - 140 - f(x);
  const L: Lit = { sil: "#050f0e", face: "#2a0c08", rim: rgba(B.magenta, 0.7), lw: 0.9 };
  // a mixed street: no two neighbours alike
  const kinds: Kind[] = ["house", "machiya", "temple", "house", "kura", "tower", "machiya", "ruin", "house", "pagoda", "machiya", "gate", "kura", "house", "ruin", "machiya", "house", "tower"];
  const xs: number[] = [];
  let x = 40;
  for (const k of kinds) {
    xs.push(x);
    x += (k === "temple" ? 190 : k === "pagoda" ? 110 : k === "tower" ? 70 : 105) + r.range(-6, 10);
  }
  const scale = BURN_TILE / x;
  const plan = kinds.map((k, i) => ({ k, x: xs[i] * scale + 20, s: r.range(1.05, 1.35) * (k === "temple" ? 1.1 : 1), burning: k === "ruin" || r.chance(0.55) }));
  // the glow of each fire behind the roofs, painted first
  for (const b of plan)
    if (b.burning) wrapped((dx) => radial(g, b.x + dx, top(b.x) - 40 * b.s, 170 * b.s, [[0, rgba(B.gold, 0.7)], [0.25, rgba(B.orange, 0.55)], [0.6, rgba(B.scarlet, 0.25)], [1, rgba(B.crimson, 0)]]));
  // smoke rising from the burning ones
  for (const b of plan)
    if (b.burning) {
      const rs = r.int(1, 1e6);
      void rs; // (no round smoke columns: the red haze carries the fire)
    }
  land(g, H, top, "#0a1a1c");
  // the buildings
  for (const b of plan) {
    const rs = r.int(1, 1e6);
    let fires: FireAnchor[] = [];
    wrapped((dx) => {
      const fr = building(g, b.k, b.x + dx, top(b.x) + 4, b.s, L, new Rng(rs), b.burning);
      if (dx === 0) fires = fr;
    });
    BURN_ANCHORS.mid.push(...fires);
  }
  // a low stone wall along the street, its coping lit
  g.fillStyle = "#0e2022";
  land(g, H, (xx) => top(xx) + 16, "#0e2022");
  g.strokeStyle = rgba(B.gold, 0.35);
  g.lineWidth = 1.2;
  g.beginPath();
  for (let xx = 0; xx <= BURN_TILE; xx += 6) xx ? g.lineTo(xx, top(xx) + 16) : g.moveTo(xx, top(xx) + 16);
  g.stroke();
  for (let xx = 0; xx < BURN_TILE; xx += 14) {
    g.strokeStyle = rgba(B.ink, 0.6);
    g.lineWidth = 0.8;
    g.strokeRect(xx + ((xx / 14) % 2) * 7, top(xx) + 20, 14, 8);
  }
  return c;
}

/** midground: big structures close behind the path — burning houses, gates, walls, dead trees */
export function paintNear(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(BURN_TILE, H, res);
  const r = new Rng(seed + 31);
  BURN_ANCHORS.near = [];
  const f = periodic(seed + 4, [[3, 14], [7, 6]]);
  const top = (x: number) => H - 62 - f(x);
  const L: Lit = { sil: "#040b0a", face: "#24100c", rim: rgba(B.magenta, 0.9), lw: 1.3 };
  land(g, H, top, "#081618");
  const items: { k: Kind | "tree" | "wall" | "lantern"; w: number }[] = [
    { k: "house", w: 200 }, { k: "tree", w: 90 }, { k: "wall", w: 160 }, { k: "ruin", w: 180 }, { k: "lantern", w: 60 },
    { k: "gate", w: 150 }, { k: "tree", w: 80 }, { k: "machiya", w: 210 }, { k: "wall", w: 140 }, { k: "tree", w: 90 }, { k: "kura", w: 170 },
  ];
  const total = items.reduce((a, b) => a + b.w, 0);
  let x = 30;
  for (const it of items) {
    const w = (it.w * BURN_TILE) / total, cx = x + w / 2;
    const rs = r.int(1, 1e6);
    const y = top(cx) + 3;
    wrapped((dx) => {
      const rr = new Rng(rs);
      if (it.k === "tree") deadTree(g, cx + dx, y + 2, 2.1, L, rr);
      else if (it.k === "wall") {
        // a plaster-and-tile garden wall, cracked, with a firelit face
        const ww = w * 0.9;
        const gr = g.createLinearGradient(0, y - 30, 0, y);
        gr.addColorStop(0, "#0e2220");
        gr.addColorStop(1, "#5a2a12");
        g.fillStyle = gr;
        g.fillRect(cx + dx - ww / 2, y - 30, ww, 30);
        roof(g, cx + dx, y - 28, ww * 0.95, 8, L, rr, true);
        inkLine(g, [[cx + dx - 10, y - 26], [cx + dx - 4, y - 16], [cx + dx - 12, y - 6], [cx + dx - 6, y]], B.ink, 1.4, rr);
        hatch(g, [[cx + dx - ww / 2, y - 30], [cx + dx + ww / 2, y - 30], [cx + dx + ww / 2, y - 18], [cx + dx - ww / 2, y - 22]], rgba(B.ink, 0.55), 3, 0.8);
      } else if (it.k === "lantern") {
        // a stone lantern (toro), toppled half over
        g.fillStyle = L.sil;
        g.fillRect(cx + dx - 3, y - 24, 6, 24);
        poly(g, [[cx + dx - 9, y - 24], [cx + dx + 9, y - 24], [cx + dx + 6, y - 32], [cx + dx - 6, y - 32]], L.sil);
        poly(g, [[cx + dx - 11, y - 32], [cx + dx + 11, y - 32], [cx + dx, y - 40]], L.sil);
        g.fillStyle = B.window;
        g.fillRect(cx + dx - 3, y - 30, 6, 4);
        g.fillStyle = L.rim;
        g.fillRect(cx + dx + 3, y - 24, 1, 24);
      } else {
        const fr = building(g, it.k as Kind, cx + dx, y, it.k === "gate" ? 2.3 : 2.1, L, rr, true);
        if (dx === 0) BURN_ANCHORS.near.push(...fr);
      }
    });
    x += w;
  }
  // debris along the base: planks, tiles, stones
  for (let i = 0; i < 70; i++) {
    const xx = r.range(0, BURN_TILE), y = top(xx) + r.range(0, 6);
    const rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs);
      g.fillStyle = rr.chance(0.5) ? B.sil : "#10221e";
      g.save();
      g.translate(xx + dx, y);
      g.rotate(rr.range(-0.5, 0.5));
      if (rr.chance(0.5)) g.fillRect(-rr.range(8, 22), -2, rr.range(16, 44), 3.2);
      else {
        g.beginPath();
        g.ellipse(0, 0, rr.range(3, 7), rr.range(2, 4), 0, 0, TAU);
        g.fill();
      }
      g.restore();
    });
  }
  return c;
}

/** foreground: near-black silhouettes passing in front — fence posts, broken planks, stones, grass */
export function paintForeground(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(BURN_TILE, H, res);
  const r = new Rng(seed + 41);
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * BURN_TILE + r.range(-40, 40);
    const kind = r.next(), rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs);
      const bx = x + dx;
      g.fillStyle = B.ink;
      if (kind < 0.3) {
        // a broken fence: leaning posts and a snapped rail
        for (let k = 0; k < 4; k++) {
          g.save();
          g.translate(bx + k * 22, H);
          g.rotate(rr.range(-0.25, 0.25));
          g.fillRect(-3, -rr.range(60, 110), 6, 120);
          g.restore();
        }
        g.save();
        g.translate(bx - 6, H - 60);
        g.rotate(-0.18);
        g.fillRect(0, 0, 76, 5);
        g.restore();
      } else if (kind < 0.55) {
        // a heap of stones and a charred beam
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          g.ellipse(bx + rr.range(-30, 30), H - rr.range(4, 22), rr.range(10, 22), rr.range(7, 14), 0, 0, TAU);
          g.fill();
        }
        g.save();
        g.translate(bx, H - 24);
        g.rotate(rr.range(-0.5, -0.2));
        g.fillRect(-50, -4, 100, 8);
        g.restore();
        if (rr.chance(0.6)) radial(g, bx + 10, H - 26, 12, [[0, rgba(B.orange, 0.9)], [1, rgba(B.scarlet, 0)]]);
      } else {
        // tall grass blades
        for (let k = 0; k < 14; k++) {
          const gx = bx + rr.range(-24, 24), hh = rr.range(50, 140), lean = rr.range(-18, 12);
          g.beginPath();
          g.moveTo(gx - 2.5, H + 2);
          g.quadraticCurveTo(gx + lean * 0.3, H - hh * 0.6, gx + lean, H - hh);
          g.quadraticCurveTo(gx + lean * 0.3 + 2, H - hh * 0.5, gx + 3, H + 2);
          g.fill();
        }
      }
    });
  }
  return c;
}

/**
 * The lower half, below the path: the street continuing into the world — paving stones
 * in perspective rows catching the firelight, cracks, ash, scattered burning fragments,
 * falling away into indigo shadow.
 */
export function paintAbyss(H: number, res: number, seed: number): HTMLCanvasElement {
  // what shows through the gaps between the platforms: the fire's red welling up from far below, so every
  // cliff edge stands out black against it (a plain gradient, no texture, after the references)
  const [c, g] = canvas(BURN_TILE, H, res);
  void seed;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#3a0a06");
  bg.addColorStop(0.35, "#8a140a");
  bg.addColorStop(0.75, "#e01c0e");
  bg.addColorStop(1, "#ff2a14");
  g.fillStyle = bg;
  g.fillRect(0, 0, BURN_TILE, H);
  return c;
}

// ───────────────────────────── animated flames
const FLAME_W = 96, FLAME_H = 160;
export const FLAME_FRAMES = 6;
export const FLAME_VARIANTS = 3;

function tongueAt(g: Ctx, x: number, y: number, w: number, h: number, lean: number, curl: number) {
  const tx = x + lean, ty = y - h;
  g.beginPath();
  g.moveTo(x - w, y);
  g.bezierCurveTo(x - w * 1.4, y - h * 0.32, x - w * 0.8 + lean * 0.3, y - h * 0.68, tx - w * 0.3 * curl, ty + h * 0.13);
  g.quadraticCurveTo(tx - w * 0.05 * curl, ty - h * 0.03, tx + w * 0.36 * curl, ty + h * 0.03);
  g.quadraticCurveTo(tx + w * 0.18, ty + h * 0.17, tx + w * 0.42, ty + h * 0.34);
  g.bezierCurveTo(x + w * 1.05 + lean * 0.2, y - h * 0.5, x + w * 1.4, y - h * 0.2, x + w, y);
  g.closePath();
  g.fill();
}

/**
 * Flame sprites: three designs (a tall roof blaze, a broad spreading fire, a small window
 * fire), six frames each. Each frame is a fresh drawing — tongues lick up, lean and curl
 * differently — layered magenta-red, scarlet, orange, gold and a cream core.
 */
export function paintFlameFrames(): HTMLCanvasElement[][] {
  const layers = [B.crimson, B.scarlet, B.orange, B.gold, B.cream];
  const out: HTMLCanvasElement[][] = [];
  for (let v = 0; v < FLAME_VARIANTS; v++) {
    const r = new Rng(777 + v * 31);
    const n = v === 2 ? 3 : v === 1 ? 6 : 4;
    const tongues = Array.from({ length: n }, (_, i) => ({
      x: (i - (n - 1) / 2) * (v === 1 ? 13 : 11) + r.range(-3, 3),
      w: (v === 1 ? 14 : 12) * r.range(0.8, 1.2),
      h: (v === 0 ? 130 : v === 1 ? 92 : 70) * r.range(0.6, 1),
      lean: r.range(-16, 10),
      curl: r.chance(0.5) ? 1 : -1,
      ph: r.range(0, TAU),
      sp: r.range(1, 2),
    }));
    const frames: HTMLCanvasElement[] = [];
    for (let f = 0; f < FLAME_FRAMES; f++) {
      const [c, g] = canvas(FLAME_W, FLAME_H, 1);
      const a = (f / FLAME_FRAMES) * TAU;
      layers.forEach((col, li) => {
        const k = 1 - li * 0.17;
        g.fillStyle = col;
        for (const t of tongues) {
          const lick = 0.78 + 0.22 * Math.sin(a * t.sp + t.ph);
          tongueAt(g, FLAME_W / 2 + t.x * (0.7 + 0.3 * k), FLAME_H - 2, t.w * k, t.h * k * lick, (t.lean + 8 * Math.sin(a + t.ph)) * k, t.curl);
        }
      });
      // tongues that tear free and burn out above the fire
      const rr = new Rng(f * 13 + v * 101);
      for (let i = 0; i < 3; i++) {
        const x = FLAME_W / 2 + rr.range(-22, 22), y = FLAME_H - (v === 0 ? 120 : 80) - rr.range(0, 24), s = rr.range(3, 7);
        g.fillStyle = rr.chance(0.5) ? B.orange : B.gold;
        g.beginPath();
        g.moveTo(x, y + s);
        g.quadraticCurveTo(x - s * 0.8, y, x - s * 0.1, y - s * 1.6);
        g.quadraticCurveTo(x + s * 0.9, y, x, y + s);
        g.fill();
      }
      // an ink edge on the outer flame keeps it graphic
      g.globalCompositeOperation = "destination-over";
      g.fillStyle = rgba(B.ink, 0);
      g.globalCompositeOperation = "source-over";
      frames.push(c);
    }
    out.push(frames);
  }
  return out;
}
export const FLAME_SIZE = { w: FLAME_W, h: FLAME_H };
