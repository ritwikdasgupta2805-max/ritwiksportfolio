/**
 * The KAGE simulation: a deterministic fixed-step world. Rendering, the fairness
 * solver, the autopilot and the tests all drive this same code, so what the
 * player sees is exactly what collides.
 */
import { floatHalf as floatHalfOf, floatPose, landOnFloat, newFloatState, stepFloat, surfaceY, floatDepth, type FloatState, type Pose } from "./floats";
import { FIGHT, GRAVE, SENSEI, cloneFight, newFight, stepFight, type FightEvent, type FightState } from "./fight";
import { BODY, DUEL, ENEMY, ENEMY_BODY, PHYS, PROJ, ROCKS, ROCK_BODY, SCORE, SHARDS, SLASH, SPRINT, STEP, UNITS_PER_METRE, WEAPON, REST_WALK, WIND } from "./config";
import { Course, topAt, type EnemyKind } from "./course";
import type { BossId, WeaponId } from "./campaign";
import { GHOST, HORDE, alive as ghostAlive, cloneHorde, newHorde, stepHorde, hurtGhost, tickArms, type Ghost, type HordeEvent, type HordeState } from "./horde";
import { attackOf, bossRand, faceAt, keyAt, newBoss, phaseOf, scriptOf, type BossState, type Counter } from "./boss";

export type DeathCause = "cut" | "knife" | "star" | "arrow" | "rock" | "fall" | "wall" | "contact" | "boss" | "boulder" | "quake";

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
  /** was on screen while the story had the stage (a thought or panel): stays passive for good */
  calmed?: boolean;
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  minX: number;
  phase: EnemyPhase;
  t: number;
  thrown: number;
  /** archers: the low miss has been loosed */
  lowDone?: boolean;
  aggression: number;
  /** how fast it moves (1 as designed) */
  pace?: number;
  deadT: number;
  /** shuriken: the telegraphed throw */
  aim: { x0: number; y0: number; vx: number; vy: number } | null;
  /** rock creatures: hits left; the attack being prepared; stagger left after a hit; the slash / volley that last hit */
  hp?: number;
  /** a giant colossus: its size (1 = the usual) */
  giant?: number;
  /** a swordsman drawn as one of the great foes (only his drawing differs) */
  look?: "ronin" | "kunoichi" | "oni";
  atk?: "throw" | "slam" | "barrage" | "rush" | "leap" | "pebble";
  stag?: number;
  hitBy?: number;
  /** barrage: rocks still to loose; crawler leap: height above the ground and fall speed */
  left?: number;
  air?: number;
  vy?: number;
  /** the colossus's last attack (so it varies) */
  last?: string;
}

export interface ProjState {
  /** in flight while the story had the stage: harmless */
  calmed?: boolean;
  id: number;
  /** pknife / pstar = the samurai's own knives and shuriken */
  kind: "knife" | "star" | "arrow" | "pknife" | "pstar" | "boulder" | "pebble" | "wave" | "rock";
  /** the opponent that threw it */
  from?: number;
  /** rocks: radius */
  r?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
  passed: boolean;
  rot: number;
  t: number;
  /** arrows: a deliberate miss (high or low), or carried off by the wind: can't hurt him */
  harmless?: boolean;
  /** arrows: loosed in an arc from above (they come down and stick in the path) */
  arc?: boolean;
  /** arrows stuck in the path: seconds left burning (a hazard to jump while it burns) */
  burn?: number;
  /** arrows: caught by a gust */
  blown?: boolean;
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
  /** the quiet stretch he is walking through (a thought or memory is up), or -1; restDone: last one finished */
  rest: number;
  restDone: number;
  /** the walk after the last duel: where he set off, where he stops, how long he has stood there */
  epi: { x0: number; stop: number; held: number; walkSec: number; holdSec: number } | null;
  /** sim time of the last slash press and of the last moment airborne (duel counters read these) */
  lastSlash: number;
  lastAir: number;
  /** the slash press already spent on a parry */
  duelParryUsed?: number;
  /** which way he faces (only ever -1 in a standing duel, turning to face her) */
  face: 1 | -1;
  /** standing duel: where he comes to a stop, and whether he has */
  standX?: number;
  stood?: boolean;
  /** sim time of his last dodge (a standing duel's answer to a sprint-countered attack), and whether sprint is held */
  lastDodge: number;
  sprintHeld?: boolean;
  /** mountain wind: seconds to the next warning, of warning left, of gust left */
  wind?: { next: number; warn: number; gust: number };
  /** seconds spent in the current quiet stretch; the stop he has been released from (after its panels) */
  restT?: number;
  restGo?: number;
  /** the stop at which he has come to a standstill */
  restHalt?: number;
  /** the stop whose walking moment has come (restCue sent) */
  restCue?: number;
  /** the last quiet stretch whose pickup he has taken */
  picked?: number;
  /** a fighting-game duel in progress (Level 5's Kunoichi) */
  fight?: FightState | null;
  /** Level 8: the ghost army (he stands his ground; see horde.ts) */
  horde?: HordeState | null;
  /** the weapons in his hands for a fight, each with its own charges and cooldown */
  fightArms?: WeaponState[] | null;
  /** the obsidian shards' volley (orbiting over his head when null or "orbit") */
  shards?: ShardState | null;
  /** where he fell (the respawn is measured back from here) */
  diedX?: number;
  /** seconds of grace after a respawn: blows, arrows and stones pass through him (a fall still counts) */
  safeT?: number;
  /** how many times he has got back up this run */
  respawns?: number;
  /** Level 7: each floating rock's reactive state, the level clock's zero, and the rock he stands on (-1: none) */
  floats?: FloatState[];
  fclock0?: number;
  onFloat?: number;
}

/** the obsidian shards: where the volley is (one point: they fly as a pack), what it is after */
export interface ShardState {
  phase: "orbit" | "align" | "fly" | "return";
  t: number;
  x: number;
  y: number;
  /** enemy id being chased (null: flying straight ahead) */
  target: number | null;
  /** where a straight volley turns back */
  tx: number;
  ty: number;
  volley: number;
  hit: boolean;
}

export interface WeaponState {
  id: WeaponId | null;
  /** first stage index of the run in which the weapon may be used */
  fromStage: number;
  charges: number;
  /** seconds left until all charges return (0 = not cooling down) */
  cd: number;
  /** this attempt's own load and recharge (an ad's boost), in place of the run's usual WEAPON.charges / cooldown */
  max?: number;
  cdLen?: number;
  lock: number;
  /** kusarigama chain in flight */
  chain: { d: number; out: boolean; hit: boolean; t: number; /** chain kunai: launch angle (negative = up) and direction */ ang?: number; dir?: 1 | -1 } | null;
}
export interface DuelState {
  queue: BossId[];
  index: number;
  /** the run ends after the boss before this index (one duel per round) */
  end: number;
  /** the duel has begun (the samurai reached the duel stage) */
  armed: boolean;
  /** seconds until the next boss enters (or the level completes) */
  timer: number;
  boss: BossState | null;
  /** last attack used (to avoid repeats) */
  last: string;
}

export type SimEvent =
  | { type: "rest"; i: number }
  /** he has eased down and is walking: the moment for the stop's panels */
  | { type: "restCue"; i: number }
  | { type: "restEnd"; i: number }
  /** a stop: he has come to a standstill (its panels follow from here) */
  | { type: "restHalt"; i: number }
  | { type: "jump"; x: number; y: number }
  | { type: "land"; x: number; y: number; impact: number; leap: boolean }
  | { type: "step"; x: number; y: number }
  | { type: "slash"; n: number }
  | { type: "whiff" }
  | { type: "kill"; x: number; y: number; kind: EnemyKind; points: number; combo: number; katana?: boolean }
  | { type: "windup"; kind: EnemyKind; x: number; y: number }
  | { type: "throw"; kind: "knife" | "star" | "arrow"; x: number; y: number }
  | { type: "pthrow"; x: number; y: number }
  | { type: "knives"; count: number }
  | { type: "stuck"; x: number; y: number }
  | { type: "dodge"; kind: "knife" | "star" | "arrow"; points: number }
  | { type: "death"; cause: DeathCause; x: number; y: number }
  | { type: "respawn"; x: number; y: number }
  | { type: "floatLand"; i: number; impact: number }
  | { type: "stage"; stage: number }
  | { type: "weapon"; kind: WeaponId; charges: number }
  | { type: "weaponReady"; kind: WeaponId }
  | { type: "deflect"; x: number; y: number }
  | { type: "complete" }
  | { type: "epilogue"; x: number; stop: number }
  | { type: "bossEnter"; id: BossId; order: number }
  | { type: "bossTele"; id: BossId; attack: string; counter: Counter; label: string }
  | { type: "bossZone"; x0: number; x1: number }
  | { type: "clash"; x: number; y: number }
  | { type: "evade"; counter: Counter }
  | { type: "early" }
  | { type: "open" }
  | { type: "guard"; x: number; y: number }
  | { type: "bossHit"; x: number; y: number; dmg: number; hp: number; by: string }
  | { type: "bossBreak"; how: "odachi" | "kusarigama" | "chain-kunai" }
  | { type: "bossPhase"; phase: number }
  | { type: "finisher"; id: BossId; x: number; y: number; last: boolean }
  | { type: "phurt"; hp: number }
  | { type: "pickup"; weapon: WeaponId; x: number; y: number }
  | { type: "gustWarn" }
  | { type: "gust"; bites: boolean }
  | { type: "dodgeStep" }
  | { type: "bossEvade" }
  | { type: "bossLand"; x: number; y: number }
  | { type: "duelStop" }
  /** rock creatures: a blow that didn't bring it down; a boulder / stone cut out of the air; a slam */
  | { type: "ehit"; x: number; y: number; kind: EnemyKind; hp: number }
  | { type: "shatter"; x: number; y: number; r: number }
  | { type: "slam"; x: number; y: number }
  | { type: "rthrow"; kind: "boulder" | "pebble" | "rock"; x: number; y: number }
  | { type: "shards"; phase: "launch" | "hit" | "home"; x: number; y: number }
  | FightEvent
  | HordeEvent;

export interface SimInput {
  jump: boolean;
  slash: boolean;
  /** the ghost army: one of his weapons (index into its row) */
  arm?: number;
  /** the fight pad (fights only): held directions and crouch, the heavy cut and the kick */
  left?: boolean;
  right?: boolean;
  down?: boolean;
  heavy?: boolean;
  kick?: boolean;
  /** held, not tapped */
  sprint?: boolean;
  /** use the secondary weapon */
  throw?: boolean;
}

export interface SimOptions {
  /** the obsidian shards never run out (their own level, the volcano); anywhere else three uses, then a recharge */
  shardsFree?: boolean;
  /** how much faster the sprint is than the run (default SPRINT.bonus) */
  sprintBonus?: number;
  weapon?: WeaponId | null;
  weaponFromStage?: number;
  /** carry charges / cooldown over from the previous attempt or level */
  weaponState?: { charges: number; cd: number };
  /** an ad the player chose to watch: a bigger load and a quicker recharge, for the whole attempt */
  armsBoost?: { charges: number; cooldown: number };
  bosses?: BossId[];
  /** skip bosses already defeated (continuing a boss level) */
  bossStart?: number;
  /** fight only the boss at bossStart, then complete (one duel per round) */
  singleDuel?: boolean;
  /** the duel waits until the samurai reaches this stage (levels that run, then duel) */
  duelStage?: number;
  /** after the last duel he walks on, tired, and stops before someone (the level ends there);
   *  keepWalking: he never stops (the level ends while he is still walking on) */
  epilogue?: { walkSec: number; holdSec: number; keepWalking?: boolean };
  /** the duel is fought standing (he stops, turns to face her, dodges with the sprint button) */
  stand?: boolean;
  /** the duel from the first moment: he stands where he is, and the boss is already waiting in front of him */
  standStart?: boolean;
  /** mountain wind gusts */
  wind?: boolean;
  /** quiet stretches where a weapon lies on the path */
  pickups?: { i: number; weapon: WeaponId }[];
  /** quiet stretches where he comes to a standstill until released (after their panels) */
  stops?: number[];
  /** the standing duel becomes a fighting-game fight once she has landed */
  fight?: boolean;
  /** Level 8: the ghost army, fought standing with every weapon he has (seed: the army's randomness) */
  horde?: { seed: number; arms: WeaponId[] };
  /** a fight with every weapon he carries in a row beside the controls (the Gravekeeper) */
  fightArms?: WeaponId[];
  /** the endless run: every weapon at hand at once, each with its own charges and cooldown (as in Level 10) */
  runArms?: WeaponId[];
}

/** options that live outside the replayed state (copied into solver sandboxes) */
interface SimCfg {
  fight: boolean;
  stand: boolean;
  wind: boolean;
  pickups: { i: number; weapon: WeaponId }[];
  stops: number[];
  standStart?: boolean;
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
    epi: s.epi ? { ...s.epi } : null,
    wind: s.wind ? { ...s.wind } : undefined,
    fight: s.fight ? cloneFight(s.fight) : s.fight,
    horde: s.horde ? cloneHorde(s.horde) : s.horde,
    shards: s.shards ? { ...s.shards } : s.shards,
    floats: s.floats ? s.floats.map((f) => ({ ...f })) : s.floats,
    duel: s.duel ? { ...s.duel, queue: [...s.duel.queue], boss: s.duel.boss ? { ...s.duel.boss, chain: [...s.duel.boss.chain], zone: s.duel.boss.zone ? { ...s.duel.boss.zone } : null } : null } : null,
  };
}

export class Sim {
  course: Course;
  st: SimState;
  events: SimEvent[] = [];
  /** a thought bubble or story panel is up: opponents hold off (set by the app, not part of a replay) */
  calm = false;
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
      wpn: newWeapon(), duel: null, epi: null, rest: -1, restDone: -1, php: DUEL.playerHp, pinv: 0, complete: false, lastSlash: -9, lastAir: -9,
      face: 1, lastDodge: -9,
    };
    if (course.floats.length && !state) {
      this.st.floats = course.floats.map(() => newFloatState());
      this.st.fclock0 = 0;
      this.st.onFloat = -1;
    }
    const s = this.surface(startX, BODY.halfW);
    if (s && !state) {
      this.st.player.y = s.y;
      this.st.player.groundId = s.id;
      if (s.fi >= 0) this.st.onFloat = s.fi;
    }
  }

  // ───────────────────────────── floating rocks (Level 7)
  /** the level clock the rocks move by */
  get ftime() {
    return this.st.t - (this.st.fclock0 ?? 0);
  }
  floatPoseOf(i: number): Pose {
    return floatPose(this.course.floats[i], this.st.floats![i], this.ftime);
  }
  /** the highest surface under a body at x: the course's ground or a floating rock (fi: its index, or -1) */
  surface(x: number, halfW: number): { y: number; id: number; fi: number } | undefined {
    const c = this.course.support(x, halfW);
    let best: { y: number; id: number; fi: number } | undefined = c ? { y: c.y, id: c.p.id, fi: -1 } : undefined;
    const fl = this.course.floats;
    if (fl.length && this.st.floats) {
      for (let i = 0; i < fl.length; i++) {
        if (Math.abs(fl[i].x - x) > 900) continue;
        const y = surfaceY(this.floatPoseOf(i), x, halfW);
        if (y !== undefined && (!best || y < best.y)) best = { y, id: fl[i].id, fi: i };
      }
    }
    return best;
  }
  private stepFloats(dt: number) {
    const fl = this.course.floats, fs = this.st.floats;
    if (!fl.length || !fs) return;
    const p = this.st.player, on = p.alive && p.grounded ? (this.st.onFloat ?? -1) : -1;
    for (let i = 0; i < fl.length; i++) {
      let lever: number | null = null;
      if (i === on) {
        const q = this.floatPoseOf(i);
        lever = Math.max(-1, Math.min(1, (p.x - q.cx) / q.half));
      }
      stepFloat(fl[i], fs[i], lever, dt);
    }
  }

  /** Equip a weapon and schedule bosses (after construction, before the first step). */
  /** the shards without charges (in the volcano, where they are found) */
  shardsFree = false;
  /** how much faster the sprint is than the run (a level may raise it) */
  sprintBonus = SPRINT.bonus;
  configure(o: SimOptions) {
    const st = this.st;
    if (o.sprintBonus !== undefined) this.sprintBonus = o.sprintBonus;
    this.shardsFree = !!o.shardsFree;
    st.wpn = newWeapon(o.weapon ?? null, o.weaponFromStage ?? 0);
    if (o.weaponState) {
      const cap = o.armsBoost?.charges ?? WEAPON.charges, cdCap = o.armsBoost?.cooldown ?? WEAPON.cooldown;
      st.wpn.charges = Math.max(0, Math.min(cap, Math.round(o.weaponState.charges)));
      st.wpn.cd = Math.max(0, Math.min(cdCap, o.weaponState.cd));
      if (st.wpn.charges === 0 && st.wpn.cd <= 0) st.wpn.charges = cap;
      if (st.wpn.cd > 0) st.wpn.charges = 0;
    }
    if (o.armsBoost && st.wpn.id) {
      st.wpn.max = o.armsBoost.charges;
      st.wpn.cdLen = o.armsBoost.cooldown;
      if (!o.weaponState) st.wpn.charges = st.wpn.max;
      st.wpn.cd = Math.min(st.wpn.cd, st.wpn.cdLen);
    }
    if (o.bosses && o.bosses.length) {
      const start = Math.max(0, Math.min(o.bosses.length - 1, o.bossStart ?? 0));
      st.duel = { queue: [...o.bosses], index: start, end: o.singleDuel ? start + 1 : o.bosses.length, timer: DUEL.enterDelay, boss: null, last: "", armed: o.duelStage === undefined };
      this.duelStage = o.duelStage ?? 0;
      if (o.standStart) {
        // no run: the two of them, face to face, from the first frame
        st.duel.timer = 0;
        st.standX = st.player.x;
      }
    }
    this.epilogueOpt = o.epilogue ?? null;
    this.cfg = { fight: !!o.fight, stand: !!o.stand, wind: !!o.wind, pickups: o.pickups ?? [], stops: o.stops ?? [], standStart: !!o.standStart };
    if (o.wind) st.wind = { next: 7, warn: 0, gust: 0 };
    if (o.weapon === "obsidian-shards") st.shards = { phase: "orbit", t: 0, x: st.player.x, y: st.player.y, target: null, tx: 0, ty: 0, volley: 0, hit: false };
    if (o.runArms?.length) {
      st.fightArms = o.runArms.map((id) => newWeapon(id, 0));
      st.wpn = st.fightArms.find((w) => w.id === "chain-kunai") ?? st.fightArms[0];
      if (o.runArms.includes("obsidian-shards")) st.shards = { phase: "orbit", t: 0, x: st.player.x, y: st.player.y, target: null, tx: 0, ty: 0, volley: 0, hit: false };
    }
    if (o.fightArms?.length) {
      st.fightArms = o.fightArms.map((id) => newWeapon(id, 0));
      st.wpn = st.fightArms.find((w) => w.id === "chain-kunai") ?? st.fightArms[0];
      // the obsidian shards circle over his head, as they do wherever he carries them
      if (o.fightArms.includes("obsidian-shards")) st.shards = { phase: "orbit", t: 0, x: st.player.x, y: st.player.y, target: null, tx: 0, ty: 0, volley: 0, hit: false };
    }
    if (o.horde) {
      // every weapon he carries, each with its own charges and cooldown (the run's rules, WEAPON.charges / cooldown)
      const arms = o.horde.arms.map((id) => newWeapon(id, 0));
      st.horde = newHorde(o.horde.seed, arms, st.player.x);
      // the weapon state the drawing reads (the chain in flight) is the chain kunai's, when he has it
      st.wpn = arms.find((w) => w.id === "chain-kunai") ?? arms[0] ?? newWeapon();
      st.shards = arms.some((w) => w.id === "obsidian-shards") ? { phase: "orbit", t: 0, x: st.player.x, y: st.player.y, target: null, tx: 0, ty: 0, volley: 0, hit: false } : null;
      st.php = HORDE.kageHp;
      st.face = 1;
    }
  }
  private cfg: SimCfg = { fight: false, stand: false, wind: false, pickups: [], stops: [] };

  /** A fighting-game fight: the fight runs everything; the samurai and the boss just mirror it. */
  private stepFightMode(inp: SimInput) {
    const st = this.st, p = st.player, f = st.fight!, d = st.duel!, b = d.boss!;
    st.t += STEP;
    st.speed = 0;
    st.boost = 0;
    stepFight(f, inp, STEP, {
      groundAt: (x) => this.groundAt(x),
      emit: (e) => this.emit(e),
      useCharge: (chainFree = true) => {
        // a weapon from the row (the Gravekeeper): that one goes in his hand first
        if (st.fightArms && inp.arm !== undefined && inp.arm >= 0 && inp.arm < st.fightArms.length) st.wpn = st.fightArms[inp.arm];
        const w = st.wpn;
        const chainy = w.id === "chain-kunai" || w.id === "kusarigama";
        if (!w.id || w.charges <= 0 || w.lock > 0 || (chainy && !chainFree)) return null;
        if (!st.fightArms && w.id !== "chain-kunai") return null;
        w.charges--;
        w.lock = WEAPON.lockout;
        if (w.charges <= 0) {
          w.charges = 0;
          w.cd = WEAPON.cooldown;
        }
        this.emit({ type: "weapon", kind: w.id, charges: w.charges });
        return w.id;
      },
    });
    const k = f.k, n = f.n;
    p.x = k.x;
    p.y = this.groundAt(k.x) - k.air;
    p.vy = 0;
    p.grounded = k.air === 0;
    st.face = k.face;
    b.rel = n.x - k.x;
    b.air = n.air;
    b.facing = n.face;
    b.hp = (n.hp / (st.fight!.nMax || FIGHT.hp)) * b.max;
    b.t += STEP;
    st.php = Math.ceil((k.hp / FIGHT.hp) * DUEL.playerHp);
    if (f.phase === "won" && f.sx) {
      // the sensei: the field holds just as it is (no walk-off, no camera change); the ending pages take over
      if (f.pt >= 1.2 && !st.complete) {
        b.hp = 0;
        st.complete = true;
        this.emit({ type: "complete" });
      }
    } else if (f.phase === "won" && f.pt >= 1.4) {
      // she is down for good: the duel's own ending takes over (defeat, outro, level complete)
      st.fight = null;
      st.standX = p.x;
      b.hp = 0;
      this.setBossMode(b, "defeat");
    } else if (f.phase === "ko" && f.pt >= 1.2) {
      st.fight = null;
      this.die("boss");
    }
  }

  // ───────────────────────────── Level 8: the ghost army
  /** which of his weapons is striking right now (the damage it deals the ghosts) */
  private hordeSrc = "proj";

  /**
   * He stands where he is, facing right, and fights: one katana cut per press (a press during a cut is remembered
   * for a moment), any of his weapons from the row, the army stepped around him. His weapons are the run's own
   * systems (knives, shuriken, chain kunai, shards), aimed at the ghosts through stand-in enemy records.
   */
  private stepHordeMode(inp: SimInput) {
    const st = this.st, p = st.player, h = st.horde!;
    const dt = STEP;
    st.t += dt;
    st.speed = 0;
    st.boost = 0;
    st.face = 1;
    if (st.complete) {
      p.slashT = -1;
      return;
    }
    if (st.pinv > 0) st.pinv = Math.max(0, st.pinv - dt);
    tickArms(h, dt, (w) => this.emit({ type: "weaponReady", kind: w.id! }));
    // the katana: one cut per press
    if (inp.slash) h.buffered = HORDE.buffer;
    else if (h.buffered >= 0) h.buffered -= dt;
    this.slashedNow = false;
    if (h.buffered >= 0 && p.slashCd <= 0) {
      h.buffered = -1;
      p.slashT = 0;
      p.slashHit = false;
      p.slashCd = SLASH.cooldown;
      p.slashN++;
      this.slashedNow = true;
      st.lastSlash = st.t;
      this.emit({ type: "slash", n: p.slashN });
    }
    if (p.slashT >= 0) p.slashT += dt;
    p.slashCd -= dt;
    // stand-ins for the ghosts, so the weapons find, fly at and strike them exactly as they do the run's enemies
    st.enemies = h.ghosts.filter(ghostAlive).map((g) => this.ghostProxy(g));
    // a weapon from the row
    if (inp.arm !== undefined && inp.arm >= 0 && inp.arm < h.arms.length) {
      const keep = st.wpn;
      st.wpn = h.arms[inp.arm];
      if (this.weaponReady) this.useWeapon();
      // the chain kunai keeps the drawn weapon state; any other weapon hands it back
      if (st.wpn.id !== "chain-kunai") st.wpn = keep;
    }
    this.hordeSrc = "proj";
    this.stepProjectiles(dt);
    this.hordeSrc = "chain";
    this.stepAction(dt);
    this.hordeSrc = "shards";
    if (st.shards && st.shards.phase !== "orbit") this.stepShards(dt);
    this.hordeSrc = "proj";
    st.enemies = [];
    st.projs = st.projs.filter((q) => !((q.kind === "pknife" || q.kind === "pstar") && q.stuck) && q.t >= 0);
    const cutting = p.slashT >= SLASH.activeFrom && p.slashT <= SLASH.activeTo ? p.slashN : -1;
    if (p.slashT >= SLASH.duration) p.slashT = -1;
    const done = stepHorde(h, {
      px: p.x,
      cutting,
      strikeKage: (g) => this.ghostStrikes(g),
      slain: (g) => this.ghostSlain(g, false),
      emit: (e) => this.emit(e),
    }, dt);
    if (done && p.alive && !st.complete) {
      st.complete = true;
      this.emit({ type: "complete" });
    }
  }

  /** a ghost as the run's weapons see an enemy */
  private ghostProxy(g: Ghost): EnemyState {
    return { id: g.id, kind: "sword", x: g.x, y: this.st.player.y, minX: g.x, phase: "advance", t: 0, thrown: 0, aggression: 1, deadT: 0, aim: null, hp: g.hp };
  }

  /** one of his weapons has struck a ghost (through its stand-in) */
  private hordeWeaponHit(e: EnemyState, dmg: number) {
    const h = this.st.horde!;
    const g = h.ghosts.find((z) => z.id === e.id);
    if (!g || !ghostAlive(g)) return;
    const by = this.hordeSrc;
    const d = by === "shards" ? Math.max(dmg, HORDE.dmg.shards) : (HORDE.dmg[by] ?? 1);
    if (hurtGhost(g, d, by, (ev) => this.emit(ev))) {
      e.phase = "dead";
      this.ghostSlain(g, true);
    } else e.hp = g.hp;
  }

  /** a ghost cut down: the kill counts like any other (score, combo) */
  private ghostSlain(g: Ghost, byWeapon: boolean) {
    const st = this.st;
    st.horde!.slain++;
    if (!byWeapon) st.player.slashHit = true;
    st.kills++;
    st.combo++;
    st.bestCombo = Math.max(st.bestCombo, st.combo);
    const points = Math.round(SCORE.kill * SCORE.multiplier(st.combo - 1));
    st.points += points;
    this.emit({ type: "kill", x: g.x, y: st.player.y, kind: "sword", points, combo: st.combo, katana: !byWeapon });
  }

  /** a ghost's blow reaches him: it hurts unless he is still reeling from the last one */
  private ghostStrikes(g: Ghost) {
    const st = this.st, p = st.player, h = st.horde!;
    if (!p.alive || st.complete || st.pinv > 0) return;
    const dmg = GHOST[g.type].dmg;
    st.php = Math.max(0, st.php - dmg);
    st.pinv = HORDE.inv;
    st.combo = 0;
    h.hurt = 0;
    this.emit({ type: "phurt", hp: st.php });
    if (st.php <= 0) this.die("cut");
  }

  /** a standing duel is on: he has stopped (or is stopping) to face her */
  get standing() {
    return this.cfg.stand && this.st.standX !== undefined;
  }

  /** the panels of a stop have closed: he walks on */
  releaseRest(i: number) {
    this.st.restGo = i;
  }

  /** Can the secondary weapon be used right now? */
  get weaponReady() {
    const w = this.st.wpn;
    // the obsidian shards in the volcano: always ready (no charges, no cooldown); anywhere else like any weapon
    if (w.id === "obsidian-shards" && this.shardsFree) return true;
    if (w.id === "obsidian-shards") return this.st.stage >= w.fromStage && w.charges > 0 && w.lock <= 0;
    return !!w.id && this.st.stage >= w.fromStage && w.charges > 0 && w.lock <= 0 && !this.st.player.act && !w.chain;
  }

  clone(): Sim {
    const c = new Sim(this.course, 0, 0, null, cloneState(this.st));
    c.emitEvents = false;
    c.cfg = this.cfg;
    c.sprintBonus = this.sprintBonus;
    c.shardsFree = this.shardsFree;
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
    if (st.safeT) st.safeT = Math.max(0, st.safeT - STEP);
    if (st.horde) return this.stepHordeMode(inp);
    // the weapon cooldown runs on simulation time (pauses with the game, frame-rate independent)
    this.tickWeapon(STEP);
    if (st.fightArms) for (const w of st.fightArms) if (w !== st.wpn) {
      if (w.lock > 0) w.lock = Math.max(0, w.lock - STEP);
      if (w.cd > 0) {
        w.cd = Math.max(0, w.cd - STEP);
        if (w.cd === 0) w.charges = WEAPON.charges;
      }
    }
    if (st.fight) return this.stepFightMode(inp);
    if (st.complete || st.epi) inp = { jump: false, slash: false };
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
    // (the endless run: a weapon from the row goes in his hand and is used; the chains keep it, others hand it back)
    if (st.fightArms && !st.fight && inp.arm !== undefined && inp.arm >= 0 && inp.arm < st.fightArms.length) {
      const keep = st.wpn;
      st.wpn = st.fightArms[inp.arm];
      if (this.weaponReady) this.useWeapon();
      if (st.wpn.id !== "chain-kunai" && st.wpn.id !== "kusarigama") st.wpn = keep;
    } else if (inp.throw && this.weaponReady) this.useWeapon();
    if (this.standing) {
      // standing duel: the sprint button is a dodge (on the press)
      if (inp.sprint && !st.sprintHeld && p.alive && !st.complete) {
        st.lastDodge = st.t;
        this.emit({ type: "dodgeStep" });
      }
      st.sprintHeld = !!inp.sprint;
      inp = { ...inp, sprint: false };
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
      st.speed = chunk.speed * (1 + this.sprintBonus * st.boost);
      this.stepRest(dt);
      if (st.epi) {
        // spent: he slows from a run to a heavy walk, then comes to a stop in front of the sensei
        const e = st.epi;
        st.boost = 0;
        const left = e.stop - p.x;
        // (keepWalking: no stop; the walk goes on and the level ends on time while he is still walking)
        const target = this.epilogueOpt?.keepWalking ? 82 : left > 140 ? 82 : Math.max(0, 82 * (left / 140));
        const prev = this.walkV ?? chunk.speed;
        this.walkV = prev + (target - prev) * Math.min(1, dt * 1.6);
        if (left <= 1 && !this.epilogueOpt?.keepWalking) this.walkV = 0;
        st.speed = this.walkV;
        if (this.epilogueOpt?.keepWalking) {
          if (p.x >= e.stop - 1 && !st.complete) {
            st.complete = true;
            this.emit({ type: "complete" });
          }
        } else if (this.walkV < 2 && left < 6) {
          e.held += dt;
          if (e.held >= e.holdSec && !st.complete) {
            st.complete = true;
            this.emit({ type: "complete" });
          }
        }
      }
      if (st.standX !== undefined) {
        // she has appeared: he brakes to a stop where he will face her (and stays there)
        st.boost = 0;
        const left = st.standX - p.x;
        const v = left <= 0.5 ? 0 : Math.min(chunk.speed, Math.sqrt(2 * 420 * left));
        if (v === 0 && !st.stood) {
          st.stood = true;
          this.emit({ type: "duelStop" });
        }
        st.speed = v;
      }
      st.sprintBonus += ((st.speed * dt) / UNITS_PER_METRE) * st.boost;
      if (chunk.stage > st.stage) {
        st.stage = chunk.stage;
        st.stagesCleared++;
        this.emit({ type: "stage", stage: chunk.stage });
      }
    }

    this.stepFloats(dt);
    this.stepPlayer(dt);
    if (!p.alive) return;
    if (st.wind) this.stepWind(dt);
    if (!st.complete && !st.epi && this.course.finishX !== undefined && p.x >= this.course.finishX) {
      if (this.epilogueOpt) {
        // the road ends in a walk to someone waiting (the sensei), then the level completes
        const e = this.epilogueOpt;
        st.epi = { x0: p.x, stop: p.x + 82 * e.walkSec, held: 0, walkSec: e.walkSec, holdSec: e.holdSec };
        this.emit({ type: "epilogue", x: p.x, stop: st.epi.stop });
      } else {
        st.complete = true;
        this.emit({ type: "complete" });
      }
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
    if (st.shards && st.shards.phase !== "orbit") this.stepShards(dt);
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
    // standing on a drifting rock: he rides it
    const onF = p.grounded ? (this.st.onFloat ?? -1) : -1;
    if (onF >= 0) p.x += this.floatPoseOf(onF).vx * dt;

    const s = this.surface(p.x, BODY.halfW * 0.6);
    if (p.grounded) {
      // (a rock may sink or drop away under him: it is followed further down than a slope would be)
      if (s && s.y >= p.y - PHYS.stepUp && s.y <= p.y + (s.fi >= 0 ? PHYS.snapDown + 10 : PHYS.snapDown)) {
        p.y = s.y;
        p.groundId = s.id;
        this.st.onFloat = s.fi;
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
        this.st.onFloat = -1;
      }
    } else if (p.vy >= 0 && s && prevY <= s.y + (p.vy > 0 ? PHYS.mantle : PHYS.ledgeCatch) && p.y >= s.y) {
      const leap = s.id !== p.takeoffId && (s.fi >= 0 || this.gapBetween(p.takeoffId, s.id));
      p.landImpact = p.vy;
      p.y = s.y;
      p.vy = 0;
      p.grounded = true;
      p.groundT = 0;
      p.groundId = s.id;
      this.st.onFloat = s.fi;
      if (s.fi >= 0) {
        const q = this.floatPoseOf(s.fi);
        landOnFloat(this.course.floats[s.fi], this.st.floats![s.fi], Math.max(-1, Math.min(1, (p.x - q.cx) / q.half)), p.landImpact);
        this.emit({ type: "floatLand", i: s.fi, impact: p.landImpact });
      }
      if (leap) this.st.points += SCORE.leap;
      this.emit({ type: "land", x: p.x, y: p.y, impact: p.landImpact, leap });
    }

    // running into a cliff face
    const fx = p.x + BODY.halfW;
    const q = course.at(fx);
    if (q) {
      const top = topAt(q, fx);
      // (falling onto a ledge's lip: within the mantle he scrambles up once he is over it, see above)
      const tol = p.grounded ? PHYS.stepUp : p.vy > 0 ? PHYS.mantle : PHYS.ledgeCatch;
      if (top < p.y - tol) {
        // deep in a chasm, hitting the far cliff is just part of the fall
        if (!p.grounded && p.vy > 0 && p.y > p.lastGroundY + 30) {
          p.x -= 2;
          return this.die("fall");
        }
        return this.die("wall");
      }
    }

    // a rock's side: too low to land, he is stopped against it and drops down its face (no death: the fall is)
    const fl = course.floats;
    if (fl.length && !p.grounded) {
      for (let i = 0; i < fl.length; i++) {
        if (Math.abs(fl[i].x - p.x) > 900) continue;
        const q = this.floatPoseOf(i), hw = q.half * Math.cos(q.a);
        const lx = q.cx - hw, yl = q.cy - Math.tan(q.a) * hw;
        if (p.x + BODY.halfW > lx && p.x - BODY.halfW < lx + 24 && p.y > yl + PHYS.mantle && p.y < yl + floatDepth(fl[i])) {
          p.x = lx - BODY.halfW;
        }
      }
    }

    // into the abyss
    if (!p.grounded && p.vy > 0) {
      let floor = course.floorBelow(p.x - 400, p.x + 400);
      if (fl.length) {
        for (let i = 0; i < fl.length; i++) if (Math.abs(fl[i].x - p.x) < 700) floor = Math.max(floor, this.floatPoseOf(i).cy);
        if (floor === -Infinity) floor = p.lastGroundY;
      }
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
      const f = st.face;
      const hx0 = f > 0 ? p.x + SLASH.x0 : p.x - SLASH.x1, hx1 = f > 0 ? p.x + SLASH.x1 : p.x - SLASH.x0;
      const hy0 = p.y + SLASH.yTop, hy1 = p.y + (p.grounded ? SLASH.yBottom : SLASH.yBottomAir);
      for (const e of st.enemies) {
        if (e.phase === "dead") continue;
        const B = Sim.bodyOf(e);
        const ey = e.y - (e.air ?? 0);
        if (e.x + B.halfW < hx0 || e.x - B.halfW > hx1) continue;
        if (ey < hy0 || ey - B.height > hy1) continue;
        // (a rock creature takes one blow per cut)
        if (e.hitBy === p.slashN) continue;
        this.kill(e);
      }
      // boulders and stones thrown at him: the katana cuts them out of the air
      for (const q of st.projs) {
        if ((q.kind !== "boulder" && q.kind !== "pebble" && q.kind !== "rock") || q.t < 0) continue;
        const r = q.r ?? 8;
        if (q.x + r < hx0 || q.x - r > hx1 || q.y + r < hy0 || q.y - r > hy1) continue;
        q.t = -1;
        st.points += SCORE.dodge;
        this.emit({ type: "shatter", x: q.x, y: q.y, r });
      }
      const b = this.targetBoss();
      const r = b ? b.rel * f : 0;
      const reachOpen = b && b.mode === "open" && b.openHits === 0 && r > -30 && r < DUEL.openReach && !p.slashHit;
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

  /** a creature's body box (people share one; the rock creatures have their own) */
  static bodyOf(e: EnemyState) {
    if (e.kind === "colossus" && e.giant) return { halfW: ROCK_BODY.colossus.halfW * Math.sqrt(e.giant), height: ROCK_BODY.colossus.height * e.giant };
    return e.kind === "colossus" ? ROCK_BODY.colossus : e.kind === "crawler" ? ROCK_BODY.crawler : ENEMY_BODY;
  }

  private kill(e: EnemyState, byKnife = false, dmg = 1) {
    const st = this.st;
    if (st.horde) return this.hordeWeaponHit(e, dmg);
    if (!byKnife) e.hitBy = st.player.slashN;
    if (e.kind === "colossus" && (e.hp ?? ROCKS.colossus.hp) > dmg) {
      // not yet: it reels back, and whatever it was preparing breaks apart
      const C = ROCKS.colossus;
      e.hp = (e.hp ?? C.hp) - dmg;
      e.stag = C.stagger;
      e.atk = undefined;
      e.left = 0;
      this.setPhase(e, "recover");
      const plat = this.course.at(e.x);
      const nx = plat ? Math.min(plat.x1 - 30, e.x + C.knock / (e.giant ?? 1)) : e.x;
      if (nx > e.x) {
        e.x = nx;
        e.y = topAt(plat!, nx);
      }
      if (!byKnife) st.player.slashHit = true;
      st.hitstop = SLASH.hitstop;
      this.emit({ type: "ehit", x: e.x, y: e.y, kind: e.kind, hp: e.hp });
      return;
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
    this.emit({ type: "kill", x: e.x, y: e.y, kind: e.kind, points, combo: st.combo, katana: !byKnife });
  }

  // ───────────────────────────── enemies
  private duelStage = 0;
  private walkV: number | null = null;
  /** pace through a quiet stretch (eases down to a walk, then back up to the run) */
  private restV: number | null = null;

  /**
   * Quiet stretches: on stepping onto one he eases into a walk and the app shows its thought; at the
   * far end he breaks back into a run. Nobody attacks while he is in one.
   */
  private stepRest(dt: number) {
    const st = this.st, p = st.player;
    // a stop he has begun keeps him until its panels have closed, even if the slow-down carries him past its end
    const held = st.rest >= 0 && this.cfg.stops.includes(st.rest) && st.restGo !== st.rest ? this.course.rests.find((z) => z.i === st.rest) : undefined;
    const r = held ?? this.course.rests.find((z) => p.x >= z.x0 + 40 && p.x < z.x1 - 90);
    // once a stop's panels have closed, the stretch is over for him: he picks the pace straight back up
    if (r && r.i > st.restDone && st.restGo !== r.i) {
      if (st.rest !== r.i) {
        st.rest = r.i;
        st.restT = 0;
        this.emit({ type: "rest", i: r.i });
      }
      st.restT = (st.restT ?? 0) + dt;
      st.boost = 0;
      // he has slowed to a walk (about a second and a half in, plus a beat of walking)
      if (st.restCue !== r.i && st.restT >= Sim.CUE_AT) {
        st.restCue = r.i;
        this.emit({ type: "restCue", i: r.i });
      }
      // a weapon lying on the path: taken as he walks over it
      const pk = this.cfg.pickups.find((q) => q.i === r.i);
      if (pk && (st.picked ?? -1) < r.i && p.x >= (r.x0 + r.x1) / 2) {
        st.picked = r.i;
        st.wpn = newWeapon(pk.weapon, 0);
        if (pk.weapon === "obsidian-shards") st.shards = { phase: "orbit", t: 0, x: p.x, y: p.y, target: null, tx: 0, ty: 0, volley: 0, hit: false };
        this.emit({ type: "pickup", weapon: pk.weapon, x: p.x, y: p.y });
      }
      // some stops bring him to a standstill until their panels have closed
      const halt = this.cfg.stops.includes(r.i) && st.restGo !== r.i && st.restT >= Sim.STOP_AT;
      const prev = this.restV ?? st.speed;
      // a gentle slow-down (about a second and a half), not a sudden stop
      this.restV = prev + ((halt ? 0 : REST_WALK) - prev) * Math.min(1, dt * (halt ? 1.4 : 1.8));
      if (halt && this.restV < 3) {
        if (st.restHalt !== r.i) {
          st.restHalt = r.i;
          this.emit({ type: "restHalt", i: r.i });
        }
        this.restV = 0;
      }
      st.speed = this.restV;
      return;
    }
    if (st.rest >= 0) {
      st.restDone = st.rest;
      this.emit({ type: "restEnd", i: st.rest });
      st.rest = -1;
    }
    if (this.restV !== null) {
      // pick the pace back up
      this.restV += (st.speed - this.restV) * Math.min(1, dt * 1.6);
      if (Math.abs(st.speed - this.restV) < 2) this.restV = null;
      else st.speed = this.restV;
    }
  }
  private epilogueOpt: { walkSec: number; holdSec: number; keepWalking?: boolean } | null = null;
  /** seconds into a stopping stretch at which he begins to come to a standstill */
  static STOP_AT = 4.2;
  /** seconds into a stretch by which he is walking (the panels of a walking stop open then) */
  static CUE_AT = 2.0;

  /** Mountain wind: a warning, then a gust against him; it only pushes in the air, over safe ground. */
  private stepWind(dt: number) {
    const st = this.st, w = st.wind!, p = st.player;
    const quiet = st.rest >= 0 || st.standX !== undefined || !!st.duel?.armed || !!st.epi || st.complete;
    if (w.gust > 0) {
      w.gust = Math.max(0, w.gust - dt);
      if (!p.grounded && !quiet && this.windSafe()) {
        // strongest mid-gust, easing in and out
        const k = Math.sin(Math.PI * (1 - w.gust / WIND.gust));
        p.x -= WIND.push * k * dt;
      }
      return;
    }
    if (w.warn > 0) {
      w.warn = Math.max(0, w.warn - dt);
      if (w.warn === 0) {
        w.gust = WIND.gust;
        this.emit({ type: "gust", bites: this.windSafe() });
      }
      return;
    }
    if (quiet) return;
    w.next -= dt;
    if (w.next <= 0) {
      const h = Math.abs(Math.sin(st.t * 12.9898) * 43758.5453) % 1;
      w.next = WIND.every[0] + (WIND.every[1] - WIND.every[0]) * h;
      w.warn = WIND.warn;
      this.emit({ type: "gustWarn" });
    }
  }

  /** nothing just ahead that a shortened jump could turn deadly: no gap, rock or opponent */
  private windSafe() {
    const st = this.st, x0 = st.player.x - 30, x1 = st.player.x + WIND.clear;
    for (let x = x0; x <= x1; x += 22) if (!this.course.at(x)) return false;
    for (const o of this.course.obstacles) if (o.x > x0 && o.x < x1) return false;
    for (const e of st.enemies) if (e.phase !== "dead" && e.x > x0 && e.x < x1 + 200) return false;
    return true;
  }
  private spawnEnemies() {
    const st = this.st;
    // once the duel has begun (or he is walking on after it), no more opponents arrive
    if ((st.duel && st.duel.armed) || st.epi) return;
    const reach = st.player.x + 1100;
    for (const spec of this.course.enemies) {
      if (spec.id <= st.spawnedTo) continue;
      if (spec.x > reach) break;
      st.spawnedTo = spec.id;
      const plat = this.course.at(spec.x);
      if (!plat) continue;
      st.enemies.push({
        id: spec.id, kind: spec.kind, x: spec.x, y: topAt(plat, spec.x), minX: plat.x0 + 24,
        phase: "idle", t: 0, thrown: 0, aggression: spec.aggression, pace: spec.pace, ...(spec.look ? { look: spec.look } : {}), deadT: 0, aim: null,
        ...(spec.kind === "colossus" ? { hp: ROCKS.colossus.hp, ...(spec.giant ? { giant: spec.giant } : {}) } : spec.kind === "crawler" ? { hp: 1, air: 0, vy: 0 } : {}),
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
      if (this.calm || st.rest >= 0) {
        // close by (or already attacking): stand down for good, so nothing strikes the moment the panel
        // goes; further ahead: just wait, and fight normally once the story has finished
        if (!e.calmed && (e.phase !== "idle" || dx < 700)) {
          e.calmed = true;
          e.aim = null;
          if (e.phase !== "idle") this.setPhase(e, "done");
        }
        continue;
      }
      if (e.calmed) continue;
      if (e.kind === "sword") {
        const S = ENEMY.sword;
        if (e.phase === "idle" && dx < S.notice) this.setPhase(e, "advance");
        if (e.phase === "advance") {
          const nx = Math.max(e.minX, e.x - S.walk * (e.pace ?? 1) * dt);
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
          this.spawnProj("knife", e.x - 20, e.y + K.handY, -K.speed * Math.min(1.35, e.pace ?? 1), 0, { from: e.id });
          e.thrown++;
          this.setPhase(e, "recover");
        } else if (e.phase === "recover" && e.t >= K.recover) {
          this.setPhase(e, dx > 330 ? "windup" : "done");
        }
        if (this.touches(e)) return this.die("contact");
      } else if (e.kind === "colossus") {
        this.stepColossus(e, dx, dt);
        if (!p.alive) return;
        if (this.touches(e)) return this.die("contact");
      } else if (e.kind === "crawler") {
        this.stepCrawler(e, dx, dt);
        if (!p.alive) return;
        if (this.touches(e)) return this.die("contact");
      } else if (e.kind === "archer") {
        // an archer. Above him (on a tower or ridge): arrows arc down and stick in the path ahead, burning a
        // moment (a hazard to jump) where the ground is clear, otherwise just warning shots. On his level: the
        // first arrow flies high, the second low (both miss), only the third is true, and that one only when
        // he is standing with room to react. Never into a jump.
        const A = ENEMY.archer;
        const draw = (A.draw[0] + (A.draw[1] - A.draw[0]) * ((e.id * 0.618) % 1)) * e.aggression * (e.thrown > 0 ? 0.5 : 1);
        const level = Math.abs(p.y - e.y) < 26;
        if ((e.phase === "idle" && dx < (level ? A.triggerLevel : A.triggerAt) && dx > A.minDx) || (e.phase === "recover" && e.t >= A.again && e.thrown < A.shots && dx > A.minDx)) {
          this.setPhase(e, "windup");
          this.emit({ type: "windup", kind: "archer", x: e.x, y: e.y });
        } else if (e.phase === "windup" && e.t >= draw && dx > A.minDx) {
          const hx = e.x - 24, hy = e.y + A.handY;
          let fired = false;
          if (level) {
            // finding his range: high, then (if there is time) low, then true
            const miss = e.thrown === 0 ? "high" : e.thrown === 1 && dx > A.lowIf && !e.lowDone ? "low" : null;
            if (miss) {
              this.spawnProj("arrow", hx, miss === "high" ? hy - A.missHigh : e.y - A.missLow, -A.speed, 0, { harmless: true });
              if (miss === "low") e.lowDone = true;
              fired = true;
            } else if (p.grounded && dx > A.releaseDx) {
              this.spawnProj("arrow", hx, hy, -A.speed, 0);
              fired = true;
            }
          } else if (e.y < p.y) {
            // from above: down into the path ahead of him
            const a = this.aimDrop(e);
            this.spawnProj("arrow", hx, hy, a.vx, a.vy, { arc: true, harmless: !a.hazard });
            fired = true;
          }
          if (fired) {
            e.thrown++;
            this.setPhase(e, "recover");
          }
        } else if (e.phase === "recover" && e.t >= A.again && (e.thrown >= A.shots || dx <= A.minDx)) this.setPhase(e, "done");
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
    const B = Sim.bodyOf(e);
    const ey = e.y - (e.air ?? 0);
    return (
      Math.abs(e.x - p.x) < B.halfW + BODY.halfW - 2 &&
      p.y > ey - B.height + 4 &&
      p.y - BODY.height < ey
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
  /**
   * An arrow from above, coming down in the path well ahead of where the samurai will be (he sees it land
   * before he gets there). It is a hazard only where the ground there is flat and clear (no gap, rock,
   * opponent or edge he would be jumping from); anywhere else it is a warning shot.
   */
  private aimDrop(e: EnemyState) {
    const A = ENEMY.archer;
    const p = this.st.player;
    const T = A.flight;
    const x0 = e.x - 24, y0 = e.y + A.handY;
    const at = (xl: number, hazard: boolean) => {
      const s = this.course.support(xl, 0);
      const y = s ? s.y : p.y;
      return { vx: (xl - x0) / T, vy: (y - y0 - 0.5 * A.gravity * T * T) / T, hazard };
    };
    // where he will be when it lands, plus room to see it and jump it; the first safe spot from there on
    const base = p.x + this.st.speed * T + A.ahead;
    for (let k = 0; k < 12; k++) {
      const xl = base - 50 + k * 20;
      if (xl > e.x - 60) break;
      if (this.safeSpike(xl)) return at(xl, true);
    }
    return at(Math.min(base, e.x - 60), false);
  }

  /** Could a burning arrow stand at x without making the path unfair? Flat, solid, nothing else around it. */
  private safeSpike(x: number) {
    const s = this.course.support(x, 0);
    if (!s) return false;
    // solid all the way round (a gentle slope is fine; no gap, step or edge)
    let prev = s.y;
    for (const d of [-70, -35, 35, 70, 105, 140]) {
      const t = this.course.support(x + d, 0);
      if (!t) return false;
      if (Math.abs(t.y - (d < 0 ? s.y : prev)) > 16) return false;
      if (d > 0) prev = t.y;
    }
    for (const o of this.course.obstacles) if (o.x > x - 90 && o.x < x + 150) return false;
    for (const q of this.st.enemies) if (q.phase !== "dead" && q.x > x - 100 && q.x < x + 180) return false;
    for (const q of this.st.projs) if (q.kind === "arrow" && q.burn && Math.abs(q.x - x) < 160) return false;
    return true;
  }

  private spawnProj(kind: "knife" | "star" | "arrow", x: number, y: number, vx: number, vy: number, o: Partial<ProjState> = {}) {
    const st = this.st;
    st.projs.push({ id: st.projId++, kind, x, y, vx, vy, stuck: false, passed: false, rot: 0, t: 0, ...o });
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
        if (Math.abs(q.x - p.x) > (q.kind === "pknife" ? WEAPON.knives.range : WEAPON.shuriken.range)) q.stuck = true;
        continue;
      }
      if (this.calm || st.rest >= 0) q.calmed = true;
      if (q.kind === "arrow") {
        const A = ENEMY.archer;
        if (!q.stuck) {
          // a gust catches arrows in flight and carries them off past him
          const w = st.wind;
          if (w && w.gust > 0 && !q.calmed) {
            if (!q.blown) {
              q.blown = true;
              q.harmless = true;
              q.arc = true;
              q.vy = Math.min(q.vy, -120);
            }
            q.vx -= A.blowX * dt;
          }
          if (q.arc) q.vy += A.gravity * dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          if (q.arc) {
            const plat = this.course.at(q.x);
            if (plat && q.y >= topAt(plat, q.x) && q.vy > 0) {
              q.y = topAt(plat, q.x);
              q.stuck = true;
              q.burn = q.harmless ? 0 : A.burn;
              this.emit({ type: "stuck", x: q.x, y: q.y });
            }
          } else {
            const K = PROJ.arrow;
            if (!q.harmless && !q.calmed && q.x + K.halfW > bx0 && q.x - K.halfW < bx1 && q.y + K.halfH > by0 && q.y - K.halfH < by1) return this.die("arrow");
          }
        } else if (q.burn && q.burn > 0) {
          // stuck in the path and still burning: jump it
          q.burn = Math.max(0, q.burn - dt);
          const K = PROJ.spike;
          if (!q.calmed && q.x + K.halfW > bx0 && q.x - K.halfW < bx1 && q.y - K.h < by1 && q.y > by0) return this.die("arrow");
        }
      } else if (q.kind === "boulder" || q.kind === "pebble" || q.kind === "rock") {
        // thrown stone: boulders and pebbles fall in an arc, the barrage's rocks fly flat
        if (q.kind !== "rock") q.vy += (q.kind === "boulder" ? ROCKS.colossus.throw.gravity : 260) * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.rot += (q.kind === "boulder" ? -4 : -9) * dt;
        const r = q.r ?? 8;
        if (!q.calmed && q.x + r * 0.8 > bx0 && q.x - r * 0.8 < bx1 && q.y + r * 0.8 > by0 && q.y - r * 0.8 < by1) return this.die("boulder");
        const plat = this.course.at(q.x);
        if (plat && q.y - r * 0.3 >= topAt(plat, q.x) && q.vy >= 0) {
          q.t = -1;
          this.emit({ type: "shatter", x: q.x, y: topAt(plat, q.x), r });
        }
      } else if (q.kind === "wave") {
        // the slam's shockwave: runs along the ground at him (gaps stop it); jump it
        q.x += q.vx * dt;
        const plat = this.course.at(q.x);
        if (!plat || q.t > ROCKS.colossus.slam.range / ROCKS.colossus.slam.speed) q.t = -1;
        else {
          q.y = topAt(plat, q.x);
          const W = PROJ.wave;
          if (!q.calmed && q.x + W.halfW > bx0 && q.x - W.halfW < bx1 && p.y > q.y - W.h) return this.die("quake");
        }
      } else if (q.kind === "knife") {
        // knives fly flat along the ground
        q.x += q.vx * dt;
        const K = PROJ.knife;
        if (q.x + K.halfW > bx0 && q.x - K.halfW < bx1 && q.y + K.halfH > by0 && q.y - K.halfH < by1 && !q.calmed) return this.die(q.kind);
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
        if (q.x + r > bx0 && q.x - r < bx1 && cy + r * 0.8 > by0 && cy - r * 0.8 < by1 && !q.calmed) return this.die("star");
      }
      if (!q.passed && q.x < p.x - 40) {
        q.passed = true;
        st.points += SCORE.dodge;
        this.emit({ type: "dodge", kind: q.kind === "arrow" || q.kind === "star" ? q.kind : "knife", points: SCORE.dodge });
      }
    }
    const spent = (q: ProjState) => ((q.kind === "pknife" || q.kind === "pstar") && q.stuck) || q.t < 0;
    if (st.projs.length && (st.projs[0].x < p.x - 900 || st.projs.some(spent)))
      st.projs = st.projs.filter((q) => q.x > p.x - 900 && q.y < p.y + 2000 && !spent(q));
  }

  // ───────────────────────────── the volcano's rock creatures
  /** The Stone Colossus: rooted; varies its three attacks by range; a hit breaks off what it was preparing. */
  private stepColossus(e: EnemyState, dx: number, dt: number) {
    const C = ROCKS.colossus;
    const st = this.st, p = st.player;
    if (e.stag && e.stag > 0) {
      e.stag = Math.max(0, e.stag - dt);
      return;
    }
    if (e.phase === "idle" || (e.phase === "recover" && e.t >= C.recover)) {
      if (dx > C.notice || dx < C.closeIn) {
        if (e.phase === "recover") this.setPhase(e, "idle");
        return;
      }
      // each colossus has its own opening attack (a boulder, the barrage, or the slam once he is in range),
      // then varies: the slam from middle range, a boulder from further out
      const first = ["throw", "barrage", "slam"][e.id % 3] as "throw" | "barrage" | "slam";
      let atk: "throw" | "slam" | "barrage";
      if (!e.last) atk = first;
      else atk = dx <= C.slam.to && e.last !== "slam" ? "slam" : "throw";
      if (atk === "slam" && dx > C.slam.to) return;
      if (atk === "barrage" && dx < 420) atk = dx <= C.slam.to ? "slam" : "throw";
      e.atk = atk;
      e.last = atk;
      e.left = atk === "barrage" ? C.barrage.n : 0;
      this.setPhase(e, "windup");
      this.emit({ type: "windup", kind: "colossus", x: e.x, y: e.y });
      return;
    }
    if (e.phase === "windup") {
      const wind = (e.atk === "throw" ? C.throw.windup : e.atk === "slam" ? C.slam.windup : C.barrage.windup) * e.aggression;
      if (e.t < wind) return;
      if (e.atk === "throw") {
        // the boulder torn from its shoulder, thrown to meet him at chest height where he will be
        const T = C.throw;
        const g = e.giant ?? 1;
        const x0 = e.x - 26 * g, y0 = e.y + T.handY * g;
        const tx = p.x + st.speed * T.flight;
        const plat = this.course.at(tx);
        const ty = (plat ? topAt(plat, tx) : p.y) + T.chestY;
        const vx = (tx - x0) / T.flight;
        const vy = (ty - y0 - 0.5 * T.gravity * T.flight * T.flight) / T.flight;
        st.projs.push({ id: st.projId++, kind: "boulder", x: x0, y: y0, vx, vy, stuck: false, passed: false, rot: 0, t: 0, r: T.r });
        this.emit({ type: "rthrow", kind: "boulder", x: x0, y: y0 });
        this.setPhase(e, "recover");
      } else if (e.atk === "slam") {
        const S = C.slam;
        st.projs.push({ id: st.projId++, kind: "wave", x: e.x - 40 * (e.giant ?? 1), y: e.y, vx: -S.speed, vy: 0, stuck: false, passed: false, rot: 0, t: 0 });
        this.emit({ type: "slam", x: e.x - 30, y: e.y });
        this.setPhase(e, "recover");
      } else {
        // the barrage: the floating rocks loosed one after another, at different heights
        this.setPhase(e, "strike");
      }
      return;
    }
    if (e.phase === "strike" && e.atk === "barrage") {
      const B = C.barrage;
      const i = B.n - (e.left ?? 0);
      if ((e.left ?? 0) > 0 && e.t >= i * B.gap) {
        const h = B.heights[i % B.heights.length];
        const plat = this.course.at(p.x);
        const y = (plat ? topAt(plat, p.x) : p.y) + h;
        st.projs.push({ id: st.projId++, kind: "rock", x: e.x - 30 * (e.giant ?? 1), y, vx: -B.speed, vy: 0, stuck: false, passed: false, rot: i, t: 0, r: B.r });
        this.emit({ type: "rthrow", kind: "rock", x: e.x - 30, y });
        e.left = (e.left ?? 1) - 1;
      }
      if ((e.left ?? 0) === 0) this.setPhase(e, "recover");
    }
  }

  /** Rock Crawlers: rush along the ground, leap at him, or fling stones first (each keeps to its own habit). */
  private stepCrawler(e: EnemyState, dx: number, dt: number) {
    const C = ROCKS.crawler;
    const st = this.st;
    // in the air (a leap): falls back to the ground
    if ((e.air ?? 0) > 0 || (e.vy ?? 0) !== 0) {
      e.vy = (e.vy ?? 0) + C.gravity * dt;
      e.air = (e.air ?? 0) - (e.vy ?? 0) * dt;
      const nx = e.x - C.leapVx * dt;
      const plat = this.course.at(nx);
      if (plat) {
        e.x = nx;
        e.y = topAt(plat, nx);
      }
      if ((e.air ?? 0) <= 0) {
        e.air = 0;
        e.vy = 0;
        this.setPhase(e, "recover");
      }
      return;
    }
    const habit = e.id % 3; // 0 rusher, 1 stone-flinger, 2 leaper
    if (e.phase === "idle" && dx < C.notice && dx > 0) {
      if (habit === 1) {
        e.atk = "pebble";
        this.setPhase(e, "windup");
        this.emit({ type: "windup", kind: "crawler", x: e.x, y: e.y });
      } else {
        e.atk = "rush";
        this.setPhase(e, "advance");
      }
      return;
    }
    if (e.phase === "windup" && e.atk === "pebble") {
      const P = C.pebble;
      if (e.t >= P.windup * e.aggression) {
        const x0 = e.x - 16, y0 = e.y + P.handY;
        st.projs.push({ id: st.projId++, kind: "pebble", x: x0, y: y0, vx: -P.speed, vy: -60, stuck: false, passed: false, rot: 0, t: 0, r: P.r });
        this.emit({ type: "rthrow", kind: "pebble", x: x0, y: y0 });
        e.thrown++;
        this.setPhase(e, "recover");
      }
      return;
    }
    if (e.phase === "recover") {
      if (e.atk === "pebble" && e.thrown < C.pebble.shots && e.t >= C.pebble.again && dx > 240) {
        this.setPhase(e, "windup");
        this.emit({ type: "windup", kind: "crawler", x: e.x, y: e.y });
      } else if (e.t >= 0.35) {
        e.atk = "rush";
        this.setPhase(e, "advance");
      }
      return;
    }
    if (e.phase === "advance") {
      // scuttling at him along the ground (it won't run off an edge)
      const nx = Math.max(e.minX, e.x - C.rush * dt);
      const plat = this.course.at(nx);
      if (plat && nx > plat.x0 + 6) {
        e.x = nx;
        e.y = topAt(plat, nx);
      }
      const leapAt = habit === 2 ? C.leapFar : C.leapAt;
      if (dx < leapAt && dx > 40 && e.atk !== "leap") {
        // the leap at him
        e.atk = "leap";
        e.air = 0.01;
        e.vy = -C.leapVy;
        this.setPhase(e, "strike");
        this.emit({ type: "windup", kind: "crawler", x: e.x, y: e.y });
      }
    }
  }

  // ───────────────────────────── the obsidian shards
  /** the nearest opponent in front within reach (any height) */
  private shardTarget(): EnemyState | null {
    const p = this.st.player;
    let best: EnemyState | null = null, bd = Infinity;
    for (const e of this.st.enemies) {
      if (e.phase === "dead" || e.calmed) continue;
      const dx = e.x - p.x;
      const d = Math.hypot(dx, e.y - p.y);
      if (dx < 10 || d > SHARDS.reach || d >= bd) continue;
      best = e;
      bd = d;
    }
    return best;
  }

  private launchShards() {
    const st = this.st, p = st.player;
    const prev = st.shards;
    const tgt = this.shardTarget();
    const flying = prev && (prev.phase === "fly" || prev.phase === "return");
    st.shards = {
      phase: flying ? "fly" : "align", t: 0,
      x: flying ? prev!.x : p.x, y: flying ? prev!.y : p.y + SHARDS.headY,
      target: tgt ? tgt.id : null,
      tx: p.x + SHARDS.miss, ty: p.y + SHARDS.headY + 20,
      volley: (prev?.volley ?? 0) + 1, hit: false,
    };
    this.emit({ type: "shards", phase: "launch", x: p.x, y: p.y + SHARDS.headY });
  }

  private stepShards(dt: number) {
    const st = this.st, p = st.player, s = st.shards!;
    s.t += dt;
    const home = { x: p.x, y: p.y + SHARDS.headY };
    if (s.phase === "align") {
      s.x = home.x;
      s.y = home.y;
      if (s.t >= SHARDS.align) {
        s.phase = "fly";
        s.t = 0;
      }
      return;
    }
    if (s.phase === "fly") {
      const e = s.target !== null ? st.enemies.find((z) => z.id === s.target && z.phase !== "dead") : undefined;
      if (s.target !== null && !e) s.target = null;
      const B = e ? Sim.bodyOf(e) : null;
      const tx = e ? e.x : s.tx, ty = e ? e.y - (e.air ?? 0) - B!.height * 0.55 : s.ty;
      const d = Math.hypot(tx - s.x, ty - s.y);
      const step = SHARDS.speed * dt;
      // on the way: they cut through thrown stone
      for (const q of st.projs) {
        if ((q.kind === "boulder" || q.kind === "pebble" || q.kind === "rock") && q.t >= 0 && Math.hypot(q.x - s.x, q.y - s.y) < (q.r ?? 8) + 14) {
          q.t = -1;
          this.emit({ type: "shatter", x: q.x, y: q.y, r: q.r ?? 8 });
        }
      }
      if (d <= step + 6) {
        s.x = tx;
        s.y = ty;
        if (e && !s.hit) {
          s.hit = true;
          this.kill(e, true, SHARDS.dmg);
          this.emit({ type: "shards", phase: "hit", x: tx, y: ty });
        }
        s.phase = "return";
        s.t = 0;
        return;
      }
      s.x += ((tx - s.x) / d) * step;
      s.y += ((ty - s.y) / d) * step;
      if (s.t > 1.2) {
        s.phase = "return";
        s.t = 0;
      }
      return;
    }
    // return: back together over his head
    const k = Math.min(1, s.t / SHARDS.back);
    s.x += (home.x - s.x) * Math.min(1, k * k + dt * 10);
    s.y += (home.y - s.y) * Math.min(1, k * k + dt * 10);
    if (s.t >= SHARDS.back) {
      s.phase = "orbit";
      s.t = 0;
      this.emit({ type: "shards", phase: "home", x: home.x, y: home.y });
    }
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
        w.charges = w.max ?? WEAPON.charges;
        if (w.id) this.emit({ type: "weaponReady", kind: w.id });
      }
    }
  }

  private useWeapon() {
    const st = this.st;
    const p = st.player;
    const w = st.wpn;
    const id = w.id!;
    if (id === "obsidian-shards" && this.shardsFree) return this.launchShards();
    w.charges--;
    w.lock = WEAPON.lockout;
    if (w.charges <= 0) {
      w.charges = 0;
      w.cd = w.cdLen ?? WEAPON.cooldown;
    }
    this.emit({ type: "weapon", kind: id, charges: w.charges });
    if (id === "obsidian-shards") return this.launchShards();
    const f = st.face;
    if (id === "knives") {
      p.throwT = 0;
      const K = WEAPON.knives;
      st.projs.push({ id: st.projId++, kind: "pknife", x: p.x + 14 * f, y: p.y + K.handY, vx: K.speed * f, vy: 0, stuck: false, passed: true, rot: 0, t: 0 });
      this.emit({ type: "pthrow", x: p.x, y: p.y + K.handY });
    } else if (id === "shuriken") {
      p.throwT = 0;
      const R = WEAPON.shuriken;
      for (const vy of R.spread) st.projs.push({ id: st.projId++, kind: "pstar", x: p.x + 14 * f, y: p.y + R.handY, vx: R.speed * f, vy, stuck: false, passed: true, rot: vy, t: 0 });
      this.emit({ type: "pthrow", x: p.x, y: p.y + R.handY });
    } else if (id === "kusarigama") {
      p.throwT = 0;
      w.chain = { d: 0, out: true, hit: false, t: 0 };
    } else if (id === "chain-kunai") {
      p.throwT = 0;
      w.chain = { d: 0, out: true, hit: false, t: 0, ang: this.chainAim(), dir: f };
    } else {
      p.act = { kind: id, t: 0, hit: [] };
      p.slashT = -1;
    }
  }

  /** The chain kunai flies at the nearest opponent in front, up to a watchtower's top (radians, negative = up). */
  private chainAim() {
    const st = this.st, p = st.player, f = st.face, K = WEAPON.chainKunai;
    const hx = p.x + 16 * f, hy = p.y + K.handY;
    let best = Infinity, ang = 0;
    const consider = (x: number, y: number) => {
      const dx = (x - hx) * f, dy = y - hy;
      const d = Math.hypot(dx, dy);
      if (dx < 20 || d > K.reach || d >= best) return;
      const a = Math.atan2(dy, dx);
      if (a < -1.05 || a > 0.4) return;
      best = d;
      ang = a;
    };
    for (const e of st.enemies) if (e.phase !== "dead" && !e.calmed) consider(e.x, e.y - 40);
    const b = this.targetBoss();
    if (b) {
      const fb = this.bossFeet(b);
      consider(fb.x, fb.y - 56);
    }
    return ang;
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
        const f = st.face;
        const hx0 = f > 0 ? p.x + spec.x0 : p.x - spec.x1, hx1 = f > 0 ? p.x + spec.x1 : p.x - spec.x0, hy0 = p.y + spec.yTop, hy1 = p.y + yB;
        for (const e of st.enemies) {
          if (e.phase === "dead") continue;
          if (e.x + ENEMY_BODY.halfW < hx0 || e.x - ENEMY_BODY.halfW > hx1) continue;
          if (e.y < hy0 || e.y - ENEMY_BODY.height > hy1) continue;
          this.kill(e, true);
        }
        if (a.kind === "naginata") {
          // the sweep cuts thrown steel out of the air
          for (const q of st.projs) {
            if (q.t < 0 || (q.kind !== "knife" && q.kind !== "star" && q.kind !== "arrow") || q.stuck) continue;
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
    if (w.chain && w.id === "chain-kunai") {
      // the chain kunai: straight out along its aim, bites the first opponent (or forces her open), hauled back
      const c = w.chain;
      const K = WEAPON.chainKunai;
      const dir = c.dir ?? 1, ang = c.ang ?? 0;
      c.t += dt;
      if (c.out) {
        c.d += K.out * dt;
        const tipX = p.x + dir * (16 + Math.cos(ang) * c.d), tipY = p.y + K.handY + Math.sin(ang) * c.d;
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
          this.strikeBoss(b, "chain-kunai");
        }
        if (c.d >= K.reach) c.out = false;
      } else {
        c.d -= K.back * dt;
        if (c.d <= 0) w.chain = null;
      }
    } else if (w.chain) {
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
    if (!open && (by === "odachi" || by === "kusarigama" || by === "chain-kunai") && (b.mode === "chase" || b.mode === "attack" || b.mode === "retreat")) {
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
      const last = !!st.duel && st.duel.index >= st.duel.end - 1;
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
    // standing duels: whichever side of him she ended up on is now her side
    if (b.stand && m !== "attack" && Math.abs(b.rel) > 25) b.side = b.rel > 0 ? 1 : -1;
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
    if (!d.armed) {
      if (st.stage < this.duelStage) return;
      d.armed = true;
      d.timer = DUEL.enterDelay;
    }
    if (!d.boss) {
      if (st.complete || st.epi) return;
      d.timer -= dt;
      if (d.timer > 0) return;
      if (d.index < d.end) {
        d.boss = newBoss(d.queue[d.index], d.index, this.cfg.stand);
        st.php = DUEL.playerHp;
        if (d.boss.stand) {
          // she is waiting up ahead, on a rock above the path: he will pull up in front of her
          // (the Ronin simply stands in the road, waiting for him)
          const onRoad = d.boss.id === "crimson-ronin" || d.boss.id === "gravekeeper" || d.boss.id === "sensei";
          st.standX = st.standX ?? p.x + 380;
          // (a level that opens on the duel: he stands far off across the arena, and walks in)
          d.boss.wx = this.cfg.standStart && d.boss.id === "gravekeeper" ? st.standX + GRAVE.startGap : this.cfg.standStart && d.boss.id === "sensei" ? st.standX + SENSEI.startGap : onRoad ? st.standX + 215 : st.standX + 300;
          d.boss.rel = d.boss.wx - p.x;
          d.boss.air = onRoad ? 0 : 210;
          if (onRoad) d.boss.landed = true;
        }
        this.emit({ type: "bossEnter", id: d.boss.id, order: d.index });
      } else if (this.epilogueOpt) {
        const e = this.epilogueOpt;
        const walk = 82;
        st.epi = { x0: p.x, stop: p.x + walk * e.walkSec, held: 0, walkSec: e.walkSec, holdSec: e.holdSec };
        this.emit({ type: "epilogue", x: p.x, stop: st.epi.stop });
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
    if (b.stand) {
      this.stepStand(b, dt, ease, toward);
      return;
    }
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
          d.timer = d.index < d.end ? DUEL.interlude : DUEL.outro;
        }
        break;
      }
    }
    void p;
  }

  /** A standing duel: he holds his ground; she circles, darts in, leaps over him, slides past, throws. */
  private stepStand(b: BossState, dt: number, ease: (k: number) => number, toward: (rel: number, dur: number) => void) {
    const st = this.st, p = st.player, d = st.duel!, sc = scriptOf(b);
    const side = b.side ?? 1;
    switch (b.mode) {
      case "enter": {
        // perched above the path, watching him come; then she drops in front of him and takes her stance
        const perch = b.wx!, land = this.cfg.standStart && (b.id === "gravekeeper" || b.id === "sensei") ? b.wx! : st.standX! + 215;
        b.facing = -1;
        if (b.landed && b.air === 0 && b.t < 2.45) {
          // already standing in the road (the Ronin): he waits as KAGE pulls up in front of him
          b.rel = land - p.x;
        } else if (b.t < 1.8) {
          b.rel = perch - p.x;
          b.air = 210;
        } else if (b.t < 2.45) {
          const k = (b.t - 1.8) / 0.65;
          b.rel = perch + (land - perch) * ease(k) - p.x;
          b.air = 210 * (1 - k * k) + Math.sin(k * Math.PI) * 60;
        } else {
          b.rel = land - p.x;
          b.air = 0;
          if (!b.landed) {
            b.landed = true;
            st.hitstop = 0.05;
            this.emit({ type: "bossLand", x: land, y: this.groundAt(land) });
          }
        }
        // (a level that opens on the duel goes straight to its DUEL band, no standoff first)
        if (b.t >= (this.cfg.standStart ? 0.05 : 3.7)) {
          this.setBossMode(b, "chase");
          b.gap = 0.5;
          // a fighting-game fight from here on
          if (this.cfg.fight) st.fight = newFight(p.x, p.x + b.rel, Math.floor(p.x), b.id === "crimson-ronin" ? "ronin" : b.id === "gravekeeper" ? "grave" : b.id === "sensei" ? "sensei" : "kunoichi");
        }
        break;
      }
      case "chase": {
        // footwork: drifting in and out of range, turning away as she backs off and back as she comes in
        const k = b.t * 1.1;
        toward(side * (sc.chaseRel + Math.sin(k) * 48), 0.6);
        b.facing = (Math.cos(k) > 0.6 ? 1 : -1) * side as 1 | -1;
        // too close when he cuts: she flips away out of reach
        if (this.slashedNow && Math.abs(b.rel) < 190 && b.t > 0.2) {
          this.setBossMode(b, "retreat");
          b.evade = true;
          this.emit({ type: "bossEvade" });
          break;
        }
        b.gap -= dt;
        if (b.gap <= 0) this.startAttack(b, this.chooseAttack(b));
        break;
      }
      case "attack":
        this.stepAttack(b, dt);
        break;
      case "open":
        toward(side * DUEL.openRel, 0.16);
        b.facing = -side as 1 | -1;
        if (b.t >= DUEL.vuln[b.phase - 1]) this.setBossMode(b, "retreat");
        break;
      case "hurt":
        toward(side * (DUEL.openRel + 50), 0.3);
        b.facing = -side as 1 | -1;
        if (b.t >= 0.45) this.setBossMode(b, "retreat");
        break;
      case "retreat": {
        const dur = b.evade ? 0.55 : 0.75;
        toward(side * sc.chaseRel, dur);
        if (b.evade) {
          // a backflip: facing him all the way
          b.air = Math.sin(Math.min(1, b.t / dur) * Math.PI) * 95;
          b.facing = -side as 1 | -1;
        } else b.facing = side;
        if (b.t >= dur) {
          b.evade = false;
          this.setBossMode(b, "chase");
          b.gap = DUEL.gap[b.phase - 1];
        }
        break;
      }
      case "defeat":
        b.facing = -side as 1 | -1;
        b.air = Math.max(0, b.air - dt * 400);
        if (b.t >= 2.6) {
          d.boss = null;
          d.index++;
          d.timer = d.index < d.end ? DUEL.interlude : DUEL.outro;
        }
        break;
    }
    // he turns to face her
    if (d.boss && !b.hidden && b.mode !== "defeat" && Math.abs(b.rel) > 14) st.face = b.rel > 0 ? 1 : -1;
  }

  private stepAttack(b: BossState, dt: number) {
    const st = this.st;
    const p = st.player;
    const a = attackOf(b)!;
    const T = b.t / b.scale;
    const baseSpeed = st.speed / (1 + this.sprintBonus * st.boost);
    if (b.stand) return this.stepStandAttack(b, a, T);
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

  /** a standing-duel attack: the path mirrored to her side; the sprint counter is a dodge */
  private stepStandAttack(b: BossState, a: NonNullable<ReturnType<typeof attackOf>>, T: number) {
    const st = this.st;
    const side = b.side ?? 1;
    b.rel = side * keyAt(a.path, T) + (b.fromRel - side * a.path[0][1]) * Math.max(0, 1 - T / 0.3);
    b.air = a.air ? keyAt(a.air, T, true) : 0;
    b.facing = (faceAt(a.face, T) * side) as 1 | -1;
    b.hidden = !!a.hide && T >= a.hide[0] && T < a.hide[1];
    if (a.counter === "slash" && this.slashedNow && b.resolved < a.strikes.length) {
      const lead = (a.strikes[b.resolved] - T) * b.scale;
      if (lead > DUEL.earlyLead && !this.parryWindow(b)) {
        st.player.slashCd = DUEL.earlyLock;
        this.emit({ type: "early" });
      }
    }
    if (b.resolved >= a.strikes.length) return;
    const ts = a.strikes[b.resolved];
    const f = this.bossFeet(b);
    if (a.counter === "slash") {
      const recent = st.t - st.lastSlash <= DUEL.parryLead + (T - ts) * b.scale;
      if (T >= ts && recent && st.lastSlash > (st.duelParryUsed ?? -9) && Math.abs(b.rel) < 200) {
        st.duelParryUsed = st.lastSlash;
        st.player.slashHit = true;
        b.resolved++;
        b.countered++;
        st.hitstop = 0.06;
        this.emit({ type: "clash", x: f.x - 30 * Math.sign(b.rel || 1), y: f.y - 62 });
      } else if (T > ts + a.window) {
        b.resolved++;
        return this.strikeFails(b);
      }
    } else if (a.counter === "jump") {
      if (T >= ts + a.window / 2) {
        b.resolved++;
        const h = this.groundAt(st.player.x) - st.player.y;
        if (h > 22 || st.t - st.lastAir <= DUEL.jumpGrace) {
          b.countered++;
          this.emit({ type: "evade", counter: "jump" });
        } else return this.strikeFails(b);
      }
    } else if (T >= ts) {
      // dodge: the sprint button pressed in the half-second before the blow lands
      b.resolved++;
      if (st.t - st.lastDodge <= 0.55) {
        b.countered++;
        this.emit({ type: "evade", counter: "sprint" });
      } else return this.strikeFails(b);
    }
    if (b.resolved >= a.strikes.length && b.countered === a.strikes.length) {
      if (b.chain.length) return this.startAttack(b, b.chain.shift()!);
      this.openBoss(b);
    }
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
    if ((st.safeT ?? 0) > 0 && cause !== "fall") return;
    p.alive = false;
    st.diedX = p.x;
    p.cause = cause;
    p.deadT = 0;
    const inWall = cause === "fall" && !!this.course.at(p.x + BODY.halfW + 2);
    p.deadVx = cause === "fall" ? (inWall ? 0 : this.st.speed * 0.6) : -90;
    if (cause !== "fall") p.vy = Math.min(p.vy, -260);
    st.over = true;
    this.emit({ type: "death", cause, x: p.x, y: p.y });
  }

  /** A death in the running can be got up from (not in a duel or a fight: those start over). */
  get canRespawn() {
    const st = this.st;
    return st.over && !st.complete && !st.fight && !(st.duel && st.duel.armed) && !st.epi && !st.horde;
  }

  /**
   * Back on his feet about 20 m behind where he fell, keeping the run (score, kills, weapon, story so far):
   * on solid ground with at least 5 m clear ahead of him (no gap, no step up, no rock, no opponent, nothing in
   * the air), stepping further back until such a place is found. Returns false if there is none.
   */
  respawn(): boolean {
    const st = this.st;
    if (!this.canRespawn) return false;
    if (this.course.floats.length) return this.respawnAtCheckpoint();
    const M = UNITS_PER_METRE, clear = 5 * M, from = (st.diedX ?? st.player.x) - 20 * M;
    const lo = Math.max(st.startX, this.course.platforms[0]?.x0 ?? st.startX);
    const safe = (x: number) => {
      const s0 = this.course.support(x, BODY.halfW);
      if (!s0) return null;
      for (let xx = x - BODY.halfW - 20; xx <= x + clear; xx += 8) {
        const s = this.course.support(xx, 2);
        if (!s || !this.course.at(xx) || s.y < s0.y - 16 || s.y > s0.y + 60) return null;
      }
      for (const o of this.course.obstacles) if (o.x + o.w / 2 > x - 60 && o.x - o.w / 2 < x + clear + 60) return null;
      return s0;
    };
    let x = from, s: ReturnType<typeof safe> = null;
    for (; x >= lo; x -= 10) if ((s = safe(x))) break;
    if (!s) for (x = from; x < (st.diedX ?? from) - 2 * M; x += 10) if ((s = safe(x))) break;
    if (!s) return false;
    // clear the way: opponents in and just past the safe stretch go, everything in the air goes
    st.enemies = st.enemies.filter((e) => e.phase === "dead" || e.x < x - 160 || e.x > x + clear + 260);
    st.projs = [];
    st.shards = null;
    if (st.wind) st.wind = { next: Math.max(st.wind.next, 4), warn: 0, gust: 0 };
    const keep = st.player;
    const p = newPlayer(x, s.y);
    p.groundId = s.p.id;
    p.lastGroundY = s.y;
    p.slashN = keep.slashN;
    st.player = p;
    st.over = false;
    st.hitstop = 0;
    st.combo = 0;
    st.boost = 0;
    st.safeT = 1.2;
    st.respawns = (st.respawns ?? 0) + 1;
    this.emit({ type: "respawn", x, y: s.y });
    return true;
  }

  /**
   * Level 7: back to the last checkpoint rock he reached (or the start), with every rock reset: no lean, no
   * dip, nothing sunk, and the level clock set to the moment a runner would be standing there at the level's pace,
   * so the rocks ahead are exactly where the course was designed (and proven) around.
   */
  private respawnAtCheckpoint(): boolean {
    const st = this.st, fl = this.course.floats;
    const died = st.diedX ?? st.player.x;
    let x = st.startX, clock = 0;
    for (const d of fl) if (d.check && d.x - 200 <= died) {
      x = d.x - floatHalfOf(d) + 34;
      clock = d.checkT ?? (x - st.startX) / (this.course.chunkAt(x)?.speed ?? st.speed);
    }
    st.fclock0 = st.t - clock;
    st.floats = fl.map(() => newFloatState());
    const s = this.surface(x, BODY.halfW);
    if (!s) return false;
    const keep = st.player;
    const p = newPlayer(x, s.y);
    p.groundId = s.id;
    p.lastGroundY = s.y;
    p.slashN = keep.slashN;
    st.player = p;
    st.onFloat = s.fi;
    st.over = false;
    st.hitstop = 0;
    st.combo = 0;
    st.boost = 0;
    st.safeT = 1.2;
    st.respawns = (st.respawns ?? 0) + 1;
    this.emit({ type: "respawn", x, y: s.y });
    return true;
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
