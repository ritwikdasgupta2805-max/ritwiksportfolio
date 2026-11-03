/**
 * Animation: turns simulation state into rig poses. Everything here is visual
 * only; timing comes from the simulation so animation never disagrees with play.
 */
import { SLASH } from "../sim/config";
import type { EnemyState, PlayerState } from "../sim/sim";
import { BASE, lerpPose, type Pose } from "./rig";

const TAU = Math.PI * 2;
const P = (o: Partial<Pose>): Pose => ({ ...BASE, ...o });
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerpN = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOut = (k: number) => 1 - (1 - k) * (1 - k);

// ───────────────────────────── hero
export function heroRun(phase: number): Pose {
  const s = Math.sin(phase * TAU);
  const c = Math.cos(phase * TAU);
  return P({
    bob: 2.6 * (1 - Math.abs(s)) - 1,
    lean: 0.34 + 0.03 * Math.sin(phase * TAU * 2),
    head: -0.18,
    tF: 0.78 * s + 0.08,
    kF: 0.3 + 1.35 * Math.max(0, c) ** 1.3,
    tB: -0.78 * s + 0.08,
    kB: 0.3 + 1.35 * Math.max(0, -c) ** 1.3,
    // near arm pumps, far hand rides the hilt
    aF: -0.85 * s + 0.15,
    eF: 1.15 + 0.25 * s,
    aB: 0.55,
    eB: 1.75,
    flow: 1,
  });
}

export const heroIdle = (t: number): Pose =>
  P({
    bob: 1 + Math.sin(t * 2.1) * 0.7,
    lean: 0.06 + Math.sin(t * 2.1) * 0.012,
    head: -0.05,
    tF: 0.2, kF: 0.1, tB: -0.2, kB: 0.08,
    aF: 0.35, eF: 1.55, aB: -0.05, eB: 0.35,
    flow: 0.45 + Math.sin(t * 1.3) * 0.15,
  });

const CROUCH = P({ bob: 9, lean: 0.5, head: -0.2, tF: 0.95, kF: 1.7, tB: 0.25, kB: 1.4, aF: -0.9, eF: 0.6, aB: -1.1, eB: 0.6, flow: 0.9 });
const AIR_UP = P({ bob: -1, lean: 0.28, head: -0.15, tF: 1.35, kF: 2.0, tB: 0.15, kB: 1.55, aF: -0.5, eF: 1.1, aB: -1.3, eB: 0.5, flow: 1.25 });
const AIR_DOWN = P({ bob: 0, lean: 0.14, head: 0, tF: 0.65, kF: 0.55, tB: -0.35, kB: 0.75, aF: 1.5, eF: 0.4, aB: -1.5, eB: 0.35, flow: 1.4 });
const LAND = P({ bob: 8, lean: 0.42, head: -0.2, tF: 0.75, kF: 1.35, tB: -0.45, kB: 1.15, aF: 0.6, eF: 1.3, aB: -0.6, eB: 0.8, flow: 1 });

/** Upper-body override for a slash: two alternating cuts. */
function slashUpper(base: Pose, k: number, n: number): Pose {
  const o = { ...base, drawn: 1 };
  const e = easeOut(clamp01(k));
  if (n % 2 === 1) {
    // overhead diagonal cut: high-back → low-front
    o.sword = 3.7 - e * 3.1;
    o.aF = 2.9 - e * 2.2;
    o.eF = 0.5 - e * 0.4;
    o.lean = base.lean + 0.2 * e;
  } else {
    // rising cut: low-back → high-front
    o.sword = -0.6 + e * 3.0;
    o.aF = -0.4 + e * 2.3;
    o.eF = 0.3;
    o.lean = base.lean + 0.12 - 0.12 * e;
  }
  o.aB = 0.9;
  o.eB = 1.0;
  return o;
}

export interface HeroAnim {
  phase: number;
  /** seconds the sword stays out after a cut */
  swordOut: number;
}

export function heroPose(p: PlayerState, anim: HeroAnim, t: number, running: boolean): Pose {
  if (!p.alive) return heroDeath(p, t);
  let pose: Pose;
  if (!running) pose = heroIdle(t);
  else if (p.grounded) {
    pose = heroRun(anim.phase);
    if (p.groundT < 0.14 && p.landImpact > 400) pose = lerpPose(LAND, pose, ease(p.groundT / 0.14));
  } else if (p.airT < 0.08 && p.vy < 0) {
    pose = lerpPose(CROUCH, AIR_UP, p.airT / 0.08);
  } else {
    const k = clamp01((p.vy + 300) / 900);
    pose = lerpPose(AIR_UP, AIR_DOWN, ease(k));
  }
  if (p.throwT >= 0 && p.slashT < 0) {
    // a flat, snapping throw from the shoulder
    const k = Math.min(1, p.throwT / 0.12);
    pose = { ...pose, aF: lerpN(-1.4, 1.75, ease(k)), eF: lerpN(1.6, 0.05, k), lean: pose.lean + 0.1 * k };
  }
  if (p.slashT >= 0) {
    pose = slashUpper(pose, p.slashT / (SLASH.activeTo + 0.02), p.slashN);
  } else if (anim.swordOut > 0) {
    // guard for a beat, then sheathe
    pose = { ...pose, drawn: 1, sword: 1.0, aF: 0.75, eF: 0.55 };
  }
  return pose;
}

function heroDeath(p: PlayerState, t: number): Pose {
  const d = p.deadT;
  if (p.cause === "fall") {
    return P({
      bob: 0, lean: -0.3 + Math.sin(t * 3) * 0.2, head: 0.3,
      tF: 0.6 + Math.sin(t * 14) * 0.6, kF: 0.8, tB: -0.4 - Math.sin(t * 14) * 0.6, kB: 0.9,
      aF: 2.4 + Math.sin(t * 16) * 0.8, eF: 0.4, aB: -2.2 - Math.sin(t * 15) * 0.8, eB: 0.4, flow: 1.6,
    });
  }
  const recoil = P({ bob: 2, lean: -0.45, head: 0.4, tF: 0.4, kF: 0.4, tB: -0.5, kB: 0.6, aF: 2.0, eF: 0.4, aB: -1.6, eB: 0.6, flow: 1.3 });
  const kneel = P({ bob: 17, lean: 0.55, head: 0.5, tF: 1.5, kF: 2.6, tB: 0.2, kB: 2.4, aF: 0.4, eF: 0.4, aB: 0.2, eB: 0.4, flow: 0.6 });
  const fallen = P({ bob: 27, lean: 1.45, head: 0.2, tF: 1.6, kF: 1.2, tB: 1.3, kB: 1.0, aF: 1.9, eF: 0.3, aB: 1.6, eB: 0.4, flow: 0.4 });
  if (d < 0.22) return lerpPose(recoil, recoil, 0);
  if (d < 0.6) return lerpPose(recoil, kneel, ease((d - 0.22) / 0.38));
  return lerpPose(kneel, fallen, ease(clamp01((d - 0.9) / 0.35)));
}

// ───────────────────────────── enemies
export function enemyPose(e: EnemyState, t: number): Pose {
  if (e.phase === "dead") return enemyDeath(e);
  if (e.kind === "sword") {
    const ready = P({ bob: 6, lean: 0.14, tF: 0.5, kF: 0.75, tB: -0.45, kB: 0.55, aF: 0.95, eF: 0.55, aB: 0.85, eB: 0.75, sword: 2.15, drawn: 1, flow: 0.4 + Math.sin(t * 3 + e.id) * 0.1 });
    if (e.phase === "idle") return { ...ready, bob: ready.bob + Math.sin(t * 2 + e.id) * 0.6 };
    if (e.phase === "advance") {
      const ph = (t * 1.6 + e.id * 0.3) % 1;
      const s = Math.sin(ph * TAU);
      return { ...ready, tF: 0.38 + 0.35 * s, tB: -0.32 - 0.35 * s, kF: 0.55 + 0.4 * Math.max(0, Math.cos(ph * TAU)), kB: 0.45 + 0.4 * Math.max(0, -Math.cos(ph * TAU)), bob: 4 + Math.abs(s) * 1.5 };
    }
    const raised = { ...ready, lean: -0.08, aF: 2.95, eF: 0.25, aB: 2.75, eB: 0.35, sword: 3.35, bob: 3 };
    if (e.phase === "windup") return lerpPose(ready, raised, ease(clamp01(e.t / 0.18)));
    // strike
    const cut = { ...ready, lean: 0.45, aF: 1.0, eF: 0.1, aB: 0.9, eB: 0.2, sword: 0.55, bob: 7, tF: 0.8, kF: 1.0 };
    return lerpPose(raised, cut, ease(clamp01(e.t / 0.09)));
  }
  if (e.kind === "knife") {
    const crouch = P({ bob: 9, lean: 0.32, head: -0.1, tF: 0.75, kF: 1.35, tB: -0.45, kB: 1.1, aF: 0.6, eF: 0.8, aB: -0.4, eB: 0.6, flow: 0.6 + Math.sin(t * 4 + e.id) * 0.2 });
    if (e.phase === "windup") {
      const back = { ...crouch, aF: -2.75, eF: 0.55, aB: 1.3, eB: 0.2, lean: -0.08, bob: 4, tF: 0.9, kF: 1.1 };
      return lerpPose(crouch, back, ease(clamp01(e.t / 0.2)));
    }
    if (e.phase === "recover") {
      const thrown = { ...crouch, aF: 1.65, eF: 0.05, lean: 0.55 };
      return lerpPose(thrown, crouch, ease(clamp01((e.t - 0.25) / 0.5)));
    }
    return { ...crouch, bob: crouch.bob + Math.sin(t * 2.4 + e.id) * 0.8 };
  }
  // shuriken thrower (cloaked)
  const stand = P({ bob: 2, lean: 0.04, tF: 0.22, kF: 0.2, tB: -0.2, kB: 0.15, aF: 0.4, eF: 1.0, aB: -0.1, eB: 0.4, flow: 0.5 + Math.sin(t * 3 + e.id) * 0.2 });
  if (e.phase === "windup") {
    const back = { ...stand, aF: 3.25 + Math.sin(e.t * 18) * 0.35, eF: 0.9, aB: 1.1, eB: 0.3, lean: -0.2, bob: 0 };
    return lerpPose(stand, back, ease(clamp01(e.t / 0.2)));
  }
  if (e.phase === "done" && e.thrown > 0 && e.t < 0.6) {
    const thrown = { ...stand, aF: 1.25, eF: 0.15, lean: 0.35 };
    return lerpPose(thrown, stand, ease(clamp01((e.t - 0.2) / 0.4)));
  }
  return { ...stand, bob: stand.bob + Math.sin(t * 2 + e.id) * 0.6 };
}

function enemyDeath(e: EnemyState): Pose {
  const d = e.deadT;
  const hit = P({ bob: 3, lean: -0.4, head: 0.4, tF: 0.3, kF: 0.5, tB: -0.4, kB: 0.6, aF: 1.6, eF: 0.4, aB: -1.4, eB: 0.4, drawn: e.kind === "sword" ? 1 : 0, sword: 2.6, flow: 1 });
  const kneel = P({ bob: 17, lean: 0.6, head: 0.6, tF: 1.5, kF: 2.6, tB: 0.2, kB: 2.4, aF: 0.3, eF: 0.3, aB: 0.2, eB: 0.4, drawn: 0, flow: 0.5 });
  const down = P({ bob: 27, lean: 1.5, head: 0.3, tF: 1.6, kF: 1.2, tB: 1.3, kB: 1.0, aF: 1.8, eF: 0.3, aB: 1.6, eB: 0.4, drawn: 0, flow: 0.3 });
  if (d < 0.12) return hit;
  if (d < 0.42) return lerpPose(hit, kneel, ease((d - 0.12) / 0.3));
  return lerpPose(kneel, down, ease(clamp01((d - 0.5) / 0.3)));
}
