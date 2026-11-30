/** Local persistence for KAGE (separate key from ORBIT). */
import type { AbilityId, WeaponId } from "@/game/sim/campaign";
const KEY = "kage.save.v1";

export interface CampaignSave {
  /** highest level completed (0 = none) */
  cleared: number;
  unlockedWeapons: WeaponId[];
  /** the secondary weapon chosen for the next run (null = katana only) */
  equipped: WeaponId | null;
  abilities: AbilityId[];
  rewards: string[];
  /** best score per level number */
  levelBest: Record<string, number>;
  /** best stars per level number (1–3) */
  levelStars: Record<string, number>;
}

export interface SaveData {
  version: 1;
  bestScore: number;
  bestDistance: number;
  bestCombo: number;
  totalKills: number;
  runs: number;
  furthestStage: number;
  /** the sounds' level (0–1) */
  volume: number;
  /** the music's level (0–1); older saves take the one volume they had */
  musicVolume: number;
  muted: boolean;
  /** the phone's taps and buzzes */
  haptics: boolean;
  /** fewer flashes, less shake */
  calm: boolean;
  seenTutorial: boolean;
  /** the full opening (both story images) has played through to Level 1 */
  introCompleted: boolean;
  campaign: CampaignSave;
  /** achievements earned: id → when (ms) */
  achievements: Record<string, number>;
  /** the best endless journeys (the top ten, best score first) */
  topRuns: { score: number; distance: number; kills: number; at: number }[];
}

const DEFAULTS: SaveData = {
  version: 1, bestScore: 0, bestDistance: 0, bestCombo: 0, totalKills: 0, runs: 0, furthestStage: 0, volume: 0.8, musicVolume: 0.8, muted: false, haptics: true, calm: false, seenTutorial: false, introCompleted: false,
  campaign: { cleared: 0, unlockedWeapons: [], equipped: null, abilities: [], rewards: [], levelBest: {}, levelStars: {} },
  achievements: {},
  topRuns: [],
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const d = JSON.parse(raw) as Partial<SaveData>;
    return { ...DEFAULTS, ...d, musicVolume: d.musicVolume ?? d.volume ?? DEFAULTS.musicVolume, campaign: { ...DEFAULTS.campaign, ...(d.campaign ?? {}) } };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeSave(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* private mode: play on without saving */
  }
}

export interface RunResult {
  score: number;
  distance: number;
  kills: number;
  bestCombo: number;
  stagesCleared: number;
  stage: number;
  cause: string;
}

/** an endless run ended (or, carried on after an ad, ended again: `cont`, its kills only those since, its top-runs entry replaced) */
export function recordRun(d: SaveData, r: RunResult, cont?: { fresh: number; at: number; again: boolean }) {
  const at = cont?.at ?? Date.now();
  const next: SaveData = {
    ...d,
    runs: d.runs + (cont?.again ? 0 : 1),
    totalKills: d.totalKills + (cont ? cont.fresh : r.kills),
    bestScore: Math.max(d.bestScore, r.score),
    bestDistance: Math.max(d.bestDistance, r.distance),
    bestCombo: Math.max(d.bestCombo, r.bestCombo),
    furthestStage: Math.max(d.furthestStage, r.stage),
    seenTutorial: true,
    topRuns: [...(d.topRuns ?? []).filter((x) => !cont?.again || x.at !== at), { score: r.score, distance: r.distance, kills: r.kills, at }]
      .filter((x) => x.score > 0 || x.distance > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10),
  };
  writeSave(next);
  return { save: next, newBestScore: r.score > d.bestScore && r.score > 0, newBestDistance: r.distance > d.bestDistance };
}

/** A campaign level finished: record it, unlock what it grants, keep the best score. */
export function recordLevel(d: SaveData, n: number, score: number, unlocks?: { weapon?: WeaponId; ability?: AbilityId; reward?: string }, stars = 1) {
  const c = d.campaign;
  const gained: { weapon?: WeaponId; ability?: AbilityId; reward?: string } = {};
  const next: CampaignSave = {
    ...c,
    cleared: Math.max(c.cleared, n),
    levelBest: { ...c.levelBest, [n]: Math.max(c.levelBest[n] ?? 0, score) },
    levelStars: { ...(c.levelStars ?? {}), [n]: Math.max(c.levelStars?.[n] ?? 0, stars) },
    unlockedWeapons: [...c.unlockedWeapons],
    abilities: [...c.abilities],
    rewards: [...c.rewards],
  };
  if (unlocks?.weapon && !next.unlockedWeapons.includes(unlocks.weapon)) {
    next.unlockedWeapons.push(unlocks.weapon);
    gained.weapon = unlocks.weapon;
    if (!next.equipped) next.equipped = unlocks.weapon;
  }
  if (unlocks?.ability && !next.abilities.includes(unlocks.ability)) {
    next.abilities.push(unlocks.ability);
    gained.ability = unlocks.ability;
  }
  if (unlocks?.reward && !next.rewards.includes(unlocks.reward)) {
    next.rewards.push(unlocks.reward);
    gained.reward = unlocks.reward;
  }
  const out: SaveData = { ...d, campaign: next, totalKills: d.totalKills, seenTutorial: true };
  writeSave(out);
  return { save: out, gained, newBest: score > (c.levelBest[n] ?? 0) };
}

/** a campaign attempt's cutting (won or fallen): counted towards the totals the achievements read */
export function addCombat(d: SaveData, kills: number, combo: number): SaveData {
  const next = { ...d, totalKills: d.totalKills + Math.max(0, kills), bestCombo: Math.max(d.bestCombo, combo) };
  writeSave(next);
  return next;
}
