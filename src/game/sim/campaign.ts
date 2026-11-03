/**
 * The KAGE campaign: fifteen levels across ten worlds, five of them moving-duel
 * boss encounters. Everything here is data; the generator, simulation, renderer
 * and UI read it. Levels marked `ready: false` are represented (so the map, the
 * unlock chain and the boss schedule are complete) but are not playable yet.
 */
export type WeaponId = "knives" | "shuriken" | "naginata" | "odachi" | "kusarigama";
export type AbilityId = "explosive" | "shield";
export type BossId =
  | "crimson-ronin" | "silent-kunoichi" | "bamboo-oni" | "frost-colossus" | "temple-guardian"
  | "shadow-shogun" | "infernal-oni" | "sea-tengu" | "night-stalker" | "eternal-oni";

export interface WorldDef {
  id: string;
  name: string;
  kanji: string;
  /** palette key (render/palettes.ts) */
  palette: string;
  /** what makes the world play differently (shown on the campaign map) */
  features: string[];
  /** false while the world's bespoke art is still the nearest existing art family */
  artReady: boolean;
}

export const WORLDS: WorldDef[] = [
  { id: "autumn", name: "Autumn Valley", kanji: "紅葉谷", palette: "autumn", features: ["Falling leaves", "Rolling terrain", "Wooden bridges"], artReady: true },
  { id: "village", name: "Old Japanese Village", kanji: "古き里", palette: "village", features: ["Rooftops", "Narrow paths", "Watchtowers"], artReady: true },
  { id: "bamboo", name: "Bamboo Forest", kanji: "竹林", palette: "bamboo", features: ["Dense bamboo", "Concealed enemies", "Cliff archers"], artReady: true },
  { id: "snow", name: "Snow Mountains", kanji: "雪山", palette: "snow", features: ["Slippery ground", "Falling ice", "Snow bridges"], artReady: true },
  { id: "temple", name: "Ancient Temple", kanji: "古寺", palette: "temple", features: ["Stone gates", "Falling debris", "Ancient traps"], artReady: false },
  { id: "castle", name: "Dark Castle", kanji: "闇の城", palette: "castle", features: ["Fortifications", "Armoured foes", "Explosives"], artReady: false },
  { id: "volcano", name: "Volcanic Lands", kanji: "火山", palette: "volcano", features: ["Lava", "Eruptions", "Falling rocks"], artReady: false },
  { id: "coast", name: "Coastal Japan", kanji: "海岸", palette: "coast", features: ["Water crossings", "Waves", "Piers"], artReady: false },
  { id: "night", name: "Countryside at Night", kanji: "夜の里", palette: "night", features: ["Moonlight", "Lanterns", "Ambushes"], artReady: false },
  { id: "otherworld", name: "Otherworldly Realm", kanji: "異界", palette: "otherworld", features: ["Unnatural terrain", "Spirits", "Unstable ground"], artReady: false },
];

export interface BossDef {
  id: BossId;
  name: string;
  kanji: string;
  /** a line under the name in the entrance card */
  epithet: string;
  /** false: scheduled, not yet built */
  ready: boolean;
}

export const BOSSES: Record<BossId, BossDef> = {
  "crimson-ronin": { id: "crimson-ronin", name: "Crimson Ronin", kanji: "紅浪人", epithet: "Aggressive · disciplined · relentless", ready: true },
  "silent-kunoichi": { id: "silent-kunoichi", name: "Silent Kunoichi", kanji: "静かなくノ一", epithet: "Fast · unpredictable · deceptive", ready: true },
  "bamboo-oni": { id: "bamboo-oni", name: "Bamboo Oni", kanji: "竹鬼", epithet: "Brutal and overwhelming", ready: false },
  "frost-colossus": { id: "frost-colossus", name: "Frost Colossus", kanji: "氷巨人", epithet: "Slow · powerful · relentless", ready: false },
  "temple-guardian": { id: "temple-guardian", name: "Temple Guardian", kanji: "寺守", epithet: "Precise · disciplined · defensive", ready: false },
  "shadow-shogun": { id: "shadow-shogun", name: "Shadow Shogun", kanji: "影将軍", epithet: "Intelligent and deceptive", ready: false },
  "infernal-oni": { id: "infernal-oni", name: "Infernal Oni", kanji: "炎鬼", epithet: "Violent and destructive", ready: false },
  "sea-tengu": { id: "sea-tengu", name: "Sea Tengu", kanji: "海天狗", epithet: "Agile and unpredictable", ready: false },
  "night-stalker": { id: "night-stalker", name: "Night Stalker", kanji: "夜叉", epithet: "Unsettling · fast · elusive", ready: false },
  "eternal-oni": { id: "eternal-oni", name: "Eternal Oni", kanji: "永劫鬼", epithet: "The end of the road", ready: false },
};

export interface LevelDef {
  n: number;
  world: string;
  kind: "run" | "boss";
  title: string;
  focus: string;
  /** metres to the finish (run levels) */
  length: number;
  speed: number;
  /** enemy wind-ups are multiplied by this (smaller = faster attacks) */
  aggression: number;
  /** segment designs this level draws from */
  pool: string[];
  /** allowed difficulty at the start and at the end of the level */
  difficulty: [number, number];
  /** boss levels: two consecutive duels */
  bosses?: [BossId, BossId];
  /** palette override for an encounter (e.g. the village at dusk) */
  mood?: string;
  /** what completing the level unlocks */
  unlocks?: { weapon?: WeaponId; ability?: AbilityId; reward?: string };
  /** a secondary weapon becomes usable in this level even if not yet unlocked (introduction) */
  introduces?: WeaponId;
  /** playable in this build */
  ready: boolean;
}

const RUN = (n: number, world: string, title: string, focus: string, o: Partial<LevelDef>): LevelDef => ({
  n, world, kind: "run", title, focus, length: 700, speed: 310, aggression: 1, pool: [], difficulty: [1, 3], ready: false, ...o,
});
const BOSS = (n: number, world: string, bosses: [BossId, BossId], o: Partial<LevelDef> = {}): LevelDef => ({
  n, world, kind: "boss", title: `Boss Encounter ${Math.ceil(n / 3)}`, focus: `${BOSSES[bosses[0]].name} → ${BOSSES[bosses[1]].name}`,
  length: 0, speed: 300, aggression: 1, pool: ["duel-road"], difficulty: [0, 1], bosses, ready: false, ...o,
});

export const LEVELS: LevelDef[] = [
  RUN(1, "autumn", "Autumn Valley", "Run, jump and cut down swordsmen", {
    length: 620, speed: 300, aggression: 1.05, difficulty: [1, 4], ready: true,
    pool: ["road-duel", "field-rocks", "gentle-hill", "terrace-up", "terrace-down", "ditch", "two-duels", "rock-then-duel", "leaf-bridge", "valley-rise", "leap-duel", "cliff", "temple-drop"],
  }),
  RUN(2, "village", "Old Japanese Village", "Throwing knives and ranged enemies", {
    length: 700, speed: 315, aggression: 1, difficulty: [2, 4], ready: true, introduces: "knives", unlocks: { weapon: "knives" },
    pool: ["knife-glade", "duel-then-knife", "stream-bridge", "knife-pair", "broken-bridge", "stepping-stones", "village-gauntlet", "bridge-duel", "terrace-down", "road-duel", "rooftops", "roof-knife", "watchtower-lane"],
  }),
  BOSS(3, "village", ["crimson-ronin", "silent-kunoichi"], { mood: "village-dusk", ready: true, unlocks: { weapon: "shuriken" } }),
  RUN(4, "bamboo", "Bamboo Forest", "Unkillable cliff archers", { unlocks: {} }),
  RUN(5, "snow", "Snow Mountains", "Ice hazards and ranged attacks", {}),
  BOSS(6, "snow", ["bamboo-oni", "frost-colossus"], { unlocks: { weapon: "naginata", ability: "explosive" } }),
  RUN(7, "temple", "Ancient Temple", "Traps and supernatural enemies", {}),
  RUN(8, "castle", "Dark Castle", "Armour, explosives, collapsing structures", {}),
  BOSS(9, "castle", ["temple-guardian", "shadow-shogun"], { unlocks: { weapon: "odachi" } }),
  RUN(10, "volcano", "Volcanic Lands", "Fire, lava and eruptions", {}),
  RUN(11, "coast", "Coastal Japan", "Water crossings and aerial attacks", {}),
  BOSS(12, "coast", ["infernal-oni", "sea-tengu"], { unlocks: { weapon: "kusarigama", ability: "shield" } }),
  RUN(13, "night", "Countryside at Night", "Darkness and ambushes", {}),
  RUN(14, "otherworld", "Otherworldly Realm", "Supernatural combinations", {}),
  BOSS(15, "otherworld", ["night-stalker", "eternal-oni"], { unlocks: { reward: "mastery" } }),
];

export const levelDef = (n: number) => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, n - 1))];
export const worldDef = (id: string) => WORLDS.find((w) => w.id === id) ?? WORLDS[0];

export interface WeaponDef {
  id: WeaponId;
  name: string;
  kanji: string;
  description: string;
  speciality: string;
  /** shown while locked */
  unlock: string;
}

export const WEAPONS: WeaponDef[] = [
  { id: "knives", name: "Throwing Knives", kanji: "苦無", description: "A fast, flat throw that kills the first enemy in line.", speciality: "Fast ranged attack · single targets", unlock: "Reach Level 2" },
  { id: "shuriken", name: "Shuriken", kanji: "手裏剣", description: "Three stars in a spread: high, level and low.", speciality: "Multiple projectiles · groups and ledges", unlock: "Defeat Boss Encounter 1 (Level 3)" },
  { id: "naginata", name: "Naginata", kanji: "薙刀", description: "A long sweeping arc that reaches far and cuts thrown steel from the air.", speciality: "Long reach · sweeping · deflects", unlock: "Defeat Boss Encounter 2 (Level 6)" },
  { id: "odachi", name: "Heavy Odachi", kanji: "大太刀", description: "Slow to raise, devastating when it falls. Breaks guards and armour.", speciality: "Slow · heavy damage · armour-breaking", unlock: "Defeat Boss Encounter 3 (Level 9)" },
  { id: "kusarigama", name: "Kusarigama", kanji: "鎖鎌", description: "A sickle on a chain: flies out until it bites, then drags the target in.", speciality: "Chain · variable reach · pulls", unlock: "Defeat Boss Encounter 4 (Level 12)" },
];
export const weaponDef = (id: WeaponId) => WEAPONS.find((w) => w.id === id)!;

export interface AbilityDef {
  id: AbilityId;
  name: string;
  kanji: string;
  description: string;
  unlock: string;
}
export const ABILITIES: AbilityDef[] = [
  { id: "explosive", name: "Explosive Attack", kanji: "爆", description: "A burst that strikes every nearby enemy.", unlock: "Defeat Boss Encounter 2 (Level 6)" },
  { id: "shield", name: "Temporary Shield", kanji: "護", description: "A brief ward against incoming attacks.", unlock: "Defeat Boss Encounter 4 (Level 12)" },
];
