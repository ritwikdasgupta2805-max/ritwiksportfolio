/**
 * The KAGE campaign: fifteen levels across ten worlds, five of them moving-duel
 * boss encounters. Everything here is data; the generator, simulation, renderer
 * and UI read it. Levels marked `ready: false` are represented (so the map, the
 * unlock chain and the boss schedule are complete) but are not playable yet.
 */
import type { EnemyKind } from "./course";
export type WeaponId = "knives" | "shuriken" | "naginata" | "odachi" | "kusarigama" | "chain-kunai" | "obsidian-shards";
export type AbilityId = "explosive" | "shield";
export type BossId =
  | "crimson-ronin" | "silent-kunoichi" | "bamboo-oni" | "frost-colossus" | "temple-guardian" | "gravekeeper"
  | "shadow-shogun" | "sensei" | "infernal-oni" | "sea-tengu" | "night-stalker" | "eternal-oni";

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
  { id: "burning", name: "Burning Village", kanji: "炎の里", palette: "village-fire", features: ["Houses alight", "Smoke and embers", "Night"], artReady: true },
  { id: "autumn", name: "Autumn Valley", kanji: "紅葉谷", palette: "autumn", features: ["Falling leaves", "Rolling terrain", "Wooden bridges"], artReady: true },
  { id: "temple-road", name: "Temple Road", kanji: "廃参道", palette: "temple-sun", features: ["Stone lanterns", "Torii gates", "Sunset"], artReady: true },
  { id: "village", name: "Old Village", kanji: "古き里", palette: "village", features: ["Rooftops", "Narrow paths", "Watchtowers"], artReady: true },
  { id: "bamboo", name: "Bamboo Forest", kanji: "竹林", palette: "bamboo", features: ["Dense bamboo", "Concealed enemies", "Cliff archers"], artReady: true },
  { id: "snow", name: "Snow Mountains", kanji: "雪山", palette: "snow", features: ["Slippery ground", "Falling ice", "Snow bridges"], artReady: true },
  { id: "spirit", name: "Spirit Realm", kanji: "霊界", palette: "spirit", features: ["Floating stone", "Impossible architecture", "The abyss"], artReady: true },
  { id: "temple", name: "Ancient Temple", kanji: "古寺", palette: "temple", features: ["Stone gates", "Falling debris", "Ancient traps"], artReady: false },
  { id: "castle", name: "Dark Castle", kanji: "闇の城", palette: "castle", features: ["Fortifications", "Armoured foes", "Explosives"], artReady: false },
  { id: "volcano", name: "Volcanic Lands", kanji: "火山", palette: "volcano", features: ["Lava", "Eruptions", "Falling rocks"], artReady: true },
  { id: "coast", name: "Coastal Japan", kanji: "海岸", palette: "coast", features: ["Water crossings", "Waves", "Piers"], artReady: false },
  { id: "night", name: "Night Country", kanji: "夜の里", palette: "night", features: ["Moonlight", "Lanterns", "Ambushes"], artReady: false },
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
  "silent-kunoichi": { id: "silent-kunoichi", name: "Silent Kunoichi", kanji: "隠れくノ一", epithet: "Elusive · lethal · untraceable", ready: true },
  "bamboo-oni": { id: "bamboo-oni", name: "Bamboo Oni", kanji: "竹鬼", epithet: "Brutal and overwhelming", ready: false },
  "frost-colossus": { id: "frost-colossus", name: "Frost Colossus", kanji: "氷巨人", epithet: "Slow · powerful · relentless", ready: false },
  "gravekeeper": { id: "gravekeeper", name: "The Gravekeeper", kanji: "墓守", epithet: "Vast · relentless · lord of the dead", ready: true },
  "temple-guardian": { id: "temple-guardian", name: "Temple Guardian", kanji: "寺守", epithet: "Precise · disciplined · defensive", ready: false },
  "sensei": { id: "sensei", name: "The Sensei", kanji: "師", epithet: "Your teacher · undying · the harvest", ready: true },
  "shadow-shogun": { id: "shadow-shogun", name: "Shadow Shogun", kanji: "影将軍", epithet: "Intelligent and deceptive", ready: false },
  "infernal-oni": { id: "infernal-oni", name: "Infernal Oni", kanji: "炎鬼", epithet: "Violent and destructive", ready: false },
  "sea-tengu": { id: "sea-tengu", name: "Sea Tengu", kanji: "海天狗", epithet: "Agile and unpredictable", ready: false },
  "night-stalker": { id: "night-stalker", name: "Night Stalker", kanji: "夜叉", epithet: "Unsettling · fast · elusive", ready: false },
  "eternal-oni": { id: "eternal-oni", name: "Eternal Oni", kanji: "永劫鬼", epithet: "The end of the road", ready: false },
};

/** a level's music: a recording looped seamlessly between two points (seconds into the file) */
export interface MusicTrack { url: string; loopStart: number; loopEnd: number; gain: number }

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
  /** boss levels: the duels, fought one at a time */
  bosses?: BossId[];
  /** metres of ordinary running before the duel begins (a run that ends in a duel) */
  runBefore?: number;
  /** after the last duel: he walks on, tired, to a meeting (the level ends there) */
  /**
   * Thought bubbles and memories shown over the run, in seconds as authored (from the level's start,
   * running at its pace). Each one gets its own quiet stretch of road: flat, no gaps, nothing in the way,
   * nobody to fight; he walks through it while the bubble is up and runs on when it has gone.
   */
  story?: {
    /** seconds of running (at the level's pace) before this stop */
    at: number;
    /** thought bubbles shown one after another while he walks through the stop */
    beats: { id: string; life: number }[];
    /** or: full-screen story panels (doors, 3 s each), the game paused behind them */
    panels?: string[];
    /** seconds each panel holds (default 3) */
    holds?: number[];
    /** seconds of walking at the stop, panels excluded (they pause the game) */
    walk?: number;
    /** the Valley of the Dead: the world darkens and falls still around this stop, then recovers */
    valley?: boolean;
    /** he comes to a standstill before the panels (and walks on once they have closed) */
    stop?: boolean;
    /** a weapon lies on the path halfway through this stop: he picks it up as he walks over it */
    pickup?: WeaponId;
  }[];
  /** the duel is fought standing: he stops running, the camera holds, he turns to face her */
  standDuel?: boolean;
  /** no run before the duel: the level opens on the two of them standing face to face */
  standStart?: boolean;
  /** mountain wind: warned gusts that push against his jumps over safe ground */
  wind?: boolean;
  /** the duel is a fighting-game fight (once she has landed) */
  fight?: boolean;
  /** the course keeps climbing: how far above the start it may go (world units) */
  climb?: number;
  /** the duel's own music: takes over from the level's when the boss enters */
  duelMusic?: MusicTrack;
  /** the run's ground tilts uphill: rise per unit run (0.3 ≈ 17°) */
  incline?: number;
  /** a bright, daylit level: the title bands are drawn light (paper, ink letters) rather than dark */
  day?: boolean;
  epilogue?: { walkSec: number; holdSec: number; who?: "sensei"; /** full-screen story panels played when he reaches the sensei */ panels?: string[]; /** seconds each panel holds */ holds?: number[] };
  /** how much faster his sprint is than his run (0.45: 45%); default SPRINT.bonus */
  sprint?: number;
  /** more opponents, more often (from Level 3 on): see StagePlan.pressure */
  pressure?: { chance: number; kinds: EnemyKind[]; bias: number };
  /** a set number of one kind of opponent, placed just past these distances (metres): see StagePlan.placed */
  placed?: { at: number[]; kind: EnemyKind };
  /** a hand-built floating-rock course (the Spirit Realm): no generated road, no enemies, the abyss below */
  spirit?: boolean;
  /** the level's music (a recording looped seamlessly; levels without one have only the game's own sounds) */
  music?: MusicTrack;
  /** the ghost army (Level 8): he stands his ground on one flat field and the army comes to him (sim/horde.ts) */
  horde?: boolean;
  /** a level with nothing to cut down (the Spirit Realm's leaps): its stars count only the lives kept */
  noFoes?: boolean;
  /** full-screen story panels before the level's first step (the game waits behind them) */
  opening?: { panels: string[]; holds?: number[] };
  /**
   * The level's last stretch: past the finish he walks on towards the endpoint and never stops; the level
   * ends after walkSec while he is still walking. INSERTION POINT: put the supplied artwork's panel id(s) in
   * `panels` (e.g. ["level6_doorway"]) and it plays full screen at that moment, before the results.
   * `endpoint` is how far past the finish (world units) the scenery places the end of the road.
   * `stopHold`: instead, he slows and stops at the end of the walk (the cave's entrance, placed there by the
   * scenery) and stands that many seconds before the panels.
   */
  /** full-screen story panels once the level is won (after a duel's KAGE WINS), before its end card */
  endStory?: { panels: string[]; holds?: number[] };
  /** after the ending pages, in order: words on black (one screen at a time) and further pages (the very end of the
   *  story; words and pages alternate) */
  ending?: ({ words: string[][]; theEnd?: boolean } | { panels: string[]; holds: number[] })[];
  outro?: { walkSec: number; panels?: string[]; holds?: number[]; endpoint: number; stopHold?: number };
  /** the world the level sets off in, before its own (otherwise the previous level's) */
  prologue?: string;
  /** every character drawn as a black silhouette against the sky */
  silhouette?: boolean;
  /** how much more often a segment of the pool comes up (its id → a weight multiplier) */
  favour?: Record<string, number>;
  /** the segment the level's play opens with (as good as certain) */
  lead?: string;
  /** palette override for an encounter (e.g. the village at dusk) */
  mood?: string;
  /** what completing the level unlocks */
  unlocks?: { weapon?: WeaponId; ability?: AbilityId; reward?: string };
  /** a secondary weapon becomes usable in this level even if not yet unlocked (introduction) */
  introduces?: WeaponId;
  /** playable in this build */
  ready: boolean;
}

/** Level 7's ending: the reunion with Aki (panel ids, played full screen once he stops at the sanctuary). Empty until
 *  the reunion artwork is supplied. */
// the end of the Spirit Realm: the oni's lake, the host of spirits, the battle (three comic pages), the reckoning
export const REUNION_PANELS: string[] = ["level7_end_01", "level7_end_02", "level7_end_03", "level7_end_04", "level7_end_05", "level7_end_06", "level7_end_07", "level7_end_08", "level7_end_09", "level7_end_10", "level7_end_11b", /* (was level7_end_11, where she looked like a child) */ "level7_page_12b", "level7_page_13b", "level7_page_14b", "level7_page_15b", /* "level7_page_16b" (cut: the debate page; kept in art/), */ "level7_page_17b", "level7_page_18b"];

/**
 * The pace rises level by level: each level's running speed is 10% above the one before (from Level 1's 305),
 * and his sprint 12% above the one before (from Level 1's 305 × 1.45). The Spirit Realm keeps its own proven pace.
 * (The earlier hand-set speeds per level are kept in kage-backups/campaign.before-pace.ts.)
 */
export const PACE = (n: number) => Math.round(305 * Math.pow(1.1, n - 1));
export const SPRINT_BONUS = (n: number) => +((1.45 * Math.pow(1.12, n - 1)) / Math.pow(1.1, n - 1) - 1).toFixed(4);
/** the duels' music (Duel.mp3: its opening once, then 19.2–88.85 s loops, the join cross-faded in the file) */
/** Level 10: the sensei's fight */
const LEVEL10_MUSIC: MusicTrack = { url: "audio/level10-music-v1.m4a", loopStart: 0, loopEnd: 132.6, gain: 0.3 };
/** the Gravekeeper (Gravekeeper.mp3: from its first sound to the last, looped) */
const GRAVE_MUSIC: MusicTrack = { url: "audio/level9-music-v1.m4a", loopStart: 0.4, loopEnd: 92.25, gain: 0.3 };
/** the Snow Mountains: its own climb (Mountain_level, a 12 s loop) and the Silent Kunoichi's duel (Mountain_duel) */
const MOUNTAIN_MUSIC: MusicTrack = { url: "audio/level5-music-v2.m4a", loopStart: 0.05, loopEnd: 12, gain: 0.3 };
const MOUNTAIN_DUEL: MusicTrack = { url: "audio/level5-duel-v1.m4a", loopStart: 0.06, loopEnd: 83.2, gain: 0.4 };
const DUEL_MUSIC: MusicTrack = { url: "audio/duel-music-v1.m4a", loopStart: 19.2, loopEnd: 88.8505, gain: 0.3 };

const RUN = (n: number, world: string, title: string, focus: string, o: Partial<LevelDef>): LevelDef => ({
  n, world, kind: "run", title, focus, length: 700, speed: 310, aggression: 1, pool: [], difficulty: [1, 3], ready: false, ...o,
});
const BOSS = (n: number, world: string, bosses: BossId[], o: Partial<LevelDef> = {}): LevelDef => ({
  n, world, kind: "boss", title: `Boss Encounter ${Math.ceil(n / 3)}`, focus: bosses.map((b) => BOSSES[b].name).join(" → "),
  length: 0, speed: 300, aggression: 1, pool: ["duel-road"], difficulty: [0, 1], bosses, ready: false, ...o,
});

export const LEVELS: LevelDef[] = [
  RUN(1, "burning", "Burning Village", "Run, jump and cut down swordsmen", {
    // (the track that was Level 2's)
    music: { url: "audio/level1-music-v2.m4a", loopStart: 0.05, loopEnd: 100.45, gain: 0.3 },
    length: 650, speed: PACE(1), sprint: SPRINT_BONUS(1), aggression: 1, difficulty: [1, 4], ready: true, // as long as its night-to-dawn painting
    // every start: the raid, and "They took your sister, Aki!" (once only the first launch's opening)
    opening: { panels: ["intro-raid-v1", "intro-aki-c"], holds: [4, 6] },
    // dawn: he walks on a little, stops, and the morning after plays — washing at the pond, the Order's banner in
    // the grass, then the old man at the rice-ball stall who saw her ride off towards the mountains
    epilogue: { walkSec: 4, holdSec: 1.2, panels: ["level1_end_01", "level1_end_02", "level1_end_03"], holds: [5, 5, 9] },
    // three fire-throwers in the whole village (the "knife" opponent, drawn as the fire-ball thrower here)
    placed: { at: [170, 340, 500], kind: "knife" },
    pool: ["road-duel", "field-rocks", "gentle-hill", "terrace-up", "terrace-down", "ditch", "two-duels", "rock-then-duel", "leaf-bridge", "valley-rise", "leap-duel", "cliff", "temple-drop"],
  }),
  RUN(2, "village", "Old Village", "Throwing knives and ranged enemies", {
    day: true,
    length: 700, speed: PACE(2), sprint: SPRINT_BONUS(2), aggression: 0.94, difficulty: [2, 4], ready: true, introduces: "knives", unlocks: { weapon: "knives" },
    // a step between Levels 1 and 3: a few more opponents than Level 1
    pressure: { chance: 0.07, kinds: ["sword", "knife"], bias: 1 },
    // the player's chosen track ("Japanese"), cut to its repeating minute (50.0 s–110.6 s of the original): the loop
    // runs 0.3 s → 60.3 s, exactly one repeat apart, so it never seams
    // (Jap.mp3: the quiet opening plays once, then 67.9–130.84 s loops; the join matched sample by sample)
    music: { url: "audio/level2-music-v2.m4a", loopStart: 67.9, loopEnd: 130.8404, gain: 0.3 },
    // the memory of visiting this village with Aki
    // halfway: he slows to a walk, and the memory of the spring festival with Aki plays full screen
    story: [{ at: 44, beats: [], panels: ["story-festival", "story-why-c"], holds: [5, 3], walk: 6 }],
    // the end: he reads the fallen archer like a detective (calluses, crimson fletching, red clay): someone in red
    epilogue: { walkSec: 4, holdSec: 1.2, panels: ["level2_end_01d"], holds: [11] },
    // and that archer is the last opponent of the level, standing on the road near its end
    placed: { at: [662], kind: "archer" },
    pool: ["knife-glade", "duel-then-knife", "stream-bridge", "knife-pair", "broken-bridge", "stepping-stones", "village-gauntlet", "bridge-duel", "terrace-down", "road-duel", "rooftops", "roof-knife", "watchtower-lane"],
  }),
  // a short run through the village at dusk, then the Crimson Ronin
  BOSS(3, "village", ["crimson-ronin"], {
    title: "Crimson Ronin", focus: "A short run, then a duel", mood: "village-dusk", ready: true, unlocks: { weapon: "shuriken" },
    // fought standing, fighting-game style, like the Silent Kunoichi
    standDuel: true, fight: true, duelMusic: MOUNTAIN_DUEL,
    // the Ronin on his back under the moon: "You are every bit as good as I was told..."
    // then Kage over him: "Who took my sister?!" / "I don't know anything about that..." (three frames, held whole)
    endStory: { panels: ["level3_end_01", "level3_end_02"], holds: [6, 9] },
    // no music of its own: the duel's track (the Silent Kunoichi's, Mountain_duel) plays from the start, unbroken when the Ronin enters
    music: MOUNTAIN_DUEL,
    runBefore: 260, length: 260, speed: PACE(3), sprint: SPRINT_BONUS(3), aggression: 0.86,
    pressure: { chance: 0.5, kinds: ["sword", "sword", "knife"], bias: 2 },
    // halfway down the road to the Ronin: he slows, walks, and decides to find his old sensei
    story: [{ at: 15, beats: [], panels: ["story-onlyone", "story-sensei-t"], holds: [5, 3], walk: 6 }], difficulty: [2, 3], pool: ["road-duel", "terrace-down", "gentle-hill", "knife-glade", "ditch", "two-duels", "stream-bridge", "ditch-knife", "knife-pair"],
  }),
  // the abandoned temple road at sunset: a run, the Silent Kunoichi's ambush three-quarters in,
  // then he walks on, spent, to his old sensei at the top of the road
  RUN(4, "temple-road", "Temple Road", "At the end of the road, the old sensei", {
    ready: true, silhouette: true, prologue: "temple-sun", // straight into the sunset painting
    // the temple drums: the opening two bars of the track, before the flute comes in, looped
    music: { url: "audio/level4-music-v1.m4a", loopStart: 0.38, loopEnd: 9.82, gain: 0.3 },
    length: 520, speed: PACE(4), sprint: SPRINT_BONUS(4), aggression: 0.8, difficulty: [3, 4],
    pressure: { chance: 0.6, kinds: ["sword", "sword", "knife", "star"], bias: 2 },
    pool: ["road-duel", "two-duels", "knife-glade", "duel-then-knife", "terrace-up", "terrace-down", "ditch", "gentle-hill", "stepping-stones", "knife-pair", "rock-then-duel", "ditch-knife", "double-ditch", "high-knife", "narrow-ledges", "leap-duel"],
    // past the finish he walks, spent, to the old man under the last torii
    epilogue: { walkSec: 9, holdSec: 1.2, who: "sensei", panels: ["sensei2-grown", "sensei2-help", "sensei2-north", "sensei2-vengeance", "sensei2-resolve"], holds: [5, 3, 3, 3, 3] },
  }),
  // Act 1: the climb (archers on watchtowers, wind, the chain kunai found on the path);
  // Act 2: the Valley of the Dead and the mountain spirit; Act 3: the Silent Kunoichi, fought standing
  BOSS(5, "snow", ["silent-kunoichi"], {
    title: "Dead Valley", focus: "The mountain ascent · the Silent Kunoichi", ready: true,
    runBefore: 640, length: 640, speed: PACE(5), sprint: SPRINT_BONUS(5), aggression: 0.96, difficulty: [2, 4],
    pressure: { chance: 0.55, kinds: ["sword", "sword", "knife"], bias: 2 }, standDuel: true, fight: true, music: MOUNTAIN_MUSIC, duelMusic: MOUNTAIN_DUEL, wind: true, climb: 6000, incline: 0.3, day: true,
    unlocks: { weapon: "chain-kunai" },
    // the Kunoichi on her knees: "Who sent you?" / "He'll know I failed..." — the vial, and she lies still
    endStory: { panels: ["level5_end_01"], holds: [6] },
    pool: ["snow-climb", "ice-ledges", "cliff-stairs", "tower-hop", "ledge-ninjas", "archer-climb", "archer-tower", "ravine-tower", "ridge-archer", "snow-bridge", "pine-duel", "ice-thrower", "snow-descent"],
    story: [
      // early on the climb: the chain kunai lies in the snow by a fallen traveller's pack
      { at: 8, beats: [], walk: 4, pickup: "chain-kunai" },
      // the valley: the light dies, the snow stops, and the mountain itself speaks
      {
        at: 50, beats: [], walk: 7, valley: true, stop: true,
        panels: ["spirit-p1", "spirit-p2", "spirit-p3b", "spirit-p4", "spirit-p5", "spirit-p6"], holds: [5, 7, 5, 5, 7, 5],
      },
    ],
  }),
  // Level 6: four panels. Panel 01 opens the level; a stretch of the foothills; panels 02 and 03 together;
  // the obsidian found in the rock (the shards, picked up while walking on, no panel) and the rock creatures;
  // the approach to the great formation at the end, where he walks on and panel 08 (the doorway and its
  // inscription) plays full screen before the level ends.
  RUN(6, "volcano", "Volcano Foothills", "Rock creatures · the obsidian shards", {
    music: { url: "audio/level6-music-v2.m4a", loopStart: 0.05, loopEnd: 85.4, gain: 0.3 },
    length: 330, speed: PACE(6), sprint: SPRINT_BONUS(6), aggression: 0.84, difficulty: [2, 4], ready: true,
    pressure: { chance: 0.75, kinds: ["colossus", "colossus", "crawler"], bias: 2 },
    pool: ["ash-flats", "basalt-steps", "lava-fissure", "fissure-pair", "narrow-pass", "crawler-rush", "crawler-pack", "colossus-field", "colossus-ledge", "colossus-crawlers", "ash-descent"],
    // the golems come early and often
    favour: { "colossus-field": 6, "colossus-ledge": 5, "colossus-crawlers": 5 },
    lead: "colossus-field",
    // straight into the volcano (no stretch of the previous level's world first), so the opening panel leads into it
    prologue: "volcano",
    opening: { panels: ["level6_panel_01c"], holds: [6] },
    story: [
      { at: 9, beats: [], walk: 3, panels: ["level6_panel_02c", "level6_panel_03d"], holds: [6, 6] },
      // the obsidian formation by the path: it fractures as he passes, and the shards rise over his head
      { at: 18, beats: [], walk: 5, pickup: "obsidian-shards" },
    ],
    // he walks to the cave's mouth and stops there, then the last panel
    // at the cave mouth: he walks in → the endless spiral paths → the great sculpture → the inscription → his face
    // (the earlier single end panel, level6_panel_08, is kept in art/ if it is wanted back)
    outro: { walkSec: 9, panels: ["level6_end_01", "level6_end_02", "level6_end_03", "level6_end_04", "level6_end_05"], holds: [4, 4, 5, 6, 5], endpoint: 1100, stopHold: 1.2 },
    unlocks: { weapon: "obsidian-shards" },
  }),
  // Beyond the volcano's door: no enemies, no fights; a long precision crossing of drifting, leaning, sinking rocks
  // over the abyss, through a continuous surreal panorama, to the Oni sanctuary where Aki waits.
  // INSERTION POINT for the reunion: put the supplied panel ids in REUNION_PANELS (they play when he stops there).
  RUN(7, "spirit", "Spirit Realm", "Precision leaps across drifting stone", {
    noFoes: true,
    // (Realm.mp3: its opening once, then 42.6–145.986 s loops, a 103 s section that repeats in the piece itself)
    music: { url: "audio/level7-music-v2.m4a", loopStart: 0.05, loopEnd: 54.85, gain: 0.23 },
    length: 573, speed: 300, aggression: 1, difficulty: [0, 0], ready: true, spirit: true,
    opening: { panels: ["level7_open"], holds: [6] }, // the portal in the golem's maw, and Aki's hairpins
    outro: { walkSec: 5, panels: REUNION_PANELS, holds: [4.5, 4.5, 4.5, 4.5, 8, 7, 7, 5, 5, 7, 6, 16, 15, 15, 16, 15, 12], endpoint: 1100, stopHold: 1.5 },
  }),
  // the ghost army: about 45 seconds standing his ground against the dead, pouring in from the right ever faster
  // (the earlier plan for this slot, "Dark Castle: armour, explosives, collapsing structures", is in kage-backups/campaign.15-levels.ts)
  RUN(8, "castle", "Ghost Army", "Hold the line against the dead", {
    length: 0, speed: 0, difficulty: [0, 0], ready: true, horde: true,
    // War.mp3: the drums' three-bar body (1.892–8.100 s) looped; its last 60 ms already fade into what leads into
    // the loop's start, so the jump back is seamless. (2 dB louder than the duel's track: a little less gain.)
    music: { url: "audio/level8-music-v1.m4a", loopStart: 1.892, loopEnd: 8.1, gain: 0.25 },
    // the sensei's words as he dissolves into smoke under the blood moon: "I've been waiting for you." / "Come to me, Kage."
    opening: { panels: ["level8_open_c"], holds: [11] }, // (with sky and lake extended: level8_open_b; three frames: level8_open)
  }),
  // the sensei's trials: the greatest warrior of a century ago, the last one he harvested, now his guardian
  // the Gravekeeper: a short walk in under the Thousand Eyes, then the fight (his club, his wave, and the dead he
  // calls up out of the ground). (The earlier plan for this slot, the temple guardian, is still in BOSSES.)
  BOSS(9, "castle", ["gravekeeper"], {
    title: "The Gravekeeper", focus: "The guardian of the dead", mood: "eyes", ready: true,
    // the dead stop, and run; the ground shakes; and he comes out of the fog (then the walk-in and the duel)
    opening: { panels: ["level9_open"], holds: [10] },
    // the souls freed: the eyes close and rise as light ("Thank you, Kage." / "He will come now."); Aki still
    // meditating; far away the sensei sees it in his bowl of water, his eyes open; and he is there, between them
    endStory: { panels: ["level9_end_01", "level9_end_02", "level9_end_03", "level9_end_04"], holds: [5, 6, 6, 7] },
    standDuel: true, standStart: true, fight: true, duelMusic: GRAVE_MUSIC, music: GRAVE_MUSIC,
    length: 15, speed: PACE(5), aggression: 0, difficulty: [0, 1], pool: ["duel-road"],
    unlocks: { weapon: "odachi" },
  }),
  // the truth, Aki's choice, and the sensei himself (the fifteen-level plan is kept in kage-backups/campaign.15-levels.ts)
  BOSS(10, "castle", ["sensei"], {
    title: "The Harvest", focus: "The sensei", ready: true, unlocks: { reward: "mastery" },
    // the truth under the blood moon: the century bargain with the oni, Kage was to be the next offering, Aki's
    // "All those lives...?", "How different are you, really?", Kage owns it, "Then prove it." and the blades cross
    // (page 4 asks how many he killed: the player's own count rises over it)
    opening: { panels: ["level10_open_01", "level10_open_02", "level10_open_03", "level10_open_04", "level10_open_05", "level10_open_06"], holds: [7, 7, 8, 11, 9, 7] },
    // the duel (fight.ts, foe "sensei"): the mirror he cannot win, Aki's sacrifice (its pages play mid-fight), the
    // thousand souls, the final form against teleports and then the Oni in him; at 5% the Oni leaves him (its page),
    // he begs; then the ending: mercy, the hairpin, buried alive, and the hill of graves
    // the ending, in order: mercy, buried alive, the hairpin; words on black (he goes back for the others); the
    // hill of graves (the player's own count on it); the rest of the words; THE END
    endStory: { panels: ["level10_end_01", "level10_end_03b", "level10_end_02"], holds: [8, 10, 8] },
    ending: [
      { words: [
        ["When the grave was closed, he did not rest."],
        ["He went back down the road he had come.", "The burning village. The old bridge. The temple steps. The snow. The fire."],
        ["Every warrior who had fallen to his blade, he found.", "The archers. The ronin. The ones who threw fire.", "Men whose names he never learned."],
        ["He carried them, one by one, to the hill where his sister lay."],
      ] },
      { panels: ["level10_end_04"], holds: [12] },
      { words: [
        ["He did not do it for forgiveness.", "He did it because someone should have."],
        ["Where he could, he found their homes.", "He knocked on the doors of those still waiting, and told them where their son, their husband, their father lay.", "Some cursed him. Some wept.", "One old woman made him tea, and said nothing at all."],
        ["He never drew his sword in anger again."],
        ["Every spring, he climbed the hill.", "He swept the graves. He lit the incense.", "He sat beneath the cherry tree with his sister, and told her about the year."],
        ["Far below the old grave field, a man who wanted to live forever", "still does."],
        ["And far away, in the heart of the mountain, something that had lost its offering", "waited.", "It had all the time in the world."],
        ["Kage grew old.", "But at night, he still dreams.", "The faces of the dead come back to him, twisted, changed, never the same."],
      ], theEnd: true },
    ],
    standDuel: true, standStart: true, fight: true, duelMusic: LEVEL10_MUSIC, music: LEVEL10_MUSIC,
    length: 15, speed: PACE(5), aggression: 0, difficulty: [0, 1], pool: ["duel-road"],
  }),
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
  { id: "shuriken", name: "Shuriken", kanji: "手裏剣", description: "Three stars in a spread: high, level and low.", speciality: "Multiple projectiles · groups and ledges", unlock: "Defeat the Crimson Ronin (Level 3)" },
  { id: "naginata", name: "Naginata", kanji: "薙刀", description: "A long sweeping arc that reaches far and cuts thrown steel from the air.", speciality: "Long reach · sweeping · deflects", unlock: "Defeat Boss Encounter 2 (Level 6)" },
  { id: "odachi", name: "Heavy Odachi", kanji: "大太刀", description: "Slow to raise, devastating when it falls. Breaks guards and armour.", speciality: "Slow · heavy damage · armour-breaking", unlock: "Defeat the Last Champion (Level 9)" },
  { id: "chain-kunai", name: "Chain Kunai", kanji: "鎖苦無", description: "A kunai on a chain: flies at the nearest foe in front, even atop a watchtower, bites, and is hauled back. Replaces the throwing knives.", speciality: "Long reach · hits high targets · drags foes open", unlock: "Found on the mountain (Level 5)" },
  { id: "obsidian-shards", name: "Obsidian Shards", kanji: "黒曜片", description: "Shards of black volcanic glass that circle over his head and fly at the nearest foe ahead, then return. No charges, no cooldown.", speciality: "Telekinetic · always ready · breaks thrown stone", unlock: "Found in the volcanic foothills (Level 6)" },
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
