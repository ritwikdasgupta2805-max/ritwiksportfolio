/**
 * Assembles designed segments into validated chunks.
 *
 * chunk = entry runway (nothing happens) + segment + exit runway (lets any jump land
 * and any projectile resolve), so each chunk can be proven fair on its own.
 */
import type { EnemyKind } from "./course";
import { ENEMY, UNITS_PER_METRE, stageAt } from "./config";
import { Course, type Chunk, type ObstacleKind } from "./course";
import { Rng } from "./rng";
import { PACE } from "./campaign";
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
  /** more opponents: `chance` that a piece of road gets one more foe (one of `kinds`) on its exit, and how much
   *  more strongly pieces with foes are preferred over empty ground (`bias`: a power on the usual preference) */
  pressure?: { chance: number; kinds: EnemyKind[]; bias: number };
  /** how fast the opponents move (1 as designed) */
  pace?: number;
  /** the chance a colossus is a giant one */
  giants?: number;
  /** the chance a swordsman is drawn as one of the great foes (the Ronin, the Kunoichi, the Oni sensei) */
  greats?: number;
  /** a set number of one kind of opponent, one each placed just past these distances (metres from the start) */
  placed?: { at: number[]; kind: EnemyKind };
}
/** What a run is made of. `stage(i)` returns null past the finish (a calm run-out follows). */
export interface RunPlan {
  stage(i: number): StagePlan | null;
  /** metres to the finish line, if the run has one */
  finish?: number;
  /** quiet stretches (metres from the start, and their length): flat road, nothing in the way */
  rests?: { at: number; len: number }[];
  /** how far the course may climb above where it started (world units; a mountain climbs for good) */
  climb?: number;
  /** the ground of one stage tilts uphill: rise per unit run (0.3 ≈ 17°), laid over every piece of that stage's road
   *  (towers, roofs, stairs and stones stay level, lifted with it) */
  incline?: { k: number; stage: number };
  /** a hand-built level (Level 7): lays the whole course once instead of generating it */
  custom?: (course: Course) => void;
}

/** The endless journey: the five worlds in a loop, exactly as before the campaign existed. */
export function endlessPlan(): RunPlan {
  return {
    stage(i) {
      const st = stageAt(i);
      const local = i % 5;
      const baseMax = [2, 3, 3, 4, 5][local];
      return {
        // the Nightmare: he runs at one steady pace (the Snow Mountains', Level 5's); every 150 m the opponents grow
        // quicker to strike and faster on their feet, and there are more of them
        index: i, loop: st.loop, speed: PACE(5), aggression: Math.max(0.65, 0.95 - i * 0.03), length: 150,
        pace: Math.min(1.7, 1 + i * 0.07),
        pressure: { chance: Math.min(2.5, 0.8 + i * 0.16), kinds: i < 1 ? ["sword"] : ["sword", "knife"], bias: Math.min(3, 1.3 + i * 0.15) },
        // every opponent from across the levels (the swordsmen, the kunoichi, the archers on their towers and ridges,
        // the stone colossus; the burning village's torch-bearers and fire-throwers are how some of them are drawn),
        // and every kind of ground; never the shuriken monk or the rock crawlers
        // (and not the two designs too tight at this pace: the rooftops, the ridge archer)
        allow: (s) => s.id !== "duel-road" && s.id !== "rooftops" && s.id !== "ridge-archer" && !foeKinds(s).some((k) => k === "star" || k === "crawler") && (st.loop > 0 || s.difficulty <= baseMax + 1),
        // (the colossus's grounds come up often)
        weight: (s, progress) => (s.stages.includes(local) ? 1.5 : 1) * (foeKinds(s).includes("colossus") ? 7 : 1) * (1 + progress * (s.difficulty / 3)),
        giants: Math.min(0.7, 0.4 + i * 0.03),
        greats: Math.min(0.45, 0.22 + i * 0.02),
        maxDiff: (progress) => (st.loop > 0 ? 5 : Math.min(5, baseMax - (progress < 0.35 ? 1 : 0))),
      };
    },
  };
}

const FOES = new Map<string, number>();
/** How many opponents a segment design usually brings (probed once, deterministically). */
function foeCount(s: Segment) {
  let n = FOES.get(s.id);
  if (n === undefined) {
    const b = new Builder(new Rng(12345), 0, 400);
    s.build(b);
    n = b.layout().enemies.length;
    FOES.set(s.id, n);
  }
  return n;
}
const KINDS = new Map<string, EnemyKind[]>();
/** the kinds of opponent a segment design brings (probed once) */
function foeKinds(s: Segment) {
  let k = KINDS.get(s.id);
  if (!k) {
    const b = new Builder(new Rng(12345), 0, 400);
    s.build(b);
    k = [...new Set(b.layout().enemies.map((e) => e.kind))];
    KINDS.set(s.id, k);
  }
  return k;
}
const foeWeight = (s: Segment) => { const n = foeCount(s); return n === 0 ? 0.6 : 1 + 0.45 * Math.min(2, n); };

export class TerrainGenerator implements Extender {
  rng: Rng;
  y = 0;
  /** how far the incline has lifted the road so far (world units, negative is up); `y` stays the untilted height */
  lift = 0;
  startX = 0;
  /** how many of the stage's placed opponents are on the road already */
  placedN = 0;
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
    if (this.plan.custom) return this.extendCustom(course, x);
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
    if (this.plan.custom) return this.extendCustom(course, x);
    if (course.platforms.length === 0) this.opening(course);
    const t0 = performance.now();
    while (course.endX < x && performance.now() - t0 < budgetMs) {
      if (!this.job) this.job = this.nextChunk(course);
      let r = this.job.next();
      while (!r.done && performance.now() - t0 < budgetMs) r = this.job.next();
      if (r.done) this.job = null;
    }
  }

  private customBuilt = false;
  /** a hand-built course: laid once; past its end the last ground simply goes on */
  private extendCustom(course: Course, x: number) {
    if (!this.customBuilt) {
      this.customBuilt = true;
      this.plan.custom!(course);
    }
    const last = course.platforms[course.platforms.length - 1];
    if (last && last.x1 < x) {
      last.x1 = x + 2000;
      const c = course.chunks[course.chunks.length - 1];
      if (c) c.x1 = last.x1;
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
  private restI = 0;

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

    // a quiet stretch for a thought or a memory: flat ground, no gaps, obstacles or opponents
    const rest = this.plan.rests?.[this.restI];
    // (begun a little early when it is nearly due, rather than after one more whole piece of road)
    if (rest && metres >= rest.at - 12) {
      const b = new Builder(this.rng, this.y, stage.speed);
      b.flat(rest.len * UNITS_PER_METRE);
      const chunk = yield* this.tryCommit(course, x0, b.layout(), "rest", stageIndex, stage, true);
      // the walk covers the planned length (the piece's own run-up and run-out are flat road too, but he runs them)
      if (chunk) course.rests.push({ x0: chunk.x0, x1: chunk.x0 + rest.len * UNITS_PER_METRE, i: this.restI });
      this.restI++;
      return;
    }

    // progress through the current stage raises the allowed difficulty
    let acc = 0;
    for (let i = this.startStage; i < stageIndex; i++) acc += this.plan.stage(i)!.length;
    const progress = Math.max(0, Math.min(1, (metres - acc) / stage.length));
    const maxDiff = stage.maxDiff(progress);

    const pool = SEGMENTS.filter((s) => {
      if (!stage.allow(s)) return false;
      if (s.difficulty > maxDiff) return false;
      if (this.recent.includes(s.id)) return false;
      if (this.y < -(this.plan.climb ?? Y_LIMIT) + 60 && s.drift === -1) return false;
      if (this.y > Y_LIMIT - 60 && s.drift === 1) return false;
      return true;
    });
    const candidates: Segment[] = [];
    // opponents a little more often: segments with foes are favoured over empty ground
    const weighted = pool.map((s) => ({ item: s, w: stage.weight(s, progress) * Math.pow(foeWeight(s), stage.pressure?.bias ?? 1) }));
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
        if (lay.endY > Y_LIMIT || lay.endY < -(this.plan.climb ?? Y_LIMIT)) continue;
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
    // one more opponent waiting on the flat ground where this piece of road ends (proven with the rest below)
    const pr = stage.pressure;
    // a placed opponent is due once the road has passed its distance (it stands where this piece ends)
    const pl = stage.placed;
    const placing = !!pl && !force && segId !== "run-out" && segId !== "rest" && this.placedN < pl.at.length && (x0 - this.startX) / UNITS_PER_METRE >= pl.at[this.placedN];
    if (placing) lay = { ...lay, enemies: [...lay.enemies, { kind: pl!.kind, x: lay.endX + 170 + this.rng.next() * 60 }] };
    // (no extras after an archer's or the colossus's ground: their shots still fall there)
    else if (pr && !force && segId !== "run-out" && !lay.enemies.some((e) => e.kind === "archer" || e.kind === "colossus")) {
      // (a chance over 1: that many more, and the rest a chance of one more; spaced along the run-out)
      const n = Math.min(2, Math.floor(pr.chance) + (this.rng.next() < pr.chance % 1 ? 1 : 0));
      const more = [];
      for (let j = 0; j < n; j++) {
        const kind = pr.kinds[Math.min(pr.kinds.length - 1, Math.floor(this.rng.next() * pr.kinds.length))];
        more.push({ kind, x: lay.endX + 120 + j * 110 + this.rng.next() * 25 });
      }
      if (more.length) lay = { ...lay, enemies: [...lay.enemies, ...more] };
    }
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
    // the incline: the ground rises only while he runs on it (across a gap, or up onto a level tower, the heights
    // stay exactly as designed); level pieces (towers, roofs, stairs, stones) are lifted whole, as at their near edge
    const inc = this.plan.incline && this.plan.incline.stage === stageIndex ? this.plan.incline.k : 0;
    const lift0 = this.lift;
    const LEVEL = new Set(["tower", "roof", "stair", "stone"]);
    const runs = plats.filter((p) => !LEVEL.has(p.kind)).map((p) => [p.x0, p.x1] as const);
    const sh = (x: number) => {
      let run = 0;
      for (const [a, b] of runs) run += Math.max(0, Math.min(x, b) - a);
      return lift0 - inc * run;
    };
    for (const p of plats) {
      if (LEVEL.has(p.kind)) {
        const d = sh(p.x0);
        p.y0 += d;
        p.y1 += d;
      } else {
        const d0 = sh(p.x0), d1 = sh(p.x1);
        p.y0 += d0;
        p.y1 += d1;
      }
    }
    const liftEnd = sh(endX + EXIT_RUNWAY);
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
      .map((e) => {
        // (the archers and the colossus keep their own pace: their arrows and boulders are tuned to it)
        const own = e.kind === "archer" || e.kind === "colossus";
        // (a colossus may be a giant: half again and more as tall)
        const giant = e.kind === "colossus" && stage.giants && this.rng.next() < stage.giants ? 1.75 : 0;
        // (a swordsman may be drawn as one of the great foes, huge; he fights as any swordsman)
        const look = e.kind === "sword" && stage.greats && this.rng.next() < stage.greats ? (["ronin", "kunoichi", "oni"] as const)[Math.floor(this.rng.next() * 3)] : null;
        return { id: nid++, kind: e.kind, x: base + e.x, aggression: giant ? 1.1 : e.kind === "colossus" ? 1 : own ? Math.max(0.92, stage.aggression) : stage.aggression, ...(stage.pace && !own ? { pace: stage.pace } : {}), ...(giant ? { giant } : {}), ...(look ? { look } : {}) };
      });
    const chunk: Chunk = { id: nid++, x0, x1: endX + EXIT_RUNWAY, stage: stageIndex, speed: stage.speed, segment: segId, plan: [] };

    if (this.validate || force) {
      sand.platforms = [
        { id: -1, x0: x0 - 800, x1: x0, y0: startY + lift0, y1: startY + lift0, kind: "ground", stage: stageIndex },
        ...plats.map((p) => ({ ...p })),
        { id: -2, x0: chunk.x1, x1: chunk.x1 + 900, y0: lay.endY + liftEnd, y1: lay.endY + liftEnd, kind: "ground", stage: stageIndex },
      ];
      sand.obstacles = obstacles;
      sand.enemies = enemies;
      sand.chunks = [{ ...chunk, x0: -Infinity }];
      const sim = new Sim(sand, x0 + 4, startY + lift0);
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
    this.lift = liftEnd;
    if (placing) this.placedN++;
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
