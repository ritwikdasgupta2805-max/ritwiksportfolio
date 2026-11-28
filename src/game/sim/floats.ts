/**
 * Floating platforms (Level 7, the Spirit Realm): rocks hanging over the abyss that wobble, swing, drift, sink,
 * and lean under Kage's weight.
 *
 * Everything here is deterministic. A rock's pose is a function of the level clock τ (sim time since the clock
 * was last set) plus a small reactive state (lean, dip, sinking) that lives in the sim state and is cloned with
 * it, so the solver, replays and respawns all see the same rock in the same place. The renderer draws each rock
 * with exactly this pose, so what is seen is what is stood on.
 *
 * Angles are in degrees, + = the right side lower (y grows downward). Distances are world units.
 */
import { ROCK_ART } from "./rockArt7";

/** an oscillation: amp (deg for angles, units for drift), period (s), phase (0…1 of a cycle) */
export interface Osc {
  amp: number;
  period: number;
  phase: number;
}

export interface FloatDef {
  id: number;
  /** ROCK_ART key */
  rock: string;
  /** world units per sprite pixel */
  scale: number;
  /** rest centre of the landing line */
  x: number;
  y: number;
  /** rest angle of the landing line (deg) */
  tilt: number;
  /** gentle wobble and a larger swing about its centre */
  wob?: Osc;
  swing?: Osc;
  /** drift along x and y */
  dx?: Osc;
  dy?: Osc;
  /** how far (deg) his weight leans it when he stands at its very edge; the landing kicks it the same way */
  weight?: number;
  /** once landed on: it trembles for `delay` s, then sinks at `speed` units/s (and keeps going) */
  sink?: { delay: number; speed: number };
  /** a checkpoint: a death beyond it starts again here; checkT: the level clock at its respawn point */
  check?: boolean;
  checkT?: number;
}

/** the reactive part of a rock's pose (cloned with the sim state) */
export interface FloatState {
  /** lean (deg) and its rate */
  a: number;
  v: number;
  /** dip under his weight (units) and its rate */
  d: number;
  dv: number;
  /** seconds since he first landed on it (0: never); how far it has sunk */
  on: number;
  sink: number;
}

export const newFloatState = (): FloatState => ({ a: 0, v: 0, d: 0, dv: 0, on: 0, sink: 0 });

export interface Pose {
  cx: number;
  cy: number;
  /** radians */
  a: number;
  /** half the landing surface's width */
  half: number;
  /** drift velocity (he rides it) */
  vx: number;
  vy: number;
}

const TAU = Math.PI * 2;
const osc = (o: Osc | undefined, t: number) => (o ? o.amp * Math.sin(TAU * (t / o.period + o.phase)) : 0);
const oscV = (o: Osc | undefined, t: number) => (o ? ((o.amp * TAU) / o.period) * Math.cos(TAU * (t / o.period + o.phase)) : 0);

/** half the usable landing width (the very rim is left off: no landing on a pixel of edge) */
export function floatHalf(d: FloatDef) {
  const r = ROCK_ART[d.rock];
  return ((r.rx - r.lx) / 2) * d.scale * 0.92;
}
/** how deep its body goes below the landing line (its sides are solid that far down) */
export function floatDepth(d: FloatDef) {
  const r = ROCK_ART[d.rock];
  return Math.max(40, (r.h - r.icpt - r.inset) * d.scale * 0.55);
}

export function floatPose(d: FloatDef, s: FloatState, t: number): Pose {
  let deg = d.tilt + osc(d.wob, t) + osc(d.swing, t) + s.a;
  // the warning before it sinks: a fine tremble, then the slow fall
  if (d.sink && s.on > 0 && s.on < d.sink.delay) deg += 0.9 * Math.sin(s.on * 48);
  return {
    cx: d.x + osc(d.dx, t),
    cy: d.y + osc(d.dy, t) + s.d + s.sink,
    a: (deg * Math.PI) / 180,
    half: floatHalf(d),
    vx: oscV(d.dx, t),
    vy: oscV(d.dy, t) + (d.sink && s.on >= d.sink.delay ? d.sink.speed : 0),
  };
}

/** the surface height at x, or undefined if x is off the rock (margin: feet half over the rim still stand) */
export function surfaceY(p: Pose, x: number, margin = 0) {
  const hw = p.half * Math.cos(p.a);
  const dx = x - p.cx;
  if (dx < -hw - margin || dx > hw + margin) return undefined;
  const k = Math.max(-hw, Math.min(hw, dx));
  return p.cy + Math.tan(p.a) * k;
}

/** the lean/dip spring: a little under-damped, so a landing reads as a sway that settles in about a second */
const LEAN_K = 26, LEAN_C = 4.2, DIP_K = 60, DIP_C = 9;

/** advance a rock's reactive state; `lever`: where he stands on it (-1 left rim … 1 right rim), or null if not on it */
export function stepFloat(d: FloatDef, s: FloatState, lever: number | null, dt: number) {
  const w = d.weight ?? 0;
  const aT = lever === null ? 0 : w * lever;
  s.v += (LEAN_K * (aT - s.a) - LEAN_C * s.v) * dt;
  s.a += s.v * dt;
  const dT = lever === null || !w ? 0 : 3;
  s.dv += (DIP_K * (dT - s.d) - DIP_C * s.dv) * dt;
  s.d += s.dv * dt;
  if (d.sink && (s.on > 0 || lever !== null)) {
    s.on += dt;
    if (s.on >= d.sink.delay) s.sink += d.sink.speed * dt;
  }
}

/** the landing: the rock takes his weight where he lands (impact: his fall speed) */
export function landOnFloat(d: FloatDef, s: FloatState, lever: number, impact: number) {
  const w = d.weight ?? 0;
  if (!w) return;
  const k = Math.min(1.4, impact / 900);
  s.v += w * 7 * k * (0.35 + 0.65 * lever);
  s.dv += 34 * k;
}
