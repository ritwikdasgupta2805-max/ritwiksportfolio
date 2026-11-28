/**
 * Poses for the whole cast, as targets for CharacterView. Locomotion leaves the
 * legs to the ground-planted gait ("gait"); leaps, slides, falls and kneels
 * take the legs over ("pose"). Attacks have anticipation, a held action pose and
 * a recovery, and run on ones; locomotion runs on twos.
 */
import { attackOf, type BossState } from "../sim/boss";
import { SLASH, WEAPON } from "../sim/config";
import type { EnemyState, PlayerState } from "../sim/sim";
import { BASE_POSE, type RigPose } from "./character";

export interface PoseOut {
  pose: RigPose;
  legs: "gait" | "pose";
  ones: boolean;
  rate?: number;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (k: number) => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};
const easeOut = (k: number) => 1 - (1 - clamp01(k)) ** 2;
const P = (o: Partial<RigPose>): RigPose => ({ ...BASE_POSE, ...o });
const gait = (pose: RigPose, ones = false, rate?: number): PoseOut => ({ pose, legs: "gait", ones, rate });
const legs = (pose: RigPose, rate?: number): PoseOut => ({ pose, legs: "pose", ones: true, rate });

// ───────────────────────────── shared bodies
/** running upper body: arms pump with the steps, weapon trailing */
const runUpper = (o: Partial<RigPose> = {}) => P({ lean: 0.3, head: -0.05, upperF: 10, foreF: 70, upperB: 10, foreB: 75, armSwing: 38, weapon: Math.PI - 0.55, twoHand: 0, ...o });
/**
 * The hero's sprint (after a ninja run sequence): driven forward from the hips, chest low, eyes up and
 * ahead, a hard bent-elbow arm pump (front fist punching forward at chest height, the back arm thrown
 * well behind), the blade streaming back.
 */
const heroRunUpper = (t: number) => P({ lean: 0.62, crouch: 5, head: -0.34, upperF: 18, foreF: 100, upperB: 18, foreB: 96, armSwing: 54, weapon: Math.PI - 0.32, twoHand: 0, bob: 0 });
const airUp = (o: Partial<RigPose> = {}) => P({ lean: 0.2, thighF: 80, shinF: -15, thighB: 15, shinB: -75, upperF: 70, foreF: 140, upperB: -30, foreB: 10, twoHand: 0, ...o });
const airDown = (o: Partial<RigPose> = {}) => P({ lean: 0.1, thighF: 45, shinF: 15, thighB: -20, shinB: -35, upperF: 110, foreF: 150, upperB: -60, foreB: -20, twoHand: 0, ...o });

// ───────────────────────────── hero
export interface HeroAnimState {
  /** seconds the blade stays out in guard after a cut */
  guard: number;
}

export function heroFrame(p: PlayerState, a: HeroAnimState, t: number, running: boolean, tired = 0): PoseOut & { grounded: boolean } {
  const out = (o: PoseOut) => ({ ...o, grounded: p.grounded && p.alive });
  if (!p.alive) return out(heroDeath(p, t));
  let base: PoseOut;
  if (tired > 0 && p.grounded) {
    // spent after the duel: shoulders dropped, head hanging, the blade trailing low in a loose hand
    base = gait(P({ lean: 0.18 + 0.14 * tired, head: 0.32 * tired, crouch: 3 * tired, upperF: 4, foreF: 12, upperB: -4, foreB: 8, armSwing: 9, weapon: Math.PI / 2 + 0.45, twoHand: 0, bob: Math.sin(t * 2.4) * 0.8 }));
  } else if (!running) base = gait(P({ lean: 0.05, head: Math.sin(t * 1.3) * 0.04, upperF: 30, foreF: 95, upperB: 15, foreB: 70, weapon: Math.PI - 0.9, twoHand: 0, bob: Math.sin(t * 2) * 0.5 }));
  else if (p.grounded) {
    base = gait(heroRunUpper(t));
    // landing: absorb the drop
    if (p.groundT < 0.16 && p.landImpact > 450) base.pose.crouch = 7 * (1 - p.groundT / 0.16);
  } else {
    const k = clamp01((p.vy + 400) / 1000);
    base = legs({ ...lerpPose(airUp(), airDown(), ease(k)), weapon: Math.PI - 0.7 });
  }
  const pose = base.pose;
  // the slash: two alternating cuts, held at full extension for a beat
  if (p.slashT >= 0) {
    const k = easeOut(p.slashT / (SLASH.activeTo + 0.02));
    if (p.slashN % 2 === 1) {
      // high diagonal: blade from over the shoulder down across the front
      pose.upperF = lerp(170, 70, k);
      pose.foreF = lerp(210, 80, k);
      pose.weapon = lerp(-2.4, 0.7, k);
      pose.lean = pose.lean + 0.25 * k;
    } else {
      // rising cut: from low behind up through the front
      pose.upperF = lerp(-20, 140, k);
      pose.foreF = lerp(20, 160, k);
      pose.weapon = lerp(2.2, -1.2, k);
      pose.lean = pose.lean + 0.1;
    }
    pose.upperB = 30;
    pose.foreB = 60;
    pose.armSwing = 0;
    pose.twoHand = 0;
    return out({ ...base, ones: true, rate: 60 });
  }
  if (a.guard > 0) {
    pose.upperF = 55;
    pose.foreF = 70;
    pose.weapon = -0.35;
    pose.twoHand = 0.8;
    pose.armSwing = 4;
  }
  if (p.throwT >= 0) {
    const k = clamp01(p.throwT / 0.12);
    pose.upperF = lerp(-60, 95, ease(k));
    pose.foreF = lerp(-10, 92, k);
    pose.armSwing = 0;
    pose.lean += 0.12 * k;
    return out({ ...base, ones: true, rate: 50 });
  }
  if (p.act) {
    const act = p.act;
    pose.weaponVis = 0;
    pose.armSwing = 0;
    if (act.kind === "naginata") {
      const k = clamp01(act.t / WEAPON.naginata.activeTo);
      pose.upperF = lerp(160, 60, ease(k));
      pose.foreF = lerp(150, 70, ease(k));
      pose.upperB = lerp(120, 40, ease(k));
      pose.foreB = lerp(120, 50, ease(k));
      pose.lean += 0.15 * k;
    } else {
      const O = WEAPON.odachi;
      const raise = clamp01(act.t / O.activeFrom);
      const k = clamp01((act.t - O.activeFrom) / (O.activeTo - O.activeFrom));
      pose.upperF = act.t < O.activeFrom ? lerp(30, 175, ease(raise)) : lerp(175, 75, ease(k));
      pose.foreF = act.t < O.activeFrom ? lerp(70, 190, ease(raise)) : lerp(190, 85, ease(k));
      pose.upperB = pose.upperF - 10;
      pose.foreB = pose.foreF - 10;
      pose.lean = act.t < O.activeFrom ? -0.1 * raise : 0.45 * k;
      pose.crouch = 6 * k;
    }
    return out({ ...base, ones: true, rate: 40 });
  }
  return out(base);
}

function heroDeath(p: PlayerState, t: number): PoseOut {
  const d = p.deadT;
  if (p.cause === "fall") {
    return legs(P({ lean: -0.3 + Math.sin(t * 3) * 0.2, head: 0.3, thighF: 40 + Math.sin(t * 14) * 30, shinF: 20, thighB: -30 - Math.sin(t * 14) * 30, shinB: -40, upperF: 150 + Math.sin(t * 16) * 40, foreF: 170, upperB: -130, foreB: -100, weapon: 0.8, twoHand: 0 }));
  }
  const recoil = P({ lean: -0.45, head: 0.4, thighF: 25, shinF: 20, thighB: -30, shinB: -40, upperF: 120, foreF: 150, upperB: -90, foreB: -60, weapon: -1.5, twoHand: 0 });
  const kneel = P({ crouch: 18, lean: 0.55, head: 0.5, thighF: 80, shinF: -10, thighB: 10, shinB: -95, upperF: 20, foreF: 30, upperB: 10, foreB: 20, weapon: 1.4, twoHand: 0 });
  const down = P({ crouch: 32, lean: 1.4, head: 0.3, thighF: 90, shinF: 60, thighB: 75, shinB: 40, upperF: 100, foreF: 110, upperB: 80, foreB: 90, weapon: 1.5, twoHand: 0 });
  if (d < 0.22) return legs(recoil, 30);
  if (d < 0.6) return legs(lerpPose(recoil, kneel, ease((d - 0.22) / 0.38)), 30);
  return legs(lerpPose(kneel, down, ease((d - 0.9) / 0.35)), 30);
}

export function lerpPose(a: RigPose, b: RigPose, k: number): RigPose {
  const o = { ...a };
  for (const key of Object.keys(a) as (keyof RigPose)[]) o[key] = lerp(a[key], b[key], k);
  return o;
}

// ───────────────────────────── ordinary enemies
export function enemyFrame(e: EnemyState, t: number): PoseOut {
  if (e.phase === "dead") return enemyDeath(e);
  const breathe = Math.sin(t * 2.2 + e.id) * 0.03;
  if (e.kind === "sword") {
    const ready = P({ crouch: 4, lean: 0.15 + breathe, upperF: 55, foreF: 80, upperB: 40, foreB: 80, weapon: -0.55, twoHand: 1 });
    if (e.phase === "idle") return gait(ready);
    if (e.phase === "advance") return gait({ ...ready, armSwing: 8 });
    // anticipation: the blade goes high and back, the body coils — then the cut
    const raised = { ...ready, lean: -0.15, crouch: 2, upperF: 170, foreF: 200, upperB: 160, foreB: 190, weapon: -2.5 };
    if (e.phase === "windup") return gait(lerpPose(ready, raised, ease(e.t / 0.16)), true, 30);
    const cut = { ...ready, lean: 0.55, crouch: 8, upperF: 85, foreF: 85, upperB: 80, foreB: 85, weapon: 0.65 };
    return gait(lerpPose(raised, cut, ease(e.t / 0.08)), true, 60);
  }
  if (e.kind === "knife") {
    const crouch = P({ crouch: 12, lean: 0.35 + breathe, head: -0.1, upperF: 40, foreF: 90, upperB: -10, foreB: 40, weapon: 0.3, weaponB: 0.4, twoHand: 0 });
    if (e.phase === "windup") {
      const back = { ...crouch, upperF: -130, foreF: -100, lean: -0.1, crouch: 6, upperB: 70, foreB: 70 };
      return gait(lerpPose(crouch, back, ease(e.t / 0.2)), true, 30);
    }
    if (e.phase === "recover") {
      const thrown = { ...crouch, upperF: 100, foreF: 95, lean: 0.6 };
      return gait(lerpPose(thrown, crouch, ease((e.t - 0.25) / 0.5)), true, 30);
    }
    return gait(crouch);
  }
  const stand = P({ crouch: 2, lean: 0.05 + breathe, upperF: 20, foreF: 60, upperB: 10, foreB: 40, twoHand: 0 });
  if (e.phase === "windup") {
    // the throwing arm circles overhead, faster and faster
    const ang = e.t * 22;
    const back = { ...stand, upperF: 150 + Math.sin(ang) * 30, foreF: 180 + Math.cos(ang) * 30, upperB: 60, foreB: 70, lean: -0.2 };
    return gait(lerpPose(stand, back, ease(e.t / 0.2)), true, 30);
  }
  if (e.phase === "done" && e.thrown > 0 && e.t < 0.6) {
    const thrown = { ...stand, upperF: 95, foreF: 95, lean: 0.4 };
    return gait(lerpPose(thrown, stand, ease((e.t - 0.2) / 0.4)), true, 30);
  }
  return gait(stand);
}

function enemyDeath(e: EnemyState): PoseOut {
  const d = e.deadT;
  const hit = P({ lean: -0.45, head: 0.4, thighF: 25, shinF: 20, thighB: -30, shinB: -40, upperF: 120, foreF: 150, upperB: -90, foreB: -60, weapon: -1.8, twoHand: 0 });
  const kneel = P({ crouch: 18, lean: 0.6, head: 0.6, thighF: 80, shinF: -10, thighB: 10, shinB: -95, upperF: 10, foreF: 20, upperB: 10, foreB: 20, weapon: 1.5, twoHand: 0 });
  const down = P({ crouch: 32, lean: 1.45, head: 0.3, thighF: 90, shinF: 60, thighB: 75, shinB: 40, upperF: 100, foreF: 110, upperB: 80, foreB: 90, weapon: 1.5, twoHand: 0 });
  if (d < 0.12) return legs(hit, 60);
  if (d < 0.42) return legs(lerpPose(hit, kneel, ease((d - 0.12) / 0.3)), 30);
  return legs(lerpPose(kneel, down, ease((d - 0.5) / 0.3)), 30);
}

// ───────────────────────────── bosses
export function bossFrame(b: BossState, t: number): PoseOut {
  return b.id === "crimson-ronin" ? ronin(b, t) : kunoichi(b, t);
}

/** Heavy, deliberate: the Ronin runs with the katana low and trailing, plants hard, cuts big. */
function ronin(b: BossState, t: number): PoseOut {
  const a = attackOf(b);
  const T = b.t / (b.scale || 1);
  const stance = P({ crouch: 5, lean: 0.12, upperF: 55, foreF: 85, upperB: 30, foreB: 70, weapon: -0.32, twoHand: 1 });
  const run = runUpper({ lean: 0.32, armSwing: 26, weapon: Math.PI - 0.5, upperF: 0, foreF: 60 });
  if (b.mode === "enter" || b.mode === "chase" || b.mode === "retreat") return b.facing === 1 ? gait(run) : gait(stance);
  if (b.mode === "open") {
    // staggered: blade knocked wide, chest open, driven back
    const k = clamp01(b.t / 0.18);
    return gait(P({ ...stance, lean: lerp(0.1, -0.42, k) + Math.sin(t * 9) * 0.04, head: -0.3, upperF: lerp(55, 150, k), foreF: lerp(85, 190, k), weapon: lerp(-0.3, -2.3, k), upperB: -40, foreB: -10, twoHand: 0 }), true, 30);
  }
  if (b.mode === "hurt") return gait(P({ ...stance, lean: 0.6, head: 0.35, crouch: 10, upperF: 10, foreF: 20, upperB: 30, foreB: 40, weapon: 1.2, twoHand: 0 }), true, 40);
  if (b.mode === "defeat") return bossDefeat(b, true);
  if (!a) return gait(stance);
  const s0 = a.strikes[0] ?? 1;
  switch (a.id) {
    case "charge": {
      if (b.facing === 1) return gait(run);
      if (T < s0 - 0.25) {
        // waki-gamae: planted, coiled, blade drawn back low at the hip
        const k = clamp01((T - 0.25) / 0.25);
        return gait(P({ ...stance, crouch: lerp(5, 14, k), lean: lerp(0.12, 0.45, k), upperF: lerp(55, -35, k), foreF: lerp(85, -15, k), weapon: lerp(-0.3, Math.PI - 0.1, k), upperB: -20, foreB: 0, twoHand: 0.5 }), true, 24);
      }
      // the lunge and the cut: blade sweeps from behind to the front, held at the end
      const k = clamp01((T - (s0 - 0.25)) / 0.25);
      return gait(P({ ...stance, crouch: 14, lean: 0.62, upperF: lerp(-35, 100, easeOut(k)), foreF: lerp(-15, 100, easeOut(k)), weapon: lerp(Math.PI - 0.1, 0.15, easeOut(k)), twoHand: 0.5 }), true, 60);
    }
    case "reverse": {
      if (b.facing === 1) return gait(T < 0.95 ? runUpper({ lean: 0.05, armSwing: 14, weapon: Math.PI - 0.6 }) : run);
      const k = clamp01((T - (s0 - 0.25)) / 0.3);
      return gait(P({ ...stance, crouch: 20, lean: 0.75, upperF: lerp(-10, 110, easeOut(k)), foreF: lerp(10, 105, easeOut(k)), weapon: lerp(Math.PI * 0.85, 0.75, easeOut(k)), twoHand: 0.3 }), true, 50);
    }
    case "double": {
      if (b.facing === 1) return gait(run);
      const s1 = a.strikes[1];
      const base = P({ ...stance, crouch: 8, lean: 0.35 });
      if (T < s0 - 0.12) {
        const k = clamp01((T - 0.3) / 0.3);
        return gait({ ...base, upperF: lerp(55, 160, k), foreF: lerp(85, 200, k), weapon: lerp(-0.3, -1.95, k) }, true, 26);
      }
      if (T < s1 - 0.12) {
        const k = easeOut((T - (s0 - 0.12)) / 0.16);
        return gait({ ...base, upperF: lerp(160, 70, k), foreF: lerp(200, 70, k), weapon: lerp(-1.95, 0.85, k), lean: 0.5 }, true, 60);
      }
      const k = easeOut((T - (s1 - 0.12)) / 0.16);
      return gait({ ...base, upperF: lerp(70, 125, k), foreF: lerp(70, 125, k), weapon: lerp(0.85, -0.95, k), lean: 0.3 }, true, 60);
    }
    case "overhead": {
      if (b.facing === 1 && b.air < 2) return gait(run);
      const up = clamp01((T - 0.25) / 0.3);
      const fall = clamp01((T - (s0 - 0.18)) / 0.18);
      const pose = P({ ...stance, upperF: lerp(lerp(55, 175, up), 95, fall), foreF: lerp(lerp(85, 205, up), 100, fall), weapon: lerp(lerp(-0.3, -2.7, up), 1.25, fall), lean: lerp(-0.1, 0.65, fall) });
      if (b.air > 3) return legs({ ...pose, thighF: 65, shinF: -30, thighB: 25, shinB: -85 }, 30);
      return gait({ ...pose, crouch: 14 * fall }, true, 40);
    }
  }
  return gait(stance);
}

/** Light and quick: the Kunoichi runs with her arms swept back, hops, slides, vanishes. */
function kunoichi(b: BossState, t: number): PoseOut {
  const a = attackOf(b);
  const T = b.t / (b.scale || 1);
  const ready = P({ crouch: 8, lean: 0.3, upperF: 50, foreF: 100, upperB: 30, foreB: 120, weapon: 0.2, weaponB: -0.6, twoHand: 0 });
  const run = P({ lean: 0.55, head: -0.1, upperF: -55, foreF: -70, upperB: -60, foreB: -75, weapon: Math.PI - 0.25, weaponB: Math.PI - 0.15, twoHand: 0, armSwing: 8 });
  if (b.mode === "enter" || b.mode === "chase" || b.mode === "retreat") return b.facing === 1 ? gait(run) : gait(ready);
  if (b.mode === "open") {
    const k = clamp01(b.t / 0.18);
    return gait({ ...ready, lean: lerp(0.3, -0.45, k), head: -0.35, upperF: 140, foreF: 170, upperB: -60, foreB: -30, crouch: 4 }, true, 30);
  }
  if (b.mode === "hurt") return gait({ ...ready, lean: 0.7, head: 0.4, upperF: 0, foreF: 20 }, true, 40);
  if (b.mode === "defeat") return bossDefeat(b, false);
  if (!a) return gait(ready);
  const s0 = a.strikes[0] ?? 1;
  switch (a.id) {
    case "volley": {
      const k = clamp01((T - 0.25) / 0.5);
      const thr = clamp01((T - 0.85) / 0.15);
      const pose = { ...ready, upperF: lerp(lerp(50, -40, k), 120, thr), foreF: lerp(lerp(100, 60, k), 110, thr), upperB: lerp(lerp(30, -50, k), 130, thr), foreB: lerp(lerp(120, 50, k), 120, thr), weapon: lerp(-1.2, 0.2, thr), weaponB: lerp(-1.4, 0.1, thr) };
      if (b.air > 3) return legs({ ...pose, lean: 0.1, thighF: 75, shinF: -40, thighB: 10, shinB: -100 }, 30);
      return gait(b.facing === 1 ? run : pose, true, 30);
    }
    case "slide": {
      if (b.facing === 1) return gait(run);
      if (T < s0 - 0.45) return gait({ ...ready, crouch: 18, lean: 0.65 }, true, 30);
      // one leg out along the ground, body back, blade low
      return legs({ ...ready, crouch: 30, lean: -0.75, head: 0.45, thighF: 95, shinF: 92, thighB: 25, shinB: -60, upperF: 85, foreF: 90, weapon: 0.1, upperB: -60, foreB: -40 }, 40);
    }
    case "shadow": {
      const lunge = clamp01((T - (s0 - 0.3)) / 0.3);
      if (lunge <= 0) return gait(run);
      return gait({ ...ready, crouch: lerp(14, 6, lunge), lean: lerp(0.5, 0.8, lunge), upperF: lerp(30, 95, lunge), foreF: lerp(80, 95, lunge), weapon: 0.05 }, true, 40);
    }
  }
  return gait(ready);
}

function bossDefeat(b: BossState, sword: boolean): PoseOut {
  const k = clamp01(b.t / 0.6), f = clamp01((b.t - 1.3) / 0.6);
  return legs(P({
    crouch: lerp(0, 22, k), lean: lerp(0.2, 0.75, k) + f * 0.6, head: 0.4 + f * 0.3,
    thighF: lerp(10, 80, k), shinF: lerp(0, -10, k), thighB: lerp(-10, 5, k), shinB: lerp(-10, -95, k),
    upperF: 50, foreF: 40, weapon: sword ? 1.45 : 0.8, upperB: 40, foreB: 50, twoHand: sword ? 1 : 0,
    alpha: 1 - Math.max(0, (b.t - 2.0) / 0.6),
  }), 20);
}
