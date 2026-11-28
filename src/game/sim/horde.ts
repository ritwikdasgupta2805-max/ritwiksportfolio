/**
 * Level 8, the Ghost Army: a stationary survival fight. KAGE holds his ground on the left, facing right; spectral
 * warriors pour in from the right edge, faster and faster, for about 60 seconds. When the army stops coming and
 * the field is clear, the level is complete.
 *
 * This module is the army itself (spawning, crowding, attacking, being cut down). The Sim owns KAGE, his katana
 * and his secondary weapons (the existing weapon systems, aimed at the ghosts through stand-in enemy records) and
 * calls in here once per fixed step. Everything random comes from the state's own seeded generator, so a seed
 * replays a fight exactly (tests and balancing); normal play seeds it at random.
 */
import { WEAPON } from "./config";
import type { WeaponState } from "./sim";

export type GhostType = "agile" | "kasa" | "heavy" | "brute" | "ronin";
export const GHOST_TYPES: GhostType[] = ["agile", "kasa", "heavy", "brute", "ronin"];

export interface GhostSpec {
  /** cuts it takes */
  hp: number;
  /** advance speed range (world units / s) */
  speed: [number, number];
  /** how close it must be (feet to feet) for its blow to land */
  range: number;
  /** telegraph: from the start of the attack drawing to the blow */
  windup: [number, number];
  /** after the blow: open, before it can attack again */
  recover: [number, number];
  /** half its body's width (crowding, and what a cut must reach) */
  half: number;
  /** how far its drawing reaches in front of its feet (towards him) and behind them (its trailing smoke), world units:
   *  ghosts in line keep these apart, so they never overlap */
  front: number;
  back: number;
  /** drawn height, feet to the top of the head (world units) */
  height: number;
  /** health KAGE loses to its blow */
  dmg: number;
  /** armoured: a katana cut does not stagger it (the chain kunai still does) */
  armor: boolean;
  /** chance it leaps in from a little beyond its range (once per approach) */
  leap: number;
  /** how often it is picked (relative) */
  weight: number;
}

/** small types fast and pressing, big types slow, durable and dangerous */
export const GHOST: Record<GhostType, GhostSpec> = {
  agile: { hp: 1, speed: [380, 450], range: 92, windup: [0.36, 0.46], recover: [0.4, 0.55], half: 20, front: 51, back: 97, height: 126, dmg: 1, armor: false, leap: 0.45, weight: 1.25 },
  kasa: { hp: 2, speed: [270, 320], range: 104, windup: [0.5, 0.62], recover: [0.45, 0.6], half: 22, front: 77, back: 117, height: 120, dmg: 1, armor: false, leap: 0.2, weight: 1.1 },
  ronin: { hp: 2, speed: [320, 380], range: 100, windup: [0.42, 0.52], recover: [0.32, 0.45], half: 20, front: 67, back: 135, height: 128, dmg: 1, armor: false, leap: 0.5, weight: 0.95 },
  heavy: { hp: 3, speed: [165, 200], range: 128, windup: [0.95, 1.1], recover: [0.8, 1.0], half: 30, front: 112, back: 127, height: 152, dmg: 1, armor: true, leap: 0.15, weight: 0.95 },
  brute: { hp: 4, speed: [135, 165], range: 136, windup: [1.05, 1.2], recover: [0.9, 1.1], half: 34, front: 84, back: 128, height: 166, dmg: 2, armor: true, leap: 0.12, weight: 0.85 },
};

export const HORDE = {
  /** seconds the army keeps coming */
  duration: 90,
  /** the last seconds: the dead pour in (arrivals all but continuous, many more on the field, packed closer) */
  surge: 10,
  surgeCap: 28,
  surgeCrowd: 0.35,
  /** the most ghosts on the field at once; more wait their turn (never despawned) */
  cap: 10,
  /** KAGE's health for the encounter, and how long he can't be hurt again after a blow */
  kageHp: 7,
  inv: 1.4,
  /** no two ghosts' blows land closer together than this (no unavoidable double hits) */
  strikeGap: 0.45,
  /** a telegraph may be stretched by up to this much to fit the next free moment, else the ghost waits */
  stretch: 0.6,
  /** his katana: what it reaches in front of him (feet to the ghost's near edge), and behind */
  reach: 136,
  back: 10,
  /** how long he reels from a blow (drawn), and how long a slash press is remembered while the last cut finishes */
  hurt: 0.3,
  buffer: 0.14,
  /** no ghost comes closer than this to him (feet to its near edge): the army never pushes him */
  minGap: 34,
  /** the one behind keeps this fraction of the two drawings' reach apart (only the faint ends of their trailing smoke
   *  may touch; bodies never overlap) */
  crowd: 0.85,
  /** near him (feet within `near`, easing out over `nearFade`) they close up to this fraction of their bodies */
  press: 0.8,
  near: 170,
  nearFade: 200,
  /** a light ghost cut but not killed: reels back */
  stagger: 0.26,
  knock: 22,
  /** the dissipation drawing's length */
  dieT: 0.8,
  /** a blow held on its strike drawing */
  strikeHold: 0.1,
  /** damage by source (the katana deals 1) */
  dmg: { proj: 1, chain: 3, shards: 2 } as Record<string, number>,
  /** target interval between arrivals, by elapsed time [until, seconds] (each jittered ±20%) */
  // (the brief's 1.2 / 0.8 / 0.55 / 0.4 / 0.3 / 0.225 crowded them into one overlapping mass: eased, and a
  // newcomer also waits until there is room at the edge)
  schedule: [
    [5, 1.3],
    [10, 1.0],
    [20, 0.8],
    [35, 0.65],
    [55, 0.55],
    [80, 0.48],
    [Infinity, 0.11],
  ] as [number, number][],
};

export type GhostState = "run" | "wait" | "windup" | "strike" | "recover" | "hit" | "die";

export interface Ghost {
  id: number;
  type: GhostType;
  x: number;
  hp: number;
  st: GhostState;
  /** seconds in the current state, and that state's length */
  t: number;
  dur: number;
  speed: number;
  /** where it likes to stand (feet to his feet) */
  stand: number;
  /** this attack is a leap (from x0 to x1) */
  leap: boolean;
  x0: number;
  x1: number;
  /** a leap has been considered on this approach */
  leapTried: boolean;
  /** pause before it may attack again */
  cd: number;
  /** the slash (his slash count) that last cut it */
  cutBy: number;
  /** the blow has been resolved */
  struck: boolean;
  /** a moment of white when hit (drawn) */
  flash: number;
}

export interface HordeState {
  /** seconds since the army began */
  t: number;
  /** generator state */
  rs: number;
  /** next arrival due */
  next: number;
  /** arrivals waiting for room on the field */
  queue: GhostType[];
  ghosts: Ghost[];
  nid: number;
  /** when the latest reserved blow lands */
  lastStrike: number;
  /** the right edge of the screen (world x) where they enter: set by the renderer, a fixed fallback otherwise */
  /** the last seconds' surge has begun */
  surged: boolean;
  edge: number;
  /** the army has stopped coming */
  ended: boolean;
  spawned: number;
  slain: number;
  /** his secondary weapons: every one he has, each with its own charges and cooldown */
  arms: WeaponState[];
  /** seconds since he was last hurt (-1: not yet) */
  hurt: number;
  /** a slash press waiting for the current cut to finish */
  buffered: number;
  /** the last two arrivals' types (no three of a kind in a row) */
  last: GhostType[];
}

/** mulberry32 on the state's own seed (so a cloned state replays identically) */
export function hrand(h: HordeState) {
  let t = (h.rs = (h.rs + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const range = (h: HordeState, [a, b]: [number, number]) => a + (b - a) * hrand(h);

export function newHorde(seed: number, arms: WeaponState[], px: number): HordeState {
  return {
    t: 0, rs: seed >>> 0 || 1, next: 0.35, queue: [], ghosts: [], nid: 1, lastStrike: -9, edge: px + 560, ended: false, surged: false,
    spawned: 0, slain: 0, arms, hurt: -1, buffered: -1, last: [],
  };
}

export function cloneHorde(h: HordeState): HordeState {
  return { ...h, queue: [...h.queue], ghosts: h.ghosts.map((g) => ({ ...g })), arms: h.arms.map((w) => ({ ...w, chain: w.chain ? { ...w.chain } : null })), last: [...h.last] };
}

export function intervalAt(t: number) {
  for (const [until, s] of HORDE.schedule) if (t < until) return s;
  return HORDE.schedule[HORDE.schedule.length - 1][1];
}

/** how far apart two ghosts' feet must stay */
/**
 * How far behind ghost a (whose feet are `d` in front of his) ghost b must keep. Out in the field they come
 * separately, their whole drawings apart; close to him they bunch up, bodies only, overlapping into a press.
 */
/** in the surge they crowd into one another: a mob, not a queue (set each step by stepHorde) */
let squeeze = 1;
export const spacing = (a: GhostType, b: GhostType, d = Infinity) => {
  const apart = (GHOST[a].back + GHOST[b].front) * HORDE.crowd;
  const press = (GHOST[a].half + GHOST[b].half) * HORDE.press;
  const k = Math.max(0, Math.min(1, (d - HORDE.near) / HORDE.nearFade));
  return (press + (apart - press) * k) * squeeze;
};

export const alive = (g: Ghost) => g.st !== "die";
/** the army's last seconds */
export const surging = (h: HordeState) => h.t >= HORDE.duration - HORDE.surge && h.t < HORDE.duration;

function pickType(h: HordeState): GhostType {
  const [a, b] = h.last;
  for (let i = 0; i < 4; i++) {
    let r = hrand(h) * GHOST_TYPES.reduce((s, k) => s + GHOST[k].weight, 0);
    let pick: GhostType = "agile";
    for (const k of GHOST_TYPES) {
      r -= GHOST[k].weight;
      if (r <= 0) {
        pick = k;
        break;
      }
    }
    // the same type twice running is fine now and then; three times, never
    if (!(a === pick && b === pick)) {
      h.last = [...h.last, pick].slice(-2);
      return pick;
    }
  }
  const other = GHOST_TYPES.find((k) => k !== b) ?? "agile";
  h.last = [...h.last, other].slice(-2);
  return other;
}

export interface HordeCtx {
  /** his feet */
  px: number;
  /** his katana is in its cutting window: this slash's count (or -1) */
  cutting: number;
  /** a ghost's blow lands on him (the Sim decides whether it hurts) */
  strikeKage: (g: Ghost) => void;
  /** a ghost has been cut down by the katana (scoring) */
  slain: (g: Ghost) => void;
  emit: (e: HordeEvent) => void;
}

export type HordeEvent =
  | { type: "gwind"; id: number; ghost: GhostType; x: number; leap: boolean }
  | { type: "ghit"; id: number; ghost: GhostType; x: number; hp: number; by: string }
  | { type: "gdie"; id: number; ghost: GhostType; x: number; by: string }
  | { type: "gstrike"; id: number; ghost: GhostType; x: number; landed: boolean }
  | { type: "hordeEnd" }
  /** the last seconds: the dead surge */
  | { type: "hordeSurge" };

/**
 * Damage a ghost (any source). Returns true if it was cut down. Light ghosts reel back from a blow that doesn't
 * kill them, which also breaks an attack they were winding up; armoured ones take the blow and press on (the chain
 * kunai still staggers them).
 */
export function hurtGhost(g: Ghost, dmg: number, by: string, emit: (e: HordeEvent) => void): boolean {
  if (!alive(g)) return false;
  g.hp -= dmg;
  g.flash = 0.08;
  if (g.hp <= 0) {
    g.st = "die";
    g.t = 0;
    g.dur = HORDE.dieT;
    emit({ type: "gdie", id: g.id, ghost: g.type, x: g.x, by });
    return true;
  }
  const S = GHOST[g.type];
  const staggers = !S.armor || by === "chain";
  if (staggers && g.st !== "strike") {
    g.st = "hit";
    g.t = 0;
    g.dur = HORDE.stagger * (S.armor ? 1.4 : 1);
    g.x += HORDE.knock * (S.armor ? 0.6 : 1);
    g.leap = false;
  } else g.x += 5;
  emit({ type: "ghit", id: g.id, ghost: g.type, x: g.x, hp: g.hp, by });
  return false;
}

/** the edge is clear enough for this type to enter without overlapping the last one in */
function roomFor(h: HordeState, type: GhostType) {
  const x = h.edge + GHOST[type].front + 40;
  return h.ghosts.every((o) => !alive(o) || o.x + spacing(o.type, type) <= x);
}

function spawn(h: HordeState, type: GhostType, px: number) {
  const S = GHOST[type];
  // just beyond the edge, its whole drawing off screen (room there has been checked: see roomFor)
  const x = h.edge + S.front + 10 + hrand(h) * 30;
  const ramp = 1 + 0.12 * Math.min(1, h.t / HORDE.duration);
  h.ghosts.push({
    id: h.nid++, type, x, hp: S.hp, st: "run", t: 0, dur: 0, speed: range(h, S.speed) * ramp,
    stand: Math.max(HORDE.minGap + S.half, S.range * (0.78 + 0.12 * hrand(h))),
    leap: false, x0: 0, x1: 0, leapTried: false, cd: 0.15 + hrand(h) * 0.35, cutBy: -1, struck: false, flash: 0,
  });
  h.spawned++;
  void px;
}

/** begin an attack if a moment is free for its blow (else the ghost holds, ready) */
function tryAttack(h: HordeState, g: Ghost, px: number, leap: boolean, emit: (e: HordeEvent) => void) {
  const S = GHOST[g.type];
  const w = range(h, S.windup) * (leap ? 1.1 : 1);
  const free = h.lastStrike + HORDE.strikeGap - h.t;
  const wind = Math.max(w, free);
  if (wind > w + HORDE.stretch) {
    if (!leap) {
      g.st = "wait";
      g.t = 0;
    }
    return false;
  }
  h.lastStrike = h.t + wind;
  g.st = "windup";
  g.t = 0;
  g.dur = wind;
  g.struck = false;
  g.leap = leap;
  g.x0 = g.x;
  g.x1 = leap ? px + g.stand : g.x;
  emit({ type: "gwind", id: g.id, ghost: g.type, x: g.x, leap });
  return true;
}

/**
 * One fixed step of the army. `dt` = STEP. Returns true once the army has stopped coming and the field is clear.
 */
export function stepHorde(h: HordeState, ctx: HordeCtx, dt: number): boolean {
  const { px, emit } = ctx;
  h.t += dt;
  squeeze = surging(h) ? HORDE.surgeCrowd : 1;
  if (h.hurt >= 0) h.hurt += dt;

  // arrivals: due on the schedule (jittered), placed in line, held back only by the field's cap
  if (!h.ended) {
    while (h.t >= h.next && h.t < HORDE.duration) {
      h.queue.push(pickType(h));
      h.next += intervalAt(h.next) * (0.8 + 0.4 * hrand(h));
    }
    if (h.t >= HORDE.duration) {
      // the army stops: no one else comes (those already on the field fight on)
      h.ended = true;
      h.queue.length = 0;
      emit({ type: "hordeEnd" });
    }
  }
  let living = 0;
  for (const g of h.ghosts) if (alive(g)) living++;
  if (surging(h) && !h.surged) {
    h.surged = true;
    emit({ type: "hordeSurge" });
  }
  while (h.queue.length && living < (surging(h) ? HORDE.surgeCap : HORDE.cap) && roomFor(h, h.queue[0])) {
    spawn(h, h.queue.shift()!, px);
    living++;
  }

  // front to back: the nearest to him first, so each one knows who is in front of it
  const line = h.ghosts.filter(alive).sort((a, b) => a.x - b.x);
  for (let i = 0; i < line.length; i++) {
    const g = line[i], S = GHOST[g.type];
    const ahead = i > 0 ? line[i - 1] : null;
    g.t += dt;
    g.flash = Math.max(0, g.flash - dt);
    g.cd = Math.max(0, g.cd - dt);
    const near = px + HORDE.minGap + S.half;
    const limit = Math.max(near, ahead ? ahead.x + spacing(ahead.type, g.type, ahead.x - px) : -Infinity);
    const d = g.x - px;
    switch (g.st) {
      case "run": {
        const want = Math.max(limit, px + g.stand);
        if (g.x > want) g.x = Math.max(want, g.x - g.speed * dt);
        const dn = g.x - px;
        if (g.cd <= 0 && dn <= S.range + 2) tryAttack(h, g, px, false, emit);
        else if (!g.leapTried && !ahead && S.leap > 0 && dn > S.range + 40 && dn < S.range + 150) {
          g.leapTried = true;
          if (hrand(h) < S.leap) tryAttack(h, g, px, true, emit);
        }
        break;
      }
      case "wait":
        if (d > S.range + 6) g.st = "run";
        else tryAttack(h, g, px, false, emit);
        break;
      case "windup":
        if (g.leap) {
          const k = Math.min(1, g.t / g.dur);
          // crouch, then the spring: most of the distance in the second half
          const e = k < 0.45 ? 0 : (k - 0.45) / 0.55;
          g.x = g.x0 + (Math.max(limit, g.x1) - g.x0) * (e * e * (3 - 2 * e));
        }
        if (g.t >= g.dur) {
          g.st = "strike";
          g.t = 0;
          g.dur = HORDE.strikeHold;
          // the blow: lands only if he is within its reach right now
          const landed = g.x - px <= S.range + 10;
          emit({ type: "gstrike", id: g.id, ghost: g.type, x: g.x, landed });
          if (landed) ctx.strikeKage(g);
          g.struck = true;
        }
        break;
      case "strike":
        if (g.t >= g.dur) {
          g.st = "recover";
          g.t = 0;
          g.dur = range(h, S.recover);
        }
        break;
      case "recover":
      case "hit":
        if (g.t >= g.dur) {
          g.st = "run";
          g.t = 0;
          g.leap = false;
          g.leapTried = false;
          g.cd = 0.1 + hrand(h) * 0.5;
        }
        break;
    }
    // never inside the one in front, never on top of him
    if (g.x < limit && !(g.st === "windup" && g.leap)) g.x = limit;
    if (g.x < near) g.x = near;
  }

  // his katana: every ghost whose near edge is within its reach, once per cut
  if (ctx.cutting >= 0) {
    for (const g of line) {
      if (!alive(g) || g.cutBy === ctx.cutting) continue;
      const S = GHOST[g.type];
      if (g.x - S.half > px + HORDE.reach || g.x + S.half < px - HORDE.back) continue;
      g.cutBy = ctx.cutting;
      if (hurtGhost(g, 1, "slash", emit)) ctx.slain(g);
    }
  }

  // a blow knocks a ghost back into the ones behind it: they give way (nobody passes through anybody)
  line.sort((a, b) => a.x - b.x);
  for (let i = 1; i < line.length; i++) {
    const g = line[i], f = line[i - 1];
    if (!alive(g) || (g.st === "windup" && g.leap)) continue;
    const lim = f.x + spacing(f.type, g.type, f.x - px);
    if (g.x < lim) g.x = lim;
  }

  // the cut down dissolve, then are gone
  for (const g of h.ghosts) if (g.st === "die") g.t += dt;
  if (h.ghosts.some((g) => g.st === "die" && g.t >= g.dur)) h.ghosts = h.ghosts.filter((g) => !(g.st === "die" && g.t >= g.dur));
  return h.ended && h.ghosts.length === 0;
}

/** weapons: tick charges back the way the run's single weapon does (WEAPON.cooldown refills all charges) */
export function tickArms(h: HordeState, dt: number, ready: (w: WeaponState) => void) {
  for (const w of h.arms) {
    if (w.lock > 0) w.lock = Math.max(0, w.lock - dt);
    if (w.cd > 0) {
      w.cd = Math.max(0, w.cd - dt);
      if (w.cd === 0) {
        w.charges = WEAPON.charges;
        ready(w);
      }
    }
  }
}
