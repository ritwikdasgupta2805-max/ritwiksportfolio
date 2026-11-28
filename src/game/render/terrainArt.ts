import Phaser from "phaser";
/**
 * Static art for platforms and obstacles, drawn once per platform into a
 * Graphics object. Shapes follow the collision geometry exactly: the top edge
 * drawn here is the surface the samurai stands on.
 */
import { topAt, type Obstacle, type Platform } from "../sim/course";
import { Rng } from "../sim/rng";
import { colorScript, lerpColor, type Palette } from "./palettes";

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

/**
 * Draws straight into a Phaser Graphics object, in world units: the ground becomes vector shapes the
 * GPU draws each frame, with no canvas painted and no image copied into WebGL. Copying painted ground
 * canvases into WebGL is what kept killing the page on iPhone.
 */
export class GraphicsPen implements Pen {
  constructor(private g: Phaser.GameObjects.Graphics) {}
  fillStyle(color: number, alpha = 1) {
    this.g.fillStyle(color, alpha);
    return this;
  }
  lineStyle(width: number, color: number, alpha = 1) {
    this.g.lineStyle(width, color, alpha);
    return this;
  }
  fillPoints(points: { x: number; y: number }[]) {
    if (points.length >= 3) this.g.fillPoints(points, true);
    return this;
  }
  fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
    this.g.fillTriangle(x1, y1, x2, y2, x3, y3);
    return this;
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.g.fillRect(x, y, w, h);
    return this;
  }
  fillEllipse(x: number, y: number, w: number, h: number) {
    this.g.fillEllipse(x, y, w, h, 16);
    return this;
  }
  strokeEllipse(x: number, y: number, w: number, h: number) {
    this.g.strokeEllipse(x, y, w, h, 16);
    return this;
  }
  lineBetween(x1: number, y1: number, x2: number, y2: number) {
    this.g.lineBetween(x1, y1, x2, y2);
    return this;
  }
  wash(x0: number, y0: number, x1: number, y1: number, color: number, aTop: number, aBottom: number) {
    this.g.fillGradientStyle(color, color, color, color, aTop, aTop, aBottom, aBottom);
    this.g.fillRect(x0, y0, x1 - x0, y1 - y0);
    return this;
  }
  glow(x: number, y: number, r: number, color: number, alpha: number) {
    // a soft light as stacked rings, fading out
    for (let i = 5; i >= 1; i--) {
      this.g.fillStyle(color, alpha * 0.22);
      this.g.fillCircle(x, y, (r * i) / 5);
    }
    return this;
  }
}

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
  if (p.kind === "tower") {
    drawTower(g, p, pal, r);
    return drawObstacles(g, obstacles, pal);
  }
  if (p.kind === "roof") {
    drawRoof(g, p, pal, r);
    return drawObstacles(g, obstacles, pal);
  }

  // Level 1: a meadow, not a cross-section — painted grass under an 80% wash of the night sky's colour
  // Level 3: the bank painted in its pictures — a mossy grass top over a wall of dark blue stones, pampas in front
  if (GRASS_GROUND && pal.key === "village-dusk" && p.kind !== "stair") {
    drawBank(g, p, r, leftOpen, rightOpen, prevTop, nextTop);
    return drawObstacles(g, obstacles, pal);
  }
  if (GRASS_GROUND && MEADOWS[pal.key] && p.kind !== "stair") {
    setMeadow(MEADOWS[pal.key]);
    drawMeadow(g, p, r, leftOpen, rightOpen, prevTop, nextTop);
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
  if (pal.key === "volcano" && p.kind !== "stair") {
    // warm light caught along the edge in broken passages (the edge reads, without a ruled line)
    for (let x = p.x0; x < p.x1; ) {
      const len = r.range(30, 110), xe = Math.min(p.x1, x + len);
      g.lineStyle(r.range(1.4, 2.4), hiC, r.range(0.55, 0.95));
      g.lineBetween(x, topAt(p, x) + 1, xe, topAt(p, xe) + 1);
      x = xe + r.range(4, 26);
    }
  } else {
    g.lineStyle(2, hiC, 1);
    g.lineBetween(p.x0, p.y0 + 1, p.x1, p.y1 + 1);
  }

  if (pal.key === "volcano" && p.kind !== "stair") {
    // the foothills: ash lying on black rock, a glowing crack in the surface now and then; below, basalt
    // columns with lava light in the joints between them; a warm hard edge so every jump reads
    const yT = (x: number) => topAt(p, x);
    for (let x = p.x0 + r.range(4, 16); x < p.x1 - 4; x += r.range(8, 22)) {
      g.fillStyle(r.chance(0.5) ? 0x8a8078 : 0x5a524c, r.range(0.35, 0.7));
      const d = r.range(1.4, 3.2);
      g.fillEllipse(x, yT(x) + r.range(1, band - 1), d * 1.6, d);
    }
    // the surface broken into fractured plates (fine dark seams across the band)
    for (let x = p.x0 + r.range(10, 40); x < p.x1 - 10; x += r.range(26, 70)) {
      g.lineStyle(r.range(0.8, 1.4), 0x0a0707, 0.7);
      const y0 = yT(x) + 1, x1 = x + r.range(-6, 6);
      g.lineBetween(x, y0, x1, y0 + band * r.range(0.5, 1));
      if (r.chance(0.4)) g.lineBetween(x1, y0 + band * 0.5, x1 + r.range(8, 20), yT(x1 + 14) + band * r.range(0.6, 1));
    }
    // ash lying in drifts on the rock, pale and soft
    for (let x = p.x0 + r.range(20, 80); x < p.x1 - 30; x += r.range(70, 200)) {
      const w = r.range(30, 90);
      g.fillStyle(0x7a6e68, r.range(0.14, 0.26));
      g.fillEllipse(x, yT(x) + 2, w, r.range(3, 5));
      g.fillStyle(0x9a8c84, r.range(0.1, 0.18));
      g.fillEllipse(x - w * 0.15, yT(x) + 1.5, w * 0.5, 2);
    }
    // small loose stones on the surface (tiny, rounded: never mistaken for a hazard)
    for (let x = p.x0 + r.range(14, 60); x < p.x1 - 14; x += r.range(40, 130)) {
      const n = r.int(1, 3);
      for (let k = 0; k < n; k++) {
        const sx = x + r.range(-10, 10), sw = r.range(3, 7), sh = r.range(2, 4.5), y = yT(sx);
        g.fillStyle(0x1a1416, 1);
        g.fillEllipse(sx, y - sh * 0.35, sw, sh);
        g.fillStyle(0x6a5450, 0.6);
        g.fillEllipse(sx - sw * 0.15, y - sh * 0.7, sw * 0.5, sh * 0.35);
      }
    }
    for (let x = p.x0 + r.range(30, 90); x < p.x1 - 30; x += r.range(140, 320)) {
      const w = r.range(18, 40);
      g.glow(x, yT(x) + band * 0.6, w * 0.8, 0xff3a14, 0.35);
      g.lineStyle(1.6, 0xff4a18, 0.9);
      let px = x - w / 2;
      for (let k = 0; k < 4; k++) {
        const nx = px + w / 4, ny = yT(nx) + band * 0.5 + r.range(-2, 2);
        g.lineBetween(px, yT(px) + band * 0.5, nx, ny);
        px = nx;
      }
    }
    // the face below: fractured, layered basalt — slabs lying one under another, each a little darker with
    // depth and shaded within itself, their lips catching a little light here and there, irregular
    // fractures across them, and a strong shadow under the walking surface
    const xa = p.x0 + (leftOpen ? 10 : 0), xb = p.x1 - (rightOpen ? 10 : 0);
    g.fillStyle(0x050404, 0.6);
    g.fillPoints([{ x: xa, y: yT(xa) + band }, { x: xb, y: yT(xb) + band }, { x: xb, y: yT(xb) + band + 16 }, { x: xa, y: yT(xa) + band + 16 }], true);
    let depth = band + 16;
    for (let layer = 0; layer < 10 && depth < 1000; layer++) {
      const h = r.range(46, 120);
      const tone = lerpColor(r.chance(0.5) ? 0x2e2426 : 0x282022, 0x0b0909, Math.min(1, layer / 6));
      const topE: { x: number; y: number }[] = [], botE: { x: number; y: number }[] = [];
      const tilt = r.range(-0.03, 0.03);
      for (let x = xa; x <= xb + 23; x += 24) {
        const xx = Math.min(x, xb);
        topE.push({ x: xx, y: yT(xx) + depth + (xx - xa) * tilt + r.range(-3, 3) });
        botE.push({ x: xx, y: yT(xx) + depth + h + (xx - xa) * tilt + r.range(-4, 4) });
      }
      g.fillStyle(tone, 1);
      g.fillPoints([...topE, ...botE.reverse()], true);
      // shading within the slab: lighter under its lip, darker at its foot
      const ty = Math.min(...topE.map((q) => q.y));
      g.wash(xa, ty + 4, xb, ty + h - 2, 0x000000, 0, 0.45);
      // its lip: light caught in a few broken passages (never the whole edge)
      for (let i = 0; i + 1 < topE.length; i++) {
        if (!r.chance(0.3)) continue;
        g.lineStyle(r.range(1, 2), 0x7a5a52, 0.3 * (1 - layer / 9));
        g.lineBetween(topE[i].x, topE[i].y + 1, topE[i + 1].x, topE[i + 1].y + 1);
      }
      // fractures: a few irregular cracks through the slab
      for (let x = xa + r.range(20, 120); x < xb - 10; x += r.range(90, 260)) {
        g.lineStyle(r.range(1, 2.2), 0x050404, 0.75);
        let cx = x, cy = yT(x) + depth + 4;
        for (let k = 0; k < 3; k++) {
          const nx = cx + r.range(-10, 10), ny = cy + h / 3;
          g.lineBetween(cx, cy, nx, ny);
          cx = nx;
          cy = ny;
        }
      }
      depth += h + r.range(1, 3);
    }
    // the lip of the walking surface, chipped: small dark bites out of its edge
    for (let x = p.x0 + r.range(8, 30); x < p.x1 - 12; x += r.range(22, 70)) {
      if (!r.chance(0.5)) continue;
      const w = r.range(6, 18);
      g.fillStyle(0x0b0808, 1);
      g.fillTriangle(x, yT(x) + band - 1, x + w, yT(x + w) + band - 1, x + w * r.range(0.3, 0.7), yT(x) + r.range(2, band - 1));
    }
    // seams of molten rock crossing the face
    for (let k = 0; k < 1; k++) {
      const depth = band + r.range(160, 420) + k * 220;
      let sx = p.x0 + (leftOpen ? 16 : 0) + r.range(0, 60);
      const ex = p.x1 - (rightOpen ? 16 : 0);
      while (sx < ex - 20) {
        const nx = Math.min(ex, sx + r.range(40, 90));
        const y1 = yT(sx) + depth + r.range(-8, 8), y2 = yT(nx) + depth + r.range(-8, 8);
        g.lineStyle(5, 0xff3a14, 0.16).lineBetween(sx, y1, nx, y2);
        g.lineStyle(1.8, 0xff4a18, 0.75).lineBetween(sx, y1, nx, y2);
        sx = nx + (r.chance(0.3) ? r.range(30, 90) : 0);
      }
    }
    g.lineStyle(2.4, 0x9a4a32, 0.9);
    g.lineBetween(p.x0, p.y0 - 0.5, p.x1, p.y1 - 0.5);
    // open ends: the cliff edge glows faintly from the lava below (so the drop reads)
    if (leftOpen) {
      g.lineStyle(2.4, 0xff3a14, 0.7);
      g.lineBetween(p.x0, p.y0, p.x0 + taper, Math.max(p.y0, p.y1) + 120);
    }
    if (rightOpen) {
      g.lineStyle(2.4, 0xff3a14, 0.7);
      g.lineBetween(p.x1, p.y1, p.x1 - taper, Math.max(p.y0, p.y1) + 120);
    }
  }
  if (pal.key === "village-fire" && p.kind !== "stair") {
    // the village street: paving stones with dark joints, cracks, ash and embers, warm firelight on the edge
    const yT = (x: number) => topAt(p, x);
    for (let x = p.x0 + r.range(8, 24); x < p.x1 - 6; x += r.range(20, 34)) {
      g.lineStyle(1.4, 0x05030c, 0.85);
      g.lineBetween(x, yT(x) + 1, x + r.range(-2, 2), yT(x) + band);
      if (r.chance(0.3)) {
        g.lineStyle(0.9, 0x05030c, 0.7);
        g.lineBetween(x + 6, yT(x) + 2, x + 10, yT(x) + band - 1);
      }
    }
    for (let x = p.x0 + r.range(4, 20); x < p.x1 - 4; x += r.range(14, 40)) {
      const kind = r.next();
      if (kind < 0.45) {
        g.fillStyle(0x8a8070, 0.5);
        { const d = r.range(1.6, 3.2); g.fillEllipse(x, yT(x) - 0.5, d, d); }
      } else if (kind < 0.62) {
        g.fillStyle(0xff2a14, 0.9);
        { const d = r.range(1.8, 3); g.fillEllipse(x, yT(x) - 0.5, d, d); }
      } else if (kind < 0.72) {
        // a scrap of charred wood lying on the street (decoration only)
        g.fillStyle(0x05030c, 1);
        g.fillRect(x - 6, yT(x) - 1.6, r.range(8, 16), 1.8);
      }
    }
    // a thin band of reflected firelight just under the edge
    g.lineStyle(1.2, 0xff2a14, 0.55);
    g.lineBetween(p.x0, p.y0 + band - 1, p.x1, p.y1 + band - 1);
    // the edges he must read to jump: the top lit hard in red, and the cliff faces at open ends too
    g.lineStyle(3, 0xff3a1a, 0.95);
    g.lineBetween(p.x0, p.y0 - 0.5, p.x1, p.y1 - 0.5);
    // steps up from a lower neighbour: the riser between the two is a cliff face too
    for (const [x, y, below] of [[p.x0, p.y0, prevTop], [p.x1, p.y1, nextTop]] as [number, number, number][]) {
      if (!isFinite(below) || below <= y + 4) continue;
      g.lineStyle(3, 0xff3a1a, 0.95);
      g.lineBetween(x, y, x, below);
    }
    for (const [open, x, y] of [[leftOpen, p.x0, p.y0], [rightOpen, p.x1, p.y1]] as [boolean, number, number][]) {
      if (!open) continue;
      for (let k = 0; k < 3; k++) {
        g.lineStyle(3 - k, 0xff3a1a, 0.9 - k * 0.25);
        g.lineBetween(x + (x === p.x0 ? 1 + k * 3 : -1 - k * 3), y, x + (x === p.x0 ? 1 + k * 3 : -1 - k * 3), y + 260 - k * 60);
      }
    }
  }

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
    g.fillStyle(shade(lerpColor(pal.earth, pal.side, 0.5), 0.85), 1);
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
    const rows = pal.key === "village-fire" || pal.key === "temple-sun" || pal.key === "volcano" ? 0 : isLedge ? 3 : 5;
    let yRow = soil + band + 6;
    // strata printed in the world's colour script: bold bands of colour, each with a hot lit edge
    const cs = colorScript(pal.key);
    const csShadow = parseInt(cs.shadow.slice(1), 16), csDot = parseInt(cs.dot.slice(1), 16), csHot = parseInt(cs.hot.slice(1), 16);
    const rowCols = [lerpColor(pal.earth, csShadow, 0.2), lerpColor(pal.body, pal.earth, 0.35), lerpColor(pal.body, csShadow, 0.3), lerpColor(pal.body, csDot, 0.25), lerpColor(pal.body, csShadow, 0.5)];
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
          // the cross-section stays low and dark so the lane and the fighters read first
          const tone = shade(lerpColor(rowCols[row % rowCols.length], pal.side, 0.45), r.chance(0.5) ? 0.8 : 0.7);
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
          g.lineStyle(1.4, row === 0 ? csHot : shade(tone, 1.4), row === 0 ? 0.45 : 0.3);
          g.lineBetween(x + 8, y0 + 3, xe - 8, y1 + 2);
        }
        x = xe + r.range(6, 18);
      }
      yRow += h + r.range(2, 6);
    }
    if (pal.key === "village-fire") {
      // the street continues towards the viewer: rows of paving stones growing in perspective,
      // each catching the firelight on its top edge, cracked, then sinking into indigo shade
      let y = band + 2;
      for (let row = 0; row < 9; row++) {
        // a narrow kerb, then the big courses of the wall
        const rh = row === 0 ? 10 : 34 + row * 4, light = Math.max(0, 1 - row / 7);
        let x = p.x0 + (leftOpen ? 10 : 0) - r.range(0, 40);
        while (x < p.x1 - (rightOpen ? 10 : 0)) {
          // irregular setts, each skewed a little (the street running away from us)
          const sw = rh * r.range(1.3, 3.8);
          const xe = Math.min(x + sw, p.x1 - (rightOpen ? 8 : 0));
          if (xe - x > 8) {
            const ya = yTop(x) + y + r.range(-1.5, 1.5), yb = yTop(xe) + y + r.range(-1.5, 1.5);
            const sk = rh * 0.25 * ((x - (p.x0 + p.x1) / 2) / 600);
            const tone = lerpColor(0x16281e, r.chance(0.2) ? 0x3a5a44 : 0x2e4c3a, Math.max(0.35, light) * r.range(0.6, 1));
            g.fillStyle(tone, 1);
            g.fillPoints([{ x: x + 2, y: ya + 1 }, { x: xe - 2, y: yb + r.range(0, 2) }, { x: xe - 1 + sk, y: yb + rh - 2 }, { x: x + 1 + sk, y: ya + rh - 2 }], true);
            if (r.chance(0.12)) {
              g.fillStyle(0x05030c, 0.9);
              g.fillRect(x + (xe - x) * 0.3, ya + rh * 0.3, r.range(10, 26), 2.5);
            } else if (r.chance(0.08)) g.glow(x + (xe - x) / 2, ya + rh * 0.5, rh * 0.9, 0xff2a14, 0.35 * light + 0.1);
            g.lineStyle(1.3, r.chance(0.5) ? 0x8aa07a : 0x7a1a10, 0.35 * light + 0.05);
            g.lineBetween(x + 2, ya + 1, xe - 2, yb + 1);
            if (r.chance(0.35)) {
              g.lineStyle(1, 0x05030c, 0.8);
              const cx = x + (xe - x) * r.range(0.3, 0.7);
              g.lineBetween(cx, ya + 2, cx + r.range(-4, 4), ya + rh * 0.6);
            }
          }
          if (row > 0 && xe - x > 30) {
            // moss on the stone
            for (let k = 0; k < 6; k++) {
              g.fillStyle(r.chance(0.6) ? 0x4a6a3a : 0x7a8a4a, 0.3 * light + 0.08);
              const mx = x + r.range(4, xe - x - 4), my = yTop(mx) + y + r.range(4, rh - 6);
              g.fillEllipse(mx, my, r.range(3, 8), r.range(2, 4));
            }
          }
          x = xe + r.range(1, 3);
        }
        y += rh + 2;
      }
      // brush swirls flowing across the wall, the red of the fire caught in them
      for (let x = p.x0 + r.range(80, 300); x < p.x1 - 160; x += r.range(500, 900)) {
        const yy = yTop(x) + band + r.range(70, 180), L = r.range(220, 360);
        for (const [off, w, a] of [[0, 4, 0.85], [9, 2, 0.7], [-7, 1.3, 0.6]] as [number, number, number][]) {
          g.lineStyle(w, 0x7a1a10, a);
          let px = x, py = yy + off;
          for (let i = 1; i <= 16; i++) {
            const t = i / 16, nx = x + L * t, ny = yy + off - Math.sin(t * Math.PI * 1.6) * 30;
            g.lineBetween(px, py, nx, ny);
            px = nx;
            py = ny;
          }
        }
      }
    }
    // embedded stones
    g.fillStyle(shade(pal.stone, 0.75), 1);
    for (let x = p.x0 + r.range(20, 60); x < p.x1 - 20; x += r.range(70, 160)) g.fillEllipse(x, yTop(x) + band + r.range(10, soil - 4), r.range(8, 16), r.range(4, 7));
    // the ground darkens with depth
    const deep = Math.max(p.y0, p.y1);
    g.wash(p.x0 - 1, Math.min(p.y0, p.y1) + band + soil + 160, p.x1 + 1, deep + 700, 0x07080c, 0, 0.7);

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

/** grass ground (false: every level back on its old street/soil/rock cross-section) */
const GRASS_GROUND = true;
/**
 * The worlds whose ground is a meadow: painted grass (the same bright greens each time), sunk under an 80% wash
 * of that world's own sky colour — Level 1: the night over the burning village; Level 2: the deep blue at the
 * top of the spring morning (darkened, so the ground still sits below the bright painting and he reads on it).
 * flowers: the wildflowers' colours.
 */
type Meadow = { sky: number; k: number; flowers: number[]; lightOnly?: boolean; contrast?: number };
const MEADOWS: Record<string, Meadow> = {
  "village-fire": { sky: 0x140e1e, k: 0.8, flowers: [0xf8c840] },
  // a spring morning: the sky's blue over the grass, lighter (the comic print turns its shadows blue already)
  village: { sky: 0x3a6a86, k: 0.55, flowers: [0xf8c840, 0xf6b4c8, 0xf4f0e4], lightOnly: true },
  // Level 3, the village at dusk: the deep evening blue
  "village-dusk": { sky: 0x163a58, k: 0.66, flowers: [0xf6b4c8, 0xf4f0e4], lightOnly: true, contrast: 0.18 },
  // Level 4, the temple road at sunset: everything stands in silhouette against the sky, so the meadow does too —
  // nearly black, warmed by the ember red
  "temple-sun": { sky: 0x1e0806, k: 0.88, flowers: [0xf8c840, 0xffe0a0], lightOnly: true, contrast: 0.18 },
  temple: { sky: 0x1e0806, k: 0.88, flowers: [0xf8c840, 0xffe0a0], lightOnly: true, contrast: 0.18 },
};
let NIGHT = 0x140e1e;
let DAY = false;
let BLADE_C = 0.3;
let G_LIGHT = 0, G_MID = 0, G_DEEP = 0, G_BLUE = 0, G_DARK = 0, G_DEEPEST = 0, G_TIP = 0;
let G_FLOWERS: number[] = [];
function setMeadow(m: Meadow) {
  NIGHT = m.sky;
  DAY = !!m.lightOnly;
  BLADE_C = m.contrast ?? 0.3;
  const night = (c: number, k = m.k) => lerpColor(c, NIGHT, k);
  // the meadow's colours, painted bright, then sunk into the sky
  G_LIGHT = night(0xb4e05a); G_MID = night(0x74b844); G_DEEP = night(0x3e9a5a); G_BLUE = night(0x2e7a7a); G_DARK = night(0x1e5444); G_DEEPEST = night(0x123a36);
  // the tips of the blades catch a little more light than the rest (still under the sky)
  G_TIP = night(0xc8f070, m.k * 0.75);
  G_FLOWERS = m.flowers.map((c) => night(c, m.k * 0.78));
}

/** a grass bank: the meadow's surface Kage runs on, the slope of grass falling away beneath it into the dark */
function drawMeadow(g: Pen, p: Platform, r: Rng, leftOpen: boolean, rightOpen: boolean, prevTop: number, nextTop: number) {
  const yT = (x: number) => topAt(p, x);
  const deep = Math.max(p.y0, p.y1);
  // open ends round over like the shoulder of a hill and fall away a little inward
  const lx = p.x0, rx = p.x1;
  const body: { x: number; y: number }[] = [];
  if (leftOpen) body.push({ x: lx + 26, y: deep + 900 }, { x: lx + 10, y: p.y0 + 120 }, { x: lx + 1, y: p.y0 + 34 }, { x: lx + 3, y: p.y0 + 8 });
  else body.push({ x: lx, y: deep + 900 });
  for (let x = lx; x <= rx; x += 16) body.push({ x: Math.min(x, rx), y: yT(Math.min(x, rx)) });
  body.push({ x: rx, y: p.y1 });
  if (rightOpen) body.push({ x: rx - 3, y: p.y1 + 8 }, { x: rx - 1, y: p.y1 + 34 }, { x: rx - 10, y: p.y1 + 120 }, { x: rx - 26, y: deep + 900 });
  else body.push({ x: rx, y: deep + 900 });
  g.fillStyle(G_DARK, 1);
  g.fillPoints(body, true);
  // risers up to a higher neighbour: a grass bank too
  for (const [x, y, below, dir] of [[p.x0, p.y0, prevTop, 1], [p.x1, p.y1, nextTop, -1]] as [number, number, number, number][]) {
    if (!isFinite(below) || below <= y + 4) continue;
    g.fillStyle(G_DEEP, 1);
    g.fillPoints([{ x, y }, { x: x + dir * 6, y }, { x: x + dir * 4, y: below + 20 }, { x, y: below + 20 }], true);
  }
  const xa = lx + (leftOpen ? 6 : 0), xb = rx - (rightOpen ? 6 : 0);
  // a ragged edge of blades: a zigzag skyline of grass tips along y(x)+depth
  const tufts = (depth: number, hMin: number, hMax: number, col: number, a: number, fillDown: number) => {
    const pts: { x: number; y: number }[] = [];
    let x = xa;
    pts.push({ x, y: yT(x) + depth + fillDown });
    while (x < xb) {
      const w = r.range(3, 7), h = r.chance(0.15) ? r.range(hMax, hMax * 1.6) : r.range(hMin, hMax);
      const lean = -h * r.range(0.1, 0.75) + r.range(-1.5, 1.5);
      pts.push({ x, y: yT(x) + depth });
      pts.push({ x: x + w * 0.5 + lean, y: yT(x) + depth - h });
      x = Math.min(xb, x + w);
    }
    pts.push({ x: xb, y: yT(xb) + depth });
    pts.push({ x: xb, y: yT(xb) + depth + fillDown });
    g.fillStyle(col, a);
    g.fillPoints(pts, true);
  };
  // one continuous mass of grass (no rows, no bands): the colour deepens smoothly with depth, and loose blades
  // are scattered all through it at random, thinning out as it sinks into the night
  tufts(0, 6, 13, G_MID, 1, 900);
  const top0 = Math.min(p.y0, p.y1);
  g.wash(lx - 1, top0 + 10, rx + 1, top0 + 260, G_DEEP, 0, 1);
  g.wash(lx - 1, top0 + 260, rx + 1, top0 + 560, G_DARK, 0.4, 1);
  g.wash(lx - 1, top0 + 560, rx + 1, deep + 900, NIGHT, 0.2, 1);
  const toneAt = (d: number) => (d < 120 ? lerpColor(G_MID, G_DEEP, d / 120) : d < 360 ? lerpColor(G_DEEP, G_DARK, (d - 120) / 240) : lerpColor(G_DARK, G_DEEPEST, Math.min(1, (d - 360) / 300)));
  const n = Math.round((xb - xa) * 1.3);
  for (let i = 0; i < n; i++) {
    const x = r.range(xa, xb);
    // more blades near the top, fewer deeper down
    const d = Math.pow(r.next(), 1.6) * 640;
    const y = yT(x) + d;
    const base = toneAt(d);
    // each blade a touch lighter or darker than the grass around it, so it reads as a blade, not a stripe
    // (contrast against the grass: 30% of what it was)
    // (in daylight only lighter blades: a darker blade's edge catches the print's hot red line)
    const col = DAY || r.chance(0.55) ? lerpColor(base, G_TIP, r.range(0.35, 0.7) * BLADE_C) : lerpColor(base, NIGHT, r.range(0.3, 0.6) * 0.3);
    const w = r.range(1.6, 3.6), len = r.range(16, 38) + d * 0.04;
    // swept back to the left (he runs right), each blade at its own angle, a few standing up or bent the other way
    const lean = len * (r.chance(0.12) ? r.range(-0.05, 0.3) : -r.range(0.15, 0.85));
    g.fillStyle(col, r.range(0.7, 1));
    // curved: the lower half rises nearly straight, the upper half bends over (two pieces of one tapering blade)
    const mx = x + lean * 0.3, my = y + len * 0.45, tx = x + lean, ty = y + Math.abs(lean) * 0.25;
    g.fillTriangle(x - w, y + len, x + w, y + len, mx + w * 0.55, my);
    g.fillTriangle(x - w, y + len, mx + w * 0.55, my, mx - w * 0.55, my);
    g.fillTriangle(mx - w * 0.55, my, mx + w * 0.55, my, tx, ty);
  }
  // the surface he runs on: the tips along the top a little lighter, so the edge reads at a glance
  tufts(0, 4, 9, G_LIGHT, 0.95, 3);
  // a few wildflowers in the grass, their yellow sunk into the night
  for (let x = lx + r.range(30, 160); x < rx - 20; x += r.range(160, 420)) {
    const y = yT(x);
    g.lineStyle(1, G_DEEP, 1);
    g.lineBetween(x, y + 1, x + 1, y - 9);
    const fc = G_FLOWERS[Math.min(G_FLOWERS.length - 1, Math.floor(r.next() * G_FLOWERS.length))];
    for (let k = 0; k < 4; k++) {
      g.fillStyle(fc, 0.95);
      g.fillEllipse(x + r.range(-3, 4), y - 9 + r.range(-3, 2), 3, 2.4);
    }
  }
  // the rounded shoulders at the open ends: blades curling over the edge, so the drop still reads
  for (const [open, x, y, dir] of [[leftOpen, lx, p.y0, 1], [rightOpen, rx, p.y1, -1]] as [boolean, number, number, number][]) {
    if (!open) continue;
    for (let k = 0; k < 7; k++) {
      const yy = y + 2 + k * 5, xx = x + dir * (1 + k * 0.6);
      g.fillStyle(k < 2 ? G_TIP : G_MID, 0.9);
      g.fillTriangle(xx, yy, xx + dir * 3, yy + 1, xx - dir * r.range(3, 6), yy + r.range(4, 9));
    }
  }
}

/** pampas plumes on Level 3's bank (off: at game size they read as specks, not plumes) */
const PAMPAS = false;
/** Level 3's ground, copied from its paintings: moss and grass on top, a narrow strip of earth, then a wall of
 *  rounded dark-blue stones, with silver pampas plumes bending in front of it (leaning left: he runs right) */
function drawBank(g: Pen, p: Platform, r: Rng, leftOpen: boolean, rightOpen: boolean, prevTop: number, nextTop: number) {
  const yT = (x: number) => topAt(p, x);
  const deep = Math.max(p.y0, p.y1);
  const lx = p.x0, rx = p.x1;
  // (a touch darker than the painted bank: -12%)
  const dk = (c: number) => lerpColor(c, 0x000000, 0.12);
  const WALL = dk(0x0e2238), STONE = dk(0x132a44), STONE_HI = dk(0x183450), MOSS = dk(0x1e4044), EARTH = dk(0x34394a);
  const GRASS = dk(0x3c6e62), GRASS_HI = dk(0x5e9682);
  // the wall
  const body: { x: number; y: number }[] = [];
  body.push({ x: lx + (leftOpen ? 8 : 0), y: deep + 900 });
  for (let x = lx; x <= rx; x += 16) body.push({ x: Math.min(x, rx), y: yT(Math.min(x, rx)) });
  body.push({ x: rx, y: p.y1 }, { x: rx - (rightOpen ? 8 : 0), y: deep + 900 });
  g.fillStyle(WALL, 1);
  g.fillPoints(body, true);
  // risers up to a higher neighbour
  for (const [x, y, below, dir] of [[p.x0, p.y0, prevTop, 1], [p.x1, p.y1, nextTop, -1]] as [number, number, number, number][]) {
    if (!isFinite(below) || below <= y + 4) continue;
    g.fillStyle(STONE, 1);
    g.fillPoints([{ x, y }, { x: x + dir * 8, y }, { x: x + dir * 6, y: below + 20 }, { x, y: below + 20 }], true);
  }
  const xa = lx + (leftOpen ? 6 : 0), xb = rx - (rightOpen ? 6 : 0);
  // rounded stones in rows, each a little different, the top of each catching a little moonlight
  let depth = 30;
  for (let row = 0; row < 6; row++) {
    const h = r.range(46, 64);
    let x = xa + r.range(-30, 0);
    while (x < xb) {
      const w = r.range(50, 96), cx = Math.min(xb - w * 0.3, x + w / 2), cy = yT(cx) + depth + h / 2;
      if (cx - w * 0.45 > xa - 10) {
        g.fillStyle(lerpColor(STONE, WALL, r.range(0, 0.35) + row * 0.06), 1);
        g.fillEllipse(cx, cy, w * 0.94, h * 0.92);
        g.fillStyle(STONE_HI, 0.4 * (1 - row / 6));
        g.fillEllipse(cx - w * 0.08, cy - h * 0.28, w * 0.55, h * 0.22);
        if (row < 2 && r.chance(0.5)) {
          g.fillStyle(MOSS, 0.8);
          g.fillEllipse(cx + r.range(-6, 6), cy - h * 0.36, w * r.range(0.3, 0.55), h * 0.16);
        }
      }
      x += w * r.range(0.85, 1);
    }
    depth += h * 0.86;
  }
  g.wash(lx - 1, Math.min(p.y0, p.y1) + 160, rx + 1, deep + 700, 0x050a14, 0, 0.75);
  g.wash(lx - 1, deep + 700, rx + 1, deep + 900, 0x050a14, 0.75, 1);
  // the earth strip under the grass
  g.fillStyle(EARTH, 1);
  g.fillPoints([{ x: lx, y: p.y0 + 14 }, { x: rx, y: p.y1 + 14 }, { x: rx, y: p.y1 + 30 }, { x: lx, y: p.y0 + 30 }], true);
  // the grass on top, a ragged lower edge hanging over the earth
  const top: { x: number; y: number }[] = [{ x: lx, y: p.y0 }, { x: rx, y: p.y1 }];
  for (let x = rx; x >= lx; x -= r.range(4, 9)) top.push({ x, y: yT(x) + r.range(12, 22) });
  g.fillStyle(GRASS, 1);
  g.fillPoints(top, true);
  // its surface: lighter tips, swept left
  for (let x = lx + r.range(1, 4); x < rx - 1; x += r.range(2.5, 5.5)) {
    const y = yT(x) + 1, h = r.range(3, 8);
    g.fillStyle(r.chance(0.5) ? GRASS_HI : lerpColor(GRASS, GRASS_HI, 0.5), r.range(0.7, 1));
    g.fillTriangle(x - 1.3, y, x - h * r.range(0.2, 0.7), y - h, x + 1.3, y);
  }
  // a few small violet flowers in the grass, as in the forest pictures
  for (let x = lx + r.range(40, 200); x < rx - 20; x += r.range(180, 460)) {
    for (let k = 0; k < 5; k++) {
      g.fillStyle(r.chance(0.5) ? 0x7a6ac8 : 0x9a86e0, 0.85);
      g.fillEllipse(x + r.range(-8, 8), yT(x) - r.range(1, 6), 3, 2.4);
    }
  }
  // pampas in front of the wall: stems with soft silver plumes, bending left (drawn as broad soft shapes, so the
  // comic print reads them as plumes, not as ink scratches)
  for (let x = xa + r.range(10, 90); PAMPAS && x < xb - 10; x += r.range(70, 160)) {
    const base = yT(x) + r.range(170, 240), len = r.range(80, 125), lean = -len * r.range(0.4, 0.7);
    const mx = x + lean * 0.45, my = base - len * 0.6, tx = x + lean, ty = base - len;
    g.fillStyle(0x163640, 0.85);
    g.fillTriangle(x - 1.5, base, x + 1.5, base, mx, my);
    g.fillTriangle(mx - 1.2, my, mx + 1.2, my, tx, ty);
    for (let k = 0; k < 7; k++) {
      const u = 0.6 + (k / 7) * 0.4;
      const px = x + lean * u + r.range(-2, 2), py = base - len * u;
      g.fillStyle(lerpColor(0x8a90b8, 0xc8cce4, r.next()), r.range(0.4, 0.6));
      g.fillEllipse(px - 4, py + 3, r.range(12, 18), r.range(5, 8));
    }
    g.fillStyle(0x163640, 0.8);
    g.fillTriangle(x - 2, base, x + 2, base, x + r.range(-34, 6), base - r.range(30, 60));
  }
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

/**
 * A wooden watchtower rising out of the ravine: splayed legs braced with crossed timbers, a plank deck
 * (the platform he lands on), a waist-high rail at the back, and a small snow-laden roof over the archer.
 */
function drawTower(g: Pen, p: Platform, pal: Palette, r: Rng) {
  const y = p.y0, x0 = p.x0, x1 = p.x1, w = x1 - x0;
  const wood = pal.wood, dark = shade(wood, 0.55), lit = shade(wood, 1.4);
  const snow = 0xeef4fb;
  const foot = y + 900;
  // legs: four posts splaying out as they go down into the ravine, braced in X every storey
  const legs = [x0 + 10, x0 + w * 0.36, x0 + w * 0.64, x1 - 10];
  const spread = [-70, -22, 22, 70];
  g.lineStyle(9, dark, 1);
  legs.forEach((lx, i) => g.lineBetween(lx, y + 10, lx + spread[i], foot));
  g.lineStyle(3, lit, 0.55);
  legs.forEach((lx, i) => g.lineBetween(lx - 3, y + 10, lx + spread[i] - 3, foot));
  const at = (i: number, yy: number) => legs[i] + spread[i] * ((yy - y - 10) / (foot - y - 10));
  g.lineStyle(4, dark, 1);
  for (let yy = y + 40; yy < foot - 60; yy += 120) {
    const y2 = yy + 110;
    g.lineBetween(at(0, yy), yy, at(3, y2), y2);
    g.lineBetween(at(3, yy), yy, at(0, y2), y2);
    g.lineBetween(at(0, yy), yy, at(3, yy), yy);
  }
  // deck: thick planks with a dark underside and a lit lip, snow along the top
  g.fillStyle(wood, 1).fillRect(x0 - 6, y, w + 12, 12);
  g.fillStyle(dark, 1).fillRect(x0 - 6, y + 12, w + 12, 6);
  g.lineStyle(1.5, dark, 1);
  for (let x = x0 + 8; x < x1; x += 15 + r.range(-2, 3)) g.lineBetween(x, y + 2, x, y + 12);
  g.fillStyle(snow, 1).fillRect(x0 - 6, y - 3, w + 12, 4);
  // rail at the back, roof posts and a small pitched roof heavy with snow
  const rx0 = x1 - 120;
  g.lineStyle(4, dark, 1);
  g.lineBetween(rx0, y - 34, x1 + 4, y - 34);
  for (const px of [rx0, rx0 + 62, x1 + 2]) g.lineBetween(px, y, px, y - 34);
  g.lineStyle(5, dark, 1);
  g.lineBetween(rx0 - 6, y, rx0 - 6, y - 128);
  g.lineBetween(x1 + 4, y, x1 + 4, y - 128);
  g.fillStyle(shade(wood, 0.45), 1).fillPoints([{ x: rx0 - 40, y: y - 118 }, { x: (rx0 + x1) / 2, y: y - 160 }, { x: x1 + 40, y: y - 118 }, { x: x1 + 32, y: y - 110 }, { x: rx0 - 32, y: y - 110 }], true);
  g.fillStyle(snow, 1).fillPoints([{ x: rx0 - 42, y: y - 120 }, { x: (rx0 + x1) / 2, y: y - 163 }, { x: x1 + 42, y: y - 120 }, { x: x1 + 26, y: y - 124 }, { x: (rx0 + x1) / 2, y: y - 152 }, { x: rx0 - 26, y: y - 124 }], true);
  // icicles under the eaves
  g.fillStyle(0xcfe6ff, 0.9);
  for (let x = rx0 - 34; x < x1 + 34; x += 11 + r.range(0, 6)) g.fillTriangle(x, y - 110, x + 4, y - 110, x + 2, y - 110 + r.range(6, 16));
}

function drawBridge(g: Pen, p: Platform, pal: Palette, r: Rng, leftOpen: boolean, rightOpen: boolean) {
  const y = p.y0;
  // the Burning Village: the bridges glow red so they read against the dark (and the red sky behind)
  const wood = pal.key === "village-fire" ? 0xd8200e : pal.wood;
  const dark = pal.key === "village-fire" ? 0x5a0a06 : shade(wood, 0.6);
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
  // the obstacles are painted sprites now (obstacleArt.ts); this drawing stays for the canvas tools
  if (g instanceof GraphicsPen) return;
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
