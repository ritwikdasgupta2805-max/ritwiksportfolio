/**
 * The course: a single strip of solid platforms (never overlapping in x), plus
 * obstacles and enemy placements. Platforms may slope (y0 → y1). Gaps are simply
 * x ranges with no platform. Everything here is static data; moving things live
 * in the simulation state.
 */
import type { FloatDef } from "./floats";

export type PlatKind = "ground" | "bridge" | "stone" | "ledge" | "stair" | "roof" | "tower";
export type ObstacleKind = "rock" | "stump" | "lantern";
export type EnemyKind = "sword" | "knife" | "star" | "archer" | "colossus" | "crawler";

export interface Platform {
  id: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  kind: PlatKind;
  stage: number;
}
export interface Obstacle {
  id: number;
  x: number;
  w: number;
  h: number;
  /** top of the platform it stands on */
  y: number;
  kind: ObstacleKind;
}
export interface EnemySpec {
  id: number;
  kind: EnemyKind;
  x: number;
  /** wind-up multiplier for this chunk's stage */
  aggression: number;
  /** how fast they move (swordsmen's walk, thrown knives): 1 as designed (the endless run raises it) */
  pace?: number;
  /** a giant colossus: this many times the size (the endless run's), cut down in three blows */
  giant?: number;
  /** a swordsman drawn as one of the great foes, huge (the endless run's): only his drawing differs */
  look?: "ronin" | "kunoichi" | "oni";
}
export interface Chunk {
  id: number;
  x0: number;
  x1: number;
  stage: number;
  speed: number;
  /** the segment design it came from (debug / tests) */
  segment: string;
  /** solver plan: x positions at which a jump is pressed (bot / attract mode) */
  plan: number[];
}

export const topAt = (p: Platform, x: number) => {
  if (p.y0 === p.y1) return p.y0;
  const k = Math.max(0, Math.min(1, (x - p.x0) / (p.x1 - p.x0)));
  return p.y0 + (p.y1 - p.y0) * k;
};

export class Course {
  platforms: Platform[] = [];
  obstacles: Obstacle[] = [];
  enemies: EnemySpec[] = [];
  chunks: Chunk[] = [];
  nextId = 1;
  /** quiet stretches laid for the level's thoughts and memories (i: which one) */
  rests: { x0: number; x1: number; i: number }[] = [];
  /** floating platforms (Level 7): rocks that move, read through the sim's float state */
  floats: FloatDef[] = [];
  /** decorative floating pieces (never solid): drawn only */
  floatDecor: { rock: string; x: number; /** height above (−) or below the rock path there */ y: number; /** the rock path's height there */ py?: number; scale: number; depth: number; bob: number; phase: number; tilt: number }[] = [];
  /** where the finish line is, once the generator has laid it (campaign levels) */
  finishX: number | undefined = undefined;

  get endX() {
    const p = this.platforms[this.platforms.length - 1];
    return p ? p.x1 : 0;
  }

  /** Platform whose span contains x (strict), or undefined over a gap. */
  at(x: number): Platform | undefined {
    const ps = this.platforms;
    let lo = 0, hi = ps.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const p = ps[mid];
      if (x < p.x0) hi = mid - 1;
      else if (x >= p.x1) lo = mid + 1;
      else return p;
    }
    return undefined;
  }

  /** Index of the first platform with x1 > x. */
  indexAfter(x: number) {
    const ps = this.platforms;
    let lo = 0, hi = ps.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ps[mid].x1 <= x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * The highest surface under a body spanning [x - halfW, x + halfW], so feet
   * resting half over an edge still stand. Returns the surface y or undefined.
   */
  support(x: number, halfW: number): { p: Platform; y: number } | undefined {
    let best: { p: Platform; y: number } | undefined;
    for (let i = this.indexAfter(x - halfW); i < this.platforms.length; i++) {
      const p = this.platforms[i];
      if (p.x0 > x + halfW) break;
      const sx = Math.max(p.x0, Math.min(p.x1 - 0.001, x));
      const y = topAt(p, sx);
      if (!best || y < best.y) best = { p, y };
    }
    return best;
  }

  /** Lowest (largest y) surface in [x0, x1]: anything far below it is the abyss. */
  floorBelow(x0: number, x1: number) {
    let low = -Infinity;
    for (let i = this.indexAfter(x0); i < this.platforms.length; i++) {
      const p = this.platforms[i];
      if (p.x0 > x1) break;
      low = Math.max(low, p.y0, p.y1);
    }
    return low;
  }

  chunkAt(x: number) {
    for (let i = this.chunks.length - 1; i >= 0; i--) if (this.chunks[i].x0 <= x) return this.chunks[i];
    return this.chunks[0];
  }

  /** Forget everything that ended well behind x. */
  prune(x: number) {
    const keep = x - 1500;
    let n = 0;
    while (n < this.platforms.length - 1 && this.platforms[n].x1 < keep) n++;
    if (n > 0) this.platforms.splice(0, n);
    this.obstacles = this.obstacles.filter((o) => o.x > keep);
    this.enemies = this.enemies.filter((e) => e.x > keep);
    let c = 0;
    while (c < this.chunks.length - 1 && this.chunks[c + 1].x0 < keep) c++;
    if (c > 0) this.chunks.splice(0, c);
  }
}
