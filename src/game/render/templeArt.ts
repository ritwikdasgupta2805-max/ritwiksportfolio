/**
 * Level 4, the Abandoned Temple Road at sunset: a shadow play. The sky carries all
 * the colour (a painted wash that deepens from gold to dark red over the level);
 * everything in front of it is black ink, separated only by haze. Back to front:
 * mountain ridges, temple roofs, a pagoda and a bell tower in the maples, the avenue
 * of stone lanterns, torii gates and guardian lion-dogs, and maple branches and
 * grass passing close in front.
 *
 * All layers tile seamlessly over TILE_W units.
 */
import { Rng } from "../sim/rng";

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const TW = 2048;

const INK = "#050304";
// depth in a shadow play: each layer back is a little lighter, so the black fighters on the road stand out
const INK2 = "#a04820";
const AVE = "#7a3214";
// distance is lighter, as in a painted sunset: the far ranges glow, the near world is ink
const RIDGE_FAR = "#f0a050";
const RIDGE = "#d87a3a";
const HILL = "#b85a2a";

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
function land(g: Ctx, H: number, top: (x: number) => number, fill: string) {
  g.beginPath();
  g.moveTo(-4, H + 4);
  for (let x = -4; x <= TW + 4; x += 5) g.lineTo(x, top(x));
  g.lineTo(TW + 4, H + 4);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
function poly(g: Ctx, pts: [number, number][], fill: string) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

// ───────────────────────────── silhouette shapes
/** a curved temple roof with swept-up eaves */
function roof(g: Ctx, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x - w / 2 - w * 0.12, y - h * 0.3);
  g.quadraticCurveTo(x - w / 2, y, x - w * 0.3, y - h);
  g.lineTo(x + w * 0.3, y - h);
  g.quadraticCurveTo(x + w / 2, y, x + w / 2 + w * 0.12, y - h * 0.3);
  g.lineTo(x + w / 2, y + 2);
  g.lineTo(x - w / 2, y + 2);
  g.closePath();
  g.fill();
  g.fillRect(x - w * 0.3, y - h - 3, w * 0.6, 4);
}
function pagoda(g: Ctx, x: number, y: number, s: number, c: string) {
  let yy = y;
  for (let i = 0; i < 5; i++) {
    const w = (62 - i * 9) * s;
    g.fillStyle = c;
    g.fillRect(x - w * 0.3, yy - 14 * s, w * 0.6, 14 * s);
    yy -= 14 * s;
    roof(g, x, yy, w, 10 * s, c);
    yy -= 6 * s;
  }
  g.fillRect(x - 1.4 * s, yy - 34 * s, 2.8 * s, 34 * s);
  for (let k = 0; k < 7; k++) g.fillRect(x - 4.5 * s, yy - 6 * s - k * 3.8 * s, 9 * s, 1.6 * s);
}
function hall(g: Ctx, x: number, y: number, s: number, c: string) {
  const w = 130 * s;
  g.fillStyle = c;
  g.fillRect(x - w / 2, y - 34 * s, w, 34 * s);
  roof(g, x, y - 32 * s, w * 1.25, 34 * s, c);
  roof(g, x, y - 66 * s, w * 0.6, 14 * s, c);
}
function bellTower(g: Ctx, x: number, y: number, s: number, c: string) {
  g.fillStyle = c;
  const h = 60 * s, w = 40 * s;
  g.fillRect(x - w / 2, y - h, 4 * s, h);
  g.fillRect(x + w / 2 - 4 * s, y - h, 4 * s, h);
  g.fillRect(x - w / 2, y - h * 0.45, w, 3 * s);
  // the bell
  g.beginPath();
  g.moveTo(x - 9 * s, y - h * 0.5);
  g.quadraticCurveTo(x - 10 * s, y - h + 8 * s, x, y - h + 6 * s);
  g.quadraticCurveTo(x + 10 * s, y - h + 8 * s, x + 9 * s, y - h * 0.5);
  g.fill();
  roof(g, x, y - h, w * 1.6, 18 * s, c);
}
/** a maple: a dark trunk and a crown of lobed leaf masses (leaves pick out the silhouette edge) */
function maple(g: Ctx, x: number, y: number, s: number, c: string, r: Rng) {
  g.strokeStyle = c;
  g.fillStyle = c;
  const branch = (bx: number, by: number, a: number, len: number, w: number, d: number) => {
    const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo((bx + ex) / 2 + r.range(-6, 6) * s, (by + ey) / 2, ex, ey);
    g.stroke();
    if (d > 0) for (let i = 0; i < 2; i++) branch(ex, ey, a + r.range(-0.7, 0.7), len * r.range(0.6, 0.8), w * 0.6, d - 1);
    else
      for (let k = 0; k < 6; k++) {
        const lx = ex + r.range(-18, 18) * s, ly = ey + r.range(-12, 10) * s;
        g.beginPath();
        g.arc(lx, ly, r.range(7, 14) * s, 0, TAU);
        g.fill();
        // star-shaped leaves on the rim of the crown
        for (let q = 0; q < 2; q++) leaf(g, lx + r.range(-14, 14) * s, ly + r.range(-14, 4) * s, r.range(3, 5) * s, r.range(0, 6));
      }
  };
  branch(x, y, -Math.PI / 2 + r.range(-0.2, 0.2), 50 * s, 7 * s, 3);
}
function leaf(g: Ctx, x: number, y: number, s: number, rot: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i / 10) * TAU, rr = i % 2 ? s * 0.45 : s;
    i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}
/** a torii gate, weathered, some leaning */
function torii(g: Ctx, x: number, y: number, s: number, lean: number, c: string) {
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  g.fillStyle = c;
  const h = 120 * s, w = 96 * s;
  g.fillRect(-w / 2, -h, 7 * s, h);
  g.fillRect(w / 2 - 7 * s, -h, 7 * s, h);
  g.fillRect(-w / 2 - 6 * s, -h * 0.76, w + 12 * s, 6 * s);
  g.beginPath();
  g.moveTo(-w / 2 - 18 * s, -h + 2 * s);
  g.quadraticCurveTo(0, -h + 8 * s, w / 2 + 18 * s, -h + 2 * s);
  g.lineTo(w / 2 + 10 * s, -h - 9 * s);
  g.quadraticCurveTo(0, -h - 4 * s, -w / 2 - 10 * s, -h - 9 * s);
  g.closePath();
  g.fill();
  g.fillRect(-3 * s, -h, 6 * s, h * 0.24);
  g.restore();
}
/** a stone lantern (tōrō): base, pillar, firebox, a broad cap and a finial; sometimes toppled */
function lantern(g: Ctx, x: number, y: number, s: number, c: string, fallen: boolean) {
  g.save();
  g.translate(x, y);
  if (fallen) g.rotate(-1.25);
  g.fillStyle = c;
  g.fillRect(-11 * s, -6 * s, 22 * s, 6 * s);
  g.fillRect(-4 * s, -34 * s, 8 * s, 28 * s);
  g.fillRect(-10 * s, -40 * s, 20 * s, 6 * s);
  g.fillRect(-8 * s, -54 * s, 16 * s, 14 * s);
  g.beginPath();
  g.moveTo(-17 * s, -54 * s);
  g.quadraticCurveTo(0, -62 * s, 17 * s, -54 * s);
  g.lineTo(6 * s, -66 * s);
  g.lineTo(-6 * s, -66 * s);
  g.closePath();
  g.fill();
  g.beginPath();
  g.arc(0, -70 * s, 4 * s, 0, TAU);
  g.fill();
  g.restore();
}
/** a guardian lion-dog (komainu) seated on its plinth, facing the road */
function komainu(g: Ctx, x: number, y: number, s: number, f: number, c: string) {
  g.fillStyle = c;
  g.fillRect(x - 18 * s, y - 16 * s, 36 * s, 16 * s);
  g.beginPath();
  g.moveTo(x - 14 * s * f, y - 16 * s);
  g.quadraticCurveTo(x - 18 * s * f, y - 44 * s, x - 2 * s * f, y - 50 * s);
  g.quadraticCurveTo(x + 10 * s * f, y - 62 * s, x + 16 * s * f, y - 50 * s);
  g.quadraticCurveTo(x + 22 * s * f, y - 42 * s, x + 14 * s * f, y - 36 * s);
  g.lineTo(x + 12 * s * f, y - 16 * s);
  g.closePath();
  g.fill();
  // the mane curls and the raised tail
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.arc(x + (k * 4 - 4) * s * f, y - 50 * s + k * 2 * s, 5 * s, 0, TAU);
    g.fill();
  }
  g.beginPath();
  g.moveTo(x - 14 * s * f, y - 28 * s);
  g.quadraticCurveTo(x - 30 * s * f, y - 44 * s, x - 22 * s * f, y - 56 * s);
  g.quadraticCurveTo(x - 18 * s * f, y - 40 * s, x - 10 * s * f, y - 32 * s);
  g.fill();
}

// ───────────────────────────── layers
/** two ridges of mountains, the far one softened by the haze of the sunset */
export function paintFar(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const f1 = periodic(seed, [[2, 110], [5, 48], [11, 18]]);
  land(g, H, (x) => H - 300 - f1(x), RIDGE_FAR);
  const f2 = periodic(seed + 7, [[3, 70], [7, 30], [17, 10]]);
  land(g, H, (x) => H - 190 - f2(x), RIDGE);
  const f3 = periodic(seed + 11, [[4, 30], [9, 12]]);
  land(g, H, (x) => H - 90 - f3(x), HILL);
  return c;
}

/** long brushed streaks of cloud across the light, dark below, lit along their tops */
export function paintClouds(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 9);
  for (let i = 0; i < 22; i++) {
    const x = r.range(0, TW), y = r.range(H * 0.2, H * 0.95), w = r.range(160, 520), t = r.range(3, 10);
    wrapped((dx) => {
      // a dry-brush stroke: several thin passes, tapering at both ends
      for (let k = 0; k < 5; k++) {
        g.strokeStyle = k < 3 ? "rgba(70,12,10,0.32)" : "rgba(255,226,170,0.22)";
        g.lineWidth = t * r.range(0.4, 1);
        g.beginPath();
        const yy = y + k * t * 0.5 - (k >= 3 ? t * 1.6 : 0);
        g.moveTo(x + dx - w / 2 + r.range(0, 30), yy);
        g.quadraticCurveTo(x + dx, yy - r.range(-6, 6), x + dx + w / 2 - r.range(0, 30), yy + r.range(-4, 4));
        g.stroke();
      }
    });
  }
  return c;
}

/** warm haze lying between the layers */
export function paintMist(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 13);
  for (let i = 0; i < 10; i++) {
    const x = r.range(0, TW), y = r.range(H * 0.45, H * 0.95), w = r.range(260, 520);
    wrapped((dx) => {
      g.save();
      g.translate(x + dx, y);
      g.scale(1, 0.18);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      gr.addColorStop(0, "rgba(255,150,80,0.28)");
      gr.addColorStop(1, "rgba(255,150,80,0)");
      g.fillStyle = gr;
      g.fillRect(-w / 2, -w / 2, w, w);
      g.restore();
    });
  }
  return c;
}

/** the temple precinct on the hill: roofs, a pagoda and a bell tower among maples */
export function paintMid(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 21);
  const f = periodic(seed + 2, [[2, 26], [5, 12]]);
  // a low hill: the precinct's roofs stand up against the sky, not against more land
  const top = (x: number) => H - 70 - f(x) * 0.6;
  land(g, H, top, INK2);
  const plan: ["hall" | "pagoda" | "bell" | "maple", number][] = [
    ["maple", 70], ["hall", 260], ["maple", 470], ["maple", 560], ["pagoda", 700], ["maple", 840], ["bell", 980], ["maple", 1100],
    ["hall", 1300], ["maple", 1480], ["maple", 1560], ["pagoda", 1720], ["maple", 1880], ["maple", 1990],
  ];
  for (const [k, x] of plan) {
    const rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs), y = top(x) + 6;
      if (k === "hall") hall(g, x + dx, y, 1.1, INK2);
      else if (k === "pagoda") pagoda(g, x + dx, y, 1.35, INK2);
      else if (k === "bell") bellTower(g, x + dx, y, 1.2, INK2);
      else maple(g, x + dx, y + 4, rr.range(1.1, 1.6), INK2, rr);
    });
  }
  return c;
}

/** the avenue close behind the road: lanterns, torii gates, lion-dogs and maples, pure ink */
export function paintNear(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 31);
  const f = periodic(seed + 4, [[3, 10], [7, 4]]);
  const top = (x: number) => H - 60 - f(x);
  land(g, H, top, AVE);
  // a rhythm of lanterns along the road, a gate every so often, guardians at the gates, maples between
  const items: [string, number][] = [];
  for (let x = 30; x < TW; x += 118) items.push([((x / 118) | 0) % 5 === 2 ? "torii" : "lantern", x]);
  for (const [k, x] of items) {
    const rs = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(rs), y = top(x) + 3;
      if (k === "torii") {
        torii(g, x + dx, y, 1.5, rr.chance(0.4) ? rr.range(-0.12, 0.08) : 0, AVE);
        komainu(g, x + dx - 96, y, 0.9, 1, AVE);
        komainu(g, x + dx + 96, y, 0.9, -1, AVE);
      } else {
        lantern(g, x + dx, y, 1.05, AVE, rr.chance(0.18));
        if (rr.chance(0.35)) maple(g, x + dx + 56, y, rr.range(1.4, 1.9), AVE, rr);
      }
    });
  }
  return c;
}

/** foreground: maple boughs and tall grass passing close in front */
export function paintForeground(H: number, res: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  const r = new Rng(seed + 41);
  g.fillStyle = INK;
  for (let i = 0; i < 14; i++) {
    const x = (i / 14) * TW + r.range(-40, 40), rs = r.int(1, 1e6), kind = r.next();
    wrapped((dx) => {
      const rr = new Rng(rs), bx = x + dx;
      if (kind < 0.35) {
        // a stone step edge and a toppled lantern piece
        g.fillRect(bx - 50, H - 14, 100, 16);
        g.beginPath();
        g.ellipse(bx + 20, H - 18, 14, 8, 0.3, 0, TAU);
        g.fill();
      } else
        for (let k = 0; k < 16; k++) {
          const gx = bx + rr.range(-28, 28), hh = rr.range(50, 150), lean = rr.range(-20, 12);
          g.beginPath();
          g.moveTo(gx - 2.5, H + 2);
          g.quadraticCurveTo(gx + lean * 0.3, H - hh * 0.6, gx + lean, H - hh);
          g.quadraticCurveTo(gx + lean * 0.3 + 2, H - hh * 0.5, gx + 3, H + 2);
          g.fill();
        }
    });
  }
  return c;
}

/**
 * Below the road: a valley full of sunlit haze. The road and its cliffs are black,
 * so every gap opens onto glowing air and reads at a glance; far ridges in the haze
 * give it depth.
 */
export function paintAbyss(H: number, res: number): HTMLCanvasElement {
  const [c, g] = canvas(TW, H, res);
  // the valley below the road sits at the depth of the avenue, so it takes the avenue's darker
  // rust tones (not the bright far haze), sinking darker still; the black cliffs still read against it
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#8a3a18");
  gr.addColorStop(0.5, "#6a2a12");
  gr.addColorStop(1, "#4a1c0c");
  g.fillStyle = gr;
  g.fillRect(0, 0, TW, H);
  const r1 = periodic(71, [[3, 18], [7, 8]]), r2 = periodic(73, [[2, 22], [5, 10]]);
  land(g, H, (x) => H * 0.55 - r1(x), "#5e2410");
  land(g, H, (x) => H * 0.78 - r2(x), "#46180a");
  return c;
}
