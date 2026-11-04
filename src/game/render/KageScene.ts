/**
 * Draws the simulation. Three cameras:
 *   bg    – sky, sun, clouds, far/mid/near parallax (screen pixels)
 *   world – terrain, samurai, enemies, projectiles, effects (zoomed world units)
 *   fg    – grass in front of the action, depth fade, petals, flashes
 */
import * as Phaser from "phaser";
import { DUEL, ENEMY, SLASH, STEP, WEAPON, stageAt } from "../sim/config";
import { createRun, type TerrainGenerator } from "../sim/generator";
import { AutoPilot } from "../sim/autopilot";
import { randomSeed } from "../sim/rng";
import type { Sim, SimEvent, SimInput } from "../sim/sim";
import type { Platform } from "../sim/course";
import { audio } from "../audio/AudioManager";
import { EnvironmentDirector } from "./environment";
import { ENEMY_FAR, ENEMY_INK, HERO_FAR, HERO_INK, blendTerrain, lerpColor, paletteByKey, paletteFor, type Palette } from "./palettes";
import { endlessSetup, type RunSetup } from "../sim/levelPlan";
import type { SimOptions } from "../sim/sim";
import { DuelPilot } from "../sim/duelpilot";
import { attackOf } from "../sim/boss";
import type { LevelDef } from "../sim/campaign";
import { enemyPose, heroPose, type HeroAnim } from "./poses";
import { bladeSegment, drawGlint, drawRig, type RigStyle } from "./rig";
import { CanvasPen, drawPlatform, platformBounds } from "./terrainArt";
import { BossView } from "./bossView";
import { ComicFX, hexToRgb } from "./comicFx";
import { BASE_POSE, CharacterView, type CastId } from "./character";
import { enemyFrame, heroFrame } from "./charPoses";
import { newBoss, type BossState } from "../sim/boss";
import type { BossId } from "../sim/campaign";

/** Progress saved when a milestone (the start of a world) is crossed. */
export interface Checkpoint {
  stage: number;
  points: number;
  kills: number;
  bestCombo: number;
  sprintBonus: number;
  distance: number;
  stagesCleared: number;
}

export interface SceneHooks {
  onEvent: (e: SimEvent, sim: Sim) => void;
  onFrame: (sim: Sim) => void;
  onOver: (sim: Sim) => void;
  onComplete: (sim: Sim) => void;
}

/** What a run is: the endless journey, or one campaign level with its weapon and bosses. */
export interface RunOpts {
  setup: RunSetup;
  sim: SimOptions;
  level?: LevelDef;
  endless: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: number;
  g: number;
  kind: "dot" | "puff" | "cut" | "streak" | "burst";
  a?: number;
}

const HERO_STYLE: RigStyle = { costume: "ronin", ink: HERO_INK, far: HERO_FAR, accent: 0x8a6b2a, steel: 0x3b414d, edge: 0xeef3fa };

export class KageScene extends Phaser.Scene {
  hooks!: SceneHooks;
  sim!: Sim;
  gen!: TerrainGenerator;
  running = false;
  paused = false;
  demo = false;
  private pilot: AutoPilot | null = null;
  private acc = 0;
  private input0: SimInput = { jump: false, slash: false };
  private slowmo = 0;
  private overSent = false;

  private bgLayer!: Phaser.GameObjects.Layer;
  private worldLayer!: Phaser.GameObjects.Layer;
  private fgLayer!: Phaser.GameObjects.Layer;
  private worldCam!: Phaser.Cameras.Scene2D.Camera;
  private fgCam!: Phaser.Cameras.Scene2D.Camera;

  private env!: EnvironmentDirector;
  private flash!: Phaser.GameObjects.Rectangle;
  /** where each stage's ground begins (for blending terrain colours across a boundary) */
  private stageStart = new Map<number, number>();

  private terrain = new Map<number, { img: Phaser.GameObjects.Image; body: Phaser.GameObjects.Rectangle | null; key: string; x1: number }>();
  private actors!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private trail: { base: { x: number; y: number }; tip: { x: number; y: number }; t: number }[] = [];
  private popups: { text: Phaser.GameObjects.Text; life: number; x: number; y: number }[] = [];

  private anim: HeroAnim = { phase: 0, swordOut: 0 };
  private duelPilot: DuelPilot | null = null;
  private completeSent = false;
  private completeT = 0;
  private bossView: BossView | null = null;
  private heroView: CharacterView | null = null;
  private enemyViews = new Map<number, CharacterView>();
  private enemyView(id: number, cast: CastId) {
    let v = this.enemyViews.get(id);
    if (!v) {
      v = new CharacterView(this, this.worldLayer, cast, this.worldLayer.getIndex(this.actors));
      this.enemyViews.set(id, v);
    }
    return v;
  }
  private bossFlash = 0;
  private bossHidden = false;
  private duelK = 0;
  private badges: Record<string, Phaser.GameObjects.Text> = {};
  private letterbox: Phaser.GameObjects.Rectangle[] = [];
  private letterK = 0;
  private reveal: { view: BossView; t: number; bg: Phaser.GameObjects.Graphics; maskG: Phaser.GameObjects.Graphics; b: BossState } | null = null;
  private showReveal(id: BossId) {
    this.hideReveal();
    const W = this.scale.width, H = this.scale.height;
    const bg = this.add.graphics().setDepth(13);
    this.fgLayer.add(bg);
    const view = new BossView(this, null, id);
    view.container.setDepth(14);
    this.fgLayer.add(view.container);
    const maskG = this.make.graphics({}, false);
    const pts = [{ x: W * 0.52, y: H * 0.1 }, { x: W * 0.97, y: H * 0.06 }, { x: W * 0.95, y: H * 0.6 }, { x: W * 0.5, y: H * 0.64 }];
    maskG.fillStyle(0xffffff).fillPoints(pts, true);
    view.container.setMask(maskG.createGeometryMask());
    const b = newBoss(id, 0);
    b.mode = "chase";
    b.facing = -1;
    this.reveal = { view, t: 0, bg, maskG, b };
  }
  private hideReveal() {
    if (!this.reveal) return;
    this.reveal.view.destroy();
    this.reveal.bg.destroy();
    this.reveal.maskG.destroy();
    this.reveal = null;
  }
  private drawReveal(dt: number) {
    const r = this.reveal;
    if (!r) return;
    r.t += dt;
    if (r.t > 2.5) return this.hideReveal();
    const W = this.scale.width, H = this.scale.height;
    const k = Math.min(1, r.t / 0.22) * (r.t > 2.2 ? Math.max(0, 1 - (r.t - 2.2) / 0.3) : 1);
    const off = (1 - k) * W * 0.5;
    const pts = [{ x: W * 0.52 + off, y: H * 0.1 }, { x: W * 0.97 + off, y: H * 0.06 }, { x: W * 0.95 + off, y: H * 0.6 }, { x: W * 0.5 + off, y: H * 0.64 }];
    r.maskG.clear().fillStyle(0xffffff).fillPoints(pts, true);
    const pal = this.env.palette;
    const c1 = Phaser.Display.Color.HexStringToColor(pal.sky[1]).color, c2 = Phaser.Display.Color.HexStringToColor(pal.sky[3]).color;
    r.bg.clear();
    r.bg.fillStyle(c1, 1).fillPoints(pts, true);
    // speed rays behind the boss, in the world's light colour
    const cx = W * 0.74 + off, cy = H * 0.34;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + r.t * 0.4;
      r.bg.fillStyle(c2, 0.55).fillTriangle(cx, cy, cx + Math.cos(a) * W, cy + Math.sin(a) * W, cx + Math.cos(a + 0.09) * W, cy + Math.sin(a + 0.09) * W);
    }
    r.bg.setMask(r.maskG.createGeometryMask());
    // the boss, close up: stepping in, weapon levelled
    const z = (H * 0.6) / 110;
    r.view.zoom = z;
    r.view.update2(r.b, W * 0.8 + off, H * 0.66 + z * 18, this.t, dt, 0xffffff, 0, () => H * 0.66 + z * 18);
    this.uiG.lineStyle(4 * this.dpr, 0x0a0b10, k).strokePoints(pts, true);
  }
  /** screen-space overlay for telegraphs and popups: always crisp, never under the print pass */
  private uiG!: Phaser.GameObjects.Graphics;
  /** world → screen (device pixels) through the gameplay camera */
  private toScreen(x: number, y: number) {
    const v = this.worldCam.worldView;
    return { x: (x - v.x) * this.zoom, y: (y - v.y) * this.zoom };
  }
  private comic: ComicFX[] = [];
  private impact = 0;
  /** an impact frame: the picture snaps to ink and paper for a beat */
  impactFrame(sec = 0.07) {
    this.impact = Math.max(this.impact, sec);
  }
  /** weak GPUs: drop the print pass (keeps colour, loses dots and ink) */
  disableComic() {
    if (!this.comic.length) return;
    this.cameras.main.resetPostPipeline();
    this.worldCam.resetPostPipeline();
    this.comic = [];
  }
  private updateComic(dt: number) {
    if (!this.comic.length) return;
    this.impact = Math.max(0, this.impact - dt);
    const d = this.dpr;
    const pal = this.env.palette;
    const shadow = hexToRgb(Phaser.Display.Color.HexStringToColor(pal.far[1]).color);
    const [bg, world] = this.comic;
    bg.dot = 5.5 * d; bg.halftone = 0.5; bg.ink = 0.75; bg.inkW = 1.4 * d; bg.mis = 1.2 * d; bg.grain = 0.035; bg.shadow = shadow;
    bg.fade = 0.3; bg.fadeCol = hexToRgb(Phaser.Display.Color.HexStringToColor(pal.fog).color);
    world.dot = 4 * d; world.halftone = 0.16; world.ink = 0.9; world.inkW = 1.1 * d; world.mis = 0.8 * d; world.grain = 0.02; world.shadow = shadow;
    const imp = this.impact > 0 ? 1 : 0;
    bg.impact = imp;
    world.impact = imp;
  }
  private bigSlash = 0;
  private t = 0;
  private camX = 0;
  private camY = 0;
  private viewW = 600;
  private zoom = 1;
  private playerFrac = 0.22;
  private baseViewW = 1000;
  private feetFrac = 0.56;
  private shake = 0;
  private lead = 0;
  private dpr = 1;

  constructor() {
    super("kage");
  }

  init(data: { hooks: SceneHooks; dpr: number; startStage?: number }) {
    this.hooks = data.hooks;
    this.dpr = data.dpr;
    this.startStage = data.startStage ?? 0;
  }

  create() {
    this.bgLayer = this.add.layer();
    this.worldLayer = this.add.layer();
    this.fgLayer = this.add.layer();
    const W = this.scale.width, H = this.scale.height;
    const bgCam = this.cameras.main;
    this.worldCam = this.cameras.add(0, 0, W, H);
    this.fgCam = this.cameras.add(0, 0, W, H);
    bgCam.ignore([this.worldLayer, this.fgLayer]);
    // the print pass (WebGL only; the canvas renderer simply shows clean colour)
    if (this.renderer.type === Phaser.WEBGL && new URLSearchParams(window.location.search).get("flat") !== "1") {
      const r = this.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
      if (!r.pipelines.getPostPipeline("ComicFX")) r.pipelines.addPostPipeline("ComicFX", ComicFX);
      bgCam.setPostPipeline(ComicFX);
      this.worldCam.setPostPipeline(ComicFX);
      this.comic = [bgCam.getPostPipeline(ComicFX) as ComicFX, this.worldCam.getPostPipeline(ComicFX) as ComicFX];
    }
    this.worldCam.ignore([this.bgLayer, this.fgLayer]);
    this.fgCam.ignore([this.bgLayer, this.worldLayer]);

    this.actors = this.add.graphics();
    this.fx = this.add.graphics();
    this.worldLayer.add([this.actors, this.fx]);

    this.env = new EnvironmentDirector(this, this.bgLayer, this.fgLayer);
    this.heroView = new CharacterView(this, this.worldLayer, "hero", this.worldLayer.getIndex(this.fx));
    this.flash = this.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0).setDepth(10);
    this.uiG = this.add.graphics().setDepth(15);
    this.fgLayer.add(this.uiG);
    this.fgLayer.add(this.flash);

    for (let i = 0; i < 6; i++) {
      const tx = this.add.text(0, 0, "", { fontFamily: "Bangers, 'Shippori Mincho', sans-serif", fontSize: "20px", color: "#fff6dc", stroke: "#0a0b10", strokeThickness: 5, shadow: { offsetX: 2, offsetY: 2, color: "#ff2a8a", fill: true } }).setOrigin(0.5).setAlpha(0);
      this.fgLayer.add(tx.setDepth(16));
      this.popups.push({ text: tx, life: 0, x: 0, y: 0 });
    }

    for (const [k, ch] of Object.entries({ slash: "SLASH!", jump: "JUMP!", sprint: "SPRINT!", open: "STRIKE!", ready: "READY" })) {
      const tx = this.add.text(0, 0, ch, { fontFamily: "Bangers, 'Shippori Mincho', sans-serif", fontSize: "21px", color: "#ffffff", stroke: "#0a0b10", strokeThickness: 4 }).setOrigin(0.5).setVisible(false);
      this.fgLayer.add(tx.setDepth(16));
      this.badges[k] = tx;
    }
    for (let i = 0; i < 2; i++) {
      const r = this.add.rectangle(0, 0, 10, 10, 0x05060a, 1).setOrigin(0).setDepth(20).setVisible(false);
      this.fgLayer.add(r);
      this.letterbox.push(r);
    }
    this.scale.on("resize", this.layout, this);
    this.newRun(randomSeed(), false);
    this.layout();
  }

  // ───────────────────────────── runs
  private debugRig = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("rig") === "1";
  private fastTest = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("fast") === "1";
  /** test hook: begin at a later stage (?stage=N) */
  startStage = 0;

  /** the stage this run's course began at (a milestone when continuing) */
  private runStage = 0;

  /** the current run's makeup (reused by restarts and continues) */
  runOpts: RunOpts = { setup: endlessSetup(), sim: { weapon: "knives", weaponFromStage: 1 }, endless: true };
  /** the palette a stage index shows in this run */
  palOf(stage: number): Palette {
    const ks = this.runOpts.setup.palettes;
    const i = Math.max(0, stage);
    return paletteByKey(this.runOpts.endless ? ks[i % ks.length] : ks[Math.min(i, ks.length - 1)]);
  }

  newRun(seed: number, run: boolean, demo = false, cp?: Checkpoint, opts?: RunOpts) {
    if (opts) this.runOpts = opts;
    const stage = cp?.stage ?? (this.runOpts.endless ? this.startStage : 0);
    this.runStage = stage;
    const { sim, gen } = createRun(seed, stage, this.runOpts.setup.plan);
    sim.configure(this.runOpts.sim);
    if (cp) {
      Object.assign(sim.st, {
        points: cp.points, kills: cp.kills, bestCombo: cp.bestCombo, sprintBonus: cp.sprintBonus,
        baseDistance: cp.distance, stagesCleared: cp.stagesCleared, combo: 0,
      });
    }
    this.runId++;
    this.sim = sim;
    this.gen = gen;
    this.running = run;
    this.demo = demo;
    this.pilot = demo ? new AutoPilot(0) : null;
    this.duelPilot = demo && sim.st.duel ? new DuelPilot(0.02, true) : null;
    this.completeSent = false;
    this.completeT = 0;
    this.dropBoss();
    this.hideReveal();
    for (const v of this.enemyViews.values()) v.destroy();
    this.enemyViews.clear();
    this.heroView?.teleport(sim.st.player.x);
    this.paused = false;
    this.acc = 0;
    this.slowmo = 0;
    this.overSent = false;
    this.particles = [];
    this.trail = [];
    this.anim = { phase: 0, swordOut: 0 };
    for (const id of [...this.terrain.keys()]) this.dropTerrain(id);
    this.camX = sim.st.player.x;
    this.camY = sim.st.player.y;
    this.stageStart.clear();
    this.env.resolve = (i) => this.palOf(i);
    this.env.reset(sim.st.stage);
  }

  /** held sprint input (touch or keyboard) */
  sprintHeld = false;

  press(action: "jump" | "slash" | "throw") {
    if (action === "jump") this.input0.jump = true;
    else if (action === "throw") this.input0.throw = true;
    else this.input0.slash = true;
  }

  // ───────────────────────────── layout
  private layout() {
    const W = this.scale.width, H = this.scale.height;
    const landscape = W > H;
    // portrait still shows ≥ 510 units ahead, more than any enemy's trigger range
    this.baseViewW = landscape ? 1000 : 640;
    this.viewW = this.baseViewW * (1 - 0.12 * this.duelK);
    this.playerFrac = landscape ? 0.25 : 0.2;
    this.feetFrac = landscape ? 0.64 : 0.56;
    this.zoom = W / this.viewW;
    this.cameras.main.setSize(W, H);
    this.worldCam.setSize(W, H).setZoom(this.zoom);
    this.fgCam.setSize(W, H);
    this.flash.setSize(W, H);
  }

  // ───────────────────────────── environment
  /** Backdrop scale: follows the world zoom, but never taller than the screen allows (landscape). */
  private get bgScale() {
    return Math.min(this.zoom, this.scale.height / 1150);
  }

  private updateEnvironment(dt: number) {
    const st = this.sim.st;
    this.env.update(dt, {
      W: this.scale.width,
      H: this.scale.height,
      zoom: this.zoom,
      z: this.bgScale,
      ground: this.feetFrac * this.scale.height,
      camX: this.camX,
      camY: this.camY,
      t: this.t,
      speed: this.running && !st.over && !this.paused ? st.speed : 12,
    });
  }

  // ───────────────────────────── loop
  /** ?rig=1 debug sheet: poses drawn large for art review */
  private rigSheet() {
    const g = this.actors;
    g.clear();
    this.fx.clear();
    const z = this.zoom;
    const W = this.scale.width / z;
    const p = this.sim.st.player;
    const baseX = this.camX - this.viewW * this.playerFrac;
    const top = this.camY - (this.feetFrac) * (this.scale.height / z);
    const items: { pose: ReturnType<typeof heroPose>; style: RigStyle; flip?: boolean }[] = [];
    const t = this.t;
    const fakeP = { ...p, alive: true, grounded: true, slashT: -1, groundT: 1 };
    for (let i = 0; i < 4; i++) items.push({ pose: heroPose(fakeP, { phase: i / 4 + (t % 1) * 0, swordOut: 0 }, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, grounded: false, airT: 0.2, vy: -400 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, grounded: false, airT: 0.5, vy: 500 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, slashT: 0.04, slashN: 1 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose({ ...fakeP, slashT: 0.12, slashN: 1 }, this.anim, t, true), style: HERO_STYLE });
    items.push({ pose: heroPose(fakeP, this.anim, t, false), style: HERO_STYLE });
    const pal = paletteFor(0);
    const es = (kind: "sword" | "knife" | "star", phase: "idle" | "windup", tt: number) =>
      enemyPose({ id: 1, kind, x: 0, y: 0, minX: 0, phase, t: tt, thrown: 0, aggression: 1, deadT: 0, aim: null }, t);
    const st = (c: "bandit" | "shinobi" | "cloak"): RigStyle => ({ costume: c, ink: ENEMY_INK, far: ENEMY_FAR, accent: pal.enemyAccent, steel: 0x40434d, edge: 0xdfe5ee, eye: 0xff3b3b });
    items.push({ pose: es("sword", "idle", 0), style: st("bandit"), flip: true });
    items.push({ pose: es("sword", "windup", 0.3), style: st("bandit"), flip: true });
    items.push({ pose: es("knife", "idle", 0), style: st("shinobi"), flip: true });
    items.push({ pose: es("knife", "windup", 0.3), style: st("shinobi"), flip: true });
    items.push({ pose: es("star", "idle", 0), style: st("cloak"), flip: true });
    items.push({ pose: es("star", "windup", 0.3), style: st("cloak"), flip: true });
    const cols = 5, sc = 1.6;
    items.forEach((it, i) => {
      const cx = baseX + (W / cols) * (i % cols) + W / cols / 2;
      const cy = top + 150 + Math.floor(i / cols) * 160;
      g.fillStyle(0xffffff, 0.5).fillRect(cx - W / cols / 2 + 4, cy - 140, W / cols - 8, 150);
      drawRig(g, it.pose, cx, cy, it.style, { t, scale: sc, flip: it.flip });
    });
  }

  /** ?bossart=<id> quality gate: the boss in every animation state, at gameplay scale beside the samurai, and close up */
  private gallery: { view: BossView; b: BossState; x: number; y: number; scale: number; label: Phaser.GameObjects.Text }[] = [];
  private galleryId = (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("bossart")) || "";
  private bossGallery(dt: number) {
    const id = (this.galleryId === "1" ? "crimson-ronin" : this.galleryId) as BossId;
    const z = this.zoom;
    const W = this.scale.width / z;
    const baseX = this.camX - this.viewW * this.playerFrac;
    const top = this.camY - this.feetFrac * (this.scale.height / z);
    if (!this.gallery.length) {
      const states: [string, (b: BossState) => void][] = [
        ["run", (b) => { b.mode = "chase"; b.facing = 1; }],
        ["guard", (b) => { b.mode = "chase"; b.facing = -1; }],
        ["prep", (b) => { b.mode = "attack"; b.attack = id === "crimson-ronin" ? "charge" : "slide"; b.t = 0.5; b.scale = 1; }],
        ["strike", (b) => { b.mode = "attack"; b.attack = id === "crimson-ronin" ? "charge" : "slide"; b.t = 1.05; b.scale = 1; }],
        ["raise", (b) => { b.mode = "attack"; b.attack = id === "crimson-ronin" ? "double" : "volley"; b.t = 0.5; b.scale = 1; b.air = 0; }],
        ["open", (b) => { b.mode = "open"; b.t = 0.5; }],
        ["hurt", (b) => { b.mode = "hurt"; b.t = 0.2; }],
        ["defeat", (b) => { b.mode = "defeat"; b.t = 1.0; }],
      ];
      states.forEach(([name, f], i) => {
        const b = newBoss(id, 0);
        f(b);
        const view = new BossView(this, this.worldLayer, id);
        const label = this.add.text(0, 0, name, { fontFamily: "sans-serif", fontSize: "11px", color: "#ffffff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5, 0);
        this.worldLayer.add(label);
        this.gallery.push({ view, b, x: 0, y: 0, scale: 1, label });
      });
      // a close-up (3x) of the guard pose
      const b = newBoss(id, 0);
      b.mode = "chase";
      b.facing = -1;
      const view = new BossView(this, this.worldLayer, id);
      const label = this.add.text(0, 0, "close-up", { fontFamily: "sans-serif", fontSize: "11px", color: "#ffffff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5, 0);
      this.worldLayer.add(label);
      this.gallery.push({ view, b, x: 0, y: 0, scale: 3.2, label });
    }
    const cols = 5;
    const g = this.actors;
    g.clear();
    this.fx.clear();
    // the gallery runs with the world so cloth trails as it would in a duel
    this.camX += dt * 320;
    this.gallery.forEach((it, i) => {
      const big = it.scale > 1;
      const cx = big ? baseX + W * 0.83 : baseX + 60 + (W * 0.62 / cols) * (i % cols) + 30;
      const cy = big ? top + 470 : top + 200 + Math.floor(i / cols) * 200;
      it.view.scale = it.scale;
      it.view.update2(it.b, cx, cy, this.t, dt, 0xffffff, 0);
      it.label.setPosition(cx, cy + 6).setScale(1 / Math.max(0.6, this.zoom / this.dpr));
      if (!big && i === 0) {
        // the samurai at the same scale, for reference
        const hp = heroPose({ ...this.sim.st.player, alive: true, grounded: true, slashT: -1, groundT: 1 }, { phase: (this.t * 1.5) % 1, swordOut: 0 }, this.t, true);
        drawRig(g, hp, cx - 46, cy, HERO_STYLE, { t: this.t });
      }
    });
  }

  /** ?cast=1: every character at gameplay scale and 3× (running), plus a Ronin and a Kunoichi running both ways and turning */
  private castViews: { v: CharacterView; kind: string; big: boolean; i: number }[] = [];
  private castMode = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("cast") === "1";
  private castTime = 0;
  private castSheet(dt: number) {
    const z = this.zoom;
    const W = this.scale.width / z;
    this.camX += dt * 300;
    const baseX = this.camX - this.viewW * this.playerFrac;
    const top = this.camY - this.feetFrac * (this.scale.height / z);
    this.castTime += dt;
    const kinds: CastId[] = ["hero", "bandit", "shinobi", "monk"];
    if (!this.castViews.length) {
      kinds.forEach((k, i) => this.castViews.push({ v: new CharacterView(this, this.worldLayer, k), kind: k, big: false, i }));
      kinds.forEach((k, i) => this.castViews.push({ v: new CharacterView(this, this.worldLayer, k), kind: k, big: true, i }));
      this.castViews.push({ v: new CharacterView(this, this.worldLayer, "crimson-ronin"), kind: "ronin-turns", big: false, i: 0 });
      this.castViews.push({ v: new CharacterView(this, this.worldLayer, "silent-kunoichi"), kind: "kunoichi-turns", big: false, i: 1 });
      for (const c of this.castViews) if (c.big) c.v.zoom = 2.6;
    }
    this.actors.clear();
    this.fx.clear();
    const T = this.castTime;
    for (const c of this.castViews) {
      const light = 0xffffff;
      if (c.kind.endsWith("turns")) {
        // run right ahead, brake, turn, charge left (toward the camera's left), turn back: velocity-true
        const cyc = T % 4;
        const rel = cyc < 1.6 ? -200 + cyc * 250 : cyc < 2.0 ? 200 - (cyc - 1.6) * 300 : cyc < 3.2 ? 80 - (cyc - 2) * 520 : -544 + (cyc - 3.2) * 430;
        const facing: -1 | 1 = cyc < 1.75 || cyc >= 3.25 ? 1 : -1;
        const x = baseX + W * 0.55 + rel - 120 + c.i * 40, y = top + 250 + c.i * 130;
        const pose = c.kind.startsWith("ronin") ? { ...BASE_POSE, lean: 0.3, armSwing: 26, upperF: 0, foreF: 60, weapon: Math.PI - 0.5, twoHand: 0 } : { ...BASE_POSE, lean: 0.55, upperF: -55, foreF: -70, upperB: -60, foreB: -75, weapon: Math.PI - 0.25, weaponB: Math.PI - 0.15, twoHand: 0, armSwing: 8 };
        c.v.update({ x, y, facing, pose, legs: "gait", grounded: true, dt, t: this.t, light, groundAt: () => y });
        continue;
      }
      const x = c.big ? baseX + 120 + c.i * 230 : baseX + 70 + c.i * 70;
      const y = c.big ? top + 380 : top + 150;
      const fake = { ...this.sim.st.player, x, y, alive: true, grounded: true, slashT: -1, throwT: -1, act: null, groundT: 1, landImpact: 0 };
      const o = c.kind === "hero" ? heroFrame(fake, { guard: 0 }, this.t, true) : enemyFrame({ id: c.i, kind: c.kind === "bandit" ? "sword" : c.kind === "shinobi" ? "knife" : "star", x, y, minX: 0, phase: "advance", t: 0.2, thrown: 0, aggression: 1, deadT: 0, aim: null }, this.t);
      if (c.kind !== "hero") o.pose.armSwing = 24;
      c.v.update({ x, y, facing: 1, pose: o.pose, legs: "gait", grounded: true, dt, t: this.t, light, groundAt: () => y });
    }
  }

  update(_time: number, deltaMs: number) {
    if (this.castMode) {
      const d = Math.min(0.05, deltaMs / 1000);
      this.t += d;
      this.updateCamera(0);
      this.updateEnvironment(0);
      this.castSheet(d);
      return;
    }
    if (this.galleryId) {
      this.t += deltaMs / 1000;
      this.updateCamera(0);
      this.updateEnvironment(0);
      this.syncTerrain();
      this.bossGallery(Math.min(0.05, deltaMs / 1000));
      return;
    }
    if (this.debugRig) {
      this.t += deltaMs / 1000;
      this.updateCamera(0);
      this.updateEnvironment(0);
      this.rigSheet();
      return;
    }
    const dt = Math.min(this.fastTest ? 0.25 : 0.05, deltaMs / 1000);
    this.t += dt;
    const sim = this.sim;
    const p = sim.st.player;

    if (this.running && !this.paused) {
      this.gen.pump(sim.course, p.x + 4200, 3);
      const scale = this.slowmo > 0 ? 0.35 : 1;
      this.slowmo = Math.max(0, this.slowmo - dt);
      this.acc += dt * scale;
      let n = 0;
      while (this.acc >= STEP && n++ < (this.fastTest ? 40 : 14)) {
        const inp = this.duelPilot && sim.st.duel?.boss ? this.duelPilot.input(sim) : this.pilot ? this.pilot.input(sim) : { ...this.input0, sprint: this.sprintHeld };
        sim.step(inp);
        this.input0 = { jump: false, slash: false, throw: false };
        this.acc -= STEP;
        for (const e of sim.events) this.onSimEvent(e);
        sim.events.length = 0;
      }
      if (sim.st.over && !this.overSent && p.deadT > 1.0) {
        this.overSent = true;
        this.hooks.onOver(sim);
      }
      if (sim.st.complete && !this.completeSent) {
        this.completeT += dt;
        if (this.completeT > (sim.st.duel ? 0.3 : 1.7)) {
          this.completeSent = true;
          this.hooks.onComplete(sim);
        }
      }
      this.hooks.onFrame(sim);
    } else if (!this.running) {
      // home screen: let the world breathe
      this.camX += dt * 14;
    }

    // duels draw the camera in a little, so the boss reads larger
    const wantDuel = sim.st.duel && sim.st.duel.boss && sim.st.duel.boss.mode !== "gone" ? 1 : 0;
    const dk = this.duelK + (wantDuel - this.duelK) * Math.min(1, dt * 1.5);
    if (Math.abs(dk - this.duelK) > 0.0005) {
      this.duelK = dk;
      this.layout();
    }
    this.updateCamera(dt);
    this.updateEnvironment(this.paused ? 0 : dt);
    this.syncTerrain();
    this.drawActors(this.paused ? 0 : dt);
    this.drawLetterbox(dt);
    this.drawReveal(dt);
    this.updateComic(dt);
    const fa = Math.max(0, this.flash.alpha - dt * 3);
    this.flash.setAlpha(fa).setVisible(fa > 0.001);
  }

  private updateCamera(dt: number) {
    const p = this.sim.st.player;
    const H = this.scale.height;
    if (this.running) this.camX = p.x;
    let ty = this.camY;
    if (p.alive) {
      if (p.grounded) ty = p.y;
      else if (p.y < this.camY - 120) ty = p.y + 120;
      else if (p.y > this.camY + 60) ty = Math.min(p.y - 60, this.camY + 400);
    }
    this.camY += (ty - this.camY) * Math.min(1, dt * (p.grounded ? 5 : 2.5));
    const viewH = H / this.zoom;
    this.lead += ((this.sim.st.boost || 0) - this.lead) * Math.min(1, dt * 3);
    let cx = this.camX + this.viewW * (0.5 - this.playerFrac + 0.05 * this.lead);
    let cy = this.camY - (this.feetFrac - 0.5) * viewH;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      cx += (Math.random() - 0.5) * 8 * this.shake * 10;
      cy += (Math.random() - 0.5) * 8 * this.shake * 10;
    }
    this.worldCam.centerOn(cx, cy);
  }

  private syncTerrain() {
    const course = this.sim.course;
    const left = this.camX - this.viewW * this.playerFrac - 300;
    const right = left + this.viewW + 700;
    const ps = course.platforms;
    let made = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.x1 < left || p.x0 > right) continue;
      if (this.terrain.has(p.id)) continue;
      if (made++ > 2) break; // spread texture work over frames
      const b = platformBounds(p);
      const w = b.x1 - b.x0, h = b.y1 - b.y0;
      const res = Math.min(this.zoom, 2, 2048 / w);
      const c = document.createElement("canvas");
      c.width = Math.ceil(w * res);
      c.height = Math.ceil(h * res);
      // ground colours ease across the platform when it spans a world boundary
      const k0 = this.terrainK(p, p.x0), k1 = this.terrainK(p, p.x1);
      const palAt = (k: number) => (k <= 0 || p.stage === 0 ? this.palOf(p.stage - (k <= 0 && p.stage > 0 ? 1 : 0)) : blendTerrain(this.palOf(p.stage - 1), this.palOf(p.stage), k));
      const pal = palAt(k0);
      const obs = course.obstacles.filter((o) => o.x >= p.x0 && o.x < p.x1);
      drawPlatform(new CanvasPen(c.getContext("2d")!, b.x0, b.y0, res), p, ps[i - 1], ps[i + 1], pal, obs);
      if (Math.abs(k1 - k0) > 0.01) {
        const c2 = document.createElement("canvas");
        c2.width = c.width;
        c2.height = c.height;
        const g2 = c2.getContext("2d")!;
        drawPlatform(new CanvasPen(g2, b.x0, b.y0, res), p, ps[i - 1], ps[i + 1], palAt(k1), obs);
        const m = g2.createLinearGradient((p.x0 - b.x0) * res, 0, (p.x1 - b.x0) * res, 0);
        m.addColorStop(0, "rgba(0,0,0,0)");
        m.addColorStop(1, "rgba(0,0,0,1)");
        g2.globalCompositeOperation = "destination-in";
        g2.fillStyle = m;
        g2.fillRect(0, 0, c2.width, c2.height);
        c.getContext("2d")!.drawImage(c2, 0, 0);
      }
      const key = `plat-${p.id}-${this.runId}`;
      this.textures.addCanvas(key, c);
      const img = this.add.image(b.x0, b.y0, key).setOrigin(0).setScale(1 / res);
      let body: Phaser.GameObjects.Rectangle | null = null;
      if (p.kind !== "bridge") {
        const taper = p.kind === "stone" ? 14 : p.kind === "ledge" ? 8 : 0;
        body = this.add.rectangle(p.x0 + taper * 0.5, b.y1 - 1, p.x1 - p.x0 - taper, 1600, lerpColor(palAt((k0 + k1) / 2).body, 0x07080c, 0.82)).setOrigin(0);
        this.worldLayer.addAt(body, 0);
      }
      this.worldLayer.addAt(img, 0);
      this.terrain.set(p.id, { img, body, key, x1: p.x1 });
    }
    for (const [id, t] of this.terrain) if (t.x1 < left - 400) this.dropTerrain(id);
  }

  /** How far (0…1) the ground at x has eased into its stage's colours. */
  private terrainK(p: Platform, x: number) {
    for (const c of this.sim.course.chunks) if (!this.stageStart.has(c.stage)) this.stageStart.set(c.stage, c.x0);
    const start = this.stageStart.get(p.stage);
    if (start === undefined || !isFinite(start) || p.stage === this.runStage) return 1;
    const k = Math.max(0, Math.min(1, (x - start) / 3400));
    return k * k * (3 - 2 * k);
  }

  private runId = 0;
  private dropTerrain(id: number) {
    const t = this.terrain.get(id);
    if (!t) return;
    t.img.destroy();
    t.body?.destroy();
    this.textures.remove(t.key);
    this.terrain.delete(id);
  }

  // ───────────────────────────── events → effects
  private onSimEvent(e: SimEvent) {
    const sim = this.sim;
    const p = sim.st.player;
    const pal = this.palOf(sim.st.stage);
    switch (e.type) {
      case "jump":
        this.puff(e.x, e.y, 4, pal);
        break;
      case "land":
        if (e.impact > 500) this.puff(e.x, e.y, 6, pal);
        break;
      case "slash":
        this.trail = [];
        this.anim.swordOut = 0.42;
        break;
      case "kill": {
        this.burst(e.x, e.y - 40, 30);
        this.cut(e.x, e.y - 36);
        this.shake = 0.08;
        this.flash.setFillStyle(0xffffff).setAlpha(0.12);
        this.popup(e.x, e.y - 92, e.combo > 1 ? `+${e.points}  COMBO ×${e.combo}` : `+${e.points}`);
        break;
      }
      case "death":
        this.shake = 0.18;
        this.slowmo = e.cause === "fall" ? 0 : 0.7;
        this.flash.setFillStyle(e.cause === "fall" ? 0x000000 : 0xffffff).setAlpha(e.cause === "fall" ? 0.0 : 0.3);
        if (e.cause !== "fall") this.cut(p.x, p.y - 40, 0xffffff);
        break;
      case "stage":
        this.env.begin(e.stage);
        break;
      case "clash": {
        this.sparks(e.x, e.y, 22, 0xfff3c4);
        this.burst(e.x, e.y, 46, 0xffffff);
        this.flash.setFillStyle(0xffffff).setAlpha(0.28);
        this.shake = 0.12;
        this.popup(e.x, e.y - 50, "PARRY!");
        this.impactFrame(0.06);
        break;
      }
      case "evade":
        this.popup(p.x + 30, p.y - 110, "DODGED!");
        break;
      case "early":
        this.popup(p.x + 20, p.y - 100, "TOO EARLY!");
        break;
      case "guard":
        this.sparks(e.x, e.y, 6, 0xffffff);
        break;
      case "deflect":
        this.sparks(e.x, e.y, 8, 0xffffff);
        this.popup(e.x, e.y - 30, "+20");
        break;
      case "bossHit": {
        this.cut(e.x, e.y, 0xffffff);
        this.burst(e.x, e.y, 40, 0xff3d6a);
        this.sparks(e.x, e.y, 14, 0xff5a4a);
        this.bossFlash = 0.16;
        this.shake = 0.1;
        this.flash.setFillStyle(0xffffff).setAlpha(0.16);
        this.popup(e.x, e.y - 70, `-${e.dmg % 1 ? e.dmg.toFixed(1) : e.dmg}`);
        break;
      }
      case "bossBreak":
        this.popup(p.x + 120, p.y - 140, e.how === "odachi" ? "GUARD BROKEN!" : "DRAGGED IN!");
        this.shake = 0.14;
        break;
      case "bossPhase":
        this.shake = 0.22;
        this.flash.setFillStyle(0xd03a2a).setAlpha(0.22);
        this.popup(p.x + 150, p.y - 150, e.phase === 2 ? "PHASE II!" : "PHASE III!");
        break;
      case "finisher": {
        this.popup(e.x, e.y - 150, "FINISH!");
        this.slowmo = 1.5;
        this.letterK = 1;
        this.bigSlash = 1;
        this.shake = 0.3;
        this.flash.setFillStyle(0xffffff).setAlpha(0.7);
        this.impactFrame(0.16);
        this.cut(e.x, e.y - 60, 0xffffff);
        this.sparks(e.x, e.y - 60, 30, 0xffe2b0);
        break;
      }
      case "bossEnter":
        this.showReveal(e.id);
        break;
      case "phurt":
        this.flash.setFillStyle(0xb01818).setAlpha(0.38);
        this.shake = 0.16;
        this.cut(p.x, p.y - 40, 0xff6a5a);
        break;
      case "weapon":
        if (e.kind === "odachi") this.puff(p.x + 40, p.y, 3, pal);
        break;
      case "stuck":
        for (let i = 0; i < 5; i++) this.particles.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 160, life: 0.3, max: 0.3, r: 1.6, color: 0xffffff, g: 600, kind: "dot" });
        break;
    }
    this.hooks.onEvent(e, sim);
  }

  private puff(x: number, y: number, n: number, pal: Palette) {
    const c = Phaser.Display.Color.HexStringToColor(pal.fog).color;
    for (let i = 0; i < n; i++) {
      this.particles.push({ x: x + (Math.random() - 0.5) * 14, y: y - 2, vx: (Math.random() - 0.6) * 90, vy: -Math.random() * 40, life: 0.45, max: 0.45, r: 4 + Math.random() * 5, color: c, g: 0, kind: "puff" });
    }
  }

  private burst(x: number, y: number, r: number, color = 0xffe62a) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.32, max: 0.32, r, color, g: 0, kind: "burst", a: Math.random() * 6 });
  }

  private cut(x: number, y: number, color = 0xffffff) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.28, max: 0.28, r: 0, color, g: 0, kind: "cut", a: -0.6 + Math.random() * 0.3 });
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 260;
      this.particles.push({ x, y, vx: Math.cos(a) * s + 80, vy: Math.sin(a) * s - 60, life: 0.5, max: 0.5, r: 1.5 + Math.random() * 2.5, color: i % 3 === 0 ? 0xffffff : 0x0a0b10, g: 900, kind: "dot" });
    }
  }

  private sparks(x: number, y: number, n: number, color: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 160 + Math.random() * 380;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: 0.35 + Math.random() * 0.2, max: 0.5, r: 1.2 + Math.random() * 1.8, color: i % 3 ? color : 0xffffff, g: 700, kind: "dot" });
    }
  }

  private dropBoss() {
    this.bossView?.destroy();
    this.bossView = null;
    for (const b of Object.values(this.badges)) b.setVisible(false);
  }

  private drawLetterbox(dt: number) {
    this.letterK = Math.max(0, this.letterK - dt * 0.45);
    const W = this.scale.width, H = this.scale.height;
    const h = H * 0.1 * Math.min(1, this.letterK * 2.5);
    this.letterbox[0].setVisible(h > 0.5).setSize(W, h).setPosition(0, 0);
    this.letterbox[1].setVisible(h > 0.5).setSize(W, h).setPosition(0, H - h);
  }

  /** The boss, its telegraphs, its zones and the duel's light. */
  private drawDuel(dt: number) {
    const sim = this.sim;
    const st = sim.st;
    const b = st.duel?.boss ?? null;
    const fx = this.fx;
    for (const k of Object.keys(this.badges)) this.badges[k].setVisible(false);
    if (!b) {
      if (this.bossView) this.dropBoss();
      return;
    }
    if (!this.bossView || this.bossView.id !== b.id) {
      this.dropBoss();
      this.bossView = new BossView(this, this.worldLayer, b.id, this.worldLayer.getIndex(this.actors));
    }
    const f = sim.bossFeet(b);
    const pal = this.env.palette;
    const light = lerpColor(0xffffff, pal.lightOver, 0.28);
    this.bossFlash = Math.max(0, this.bossFlash - dt);
    const sdt = dt * (this.slowmo > 0 ? 0.35 : 1);
    // smoke when she vanishes or reappears
    if (b.hidden !== this.bossHidden) {
      this.bossHidden = b.hidden;
      this.puffAt(f.x, f.y - 40, 14, 0x2a2436);
    }
    this.bossView.update2(b, f.x, f.y, this.t, sdt, 0xffffff, this.bossFlash > 0 ? 1 : 0, (x) => this.groundY(x));
    // ground shadow
    const gy = f.y + b.air;
    if (!b.hidden) {
      fx.fillStyle(0x000000, 0.28 * Math.max(0.2, 1 - b.air / 260));
      fx.fillEllipse(f.x, gy + 1, 70 * (1 - Math.min(0.5, b.air / 400)), 9);
    }
    const head = f.y - DUEL.body.height - 34;
    // telegraph: the button to press, in a pill, with a bar that empties as the moment nears
    const badge = (k: "slash" | "jump" | "sprint" | "open" | "ready", wx: number, wy: number, frac: number, color: number, pulse = 0) => {
      // drawn in screen space so the print pass never touches it
      const ui = this.uiG;
      const { x, y } = this.toScreen(wx, wy);
      const d = this.dpr;
      const tx = this.badges[k];
      const sc = d * (1 + pulse * 0.1);
      tx.setVisible(true).setPosition(x, y).setColor(`#${color.toString(16).padStart(6, "0")}`).setScale(sc);
      const w = tx.width * sc + 22 * d, h = 30 * d;
      ui.fillStyle(0x0a0b10, 0.88).fillRoundedRect(x - w / 2, y - h / 2, w, h, 8 * d);
      ui.lineStyle(2.5 * d, color, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 8 * d);
      const f = Math.max(0, Math.min(1, frac));
      ui.fillStyle(0x0a0b10, 0.88).fillRect(x - w / 2, y + h / 2 + 4 * d, w, 5 * d);
      ui.fillStyle(color, 1).fillRect(x - w / 2, y + h / 2 + 4 * d, w * f, 5 * d);
    };
    const COLOR = { slash: 0xff5a46, jump: 0xffc94a, sprint: 0x6ec3ff };

    if (b.mode === "attack" && b.attack) {
      const a = attackOf(b)!;
      const T = b.t / b.scale;
      if (b.resolved < a.strikes.length) {
        const ts = a.strikes[b.resolved];
        const lead = (ts - T) * b.scale;
        const total = (ts - (b.resolved ? a.strikes[b.resolved - 1] : 0)) * b.scale;
        // READY while the attack winds up; the action word lights up exactly when pressing it will count
        const goAt = a.counter === "slash" ? DUEL.parryLead : a.counter === "jump" ? 0.55 : 99;
        const live = a.counter === "sprint" ? !!b.zone : lead <= goAt;
        const pulse = live ? 0.5 + 0.5 * Math.sin(this.t * 30) : 0;
        const bx = b.hidden ? st.player.x + 60 : f.x;
        badge(live ? a.counter : "ready", bx, b.hidden ? st.player.y - 150 : head, lead / Math.max(0.01, total), live ? COLOR[a.counter] : 0x9a9ab0, pulse);
        if (a.counter === "jump" && lead < 0.45) {
          // the low blade's path at shin height
          const y = this.groundY(st.player.x) - 14;
          const k = 1 - Math.max(0, lead) / 0.45;
          fx.lineStyle(3, COLOR.jump, 0.85 * k);
          fx.lineBetween(f.x - 30, y, f.x - 30 - 220 * k, y);
          fx.lineStyle(1.4, 0xffffff, 0.8 * k);
          fx.lineBetween(f.x - 30, y - 1, f.x - 30 - 160 * k, y - 1);
        }
        if (a.counter === "slash" && lead < 0.3 && lead > -0.1) {
          drawGlint(fx, f.x - 34, f.y - 70, 16, 0xffffff, 0.6 + 0.4 * Math.sin(this.t * 50));
        }
      }
      // sprint attacks: the ground that will be struck, and what is coming down on it
      if (b.zone) {
        const z = b.zone;
        const left = Math.max(0, (z.strike - T) * b.scale);
        const total = Math.max(0.01, (z.strike - (a.zone?.from ?? 0)) * b.scale);
        const k = 1 - left / total;
        const gyz = this.groundY((z.x0 + z.x1) / 2);
        fx.fillStyle(0xd02a20, 0.18 + 0.2 * k);
        fx.fillRect(z.x0, gyz - 8, z.x1 - z.x0, 10);
        fx.lineStyle(2, 0xff5a46, 0.9);
        fx.lineBetween(z.x0, gyz - 8, z.x0, gyz + 2);
        fx.lineBetween(z.x1, gyz - 8, z.x1, gyz + 2);
        for (let x = z.x0 + 8; x < z.x1; x += 16) {
          fx.lineStyle(1.6, 0xff8a6a, 0.55);
          fx.lineBetween(x, gyz + 2, x + 8, gyz - 8);
        }
        // the edge you must clear, marked with the sprint glyph colour
        fx.lineStyle(3, COLOR.sprint, 0.95);
        fx.lineBetween(z.x1, gyz - 30, z.x1, gyz + 2);
        fx.fillStyle(COLOR.sprint, 0.95).fillTriangle(z.x1, gyz - 30, z.x1 + 12, gyz - 25, z.x1, gyz - 20);
        if (z.look === "kunai") {
          // a fan of blades arcing down onto the marked ground
          const n = 7;
          for (let i = 0; i < n; i++) {
            const tx = z.x0 + ((i + 0.5) / n) * (z.x1 - z.x0);
            const sx = f.x - 10, sy = f.y - 80;
            const u = Math.max(0, Math.min(1, k * 1.05 - i * 0.02));
            const x = sx + (tx - sx) * u, y = sy + (gyz - 6 - sy) * u - Math.sin(u * Math.PI) * 120;
            const ang = Math.atan2((gyz - sy) - Math.cos(u * Math.PI) * 120 * Math.PI, tx - sx);
            fx.fillStyle(0xfff6e0, 0.3).fillCircle(x, y, 8);
            fx.lineStyle(2.4, 0xdfe5ee, 1);
            fx.lineBetween(x, y, x - Math.cos(ang) * 14, y - Math.sin(ang) * 14);
          }
        } else if (z.look === "slam") {
          const cx = (z.x0 + z.x1) / 2;
          fx.fillStyle(0x000000, 0.25 + 0.3 * k).fillEllipse(cx, gyz, 60 + 80 * k, 10 + 6 * k);
        } else {
          fx.lineStyle(2.5, 0xb070ff, 0.7 * k);
          fx.lineBetween(z.x0, gyz - 40, z.x0 + (z.x1 - z.x0) * k, gyz - 40);
        }
      }
    } else if (b.mode === "open") {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 18);
      fx.lineStyle(3, 0xffd36a, 0.6 + 0.4 * pulse);
      fx.strokeEllipse(f.x, gy, 90, 16);
      badge("open", f.x, head, 1 - b.t / DUEL.vuln[b.phase - 1], 0xffd36a, pulse);
    }
    // the finishing cut: a huge ink stroke across the boss
    if (this.bigSlash > 0) {
      this.bigSlash = Math.max(0, this.bigSlash - dt * 1.6);
      const k = this.bigSlash;
      const len = 420 * (1.2 - k * 0.2);
      const w = 10 * k;
      const cx = f.x, cy = f.y - 60;
      fx.fillStyle(0xffffff, Math.min(1, k * 1.5));
      fx.fillPoints([{ x: cx - len, y: cy + len * 0.35 }, { x: cx, y: cy - w }, { x: cx + len, y: cy - len * 0.35 }, { x: cx, y: cy + w }], true);
    }
  }

  private puffAt(x: number, y: number, n: number, color: number) {
    for (let i = 0; i < n; i++) this.particles.push({ x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 60, vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 60, life: 0.7, max: 0.7, r: 8 + Math.random() * 10, color, g: 0, kind: "puff" });
  }

  private groundY(x: number) {
    const s = this.sim.course.support(x, 20);
    return s ? s.y : this.sim.st.player.y;
  }

  /** Secondary weapons in the samurai's hands (and the shuriken he throws). */
  private drawWeapons() {
    const st = this.sim.st;
    const p = st.player;
    const fx = this.fx;
    const a = p.act;
    const hx = p.x + 8, hy = p.y - 52;
    if (a && a.kind === "naginata") {
      const N = WEAPON.naginata;
      const k = Math.max(0, Math.min(1, (a.t - 0.02) / (N.activeTo - 0.02)));
      const ang = -2.3 + 3.3 * (k * k * (3 - 2 * k));
      const L = 150;
      const tx = hx + Math.cos(ang) * L, ty = hy + Math.sin(ang) * L;
      if (a.t >= N.activeFrom && a.t <= N.activeTo + 0.08) {
        // the sweep's arc
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i <= 14; i++) {
          const aa = -2.3 + (ang + 2.3) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * (L + 6), y: hy + Math.sin(aa) * (L + 6) });
        }
        for (let i = 14; i >= 0; i--) {
          const aa = -2.3 + (ang + 2.3) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * (L - 34), y: hy + Math.sin(aa) * (L - 34) });
        }
        fx.fillStyle(0xffffff, 0.35).fillPoints(pts, true);
      }
      fx.lineStyle(4, 0x3a2a1e, 1).lineBetween(hx - Math.cos(ang) * 30, hy - Math.sin(ang) * 30, tx, ty);
      const bx = tx + Math.cos(ang) * 30, by = ty + Math.sin(ang) * 30;
      fx.fillStyle(0xdfe5ee, 1).fillTriangle(tx + Math.cos(ang + 1.57) * 4, ty + Math.sin(ang + 1.57) * 4, bx + Math.cos(ang + 1.9) * 6, by + Math.sin(ang + 1.9) * 6, tx - Math.cos(ang + 1.57) * 3, ty - Math.sin(ang + 1.57) * 3);
      fx.fillStyle(0xc9973a, 1).fillCircle(tx, ty, 3);
    } else if (a && a.kind === "odachi") {
      const O = WEAPON.odachi;
      const raise = Math.min(1, a.t / O.activeFrom);
      const k = Math.max(0, Math.min(1, (a.t - O.activeFrom) / (O.activeTo - O.activeFrom)));
      const ang = a.t < O.activeFrom ? -1.4 - 0.7 * raise : -2.1 + 3.0 * (k * k * (3 - 2 * k));
      const L = 140;
      if (a.t < O.activeFrom) {
        // charging: the blade gathers light
        fx.fillStyle(0xffe2a0, 0.25 * raise).fillCircle(hx + Math.cos(ang) * L * 0.7, hy + Math.sin(ang) * L * 0.7, 22 * raise);
      } else if (a.t <= O.activeTo + 0.1) {
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i <= 14; i++) {
          const aa = -2.1 + (ang + 2.1) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * (L + 8), y: hy + Math.sin(aa) * (L + 8) });
        }
        for (let i = 14; i >= 0; i--) {
          const aa = -2.1 + (ang + 2.1) * (i / 14);
          pts.push({ x: hx + Math.cos(aa) * 30, y: hy + Math.sin(aa) * 30 });
        }
        fx.fillStyle(0xffffff, 0.5).fillPoints(pts, true);
      }
      const tx = hx + Math.cos(ang) * L, ty = hy + Math.sin(ang) * L;
      fx.lineStyle(9, 0x2a2e38, 1).lineBetween(hx, hy, tx, ty);
      fx.lineStyle(5, 0xdfe5ee, 1).lineBetween(hx + Math.cos(ang) * 22, hy + Math.sin(ang) * 22, tx, ty);
      fx.lineStyle(1.6, 0xffffff, 1).lineBetween(hx + Math.cos(ang) * 22, hy + Math.sin(ang) * 22 - 2, tx, ty - 2);
      fx.fillStyle(0xc9973a, 1).fillEllipse(hx + Math.cos(ang) * 20, hy + Math.sin(ang) * 20, 12, 12);
      fx.lineStyle(5, 0x5a0d14, 1).lineBetween(hx - Math.cos(ang) * 10, hy - Math.sin(ang) * 10, hx + Math.cos(ang) * 18, hy + Math.sin(ang) * 18);
    }
    const c = st.wpn.chain;
    if (c) {
      const K = WEAPON.kusarigama;
      const tipX = p.x + 16 + c.d, tipY = p.y + K.handY - Math.sin(Math.min(1, c.d / K.reach) * Math.PI) * 26;
      const n = Math.max(2, Math.floor(c.d / 9));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = hx + (tipX - hx) * u, y = hy + (tipY - hy) * u + Math.sin(u * Math.PI) * 8;
        fx.fillStyle(0x6a707a, 1).fillCircle(x, y, 1.8);
        fx.fillStyle(0xdfe5ee, 1).fillCircle(x - 0.5, y - 0.5, 0.8);
      }
      // the sickle
      fx.lineStyle(3, 0x3a2a1e, 1).lineBetween(tipX - 10, tipY + 2, tipX, tipY);
      fx.fillStyle(0xdfe5ee, 1).fillPoints([{ x: tipX, y: tipY - 2 }, { x: tipX + 14, y: tipY - 12 }, { x: tipX + 20, y: tipY - 4 }, { x: tipX + 4, y: tipY + 2 }], true);
      fx.lineStyle(1.2, 0xffffff, 1).lineBetween(tipX + 2, tipY - 2, tipX + 16, tipY - 11);
    }
    for (const q of st.projs) {
      if (q.kind !== "pstar" || q.stuck) continue;
      fx.lineStyle(1.2, 0xffffff, 0.45).lineBetween(q.x - 14, q.y - (q.vy / q.vx) * 14, q.x - 50, q.y - (q.vy / q.vx) * 50);
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < 8; i++) {
        const aa = q.rot + (i * Math.PI) / 4;
        const r = i % 2 ? 3 : 10;
        pts.push({ x: q.x + Math.cos(aa) * r, y: q.y + Math.sin(aa) * r });
      }
      fx.fillStyle(0x30343d, 1).fillPoints(pts, true);
      fx.fillStyle(0xeef3fa, 1).fillCircle(q.x, q.y, 2);
    }
  }

  private popup(x: number, y: number, s: string) {
    const p = this.popups.find((q) => q.life <= 0) ?? this.popups[0];
    p.text.setText(s).setAlpha(1);
    p.life = 0.9;
    p.x = x;
    p.y = y;
  }

  // ───────────────────────────── drawing
  private drawActors(dt: number) {
    const sim = this.sim;
    const st = sim.st;
    const p = st.player;
    const g = this.actors;
    const fx = this.fx;
    g.clear();
    fx.clear();
    this.uiG.clear();
    const pal = this.palOf(st.stage);
    this.drawDuel(dt);

    // enemies: each an illustrated character on the shared rig
    const light = lerpColor(0xffffff, this.env.palette.lightOver, 0.25);
    const cdt = dt * (this.slowmo > 0 ? 0.35 : 1);
    const gAt = (x: number) => this.groundY(x);
    const seen = new Set<number>();
    for (const e of st.enemies) {
      if (e.x < this.camX - 600 || e.x > this.camX + this.viewW + 200) continue;
      if (e.phase === "dead" && e.deadT > 1.6) continue;
      const alpha = e.phase === "dead" ? Math.max(0, 1 - Math.max(0, e.deadT - 0.9) / 0.7) : 1;
      const view = this.enemyView(e.id, e.kind === "sword" ? "bandit" : e.kind === "knife" ? "shinobi" : "monk");
      seen.add(e.id);
      const o = enemyFrame(e, this.t);
      view.update({ x: e.x, y: e.y, facing: -1, pose: o.pose, legs: o.legs, grounded: true, dt: cdt, t: this.t, light, rate: o.rate, ones: o.ones, alpha, groundAt: gAt });
      // wind-up warnings: an alarm mark over the head, a glint on the weapon,
      // and for throwers the line the weapon will travel
      if (e.phase === "windup") {
        const k = Math.min(1, e.t / 0.12);
        const pulse = 0.7 + 0.3 * Math.sin(this.t * 28);
        const dur = e.kind === "knife" ? ENEMY.knife.windup * e.aggression : e.kind === "star" ? ENEMY.star.windup * e.aggression : 0.35;
        const left = Math.max(0, 1 - e.t / dur);
        // "!" above the head, with a ring that closes as the attack nears
        const ax = e.x, ay = e.y - 104 - Math.sin(this.t * 10) * 2;
        fx.fillStyle(0x0a0b10, 0.55 * k);
        fx.fillCircle(ax, ay, 11);
        fx.lineStyle(2.2, pal.enemyAccent, 0.95 * k);
        fx.beginPath();
        fx.arc(ax, ay, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false);
        fx.strokePath();
        fx.fillStyle(0xffffff, k);
        fx.fillRect(ax - 1.6, ay - 7, 3.2, 8.5);
        fx.fillCircle(ax, ay + 5, 1.8);
        if (e.kind === "sword") {
          const tip = view.blade.tip;
          drawGlint(fx, tip.x, tip.y, 12 * k, 0xffffff, pulse);
        } else {
          const hx = e.x + 8, hy = e.y + (e.kind === "knife" ? ENEMY.knife.handY - 18 : ENEMY.star.handY - 16);
          drawGlint(fx, hx, hy, 13 * k, pal.enemyAccent, pulse);
          drawGlint(fx, hx, hy, 6 * k, 0xffffff, pulse);
        }
        if (e.kind === "knife") {
          // the knife's line: a dashed streak at its exact height, sweeping towards the samurai
          const y = e.y + ENEMY.knife.handY;
          const len = 360 * Math.min(1, e.t / 0.3);
          for (let d = 20; d < len; d += 22) {
            const fade = 1 - d / 380;
            fx.lineStyle(2.2, pal.enemyAccent, 0.75 * k * fade);
            fx.lineBetween(e.x - d, y, e.x - d - 12, y);
          }
          fx.lineStyle(1.2, 0xffffff, 0.6 * k);
          fx.lineBetween(e.x - 20, y, e.x - 20 - len * 0.35, y);
        }
      }
      // shuriken arc preview: a bold dotted path and a pulsing landing ring
      if (e.kind === "star" && e.phase === "windup" && e.aim) {
        const a = e.aim;
        const T = ENEMY.star.flight;
        const gr = ENEMY.star.gravity;
        const fadeIn = Math.min(1, e.t / 0.18);
        for (let i = 1; i <= 26; i++) {
          const tt = (i / 26) * T;
          const x = a.x0 + a.vx * tt, y = a.y0 + a.vy * tt + 0.5 * gr * tt * tt;
          fx.fillStyle(0x0a0b10, 0.35 * fadeIn);
          fx.fillCircle(x, y + 1, 3.2);
          fx.fillStyle(i % 2 ? 0xffffff : pal.enemyAccent, 0.9 * fadeIn);
          fx.fillCircle(x, y, 2.4);
        }
        const lx = a.x0 + a.vx * T, ly = a.y0 + a.vy * T + 0.5 * gr * T * T;
        const ring = 10 + 4 * Math.sin(this.t * 14);
        fx.lineStyle(2.6, pal.enemyAccent, 0.95 * fadeIn);
        fx.strokeEllipse(lx, ly, ring * 2.4, ring * 0.9);
        fx.lineStyle(2.8, 0xffffff, 0.95 * fadeIn);
        fx.lineBetween(lx - 7, ly - 10, lx + 7, ly - 2);
        fx.lineBetween(lx - 7, ly - 2, lx + 7, ly - 10);
      }
    }

    for (const [id, v] of this.enemyViews) if (!seen.has(id)) {
      v.destroy();
      this.enemyViews.delete(id);
    }

    // projectiles
    for (const q of st.projs) {
      if (q.kind === "pknife") {
        if (q.stuck) continue;
        fx.lineStyle(1.4, 0xffffff, 0.55);
        fx.lineBetween(q.x - 20, q.y - 2, q.x - 70, q.y - 2);
        fx.lineBetween(q.x - 24, q.y + 2, q.x - 54, q.y + 2);
        fx.fillStyle(0x3b414d, 1);
        fx.fillPoints([{ x: q.x + 16, y: q.y }, { x: q.x - 2, y: q.y - 3.6 }, { x: q.x - 4, y: q.y + 3.6 }], true);
        fx.fillStyle(0xeef3fa, 1);
        fx.fillPoints([{ x: q.x + 15, y: q.y }, { x: q.x - 2, y: q.y - 3 }, { x: q.x - 2, y: q.y - 0.8 }], true);
        fx.fillStyle(0x0a0b10, 1);
        fx.fillRect(q.x - 14, q.y - 2.2, 12, 4.4);
        continue;
      }
      if (q.kind === "knife") {
        fx.lineStyle(1.2, 0xffffff, 0.45);
        fx.lineBetween(q.x + 18, q.y - 2, q.x + 60, q.y - 2);
        fx.lineBetween(q.x + 22, q.y + 2, q.x + 48, q.y + 2);
        fx.fillStyle(0xfff6e0, 0.35);
        fx.fillEllipse(q.x, q.y, 54, 20);
        fx.fillStyle(0x0a0b10, 0.9);
        fx.fillPoints([{ x: q.x - 19, y: q.y }, { x: q.x + 3, y: q.y - 5 }, { x: q.x + 5, y: q.y + 5 }], true);
        fx.fillStyle(0x3b414d, 1);
        fx.fillPoints([{ x: q.x - 17, y: q.y }, { x: q.x + 2, y: q.y - 3.8 }, { x: q.x + 4, y: q.y + 3.8 }], true);
        fx.fillStyle(0xeef3fa, 1);
        fx.fillPoints([{ x: q.x - 16, y: q.y }, { x: q.x + 2, y: q.y - 3.1 }, { x: q.x + 2, y: q.y - 0.8 }], true);
        fx.fillStyle(0x0a0b10, 1);
        fx.fillRect(q.x + 3, q.y - 2, 10, 4);
        fx.fillStyle(pal.enemyAccent, 1);
        fx.fillRect(q.x + 12, q.y - 1.2, 5, 2.4);
      } else {
        const rot = q.stuck ? 0.6 : q.rot;
        const cy = q.stuck ? q.y - 6 : q.y;
        // pale backlight so steel reads against any world
        fx.fillStyle(0xfff6e0, 0.35);
        fx.fillCircle(q.x, cy, 20);
        fx.lineStyle(2, pal.enemyAccent, 0.8);
        fx.strokeCircle(q.x, cy, 16);
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i < 8; i++) {
          const a = rot + (i * Math.PI) / 4;
          const r = i % 2 ? 4 : 12.5;
          pts.push({ x: q.x + Math.cos(a) * r, y: cy + Math.sin(a) * r });
        }
        if (!q.stuck) {
          fx.lineStyle(1, 0xffffff, 0.35);
          fx.strokeCircle(q.x, cy, 12);
        }
        fx.fillStyle(0x30343d, 1);
        fx.fillPoints(pts, true);
        fx.fillStyle(0xdfe5ee, 1);
        fx.fillCircle(q.x, cy, 2.2);
      }
    }

    // hero
    const running = this.running;
    if (p.slashT < 0) this.anim.swordOut = Math.max(0, this.anim.swordOut - dt);
    const ho = heroFrame(p, { guard: this.anim.swordOut }, this.t, running);
    const boost = st.boost;
    if (p.alive && boost > 0.05) {
      ho.pose.lean += 0.16 * boost;
      ho.pose.head -= 0.08 * boost;
      // speed lines
      if (Math.random() < boost * 0.9) {
        const y = p.y - 8 - Math.random() * 90;
        this.particles.push({ x: p.x + 120 + Math.random() * 260, y, vx: -st.speed * 1.6, vy: 0, life: 0.25, max: 0.25, r: 30 + Math.random() * 50, color: 0xffffff, g: 0, kind: "streak" });
      }
    }
    const hv = this.heroView!;
    hv.setVisible(p.alive || p.deadT < 3);
    if (p.alive || p.deadT < 3) {
      const flick = st.pinv > 0 && Math.floor(this.t * 20) % 2 === 0 ? 0.35 : 1;
      hv.update({ x: p.x, y: p.y, facing: 1, pose: ho.pose, legs: ho.legs, grounded: ho.grounded, dt: cdt, t: this.t, light: 0xffffff, rate: ho.rate, ones: ho.ones, alpha: flick, groundAt: gAt });
      if (p.slashT >= 0 && p.slashT <= SLASH.activeTo + 0.05) this.trail.push({ base: { ...hv.blade.base }, tip: { ...hv.blade.tip }, t: this.t });
      this.drawWeapons();
    }
    if (this.bossView?.footfall) {
      const ff = this.bossView.footfall;
      this.bossView.footfall = null;
      this.puff(ff.x, ff.y, 3, this.env.palette);
      this.shake = Math.max(this.shake, 0.03);
    }
    this.trail = this.trail.filter((s) => this.t - s.t < 0.12);
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      const k = 1 - (this.t - b.t) / 0.12;
      const mid = (u: { x: number; y: number }, v: { x: number; y: number }, f: number) => ({ x: u.x + (v.x - u.x) * f, y: u.y + (v.y - u.y) * f });
      const quad = [mid(a.base, a.tip, 0.4), a.tip, b.tip, mid(b.base, b.tip, 0.4)];
      // a drawn smear: misregistered magenta and cyan plates behind a cream blade-shape, edged in ink
      fx.fillStyle(0xff3d8b, 0.55 * k).fillPoints(quad.map((q) => ({ x: q.x + 3, y: q.y + 2 })), true);
      fx.fillStyle(0x2ee6ff, 0.45 * k).fillPoints(quad.map((q) => ({ x: q.x - 2, y: q.y - 2 })), true);
      fx.fillStyle(0xfff6dc, 0.95 * k).fillPoints(quad, true);
      fx.lineStyle(2.4 * k + 0.6, 0x0a0b10, Math.min(1, k * 1.4));
      fx.lineBetween(a.tip.x, a.tip.y, b.tip.x, b.tip.y);
    }

    // particles
    const pdt = dt * (this.slowmo > 0 ? 0.35 : 1);
    this.particles = this.particles.filter((q) => (q.life -= pdt) > 0);
    for (const q of this.particles) {
      q.vy += q.g * pdt;
      q.x += q.vx * pdt;
      q.y += q.vy * pdt;
      const k = q.life / q.max;
      if (q.kind === "burst") {
        // a jagged comic impact star: misregistered plates under a yellow star, edged in ink
        const grow = 1 - k;
        const R = q.r * (0.55 + 0.6 * Math.min(1, grow * 3));
        const pts = (r: number, ox: number, oy: number) => {
          const o: { x: number; y: number }[] = [];
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2 + (q.a ?? 0);
            const rr = i % 2 ? r * 0.48 : r * (0.9 + 0.2 * Math.sin(i * 7.3));
            o.push({ x: q.x + ox + Math.cos(a) * rr, y: q.y + oy + Math.sin(a) * rr });
          }
          return o;
        };
        const al = Math.min(1, k * 2.2);
        fx.fillStyle(0xff2a8a, 0.8 * al).fillPoints(pts(R * 1.06, 3, 2), true);
        fx.fillStyle(0x2ae6ff, 0.7 * al).fillPoints(pts(R * 1.02, -2, -2), true);
        fx.fillStyle(q.color, al).fillPoints(pts(R, 0, 0), true);
        fx.lineStyle(2.4, 0x0a0b10, al).strokePoints(pts(R, 0, 0), true);
        fx.fillStyle(0xffffff, al).fillPoints(pts(R * 0.42, 0, 0), true);
        continue;
      }
      if (q.kind === "cut") {
        const len = 110 * (1 - k * 0.4);
        const w = 4 * k;
        const ca = Math.cos(q.a!), sa = Math.sin(q.a!);
        fx.fillStyle(q.color, Math.min(1, k * 1.6));
        fx.fillPoints([{ x: q.x - ca * len / 2, y: q.y - sa * len / 2 }, { x: q.x - sa * w, y: q.y + ca * w }, { x: q.x + ca * len / 2, y: q.y + sa * len / 2 }, { x: q.x + sa * w, y: q.y - ca * w }], true);
      } else if (q.kind === "streak") {
        fx.lineStyle(3, 0x0a0b10, 0.55 * k);
        fx.lineBetween(q.x, q.y, q.x + q.r, q.y);
        fx.lineStyle(1.4, q.color, 0.85 * k);
        fx.lineBetween(q.x + 2, q.y, q.x + q.r - 2, q.y);
      } else if (q.kind === "puff") {
        fx.fillStyle(q.color, 0.6 * k);
        fx.fillCircle(q.x, q.y, q.r * (1.6 - k * 0.6));
      } else {
        fx.fillStyle(q.color, Math.min(1, k * 2));
        fx.fillCircle(q.x, q.y, q.r);
      }
    }

    for (const pp of this.popups) {
      if (pp.life <= 0) continue;
      pp.life -= dt;
      pp.y -= dt * 40;
      const sp = this.toScreen(pp.x, pp.y);
      pp.text.setPosition(sp.x, sp.y).setAlpha(Math.min(1, pp.life * 3)).setScale(this.dpr * 1.05);
    }
  }

  /** Current stage name (for the HUD). */
  stageInfo() {
    const s = stageAt(this.sim.st.stage);
    return { name: s.name, kanji: s.kanji, loop: s.loop, index: s.index };
  }

  /** Visible platforms for debugging. */
  visiblePlatforms(): Platform[] {
    return this.sim.course.platforms.filter((p) => p.x1 > this.camX - 300 && p.x0 < this.camX + this.viewW);
  }
}
