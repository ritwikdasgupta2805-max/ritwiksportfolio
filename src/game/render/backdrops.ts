/**
 * Procedural, tileable landscape art for the five worlds (pure canvas, no assets).
 * Every layer is periodic over TILE_W so it scrolls forever without seams.
 *
 * Layers, back to front: sky (drawn live), celestial, clouds, far ranges, mist,
 * midground, nearground and a foreground band that passes in front of the action.
 */
import { Rng } from "../sim/rng";
import { colorScript, type Palette } from "./palettes";
import * as Burn from "./burningArt";
import * as Temple from "./templeArt";
import * as Ink from "./inkArt";
import * as Volc from "./volcanoArt";
/** Level 5's Snow Mountains: a Japanese ink landscape */
const INK = (p: Palette) => p.key === "snow";
const VOLC = (p: Palette) => p.key === "volcano";
/** a placeholder texture for a layer that is never shown (costs nothing) */
const tinyCanvas = () => { const c = document.createElement("canvas"); c.width = 4; c.height = 4; return c; };
const TEMPLE = (p: Palette) => p.key === "temple-sun";
const BURNING = (p: Palette) => p.key === "village-fire";

export const TILE_W = 2048;
export type LayerName = "far" | "mid" | "near" | "fg" | "clouds" | "mist";

/** logical height and texture resolution of each layer (distant layers are softer) */
export function layerSpec(layer: LayerName, env: number): { h: number; res: number } {
  // the volcanic foothills (art 7): rock on a giant's scale, rising past the top of the frame
  if (env === 7) {
    if (layer === "far") return { h: 960, res: 0.55 };
    if (layer === "mid") return { h: 1300, res: 0.7 };
    if (layer === "near") return { h: 1240, res: 0.7 };
    // the background canyon walls live in the mist layer (slow parallax)
    if (layer === "mist") return { h: 820, res: 0.5 };
  }
  const e = env % 5;
  switch (layer) {
    case "far":
      return { h: 660, res: 0.6 };
    case "mid":
      return { h: e === 1 ? 1240 : 600, res: 0.8 };
    case "near":
      return { h: e === 1 ? 1120 : 430, res: 0.9 };
    case "fg":
      return { h: 250, res: 0.9 };
    case "clouds":
      return { h: 320, res: 0.5 };
    case "mist":
      return { h: 220, res: 0.5 };
  }
}

type Ctx = CanvasRenderingContext2D;
type Pt2 = [number, number];
const TAU = Math.PI * 2;

function canvas(w: number, h: number, res = 1): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = Math.round(w * res);
  c.height = Math.round(h * res);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(res, res);
  g.lineCap = "round";
  g.lineJoin = "round";
  return [c, g];
}

/** Mix two #rrggbb colours (k = 0 → a, 1 → b). */
export function mix(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (v: number, sh: number) => (v >> sh) & 255;
  const m = (sh: number) => Math.round(ch(pa, sh) + (ch(pb, sh) - ch(pa, sh)) * k);
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, "0")}`;
}
const alpha = (c: string, a: number) => c + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");

/** Periodic noise: a few sines with integer frequencies over the tile width. */
function periodic(seed: number, terms: [number, number][]) {
  const r = new Rng(seed);
  const parts = terms.map(([f, a]) => ({ f, a, p: r.next() * TAU }));
  return (x: number) => parts.reduce((s, q) => s + q.a * Math.sin((q.f * TAU * x) / TILE_W + q.p), 0);
}

/** Draw `fn` at x and at wrapped copies so features crossing the edge tile cleanly. */
function wrapped(fn: (dx: number) => void) {
  fn(0);
  fn(-TILE_W);
  fn(TILE_W);
}

function landPath(g: Ctx, H: number, top: (x: number) => number) {
  g.beginPath();
  g.moveTo(-4, H + 4);
  for (let x = -4; x <= TILE_W + 4; x += 6) g.lineTo(x, top(x));
  g.lineTo(TILE_W + 4, H + 4);
  g.closePath();
}

/** A sunlit (or moonlit) edge along a ridge: brighter on the side facing the light. */
function rimLine(g: Ctx, top: (x: number) => number, color: string, width: number, lightFromRight: boolean) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  let drawing = false;
  for (let x = 0; x <= TILE_W; x += 4) {
    const slope = top(x + 2) - top(x - 2);
    const lit = lightFromRight ? slope > 0.4 : slope < -0.4;
    if (lit) {
      if (!drawing) g.moveTo(x, top(x) + width * 0.4);
      else g.lineTo(x, top(x) + width * 0.4);
      drawing = true;
    } else drawing = false;
  }
  g.stroke();
}

function clearEdge(g: Ctx, H: number) {
  g.clearRect(-10, H - 3, TILE_W + 20, 6); // no wrap bleed onto the layer's top edge
}

// ═════════════════════════════ sky (drawn live so it can interpolate)
/** The sky as flat printed colour fields: hard bands stepping from zenith to horizon. */
export function paintSky(g: Ctx, w: number, h: number, stops: string[]) {
  const bands = [
    [0, stops[0]], [0.2, mix(stops[0], stops[1], 0.5)], [0.34, stops[1]], [0.5, mix(stops[1], stops[2], 0.5)],
    [0.62, stops[2]], [0.78, mix(stops[2], stops[3], 0.55)], [0.88, stops[3]],
  ] as const;
  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i][0] * h, y1 = (i + 1 < bands.length ? bands[i + 1][0] : 1) * h;
    g.fillStyle = bands[i][1];
    g.fillRect(0, Math.floor(y0), w, Math.ceil(y1 - y0) + 1);
  }
}

export function makeCelestial(p: Palette): HTMLCanvasElement {
  const S = 512;
  const [c, g] = canvas(S, S);
  const cx = S / 2;
  const { color, halo, kind } = p.celestial;
  const r = kind === "moon" ? 64 : 92;
  const gl = g.createRadialGradient(cx, cx, r * 0.6, cx, cx, 250);
  gl.addColorStop(0, alpha(halo, 0.55));
  gl.addColorStop(0.35, alpha(halo, 0.18));
  gl.addColorStop(1, alpha(halo, 0));
  g.fillStyle = gl;
  g.fillRect(0, 0, S, S);
  if (kind === "sun") {
    g.fillStyle = color;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.13;
      g.globalAlpha = i % 2 ? 0.05 : 0.08;
      g.beginPath();
      g.moveTo(cx, cx);
      g.lineTo(cx + Math.cos(a - 0.06) * 256, cx + Math.sin(a - 0.06) * 256);
      g.lineTo(cx + Math.cos(a + 0.06) * 256, cx + Math.sin(a + 0.06) * 256);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
  }
  g.fillStyle = color;
  g.beginPath();
  g.arc(cx, cx, r, 0, TAU);
  g.fill();
  if (kind === "moon") {
    g.fillStyle = mix(color, halo, 0.35);
    for (const [dx, dy, rr] of [[-18, -10, 12], [14, 16, 9], [20, -20, 6], [-6, 24, 5]]) {
      g.beginPath();
      g.arc(cx + dx, cx + dy, rr, 0, TAU);
      g.fill();
    }
  }
  return c;
}

// ═════════════════════════════ clouds and drifting mist
export function makeClouds(p: Palette, env: number, seed: number): HTMLCanvasElement {
  const { h: H, res } = layerSpec("clouds", env);
  if (TEMPLE(p)) return Temple.paintClouds(H, res, seed);
  // (Level 6 normally shows its painted panorama instead: see panoStrip.ts — this is its coded backdrop)
  if (VOLC(p)) return Volc.paintClouds(H, res, seed);
  if (INK(p)) return Ink.paintClouds(H, res, seed);
  if (BURNING(p)) return Burn.paintClouds(H, res, seed);
  const [c, g] = canvas(TILE_W, H, res);
  const r = new Rng(seed);
  const [body, under] = p.cloud;
  const n = env % 5 === 1 ? 4 : 6;
  for (let i = 0; i < n; i++) {
    const x = r.range(0, TILE_W);
    const y = r.range(50, H - 60);
    const w = r.range(360, 720);
    const h = r.range(12, 22);
    const bumps = Array.from({ length: 4 }, () => ({ ox: r.range(-0.35, 0.3), w: r.range(0.12, 0.24), h: r.range(0.9, 1.7) }));
    wrapped((dx) => {
      g.fillStyle = alpha(under, env % 5 === 1 ? 0.5 : 0.6);
      g.beginPath();
      g.ellipse(x + dx + 10, y + h * 0.55, w / 2, h * 0.7, 0, 0, TAU);
      g.fill();
      g.fillStyle = alpha(body, env % 5 === 1 ? 0.45 : 0.92);
      g.beginPath();
      g.ellipse(x + dx, y, w / 2, h * 0.75, 0, 0, TAU);
      g.fill();
      for (const bm of bumps) {
        g.beginPath();
        g.ellipse(x + dx + bm.ox * w, y - h * 0.5, w * bm.w, h * bm.h, 0, 0, TAU);
        g.fill();
      }
    });
  }
  // a distant flock (day worlds)
  if (env % 5 !== 1) {
    g.strokeStyle = alpha(mix(p.far[1], "#000000", 0.35), 0.7);
    g.lineWidth = 2;
    for (let f = 0; f < 2; f++) {
      const fx = r.range(100, TILE_W - 300), fy = r.range(40, 120);
      for (let i = 0; i < 6; i++) {
        const bx = fx + i * r.range(18, 30), by = fy + Math.abs(i - 2.5) * 8 + r.range(-4, 4);
        const s = r.range(4, 7);
        g.beginPath();
        g.moveTo(bx - s, by - s * 0.5);
        g.quadraticCurveTo(bx - s * 0.4, by - s * 0.6, bx, by);
        g.quadraticCurveTo(bx + s * 0.4, by - s * 0.6, bx + s, by - s * 0.5);
        g.stroke();
      }
    }
  }
  return c;
}

/** Long soft wisps that drift between the far ranges and the midground. */
export function makeMist(p: Palette, env: number, seed: number): HTMLCanvasElement {
  const { h: H, res } = layerSpec("mist", env);
  if (TEMPLE(p)) return Temple.paintMist(H, res, seed);
  // (Level 6 normally shows its painted panorama instead: see panoStrip.ts — this is its coded backdrop)
  if (VOLC(p)) return Volc.paintMist(H, res, seed);
  if (INK(p)) return Ink.paintMist(H, res, seed);
  if (BURNING(p)) return Burn.paintMist(H, res, seed);
  const [c, g] = canvas(TILE_W, H, res);
  const r = new Rng(seed + 5);
  for (let i = 0; i < 9; i++) {
    const x = r.range(0, TILE_W), y = r.range(60, H - 50), w = r.range(260, 620), h = r.range(18, 40);
    const a = r.range(0.25, 0.55);
    wrapped((dx) => {
      const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, w / 2);
      gr.addColorStop(0, alpha(p.fog, a));
      gr.addColorStop(1, alpha(p.fog, 0));
      g.fillStyle = gr;
      g.save();
      g.translate(x + dx, y);
      g.scale(1, h / (w / 2));
      g.translate(-(x + dx), -y);
      g.beginPath();
      g.arc(x + dx, y, w / 2, 0, TAU);
      g.fill();
      g.restore();
    });
  }
  return c;
}

// ═════════════════════════════ far ranges
export function makeFar(p: Palette, env: number, seed: number): HTMLCanvasElement {
  const { h: H, res } = layerSpec("far", env);
  if (TEMPLE(p)) return Temple.paintFar(H, res, seed);
  // (Level 6 normally shows its painted panorama instead: see panoStrip.ts — this is its coded backdrop)
  if (VOLC(p)) return Volc.paintFar(H, res, seed);
  if (INK(p)) return Ink.paintFar(H, res, seed);
  if (BURNING(p)) return Burn.paintFar(p, H, res, seed);
  const [c, g] = canvas(TILE_W, H, res);
  const r = new Rng(seed);
  const e = env % 5;
  const lightRight = p.celestial.x > 0.5;

  // 1) the palest, most distant range
  const back = periodic(seed + 3, [[3, 40], [7, 22], [13, 8]]);
  const backTop = (x: number) => H * 0.46 - back(x) - (e === 2 || e === 4 ? Math.abs(Math.sin((x / TILE_W) * Math.PI * 9)) ** 3 * 90 : 0);
  landPath(g, H, backTop);
  g.fillStyle = p.farBack;
  g.fill();
  const haze = g.createLinearGradient(0, H * 0.35, 0, H);
  haze.addColorStop(0, alpha(p.fog, 0));
  haze.addColorStop(1, alpha(p.fog, 0.8));
  g.fillStyle = haze;
  g.fillRect(0, H * 0.35, TILE_W, H * 0.65);

  // 2) the main range, shaped per world
  if (e === 0 || e === 1 || e === 3) {
    // soft, layered ranges (countryside / bamboo hills / village mountains)
    const main = periodic(seed + 7, e === 3 ? [[4, 70], [9, 36], [19, 12]] : [[3, 60], [6, 34], [14, 10]]);
    const base = e === 1 ? H * 0.62 : H * 0.55;
    const top = (x: number) => base - main(x) - (e === 3 ? Math.abs(Math.sin((x / TILE_W) * Math.PI * 6 + 0.7)) ** 4 * 120 : 0);
    landPath(g, H, top);
    g.fillStyle = p.far[0];
    g.fill();
    rimLine(g, top, alpha(p.rim, e === 1 ? 0.45 : 0.9), e === 1 ? 2 : 3, lightRight);
    if (e === 1) {
      // distant bamboo groves on the night hills
      g.fillStyle = mix(p.far[1], "#000000", 0.2);
      for (let i = 0; i < 70; i++) {
        const x = r.range(0, TILE_W), h = r.range(30, 90);
        wrapped((dx) => g.fillRect(x + dx, top(x) - h, 2.2, h + 6));
      }
    }
    if (e === 0) {
      // a distant temple on a ridge, catching the sunset
      const tx = r.range(300, TILE_W - 300);
      const ty = top(tx);
      g.fillStyle = p.far[1];
      for (let k = 0; k < 4; k++) {
        const w = 24 - k * 4;
        g.fillRect(tx - w * 0.5, ty - 10 - k * 13, w, 9);
        g.beginPath();
        g.moveTo(tx - w, ty - 10 - k * 13);
        g.lineTo(tx, ty - 17 - k * 13);
        g.lineTo(tx + w, ty - 10 - k * 13);
        g.fill();
      }
      g.fillRect(tx - 0.8, ty - 72, 1.6, 14);
    }
  } else {
    // enormous faceted peaks (pass) or craggy pinnacles (autumn)
    const peaks: { x: number; h: number; w: number; k: number }[] = [];
    const n = e === 2 ? 7 : 11;
    for (let i = 0; i < n; i++) {
      peaks.push({
        x: ((i + r.range(-0.3, 0.3)) / n) * TILE_W,
        h: e === 2 ? r.range(0.55, 0.95) * H : r.range(0.4, 0.78) * H,
        w: e === 2 ? r.range(220, 380) : r.range(70, 130),
        k: r.range(0.8, 1.1),
      });
    }
    const draw = (q: { x: number; h: number; w: number; k: number }, dx: number) => {
      const x = q.x + dx, top = H - q.h;
      if (e === 2) {
        const lx = x - q.w, rx = x + q.w * q.k;
        g.fillStyle = p.far[0];
        g.beginPath();
        g.moveTo(lx, H);
        g.lineTo(x - q.w * 0.35, top + q.h * 0.3);
        g.lineTo(x, top);
        g.lineTo(x + q.w * 0.3, top + q.h * 0.22);
        g.lineTo(rx, H);
        g.closePath();
        g.fill();
        // shaded side
        g.fillStyle = p.far[1];
        g.beginPath();
        if (lightRight) {
          g.moveTo(x, top);
          g.lineTo(x - q.w * 0.35, top + q.h * 0.3);
          g.lineTo(lx, H);
          g.lineTo(x - q.w * 0.1, H);
        } else {
          g.moveTo(x, top);
          g.lineTo(x + q.w * 0.3, top + q.h * 0.22);
          g.lineTo(rx, H);
          g.lineTo(x + q.w * 0.1, H);
        }
        g.closePath();
        g.fill();
        // snow cap with ragged hem
        g.fillStyle = p.snow ?? "#ffffff";
        g.beginPath();
        g.moveTo(x, top);
        g.lineTo(x + q.w * 0.3 * 0.55, top + q.h * 0.22 * 0.55);
        g.lineTo(x + q.w * 0.08, top + q.h * 0.18);
        g.lineTo(x - q.w * 0.05, top + q.h * 0.24);
        g.lineTo(x - q.w * 0.16, top + q.h * 0.16);
        g.lineTo(x - q.w * 0.35 * 0.55, top + q.h * 0.3 * 0.55);
        g.closePath();
        g.fill();
        // dawn light on the lit flank
        g.strokeStyle = p.rim;
        g.lineWidth = 3;
        g.beginPath();
        if (lightRight) {
          g.moveTo(x, top + 2);
          g.lineTo(x + q.w * 0.3, top + q.h * 0.22);
        } else {
          g.moveTo(x, top + 2);
          g.lineTo(x - q.w * 0.35, top + q.h * 0.3);
        }
        g.stroke();
      } else {
        // pinnacle: steep sides, a crown of pines
        const w = q.w;
        g.fillStyle = p.far[0];
        g.beginPath();
        g.moveTo(x - w * 0.75, H);
        g.lineTo(x - w * 0.42, top + 30);
        g.quadraticCurveTo(x - w * 0.3, top - 4, x, top);
        g.quadraticCurveTo(x + w * 0.32, top + 2, x + w * 0.4, top + 26);
        g.lineTo(x + w * 0.7, H);
        g.closePath();
        g.fill();
        g.fillStyle = p.far[1];
        g.beginPath();
        g.moveTo(x + w * 0.12, top + 6);
        g.quadraticCurveTo(x + w * 0.32, top + 4, x + w * 0.4, top + 26);
        g.lineTo(x + w * 0.7, H);
        g.lineTo(x + w * 0.2, H);
        g.closePath();
        g.fill();
        g.strokeStyle = p.rim;
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(x - w * 0.42, top + 30);
        g.quadraticCurveTo(x - w * 0.3, top - 4, x, top);
        g.stroke();
        // autumn crown
        g.fillStyle = mix(p.mid[0], p.far[1], 0.45);
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          g.arc(x - w * 0.2 + k * w * 0.14, top + 2 - (k % 2) * 5, 9 + (k % 3) * 3, 0, TAU);
          g.fill();
        }
      }
    };
    const order = [...peaks].sort((a, b) => a.h - b.h); // shorter peaks first? no: taller behind
    order.reverse();
    for (const q of order) wrapped((dx) => draw(q, dx));
    if (e === 2) {
      // clouds drifting between the peaks
      g.fillStyle = alpha(p.cloud[0], 0.85);
      for (let i = 0; i < 8; i++) {
        const x = r.range(0, TILE_W), y = r.range(H * 0.45, H * 0.72), w = r.range(160, 340);
        wrapped((dx) => {
          g.beginPath();
          g.ellipse(x + dx, y, w / 2, 10, 0, 0, TAU);
          g.fill();
          g.beginPath();
          g.ellipse(x + dx - w * 0.12, y - 8, w * 0.18, 10, 0, 0, TAU);
          g.fill();
        });
      }
    }
  }

  // 3) mist pooling at the foot of the ranges
  const mist = g.createLinearGradient(0, H * 0.66, 0, H);
  mist.addColorStop(0, alpha(p.fog, 0));
  mist.addColorStop(0.6, alpha(p.fog, 0.55));
  mist.addColorStop(1, alpha(p.fog, 0.92));
  g.fillStyle = mist;
  g.fillRect(0, H * 0.66, TILE_W, H * 0.34);
  clearEdge(g, H);
  return c;
}

// ═════════════════════════════ motifs
/**
 * Cut a level terrace into the hillside for a building: an earthen mound that
 * rises from the slope on both sides to a flat pad, with a dry-stone retaining
 * wall where the hill falls away. Returns the pad height the building stands on.
 */
function terrace(g: Ctx, top: (x: number) => number, H: number, x: number, halfW: number, land: string, stone: string) {
  let base = Infinity, low = -Infinity;
  for (let xx = x - halfW * 1.15; xx <= x + halfW * 1.15; xx += 4) {
    base = Math.min(base, top(xx));
    low = Math.max(low, top(xx));
  }
  base -= 3;
  const L = x - halfW * 2.3, R = x + halfW * 2.3;
  g.fillStyle = land;
  g.beginPath();
  g.moveTo(L, top(L) + 3);
  g.quadraticCurveTo(x - halfW * 1.55, base + 2, x - halfW * 1.15, base);
  g.lineTo(x + halfW * 1.15, base);
  g.quadraticCurveTo(x + halfW * 1.55, base + 2, R, top(R) + 3);
  g.lineTo(R, H + 4);
  g.lineTo(L, H + 4);
  g.closePath();
  g.fill();
  // retaining wall of fitted stones beneath the front of the pad
  const drop = low - base;
  if (drop > 6) {
    const wy0 = base + 4, wy1 = base + Math.min(60, drop + 14);
    g.fillStyle = stone;
    g.beginPath();
    g.moveTo(x - halfW * 1.12, wy0);
    g.lineTo(x + halfW * 1.12, wy0);
    g.lineTo(x + halfW * 1.25, wy1);
    g.lineTo(x - halfW * 1.25, wy1);
    g.closePath();
    g.fill();
    g.strokeStyle = mix(stone, "#000000", 0.35);
    g.lineWidth = 1;
    for (let y = wy0 + 6, row = 0; y < wy1; y += 7, row++) {
      g.beginPath();
      g.moveTo(x - halfW * 1.15, y);
      g.lineTo(x + halfW * 1.15, y);
      g.stroke();
      for (let xx = x - halfW * 1.1 + (row % 2) * 6; xx < x + halfW * 1.1; xx += 12) {
        g.beginPath();
        g.moveTo(xx, y - 7);
        g.lineTo(xx, y);
        g.stroke();
      }
    }
  }
  // tufts where the pad meets the slope
  g.fillStyle = mix(land, "#000000", 0.2);
  for (const ex of [x - halfW * 1.2, x + halfW * 1.2]) {
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.moveTo(ex + k * 4 - 1.5, base + 2);
      g.lineTo(ex + k * 4, base - 6 - Math.abs(k) * -1);
      g.lineTo(ex + k * 4 + 1.5, base + 2);
      g.fill();
    }
  }
  return base;
}

function seat(g: Ctx, x: number, y: number, halfW: number, land: string) {
  g.fillStyle = land;
  g.beginPath();
  g.moveTo(x - halfW * 1.5, y + 50);
  g.quadraticCurveTo(x - halfW * 1.1, y - 2, x - halfW * 0.6, y - 1);
  g.lineTo(x + halfW * 0.6, y - 1);
  g.quadraticCurveTo(x + halfW * 1.1, y - 2, x + halfW * 1.5, y + 50);
  g.closePath();
  g.fill();
}

function blossomTree(g: Ctx, x: number, y: number, s: number, trunk: string, blooms: string[], r: Rng) {
  g.strokeStyle = trunk;
  g.lineWidth = 7 * s;
  g.beginPath();
  g.moveTo(x, y + 14 * s);
  g.quadraticCurveTo(x - 8 * s, y - 40 * s, x + 4 * s, y - 72 * s);
  g.stroke();
  g.lineWidth = 3.2 * s;
  const tips: [number, number][] = [[-40, -84], [34, -92], [6, -112], [-22, -104], [46, -70]];
  for (const [dx, dy] of tips) {
    g.beginPath();
    g.moveTo(x + 2 * s, y - 58 * s);
    g.quadraticCurveTo(x + dx * 0.4 * s, y + (dy - 10) * s, x + dx * s, y + dy * s);
    g.stroke();
  }
  for (let i = 0; i < 20; i++) {
    const [tx, ty] = tips[i % tips.length];
    g.fillStyle = blooms[i % blooms.length];
    g.beginPath();
    g.arc(x + (tx + r.range(-18, 18)) * s, y + (ty + r.range(-16, 10)) * s, r.range(10, 20) * s, 0, TAU);
    g.fill();
  }
}

function pine(g: Ctx, x: number, y: number, s: number, color: string, hi?: string) {
  g.fillStyle = color;
  g.fillRect(x - 2 * s, y - 30 * s, 4 * s, 44 * s);
  for (let i = 0; i < 4; i++) {
    const yy = y - 18 * s - i * 15 * s;
    const w = (40 - i * 8) * s;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x - w, yy);
    g.lineTo(x + w * 0.9, yy - 3 * s);
    g.lineTo(x + w * 0.25, yy - 17 * s);
    g.lineTo(x - w * 0.35, yy - 15 * s);
    g.closePath();
    g.fill();
    if (hi) {
      g.fillStyle = hi;
      g.beginPath();
      g.moveTo(x + w * 0.25, yy - 17 * s);
      g.lineTo(x + w * 0.9, yy - 3 * s);
      g.lineTo(x + w * 0.45, yy - 5 * s);
      g.closePath();
      g.fill();
    }
  }
}

function maple(g: Ctx, x: number, y: number, s: number, trunk: string, leaves: string[], r: Rng) {
  g.strokeStyle = trunk;
  g.lineWidth = 6 * s;
  g.beginPath();
  g.moveTo(x, y + 14 * s);
  g.quadraticCurveTo(x + 6 * s, y - 34 * s, x - 2 * s, y - 60 * s);
  g.stroke();
  g.lineWidth = 3 * s;
  for (const [dx, dy] of [[-30, -76], [28, -80], [0, -96]]) {
    g.beginPath();
    g.moveTo(x - 1 * s, y - 48 * s);
    g.lineTo(x + dx * s, y + dy * s);
    g.stroke();
  }
  // layered canopy: dark underside, mid, bright crown
  const layers = [
    { c: leaves[2], dy: -64, n: 9, rr: 20 },
    { c: leaves[0], dy: -80, n: 11, rr: 17 },
    { c: leaves[1], dy: -96, n: 7, rr: 13 },
  ];
  for (const L of layers) {
    g.fillStyle = L.c;
    for (let i = 0; i < L.n; i++) {
      g.beginPath();
      g.arc(x + r.range(-46, 46) * s, y + (L.dy + r.range(-14, 14)) * s, r.range(L.rr * 0.6, L.rr) * s, 0, TAU);
      g.fill();
    }
  }
}

/** Farmhouse with a deep thatched roof. */
function farmhouse(g: Ctx, x: number, y: number, s: number, wall: string, roof: string, glow?: string) {
  g.fillStyle = roof;
  g.fillRect(x - 32 * s, y - 2 * s, 64 * s, 30 * s);
  g.fillStyle = wall;
  g.fillRect(x - 28 * s, y - 26 * s, 56 * s, 26 * s);
  if (glow) {
    g.fillStyle = glow;
    g.fillRect(x - 16 * s, y - 19 * s, 9 * s, 9 * s);
    g.fillRect(x + 6 * s, y - 19 * s, 9 * s, 9 * s);
  }
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(x - 42 * s, y - 22 * s);
  g.lineTo(x - 22 * s, y - 56 * s);
  g.lineTo(x + 22 * s, y - 56 * s);
  g.lineTo(x + 42 * s, y - 22 * s);
  g.closePath();
  g.fill();
  g.fillRect(x - 24 * s, y - 60 * s, 48 * s, 5 * s);
}

/** Town house: white plaster, dark timbers, a tiled roof with flared eaves. */
const FIRE = ["#c81e14", "#ff5a14", "#ff9a1e", "#ffd25a", "#fff2c0"];

/**
 * A curling tongue of flame: a broad base rising into an S-curve that hooks over at the tip,
 * like the flat, billowing fire of a cartoon background.
 */
function tongue(g: Ctx, x: number, y: number, w: number, h: number, lean: number, curl: number) {
  tonguePath(g, x, y, w, h, lean, curl);
  g.fill();
}
function tonguePath(g: Ctx, x: number, y: number, w: number, h: number, lean: number, curl: number) {
  const tx = x + lean, ty = y - h;
  g.beginPath();
  g.moveTo(x - w, y);
  // a round, swelling body that narrows into a curled hook at the tip
  g.bezierCurveTo(x - w * 1.5, y - h * 0.3, x - w * 0.9 + lean * 0.3, y - h * 0.7, tx - w * 0.3 * curl, ty + h * 0.12);
  g.quadraticCurveTo(tx - w * 0.05 * curl, ty - h * 0.04, tx + w * 0.4 * curl, ty + h * 0.02);
  g.quadraticCurveTo(tx + w * 0.2, ty + h * 0.16, tx + w * 0.45, ty + h * 0.34);
  g.bezierCurveTo(x + w * 1.1 + lean * 0.2, y - h * 0.5, x + w * 1.5, y - h * 0.2, x + w, y);
  g.closePath();
}

/** Billowing fire along the whole tile, in flat layers from deep red at the back to a pale core. */
function fireWall(g: Ctx, top: (x: number) => number, H: number, seed: number) {
  // the heat glow on the sky above it
  const gl = g.createLinearGradient(0, H - 470, 0, H - 120);
  gl.addColorStop(0, "rgba(255,90,20,0)");
  gl.addColorStop(1, "rgba(255,110,30,0.55)");
  g.fillStyle = gl;
  g.fillRect(0, H - 470, TILE_W, 360);
  const r = new Rng(seed + 991);
  const crest = periodic(seed + 77, [[3, 70], [7, 36], [13, 18]]);
  const layers: [string, number, number][] = [[FIRE[0], 1, 0], [FIRE[1], 0.82, 8], [FIRE[2], 0.62, 18], [FIRE[3], 0.42, 28], [FIRE[4], 0.22, 36]];
  // tongues placed once, shared by every layer so the layers nest like the reference's flat shading
  // fewer, broader tongues: billows, not spikes
  const tongues = Array.from({ length: 24 }, (_, i) => ({
    x: (i / 24) * TILE_W + r.range(-30, 30), w: r.range(70, 120), h: r.range(150, 270), lean: r.range(-70, 20), curl: r.chance(0.5) ? 1 : -1,
  }));
  for (const [col, k, sink] of layers) {
    g.fillStyle = col;
    // the body of the fire: a band from the street up to a wavy crest
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= TILE_W; x += 16) g.lineTo(x, top(x) - (60 + crest(x)) * k + sink);
    g.lineTo(TILE_W, H);
    g.closePath();
    g.fill();
    for (const t of tongues) {
      const base = top(t.x) - (40 + crest(t.x)) * k + sink;
      wrapped((dx) => tongue(g, t.x + dx, base + 30, t.w * (0.55 + 0.45 * k), t.h * k, t.lean * k, t.curl));
    }
  }
  // detail inside the blaze: licks of a deeper colour curling through each lighter layer,
  // curling stroke lines that follow the flow, small side flames, and drops of fire torn off the crest
  const lick = (x: number, y: number, h: number, lean: number, curl: number, col: string, w: number) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x - 14 * curl, y - h * 0.35, x + lean * 0.5 + 10 * curl, y - h * 0.65, x + lean, y - h);
    g.quadraticCurveTo(x + lean + 10 * curl, y - h * 1.06, x + lean + 14 * curl, y - h * 0.92);
    g.stroke();
  };
  // Hokusai-style detail: each great tongue is combed with broad bands that sweep up its curve
  // (the stripes running up the body of the wave), and its hooked tip breaks into curling claws
  for (const t of tongues) {
    const base = top(t.x) - (40 + crest(t.x)) + 30;
    const w = t.w, h = t.h, lean = t.lean, tx = lean, ty = -h;
    wrapped((dx) => {
      const x = t.x + dx;
      g.save();
      tonguePath(g, x, base, w, h, lean, t.curl);
      g.clip();
      g.lineCap = "round";
      for (const [v, col, a] of [[-0.62, "#8a0c0c", 0.55], [-0.2, FIRE[0], 0.45], [0.22, "#8a0c0c", 0.4], [0.64, FIRE[0], 0.35]] as [number, string, number][]) {
        g.strokeStyle = col;
        g.globalAlpha = a;
        g.lineWidth = w * 0.13;
        g.beginPath();
        g.moveTo(x + v * w * 1.1, base + 10);
        g.bezierCurveTo(x + v * w * 0.9 + lean * 0.2, base - h * 0.4, x + v * w * 0.45 + lean * 0.7, base - h * 0.72, x + tx + v * w * 0.15 - t.curl * w * 0.1, base + ty + h * 0.22);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.restore();
      // claws curling off the hooked tip: pale, edged in deep red
      for (let i = 0; i < 3; i++) {
        const r = w * (0.3 - i * 0.07);
        const cx = x + tx + t.curl * (w * 0.18 + i * w * 0.22), cy = base + ty + h * (0.06 + i * 0.12);
        const d = t.curl;
        g.beginPath();
        g.moveTo(cx - d * r * 0.2, cy + r * 0.9);
        g.bezierCurveTo(cx + d * r * 1.3, cy + r * 0.5, cx + d * r * 1.1, cy - r * 1.1, cx + d * r * 0.1, cy - r * 0.9);
        g.quadraticCurveTo(cx - d * r * 0.5, cy - r * 0.7, cx - d * r * 0.3, cy - r * 0.2);
        g.quadraticCurveTo(cx + d * r * 0.4, cy - r * 0.6, cx + d * r * 0.5, cy);
        g.quadraticCurveTo(cx + d * r * 0.4, cy + r * 0.5, cx - d * r * 0.2, cy + r * 0.9);
        g.fillStyle = FIRE[4];
        g.fill();
        g.strokeStyle = "#8a0c0c";
        g.lineWidth = 2.2;
        g.stroke();
      }
    });
  }
  // drops of fire torn off the crest, each a little curled teardrop, and ash-dark smoke curls above
  for (let i = 0; i < 60; i++) {
    const x = r.range(0, TILE_W), y = top(x) - (60 + crest(x)) - r.range(20, 150);
    const s = r.range(3, 11), a = r.range(-0.6, 0.2), col = r.chance(0.35) ? FIRE[4] : r.chance(0.5) ? FIRE[3] : FIRE[2];
    // most of the spray is round dots, like the foam flung off the wave
    if (r.chance(0.6)) { wrapped((dx) => { g.fillStyle = col; g.beginPath(); g.arc(x + dx, y, s * 0.45, 0, TAU); g.fill(); }); continue; }
    wrapped((dx) => {
      g.save();
      g.translate(x + dx, y);
      g.rotate(a);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, s);
      g.quadraticCurveTo(-s * 0.8, s * 0.2, -s * 0.15, -s * 1.4);
      g.quadraticCurveTo(s * 0.2, -s * 0.9, s * 0.45, -s * 1.6);
      g.quadraticCurveTo(s * 0.9, 0, 0, s);
      g.fill();
      g.restore();
    });
  }
}

/** Fire bursting through a roof, in the same curling flat layers. */
function roofFire(g: Ctx, x: number, y: number, s: number, r: Rng) {
  const tongues = Array.from({ length: r.int(3, 5) }, () => ({ dx: r.range(-30, 30), w: r.range(12, 20), h: r.range(50, 95), lean: r.range(-26, 8), curl: r.chance(0.5) ? 1 : -1 }));
  FIRE.slice(0, 5).forEach((col, i) => {
    const k = 1 - i * 0.18;
    g.fillStyle = col;
    for (const t of tongues) tongue(g, x + t.dx * s, y + 6 * s, t.w * s * k, t.h * s * k, t.lean * s * k, t.curl);
  });
  // a red lick curling back through each tongue
  g.strokeStyle = FIRE[0];
  g.lineWidth = 1.8 * s;
  g.lineCap = "round";
  for (const t of tongues) {
    const bx = x + t.dx * s, by = y;
    g.beginPath();
    g.moveTo(bx - 4 * s, by);
    g.quadraticCurveTo(bx + t.lean * 0.3 * s - 6 * t.curl * s, by - t.h * 0.4 * s, bx + t.lean * 0.6 * s, by - t.h * 0.7 * s);
    g.stroke();
  }
}

/** Windows lit by the fire inside. */
function windowsGlow(g: Ctx, x: number, y: number, s: number, two: boolean) {
  g.fillStyle = FIRE[2];
  for (const fx of [-22, -2, 16]) g.fillRect(x + fx * s, y - (two ? 42 : 24) * s, 8 * s, 8 * s);
}

/** A roof fire: a glow, then tongues of flame in layers from deep red to a white-hot core. */
function flames(g: Ctx, x: number, y: number, s: number, r: Rng) {
  g.save();
  g.globalCompositeOperation = "lighter";
  const gl = g.createRadialGradient(x, y - 20 * s, 4, x, y - 20 * s, 90 * s);
  gl.addColorStop(0, "rgba(255,150,40,0.55)");
  gl.addColorStop(1, "rgba(255,60,20,0)");
  g.fillStyle = gl;
  g.fillRect(x - 100 * s, y - 120 * s, 200 * s, 180 * s);
  g.restore();
  const layers: [string, number][] = [["#b0101a", 1], ["#ff4a1a", 0.8], ["#ffa01e", 0.58], ["#fff0a0", 0.32]];
  const n = r.int(4, 7);
  const tongues = Array.from({ length: n }, () => ({ dx: r.range(-34, 34), h: r.range(36, 78), w: r.range(10, 18), lean: r.range(-14, 6) }));
  for (const [col, k] of layers) {
    g.fillStyle = col;
    for (const t of tongues) {
      const bx = x + t.dx * s, w = t.w * s * k, h = t.h * s * k;
      g.beginPath();
      g.moveTo(bx - w, y + 4 * s);
      g.quadraticCurveTo(bx - w * 1.1, y - h * 0.5, bx + t.lean * s * k, y - h);
      g.quadraticCurveTo(bx + w * 0.6, y - h * 0.45, bx + w, y + 4 * s);
      g.closePath();
      g.fill();
    }
  }
}

/** Smoke rolling off the fires and away on the wind, lit orange from beneath. */
function smokePlume(g: Ctx, x: number, y: number, s: number, r: Rng) {
  let cx = x, cy = y, rad = 22 * s;
  for (let i = 0; i < 9; i++) {
    const lit = Math.max(0, 1 - i / 4);
    g.fillStyle = lit > 0 ? mix("#4a1a4a", "#ff5a2a", lit * 0.55) : "#3a1440";
    g.beginPath();
    g.arc(cx, cy, rad, 0, TAU);
    g.arc(cx + rad * 0.8, cy + rad * 0.2, rad * 0.75, 0, TAU);
    g.fill();
    cx -= r.range(14, 30) * s;
    cy -= r.range(16, 26) * s;
    rad *= 1.12;
  }
}

/** A tree burned bare: a black trunk and broken branches. */
function charredTree(g: Ctx, x: number, y: number, s: number, r: Rng) {
  g.strokeStyle = "#0a0408";
  g.lineCap = "round";
  const branch = (bx: number, by: number, a: number, len: number, w: number, d: number) => {
    const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(ex, ey);
    g.stroke();
    if (d > 0) for (let i = 0; i < 2; i++) branch(ex, ey, a + r.range(-0.7, 0.7), len * r.range(0.55, 0.75), w * 0.6, d - 1);
  };
  branch(x, y, -Math.PI / 2 + r.range(-0.15, 0.15), 46 * s, 6 * s, 3);
}

function townhouse(g: Ctx, x: number, y: number, s: number, wall: string, timber: string, roof: string, two: boolean, lantern?: string) {
  const h = two ? 50 : 30;
  g.fillStyle = timber;
  g.fillRect(x - 33 * s, y - 2 * s, 66 * s, 30 * s);
  g.fillStyle = wall;
  g.fillRect(x - 30 * s, y - h * s, 60 * s, h * s);
  g.fillStyle = timber;
  g.fillRect(x - 30 * s, y - h * s, 60 * s, 3 * s);
  for (const fx of [-30, -10, 10, 27]) g.fillRect(x + fx * s, y - h * s, 3 * s, h * s);
  g.fillRect(x - 30 * s, y - 13 * s, 60 * s, 2.5 * s);
  if (two) {
    // mid roof skirt
    g.fillStyle = roof;
    g.beginPath();
    g.moveTo(x - 40 * s, y - 24 * s);
    g.lineTo(x - 30 * s, y - 32 * s);
    g.lineTo(x + 30 * s, y - 32 * s);
    g.lineTo(x + 40 * s, y - 24 * s);
    g.closePath();
    g.fill();
  }
  const ry = y - h * s;
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(x - 46 * s, ry + 4 * s);
  g.quadraticCurveTo(x - 30 * s, ry - 2 * s, x - 22 * s, ry - 22 * s);
  g.lineTo(x + 22 * s, ry - 22 * s);
  g.quadraticCurveTo(x + 30 * s, ry - 2 * s, x + 46 * s, ry + 4 * s);
  g.closePath();
  g.fill();
  // tile lines
  g.strokeStyle = mix(roof, "#ffffff", 0.18);
  g.lineWidth = 1.2 * s;
  for (let t = -36; t <= 36; t += 6) {
    g.beginPath();
    g.moveTo(x + t * s, ry + 2 * s);
    g.lineTo(x + t * 0.55 * s, ry - 20 * s);
    g.stroke();
  }
  g.fillStyle = roof;
  g.fillRect(x - 24 * s, ry - 25 * s, 48 * s, 4 * s);
  if (lantern) {
    g.strokeStyle = timber;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x + 36 * s, ry + 2 * s);
    g.lineTo(x + 36 * s, ry + 10 * s);
    g.stroke();
    g.fillStyle = lantern;
    g.beginPath();
    g.ellipse(x + 36 * s, ry + 15 * s, 4.5 * s, 6 * s, 0, 0, TAU);
    g.fill();
  }
}

function pagoda(g: Ctx, x: number, y: number, s: number, body: string, roof: string, tiers: number, accent?: string) {
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(x - 34 * s, y - 6 * s);
  g.lineTo(x + 34 * s, y - 6 * s);
  g.lineTo(x + 58 * s, y + 30 * s);
  g.lineTo(x - 58 * s, y + 30 * s);
  g.closePath();
  g.fill();
  g.fillStyle = roof;
  g.fillRect(x - 34 * s, y - 6 * s, 68 * s, 3 * s);
  let yy = y - 6 * s;
  for (let i = 0; i < tiers; i++) {
    const w = (44 - i * 7) * s;
    const h = 22 * s;
    g.fillStyle = accent && i === 0 ? accent : body;
    g.fillRect(x - w * 0.55, yy - h, w * 1.1, h);
    g.fillStyle = roof;
    g.beginPath();
    g.moveTo(x - w * 1.35, yy - h + 2 * s);
    g.quadraticCurveTo(x - w * 0.6, yy - h - 2 * s, x - w * 0.5, yy - h - 12 * s);
    g.lineTo(x + w * 0.5, yy - h - 12 * s);
    g.quadraticCurveTo(x + w * 0.6, yy - h - 2 * s, x + w * 1.35, yy - h + 2 * s);
    g.closePath();
    g.fill();
    yy -= h + 10 * s;
  }
  g.fillRect(x - 1.5 * s, yy - 26 * s, 3 * s, 30 * s);
}

function torii(g: Ctx, x: number, y: number, s: number, color: string) {
  g.fillStyle = color;
  g.fillRect(x - 30 * s, y - 70 * s, 6 * s, 84 * s);
  g.fillRect(x + 24 * s, y - 70 * s, 6 * s, 84 * s);
  g.fillRect(x - 36 * s, y - 58 * s, 72 * s, 5 * s);
  g.beginPath();
  g.moveTo(x - 46 * s, y - 70 * s);
  g.quadraticCurveTo(x, y - 76 * s, x + 46 * s, y - 70 * s);
  g.lineTo(x + 44 * s, y - 78 * s);
  g.quadraticCurveTo(x, y - 84 * s, x - 44 * s, y - 78 * s);
  g.closePath();
  g.fill();
}

function stoneLantern(g: Ctx, x: number, y: number, s: number, stone: string, glow: string) {
  g.fillStyle = stone;
  g.fillRect(x - 12 * s, y - 8 * s, 24 * s, 8 * s);
  g.fillRect(x - 4.5 * s, y - 26 * s, 9 * s, 18 * s);
  g.fillRect(x - 11 * s, y - 37 * s, 22 * s, 11 * s);
  g.beginPath();
  g.moveTo(x - 17 * s, y - 37 * s);
  g.lineTo(x, y - 50 * s);
  g.lineTo(x + 17 * s, y - 37 * s);
  g.closePath();
  g.fill();
  const gl = g.createRadialGradient(x, y - 32 * s, 0, x, y - 32 * s, 26 * s);
  gl.addColorStop(0, alpha(glow, 0.55));
  gl.addColorStop(1, alpha(glow, 0));
  g.fillStyle = gl;
  g.beginPath();
  g.arc(x, y - 32 * s, 26 * s, 0, TAU);
  g.fill();
  g.fillStyle = glow;
  g.fillRect(x - 5 * s, y - 35 * s, 10 * s, 7 * s);
}

function grassBlades(g: Ctx, x: number, y: number, n: number, h: number, color: string, r: Rng) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const bx = x + r.range(-18, 18), hh = r.range(h * 0.5, h), lean = r.range(-10, 10);
    g.beginPath();
    g.moveTo(bx - 2, y + 2);
    g.quadraticCurveTo(bx + lean * 0.3, y - hh * 0.6, bx + lean, y - hh);
    g.quadraticCurveTo(bx + lean * 0.3 + 2, y - hh * 0.5, bx + 2.5, y + 2);
    g.closePath();
    g.fill();
  }
}

function ridgeGrass(g: Ctx, top: (x: number) => number, color: string, r: Rng, hMax = 14) {
  g.fillStyle = color;
  for (let x = 0; x < TILE_W; x += r.range(5, 11)) {
    const y = top(x);
    const h = r.range(3, hMax);
    g.beginPath();
    g.moveTo(x - 2.5, y + 2);
    g.lineTo(x + r.range(-3, 3), y - h);
    g.lineTo(x + 2.5, y + 2);
    g.closePath();
    g.fill();
  }
}

// ═════════════════════════════ midground: each world's signature
export function makeMid(p: Palette, env: number, seed: number): HTMLCanvasElement {
  const { h: H, res } = layerSpec("mid", env);
  if (TEMPLE(p)) return Temple.paintMid(H, res, seed);
  // (Level 6 normally shows its painted panorama instead: see panoStrip.ts — this is its coded backdrop)
  if (VOLC(p)) return Volc.paintMid(H, res, seed);
  if (INK(p)) return Ink.paintMid(H, res, seed);
  if (BURNING(p)) return Burn.paintMid(H, res, seed);
  const [c, g] = canvas(TILE_W, H, res);
  const r = new Rng(seed + 11);
  const e = env % 5;

  if (e === 0) {
    // ── Countryside at sunset: terraced rice fields, farmhouses, blossom
    const f = periodic(seed, [[2, 70], [3, 40], [7, 14]]);
    const top = (x: number) => H - 200 - f(x);
    landPath(g, H, top);
    g.fillStyle = p.mid[0];
    g.fill();
    g.save();
    landPath(g, H, top);
    g.clip();
    // terraces: alternating gold bands with thin flooded strips reflecting the sky
    for (let k = 0; k < 11; k++) {
      const off = 26 + k * 30;
      g.beginPath();
      for (let x = -4; x <= TILE_W + 4; x += 8) {
        const y = top(x) + off + Math.sin((x / TILE_W) * TAU * 3 + k) * 6;
        x <= -4 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      for (let x = TILE_W + 4; x >= -4; x -= 8) g.lineTo(x, top(x) + off + 10 + Math.sin((x / TILE_W) * TAU * 3 + k) * 6);
      g.closePath();
      g.fillStyle = k % 3 === 2 ? alpha(p.mid[3], 0.85) : p.mid[1];
      g.fill();
    }
    g.restore();
    rimLine(g, top, mix(p.mid[3], "#ffffff", 0.3), 2.5, p.celestial.x > 0.5);
    for (let i = 0; i < 5; i++) {
      const x = r.range(0, TILE_W), s = r.range(0.9, 1.25), lit = r.chance(0.7) ? "#ffd27a" : undefined;
      wrapped((dx) => {
        const base = terrace(g, (xx) => top(xx - dx), H, x + dx, 36 * s, p.mid[0], mix(p.mid[1], "#5a4a3a", 0.5));
        farmhouse(g, x + dx, base, s, mix(p.mid[2], p.mid[0], 0.25), p.mid[2], lit);
      });
    }
    for (let i = 0; i < 5; i++) {
      const x = r.range(0, TILE_W), seedT = r.int(1, 1e6), s = r.range(0.9, 1.2);
      wrapped((dx) => blossomTree(g, x + dx, top(x) + 6, s, p.mid[2], ["#f6b8c6", "#f2a3b6", "#fbd3dc"], new Rng(seedT)));
    }
  } else if (e === 1) {
    // ── Bamboo at night: two depths of stalks, moonlit edges, moonbeams, mist
    g.fillStyle = p.mid[2];
    g.fillRect(0, H - 140, TILE_W, 140);
    const stalk = (x: number, w: number, tone: string, lit: string, off: number, dx: number) => {
      g.fillStyle = tone;
      g.fillRect(x + dx - w / 2, 0, w, H);
      g.fillStyle = lit;
      g.fillRect(x + dx + w / 2 - Math.max(1.5, w * 0.22), 0, Math.max(1.5, w * 0.22), H);
      g.fillStyle = p.mid[2];
      for (let y = off; y < H; y += 74) g.fillRect(x + dx - w / 2 - 1, y, w + 2, 3);
    };
    for (let i = 0; i < 60; i++) {
      const x = r.range(0, TILE_W), w = r.range(5, 9), off = r.range(0, 70);
      wrapped((dx) => stalk(x, w, mix(p.mid[0], p.fog, 0.35), mix(p.mid[1], p.fog, 0.3), off, dx));
    }
    // mist between the rows
    const mg = g.createLinearGradient(0, H * 0.35, 0, H);
    mg.addColorStop(0, alpha(p.fog, 0));
    mg.addColorStop(1, alpha(p.fog, 0.45));
    g.fillStyle = mg;
    g.fillRect(0, H * 0.35, TILE_W, H * 0.65);
    for (let i = 0; i < 46; i++) {
      const x = r.range(0, TILE_W), w = r.range(9, 16), off = r.range(0, 70);
      wrapped((dx) => stalk(x, w, p.mid[0], p.mid[1], off, dx));
    }
    // leaf sprays
    for (let i = 0; i < 90; i++) {
      const x = r.range(0, TILE_W), y = r.range(20, H - 180), rot = r.range(-1.1, -0.6);
      wrapped((dx) => {
        g.fillStyle = p.mid[0];
        for (let k = 0; k < 5; k++) {
          g.save();
          g.translate(x + dx, y);
          g.rotate(rot + k * 0.38);
          g.beginPath();
          g.ellipse(18, 0, 18, 3, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      });
    }
    // moonbeams
    for (let i = 0; i < 4; i++) {
      const x = r.range(0, TILE_W);
      wrapped((dx) => {
        const gr = g.createLinearGradient(x + dx, 0, x + dx + 200, H);
        gr.addColorStop(0, alpha(p.mid[3], 0.16));
        gr.addColorStop(1, alpha(p.mid[3], 0));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x + dx, 0);
        g.lineTo(x + dx + 60, 0);
        g.lineTo(x + dx + 280, H);
        g.lineTo(x + dx + 160, H);
        g.closePath();
        g.fill();
      });
    }
  } else if (e === 2) {
    // ── Mountain pass at dawn: cliffs with pines, a waterfall, a rope bridge, a zig-zag path
    const f = periodic(seed, [[3, 60], [5, 30], [11, 10]]);
    const top = (x: number) => H - 160 - f(x);
    landPath(g, H, top);
    g.fillStyle = p.mid[0];
    g.fill();
    const cliff = (x: number, w: number, h: number, seedC: number) => {
      const rr = new Rng(seedC);
      // jagged crown and stepped flanks
      const pts: [number, number][] = [[x - w * 0.55, H]];
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = x - w * 0.46 + w * 0.9 * t;
        const crown = Math.sin(t * Math.PI) * 26;
        pts.push([px + rr.range(-6, 6), H - h - crown + rr.range(-12, 10) + (i === 0 || i === n ? 40 : 0)]);
      }
      pts.push([x + w * 0.58, H]);
      g.fillStyle = p.mid[0];
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.closePath();
      g.fill();
      // shaded face away from the light
      g.fillStyle = p.mid[2];
      g.beginPath();
      g.moveTo(pts[5][0], pts[5][1]);
      for (let i = 6; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.lineTo(x + w * 0.05, H);
      g.lineTo(x + w * 0.12, pts[5][1] + 60);
      g.closePath();
      g.fill();
      // vertical joints and a lit crown
      g.strokeStyle = alpha(p.mid[2], 0.8);
      g.lineWidth = 1.6;
      for (let k = 0; k < 4; k++) {
        const jx = x - w * 0.3 + k * w * 0.16 + rr.range(-6, 6);
        g.beginPath();
        g.moveTo(jx, H - h + rr.range(10, 40));
        g.lineTo(jx + rr.range(-10, 10), H - h + rr.range(90, 200));
        g.stroke();
      }
      g.strokeStyle = alpha(p.rim, 0.7);
      g.lineWidth = 2.5;
      g.beginPath();
      for (let i = 1; i <= 4; i++) (i === 1 ? g.moveTo(pts[i][0], pts[i][1] + 1) : g.lineTo(pts[i][0], pts[i][1] + 1));
      g.stroke();
    };
    const pillars: { x: number; w: number; h: number }[] = [];
    for (let i = 0; i < 5; i++) pillars.push({ x: r.range(0, TILE_W), w: r.range(130, 210), h: r.range(240, 400) });
    const cseeds = pillars.map(() => r.int(1, 1e6));
    pillars.forEach((q, i) => wrapped((dx) => cliff(q.x + dx, q.w, q.h, cseeds[i])));
    // rope bridge between the two nearest cliffs
    const sorted = [...pillars].sort((a, b) => a.x - b.x);
    for (let i = 0; i + 1 < sorted.length; i++) {
      const a = sorted[i], b = sorted[i + 1];
      if (b.x - a.x > 200 && b.x - a.x < 600) {
        const ax = a.x + a.w * 0.3, ay = H - a.h + 6, bx = b.x - b.w * 0.42, by = H - b.h + 24;
        g.strokeStyle = p.mid[2];
        g.lineWidth = 2;
        for (const off of [0, -12]) {
          g.beginPath();
          g.moveTo(ax, ay + off);
          g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 26 + off, bx, by + off);
          g.stroke();
        }
        g.lineWidth = 1;
        for (let k = 1; k < 16; k++) {
          const t = k / 16;
          const px = ax + (bx - ax) * t;
          const py = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * ((ay + by) / 2 + 26) + t * t * by;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px, py - 12);
          g.stroke();
        }
        break;
      }
    }
    // waterfall from a high cliff, with a pool and spray
    const wx = sorted[sorted.length - 1].x - 30;
    const wTop = H - sorted[sorted.length - 1].h - 4;
    g.fillStyle = p.mid[3];
    g.fillRect(wx - 14, wTop, 28, H - wTop);
    g.fillStyle = mix(p.mid[3], p.mid[1], 0.3);
    for (let i = 0; i < 5; i++) g.fillRect(wx - 11 + i * 5.5, wTop + 10 + (i % 3) * 30, 1.5, H - wTop - 40);
    g.fillStyle = alpha(p.mid[3], 0.7);
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.ellipse(wx + r.range(-50, 50), H - r.range(8, 50), r.range(26, 56), r.range(9, 18), 0, 0, TAU);
      g.fill();
    }
    for (let i = 0; i < 18; i++) {
      const x = r.range(0, TILE_W), s = r.range(0.8, 1.3);
      wrapped((dx) => pine(g, x + dx, top(x), s, p.mid[2], p.mid[1]));
    }
    // a winding path on the slope
    g.strokeStyle = alpha(p.mid[3], 0.45);
    g.lineWidth = 3;
    g.beginPath();
    const px0 = r.range(200, 800);
    g.moveTo(px0, H);
    for (let k = 1; k < 6; k++) g.lineTo(px0 + (k % 2 ? 120 : 20) + k * 30, H - k * 26);
    g.stroke();
  } else if (e === 3) {
    // ── The old village: a street of town houses, stone walls, hanging lanterns, blossom
    // (or, for the clan's village on the night it fell: houses alight under rolling smoke)
    const burning = p.key === "village-fire";
    const f = periodic(seed, [[2, 30], [5, 14]]);
    const top = (x: number) => H - 130 - f(x);
    if (burning) {
      // a wall of fire rising behind the street: the village silhouetted against it
      fireWall(g, top, H, seed);
    }
    landPath(g, H, top);
    g.fillStyle = p.mid[0];
    g.fill();
    // a pagoda above the roofs
    const px = r.range(300, TILE_W - 300);
    const pb = terrace(g, top, H, px, 52, p.mid[0], "#8a877c");
    pagoda(g, px, pb, 1.35, mix(p.mid[1], p.mid[2], 0.55), p.mid[2], 5);
    for (let i = 0; i < 15; i++) {
      const x = (i / 15) * TILE_W + r.range(-24, 24);
      const s = r.range(0.95, 1.3), two = r.chance(0.45), lantern = r.chance(0.5) ? "#d9443a" : undefined;
      const alight = burning && r.chance(0.6), fs = r.int(1, 1e6);
      wrapped((dx) => {
        const base = terrace(g, (xx) => top(xx - dx), H, x + dx, 34 * s, p.mid[0], burning ? "#2a1418" : "#8a877c");
        if (burning) {
          // fire-lit plaster, charred timbers, black roofs; some houses burning from the roof
          townhouse(g, x + dx, base, s, "#2a0a0c", "#14060a", "#0e0406", two, undefined);
          windowsGlow(g, x + dx, base, s, two);
          if (alight) roofFire(g, x + dx, base - (two ? 50 : 30) * s - 4 * s, s, new Rng(fs));
        } else townhouse(g, x + dx, base, s, p.mid[1], p.mid[3], p.mid[2], two, lantern);
      });
    }
    // stone wall along the street
    g.fillStyle = mix(p.mid[0], "#7a776c", 0.65);
    landPath(g, H, (x) => top(x) + 20);
    g.fill();
    g.strokeStyle = mix(p.mid[0], "#3a3a34", 0.6);
    g.lineWidth = 1.2;
    for (let x = 0; x < TILE_W; x += 18) {
      for (let k = 0; k < 3; k++) {
        const y = top(x) + 24 + k * 10;
        g.strokeRect(x + (k % 2) * 9, y, 18, 10);
      }
    }
    // strings of lanterns between houses
    for (let i = 0; i < (burning ? 0 : 6); i++) {
      const x = r.range(0, TILE_W);
      wrapped((dx) => {
        const y = top(x) - 40;
        g.strokeStyle = p.mid[3];
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x + dx - 70, y);
        g.quadraticCurveTo(x + dx, y + 18, x + dx + 70, y);
        g.stroke();
        g.fillStyle = "#d9443a";
        for (let k = -2; k <= 2; k++) {
          const lx = x + dx + k * 26, ly = y + 12 - Math.abs(k) * 4;
          g.beginPath();
          g.ellipse(lx, ly + 6, 4, 5.5, 0, 0, TAU);
          g.fill();
        }
      });
    }
    for (let i = 0; i < 4; i++) {
      const x = r.range(0, TILE_W), seedT = r.int(1, 1e6);
      if (burning) wrapped((dx) => charredTree(g, x + dx, top(x) + 22, 1.05, new Rng(seedT)));
      else wrapped((dx) => blossomTree(g, x + dx, top(x) + 22, 1.05, p.mid[3], ["#f6c1cf", "#eea7b9", "#fde0e6"], new Rng(seedT)));
    }
  } else {
    // ── Autumn valley: maples in crimson, orange and gold, a temple and torii
    const f = periodic(seed, [[1, 110], [3, 46], [7, 16]]);
    const top = (x: number) => H - 160 - f(x);
    landPath(g, H, top);
    g.fillStyle = mix(p.mid[2], p.mid[0], 0.35);
    g.fill();
    let bestX = 0, bestY = -1e9;
    for (let x = 0; x < TILE_W; x += 16) if (f(x) > bestY) (bestY = f(x)), (bestX = x);
    const land = mix(p.mid[2], p.mid[0], 0.35);
    const pb = terrace(g, top, H, bestX, 58, land, "#7c6a60");
    pagoda(g, bestX, pb, 1.5, mix(p.mid[2], "#000000", 0.2), p.mid[2], 3, p.accent);
    const tx = bestX - 260;
    const tb = terrace(g, top, H, tx, 30, land, "#7c6a60");
    torii(g, tx, tb + 3, 1.1, p.accent);
    for (let i = 0; i < 16; i++) {
      const x = r.range(0, TILE_W), seedT = r.int(1, 1e6), s = r.range(0.8, 1.25);
      const palette = r.chance(0.5) ? [p.mid[0], p.mid[1], mix(p.mid[0], "#000000", 0.35)] : [p.mid[1], p.mid[3], mix(p.mid[1], "#000000", 0.35)];
      wrapped((dx) => maple(g, x + dx, top(x) + 6, s, p.mid[2], palette, new Rng(seedT)));
    }
  }
  clearEdge(g, H);
  return c;
}

// ═════════════════════════════ nearground: the land just behind the path
export function makeNear(p: Palette, env: number, seed: number): HTMLCanvasElement {
  const { h: H, res } = layerSpec("near", env);
  if (TEMPLE(p)) return Temple.paintNear(H, res, seed);
  if (VOLC(p)) return Volc.paintNear(H, res, seed);
  if (INK(p)) return Ink.paintNear(H, res, seed);
  if (BURNING(p)) return Burn.paintNear(H, res, seed);
  const [c, g] = canvas(TILE_W, H, res);
  const r = new Rng(seed + 23);
  const e = env % 5;
  const f = periodic(seed + 5, [[3, 26], [6, 12], [13, 5]]);
  const f2 = periodic(seed + 9, [[2, 30], [5, 14]]);
  const back = (x: number) => H - 112 - f2(x);
  const top = (x: number) => H - 72 - f(x);

  if (e === 1) {
    // thick foreground bamboo with moonlit edges, rising out of frame
    for (let i = 0; i < 16; i++) {
      const x = r.range(0, TILE_W), w = r.range(16, 26), off = r.range(0, 80);
      wrapped((dx) => {
        g.fillStyle = p.near[1];
        g.fillRect(x + dx - w / 2, 0, w, H);
        g.fillStyle = mix(p.near[1], p.mid[1], 0.45);
        g.fillRect(x + dx + w / 2 - 3, 0, 3, H);
        g.fillStyle = p.near[0];
        for (let y = off; y < H; y += 92) g.fillRect(x + dx - w / 2 - 2, y, w + 4, 4);
      });
    }
  }
  // a hazier band, then the near land itself
  landPath(g, H, back);
  g.fillStyle = mix(p.near[0], p.fog, 0.32);
  g.fill();
  landPath(g, H, top);
  g.fillStyle = p.near[0];
  g.fill();
  ridgeGrass(g, top, p.near[0], r);

  const items = 18;
  for (let i = 0; i < items; i++) {
    const x = r.range(0, TILE_W);
    const kind = r.next();
    const seedI = r.int(1, 1e6);
    wrapped((dx) => {
      const bx = x + dx, by = top(x) + 2;
      const rr = new Rng(seedI);
      if (e === 0) {
        if (kind < 0.35) grassBlades(g, bx, by, 14, 34, p.near[1], rr);
        else if (kind < 0.55) {
          // wooden fence
          g.fillStyle = p.near[1];
          for (let k = 0; k < 4; k++) g.fillRect(bx + k * 16, by - 22, 3, 24);
          g.fillRect(bx - 2, by - 16, 54, 2.5);
        } else if (kind < 0.65) {
          // small roadside shrine
          g.fillStyle = p.near[1];
          g.fillRect(bx - 7, by - 16, 14, 16);
          g.beginPath();
          g.moveTo(bx - 11, by - 16);
          g.lineTo(bx, by - 26);
          g.lineTo(bx + 11, by - 16);
          g.fill();
        } else shrub(g, bx, by, p.near[1], rr);
      } else if (e === 1) {
        if (kind < 0.25) stoneLantern(g, bx, by, 1, p.near[1], "#ffcf7a");
        else if (kind < 0.7) fern(g, bx, by, p.near[1], rr);
        else shrub(g, bx, by, p.near[1], rr);
      } else if (e === 2) {
        if (kind < 0.4) pine(g, bx, by, rr.range(1.3, 2), p.near[1]);
        else if (kind < 0.7) rock(g, bx, by, rr.range(16, 30), p.near[1], mix(p.near[1], p.rim, 0.25), rr);
        else grassBlades(g, bx, by, 10, 22, p.near[1], rr);
      } else if (e === 3) {
        if (kind < 0.25) stoneLantern(g, bx, by, 0.9, p.near[1], "#ffd98a");
        else if (kind < 0.5) {
          // bamboo fence
          g.fillStyle = p.near[1];
          for (let k = 0; k < 7; k++) g.fillRect(bx + k * 7, by - 26, 3.5, 28);
          g.fillRect(bx - 3, by - 20, 52, 2);
          g.fillRect(bx - 3, by - 10, 52, 2);
        } else shrub(g, bx, by, p.near[1], rr);
      } else {
        if (kind < 0.45) maple(g, bx, by, rr.range(0.5, 0.75), p.near[1], [mix(p.mid[0], p.near[1], 0.45), mix(p.mid[1], p.near[1], 0.45), p.near[1]], rr);
        else if (kind < 0.6) stoneLantern(g, bx, by, 0.85, p.near[1], "#ffcf7a");
        else shrub(g, bx, by, p.near[1], rr);
      }
    });
  }
  // fallen leaves / petals lying on the ridge
  if (e === 4 || e === 0 || e === 3) {
    const leaf = e === 4 ? [p.mid[0], p.mid[1], p.mid[3]] : ["#f2b0c0", "#f8cbd6"];
    for (let i = 0; i < 160; i++) {
      const x = r.range(0, TILE_W);
      g.fillStyle = alpha(leaf[i % leaf.length], 0.85);
      g.beginPath();
      g.ellipse(x, top(x) + r.range(3, 30), r.range(2, 3.5), r.range(1, 1.8), r.range(0, 3), 0, TAU);
      g.fill();
    }
  }
  // soft stones in the bank
  g.fillStyle = mix(p.near[0], p.fog, 0.16);
  for (let i = 0; i < 40; i++) {
    const x = r.range(0, TILE_W);
    g.beginPath();
    g.ellipse(x, top(x) + r.range(16, 60), r.range(8, 20), r.range(2, 4), 0, 0, TAU);
    g.fill();
  }
  clearEdge(g, H);
  return c;
}

function shrub(g: Ctx, x: number, y: number, color: string, r: Rng) {
  g.fillStyle = color;
  const size = r.range(10, 17);
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(x + r.range(-1, 1) * size * 1.4, y - r.range(0, 1) * size * 0.5, size * r.range(0.6, 1), Math.PI, 0);
    g.fill();
  }
  g.fillRect(x - size * 2.2, y - 1, size * 4.4, 8);
}

function fern(g: Ctx, x: number, y: number, color: string, r: Rng) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 1.6;
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k - 2) * 0.42;
    const len = r.range(26, 40);
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.6, y + Math.sin(a) * len * 0.4 - 4, ex, ey);
    g.stroke();
    for (let t = 0.25; t < 1; t += 0.15) {
      const px = x + (ex - x) * t, py = y + (ey - y) * t;
      g.beginPath();
      g.ellipse(px, py, 5 * (1 - t) + 1.5, 1.6, a + 1.2, 0, TAU);
      g.fill();
    }
  }
}

function rock(g: Ctx, x: number, y: number, s: number, color: string, hi: string, r: Rng) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - s, y + 2);
  g.lineTo(x - s * 0.8, y - s * 0.55);
  g.lineTo(x - s * 0.1, y - s * r.range(0.8, 1.1));
  g.lineTo(x + s * 0.7, y - s * 0.6);
  g.lineTo(x + s, y + 2);
  g.closePath();
  g.fill();
  g.strokeStyle = hi;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - s * 0.8, y - s * 0.55);
  g.lineTo(x - s * 0.1, y - s * 0.9);
  g.stroke();
}

// ═════════════════════════════ foreground band (in front of the action, at the very bottom)
export function makeForeground(p: Palette, env: number, seed: number): HTMLCanvasElement {
  const { h: H, res } = layerSpec("fg", env);
  if (TEMPLE(p)) return Temple.paintForeground(H, res, seed);
  if (VOLC(p)) return Volc.paintForeground(H, res, seed);
  if (INK(p)) return Ink.paintForeground(H, res, seed);
  if (BURNING(p)) return Burn.paintForeground(H, res, seed);
  const [c, g] = canvas(TILE_W, H, res);
  const r = new Rng(seed + 41);
  const e = env % 5;
  const ink = mix(p.near[1], "#000000", 0.55);
  const inkHi = mix(p.near[1], "#000000", 0.25);
  for (let i = 0; i < 22; i++) {
    const x = r.range(0, TILE_W);
    const kind = r.next();
    const seedI = r.int(1, 1e6);
    wrapped((dx) => {
      const rr = new Rng(seedI);
      const bx = x + dx;
      if (e === 1 && kind < 0.4) {
        fern(g, bx, H, ink, rr);
        fern(g, bx + 26, H, inkHi, rr);
      } else if (e === 2 && kind < 0.35) {
        rock(g, bx, H, rr.range(26, 46), ink, inkHi, rr);
      } else if (e === 3 && kind < 0.3) {
        // flowering weeds
        grassBlades(g, bx, H, 9, 70, ink, rr);
        g.fillStyle = alpha("#f2b0c0", 0.9);
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          g.arc(bx + rr.range(-16, 16), H - rr.range(40, 70), 2.6, 0, TAU);
          g.fill();
        }
      } else if (e === 4 && kind < 0.35) {
        // a low maple branch with leaves
        g.strokeStyle = ink;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(bx - 40, H);
        g.quadraticCurveTo(bx, H - 70, bx + 60, H - 90);
        g.stroke();
        for (let k = 0; k < 9; k++) {
          const t = k / 9;
          g.fillStyle = k % 2 ? mix(p.mid[0], ink, 0.45) : mix(p.mid[1], ink, 0.5);
          leafStar(g, bx - 40 + 100 * t + rr.range(-6, 6), H - 70 * t - 20 + rr.range(-8, 8), rr.range(5, 8), rr.range(0, 6));
        }
      } else {
        grassBlades(g, bx, H, rr.int(8, 16), H - 60, ink, rr);
        grassBlades(g, bx + 30, H, rr.int(4, 8), H - 110, inkHi, rr);
      }
    });
  }
  return c;
}

/** five-pointed maple leaf */
export function leafStar(g: Ctx, x: number, y: number, s: number, rot: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 ? s * 0.45 : s;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath();
  g.fill();
}

// ═════════════════════════════ utility gradients
/** Vertical fade to ink, for the lowest part of the screen. */
export function makeFade(): HTMLCanvasElement {
  const [c, g] = canvas(6, 250);
  const gr = g.createLinearGradient(0, 0, 0, 250);
  gr.addColorStop(0, "#07080c00");
  gr.addColorStop(0.7, "#07080c40");
  gr.addColorStop(1, "#07080cb0");
  g.fillStyle = gr;
  g.fillRect(0, 0, 6, 250);
  return c;
}

/** The chasm below the path: misty at the lip, falling away into darkness. */
export const ABYSS_H = 320;
export const ABYSS_RES = 0.6;
/**
 * The lower third, below the path: a stream that mirrors the sky in broken bands
 * and glints, ink reeds along its banks, then a screen-printed bank in the world's
 * shadow colour that sinks into ink. Tileable over TILE_W.
 */
export function makeAbyss(p: Palette): HTMLCanvasElement {
  if (BURNING(p)) return Burn.paintAbyss(ABYSS_H, ABYSS_RES, 991);
  if (VOLC(p)) return Volc.paintAbyss(ABYSS_H, ABYSS_RES);
  if (TEMPLE(p)) return Temple.paintAbyss(ABYSS_H, ABYSS_RES);
  const cs = colorScript(p.key);
  const H = ABYSS_H;
  const [c, g] = canvas(TILE_W, H, ABYSS_RES);
  const r = new Rng(p.key.length * 977 + 13);
  const ink = "#0a0812";
  // the lip under the path: a band of the world's shadow colour
  g.fillStyle = mix(cs.shadow, p.near[1], 0.45);
  g.fillRect(0, 0, TILE_W, 26);
  // the stream: the sky upside down, in hard bands
  const wy = 26, wh = 74;
  const bands = [p.sky[3], p.sky[2], mix(p.sky[2], p.sky[1], 0.5), p.sky[1], mix(p.sky[1], cs.shadow, 0.5)];
  bands.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(0, wy + (i * wh) / bands.length, TILE_W, wh / bands.length + 1);
  });
  // ripples in the shadow colour and glints of the light
  for (let i = 0; i < 260; i++) {
    const x = r.range(0, TILE_W), y = wy + r.range(4, wh - 4), w = r.range(14, 90);
    const glint = r.next() < 0.35;
    g.fillStyle = glint ? alpha(p.celestial.color, 0.9) : alpha(cs.shadow, 0.55);
    wrapped((dx) => g.fillRect(x + dx, y, w * (glint ? 0.5 : 1), glint ? 2 : 3));
  }
  // reeds and grass silhouettes along the near bank, in ink
  for (let i = 0; i < 70; i++) {
    const x = r.range(0, TILE_W);
    const rr = new Rng(r.int(1, 1e6));
    wrapped((dx) => grassBlades(g, x + dx, wy + wh + 4, rr.int(3, 7), rr.range(26, 64), ink, rr));
  }
  // the bank: flat shadow colour with screen-print diagonal stripes, then ink
  const by = wy + wh;
  g.fillStyle = mix(cs.shadow, "#000000", 0.25);
  g.fillRect(0, by, TILE_W, H - by);
  g.save();
  g.beginPath();
  g.rect(0, by, TILE_W, H - by);
  g.clip();
  g.strokeStyle = alpha(cs.dot, 0.16);
  g.lineWidth = 5;
  for (let x = -H; x < TILE_W + H; x += 18) {
    g.beginPath();
    g.moveTo(x, by);
    g.lineTo(x + (H - by), H);
    g.stroke();
  }
  g.restore();
  // halftone deepening into ink
  for (let y = by + 10; y < H; y += 9) {
    const k = (y - by) / (H - by);
    g.fillStyle = ink;
    for (let x = ((y / 9) % 2) * 4.5; x < TILE_W; x += 9) {
      g.beginPath();
      g.arc(x, y, 0.6 + 4.2 * k, 0, TAU);
      g.fill();
    }
  }
  return c;
}

/** Soft white disc used for glows (fireflies, lantern light). */
export function makeGlow(): HTMLCanvasElement {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "#ffffffff");
  gr.addColorStop(0.25, "#ffffffaa");
  gr.addColorStop(1, "#ffffff00");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/** Particle sprites: petal, maple leaf, snow flake. */
export function makeParticleSprites(): Record<string, HTMLCanvasElement> {
  const petal = canvas(16, 16)[0];
  {
    const g = petal.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#fff";
    g.beginPath();
    g.ellipse(8, 8, 7, 3.6, 0, 0, TAU);
    g.fill();
  }
  const mapleC = canvas(20, 20)[0];
  {
    const g = mapleC.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#fff";
    leafStar(g, 10, 10, 9, -Math.PI / 2);
  }
  const flake = canvas(8, 8)[0];
  {
    const g = flake.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(4, 4, 3, 0, TAU);
    g.fill();
  }
  return { petal, maple: mapleC, snow: flake };
}
