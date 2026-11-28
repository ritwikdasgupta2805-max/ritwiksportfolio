/**
 * Moving duels. The samurai never stops running; the boss moves around him:
 * it runs ahead, turns, charges, sweeps low, leaps, vanishes and reappears.
 * Positions are kept relative to the samurai (`rel` = boss.x − samurai.x), so a
 * duel reads the same on any terrain and at any speed.
 *
 * Every attack is data: a path of relative positions over time, the moments it
 * strikes, the counter that answers it (slash / jump / sprint), and how long the
 * boss stays open afterwards. Counters only create openings; damage comes from
 * striking during the opening.
 */
import type { BossId } from "./campaign";
import { DUEL } from "./config";

export type Counter = "slash" | "jump" | "sprint";
export type BossMode = "enter" | "chase" | "attack" | "open" | "hurt" | "retreat" | "defeat" | "gone";

export interface AttackSpec {
  id: string;
  label: string;
  counter: Counter;
  /** (time, rel) keyframes from the attack's start */
  path: [number, number][];
  /** height above the ground over time (leaps) */
  air?: [number, number][];
  /** facing over time: -1 towards the samurai (left), +1 away */
  face?: [number, -1 | 1][];
  /** invisible between these times (vanishing) */
  hide?: [number, number];
  /** strike moments (slash / jump) or the landing moment (sprint) */
  strikes: number[];
  /** how long each strike stays dangerous */
  window: number;
  /** sprint attacks: the hazard appears at `from` covering the samurai's normal-speed path plus `len` */
  zone?: { from: number; len: number; back: number; look: "slam" | "kunai" | "lunge" };
  /** phases (1-3) that use this attack */
  phases: number[];
  weight: number;
  /** the final attack of phase 3: a chain of other attacks */
  chain?: string[];
  /** zone timing is never squeezed below this (reaction time for sprint) */
  minScale?: number;
}

export interface BossScript {
  id: BossId;
  hp: number;
  /** relative distance the boss keeps while running ahead */
  chaseRel: number;
  /** how far the boss leans into the duel: human-size bodies vs giants (render scale) */
  scale: number;
  attacks: AttackSpec[];
  /** used once on entering phase 3, then every few attacks */
  finale: string;
}

const A = (o: AttackSpec) => o;

export const BOSS_SCRIPTS: Partial<Record<BossId, BossScript>> = {
  "crimson-ronin": {
    id: "crimson-ronin", hp: 8, chaseRel: 340, scale: 1.5, finale: "crimson-tempest",
    attacks: [
      A({
        id: "charge", label: "Katana charge", counter: "slash", phases: [1, 2, 3], weight: 3,
        // brakes and turns, plants his feet as the samurai closes, then lunges into the cut
        path: [[0, 340], [0.3, 310], [0.72, 184], [1.0, 62], [1.16, 58]], strikes: [1.0], window: 0.15,
        face: [[0, 1], [0.3, -1]],
      }),
      A({
        id: "reverse", label: "Reversing strike", counter: "jump", phases: [1, 2, 3], weight: 2,
        // drops back to run alongside, surges ahead, turns, and sweeps low on the way back
        // slows to let the samurai come alongside, surges ahead, turns, and sweeps low on the way back
        path: [[0, 340], [0.8, 100], [0.95, 40], [1.35, 240], [1.5, 225], [1.85, 52], [2.0, 50]], strikes: [1.82], window: 0.14,
        face: [[0, 1], [1.45, -1]],
      }),
      A({
        id: "double", label: "Rapid double slash", counter: "slash", phases: [2, 3], weight: 2,
        path: [[0, 340], [0.3, 310], [0.7, 190], [0.92, 66], [1.5, 60]], strikes: [0.92, 1.36], window: 0.14,
        face: [[0, 1], [0.3, -1]],
      }),
      A({
        id: "overhead", label: "Heavy overhead", counter: "sprint", phases: [2, 3], weight: 2, minScale: 1,
        path: [[0, 340], [0.3, 330], [1.25, 0], [1.3, -24]], air: [[0, 0], [0.3, 0], [0.75, 150], [1.25, 0]], strikes: [1.25], window: 0.1,
        zone: { from: 0.3, len: 12, back: 46, look: "slam" }, face: [[0, 1], [0.3, -1]],
      }),
      A({
        id: "crimson-tempest", label: "Crimson Tempest", counter: "slash", phases: [], weight: 0,
        path: [[0, 300]], strikes: [], window: 0, chain: ["charge", "reverse", "overhead"],
      }),
    ],
  },
  "silent-kunoichi": {
    id: "silent-kunoichi", hp: 8, chaseRel: 320, scale: 1.45, finale: "thousand-blades",
    attacks: [
      A({
        id: "volley", label: "Blade volley", counter: "sprint", phases: [1, 2, 3], weight: 3, minScale: 1,
        path: [[0, 320], [1.25, 330]], air: [[0, 0], [0.2, 0], [0.5, 120], [0.95, 120], [1.25, 0]], strikes: [1.22], window: 0.1,
        zone: { from: 0.3, len: 10, back: 40, look: "kunai" }, face: [[0, 1], [0.22, -1]],
      }),
      A({
        id: "slide", label: "Low slide", counter: "jump", phases: [1, 2, 3], weight: 3,
        // turns, drops into a crouch with her feet set, then slides in low
        path: [[0, 320], [0.35, 312], [0.55, 252], [1.05, 20], [1.25, -60]], strikes: [1.02], window: 0.14,
        face: [[0, 1], [0.3, -1]],
      }),
      A({
        id: "shadow", label: "Shadow step", counter: "sprint", phases: [2, 3], weight: 2, minScale: 1,
        // vanishes ahead, reappears behind and lunges along the path
        path: [[0, 320], [0.25, 320], [0.26, -150], [0.6, -150], [1.2, 30], [1.35, 80]], hide: [0.22, 0.42], strikes: [1.18], window: 0.1,
        zone: { from: 0.42, len: 10, back: 160, look: "lunge" }, face: [[0, 1]],
      }),
      A({
        id: "thousand-blades", label: "Thousand Blades", counter: "sprint", phases: [], weight: 0,
        path: [[0, 320]], strikes: [], window: 0, chain: ["shadow", "slide", "volley"],
      }),
    ],
  },
};

/**
 * Standing duels (Level 5 onward): the samurai has stopped and holds his ground; she moves around him.
 * Paths are written for her on his RIGHT (rel > 0, facing -1 = towards him) and mirrored when she is on
 * his left. Attacks that carry her past him (the slide, the leap, the dive) leave her on the other side,
 * and he turns to face her. The sprint button is a dodge here.
 */
export const STAND_SCRIPTS: Partial<Record<BossId, BossScript>> = {
  // the Crimson Ronin, fought standing: he waits on the road, squares up, and the fight takes it from there
  "crimson-ronin": { ...BOSS_SCRIPTS["crimson-ronin"]!, chaseRel: 235 },
  // the Gravekeeper waits floating in the road: the fight engine takes over as soon as KAGE is in front of him
  gravekeeper: { ...BOSS_SCRIPTS["crimson-ronin"]!, id: "gravekeeper", chaseRel: 300 },
  // the sensei: the fight engine takes over at once (Level 10)
  sensei: { ...BOSS_SCRIPTS["crimson-ronin"]!, id: "sensei", chaseRel: 300 },
  "silent-kunoichi": {
    id: "silent-kunoichi", hp: 8, chaseRel: 235, scale: 1.45, finale: "thousand-blades",
    attacks: [
      A({
        id: "dash", label: "Katana dash", counter: "slash", phases: [1, 2, 3], weight: 3,
        // settles back on her heels, then darts in and cuts
        path: [[0, 235], [0.3, 262], [0.7, 160], [0.98, 60], [1.2, 62]], strikes: [0.98], window: 0.15,
        face: [[0, -1]],
      }),
      A({
        id: "slide", label: "Low slide", counter: "jump", phases: [1, 2, 3], weight: 3,
        // drops low and slides under him and out the other side, then turns
        path: [[0, 235], [0.35, 258], [0.55, 214], [1.0, 12], [1.3, -170], [1.55, -205]], strikes: [0.99], window: 0.14,
        face: [[0, -1], [1.42, 1]],
      }),
      A({
        id: "leap", label: "High leap", counter: "slash", phases: [1, 2, 3], weight: 2,
        // springs very high, over his head, turns in the air and comes down on him from behind
        path: [[0, 235], [0.3, 226], [0.72, 50], [0.92, -70], [1.1, -46], [1.27, -62], [1.5, -70]],
        air: [[0, 0], [0.3, 0], [0.66, 290], [0.9, 300], [1.15, 90], [1.28, 0]], strikes: [1.25], window: 0.14,
        face: [[0, -1], [0.82, 1]],
      }),
      A({
        id: "kunai", label: "Kunai", counter: "sprint", phases: [1, 2, 3], weight: 3, minScale: 1,
        // hops back out of reach and throws a fan of kunai at him: dodge
        path: [[0, 235], [0.3, 300], [0.55, 330], [1.35, 330]], air: [[0, 0], [0.3, 70], [0.55, 0]], strikes: [1.12], window: 0.1,
        face: [[0, -1]],
      }),
      A({
        id: "double", label: "Twin cut", counter: "slash", phases: [2, 3], weight: 2,
        path: [[0, 235], [0.3, 262], [0.68, 160], [0.92, 62], [1.5, 58]], strikes: [0.92, 1.36], window: 0.14,
        face: [[0, -1]],
      }),
      A({
        id: "dive", label: "Falling strike", counter: "sprint", phases: [2, 3], weight: 2, minScale: 1,
        // a towering leap from where she stands, dropping blade-first onto him: dodge
        path: [[0, 235], [0.3, 250], [0.8, 120], [1.1, 18], [1.3, -44], [1.5, -52]],
        air: [[0, 0], [0.3, 0], [0.7, 330], [1.08, 26], [1.15, 0]], strikes: [1.1], window: 0.1,
        face: [[0, -1]],
      }),
      A({
        id: "thousand-blades", label: "Thousand Blades", counter: "slash", phases: [], weight: 0,
        path: [[0, 235]], strikes: [], window: 0, chain: ["leap", "slide", "kunai", "dash"],
      }),
    ],
  },
};

export interface BossState {
  /** a standing duel (STAND_SCRIPTS) */
  stand?: boolean;
  /** which side of him she is on (standing duels) */
  side?: 1 | -1;
  /** standing duels: where she waits before she drops in (world x), and whether she has landed */
  wx?: number;
  landed?: boolean;
  /** this retreat is a backflip away from his blade */
  evade?: boolean;
  id: BossId;
  order: number;
  hp: number;
  max: number;
  phase: number;
  rel: number;
  /** height above the ground */
  air: number;
  facing: -1 | 1;
  hidden: boolean;
  mode: BossMode;
  t: number;
  attack: string | null;
  /** chain (finale) in progress */
  chain: string[];
  /** strikes already resolved in this attack */
  resolved: number;
  /** a strike was countered (parried / evaded) */
  countered: number;
  zone: { x0: number; x1: number; strike: number; look: "slam" | "kunai" | "lunge"; /** boss world x when the zone appeared */ fx: number } | null;
  /** next attack after this many seconds of chasing */
  gap: number;
  /** attacks since the finale */
  since: number;
  finaleUsed: boolean;
  seed: number;
  /** damage already taken in this opening (one clean hit per opening, shuriken excepted) */
  openHits: number;
  /** position the boss eases from when a mode begins */
  fromRel: number;
  fromAir: number;
  /** scale applied to this attack's timings */
  scale: number;
}

export function newBoss(id: BossId, order: number, stand = false): BossState {
  const sc = (stand ? STAND_SCRIPTS[id] : undefined) ?? BOSS_SCRIPTS[id]!;
  return {
    stand: stand && !!STAND_SCRIPTS[id], side: 1,
    id, order, hp: sc.hp, max: sc.hp, phase: 1, rel: 900, air: 0, facing: -1, hidden: false, mode: "enter", t: 0,
    attack: null, chain: [], resolved: 0, countered: 0, zone: null, gap: 1.2, since: 0, finaleUsed: false,
    seed: 0x9e3779b1 ^ (order * 7919 + id.length * 104729), openHits: 0, fromRel: 900, fromAir: 0, scale: 1,
  };
}

export const scriptOf = (b: BossState) => (b.stand ? STAND_SCRIPTS[b.id] : undefined) ?? BOSS_SCRIPTS[b.id]!;
export const attackOf = (b: BossState, id = b.attack) => scriptOf(b).attacks.find((a) => a.id === id) ?? null;

/** Linear keyframe interpolation. */
/** Keyframe interpolation: linear for paths (steady speeds between keys, so feet can match), eased for heights. */
export function keyAt(keys: [number, number][], t: number, smooth = false) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      const k = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
      const e = smooth ? k * k * (3 - 2 * k) : k;
      return v0 + (v1 - v0) * e;
    }
  }
  return keys[keys.length - 1][1];
}
export function faceAt(keys: [number, -1 | 1][] | undefined, t: number): -1 | 1 {
  if (!keys) return -1;
  let f: -1 | 1 = keys[0][1];
  for (const [kt, v] of keys) if (t >= kt) f = v;
  return f;
}

/** Deterministic choice (xorshift) so a duel replays identically. */
export function bossRand(b: BossState) {
  let x = b.seed | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  b.seed = x;
  return ((x >>> 0) % 100000) / 100000;
}

export function phaseOf(b: BossState) {
  const r = b.hp / b.max;
  return r > DUEL.phases[0] ? 1 : r > DUEL.phases[1] ? 2 : 3;
}

/** Time from an attack's start to its first danger (for tests: every attack must leave time to react). */
export function reactionTime(a: AttackSpec, scale: number) {
  const s = Math.max(scale, a.minScale ?? 0);
  return a.zone ? (a.strikes[0] - a.zone.from) * s : a.strikes[0] * s;
}
