/**
 * The single bridge between React and the game. React subscribes to sparse
 * events (HUD every ~100 ms, stage changes, game over); nothing re-renders per frame.
 */
import * as Phaser from "phaser";
import { audio } from "./audio/AudioManager";
import { KageScene, type Checkpoint } from "./render/KageScene";
import { THROW, overrideStageLength, stageAt } from "./sim/config";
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
  knives: number;
  canThrow: boolean;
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
}
export type KageEvent =
  | { type: "hud"; hud: Hud }
  | { type: "stage"; stage: number; name: string; kanji: string; loop: number }
  | { type: "kill"; combo: number }
  | { type: "whiff" }
  | { type: "over"; stats: OverStats }
  | { type: "pause"; paused: boolean }
  | { type: "ready" };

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
  private checkpoint: Checkpoint = { stage: 0, points: 0, kills: 0, bestCombo: 0, sprintBonus: 0, distance: 0, stagesCleared: 0 };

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

  /** Begin running from the home screen frame (the samurai simply sets off). */
  start() {
    audio.unlock();
    audio.start();
    audio.setWind(true);
    if (!this.scene) return;
    this.scene.running = true;
    this.playing = true;
    this.paused = false;
    this.newJourney();
    this.announceStage();
  }

  private newJourney() {
    this.lives = KageManager.LIVES;
    const st = this.scene?.sim.st;
    this.checkpoint = { stage: st?.stage ?? 0, points: 0, kills: 0, bestCombo: 0, sprintBonus: 0, distance: 0, stagesCleared: 0 };
  }

  /** Spend a life: carry on from the last milestone crossed. */
  continueJourney() {
    audio.unlock();
    audio.setWind(true);
    if (!this.scene || this.lives <= 0) return;
    this.scene.sprintHeld = false;
    this.scene.newRun(randomSeed(), true, false, this.checkpoint);
    this.playing = true;
    this.paused = false;
    this.announceStage();
  }

  restart() {
    audio.unlock();
    audio.setWind(true);
    if (!this.scene) return;
    this.scene.sprintHeld = false;
    this.scene.newRun(randomSeed(), true);
    this.playing = true;
    this.paused = false;
    this.newJourney();
    this.announceStage();
  }

  home() {
    audio.setWind(false);
    this.playing = false;
    this.paused = false;
    this.scene?.newRun(randomSeed(), false);
  }

  /** Attract mode: the autopilot plays (used for tests / ?demo=1). */
  demo() {
    this.scene?.newRun(randomSeed(), true, true);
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
    this.emit({ type: "pause", paused: true });
  }
  resume() {
    if (!this.scene || !this.paused) return;
    this.paused = false;
    this.scene.paused = false;
    audio.setWind(true);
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
      case "knives":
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
      case "death":
        audio.death(e.cause === "fall");
        audio.setWind(false);
        break;
      case "stage": {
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
    this.emit({
      type: "hud",
      hud: { score: sim.score, distance: Math.floor(sim.distance), combo: sim.st.combo, multiplier: sim.multiplier, kills: sim.st.kills, stage: sim.st.stage, sprinting: sim.st.boost > 0.5,
        lives: this.lives, knives: sim.st.player.knives, canThrow: sim.st.stage >= THROW.unlockStage },
    });
  }

  private slowFrames = 0;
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
    }
  }

  private onOver(sim: Sim) {
    this.playing = false;
    this.lives = Math.max(0, this.lives - 1);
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
      },
    });
  }

  destroy() {
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.releaseSprint);
    this.listeners.clear();
    this.game.destroy(true);
  }
}
