import type { SaveData } from "@/lib/save";
import { LEVELS, WEAPONS } from "./sim/campaign";

/**
 * Achievements: each one a medal (its tier), a kanji seal, a name and one plain line, and how far along the player
 * is. All of them are read from the save, so they unlock the moment the save shows them earned (and old saves get
 * what they have already earned the first time they open the screen).
 */
export type Tier = "bronze" | "silver" | "gold" | "legend";
export type AchCategory = "story" | "mastery" | "combat" | "arsenal" | "endless";
export interface Achievement {
  id: string;
  cat: AchCategory;
  tier: Tier;
  kanji: string;
  title: string;
  body: string;
  /** how far along: value of goal (unlocked when value ≥ goal) */
  progress: (s: SaveData) => { value: number; goal: number };
  /** shown as a count ("347 / 500") rather than just locked */
  counted?: boolean;
}

export const CATEGORIES: { id: AchCategory; name: string; kanji: string }[] = [
  { id: "story", name: "Story", kanji: "物語" },
  { id: "mastery", name: "Mastery", kanji: "極" },
  { id: "combat", name: "Combat", kanji: "戦" },
  { id: "arsenal", name: "Arsenal", kanji: "武" },
  { id: "endless", name: "Endless", kanji: "無限" },
];

const cleared = (n: number) => (s: SaveData) => ({ value: Math.min(s.campaign.cleared, n) >= n ? 1 : 0, goal: 1 });
const stars = (s: SaveData) => Object.values(s.campaign.levelStars ?? {}).reduce((a, b) => a + b, 0);
const ready = () => LEVELS.filter((l) => l.ready);
const duels = () => ready().filter((l) => l.kind === "boss");
const runs = () => ready().filter((l) => l.kind === "run" && !l.horde && !l.noFoes);

export const ACHIEVEMENTS: Achievement[] = [
  // ─── the story
  { id: "first-blood", cat: "story", tier: "bronze", kanji: "初", title: "First Blood", body: "Cut down your first foe.", progress: (s) => ({ value: s.totalKills > 0 || s.campaign.cleared > 0 ? 1 : 0, goal: 1 }) },
  { id: "out-of-fire", cat: "story", tier: "bronze", kanji: "炎", title: "Out of the Fire", body: "Escape the Burning Village.", progress: cleared(1) },
  { id: "crimson-falls", cat: "story", tier: "silver", kanji: "紅", title: "Crimson Falls", body: "Defeat the Crimson Ronin.", progress: cleared(3) },
  { id: "silence-broken", cat: "story", tier: "silver", kanji: "忍", title: "Silence Broken", body: "Defeat the Silent Kunoichi.", progress: cleared(5) },
  { id: "beyond-veil", cat: "story", tier: "silver", kanji: "霊", title: "Beyond the Veil", body: "Cross the Spirit Realm.", progress: cleared(7) },
  { id: "hold-line", cat: "story", tier: "silver", kanji: "守", title: "Hold the Line", body: "Stand against the Ghost Army to the end.", progress: cleared(8) },
  { id: "thousand-freed", cat: "story", tier: "gold", kanji: "墓", title: "A Thousand Freed", body: "Defeat the Gravekeeper and free the souls.", progress: cleared(9) },
  { id: "the-harvest", cat: "story", tier: "legend", kanji: "終", title: "The Harvest", body: "Finish the story.", progress: cleared(10) },
  // ─── mastery
  { id: "clean-cut", cat: "mastery", tier: "bronze", kanji: "星", title: "Clean Cut", body: "Earn three stars on any level.", progress: (s) => ({ value: Object.values(s.campaign.levelStars ?? {}).some((v) => v >= 3) ? 1 : 0, goal: 1 }) },
  {
    id: "untouched", cat: "mastery", tier: "bronze", kanji: "無", title: "Untouched", body: "Clear a level without losing a life.",
    progress: (s) => ({ value: runs().some((l) => (s.campaign.levelStars?.[l.n] ?? 0) >= 2) || ready().some((l) => l.kind === "run" && (s.campaign.levelStars?.[l.n] ?? 0) >= 3) ? 1 : 0, goal: 1 }),
  },
  { id: "rising-star", cat: "mastery", tier: "silver", kanji: "輝", title: "Rising Star", body: "Earn 15 stars across the campaign.", counted: true, progress: (s) => ({ value: Math.min(15, stars(s)), goal: 15 }) },
  { id: "not-a-scratch", cat: "mastery", tier: "gold", kanji: "鏡", title: "Not a Scratch", body: "Win a duel without taking a hit.", progress: (s) => ({ value: duels().some((l) => (s.campaign.levelStars?.[l.n] ?? 0) >= 3) ? 1 : 0, goal: 1 }) },
  { id: "untouchable", cat: "mastery", tier: "legend", kanji: "神", title: "Untouchable", body: "Win every duel without taking a hit.", counted: true, progress: (s) => ({ value: duels().filter((l) => (s.campaign.levelStars?.[l.n] ?? 0) >= 3).length, goal: duels().length }) },
  { id: "shadow-perfect", cat: "mastery", tier: "legend", kanji: "極", title: "Shadow Perfect", body: "Three stars on every level.", counted: true, progress: (s) => ({ value: Math.min(ready().length * 3, stars(s)), goal: ready().length * 3 }) },
  // ─── combat
  { id: "hundred-cuts", cat: "combat", tier: "bronze", kanji: "百", title: "Hundred Cuts", body: "Cut down 100 foes.", counted: true, progress: (s) => ({ value: Math.min(100, s.totalKills), goal: 100 }) },
  { id: "five-hundred", cat: "combat", tier: "silver", kanji: "斬", title: "Five Hundred Blades", body: "Cut down 500 foes.", counted: true, progress: (s) => ({ value: Math.min(500, s.totalKills), goal: 500 }) },
  { id: "thousand-blades", cat: "combat", tier: "gold", kanji: "千", title: "A Thousand Blades", body: "Cut down 2,000 foes.", counted: true, progress: (s) => ({ value: Math.min(2000, s.totalKills), goal: 2000 }) },
  { id: "flow", cat: "combat", tier: "bronze", kanji: "流", title: "Flow", body: "Reach a combo of 10.", counted: true, progress: (s) => ({ value: Math.min(10, s.bestCombo), goal: 10 }) },
  { id: "storm", cat: "combat", tier: "silver", kanji: "嵐", title: "Storm of Steel", body: "Reach a combo of 25.", counted: true, progress: (s) => ({ value: Math.min(25, s.bestCombo), goal: 25 }) },
  { id: "unbroken", cat: "combat", tier: "gold", kanji: "連", title: "Unbroken", body: "Reach a combo of 50.", counted: true, progress: (s) => ({ value: Math.min(50, s.bestCombo), goal: 50 }) },
  // ─── arsenal
  { id: "armed", cat: "arsenal", tier: "bronze", kanji: "刃", title: "Armed", body: "Carry three different weapons.", counted: true, progress: (s) => ({ value: Math.min(3, s.campaign.unlockedWeapons.length), goal: 3 }) },
  { id: "arsenal", cat: "arsenal", tier: "gold", kanji: "蔵", title: "The Full Arsenal", body: "Unlock every weapon.", counted: true, progress: (s) => ({ value: s.campaign.unlockedWeapons.length, goal: WEAPONS.length }) },
  // ─── endless
  { id: "restless", cat: "endless", tier: "bronze", kanji: "歩", title: "Restless", body: "Set out on 10 endless journeys.", counted: true, progress: (s) => ({ value: Math.min(10, s.runs), goal: 10 }) },
  { id: "long-road", cat: "endless", tier: "bronze", kanji: "道", title: "The Long Road", body: "Run 1,000 m in one endless journey.", counted: true, progress: (s) => ({ value: Math.min(1000, s.bestDistance), goal: 1000 }) },
  { id: "far-country", cat: "endless", tier: "silver", kanji: "遠", title: "Far Country", body: "Run 3,000 m in one endless journey.", counted: true, progress: (s) => ({ value: Math.min(3000, s.bestDistance), goal: 3000 }) },
  { id: "edge-of-map", cat: "endless", tier: "gold", kanji: "涯", title: "Edge of the Map", body: "Run 6,000 m in one endless journey.", counted: true, progress: (s) => ({ value: Math.min(6000, s.bestDistance), goal: 6000 }) },
];

export const isDone = (a: Achievement, s: SaveData) => {
  const p = a.progress(s);
  return p.goal > 0 && p.value >= p.goal;
};

/** what the save now shows earned that it had not recorded: stamped with today, returned for the toasts */
export function checkAchievements(s: SaveData): { save: SaveData; fresh: Achievement[] } {
  const got = s.achievements ?? {};
  const fresh = ACHIEVEMENTS.filter((a) => !got[a.id] && isDone(a, s));
  if (!fresh.length) return { save: s, fresh };
  const now = Date.now();
  const next = { ...got };
  for (const a of fresh) next[a.id] = now;
  return { save: { ...s, achievements: next }, fresh };
}
