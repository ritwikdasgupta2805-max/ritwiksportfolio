/**
 * The KAGE simulation: a deterministic fixed-step world. Rendering, the fairness
 * solver, the autopilot and the tests all drive this same code, so what the
 * player sees is exactly what collides.
 */
import { BODY, DUEL, ENEMY, ENEMY_BODY, PHYS, PROJ, SCORE, SLASH, SPRINT, STEP, UNITS_PER_METRE, WEAPON } from "./config";
import { Course, topAt, type EnemyKind } from "./course";
import type { BossId, WeaponId } from "./campaign";
import { attackOf, bossRand, faceAt, keyAt, newBoss, phaseOf, scriptOf, type BossState, type Counter } from "./boss";

export type DeathCause = "cut" | "knife" | "star" | "rock" | "fall" | "wall" | "contact" | "boss";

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
  /** seconds since the last throw (-1 when not throwing) */
  throwT: number;
  /** a heavy secondary-weapon action in progress (naginata sweep, odachi cleave) */
  act: { kind: WeaponId; t: number; hit: number[] } | null;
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
  /** pknife / pstar = the samurai's own knives and shuriken */
  kind: "knife" | "star" | "pknife" | "pstar";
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
  /** equipped secondary weapon and its shared charge / cooldown state */
  wpn: WeaponState;
  /** a moving duel (boss levels) */
  duel: DuelState | null;
  /** the samurai's health in a duel, and his invulnerability after a hit */
  php: number;
  pinv: number;
  /** the level's finish line has been crossed (or its last boss has fallen) */
  complete: boolean;
  /** sim time of the last slash press and of the last moment airborne (duel counters read these) */
  lastSlash: number;
  lastAir: number;
  /** the slash press already spent on a parry */
  duelParryUsed?: number;
}

export interface WeaponState {
  id: WeaponId | null;
  /** first stage index of the run in which the weapon may be used */
  fromStage: number;
  charges: number;
  /** seconds left until all charges return (0 = not cooling down) */
  cd: number;
  lock: number;
  /** kusarigama chain in flight */
  chain: { d: number; out: boolean; hit: boolean; t: number } | null;
}
export interface DuelState {
  queue: BossId[];
  index: number;
  /** seconds until the next boss enters (or the level completes) */
  timer: number;
  boss: BossState | null;
  /** last attack used (to avoid repeats) */
  last: string;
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
  | { type: "stage"; stage: number }
  | { type: "weapon"; kind: WeaponId; charges: number }
  | { type: "weaponReady"; kind: WeaponId }
  | { type: "deflect"; x: number; y: number }
  | { type: "complete" }
  | { type: "bossEnter"; id: BossId; order: number }
  | { type: "bossTele"; id: BossId; attack: string; counter: Counter; label: string }
  | { type: "bossZone"; x0: number; x1: number }
  | { type: "clash"; x: number; y: number }
  | { type: "evade"; counter: Counter }
  | { type: "early" }
  | { type: "open" }
  | { type: "guard"; x: number; y: number }
  | { type: "bossHit"; x: number; y: number; dmg: number; hp: number; by: string }
  | { type: "bossBreak"; how: "odachi" | "kusarigama" }
  | { type: "bossPhase"; phase: number }
  | { type: "finisher"; id: BossId; x: number; y: number; last: boolean }
  | { type: "phurt"; hp: number };

export interface SimInput {
  jump: boolean;
  slash: boolean;
  /** held, not tapped */
  sprint?: boolean;
  /** use the secondary weapon */
  throw?: boolean;
}

export interface SimOptions {
  weapon?: WeaponId | null;
  weaponFromStage?: number;
  /** carry charges / cooldown over from the previous attempt or level */
  weaponState?: { charges: number; cd: number };
  bosses?: BossId[];
  /** skip bosses already defeated (continuing a boss level) */
  bossStart?: number;
}
export const NO_INPUT: SimInput = { jump: false, slash: false };

export interface Extender {
  /** append course ahead until it reaches at least `x` */
  extendTo(course: Course, x: number): void;
}

export function newPlayer(x: number, y: number): PlayerState {
  return {
    x, y, vy: 0, grounded: true, groundId: -1, takeoffId: -1, coyote: 0, jumpBuf: 0,
    slashT: -1, slashHit: false, slashCd: 0, slashN: 0, throwT: -1, act: null, airT: 0, groundT: 1, landImpact: 0,
    alive: true, cause: "", deadT: 0, deadVx: 0, lastGroundY: y,
  };
}

export function newWeapon(id: WeaponId | null = null, fromStage = 0): WeaponState {
  return { id, fromStage, charges: WEAPON.charges, cd: 0, lock: 0, chain: null };
}

export function cloneState(s: SimState): SimState {
  return {
    ...s,
    player: { ...s.player, act: s.player.act ? { ...s.player.act, hit: [...s.player.act.hit] } : null },
    enemies: s.enemies.map((e) => ({ ...e, aim: e.aim ? { ...e.aim } : null })),
    projs: s.projs.map((p) => ({ ...p })),
    wpn: { ...s.wpn, chain: s.wpn.chain ? { ...s.wpn.chain } : null },
    duel: s.duel ? { ...s.duel, queue: [...s.duel.queue], boss: s.duel.boss ? { ...s.duel.boss, chain: [...s.duel.boss.chain], zone: s.duel.boss.zone ? { ...s.duel.boss.zone } : null } : null } : null,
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
      wpn: newWeapon(), duel: null, php: DUEL.playerHp, pinv: 0, complete: false, lastSlash: -9, lastAir: -9,
    };
    const s = course.support(startX, BODY.halfW);
    if (s && !state) {
      this.st.player.y = s.y;
      this.st.player.groundId = s.p.id;
    }
  }

  /** Equip a weapon and schedule bosses (after construction, before the first step). */
  configure(o: SimOptions) {
    const st = this.st;
    st.wpn = newWeapon(o.weapon ?? null, o.weaponFromStage ?? 0);
    if (o.weaponState) {
      st.wpn.charges = Math.max(0, Math.min(WEAPON.charges, Math.round(o.weaponState.charges)));
      st.wpn.cd = Math.max(0, Math.min(WEAPON.cooldown, o.weaponState.cd));
      if (st.wpn.charges === 0 && st.wpn.cd <= 0) st.wpn.charges = WEAPON.charges;
      if (st.wpn.cd > 0) st.wpn.charges = 0;
    }
    if (o.bosses && o.bosses.length) {
      const start = Math.max(0, Math.min(o.bosses.length - 1, o.bossStart ?? 0));
      st.duel = { queue: [...o.bosses], index: start, timer: DUEL.enterDelay, boss: null, last: "" };
    }
  }

  /** Can the secondary weapon be used right now? */
  get weaponReady() {
    const w = this.st.wpn;
    return !!w.id && this.st.stage >= w.fromStage && w.charges > 0 && w.lock <= 0 && !this.st.player.act && !w.chain;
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
    // the weapon cooldown runs on simulation time (pauses with the game, frame-rate independent)
    this.tickWeapon(STEP);
    if (st.complete) inp = { jump: false, slash: false };
    if (inp.jump) p.jumpBuf = PHYS.jumpBuffer;
    this.slashedNow = false;
    if (inp.slash && p.slashCd <= 0 && !p.act) {
      p.slashT = 0;
      p.slashHit = false;
      p.slashCd = SLASH.cooldown;
      p.slashN++;
      this.slashedNow = true;
      st.lastSlash = st.t;
      this.emit({ type: "slash", n: p.slashN });
    }
    if (inp.throw && this.weaponReady) this.useWeapon();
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
      }
    }

    this.stepPlayer(dt);
    if (!p.alive) return;
    if (!st.complete && this.course.finishX !== undefined && p.x >= this.course.finishX) {
      st.complete = true;
      this.emit({ type: "complete" });
    }
    if (st.pinv > 0) st.pinv -= dt;
    if (!p.grounded && this.groundAt(p.x) - p.y > 22) st.lastAir = st.t;
    this.stepSlash(dt);
    this.stepAction(dt);
    if (st.duel) this.stepDuel(dt);
    if (!p.alive) return;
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
      const b = this.targetBoss();
      const reachOpen = b && b.mode === "open" && b.openHits === 0 && b.rel > -30 && b.rel < DUEL.openReach && !p.slashHit;
      if (b && (reachOpen || (this.boxHitsBoss(b, hx0, hx1, hy0, hy1) && !this.parryWindow(b) && !p.slashHit))) {
        p.slashHit = true;
        this.strikeBoss(b, "slash");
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
      if (q.t < 0) continue; // deflected, removed below
      q.t += dt;
      if (q.kind === "pknife" || q.kind === "pstar") {
        if (q.stuck) continue;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.rot += 24 * dt;
        const hw = q.kind === "pknife" ? WEAPON.knives.halfW : WEAPON.shuriken.r;
        const hh = q.kind === "pknife" ? WEAPON.knives.halfH : WEAPON.shuriken.r;
        for (const e of st.enemies) {
          if (e.phase === "dead") continue;
          if (Math.abs(e.x - q.x) < ENEMY_BODY.halfW + hw && q.y + hh > e.y - ENEMY_BODY.height && q.y - hh < e.y) {
            this.kill(e, true);
            q.stuck = true; // spent
            break;
          }
        }
        const b = this.targetBoss();
        if (!q.stuck && b && this.boxHitsBoss(b, q.x - hw, q.x + hw, q.y - hh, q.y + hh)) {
          q.stuck = true;
          this.strikeBoss(b, q.kind === "pknife" ? "knives" : "shuriken", q.x, q.y);
        }
        const plat = this.course.at(q.x);
        if (q.kind === "pstar" && plat && q.y > topAt(plat, q.x)) q.stuck = true;
        if (q.x > p.x + (q.kind === "pknife" ? WEAPON.knives.range : WEAPON.shuriken.range)) q.stuck = true;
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
    const spent = (q: ProjState) => ((q.kind === "pknife" || q.kind === "pstar") && q.stuck) || q.t < 0;
    if (st.projs.length && (st.projs[0].x < p.x - 900 || st.projs.some(spent)))
      st.projs = st.projs.filter((q) => q.x > p.x - 900 && q.y < p.y + 2000 && !spent(q));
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

  // ───────────────────────────── secondary weapon
  private slashedNow = false;

  private tickWeapon(dt: number) {
    const w = this.st.wpn;
    if (w.lock > 0) w.lock = Math.max(0, w.lock - dt);
    if (w.cd > 0) {
      w.cd = Math.max(0, w.cd - dt);
      if (w.cd === 0) {
        w.charges = WEAPON.charges;
        if (w.id) this.emit({ type: "weaponReady", kind: w.id });
      }
    }
  }

  private useWeapon() {
    const st = this.st;
    const p = st.player;
    const w = st.wpn;
    const id = w.id!;
    w.charges--;
    w.lock = WEAPON.lockout;
    if (w.charges <= 0) {
      w.charges = 0;
      w.cd = WEAPON.cooldown;
    }
    this.emit({ type: "weapon", kind: id, charges: w.charges });
    if (id === "knives") {
      p.throwT = 0;
      const K = WEAPON.knives;
      st.projs.push({ id: st.projId++, kind: "pknife", x: p.x + 14, y: p.y + K.handY, vx: K.speed, vy: 0, stuck: false, passed: true, rot: 0, t: 0 });
      this.emit({ type: "pthrow", x: p.x, y: p.y + K.handY });
    } else if (id === "shuriken") {
      p.throwT = 0;
      const R = WEAPON.shuriken;
      for (const vy of R.spread) st.projs.push({ id: st.projId++, kind: "pstar", x: p.x + 14, y: p.y + R.handY, vx: R.speed, vy, stuck: false, passed: true, rot: vy, t: 0 });
      this.emit({ type: "pthrow", x: p.x, y: p.y + R.handY });
    } else if (id === "kusarigama") {
      p.throwT = 0;
      w.chain = { d: 0, out: true, hit: false, t: 0 };
    } else {
      p.act = { kind: id, t: 0, hit: [] };
      p.slashT = -1;
    }
  }

  /** Naginata sweeps, odachi cleaves and the kusarigama chain. */
  private stepAction(dt: number) {
    const st = this.st;
    const p = st.player;
    const w = st.wpn;
    if (p.act) {
      const a = p.act;
      a.t += dt;
      const spec = a.kind === "naginata" ? WEAPON.naginata : WEAPON.odachi;
      if (a.t >= spec.activeFrom && a.t <= spec.activeTo) {
        const yB = a.kind === "naginata" && !p.grounded ? WEAPON.naginata.yBottomAir : spec.yBottom;
        const hx0 = p.x + spec.x0, hx1 = p.x + spec.x1, hy0 = p.y + spec.yTop, hy1 = p.y + yB;
        for (const e of st.enemies) {
          if (e.phase === "dead") continue;
          if (e.x + ENEMY_BODY.halfW < hx0 || e.x - ENEMY_BODY.halfW > hx1) continue;
          if (e.y < hy0 || e.y - ENEMY_BODY.height > hy1) continue;
          this.kill(e, true);
        }
        if (a.kind === "naginata") {
          // the sweep cuts thrown steel out of the air
          for (const q of st.projs) {
            if (q.t < 0 || (q.kind !== "knife" && q.kind !== "star") || q.stuck) continue;
            if (q.x > hx0 && q.x < hx1 && q.y > hy0 && q.y < hy1) {
              q.t = -1;
              st.points += SCORE.dodge;
              this.emit({ type: "deflect", x: q.x, y: q.y });
            }
          }
        }
        const b = this.targetBoss();
        if (b && !a.hit.includes(-1) && this.boxHitsBoss(b, hx0, hx1, hy0, hy1)) {
          a.hit.push(-1);
          this.strikeBoss(b, a.kind);
        }
      }
      if (a.t >= spec.duration) p.act = null;
    }
    if (w.chain) {
      const c = w.chain;
      const K = WEAPON.kusarigama;
      c.t += dt;
      if (c.out) {
        c.d += K.out * dt;
        const tipX = p.x + 16 + c.d, tipY = p.y + K.handY - Math.sin(Math.min(1, c.d / K.reach) * Math.PI) * 26;
        for (const e of st.enemies) {
          if (e.phase === "dead") continue;
          if (Math.abs(e.x - tipX) < ENEMY_BODY.halfW + K.r && tipY > e.y - ENEMY_BODY.height - K.r && tipY < e.y + K.r) {
            this.kill(e, true);
            c.hit = true;
            c.out = false;
            break;
          }
        }
        const b = this.targetBoss();
        if (c.out && b && this.boxHitsBoss(b, tipX - K.r, tipX + K.r, tipY - K.r, tipY + K.r)) {
          c.hit = true;
          c.out = false;
          this.strikeBoss(b, "kusarigama");
        }
        if (c.d >= K.reach) c.out = false;
      } else {
        c.d -= K.back * dt;
        if (c.d <= 0) w.chain = null;
      }
    }
  }

  // ───────────────────────────── moving duels
  private groundAt(x: number) {
    const s = this.course.support(x, 20);
    return s ? s.y : this.st.player.y;
  }

  /** The boss, if it can be struck right now. */
  private targetBoss(): BossState | null {
    const b = this.st.duel?.boss;
    if (!b || b.hidden || b.mode === "enter" || b.mode === "defeat" || b.mode === "gone") return null;
    return b;
  }

  bossFeet(b: BossState) {
    const x = this.st.player.x + b.rel;
    return { x, y: this.groundAt(x) - b.air };
  }

  private boxHitsBoss(b: BossState, x0: number, x1: number, y0: number, y1: number) {
    const f = this.bossFeet(b);
    const hw = DUEL.body.halfW, h = DUEL.body.height;
    return x1 > f.x - hw && x0 < f.x + hw && y1 > f.y - h && y0 < f.y;
  }

  /** A slash-countered strike is live: the blade meeting his becomes a parry, not a hit. */
  private parryWindow(b: BossState) {
    if (b.mode !== "attack") return false;
    const a = attackOf(b);
    if (!a || a.counter !== "slash" || b.resolved >= a.strikes.length) return false;
    const ts = a.strikes[b.resolved] * b.scale;
    return b.t >= ts - DUEL.parryLead && b.t <= ts + a.window * b.scale + 0.05;
  }

  /** The samurai's blow lands on the boss: damage in an opening, a guard otherwise. */
  private strikeBoss(b: BossState, by: "slash" | WeaponId, px?: number, py?: number) {
    const st = this.st;
    const f = this.bossFeet(b);
    const x = px ?? f.x - 10, y = py ?? f.y - 60;
    const open = b.mode === "open";
    if (open && (b.openHits === 0 || by === "shuriken")) {
      if (by !== "shuriken") b.openHits++;
      this.damageBoss(b, WEAPON.bossDamage[by], by, x, y);
      return;
    }
    if (!open && (by === "odachi" || by === "kusarigama") && (b.mode === "chase" || b.mode === "attack" || b.mode === "retreat")) {
      // armour-breaking cleave / the chain drags him in: an opening is forced
      this.emit({ type: "bossBreak", how: by });
      if (by === "odachi") this.damageBoss(b, WEAPON.bossDamage.odachi * 0.5, by, x, y);
      if ((b.mode as string) !== "defeat") this.openBoss(b);
      return;
    }
    this.emit({ type: "guard", x, y });
  }

  private damageBoss(b: BossState, dmg: number, by: string, x: number, y: number) {
    const st = this.st;
    const before = phaseOf(b);
    b.hp = Math.max(0, b.hp - dmg);
    st.points += Math.round(150 * dmg);
    st.hitstop = 0.07;
    this.emit({ type: "bossHit", x, y, dmg, hp: b.hp, by });
    if (b.hp <= 0) {
      b.mode = "defeat";
      b.t = 0;
      b.zone = null;
      b.chain = [];
      b.attack = null;
      st.kills++;
      st.points += 1500 * (b.order + 1);
      const last = !!st.duel && st.duel.index >= st.duel.queue.length - 1;
      this.emit({ type: "finisher", id: b.id, x: this.bossFeet(b).x, y: this.bossFeet(b).y, last });
      return;
    }
    const after = phaseOf(b);
    if (after !== before) {
      b.phase = after;
      this.emit({ type: "bossPhase", phase: after });
    }
    if (b.mode === "open") this.setBossMode(b, "hurt");
  }

  private setBossMode(b: BossState, m: BossState["mode"]) {
    b.mode = m;
    b.t = 0;
    b.fromRel = b.rel;
    b.fromAir = b.air;
  }

  private openBoss(b: BossState) {
    b.zone = null;
    b.chain = [];
    b.attack = null;
    b.hidden = false;
    b.openHits = 0;
    this.setBossMode(b, "open");
    this.emit({ type: "open" });
  }

  private hurtPlayer() {
    const st = this.st;
    if (st.pinv > 0 || !st.player.alive) return;
    st.php = Math.max(0, st.php - 1);
    st.pinv = DUEL.invulnerable;
    st.hitstop = 0.08;
    this.emit({ type: "phurt", hp: st.php });
    if (st.php <= 0) this.die("boss");
  }

  private chooseAttack(b: BossState): string {
    const sc = scriptOf(b);
    const d = this.st.duel!;
    if (b.phase === 3 && (!b.finaleUsed || b.since >= 4)) {
      b.finaleUsed = true;
      b.since = 0;
      return sc.finale;
    }
    const pool = sc.attacks.filter((a) => a.phases.includes(b.phase) && a.id !== d.last);
    const total = pool.reduce((t, a) => t + a.weight, 0);
    let r = bossRand(b) * total;
    for (const a of pool) {
      r -= a.weight;
      if (r <= 0) return a.id;
    }
    return pool[pool.length - 1].id;
  }

  private startAttack(b: BossState, id: string): void {
    const a = attackOf(b, id)!;
    if (a.chain) {
      b.chain = [...a.chain];
      this.emit({ type: "bossTele", id: b.id, attack: a.id, counter: attackOf(b, b.chain[0])!.counter, label: a.label });
      return this.startAttack(b, b.chain.shift()!);
    }
    this.st.duel!.last = id;
    b.since++;
    b.attack = id;
    b.resolved = 0;
    b.countered = 0;
    b.zone = null;
    b.scale = Math.max(DUEL.phaseScale[b.phase - 1], a.minScale ?? 0);
    this.setBossMode(b, "attack");
    this.emit({ type: "bossTele", id: b.id, attack: a.id, counter: a.counter, label: a.label });
  }


  private stepDuel(dt: number) {
    const st = this.st;
    const d = st.duel!;
    const p = st.player;
    if (!d.boss) {
      if (st.complete) return;
      d.timer -= dt;
      if (d.timer > 0) return;
      if (d.index < d.queue.length) {
        d.boss = newBoss(d.queue[d.index], d.index);
        st.php = DUEL.playerHp;
        this.emit({ type: "bossEnter", id: d.boss.id, order: d.index });
      } else {
        st.complete = true;
        this.emit({ type: "complete" });
      }
      return;
    }
    const b = d.boss;
    const sc = scriptOf(b);
    b.t += dt;
    const ease = (k: number) => {
      const c = Math.max(0, Math.min(1, k));
      return c * c * (3 - 2 * c);
    };
    const toward = (rel: number, dur: number) => {
      b.rel = b.fromRel + (rel - b.fromRel) * ease(b.t / dur);
      b.air = b.fromAir * (1 - ease(b.t / Math.min(dur, 0.3)));
    };
    switch (b.mode) {
      case "enter": {
        b.rel = 900 + (sc.chaseRel - 900) * ease(b.t / 2.1);
        b.facing = 1;
        if (b.t >= 2.4) {
          this.setBossMode(b, "chase");
          b.gap = 0.6;
        }
        break;
      }
      case "chase": {
        toward(sc.chaseRel + Math.sin(st.t * 1.3) * 14, 0.6);
        b.gap -= dt;
        b.facing = 1; // running ahead: he turns inside each attack, never while chasing
        if (b.gap <= 0) this.startAttack(b, this.chooseAttack(b));
        break;
      }
      case "attack":
        this.stepAttack(b, dt);
        break;
      case "open": {
        toward(DUEL.openRel, 0.16);
        b.facing = -1;
        if (b.t >= DUEL.vuln[b.phase - 1]) this.setBossMode(b, "retreat");
        break;
      }
      case "hurt": {
        toward(DUEL.openRel + 50, 0.3);
        b.facing = -1;
        if (b.t >= 0.45) this.setBossMode(b, "retreat");
        break;
      }
      case "retreat": {
        toward(sc.chaseRel, 0.75);
        b.facing = 1;
        if (b.t >= 0.75) {
          this.setBossMode(b, "chase");
          b.gap = DUEL.gap[b.phase - 1];
        }
        break;
      }
      case "defeat": {
        b.facing = -1;
        b.air = Math.max(0, b.air - dt * 400);
        // he falls behind as the samurai runs on
        b.rel -= dt * Math.min(st.speed, 40 + b.t * 220);
        if (b.t >= 2.6) {
          d.boss = null;
          d.index++;
          d.timer = d.index < d.queue.length ? DUEL.interlude : DUEL.outro;
        }
        break;
      }
    }
    void p;
  }

  private stepAttack(b: BossState, dt: number) {
    const st = this.st;
    const p = st.player;
    const a = attackOf(b)!;
    const T = b.t / b.scale;
    const baseSpeed = st.speed / (1 + SPRINT.bonus * st.boost);
    // movement: scripted relative path, eased from wherever the boss was
    let rel = keyAt(a.path, T) + (b.fromRel - a.path[0][1]) * Math.max(0, 1 - T / 0.3);
    if (a.zone && b.zone && a.zone.look !== "kunai") {
      // leaps and lunges travel through the world to the marked ground, not with the samurai
      const k = Math.max(0, Math.min(1, (T - a.zone.from) / (a.strikes[0] - a.zone.from)));
      const target = a.zone.look === "slam" ? (b.zone.x0 + b.zone.x1) / 2 : b.zone.x1 - 6;
      const wx = b.zone.fx + (target - b.zone.fx) * (k * k * (3 - 2 * k));
      if (b.resolved === 0) rel = wx - p.x;
    }
    b.rel = rel;
    b.air = a.air ? keyAt(a.air, T, true) : 0;
    b.facing = faceAt(a.face, T);
    b.hidden = !!a.hide && T >= a.hide[0] && T < a.hide[1];

    // sprint attacks: mark the ground that will be struck
    if (a.zone && !b.zone && T >= a.zone.from) {
      const flight = (a.strikes[0] - a.zone.from) * b.scale;
      b.zone = { x0: p.x - a.zone.back, x1: p.x + baseSpeed * flight + a.zone.len + BODY.halfW, strike: a.strikes[0], look: a.zone.look, fx: p.x + b.rel };
      this.emit({ type: "bossZone", x0: b.zone.x0, x1: b.zone.x1 });
    }

    // over-committing: a slash thrown long before a parryable strike leaves the samurai open
    if (a.counter === "slash" && this.slashedNow && b.resolved < a.strikes.length) {
      const lead = (a.strikes[b.resolved] - T) * b.scale;
      if (lead > DUEL.earlyLead && !this.parryWindow(b)) {
        p.slashCd = DUEL.earlyLock;
        this.emit({ type: "early" });
      }
    }

    if (b.resolved < a.strikes.length) {
      const ts = a.strikes[b.resolved];
      const win = a.window;
      const f = this.bossFeet(b);
      if (a.counter === "slash") {
        const recent = st.t - st.lastSlash <= DUEL.parryLead + (T - ts) * b.scale;
        if (T >= ts && recent && st.lastSlash > (st.duelParryUsed ?? -9) && b.rel < 200) {
          st.duelParryUsed = st.lastSlash;
          p.slashHit = true; // that cut was the parry, not a hit
          b.resolved++;
          b.countered++;
          st.hitstop = 0.06;
          this.emit({ type: "clash", x: f.x - 30, y: f.y - 62 });
        } else if (T > ts + win) {
          b.resolved++;
          this.strikeFails(b);
          return;
        }
      } else if (a.counter === "jump") {
        if (T >= ts + win / 2) {
          b.resolved++;
          const h = this.groundAt(p.x) - p.y;
          if (h > 22 || st.t - st.lastAir <= DUEL.jumpGrace) {
            b.countered++;
            this.emit({ type: "evade", counter: "jump" });
          } else {
            this.strikeFails(b);
            return;
          }
        }
      } else if (T >= ts && b.zone) {
        b.resolved++;
        const z = b.zone;
        if (p.x + BODY.halfW > z.x0 && p.x - BODY.halfW < z.x1) {
          this.strikeFails(b);
          return;
        }
        b.countered++;
        this.emit({ type: "evade", counter: "sprint" });
      }
      if (b.resolved >= a.strikes.length && b.countered === a.strikes.length) {
        // every strike answered: the next link of a chain, or an opening
        if (b.chain.length) return this.startAttack(b, b.chain.shift()!);
        this.openBoss(b);
      }
    }
    void dt;
  }

  private strikeFails(b: BossState) {
    this.hurtPlayer();
    b.zone = null;
    b.chain = [];
    b.hidden = false;
    if (this.st.player.alive) this.setBossMode(b, "retreat");
  }

  // ───────────────────────────── death
  private die(cause: DeathCause) {
    const st = this.st;
    const p = st.player;
    if (!p.alive || st.complete) return;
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
