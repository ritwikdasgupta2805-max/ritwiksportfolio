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
  /** stay glued to descending ground */
  snapDown: 14,
};

export const BODY = { halfW: 11, height: 68 };
export const ENEMY_BODY = { halfW: 14, height: 72 };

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
};

export const PROJ = {
  knife: { halfW: 14, halfH: 3 },
  star: { r: 9 },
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
