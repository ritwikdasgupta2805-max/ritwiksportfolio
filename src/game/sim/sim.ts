/**
 * The KAGE simulation: a deterministic fixed-step world. Rendering, the fairness
 * solver, the autopilot and the tests all drive this same code, so what the
 * player sees is exactly what collides.
 */
import { BODY, ENEMY, ENEMY_BODY, PHYS, PROJ, SCORE, SLASH, SPRINT, STEP, THROW, UNITS_PER_METRE } from "./config";
import { Course, topAt, type EnemyKind } from "./course";

export type DeathCause = "cut" | "knife" | "star" | "rock" | "fall" | "wall" | "contact";

export interface PlayerState {
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  groundId: number;
  takeoffId: number;
  coyote: number;
  jumpBuf: number;
  /** seconds since the current slash began, -1 when not slashing */
  slashT: number;
  slashHit: boolean;
  slashCd: number;
  /** alternates so consecutive slashes swing differently */
  slashN: number;
  /** throwing knives carried, throw cooldown, seconds since the last throw */
  knives: number;
  throwCd: number;
  throwT: number;
  airT: number;
  groundT: number;
  landImpact: number;
  alive: boolean;
  cause: DeathCause | "";
  deadT: number;
  deadVx: number;
  /** height of the last ground stood on (to tell a chasm fall from a wall hit) */
  lastGroundY: number;
}

export type EnemyPhase = "idle" | "advance" | "windup" | "recover" | "done" | "strike" | "dead";
export interface EnemyState {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  minX: number;
  phase: EnemyPhase;
  t: number;
  thrown: number;
  aggression: number;
  deadT: number;
  /** shuriken: the telegraphed throw */
  aim: { x0: number; y0: number; vx: number; vy: number } | null;
}

export interface ProjState {
  id: number;
  /** pknife = the samurai's own knife */
  kind: "knife" | "star" | "pknife";
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
  passed: boolean;
  rot: number;
  t: number;
}

export interface SimState {
  t: number;
  hitstop: number;
  speed: number;
  player: PlayerState;
  enemies: EnemyState[];
  projs: ProjState[];
  spawnedTo: number;
  projId: number;
  points: number;
  kills: number;
  combo: number;
  bestCombo: number;
  startX: number;
  stage: number;
  stagesCleared: number;
  over: boolean;
  /** 0 … 1: how far into a sprint the samurai is */
  boost: number;
  /** extra distance points earned while sprinting */
  sprintBonus: number;
  /** metres already travelled before this course began (continuing from a milestone) */
  baseDistance: number;
}

export type SimEvent =
  | { type: "jump"; x: number; y: number }
  | { type: "land"; x: number; y: number; impact: number; leap: boolean }
  | { type: "step"; x: number; y: number }
  | { type: "slash"; n: number }
  | { type: "whiff" }
  | { type: "kill"; x: number; y: number; kind: EnemyKind; points: number; combo: number }
  | { type: "windup"; kind: EnemyKind; x: number; y: number }
  | { type: "throw"; kind: "knife" | "star"; x: number; y: number }
  | { type: "pthrow"; x: number; y: number }
  | { type: "knives"; count: number }
  | { type: "stuck"; x: number; y: number }
  | { type: "dodge"; kind: "knife" | "star"; points: number }
  | { type: "death"; cause: DeathCause; x: number; y: number }
  | { type: "stage"; stage: number };

export interface SimInput {
  jump: boolean;
  slash: boolean;
  /** held, not tapped */
  sprint?: boolean;
  /** throw a knife (unlocked from the second world) */
  throw?: boolean;
}
export const NO_INPUT: SimInput = { jump: false, slash: false };

export interface Extender {
  /** append course ahead until it reaches at least `x` */
  extendTo(course: Course, x: number): void;
}

export function newPlayer(x: number, y: number): PlayerState {
  return {
    x, y, vy: 0, grounded: true, groundId: -1, takeoffId: -1, coyote: 0, jumpBuf: 0,
    slashT: -1, slashHit: false, slashCd: 0, slashN: 0, knives: 0, throwCd: 0, throwT: -1, airT: 0, groundT: 1, landImpact: 0,
    alive: true, cause: "", deadT: 0, deadVx: 0, lastGroundY: y,
  };
}

export function cloneState(s: SimState): SimState {
  return {
    ...s,
    player: { ...s.player },
    enemies: s.enemies.map((e) => ({ ...e, aim: e.aim ? { ...e.aim } : null })),
    projs: s.projs.map((p) => ({ ...p })),
  };
}

export class Sim {
  course: Course;
  st: SimState;
  events: SimEvent[] = [];
  /** set false in solver sandboxes to skip event bookkeeping */
  emitEvents = true;
  private extender: Extender | null;
  private stepPhase = 0;

  constructor(course: Course, startX: number, startY: number, extender: Extender | null = null, state?: SimState) {
    this.course = course;
    this.extender = extender;
    if (extender) extender.extendTo(course, startX + 2600);
    const chunk = course.chunkAt(startX);
    this.st = state ?? {
      t: 0, hitstop: 0, speed: chunk?.speed ?? 300,
      player: newPlayer(startX, startY),
      enemies: [], projs: [], spawnedTo: 0, projId: 1,
      points: 0, kills: 0, combo: 0, bestCombo: 0,
      startX, stage: chunk?.stage ?? 0, stagesCleared: 0, over: false, boost: 0, sprintBonus: 0, baseDistance: 0,
    };
    const s = course.support(startX, BODY.halfW);
    if (s && !state) {
      this.st.player.y = s.y;
      this.st.player.groundId = s.p.id;
    }
  }

  clone(): Sim {
    const c = new Sim(this.course, 0, 0, null, cloneState(this.st));
    c.emitEvents = false;
    return c;
  }

  get distance() {
    return this.st.baseDistance + Math.max(0, (this.st.player.x - this.st.startX) / UNITS_PER_METRE);
  }
  get score() {
    return Math.floor(this.distance + this.st.sprintBonus) + this.st.points;
  }
  get multiplier() {
    return SCORE.multiplier(this.st.combo);
  }

  private emit(e: SimEvent) {
    if (this.emitEvents) this.events.push(e);
  }

  step(inp: SimInput) {
    const st = this.st;
    const p = st.player;
    if (st.over) {
      this.stepDead();
      return;
    }
    if (inp.jump) p.jumpBuf = PHYS.jumpBuffer;
    if (inp.slash && p.slashCd <= 0) {
      p.slashT = 0;
      p.slashHit = false;
      p.slashCd = SLASH.cooldown;
      p.slashN++;
      this.emit({ type: "slash", n: p.slashN });
    }
    if (inp.throw && p.throwCd <= 0 && p.knives > 0 && st.stage >= THROW.unlockStage) {
      p.knives--;
      p.throwCd = THROW.cooldown;
      p.throwT = 0;
      st.projs.push({ id: st.projId++, kind: "pknife", x: p.x + 14, y: p.y + THROW.handY, vx: THROW.speed, vy: 0, stuck: false, passed: true, rot: 0, t: 0 });
      this.emit({ type: "pthrow", x: p.x, y: p.y + THROW.handY });
      this.emit({ type: "knives", count: p.knives });
    }
    if (st.hitstop > 0) {
      st.hitstop -= STEP;
      return;
    }
    const dt = STEP;
    st.t += dt;

    if (this.extender && p.x + 2400 > this.course.endX) {
      this.extender.extendTo(this.course, p.x + 3200);
      this.course.prune(p.x);
    }
    const want = inp.sprint ? 1 : 0;
    st.boost += (want - st.boost) * Math.min(1, dt * (want ? SPRINT.rampUp : SPRINT.rampDown));
    if (st.boost < 0.002) st.boost = 0;
    const chunk = this.course.chunkAt(p.x);
    if (chunk) {
      st.speed = chunk.speed * (1 + SPRINT.bonus * st.boost);
      st.sprintBonus += ((st.speed * dt) / UNITS_PER_METRE) * st.boost;
      if (chunk.stage > st.stage) {
        st.stage = chunk.stage;
        st.stagesCleared++;
        this.emit({ type: "stage", stage: chunk.stage });
        if (st.stage >= THROW.unlockStage && p.knives < THROW.max) {
          p.knives = THROW.max;
          this.emit({ type: "knives", count: p.knives });
        }
      }
    }

    this.stepPlayer(dt);
    if (!p.alive) return;
    this.stepSlash(dt);
    this.spawnEnemies();
    this.stepEnemies(dt);
    if (!p.alive) return;
    this.stepProjectiles(dt);
    if (!p.alive) return;
    this.checkObstacles();
  }

  // ───────────────────────────── player
  private stepPlayer(dt: number) {
    const p = this.st.player;
    const course = this.course;
    p.jumpBuf -= dt;
    p.coyote -= dt;
    p.slashCd -= dt;
    p.throwCd -= dt;
    if (p.throwT >= 0) {
      p.throwT += dt;
      if (p.throwT > 0.3) p.throwT = -1;
    }

    if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
      p.vy = -PHYS.jumpV;
      p.grounded = false;
      p.coyote = 0;
      p.jumpBuf = 0;
      p.airT = 0;
      if (p.groundId >= 0) p.takeoffId = p.groundId;
      this.emit({ type: "jump", x: p.x, y: p.y });
    }

    const prevY = p.y;
    if (!p.grounded) {
      p.vy = Math.min(PHYS.maxFall, p.vy + PHYS.gravity * dt);
      p.y += p.vy * dt;
      p.airT += dt;
    } else p.groundT += dt;
    p.x += this.st.speed * dt;

    const s = course.support(p.x, BODY.halfW * 0.6);
    if (p.grounded) {
      if (s && s.y >= p.y - PHYS.stepUp && s.y <= p.y + PHYS.snapDown) {
        p.y = s.y;
        p.groundId = s.p.id;
        p.lastGroundY = s.y;
        // footsteps for audio, twice per stride
        this.stepPhase += dt * this.st.speed;
        if (this.stepPhase > 92) {
          this.stepPhase = 0;
          this.emit({ type: "step", x: p.x, y: p.y });
        }
      } else {
        p.grounded = false;
        p.coyote = PHYS.coyote;
        p.vy = 0;
        p.airT = 0;
        p.takeoffId = p.groundId;
      }
    } else if (p.vy >= 0 && s && prevY <= s.y + PHYS.ledgeCatch && p.y >= s.y) {
      const leap = s.p.id !== p.takeoffId && this.gapBetween(p.takeoffId, s.p.id);
      p.landImpact = p.vy;
      p.y = s.y;
      p.vy = 0;
      p.grounded = true;
      p.groundT = 0;
      p.groundId = s.p.id;
      if (leap) this.st.points += SCORE.leap;
      this.emit({ type: "land", x: p.x, y: p.y, impact: p.landImpact, leap });
    }

    // running into a cliff face
    const fx = p.x + BODY.halfW;
    const q = course.at(fx);
    if (q) {
      const top = topAt(q, fx);
      const tol = p.grounded ? PHYS.stepUp : PHYS.ledgeCatch;
      if (top < p.y - tol) {
        // deep in a chasm, hitting the far cliff is just part of the fall
        if (!p.grounded && p.vy > 0 && p.y > p.lastGroundY + 30) {
          p.x -= 2;
          return this.die("fall");
        }
        return this.die("wall");
      }
    }

    // into the abyss
    if (!p.grounded && p.vy > 0) {
      const floor = course.floorBelow(p.x - 400, p.x + 400);
      if (p.y > floor + 240) this.die("fall");
    }
  }

  private gapBetween(fromId: number, toId: number) {
    const a = this.course.platforms.find((p) => p.id === fromId);
    const b = this.course.platforms.find((p) => p.id === toId);
    return !!a && !!b && b.x0 - a.x1 > 20;
  }

  // ───────────────────────────── slash
  private stepSlash(dt: number) {
    const st = this.st;
    const p = st.player;
    if (p.slashT < 0) return;
    p.slashT += dt;
    if (p.slashT >= SLASH.activeFrom && p.slashT <= SLASH.activeTo) {
      const hx0 = p.x + SLASH.x0, hx1 = p.x + SLASH.x1;
      const hy0 = p.y + SLASH.yTop, hy1 = p.y + (p.grounded ? SLASH.yBottom : SLASH.yBottomAir);
      for (const e of st.enemies) {
        if (e.phase === "dead") continue;
        if (e.x + ENEMY_BODY.halfW < hx0 || e.x - ENEMY_BODY.halfW > hx1) continue;
        if (e.y < hy0 || e.y - ENEMY_BODY.height > hy1) continue;
        this.kill(e);
      }
    }
    if (p.slashT > SLASH.activeTo && !p.slashHit) {
      p.slashHit = true; // marks the whiff as handled
      if (st.combo > 0) st.combo = 0;
      this.emit({ type: "whiff" });
    }
    if (p.slashT >= SLASH.duration) p.slashT = -1;
  }

  private kill(e: EnemyState, byKnife = false) {
    const st = this.st;
    if (!byKnife && st.stage >= THROW.unlockStage && st.player.knives < THROW.max) {
      st.player.knives++;
      this.emit({ type: "knives", count: st.player.knives });
    }
    e.phase = "dead";
    e.deadT = 0;
    e.aim = null;
    if (!byKnife) st.player.slashHit = true;
    st.kills++;
    st.combo++;
    st.bestCombo = Math.max(st.bestCombo, st.combo);
    const points = Math.round(SCORE.kill * SCORE.multiplier(st.combo - 1));
    st.points += points;
    st.hitstop = SLASH.hitstop;
    this.emit({ type: "kill", x: e.x, y: e.y, kind: e.kind, points, combo: st.combo });
  }

  // ───────────────────────────── enemies
  private spawnEnemies() {
    const st = this.st;
    const reach = st.player.x + 1100;
    for (const spec of this.course.enemies) {
      if (spec.id <= st.spawnedTo) continue;
      if (spec.x > reach) break;
      st.spawnedTo = spec.id;
      const plat = this.course.at(spec.x);
      if (!plat) continue;
      st.enemies.push({
        id: spec.id, kind: spec.kind, x: spec.x, y: topAt(plat, spec.x), minX: plat.x0 + 24,
        phase: "idle", t: 0, thrown: 0, aggression: spec.aggression, deadT: 0, aim: null,
      });
    }
    if (st.enemies.length > 12) st.enemies = st.enemies.filter((e) => e.x > st.player.x - 900);
  }

  private stepEnemies(dt: number) {
    const st = this.st;
    const p = st.player;
    for (const e of st.enemies) {
      e.t += dt;
      if (e.phase === "dead") {
        e.deadT += dt;
        continue;
      }
      const dx = e.x - p.x;
      if (e.kind === "sword") {
        const S = ENEMY.sword;
        if (e.phase === "idle" && dx < S.notice) this.setPhase(e, "advance");
        if (e.phase === "advance") {
          const nx = Math.max(e.minX, e.x - S.walk * dt);
          const plat = this.course.at(nx);
          if (plat) {
            e.x = nx;
            e.y = topAt(plat, nx);
          }
          if (e.x - p.x < S.windupAt) {
            this.setPhase(e, "windup");
            this.emit({ type: "windup", kind: "sword", x: e.x, y: e.y });
          }
        }
        const ddx = e.x - p.x;
        if (ddx <= S.reach && ddx >= -40 && p.y > e.y - S.guardHeight && p.y - BODY.height < e.y) {
          this.setPhase(e, "strike");
          return this.die("cut");
        }
      } else if (e.kind === "knife") {
        const K = ENEMY.knife;
        if (e.phase === "idle" && dx < K.triggerAt) {
          this.setPhase(e, "windup");
          this.emit({ type: "windup", kind: "knife", x: e.x, y: e.y });
        } else if (e.phase === "windup" && e.t >= K.windup * e.aggression) {
          this.spawnProj("knife", e.x - 20, e.y + K.handY, -K.speed, 0);
          e.thrown++;
          this.setPhase(e, "recover");
        } else if (e.phase === "recover" && e.t >= K.recover) {
          this.setPhase(e, dx > 330 ? "windup" : "done");
        }
        if (this.touches(e)) return this.die("contact");
      } else {
        const R = ENEMY.star;
        if (e.phase === "idle" && dx < R.triggerAt) {
          const aim = this.aimStar(e);
          if (aim) {
            e.aim = aim;
            this.setPhase(e, "windup");
            this.emit({ type: "windup", kind: "star", x: e.x, y: e.y });
          } else this.setPhase(e, "done");
        } else if (e.phase === "windup" && e.aim && e.t >= R.windup * e.aggression) {
          this.spawnProj("star", e.aim.x0, e.aim.y0, e.aim.vx, e.aim.vy);
          e.thrown++;
          e.aim = null;
          this.setPhase(e, "done");
        }
        if (this.touches(e)) return this.die("contact");
      }
    }
  }

  private setPhase(e: EnemyState, phase: EnemyPhase) {
    e.phase = phase;
    e.t = 0;
  }

  private touches(e: EnemyState) {
    const p = this.st.player;
    return (
      Math.abs(e.x - p.x) < ENEMY_BODY.halfW + BODY.halfW - 2 &&
      p.y > e.y - ENEMY_BODY.height + 4 &&
      p.y - BODY.height < e.y
    );
  }

  /** Shuriken land just ahead of where the samurai will be, on solid ground. */
  private aimStar(e: EnemyState) {
    const R = ENEMY.star;
    const p = this.st.player;
    const T = R.flight;
    const x0 = e.x - 12;
    const y0 = e.y + R.handY;
    let xl = p.x + this.st.speed * (R.windup * e.aggression + T) + R.lead;
    for (let k = 0; k < 14; k++, xl += 10) {
      const s = this.course.support(xl, 0);
      if (xl > e.x - 40) break;
      if (!s) continue;
      const vx = (xl - x0) / T;
      const vy = (s.y - y0 - 0.5 * R.gravity * T * T) / T;
      return { x0, y0, vx, vy };
    }
    return null;
  }

  // ───────────────────────────── projectiles
  private spawnProj(kind: "knife" | "star", x: number, y: number, vx: number, vy: number) {
    const st = this.st;
    st.projs.push({ id: st.projId++, kind, x, y, vx, vy, stuck: false, passed: false, rot: 0, t: 0 });
    this.emit({ type: "throw", kind, x, y });
  }

  private stepProjectiles(dt: number) {
    const st = this.st;
    const p = st.player;
    const bx0 = p.x - BODY.halfW + 2, bx1 = p.x + BODY.halfW - 2;
    const by0 = p.y - BODY.height + 2, by1 = p.y - 1;
    for (const q of st.projs) {
      q.t += dt;
      if (q.kind === "pknife") {
        if (q.stuck) continue;
        q.x += q.vx * dt;
        for (const e of st.enemies) {
          if (e.phase === "dead") continue;
          if (Math.abs(e.x - q.x) < ENEMY_BODY.halfW + THROW.halfW && q.y + THROW.halfH > e.y - ENEMY_BODY.height && q.y - THROW.halfH < e.y) {
            this.kill(e, true);
            q.stuck = true; // spent
            break;
          }
        }
        if (q.x > p.x + THROW.range) q.stuck = true;
        continue;
      }
      if (q.kind === "knife") {
        q.x += q.vx * dt;
        const K = PROJ.knife;
        if (q.x + K.halfW > bx0 && q.x - K.halfW < bx1 && q.y + K.halfH > by0 && q.y - K.halfH < by1) return this.die("knife");
      } else {
        if (!q.stuck) {
          q.vy += ENEMY.star.gravity * dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.rot += 22 * dt;
          const plat = this.course.at(q.x);
          if (plat && q.y >= topAt(plat, q.x)) {
            q.y = topAt(plat, q.x);
            q.stuck = true;
            this.emit({ type: "stuck", x: q.x, y: q.y });
          }
        }
        const r = PROJ.star.r;
        const cy = q.stuck ? q.y - 7 : q.y;
        if (q.x + r > bx0 && q.x - r < bx1 && cy + r * 0.8 > by0 && cy - r * 0.8 < by1) return this.die("star");
      }
      if (!q.passed && q.x < p.x - 40) {
        q.passed = true;
        st.points += SCORE.dodge;
        this.emit({ type: "dodge", kind: q.kind, points: SCORE.dodge });
      }
    }
    if (st.projs.length && (st.projs[0].x < p.x - 900 || st.projs.some((q) => q.kind === "pknife" && q.stuck)))
      st.projs = st.projs.filter((q) => q.x > p.x - 900 && q.y < p.y + 2000 && !(q.kind === "pknife" && q.stuck));
  }

  private checkObstacles() {
    const p = this.st.player;
    const bx0 = p.x - BODY.halfW + 3, bx1 = p.x + BODY.halfW - 3;
    for (const o of this.course.obstacles) {
      if (o.x - o.w / 2 > bx1) break;
      if (o.x + o.w / 2 < bx0) continue;
      if (p.y > o.y - o.h + 2 && p.y - BODY.height < o.y) return this.die("rock");
    }
  }

  // ───────────────────────────── death
  private die(cause: DeathCause) {
    const st = this.st;
    const p = st.player;
    if (!p.alive) return;
    p.alive = false;
    p.cause = cause;
    p.deadT = 0;
    const inWall = cause === "fall" && !!this.course.at(p.x + BODY.halfW + 2);
    p.deadVx = cause === "fall" ? (inWall ? 0 : this.st.speed * 0.6) : -90;
    if (cause !== "fall") p.vy = Math.min(p.vy, -260);
    st.over = true;
    this.emit({ type: "death", cause, x: p.x, y: p.y });
  }

  /** Keep the body moving after death so the death animation reads. */
  private stepDead() {
    const p = this.st.player;
    const dt = STEP;
    p.deadT += dt;
    if (p.cause === "fall") {
      p.vy = Math.min(PHYS.maxFall, p.vy + PHYS.gravity * dt);
      p.y += p.vy * dt;
      p.x += p.deadVx * dt;
      p.deadVx *= 0.99;
      return;
    }
    if (p.deadT > 1.4) return;
    p.vy += PHYS.gravity * dt;
    const ny = p.y + p.vy * dt;
    const s = this.course.support(p.x, BODY.halfW);
    if (s && p.vy > 0 && ny >= s.y && p.y <= s.y + 20) {
      p.y = s.y;
      p.vy = 0;
      p.deadVx *= 0.6;
    } else p.y = ny;
    p.x += p.deadVx * dt;
    p.deadVx *= 0.985;
  }
}
