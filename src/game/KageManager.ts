/**
 * The single bridge between React and the game. React subscribes to sparse
 * events (HUD every ~100 ms, stage changes, duels, game over, level complete);
 * nothing re-renders per frame.
 *
 * Two kinds of run: the endless journey (five worlds looping), and campaign
 * levels (one level, a finish line or a pair of duels). A weapon's charges and
 * cooldown carry from one attempt or level to the next, so neither a fall nor a
 * level change can refill them early.
 */
import { beat, crumb, settle } from "./crumbs";
import { ARMS_BOOST } from "./sim/config";
import { FIGHT, fightCue, graveFace, type FightCue } from "./sim/fight";
import * as Phaser from "phaser";
import { haptic } from "./haptics";
import { starsFor } from "./stars";
import { audio, ENDLESS_MUSIC } from "./audio/AudioManager";
import { KageScene, type Checkpoint, type RunOpts } from "./render/KageScene";
import { DUEL, WEAPON, overrideStageLength, stageAt } from "./sim/config";
import { BOSSES, levelDef, worldDef, type BossId, type LevelDef, type WeaponId, SPRINT_BONUS } from "./sim/campaign";
import { endlessSetup, levelSetup } from "./sim/levelPlan";
import { randomSeed } from "./sim/rng";
import { HORDE } from "./sim/horde";
import type { Sim, SimEvent } from "./sim/sim";

export interface Hud {
  score: number;
  distance: number;
  combo: number;
  multiplier: number;
  kills: number;
  stage: number;
  sprinting: boolean;
  lives: number;
  /** campaign level number (0 = endless) */
  level: number;
  place: string;
  weapon: { id: WeaponId; charges: number; cd: number; cdLen?: number; usable: boolean; free?: boolean } | null;
  /** the ghost army: every weapon he has, in a row beside the katana (each its own charges and cooldown) */
  arms: { id: WeaponId; charges: number; cd: number; usable: boolean }[] | null;
  /** a fight with all his weapons (the Gravekeeper): the row beside the controls */
  fightArms?: { id: WeaponId; charges: number; cd: number; usable: boolean }[] | null;
  /** the ghost army: seconds held of the whole, his health, ghosts still on the field once the army has stopped */
  horde: { t: number; dur: number; php: number; phpMax: number; left: number; ended: boolean } | null;
  duel: { id: BossId; name: string; kanji: string; hp: number; max: number; phase: number; php: number; phpMax: number } | null;
  /** a standing duel: the sprint button is a dodge */
  stand: boolean;
  /** a fighting-game fight: both health bars, the clock and its big moments */
  fight: { phase: string; pt: number; clock: number; khp: number; nhp: number; name: string; kanji: string; flawless: boolean; him: boolean; cue: FightCue | null; foe: string; face: number; stage?: string; st?: number } | null;
}
export interface OverStats {
  score: number;
  distance: number;
  kills: number;
  bestCombo: number;
  stagesCleared: number;
  stage: number;
  cause: string;
  /** lives remaining after this fall (0 = the journey is over) */
  livesLeft: number;
  /** where a continue would resume */
  checkpointStage: number;
  /** kills since the last fall that ended in this card (a run carried on after an ad is not counted twice) */
  freshKills: number;
  /** this run went on after an earlier card (lives from an ad), and when it began */
  continued: boolean;
  runAt: number;
  level: number;
  resumeLabel: string;
}
export interface CompleteStats {
  level: number;
  score: number;
  distance: number;
  kills: number;
  bestCombo: number;
  time: number;
  /** a duel's own tally (boss levels): what the fight itself was */
  duel?: DuelTally;
  /** the stars this win earned (1–3), and which of the three goals it met */
  stars?: number;
  starsMet?: [boolean, boolean, boolean];
}
/** a duel, counted as it is fought */
export interface DuelTally {
  foe: string;
  /** seconds from the first exchange to the last blow */
  time: number;
  /** his health left at the end (0…1) */
  life: number;
  hits: number;
  taken: number;
  blocks: number;
  /** his longest string of hits without being touched */
  string: number;
  /** the Gravekeeper's dead cut down */
  dead: number;
}
export type KageEvent =
  | { type: "hud"; hud: Hud }
  | { type: "fault"; msg: string; lost?: boolean }
  | { type: "stage"; stage: number; name: string; kanji: string; loop: number; label?: string }
  | { type: "kill"; combo: number }
  | { type: "whiff" }
  | { type: "over"; stats: OverStats }
  /** the endless run: he fell (and gets up again); the best score so far is kept */
  | { type: "fell"; score: number; distance: number }
  | { type: "complete"; stats: CompleteStats }
  /** a duel won: the defeat painting, then KAGE WINS */
  | { type: "victory"; boss: string; flawless: boolean }
  /** a boss level's duel won with another still to come */
  | { type: "round"; stats: CompleteStats; won: BossId; next: BossId; round: number; rounds: number }
  /** quiet: no entrance card (she simply appears) */
  | { type: "boss"; id: BossId; order: number; quiet?: boolean }
  /** a weapon picked up from the path */
  | { type: "pickup"; weapon: WeaponId }
  /** mountain wind: a gust is coming */
  | { type: "gustWarn" }
  | { type: "pause"; paused: boolean }
  /** the connection is too slow for the scenery: the game paused itself (ready: it has all arrived) */
  | { type: "net"; slow: boolean; ready: boolean }
  /**
   * the device is in trouble and the game paused itself to protect the run: the graphics were reset
   * ("gpu"; ready once they are back, failed if they never come back), or memory is running low
   * ("memory": from the native app's warning or from sustained freezes; the game has already lightened itself)
   */
  | { type: "notice"; kind: "gpu" | "memory" | "power" | null; ready: boolean; failed?: boolean }
  | { type: "ready" }
  | { type: "memoryEnd" }
  /** a full-screen story panel (Level 1, the second-to-last kill) */
  | { type: "panel"; art: string }
  /** the first run's lesson: hold for a jump or a slash (null: done, the world moves again; left: lessons still to come) */
  | { type: "teach"; what: "jump" | "slash" | null; left: number }
  /** he has stepped onto the quiet stretch for the level's i-th thought or memory / walked off it */
  | { type: "rest"; i: number }
  | { type: "restCue"; i: number }
  | { type: "restEnd"; i: number }
  | { type: "restHalt"; i: number }
  | { type: "epilogue" }
  /** the sensei's fight stops for story pages (the fight waits behind them: releaseFightStory) */
  | { type: "fightStory"; id: "sacrifice" | "oni" }
  /** a line spoken in the sensei's fight */
  | { type: "fightSay"; id: string; who: "kage" | "sensei" | "oni" | "aki"; text: string };

const EMPTY_CP: Checkpoint = { stage: 0, points: 0, kills: 0, bestCombo: 0, sprintBonus: 0, distance: 0, stagesCleared: 0 };

/**
 * The weapon a level is played with. From Level 5 the chain kunai replaces the throwing knives: on Level 5
 * itself he finds it on the path (until then, no knives), and from Level 6 on, knives become the chain kunai.
 */
export function armsFor(lvl: LevelDef, w: WeaponId | null): WeaponId | null {
  if (w !== "knives" || lvl.n < 5) return w;
  return lvl.n === 5 ? null : "chain-kunai";
}

export class KageManager {
  game: Phaser.Game;
  private scene: KageScene | null = null;
  private listeners = new Set<(e: KageEvent) => void>();
  private lastHud = 0;
  private dpr: number;
  private parent: HTMLElement;
  paused = false;
  playing = false;
  static LIVES = 3;
  lives = KageManager.LIVES;
  /** falls this level (the stars count these, not lives left: an extra life from an ad buys no stars) */
  private deaths = 0;
  /** ads watched this attempt for lives (the first gives three, each after that one) */
  adsWatched = 0;
  /** the life for the last fall is already spent (the over that follows takes no other) */
  private lifeSpent = false;
  /** the run in progress: kills already recorded, whether it went on after a card, when it began */
  private killsBanked = 0;
  private runContinued = false;
  private runAt = 0;
  private freshRun() {
    this.killsBanked = 0;
    this.runContinued = false;
    this.runAt = Date.now();
  }
  /** this attempt's weapon is boosted (an ad watched) */
  private armsBoost = false;
  private checkpoint: Checkpoint = { ...EMPTY_CP };
  /** campaign state for the run in progress */
  level: LevelDef | null = null;
  private weapon: WeaponId | null = null;
  private prevPalette: string | undefined;
  /** charges / cooldown carried between attempts and levels */
  private carry: { charges: number; cd: number } = { charges: WEAPON.charges, cd: 0 };
  private bossStart = 0;
  /** this attempt at a run-then-duel level has reached its duel */
  private duelReached = false;
  /** his duel shout just played (it never plays twice running) */
  private kiaiSkip = false;
  /** score banked from earlier duels of this boss level */
  private roundScore = 0;
  private graveDying = false;
  private graveLast = false;
  private clangSkip = false;
  private growlSkip = false;
  /** the duel being fought (reset as each opponent enters) */
  private tally: DuelTally & { t0: number; run: number } = KageManager.freshTally("");
  private static freshTally(foe: string) {
    return { foe, time: 0, life: 1, hits: 0, taken: 0, blocks: 0, string: 0, dead: 0, t0: -1, run: 0 };
  }
  /**
   * A duel's score: the win, the health kept, the cutting, and the pace (the run's metres mean nothing here).
   * Roughly 2,000 for a scraped win, 6,000+ for a clean, quick one.
   */
  private duelScore(d: DuelTally) {
    const pace = Math.max(0, 1500 - 6 * d.time);
    return Math.round(1000 + d.life * 2000 + d.hits * 25 + d.string * 60 + d.blocks * 20 + d.dead * 30 + pace + (d.taken === 0 ? 1500 : 0));
  }

  constructor(parent: HTMLElement) {
    this.parent = parent;
    const sl = Number(new URLSearchParams(window.location.search).get("stagelen"));
    if (sl > 0) overrideStageLength(sl);
    const q = Number(new URLSearchParams(window.location.search).get("dpr"));
    // iPhones and iPads: 1.5x. The print pass keeps several full-screen buffers per camera, and at 2x on an
    // iPhone that graphics memory is what Safari was running out of (the page died mid-level)
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    this.dpr = q > 0 ? q : Math.min(window.devicePixelRatio || 1, ios ? 1.5 : 2);
    const w = Math.max(1, parent.clientWidth), h = Math.max(1, parent.clientHeight);
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      width: Math.round(w * this.dpr),
      height: Math.round(h * this.dpr),
      backgroundColor: "#0a0b10",
      scale: { mode: Phaser.Scale.NONE, zoom: 1 / this.dpr },
      render: { antialias: true, powerPreference: "high-performance" },
      input: { keyboard: false, mouse: false, touch: false, gamepad: false },
      audio: { noAudio: true },
      banner: false,
      fps: { target: 60, smoothStep: true },
      scene: [],
    });
    this.game.scene.add(
      "kage",
      KageScene,
      true,
      {
        dpr: this.dpr,
        startStage: Math.max(0, Number(new URLSearchParams(window.location.search).get("stage")) || 0),
        hooks: {
          onEvent: (e: SimEvent, sim: Sim) => this.onSimEvent(e, sim),
          onFrame: (sim: Sim) => this.onFrame(sim),
          onOver: (sim: Sim) => this.onOver(sim),
          spendLife: () => this.spendLife(),
          onComplete: (sim: Sim) => this.onComplete(sim),
        },
      },
    );
    this.game.events.once("ready", () => {
      this.scene = this.game.scene.getScene("kage") as KageScene;
      // the graphics chip can drop the game's drawing surface under memory pressure (the classic black screen):
      // pause, say so, carry on once it is back, offer a reload only if it never comes back. (Only now does
      // the canvas exist to listen on.)
      this.game.canvas?.addEventListener("webglcontextlost", this.onGpuLost);
      this.game.canvas?.addEventListener("webglcontextrestored", this.onGpuRestored);
      this.emit({ type: "ready" });
    });
    window.addEventListener("error", (e) => this.emit({ type: "fault", msg: `${e.message} @ ${(e.filename || "").split("/").pop()}:${e.lineno}` }));
    window.addEventListener("unhandledrejection", (e) => this.emit({ type: "fault", msg: String((e.reason && (e.reason.stack || e.reason.message)) || e.reason).slice(0, 300) }));
    window.addEventListener("resize", this.onResize);
    // the native app (Capacitor) forwards the OS's low-memory warning as this event (see native/MEMORY.md)
    window.addEventListener("kage:memorywarning", this.onNativeMemory);
    (window as unknown as { __kageMemoryWarning?: () => void }).__kageMemoryWarning = this.onNativeMemory;
    // phone browsers show and hide their toolbars without always firing a window resize: follow the visible
    // area itself, so the canvas never runs on under the controls
    window.visualViewport?.addEventListener("resize", this.onResize);
    if (typeof ResizeObserver !== "undefined") {
      this.sizeWatch = new ResizeObserver(() => this.onResize());
      this.sizeWatch.observe(parent);
    }
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.releaseSprint);
  }

  private onKeyUp = (e: KeyboardEvent) => {
    const k = e.code;
    if (["ShiftLeft", "ShiftRight", "ArrowRight", "KeyD"].includes(k)) this.setSprint(false);
  };
  private releaseSprint = () => this.setSprint(false);

  /** Stop / restart drawing the game (a full-screen story covers it; no point making the phone draw both). */
  /** the loading screen is up: the level is drawn behind it but does not start */
  loaderHold(on: boolean) {
    if (this.scene) this.scene.loaderHold = on;
    audio.hush(on);
    if (!on) audio.start();
  }

  hold(on: boolean) {
    if (on) this.game.loop.sleep();
    else this.game.loop.wake();
  }

  /** The sensei's fight: its story pages have closed, the fight goes on. */
  releaseFightStory() {
    const sx = this.scene?.sim.st.fight?.sx;
    if (sx) sx.hold = false;
  }

  /** A stop's panels have closed: he walks on (stops where he stood still for them). */
  releaseRest(i: number) {
    this.scene?.sim.releaseRest(i);
  }

  /** While a thought bubble or story panel is up, opponents don't attack. */
  setCalm(on: boolean) {
    if (this.scene) this.scene.calm = on;
  }

  /** Hold to run faster. */
  setSprint(on: boolean) {
    if (!this.scene) return;
    if (on && (!this.playing || this.paused)) return;
    if (on && !this.scene.sprintHeld) audio.unlock();
    this.scene.sprintHeld = on;
  }

  private sizeWatch?: ResizeObserver;
  private onResize = () => {
    // the scale manager has no canvas until the game boots (and none after it is destroyed)
    if (!this.game?.canvas || !(this.game.scale as unknown as { canvas?: HTMLCanvasElement }).canvas) return;
    const w = Math.max(1, this.parent.clientWidth), h = Math.max(1, this.parent.clientHeight);
    const pw = Math.round(w * this.dpr), ph = Math.round(h * this.dpr);
    if (pw === this.game.scale.width && ph === this.game.scale.height) return;
    this.game.scale.resize(pw, ph);
    this.game.scale.setZoom(1 / this.dpr);
  };
  private onVisibility = () => {
    if (document.hidden) settle();
    if (document.hidden && this.playing) this.pause();
  };
  private onKey = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const k = e.code;
    if (["Space", "ArrowUp", "KeyW"].includes(k)) {
      e.preventDefault();
      this.press("jump");
    } else if (["ShiftLeft", "ShiftRight", "ArrowRight", "KeyD"].includes(k)) {
      e.preventDefault();
      this.setSprint(true);
    } else if (["KeyC", "KeyL", "ArrowLeft"].includes(k)) {
      e.preventDefault();
      this.press("throw");
    } else if (["KeyX", "ArrowDown", "KeyJ", "KeyK"].includes(k)) {
      e.preventDefault();
      this.press("slash");
    } else if (k === "Escape" || k === "KeyP") {
      if (this.playing) this.togglePause();
    }
  };

  on(fn: (e: KageEvent) => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  emit(e: KageEvent) {
    this.listeners.forEach((fn) => fn(e));
  }

  get ready() {
    return !!this.scene;
  }

  // ───────────────────────────── runs
  private endlessOpts(weapon: WeaponId | null): RunOpts {
    // with nothing unlocked yet, knives arrive with the second world as they always did
    return { setup: endlessSetup(), sim: { weapon: weapon ?? "knives", weaponFromStage: 0, weaponState: this.carry, sprintBonus: SPRINT_BONUS(5), runArms: ["knives", "chain-kunai", "shuriken", "naginata", "odachi", "kusarigama", "obsidian-shards"] }, endless: true };
  }
  /** every weapon he has unlocked (the ghost army puts them all in his hands at once) */
  private arsenal: WeaponId[] = [];
  setArsenal(ids: WeaponId[]) {
    this.arsenal = [...ids];
  }
  /** the ghost army's row: his arsenal as he carries it (the chain kunai in place of the knives from Level 5) */
  private hordeArms(lvl: LevelDef): WeaponId[] {
    const order: WeaponId[] = ["knives", "chain-kunai", "shuriken", "naginata", "odachi", "kusarigama", "obsidian-shards"];
    let have = this.arsenal.map((w) => armsFor(lvl, w)).filter((w): w is WeaponId => !!w);
    // (a test start straight into the level, with nothing saved: what he carries by then in the campaign)
    if (!have.length) have = ["chain-kunai", "shuriken", "obsidian-shards"];
    return order.filter((w) => have.includes(w));
  }
  private levelOpts(lvl: LevelDef): RunOpts {
    // a fall in a duel that ends a run resumes at the duel, not at the start of the run
    const setup = levelSetup(lvl, this.prevPalette, { skipRun: this.duelReached });
    // the army's randomness: a fresh seed each attempt (?hordeSeed=N replays one exactly, for testing)
    const fixed = typeof window !== "undefined" ? Number(new URLSearchParams(window.location.search).get("hordeSeed")) : 0;
    return {
      setup,
      sim: {
        horde: lvl.horde ? { seed: fixed || randomSeed(), arms: this.hordeArms(lvl) } : undefined,
        // the Gravekeeper: he faces him with everything he carries
        fightArms: lvl.bosses?.includes("gravekeeper") || lvl.bosses?.includes("sensei") ? this.hordeArms(lvl) : undefined,
        weapon: this.duelReached ? (lvl.story?.find((s) => s.pickup)?.pickup ?? armsFor(lvl, this.weapon)) : armsFor(lvl, this.weapon), weaponFromStage: 0, weaponState: this.carry, armsBoost: this.armsBoost ? ARMS_BOOST : undefined, bosses: lvl.bosses, bossStart: this.bossStart, singleDuel: true,
        duelStage: setup.duelStage,
        // the walk at the end: to the sensei (he stops), or on towards the endpoint (he never stops)
        epilogue: lvl.outro ? { walkSec: lvl.outro.walkSec, holdSec: lvl.outro.stopHold ?? 0, keepWalking: lvl.outro.stopHold === undefined } : lvl.epilogue,
        stand: lvl.standDuel, standStart: lvl.standStart, wind: lvl.wind, fight: lvl.fight, sprintBonus: lvl.sprint, shardsFree: lvl.world === "volcano",
        // the story stops: a weapon found on the path, and stops where he stands still until the panels close
        // (resuming at the duel skips the run and its stops)
        pickups: this.duelReached ? [] : (lvl.story ?? []).flatMap((s, i) => (s.pickup ? [{ i, weapon: s.pickup }] : [])),
        stops: (lvl.story ?? []).flatMap((s, i) => (s.stop ? [i] : [])),
      },
      level: lvl,
      endless: false,
    };
  }

  /** The endless journey from the home screen (the samurai simply sets off). */
  start(weapon: WeaponId | null = null) {
    audio.unlock();
    audio.start();
    audio.setMusic(ENDLESS_MUSIC);
    audio.setWind(true);
    if (!this.scene) return;
    this.level = null;
    this.weapon = weapon;
    (this.freshRun(), this.scene).newRun(randomSeed(), true, false, undefined, this.endlessOpts(weapon));
    this.playing = true;
    this.paused = false;
    this.netWait = false;
    window.clearInterval(this.netPoll);
    this.newJourney();
    this.announceStage();
  }

  /** Begin a campaign level with a chosen secondary weapon (or none). */
  /** the level's opening scene is fully loaded (for the loading screen) */
  levelReady() {
    return this.scene?.levelReady() ?? true;
  }

  startLevel(n: number, weapon: WeaponId | null, prevPalette?: string, teach = false, extraLife = false, doubleArms = false) {
    audio.unlock();
    audio.setMusic(levelDef(n).music ?? null);
    if (levelDef(n).bosses?.includes("gravekeeper")) audio.prepGrave();
    // Level 10: the Gravekeeper's fight sounds, and its own (the Oni, the scream, the souls, the end's music)
    if (levelDef(n).bosses?.includes("sensei")) {
      audio.prepGrave();
      audio.prep(["audio/oni-growl-v1.m4a", "audio/kage-scream-v1.m4a", "audio/souls-v1.m4a"]);
    }
    audio.prep(["audio/page-turn-v1.m4a"]);
    audio.souls(null);
    // (the opening chime plays as the loading screen lifts: loaderHold(false))
    audio.setWind(true);
    if (!this.scene) return;
    const lvl = levelDef(n);
    this.level = lvl;
    this.weapon = weapon;
    this.prevPalette = prevPalette;
    this.bossStart = 0;
    this.roundScore = 0;
    this.duelReached = false;
    this.lives = KageManager.LIVES + (extraLife ? 1 : 0);
    this.deaths = 0;
    this.adsWatched = 0;
    this.lifeSpent = false;
    this.checkpoint = { ...EMPTY_CP };
    this.scene.sprintHeld = false;
    // (an ad's boost: 6 uses and a 5 s recharge, for this whole attempt, continues included)
    this.armsBoost = doubleArms;
    if (doubleArms) this.carry = { charges: ARMS_BOOST.charges, cd: 0 };
    (this.freshRun(), this.scene).newRun(randomSeed(), true, false, undefined, this.levelOpts(lvl));
    this.scene.setTeach(teach);
    this.playing = true;
    this.paused = false;
    this.netWait = false;
    window.clearInterval(this.netPoll);
    this.announceStage();
  }

  private newJourney() {
    this.lives = KageManager.LIVES;
    this.deaths = 0;
    this.adsWatched = 0;
    this.lifeSpent = false;
    const st = this.scene?.sim.st;
    this.checkpoint = { ...EMPTY_CP, stage: st?.stage ?? 0 };
  }

  /** The next duel of a boss level, after a breather (lives and weapon carry over). */
  nextRound() {
    audio.unlock();
    audio.setWind(true);
    if (!this.scene || !this.level?.bosses) return;
    this.bossStart = Math.min(this.level.bosses.length - 1, this.bossStart + 1);
    this.scene.sprintHeld = false;
    (this.freshRun(), this.scene).newRun(randomSeed(), true, false, undefined, this.levelOpts(this.level));
    this.playing = true;
    this.paused = false;
    this.netWait = false;
    window.clearInterval(this.netPoll);
    this.announceStage();
  }

  /** what the next ad gives: three lives the first time this attempt, one each time after */
  get adLives() {
    return this.adsWatched === 0 ? 3 : 1;
  }
  /** a rewarded ad watched when out of lives: its lives added */
  grantLives() {
    this.lives = Math.max(this.lives, 0) + this.adLives;
    this.adsWatched++;
  }

  /** a fall in the running: one life spent; true if any are left (he gets up a little way back) */
  private spendLife() {
    this.lives = Math.max(0, this.lives - 1);
    this.deaths++;
    this.lifeSpent = true;
    this.pushHudNow();
    return this.lives > 0;
  }
  private pushHudNow() {
    if (this.scene) this.pushHud(this.scene.sim, true);
  }

  /** Carry on after lives were added: from where he fell (a fall in the running), else as a continue. */
  revive() {
    if (this.scene?.revive()) {
      audio.unlock();
      audio.setWind(true);
      this.scene.sprintHeld = false;
      this.lifeSpent = true;
      this.runContinued = true;
      this.playing = true;
      this.paused = false;
      return;
    }
    this.continueJourney();
  }

  /** Spend a life: carry on from the last milestone crossed (endless) or the level / second duel (campaign). */
  continueJourney() {
    audio.unlock();
    audio.setWind(true);
    if (!this.scene || this.lives <= 0) return;
    this.scene.sprintHeld = false;
    if (this.level) (this.freshRun(), this.scene).newRun(randomSeed(), true, false, undefined, this.levelOpts(this.level));
    else (this.freshRun(), this.scene).newRun(randomSeed(), true, false, this.checkpoint, this.endlessOpts(this.weapon));
    this.playing = true;
    this.paused = false;
    this.netWait = false;
    window.clearInterval(this.netPoll);
    this.announceStage();
  }

  /** Out of lives (or by choice): the journey / level starts over. */
  restart() {
    audio.unlock();
    audio.setWind(true);
    if (!this.scene) return;
    this.scene.sprintHeld = false;
    if (this.level) {
      // (lessons not yet given are still given)
      this.startLevel(this.level.n, this.weapon, this.prevPalette, this.scene.teaching);
      return;
    }
    (this.freshRun(), this.scene).newRun(randomSeed(), true, false, undefined, this.endlessOpts(this.weapon));
    this.playing = true;
    this.paused = false;
    this.netWait = false;
    window.clearInterval(this.netPoll);
    this.newJourney();
    this.announceStage();
  }

  home() {
    settle();
    audio.souls(null);
    audio.setPauseBed(false);
    audio.setWind(false);
    audio.setMusic(null);
    audio.duel(false);
    this.playing = false;
    this.paused = false;
    this.netWait = false;
    window.clearInterval(this.netPoll);
    this.level = null;
    this.scene?.newRun(randomSeed(), false, false, undefined, this.endlessOpts(null));
  }

  /** Attract mode: the autopilot plays (tests / ?demo=1; ?level=N plays a campaign level). */
  demo() {
    const q = new URLSearchParams(window.location.search);
    const lv = Number(q.get("level"));
    const w = q.get("weapon") as WeaponId | null;
    if (lv > 0 && this.scene) {
      this.level = levelDef(lv);
      this.weapon = w;
      this.bossStart = Number(q.get("boss")) || 0;
      // ?duel=1: start a run-then-duel level at its duel (testing)
      this.duelReached = q.get("duel") === "1";
      (this.freshRun(), this.scene).newRun(randomSeed(), true, true, undefined, this.levelOpts(this.level));
    } else (this.freshRun(), this.scene)?.newRun(randomSeed(), true, true, undefined, this.endlessOpts(w));
    this.playing = true;
    this.announceStage();
  }

  /** a remembered scene behind the run (fades in, holds, fades back) */
  showMemory(key: string, url: string, holdSec: number) {
    if (!this.playing || !this.scene) return;
    this.scene.onMemoryEnd = () => this.emit({ type: "memoryEnd" });
    this.scene.showMemory(key, url, holdSec);
  }
  preloadMemory(key: string, url: string) {
    this.scene?.preloadMemory(key, url);
  }
  /** the samurai's head in CSS pixels */
  heroScreen() {
    return this.scene?.heroHeadScreen() ?? null;
  }
  /** KAGE's head on screen in the sensei's fight (for his thoughts) */
  fightHead() {
    return this.scene?.fightHeadScreen() ?? null;
  }

  press(action: "jump" | "slash" | "throw" | "heavy" | "kick") {
    if (!this.scene || !this.playing || this.paused) return;
    audio.unlock();
    this.scene.press(action);
  }
  /** the ghost army: one of the weapons in his row */
  useArm(i: number) {
    if (!this.scene || !this.playing || this.paused) return;
    audio.unlock();
    this.scene.pressArm(i);
  }



  pause() {
    settle();
    if (!this.scene || !this.playing || this.paused || this.scene.sim.st.over) return;
    this.paused = true;
    this.scene.paused = true;
    this.lastFrameAt = 0;
    this.scene.sprintHeld = false;
    audio.setWind(false);
    audio.duel(false);
    audio.setPauseBed(true);
    this.emit({ type: "pause", paused: true });
  }
  resume() {
    if (!this.scene || !this.paused) return;
    // after the graphics were reset, only once they are back
    if (this.gpuWait) return;
    this.lastFrameAt = 0;
    this.emit({ type: "notice", kind: null, ready: true });
    // after a slow-connection pause, only once the scenery is here
    if (this.netWait) {
      if (!this.scene.sceneryReady()) return;
      this.netWait = false;
      this.emit({ type: "net", slow: false, ready: true });
    }
    this.paused = false;
    this.netWait = false;
    window.clearInterval(this.netPoll);
    this.scene.paused = false;
    audio.setPauseBed(false);
    audio.setWind(true);
    if (this.scene.sim.st.duel?.boss) audio.duel(true);
    this.emit({ type: "pause", paused: false });
  }
  togglePause() {
    this.paused ? this.resume() : this.pause();
  }

  setVolume(v: number) {
    audio.setVolume(v);
  }
  setMuted(m: boolean) {
    audio.setMuted(m);
  }

  private announceStage() {
    if (!this.scene) return;
    if (this.level) {
      const w = worldDef(this.level.world);
      this.emit({
        type: "stage", stage: this.level.n - 1, name: this.level.kind === "boss" ? this.level.title : w.name, kanji: this.level.kind === "boss" && !this.level.runBefore ? "決闘" : w.kanji, loop: 0,
        label: `LEVEL ${this.level.n}`,
      });
      return;
    }
    const s = this.scene.stageInfo();
    this.emit({ type: "stage", stage: s.index, name: s.name, kanji: s.kanji, loop: s.loop });
  }

  private onSimEvent(e: SimEvent, sim: Sim) {
    if ((e as { type: string }).type === "panel") return void this.emit({ type: "panel", art: (e as unknown as { art: string }).art });
    if ((e as { type: string }).type === "teach") {
      const t = e as unknown as { what: "jump" | "slash" | null; left: number };
      return void this.emit({ type: "teach", what: t.what, left: t.left });
    }
    switch (e.type) {
      case "restCue":
        this.emit({ type: "restCue", i: e.i });
        break;
      case "rest":
        this.emit({ type: "rest", i: e.i });
        break;
      case "restHalt":
        this.emit({ type: "restHalt", i: e.i });
        break;
      case "restEnd":
        this.emit({ type: "restEnd", i: e.i });
        break;
      case "step":
        audio.step();
        break;
      case "jump":
        audio.jump();
        break;
      case "land":
        audio.land(e.impact > 700);
        break;
      case "floatLand":
        audio.floatLand(e.impact);
        break;
      case "slash":
        audio.swish();
        break;
      case "pthrow":
        audio.knife();
        break;
      case "weapon":
        if (e.kind === "naginata" || e.kind === "odachi") audio.heavy(e.kind === "odachi");
        else if (e.kind === "kusarigama" || e.kind === "chain-kunai") audio.chain();
        this.pushHud(sim, true);
        break;
      case "weaponReady":
        audio.ready();
        this.pushHud(sim, true);
        break;
      case "whiff":
        audio.whiff();
        this.emit({ type: "whiff" });
        break;
      case "kill":
        // (the big ones go down with the blade's ring)
        if (e.kind === "crawler") audio.heavyCut();
        else audio.hit();
        if (this.playing) haptic(e.combo >= 5 ? 30 : 18);
        this.emit({ type: "kill", combo: e.combo });
        this.pushHud(sim, true);
        break;
      case "windup":
        audio.windup(e.kind);
        break;
      case "throw":
        if (e.kind === "arrow") audio.arrow();
        else e.kind === "knife" ? audio.knife() : audio.star();
        break;
      case "fphase":
        if (e.phase === "fight" && this.tally.t0 < 0) this.tally.t0 = sim.st.t;
        if (e.phase === "won" && sim.st.fight) {
          this.tally.time = Math.max(0, sim.st.t - (this.tally.t0 < 0 ? sim.st.t : this.tally.t0));
          this.tally.life = Math.max(0, Math.min(1, sim.st.fight.k.hp / FIGHT.hp));
          // (the sensei: what counts is the final form; the lesson can't be won)
          if (sim.st.fight.sx) this.tally.taken = sim.st.fight.sx.hits2;
        }
        this.pushHud(sim, true);
        if (e.phase === "fight") audio.bossEnter();
        if (e.phase === "finisher") audio.finisher();
        // the Gravekeeper's end: his dying roar as the blade goes in (or as he simply falls)
        if (sim.st.fight?.foe === "grave" && !this.graveDying && (e.phase === "finisher" || e.phase === "won")) {
          this.graveDying = true;
          audio.graveDeath();
        }
        if (e.phase === "won" && sim.st.fight && !sim.st.fight.sx) this.emit({ type: "victory", boss: sim.st.duel?.boss?.id ?? "", flawless: sim.st.fight.taken === 0 });
        if (e.phase === "finish" || e.phase === "ko") haptic(40);
        break;
      case "fstory":
        this.emit({ type: "fightStory", id: e.id });
        break;
      case "fsay":
        this.emit({ type: "fightSay", id: e.id, who: e.who, text: e.text });
        if (e.who === "oni") {
          audio.oniGrowl(true);
          haptic(40);
        } else audio.tick();
        break;
      case "fstage":
        // the lesson is over: the music falls away as Aki runs; it comes back with the thousand souls
        if (e.stage === "fall") audio.setMusic(null);
        if (e.stage === "p2") {
          audio.boom(true);
          haptic(50);
          if (this.level?.duelMusic) audio.setMusic(this.level.duelMusic);
        }
        if (e.stage === "oni") {
          audio.oniGrowl(true);
          audio.crack();
          haptic(60);
        }
        // the souls (begun under the scream's page) keep pouring into him, louder, until the flash
        if (e.stage === "rise") {
          audio.souls(0.7);
          window.setTimeout(() => audio.souls(0.85), 1800);
          window.setTimeout(() => audio.souls(1), 3600);
        }
        if (e.stage === "p2") audio.souls(null);
        if (e.stage === "broken") audio.setMusic(null);
        this.pushHud(sim, true);
        break;
      case "fslay":
        audio.finisher();
        haptic(80);
        break;
      case "fsurge":
        audio.unlockChime(0.4);
        haptic(20);
        break;
      case "ftele":
        audio.dodge();
        if (e.out) audio.whiff();
        break;
      case "fhit": {
        const d = this.tally;
        if (e.by === "k" && !e.blocked) {
          d.hits++;
          d.string = Math.max(d.string, ++d.run);
        } else if (e.by === "n" && !e.blocked) {
          d.taken++;
          d.run = 0;
        } else if (e.by === "n" && e.blocked) d.blocks++;
      }
        // the Gravekeeper on his last breath (a quarter of his life left): the roar he came in with, once
        const gf = sim.st.fight;
        if (e.by === "k" && gf?.foe === "grave" && !this.graveLast && gf.n.hp > 0 && gf.n.hp <= gf.nMax * 0.25) {
          this.graveLast = true;
          audio.graveRoar(true);
        }
        if (e.blocked) audio.clash();
        else if (e.by === "n") audio.hurt();
        else audio.bossHit();
        // (the sensei's fight: blades meeting ring like the Gravekeeper's iron)
        if (gf?.foe === "sensei" && (this.clangSkip = !this.clangSkip)) audio.graveClub(!!gf.sx?.hybrid);
        haptic(e.by === "n" && !e.blocked ? 22 : 10);
        this.pushHud(sim, true);
        break;
      case "fswing":
        // the Oni in him: the fist meets the stone (the Gravekeeper's club), a moment after he raises it
        if (e.by === "n" && sim.st.fight?.foe === "sensei" && e.move === "hslam") window.setTimeout(() => audio.graveClub(true), 700);
        // the Gravekeeper raising his club for a slam or a quake: now and then a growl (never twice running)
        if (e.by === "n" && sim.st.fight?.foe === "grave" && (e.move === "gslam" || e.move === "gquake")) {
          this.growlSkip = !this.growlSkip && Math.random() < 0.5;
          if (this.growlSkip) audio.graveGrowl(true);
        }
        // his cuts: the katana through the air, and now and then his shout (never two in a row); hers: a lighter whoosh
        if (e.by === "k") {
          audio.swish();
          if (e.move !== "chain" && (this.kiaiSkip = !this.kiaiSkip && Math.random() < 0.45)) audio.kiai();
        } else audio.whiff();
        break;
      case "fpull":
        audio.chain();
        break;
      // the Gravekeeper: the ground breaking for the dead, one of them cut down, the quake
      case "fsummon":
        audio.graveGrowl();
        audio.crack();
        audio.grind(true);
        break;
      case "fminion":
        if (e.dead) this.tally.dead++;
        audio.ghostHit(false);
        if (e.dead) audio.ghostFade();
        break;
      case "ffire":
        audio.jump();
        audio.ghostFade();
        break;
      case "fstun":
        audio.boom(false);
        haptic(25);
        break;
      case "fstomp":
        audio.graveStep();
        haptic(8);
        break;
      case "fquake":
        audio.boom(true);
        haptic(30);
        break;
      case "fjump":
        audio.jump();
        break;
      case "pickup":
        audio.pickup();
        haptic(24);
        this.emit({ type: "pickup", weapon: e.weapon });
        this.pushHud(sim, true);
        break;
      case "gustWarn":
        audio.gustWarn();
        this.emit({ type: "gustWarn" });
        break;
      case "gust":
        audio.gust();
        break;
      case "dodgeStep":
        audio.dodge();
        break;
      case "bossEvade":
        audio.whiff();
        break;
      case "bossLand":
        audio.land(true);
        haptic(20);
        break;
      case "stuck":
        audio.stuck();
        break;
      case "ehit":
        audio.crack();
        if (this.playing) haptic(22);
        this.pushHud(sim, true);
        break;
      case "shatter":
        audio.crack();
        break;
      case "slam":
        audio.boom(true);
        if (this.playing) haptic(40);
        break;
      case "rthrow":
        audio.boom(e.kind === "boulder");
        break;
      case "shards":
        audio.shards(e.phase);
        break;
      case "dodge":
        audio.dodge();
        break;
      case "deflect":
        audio.guard();
        break;
      case "death":
        if (!this.level) this.emit({ type: "fell", score: sim.score, distance: Math.floor(sim.distance) });
        // the blow that fells him, felt (a fall, softer: there is nothing to hit)
        if (this.playing) haptic(e.cause === "fall" ? 24 : 45);
        audio.death(e.cause === "fall");
        audio.setWind(false);
        audio.duel(false);
        break;
      case "respawn":
        // back up, a little way back: the run goes on
        audio.setWind(true);
        this.pushHud(sim, true);
        break;
      case "epilogue":
        // the fight is over: the duel music falls away to the wind
        audio.duel(false);
        audio.setWind(true);
        this.emit({ type: "epilogue" });
        break;
      case "bossEnter":
        crumb(`boss ${e.id} enters`);
        this.duelReached = true;
        this.tally = KageManager.freshTally(e.id);
        audio.bossEnter();
        if (e.id === "gravekeeper") {
          audio.prepGrave();
          audio.graveRoar();
          this.graveDying = false;
          this.graveLast = false;
        }
        // a duel with its own music: it takes over (otherwise the drum bed)
        if (this.level?.duelMusic) audio.setMusic(this.level.duelMusic);
        else audio.duel(true);
        this.emit({ type: "boss", id: e.id, order: e.order, quiet: !!this.level?.standDuel });
        this.pushHud(sim, true);
        break;
      case "bossTele":
        audio.cue(e.counter);
        break;
      case "bossZone":
        audio.zone();
        break;
      case "clash":
        audio.clash();
        break;
      case "evade":
        audio.dodge();
        break;
      case "early":
        audio.whiff();
        break;
      case "guard":
        audio.guard();
        break;
      case "bossHit":
        audio.bossHit();
        this.pushHud(sim, true);
        break;
      case "bossPhase":
        audio.bossEnter();
        this.pushHud(sim, true);
        break;
      case "finisher":
        audio.finisher();
        if (e.last) audio.duel(false);
        this.pushHud(sim, true);
        break;
      case "ghit":
        audio.ghostHit(e.ghost === "heavy" || e.ghost === "brute");
        if (this.playing) haptic(10);
        break;
      case "gdie":
        audio.ghostFade();
        break;
      case "gwind":
        audio.windup("sword");
        break;
      case "hordeSurge":
        audio.boom(true);
        haptic(40);
        break;
      case "hordeEnd":
        audio.stage();
        this.pushHud(sim, true);
        break;
      case "phurt":
        audio.hurt();
        this.pushHud(sim, true);
        break;
      case "stage": {
        if (this.level) {
          // the prologue gives way to the level's own world
          audio.stage();
          break;
        }
        // a milestone: remember the journey so far so a fall can resume here
        this.checkpoint = {
          stage: e.stage, points: sim.st.points, kills: sim.st.kills, bestCombo: sim.st.bestCombo,
          sprintBonus: sim.st.sprintBonus, distance: sim.distance, stagesCleared: sim.st.stagesCleared,
        };
        audio.stage();
        const s = stageAt(e.stage);
        this.emit({ type: "stage", stage: e.stage, name: s.name, kanji: s.kanji, loop: s.loop });
        break;
      }
    }
  }

  private pushHud(sim: Sim, force = false) {
    const now = performance.now();
    // (a fight's cues are read on the frame: every 33 ms there, 100 ms elsewhere)
    if (!force && now - this.lastHud < (sim.st.fight ? 33 : 100)) return;
    this.lastHud = now;
    const w = sim.st.wpn;
    const b = sim.st.duel?.boss;
    const place = this.level ? (this.level.kind === "boss" || this.level.horde ? this.level.title : worldDef(this.level.world).name) : stageAt(sim.st.stage).name;
    this.emit({
      type: "hud",
      hud: {
        score: sim.score, distance: Math.floor(sim.distance), combo: sim.st.combo, multiplier: sim.multiplier, kills: sim.st.kills, stage: sim.st.stage,
        sprinting: sim.st.boost > 0.5, lives: this.lives, level: this.level?.n ?? 0, place,
        weapon: !sim.st.horde && w.id && sim.st.stage >= w.fromStage ? { id: w.id, charges: w.charges, cd: w.cd, cdLen: w.cdLen ?? WEAPON.cooldown, usable: sim.weaponReady, free: w.id === "obsidian-shards" && sim.shardsFree } : null,
        stand: sim.standing,
        fight: sim.st.fight ? {
          stage: sim.st.fight.sx?.stage, st: sim.st.fight.sx?.st, phase: sim.st.fight.phase, pt: sim.st.fight.pt, clock: Math.ceil(sim.st.fight.clock), khp: sim.st.fight.k.hp, nhp: Math.ceil((sim.st.fight.n.hp / (sim.st.fight.nMax || 100)) * 100),
          name: b ? BOSSES[b.id].name : "", kanji: b ? BOSSES[b.id].kanji : "", flawless: sim.st.fight.taken === 0, him: sim.st.fight.foe !== "kunoichi", foe: sim.st.fight.foe, face: graveFace(sim.st.fight),
          cue: fightCue(sim.st.fight),
        } : null,
        arms: sim.st.horde ? sim.st.horde.arms.map((a) => ({ id: a.id!, charges: a.charges, cd: a.cd, usable: a.charges > 0 && a.lock <= 0 && !a.chain })) : null,
        fightArms: sim.st.fightArms && (sim.st.fight || !this.level) ? sim.st.fightArms.map((a) => ({ id: a.id!, charges: a.charges, cd: a.cd, usable: a.charges > 0 && a.lock <= 0 })) : null,
        horde: sim.st.horde ? { t: Math.min(sim.st.horde.t, HORDE.duration), dur: HORDE.duration, php: sim.st.php, phpMax: HORDE.kageHp, left: sim.st.horde.ghosts.filter((g) => g.st !== "die").length, ended: sim.st.horde.ended } : null,
        duel: b && b.mode !== "gone" ? { id: b.id, name: BOSSES[b.id].name, kanji: BOSSES[b.id].kanji, hp: b.hp, max: b.max, phase: b.phase, php: sim.st.php, phpMax: DUEL.playerHp } : null,
      },
    });
  }

  private slowFrames = 0;
  private comicOff = false;
  /** paused because the graphics were reset; resume waits until they are back */
  private gpuWait = false;
  private gpuTimer = 0;
  /** real time of the last frame, and recent long freezes (the strain watchdog) */
  private lastFrameAt = 0;
  private hitches: number[] = [];
  private lastLowMem = -1e9;
  /**
   * Memory is running low (the native app's warning, or the strain watchdog): free what is not on screen, take
   * the resolution down a step, and pause with a notice so the run is not lost to a crash.
   */
  lowMemory(source: string) {
    crumb(`low memory (${source})`);
    this.scene?.trimMemory();
    if (this.dpr > 1) {
      this.dpr = Math.max(1, this.dpr - 0.5);
      this.onResize();
    }
    const now = performance.now();
    if (now - this.lastLowMem < 20000) return; // tidy up every time, interrupt the player at most every 20 s
    this.lastLowMem = now;
    if (this.playing && !this.paused) {
      this.pause();
      if (this.paused) this.emit({ type: "notice", kind: "memory", ready: true });
    }
  }
  private onGpuLost = (e: Event) => {
    // allow the browser to give the drawing surface back
    e.preventDefault();
    crumb("graphics context lost");
    this.gpuWait = true;
    if (this.playing && !this.paused) this.pause();
    this.emit({ type: "notice", kind: "gpu", ready: false });
    window.clearTimeout(this.gpuTimer);
    // if the graphics never come back, offer a reload instead of a dead screen
    this.gpuTimer = window.setTimeout(() => this.gpuWait && this.emit({ type: "notice", kind: "gpu", ready: false, failed: true }), 6000);
  };
  private onGpuRestored = () => {
    crumb("graphics context restored");
    window.clearTimeout(this.gpuTimer);
    // the browser restores the surface after its own handlers: re-send the painted canvases a beat later
    window.setTimeout(() => this.scene?.restoreGraphics(), 50);
    this.gpuWait = false;
    this.emit({ type: "notice", kind: "gpu", ready: true });
  };
  private onNativeMemory = () => this.lowMemory("native");
  /** paused because the scenery had not arrived; resume waits until it has */
  private netWait = false;
  /** recent frame intervals (ms), and whether the Low Power Mode notice has been shown this session */
  private frameIv: number[] = [];
  private powerShown = false;
  private netPoll = 0;
  private onFrame(sim: Sim) {
    // the strain watchdog: two long freezes (over 0.7 s, with the game in view) within 15 s mean the device is
    // struggling, usually for memory: lighten the game and pause before it falls over (not in the attract
    // mode or tests, whose fast-forwarding freezes the page on purpose)
    const now = performance.now();
    if (this.lastFrameAt && !document.hidden && sim.st.t > 3 && now - this.lastFrameAt > 700 && !/demo=1|cast=1|autopilot=1|nofreeze=1/.test(window.location.search)) {
      this.hitches = [...this.hitches.filter((h) => now - h < 15000), now];
      if (this.hitches.length >= 2) {
        this.hitches = [];
        this.lowMemory("freezes");
      }
    }
    // Low Power Mode: the phone holds the page to 30 frames a second, evenly (a struggling phone is uneven).
    // Fast scenery at 30 reads as flicker, so say so once, paused, rather than let it look broken.
    if (this.lastFrameAt && !document.hidden) {
      const iv = now - this.lastFrameAt;
      this.frameIv.push(iv);
      if (this.frameIv.length > 90) this.frameIv.shift();
      if (!this.powerShown && this.playing && !this.paused && sim.st.t > 2 && this.frameIv.length >= 90 && !/demo=1|cast=1|autopilot=1|nofreeze=1/.test(window.location.search)) {
        const s = [...this.frameIv].sort((a, b) => a - b), med = s[45];
        const even = this.frameIv.filter((v) => Math.abs(v - 33.3) < 4).length / this.frameIv.length;
        if (med > 30 && med < 37 && even > 0.8) {
          this.powerShown = true;
          this.pause();
          if (this.paused) this.emit({ type: "notice", kind: "power", ready: true });
        }
      }
    }
    this.lastFrameAt = now;
    // the painted scenery has not arrived in time (2.5 s missing from the screen, after the run's first
    // seconds, when the opening chunks may still be on their way): pause, tell the player, resume once it is here
    // (Level 7's rocks: from the very start too, since the run cannot begin without them)
    if (!this.paused && !this.netWait && this.scene && (sim.st.t > 3 || this.scene.waitingForRocks) && Math.max(this.scene.sceneryWaiting(), this.scene.assetsWaiting()) > 2500) {
      this.pause();
      if (this.paused) {
        this.netWait = true;
        this.emit({ type: "net", slow: true, ready: false });
        window.clearInterval(this.netPoll);
        this.netPoll = window.setInterval(() => {
          if (!this.scene || !this.netWait) return window.clearInterval(this.netPoll);
          if (this.scene.sceneryReady() && this.scene.assetsReady()) {
            window.clearInterval(this.netPoll);
            this.emit({ type: "net", slow: true, ready: true });
          }
        }, 250);
      }
    }
    this.pushHud(sim);
    const b = sim.st.duel?.boss;
    beat({
      level: this.level?.n ?? 0,
      m: Math.round(sim.distance),
      fps: Math.round(this.game.loop.actualFps),
      dpr: this.dpr,
      comic: !this.comicOff,
      boss: b ? `${b.id} ${b.mode}` : null,
      tex: this.game.textures.getTextureKeys().length,
      gnd: this.scene?.groundAlive() ?? 0,
      ...(this.scene?.loadStats() ?? {}),
    });
    audio.setRush(sim.st.over ? 0 : sim.st.boost);
    // adaptive resolution: if the device struggles, render at lower pixel density
    if (this.powerShown) {
      // (capped at 30 by Low Power Mode, not struggling: nothing to lighten)
    } else if (this.dpr > 1 && sim.st.t > 3) {
      this.slowFrames = this.game.loop.actualFps < 42 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
      if (this.slowFrames > 120) {
        this.slowFrames = 0;
        this.dpr = Math.max(1, this.dpr - 0.5);
        crumb(`lowering resolution to ${this.dpr}x (slow phone)`);
        this.onResize();
      }
    } else if (this.dpr <= 1 && sim.st.t > 6 && !this.comicOff) {
      // still struggling at the lowest resolution: drop the print pass
      this.slowFrames = this.game.loop.actualFps < 34 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
      if (this.slowFrames > 180 && !/demo=1|cast=1|autopilot=1|nofreeze=1/.test(window.location.search)) {
        this.comicOff = true;
        this.scene?.disableComic();
      }
    }
  }

  private keepWeapon(sim: Sim) {
    // (the ghost army's row is its own: what the next level carries is untouched by it)
    if (sim.st.horde) return;
    this.carry = { charges: sim.st.wpn.charges, cd: sim.st.wpn.cd };
  }

  private onOver(sim: Sim) {
    settle();
    this.playing = false;
    this.keepWeapon(sim);
    if (!this.lifeSpent) {
      this.lives = Math.max(0, this.lives - 1);
      this.deaths++;
    }
    this.lifeSpent = false;
    audio.duel(false);
    const banked = this.killsBanked;
    this.killsBanked = sim.st.kills;
    const resume = this.level
      ? this.level.kind === "boss" && (this.bossStart > 0 || this.duelReached) ? ((nm: string) => (/^the /i.test(nm) ? nm : `the ${nm}`))(BOSSES[this.level.bosses![this.bossStart]].name) : `the start of Level ${this.level.n}`
      : stageAt(this.checkpoint.stage).name;
    this.emit({
      type: "over",
      stats: {
        score: sim.score,
        distance: Math.floor(sim.distance),
        kills: sim.st.kills,
        bestCombo: sim.st.bestCombo,
        stagesCleared: sim.st.stagesCleared,
        stage: sim.st.stage,
        cause: sim.st.player.cause,
        livesLeft: this.lives,
        freshKills: Math.max(0, sim.st.kills - banked),
        continued: this.runContinued,
        runAt: this.runAt,
        checkpointStage: this.checkpoint.stage,
        level: this.level?.n ?? 0,
        resumeLabel: resume,
      },
    });
  }

  private onComplete(sim: Sim) {
    settle();
    if (!this.level) return;
    this.playing = false;
    this.keepWeapon(sim);
    audio.duel(false);
    audio.complete();
    const stats: CompleteStats = { level: this.level.n, score: sim.score, distance: Math.floor(sim.distance), kills: sim.st.kills, bestCombo: sim.st.bestCombo, time: sim.st.t };
    if (this.level.kind === "boss" && this.tally.foe) {
      const { t0: _t0, run: _run, ...d } = this.tally;
      stats.duel = d;
      stats.score = this.duelScore(d);
      stats.time = d.time;
    }
    const bs = this.level.bosses;
    if (this.level.kind === "boss" && bs && this.bossStart + 1 < bs.length) {
      this.roundScore += stats.score;
      this.emit({ type: "round", stats: { ...stats, score: this.roundScore }, won: bs[this.bossStart], next: bs[this.bossStart + 1], round: this.bossStart + 1, rounds: bs.length });
      return;
    }
    stats.score += this.roundScore;
    this.roundScore = 0;
    const st = starsFor(this.level, {
      livesLost: this.deaths,
      kills: sim.st.kills,
      foes: sim.course.enemies.length,
      life: stats.duel?.life,
      taken: stats.duel?.taken,
    });
    stats.stars = st.stars;
    stats.starsMet = st.met;
    this.prevPalette = undefined;
    this.emit({ type: "complete", stats });
  }

  destroy() {
    window.removeEventListener("resize", this.onResize);
    window.visualViewport?.removeEventListener("resize", this.onResize);
    window.removeEventListener("kage:memorywarning", this.onNativeMemory);
    this.game?.canvas?.removeEventListener("webglcontextlost", this.onGpuLost);
    this.game?.canvas?.removeEventListener("webglcontextrestored", this.onGpuRestored);
    window.clearTimeout(this.gpuTimer);
    this.sizeWatch?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.releaseSprint);
    audio.duel(false);
    this.listeners.clear();
    this.game.destroy(true);
  }
}
