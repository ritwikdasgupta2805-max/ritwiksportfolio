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
import * as Phaser from "phaser";
import { audio } from "./audio/AudioManager";
import { KageScene, type Checkpoint, type RunOpts } from "./render/KageScene";
import { DUEL, WEAPON, overrideStageLength, stageAt } from "./sim/config";
import { BOSSES, levelDef, worldDef, type BossId, type LevelDef, type WeaponId } from "./sim/campaign";
import { endlessSetup, levelSetup } from "./sim/levelPlan";
import { randomSeed } from "./sim/rng";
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
  weapon: { id: WeaponId; charges: number; cd: number; usable: boolean } | null;
  duel: { id: BossId; name: string; kanji: string; hp: number; max: number; phase: number; php: number; phpMax: number } | null;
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
}
export type KageEvent =
  | { type: "hud"; hud: Hud }
  | { type: "stage"; stage: number; name: string; kanji: string; loop: number; label?: string }
  | { type: "kill"; combo: number }
  | { type: "whiff" }
  | { type: "over"; stats: OverStats }
  | { type: "complete"; stats: CompleteStats }
  | { type: "boss"; id: BossId; order: number }
  | { type: "pause"; paused: boolean }
  | { type: "ready" };

const EMPTY_CP: Checkpoint = { stage: 0, points: 0, kills: 0, bestCombo: 0, sprintBonus: 0, distance: 0, stagesCleared: 0 };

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
  private checkpoint: Checkpoint = { ...EMPTY_CP };
  /** campaign state for the run in progress */
  level: LevelDef | null = null;
  private weapon: WeaponId | null = null;
  private prevPalette: string | undefined;
  /** charges / cooldown carried between attempts and levels */
  private carry: { charges: number; cd: number } = { charges: WEAPON.charges, cd: 0 };
  private bossStart = 0;

  constructor(parent: HTMLElement) {
    this.parent = parent;
    const sl = Number(new URLSearchParams(window.location.search).get("stagelen"));
    if (sl > 0) overrideStageLength(sl);
    const q = Number(new URLSearchParams(window.location.search).get("dpr"));
    this.dpr = q > 0 ? q : Math.min(window.devicePixelRatio || 1, 2);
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
          onComplete: (sim: Sim) => this.onComplete(sim),
        },
      },
    );
    this.game.events.once("ready", () => {
      this.scene = this.game.scene.getScene("kage") as KageScene;
      this.emit({ type: "ready" });
    });
    window.addEventListener("resize", this.onResize);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.releaseSprint);
  }

  private onKeyUp = (e: KeyboardEvent) => {
    if (["ShiftLeft", "ShiftRight", "ArrowRight", "KeyD"].includes(e.code)) this.setSprint(false);
  };
  private releaseSprint = () => this.setSprint(false);

  /** Hold to run faster. */
  setSprint(on: boolean) {
    if (!this.scene) return;
    if (on && (!this.playing || this.paused)) return;
    if (on && !this.scene.sprintHeld) audio.unlock();
    this.scene.sprintHeld = on;
  }

  private onResize = () => {
    const w = Math.max(1, this.parent.clientWidth), h = Math.max(1, this.parent.clientHeight);
    this.game.scale.resize(Math.round(w * this.dpr), Math.round(h * this.dpr));
    this.game.scale.setZoom(1 / this.dpr);
  };
  private onVisibility = () => {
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
    return { setup: endlessSetup(), sim: { weapon: weapon ?? "knives", weaponFromStage: weapon ? 0 : 1, weaponState: this.carry }, endless: true };
  }
  private levelOpts(lvl: LevelDef): RunOpts {
    return {
      setup: levelSetup(lvl, this.prevPalette),
      sim: { weapon: this.weapon, weaponFromStage: 0, weaponState: this.carry, bosses: lvl.bosses, bossStart: this.bossStart },
      level: lvl,
      endless: false,
    };
  }

  /** The endless journey from the home screen (the samurai simply sets off). */
  start(weapon: WeaponId | null = null) {
    audio.unlock();
    audio.start();
    audio.setWind(true);
    if (!this.scene) return;
    this.level = null;
    this.weapon = weapon;
    this.scene.newRun(randomSeed(), true, false, undefined, this.endlessOpts(weapon));
    this.playing = true;
    this.paused = false;
    this.newJourney();
    this.announceStage();
  }

  /** Begin a campaign level with a chosen secondary weapon (or none). */
  startLevel(n: number, weapon: WeaponId | null, prevPalette?: string) {
    audio.unlock();
    audio.start();
    audio.setWind(true);
    if (!this.scene) return;
    const lvl = levelDef(n);
    this.level = lvl;
    this.weapon = weapon;
    this.prevPalette = prevPalette;
    this.bossStart = 0;
    this.lives = KageManager.LIVES;
    this.checkpoint = { ...EMPTY_CP };
    this.scene.sprintHeld = false;
    this.scene.newRun(randomSeed(), true, false, undefined, this.levelOpts(lvl));
    this.playing = true;
    this.paused = false;
    this.announceStage();
  }

  private newJourney() {
    this.lives = KageManager.LIVES;
    const st = this.scene?.sim.st;
    this.checkpoint = { ...EMPTY_CP, stage: st?.stage ?? 0 };
  }

  /** Spend a life: carry on from the last milestone crossed (endless) or the level / second duel (campaign). */
  continueJourney() {
    audio.unlock();
    audio.setWind(true);
    if (!this.scene || this.lives <= 0) return;
    this.scene.sprintHeld = false;
    if (this.level) this.scene.newRun(randomSeed(), true, false, undefined, this.levelOpts(this.level));
    else this.scene.newRun(randomSeed(), true, false, this.checkpoint, this.endlessOpts(this.weapon));
    this.playing = true;
    this.paused = false;
    this.announceStage();
  }

  /** Out of lives (or by choice): the journey / level starts over. */
  restart() {
    audio.unlock();
    audio.setWind(true);
    if (!this.scene) return;
    this.scene.sprintHeld = false;
    if (this.level) {
      this.startLevel(this.level.n, this.weapon, this.prevPalette);
      return;
    }
    this.scene.newRun(randomSeed(), true, false, undefined, this.endlessOpts(this.weapon));
    this.playing = true;
    this.paused = false;
    this.newJourney();
    this.announceStage();
  }

  home() {
    audio.setWind(false);
    audio.duel(false);
    this.playing = false;
    this.paused = false;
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
      this.scene.newRun(randomSeed(), true, true, undefined, this.levelOpts(this.level));
    } else this.scene?.newRun(randomSeed(), true, true, undefined, this.endlessOpts(w));
    this.playing = true;
    this.announceStage();
  }

  press(action: "jump" | "slash" | "throw") {
    if (!this.scene || !this.playing || this.paused) return;
    audio.unlock();
    this.scene.press(action);
  }

  pause() {
    if (!this.scene || !this.playing || this.paused || this.scene.sim.st.over) return;
    this.paused = true;
    this.scene.paused = true;
    this.scene.sprintHeld = false;
    audio.setWind(false);
    audio.duel(false);
    this.emit({ type: "pause", paused: true });
  }
  resume() {
    if (!this.scene || !this.paused) return;
    this.paused = false;
    this.scene.paused = false;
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
        type: "stage", stage: this.level.n - 1, name: this.level.kind === "boss" ? this.level.title : w.name, kanji: this.level.kind === "boss" ? "決闘" : w.kanji, loop: 0,
        label: `LEVEL ${this.level.n}`,
      });
      return;
    }
    const s = this.scene.stageInfo();
    this.emit({ type: "stage", stage: s.index, name: s.name, kanji: s.kanji, loop: s.loop });
  }

  private onSimEvent(e: SimEvent, sim: Sim) {
    switch (e.type) {
      case "step":
        audio.step();
        break;
      case "jump":
        audio.jump();
        break;
      case "land":
        audio.land(e.impact > 700);
        break;
      case "slash":
        audio.swish();
        break;
      case "pthrow":
        audio.knife();
        break;
      case "weapon":
        if (e.kind === "naginata" || e.kind === "odachi") audio.heavy(e.kind === "odachi");
        else if (e.kind === "kusarigama") audio.chain();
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
        audio.hit();
        this.emit({ type: "kill", combo: e.combo });
        this.pushHud(sim, true);
        break;
      case "windup":
        audio.windup(e.kind);
        break;
      case "throw":
        e.kind === "knife" ? audio.knife() : audio.star();
        break;
      case "stuck":
        audio.stuck();
        break;
      case "dodge":
        audio.dodge();
        break;
      case "deflect":
        audio.guard();
        break;
      case "death":
        audio.death(e.cause === "fall");
        audio.setWind(false);
        audio.duel(false);
        break;
      case "bossEnter":
        audio.bossEnter();
        audio.duel(true);
        this.bossStart = e.order;
        this.emit({ type: "boss", id: e.id, order: e.order });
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
    if (!force && now - this.lastHud < 100) return;
    this.lastHud = now;
    const w = sim.st.wpn;
    const b = sim.st.duel?.boss;
    const place = this.level ? (this.level.kind === "boss" ? this.level.title : worldDef(this.level.world).name) : stageAt(sim.st.stage).name;
    this.emit({
      type: "hud",
      hud: {
        score: sim.score, distance: Math.floor(sim.distance), combo: sim.st.combo, multiplier: sim.multiplier, kills: sim.st.kills, stage: sim.st.stage,
        sprinting: sim.st.boost > 0.5, lives: this.lives, level: this.level?.n ?? 0, place,
        weapon: w.id && sim.st.stage >= w.fromStage ? { id: w.id, charges: w.charges, cd: w.cd, usable: sim.weaponReady } : null,
        duel: b && b.mode !== "gone" ? { id: b.id, name: BOSSES[b.id].name, kanji: BOSSES[b.id].kanji, hp: b.hp, max: b.max, phase: b.phase, php: sim.st.php, phpMax: DUEL.playerHp } : null,
      },
    });
  }

  private slowFrames = 0;
  private comicOff = false;
  private onFrame(sim: Sim) {
    this.pushHud(sim);
    audio.setRush(sim.st.over ? 0 : sim.st.boost);
    // adaptive resolution: if the device struggles, render at lower pixel density
    if (this.dpr > 1 && sim.st.t > 3) {
      this.slowFrames = this.game.loop.actualFps < 42 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
      if (this.slowFrames > 120) {
        this.slowFrames = 0;
        this.dpr = Math.max(1, this.dpr - 0.5);
        this.onResize();
      }
    } else if (this.dpr <= 1 && sim.st.t > 6 && !this.comicOff) {
      // still struggling at the lowest resolution: drop the print pass
      this.slowFrames = this.game.loop.actualFps < 34 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
      if (this.slowFrames > 180 && !/demo=1|cast=1/.test(window.location.search)) {
        this.comicOff = true;
        this.scene?.disableComic();
      }
    }
  }

  private keepWeapon(sim: Sim) {
    this.carry = { charges: sim.st.wpn.charges, cd: sim.st.wpn.cd };
  }

  private onOver(sim: Sim) {
    this.playing = false;
    this.keepWeapon(sim);
    this.lives = Math.max(0, this.lives - 1);
    audio.duel(false);
    const resume = this.level
      ? this.level.kind === "boss" && this.bossStart > 0 ? `the ${BOSSES[this.level.bosses![1]].name}` : `the start of Level ${this.level.n}`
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
        checkpointStage: this.checkpoint.stage,
        level: this.level?.n ?? 0,
        resumeLabel: resume,
      },
    });
  }

  private onComplete(sim: Sim) {
    if (!this.level) return;
    this.playing = false;
    this.keepWeapon(sim);
    audio.duel(false);
    audio.complete();
    this.prevPalette = undefined;
    this.emit({ type: "complete", stats: { level: this.level.n, score: sim.score, distance: Math.floor(sim.distance), kills: sim.st.kills, bestCombo: sim.st.bestCombo, time: sim.st.t } });
  }

  destroy() {
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.releaseSprint);
    audio.duel(false);
    this.listeners.clear();
    this.game.destroy(true);
  }
}
