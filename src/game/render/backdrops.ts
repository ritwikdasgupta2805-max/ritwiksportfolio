/**
 * Procedural, tileable parallax art for each stage (pure canvas, no assets).
 * Every layer is periodic over TILE_W so it scrolls forever without seams.
 */
import { Rng } from "../sim/rng";
import type { Palette } from "./palettes";

export const TILE_W = 2048;
export const LAYER_H = { far: 620, mid: 540, near: 380, fg: 140 };
/** Bamboo rises out of frame, so its layers are much taller. */
export const midHeight = (stage: number) => (stage % 5 === 1 ? 1150 : LAYER_H.mid);
export const nearHeight = (stage: number) => (stage % 5 === 1 ? 1050 : LAYER_H.near);

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

/** Periodic noise: a few sines with integer frequencies over the tile width. */
function periodic(seed: number, terms: [number, number][]) {
  const r = new Rng(seed);
  const parts = terms.map(([f, a]) => ({ f, a, p: r.next() * TAU }));
  return (x: number) => parts.reduce((s, q) => s + q.a * Math.sin((q.f * TAU * x) / TILE_W + q.p), 0);
}

/** Draw `fn` at x and wrapped copies so features crossing the edge tile cleanly. */
function wrapped(fn: (dx: number) => void) {
  fn(0);
  fn(-TILE_W);
  fn(TILE_W);
}

// ───────────────────────────── sky
export function makeSky(p: Palette): HTMLCanvasElement {
  const [c, g] = canvas(8, 500); // non power-of-two: no wrap bleeding at the edges
  // flat colour bands with short soft transitions (graphic, not airbrushed)
  const bands = [
    [0, p.sky[0]],
    [0.46, p.sky[1]],
    [0.78, p.sky[2]],
  ] as const;
  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i][0] * 500;
    const y1 = i + 1 < bands.length ? bands[i + 1][0] * 500 : 500;
    g.fillStyle = bands[i][1];
    g.fillRect(0, y0, 8, y1 - y0 + 1);
    if (i > 0) {
      const gr = g.createLinearGradient(0, y0 - 18, 0, y0 + 2);
      gr.addColorStop(0, bands[i - 1][1]);
      gr.addColorStop(1, bands[i][1]);
      g.fillStyle = gr;
      g.fillRect(0, y0 - 18, 8, 20);
    }
  }
  return c;
}

export function makeSun(p: Palette): HTMLCanvasElement {
  const S = 512;
  const [c, g] = canvas(S, S);
  const cx = S / 2;
  for (const [r, a] of [[250, 0.08], [200, 0.1], [150, 0.14]] as const) {
    g.globalAlpha = a;
    g.fillStyle = p.sun;
    g.beginPath();
    g.arc(cx, cx, r, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = p.sun;
  g.beginPath();
  g.arc(cx, cx, 96, 0, TAU);
  g.fill();
  return c;
}

export function makeClouds(p: Palette, seed: number): HTMLCanvasElement {
  const H = 260;
  const [c, g] = canvas(TILE_W, H);
  const r = new Rng(seed);
  g.fillStyle = p.sky[0];
  for (let i = 0; i < 7; i++) {
    const x = r.range(0, TILE_W);
    const y = r.range(30, H - 40);
    const w = r.range(260, 560);
    const h = r.range(10, 22);
    wrapped((dx) => {
      g.globalAlpha = 0.75;
      g.beginPath();
      g.ellipse(x + dx, y, w / 2, h, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(x + dx - w * 0.12, y - h * 0.8, w * 0.22, h * 0.9, 0, 0, TAU);
      g.fill();
    });
  }
  g.globalAlpha = 1;
  return c;
}

// ───────────────────────────── far mountains (angular, faceted)
export function makeFar(p: Palette, stage: number, seed: number): HTMLCanvasElement {
  const H = LAYER_H.far;
  const [c, g] = canvas(TILE_W, H);
  const r = new Rng(seed);
  const peaks: { x: number; h: number }[] = [];
  const n = stage === 2 || stage === 4 ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const x = ((i + r.range(-0.25, 0.25)) / n) * TILE_W;
    const tall = stage === 0 ? r.range(0.32, 0.6) : stage === 1 ? r.range(0.3, 0.5) : r.range(0.45, 0.92);
    peaks.push({ x, h: tall * H });
  }
  peaks.sort((a, b) => a.x - b.x);
  // ridge: peak → valley → peak, valleys at ~35% of the neighbour heights
  const ridge: { x: number; y: number }[] = [];
  const ext = [...peaks.map((q) => ({ x: q.x - TILE_W, h: q.h })), ...peaks, ...peaks.map((q) => ({ x: q.x + TILE_W, h: q.h }))];
  for (let i = 0; i < ext.length - 1; i++) {
    const a = ext[i], b = ext[i + 1];
    ridge.push({ x: a.x, y: H - a.h });
    const vx = a.x + (b.x - a.x) * r.range(0.4, 0.6);
    ridge.push({ x: vx, y: H - Math.min(a.h, b.h) * r.range(0.3, 0.5) });
  }
  ridge.push({ x: ext[ext.length - 1].x, y: H - ext[ext.length - 1].h });

  g.fillStyle = p.far[0];
  g.beginPath();
  g.moveTo(ridge[0].x, H);
  for (const q of ridge) g.lineTo(q.x, q.y);
  g.lineTo(ridge[ridge.length - 1].x, H);
  g.closePath();
  g.fill();

  // shaded facets: right flank of every peak
  g.fillStyle = p.far[1];
  for (let i = 0; i + 1 < ridge.length; i += 2) {
    const pk = ridge[i], va = ridge[i + 1];
    const foot = { x: pk.x + (va.x - pk.x) * 0.15, y: H };
    g.beginPath();
    g.moveTo(pk.x, pk.y);
    g.lineTo(va.x, va.y);
    g.lineTo(va.x, H);
    g.lineTo(foot.x, foot.y);
    g.closePath();
    g.fill();
  }
  if (p.snow) {
    g.fillStyle = p.snow;
    for (let i = 0; i + 1 < ridge.length; i += 2) {
      const pk = ridge[i];
      if (pk.y > H * 0.42) continue;
      const left = ridge[i - 1] ?? { x: pk.x - 120, y: pk.y + 200 };
      const right = ridge[i + 1];
      const k = 0.22;
      const lx = pk.x + (left.x - pk.x) * k, ly = pk.y + (left.y - pk.y) * k;
      const rx = pk.x + (right.x - pk.x) * k, ry = pk.y + (right.y - pk.y) * k;
      g.beginPath();
      g.moveTo(pk.x, pk.y);
      g.lineTo(rx, ry);
      g.lineTo(pk.x + (rx - pk.x) * 0.45, (ry + ly) / 2 + 8);
      g.lineTo(pk.x - 6, ry + 4);
      g.lineTo(pk.x + (lx - pk.x) * 0.5, (ly + ry) / 2 + 14);
      g.lineTo(lx, ly);
      g.closePath();
      g.fill();
    }
  }
  g.clearRect(0, H - 2, TILE_W, 2); // no wrap bleed onto the layer's top edge
  return c;
}

// ───────────────────────────── shared motifs
function cherryTree(g: Ctx, x: number, y: number, s: number, trunk: string, bloom: string, r: Rng) {
  g.strokeStyle = trunk;
  g.lineCap = "round";
  g.lineWidth = 7 * s;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x - 6 * s, y - 40 * s, x + 4 * s, y - 70 * s);
  g.stroke();
  g.lineWidth = 3.5 * s;
  for (const [dx, dy] of [[-34, -78], [30, -86], [6, -104]]) {
    g.beginPath();
    g.moveTo(x + 2 * s, y - 60 * s);
    g.lineTo(x + dx * s, y + dy * s);
    g.stroke();
  }
  g.fillStyle = bloom;
  for (let i = 0; i < 14; i++) {
    g.beginPath();
    g.arc(x + r.range(-48, 48) * s, y + r.range(-120, -70) * s, r.range(13, 24) * s, 0, TAU);
    g.fill();
  }
}

function pine(g: Ctx, x: number, y: number, s: number, color: string) {
  g.fillStyle = color;
  g.fillRect(x - 2 * s, y - 30 * s, 4 * s, 30 * s);
  for (let i = 0; i < 4; i++) {
    const yy = y - 18 * s - i * 16 * s;
    const w = (38 - i * 7) * s;
    g.beginPath();
    g.moveTo(x - w, yy);
    g.lineTo(x + w, yy - 4 * s);
    g.lineTo(x + w * 0.2, yy - 18 * s);
    g.lineTo(x - w * 0.3, yy - 16 * s);
    g.closePath();
    g.fill();
  }
}

function house(g: Ctx, x: number, y: number, s: number, wall: string, roof: string, glow?: string) {
  g.fillStyle = wall;
  g.fillRect(x - 26 * s, y - 26 * s, 52 * s, 26 * s);
  if (glow) {
    g.fillStyle = glow;
    g.fillRect(x - 14 * s, y - 18 * s, 8 * s, 8 * s);
    g.fillRect(x + 6 * s, y - 18 * s, 8 * s, 8 * s);
  }
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(x - 40 * s, y - 22 * s);
  g.quadraticCurveTo(x - 20 * s, y - 28 * s, x - 10 * s, y - 48 * s);
  g.lineTo(x + 10 * s, y - 48 * s);
  g.quadraticCurveTo(x + 20 * s, y - 28 * s, x + 40 * s, y - 22 * s);
  g.closePath();
  g.fill();
}

function pagoda(g: Ctx, x: number, y: number, s: number, body: string, roof: string, tiers = 4) {
  let yy = y;
  for (let i = 0; i < tiers; i++) {
    const w = (44 - i * 7) * s;
    const h = 22 * s;
    g.fillStyle = body;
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
  g.fillStyle = roof;
  g.fillRect(x - 1.5 * s, yy - 26 * s, 3 * s, 30 * s);
}

function torii(g: Ctx, x: number, y: number, s: number, color: string) {
  g.fillStyle = color;
  g.fillRect(x - 30 * s, y - 70 * s, 6 * s, 70 * s);
  g.fillRect(x + 24 * s, y - 70 * s, 6 * s, 70 * s);
  g.fillRect(x - 36 * s, y - 58 * s, 72 * s, 5 * s);
  g.beginPath();
  g.moveTo(x - 46 * s, y - 70 * s);
  g.quadraticCurveTo(x, y - 76 * s, x + 46 * s, y - 70 * s);
  g.lineTo(x + 44 * s, y - 78 * s);
  g.quadraticCurveTo(x, y - 84 * s, x - 44 * s, y - 78 * s);
  g.closePath();
  g.fill();
}

function hillPath(g: Ctx, H: number, base: number, f: (x: number) => number) {
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= TILE_W; x += 8) g.lineTo(x, H - base - f(x));
  g.lineTo(TILE_W, H);
  g.closePath();
}

// ───────────────────────────── mid layer (each world's signature)
export function makeMid(p: Palette, stage: number, seed: number): HTMLCanvasElement {
  const H = midHeight(stage);
  const [c, g] = canvas(TILE_W, H);
  const r = new Rng(seed + 11);
  const local = stage % 5;
  if (local === 0) {
    // rolling hills, terraced rice fields, farmhouses, cherry trees
    const f = periodic(seed, [[2, 70], [3, 40], [7, 14]]);
    hillPath(g, H, 190, f);
    g.fillStyle = p.mid[0];
    g.fill();
    g.save();
    hillPath(g, H, 190, f);
    g.clip();
    g.fillStyle = p.mid[1];
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      const off = 30 + k * 34;
      for (let x = 0; x <= TILE_W; x += 8) {
        const y = H - 190 - f(x) + off + Math.sin((x / TILE_W) * TAU * 3 + k) * 6;
        x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      for (let x = TILE_W; x >= 0; x -= 8) g.lineTo(x, H - 190 - f(x) + off + 12 + Math.sin((x / TILE_W) * TAU * 3 + k) * 6);
      g.closePath();
      g.fill();
    }
    g.restore();
    for (let i = 0; i < 5; i++) {
      const x = r.range(0, TILE_W);
      wrapped((dx) => house(g, x + dx, H - 186 - f(x), 1.1, "#4a3a3a", p.mid[2], "#f6d58a"));
    }
    for (let i = 0; i < 4; i++) {
      const x = r.range(0, TILE_W);
      const rr = new Rng(seed + i * 7);
      wrapped((dx) => cherryTree(g, x + dx, H - 186 - f(x), 1.1, p.mid[2], "#f2b6c4", new Rng(rr.int(1, 1e6))));
    }
  } else if (local === 1) {
    // bamboo forest: stalks with nodes, leaf sprays, light shafts
    g.fillStyle = p.mid[2];
    g.fillRect(0, H - 120, TILE_W, 120);
    for (let i = 0; i < 70; i++) {
      const x = r.range(0, TILE_W);
      const w = r.range(7, 16);
      const tone = r.chance(0.35) ? p.mid[1] : p.mid[0];
      const lean = r.range(-0.03, 0.03);
      const nodeOff = r.range(0, 60);
      wrapped((dx) => {
        g.save();
        g.translate(x + dx, H);
        g.rotate(lean);
        g.fillStyle = tone;
        g.fillRect(-w / 2, -H, w, H);
        g.fillStyle = p.mid[2];
        for (let y = -H + nodeOff; y < 0; y += 70) g.fillRect(-w / 2 - 1, y, w + 2, 3);
        g.restore();
      });
    }
    for (let i = 0; i < 80; i++) {
      const x = r.range(0, TILE_W), y = r.range(20, H - 160);
      wrapped((dx) => {
        g.fillStyle = p.mid[1];
        for (let k = 0; k < 5; k++) {
          g.save();
          g.translate(x + dx, y);
          g.rotate(-0.9 + k * 0.42);
          g.beginPath();
          g.ellipse(18, 0, 18, 3.2, 0, 0, TAU);
          g.fill();
          g.restore();
        }
      });
    }
    g.globalAlpha = 0.16;
    g.fillStyle = "#f4fff6";
    for (let i = 0; i < 5; i++) {
      const x = r.range(0, TILE_W);
      wrapped((dx) => {
        g.beginPath();
        g.moveTo(x + dx, 0);
        g.lineTo(x + dx + 90, 0);
        g.lineTo(x + dx + 260, H);
        g.lineTo(x + dx + 150, H);
        g.closePath();
        g.fill();
      });
    }
    g.globalAlpha = 1;
  } else if (local === 2) {
    // mountain pass: rock pillars, pines, a waterfall
    const f = periodic(seed, [[3, 60], [5, 30], [11, 10]]);
    hillPath(g, H, 150, f);
    g.fillStyle = p.mid[0];
    g.fill();
    for (let i = 0; i < 6; i++) {
      const x = r.range(0, TILE_W);
      const w = r.range(70, 140), h = r.range(180, 330);
      wrapped((dx) => {
        g.fillStyle = p.mid[0];
        g.beginPath();
        g.moveTo(x + dx - w / 2, H);
        g.lineTo(x + dx - w * 0.42, H - h);
        g.lineTo(x + dx + w * 0.1, H - h - 18);
        g.lineTo(x + dx + w / 2, H - h + 10);
        g.lineTo(x + dx + w * 0.55, H);
        g.closePath();
        g.fill();
        g.fillStyle = p.mid[2];
        g.beginPath();
        g.moveTo(x + dx + w * 0.1, H - h - 18);
        g.lineTo(x + dx + w / 2, H - h + 10);
        g.lineTo(x + dx + w * 0.55, H);
        g.lineTo(x + dx + w * 0.15, H);
        g.closePath();
        g.fill();
        pine(g, x + dx - w * 0.15, H - h - 8, 0.9, p.mid[2]);
      });
    }
    const wx = r.range(200, TILE_W - 200);
    g.fillStyle = "#f1f6fa";
    g.fillRect(wx - 16, 120, 32, H - 120);
    g.globalAlpha = 0.5;
    g.fillRect(wx - 26, 140, 8, H - 140);
    g.globalAlpha = 0.7;
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.ellipse(wx + r.range(-50, 50), H - r.range(10, 60), r.range(30, 60), r.range(10, 20), 0, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 14; i++) {
      const x = r.range(0, TILE_W);
      const s = r.range(0.8, 1.3);
      wrapped((dx) => pine(g, x + dx, H - 140 - f(x), s, p.mid[1]));
    }
  } else if (local === 3) {
    // ancient village: roofs, pagoda, cherry trees in the sunset
    const f = periodic(seed, [[2, 40], [5, 18]]);
    hillPath(g, H, 120, f);
    g.fillStyle = p.mid[0];
    g.fill();
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * TILE_W + r.range(-30, 30);
      const s = r.range(0.9, 1.4);
      const lit = r.chance(0.6) ? "#ffcf7a" : undefined;
      wrapped((dx) => house(g, x + dx, H - 112 - f(x), s, p.mid[1], p.mid[2], lit));
    }
    const px = r.range(300, TILE_W - 300);
    pagoda(g, px, H - 118 - f(px), 1.5, p.mid[1], p.mid[2], 5);
    for (let i = 0; i < 4; i++) {
      const x = r.range(0, TILE_W);
      wrapped((dx) => cherryTree(g, x + dx, H - 110 - f(x), 1, p.mid[2], "#e98f8a", new Rng(seed + i)));
    }
  } else {
    // mountain temple: a steep mountain, zig-zag stairs, temple, torii
    const f = periodic(seed, [[1, 120], [3, 50], [7, 16]]);
    hillPath(g, H, 160, f);
    g.fillStyle = p.mid[0];
    g.fill();
    let bestX = 0, bestY = 0;
    for (let x = 0; x < TILE_W; x += 16) if (f(x) > bestY) (bestY = f(x)), (bestX = x);
    g.strokeStyle = p.mid[1];
    g.lineWidth = 5;
    g.beginPath();
    let sx = bestX - 300, sy = H - 30;
    g.moveTo(sx, sy);
    for (let k = 0; k < 6; k++) {
      sx += k % 2 ? -90 : 140;
      sy = H - 30 - (k + 1) * ((160 + bestY - 40) / 6);
      g.lineTo(sx, sy);
    }
    g.stroke();
    pagoda(g, bestX, H - 160 - bestY + 4, 1.6, p.mid[1], p.mid[2], 3);
    torii(g, bestX - 240, H - 150 - f(bestX - 240), 1.1, p.accent);
    for (let i = 0; i < 12; i++) {
      const x = r.range(0, TILE_W);
      const s = r.range(0.8, 1.2);
      wrapped((dx) => pine(g, x + dx, H - 158 - f(x), s, p.mid[2]));
    }
  }
  g.clearRect(0, H - 2, TILE_W, 2); // no wrap bleed onto the layer's top edge
  return c;
}

// ───────────────────────────── near layer (dark silhouettes)
export function makeNear(p: Palette, stage: number, seed: number): HTMLCanvasElement {
  const H = nearHeight(stage);
  const [c, g] = canvas(TILE_W, H);
  const r = new Rng(seed + 23);
  const local = stage % 5;
  const f = periodic(seed + 5, [[3, 26], [6, 12], [13, 5]]);
  hillPath(g, H, 70, f);
  g.fillStyle = p.near[0];
  g.fill();
  if (local === 1) {
    for (let i = 0; i < 14; i++) {
      const x = r.range(0, TILE_W), w = r.range(16, 26);
      const off = r.range(0, 80);
      wrapped((dx) => {
        g.fillStyle = p.near[1];
        g.fillRect(x + dx - w / 2, 0, w, H);
        g.fillStyle = p.near[0];
        for (let y = off; y < H; y += 90) g.fillRect(x + dx - w / 2 - 2, y, w + 4, 4);
      });
    }
  } else if (local === 2) {
    for (let i = 0; i < 9; i++) {
      const x = r.range(0, TILE_W);
      const s = r.range(1.4, 2.1);
      wrapped((dx) => pine(g, x + dx, H - 64 - f(x), s, p.near[1]));
    }
  } else {
    for (let i = 0; i < 26; i++) {
      const x = r.range(0, TILE_W);
      const h = r.range(18, 46);
      wrapped((dx) => {
        g.fillStyle = p.near[1];
        g.beginPath();
        g.moveTo(x + dx - 26, H - 66 - f(x));
        g.quadraticCurveTo(x + dx, H - 66 - f(x) - h * 2, x + dx + 30, H - 66 - f(x));
        g.closePath();
        g.fill();
      });
    }
    if (local === 3 || local === 4) {
      for (let i = 0; i < 5; i++) {
        const x = r.range(0, TILE_W);
        wrapped((dx) => {
          const y = H - 66 - f(x);
          g.fillStyle = p.near[1];
          g.fillRect(x + dx - 6, y - 40, 12, 40);
          g.fillRect(x + dx - 14, y - 52, 28, 12);
          g.fillStyle = local === 3 ? "#ffcf7a" : "#f3e3b6";
          g.fillRect(x + dx - 5, y - 50, 10, 8);
          g.fillStyle = p.near[1];
          g.beginPath();
          g.moveTo(x + dx - 20, y - 52);
          g.lineTo(x + dx, y - 66);
          g.lineTo(x + dx + 20, y - 52);
          g.fill();
        });
      }
    }
  }
  g.clearRect(0, H - 2, TILE_W, 2); // no wrap bleed onto the layer's top edge
  return c;
}

/** Ink grass blades that pass in front of the action at the very bottom. */
export function makeForeground(seed: number): HTMLCanvasElement {
  const H = LAYER_H.fg;
  const [c, g] = canvas(TILE_W, H);
  const r = new Rng(seed + 41);
  g.fillStyle = "#050507";
  for (let i = 0; i < 18; i++) {
    const x = r.range(0, TILE_W);
    const n = r.int(6, 14);
    const blades = Array.from({ length: n }, () => ({ ox: r.range(-30, 30), h: r.range(40, H - 10), lean: r.range(-30, 30) }));
    wrapped((dx) => {
      for (const bl of blades) {
        const bx = x + dx + bl.ox;
        const h = bl.h;
        const lean = bl.lean;
        g.beginPath();
        g.moveTo(bx - 3, H);
        g.quadraticCurveTo(bx + lean * 0.3, H - h * 0.6, bx + lean, H - h);
        g.quadraticCurveTo(bx + lean * 0.3 + 3, H - h * 0.5, bx + 4, H);
        g.closePath();
        g.fill();
      }
    });
  }
  return c;
}

/** Vertical fade used for the abyss below the paths. */
export function makeFade(color: string): HTMLCanvasElement {
  const [c, g] = canvas(6, 250);
  const gr = g.createLinearGradient(0, 0, 0, 250);
  gr.addColorStop(0, color + "00");
  gr.addColorStop(0.55, color + "cc");
  gr.addColorStop(1, color);
  g.fillStyle = gr;
  g.fillRect(0, 0, 6, 250);
  return c;
}

/** Soft haze: transparent at the top, fog colour at the bottom. */
export function makeHaze(color: string, alpha: number): HTMLCanvasElement {
  const [c, g] = canvas(6, 250);
  const a = Math.round(alpha * 255).toString(16).padStart(2, "0");
  const gr = g.createLinearGradient(0, 0, 0, 250);
  gr.addColorStop(0, color + "00");
  gr.addColorStop(1, color + a);
  g.fillStyle = gr;
  g.fillRect(0, 0, 6, 250);
  return c;
}
