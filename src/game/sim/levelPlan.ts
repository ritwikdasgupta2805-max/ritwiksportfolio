/**
 * Turns a campaign level into a run plan for the generator, plus the world each
 * stage of the run shows. A level that follows another world opens with a short
 * calm stretch in that world, so the journey eases from one to the next.
 */
import { worldDef, type LevelDef } from "./campaign";
import { endlessPlan, type RunPlan, type StagePlan } from "./generator";
import { REST_WALK, STAGES } from "./config";
import { buildSpirit } from "./spirit";
import type { Course } from "./course";

/** the ghost army's field: flat ground, wide enough for every screen, no finish */
function buildArena(course: Course) {
  course.platforms.push({ id: course.nextId++, x0: -3000, x1: 8000, y0: 0, y1: 0, kind: "ground", stage: 0 });
  course.chunks = [{ id: course.nextId++, x0: -Infinity, x1: Infinity, stage: 0, speed: 0, segment: "arena", plan: [] }];
}

export interface RunSetup {
  plan: RunPlan;
  /** palette key for each stage index */
  palettes: string[];
  /** first stage index that belongs to the level itself */
  levelStage: number;
  /** the stage where the duel begins (levels that run, then duel) */
  duelStage?: number;
}

const PROLOGUE_METRES = 45;

/** `skipRun`: a retry that resumes at the duel (the run before it was already survived) */
export function levelSetup(level: LevelDef, prevPalette?: string, o: { skipRun?: boolean } = {}): RunSetup {
  const palette = level.mood ?? worldDef(level.world).palette;
  // the Spirit Realm: one hand-built crossing, no prologue in the world before (the door opens straight onto it)
  // the ghost army: one flat field, nothing laid on it (the army is the sim's own)
  if (level.horde) {
    const st: StagePlan = { index: 0, loop: 0, speed: 0, aggression: 1, length: 1e9, allow: () => false, weight: () => 1, maxDiff: () => 0 };
    return { plan: { stage: (i) => (i === 0 ? st : null), custom: buildArena }, palettes: [palette], levelStage: 0 };
  }
  if (level.spirit) {
    const st: StagePlan = { index: 0, loop: 0, speed: level.speed, aggression: 1, length: level.length, allow: () => false, weight: () => 1, maxDiff: () => 0 };
    return { plan: { stage: (i) => (i === 0 ? st : null), custom: buildSpirit }, palettes: [palette], levelStage: 0 };
  }
  const lerp = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);
  const main: StagePlan = {
    index: 0, loop: 0, speed: level.speed, aggression: level.aggression,
    length: level.kind === "boss" ? 1e9 : level.length,
    allow: (s) => level.pool.includes(s.id),
    weight: (s, progress) => (1 + progress * (s.difficulty / 2)) * (level.favour?.[s.id] ?? 1) * (level.lead && progress < 0.2 && s.id === level.lead ? 500 : 1),
    maxDiff: (progress) => lerp(level.difficulty[0], level.difficulty[1], Math.min(1, progress * 1.25)),
    pressure: level.pressure,
    placed: level.placed,
  };
  const runThenDuel = level.kind === "boss" && !!level.runBefore;
  const duelStageDef: StagePlan = {
    index: 0, loop: 0, speed: 300, aggression: 1, length: 1e9,
    allow: (s) => s.id === "duel-road", weight: () => 1, maxDiff: () => 1,
  };
  if (runThenDuel && o.skipRun) {
    return { plan: { stage: (i) => (i === 0 ? duelStageDef : null) }, palettes: [palette], levelStage: 0, duelStage: 0 };
  }
  // a level may set off in a world of its own choosing (the temple road begins at twilight)
  // every level opens on its own world: the previous level's scenery no longer carries over into the start
  // (only a level's own chosen opening world does, e.g. Level 4's sunset)
  prevPalette = level.prologue;
  const withPrologue = !!prevPalette && prevPalette !== palette && !o.skipRun;
  const stages: StagePlan[] = [];
  if (withPrologue) {
    stages.push({
      index: 0, loop: 0, speed: level.speed, aggression: level.aggression, length: PROLOGUE_METRES,
      allow: (s) => s.id === "gentle-hill" || s.id === "stream-bridge" || s.id === "terrace-down", // calm ground only
      weight: () => 1, maxDiff: () => 1,
    });
  }
  stages.push({ ...main, index: stages.length, ...(runThenDuel ? { length: level.runBefore! } : {}) });
  if (runThenDuel) stages.push({ ...duelStageDef, index: stages.length });
  const finish = level.kind === "run" ? stages.reduce((a, s) => a + s.length, 0) : undefined;
  return {
    plan: { stage: (i) => stages[i] ?? null, finish, rests: level.story && !o.skipRun ? storyRests(level) : undefined, climb: level.climb, incline: level.incline && !o.skipRun ? { k: level.incline, stage: withPrologue ? 1 : 0 } : undefined },
    palettes: withPrologue ? [prevPalette!, palette] : [palette],
    levelStage: withPrologue ? 1 : 0,
    duelStage: runThenDuel ? stages.length - 1 : undefined,
  };
}

/** the road it takes to slow down to a walk, and to pick up again */
const REST_IN = 40 + 130; // step onto it, then ease gently down to a walk
/** pause between beats shown at the same stop */
export const BEAT_GAP = 0.4;
const REST_OUT = 90; // the bubble has gone: break back into a run before the road gets busy again
/**
 * Each story beat becomes a quiet stretch, placed where the authored time falls if he runs at the
 * level's pace and walks through the stretches before it; long enough to walk the whole bubble.
 */
export function storyRests(level: LevelDef) {
  const U = 40; // units per metre
  const out: { at: number; len: number }[] = [];
  let m = 0, tEnd = 0;
  // a stretch can only begin where a piece of road ends (about a second late on average), and walking
  // off the end of the previous one and picking up speed takes about another second: take both off
  // the running time so the bubbles keep the gaps they were written with
  const SLACK = 2.3;
  // the stretch's piece of road also has a flat run-up and run-out (140 + 340 units) beyond the walk
  const TAIL = (140 + 340) / U;
  for (const s of level.story ?? []) {
    const gap = s.at - tEnd;
    m += (Math.max(0.6, gap - (out.length ? SLACK : 1)) * level.speed) / U;
    const life = s.panels ? s.walk ?? 3 : s.beats.reduce((a, b) => a + b.life, 0) + BEAT_GAP * Math.max(0, s.beats.length - 1);
    const len = (REST_IN + REST_WALK * life + REST_OUT) / U;
    out.push({ at: m, len });
    m += len + TAIL;
    tEnd = s.at + life;
  }
  return out;
}

/** The endless journey (unchanged): five worlds looping. */
export function endlessSetup(): RunSetup {
  return { plan: endlessPlan(), palettes: STAGES.map((s) => s.key), levelStage: 0 };
}

/** The palette a level shows (for chaining into the next level). */
export const levelPalette = (level: LevelDef) => level.mood ?? worldDef(level.world).palette;
