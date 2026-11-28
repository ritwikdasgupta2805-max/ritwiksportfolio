/**
 * Level 6, the volcanic canyon, painted entirely in code (after the two references): an enormous, ancient
 * canyon of charcoal, near-black and dark teal rock, with maroon, brown and slate in the stone; smoky
 * grey-green and mauve haze between the ranks; lava the only real light — deep crimson to bright
 * red-orange, running in channels, pooling, glowing in fissures, throwing red light up the rock; far off,
 * a narrow vertical beam of crimson-magenta light rising between the formations.
 *
 * Layers, back to front (each tiles seamlessly over TILE_W; every ridge is a sum of whole-period sine
 * terms, so nothing jumps at the seam):
 *   far    distant volcanic ranges (two ranks, hazier further back), faint red on their edges, the beam
 *   mist   background canyon walls rising out of the fog, light shafts in the openings between them
 *   mid    the giant formations: twisted towers past the top of the frame, natural arches and bridges,
 *          overhangs, layered strata, lava falling down them and pooling at their feet
 *   near   near-black overhangs and cliffs passing close, hot cracks, the lava's rim light
 *   fg     a jagged black rock passing in front now and then
 *   abyss  the lava lake in the gaps: crimson, dark crust floating on it, reflected light
 * The band right behind the path is kept as lit haze (never bright lava), so KAGE and the creatures stand
 * out against it.
 */
import { Rng } from "../sim/rng";

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
const TAU = Math.PI * 2;
const TW = 2048;

// the palette
const ROCK_TEAL = "#1f2b2b";
const ROCK_SLATE = "#2c3234";
const ROCK_MAROON = "#2e1e1c";
const ROCK_BROWN = "#2a221e";
const BLACK = "#0b0c0d";
const HAZE_GREEN = "#55605b";
const HAZE_MAUVE = "#5e5058";
const EDGE_SLATE = "#6e7a78";
const LAVA = "#ff3414";
const LAVA_HOT = "#ffa040";
const LAVA_DEEP = "#9a0c10";
const CRIMSON = "#d0102a";
const MAGENTA = "#ff2a78";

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
const wrapped = (fn: (dx: number) => void) => (fn(0), fn(-TW), fn(TW));
const rgba = (hex: string, a: number) => {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
};
/** a path through the points, eased into curves (eroded rock, never straight polygon facets) */
const pathTo = (g: Ctx, pts: Pt[]) => {
  g.moveTo(pts[0][0], pts[0][1]);
  if (pts.length < 3) {
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[i + 1];
    g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  const [lx, ly] = pts[pts.length - 1];
  g.lineTo(lx, ly);
};

/** A seamless ridge: a sum of whole-period sines over the tile (so it meets itself at the seam). */
function ridge(r: Rng, terms: [number, number][]) {
  const t = terms.map(([k, a]) => ({ k, a, ph: r.range(0, TAU) }));
  return (x: number) => t.reduce((s, q) => s + q.a * Math.sin((q.k * TAU * x) / TW + q.ph), 0);
}

// ───────────────────────────── reusable pieces
/** a band of fog (atmospheric depth); `atop`: only over what is already painted */
function fog(g: Ctx, y0: number, y1: number, col: string, a: number, atop = false) {
  g.save();
  if (atop) g.globalCompositeOperation = "source-atop";
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, rgba(col, 0));
  gr.addColorStop(0.55, rgba(col, a));
  gr.addColorStop(1, rgba(col, a * 0.85));
  g.fillStyle = gr;
  g.fillRect(0, y0, TW, y1 - y0);
  g.restore();
}

/** the lava's light thrown up from below onto the rock already painted */
function lavaLight(g: Ctx, H: number, from: number, a: number) {
  g.save();
  g.globalCompositeOperation = "source-atop";
  const gr = g.createLinearGradient(0, H * from, 0, H);
  gr.addColorStop(0, rgba(LAVA_DEEP, 0));
  gr.addColorStop(0.45, rgba(CRIMSON, a * 0.4));
  gr.addColorStop(0.8, rgba("#ff2416", a * 0.78));
  gr.addColorStop(1, rgba(LAVA, a * 1.1));
  g.fillStyle = gr;
  g.fillRect(0, H * from, TW, H * (1 - from));
  g.restore();
}

/** a distant range under a ridgeline, faint red catching its edge */
function range(g: Ctx, H: number, top: (x: number) => number, fill: string, rim: string, rimA: number) {
  const pts: Pt[] = [];
  for (let x = 0; x <= TW; x += 6) pts.push([x, top(x)]);
  g.beginPath();
  g.moveTo(0, H);
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(TW, H);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = rgba(rim, rimA);
  g.lineWidth = 1.6;
  g.beginPath();
  pathTo(g, pts.map(([x, y]) => [x, y + 1] as Pt));
  g.stroke();
}

/**
 * Layered strata across a shape (inside a clip), painted rather than ruled: broad soft bands of tone that
 * wave and thicken, most a shade darker, a few catching light; only now and then a fine ink line along one.
 */
function strata(g: Ctx, x0: number, x1: number, y0: number, y1: number, r: Rng, dark: string, light: string) {
  for (let y = y0 + r.range(14, 40); y < y1; y += r.range(26, 70)) {
    const lit = r.chance(0.22);
    const th = r.range(5, lit ? 12 : 22), amp = r.range(3, 10), fr = r.range(0.005, 0.016), ph = r.range(0, TAU), tilt = r.range(-0.08, 0.08);
    const at = (x: number, k: number) => y + Math.sin(x * fr + ph) * amp + (x - x0) * tilt + k * th * (0.6 + 0.4 * Math.sin(x * fr * 2.3 + ph));
    g.beginPath();
    for (let x = x0; x <= x1; x += 14) (x === x0 ? g.moveTo : g.lineTo).call(g, x, at(x, 0));
    for (let x = x1; x >= x0; x -= 14) g.lineTo(x, at(x, 1));
    g.closePath();
    g.fillStyle = lit ? rgba(light, r.range(0.05, 0.1)) : rgba(dark, r.range(0.12, 0.24));
    g.fill();
    if (r.chance(0.18)) {
      g.strokeStyle = rgba(dark, r.range(0.35, 0.55));
      g.lineWidth = r.range(0.8, 1.6);
      g.beginPath();
      const xs = x0 + r.range(0, 0.5) * (x1 - x0), xe = xs + r.range(60, 220);
      for (let x = xs; x <= xe; x += 12) (x === xs ? g.moveTo : g.lineTo).call(g, x, at(x, 0.5));
      g.stroke();
    }
  }
}

/**
 * Hand-painted surface (inside a clip): broad mottled patches of light and shadow, a few dry-brush streaks
 * running down the rock — the tonal variation of a painted surface instead of flat fill.
 */
function texture(g: Ctx, x0: number, y0: number, x1: number, y1: number, r: Rng, light: string, warm = 0) {
  const w = x1 - x0, h = y1 - y0;
  const n = Math.min(56, Math.max(10, Math.round((w * h) / 6000)));
  for (let k = 0; k < n; k++) {
    const cx = x0 + r.range(0, 1) * w, cy = y0 + r.range(0, 1) * h, rad = r.range(20, 90);
    const dark = r.chance(0.6);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    gr.addColorStop(0, dark ? rgba(BLACK, r.range(0.2, 0.4)) : rgba(light, r.range(0.07, 0.15)));
    gr.addColorStop(1, dark ? rgba(BLACK, 0) : rgba(light, 0));
    g.fillStyle = gr;
    g.fillRect(cx - rad, cy - rad * 1.6, rad * 2, rad * 3.2);
  }
  // dry-brush streaks down the face
  for (let k = 0; k < Math.round(n / 3); k++) {
    const sx = x0 + r.range(0, 1) * w, sy = y0 + r.range(0, 0.8) * h, len = r.range(40, 160);
    const gr = g.createLinearGradient(0, sy, 0, sy + len);
    gr.addColorStop(0, rgba(BLACK, 0));
    gr.addColorStop(0.4, rgba(BLACK, r.range(0.15, 0.3)));
    gr.addColorStop(1, rgba(BLACK, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(sx, sy);
    g.quadraticCurveTo(sx + r.range(-8, 8), sy + len / 2, sx + r.range(-6, 6), sy + len);
    g.lineTo(sx + r.range(3, 8), sy + len);
    g.quadraticCurveTo(sx + r.range(2, 10), sy + len / 2, sx + r.range(4, 9), sy);
    g.closePath();
    g.fill();
  }
  // warm bounce from the lava, low on the rock
  if (warm > 0) {
    const gr = g.createLinearGradient(0, y1 - h * 0.35, 0, y1);
    gr.addColorStop(0, rgba("#8a1418", 0));
    gr.addColorStop(1, rgba("#8a1418", 0.18 * warm));
    g.fillStyle = gr;
    g.fillRect(x0, y1 - h * 0.35, w, h * 0.35);
  }
}

/** light painted along an edge from inside the shape (clip must be on): a soft band, never an outline */
function edgeLight(g: Ctx, pts: Pt[], col: string, a: number, wide: number) {
  if (pts.length < 2) return;
  g.lineJoin = "round";
  for (const [wd, al] of [[wide, a * 0.35], [wide * 0.55, a * 0.45], [wide * 0.28, a * 0.4]] as const) {
    g.strokeStyle = rgba(col, al);
    g.lineWidth = wd;
    g.beginPath();
    pathTo(g, pts);
    g.stroke();
  }
}

/** a glowing fissure: jagged, a soft halo, a hot core */
function fissure(g: Ctx, x: number, y0: number, y1: number, r: Rng, w = 2, a = 1) {
  const pts: Pt[] = [[x, y0]];
  let px = x;
  for (let y = y0; y < y1; y += r.range(10, 24)) {
    px += r.range(-7, 7);
    pts.push([px, y]);
  }
  glowLine(g, pts, w, a);
}

/** a line of molten light: a blurred deep-red halo, a lava stroke, a hot core */
function glowLine(g: Ctx, pts: Pt[], w: number, a = 1) {
  g.save();
  g.shadowColor = rgba(LAVA, 0.95 * a);
  g.shadowBlur = 16;
  g.strokeStyle = rgba(LAVA_DEEP, 0.85 * a);
  g.lineWidth = w * 2.2;
  g.beginPath();
  pathTo(g, pts);
  g.stroke();
  g.restore();
  g.strokeStyle = rgba(LAVA, a);
  g.lineWidth = w;
  g.beginPath();
  pathTo(g, pts);
  g.stroke();
  g.strokeStyle = rgba(LAVA_HOT, a);
  g.lineWidth = w * 0.45;
  g.beginPath();
  pathTo(g, pts);
  g.stroke();
  // the white-hot heart of it
  g.strokeStyle = rgba("#ffd8a0", 0.55 * a);
  g.lineWidth = Math.max(0.6, w * 0.16);
  g.beginPath();
  pathTo(g, pts);
  g.stroke();
}

/**
 * A lava fall: a molten stream running down a rock face — wandering, stepping out where it spills over a
 * lip, thinning and cooling as it falls (bright where it leaves the rock, a dimmer thread below).
 */
function lavaFall(g: Ctx, x: number, y0: number, y1: number, r: Rng, w = 3) {
  const pts: Pt[] = [[x, y0]];
  let px = x, drift = r.range(-0.6, 0.6);
  for (let y = y0; y < y1; y += r.range(8, 18)) {
    px += r.range(-3.5, 3.5) + drift;
    if (r.chance(0.08)) px += r.range(-10, 10);
    drift *= 0.9;
    pts.push([px, y]);
  }
  pts.push([px, y1]);
  const k = 4, step = Math.ceil(pts.length / k);
  for (let s = 0; s < k; s++) {
    const seg = pts.slice(s * step, Math.min(pts.length, (s + 1) * step + 1));
    if (seg.length < 2) break;
    glowLine(g, seg, w * (1 - s * 0.16), 0.95 - s * 0.17);
  }
}

/**
 * A lava channel: an irregular river of molten rock — dark crimson in its depths, bright red-orange in its
 * current, hot bright edges where it meets the rock, dark crust floating on it, its light on the rock round it.
 */
function lavaChannel(g: Ctx, x0: number, x1: number, y: number, depth: number, r: Rng) {
  const top: Pt[] = [], bot: Pt[] = [];
  for (let x = x0; x <= x1; x += 12) {
    const u = (x - x0) / (x1 - x0);
    const env = Math.sin(u * Math.PI) ** 0.6;
    top.push([x, y - env * depth * r.range(0.35, 0.55)]);
    bot.push([x, y + env * depth * r.range(0.3, 0.5)]);
  }
  const path = () => {
    g.beginPath();
    pathTo(g, top);
    for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
    g.closePath();
  };
  const span = x1 - x0, cx = (x0 + x1) / 2;
  const gl = g.createRadialGradient(cx, y, 0, cx, y, span * 0.7);
  gl.addColorStop(0, rgba(LAVA, 0.42));
  gl.addColorStop(1, rgba(LAVA, 0));
  g.fillStyle = gl;
  g.fillRect(x0 - span * 0.2, y - span * 0.4, span * 1.4, span * 0.5);
  path();
  const gr = g.createLinearGradient(0, y - depth * 0.5, 0, y + depth * 0.5);
  gr.addColorStop(0, LAVA_HOT);
  gr.addColorStop(0.35, LAVA);
  gr.addColorStop(1, LAVA_DEEP);
  g.fillStyle = gr;
  g.fill();
  g.save();
  path();
  g.clip();
  for (let x = x0 + r.range(4, 20); x < x1; x += r.range(18, 44)) {
    g.fillStyle = rgba("#1a0605", r.range(0.5, 0.85));
    g.beginPath();
    g.ellipse(x, y + r.range(-depth * 0.2, depth * 0.25), r.range(5, 16), r.range(1.5, 3.5), r.range(-0.2, 0.2), 0, TAU);
    g.fill();
  }
  g.restore();
  g.strokeStyle = rgba(LAVA_HOT, 0.95);
  g.lineWidth = 1.6;
  g.beginPath();
  pathTo(g, top);
  g.stroke();
}

/** faint shafts of light falling through an opening (added light) */
function rays(g: Ctx, x: number, y: number, w: number, len: number, ang: number, col: string, a: number) {
  g.save();
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const ox = x + (i - 1.5) * w * 0.3;
    const dx = Math.sin(ang) * len, dy = Math.cos(ang) * len;
    const gr = g.createLinearGradient(ox, y, ox + dx, y + dy);
    gr.addColorStop(0, rgba(col, a));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(ox - w * 0.08, y);
    g.lineTo(ox + w * 0.08, y);
    g.lineTo(ox + dx + w * 0.2, y + dy);
    g.lineTo(ox + dx - w * 0.2, y + dy);
    g.closePath();
    g.fill();
  }
  g.restore();
}

/**
 * The distant supernatural light: a narrow crimson-magenta beam rising straight up out of the far
 * landscape past the top of the frame — a fine bright core, a soft glow, the fog round its foot lit by it.
 * Light only: no structure, nothing to walk into.
 */
function beam(g: Ctx, x: number, base: number) {
  g.save();
  g.globalCompositeOperation = "lighter";
  const fl = g.createRadialGradient(x, base, 0, x, base, 220);
  fl.addColorStop(0, rgba(MAGENTA, 0.35));
  fl.addColorStop(0.4, rgba(CRIMSON, 0.14));
  fl.addColorStop(1, rgba(CRIMSON, 0));
  g.fillStyle = fl;
  g.fillRect(x - 220, base - 220, 440, 330);
  // the smoke it lights: a broad soft column and a wide band of lit fog round its foot
  const wide = g.createLinearGradient(x - 110, 0, x + 110, 0);
  wide.addColorStop(0, rgba(CRIMSON, 0));
  wide.addColorStop(0.5, rgba(MAGENTA, 0.1));
  wide.addColorStop(1, rgba(CRIMSON, 0));
  g.fillStyle = wide;
  g.fillRect(x - 110, 0, 220, base);
  for (let k = 0; k < 3; k++) {
    const fy = base - 40 - k * base * 0.22, fw = 360 - k * 80;
    const fg = g.createRadialGradient(x, fy, 0, x, fy, fw);
    fg.addColorStop(0, rgba(MAGENTA, 0.16 - k * 0.04));
    fg.addColorStop(1, rgba(CRIMSON, 0));
    g.save();
    g.translate(x, fy);
    g.scale(1, 0.18);
    g.translate(-x, -fy);
    g.fillStyle = fg;
    g.fillRect(x - fw, fy - fw, fw * 2, fw * 2);
    g.restore();
  }
  const gw = g.createLinearGradient(x - 22, 0, x + 22, 0);
  gw.addColorStop(0, rgba(MAGENTA, 0));
  gw.addColorStop(0.5, rgba(MAGENTA, 0.22));
  gw.addColorStop(1, rgba(MAGENTA, 0));
  g.fillStyle = gw;
  g.fillRect(x - 22, 0, 44, base);
  const gc = g.createLinearGradient(0, 0, 0, base);
  gc.addColorStop(0, rgba(MAGENTA, 0.5));
  gc.addColorStop(1, rgba("#ffb0d0", 0.95));
  g.fillStyle = gc;
  g.fillRect(x - 1.4, 0, 2.8, base);
  const r = new Rng(77);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = rgba("#ffb0d0", r.range(0.3, 0.8));
    g.fillRect(x + r.range(-12, 12), r.range(base * 0.3, base), 1.4, 1.4);
  }
  g.restore();
}

interface CliffLook {
  fill: string; shade: string; edge: string; top?: number; taper?: number; twist?: number; falls?: number;
  /** jagged ledges jutting out of its sides (lava may pool on them and spill off) */
  ledges?: number;
  /** dark openings in the rock, glowing deep red inside */
  caves?: number;
  /** how strongly the lava below lights its lower edges (0…1) */
  heat?: number;
  /** a steady lean as it climbs (horizontal px per px of height): a diagonal crag rather than a tower */
  lean?: number;
  /** great boulders lodged in its face */
  boulders?: number;
}
/**
 * A towering formation: rises from the ground past the top of the frame. Organic, never a slab: it swells
 * and pinches as it climbs, leans and twists, its sides bitten by notches and broken by jagged ledges; dark
 * caves open in it, red-lit from within; strata across it; a shadowed flank; a slate edge from the smoky
 * light above, the lava's crimson on its lower edges and under its ledges; lava pooling on ledges and
 * falling down it.
 */
function cliff(g: Ctx, x: number, H: number, w: number, r: Rng, o: CliffLook) {
  const top = o.top ?? -60;
  const n = 44;
  const taper = o.taper ?? r.range(0.35, 0.9);
  const twist = (o.twist ?? r.range(-1, 1)) * w * 0.8;
  const wob = r.range(-0.3, 0.3) * w;
  const heat = o.heat ?? 1;
  const nl = ridge(r, [[3, 10], [7, 5], [13, 3], [31, 1.6]]), nr = ridge(r, [[4, 10], [9, 5], [15, 3], [29, 1.6]]);
  // swelling and pinching (different on each side, so it never reads as a column)
  const f1 = r.range(1.1, 2.3), f2 = r.range(2.8, 5.2), p1 = r.range(0, 1), p2 = r.range(0, 1), p3 = r.range(0, 1);
  const notches = Array.from({ length: r.int(1, 4) }, () => ({ t: r.range(0.12, 0.85), side: r.chance(0.5) ? -1 : 1, d: r.range(0.3, 0.6), s: r.range(0.018, 0.05) }));
  const L: Pt[] = [], R: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = H - t * (H - top);
    const cx = x + twist * Math.sin(t * Math.PI * 0.9) + wob * Math.sin(t * Math.PI * 2.3 + p3 * TAU) + (o.lean ?? 0) * (H - y);
    // flared at its foot, narrowing (or not) as it climbs, a pointed crown when it ends in view
    const crown = top > 0 && t > 0.82 ? 1 - (t - 0.82) / 0.18 : 1;
    const base = (w / 2) * (1 + 0.5 * (1 - t) ** 3) * (1 - (1 - taper) * t) * Math.max(0.04, crown);
    let hl = base * (1 + 0.3 * Math.sin(TAU * (f1 * t + p1)) + 0.14 * Math.sin(TAU * (f2 * t + p2)));
    let hr = base * (1 + 0.3 * Math.sin(TAU * (f1 * t + p2)) + 0.14 * Math.sin(TAU * (f2 * t + p3)));
    for (const nn of notches) {
      const k = Math.exp(-(((t - nn.t) / nn.s) ** 2));
      if (nn.side < 0) hl *= 1 - nn.d * k;
      else hr *= 1 - nn.d * k;
    }
    const lo = w * 0.07 * Math.max(0.04, crown);
    L.push([cx - Math.max(lo, hl) + nl(i * 70), y]);
    R.push([cx + Math.max(lo, hr) + nr(i * 70), y]);
  }
  // jagged ledges: a sloping underside out to a point, a rough top back to the wall
  const ledges: { i: number; side: number; wall: Pt; tip: Pt; back: Pt }[] = [];
  const nLed = o.ledges ?? r.int(1, 3);
  for (let k = 0; k < nLed; k++) {
    const i = r.int(3, Math.floor(n * 0.7));
    if (ledges.some((q) => Math.abs(q.i - i) < 3)) continue;
    const side = r.chance(0.5) ? -1 : 1;
    const wall = side < 0 ? L[i] : R[i];
    const out = w * r.range(0.25, 0.7), th = r.range(18, 40);
    const tip: Pt = [wall[0] + side * out, wall[1] - th * r.range(0.55, 0.85)];
    const back: Pt = [wall[0] + side * out * r.range(0.25, 0.45), wall[1] - th];
    ledges.push({ i, side, wall, tip, back });
  }
  ledges.sort((a, b) => a.i - b.i);
  const outline = (side: number, P: Pt[]) => {
    const out: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      out.push(P[i]);
      for (const q of ledges) if (q.i === i && q.side === side) out.push(q.tip, [q.tip[0] - side * 4, q.tip[1] + 3], q.back);
    }
    return out;
  };
  const OL = outline(-1, L), OR = outline(1, R);
  const path = () => {
    g.beginPath();
    pathTo(g, OL);
    for (let i = OR.length - 1; i >= 0; i--) g.lineTo(OR[i][0], OR[i][1]);
    g.closePath();
  };
  path();
  g.fillStyle = o.fill;
  g.fill();
  g.save();
  path();
  g.clip();
  // the shadowed flank
  g.fillStyle = o.shade;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const px = L[i][0] + (R[i][0] - L[i][0]) * (0.5 + 0.18 * Math.sin(i * 0.4 + w));
    if (i === 0) g.moveTo(px, L[i][1]);
    else g.lineTo(px, L[i][1]);
  }
  for (let i = OR.length - 1; i >= 0; i--) g.lineTo(OR[i][0] + 60, OR[i][1]);
  g.closePath();
  g.fill();
  texture(g, x - w * 1.5 - Math.abs(o.lean ?? 0) * (H - top), top, x + w * 1.5 + Math.abs(o.lean ?? 0) * (H - top), H, r, o.edge, heat);
  strata(g, x - w * 2 - Math.abs(o.lean ?? 0) * (H - top), x + w * 2 + Math.abs(o.lean ?? 0) * (H - top), top, H, r, BLACK, o.edge);
  // cracks
  for (let k = 0; k < 2; k++) {
    const i0 = r.int(2, n - 10), f = r.range(0.2, 0.8);
    g.strokeStyle = rgba(BLACK, 0.6);
    g.lineWidth = r.range(1.2, 2.6);
    g.beginPath();
    for (let i = i0; i < i0 + r.int(5, 12); i++) {
      const px = L[i][0] + (R[i][0] - L[i][0]) * f + r.range(-4, 4);
      if (i === i0) g.moveTo(px, L[i][1]);
      else g.lineTo(px, L[i][1]);
    }
    g.stroke();
  }
  // caves: ragged black openings, the deep red of lava somewhere inside
  for (let k = 0; k < (o.caves ?? (w > 110 ? r.int(0, 2) : 0)); k++) {
    const i = r.int(Math.floor(n * 0.08), Math.floor(n * 0.55)), f = r.range(0.3, 0.7);
    const span = R[i][0] - L[i][0];
    const cx = L[i][0] + span * f, cy = L[i][1];
    const rw = Math.max(8, span * r.range(0.1, 0.2)), rh = r.range(30, 80);
    const pts: Pt[] = [];
    for (let j = 0; j < 14; j++) {
      const a = (j / 14) * TAU;
      const k2 = r.range(0.75, 1.15) * (Math.sin(a) > 0 ? 1 : r.range(0.8, 1.3));
      pts.push([cx + Math.cos(a) * rw * k2, cy + Math.sin(a) * rh * k2 * (Math.sin(a) > 0 ? 0.6 : 1)]);
    }
    g.beginPath();
    pathTo(g, pts);
    g.closePath();
    const cg = g.createRadialGradient(cx, cy + rh * 0.55, 0, cx, cy + rh * 0.4, rh * 1.1);
    cg.addColorStop(0, rgba(LAVA_DEEP, 0.75 * heat));
    cg.addColorStop(0.35, "#1e0606");
    cg.addColorStop(1, "#060606");
    g.fillStyle = cg;
    g.fill();
    // its lip: lit from above, and a red glow on the floor of it
    g.strokeStyle = rgba(o.edge, 0.4);
    g.lineWidth = 1.6;
    g.beginPath();
    pathTo(g, pts.slice(8, 14).map(([px, py]) => [px, py - 2] as Pt));
    g.stroke();
    g.strokeStyle = rgba(CRIMSON, 0.4 * heat);
    g.lineWidth = 1.4;
    g.beginPath();
    pathTo(g, pts.slice(2, 6));
    g.stroke();
  }
  // the lava's red thrown up on the lower part of the rock, strongest at the foot
  const ul = g.createLinearGradient(0, H - (H - top) * 0.45, 0, H);
  ul.addColorStop(0, rgba(CRIMSON, 0));
  ul.addColorStop(0.7, rgba(CRIMSON, 0.2 * heat));
  ul.addColorStop(1, rgba(LAVA, 0.42 * heat));
  g.fillStyle = ul;
  g.fillRect(x - w * 3, H - (H - top) * 0.45, w * 6, (H - top) * 0.45);
  // the smoky light from above, painted softly in along the lit side (a few passages, not the whole edge)
  for (let k = 0; k < 3; k++) {
    const i0 = r.int(Math.floor(n * 0.3), n - 6), len = r.int(4, 10);
    edgeLight(g, OL.slice(i0, Math.min(OL.length - 1, i0 + len) + 1), o.edge, 0.16, 26);
  }
  // the lava's light on the lower edges of both sides, strongest at the foot, fading as it climbs
  const m = Math.floor(n * 0.3);
  for (const P of [L, R]) {
    edgeLight(g, P.slice(0, Math.floor(m * 0.45) + 1), LAVA, 0.42 * heat, 56);
    edgeLight(g, P.slice(Math.floor(m * 0.4), m + 1), CRIMSON, 0.22 * heat, 44);
  }
  g.restore();
  // the ledges: red under them, grey light on them; lava pooled on some, spilling off the point
  for (const q of ledges) {
    g.strokeStyle = rgba(CRIMSON, 0.22 * heat);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(q.wall[0], q.wall[1]);
    g.lineTo(q.tip[0], q.tip[1]);
    g.stroke();
    g.strokeStyle = rgba(o.edge, 0.22);
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(q.tip[0], q.tip[1] - 1);
    g.lineTo(q.back[0], q.back[1] - 1);
    g.stroke();
    if (heat > 0.5 && r.chance(0.5)) {
      const px = (q.tip[0] + q.back[0]) / 2, py = (q.tip[1] + q.back[1]) / 2 - 1, pw = Math.min(14, Math.abs(q.tip[0] - q.back[0]) * 0.22);
      const pg = g.createRadialGradient(px, py, 0, px, py, pw * 2.4);
      pg.addColorStop(0, rgba(LAVA, 0.35));
      pg.addColorStop(1, rgba(LAVA, 0));
      g.fillStyle = pg;
      g.fillRect(px - pw * 2.4, py - pw * 2.4, pw * 4.8, pw * 4.8);
      g.fillStyle = LAVA;
      g.beginPath();
      g.ellipse(px, py, pw, 2, Math.atan2(q.back[1] - q.tip[1], q.back[0] - q.tip[0]), 0, TAU);
      g.fill();
      g.fillStyle = rgba(LAVA_HOT, 0.9);
      g.beginPath();
      g.ellipse(px, py - 0.5, pw * 0.5, 1, 0, 0, TAU);
      g.fill();
      if (r.chance(0.6)) lavaFall(g, q.tip[0] - q.side * 2, q.tip[1], H - 2, r, r.range(1.6, 2.6));
    }
  }
  for (let v = 0; v < (o.falls ?? r.int(0, 2)); v++) {
    const i0 = r.int(Math.floor(n * 0.15), Math.floor(n * 0.5)), f = r.range(0.25, 0.75);
    lavaFall(g, L[i0][0] + (R[i0][0] - L[i0][0]) * f, L[i0][1], H - 2, r, r.range(2, 3.5));
  }
  for (let k = 0; k < (o.boulders ?? 0); k++) {
    const i = r.int(Math.floor(n * 0.1), Math.floor(n * 0.6)), span = R[i][0] - L[i][0];
    boulder(g, L[i][0] + span * r.range(0.25, 0.75), L[i][1], Math.max(16, span * r.range(0.22, 0.4)), r, o, heat);
  }
  return { L, R };
}

/** where a formation's side meets height y (so a shelf grows out of the rock, never floats beside it) */
function edgeAt(e: { L: Pt[]; R: Pt[] }, side: number, y: number): Pt {
  const P = side < 0 ? e.L : e.R;
  let best = P[0];
  for (const q of P) if (Math.abs(q[1] - y) < Math.abs(best[1] - y)) best = q;
  return [best[0] - side * 12, best[1]];
}

/**
 * A great boulder lodged in a rock face: an irregular rounded mass sitting in a dark socket, grey light on
 * its upper curve, the lava's red on its lower one, a crack across it.
 */
function boulder(g: Ctx, x: number, y: number, rad: number, r: Rng, o: CliffLook, heat = 1) {
  const pts: Pt[] = [];
  const m = 18, sq = r.range(0.72, 0.95), rot = r.range(0, TAU);
  const k1 = r.range(0.08, 0.16), k2 = r.range(0.04, 0.1), f1 = r.int(2, 3), p1 = r.range(0, TAU);
  for (let j = 0; j < m; j++) {
    const a = rot + (j / m) * TAU;
    const k = 1 + k1 * Math.sin(a * f1 + p1) + k2 * Math.sin(a * 5 + p1 * 2) + r.range(-0.04, 0.04);
    pts.push([x + Math.cos(a) * rad * k, y + Math.sin(a) * rad * k * sq]);
  }
  const shape = (s2: number, dy: number) => {
    g.beginPath();
    pathTo(g, [...pts, pts[0], pts[1]].map(([px, py]) => [x + (px - x) * s2, y + (py - y) * s2 + dy] as Pt));
    g.closePath();
  };
  // the socket it sits in
  shape(1.12, 3);
  g.fillStyle = rgba(BLACK, 0.8);
  g.fill();
  shape(1, 0);
  const bg = g.createRadialGradient(x - rad * 0.35, y - rad * 0.45, rad * 0.1, x, y, rad * 1.15);
  bg.addColorStop(0, o.fill);
  bg.addColorStop(1, o.shade);
  g.fillStyle = bg;
  g.fill();
  g.save();
  g.clip();
  texture(g, x - rad, y - rad, x + rad, y + rad, r, o.edge);
  // grey light on its upper curve, the lava's red under it
  const lit = g.createLinearGradient(0, y - rad, 0, y + rad);
  lit.addColorStop(0, rgba(o.edge, 0.22));
  lit.addColorStop(0.35, rgba(o.edge, 0));
  lit.addColorStop(0.7, rgba(CRIMSON, 0));
  lit.addColorStop(1, rgba(CRIMSON, 0.4 * heat));
  g.fillStyle = lit;
  g.fillRect(x - rad * 1.3, y - rad * 1.3, rad * 2.6, rad * 2.6);
  g.restore();
}

/**
 * A broken rock shelf jutting sideways out of a formation: a thick slab, its top tilted, its far end snapped
 * off jagged, rock teeth under it; grey light along its top, red under it; sometimes a pocket of lava on it.
 */
function shelf(g: Ctx, x: number, y: number, len: number, thick: number, dir: number, r: Rng, o: CliffLook, heat = 1) {
  const tilt = r.range(-0.12, 0.12) * len;
  const tipX = x + dir * len, tipY = y + tilt;
  const topE: Pt[] = [], botE: Pt[] = [];
  const m = 10;
  for (let j = 0; j <= m; j++) {
    const u = j / m;
    topE.push([x + dir * len * u, y + tilt * u + r.range(-3, 3)]);
    botE.push([x + dir * len * u * 0.94, y + thick * (1 - 0.7 * u) + tilt * u + r.range(-4, 6)]);
  }
  // the snapped end
  const end: Pt[] = [];
  for (let j = 1; j < 4; j++) end.push([tipX + dir * r.range(-14, 10), tipY + (thick * 0.3 * j) / 4 + r.range(-4, 4)]);
  const pts: Pt[] = [[x - dir * 20, y - 6], ...topE, ...end, ...botE.reverse(), [x - dir * 20, y + thick + 10]];
  g.beginPath();
  pathTo(g, pts);
  g.closePath();
  g.fillStyle = o.fill;
  g.fill();
  g.save();
  g.clip();
  strata(g, Math.min(x, tipX) - 30, Math.max(x, tipX) + 30, y - 10, y + thick + 20, r, BLACK, o.edge);
  g.fillStyle = rgba(o.shade, 0.8);
  g.beginPath();
  pathTo(g, topE.map(([px, py]) => [px, py + thick * 0.45] as Pt));
  for (const [px, py] of botE) g.lineTo(px, py + 8);
  g.closePath();
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  pathTo(g, pts);
  g.closePath();
  g.clip();
  edgeLight(g, topE, o.edge, 0.2, 14);
  edgeLight(g, botE, CRIMSON, 0.45 * heat, 20);
  g.restore();
  teeth(g, botE.slice(1, -2), r, o.fill, r.int(2, 5), thick * 0.9, heat);
  if (heat > 0.5 && r.chance(0.55)) {
    const px = x + dir * len * r.range(0.35, 0.6), py = y + tilt * 0.5 - 1, pw = len * r.range(0.12, 0.2);
    moltenPool(g, px, py, pw, 3.2, r);
    if (r.chance(0.6)) lavaFall(g, tipX, tipY + 2, tipY + r.range(120, 320), r, 2.2);
  }
}

/** a small molten pocket seen from a little above: a glow round it, a dark red bowl, a bright rim */
function moltenPool(g: Ctx, x: number, y: number, rx: number, ry: number, r: Rng) {
  const pg = g.createRadialGradient(x, y, 0, x, y, rx * 2.2);
  pg.addColorStop(0, rgba(LAVA, 0.32));
  pg.addColorStop(1, rgba(LAVA, 0));
  g.fillStyle = pg;
  g.fillRect(x - rx * 2.2, y - rx * 2.2, rx * 4.4, rx * 4.4);
  const pts: Pt[] = [];
  for (let j = 0; j < 12; j++) {
    const a = (j / 12) * TAU;
    pts.push([x + Math.cos(a) * rx * r.range(0.8, 1.1), y + Math.sin(a) * ry * r.range(0.8, 1.15)]);
  }
  g.beginPath();
  pathTo(g, pts);
  g.closePath();
  const gr = g.createLinearGradient(0, y - ry, 0, y + ry);
  gr.addColorStop(0, LAVA_HOT);
  gr.addColorStop(0.4, LAVA);
  gr.addColorStop(1, LAVA_DEEP);
  g.fillStyle = gr;
  g.fill();
}

/** where the big molten pools lie on the mid layer (tile px), for their animated glow */
export const LAVA_ANCHORS: { x: number; y: number; w: number }[] = [];

/**
 * The lava terrace: a broad, broken table of rock standing behind the path, a wide lake of molten rock lying
 * on top of it (bright molten edges, dark red depths, crust drifting, currents), spilling in cascades down
 * its face. Its body is painted with the formations; its surface (`pool`) after the layer's lighting, so
 * it stays the brightest thing in the canyon's middle distance.
 */
function terrace(g: Ctx, x0: number, x1: number, y: number, H: number, r: Rng, o: CliffLook) {
  const span = x1 - x0;
  const nt = ridge(r, [[13, 3], [29, 1.6]]);
  const lip = (x: number) => y + nt(x * 5) + 4 * Math.sin((x - x0) * 0.02);
  // stepped, broken ends (shelves that have fallen away)
  const leftEnd: Pt[] = [], rightEnd: Pt[] = [];
  let yy = y, ex = x0;
  while (yy < H) { leftEnd.push([ex, yy]); yy += r.range(40, 110); ex -= r.range(-10, 50); leftEnd.push([ex, yy - r.range(0, 12)]); }
  yy = y; ex = x1;
  while (yy < H) { rightEnd.push([ex, yy]); yy += r.range(40, 110); ex += r.range(-10, 50); rightEnd.push([ex, yy - r.range(0, 12)]); }
  const topE: Pt[] = [];
  for (let x = x0; x <= x1; x += 10) topE.push([x, lip(x) - 10]);
  const body: Pt[] = [...leftEnd.reverse(), ...topE, ...rightEnd, [rightEnd[rightEnd.length - 1][0], H + 5], [leftEnd[0][0], H + 5]];
  g.beginPath();
  pathTo(g, body);
  g.closePath();
  g.fillStyle = o.fill;
  g.fill();
  g.save();
  g.clip();
  texture(g, x0 - 200, y, x1 + 200, H, r, o.edge, 1);
  strata(g, x0 - 200, x1 + 200, y, H, r, BLACK, o.edge);
  // its face shadowed under the lip, cracks down it
  const sh = g.createLinearGradient(0, y, 0, y + 90);
  sh.addColorStop(0, rgba(BLACK, 0.7));
  sh.addColorStop(1, rgba(BLACK, 0));
  g.fillStyle = sh;
  g.fillRect(x0 - 200, y, span + 400, 90);
  for (let k = 0; k < 6; k++) {
    const cx = x0 + r.range(0.05, 0.95) * span;
    g.strokeStyle = rgba(BLACK, 0.7);
    g.lineWidth = r.range(1.5, 3);
    g.beginPath();
    g.moveTo(cx, y + r.range(10, 40));
    g.lineTo(cx + r.range(-14, 14), y + r.range(80, 200));
    g.stroke();
  }
  // the lake's red light down its face
  const rl = g.createLinearGradient(0, y, 0, y + 90);
  rl.addColorStop(0, rgba(LAVA, 0.22));
  rl.addColorStop(1, rgba(CRIMSON, 0));
  g.fillStyle = rl;
  g.fillRect(x0 - 200, y, span + 400, 160);
  g.restore();
  for (let k = 0; k < r.int(2, 4); k++) shelf(g, r.chance(0.5) ? leftEnd[r.int(0, leftEnd.length - 1)][0] + 10 : rightEnd[r.int(0, rightEnd.length - 1)][0] - 10, y + r.range(60, 220), r.range(60, 140), r.range(18, 30), r.chance(0.5) ? -1 : 1, r, o);
  const pool = () => {
    const px0 = x0 + span * r.range(0.06, 0.14), px1 = x1 - span * r.range(0.06, 0.14);
    const top: Pt[] = [], bot: Pt[] = [];
    for (let x = px0; x <= px1; x += 10) {
      const u = (x - px0) / (px1 - px0), env = Math.sin(u * Math.PI) ** 0.35;
      top.push([x, lip(x) - 10 - env * r.range(22, 26)]);
      bot.push([x, lip(x) + env * r.range(0, 2)]);
    }
    // its light on the rock and smoke above it
    const cx = (px0 + px1) / 2;
    g.save();
    g.globalCompositeOperation = "lighter";
    const halo = g.createRadialGradient(cx, y, 0, cx, y, span * 0.6);
    halo.addColorStop(0, rgba(LAVA, 0.28));
    halo.addColorStop(0.5, rgba(CRIMSON, 0.1));
    halo.addColorStop(1, rgba(CRIMSON, 0));
    g.fillStyle = halo;
    g.fillRect(cx - span * 0.6, y - span * 0.6, span * 1.2, span * 0.9);
    g.restore();
    const shape = () => {
      g.beginPath();
      pathTo(g, top);
      for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
      g.closePath();
    };
    shape();
    const lg = g.createLinearGradient(0, y - 38, 0, y + 2);
    lg.addColorStop(0, LAVA_DEEP);
    lg.addColorStop(0.45, CRIMSON);
    lg.addColorStop(1, LAVA);
    g.fillStyle = lg;
    g.fill();
    g.save();
    shape();
    g.clip();
    // currents and crust
    for (let k = 0; k < 22; k++) {
      const x = px0 + r.range(0, 1) * (px1 - px0), yv = y - r.range(4, 32), l = r.range(20, 80);
      g.strokeStyle = rgba(r.chance(0.4) ? LAVA_HOT : LAVA, r.range(0.4, 0.85));
      g.lineWidth = r.range(1, 2.2);
      g.beginPath();
      g.moveTo(x, yv);
      g.quadraticCurveTo(x + l / 2, yv + r.range(-2, 2), x + l, yv + r.range(-1.5, 1.5));
      g.stroke();
    }
    for (let x = px0 + r.range(10, 30); x < px1; x += r.range(30, 70)) {
      g.fillStyle = rgba("#1a0605", r.range(0.6, 0.9));
      g.beginPath();
      g.ellipse(x, lip(x) - r.range(5, 30), r.range(8, 24), r.range(1.4, 3), 0, 0, TAU);
      g.fill();
      g.strokeStyle = rgba(LAVA_HOT, 0.6);
      g.lineWidth = 0.8;
      g.stroke();
    }
    g.restore();
    // the bright molten edge along the far shore and the near lip
    g.strokeStyle = rgba(LAVA_HOT, 0.9);
    g.lineWidth = 1.6;
    g.beginPath();
    pathTo(g, top);
    g.stroke();
    glowLine(g, bot, 2, 0.9);
    // the near lip of rock in front of it, broken where the lava spills over in cascades
    const spills = Array.from({ length: r.int(2, 4) }, () => px0 + r.range(0.1, 0.9) * (px1 - px0));
    g.fillStyle = o.fill;
    g.beginPath();
    g.moveTo(px0 - 30, lip(px0) + 1);
    for (let x = px0 - 30; x <= px1 + 30; x += 8) {
      const open = spills.some((sx) => Math.abs(sx - x) < 10);
      g.lineTo(x, lip(x) + (open ? 2 : -r.range(1, 4)));
    }
    g.lineTo(px1 + 30, lip(px1) + 12);
    g.lineTo(px0 - 30, lip(px0) + 12);
    g.closePath();
    g.fill();
    for (const sx of spills) {
      lavaFall(g, sx, lip(sx), Math.min(H - 2, lip(sx) + r.range(120, 360)), r, r.range(3.5, 5.5));
      moltenPool(g, sx, lip(sx) + 2, 9, 2.5, r);
    }
    const ax = ((cx % TW) + TW) % TW;
    if (!LAVA_ANCHORS.some((q) => Math.abs(q.x - ax) < 4)) LAVA_ANCHORS.push({ x: ax, y: y - 8, w: px1 - px0 });
  };
  return pool;
}



/** rock teeth hanging from an underside (stalactites): narrow, irregular, a red edge from the lava below */
function teeth(g: Ctx, pts: Pt[], r: Rng, fill: string, count: number, maxLen: number, heat = 1) {
  for (let k = 0; k < count; k++) {
    const i = r.int(1, pts.length - 2);
    const [x, y] = pts[i];
    const w = r.range(5, 16), len = r.range(maxLen * 0.3, maxLen), lean = r.range(-0.3, 0.3) * len;
    const tri: Pt[] = [[x - w, y - 4], [x - w * 0.3, y + len * 0.5], [x + lean, y + len], [x + w * 0.4, y + len * 0.45], [x + w, y - 4]];
    g.beginPath();
    pathTo(g, tri);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.save();
    g.clip();
    edgeLight(g, tri.slice(1, 4), CRIMSON, 0.3 * heat, 10);
    g.restore();
  }
}

/**
 * A natural rock arch / bridge between formations high above the path: twisted and uneven — its two ends
 * at different heights, thick and thin along its length, ragged underneath with rock teeth hanging from
 * it, strata along it, grey light on its top and the lava's red under it. Scenery far behind the path,
 * never something to pass through.
 */
function arch(g: Ctx, xa: number, ya: number, xb: number, yb: number, thick: number, sag: number, r: Rng, fill: string, edge: string, heat = 1) {
  const n = 36;
  const top: Pt[] = [], bot: Pt[] = [];
  const nb = ridge(r, [[11, 4], [23, 2], [41, 1.2]]);
  const ph = r.range(0, TAU), ph2 = r.range(0, TAU), wv = r.range(0.6, 1.6);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = xa + (xb - xa) * t;
    const curve = Math.sin(t * Math.PI);
    const yt = ya + (yb - ya) * t - curve * sag + sag * 0.25 * Math.sin(TAU * t * wv + ph2);
    const th = thick * (0.4 + 1.2 * (1 - curve) ** 1.6) * (1 + 0.35 * Math.sin(TAU * t * 1.4 + ph));
    top.push([x, yt - th * 0.4 + nb(i * 40) * 0.5]);
    bot.push([x, yt + th * 0.6 + Math.abs(nb(i * 60 + 300)) + (r.chance(0.2) ? r.range(6, 20) : 0)]);
  }
  const shape = () => {
    g.beginPath();
    pathTo(g, top);
    for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
    g.closePath();
  };
  shape();
  g.fillStyle = fill;
  g.fill();
  g.save();
  shape();
  g.clip();
  texture(g, xa - 20, Math.min(ya, yb) - sag - thick * 2, xb + 20, Math.max(ya, yb) + thick * 2, r, edge);
  strata(g, xa - 20, xb + 20, Math.min(ya, yb) - sag - thick * 2, Math.max(ya, yb) + thick * 2, r, BLACK, edge);
  g.fillStyle = rgba(BLACK, 0.5);
  g.beginPath();
  for (let i = 0; i <= n; i++) (i === 0 ? g.moveTo : g.lineTo).call(g, bot[i][0], (top[i][1] + bot[i][1]) / 2 + 4);
  for (let i = n; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1] + 2);
  g.closePath();
  g.fill();
  edgeLight(g, top.slice(2, n - 1), edge, 0.14, 18);
  edgeLight(g, bot.slice(1, n), CRIMSON, 0.4 * heat, 22);
  g.restore();
  teeth(g, bot.slice(3, n - 2), r, fill, r.int(4, 8), thick * 0.9, heat);
}

/** a mass of rock hanging into the frame from above: a jagged underside, rock teeth, red light under it */
function overhang(g: Ctx, x: number, w: number, depth: number, r: Rng, fill: string, edge: string, heat = 1) {
  const n = 30;
  const nb = ridge(r, [[9, 12], [19, 6], [37, 3]]);
  const lean = r.range(-0.25, 0.25);
  const under: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // heavier to one side (lopsided, not a symmetrical lump)
    const env = Math.sin(t * Math.PI) ** 0.7 * (1 + lean * (t - 0.5) * 2);
    under.push([x - w / 2 + w * t, depth * env + nb(i * 80)]);
  }
  const pts: Pt[] = [[x - w / 2, -40], ...under, [x + w / 2, -40]];
  g.beginPath();
  pathTo(g, pts);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.save();
  g.clip();
  texture(g, x - w / 2, -40, x + w / 2, depth + 40, r, edge);
  strata(g, x - w / 2, x + w / 2, -40, depth + 40, r, BLACK, edge);
  // the lava's red thrown up under it
  edgeLight(g, under.slice(1, n), CRIMSON, 0.45 * heat, 40);
  g.restore();
  teeth(g, under.slice(2, n - 1), r, fill, r.int(5, 10), depth * 0.45, heat);
}

// ───────────────────────────── the layers
/** clip to the ground under a ridgeline */
function under(g: Ctx, H: number, top: (x: number) => number) {
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= TW; x += 6) g.lineTo(x, top(x));
  g.lineTo(TW, H);
  g.closePath();
  g.clip();
}

/** a distant lava river: a thin molten thread winding down a slope, then along the valley floor */
function farRiver(g: Ctx, x: number, y0: number, y1: number, run: number, r: Rng, a: number) {
  const pts: Pt[] = [];
  let px = x;
  for (let y = y0; y < y1; y += r.range(6, 14)) {
    px += r.range(-6, 6) + (y - y0) * 0.01;
    pts.push([px, y]);
  }
  const dir = r.chance(0.5) ? 1 : -1;
  for (let k = 0; k < run; k += r.range(12, 24)) pts.push([px + dir * k, y1 + Math.sin(k * 0.03) * 4 + r.range(-1.5, 1.5)]);
  glowLine(g, pts, 1.3, a);
}

/**
 * Distant ranges in three ranks, each a tonal step darker and sharper than the one behind (the furthest
 * sinking into mauve smoke), jagged peaks and crags along their ridges, threads of lava winding down their
 * slopes far off, and the beam rising between them.
 */
export function paintFar(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 61);
  const bx = TW * 0.37;
  const notch = (x: number, d: number, wd: number) => (Math.abs(x - bx) < wd ? d * (1 - Math.abs(x - bx) / wd) : 0);
  // the furthest rank: huge, pale with smoke, peaks high up the sky
  const t1 = ridge(r, [[2, 80], [5, 46], [11, 22], [23, 9], [47, 4]]);
  const top1 = (x: number) => H * 0.38 + t1(x) - Math.max(0, Math.sin((x / TW) * TAU * 3 + 1)) ** 6 * 90;
  range(g, H, top1, "#5a5262", "#a06070", 0.32);
  g.save();
  under(g, H, top1);
  strata(g, 0, TW, H * 0.15, H, r, "#3e383c", "#a49a98");
  for (let x = r.range(10, 60); x < TW; x += r.range(30, 90)) {
    const y0 = top1(x) + r.range(4, 30), len = r.range(60, 220);
    g.strokeStyle = rgba("#3a3438", r.range(0.4, 0.8));
    g.lineWidth = r.range(1.2, 3);
    g.beginPath();
    g.moveTo(x, y0);
    g.quadraticCurveTo(x + r.range(-14, 14), y0 + len * 0.5, x + r.range(-10, 10), y0 + len);
    g.stroke();
    if (r.chance(0.35)) {
      g.strokeStyle = rgba("#b8aeaa", 0.35);
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x + 3, y0);
      g.lineTo(x + 3 + r.range(-6, 6), y0 + len * 0.4);
      g.stroke();
    }
  }
  g.restore();
  fog(g, H * 0.25, H, "#6a5a64", 0.5);
  for (let i = 0; i < 5; i++) rays(g, r.range(0, TW), 0, r.range(120, 240), H * 0.8, r.range(-0.3, 0.3), "#b8b4ac", 0.05);
  // the middle rank: jagged crags, a step darker
  const t3 = ridge(r, [[3, 50], [6, 30], [13, 16], [29, 8], [61, 3]]);
  const top3 = (x: number) => H * 0.52 + t3(x) - Math.max(0, Math.sin((x / TW) * TAU * 5 + 2)) ** 8 * 70 + notch(x, 50, 110);
  range(g, H, top3, "#3e3442", "#b04a48", 0.38);
  g.save();
  under(g, H, top3);
  strata(g, 0, TW, H * 0.4, H, r, "#262226", "#8a7e7e");
  g.restore();
  fog(g, H * 0.45, H, "#5e5460", 0.42);
  // (placed where the slow far layer keeps it on screen through most of the level)
  beam(g, bx, H * 0.72);
  // the nearest rank (a notch where the beam rises, so it shows between the peaks)
  const t2 = ridge(r, [[3, 60], [7, 34], [17, 14], [37, 5], [73, 2]]);
  const top2 = (x: number) => H * 0.63 + t2(x) + notch(x, 40, 90);
  range(g, H, top2, "#2e2832", "#c03a30", 0.5);
  g.save();
  under(g, H, top2);
  strata(g, 0, TW, H * 0.5, H, r, BLACK, EDGE_SLATE);
  g.restore();
  fog(g, H * 0.6, H, "#5a4a52", 0.6);
  // lava far off: threads winding down the nearest rank and along the valley floor (small, hazed)
  for (let x = r.range(60, 200); x < TW; x += r.range(260, 460)) {
    if (Math.abs(x - bx) < 140) continue;
    const rs = r.int(1, 1e6);
    wrapped((dx) => { const rr = new Rng(rs); farRiver(g, x + dx, top2(x) + rr.range(20, 50), H * rr.range(0.8, 0.86), rr.range(80, 260), rr, 0.55); });
  }
  const gl = g.createLinearGradient(0, H * 0.7, 0, H);
  gl.addColorStop(0, rgba(CRIMSON, 0));
  gl.addColorStop(0.6, rgba(CRIMSON, 0.22));
  gl.addColorStop(1, rgba("#ff2a1a", 0.42));
  g.fillStyle = gl;
  g.fillRect(0, H * 0.7, TW, H * 0.3);
  return c;
}

/** smoke hanging high in the canyon */
export function paintClouds(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 67);
  // three depths of smoke: broad faint banks, middling drifts, thin streaming wisps
  const kinds = [
    { n: 5, w: [500, 900], h: [60, 110], a: 0.22, cols: ["#3a2a34", "#4a3440"], streak: 1 },
    { n: 8, w: [260, 520], h: [30, 60], a: 0.32, cols: [HAZE_MAUVE, "#3a2e34"], streak: 1 },
    { n: 10, w: [160, 360], h: [6, 16], a: 0.28, cols: ["#6a5058", "#4a3a42"], streak: 4 },
  ];
  for (const kd of kinds) for (let i = 0; i < kd.n; i++) {
    const x = r.range(0, TW), y = r.range(H * 0.15, H * 0.85), w = r.range(kd.w[0], kd.w[1]), h = r.range(kd.h[0], kd.h[1]), rs = r.int(1, 1e6);
    const col = kd.cols[i % 2], tilt = r.range(-0.08, 0.08);
    wrapped((dx) => {
      const rr = new Rng(rs);
      const puffs = Math.max(5, Math.round(w / 50));
      for (let k = 0; k < puffs; k++) {
        const u = (k + rr.range(0.1, 0.9)) / puffs;
        const cx = x + dx - w / 2 + u * w, cy = y + (u - 0.5) * w * tilt + rr.range(-h * 0.4, h * 0.4);
        const rx = rr.range(h * 0.8, h * 1.6) * kd.streak, ry = rr.range(h * 0.5, h * 1.1);
        g.save();
        g.translate(cx, cy);
        g.scale(1, ry / rx);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        gr.addColorStop(0, rgba(col, kd.a * rr.range(0.6, 1.2) * Math.sin(u * Math.PI)));
        gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr;
        g.fillRect(-rx, -rx, rx * 2, rx * 2);
        g.restore();
      }
    });
  }
  return c;
}

/**
 * A designed skyline over the tile: key points (x, y as a fraction of H) eased into one another by a
 * periodic Catmull-Rom curve, then broken by ridge noise — so the rock rises and falls with an authored
 * rhythm (shoulders, saddles, valleys) instead of evenly spaced peaks. Seamless across the tile's edge.
 */
function skyline(H: number, keys: [number, number][], r: Rng, rough = 1) {
  const k = [...keys].sort((a, b) => a[0] - b[0]);
  const n = k.length;
  const at = (i: number): [number, number] => {
    const j = ((i % n) + n) % n, wrap = Math.floor(i / n);
    return [k[j][0] + wrap * TW, k[j][1] * H];
  };
  const big = ridge(r, [[5, 26 * rough], [11, 13 * rough], [23, 6 * rough], [47, 3 * rough]]);
  return (x: number) => {
    const xx = ((x % TW) + TW) % TW;
    let i = 0;
    while (i < n - 1 && k[i + 1][0] <= xx) i++;
    if (xx < k[0][0]) i = -1;
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const t = (xx - p1[0]) / Math.max(1, p2[0] - p1[0]);
    const t2 = t * t, t3 = t2 * t;
    const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
    return y + big(xx);
  };
}

/** one continuous mass of rock under a skyline, on its own canvas (carved and lit as a single structure) */
function massif(H: number, res: number, top: (x: number) => number, fill: string): [HTMLCanvasElement, Ctx] {
  const [c, g] = canvas(TW, H, res);
  g.beginPath();
  g.moveTo(0, H + 10);
  for (let x = 0; x <= TW; x += 4) g.lineTo(x, top(x));
  g.lineTo(TW, H + 10);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  return [c, g];
}

/** cut an opening right through a mass: an arch rising from the ground to a ragged crown */
function carveArch(g: Ctx, cx: number, w: number, apex: number, H: number, r: Rng) {
  const pts: Pt[] = [];
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = Math.PI * (1 - u);
    const k = Math.pow(Math.sin(a), 0.7);
    pts.push([cx + Math.cos(a) * (w / 2) * (1 + r.range(-0.05, 0.05)), H + 20 - (H + 20 - apex) * k + (i > 0 && i < n ? r.range(-10, 10) : 0)]);
  }
  g.save();
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  pathTo(g, pts);
  g.closePath();
  g.fill();
  g.restore();
  return pts;
}

/** hollow out the side of a mass under a hanging lip (an undercut), so the rock overhangs the space below */
function carveUndercut(g: Ctx, x: number, y: number, rw: number, rh: number, r: Rng) {
  const pts: Pt[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    pts.push([x + Math.cos(a) * rw * r.range(0.85, 1.1), y + Math.sin(a) * rh * r.range(0.85, 1.1)]);
  }
  g.save();
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  pathTo(g, [...pts, pts[0], pts[1]]);
  g.closePath();
  g.fill();
  g.restore();
}

/**
 * Light a mass as one form (source-atop, so only rock is touched): dark charcoal high up, desaturated
 * maroon through its body, the lava's crimson low down; a few great soft passages of light and shadow
 * across it (not texture everywhere); grey smoke-light on the ridges, crimson along the inner edges of its
 * openings where the lava's light comes through.
 */
function lightMass(g: Ctx, H: number, r: Rng, o: { top: string; body: string; heat: number; litRidge: (x: number) => number; openings: Pt[][]; texZones: [number, number][] }) {
  g.save();
  g.globalCompositeOperation = "source-atop";
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, o.top);
  v.addColorStop(0.6, o.body);
  v.addColorStop(0.88, rgba("#3a161a", 1));
  v.addColorStop(1, rgba("#5e161a", 1));
  g.globalAlpha = 0.85;
  g.fillStyle = v;
  g.fillRect(0, 0, TW, H);
  g.globalAlpha = 1;
  // great soft passages of light and shadow (the form, not surface noise)
  for (let k = 0; k < 9; k++) {
    const cx = r.range(0, TW), cy = r.range(0.2, 0.85) * H, rad = r.range(160, 360), dark = r.chance(0.55);
    wrapped((dx) => {
      const gr = g.createRadialGradient(cx + dx, cy, 0, cx + dx, cy, rad);
      gr.addColorStop(0, dark ? rgba(BLACK, 0.45) : rgba("#4e2c34", 0.5));
      gr.addColorStop(1, dark ? rgba(BLACK, 0) : rgba("#4e2c34", 0));
      g.fillStyle = gr;
      g.fillRect(cx + dx - rad, cy - rad, rad * 2, rad * 2);
    });
  }
  // the sculpted form: great folds and crevices running down the rock, each with a faintly lit flank
  for (let k = 0; k < 11; k++) {
    const fx = r.range(0, TW), fy = r.range(0.0, 0.55) * H, len = r.range(0.3, 0.7) * H, wd = r.range(18, 60), bend = r.range(-80, 80);
    wrapped((dx) => {
      const x = fx + dx;
      const dark = g.createLinearGradient(x - wd, 0, x + wd, 0);
      dark.addColorStop(0, rgba(BLACK, 0));
      dark.addColorStop(0.45, rgba(BLACK, 0.6));
      dark.addColorStop(0.6, rgba(BLACK, 0.25));
      dark.addColorStop(0.75, rgba("#7a5056", 0.2));
      dark.addColorStop(1, rgba("#6a4a4e", 0));
      g.fillStyle = dark;
      g.beginPath();
      g.moveTo(x - wd, fy);
      g.quadraticCurveTo(x - wd + bend, fy + len * 0.5, x - wd * 0.4 + bend * 0.6, fy + len);
      g.lineTo(x + wd * 0.4 + bend * 0.6, fy + len);
      g.quadraticCurveTo(x + wd + bend, fy + len * 0.5, x + wd, fy);
      g.closePath();
      g.fill();
    });
  }
  // selective surface: texture and strata only where the eye goes (by the openings)
  for (const [x0, x1] of o.texZones) wrapped((dx) => {
    texture(g, x0 + dx, H * 0.25, x1 + dx, H, r, "#8a6a66", o.heat);
    strata(g, x0 + dx, x1 + dx, H * 0.3, H, r, BLACK, "#8a6a66");
  });
  // smoke-light along the ridgeline (soft, a band painted in from the edge)
  const ridgePts: Pt[] = [];
  for (let x = 0; x <= TW; x += 8) ridgePts.push([x, o.litRidge(x) + 6]);
  edgeLight(g, ridgePts, "#8a7c80", 0.12, 40);
  // the lava's light rising from the floor of each opening onto the rock around it (a glow, not an edge)
  for (const pts of o.openings) {
    let bx = 0, by = -1e9;
    for (const [x, y] of pts) if (y > by) { by = y; bx = x; }
    const xs = pts.map((q) => q[0]), span = Math.max(...xs) - Math.min(...xs);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, rad = Math.max(220, span * 0.9);
    wrapped((dx) => {
      const gr = g.createRadialGradient(cx + dx, Math.min(H, by + 40), 0, cx + dx, Math.min(H, by + 40), rad);
      gr.addColorStop(0, rgba(CRIMSON, 0.3 * o.heat));
      gr.addColorStop(0.5, rgba("#7a1418", 0.14 * o.heat));
      gr.addColorStop(1, rgba("#7a1418", 0));
      g.fillStyle = gr;
      g.fillRect(cx + dx - rad, by + 40 - rad, rad * 2, rad * 2);
    });
  }
  g.restore();
}

/**
 * Background canyon walls (slow): one long ridge of teal-charcoal rock, simple and soft — a few tall
 * peaks lost in the smoke above, a broad saddle — dissolving into grey-green haze, a distant thread of lava
 * glinting down it here and there.
 */
export function paintMist(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 71);
  const top = skyline(H, [[0, 0.05], [300, -0.1], [560, 0.32], [820, 0.38], [1000, 0.12], [1180, -0.12], [1420, 0.28], [1650, 0.44], [1860, 0.2]], r, 1.2);
  const [mc, mg] = massif(H, res, top, "#2e2632");
  carveUndercut(mg, 1640, H * 0.3, 90, 70, r);
  lightMass(mg, H, r, { top: "#221c26", body: "#2e2632", heat: 0.4, litRidge: top, openings: [], texZones: [] });
  g.drawImage(mc, 0, 0, TW, H);
  for (let k = 0; k < 3; k++) rays(g, r.range(0, TW), 0, 110, H * 0.8, 0.12, "#a0aaa4", 0.05);
  fog(g, H * 0.3, H, HAZE_MAUVE, 0.55, true);
  fog(g, H * 0.55, H, "#8a3a36", 0.5);
  fog(g, H * 0.72, H, "#b8282a", 0.26);
  for (const x of [r.range(200, 500), r.range(1000, 1400)]) {
    const rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs);
      const pts: Pt[] = [];
      let px = x + dx;
      for (let y = Math.max(H * 0.3, top(x) + 40); y < H * 0.92; y += rr.range(10, 20)) {
        px += rr.range(-3, 3);
        pts.push([px, y]);
      }
      if (pts.length > 1) glowLine(g, pts, 1.6, 0.35);
    });
  }
  return c;
}

/**
 * Dry-brush work across a region, following the form's grain (ang: the direction the rock runs, radians
 * from vertical): many short, slightly bent strokes of varied width and weight, mostly a shade darker, some
 * catching a little light. Clustered in a few drifts, leaving plain passages between.
 */
function brush(g: Ctx, x0: number, x1: number, y0: number, y1: number, r: Rng, ang: number, light: string, n: number, a = 1) {
  const drifts = Array.from({ length: Math.max(2, Math.round(n / 40)) }, () => ({ x: r.range(x0, x1), y: r.range(y0, y1), rx: r.range(60, 200), ry: r.range(120, 380) }));
  const sx = Math.sin(ang), sy = Math.cos(ang);
  for (let k = 0; k < n; k++) {
    const d = drifts[r.int(0, drifts.length - 1)];
    const cx = d.x + r.range(-1, 1) * d.rx, cy = d.y + r.range(-1, 1) * d.ry;
    const len = r.range(18, 110), bend = r.range(-8, 8), wd = r.range(1.6, 6);
    const lit = r.chance(0.45);
    g.strokeStyle = lit ? rgba(light, r.range(0.1, 0.26) * a) : rgba(BLACK, r.range(0.2, 0.45) * a);
    g.lineWidth = wd;
    g.beginPath();
    g.moveTo(cx - sx * len * 0.5, cy - sy * len * 0.5);
    g.quadraticCurveTo(cx + sy * bend, cy - sx * bend, cx + sx * len * 0.5 + r.range(-3, 3), cy + sy * len * 0.5);
    g.stroke();
  }
}

/** broken shading: irregular flat patches of tone (not round blobs), laid across a form */
function patches(g: Ctx, x0: number, x1: number, y0: number, y1: number, r: Rng, light: string, n: number, a = 1) {
  for (let k = 0; k < n; k++) {
    const cx = r.range(x0, x1), cy = r.range(y0, y1), w = r.range(30, 120), h = r.range(40, 200), m = r.int(5, 8);
    const pts: Pt[] = [];
    for (let j = 0; j < m; j++) {
      const t = (j / m) * TAU;
      pts.push([cx + Math.cos(t) * w * r.range(0.5, 1), cy + Math.sin(t) * h * r.range(0.5, 1)]);
    }
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = r.chance(0.5) ? rgba(BLACK, r.range(0.12, 0.28) * a) : rgba(light, r.range(0.08, 0.18) * a);
    g.fill();
  }
}

/** fine cracks: thin jagged lines running with the grain, branching now and then */
function cracks(g: Ctx, x0: number, x1: number, y0: number, y1: number, r: Rng, ang: number, n: number) {
  const sx = Math.sin(ang), sy = Math.cos(ang);
  const run = (x: number, y: number, len: number, w: number, depth: number) => {
    g.strokeStyle = rgba(BLACK, 0.75);
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    let px = x, py = y;
    for (let l = 0; l < len; l += r.range(8, 18)) {
      px += sx * 12 + r.range(-5, 5);
      py += sy * 12 + r.range(-3, 3);
      g.lineTo(px, py);
      if (depth < 2 && r.chance(0.08)) { g.stroke(); run(px, py, len * 0.4, w * 0.6, depth + 1); g.strokeStyle = rgba(BLACK, 0.55); g.lineWidth = w; g.beginPath(); g.moveTo(px, py); }
    }
    g.stroke();
  };
  for (let k = 0; k < n; k++) run(r.range(x0, x1), r.range(y0, y1), r.range(60, 220), r.range(1.4, 2.6), 0);
}

/** chipped edges: small bites taken out along a silhouette (destination-out), so no edge runs clean */
function chips(g: Ctx, pts: Pt[], r: Rng, n: number) {
  g.save();
  g.globalCompositeOperation = "destination-out";
  for (let k = 0; k < n; k++) {
    const i = r.int(0, pts.length - 2);
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const t = r.range(0, 1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t, sz = r.range(3, 11);
    g.beginPath();
    g.moveTo(x + r.range(-sz, sz), y + r.range(-sz, sz));
    g.lineTo(x + r.range(-sz, sz), y + r.range(-sz, sz));
    g.lineTo(x + r.range(-sz, sz), y + r.range(-sz, sz));
    g.closePath();
    g.fill();
  }
  g.restore();
}

/** a closed organic shape through the points (eased curves), filled */
function blob(g: Ctx, pts: Pt[], fill: string) {
  g.beginPath();
  pathTo(g, [...pts, pts[0], pts[1]]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

/**
 * Painted facets (inside a source-atop pass): a few broad angular planes of a lighter (or darker) tone laid
 * across a form — the way a concept painter turns a flat silhouette into rock with a handful of strokes.
 */
function facets(g: Ctx, x0: number, x1: number, y0: number, y1: number, r: Rng, light: string, n: number, a = 0.16) {
  for (let k = 0; k < n; k++) {
    const cx = r.range(x0, x1), cy = r.range(y0, y1), len = r.range(80, 260), wd = r.range(14, 46), ang = r.range(-0.45, 0.45) + Math.PI / 2;
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    const p0: Pt = [cx - dx * len * 0.5, cy - dy * len * 0.5], p1: Pt = [cx + dx * len * 0.5, cy + dy * len * 0.5];
    g.beginPath();
    g.moveTo(p0[0] + nx * wd * 0.2, p0[1] + ny * wd * 0.2);
    g.lineTo(p1[0] + nx * wd * r.range(0.6, 1.1), p1[1] + ny * wd);
    g.lineTo(p1[0] - nx * wd * r.range(0.1, 0.4), p1[1] - ny * wd * 0.3);
    g.lineTo(p0[0] - nx * wd * 0.15, p0[1]);
    g.closePath();
    g.fillStyle = r.chance(0.75) ? rgba(light, a * r.range(0.6, 1.2)) : rgba(BLACK, a * 1.6);
    g.fill();
  }
}

/** shade a whole plane at once (source-atop): a vertical value ramp, the lava's red low down */
function shadePlane(g: Ctx, H: number, top: string, mid: string, low: string, glow: number) {
  g.save();
  g.globalCompositeOperation = "source-atop";
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, top);
  v.addColorStop(0.6, mid);
  v.addColorStop(1, low);
  g.fillStyle = v;
  g.fillRect(0, 0, TW, H);
  if (glow > 0) {
    const l = g.createLinearGradient(0, H * 0.7, 0, H);
    l.addColorStop(0, rgba(CRIMSON, 0));
    l.addColorStop(1, rgba(CRIMSON, 0.35 * glow));
    g.fillStyle = l;
    g.fillRect(0, H * 0.7, TW, H * 0.3);
  }
  g.restore();
}

/**
 * The canyon's middle distance: a sequence of composed scenes across the tile, passed in order as the
 * level runs (the layer scrolls about one and a half tiles over the whole level), each with one dominant
 * idea, built of a few great connected forms in two value planes — a hazed plum plane behind, a
 * near-black plane in front — lit as wholes.
 *   A (0–450)      the narrowing passage: two enormous walls leaning together, a crimson glow in the slit
 *   B (450–860)    the great chasm: open space, the far ridge low in the haze, a thin natural bridge
 *   C (860–1420)   the broken arches: a two-tier arcade of basalt, its last span broken, another behind
 *   D (1420–1820)  the crimson basin: a lake of molten rock, a vast pillar from floor to ceiling, a red
 *                  shaft of light far behind
 *   E (1820–2048)  the ascent: a great mass leaning out over the path, framing the volcano far off
 */
export function paintMid(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 73);
  LAVA_ANCHORS.length = 0;
  const G = H - 40; // the path's level on this layer (its foot is hidden under the ground)

  // ── the back plane: hazed plum ─────────────────────────────────────────────────────────────
  const [bc, bg] = canvas(TW, H, res);
  const backTop = skyline(H, [[0, 0.42], [300, 0.36], [520, 0.56], [700, 0.6], [880, 0.5], [1180, 0.44], [1420, 0.52], [1660, 0.4], [1900, 0.5]], r, 0.8);
  bg.beginPath();
  bg.moveTo(0, H + 10);
  for (let x = 0; x <= TW; x += 4) bg.lineTo(x, backTop(x));
  bg.lineTo(TW, H + 10);
  bg.closePath();
  bg.fillStyle = "#4a3442";
  bg.fill();
  // B: a thin natural bridge high across the chasm, far off
  blob(bg, [[470, H * 0.36], [600, H * 0.33], [720, H * 0.335], [830, H * 0.37], [830, H * 0.41], [760, H * 0.385], [640, H * 0.38], [520, H * 0.4], [470, H * 0.43]], "#4a3442");
  // C: the arcade behind (smaller, lighter: the rhythm repeating into the distance)
  {
    const x0 = 820, x1 = 1520, deck = H * 0.36;
    bg.fillStyle = "#4a3442";
    bg.fillRect(x0, deck, x1 - x0, H - deck);
    bg.save();
    bg.globalCompositeOperation = "destination-out";
    for (let x = x0 + 30; x + 70 < x1; x += 104) {
      bg.beginPath();
      bg.moveTo(x, H + 10);
      bg.lineTo(x, H * 0.62);
      bg.arc(x + 35, H * 0.62, 35, Math.PI, 0);
      bg.lineTo(x + 70, H + 10);
      bg.closePath();
      bg.fill();
      bg.beginPath();
      bg.moveTo(x + 6, H * 0.5);
      bg.lineTo(x + 6, H * 0.44);
      bg.arc(x + 35, H * 0.44, 29, Math.PI, 0);
      bg.lineTo(x + 64, H * 0.5);
      bg.closePath();
      bg.fill();
    }
    bg.restore();
  }
  // E: the volcano far off, smoke over its crater
  blob(bg, [[1800, G], [1880, H * 0.48], [1935, H * 0.3], [1960, H * 0.27], [1990, H * 0.3], [2050, H * 0.5], [2140, G]], "#4a3442");
  shadePlane(bg, H, "#3a2a38", "#4a3442", "#5a2a34", 0.6);
  bg.save();
  bg.globalCompositeOperation = "source-atop";
  facets(bg, 0, TW, H * 0.3, H * 0.9, r, "#7a6070", 14, 0.12);
  patches(bg, 0, TW, H * 0.3, H, r, "#7a6070", 30, 0.6);
  brush(bg, 0, TW, H * 0.3, H, r, 0, "#8a7080", 500, 0.45);
  bg.restore();
  g.drawImage(bc, 0, 0, TW, H);
  // light in the back plane: the crimson beyond the slit (A), the shaft over the basin (D), the crater (E)
  const glowAt = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, rgba(col, a));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(-rx, -rx, rx * 2, rx * 2);
    g.restore();
  };
  wrapped((dx) => {
    glowAt(285 + dx, H * 0.45, 120, 420, CRIMSON, 0.5);
    glowAt(1960 + dx, H * 0.26, 90, 60, LAVA, 0.6);
    glowAt(1960 + dx, H * 0.18, 160, 90, "#7a2a30", 0.5);
  });
  { // the shaft of light, far behind the basin
    const sx = 1580;
    wrapped((dx) => {
      const x = sx + dx;
      const wide = g.createLinearGradient(x - 40, 0, x + 40, 0);
      wide.addColorStop(0, rgba(MAGENTA, 0));
      wide.addColorStop(0.5, rgba(MAGENTA, 0.16));
      wide.addColorStop(1, rgba(MAGENTA, 0));
      g.fillStyle = wide;
      g.fillRect(x - 40, 0, 80, G);
      g.fillStyle = rgba("#ff4a8a", 0.85);
      g.fillRect(x - 1.2, 0, 2.4, G - 10);
      glowAt(x, G - 20, 120, 30, MAGENTA, 0.35);
    });
  }
  // the haze between the planes
  g.save();
  g.globalCompositeOperation = "source-atop";
  const hz = g.createLinearGradient(0, 0, 0, H);
  hz.addColorStop(0, rgba("#5e5058", 0.35));
  hz.addColorStop(1, rgba("#7a3038", 0.25));
  g.fillStyle = hz;
  g.fillRect(0, 0, TW, H);
  g.restore();

  // ── the front plane: near-black, a few enormous connected forms ───────────────────────────────
  const [fc, fg] = canvas(TW, H, res);
  const F = "#1a1416";
  const outlines: Pt[][] = [];
  const blobF = (pts: Pt[], fill: string) => { blob(fg, pts, fill); outlines.push(pts); };
  const forms = (dx: number) => {
    // A: the left wall leaning right over the passage (it carries on from E's mass across the seam)
    blobF([[-120 + dx, H + 20], [-120 + dx, -60], [300 + dx, -60], [262 + dx, H * 0.08], [215 + dx, H * 0.24], [178 + dx, H * 0.46], [160 + dx, H * 0.66], [150 + dx, G - 10], [170 + dx, H + 20]], F);
    // A: the right wall leaning left, a ledge shelving off its foot
    blobF([[520 + dx, H + 20], [470 + dx, G - 40], [430 + dx, H * 0.7], [395 + dx, H * 0.5], [345 + dx, H * 0.26], [312 + dx, H * 0.1], [300 + dx, -60], [470 + dx, -60], [500 + dx, H * 0.2], [470 + dx, H * 0.42], [520 + dx, H * 0.62], [560 + dx, H * 0.8], [610 + dx, G], [640 + dx, H + 20]], F);
    // C: the two-tier arcade (solid, its arches cut out below)
    fg.fillStyle = F;
    fg.fillRect(860 + dx, -60, 560, H + 80);
    // D: the pillar, floor to ceiling, flaring at both ends
    blobF([[1640 + dx, H + 20], [1668 + dx, G - 30], [1700 + dx, H * 0.7], [1712 + dx, H * 0.5], [1704 + dx, H * 0.3], [1680 + dx, H * 0.1], [1620 + dx, -60], [1860 + dx, -60], [1800 + dx, H * 0.1], [1776 + dx, H * 0.3], [1770 + dx, H * 0.5], [1782 + dx, H * 0.7], [1830 + dx, G - 30], [1880 + dx, H + 20]], F);
    // E: the great mass leaning out over the path, its underside sweeping back up to the volcano's frame
    blobF([[1990 + dx, -60], [2200 + dx, -60], [2200 + dx, H * 0.2], [2120 + dx, H * 0.18], [2040 + dx, H * 0.24], [1980 + dx, H * 0.36], [1940 + dx, H * 0.4], [1900 + dx, H * 0.36], [1880 + dx, H * 0.22], [1900 + dx, H * 0.06]], F);
  };
  wrapped(forms);
  // the arcade's arches: two tiers, the last span of each broken
  fg.save();
  fg.globalCompositeOperation = "destination-out";
  const arches: { x: number; w: number; spring: number }[] = [];
  wrapped((dx) => {
    const piers = [[880, 1050], [1110, 1260], [1320, 1440]];
    for (const [a, b] of piers) {
      const w = b - a, cx = a + w / 2 + dx;
      fg.beginPath();
      fg.moveTo(a + dx, H + 20);
      fg.lineTo(a + dx, H * 0.58);
      fg.arc(cx, H * 0.58, w / 2, Math.PI, 0);
      fg.lineTo(b + dx, H + 20);
      fg.closePath();
      fg.fill();
      fg.beginPath();
      fg.moveTo(a + 12 + dx, H * 0.27);
      fg.lineTo(a + 12 + dx, H * 0.17);
      fg.arc(cx, H * 0.17, w / 2 - 12, Math.PI, 0);
      fg.lineTo(b - 12 + dx, H * 0.27);
      fg.closePath();
      fg.fill();
      if (dx === 0) arches.push({ x: cx, w, spring: H * 0.58 });
    }
    // the broken span: the arcade ends in a ragged break, open to the haze
    fg.beginPath();
    fg.moveTo(1380 + dx, H * 0.27);
    fg.lineTo(1400 + dx, H * 0.2);
    fg.lineTo(1386 + dx, H * 0.12);
    fg.lineTo(1410 + dx, H * 0.03);
    fg.lineTo(1395 + dx, -70);
    fg.lineTo(1500 + dx, -70);
    fg.lineTo(1500 + dx, H * 0.5);
    fg.lineTo(1430 + dx, H * 0.36);
    fg.lineTo(1450 + dx, H * 0.31);
    fg.closePath();
    fg.fill();
  });
  fg.restore();
  for (const o of outlines) chips(fg, o, r, 26);
  // light the front plane as a whole: near-black high up, blackened burgundy through the body, red low down
  shadePlane(fg, H, "#100c0e", "#22161a", "#3a1418", 1);
  fg.save();
  fg.globalCompositeOperation = "source-atop";
  // a few painted planes on the great forms (no more)
  facets(fg, -100, 600, H * 0.1, G, r, "#6a4a50", 9, 0.14);
  facets(fg, 1600, 2100, H * 0.1, G, r, "#6a4a50", 7, 0.14);
  facets(fg, 860, 1420, H * 0.25, G, r, "#5a3a40", 6, 0.12);
  // the surface, following each form's grain: broken shading, dry-brush, fine cracks, exposed strata
  const grain: [number, number, number, number, number][] = [
    [-100, 300, 0, G, 0.32],
    [300, 640, 0, G, -0.3],
    [860, 1420, 0, G, 0],
    [1600, 1900, 0, G, 0.05],
    [1880, 2200, 0, H * 0.42, -0.9],
  ];
  for (const [x0, x1, y0, y1, ang] of grain) wrapped((dx) => {
    patches(fg, x0 + dx, x1 + dx, y0, y1, r, "#7a4c56", Math.round((x1 - x0) / 22));
    brush(fg, x0 + dx, x1 + dx, y0, y1, r, ang, "#8e5e68", Math.round((x1 - x0) * 0.9));
    cracks(fg, x0 + dx, x1 + dx, y0 + 40, y1 - 40, r, ang, Math.round((x1 - x0) / 80));
  });
  wrapped((dx) => {
    strata(fg, 860 + dx, 1420 + dx, H * 0.27, H * 0.42, r, BLACK, "#7a5a60");
    strata(fg, 1660 + dx, 1820 + dx, H * 0.55, G, r, BLACK, "#7a5a60");
  });
  // the lava's red under each arch and on the walls facing the lake and the passage
  for (const a of arches) wrapped((dx) => {
    const gr = fg.createRadialGradient(a.x + dx, a.spring - a.w * 0.1, 0, a.x + dx, a.spring, a.w * 1.1);
    gr.addColorStop(0, rgba(CRIMSON, 0.35));
    gr.addColorStop(1, rgba(CRIMSON, 0));
    fg.fillStyle = gr;
    fg.fillRect(a.x + dx - a.w * 1.2, a.spring - a.w * 1.2, a.w * 2.4, a.w * 2.4);
  });
  wrapped((dx) => {
    const lake = fg.createRadialGradient(1560 + dx, G - 60, 0, 1560 + dx, G - 60, 360);
    lake.addColorStop(0, rgba(LAVA, 0.45));
    lake.addColorStop(0.4, rgba(CRIMSON, 0.2));
    lake.addColorStop(1, rgba(CRIMSON, 0));
    fg.fillStyle = lake;
    fg.fillRect(1200 + dx, G - 420, 720, 420);
    const slit = fg.createLinearGradient(160 + dx, 0, 420 + dx, 0);
    slit.addColorStop(0, rgba(CRIMSON, 0));
    slit.addColorStop(0.35, rgba(CRIMSON, 0.22));
    slit.addColorStop(0.65, rgba(CRIMSON, 0.22));
    slit.addColorStop(1, rgba(CRIMSON, 0));
    fg.fillStyle = slit;
    fg.fillRect(160 + dx, H * 0.2, 260, G);
  });
  fg.restore();
  g.drawImage(fc, 0, 0, TW, H);

  // a long lava fall down the pillar, catching its flank
  { const rs = r.int(1, 1e6); wrapped((dx) => lavaFall(g, 1712 + dx, H * 0.22, G - 10, new Rng(rs), 3.2)); }
  // the lake: the basin's floor
  const look: CliffLook = { fill: F, shade: "#100c0e", edge: "#6a5056" };
  { const ts = r.int(1, 1e6); const pools: (() => void)[] = []; wrapped((dx) => pools.push(() => terrace(g, 1440 + dx, 1650 + dx, H * 0.72, H, new Rng(ts), look)())); for (const p of pools) p(); }
  // lit haze low down, so what stands on the path reads against it
  fog(g, H * 0.82, H, "#963832", 0.3);
  return c;
}

/**
 * Near (fast): a sparse band of dark jagged rock just behind the path, in the panorama's own colours —
 * low broken crags with a little lava light on their flanks, long empty stretches between them.
 */
export function paintNear(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 79);
  for (let x = r.range(60, 200); x < TW; x += r.range(260, 560)) {
    const w = r.range(120, 300), h = r.range(50, 170), rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs);
      const pts: Pt[] = [[x + dx - w / 2, H + 10]];
      const n = rr.int(4, 7), peak = rr.range(0.3, 0.7);
      for (let i = 1; i < n; i++) {
        const u = i / n, env = 1 - Math.abs(u - peak) / Math.max(peak, 1 - peak);
        pts.push([x + dx - w / 2 + u * w + rr.range(-10, 10), H - h * (0.25 + 0.75 * env) * rr.range(0.75, 1)]);
      }
      pts.push([x + dx + w / 2, H + 10]);
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (const [px, py] of pts.slice(1)) g.lineTo(px, py);
      g.closePath();
      g.fillStyle = "#140c0e";
      g.fill();
      g.save();
      g.clip();
      const lit = g.createLinearGradient(0, H - h, 0, H);
      lit.addColorStop(0, rgba("#3a2026", 0.5));
      lit.addColorStop(1, rgba(CRIMSON, 0.22));
      g.fillStyle = lit;
      g.fillRect(x + dx - w, H - h - 10, w * 2, h + 20);
      g.restore();
    });
  }
  return c;
}

/** a jagged black rock passing in front now and then */
export function paintForeground(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 83);
  for (let x = 200; x < TW; x += r.range(700, 1100)) {
    const w = r.range(70, 130), h = r.range(H * 0.35, H * 0.7), rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs);
      g.beginPath();
      g.moveTo(x + dx - w / 2, H + 10);
      g.lineTo(x + dx - w * 0.2, H - h * rr.range(0.5, 0.8));
      g.lineTo(x + dx + rr.range(-10, 10), H - h);
      g.lineTo(x + dx + w * 0.25, H - h * rr.range(0.4, 0.7));
      g.lineTo(x + dx + w / 2, H + 10);
      g.closePath();
      g.fillStyle = "#070808";
      g.fill();
      g.strokeStyle = rgba(LAVA, 0.5);
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x + dx + w * 0.25, H - h * 0.5);
      g.lineTo(x + dx + w / 2, H + 10);
      g.stroke();
    });
  }
  return c;
}

/**
 * The lava lake in the gaps: crimson deepening to dark at its far edge, bright red-orange and magenta
 * where it is hottest, dark crust floating on it with hot seams, streaks of reflected light.
 */
export function paintAbyss(H: number, res: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(907);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#14080a");
  bg.addColorStop(0.22, "#6a0a12");
  bg.addColorStop(0.5, CRIMSON);
  bg.addColorStop(0.8, "#ff2a24");
  bg.addColorStop(1, "#ff5a28");
  g.fillStyle = bg;
  g.fillRect(0, 0, TW, H);
  for (let x = 0; x < TW; x += r.range(24, 80)) {
    g.fillStyle = rgba(r.chance(0.4) ? MAGENTA : LAVA_HOT, r.range(0.06, 0.2));
    g.fillRect(x, H * r.range(0.25, 0.45), r.range(2, 6), H * r.range(0.25, 0.55));
  }
  for (let x = 0; x < TW; x += r.range(60, 150)) {
    const y = H * r.range(0.35, 0.95), w = r.range(50, 170), h = r.range(6, 18);
    g.fillStyle = "rgba(14,6,8,0.9)";
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.quadraticCurveTo(x - w * 0.2, y - h, x + w * 0.1, y - h * 0.6);
    g.quadraticCurveTo(x + w * 0.4, y - h * 0.2, x + w / 2, y + h * 0.2);
    g.quadraticCurveTo(x, y + h * 0.6, x - w / 2, y);
    g.fill();
    g.strokeStyle = rgba(LAVA_HOT, 0.7);
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x - w / 2, y + 1);
    g.quadraticCurveTo(x, y + h * 0.7, x + w / 2, y + h * 0.3);
    g.stroke();
  }
  for (let i = 0; i < 80; i++) {
    g.fillStyle = rgba(r.chance(0.3) ? "#ffb0d0" : LAVA_HOT, r.range(0.4, 0.9));
    g.fillRect(r.range(0, TW), r.range(H * 0.15, H), 1.6, 1.6);
  }
  return c;
}
