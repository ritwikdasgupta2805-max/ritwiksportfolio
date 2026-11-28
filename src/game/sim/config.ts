/**
 * KAGE tuning. World units: y grows downward, the player's position is his feet.
 * 40 units = 1 metre for distance scoring.
 */
export const STEP = 1 / 120;
export const UNITS_PER_METRE = 40;

export const PHYS = {
  gravity: 2300,
  jumpV: 860,
  maxFall: 1500,
  /** grace after running off an edge during which a jump still works */
  coyote: 0.09,
  /** a jump pressed this long before landing fires on landing */
  jumpBuffer: 0.12,
  /** small rises the samurai steps over without jumping */
  stepUp: 8,
  /** forgiving ledge catch while airborne: feet this far below a lip still land */
  ledgeCatch: 14,
  /** coming down just short of a ledge (feet this far below its lip, falling): he scrambles up onto it
   *  instead of dying against its face (a near miss, not a missed jump) */
  mantle: 30,
  /** stay glued to descending ground */
  snapDown: 14,
};

export const BODY = { halfW: 11, height: 68 };
export const ENEMY_BODY = { halfW: 14, height: 72 };
/** bodies that aren't a person's: the Stone Colossus (huge), the Rock Crawler (low) */
export const ROCK_BODY = { colossus: { halfW: 38, height: 170 }, crawler: { halfW: 18, height: 30 } };

export const SLASH = {
  /** hitbox relative to the samurai's feet */
  x0: -10,
  x1: 128,
  yTop: -112,
  yBottom: 30,
  /** an airborne cut sweeps downward, reaching enemies below */
  yBottomAir: 120,
  activeFrom: 0.02,
  activeTo: 0.15,
  duration: 0.24,
  cooldown: 0.32,
  hitstop: 0.05,
};

export const ENEMY = {
  sword: { notice: 470, walk: 70, windupAt: 180, reach: 55, guardHeight: 168 },
  knife: { triggerAt: 430, windup: 0.55, speed: 430, handY: -46, recover: 1.2 },
  star: { triggerAt: 500, windup: 0.5, flight: 0.6, lead: 50, gravity: 1300, handY: -60 },
  /** archers: notice him on screen, draw (0.55–0.8 s, varies per archer) and loose a burning arrow straight along
   *  the ground at chest height, like the thrown knives (jump it or cut it); a second arrow while he is still coming.
   *  (flight/gravity: only for the old arcing aim preview, unused now) */
  archer: {
    /** from above he starts drawing at triggerAt; on the samurai's level earlier (three arrows to fit in) */
    triggerAt: 760, triggerLevel: 1000, draw: [0.55, 0.8] as const, speed: 520, handY: -46, again: 0.3, shots: 3, minDx: 140, releaseDx: 300,
    /** on his level: the first arrow this far over the hand line, the second this high off the ground (both miss) */
    missHigh: 44, missLow: 6, lowIf: 480,
    /** from above: flight time, gravity, how far past where he will be the arrow lands, seconds it burns there */
    flight: 0.7, gravity: 900, ahead: 110, burn: 2.4,
    /** a gust's pull on an arrow in flight */
    blowX: 900,
  },
};

/** Mountain wind (Level 5): a warning, then a gust that pushes against him while he is in the air. A gust only bites
 *  over safe ground (no gap, rock or opponent just ahead), so it can never turn a jump the course was built around into a fall. */
export const WIND = { every: [9, 14] as const, warn: 1.4, gust: 2.2, push: 95, clear: 720 };

/**
 * Level 6's volcanic rock creatures.
 * STONE COLOSSUS: rooted where it stands; two katana cuts bring it down (each knocks it back and breaks off
 * whatever it was preparing); the obsidian shards do both at once. From range it tears a boulder from its
 * shoulder and throws it (jump it or cut it), slams the ground to send a shockwave along it (jump it),
 * or raises a barrage of rocks around it and looses them one after another (jump or cut each).
 * ROCK CRAWLER: low, fast; rushes along the ground, leaps at him, or flings small stones first.
 */
export const ROCKS = {
  colossus: {
    notice: 660, hp: 1, knock: 130, stagger: 0.6, recover: 0.55, closeIn: 230,
    throw: { windup: 0.8, flight: 0.8, gravity: 700, handY: -165, r: 17, chestY: -40 },
    slam: { windup: 0.8, from: 230, to: 560, speed: 330, h: 22, w: 16, range: 560 },
    barrage: { windup: 0.85, n: 3, gap: 0.3, speed: 470, r: 11, heights: [-46, -18, -46] as const },
  },
  crawler: {
    notice: 560, rush: 230, leapAt: 170, leapFar: 260, leapVx: 270, leapVy: 420, gravity: 1500,
    pebble: { windup: 0.45, speed: 430, r: 7, handY: -22, shots: 2, again: 0.6 },
  },
};

export const PROJ = {
  knife: { halfW: 14, halfH: 3 },
  arrow: { halfW: 18, halfH: 3 },
  /** a burning arrow stuck in the path */
  spike: { halfW: 5, h: 26 },
  star: { r: 9 },
  /** the colossus's shockwave along the ground */
  wave: { halfW: 16, h: 22 },
};

export const SCORE = {
  kill: 100,
  leap: 10,
  dodge: 20,
  multiplier: (combo: number) => Math.min(4, 1 + Math.floor(combo / 3) * 0.5),
};

export interface StageDef {
  key: string;
  name: string;
  kanji: string;
  /** metres this stage lasts */
  length: number;
  speed: number;
  /** enemy wind-ups are multiplied by this (smaller = faster attacks) */
  aggression: number;
}

export const STAGES: StageDef[] = [
  { key: "countryside", name: "Countryside", kanji: "田園", length: 320, speed: 300, aggression: 1 },
  { key: "bamboo", name: "The Bamboo Forest", kanji: "竹林", length: 380, speed: 312, aggression: 1 },
  { key: "pass", name: "Mountain Pass", kanji: "峠", length: 420, speed: 325, aggression: 1 },
  { key: "village", name: "The Old Village", kanji: "古き里", length: 440, speed: 338, aggression: 0.95 },
  { key: "autumn", name: "Autumn Valley", kanji: "紅葉谷", length: 480, speed: 350, aggression: 0.85 },
];

let lengthOverride = 0;
/** Test hook (?stagelen=N): make every stage N metres long. */
export function overrideStageLength(m: number) {
  lengthOverride = m;
}

/** After the fifth stage the journey loops at dusk: a little faster, every hazard mixed. */
export function stageAt(index: number): StageDef & { loop: number; index: number } {
  const loop = Math.floor(index / STAGES.length);
  const base = STAGES[index % STAGES.length];
  return {
    ...base,
    index,
    loop,
    speed: Math.min(400, base.speed + loop * 18),
    aggression: Math.max(0.72, base.aggression - loop * 0.06),
    length: lengthOverride || base.length + loop * 60,
  };
}

/** Hold to sprint: faster, scores distance double, but every reaction window shrinks. */
export const SPRINT = { bonus: 0.45, rampUp: 5, rampDown: 7 };

/** The samurai's own throwing knives, from the second world onward. */
export const THROW = { unlockStage: 1, max: 3, speed: 980, cooldown: 0.35, handY: -46, range: 760, halfW: 12, halfH: 4 };

/**
 * Secondary weapons. Every weapon shares the same charge rules: three uses,
 * then a fifteen-second cooldown (simulation time, so it pauses with the game
 * and is identical at any frame rate) after which all three charges return.
 */
/**
 * The obsidian shards: no charges, no cooldown. A press: the orbit stops, the shards line up, then fly
 * (unnaturally fast) at the nearest opponent ahead, strike, and come back together over his head.
 */
export const SHARDS = { align: 0.09, speed: 2300, reach: 760, back: 0.42, miss: 520, headY: -150, dmg: 2 } // headY: the ring above his head (was -104 at his original size; he is now drawn ×1.49);

export const WEAPON = {
  charges: 3,
  cooldown: 7,
  /** minimum seconds between two activations (rapid taps never spend two charges) */
  lockout: 0.3,
  knives: { speed: 980, range: 760, halfW: 12, halfH: 4, handY: -46 },
  shuriken: { speed: 820, range: 640, r: 10, handY: -50, spread: [-175, 0, 120] as const },
  naginata: { activeFrom: 0.06, activeTo: 0.26, duration: 0.44, x0: -40, x1: 236, yTop: -178, yBottom: 46, yBottomAir: 130 },
  odachi: { activeFrom: 0.3, activeTo: 0.42, duration: 0.72, x0: -10, x1: 182, yTop: -205, yBottom: 64 },
  kusarigama: { out: 1500, back: 1900, reach: 340, handY: -50, r: 16 },
  /** kunai on a chain: flies straight at the nearest opponent in front (up to a tower top), bites, and is hauled back */
  chainKunai: { out: 1750, back: 2100, reach: 470, handY: -48, r: 15 },
  /** damage to a boss (bosses are measured in clean hits) */
  bossDamage: { slash: 1, knives: 1, shuriken: 0.5, naginata: 1.5, odachi: 3, kusarigama: 1, "chain-kunai": 1 } as Record<string, number>,
};

/** Moving duels: shared tuning (each boss's attack scripts live in sim/boss.ts). */
export const DUEL = {
  /** the samurai's health in a duel; each failed counter costs one */
  playerHp: 6,
  invulnerable: 1.2,
  /** attack timing scale per phase (phase 1 generous → phase 3 tight) */
  phaseScale: [1, 0.94, 0.88],
  /** pause between attacks per phase */
  gap: [1.8, 1.4, 1.1],
  /** how long the boss stays open after a successful counter, per phase */
  vuln: [1.7, 1.5, 1.35],
  /** a slash pressed up to this long before a strike (or during it) parries it */
  parryLead: 0.4,
  /** a jump this recent still clears a low strike */
  jumpGrace: 0.3,
  /** a slash thrown well before that window is an over-commitment: a short lock */
  earlyLead: 0.44,
  earlyLock: 0.45,
  /** in an opening, a slash reaches the boss from this far (the samurai steps into it) */
  openReach: 240,
  /** health ratios at which phases 2 and 3 begin */
  phases: [0.65, 0.3],
  /** where a reeling boss stands (rel. to the samurai): inside the katana's reach */
  openRel: 88,
  /** the boss's own body, for the samurai's attacks */
  body: { halfW: 26, height: 112 },
  /** seconds between the first duel's finisher and the second boss's entrance */
  interlude: 3.2,
  /** seconds after the last finisher before the level is complete */
  outro: 3.4,
  enterDelay: 2.4,
};

/** walking pace (units/s) through a quiet stretch, while a thought or memory is up */
export const REST_WALK = 82;

/** an ad the player chose to watch before a level: the carried weapon's load and recharge for that attempt */
export const ARMS_BOOST = { charges: 6, cooldown: 5 };
