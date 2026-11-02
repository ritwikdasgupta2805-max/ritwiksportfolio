/**
 * Skeletal silhouette rig. Characters are drawn every frame from a pose (joint
 * angles), so animation blends smoothly between run, jump, slash and death.
 *
 * Angle convention for limbs: 0 points straight down, positive swings forward
 * (towards the direction the character faces). Origin is the feet; y grows down.
 */
import * as Phaser from "phaser";

export interface Pose {
  /** hip height offset (positive = lower / crouched) */
  bob: number;
  /** torso lean, positive = forward */
  lean: number;
  head: number;
  /** front (near) and back (far) thigh angle + knee bend */
  tF: number;
  kF: number;
  tB: number;
  kB: number;
  /** near / far upper-arm angle + elbow bend */
  aF: number;
  eF: number;
  aB: number;
  eB: number;
  /** blade angle (same convention as limbs) when drawn */
  sword: number;
  /** 0 = sheathed, 1 = in hand */
  drawn: number;
  /** cloth trailing amount (sleeves, ribbon) */
  flow: number;
}

export const POSE_KEYS: (keyof Pose)[] = ["bob", "lean", "head", "tF", "kF", "tB", "kB", "aF", "eF", "aB", "eB", "sword", "drawn", "flow"];

export function lerpPose(a: Pose, b: Pose, k: number): Pose {
  const o = {} as Pose;
  for (const key of POSE_KEYS) o[key] = a[key] + (b[key] - a[key]) * k;
  return o;
}

export const BASE: Pose = { bob: 0, lean: 0.05, head: 0, tF: 0.08, kF: 0.1, tB: -0.08, kB: 0.1, aF: 0.3, eF: 0.9, aB: -0.1, eB: 0.6, sword: 1.2, drawn: 0, flow: 0.3 };

export type Costume = "ronin" | "bandit" | "shinobi" | "cloak";

export interface RigStyle {
  costume: Costume;
  ink: number;
  /** far-side limbs, a touch lighter so legs and arms read */
  far: number;
  accent: number;
  steel: number;
  edge: number;
  /** red eye glint (enemies) */
  eye?: number;
}

const L = { thigh: 18, shin: 18, torso: 24, neck: 9, upper: 13, fore: 12, blade: 46, grip: 10 };

type V = { x: number; y: number };
const dir = (a: number): V => ({ x: Math.sin(a), y: Math.cos(a) });
const add = (p: V, d: V, len: number): V => ({ x: p.x + d.x * len, y: p.y + d.y * len });

interface Joints {
  hip: V;
  neck: V;
  shoulder: V;
  headC: V;
  kneeF: V;
  footF: V;
  kneeB: V;
  footB: V;
  elbowF: V;
  handF: V;
  elbowB: V;
  handB: V;
}

export function solveJoints(p: Pose): Joints {
  const hip = { x: 0, y: -(L.thigh + L.shin) + p.bob };
  const up = { x: Math.sin(p.lean), y: -Math.cos(p.lean) };
  const neck = add(hip, up, L.torso);
  const shoulder = add(hip, up, L.torso - 3);
  const headC = add(neck, { x: Math.sin(p.lean + p.head), y: -Math.cos(p.lean + p.head) }, 7);
  const kneeF = add(hip, dir(p.tF), L.thigh);
  const footF = add(kneeF, dir(p.tF - p.kF), L.shin);
  const kneeB = add(hip, dir(p.tB), L.thigh);
  const footB = add(kneeB, dir(p.tB - p.kB), L.shin);
  const elbowF = add(shoulder, dir(p.aF), L.upper);
  const handF = add(elbowF, dir(p.aF + p.eF), L.fore);
  const elbowB = add(shoulder, dir(p.aB), L.upper);
  const handB = add(elbowB, dir(p.aB + p.eB), L.fore);
  return { hip, neck, shoulder, headC, kneeF, footF, kneeB, footB, elbowF, handF, elbowB, handB };
}

/** World-space tip and base of the drawn blade (for slash trails). */
export function bladeSegment(p: Pose, x: number, y: number, flip: boolean, scale = 1) {
  const j = solveJoints(p);
  const d = dir(p.sword);
  const base = { x: j.handF.x, y: j.handF.y };
  const tip = add(base, d, L.blade);
  const s = flip ? -1 : 1;
  return {
    base: { x: x + base.x * s * scale, y: y + base.y * scale },
    tip: { x: x + tip.x * s * scale, y: y + tip.y * scale },
  };
}

/**
 * Draws a character. `t` drives secondary motion (ribbon, sleeves).
 */
export function drawRig(
  g: Phaser.GameObjects.Graphics,
  pose: Pose,
  x: number,
  y: number,
  style: RigStyle,
  opts: { flip?: boolean; t: number; scale?: number; alpha?: number; held?: "knife" | "star" | null },
) {
  const flip = !!opts.flip;
  const sc = opts.scale ?? 1;
  const a = opts.alpha ?? 1;
  const sx = flip ? -sc : sc;
  const T = (p: V) => ({ x: x + p.x * sx, y: y + p.y * sc });
  const j = solveJoints(pose);
  const t = opts.t;

  const poly = (pts: V[], color: number, alpha = a) => {
    g.fillStyle(color, alpha);
    g.fillPoints(pts.map(T), true);
  };
  const circle = (c: V, r: number, color: number, alpha = a) => {
    g.fillStyle(color, alpha);
    const p = T(c);
    g.fillCircle(p.x, p.y, r * sc);
  };
  const line = (p1: V, p2: V, w: number, color: number, alpha = a) => {
    g.lineStyle(w * sc, color, alpha);
    const A = T(p1), B = T(p2);
    g.lineBetween(A.x, A.y, B.x, B.y);
  };
  /** tapered limb segment; `cap` rounds the far end (joints), hems stay square */
  const limb = (p1: V, p2: V, w1: number, w2: number, color: number, cap = true) => {
    const dx = p2.x - p1.x, dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    poly(
      [
        { x: p1.x + nx * w1, y: p1.y + ny * w1 },
        { x: p2.x + nx * w2, y: p2.y + ny * w2 },
        { x: p2.x - nx * w2, y: p2.y - ny * w2 },
        { x: p1.x - nx * w1, y: p1.y - ny * w1 },
      ],
      color,
    );
    if (cap) circle(p2, w2 * 0.95, color);
  };

  const ink = style.ink;
  const far = style.far;
  const loose = style.costume === "ronin" || style.costume === "bandit";
  const legW = loose ? [4.4, 4.6, 6.2] : [4.2, 3.8, 3.4];

  // ── far arm + sleeve
  const sleeve = (sh: V, el: V, color: number, k: number) => {
    const trail = { x: el.x - 9 * pose.flow - 3, y: el.y + 5 + Math.sin(t * 9 + k) * 1.5 * pose.flow };
    poly([{ x: sh.x - 4, y: sh.y - 2 }, { x: sh.x + 4, y: sh.y + 1 }, { x: el.x + 3, y: el.y + 2 }, trail], color);
  };
  limb(j.shoulder, j.elbowB, 3.4, 3, far);
  limb(j.elbowB, j.handB, 3, 2.4, far);
  if (style.costume !== "shinobi") sleeve(j.shoulder, j.elbowB, far, 1);

  // ── far leg
  limb(j.hip, j.kneeB, legW[0], legW[1], far);
  limb(j.kneeB, j.footB, legW[1], legW[2], far, false);
  poly([{ x: j.footB.x - 2.5, y: j.footB.y - 2 }, { x: j.footB.x + 6.5, y: j.footB.y }, { x: j.footB.x + 6, y: j.footB.y + 1.8 }, { x: j.footB.x - 2.5, y: j.footB.y + 1.8 }], far);

  // ── scabbard (hero)
  if (style.costume === "ronin") {
    const sayaA = { x: j.hip.x + 7, y: j.hip.y - 3 };
    const back = { x: -Math.cos(0.42), y: Math.sin(0.42) };
    line(sayaA, add(sayaA, back, 38), 3, ink);
    if (pose.drawn < 0.5) {
      // hilt forward of the hip
      const hiltEnd = add(sayaA, { x: -back.x, y: -back.y }, 11);
      line(sayaA, hiltEnd, 3.4, ink);
      line({ x: sayaA.x + 1, y: sayaA.y - 3 }, { x: sayaA.x + 1, y: sayaA.y + 3 }, 2, style.accent);
    }
  }

  // ── torso
  const up = { x: Math.sin(pose.lean), y: -Math.cos(pose.lean) };
  const side = { x: Math.cos(pose.lean), y: Math.sin(pose.lean) };
  const waistW = style.costume === "shinobi" ? 6 : 7.5;
  const shW = style.costume === "shinobi" ? 7.5 : 9;
  poly(
    [
      add(j.hip, side, -waistW),
      add(j.hip, side, waistW),
      add(add(j.shoulder, side, shW), up, 2),
      add(add(j.shoulder, side, -shW), up, 2),
    ],
    ink,
  );

  // hakama / skirt panel over the hips
  if (loose) {
    const kneeMid = { x: (j.kneeF.x + j.kneeB.x) / 2, y: (j.kneeF.y + j.kneeB.y) / 2 };
    poly(
      [add(j.hip, side, -7), add(j.hip, side, 7), { x: kneeMid.x + 6 + pose.flow, y: kneeMid.y - 2 }, { x: kneeMid.x - 7 - pose.flow * 2, y: kneeMid.y - 1 }],
      ink,
    );
  }
  if (style.costume === "cloak") {
    // straw cape: a ragged triangle over the back
    const pts: V[] = [add(j.shoulder, side, -9), add(j.shoulder, side, 7)];
    const base = { x: j.hip.x - 4 - pose.flow * 4, y: j.hip.y + 14 };
    for (let i = 0; i <= 6; i++) {
      const k = i / 6;
      pts.push({ x: base.x + 16 - k * 30 + (i % 2) * 2, y: base.y + (i % 2 ? -4 : 2) + Math.sin(t * 6 + i) * 0.8 });
    }
    poly(pts, ink);
  }
  // sash
  line(add(add(j.hip, up, 4), side, -7.5), add(add(j.hip, up, 4), side, 7.5), 3, style.costume === "ronin" ? ink : style.accent);

  // ── head
  circle(j.headC, 6.6, ink);
  if (style.costume === "ronin") {
    // topknot + tie + flowing ribbon
    const knot = add(j.headC, { x: Math.sin(pose.lean + pose.head - 0.5), y: -Math.cos(pose.lean + pose.head - 0.5) }, 7);
    poly([add(knot, side, -4), add(knot, up, 4.5), add(knot, side, 3.5), add(knot, up, -2)], ink);
    const pts: V[] = [];
    for (let i = 0; i <= 7; i++) {
      const k = i / 7;
      pts.push({ x: knot.x - 2 - k * (16 + 12 * pose.flow), y: knot.y + 1 + k * 6 * (1 - pose.flow * 0.6) + Math.sin(t * 11 - i * 0.9) * k * 3 * pose.flow });
    }
    const top = pts.map((p, i) => ({ x: p.x, y: p.y - 1.4 * (1 - i / 8) }));
    const bot = pts.map((p, i) => ({ x: p.x, y: p.y + 1.4 * (1 - i / 8) })).reverse();
    poly([...top, ...bot], ink);
  } else if (style.costume === "bandit") {
    // kasa: a wide conical straw hat
    const c = j.headC;
    poly([{ x: c.x - 17, y: c.y - 1 }, { x: c.x + 1, y: c.y - 11 }, { x: c.x + 17, y: c.y - 1 }, { x: c.x, y: c.y + 1 }], ink);
  } else if (style.costume === "shinobi") {
    const c = j.headC;
    poly([{ x: c.x - 4, y: c.y - 6 }, { x: c.x - 13 - pose.flow * 5, y: c.y - 2 + Math.sin(t * 12) * 2 }, { x: c.x - 3, y: c.y + 1 }], ink);
    line({ x: c.x - 4, y: c.y - 2 }, { x: c.x - 15 - pose.flow * 6, y: c.y + 2 + Math.sin(t * 13 + 1) * 3 }, 1.6, style.accent);
  } else if (style.costume === "cloak") {
    const c = j.headC;
    poly([{ x: c.x - 9, y: c.y - 3 }, { x: c.x - 1, y: c.y - 13 }, { x: c.x + 8, y: c.y - 3 }], ink);
  }
  if (style.eye !== undefined) {
    const e = { x: j.headC.x + 3, y: j.headC.y - 0.5 };
    line({ x: e.x - 1.6, y: e.y }, { x: e.x + 2.2, y: e.y - 0.6 }, 1.6, style.eye);
  }

  // ── near leg
  limb(j.hip, j.kneeF, legW[0], legW[1], ink);
  limb(j.kneeF, j.footF, legW[1], legW[2], ink, false);
  poly([{ x: j.footF.x - 2.5, y: j.footF.y - 2 }, { x: j.footF.x + 6.5, y: j.footF.y }, { x: j.footF.x + 6, y: j.footF.y + 1.8 }, { x: j.footF.x - 2.5, y: j.footF.y + 1.8 }], ink);

  // ── near arm + sleeve
  limb(j.shoulder, j.elbowF, 3.6, 3.1, ink);
  limb(j.elbowF, j.handF, 3.1, 2.6, ink);
  if (style.costume !== "shinobi") sleeve(j.shoulder, j.elbowF, ink, 2);

  // ── a throwing weapon held ready, so the enemy type reads before it attacks
  if (opts.held === "knife") {
    const d = dir(pose.aF + pose.eF + 0.4);
    const tip = add(j.handF, d, 13);
    line(j.handF, tip, 2.4, style.steel);
    line(add(j.handF, d, 3), tip, 0.8, style.edge, a * 0.9);
    line(j.handF, add(j.handF, d, -4), 3, ink);
  } else if (opts.held === "star") {
    const c = add(j.handF, dir(pose.aF + pose.eF), 3);
    const rot = t * 9;
    const pts: V[] = [];
    for (let i = 0; i < 8; i++) {
      const ang = rot + (i * Math.PI) / 4;
      const rr = i % 2 ? 2.4 : 6.5;
      pts.push({ x: c.x + Math.cos(ang) * rr, y: c.y + Math.sin(ang) * rr });
    }
    poly(pts, style.steel);
    circle(c, 1.4, style.edge);
  }
  // spare blades on the belt (knife thrower) / a short sword at the hip (swordsman)
  if (style.costume === "shinobi") {
    for (let k = 0; k < 3; k++) {
      const b0 = add(add(j.hip, up, 2 + k * 3.2), side, 3);
      line(b0, add(b0, side, 7), 1.4, style.steel);
    }
  } else if (style.costume === "bandit" && pose.drawn >= 0.5) {
    const h0 = add(add(j.hip, up, 3), side, 6);
    line(h0, add(h0, { x: -Math.cos(0.5), y: Math.sin(0.5) }, 24), 2.6, ink);
  }

  // ── blade in hand
  if (pose.drawn >= 0.5) {
    const d = dir(pose.sword);
    const base = j.handF;
    const tip = add(base, d, L.blade * (style.costume === "ronin" ? 1 : 0.95));
    const grip = add(base, d, -L.grip);
    line(grip, base, 3.4, ink);
    const n = { x: -d.y, y: d.x };
    line(add(base, n, -3.5), add(base, n, 3.5), 2.2, style.accent);
    // slightly curved blade: two segments
    const mid = add(add(base, d, L.blade * 0.5), n, -1.2);
    line(base, mid, 2.6, style.steel);
    line(mid, tip, 2.2, style.steel);
    line(add(base, n, -0.7), add(mid, n, -0.7), 0.9, style.edge, a * 0.9);
    line(add(mid, n, -0.7), tip, 0.8, style.edge, a * 0.9);
  }
}

/** Throwing knife / shuriken thrower's held weapon glint. */
export function drawGlint(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, alpha: number) {
  g.fillStyle(color, alpha);
  g.fillPoints(
    [
      { x, y: y - r },
      { x: x + r * 0.22, y: y - r * 0.22 },
      { x: x + r, y },
      { x: x + r * 0.22, y: y + r * 0.22 },
      { x, y: y + r },
      { x: x - r * 0.22, y: y + r * 0.22 },
      { x: x - r, y },
      { x: x - r * 0.22, y: y - r * 0.22 },
    ],
    true,
  );
}
