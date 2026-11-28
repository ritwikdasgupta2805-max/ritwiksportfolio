/**
 * A one-on-one fight in the style of a fighting game (Level 5's Silent Kunoichi). KAGE stops running; the
 * arena locks; both fighters have a health bar; one long round against the clock, then FINISH HER.
 *
 * Design rule: the opponent gets complicated, the controller doesn't. KAGE keeps the runner's own four
 * buttons, where they always are:
 *   SLASH   one katana strike per press (each its own swing, hitbox and recovery; no combos). In the air:
 *           an aerial cut, once per jump.
 *   SPRINT  a short evasive dash (a press; short cooldown). Which way it goes reads the fight: away from her
 *           attack, past her when his back is to the wall, in to her when she is far and not attacking.
 *   JUMP    straight up, where he stands (over her slide, her kunai).
 *   WEAPON  the chain kunai as ever: out, bites, drags her in.
 * He stands where he is unless one of those moves him. He always turns to face her (even in the air).
 *
 * HER (her speed, telegraphs and choices scale with her health: learning > 66, escalation > 33, then
 * desperation):
 *   A  a low sliding cut (crouches first): jump it
 *   B  a leap high over him, turning in the air (later: doubling back), cutting on the way down: dash out
 *   C  rapid strings of cuts, each its own swing; a clear recovery after the last one
 *   D  a backflip for distance, then kunai thrown at him: jump or dash
 *   E  a guard against predictable attacks (mashing, swinging at air), and a counter after it
 *
 * Everything is deterministic: the AI's choices come from the fight's own rng.
 */
export type FMove =
  | "light1" | "light2" | "jslash" | "chain" | "knagi" | "kodachi"
  | "n1" | "n2" | "n3" | "nkick" | "nkunai" | "nslide" | "nflip" | "ndive" | "njkick"
  | "r1" | "r2" | "r3" | "rover" | "rthrust" | "rlow"
  | "gslam" | "gsweep" | "gthrust" | "gquake" | "gfire" | "gsummon" | "gwave" | "mcut"
  // the sensei (Level 10): his mirrored cut, chain and throw; the raised blade over the fallen KAGE; the teleport
  // (vanish, gone), the strike out of the smoke (behind him) and the dive from above; the Oni in him: the fist
  // slam, the fire breath, the grab
  | "s1" | "schain" | "sthrow" | "sfinal" | "tport" | "tcut" | "tdive" | "hslam" | "hfire" | "hgrab";
/** who he is fighting */
export type Foe = "kunoichi" | "ronin" | "grave" | "sensei";
type Height = "high" | "mid" | "low" | "over";
interface MoveDef {
  startup: number; active: number; recovery: number; dmg: number; reach: number; h: Height;
  stun: number; push: number; knock?: boolean; air?: boolean; next?: FMove[];
  /** the attacker travels this far forward during the move */
  lunge?: number;
}
export const MOVES: Record<FMove, MoveDef> = {
  // KAGE: one cut per press (two drawings, alternating), an aerial cut, the chain kunai
  light1: { startup: 0.07, active: 0.08, recovery: 0.24, dmg: 5, reach: 86, h: "mid", stun: 0.3, push: 30, lunge: 10 },
  light2: { startup: 0.07, active: 0.08, recovery: 0.24, dmg: 5, reach: 86, h: "mid", stun: 0.3, push: 30, lunge: 10 },
  jslash: { startup: 0.06, active: 0.2, recovery: 0.08, dmg: 7, reach: 84, h: "over", stun: 0.36, push: 40, air: true },
  chain: { startup: 0.12, active: 0.3, recovery: 0.3, dmg: 5, reach: 0, h: "mid", stun: 0.8, push: 0 },
  // his other arms, when he carries them into a fight: the naginata's long sweep, the odachi's crushing fall
  knagi: { startup: 0.08, active: 0.16, recovery: 0.22, dmg: 5, reach: 180, h: "mid", stun: 0.35, push: 50, lunge: 14 },
  kodachi: { startup: 0.3, active: 0.12, recovery: 0.32, dmg: 10, reach: 150, h: "over", stun: 0.5, push: 90, knock: true, lunge: 20 },
  // HER (startup and recovery are stretched or tightened by her phase: see TEMPO)
  n1: { startup: 0.2, active: 0.07, recovery: 0.16, dmg: 5, reach: 80, h: "high", stun: 0.3, push: 22, next: ["n2"], lunge: 18 },
  n2: { startup: 0.1, active: 0.07, recovery: 0.16, dmg: 5, reach: 82, h: "high", stun: 0.3, push: 26, next: ["n3"], lunge: 16 },
  n3: { startup: 0.14, active: 0.08, recovery: 0.5, dmg: 8, reach: 88, h: "mid", stun: 0.42, push: 70, lunge: 22 },
  nkick: { startup: 0.14, active: 0.08, recovery: 0.3, dmg: 6, reach: 86, h: "mid", stun: 0.34, push: 54, lunge: 10 },
  nkunai: { startup: 0.3, active: 0.05, recovery: 0.34, dmg: 6, reach: 0, h: "high", stun: 0.32, push: 30 },
  nslide: { startup: 0.34, active: 0.36, recovery: 0.4, dmg: 8, reach: 52, h: "low", stun: 0.3, push: 10, knock: true, lunge: 300 },
  nflip: { startup: 0.14, active: 0.1, recovery: 0.3, dmg: 7, reach: 82, h: "mid", stun: 0.4, push: 60 },
  ndive: { startup: 0.04, active: 1, recovery: 0.36, dmg: 9, reach: 74, h: "over", stun: 0.42, push: 60, air: true },
  njkick: { startup: 0.06, active: 0.24, recovery: 0.12, dmg: 7, reach: 86, h: "over", stun: 0.36, push: 50, air: true },
  // THE CRIMSON RONIN: a heavy, disciplined swordsman. Fewer, slower, harder blows than hers, a longer blade,
  // and long recoveries after the big ones (his openings). No leaps, nothing thrown.
  //   strings  a cut, a return cut, a rising cut that knocks him down (dash out, or cut him in its recovery)
  //   cleave   an overhead cleave, wound up high and slow, that knocks him down: dash out of it
  //   thrust   from a distance he draws back, then lunges a long way, blade level: jump it or dash
  //   sweep    a low sweeping cut at the shins: jump it
  r1: { startup: 0.2, active: 0.08, recovery: 0.2, dmg: 5, reach: 100, h: "high", stun: 0.32, push: 30, next: ["r2"], lunge: 20 },
  r2: { startup: 0.13, active: 0.08, recovery: 0.28, dmg: 5, reach: 100, h: "mid", stun: 0.32, push: 30, next: ["r3"], lunge: 18 },
  r3: { startup: 0.22, active: 0.1, recovery: 0.6, dmg: 9, reach: 104, h: "mid", stun: 0.45, push: 80, knock: true, lunge: 26 },
  rover: { startup: 0.44, active: 0.1, recovery: 0.62, dmg: 11, reach: 98, h: "over", stun: 0.5, push: 70, knock: true, lunge: 24 },
  rthrust: { startup: 0.38, active: 0.14, recovery: 0.55, dmg: 8, reach: 74, h: "mid", stun: 0.4, push: 90, lunge: 250 },
  rlow: { startup: 0.3, active: 0.1, recovery: 0.46, dmg: 7, reach: 112, h: "low", stun: 0.36, push: 30, lunge: 40 },
  // THE GRAVEKEEPER (Level 9): a huge floating ghost with a spiked club, measured from the middle of his belly.
  //   slam    the club raised over his shoulder, then down on the ground in front of him: dash out
  //   sweep   the club swung flat across the ground at his shins: jump it
  //   quake   both arms up, then down: the ground shakes and a wave of ghost-fire runs out both ways: jump the wave
  //   summon  he backs off, raises a hand, and the dead dig their way out of the ground
  gslam: { startup: 0.62, active: 0.12, recovery: 0.9, dmg: 7, reach: 250, h: "mid", stun: 0.5, push: 70, knock: true, lunge: 30 },
  gsweep: { startup: 0.5, active: 0.18, recovery: 0.62, dmg: 2, reach: 310, h: "low", stun: 0.4, push: 60, lunge: 40 },
  /** ghost-fire thrown from his palm: one bolt, or a volley, skimming low (jump it) or at head height (dodge it) */
  gfire: { startup: 0.55, active: 0.08, recovery: 0.65, dmg: 2, reach: 0, h: "mid", stun: 0.35, push: 50 },
  gthrust: { startup: 0.5, active: 0.1, recovery: 0.6, dmg: 2, reach: 300, h: "mid", stun: 0.35, push: 70, lunge: 30 },
  gquake: { startup: 0.85, active: 0.1, recovery: 0.95, dmg: 3, reach: 215, h: "mid", stun: 0.45, push: 60, knock: true },
  gsummon: { startup: 1.1, active: 0.2, recovery: 0.55, dmg: 0, reach: 0, h: "mid", stun: 0, push: 0 },
  gwave: { startup: 0, active: 0, recovery: 0, dmg: 2, reach: 0, h: "low", stun: 0.35, push: 40 },
  // a summoned ghost's cut
  mcut: { startup: 0.55, active: 0.1, recovery: 0.75, dmg: 1, reach: 76, h: "mid", stun: 0.3, push: 30 },
  // THE SENSEI. The lesson: KAGE's own cut, at the same instant (both land); his chain, long; a throw (the
  // weapon is a projectile, the move is the drawing)
  s1: { startup: 0.07, active: 0.08, recovery: 0.24, dmg: 4, reach: 124, h: "mid", stun: 0.3, push: 26, lunge: 10 },
  schain: { startup: 0.12, active: 0.22, recovery: 0.32, dmg: 4, reach: 320, h: "mid", stun: 0.4, push: 40 },
  sthrow: { startup: 0.1, active: 0.06, recovery: 0.3, dmg: 0, reach: 0, h: "mid", stun: 0, push: 0 },
  // his blade raised over the fallen KAGE (scripted: it falls on Aki)
  sfinal: { startup: 60, active: 0.1, recovery: 0.5, dmg: 0, reach: 0, h: "mid", stun: 0, push: 0 },
  // desperate: into black smoke (startup), gone (active), and out of it behind him, already cutting
  tport: { startup: 0.5, active: 0.34, recovery: 0, dmg: 0, reach: 0, h: "mid", stun: 0, push: 0 },
  tcut: { startup: 0.46, active: 0.1, recovery: 0.6, dmg: 6, reach: 142, h: "mid", stun: 0.42, push: 60, lunge: 24 },
  tdive: { startup: 0.55, active: 0.16, recovery: 0.62, dmg: 7, reach: 96, h: "over", stun: 0.42, push: 60, air: true },
  // the Oni in him: the slam (a ground wave both ways: jump it), the fire breath (dodge it), the grab (dodge it)
  hslam: { startup: 0.72, active: 0.12, recovery: 0.85, dmg: 7, reach: 250, h: "mid", stun: 0.5, push: 80, knock: true },
  hfire: { startup: 0.66, active: 0.26, recovery: 0.95, dmg: 6, reach: 350, h: "mid", stun: 0.42, push: 70 },
  hgrab: { startup: 0.52, active: 0.14, recovery: 0.65, dmg: 7, reach: 250, h: "mid", stun: 0.6, push: 90, lunge: 40 },
};

/**
 * The sensei (Level 10). Phase 1, the lesson: he mirrors KAGE (cut for cut, jump for jump, weapon for weapon, at
 * the same instant: both blows land), he heals and KAGE doesn't, and if KAGE holds back he strikes on his own.
 * It ends at KAGE's last sliver of life: the raised blade, Aki between them (her pages), the thousand souls, the
 * final form. Phase 2: he stops playing. His only power is the teleport (behind, from above, then in chains);
 * at a quarter of his life the Oni comes through him (slam, fire, grab); at 5% it leaves him, and it is over.
 */
export const SENSEI = {
  half: 245,
  startGap: 300,
  walkIn: 190,
  walk: 120,
  hp: 100,
  clock: 999,
  /** phase 1: his healing (per second), the life he never falls below (the souls surge him back to full), KAGE's
   *  last sliver (the lesson ends there), how long KAGE may hold back before he strikes on his own */
  regen: 3.4,
  floor1: 38,
  kLast: 9,
  idleStrike: 2.3,
  /** phase 2: KAGE's blows count this much more; his this much less; KAGE never falls below this */
  kMul: 0.62,
  /** the lesson: both sides' blows count this much (a longer fight) */
  dmgScale: 0.55,
  /** the Oni's body: KAGE's blows count this much (a long fight in that form) */
  oniMul: 0.35,
  nMul: 0.22,
  kFloor: 30,
  /** where the Oni comes through, and where it leaves him */
  oniAt: 25,
  brokenAt: 5,
  /** how close bodies stand (the hybrid is huge) */
  minGap: 112,
  hybridGap: 238,
  /** KAGE's thrown arms against him (his mirror throws the same back) */
  armDmg: { knife: 4, star: 2, shards: 8, chain: 5, kusari: 6 },
  /** how high the dive comes from */
  diveH: 240,
  /** scripted moments: the fall (to the blow on Aki), the transformation, the Oni coming through, the end */
  fallStrike: 3.1,
  fallStory: 3.7,
  rise: 5.4,
  oni: 2.9,
  brokenEnd: 7.2,
};
/** Aki's moments in the lesson, over whatever she is doing: a flinch at the clash of blades, a gasp when KAGE is
 *  cut, a cry and a reaching hand when he is cut while low, sobbing as the sensei heals himself back */
export type AkiReact = "flinch" | "gasp" | "cry" | "sob";
export type SenseiStage = "p1" | "fall" | "rise" | "p2" | "oni" | "hybrid" | "broken";
export interface SenseiX {
  stage: SenseiStage;
  /** seconds in the stage */
  st: number;
  /** seconds since KAGE last pressed anything */
  idle: number;
  /** the start of KAGE's last move he mirrored, and the last of KAGE's projectiles he answered */
  seenK: number;
  seenProj: number;
  /** vanished mid-teleport (not drawn, can't be hit); where he will come out, how many teleports are still to come */
  hidden: boolean;
  tele: { mode: "behind" | "above"; n: number } | null;
  /** Aki, at the left of the field: what she is doing, for how long, where */
  aki: { state: "sit" | "afraid" | "despair" | "stand" | "rise" | "run" | "shield" | "struck" | "fallen"; t: number; x: number; react: AkiReact | null; rt: number };
  /** KAGE's form: 0 himself, 1 the thousand souls */
  form: 0 | 1;
  /** blows taken in the final form (the stars) */
  hits2: number;
  /** the rebirth's flash (1 → 0) */
  surge: number;
  /** the story the fight is waiting behind (its pages are up) */
  hold: boolean;
  /** the weapon of the move in his hands (for the drawing) */
  arm: string | null;
  /** the Oni is in him */
  hybrid: boolean;
  /** the lines already spoken (each once), the seconds until another may be, KAGE's blows landed on him in the
   *  lesson, and when the Oni began to leave him (it speaks, then goes) */
  said: string[];
  sayGap: number;
  /** KAGE's moves he has mirrored; the slow motion (1: none) */
  mirrors: number;
  slow: number;
  cuts: number;
  leaving: number;
}

/** the Gravekeeper's own measures, by his phase [learning, escalation, desperation] */
export const GRAVE = {
  /** half the arena (a wider field than the duels: room for the dead) */
  half: 420,
  /** his health and the clock: a long fight, three minutes or more */
  hp: 315,
  clock: 360,
  /** his body: how far it reaches from his middle (cuts land on it), and how close he lets KAGE come */
  body: 110,
  minGap: 185,
  walk: 150,
  su: [1.0, 0.9, 0.8],
  rc: [0.95, 0.8, 0.68],
  think: [[0.55, 0.4], [0.42, 0.32], [0.3, 0.25]] as [number, number][],
  /** seconds between summons, how many rise each time, and how many may be up at once */
  summonCd: [14, 11, 9],
  summonN: [2, 2, 3],
  cap: [2, 3, 4],
  /** a summoned ghost: health (two cuts), speed range, how long it takes to dig out */
  minionHp: 10,
  minionSpeed: [150, 195] as [number, number],
  rise: 0.9,
  /** the ground wave from the quake */
  waveSpeed: 520,
  /** his somersault has to clear a giant */
  flipH: 330,
  /** one heavy stride (lift, swing, plant), world units */
  stride: 105,
  /** a level that opens on him: how far apart they start, and how close he walks in before the fight */
  startGap: 700,
  walkIn: 330,
  /** his ghost-fire: speed, the gap between bolts in a volley, bolts per volley by phase, the two heights */
  fireSpeed: 440,
  fireGap: 0.42,
  fireN: [1, 2, 2],
  fireLow: 24,
  fireHigh: 84,
  /** his arms against the giant: enough to matter, never enough to tip the fight (they are for the dead) */
  armDmg: { knife: 1, star: 1, shards: 2, chain: 2, kusari: 3 },
  /** the shards stun him this long, and can't again for this long after */
  shardStun: 1.0,
  shardGuard: 11,
};

/** one of the dead, risen at the Gravekeeper's call */
export interface FMinion {
  id: number;
  x: number;
  hp: number;
  state: "rise" | "run" | "idle" | "attack" | "hit" | "dead";
  t: number;
  face: 1 | -1;
  speed: number;
  /** the start of the last cut of his that hit it (so one cut hits once) */
  cutAt: number;
  landed: boolean;
}
/** her phases: [learning, escalation, desperation] — startup, recovery, time between decisions, combo length */
const TEMPO = {
  su: [1.5, 1.15, 0.95],
  rc: [1.4, 1.05, 0.8],
  think: [[0.55, 0.5], [0.32, 0.38], [0.18, 0.26]] as [number, number][],
  string: [2, 3, 3],
  /** how often a decision is an attack (vs. moving), and how often that is airborne */
  aggro: [0.55, 0.7, 0.85],
  aerial: [0.18, 0.3, 0.36],
};

export type FState = "idle" | "walk" | "crouch" | "jump" | "dash" | "attack" | "block" | "hit" | "down" | "getup" | "dazed" | "dead" | "win";
export interface Fighter {
  x: number;
  /** height above the ground */
  air: number;
  vx: number;
  vy: number;
  /** facing: 1 = right */
  face: 1 | -1;
  hp: number;
  state: FState;
  /** seconds in the current state */
  t: number;
  move: FMove | null;
  /** the current move's real length (her phase stretches it): drives the drawing */
  span: number;
  /** the current move's wind-up and active time (for the drawing) */
  su?: number;
  ac?: number;
  /** the move's attack has connected (or been blocked) */
  landed: boolean;
  /** a combo follow-up (hers only) */
  queued: FMove | null;
  /** crouching (her slide's wind-up) */
  low: boolean;
  /** walking backwards (for the drawing) */
  back: boolean;
  /** remaining stun for hit / block */
  stun: number;
  /** distance covered while walking (drives the walk cycle) */
  walked: number;
  /** can't be hurt (just hit, or mid-dash) */
  inv: number;
  /** dash: cooldown left, direction */
  dashCd: number;
  dashDir: number;
  /** his dodge over the opponent: a somersault from x0 to x1, h high (null otherwise) */
  flip: { x0: number; x1: number; h: number } | null;
  /** the aerial cut is used for this jump */
  airCut: boolean;
  /** which of his two cut drawings comes next */
  alt: boolean;
  /** her: how many cuts are left in this string */
  combo: number;
}
export interface FProj {
  id: number;
  owner: "k" | "n";
  kind: "kunai" | "chain" | "wave" | "gfire" | "kknife" | "kstar" | "kshard" | "sarm";
  x: number;
  y: number;
  vx: number;
  /** the chain: how far it has gone out, out/back */
  d: number;
  out: boolean;
  hit: boolean;
  t: number;
  /** his chain: the kusarigama's heavier weight (more damage, further reach) */
  heavy?: boolean;
  /** the sensei's thrown weapon (knives, star, shard) */
  arm?: string;
}
export type FPhase = "intro" | "fight" | "finish" | "finisher" | "won" | "ko";
export interface FightState {
  /** who he is fighting (her: the Silent Kunoichi; him: the Crimson Ronin) */
  foe: Foe;
  phase: FPhase;
  /** seconds in the phase */
  pt: number;
  /** round clock (seconds left) */
  clock: number;
  /** arena centre and half-width */
  cx: number;
  half: number;
  k: Fighter;
  n: Fighter;
  projs: FProj[];
  projId: number;
  /** AI: seconds to the next decision, current intent, a held guard, the start time of his move she last read */
  ai: { next: number; intent: "approach" | "retreat" | "hold"; until: number; rng: number; seen: number; woke: boolean; counter: boolean; lastGuard: number; chain?: FMove | null };
  /** when his recent cuts started, and his whiffs (for her read on predictable attacks) */
  cuts: number[];
  whiffs: number;
  /** hits KAGE has taken (FLAWLESS when none) */
  taken: number;
  /** recent action, for the drawing: "pull" while the chain drags her in */
  pull: number;
  /** hit-stop: the fight freezes a moment on each blow */
  stop: number;
  /** the Gravekeeper's dead (empty in the other duels), the next id, and when he last called them */
  mins: FMinion[];
  /** the volley still to come from his palm: when (fight time) and how high */
  fireQ: { at: number; y: number }[];
  /** when the shards may stun him again */
  stunOk?: number;
  /** his chain out is the kusarigama's */
  heavyChain?: boolean;
  minId: number;
  summonAt: number;
  /** the opponent's full health (the Gravekeeper has far more than a swordsman) */
  nMax: number;
  /** last edge-press of each button, to read presses rather than holds */
  prev: { slash: boolean; sprint: boolean; jump: boolean; throw: boolean };
  /** the sensei's fight (Level 10) */
  sx?: SenseiX;
}

export const FIGHT = {
  hp: 100,
  clock: 99,
  intro: 2.4,
  walk: 175,
  walkBack: 140,
  jumpV: 760,
  gravity: 2300,
  jumpX: 210,
  /** they can't stand inside each other */
  minGap: 46,
  half: 215,
  chip: 0.15,
  blockStun: 0.2,
  downT: 0.75,
  getup: 0.4,
  /** his dash: how far, how long, its cooldown, how long he can't be touched in it */
  dash: 160,
  dashT: 0.2,
  dashCd: 0.55,
  dashInv: 0.18,
  /** the dodge over the opponent: a somersault (crouch, flight, landing), how high, how far past the opponent */
  flipT: 0.62,
  flipCrouch: 0.06,
  flipLand: 0.1,
  flipH: 175,
  flipPast: 26,
  flipCd: 0.75,
  /** after a hit: how long each can't be hurt again */
  invK: 0.7,
  invN: 0.18,
  hitStop: 0.06,
  /** FINISH HER: how long she stands dazed waiting for the last blow */
  finishWait: 6,
  finisher: 2.6,
  kunaiSpeed: 600,
  chainOut: 1500,
  chainReach: 330,
};

export function newFighter(x: number, face: 1 | -1): Fighter {
  return {
    x, air: 0, vx: 0, vy: 0, face, hp: FIGHT.hp, state: "idle", t: 0, move: null, span: 1, landed: false, queued: null,
    low: false, back: false, stun: 0, walked: 0, inv: 0, dashCd: 0, dashDir: 0, flip: null, airCut: false, alt: false, combo: 0,
  };
}

export function newFight(kx: number, nx: number, seed: number, foe: Foe = "kunoichi"): FightState {
  const sen = foe === "sensei";
  // (the sensei's field: Aki kneels at its left end, so the middle sits to the right of KAGE)
  const cx = sen ? kx + 80 : (kx + nx) / 2;
  return {
    foe,
    sx: sen ? { stage: "p1", st: 0, idle: 0, seenK: -1, seenProj: 0, hidden: false, tele: null, aki: { state: "sit", t: 0, x: cx - SENSEI.half + 26, react: null, rt: 0 }, form: 0, hits2: 0, surge: 0, hold: false, arm: null, hybrid: false, said: [], sayGap: 0, cuts: 0, leaving: -1, mirrors: 0, slow: 1 } : undefined,
    mins: [], minId: 1, fireQ: [], summonAt: 0, nMax: foe === "grave" ? GRAVE.hp : FIGHT.hp,
    phase: "intro", pt: 0, clock: foe === "grave" ? GRAVE.clock : sen ? SENSEI.clock : FIGHT.clock, cx, half: foe === "grave" ? GRAVE.half : sen ? SENSEI.half : FIGHT.half,
    k: newFighter(kx, nx > kx ? 1 : -1), n: { ...newFighter(nx, nx > kx ? -1 : 1), hp: foe === "grave" ? GRAVE.hp : FIGHT.hp },
    projs: [], projId: 1,
    ai: { next: 0.8, intent: "hold", until: 0, rng: (seed * 9301 + 49297) % 233280 || 1, seen: -1, woke: false, counter: false, lastGuard: -9 },
    cuts: [], whiffs: 0,
    taken: 0, pull: 0, stop: 0,
    prev: { slash: false, sprint: false, jump: false, throw: false },
  };
}

export function cloneFight(f: FightState): FightState {
  return { ...f, sx: f.sx ? { ...f.sx, aki: { ...f.sx.aki }, tele: f.sx.tele ? { ...f.sx.tele } : null, said: [...f.sx.said] } : f.sx, k: { ...f.k }, n: { ...f.n }, mins: f.mins.map((m) => ({ ...m })), fireQ: f.fireQ.map((q) => ({ ...q })), projs: f.projs.map((q) => ({ ...q })), ai: { ...f.ai }, cuts: [...f.cuts], prev: { ...f.prev } };
}

/** what the fight needs from the rest of the game */
export interface FightHost {
  groundAt(x: number): number;
  emit(e: FightEvent): void;
  /** spend a chain-kunai charge (false when there is none) */
  /** spend a charge of the weapon in his hand: which it was (null: none to spend). `chainFree`: whether a chain
   *  weapon may go (one chain out at a time) */
  useCharge(chainFree?: boolean): string | null;
}
export type FightEvent =
  | { type: "fphase"; phase: FPhase | "round" | "flawless" }
  | { type: "fhit"; by: "k" | "n"; x: number; y: number; dmg: number; blocked: boolean; move: FMove; knock: boolean }
  | { type: "fswing"; by: "k" | "n"; move: FMove }
  | { type: "fpull" }
  | { type: "fjump"; by: "k" | "n" }
  | { type: "fdash" }
  /** the Gravekeeper: the ground breaks where the dead will rise; one of them is cut down; the quake lands */
  | { type: "fsummon"; xs: number[] }
  | { type: "fminion"; x: number; dead: boolean }
  | { type: "fquake"; x: number }
  | { type: "fstomp"; x: number }
  | { type: "ffire"; x: number; y: number }
  | { type: "fstun"; x: number }
  /** the sensei: a stage of his fight begins; the fight waits behind story pages; he heals back to full; he goes into
   *  smoke / comes out of it; the blow falls on Aki */
  | { type: "fstage"; stage: SenseiStage }
  | { type: "fstory"; id: "sacrifice" | "oni" }
  /** a line spoken in the fight (a speech bubble by the one who says it) */
  | { type: "fsay"; id: string; who: "kage" | "sensei" | "oni" | "aki"; text: string }
  | { type: "fsurge" }
  | { type: "ftele"; out: boolean; x: number }
  | { type: "fslay"; x: number };

/** the runner's own buttons */
export interface FightInput {
  jump?: boolean;
  slash?: boolean;
  sprint?: boolean;
  throw?: boolean;
}

const rnd = (f: FightState) => {
  f.ai.rng = (f.ai.rng * 9301 + 49297) % 233280;
  return f.ai.rng / 233280;
};

/** her phase: 0 learning, 1 escalation, 2 desperation */
export function herPhase(f: FightState) {
  const p = (f.n.hp / (f.nMax || FIGHT.hp)) * 100;
  return p > 66 ? 0 : p > 33 ? 1 : 2;
}

/** a move's real timings for this fighter (hers stretch or tighten with her phase) */
export function moveTiming(f: FightState, F: Fighter, m: FMove) {
  return timing(f, F, m);
}
function timing(f: FightState, F: Fighter, m: FMove) {
  const d = MOVES[m];
  if (F !== f.n || f.foe === "sensei") return { su: d.startup, ac: d.active, rc: d.recovery };
  const P = herPhase(f);
  if (f.foe === "grave") return { su: d.startup * GRAVE.su[P], ac: d.active, rc: d.recovery * GRAVE.rc[P] };
  // the Ronin is a heavier, slower fighter than she is: longer tells, longer openings
  const slow = f.foe === "ronin" ? 1.12 : 1;
  return { su: d.startup * TEMPO.su[P] * slow, ac: d.active, rc: d.recovery * TEMPO.rc[P] * slow };
}

/** one fixed step of the fight */
export function stepFight(f: FightState, inp: FightInput, dt: number, host: FightHost) {
  // presses, not holds
  const press = {
    slash: !!inp.slash && !f.prev.slash, sprint: !!inp.sprint && !f.prev.sprint,
    jump: !!inp.jump && !f.prev.jump, throw: !!inp.throw && !f.prev.throw,
  };
  f.prev = { slash: !!inp.slash, sprint: !!inp.sprint, jump: !!inp.jump, throw: !!inp.throw };
  // (the sensei's fight waits, still, behind its story pages)
  if (f.sx?.hold) return;
  if (f.sx) {
    // Aki runs between them: everything slows (not too much)
    const a = f.sx.aki.state;
    const want = f.sx.stage === "fall" && (a === "rise" || a === "run" || a === "shield") ? 0.5 : 1;
    f.sx.slow += (want - f.sx.slow) * Math.min(1, dt * 6);
    dt *= f.sx.slow;
    if (press.slash || press.jump || press.sprint || press.throw) f.sx.idle = 0;
    else f.sx.idle += dt;
  }
  // a blow lands: everything holds still for a moment
  if (f.stop > 0) {
    f.stop = Math.max(0, f.stop - dt);
    return;
  }
  f.pt += dt;
  const { k, n } = f;

  if (f.phase === "intro") {
    // the Gravekeeper, from across the arena: he walks in on KAGE while the DUEL band is up, and the fight
    // starts once he is in reach of him
    const far = (f.foe === "grave" && Math.abs(n.x - k.x) > GRAVE.walkIn) || (f.foe === "sensei" && Math.abs(n.x - k.x) > SENSEI.walkIn);
    if (far && f.pt < 9) {
      const toward = k.x > n.x ? 1 : -1;
      n.state = "walk";
      n.back = false;
      n.face = toward as 1 | -1;
      n.vx = toward * (f.foe === "sensei" ? SENSEI.walk : GRAVE.walk);
      if (f.foe === "sensei") {
        n.x += n.vx * dt;
        n.walked += Math.abs(n.vx) * dt;
      } else graveStride(n, dt, host);
    } else if (n.state === "walk") {
      n.state = "idle";
      n.vx = 0;
    }
    if (f.pt >= FIGHT.intro && !(far && f.pt < 9)) setPhase(f, "fight", host);
    face(f);
    settle(k, dt);
    if (n.state !== "walk") settle(n, dt);
    else n.t += dt;
    return;
  }
  if (f.sx && f.phase !== "won") {
    // the scripted moments run their own course (nothing else moves the way the fight does)
    if (senseiStage(f, dt, host)) return;
  }
  if (f.phase === "fight" && !f.sx) {
    f.clock = Math.max(0, f.clock - dt);
    if (f.clock === 0) {
      // time: whoever is ahead wins it
      if (k.hp / FIGHT.hp >= n.hp / (f.nMax || FIGHT.hp)) toFinish(f, host);
      else return toKO(f, host);
    }
  }
  // (the dead keep burning away whatever the phase)
  if (f.phase !== "fight" && f.mins.length) {
    for (const m of f.mins) m.t += dt;
    f.mins = f.mins.filter((m) => !(m.state === "dead" && m.t > 1.2));
  }
  if (f.phase === "finisher") {
    stepFinisher(f, dt, host);
    return;
  }
  if (f.phase === "won" || f.phase === "ko") {
    settle(k, dt);
    settle(n, dt);
    return;
  }

  face(f);
  for (const F of [k, n]) {
    if (F.inv > 0) F.inv = Math.max(0, F.inv - dt);
    if (F.dashCd > 0) F.dashCd = Math.max(0, F.dashCd - dt);
  }
  // ── KAGE
  control(f, k, n, press, host);
  // ── HER
  if (f.phase === "fight") (f.foe === "ronin" ? thinkRonin : f.foe === "grave" ? thinkGrave : f.foe === "sensei" ? thinkSensei : think)(f, dt, host);
  else if (f.phase === "finish") {
    // dazed, swaying, waiting for the last blow
    n.state = "dazed";
    n.move = null;
    if (f.pt >= FIGHT.finishWait) {
      // he let the moment pass: she simply falls
      n.state = "dead";
      n.t = 0;
      setPhase(f, "won", host);
    }
  }
  for (const F of [k, n]) physics(f, F, dt, host);
  separate(f);
  attacks(f, k, n, host);
  attacks(f, n, k, host);
  if (f.foe === "grave") minions(f, dt, host);
  projectiles(f, dt, host);
  if (f.pull > 0) f.pull = Math.max(0, f.pull - dt);
  // (the sensei's fight is never lost, and he is never simply killed: the stages decide)
  if (f.sx) {
    k.hp = Math.max(f.sx.form ? SENSEI.kFloor : 2, k.hp);
    return;
  }
  if (k.hp <= 0 && f.phase === "fight") toKO(f, host);
  else if (n.hp <= 0 && f.phase === "fight") toFinish(f, host);
}

function setPhase(f: FightState, p: FPhase, host: FightHost) {
  f.phase = p;
  f.pt = 0;
  host.emit({ type: "fphase", phase: p });
}

function toFinish(f: FightState, host: FightHost) {
  // his dead go back to the ground with him
  for (const m of f.mins) if (m.state !== "dead") {
    m.state = "dead";
    m.t = 0;
  }
  f.n.hp = 0;
  f.n.state = "dazed";
  f.n.move = null;
  f.n.t = 0;
  f.n.air = 0;
  f.n.vy = 0;
  f.projs = [];
  setPhase(f, "finish", host);
}

function toKO(f: FightState, host: FightHost) {
  f.k.hp = 0;
  f.k.state = "dead";
  f.k.t = 0;
  f.k.air = 0;
  f.k.vy = 0;
  f.n.state = "win";
  f.n.move = null;
  setPhase(f, "ko", host);
}

/** the last blow: he closes in and cuts through her; she falls */
function stepFinisher(f: FightState, dt: number, host: FightHost) {
  const { k, n } = f;
  k.t += dt;
  n.t += dt;
  const T = f.pt;
  if (T < 0.35) {
    // a dash past her
    const target = n.x + k.face * 70;
    k.x += (target - k.x) * Math.min(1, dt * 12);
  } else if (n.state !== "dead") {
    n.state = "dead";
    n.t = 0;
  }
  if (T >= FIGHT.finisher) {
    k.state = "win";
    k.t = 0;
    setPhase(f, "won", host);
    if (f.taken === 0) host.emit({ type: "fphase", phase: "flawless" });
  }
  settle(k, dt);
  settle(n, dt);
}

function face(f: FightState) {
  const { k, n } = f;
  // KAGE always tracks her (even in the air), except mid-swing, mid-dash or reeling
  if (!(k.state === "attack" || k.state === "dash" || k.state === "hit" || k.state === "down" || k.state === "dead") && Math.abs(n.x - k.x) > 4) k.face = n.x > k.x ? 1 : -1;
  // she turns when she is free to (her flip turns her itself, at the top of the arc)
  if (n.air > 0 || n.state === "attack" || n.state === "hit" || n.state === "down" || n.state === "dead") return;
  if (Math.abs(k.x - n.x) > 4) n.face = k.x > n.x ? 1 : -1;
}

/** one of his thrown arms in flight: the dead in its path first, then the opponent */
function kArm(f: FightState, q: FProj, dt: number, host: FightHost) {
  const { n } = f;
  q.t += dt;
  const hurtMin = (m: FMinion, dmg: number) => {
    m.hp -= dmg;
    if (m.hp <= 0) {
      m.state = "dead";
      m.t = 0;
    } else {
      m.state = "hit";
      m.t = 0;
    }
    host.emit({ type: "fminion", x: m.x, dead: m.hp <= 0 });
  };
  const hurtN = (dmg: number, x: number, y: number, move: string) => {
    if (n.state === "dead" || n.state === "down" || n.inv > 0 || f.sx?.hidden) return;
    if (f.sx) dmg = senseiArm(f, dmg);
    n.hp = Math.max(0, n.hp - dmg);
    host.emit({ type: "fhit", by: "k", x, y, dmg, blocked: false, move: move as FMove, knock: false });
  };
  if (q.kind === "kshard") {
    // the shards: up off KAGE's head in an arc high over the field, and down on him (and on the dead around him)
    const s = Math.min(1, q.t / 0.5), k = f.k;
    q.x = k.x + (n.x - k.x) * s;
    q.y = k.air + 120 + (1 - (2 * s - 1) ** 2) * 260 - s * s * 60;
    if (q.t >= 0.5 && !q.hit) {
      q.hit = true;
      hurtN(f.sx ? SENSEI.armDmg.shards : GRAVE.armDmg.shards, n.x, 90, "kodachi");
      // the shards stun him: whatever he was doing is broken off, and he reels (not again too soon after)
      if (f.foe === "grave" && n.hp > 0 && n.state !== "dead" && f.pt >= (f.stunOk ?? 0)) {
        n.state = "hit";
        n.t = 0;
        n.move = null;
        n.vx = 0;
        n.stun = GRAVE.shardStun;
        f.fireQ.length = 0;
        f.stunOk = f.pt + GRAVE.shardStun + GRAVE.shardGuard;
        host.emit({ type: "fstun", x: n.x });
      }
      for (const m of f.mins) if (m.state !== "dead" && Math.abs(m.x - n.x) < 160) hurtMin(m, 10);
    }
    return;
  }
  q.x += q.vx * dt;
  const dir = Math.sign(q.vx);
  for (const m of f.mins) {
    if (m.state === "dead" || m.state === "rise" || q.y > 140) continue;
    if (Math.abs(m.x - q.x) < 26) {
      q.hit = true;
      hurtMin(m, q.kind === "kknife" ? 10 : 6);
      return;
    }
  }
  const body = f.foe === "grave" ? GRAVE.body * 0.6 : 22;
  if ((q.x - n.x) * dir > -body && Math.abs(q.x - n.x) < body + 30 && q.y < (f.foe === "grave" ? 300 : 130) + n.air && q.y > n.air - 10) {
    q.hit = true;
    hurtN(f.sx ? (q.kind === "kknife" ? SENSEI.armDmg.knife : SENSEI.armDmg.star) : q.kind === "kknife" ? GRAVE.armDmg.knife : GRAVE.armDmg.star, q.x, q.y, "light1");
    return;
  }
  if (Math.abs(q.x - f.cx) > f.half + 260) q.hit = true;
}

/**
 * The Gravekeeper's heavy steps: each stride lifts, swings and plants; he surges mid-stride and all but stops on
 * the plant (the speed rises and falls with the stride, averaging his walking pace), and each plant lands.
 */
function graveStride(F: Fighter, dt: number, host: FightHost) {
  const u = (F.walked / GRAVE.stride) % 1;
  const m = 0.12 + 1.76 * Math.sin(Math.PI * u) ** 2;
  const step = F.vx * m * dt;
  const before = Math.floor(F.walked / GRAVE.stride);
  F.x += step;
  F.walked += Math.abs(step);
  if (Math.floor(F.walked / GRAVE.stride) > before) host.emit({ type: "fstomp", x: F.x + F.face * 40 });
}

function settle(F: Fighter, dt: number) {
  // (the fight stopped mid-somersault: he drops out of it where he is)
  if (F.flip) {
    F.flip = null;
    F.state = "idle";
    F.vy = 0;
  }
  F.t += dt;
  if (F.air > 0 || F.vy !== 0) {
    F.vy += FIGHT.gravity * dt;
    F.air -= F.vy * dt;
    if (F.air <= 0) {
      F.air = 0;
      F.vy = 0;
    }
  }
}

function canAct(F: Fighter) {
  return F.state === "idle" || F.state === "walk" || F.state === "crouch";
}

function startMove(f: FightState, F: Fighter, m: FMove, host: FightHost) {
  const T = timing(f, F, m);
  F.state = "attack";
  F.move = m;
  F.t = 0;
  F.span = T.su + T.ac + T.rc;
  F.su = T.su;
  F.ac = T.ac;
  F.landed = false;
  F.queued = null;
  F.low = m === "nslide" || m === "rlow";
  host.emit({ type: "fswing", by: F === f.k ? "k" : "n", move: m });
}

/** KAGE: the runner's four buttons */
function control(f: FightState, k: Fighter, n: Fighter, press: { slash: boolean; sprint: boolean; jump: boolean; throw: boolean }, host: FightHost) {
  if (f.phase !== "fight" && f.phase !== "finish") return;
  if (f.sx && f.sx.stage !== "p1" && f.sx.stage !== "p2" && f.sx.stage !== "hybrid") return;
  const toward = n.x > k.x ? 1 : -1;
  // the finishing blow: SLASH (he closes the distance himself)
  if (f.phase === "finish" && press.slash && k.air === 0 && (k.state === "idle" || k.state === "attack" || k.state === "dash")) {
    k.face = toward as 1 | -1;
    k.state = "attack";
    k.move = "light1";
    k.span = 0.6;
    k.t = 0;
    setPhase(f, "finisher", host);
    return;
  }
  // in the air: one aerial cut per jump
  if (k.state === "jump") {
    if (press.slash && !k.airCut) {
      k.airCut = true;
      startMove(f, k, "jslash", host);
    }
    return;
  }
  if (!canAct(k)) return;
  if (press.throw) {
    const used = host.useCharge(!f.projs.some((q) => q.kind === "chain"));
    if (used) {
      const face = (n.x > k.x ? 1 : -1) as 1 | -1;
      k.face = face;
      if (used === "chain-kunai" || used === "kusarigama") {
        f.heavyChain = used === "kusarigama";
        startMove(f, k, "chain", host);
      } else if (used === "naginata") startMove(f, k, "knagi", host);
      else if (used === "odachi") startMove(f, k, "kodachi", host);
      else if (used === "knives") f.projs.push({ id: f.projId++, owner: "k", kind: "kknife", x: k.x + face * 30, y: 62 + k.air, vx: face * 980, d: 0, out: true, hit: false, t: 0 });
      else if (used === "shuriken") for (const y of [34, 64, 96]) f.projs.push({ id: f.projId++, owner: "k", kind: "kstar", x: k.x + face * 28, y: y + k.air, vx: face * 820, d: 0, out: true, hit: false, t: 0 });
      else if (used === "obsidian-shards") f.projs.push({ id: f.projId++, owner: "k", kind: "kshard", x: n.x, y: 420, vx: 0, d: 0, out: true, hit: false, t: 0 });
      return;
    }
  }
  if (press.slash) {
    // (against the Gravekeeper: he cuts at whatever is nearest, the boss or one of the dead behind him)
    if (f.foe === "grave") {
      let best = Math.abs(n.x - k.x) - GRAVE.body, dir = n.x > k.x ? 1 : -1;
      for (const m of f.mins) if (m.state !== "dead" && Math.abs(m.x - k.x) < best) {
        best = Math.abs(m.x - k.x);
        dir = m.x >= k.x ? 1 : -1;
      }
      k.face = dir as 1 | -1;
    }
    // one strike per press, the two drawings taking turns
    startMove(f, k, k.alt ? "light2" : "light1", host);
    k.alt = !k.alt;
    f.cuts.push(f.pt);
    if (f.cuts.length > 4) f.cuts.shift();
    if (Math.abs(n.x - k.x) > MOVES.light1.reach + 40 && n.air < 60) f.whiffs++;
    return;
  }
  if (press.sprint && k.dashCd === 0) {
    dash(f, k, n, host);
    return;
  }
  if (press.jump) {
    // straight up, where he stands
    k.state = "jump";
    k.t = 0;
    k.vy = -FIGHT.jumpV;
    k.air = 0.01;
    k.vx = 0;
    k.airCut = false;
    host.emit({ type: "fjump", by: "k" });
    return;
  }
  if (k.state !== "idle") k.t = 0;
  k.state = "idle";
  k.vx = 0;
}

/**
 * The dash reads the fight: out of the way of whatever she is doing (past her if his back is to the wall),
 * in to her when she is far and not attacking.
 */
function dash(f: FightState, k: Fighter, n: Fighter, host: FightHost) {
  const toward = n.x > k.x ? 1 : -1;
  const dist = Math.abs(n.x - k.x);
  const threat = n.state === "attack" || (n.state === "jump" && !!n.move) || f.projs.some((q) => q.owner === "n" && (q.x - k.x) * -Math.sign(q.vx) < 320 && (q.x - k.x) * -Math.sign(q.vx) > -10);
  // a blow coming, or too close: a somersault over the opponent, landing behind (when there is room there)
  const gap = f.foe === "grave" ? GRAVE.minGap : f.sx ? (f.sx.hybrid ? SENSEI.hybridGap : SENSEI.minGap) : FIGHT.minGap;
  const land = n.x + toward * (gap + FIGHT.flipPast);
  const room = Math.abs(land - f.cx) <= f.half - 8;
  if ((threat || dist < 150) && room && dist < 560 && n.air < 60) {
    k.state = "dash";
    k.t = 0;
    k.dashDir = toward;
    k.face = toward as 1 | -1;
    k.vx = 0;
    k.flip = { x0: k.x, x1: land, h: f.foe === "grave" || f.sx?.hybrid ? GRAVE.flipH : FIGHT.flipH };
    k.inv = Math.max(k.inv, FIGHT.flipT);
    k.dashCd = FIGHT.flipCd;
    host.emit({ type: "fdash" });
    return;
  }
  const behind = k.x - toward * FIGHT.dash;
  const wall = Math.abs(behind - f.cx) > f.half - 10;
  let dir: number;
  if (threat || dist < 100) dir = wall && n.air < 40 ? toward : -toward;
  else if (dist > 150) dir = toward;
  else dir = wall ? toward : -toward;
  k.state = "dash";
  k.t = 0;
  k.dashDir = dir;
  k.inv = Math.max(k.inv, FIGHT.dashInv);
  k.dashCd = FIGHT.dashCd;
  // in to her: stop short of her; past her: all the way through
  const throughHer = dir === toward && (threat || dist < 100);
  const len = dir === toward && !throughHer ? Math.min(FIGHT.dash, Math.max(0, dist - 80)) : FIGHT.dash;
  k.vx = (dir * len) / FIGHT.dashT;
  host.emit({ type: "fdash" });
}

/** her mind: the five patterns, spacing, reading him */
function think(f: FightState, dt: number, host: FightHost) {
  const { k, n } = f;
  const ai = f.ai;
  const P = herPhase(f);
  const dist = Math.abs(k.x - n.x);
  const toward = k.x > n.x ? 1 : -1;
  // her strings run on by themselves (each cut its own swing)
  if (n.state === "attack" && n.move) {
    const d = MOVES[n.move];
    // (a string always ends on the big third cut, with its long recovery: his opening)
    if (d.next && n.combo > 1 && !n.queued && n.t >= timing(f, n, n.move).su) {
      n.queued = n.combo === 2 ? "n3" : d.next[0];
    }
    return;
  }
  // E: her guard, then the counter
  if (n.state === "block") {
    const threat = k.state === "attack" || f.projs.some((q) => q.owner === "k");
    if (f.pt < ai.until || (threat && n.t < 0.7)) return;
    n.state = "idle";
    n.t = 0;
    if (ai.counter && dist < 110) {
      ai.counter = false;
      n.combo = 1 + (P > 0 ? 1 : 0);
      return startMove(f, n, "n1", host);
    }
    ai.counter = false;
  }
  if (!canAct(n)) return;
  // E: his cut coming at her: a guard when it was predictable (mashing, swinging at air), never every time
  const kd = k.state === "attack" && k.move && k.move !== "chain" ? MOVES[k.move] : null;
  const moveAt = Math.round((f.pt - k.t) * 1000);
  const fresh = kd && k.t < 0.06 && ai.seen !== moveAt;
  if (fresh) ai.seen = moveAt;
  if (fresh && dist < kd!.reach + 50) {
    const recent = f.cuts.filter((t) => f.pt - t < 1.6).length;
    const predictable = recent >= 3 || f.whiffs >= 2;
    const sinceGuard = f.pt - ai.lastGuard;
    const p = (predictable ? 0.55 : 0.12) + 0.08 * P - (sinceGuard < 1 ? 0.3 : 0);
    if (rnd(f) < p) {
      n.state = "block";
      n.t = 0;
      n.vx = 0;
      ai.until = f.pt + 0.3;
      ai.lastGuard = f.pt;
      // she answers mashing with a counter
      ai.counter = predictable && rnd(f) < 0.75;
      if (f.whiffs > 0) f.whiffs--;
      return;
    }
  }
  // back on her feet after a blow: she answers at once — guard up, a quick cut, or out (and a kunai)
  if (ai.woke) {
    ai.woke = false;
    const r0 = rnd(f);
    if (dist < 120) {
      if (r0 < 0.3) {
        n.state = "block";
        n.t = 0;
        n.vx = 0;
        ai.until = f.pt + 0.35;
        ai.lastGuard = f.pt;
        ai.counter = rnd(f) < 0.5;
        return;
      }
      if (r0 < 0.55) {
        n.combo = 1 + (P > 0 ? 1 : 0);
        return startMove(f, n, "n1", host);
      }
      if (r0 < 0.75) return backflip(f, host, rnd(f) < 0.6);
    }
  }
  // walking into his reach: she decides now, not when her last decision runs out
  if (ai.intent === "approach" && dist < 110 && ai.next > 0.05) ai.next = 0.05;
  ai.next -= dt;
  if (ai.next > 0) {
    // keep doing what she decided
    const want = ai.intent === "approach" ? toward : ai.intent === "retreat" ? -toward : 0;
    if (want && !(ai.intent === "approach" && dist < 74)) {
      n.state = "walk";
      n.back = want !== toward;
      n.vx = want * (n.back ? FIGHT.walkBack : FIGHT.walk * (1 + 0.15 * P));
    } else {
      n.state = "idle";
      n.vx = 0;
    }
    return;
  }
  // a new decision
  const [t0, tr] = TEMPO.think[P];
  ai.next = t0 + rnd(f) * tr;
  if (k.state === "down" || k.state === "getup") {
    ai.intent = dist > 140 ? "approach" : "hold";
    return;
  }
  const r = rnd(f);
  const attack = r < TEMPO.aggro[P];
  if (!attack) {
    ai.intent = dist > 150 ? "approach" : rnd(f) < 0.5 ? "retreat" : "hold";
    return;
  }
  const r2 = rnd(f);
  // B: the leap over him (more and more often)
  if (r2 < TEMPO.aerial[P] && dist < 300) return flip(f, host, P > 0 && rnd(f) < 0.25 + 0.15 * P);
  if (dist < 110) {
    // C: a string (or a kick to open him up)
    if (r2 < 0.6) {
      n.combo = TEMPO.string[P];
      return startMove(f, n, "n1", host);
    }
    if (r2 < 0.68) return startMove(f, n, "nkick", host);
    // B (close): over his head
    if (r2 < 0.82) return flip(f, host, P > 0 && rnd(f) < 0.3);
    // D: out, then kunai
    return backflip(f, host, true);
  }
  if (dist < 300) {
    // A: the slide
    if (r2 < 0.55) return startMove(f, n, "nslide", host);
    // D: kunai
    if (r2 < 0.8) return startMove(f, n, "nkunai", host);
    ai.intent = "approach";
    return;
  }
  if (r2 < 0.5) return startMove(f, n, "nkunai", host);
  ai.intent = "approach";
}

/**
 * The Ronin's mind. He advances steadily and rarely gives ground; he guards more than she does (and always
 * punishes mashing); his attacks are fewer and heavier, each with a long tell and a long recovery.
 */
function thinkRonin(f: FightState, dt: number, host: FightHost) {
  const { k, n } = f;
  const ai = f.ai;
  const P = herPhase(f);
  const dist = Math.abs(k.x - n.x);
  const toward = k.x > n.x ? 1 : -1;
  // his strings run on by themselves: cut, return cut, and (once he means it) the rising cut
  if (n.state === "attack" && n.move) {
    const d = MOVES[n.move];
    if (d.next && n.combo > 1 && !n.queued && n.t >= timing(f, n, n.move).su) n.queued = d.next[0];
    return;
  }
  // his guard, then the counter
  if (n.state === "block") {
    const threat = k.state === "attack" || f.projs.some((q) => q.owner === "k");
    if (f.pt < ai.until || (threat && n.t < 0.8)) return;
    n.state = "idle";
    n.t = 0;
    if (ai.counter && dist < 125) {
      ai.counter = false;
      // the counter: a quick cut-and-return, or (after a long guard) the cleave
      if (n.t > 0.5 && rnd(f) < 0.4) return startMove(f, n, "rover", host);
      n.combo = 2;
      return startMove(f, n, "r1", host);
    }
    ai.counter = false;
  }
  if (!canAct(n)) return;
  // his cut coming at him: a disciplined guard, more often than hers
  const kd = k.state === "attack" && k.move && k.move !== "chain" ? MOVES[k.move] : null;
  const moveAt = Math.round((f.pt - k.t) * 1000);
  const fresh = kd && k.t < 0.06 && ai.seen !== moveAt;
  if (fresh) ai.seen = moveAt;
  if (fresh && dist < kd!.reach + 50) {
    const recent = f.cuts.filter((t) => f.pt - t < 1.6).length;
    const predictable = recent >= 3 || f.whiffs >= 2;
    const sinceGuard = f.pt - ai.lastGuard;
    const p = (predictable ? 0.55 : 0.14) + 0.06 * P - (sinceGuard < 1 ? 0.3 : 0);
    if (rnd(f) < p) {
      n.state = "block";
      n.t = 0;
      n.vx = 0;
      ai.until = f.pt + 0.35;
      ai.lastGuard = f.pt;
      ai.counter = predictable || rnd(f) < 0.4;
      if (f.whiffs > 0) f.whiffs--;
      return;
    }
  }
  // back on his feet: guard, or answer with a cut, or a step back to set up the thrust
  if (ai.woke) {
    ai.woke = false;
    const r0 = rnd(f);
    if (dist < 125) {
      if (r0 < 0.35) {
        n.state = "block";
        n.t = 0;
        n.vx = 0;
        ai.until = f.pt + 0.4;
        ai.lastGuard = f.pt;
        ai.counter = rnd(f) < 0.6;
        return;
      }
      if (r0 < 0.55) {
        n.combo = 2;
        return startMove(f, n, "r1", host);
      }
      if (r0 < 0.72) return startMove(f, n, "rlow", host);
      ai.intent = "retreat";
      ai.next = 0.45;
    }
  }
  if (ai.intent === "approach" && dist < 125 && ai.next > 0.05) ai.next = 0.05;
  ai.next -= dt;
  if (ai.next > 0) {
    const want = ai.intent === "approach" ? toward : ai.intent === "retreat" ? -toward : 0;
    if (want && !(ai.intent === "approach" && dist < 90)) {
      n.state = "walk";
      n.back = want !== toward;
      // a measured, heavy walk
      n.vx = want * (n.back ? FIGHT.walkBack * 0.8 : FIGHT.walk * (0.75 + 0.1 * P));
    } else {
      n.state = "idle";
      n.vx = 0;
    }
    return;
  }
  const [t0, tr] = TEMPO.think[P];
  ai.next = (t0 + rnd(f) * tr) * 1.1;
  if (k.state === "down" || k.state === "getup") {
    ai.intent = dist > 150 ? "approach" : "hold";
    return;
  }
  const r = rnd(f);
  if (r >= TEMPO.aggro[P] + 0.05) {
    // he rarely gives ground: mostly he closes in, or holds his stance
    ai.intent = dist > 130 ? "approach" : rnd(f) < 0.2 ? "retreat" : "hold";
    return;
  }
  const r2 = rnd(f);
  if (dist < 125) {
    // close: a string (two cuts, three once he is hurt), the cleave, the sweep, or a guard that baits him
    if (r2 < 0.34) {
      n.combo = P === 0 ? 2 : 3;
      return startMove(f, n, "r1", host);
    }
    if (r2 < 0.58) return startMove(f, n, "rover", host);
    if (r2 < 0.78) return startMove(f, n, "rlow", host);
    // or a step back, to set up the thrust
    if (r2 < 0.88) {
      ai.intent = "retreat";
      ai.next = 0.45;
      return;
    }
    n.state = "block";
    n.t = 0;
    n.vx = 0;
    ai.until = f.pt + 0.6;
    ai.lastGuard = f.pt;
    ai.counter = true;
    return;
  }
  if (dist < 330) {
    // middle distance: the thrust (his signature), the sweep stepping in, or he closes in
    if (r2 < 0.5) return startMove(f, n, "rthrust", host);
    if (r2 < 0.68 && dist < 200) return startMove(f, n, "rlow", host);
    ai.intent = "approach";
    return;
  }
  ai.intent = "approach";
}

/** a blow on KAGE from anything but the two fighters' own swings (the quake's wave, the dead's cuts) */
function hurtK(f: FightState, x: number, move: FMove, host: FightHost, dmgIn?: number) {
  const k = f.k, m = MOVES[move];
  const dmg = f.sx ? senseiHurt(f, dmgIn ?? m.dmg) : m.dmg;
  k.hp = Math.max(0, k.hp - dmg);
  f.taken++;
  const dir = k.x >= x ? 1 : -1;
  k.inv = FIGHT.invK;
  k.move = null;
  if (m.knock && k.air === 0) {
    k.state = "down";
    k.t = 0;
    k.vx = dir * 160;
  } else {
    k.state = "hit";
    k.t = 0;
    k.stun = m.stun;
    k.vx = dir * m.push * 3;
    if (k.air > 0) k.vy = Math.min(k.vy, -200);
  }
  f.stop = FIGHT.hitStop;
  host.emit({ type: "fhit", by: "n", x: (x + k.x) / 2, y: m.h === "low" ? 20 : 50, dmg, blocked: false, move, knock: !!m.knock });
}

/**
 * The Gravekeeper's mind. He drifts in slowly and never gives ground in a fight; close, his club (the slam, the
 * sweep, the quake), each with a long tell and a long recovery; and every so often he backs off and calls up the
 * dead (more often, and more of them, as he weakens). He is still the main threat while they are up.
 */
function thinkGrave(f: FightState, dt: number, host: FightHost) {
  const { k, n } = f;
  const ai = f.ai;
  const P = herPhase(f);
  const dist = Math.abs(k.x - n.x);
  const toward = k.x > n.x ? 1 : -1;
  if (n.state === "attack") return;
  if (!canAct(n)) return;
  const up = f.mins.filter((m) => m.state !== "dead").length;
  const summonDue = f.pt - f.summonAt > GRAVE.summonCd[P] && up < GRAVE.cap[P] && f.pt > 3;
  // the summon: first he backs away (to make room), then the call
  if (summonDue && ai.intent !== "retreat") {
    ai.intent = "retreat";
    ai.next = 1.3;
  }
  ai.next -= dt;
  if (ai.next > 0) {
    const want = ai.intent === "approach" ? toward : ai.intent === "retreat" ? -toward : 0;
    const wall = Math.abs(n.x - want * 20 - f.cx) > f.half - 30 && want === -toward;
    if (want && !wall && !(ai.intent === "approach" && dist < GRAVE.minGap + 20)) {
      n.state = "walk";
      n.back = want !== toward;
      n.vx = want * GRAVE.walk * (n.back ? 1.1 : 1 + 0.15 * P);
    } else {
      n.state = "idle";
      n.vx = 0;
    }
    return;
  }
  // a blow rolling on from the last
  if (ai.chain) {
    const m = ai.chain;
    ai.chain = null;
    if ((m === "gfire" || dist < MOVES[m].reach + 50) && k.state !== "down") {
      const [c0, cr] = GRAVE.think[P];
      ai.next = c0 + rnd(f) * cr;
      return startMove(f, n, m, host);
    }
  }
  // (he calls them only with room in front of him for them to rise: until then he keeps backing off)
  const atWall = Math.abs(n.x - toward * 30 - f.cx) > f.half - 30;
  if (summonDue && dist < 300 && !atWall) {
    ai.intent = "retreat";
    ai.next = 0.3;
    return;
  }
  if (summonDue) {
    n.vx = 0;
    f.summonAt = f.pt;
    ai.intent = "hold";
    return startMove(f, n, "gsummon", host);
  }
  const [t0, tr] = GRAVE.think[P];
  ai.next = t0 + rnd(f) * tr;
  if (k.state === "down" || k.state === "getup") {
    ai.intent = dist > 200 ? "approach" : "hold";
    return;
  }
  const r = rnd(f), r2 = rnd(f);
  // (his blows run into one another: the slam rolls on into the sweep, the sweep into the thrust)
  const go = (m: FMove, then: FMove | null, p: number) => {
    if (then && r2 < p + 0.1 * P) {
      ai.chain = then;
      ai.next = 0.05;
    }
    return startMove(f, n, m, host);
  };
  if (dist < 265) {
    if (r < 0.32) return go("gslam", "gsweep", 0.4);
    if (r < 0.57) return go("gsweep", "gthrust", 0.35);
    if (r < 0.75) return go("gthrust", null, 0);
    if (r < 0.88) return go("gquake", null, 0);
    if (r < 0.96 && !f.fireQ.length) {
      // a heavy step back out of reach, then ghost-fire across the gap
      ai.intent = "retreat";
      ai.next = 0.75;
      ai.chain = "gfire";
      return;
    }
    ai.intent = "hold";
    return;
  }
  if (dist < 400) {
    // from a little further: the long sweep stepping in, the thrust, the quake's wave, or ghost-fire
    if (r < 0.22) return go("gsweep", "gthrust", 0.25);
    if (r < 0.42) return go("gthrust", null, 0);
    if (r < 0.6) return go("gquake", null, 0);
    if (r < 0.78 && !f.fireQ.length) return go("gfire", null, 0);
  } else if (r < 0.55 && !f.fireQ.length && !f.projs.some((q) => q.kind === "gfire" && !q.hit)) {
    // far off: he does not just trudge after him, he throws ghost-fire across the arena
    return go("gfire", null, 0);
  }
  ai.intent = "approach";
}

/** the risen dead: they dig out, run at him, cut; two cuts break them into ghost-fire */
function minions(f: FightState, dt: number, host: FightHost) {
  const { k, n } = f;
  const P = herPhase(f);
  // the call: the ground breaks in a few places away from him (and from the Gravekeeper), and they climb out
  if (n.state === "attack" && n.move === "gsummon" && !n.landed) {
    const T = timing(f, n, "gsummon");
    if (n.t >= T.su) {
      n.landed = true;
      const up = f.mins.filter((m) => m.state !== "dead").length;
      const want = Math.min(GRAVE.summonN[P], GRAVE.cap[P] - up);
      // in front of him, between KAGE and the Gravekeeper (never on top of KAGE), spread along the gap
      const dir = n.x > k.x ? 1 : -1;
      const a = k.x + dir * 95, b = n.x - dir * 120;
      const xs: number[] = [];
      for (let tries = 0; xs.length < want && tries < 60 && (b - a) * dir > 0; tries++) {
        const x = a + rnd(f) * (b - a);
        if (xs.some((o) => Math.abs(o - x) < 55)) continue;
        xs.push(x);
      }
      for (const x of xs) {
        const [s0, s1] = GRAVE.minionSpeed;
        f.mins.push({ id: f.minId++, x, hp: GRAVE.minionHp, state: "rise", t: 0, face: k.x > x ? 1 : -1, speed: s0 + rnd(f) * (s1 - s0), cutAt: -1, landed: false });
      }
      if (xs.length) host.emit({ type: "fsummon", xs });
    }
  }
  // his cut against them (each cut hits each one once)
  const cutting = k.state === "attack" && k.move && (k.move === "light1" || k.move === "light2" || k.move === "jslash" || k.move === "knagi" || k.move === "kodachi");
  const cutAt = Math.round((f.pt - k.t) * 1000);
  if (cutting) {
    const T = timing(f, k, k.move!);
    const d = MOVES[k.move!];
    if (k.t >= T.su && k.t <= T.su + T.ac) {
      for (const m of f.mins) {
        if (m.state === "dead" || m.cutAt === cutAt) continue;
        const dx = (m.x - k.x) * k.face;
        if (dx < -20 || dx > d.reach + 10 || (k.air > 90 && k.move !== "jslash")) continue;
        m.cutAt = cutAt;
        m.hp -= d.dmg;
        m.landed = false;
        const dir = m.x >= k.x ? 1 : -1;
        if (m.hp <= 0) {
          m.state = "dead";
          m.t = 0;
        } else {
          m.state = "hit";
          m.t = 0;
          m.x += dir * 18;
        }
        f.stop = Math.max(f.stop, FIGHT.hitStop * 0.6);
        host.emit({ type: "fminion", x: m.x, dead: m.hp <= 0 });
      }
    }
  }
  const lo = f.cx - f.half, hi = f.cx + f.half;
  let i = 0;
  for (const m of f.mins) {
    m.t += dt;
    i++;
    const dist = Math.abs(k.x - m.x);
    const toward = (k.x > m.x ? 1 : -1) as 1 | -1;
    switch (m.state) {
      case "rise":
        if (m.t >= GRAVE.rise) {
          m.state = "run";
          m.t = 0;
        }
        break;
      case "hit":
        if (m.t >= 0.3) {
          m.state = "run";
          m.t = 0;
        }
        break;
      case "run":
      case "idle": {
        m.face = toward;
        if (k.state === "dead") {
          m.state = "idle";
          break;
        }
        // they come in at their own pace, and spread a little so they don't stack on one spot
        const stand = 58 + (i % 3) * 8;
        if (dist > stand) {
          m.state = "run";
          m.x += toward * m.speed * dt;
        } else {
          m.state = "idle";
          // a short pause on arrival, then the cut (one at a time is not guaranteed: they act on their own)
          if (m.t > 0.55 + (m.id % 3) * 0.2 && k.state !== "down" && k.state !== "getup") {
            m.state = "attack";
            m.t = 0;
            m.landed = false;
          }
        }
        break;
      }
      case "attack": {
        const d = MOVES.mcut;
        const su = d.startup * (P === 2 ? 0.85 : 1);
        if (!m.landed && m.t >= su && m.t <= su + d.active) {
          const dx = (k.x - m.x) * m.face;
          if (dx > -20 && dx < d.reach && k.air < 70 && k.inv === 0 && k.state !== "down" && k.state !== "getup" && k.state !== "dead" && k.state !== "dash") {
            m.landed = true;
            hurtK(f, m.x, "mcut", host);
          }
        }
        if (m.t >= su + d.active + d.recovery) {
          m.state = "run";
          m.t = 0;
        }
        break;
      }
    }
    m.x = Math.max(lo, Math.min(hi, m.x));
  }
  // they burn away (the drawing's dissolve), then are gone
  f.mins = f.mins.filter((m) => !(m.state === "dead" && m.t > 1.2));
}

/** D: a backflip away, to make room (and, often, a kunai as she lands) */
function backflip(f: FightState, host: FightHost, thenKunai: boolean) {
  const { k, n } = f;
  const toward = k.x > n.x ? 1 : -1;
  n.state = "jump";
  n.t = 0;
  n.move = null;
  n.queued = thenKunai ? "nkunai" : null;
  n.vy = -FIGHT.jumpV * 0.8;
  n.air = 0.01;
  n.vx = -toward * FIGHT.jumpX * 1.3;
  host.emit({ type: "fjump", by: "n" });
}

/** B: she springs high over his head, turns in the air (sometimes doubles back) and cuts on the way down */
function flip(f: FightState, host: FightHost, feint: boolean) {
  const { k, n } = f;
  const toward = k.x > n.x ? 1 : -1;
  let land = k.x + toward * 60;
  if (Math.abs(land - f.cx) > f.half - 10) land = k.x - toward * 60; // no room behind him: she comes down in front
  n.state = "jump";
  n.t = 0;
  n.move = "nflip";
  n.queued = feint ? "nflip" : null; // (the feint: doubling back at the top)
  n.vy = -FIGHT.jumpV * 1.15;
  n.air = 0.01;
  const air = (2 * FIGHT.jumpV * 1.15) / FIGHT.gravity;
  n.vx = (land - n.x) / air;
  host.emit({ type: "fjump", by: "n" });
}

function physics(f: FightState, F: Fighter, dt: number, host: FightHost) {
  if (f.sx && F === f.n && senseiPhysics(f, F, dt, host)) return;
  F.t += dt;
  const isK = F === f.k;
  if (F.state === "attack" && F.move) {
    const d = MOVES[F.move];
    const T = timing(f, F, F.move);
    // lunges carry them forward through the startup and active frames
    if (d.lunge && F.t < T.su + T.ac) F.x += (F.face * d.lunge * dt) / (T.su + T.ac);
    if (F.move === "nkunai" && F.t >= T.su && !F.landed) {
      F.landed = true;
      f.projs.push({ id: f.projId++, owner: "n", kind: "kunai", x: F.x + F.face * 24, y: 58, vx: F.face * FIGHT.kunaiSpeed * (1 + 0.1 * herPhase(f)), d: 0, out: true, hit: false, t: 0 });
    }
    if (F.move === "chain" && F.t >= T.su && !F.landed) {
      F.landed = true;
      f.projs.push({ id: f.projId++, owner: "k", kind: "chain", x: F.x, y: 50, vx: F.face, d: 0, out: true, hit: false, t: 0, heavy: !!f.heavyChain });
    }
    // the dive lasts until she lands (handled in the air below)
    const end = F.move === "ndive" ? Infinity : T.su + T.ac + T.rc;
    const chainDone = F.move === "chain" && F.t >= T.su + 0.1 && !f.projs.some((q) => q.owner === "k");
    // the next cut of her string starts once this one's swing is through (not after its whole recovery)
    const chainOn = !!F.queued && F.t >= T.su + T.ac + 0.06 && !isK;
    if (F.t >= end || chainDone || chainOn) {
      if (chainOn) {
        F.combo--;
        startMove(f, F, F.queued!, host);
      } else {
        F.state = F.air > 0 ? "jump" : "idle";
        F.move = null;
        F.t = 0;
        F.combo = 0;
        F.low = false;
      }
    }
  } else if (F.state === "dash" && F.flip) {
    // the somersault: crouch, the arc over, the landing on the far side
    const fl = F.flip, T = FIGHT.flipT, fly = T - FIGHT.flipCrouch - FIGHT.flipLand;
    const s = Math.max(0, Math.min(1, (F.t - FIGHT.flipCrouch) / fly));
    F.x = fl.x0 + (fl.x1 - fl.x0) * s;
    F.air = Math.sin(Math.PI * s) * fl.h;
    F.vy = 0;
    if (F.t >= T) {
      F.state = "idle";
      F.t = 0;
      F.flip = null;
      F.air = 0;
      F.vx = 0;
    }
  } else if (F.state === "dash") {
    F.x += F.vx * dt;
    if (F.t >= FIGHT.dashT) {
      F.state = "idle";
      F.t = 0;
      F.vx = 0;
    }
  } else if (F.state === "hit" || F.state === "block") {
    if (F.stun > 0) {
      F.stun = Math.max(0, F.stun - dt);
      if (F.stun === 0) {
        F.state = F.air > 0 ? "jump" : "idle";
        F.t = 0;
        if (!isK) f.ai.woke = true;
      }
    }
  } else if (F.state === "down") {
    if (F.t >= FIGHT.downT) {
      F.state = "getup";
      F.t = 0;
    }
  } else if (F.state === "getup") {
    if (F.t >= FIGHT.getup) {
      F.state = "idle";
      F.t = 0;
      if (!isK) f.ai.woke = true;
    }
  }
  // the air (his somersault flies its own arc)
  if (F.air > 0 && !F.flip) {
    const wasUp = F.vy < 0;
    F.vy += FIGHT.gravity * dt;
    F.air -= F.vy * dt;
    F.x += F.vx * dt;
    if (!isK && F.move === "nflip" && F.state === "jump" && wasUp && F.vy >= 0) {
      // the top of the leap: she turns to him; the feint doubles back; then the dive
      if (F.queued === "nflip") {
        F.vx = -F.vx * 0.9;
        F.queued = null;
      }
      F.face = f.k.x > F.x ? 1 : -1;
      startMove(f, F, "ndive", host);
    }
    if (F.air <= 0) {
      F.air = 0;
      F.vy = 0;
      F.vx = 0;
      if (F.state === "jump" || (F.state === "attack" && MOVES[F.move!]?.air)) {
        if (F.move === "ndive") {
          // landing from the dive: a moment of recovery (his chance)
          F.face = f.k.x > F.x ? 1 : -1;
          F.state = "attack";
          F.move = "nflip";
          F.landed = true;
          const T = timing(f, F, "nflip");
          F.t = T.su + T.ac;
          F.span = T.su + T.ac + T.rc;
          F.su = T.su;
          F.ac = T.ac;
        } else if (!isK && F.queued === "nkunai") {
          // D: landing from the backflip, the kunai
          F.queued = null;
          F.face = f.k.x > F.x ? 1 : -1;
          startMove(f, F, "nkunai", host);
        } else {
          F.state = "idle";
          F.move = null;
          F.t = 0;
        }
      }
    }
  } else if (F.state === "walk" && !isK && f.foe === "grave") {
    graveStride(F, dt, host);
  } else if (F.state === "walk") {
    F.x += F.vx * dt;
    F.walked += Math.abs(F.vx) * dt;
  } else if (F.state === "hit" || F.state === "block" || F.state === "down") {
    // pushed back by the blow, sliding to a stop
    F.x += F.vx * dt;
    F.vx *= Math.pow(0.0005, dt);
  }
  // the arena walls
  F.x = Math.max(f.cx - f.half, Math.min(f.cx + f.half, F.x));
}

function separate(f: FightState) {
  const { k, n } = f;
  // (not while either is in the air or he is dashing through)
  if (k.air > 30 || n.air > 30 || k.state === "dash" || n.move === "nslide") return;
  const gap = n.x - k.x;
  if (f.sx?.hidden) return;
  const minGap = f.foe === "grave" ? GRAVE.minGap : f.sx ? (f.sx.hybrid ? SENSEI.hybridGap : SENSEI.minGap) : FIGHT.minGap;
  if (Math.abs(gap) < minGap) {
    const s = gap >= 0 ? 1 : -1;
    const push = (minGap - Math.abs(gap)) / 2;
    // against a wall, all the push goes to the other one
    const kx = k.x - push * s, nx = n.x + push * s;
    const lo = f.cx - f.half, hi = f.cx + f.half;
    if (nx < lo || nx > hi) k.x -= push * 2 * s;
    else if (kx < lo || kx > hi) n.x += push * 2 * s;
    else {
      k.x = kx;
      n.x = nx;
    }
    k.x = Math.max(lo, Math.min(hi, k.x));
    n.x = Math.max(lo, Math.min(hi, n.x));
  }
}

function blocks(def: Fighter, att: Fighter) {
  if (def.state !== "block") return false;
  // must be facing the attack
  return (att.x - def.x) * def.face >= 0;
}

/** an attack's active frames against the other fighter */
function attacks(f: FightState, A: Fighter, D: Fighter, host: FightHost) {
  if (A.state !== "attack" || !A.move || A.landed) return;
  const m = MOVES[A.move];
  if (A.move === "gfire") {
    const T = timing(f, A, "gfire");
    if (A.t >= T.su && !A.landed) {
      A.landed = true;
      const P = herPhase(f), N = GRAVE.fireN[P];
      // heights: random but never the same three times; the first is low more often (the readable one)
      let last = -1, run = 0;
      for (let i = 0; i < N; i++) {
        let hi = rnd(f) < (i === 0 ? 0.35 : 0.5) ? 1 : 0;
        if (hi === last && ++run >= 2) hi = 1 - hi;
        else if (hi !== last) run = 0;
        last = hi;
        f.fireQ.push({ at: f.pt + i * GRAVE.fireGap, y: hi ? GRAVE.fireHigh : GRAVE.fireLow });
      }
    }
    return;
  }
  if (A.move === "nkunai" || A.move === "chain" || A.move === "gsummon") return;
  const T = timing(f, A, A.move);
  if (A.t < T.su || A.t > T.su + T.ac) return;
  // the quake: the ground wave goes out both ways as the blow lands
  if ((A.move === "gquake" || A.move === "hslam") && !f.projs.some((q) => q.kind === "wave" && q.t < 0.05)) {
    for (const dir of [-1, 1]) f.projs.push({ id: f.projId++, owner: "n", kind: "wave", x: A.x + dir * 90, y: 0, vx: dir * GRAVE.waveSpeed * (1 + 0.1 * herPhase(f)), d: 0, out: true, hit: false, t: 0 });
    host.emit({ type: "fquake", x: A.x });
  }
  if (D.state === "down" || D.state === "getup" || D.state === "dead" || D.inv > 0) return;
  if (f.sx?.hidden && D === f.n) return;
  const dx = (D.x - A.x) * A.face;
  // (the Gravekeeper is wide: KAGE's cuts land on his body, not just his middle; so is the Oni in the sensei, and
  // the final form's blade reaches further)
  const body = f.foe === "grave" && D === f.n ? GRAVE.body : f.sx && D === f.n ? (f.sx.hybrid ? 172 : 38) + (f.sx.form ? 22 : 0) : 0;
  if (dx < -24 - body || dx > m.reach + body) return;
  // heights: the slide passes under a jump; ground cuts miss a fighter high in the air; an aerial cut needs
  // them close in height
  if (m.h === "low" && D.air > 16) return;
  if (!m.air && D.air > 70) return;
  if (m.air && Math.abs(A.air - D.air) > 100) return;
  A.landed = true;
  hit(f, A, D, A.move, host);
}

function hit(f: FightState, A: Fighter, D: Fighter, move: FMove, host: FightHost) {
  const m = MOVES[move];
  const by = A === f.k ? "k" : "n";
  const blocked = blocks(D, A);
  let dmg = blocked ? Math.max(1, Math.round(m.dmg * FIGHT.chip)) : m.dmg;
  if (f.sx) {
    if (by === "k" && f.sx.stage === "p1") f.sx.cuts++;
    dmg = by === "k" ? senseiArm(f, dmg) : senseiHurt(f, dmg);
    akiReact(f, by === "k" ? "flinch" : f.k.hp < 50 ? "cry" : "gasp");
  }
  D.hp = Math.max(0, D.hp - dmg);
  const dir = D.x >= A.x ? 1 : -1;
  if (by === "n" && !blocked) f.taken++;
  if (blocked) {
    D.stun = FIGHT.blockStun;
    D.vx = dir * m.push * 2;
    // a blocked cut pushes the attacker back too
    if (A.air === 0) A.x -= dir * 10;
  } else if ((f.foe === "grave" || (f.sx && f.sx.stage !== "p2")) && D === f.n) {
    // the Gravekeeper doesn't reel from a katana (his blows go on through a cut, and he can't be pinned by them)
    D.inv = FIGHT.invN;
    void dir;
  } else {
    D.inv = D === f.k ? FIGHT.invK : FIGHT.invN;
    D.combo = 0;
    D.queued = null;
    if (m.knock && D.air === 0) {
      D.state = "down";
      D.t = 0;
      D.move = null;
      D.vx = dir * 160;
    } else {
      D.state = "hit";
      D.t = 0;
      D.move = null;
      D.stun = m.stun;
      D.vx = dir * m.push * 3;
      if (D.air > 0) D.vy = Math.min(D.vy, -200);
    }
    // a clean hit breaks her string
    if (by === "k") f.n.combo = 0;
  }
  f.stop = blocked ? FIGHT.hitStop * 0.6 : FIGHT.hitStop;
  host.emit({ type: "fhit", by, x: (A.x + D.x) / 2, y: 50 + (m.h === "low" ? -30 : m.h === "over" ? 10 : 0), dmg, blocked, move, knock: !!m.knock && !blocked });
}

function projectiles(f: FightState, dt: number, host: FightHost) {
  const { k, n } = f;
  // his volley leaves his palm one bolt at a time (unless he has been beaten in the meantime)
  while (f.fireQ.length && f.fireQ[0].at <= f.pt) {
    const b = f.fireQ.shift()!;
    if (f.phase !== "fight" || n.state === "dead") continue;
    const dir = k.x > n.x ? 1 : -1;
    f.projs.push({ id: f.projId++, owner: "n", kind: "gfire", x: n.x + dir * 120, y: b.y, vx: dir * GRAVE.fireSpeed * (1 + 0.08 * herPhase(f)), d: 0, out: true, hit: false, t: 0 });
    host.emit({ type: "ffire", x: n.x + dir * 120, y: b.y });
  }
  for (const q of f.projs) {
    q.t += dt;
    if (q.kind === "wave") {
      // the quake's wave runs along the ground: a jump clears it
      q.x += q.vx * dt;
      if (!q.hit && Math.abs(q.x - k.x) < 26 && k.air < 22 && k.state !== "down" && k.state !== "dead" && k.inv === 0) {
        q.hit = true;
        hurtK(f, q.x, "gwave", host);
      }
      if (Math.abs(q.x - f.cx) > f.half + 60) q.hit = true;
      continue;
    }
    if (q.owner === "k" && (q.kind === "kknife" || q.kind === "kstar" || q.kind === "kshard")) {
      kArm(f, q, dt, host);
      continue;
    }
    if (q.kind === "sarm") {
      // the sensei's throw: knives and stars straight at him (a jump clears them, the dodge slips them); a shard
      // up off his hand in an arc and down on KAGE (only the dodge slips it)
      if (q.arm === "shard") {
        const s = Math.min(1, q.t / 0.5);
        q.x = q.d + (k.x - q.d) * s;
        q.y = 120 + (1 - (2 * s - 1) ** 2) * 240 - s * s * 60;
        if (q.t >= 0.5 && !q.hit) {
          q.hit = true;
          if (k.inv === 0 && k.state !== "dash" && k.state !== "down") hurtK(f, q.x, "s1", host, SENSEI.armDmg.shards);
        }
        continue;
      }
      q.x += q.vx * dt;
      if (!q.hit && Math.abs(q.x - k.x) < 24 && q.y > k.air - 10 && q.y < k.air + 128 && k.inv === 0 && k.state !== "down" && k.state !== "dead") {
        q.hit = true;
        hurtK(f, q.x, "s1", host, q.arm === "knife" ? SENSEI.armDmg.knife : SENSEI.armDmg.star);
      }
      if (Math.abs(q.x - f.cx) > f.half + 220) q.hit = true;
      continue;
    }
    if (q.kind === "gfire") {
      // low: a jump clears it; high, at his head: the somersault slips it (or he gets under... he can't)
      q.x += q.vx * dt;
      const low = q.y < 50;
      const clear = low ? k.air > 34 : false;
      if (!q.hit && Math.abs(q.x - k.x) < 28 && !clear && k.state !== "down" && k.state !== "dead" && k.inv === 0) {
        q.hit = true;
        hurtK(f, q.x, "gfire", host);
      }
      if (Math.abs(q.x - f.cx) > f.half + 220) q.hit = true;
      continue;
    }
    if (q.kind === "kunai") {
      q.x += q.vx * dt;
      const D = k;
      if (!q.hit && Math.abs(q.x - D.x) < 22 && D.state !== "down" && D.state !== "dead" && D.inv === 0) {
        // at chest height: a jump clears it, a dash slips it
        if (D.air < 50) {
          q.hit = true;
          const m = MOVES.nkunai;
          D.hp = Math.max(0, D.hp - m.dmg);
          f.taken++;
          D.state = "hit";
          D.t = 0;
          D.move = null;
          D.stun = m.stun;
          D.inv = FIGHT.invK;
          D.vx = Math.sign(q.vx) * 80;
          f.stop = FIGHT.hitStop;
          host.emit({ type: "fhit", by: "n", x: q.x, y: 58, dmg: m.dmg, blocked: false, move: "nkunai", knock: false });
        }
      }
      if (Math.abs(q.x - f.cx) > f.half + 220) q.hit = true;
    } else {
      // the chain kunai: out along his facing, bites her and drags her to him
      const dir = q.vx;
      if (q.out) {
        q.d += FIGHT.chainOut * dt;
        const tip = k.x + dir * (20 + q.d);
        q.x = tip;
        if (Math.abs(tip - n.x) < 26 + (f.sx?.hybrid ? 60 : 0) && n.air < 80 && n.state !== "down" && n.state !== "dead" && n.inv === 0 && !f.sx?.hidden) {
          q.out = false;
          q.hit = true;
          const blocked = blocks(n, k);
          const dmg = blocked ? 1 : f.foe === "grave" ? (q.heavy ? GRAVE.armDmg.kusari : GRAVE.armDmg.chain) : f.sx ? senseiArm(f, q.heavy ? SENSEI.armDmg.kusari : SENSEI.armDmg.chain) : q.heavy ? 7 : MOVES.chain.dmg;
          n.hp = Math.max(0, n.hp - dmg);
          // (the Gravekeeper is too vast to be dragged or staggered by a chain: it bites, and that is all; so with
          // the sensei, who never reels but in the final fight, and the Oni in him)
          if (!blocked && f.foe !== "grave" && (!f.sx || f.sx.stage === "p2")) {
            n.state = "hit";
            n.t = 0;
            n.move = null;
            n.combo = 0;
            n.queued = null;
            n.stun = MOVES.chain.stun;
            f.pull = 0.35;
            host.emit({ type: "fpull" });
          }
          f.stop = FIGHT.hitStop;
          host.emit({ type: "fhit", by: "k", x: tip, y: 50, dmg, blocked, move: "chain", knock: false });
        } else if (q.d >= FIGHT.chainReach * (q.heavy ? 1.2 : 1)) q.out = false;
      } else {
        q.d -= FIGHT.chainOut * 1.3 * dt;
        q.x = k.x + dir * (20 + Math.max(0, q.d));
        if (f.pull > 0 && q.hit) {
          // she is hauled in along the chain
          n.x = k.x + dir * Math.max(70, 20 + q.d);
        }
        if (q.d <= 0) q.d = -1;
      }
    }
  }
  f.projs = f.projs.filter((q) => (q.kind === "chain" ? q.d >= 0 : !q.hit));
}


// ───────────────────────────── the sensei (Level 10)

/** KAGE's blow on the sensei, as it counts in this stage of the fight */
function senseiArm(f: FightState, dmg: number) {
  const sx = f.sx!;
  if (sx.stage === "oni" || sx.stage === "broken" || sx.leaving >= 0) return 0;
  if (sx.stage === "p1") return Math.max(1, Math.round(dmg * SENSEI.dmgScale));
  if (sx.hybrid) return dmg * SENSEI.oniMul;
  return sx.form ? Math.round(dmg * SENSEI.kMul) : dmg;
}
/** the sensei's blow on KAGE (the thousand souls take most of it) */
function senseiHurt(f: FightState, dmg: number) {
  const sx = f.sx!;
  if (!sx.form) return Math.max(1, Math.round(dmg * SENSEI.dmgScale));
  sx.hits2++;
  return Math.max(1, Math.round(dmg * SENSEI.nMul));
}

function senseiTo(f: FightState, stage: SenseiStage, host: FightHost) {
  const sx = f.sx!;
  sx.stage = stage;
  sx.st = 0;
  host.emit({ type: "fstage", stage });
}

/** Aki, kneeling at the left of the field: she lives through the fight (and, at the end of the lesson, runs) */
function akiStep(f: FightState, dt: number) {
  const a = f.sx!.aki, sx = f.sx!;
  a.t += dt;
  if (a.react) {
    a.rt += dt;
    if (a.rt > (a.react === "flinch" ? 0.6 : a.react === "sob" ? 1.8 : 1.2)) a.react = null;
  }
  if (sx.stage === "p1") {
    // meditating until the blades meet; then her eyes open and she watches, afraid; as he weakens she prays,
    // in tears; at the end she is on her feet
    const hp = f.k.hp;
    const want = hp < 32 ? "stand" : hp < 62 ? "despair" : f.pt > 0.6 || f.k.hp < 100 ? "afraid" : "sit";
    if (a.state !== want && (a.state === "sit" || a.t > 2.4)) {
      a.state = want;
      a.t = 0;
    }
  }
}
/** something happens in the fight: she reacts (never over her running or worse) */
function akiReact(f: FightState, r: AkiReact) {
  const a = f.sx?.aki;
  if (!a || f.sx!.stage !== "p1" || a.state === "sit") return;
  if (a.react && r === "flinch") return;
  a.react = r;
  a.rt = 0;
}

/** a line, once, when nothing else was just said (force: say it now whatever) */
function say(f: FightState, host: FightHost, id: string, who: "kage" | "sensei" | "oni" | "aki", text: string, force = false) {
  const sx = f.sx!;
  if (sx.said.includes(id) || (!force && sx.sayGap > 0)) return;
  sx.said.push(id);
  sx.sayGap = 3.2;
  host.emit({ type: "fsay", id, who, text });
}

/** the scripted stretches of the fight; true when this step is theirs alone */
function senseiStage(f: FightState, dt: number, host: FightHost): boolean {
  const sx = f.sx!, { k, n } = f;
  sx.st += dt;
  sx.sayGap = Math.max(0, sx.sayGap - dt);
  if (sx.surge > 0) sx.surge = Math.max(0, sx.surge - dt * 1.4);
  akiStep(f, dt);
  const toward = k.x > n.x ? 1 : -1;
  switch (sx.stage) {
    case "p1": {
      if (f.phase !== "fight") return false;
      // what KAGE (and Aki, and the sensei) see as it happens
      if (sx.mirrors >= 3) say(f, host, "mirror", "kage", "He mirrors my attacks!");
      if (sx.said.includes("mirror") && sx.cuts >= 4 && n.hp > f.nMax - 6) say(f, host, "heal", "kage", "He keeps on healing!");
      // he heals; and if KAGE ever brings him low, the souls in him surge him back to full
      n.hp = Math.min(f.nMax, n.hp + SENSEI.regen * dt);
      if (n.hp < SENSEI.floor1) {
        n.hp = f.nMax;
        sx.surge = 1;
        akiReact(f, "sob");
        say(f, host, "heal", "kage", "He keeps on healing!", true);
        host.emit({ type: "fsurge" });
      }
      // KAGE at his last sliver, on his feet and between blows: the lesson is over
      if (k.hp <= SENSEI.kLast && k.air === 0 && k.state !== "attack" && k.state !== "dash" && n.air === 0 && !f.stop) {
        f.projs = [];
        k.state = "down";
        k.t = 0;
        k.move = null;
        k.vx = 0;
        k.flip = null;
        n.state = "idle";
        n.move = null;
        n.vx = 0;
        n.inv = 99;
        senseiTo(f, "fall", host);
        return true;
      }
      return false;
    }
    case "fall": {
      // KAGE on his knees; the sensei walks to him and raises his blade; Aki runs between them; it falls on her
      k.state = "down";
      k.t = Math.min(k.t + dt, 0.6);
      const stand = k.x + (n.x > k.x ? 124 : -124);
      if (n.state !== "attack") {
        if (Math.abs(n.x - stand) > 4) {
          n.state = "walk";
          n.back = false;
          n.face = (k.x > n.x ? 1 : -1) as 1 | -1;
          const v = Math.sign(stand - n.x) * Math.min(130, Math.abs(stand - n.x) / Math.max(dt, 0.001));
          n.x += v * dt;
          n.walked += Math.abs(v) * dt;
        } else {
          n.face = (k.x > n.x ? 1 : -1) as 1 | -1;
          startMove(f, n, "sfinal", host);
        }
      }
      n.t += n.state === "attack" ? 0 : dt;
      if (n.state === "attack") n.t += dt;
      const a = sx.aki, spot = k.x + (n.x > k.x ? 62 : -62);
      if (sx.st > 0.5 && a.state !== "rise" && a.state !== "run" && a.state !== "shield" && a.state !== "struck") {
        // (already on her feet: she just runs)
        a.state = a.state === "stand" ? "run" : "rise";
        a.t = 0;
        a.react = null;
      }
      if (a.state === "rise" && a.t > 0.55) {
        a.state = "run";
        a.t = 0;
      }
      if (a.state === "run") {
        const v = 330;
        const d = spot - a.x;
        a.x += Math.sign(d) * Math.min(Math.abs(d), v * dt);
        if (Math.abs(spot - a.x) < 2) {
          a.state = "shield";
          a.t = 0;
        }
      }
      if (sx.st >= SENSEI.fallStrike && a.state !== "struck") {
        a.x = spot;
        // (the blade comes down whatever: if he is not over them yet, he is now)
        if (n.move !== "sfinal") {
          n.x = stand;
          n.face = (k.x > n.x ? 1 : -1) as 1 | -1;
          startMove(f, n, "sfinal", host);
        }
        a.state = "struck";
        a.t = 0;
        f.stop = 0.35;
        host.emit({ type: "fslay", x: a.x });
      }
      if (sx.st >= SENSEI.fallStory) {
        sx.hold = true;
        a.state = "fallen";
        a.t = 0;
        host.emit({ type: "fstory", id: "sacrifice" });
        senseiTo(f, "rise", host);
      }
      return true;
    }
    case "rise": {
      // the souls come down into him; the sensei is driven back, shielding his face
      k.state = "idle";
      k.move = null;
      k.air = 0;
      n.move = null;
      n.state = "hit";
      n.stun = 1;
      const away = n.x > k.x ? 1 : -1;
      const want = k.x + away * 240;
      n.x += (Math.max(f.cx - f.half + 20, Math.min(f.cx + f.half - 20, want)) - n.x) * Math.min(1, dt * 1.6);
      n.face = (k.x > n.x ? 1 : -1) as 1 | -1;
      k.face = (n.x > k.x ? 1 : -1) as 1 | -1;
      if (sx.st >= SENSEI.rise) {
        sx.form = 1;
        k.hp = FIGHT.hp;
        k.t = 0;
        n.hp = f.nMax;
        n.state = "idle";
        n.t = 0;
        n.inv = 0;
        n.stun = 0;
        f.ai.next = 1.2;
        senseiTo(f, "p2", host);
      }
      return true;
    }
    case "p2": {
      if (n.hp <= SENSEI.oniAt && !sx.hidden && n.air === 0) {
        f.projs = f.projs.filter((q) => q.owner === "k");
        n.state = "idle";
        n.move = null;
        n.vx = 0;
        n.inv = 99;
        sx.tele = null;
        senseiTo(f, "oni", host);
        return true;
      }
      return false;
    }
    case "oni": {
      // the Oni comes through him: everything waits on it
      n.state = "idle";
      n.move = null;
      n.t += dt;
      if (k.state !== "idle" && k.air === 0 && k.state !== "dash") {
        k.state = "idle";
        k.move = null;
      }
      settle(k, dt);
      if (sx.st >= SENSEI.oni) {
        sx.hybrid = true;
        n.inv = 0.4;
        say(f, host, "oni", "kage", "Oni is inside him!", true);
        f.ai.next = 0.8;
        senseiTo(f, "hybrid", host);
      }
      return true;
    }
    case "hybrid": {
      if (sx.leaving < 0 && n.hp <= SENSEI.brokenAt && !sx.hidden && n.air === 0) {
        // the Oni speaks before it goes: everything stops for it
        sx.leaving = 0;
        n.hp = Math.min(n.hp, SENSEI.brokenAt);
        f.projs = [];
        n.state = "idle";
        n.move = null;
        n.vx = 0;
        n.inv = 99;
        k.state = "idle";
        k.move = null;
        k.flip = null;
        k.air = 0;
        k.vy = 0;
        sx.tele = null;
      }
      if (sx.leaving >= 0) {
        // his bar at 5% (a breath), the Oni's words, a breath, then the page
        sx.leaving += dt;
        n.t += dt;
        settle(k, dt);
        if (sx.leaving >= 1.5) say(f, host, "leave", "oni", "You will lose, I am leaving you.", true);
        if (sx.leaving < 1.5 + 3.4 + 1.1) return true;
        n.hp = Math.min(n.hp, SENSEI.brokenAt);
        f.projs = [];
        n.state = "idle";
        n.move = null;
        n.vx = 0;
        n.inv = 99;
        k.state = "idle";
        k.move = null;
        k.flip = null;
        k.air = 0;
        k.vy = 0;
        sx.tele = null;
        sx.hold = true;
        host.emit({ type: "fstory", id: "oni" });
        senseiTo(f, "broken", host);
        return true;
      }
      return false;
    }
    case "broken": {
      // the Oni gone: an old man on his knees; he tries to vanish, and can't; he begs. Then it is over.
      sx.hybrid = false;
      n.state = "idle";
      n.move = null;
      n.t += dt;
      // (he ends close in front of KAGE, on his knees, wherever the fight left him: drawn there while the Oni
      // tears out of him)
      {
        const side = n.x >= k.x ? 1 : -1, want = k.x + side * 150;
        const lo = f.cx - f.half + 30, hi = f.cx + f.half - 30;
        n.x += (Math.max(lo, Math.min(hi, want)) - n.x) * Math.min(1, dt * 3);
        if (Math.abs(n.x - want) > 2 && Math.abs(Math.max(lo, Math.min(hi, want)) - want) > 2) k.x += (n.x - side * 150 - k.x) * Math.min(1, dt * 3);
      }
      k.state = "idle";
      k.face = (n.x > k.x ? 1 : -1) as 1 | -1;
      k.t += dt;
      if (sx.st >= SENSEI.brokenEnd && f.phase === "fight") setPhase(f, "won", host);
      return true;
    }
  }
  return false;
}

/** his own moves: the teleport (smoke, gone, out of it), the dive from above, the raised blade */
function senseiPhysics(f: FightState, F: Fighter, dt: number, host: FightHost): boolean {
  const sx = f.sx!, k = f.k;
  if (F.state !== "attack" || !F.move) return false;
  const T = timing(f, F, F.move);
  if (F.move === "sfinal") return true;
  if (F.move === "tport") {
    F.t += dt;
    F.inv = Math.max(F.inv, 0.2);
    if (!sx.hidden && F.t >= T.su) {
      sx.hidden = true;
      // where he will come out: behind KAGE (the side his back is to), or over his head
      const tl = sx.tele ?? { mode: "behind" as const, n: 1 };
      let x = tl.mode === "above" ? k.x : k.x - k.face * 128;
      const lo = f.cx - f.half + 30, hi = f.cx + f.half - 30;
      if (x < lo || x > hi) x = k.x + k.face * 128;
      F.x = Math.max(lo, Math.min(hi, x));
      F.air = tl.mode === "above" ? SENSEI.diveH : 0;
      F.vy = 0;
      F.vx = 0;
      host.emit({ type: "ftele", out: false, x: F.x });
    }
    if (F.t >= T.su + T.ac) {
      sx.hidden = false;
      F.face = (k.x > F.x ? 1 : -1) as 1 | -1;
      const dive = (sx.tele?.mode ?? "behind") === "above";
      host.emit({ type: "ftele", out: true, x: F.x });
      startMove(f, F, dive ? "tdive" : "tcut", host);
      F.inv = 0;
    }
    return true;
  }
  if (F.move === "tdive") {
    F.t += dt;
    // hanging in the air over him (the tell: his shadow grows on the ground), then straight down
    if (F.t < T.su) F.air = SENSEI.diveH;
    else if (F.t < T.su + T.ac) F.air = SENSEI.diveH * (1 - (F.t - T.su) / T.ac);
    else F.air = 0;
    F.vy = 0;
    if (F.t >= T.su + T.ac + T.rc) {
      F.state = "idle";
      F.move = null;
      F.t = 0;
      F.air = 0;
      senseiNextTele(f, host);
    }
    return true;
  }
  if (F.move === "tcut" && F.t + dt >= T.su + T.ac + T.rc) {
    F.t += dt;
    F.state = "idle";
    F.move = null;
    F.t = 0;
    senseiNextTele(f, host);
    return true;
  }
  return false;
}

/** a chain of teleports: the next one, at once */
function senseiNextTele(f: FightState, host: FightHost) {
  const sx = f.sx!;
  if (!sx.tele || sx.tele.n <= 1) {
    sx.tele = null;
    return;
  }
  const left = sx.tele.n - 1;
  startTele(f, left % 2 === 0 && sx.stage === "p2" && f.n.hp < 75 ? "above" : "behind", left, host);
}

function startTele(f: FightState, mode: "behind" | "above", n: number, host: FightHost) {
  f.sx!.tele = { mode, n };
  f.sx!.arm = null;
  startMove(f, f.n, "tport", host);
  f.n.vx = 0;
}

/** the sensei's mind */
function thinkSensei(f: FightState, dt: number, host: FightHost) {
  const sx = f.sx!, { k, n } = f, ai = f.ai;
  const dist = Math.abs(k.x - n.x);
  const toward = k.x > n.x ? 1 : -1;
  if (sx.stage === "p1") {
    // ── the lesson: the mirror
    if (n.state === "hit" || n.state === "down" || n.state === "getup") return;
    // KAGE has just started a cut, a swing of his weapon, his chain: the same, at the same instant
    if (k.state === "attack" && k.move && k.t < 0.06) {
      const at = Math.round((f.pt - k.t) * 1000);
      if (sx.seenK !== at) {
        sx.seenK = at;
        const m: FMove = k.move === "jslash" ? (n.air > 20 ? "jslash" : "s1") : k.move === "light1" || k.move === "light2" ? "s1" : k.move === "chain" ? "schain" : k.move;
        sx.arm = k.move === "chain" ? (f.heavyChain ? "kusarigama" : "chain-kunai") : k.move === "knagi" ? "naginata" : k.move === "kodachi" ? "odachi" : null;
        n.face = toward as 1 | -1;
        if (n.state !== "attack" || n.move === "s1" || n.move === "jslash") {
          sx.mirrors++;
          return startMove(f, n, m, host);
        }
      }
    }
    // his thrown arms: the same thrown back at him
    for (const q of f.projs) {
      if (q.owner !== "k" || q.id <= sx.seenProj || !(q.kind === "kknife" || q.kind === "kstar" || q.kind === "kshard")) continue;
      sx.seenProj = Math.max(sx.seenProj, q.id);
      const arm = q.kind === "kknife" ? "knife" : q.kind === "kstar" ? "star" : "shard";
      sx.arm = arm === "knife" ? "knives" : arm === "star" ? "shuriken" : "obsidian-shards";
      n.face = toward as 1 | -1;
      if (n.state !== "attack") startMove(f, n, "sthrow", host);
      const y = q.kind === "kshard" ? 120 : q.y;
      f.projs.push({ id: f.projId++, owner: "n", kind: "sarm", arm, x: n.x + toward * 28, y, vx: toward * Math.abs(q.vx || 900), d: n.x, out: true, hit: false, t: 0 });
    }
    if (!canAct(n)) return;
    // the jump and the dodge, mirrored
    if (k.state === "jump" && k.t < 0.06 && n.air === 0) {
      n.state = "jump";
      n.t = 0;
      n.vy = -FIGHT.jumpV;
      n.air = 0.01;
      n.vx = 0;
      host.emit({ type: "fjump", by: "n" });
      return;
    }
    if (k.state === "dash" && k.t < 0.06) {
      n.state = "dash";
      n.t = 0;
      n.flip = null;
      n.vx = (-toward * FIGHT.dash * 0.8) / FIGHT.dashT;
      n.inv = Math.max(n.inv, FIGHT.dashInv);
      return;
    }
    // KAGE holds back: he strikes on his own (in reach); otherwise he walks into reach and waits
    if (sx.idle > SENSEI.idleStrike && dist < 150) {
      sx.idle = SENSEI.idleStrike - 0.9;
      sx.arm = null;
      n.face = toward as 1 | -1;
      return startMove(f, n, "s1", host);
    }
    if (dist > 122) {
      n.state = "walk";
      n.back = false;
      n.vx = toward * SENSEI.walk;
    } else if (dist < 102) {
      n.state = "walk";
      n.back = true;
      n.vx = -toward * FIGHT.walkBack * 0.7;
    } else {
      n.state = "idle";
      n.vx = 0;
    }
    return;
  }
  // ── phase 2 and the Oni in him: no longer playing
  if (sx.hidden || !canAct(n)) return;
  ai.next -= dt;
  if (ai.next > 0) {
    const want = ai.intent === "approach" ? toward : ai.intent === "retreat" ? -toward : 0;
    const gap = sx.hybrid ? SENSEI.hybridGap + 30 : 130;
    if (want && !(ai.intent === "approach" && dist < gap)) {
      n.state = "walk";
      n.back = want !== toward;
      n.vx = want * SENSEI.walk * (sx.hybrid ? 0.75 : 1.1);
    } else {
      n.state = "idle";
      n.vx = 0;
    }
    return;
  }
  const hp = (n.hp / f.nMax) * 100;
  ai.next = (sx.hybrid ? 0.75 : 0.55) + rnd(f) * 0.5;
  if (k.state === "down" || k.state === "getup") {
    ai.intent = "hold";
    return;
  }
  const r = rnd(f);
  const arms = ["knives", "shuriken", "obsidian-shards"];
  const thrown = (arm: string) => {
    sx.arm = arm;
    n.face = toward as 1 | -1;
    startMove(f, n, "sthrow", host);
    const a = arm === "knives" ? "knife" : arm === "shuriken" ? "star" : "shard";
    const ys = a === "star" ? [34, 64, 96] : [62];
    for (const y of ys) f.projs.push({ id: f.projId++, owner: "n", kind: "sarm", arm: a, x: n.x + toward * 30, y, vx: toward * (a === "knife" ? 900 : 760), d: n.x, out: true, hit: false, t: 0 });
  };
  if (sx.hybrid) {
    // the Oni: the slam, the fire, the grab; the teleport still; the burning weapons
    if (r < 0.22) return startTele(f, "behind", 1, host);
    if (dist < 290) {
      const r2 = rnd(f);
      sx.arm = null;
      n.face = toward as 1 | -1;
      if (r2 < 0.32) return startMove(f, n, "hslam", host);
      if (r2 < 0.6) return startMove(f, n, "hgrab", host);
      if (r2 < 0.8) {
        sx.arm = rnd(f) < 0.5 ? "naginata" : "odachi";
        return startMove(f, n, sx.arm === "naginata" ? "knagi" : "kodachi", host);
      }
      return startMove(f, n, "hfire", host);
    }
    if (r < 0.55) {
      n.face = toward as 1 | -1;
      sx.arm = null;
      return startMove(f, n, "hfire", host);
    }
    if (r < 0.78) return thrown(arms[Math.floor(rnd(f) * 3)]);
    ai.intent = "approach";
    return;
  }
  // teleports: behind him; from above (below 75%); in chains (below 50%)
  const chain = hp < 50 && r < 0.2;
  if (chain) return startTele(f, "behind", 3, host);
  if (r < (hp < 75 ? 0.36 : 0.42)) return startTele(f, hp < 75 && rnd(f) < 0.45 ? "above" : "behind", 1, host);
  if (dist < 150) {
    const r2 = rnd(f);
    n.face = toward as 1 | -1;
    if (r2 < 0.55) {
      sx.arm = null;
      return startMove(f, n, "s1", host);
    }
    sx.arm = r2 < 0.78 ? "naginata" : "odachi";
    return startMove(f, n, sx.arm === "naginata" ? "knagi" : "kodachi", host);
  }
  if (r < 0.72) return thrown(arms[Math.floor(rnd(f) * 3)]);
  ai.intent = dist > 160 ? "approach" : "hold";
}

/** the sensei's fight read out: his teleports, his dive, the Oni's blows, and his openings */
function senseiCue(f: FightState): FightCue | null {
  const sx = f.sx!, { k, n } = f;
  if (sx.stage !== "p2" && sx.stage !== "hybrid") return null;
  const dist = Math.abs(k.x - n.x);
  const id = `${n.move ?? n.state}@${Math.round((f.pt - n.t) * 10)}`;
  const wave = f.projs.find((q) => q.kind === "wave" && !q.hit && (q.x - k.x) * q.vx < 0 && Math.abs(q.x - k.x) < 300);
  if (wave && k.air === 0) return { key: `wave${wave.id}`, warn: "GROUND WAVE", act: Math.abs(wave.x - k.x) < 190 ? "jump" : "wait" };
  const arm = f.projs.find((q) => q.kind === "sarm" && !q.hit && (q.arm === "shard" || ((q.x - k.x) * q.vx < 0 && Math.abs(q.x - k.x) < 320)));
  if (arm) return { key: `arm${arm.id}`, warn: arm.arm === "shard" ? "SHARD" : arm.arm === "star" ? "SHURIKEN" : "KNIVES", act: arm.arm === "shard" ? "dodge" : "jump" };
  if (n.state === "attack" && n.move) {
    const su = n.su ?? 0.3, ac = n.ac ?? 0.1;
    if (n.move === "tport") return { key: `tp${id}`, warn: sx.tele?.mode === "above" ? "FROM ABOVE" : "TELEPORT · BEHIND", act: n.t >= su ? "dodge" : "wait" };
    if (n.t < su + ac) {
      if (n.move === "tcut" || n.move === "tdive") return { key: id, warn: n.move === "tdive" ? "FROM ABOVE" : "BEHIND YOU", act: "dodge" };
      if (n.move === "hslam") return { key: id, warn: "GROUND SLAM", act: dist < 270 ? "dodge" : "wait" };
      if (n.move === "hfire") return { key: id, warn: "FIRE BREATH", act: "dodge" };
      if (n.move === "hgrab") return { key: id, warn: "GRAB", act: "dodge" };
      if (n.move === "knagi" || n.move === "kodachi" || n.move === "s1") return { key: id, warn: "HIS BLADE", act: dist < 200 ? "dodge" : "wait" };
      return null;
    }
    if (dist < (sx.hybrid ? 262 : 150) && n.air < 40 && n.move !== "sthrow") return { key: `open${id}`, warn: "OPENING", act: "slash" };
  }
  return null;
}
/**
 * A player for tests and the attract mode, with the same four buttons: it reads her pattern only some of
 * the time and not instantly (skill), jumps the slide and the kunai, dashes from strings and dives, cuts
 * when she is open, and doesn't mash.
 */
export class FightPilot {
  private wait = 0;
  /** the threat it is looking at: when it first saw it, and whether it will read it right */
  private seen = { key: "", at: 0, reads: false };
  constructor(private skill = 0.75) {}
  input(f: FightState, seed: number): FightInput {
    const { k, n } = f;
    const dist = Math.abs(n.x - k.x);
    const r = Math.abs(Math.sin(seed * 12.9898 + f.pt * 78.233) * 43758.5453) % 1;
    const inp: FightInput = {};
    if (f.phase === "finish") {
      inp.slash = r < 0.5;
      return inp;
    }
    if (f.phase !== "fight") return inp;
    if (this.wait > 0) {
      this.wait--;
      return inp;
    }
    if (f.foe === "grave") return this.grave(f, r);
    if (f.sx) return this.sensei(f, r);
    const nT = n.move ? timing(f, n, n.move) : null;
    const kunai = f.projs.find((q) => q.owner === "n" && Math.abs(q.x - k.x) < 260 && (q.x - k.x) * q.vx < 0);
    // what is coming at him (each threat is noticed once; a human needs a moment to react, and misreads some)
    const threat = kunai ? `kunai${kunai.id}` : n.state === "attack" && n.move && n.move !== "nkunai" ? `${n.move}@${Math.round((f.pt - n.t) * 100)}` : n.state === "jump" && n.move === "nflip" ? `flip@${Math.round((f.pt - n.t) * 100)}` : "";
    if (threat && threat !== this.seen.key) this.seen = { key: threat, at: f.pt, reads: r < this.skill };
    const react = 0.18 + (1 - this.skill) * 0.25;
    const ready = threat && this.seen.reads && f.pt - this.seen.at >= react;
    if (threat && !ready) return inp;
    if (ready) {
      if (kunai) {
        if (k.air === 0 && Math.abs(kunai.x - k.x) < 200) {
          inp.jump = true;
          this.wait = 8;
        }
        return inp;
      }
      if (n.move === "rlow" || (n.move === "rthrust" && dist > 110)) {
        if (k.air === 0 && dist < 330) {
          inp.jump = true;
          this.wait = 10;
        }
        return inp;
      }
      if (n.move === "nslide") {
        if (k.air === 0 && dist < 240) {
          inp.jump = true;
          this.wait = 10;
        }
        return inp;
      }
      const winding = n.state === "attack" && nT && n.t < nT.su + nT.ac;
      if ((n.state === "jump" && n.move === "nflip") || n.move === "ndive" || (winding && dist < 135)) {
        if (k.dashCd === 0 && k.air === 0) {
          inp.sprint = true;
          this.wait = 8;
        }
        return inp;
      }
    }
    // she is open (recovering from a move, reeling, or idling close): cut — once, then wait
    const recovering = n.state === "attack" && nT && n.t > nT.su + nT.ac;
    if (dist < 95 && n.air < 40 && (recovering || n.state === "hit" || (n.state !== "attack" && n.state !== "block" && r < 0.5))) {
      inp.slash = true;
      this.wait = 10 + Math.floor(r * 22);
      return inp;
    }
    // too far: dash in now and then; the chain kunai now and then
    if (dist > 170 && r < 0.03) inp.sprint = true;
    if (dist > 220 && r < 0.012) inp.throw = true;
    return inp;
  }
  /** against the sensei: in the lesson it trades cuts; then it follows the cues */
  private sensei(f: FightState, r: number): FightInput {
    const { k, n } = f;
    const dist = Math.abs(n.x - k.x);
    if (f.sx!.stage === "p1") {
      const inp: FightInput = {};
      if (dist < 140 && r < 0.6) {
        inp.slash = true;
        this.wait = 14 + Math.floor(r * 20);
      } else if (r < 0.02) inp.throw = true;
      return inp;
    }
    const g = this.grave(f, r);
    // (the final form: closes in, cuts)
    if (!g.jump && !g.sprint && !g.slash && dist > 160 && r < 0.05) g.sprint = true;
    return g;
  }
  /** against the Gravekeeper: it follows the fight's own cues, a reaction late, misreading some */
  private grave(f: FightState, r: number): FightInput {
    const { k, n } = f;
    const inp: FightInput = {};
    const c = fightCue(f);
    const key = c ? c.key + c.act : "";
    if (key && key !== this.seen.key) this.seen = { key, at: f.pt, reads: r < this.skill };
    const react = 0.2 + (1 - this.skill) * 0.25;
    if (c && this.seen.reads && f.pt - this.seen.at >= react) {
      if (c.act === "jump" && k.air === 0) {
        inp.jump = true;
        this.wait = 10;
      } else if (c.act === "dodge" && k.dashCd === 0) {
        inp.sprint = true;
        this.wait = 8;
      } else if (c.act === "slash") {
        inp.slash = true;
        this.wait = 14 + Math.floor(r * 10);
      }
      return inp;
    }
    if (c) return inp;
    // nothing coming: close in and cut at him now and then
    const dist = Math.abs(n.x - k.x);
    if (dist < GRAVE.minGap + 40 && r < 0.5) {
      inp.slash = true;
      this.wait = 14 + Math.floor(r * 20);
    } else if (dist > 260 && r < 0.04) inp.sprint = true;
    return inp;
  }
}

/** the Gravekeeper's fight read out: his club, his wave, his call, and the dead closing in */
function graveCue(f: FightState): FightCue | null {
  const { k, n } = f;
  const dist = Math.abs(k.x - n.x);
  const id = `${n.move ?? n.state}@${Math.round((f.pt - n.t) * 10)}`;
  // the wave coming along the ground: jump as it nears (a human's reaction ahead of it)
  const wave = f.projs.find((q) => q.kind === "wave" && !q.hit && (q.x - k.x) * q.vx < 0 && Math.abs(q.x - k.x) < 300);
  if (wave && k.air === 0) return { key: `wave${wave.id}`, warn: "GROUND WAVE", act: Math.abs(wave.x - k.x) < 190 ? "jump" : "wait" };
  // ghost-fire coming: low, jump it; high, dodge it
  const fire = f.projs.filter((q) => q.kind === "gfire" && !q.hit && (q.x - k.x) * q.vx < 0).sort((a, b) => Math.abs(a.x - k.x) - Math.abs(b.x - k.x))[0];
  if (fire && Math.abs(fire.x - k.x) < 320) {
    const low = fire.y < 50, d = Math.abs(fire.x - k.x);
    return { key: `fire${fire.id}`, warn: low ? "GHOST FIRE · LOW" : "GHOST FIRE · HIGH", act: low ? (d < 170 ? "jump" : "wait") : d < 210 ? "dodge" : "wait" };
  }
  if (n.state === "attack" && n.move) {
    const T = { su: n.su ?? 0.5, ac: n.ac ?? 0.1 };
    if (n.t < T.su + T.ac) {
      if (n.move === "gfire") return { key: id, warn: "GHOST FIRE", act: "wait" };
      if (n.move === "gsweep") return { key: id, warn: "CLUB SWEEP", act: n.t >= T.su - 0.38 ? "jump" : "wait" };
      if (n.move === "gthrust") return { key: id, warn: "CLUB THRUST", act: dist < 340 ? "dodge" : "wait" };
      if (n.move === "gslam") return { key: id, warn: "CLUB SLAM", act: dist < 310 ? "dodge" : "wait" };
      if (n.move === "gquake") return { key: id, warn: "GROUND SHOCK", act: dist < 260 ? "dodge" : "wait" };
      if (n.move === "gsummon") return { key: id, warn: "HE CALLS THE DEAD", act: dist < GRAVE.minGap + 70 ? "slash" : "wait" };
    } else if (n.move !== "gsummon" && dist < GRAVE.minGap + 60) return { key: `open${id}`, warn: "OPENING", act: "slash" };
  }
  // the dead: one winding up to cut him (dodge), or close enough to cut first
  let near: FMinion | null = null;
  for (const m of f.mins) {
    if (m.state === "dead" || m.state === "rise") continue;
    const d = Math.abs(m.x - k.x);
    if (m.state === "attack" && m.t < MOVES.mcut.startup && d < 100) return { key: `mc${m.id}@${Math.round((f.pt - m.t) * 10)}`, warn: "GHOST BLADE", act: "dodge" };
    if (d < 100 && (!near || d < Math.abs(near.x - k.x))) near = m;
  }
  if (near) return { key: `mn${near.id}`, warn: "THE DEAD", act: "slash" };
  if (n.state === "hit" && dist < GRAVE.minGap + 60) return { key: "open-stun", warn: "OPENING", act: "slash" };
  return null;
}

/**
 * The Gravekeeper's face (his portrait by his health bar): 0 brooding · 1 jaw dropped (struck) · 2 the great roar
 * (calling the dead, the quake) · 3 roaring (the blow lands) · 4 snarling (winding up; and once he is desperate)
 */
export function graveFace(f: FightState) {
  if (f.foe !== "grave") return 0;
  const n = f.n;
  if (f.phase === "intro") return f.pt > 0.8 ? 2 : 0;
  if (f.phase === "finish" || f.phase === "finisher" || f.phase === "won") return 1;
  if (f.phase === "ko") return 3;
  if (n.state === "attack" && n.move) {
    const T = timing(f, n, n.move);
    if (n.move === "gsummon" || n.move === "gquake") return n.t < T.su + T.ac + 0.3 ? 2 : 0;
    return n.t < T.su ? 4 : n.t < T.su + T.ac + 0.35 ? 3 : 0;
  }
  if (n.inv > 0) return 1;
  // now and then he roars at nothing; desperate, he snarls all the time
  if (f.pt % 7 < 0.6) return 3;
  return herPhase(f) === 2 ? 4 : 0;
}

/** what to press: JUMP, DODGE (sprint), SLASH, or hold off */
export type CueAct = "jump" | "dodge" | "slash" | "wait";
export interface FightCue {
  /** changes whenever a new warning starts (so it can be re-announced) */
  key: string;
  /** what the opponent is doing */
  warn: string;
  act: CueAct;
}

/**
 * The fight read out loud: what she (or he) is about to do and the one button that answers it, from the moment a
 * move starts until it is over; then, where a move leaves an opening and he is close enough, SLASH. Pure: read
 * from the fight's state each frame, for the HUD.
 */
export function fightCue(f: FightState): FightCue | null {
  if (f.phase !== "fight") return null;
  const { k, n } = f;
  const dist = Math.abs(k.x - n.x);
  const near = dist < MOVES.light1.reach + 50;
  const id = `${n.move ?? n.state}@${Math.round((f.pt - n.t) * 10)}`;
  // a kunai on its way to him: jump (he is up long enough for it to pass under him)
  const kunai = f.projs.find((q) => q.kind === "kunai" && q.owner === "n" && q.out && (q.x - k.x) * q.vx < 0 && Math.abs(q.x - k.x) < 460);
  if (kunai && k.air === 0) return { key: `kunai${kunai.id}`, warn: "KUNAI", act: "jump" };
  if (f.foe === "grave") return graveCue(f);
  if (f.sx) return senseiCue(f);
  // her leap over him (and the dive out of it): dodge out from under her
  if (n.state === "jump" && n.move === "nflip") return { key: `leap${id}`, warn: "LEAP ATTACK", act: "dodge" };
  if (n.state === "jump") return { key: id, warn: "BACKFLIP", act: "wait" };
  if (n.state === "attack" && n.move) {
    const m = n.move, su = n.su ?? 0.2, ac = n.ac ?? 0.1;
    if (n.t < su + ac) {
      // the low ones: JUMP comes up a human's reaction before the blow, so he is in the air as it passes
      // (too early and he comes down on it); until then, get ready
      const lowJump = (warn: string) => ({ key: id, warn, act: (n.t >= su - 0.38 ? "jump" : "wait") as CueAct });
      if (m === "nslide") return lowJump("LOW SLIDE");
      if (m === "rlow") return lowJump("LOW SWEEP");
      if (m === "rthrust") return { key: id, warn: "THRUST", act: dist > 110 ? "jump" : "dodge" };
      if (m === "ndive" || m === "njkick") return { key: `dive${id}`, warn: "DIVE", act: "dodge" };
      // her kunai: up as she draws it (it is quick once thrown)
      if (m === "nkunai") return { key: `kunai-${id}`, warn: "KUNAI", act: "jump" };
      const name: Partial<Record<FMove, string>> = { n1: "BLADES", n2: "BLADES", n3: "BLADES", nkick: "KICK", nflip: "FLIP KICK", r1: "SWORD STRING", r2: "SWORD STRING", r3: "SWORD STRING", rover: "OVERHEAD CLEAVE" };
      if (name[m]) return { key: id, warn: name[m]!, act: dist < 150 ? "dodge" : "wait" };
      return null;
    }
    // the recovery after a committed move: his turn
    const opens: FMove[] = ["n3", "nslide", "nflip", "ndive", "nkunai", "nkick", "r3", "rover", "rthrust", "rlow"];
    if (opens.includes(m) && near && n.air < 40 && !n.queued) return { key: `open${id}`, warn: "OPENING", act: "slash" };
    return null;
  }
  if (n.state === "block") return { key: "guard", warn: "GUARD UP", act: "wait" };
  if ((n.state === "dazed" || n.state === "hit") && near) return { key: "open-stun", warn: "STAGGERED", act: "slash" };
  return null;
}
