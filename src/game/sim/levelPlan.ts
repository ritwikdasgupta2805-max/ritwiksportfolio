/**
 * Turns a campaign level into a run plan for the generator, plus the world each
 * stage of the run shows. A level that follows another world opens with a short
 * calm stretch in that world, so the journey eases from one to the next.
 */
import { worldDef, type LevelDef } from "./campaign";
import { endlessPlan, type RunPlan, type StagePlan } from "./generator";
import { STAGES } from "./config";

export interface RunSetup {
  plan: RunPlan;
  /** palette key for each stage index */
  palettes: string[];
  /** first stage index that belongs to the level itself */
  levelStage: number;
}

const PROLOGUE_METRES = 45;

export function levelSetup(level: LevelDef, prevPalette?: string): RunSetup {
  const palette = level.mood ?? worldDef(level.world).palette;
  const lerp = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);
  const main: StagePlan = {
    index: 0, loop: 0, speed: level.speed, aggression: level.aggression,
    length: level.kind === "boss" ? 1e9 : level.length,
    allow: (s) => level.pool.includes(s.id),
    weight: (s, progress) => 1 + progress * (s.difficulty / 2),
    maxDiff: (progress) => lerp(level.difficulty[0], level.difficulty[1], Math.min(1, progress * 1.25)),
  };
  const withPrologue = !!prevPalette && prevPalette !== palette;
  const stages: StagePlan[] = [];
  if (withPrologue) {
    stages.push({
      index: 0, loop: 0, speed: level.speed, aggression: level.aggression, length: PROLOGUE_METRES,
      allow: (s) => s.id === "gentle-hill" || s.id === "stream-bridge" || s.id === "terrace-down", // calm ground only
      weight: () => 1, maxDiff: () => 1,
    });
  }
  stages.push({ ...main, index: stages.length });
  const finish = level.kind === "run" ? stages.reduce((a, s) => a + s.length, 0) : undefined;
  return {
    plan: { stage: (i) => stages[i] ?? null, finish },
    palettes: withPrologue ? [prevPalette!, palette] : [palette],
    levelStage: withPrologue ? 1 : 0,
  };
}

/** The endless journey (unchanged): five worlds looping. */
export function endlessSetup(): RunSetup {
  return { plan: endlessPlan(), palettes: STAGES.map((s) => s.key), levelStage: 0 };
}

/** The palette a level shows (for chaining into the next level). */
export const levelPalette = (level: LevelDef) => level.mood ?? worldDef(level.world).palette;
