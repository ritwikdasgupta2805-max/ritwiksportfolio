import type Phaser from "phaser";
import { Rng } from "../sim/rng";
import { ROCKS, SHARDS } from "../sim/config";
import type { EnemyState, ProjState, ShardState } from "../sim/sim";

/**
 * Level 6's volcanic rock creatures and the obsidian shards, drawn in vector (no sprite art yet).
 *
 * STONE COLOSSUS: the mountain assembled into a body: enormous irregular boulders for shoulders and arms
 * (the arms longer than the legs, knuckles near the ground), a hunched torso, a small head sunk between the
 * shoulders with two deep-set ember eyes; crimson light in some of the cracks between the stones. It carries
 * nothing: its own body is its ammunition.
 * ROCK CRAWLER: low and wide, a cluster of jagged stones with spikes along its back, stone legs that skitter,
 * small crimson cracks and a pair of eyes at the front.
 * OBSIDIAN SHARDS: five to seven irregular fragments of black volcanic glass, razor-edged, fine crimson
 * cracks, circling over his head; a volley lines up, flies, strikes and comes back together.
 */
type G = Phaser.GameObjects.Graphics;
type P = { x: number; y: number };

const ROCK = 0x2e2422;
const ROCK_LIT = 0x7a5a50;
const ROCK_DARK = 0x120d0c;
const LAVA = 0xff3a14;
const LAVA_HOT = 0xffb04a;
const EYE = 0xff6a1a;

/** an irregular stone: n points around (cx, cy), radius rx × ry, jagged */
function stone(r: Rng, cx: number, cy: number, rx: number, ry: number, n = 7, rot = 0): P[] {
  const pts: P[] = [];
  const a0 = r.range(0, Math.PI * 2);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2 + r.range(-0.25, 0.25);
    const k = r.range(0.78, 1.08);
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    pts.push({ x: cx + x * Math.cos(rot) - y * Math.sin(rot), y: cy + x * Math.sin(rot) + y * Math.cos(rot) });
  }
  return pts;
}

/** a stone drawn: dark body, a lit upper edge, a shadowed lower half */
function paintStone(g: G, pts: P[], a: number, base = ROCK, flash = 0) {
  const col = flash > 0 ? lerp(base, 0xffffff, flash * 0.6) : base;
  g.fillStyle(col, a).fillPoints(pts, true);
  // shadow on the lower half
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const low = pts.filter((p) => p.y > cy);
  if (low.length >= 2) {
    g.fillStyle(ROCK_DARK, 0.55 * a).fillPoints([...low, { x: low[low.length - 1].x, y: cy }, { x: low[0].x, y: cy }], true);
  }
  g.lineStyle(1.2, 0x050303, 0.9 * a).strokePoints(pts, true);
  // a cool lit edge on top, the lava's crimson rim light underneath: the creatures' stones stay readable
  // against the dark canyon rock behind them
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    if (p.y < cy && q.y < cy) g.lineStyle(1.6, 0xa89088, 0.85 * a).lineBetween(p.x, p.y, q.x, q.y);
    else if (p.y > cy && q.y > cy) g.lineStyle(1.8, 0xff4a1e, 0.75 * a).lineBetween(p.x, p.y, q.x, q.y);
  }
}

function lerp(a: number, b: number, k: number) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k);
}

/** a crimson crack with a soft glow */
function crack(g: G, x0: number, y0: number, x1: number, y1: number, a: number, w = 2) {
  g.lineStyle(w * 3.2, LAVA, 0.18 * a).lineBetween(x0, y0, x1, y1);
  g.lineStyle(w, LAVA, 0.95 * a).lineBetween(x0, y0, x1, y1);
  g.lineStyle(w * 0.4, LAVA_HOT, 0.9 * a).lineBetween(x0, y0, x1, y1);
}

// ───────────────────────────── the Stone Colossus
/**
 * The colossus, facing left (towards him), feet at (e.x, e.y). Every state reads from the sim: idle (it
 * breathes, the arms sway), the boulder torn from its shoulder and held high, both arms raised for the
 * slam (and brought down), rocks rising round it for the barrage, a blow (it reels, chips fly), and its
 * collapse into rubble.
 */
export function drawColossus(g: G, e: EnemyState, t: number, alpha: number) {
  const C = ROCKS.colossus;
  const x = e.x, y = e.y;
  const r = new Rng(e.id * 131 + 7);
  const dead = e.phase === "dead";
  const fall = dead ? Math.min(1, e.deadT / 1.1) : 0;
  const hit = (e.stag ?? 0) > 0 ? (e.stag ?? 0) / C.stagger : 0;
  const shake = hit > 0 ? Math.sin(t * 70) * 3 * hit : 0;
  const breath = Math.sin(t * 1.6 + e.id) * 1.6;
  const wind = e.phase === "windup" ? e.t / ((e.atk === "throw" ? C.throw.windup : e.atk === "slam" ? C.slam.windup : C.barrage.windup) * e.aggression) : 0;
  const k = Math.min(1, wind);
  // the arms: how high each is raised (0 hanging … 1 overhead), from the attack in hand
  let front = 0, back = 0, held = false;
  if (e.phase === "windup" && e.atk === "slam") front = back = Math.min(1, k * 1.3);
  else if (e.phase === "windup" && e.atk === "throw") {
    back = Math.min(1, k * 1.6);
    held = k > 0.35;
  } else if (e.phase === "windup" && e.atk === "barrage") front = back = 0.35 * k;
  else if (e.phase === "recover" && e.t < 0.25 && e.last === "slam") front = back = -0.2;
  else if (e.phase === "recover" && e.t < 0.2 && e.last === "throw") back = 0.5 - e.t * 2;
  // dead: every stone drops and scatters
  const drop = (i: number) => (dead ? { dx: (i % 2 ? 1 : -1) * fall * (8 + i * 3), dy: fall * fall * (140 - i * 6) * 0.6 } : { dx: 0, dy: 0 });
  const ox = x + shake, oy = y;
  const A = alpha * (dead ? Math.max(0, 1 - Math.max(0, e.deadT - 1.4) / 0.6) : 1);
  const fl = hit;
  const parts: { pts: P[]; base?: number }[] = [];
  // (drawn from a 132-unit design, scaled up to its full height)
  const S = 1.3;
  const at = (i: number, px: number, py: number, rx: number, ry: number, n = 7, rot = 0) => {
    const d = drop(i);
    const rr = new Rng(e.id * 977 + i * 13);
    const yy = Math.min(oy - 4, oy + py * S + (i > 1 ? breath * (py / -120) : 0) + d.dy);
    return stone(rr, ox + px * S + d.dx, yy, rx * S, ry * S, n, rot + (dead ? fall * (i % 3 - 1) * 0.8 : 0));
  };
  // the lava's light on the ground under it, warming its lower edges
  if (!dead || fall < 0.8) g.fillStyle(LAVA, 0.16 * A).fillEllipse(ox, oy - 2, 150, 22);
  // the back arm (behind the body)
  const ba = back * 2.0;
  const bShoulder = { x: 26, y: -104 };
  const bElbow = { x: bShoulder.x + Math.sin(-0.15 - ba * 0.9) * 40, y: bShoulder.y + Math.cos(-0.15 - ba * 0.9) * 40 };
  const bFist = { x: bElbow.x + Math.sin(-0.1 - ba) * 42, y: bElbow.y + Math.cos(-0.1 - ba) * 42 };
  parts.push({ pts: at(9, bElbow.x, bElbow.y, 16, 22, 7, -0.3), base: ROCK_DARK });
  parts.push({ pts: at(10, bFist.x, bFist.y, 20, 18, 8), base: lerp(ROCK, ROCK_DARK, 0.5) });
  // legs
  parts.push({ pts: at(1, -14, -16, 16, 18, 6) });
  parts.push({ pts: at(2, 16, -16, 17, 18, 6) });
  // pelvis, torso
  parts.push({ pts: at(3, 2, -44, 28, 14, 7) });
  parts.push({ pts: at(4, -2 + breath * 0.3, -78, 38, 30, 9, 0.1) });
  // shoulders
  parts.push({ pts: at(5, 26, -104, 24, 20, 7) });
  parts.push({ pts: at(6, -30, -100, 26, 22, 7) });
  // the head, sunk between the shoulders
  parts.push({ pts: at(7, -8, -114, 13, 11, 6) });
  // the front arm (in front of the body)
  const fa = front * 2.1;
  const fShoulder = { x: -34, y: -96 };
  const fElbow = { x: fShoulder.x + Math.sin(0.2 + fa * 0.9) * -42, y: fShoulder.y + Math.cos(0.2 + fa * 0.9) * 42 };
  const fFist = { x: fElbow.x + Math.sin(0.1 + fa) * -44, y: fElbow.y + Math.cos(0.1 + fa) * 44 };
  parts.push({ pts: at(11, fElbow.x, fElbow.y, 17, 24, 7, 0.3) });
  parts.push({ pts: at(12, fFist.x, fFist.y, 22, 19, 8) });
  for (const pt of parts) paintStone(g, pt.pts, A, pt.base, fl);
  if (A <= 0.02) return;
  // the cracks between the stones: crimson light (fading as it dies)
  const glowA = A * (dead ? Math.max(0, 1 - fall * 1.4) : 0.75 + 0.25 * Math.sin(t * 3 + e.id)) * (1 + fl);
  if (glowA > 0.02) {
    const c = (a: P, b: P, w = 2) => crack(g, ox + a.x * S, oy + a.y * S + drop(4).dy, ox + b.x * S, oy + b.y * S + drop(4).dy, glowA, w);
    c({ x: -14, y: -96 }, { x: 4, y: -74 }, 2.2);
    c({ x: 4, y: -74 }, { x: -6, y: -54 }, 1.8);
    c({ x: 18, y: -90 }, { x: 26, y: -70 }, 1.4);
    c({ x: -10, y: -48 }, { x: 12, y: -42 }, 1.6);
    // the eyes: small, deep, burning
    if (!dead || fall < 0.4) {
      const ex = ox - 13 * S, ey = oy - 115 * S + drop(7).dy;
      g.fillStyle(EYE, 0.35 * glowA).fillCircle(ex, ey, 5);
      g.fillStyle(LAVA_HOT, glowA).fillCircle(ex, ey, 1.8).fillCircle(ex + 7, ey + 0.5, 1.6);
    }
    // the shoulder it tears the boulder from: a hot wound
    if (held) crack(g, ox + 18 * S, oy - 118 * S, ox + 34 * S, oy - 110 * S, glowA, 2.6);
  }
  if (dead) return;
  // the boulder held overhead, still trailing grit
  if (held || (e.phase === "windup" && e.atk === "throw")) {
    const lift = Math.min(1, Math.max(0, (k - 0.15) / 0.5));
    const bx = ox + (22 - lift * 14) * S, by = oy - (112 + lift * 44) * S;
    const pts = stone(new Rng(e.id * 7 + e.thrown), bx, by, C.throw.r, C.throw.r * 0.9, 8, t * 0.3);
    paintStone(g, pts, A);
    crack(g, bx - 6, by - 4, bx + 5, by + 6, A * 0.8, 1.6);
  }
  // the barrage: rocks rising round it and hovering, waiting their turn
  if ((e.phase === "windup" || e.phase === "strike") && e.atk === "barrage") {
    const n = e.phase === "windup" ? C.barrage.n : e.left ?? 0;
    const rise = e.phase === "windup" ? Math.min(1, k * 1.4) : 1;
    for (let i = 0; i < n; i++) {
      const j = i + (C.barrage.n - n);
      const a = t * 1.8 + j * ((Math.PI * 2) / C.barrage.n);
      const hx = ox + (-10 + Math.cos(a) * 52) * S, hy = oy - (40 + rise * (60 + j * 16)) * S + Math.sin(a) * 10;
      const pts = stone(new Rng(e.id * 31 + j), hx, hy, C.barrage.r, C.barrage.r * 0.85, 7, a);
      paintStone(g, pts, A * rise);
      g.lineStyle(1.4, LAVA, 0.5 * rise * A).lineBetween(hx, hy + 12, hx, Math.min(oy - 2, hy + 40));
    }
  }
}

// ───────────────────────────── the Rock Crawler
/** a crawler, facing left: low jagged body, spikes on its back, skittering stone legs */
export function drawCrawler(g: G, e: EnemyState, t: number, alpha: number) {
  const x = e.x, y = e.y - (e.air ?? 0);
  const dead = e.phase === "dead";
  const fall = dead ? Math.min(1, e.deadT / 0.6) : 0;
  const A = alpha * (dead ? Math.max(0, 1 - Math.max(0, e.deadT - 0.6) / 0.5) : 1);
  if (A <= 0.02) return;
  const moving = e.phase === "advance";
  const airborne = (e.air ?? 0) > 0;
  const rear = e.phase === "windup" ? Math.min(1, e.t / 0.3) : 0;
  const tilt = airborne ? -0.35 : -0.25 * rear;
  const bob = moving ? Math.abs(Math.sin(t * 22 + e.id)) * 3 : Math.sin(t * 3 + e.id) * 0.8;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const P = (px: number, py: number): P => ({ x: x + px * c - py * s, y: y - bob + px * s + py * c });
  const scat = (i: number) => (dead ? { dx: (i - 2) * 14 * fall, dy: -Math.sin(fall * Math.PI) * 18 + fall * 8 } : { dx: 0, dy: 0 });
  // legs: four stone shards, skittering
  for (let i = 0; i < 4; i++) {
    const lx = -16 + i * 11;
    const ph = t * 24 + i * 1.7 + e.id;
    const lift = moving ? Math.max(0, Math.sin(ph)) * 6 : airborne ? 4 : 0;
    const reach = moving ? Math.cos(ph) * 5 : 0;
    const a = P(lx, -10), b = P(lx + reach - 4, -lift);
    g.lineStyle(4, ROCK_DARK, A).lineBetween(a.x, a.y, b.x, Math.min(e.y, b.y));
  }
  // the body: three overlapping stones
  const bodies: P[][] = [];
  const rr = new Rng(e.id * 53 + 1);
  for (let i = 0; i < 3; i++) {
    const d = scat(i);
    const cx = -14 + i * 14, cy = -16 - (i === 1 ? 4 : 0);
    const pts = stone(rr, 0, 0, 14 - i * 1.5, 10, 7).map((q) => {
      const p = P(cx + q.x, cy + q.y);
      return { x: p.x + d.dx, y: p.y + d.dy };
    });
    bodies.push(pts);
  }
  for (const b of bodies) paintStone(g, b, A);
  // spikes along its back
  for (let i = 0; i < 5; i++) {
    const d = scat(i);
    const bx = -20 + i * 9, h = 9 + ((i * 37 + e.id) % 7);
    const a = P(bx - 4, -22), tip = P(bx + 3, -22 - h), b = P(bx + 5, -21);
    g.fillStyle(ROCK, A).fillTriangle(a.x + d.dx, a.y + d.dy, tip.x + d.dx, tip.y + d.dy, b.x + d.dx, b.y + d.dy);
    g.lineStyle(1, ROCK_LIT, 0.8 * A).lineBetween(a.x + d.dx, a.y + d.dy, tip.x + d.dx, tip.y + d.dy);
  }
  // cracks and eyes (brighter as it rears to throw)
  const glow = A * (dead ? 1 - fall : 0.7 + 0.3 * rear);
  if (glow > 0.02) {
    const c1 = P(-8, -20), c2 = P(2, -12), c3 = P(10, -22), c4 = P(16, -14);
    crack(g, c1.x, c1.y, c2.x, c2.y, glow, 1.3);
    crack(g, c3.x, c3.y, c4.x, c4.y, glow, 1.1);
    const ey = P(-24, -17);
    g.fillStyle(LAVA_HOT, glow).fillCircle(ey.x, ey.y, 1.6).fillCircle(ey.x + 5, ey.y - 1, 1.4);
  }
  // rearing to fling a stone: the stone in its jaws, glowing
  if (e.phase === "windup" && e.atk === "pebble") {
    const h = P(-26, -26 - rear * 6);
    paintStone(g, stone(new Rng(e.id + e.thrown), h.x, h.y, 6, 5, 6), A);
  }
}

// ───────────────────────────── thrown stone, the shockwave
export function drawRockProj(g: G, q: ProjState, t: number) {
  const r = q.r ?? 8;
  const pts = stone(new Rng(q.id * 17), q.x, q.y, r, r * 0.88, q.kind === "boulder" ? 9 : 7, q.rot);
  const flick = 0.8 + 0.2 * Math.sin(t * 24 + q.id);
  // a trail of fire and smoke behind it
  const sp = Math.hypot(q.vx, q.vy) || 1;
  const ux = q.vx / sp, uy = q.vy / sp;
  g.lineStyle(r * 1.4, LAVA, 0.25).lineBetween(q.x - ux * r * 0.5, q.y - uy * r * 0.5, q.x - ux * r * 5, q.y - uy * r * 5);
  g.lineStyle(r * 0.7, LAVA_HOT, 0.35).lineBetween(q.x - ux * r * 0.5, q.y - uy * r * 0.5, q.x - ux * r * 3, q.y - uy * r * 3);
  // red hot: a halo of heat, the stone glowing crimson, a molten outline, white-hot cracks
  g.fillStyle(LAVA, 0.45 * flick).fillCircle(q.x, q.y, r * 2.1);
  g.fillStyle(LAVA_HOT, 0.3 * flick).fillCircle(q.x, q.y, r * 1.45);
  g.fillStyle(0xff2a10, 1).fillPoints(pts, true);
  // a hotter, lighter heart inside the red rock (it is glowing all through, not a dark rock with a glow)
  const inner = pts.map((p) => ({ x: q.x + (p.x - q.x) * 0.6, y: q.y + (p.y - q.y) * 0.6 }));
  g.fillStyle(0xff6a2a, 0.9).fillPoints(inner, true);
  g.lineStyle(2, 0xffd27a, 1).strokePoints(pts, true);
  const w = Math.max(1.2, r * 0.14);
  g.lineStyle(w * 2.2, LAVA_HOT, 0.9 * flick).lineBetween(q.x - r * 0.45, q.y - r * 0.3, q.x + r * 0.35, q.y + r * 0.4);
  g.lineStyle(w, 0xfff0c0, flick).lineBetween(q.x - r * 0.45, q.y - r * 0.3, q.x + r * 0.35, q.y + r * 0.4);
  if (r > 10) g.lineStyle(w, LAVA_HOT, 0.8 * flick).lineBetween(q.x + r * 0.1, q.y - r * 0.5, q.x - r * 0.2, q.y + r * 0.1);
}

/** the slam's shockwave: rock spikes bursting up through the ground as it runs at him */
export function drawWave(g: G, q: ProjState, t: number, gy: (x: number) => number) {
  for (let i = 0; i < 5; i++) {
    const x = q.x + i * 9 - 18;
    const ph = (q.t * 8 + i * 0.37) % 1;
    const h = 22 * Math.sin(ph * Math.PI) * (1 - i * 0.12);
    const y = gy(x);
    g.fillStyle(ROCK, 1).fillTriangle(x - 6, y, x + (i % 2 ? 2 : -2), y - h, x + 6, y);
    g.lineStyle(1, ROCK_LIT, 0.8).lineBetween(x - 6, y, x, y - h);
  }
  // the glow running along the ground with it, and a band of dust
  const y = gy(q.x);
  g.fillStyle(LAVA, 0.35 + 0.15 * Math.sin(t * 30)).fillEllipse(q.x, y - 1, 60, 8);
  g.fillStyle(0x6a5a54, 0.35).fillEllipse(q.x + 18, y - 8, 46, 14);
}

/** the slam's warning: a band of crimson light pulsing along the ground from the colossus towards him */
export function drawSlamWarning(fx: G, e: EnemyState, k: number, t: number, gy: (x: number) => number) {
  const len = 380 * k;
  const pulse = 0.5 + 0.5 * Math.sin(t * 26);
  for (let d = 30; d < len; d += 22) {
    const x = e.x - d, y = gy(x);
    fx.fillStyle(LAVA, (0.15 + 0.35 * pulse) * (1 - d / 420)).fillEllipse(x, y - 1, 18, 5);
  }
}

// ───────────────────────────── the obsidian shards
/** the shards' own shapes: 6 irregular blades of different sizes (fixed, so they keep their identity) */
const SHARD_SHAPES: P[][] = (() => {
  const r = new Rng(6661);
  const out: P[][] = [];
  for (let i = 0; i < 6; i++) {
    const L = r.range(9, 17), W = r.range(2.4, 4.6);
    // a blade: a long point one way, a broken, stepped end the other
    out.push([
      { x: L, y: r.range(-0.8, 0.8) },
      { x: L * 0.3, y: -W },
      { x: -L * 0.2, y: -W * r.range(0.5, 1.1) },
      { x: -L * 0.55, y: -W * 0.3 },
      { x: -L * 0.45, y: W * 0.6 },
      { x: L * 0.1, y: W * r.range(0.7, 1.2) },
    ]);
  }
  return out;
})();

function paintShard(g: G, shape: P[], x: number, y: number, rot: number, scale: number, a: number, hot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const pts = shape.map((p) => ({ x: x + (p.x * c - p.y * s) * scale, y: y + (p.x * s + p.y * c) * scale }));
  // red hot: a halo of heat round the blade, the glass glowing from within, a white-hot core along it
  const flick = 0.85 + 0.15 * Math.sin(x * 0.7 + y * 0.3);
  g.fillStyle(LAVA, 0.4 * a * flick).fillCircle(x, y, 15 * scale);
  g.fillStyle(LAVA_HOT, 0.25 * a * flick).fillCircle(x, y, 9 * scale);
  g.lineStyle(6, LAVA, 0.55 * a).strokePoints(pts, true);
  g.fillStyle(0xff2a10, a).fillPoints(pts, true);
  g.lineStyle(1.6, 0xffd27a, a).strokePoints(pts, true);
  // the hot core from the broken end to the point
  const m = { x: (pts[2].x + pts[5].x) / 2, y: (pts[2].y + pts[5].y) / 2 };
  g.lineStyle(2.2 * scale, LAVA_HOT, 0.95 * a).lineBetween(m.x, m.y, pts[0].x * 0.75 + m.x * 0.25, pts[0].y * 0.75 + m.y * 0.25);
  g.lineStyle(1, 0xfff0c0, 0.9 * a).lineBetween(m.x, m.y, pts[0].x * 0.6 + m.x * 0.4, pts[0].y * 0.6 + m.y * 0.4);
  if (hot > 0) g.fillStyle(LAVA_HOT, 0.3 * hot * a).fillCircle(m.x, m.y, 7 * scale);
}

/** where shard i sits in the orbit over his head at time t (and how near it is, for depth) */
function orbitPos(i: number, hx: number, hy: number, t: number) {
  const a = t * 1.7 + (i * Math.PI * 2) / SHARD_SHAPES.length;
  const rad = 24 + (i % 3) * 4;
  const depth = Math.sin(a);
  return { x: hx + Math.cos(a) * rad, y: hy + depth * rad * 0.28 + Math.sin(t * 2.3 + i) * 2.2 + (i % 2 ? -4 : 3), depth, rot: t * (0.9 + i * 0.17) + i };
}

/**
 * The shards: circling over his head; a volley: they stop, line up pointing at what they are after,
 * fly at it as a tight pack with crimson streaks, and come back to the orbit.
 */
export function drawShards(fx: G, sh: ShardState | null | undefined, px: number, py: number, t: number, aimAt: P | null, headY = SHARDS.headY) {
  // (headY: where the ring circles, over his head as he is drawn)
  const hx = px, hy = py + headY;
  const n = SHARD_SHAPES.length;
  const phase = sh?.phase ?? "orbit";
  // the order to draw in: back ones first
  const order = [...Array(n).keys()].sort((a, b) => orbitPos(a, hx, hy, t).depth - orbitPos(b, hx, hy, t).depth);
  if (phase === "orbit") {
    // a faint warmth under the ring
    fx.fillStyle(LAVA, 0.1).fillEllipse(hx, hy + 2, 70, 18);
    for (const i of order) {
      const o = orbitPos(i, hx, hy, t);
      paintShard(fx, SHARD_SHAPES[i], o.x, o.y, o.rot, 1 + 0.3 * (o.depth + 1) / 2, 0.8 + 0.2 * (o.depth + 1) / 2);
    }
    return;
  }
  const s = sh!;
  const target = aimAt ?? { x: s.tx, y: s.ty };
  const ang = Math.atan2(target.y - s.y, target.x - s.x);
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let i = 0; i < n; i++) {
    // the attacking formation: a narrow wedge pointing along the line of flight
    const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
    const fxp = -row * 10, fyp = side * (3 + row * 4);
    const wx = s.x + fxp * ca - fyp * sa, wy = s.y + fxp * sa + fyp * ca;
    const o = orbitPos(i, hx, hy, t);
    let x = wx, y = wy, rot = ang, hot = 1;
    if (phase === "align") {
      const k = Math.min(1, s.t / SHARDS.align);
      x = o.x + (wx - o.x) * k;
      y = o.y + (wy - o.y) * k;
      rot = o.rot + ((ang - o.rot + Math.PI * 3) % (Math.PI * 2) - Math.PI) * k;
      hot = k;
    } else if (phase === "return") {
      // drifting back into the ring, turning as they go
      const k = Math.min(1, s.t / SHARDS.back);
      const e = k * k * (3 - 2 * k);
      const spread = (1 - e) * 26;
      x = s.x + (o.x - s.x) * e + Math.cos(i * 1.7) * spread;
      y = s.y + (o.y - s.y) * e + Math.sin(i * 2.3) * spread;
      rot = ang + (o.rot - ang) * e + (1 - e) * t * 6;
      hot = 1 - e;
    } else {
      // in flight: crimson streaks behind each blade
      fx.lineStyle(2, LAVA, 0.45).lineBetween(x, y, x - ca * 38, y - sa * 38);
      fx.lineStyle(1, LAVA_HOT, 0.5).lineBetween(x, y, x - ca * 20, y - sa * 20);
    }
    paintShard(fx, SHARD_SHAPES[i], x, y, rot, 1, 1, hot);
  }
}

// ───────────────────────────── the obsidian formation (where the shards are found)
/**
 * A cluster of enormous obsidian blades jutting out of the rock by the path. When he passes it fractures:
 * `broken` 0 … 1 — cracks race through it, pieces break away and fly up to circle over his head.
 */
export function drawObsidian(g: G, x: number, y: number, t: number, broken: number, hx: number, hy: number) {
  const r = new Rng(4242);
  const blades: { bx: number; h: number; w: number; lean: number }[] = [];
  for (let i = 0; i < 6; i++) blades.push({ bx: x - 50 + i * 20 + r.range(-6, 6), h: r.range(60, 150) * (i === 2 || i === 3 ? 1.25 : 1), w: r.range(14, 26), lean: r.range(-0.35, 0.35) });
  const shake = broken > 0 && broken < 0.35 ? Math.sin(t * 80) * 2 : 0;
  for (let i = 0; i < blades.length; i++) {
    const b = blades[i];
    // each blade breaks off and flies to his head in turn
    const k = Math.max(0, Math.min(1, (broken - 0.3 - i * 0.06) / 0.35));
    if (k >= 1) continue;
    const e = k * k;
    const baseX = b.bx + shake, topX = b.bx + b.lean * b.h + shake;
    const ox = (hx - (baseX + topX) / 2) * e, oy = (hy - (y - b.h / 2)) * e;
    const sc = 1 - e * 0.85;
    const pts = [
      { x: baseX - b.w / 2, y },
      { x: topX - b.w * 0.15, y: y - b.h * 0.6 },
      { x: topX, y: y - b.h },
      { x: topX + b.w * 0.2, y: y - b.h * 0.7 },
      { x: baseX + b.w / 2, y },
    ].map((p) => ({ x: (baseX + topX) / 2 + (p.x - (baseX + topX) / 2) * sc + ox, y: y - b.h / 2 + (p.y - (y - b.h / 2)) * sc + oy }));
    g.fillStyle(0x08070b, 1 - e * 0.3).fillPoints(pts, true);
    g.lineStyle(1.4, 0x5a5468, 0.8).lineBetween(pts[1].x, pts[1].y, pts[2].x, pts[2].y);
    // crimson veins, brighter as it breaks
    const vein = 0.35 + 0.65 * Math.min(1, broken * 3);
    g.lineStyle(1.2, LAVA, vein).lineBetween((pts[0].x + pts[4].x) / 2, (pts[0].y + pts[4].y) / 2 - 6, pts[2].x * 0.6 + pts[0].x * 0.4, pts[2].y * 0.6 + pts[0].y * 0.4);
    if (broken > 0) g.lineStyle(1, LAVA_HOT, vein).lineBetween(pts[1].x, pts[1].y, pts[3].x, pts[3].y);
  }
  // the rock it grows from
  g.fillStyle(ROCK_DARK, 1).fillEllipse(x, y + 2, 140, 16);
  g.fillStyle(LAVA, 0.12 + 0.2 * Math.min(1, broken * 2)).fillEllipse(x, y - 4, 150, 26);
}

// ───────────────────────────── the end of the road
/**
 * The great rock formation the last stretch leads towards: a towering, jagged mass rising from the ground
 * ahead, veined with lava. Solid rock all the way across (no arch, gate or opening): the artwork supplied
 * for the end of the level takes over from here.
 */
export function drawEndMassif(g: G, x: number, gy: number, t: number) {
  const r = new Rng(9091);
  const W = 1300;
  const breathe = 0.75 + 0.25 * Math.sin(t * 1.4);
  // three overlapping masses, back to front: the back one paler (haze), the front one near-black — so it
  // reads as layered rock with depth, not one flat shape
  const masses = [
    { dx: -180, w: W * 0.8, h: 1050, fill: 0x2a3232, edge: 0x6e7a78, haze: 0.55 },
    { dx: 220, w: W * 0.7, h: 880, fill: 0x1c2222, edge: 0x5a6664, haze: 0.3 },
    { dx: 0, w: W * 0.75, h: 720, fill: 0x101313, edge: 0x4a5654, haze: 0 },
  ];
  for (const m of masses) {
    const cx = x + m.dx;
    const n = 16;
    const L: P[] = [], R: P[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const y = gy + 40 - u * (m.h + 40);
      const half = (m.w / 2) * (1 - u * 0.75) * (1 + 0.12 * Math.sin(u * 9 + m.dx));
      L.push({ x: cx - half + r.range(-14, 14), y });
      R.push({ x: cx + half + r.range(-14, 14), y });
    }
    const shape = [...L, ...R.reverse()];
    g.fillStyle(m.fill, 1).fillPoints(shape, true);
    R.reverse();
    // the shadowed flank
    const sh: P[] = [];
    for (let i = 0; i <= n; i++) sh.push({ x: L[i].x + (R[i].x - L[i].x) * (0.55 + 0.1 * Math.sin(i)), y: L[i].y });
    g.fillStyle(0x000000, 0.35).fillPoints([...sh, ...[...R].reverse()], true);
    // strata bands across it
    for (let i = 1; i < n; i += 1) {
      if (!r.chance(0.6)) continue;
      const a = L[i], b = R[i];
      g.lineStyle(r.range(1.5, 3.5), r.chance(0.3) ? m.edge : 0x050606, r.range(0.25, 0.55)).lineBetween(a.x + 6, a.y + r.range(-6, 6), b.x - 6, b.y + r.range(-6, 6));
    }
    // a slate-lit edge from above, the lava's red rim at its foot
    for (let i = n - 1; i > n * 0.3; i--) g.lineStyle(2, m.edge, 0.5).lineBetween(L[i].x + 2, L[i].y, L[i - 1].x + 2, L[i - 1].y);
    for (let i = 0; i < n * 0.35; i++) g.lineStyle(2.2, LAVA, 0.55 * breathe).lineBetween(R[i].x - 2, R[i].y, R[i + 1].x - 2, R[i + 1].y);
    if (m.haze > 0) g.fillStyle(0x55605b, m.haze * 0.4).fillPoints(shape.length ? [...L, ...[...R].reverse()] : shape, true);
  }
  // lava veins down the front mass, breathing
  for (let i = 0; i < 9; i++) {
    let vx = x - W * 0.3 + r.range(0, W * 0.6), vy = gy - r.range(150, 600);
    for (let k = 0; k < 8; k++) {
      const nx = vx + r.range(-14, 14), ny = vy + r.range(30, 70);
      if (ny > gy) break;
      crack(g, vx, vy, nx, ny, breathe * r.range(0.6, 1), 2.4);
      vx = nx;
      vy = ny;
    }
  }
  // molten light pooled at its foot
  g.fillStyle(LAVA, 0.25 * breathe).fillEllipse(x, gy, W * 0.9, 40);
}

// ───────────────────────────── the air: ash, embers off the lava, debris
interface Bit { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; kind: 0 | 1 | 2; rot: number }
/**
 * Lightweight particles: chips of rock and dust when stone breaks or slams, embers rising out of the lava
 * in the gaps, ash drifting down across the view. One pool, capped.
 */
export class RockFX {
  private bits: Bit[] = [];
  private ash: { x: number; y: number; s: number; v: number }[] = [];
  private emberT = 0;
  burst(x: number, y: number, n: number, power = 1, dust = true) {
    for (let i = 0; i < n && this.bits.length < 220; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = (120 + Math.random() * 260) * power;
      this.bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6 + Math.random() * 0.6, age: 0, size: 2 + Math.random() * 4 * power, kind: 0, rot: Math.random() * 6 });
    }
    if (dust) for (let i = 0; i < 4 && this.bits.length < 220; i++) this.bits.push({ x: x + (Math.random() - 0.5) * 30, y: y - 6, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, life: 0.9, age: 0, size: 14 + Math.random() * 12 * power, kind: 2, rot: 0 });
  }
  /** embers out of a lava gap between x0 and x1 */
  ember(x0: number, x1: number, y: number) {
    if (this.bits.length >= 220) return;
    this.bits.push({ x: x0 + Math.random() * (x1 - x0), y, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 90, life: 1.2 + Math.random() * 1.2, age: 0, size: 1.4 + Math.random() * 1.6, kind: 1, rot: 0 });
  }
  update(dt: number, view: { x0: number; x1: number; y0: number; y1: number }, gaps: { x0: number; x1: number; y: number }[]) {
    for (const b of this.bits) {
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 0) b.vy += 900 * dt;
      else if (b.kind === 1) {
        b.vx += Math.sin(b.age * 4 + b.y * 0.02) * 20 * dt;
        if (b.life === 0.9) b.vy += 500 * dt; // (splash droplets fall back; embers keep rising)
      }
      b.rot += dt * 8;
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
    this.emberT += dt;
    if (this.emberT > 0.06) {
      this.emberT = 0;
      for (const g of gaps) {
        if (Math.random() < 0.6) this.ember(g.x0, g.x1, g.y);
        // now and then a small splash: a few glowing droplets thrown up and falling back
        if (Math.random() < 0.012 && this.bits.length < 200) {
          const sx = g.x0 + Math.random() * (g.x1 - g.x0);
          for (let i = 0; i < 5; i++) this.bits.push({ x: sx, y: g.y + 40, vx: (Math.random() - 0.5) * 120, vy: -220 - Math.random() * 160, life: 0.9, age: 0, size: 2 + Math.random() * 2, kind: 1, rot: 0 });
        }
      }
    }
    // ash drifting down across the view
    const W = view.x1 - view.x0, H = view.y1 - view.y0;
    while (this.ash.length < 40) this.ash.push({ x: view.x0 + Math.random() * W, y: view.y0 + Math.random() * H, s: 1 + Math.random() * 1.8, v: 18 + Math.random() * 26 });
    for (const a of this.ash) {
      a.y += a.v * dt;
      a.x += (-14 + Math.sin(a.y * 0.03) * 10) * dt;
      if (a.y > view.y1 || a.x < view.x0 - 20 || a.x > view.x1 + 20) {
        a.y = view.y0 - 4;
        a.x = view.x0 + Math.random() * W;
      }
    }
  }
  draw(g: G) {
    for (const a of this.ash) g.fillStyle(0x9a908a, 0.45).fillRect(a.x, a.y, a.s, a.s);
    for (const b of this.bits) {
      const k = 1 - b.age / b.life;
      if (b.kind === 0) g.fillStyle(0x2a201e, k).fillTriangle(b.x - b.size, b.y, b.x, b.y - b.size, b.x + b.size * 0.8, b.y + b.size * 0.4);
      else if (b.kind === 1) g.fillStyle(k > 0.5 ? LAVA_HOT : LAVA, k).fillCircle(b.x, b.y, b.size);
      else g.fillStyle(0x5a4a44, 0.3 * k).fillCircle(b.x, b.y, b.size * (1.4 - k * 0.4));
    }
  }
  clear() {
    this.bits = [];
    this.ash = [];
  }
}

/** the lava pits between platforms: a breathing glow over each gap in view */
export function drawLavaGlow(fx: G, gaps: { x0: number; x1: number; y: number }[], t: number) {
  for (const g of gaps) {
    const w = g.x1 - g.x0;
    const b = 0.6 + 0.4 * Math.sin(t * 2.2 + g.x0 * 0.01);
    fx.fillStyle(LAVA, 0.12 * b).fillEllipse(g.x0 + w / 2, g.y + 30, w * 1.3, 90);
    fx.fillStyle(LAVA_HOT, 0.08 * b).fillEllipse(g.x0 + w / 2, g.y + 60, w * 0.8, 50);
    // the surface moving: bright currents drifting slowly across it
    for (let i = 0; i < 4; i++) {
      const y = g.y + 70 + i * 16;
      const len = 14 + ((i * 37) % 20);
      const x = g.x0 + (((t * (14 + i * 5) + i * 53) % (w + len)) - len);
      const x0 = Math.max(g.x0, x), x1 = Math.min(g.x1, x + len);
      if (x1 > x0) fx.lineStyle(2, LAVA_HOT, 0.55 * b).lineBetween(x0, y, x1, y + 1);
    }
  }
}
