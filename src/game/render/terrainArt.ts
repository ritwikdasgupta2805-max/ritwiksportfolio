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
  return { x0: p.x0 - 60, x1: p.x1 + 60, y0: top - 96, y1: bot + 340 };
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

  // cliff faces: angular, darker facets where the ground ends or meets a lower neighbour
  const face = (x: number, top: number, dirn: 1 | -1, down: number) => {
    const pts = [{ x, y: top }];
    let y = top;
    let k = 0;
    while (y < top + down) {
      y += r.range(26, 60);
      k++;
      pts.push({ x: x + dirn * (k % 2 ? r.range(6, 16) : r.range(1, 5)) - (dirn > 0 ? 0 : 0), y });
    }
    pts.push({ x: x + dirn * 26, y }, { x: x + dirn * 22, y: top + 10 });
    g.fillStyle(pal.side, 1);
    g.fillPoints(pts, true);
    // a lighter rim on the top corner
    g.fillStyle(shade(pal.side, 1.6), 1);
    g.fillPoints([{ x, y: top }, { x: x + dirn * 10, y: top }, { x: x + dirn * 4, y: top + 18 }], true);
  };
  if (leftOpen) face(p.x0, p.y0, 1, 260);
  else if (prevTop > p.y0 + 1) face(p.x0, p.y0, 1, prevTop - p.y0 + 30);
  if (rightOpen) face(p.x1, p.y1, -1, 260);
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
    // grass / moss tufts along the edge
    g.fillStyle(topC, 1);
    for (let x = p.x0 + r.range(2, 10); x < p.x1 - 4; x += r.range(9, 18)) {
      const y = topAt(p, x);
      const h = r.range(3, isLedge ? 6 : 10);
      g.fillTriangle(x - 3, y + 1, x + r.range(-2, 3), y - h, x + 3, y + 1);
    }
    g.fillStyle(shade(pal.body, 1.35), 1);
    for (let x = p.x0 + r.range(10, 40); x < p.x1 - 10; x += r.range(40, 110)) {
      const y = topAt(p, x) + band + r.range(6, 40);
      g.fillRect(x, y, r.range(10, 30), 3);
    }
  }
  drawObstacles(g, obstacles, pal);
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
