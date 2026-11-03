/**
 * Assembles designed segments into validated chunks.
 *
 * chunk = entry runway (nothing happens) + segment + exit runway (lets any jump land
 * and any projectile resolve), so each chunk can be proven fair on its own.
 */
import { ENEMY, UNITS_PER_METRE, stageAt } from "./config";
import { Course, type Chunk, type ObstacleKind } from "./course";
import { Rng } from "./rng";
import { Builder, SAFE_SEGMENT, SEGMENTS, type Layout, type Segment } from "./segments";
import { Sim, type Extender } from "./sim";
import { solveGen, type SolveStats } from "./solver";

export const OBSTACLE_SIZE: Record<ObstacleKind, { w: number; h: number }> = {
  rock: { w: 36, h: 26 },
  stump: { w: 28, h: 30 },
  lantern: { w: 24, h: 40 },
};

const ENTRY_MIN = 140;
/** enemies must stand far enough in that their trigger range starts inside the chunk */
const ENEMY_MIN_OFFSET = Math.max(ENEMY.sword.notice, ENEMY.knife.triggerAt, ENEMY.star.triggerAt) + 30;
const EXIT_RUNWAY = 340;
const Y_LIMIT = 230;

export interface GenStats {
  chunks: number;
  rejected: number;
  fallbacks: number;
  sims: number;
  bySegment: Record<string, number>;
}

/** One stretch of a run: its pace, the designs it may use and how hard they may get. */
export interface StagePlan {
  index: number;
  loop: number;
  speed: number;
  aggression: number;
  /** metres */
  length: number;
  allow: (s: Segment) => boolean;
  weight: (s: Segment, progress: number) => number;
  maxDiff: (progress: number) => number;
}
/** What a run is made of. `stage(i)` returns null past the finish (a calm run-out follows). */
export interface RunPlan {
  stage(i: number): StagePlan | null;
  /** metres to the finish line, if the run has one */
  finish?: number;
}

/** The endless journey: the five worlds in a loop, exactly as before the campaign existed. */
export function endlessPlan(): RunPlan {
  return {
    stage(i) {
      const st = stageAt(i);
      const local = i % 5;
      const baseMax = [2, 3, 3, 4, 5][local];
      return {
        index: i, loop: st.loop, speed: st.speed, aggression: st.aggression, length: st.length,
        allow: (s) => (st.loop === 0 ? s.stages.includes(local) : s.difficulty >= 2 && s.stages.length > 0),
        weight: (s, progress) => (s.stages[0] === local ? 2 : 1) * (1 + progress * (s.difficulty / 3)),
        maxDiff: (progress) => (st.loop > 0 ? 5 : Math.min(5, baseMax - (progress < 0.35 ? 1 : 0))),
      };
    },
  };
}

export class TerrainGenerator implements Extender {
  rng: Rng;
  y = 0;
  startX = 0;
  private recent: string[] = [];
  stats: GenStats = { chunks: 0, rejected: 0, fallbacks: 0, sims: 0, bySegment: {} };
  /** skip validation (only for measuring how often designs would fail) */
  validate = true;
  plan: RunPlan;

  constructor(seed: number, public startStage = 0, plan?: RunPlan) {
    this.rng = new Rng(seed);
    this.plan = plan ?? endlessPlan();
  }

  /** stage index at a distance (metres), or -1 beyond the finish */
  stageForMetres(m: number) {
    let acc = 0;
    for (let i = this.startStage; ; i++) {
      const st = this.plan.stage(i);
      if (!st) return -1;
      acc += st.length;
      if (m < acc) return i;
    }
  }

  private job: Generator<void, void, void> | null = null;

  /** Extend synchronously (finishing any chunk being built in the background). */
  extendTo(course: Course, x: number) {
    if (course.platforms.length === 0) this.opening(course);
    while (course.endX < x) {
      const job = this.job ?? this.nextChunk(course);
      this.job = null;
      let r = job.next();
      while (!r.done) r = job.next();
    }
  }

  /** Extend towards x, spending at most `budgetMs` this frame. */
  pump(course: Course, x: number, budgetMs: number) {
    if (course.platforms.length === 0) this.opening(course);
    const t0 = performance.now();
    while (course.endX < x && performance.now() - t0 < budgetMs) {
      if (!this.job) this.job = this.nextChunk(course);
      let r = this.job.next();
      while (!r.done && performance.now() - t0 < budgetMs) r = this.job.next();
      if (r.done) this.job = null;
    }
  }

  /** A calm opening stretch so the run never begins under pressure. */
  private opening(course: Course) {
    const st = this.plan.stage(this.startStage)!;
    const id = course.nextId++;
    course.platforms.push({ id, x0: this.startX - 600, x1: this.startX + 700, y0: 0, y1: 0, kind: "ground", stage: this.startStage });
    course.chunks.push({ id: course.nextId++, x0: -Infinity, x1: this.startX + 700, stage: this.startStage, speed: st.speed, segment: "opening", plan: [] });
  }

  private lastStage = 0;

  private *nextChunk(course: Course): Generator<void, void, void> {
    const x0 = course.endX;
    const metres = (x0 - this.startX) / UNITS_PER_METRE;
    const stageIndex = this.stageForMetres(metres);

    // past the finish line: a calm run-out in the last world
    if (stageIndex < 0) {
      if (course.finishX === undefined) course.finishX = x0;
      const last = this.plan.stage(this.lastStage)!;
      const b = new Builder(this.rng, this.y, last.speed);
      b.flat(900);
      yield* this.tryCommit(course, x0, b.layout(), "run-out", this.lastStage, last, true);
      return;
    }
    const stage = this.plan.stage(stageIndex)!;
    this.lastStage = stageIndex;

    // progress through the current stage raises the allowed difficulty
    let acc = 0;
    for (let i = this.startStage; i < stageIndex; i++) acc += this.plan.stage(i)!.length;
    const progress = Math.max(0, Math.min(1, (metres - acc) / stage.length));
    const maxDiff = stage.maxDiff(progress);

    const pool = SEGMENTS.filter((s) => {
      if (!stage.allow(s)) return false;
      if (s.difficulty > maxDiff) return false;
      if (this.recent.includes(s.id)) return false;
      if (this.y < -Y_LIMIT + 60 && s.drift === -1) return false;
      if (this.y > Y_LIMIT - 60 && s.drift === 1) return false;
      return true;
    });
    const candidates: Segment[] = [];
    const weighted = pool.map((s) => ({ item: s, w: stage.weight(s, progress) }));
    for (let i = 0; i < 6 && weighted.length; i++) {
      const pick = this.rng.weighted(weighted);
      candidates.push(pick);
      weighted.splice(weighted.findIndex((w) => w.item === pick), 1);
    }

    for (const seg of candidates) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const b = new Builder(this.rng, this.y, stage.speed);
        seg.build(b);
        const lay = b.layout();
        if (Math.abs(lay.endY) > Y_LIMIT) continue;
        const chunk = yield* this.tryCommit(course, x0, lay, seg.id, stageIndex, stage);
        if (chunk) return;
        this.stats.rejected++;
      }
    }
    this.stats.fallbacks++;
    const b = new Builder(this.rng, this.y, stage.speed);
    SAFE_SEGMENT.build(b);
    yield* this.tryCommit(course, x0, b.layout(), SAFE_SEGMENT.id, stageIndex, stage, true);
  }

  private *tryCommit(course: Course, x0: number, lay: Layout, segId: string, stageIndex: number, stage: StagePlan, force = false): Generator<void, Chunk | null, void> {
    const minEnemy = lay.enemies.reduce((m, e) => Math.min(m, e.x), Infinity);
    const entry = Math.max(ENTRY_MIN, ENEMY_MIN_OFFSET - minEnemy);
    const startY = this.y;
    const base = x0 + entry;

    // build into a sandbox first
    const sand = new Course();
    let nid = course.nextId;
    const plats = [
      { id: nid++, x0, x1: base, y0: startY, y1: startY, kind: "ground" as const, stage: stageIndex },
      ...lay.plats.map((p) => ({ id: nid++, x0: base + p.x0, x1: base + p.x1, y0: p.y0, y1: p.y1, kind: p.kind, stage: stageIndex })),
    ];
    // merge the runway into the first piece when it continues at the same height
    if (plats.length > 1 && plats[1].x0 === plats[0].x1 && plats[1].y0 === startY && plats[1].y1 === startY && plats[1].kind === "ground") {
      plats[0].x1 = plats[1].x1;
      plats.splice(1, 1);
    }
    const endX = base + lay.endX;
    plats.push({ id: nid++, x0: endX, x1: endX + EXIT_RUNWAY, y0: lay.endY, y1: lay.endY, kind: "ground", stage: stageIndex });
    const obstacles = lay.obstacles
      .map((o) => {
        const ax = base + o.x;
        const plat = plats.find((p) => ax >= p.x0 && ax < p.x1);
        if (!plat) return null;
        const y = plat.y0 + (plat.y1 - plat.y0) * ((ax - plat.x0) / (plat.x1 - plat.x0));
        return { id: nid++, x: ax, y, kind: o.kind, ...OBSTACLE_SIZE[o.kind] };
      })
      .filter((o): o is NonNullable<typeof o> => !!o)
      .sort((a, b) => a.x - b.x);
    const enemies = [...lay.enemies]
      .sort((a, b) => a.x - b.x)
      .map((e) => ({ id: nid++, kind: e.kind, x: base + e.x, aggression: stage.aggression }));
    const chunk: Chunk = { id: nid++, x0, x1: endX + EXIT_RUNWAY, stage: stageIndex, speed: stage.speed, segment: segId, plan: [] };

    if (this.validate || force) {
      sand.platforms = [
        { id: -1, x0: x0 - 800, x1: x0, y0: startY, y1: startY, kind: "ground", stage: stageIndex },
        ...plats.map((p) => ({ ...p })),
        { id: -2, x0: chunk.x1, x1: chunk.x1 + 900, y0: lay.endY, y1: lay.endY, kind: "ground", stage: stageIndex },
      ];
      sand.obstacles = obstacles;
      sand.enemies = enemies;
      sand.chunks = [{ ...chunk, x0: -Infinity }];
      const sim = new Sim(sand, x0 + 4, startY);
      sim.emitEvents = false;
      const stats: SolveStats = { sims: 0 };
      const plan: number[] | null = yield* solveGen(sim, chunk.x1, stats, 0);
      this.stats.sims += stats.sims;
      if (!plan) {
        if (!force) return null;
      } else chunk.plan = plan;
    }

    // commit (ids were reserved from course.nextId so they stay unique)
    course.nextId = nid;
    course.platforms.push(...plats);
    course.obstacles.push(...obstacles);
    course.enemies.push(...enemies);
    course.chunks.push(chunk);
    this.y = lay.endY;
    this.recent.push(segId);
    if (this.recent.length > 2) this.recent.shift();
    this.stats.chunks++;
    this.stats.bySegment[segId] = (this.stats.bySegment[segId] ?? 0) + 1;
    return chunk;
  }
}

/** Convenience: a fresh course + sim for a seed. */
export function createRun(seed: number, startStage = 0, plan?: RunPlan) {
  const gen = new TerrainGenerator(seed, startStage, plan);
  const course = new Course();
  const sim = new Sim(course, 0, 0, gen);
  return { gen, course, sim };
}
