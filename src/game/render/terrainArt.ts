/**
 * Static art for platforms and obstacles, drawn once per platform into a
 * Graphics object. Shapes follow the collision geometry exactly: the top edge
 * drawn here is the surface the samurai stands on.
 */
import { topAt, type Obstacle, type Platform } from "../sim/course";
import { Rng } from "../sim/rng";
import type { Palette } from "./palettes";

const DEPTH = 1500;

/** The drawing calls terrain art needs (implemented on a 2D canvas so terrain is cached as textures). */
export interface Pen {
  fillStyle(color: number, alpha?: number): Pen;
  lineStyle(width: number, color: number, alpha?: number): Pen;
  fillPoints(points: { x: number; y: number }[], close?: boolean): Pen;
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): Pen;
  fillRect(x: number, y: number, w: number, h: number): Pen;
  fillEllipse(x: number, y: number, w: number, h: number): Pen;
  strokeEllipse(x: number, y: number, w: number, h: number): Pen;
  lineBetween(x1: number, y1: number, x2: number, y2: number): Pen;
  /** soft radial light (backlight behind hazards) */
  glow(x: number, y: number, r: number, color: number, alpha: number): Pen;
  /** vertical colour wash over a rectangle */
  wash(x0: number, y0: number, x1: number, y1: number, color: number, aTop: number, aBottom: number): Pen;
}

const css = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

export class CanvasPen implements Pen {
  constructor(private g: CanvasRenderingContext2D, private ox: number, private oy: number, private s: number) {
    g.lineCap = "round";
    g.lineJoin = "round";
  }
  private X = (x: number) => (x - this.ox) * this.s;
  private Y = (y: number) => (y - this.oy) * this.s;
  fillStyle(color: number, alpha = 1) {
    this.g.fillStyle = css(color, alpha);
    return this;
  }
  lineStyle(width: number, color: number, alpha = 1) {
    this.g.lineWidth = width * this.s;
    this.g.strokeStyle = css(color, alpha);
    return this;
  }
  fillPoints(points: { x: number; y: number }[]) {
    const g = this.g;
    g.beginPath();
    points.forEach((p, i) => (i ? g.lineTo(this.X(p.x), this.Y(p.y)) : g.moveTo(this.X(p.x), this.Y(p.y))));
    g.closePath();
    g.fill();
    return this;
  }
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
    return this.fillPoints([{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }]);
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.g.fillRect(this.X(x), this.Y(y), w * this.s, h * this.s);
    return this;
  }
  fillEllipse(x: number, y: number, w: number, h: number) {
    this.g.beginPath();
    this.g.ellipse(this.X(x), this.Y(y), (w / 2) * this.s, (h / 2) * this.s, 0, 0, Math.PI * 2);
    this.g.fill();
    return this;
  }
  strokeEllipse(x: number, y: number, w: number, h: number) {
    this.g.beginPath();
    this.g.ellipse(this.X(x), this.Y(y), (w / 2) * this.s, (h / 2) * this.s, 0, 0, Math.PI * 2);
    this.g.stroke();
    return this;
  }
  wash(x0: number, y0: number, x1: number, y1: number, color: number, aTop: number, aBottom: number) {
    const g = this.g;
    const gr = g.createLinearGradient(0, this.Y(y0), 0, this.Y(y1));
    gr.addColorStop(0, css(color, aTop));
    gr.addColorStop(1, css(color, aBottom));
    g.fillStyle = gr;
    g.fillRect(this.X(x0), this.Y(y0), (x1 - x0) * this.s, (y1 - y0) * this.s);
    return this;
  }
  glow(x: number, y: number, r: number, color: number, alpha: number) {
    const g = this.g;
    const gr = g.createRadialGradient(this.X(x), this.Y(y), 0, this.X(x), this.Y(y), r * this.s);
    gr.addColorStop(0, css(color, alpha));
    gr.addColorStop(1, css(color, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(this.X(x), this.Y(y), r * this.s, 0, Math.PI * 2);
    g.fill();
    return this;
  }
  lineBetween(x1: number, y1: number, x2: number, y2: number) {
    this.g.beginPath();
    this.g.moveTo(this.X(x1), this.Y(y1));
    this.g.lineTo(this.X(x2), this.Y(y2));
    this.g.stroke();
    return this;
  }
}

/** Region of a platform's cached art, in world units. */
export function platformBounds(p: Platform) {
  const top = Math.min(p.y0, p.y1), bot = Math.max(p.y0, p.y1);
  return { x0: p.x0 - 60, x1: p.x1 + 60, y0: top - 96, y1: bot + 560 };
}

const shade = (c: number, k: number) => {
  const r = Math.min(255, Math.max(0, Math.round(((c >> 16) & 255) * k)));
  const g = Math.min(255, Math.max(0, Math.round(((c >> 8) & 255) * k)));
  const b = Math.min(255, Math.max(0, Math.round((c & 255) * k)));
  return (r << 16) | (g << 8) | b;
};

export function drawPlatform(g: Pen, p: Platform, prev: Platform | undefined, next: Platform | undefined, pal: Palette, obstacles: Obstacle[]) {
  const r = new Rng(p.id * 97 + 13);
  const leftOpen = !prev || prev.x1 < p.x0 - 0.5;
  const rightOpen = !next || next.x0 > p.x1 + 0.5;
  const prevTop = prev && !leftOpen ? topAt(prev, prev.x1) : Infinity;
  const nextTop = next && !rightOpen ? topAt(next, next.x0) : Infinity;

  if (p.kind === "bridge") return drawBridge(g, p, pal, r, leftOpen, rightOpen);
  if (p.kind === "roof") {
    drawRoof(g, p, pal, r);
    return drawObstacles(g, obstacles, pal);
  }

  const isStone = p.kind === "stone";
  const isLedge = p.kind === "ledge";
  const taper = isStone ? 14 : isLedge ? 8 : 0;

  // body
  g.fillStyle(pal.body, 1);
  g.fillPoints(
    [
      { x: p.x0, y: p.y0 },
      { x: p.x1, y: p.y1 },
      { x: p.x1 - (rightOpen ? taper : 0), y: Math.max(p.y0, p.y1) + DEPTH },
      { x: p.x0 + (leftOpen ? taper : 0), y: Math.max(p.y0, p.y1) + DEPTH },
    ],
    true,
  );

  // cliff faces: layered, faceted rock with lit ledges and dark crevices
  const face = (x: number, top: number, dirn: 1 | -1, down: number) => {
    const pts = [{ x, y: top }];
    let y = top;
    let k = 0;
    const steps: { y: number; d: number }[] = [];
    while (y < top + down) {
      y += r.range(24, 52);
      k++;
      const d = k % 2 ? r.range(8, 20) : r.range(1, 6);
      pts.push({ x: x + dirn * d, y });
      steps.push({ y, d });
    }
    pts.push({ x: x + dirn * 34, y }, { x: x + dirn * 30, y: top + 10 });
    g.fillStyle(pal.side, 1);
    g.fillPoints(pts, true);
    // lit lips on each ledge, dark cracks beneath
    for (const st of steps) {
      g.lineStyle(2, shade(pal.side, 1.9), 0.9);
      g.lineBetween(x + dirn * st.d, st.y, x + dirn * (st.d + 14), st.y + 2);
      g.lineStyle(1.5, shade(pal.side, 0.55), 1);
      g.lineBetween(x + dirn * (st.d + 4), st.y + 6, x + dirn * (st.d + 20), st.y + 14);
    }
    // a lighter rim on the top corner, and roots hanging over the lip
    g.fillStyle(shade(pal.side, 1.7), 1);
    g.fillPoints([{ x, y: top }, { x: x + dirn * 12, y: top }, { x: x + dirn * 4, y: top + 20 }], true);
    g.lineStyle(1.4, shade(pal.earth, 0.8), 1);
    for (let i = 0; i < 3; i++) {
      const rx = x + dirn * r.range(2, 10);
      g.lineBetween(rx, top + 8, rx + dirn * r.range(-4, 2), top + r.range(22, 46));
    }
  };
  if (leftOpen) face(p.x0, p.y0, 1, 520);
  else if (prevTop > p.y0 + 1) face(p.x0, p.y0, 1, prevTop - p.y0 + 30);
  if (rightOpen) face(p.x1, p.y1, -1, 520);
  else if (nextTop > p.y1 + 1) face(p.x1, p.y1, -1, nextTop - p.y1 + 30);

  // stone pillars rising from the mist
  if (isStone) {
    g.fillStyle(pal.stone, 1);
    g.fillEllipse((p.x0 + p.x1) / 2, p.y0 + 6, p.x1 - p.x0 + 6, 18);
    g.fillStyle(shade(pal.stone, 1.35), 1);
    g.fillEllipse((p.x0 + p.x1) / 2 - 8, p.y0 + 2, (p.x1 - p.x0) * 0.6, 7);
    g.fillStyle(shade(pal.stone, 0.75), 1);
    for (let y = p.y0 + 24; y < p.y0 + 300; y += r.range(30, 50)) g.fillRect(p.x0 + r.range(8, 30), y, r.range(20, 50), 3);
    return drawObstacles(g, obstacles, pal);
  }

  // top band following the surface
  const band = p.kind === "stair" ? 10 : 8;
  const topC = p.kind === "stair" ? pal.stone : pal.top;
  const hiC = p.kind === "stair" ? shade(pal.stone, 1.4) : pal.topHi;
  g.fillStyle(topC, 1);
  g.fillPoints(
    [
      { x: p.x0, y: p.y0 },
      { x: p.x1, y: p.y1 },
      { x: p.x1, y: p.y1 + band },
      { x: p.x0, y: p.y0 + band },
    ],
    true,
  );
  g.lineStyle(2, hiC, 1);
  g.lineBetween(p.x0, p.y0 + 1, p.x1, p.y1 + 1);

  if (p.kind === "stair") {
    g.lineStyle(2, shade(pal.stone, 0.65), 1);
    for (let x = p.x0 + 40; x < p.x1 - 10; x += 46) g.lineBetween(x, topAt(p, x) + 2, x - 3, topAt(p, x) + band);
    // carved riser under the lip
    g.fillStyle(shade(pal.body, 1.25), 1);
    g.fillPoints([{ x: p.x0, y: p.y0 + band }, { x: p.x1, y: p.y1 + band }, { x: p.x1, y: p.y1 + band + 6 }, { x: p.x0, y: p.y0 + band + 6 }], true);
  } else {
    // ── cross-section: soil with roots, then layered rock strata
    const yTop = (x: number) => topAt(p, x);
    const soil = r.range(30, 46);
    const soilPts: { x: number; y: number }[] = [];
    for (let x = p.x0; x <= p.x1; x += 14) soilPts.push({ x, y: yTop(x) + band - 1 });
    for (let x = p.x1; x >= p.x0; x -= 14) soilPts.push({ x, y: yTop(x) + band + soil + Math.sin(x * 0.05 + p.id) * 5 });
    g.fillStyle(pal.earth, 1);
    g.fillPoints(soilPts, true);
    g.lineStyle(1.3, shade(pal.earth, 0.62), 1);
    for (let x = p.x0 + r.range(10, 50); x < p.x1 - 10; x += r.range(40, 110)) {
      const y0 = yTop(x) + band;
      let px = x, py = y0;
      for (let k = 0; k < 4; k++) {
        const nx = px + r.range(-7, 7), ny = py + r.range(6, 11);
        g.lineBetween(px, py, nx, ny);
        px = nx;
        py = ny;
      }
    }
    // strata: rows of angular slabs, each lit along its upper edge
    const rows = isLedge ? 3 : 5;
    let yRow = soil + band + 6;
    for (let row = 0; row < rows; row++) {
      const h = r.range(30, 70);
      const tilt = r.range(-0.08, 0.08);
      let x = p.x0 + (leftOpen ? 14 : 0) + r.range(-60, 0);
      while (x < p.x1 - (rightOpen ? 14 : 0)) {
        const w = r.range(90, 260);
        const xe = Math.min(x + w, p.x1 - (rightOpen ? 10 : 0));
        if (xe - x > 20) {
          const y0 = yTop(x) + yRow + r.range(-8, 8), y1 = yTop(xe) + yRow + r.range(-8, 8) + tilt * (xe - x);
          const hh = h * r.range(0.7, 1.15);
          const tone = r.chance(0.5) ? shade(pal.body, 1.1) : shade(pal.body, 0.95);
          const mx = (x + xe) / 2;
          g.fillStyle(tone, 1);
          // rounded, slightly irregular slab
          g.fillPoints(
            [
              { x: x + 6, y: y0 + 3 }, { x: mx, y: (y0 + y1) / 2 - r.range(0, 5) }, { x: xe - 6, y: y1 + 2 }, { x: xe - 2, y: y1 + hh * 0.5 },
              { x: xe - 8, y: y1 + hh - 4 }, { x: mx, y: (y0 + y1) / 2 + hh + r.range(-3, 4) }, { x: x + 8, y: y0 + hh - 2 }, { x: x + 2, y: y0 + hh * 0.45 },
            ],
            true,
          );
          g.lineStyle(1.2, shade(pal.body, 1.4), 0.55);
          g.lineBetween(x + 8, y0 + 3, xe - 8, y1 + 2);
        }
        x = xe + r.range(6, 18);
      }
      yRow += h + r.range(2, 6);
    }
    // embedded stones
    g.fillStyle(shade(pal.stone, 0.75), 1);
    for (let x = p.x0 + r.range(20, 60); x < p.x1 - 20; x += r.range(70, 160)) g.fillEllipse(x, yTop(x) + band + r.range(10, soil - 4), r.range(8, 16), r.range(4, 7));
    // the ground darkens with depth
    const deep = Math.max(p.y0, p.y1);
    g.wash(p.x0 - 1, Math.min(p.y0, p.y1) + band + soil + 40, p.x1 + 1, deep + 560, 0x07080c, 0, 0.82);

    // grass / moss tufts along the edge
    g.fillStyle(topC, 1);
    for (let x = p.x0 + r.range(2, 10); x < p.x1 - 4; x += r.range(9, 18)) {
      const y = topAt(p, x);
      const h = r.range(3, isLedge ? 6 : 10);
      g.fillTriangle(x - 3, y + 1, x + r.range(-2, 3), y - h, x + 3, y + 1);
    }
  }
  drawObstacles(g, obstacles, pal);
}

/** A village house seen from the street, its tiled ridge the path the samurai runs along. */
function drawRoof(g: Pen, p: Platform, pal: Palette, r: Rng) {
  const y = p.y0, x0 = p.x0, x1 = p.x1;
  const tile = shade(pal.stone, 0.5);
  const tileDark = shade(pal.stone, 0.3);
  const tileHi = shade(pal.stone, 0.85);
  const wood = shade(pal.wood, 0.7);
  const plaster = 0xe6dcc6;
  // wall, beams and lit shōji
  const wy0 = y + 54, wy1 = y + 300;
  g.fillStyle(plaster, 1).fillRect(x0 + 4, wy0, x1 - x0 - 8, wy1 - wy0);
  g.wash(x0 + 4, wy0, x1 - 4, wy0 + 40, 0x000000, 0.35, 0);
  g.fillStyle(wood, 1);
  g.fillRect(x0 + 4, wy0 + 64, x1 - x0 - 8, 6);
  g.fillRect(x0 + 4, wy0 + 150, x1 - x0 - 8, 6);
  g.fillStyle(shade(pal.wood, 0.45), 1).fillRect(x0 + 4, wy0 + 156, x1 - x0 - 8, wy1 - wy0 - 156);
  const bays: number[] = [];
  for (let x = x0 + 8; x < x1 - 8; x += 64 + r.range(-6, 6)) bays.push(x);
  bays.push(x1 - 12);
  for (let i = 0; i < bays.length; i++) {
    g.fillStyle(wood, 1).fillRect(bays[i], wy0, 6, wy1 - wy0);
    if (i + 1 < bays.length && r.next() < 0.7) {
      const a = bays[i] + 12, b = bays[i + 1] - 6;
      if (b - a > 20) {
        g.glow((a + b) / 2, wy0 + 108, 46, 0xffc870, 0.35);
        g.fillStyle(0xf6dfa8, 1).fillRect(a, wy0 + 82, b - a, 56);
        g.lineStyle(1.4, wood, 1);
        for (let lx = a + 7; lx < b; lx += 8) g.lineBetween(lx, wy0 + 82, lx, wy0 + 138);
        for (let ly = wy0 + 90; ly < wy0 + 138; ly += 12) g.lineBetween(a, ly, b, ly);
      }
    }
  }
  g.wash(x0, wy1 - 120, x1, wy1 + 20, 0x07080c, 0, 0.9);
  // eaves shadow on the wall
  g.fillStyle(0x000000, 0.4).fillRect(x0 + 4, wy0, x1 - x0 - 8, 8);
  // tiled slope falling away from the ridge (the near side of the roof)
  const slope = [{ x: x0 - 2, y: y + 5 }, { x: x1 + 2, y: y + 5 }, { x: x1 + 30, y: y + 50 }, { x: x0 - 30, y: y + 50 }];
  g.fillStyle(tile, 1).fillPoints(slope, true);
  g.wash(x0 - 30, y + 5, x1 + 30, y + 50, tileHi, 0.45, 0);
  g.lineStyle(2, tileDark, 1);
  for (let x = x0 + 4; x < x1; x += 9) {
    const k = (x - x0) / (x1 - x0) - 0.5;
    g.lineBetween(x, y + 6, x + k * 56, y + 49);
  }
  g.lineStyle(1.2, tileHi, 0.7);
  for (let x = x0 + 8; x < x1; x += 9) {
    const k = (x - x0) / (x1 - x0) - 0.5;
    g.lineBetween(x, y + 7, x + k * 56, y + 47);
  }
  // eave line with upturned corners
  g.fillStyle(tileDark, 1).fillPoints([{ x: x0 - 34, y: y + 46 }, { x: x1 + 34, y: y + 46 }, { x: x1 + 40, y: y + 40 }, { x: x1 + 36, y: y + 54 }, { x: x0 - 36, y: y + 54 }, { x: x0 - 40, y: y + 40 }], true);
  // ridge cap: the running surface, rounded tiles with a sunlit top
  g.fillStyle(tileDark, 1).fillRect(x0 - 2, y - 1, x1 - x0 + 4, 8);
  g.fillStyle(tileHi, 1).fillRect(x0 - 2, y - 1, x1 - x0 + 4, 2);
  g.lineStyle(1.2, shade(pal.stone, 0.2), 1);
  for (let x = x0 + 6; x < x1 - 2; x += 12) g.lineBetween(x, y + 1, x, y + 7);
  // onigawara end tiles
  for (const ex of [x0 - 2, x1 + 2]) {
    g.fillStyle(tileDark, 1).fillPoints([{ x: ex - 6, y: y + 7 }, { x: ex - 5, y: y - 9 }, { x: ex, y: y - 13 }, { x: ex + 5, y: y - 9 }, { x: ex + 6, y: y + 7 }], true);
    g.fillStyle(tileHi, 1).fillRect(ex - 1, y - 10, 2, 4);
  }
}

function drawBridge(g: Pen, p: Platform, pal: Palette, r: Rng, leftOpen: boolean, rightOpen: boolean) {
  const y = p.y0;
  const wood = pal.wood;
  const dark = shade(wood, 0.6);
  // support struts into the cliffs
  g.lineStyle(5, dark, 1);
  if (!leftOpen) g.lineBetween(p.x0 + 4, y + 8, p.x0 - 26, y + 70);
  if (!rightOpen) g.lineBetween(p.x1 - 4, y + 8, p.x1 + 26, y + 70);
  if (leftOpen) g.lineBetween(p.x0 + 10, y + 8, p.x0 + 4, y + 120);
  if (rightOpen) g.lineBetween(p.x1 - 10, y + 8, p.x1 - 4, y + 120);
  // deck
  g.fillStyle(wood, 1);
  g.fillRect(p.x0, y, p.x1 - p.x0, 9);
  g.fillStyle(dark, 1);
  g.fillRect(p.x0, y + 9, p.x1 - p.x0, 4);
  g.lineStyle(1.5, dark, 1);
  for (let x = p.x0 + 12; x < p.x1; x += 13 + r.range(-1, 2)) g.lineBetween(x, y + 1, x, y + 9);
  g.lineStyle(1.5, shade(wood, 1.35), 1);
  g.lineBetween(p.x0, y + 1, p.x1, y + 1);
  // posts and sagging rope rail
  const posts: number[] = [];
  for (let x = p.x0 + 6; x <= p.x1 - 6; x += 78) posts.push(x);
  if (posts[posts.length - 1] < p.x1 - 20) posts.push(p.x1 - 6);
  g.fillStyle(dark, 1);
  for (const x of posts) g.fillRect(x - 2.5, y - 30, 5, 30);
  g.lineStyle(2, dark, 1);
  for (let i = 0; i + 1 < posts.length; i++) {
    const a = posts[i], b = posts[i + 1];
    let px = a, py = y - 27;
    for (let k = 1; k <= 8; k++) {
      const x = a + ((b - a) * k) / 8;
      const sag = Math.sin((k / 8) * Math.PI) * 7;
      g.lineBetween(px, py, x, y - 27 + sag);
      px = x;
      py = y - 27 + sag;
    }
  }
}

/**
 * Hazards on the path must read instantly: an ink-dark silhouette, a bright
 * sunlit rim, a pale backlight and a contact shadow, whatever the world's colours.
 */
function drawObstacles(g: Pen, obstacles: Obstacle[], pal: Palette) {
  const INK = 0x101117;
  const rim = 0xfff3d6;
  for (const o of obstacles) {
    const x = o.x, y = o.y + 1;
    const r = new Rng(o.id);
    // backlight + ground shadow
    g.glow(x, y - o.h * 0.55, o.h * 1.35, 0xfff6e0, 0.75);
    g.fillStyle(0x000000, 0.35).fillEllipse(x + 2, y + 1, o.w * 1.5, 7);
    if (o.kind === "rock") {
      const w = o.w / 2 + 2, h = o.h + 2;
      const body = [{ x: x - w, y }, { x: x - w * 0.85, y: y - h * 0.55 }, { x: x - w * 0.25, y: y - h }, { x: x + w * 0.55, y: y - h * 0.88 }, { x: x + w, y: y - h * 0.3 }, { x: x + w * 0.95, y }];
      g.fillStyle(INK, 1).fillPoints(body, true);
      g.fillStyle(shade(pal.stone, 0.75), 1).fillPoints([{ x: x - w * 0.25, y: y - h + 2 }, { x: x + w * 0.5, y: y - h * 0.86 + 1 }, { x: x + w * 0.1, y: y - h * 0.4 }, { x: x - w * 0.55, y: y - h * 0.5 }], true);
      g.lineStyle(3, rim, 1);
      g.lineBetween(x - w, y - 1, x - w * 0.85, y - h * 0.55);
      g.lineBetween(x - w * 0.85, y - h * 0.55, x - w * 0.25, y - h);
      g.lineBetween(x - w * 0.25, y - h, x + w * 0.55, y - h * 0.88);
    } else if (o.kind === "stump") {
      const w = o.w / 2 + 1;
      g.fillStyle(INK, 1).fillPoints([{ x: x - w - 6, y }, { x: x - w, y: y - o.h }, { x: x + w, y: y - o.h }, { x: x + w + 6, y }], true);
      g.fillStyle(shade(pal.wood, 1.6), 1).fillEllipse(x, y - o.h, o.w + 2, 9);
      g.lineStyle(1.2, shade(pal.wood, 0.9), 1).strokeEllipse(x, y - o.h, o.w * 0.55, 4);
      g.lineStyle(2.2, rim, 1).lineBetween(x - w, y - o.h + 3, x - w - 4, y - 4);
      g.fillStyle(INK, 1).fillTriangle(x + w - 2, y - o.h + 4, x + w + 9, y - o.h - 7 - r.range(0, 4), x + w + 1, y - o.h + 10);
    } else {
      // stone lantern (tōrō) with a lit window
      g.fillStyle(INK, 1);
      g.fillRect(x - 12, y - 7, 24, 7);
      g.fillRect(x - 4.5, y - 22, 9, 16);
      g.fillRect(x - 10, y - 31, 20, 10);
      g.fillTriangle(x - 15, y - 30, x, y - o.h - 1, x + 15, y - 30);
      g.glow(x, y - 26, 16, 0xffc85a, 0.8);
      g.fillStyle(0xffd37a, 1).fillRect(x - 4.5, y - 29.5, 9, 6);
      g.lineStyle(2, rim, 1).lineBetween(x - 15, y - 30, x, y - o.h - 1);
    }
  }
}
