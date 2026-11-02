/**
 * Draws the simulation. Three cameras:
 *   bg    – sky, sun, clouds, far/mid/near parallax (screen pixels)
 *   world – terrain, samurai, enemies, projectiles, effects (zoomed world units)
 *   fg    – grass in front of the action, depth fade, petals, flashes
 */
import * as Phaser from "phaser";
import { ENEMY, SLASH, STEP, stageAt } from "../sim/config";
import { createRun, type TerrainGenerator } from "../sim/generator";
import { AutoPilot } from "../sim/autopilot";
import { randomSeed } from "../sim/rng";
import type { Sim, SimEvent, SimInput } from "../sim/sim";
import type { Platform } from "../sim/course";
import { audio } from "../audio/AudioManager";
import { LAYER_H, TILE_W, midHeight, nearHeight, makeClouds, makeFade, makeFar, makeForeground, makeAbyss, makeHaze, makeMid, makeNear, makeSky, makeSun } from "./backdrops";
import { ENEMY_FAR, ENEMY_INK, HERO_FAR, HERO_INK, paletteFor, type Palette } from "./palettes";
import { enemyPose, heroPose, type HeroAnim } from "./poses";
import { bladeSegment, drawGlint, drawRig, type RigStyle } from "./rig";
import { CanvasPen, drawPlatform, platformBounds } from "./terrainArt";

export interface SceneHooks {
  onEvent: (e: SimEvent, sim: Sim) => void;
  onFrame: (sim: Sim) => void;
  onOver: (sim: Sim) => void;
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
  kind: "dot" | "puff" | "cut" | "streak";
  a?: number;
}

interface BackdropSet {
  stage: number;
  objs: Phaser.GameObjects.GameObject[];
  sky: Phaser.GameObjects.Image;
  sun: Phaser.GameObjects.Image;
  clouds: Phaser.GameObjects.TileSprite;
  far: Phaser.GameObjects.TileSprite;
  mid: Phaser.GameObjects.TileSprite;
  near: Phaser.GameObjects.TileSprite;
  fogFar: Phaser.GameObjects.Image;
  fogMid: Phaser.GameObjects.Image;
  baseNear: Phaser.GameObjects.Image;
  alpha: number;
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

  private sets: BackdropSet[] = [];
  private fg!: Phaser.GameObjects.TileSprite;
  private fade!: Phaser.GameObjects.Image;
  private flash!: Phaser.GameObjects.Rectangle;
  private drift: { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; rot: number; spin: number }[] = [];
  private driftStage = -1;

  private terrain = new Map<number, { img: Phaser.GameObjects.Image; body: Phaser.GameObjects.Rectangle | null; key: string; x1: number }>();
  private actors!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private trail: { base: { x: number; y: number }; tip: { x: number; y: number }; t: number }[] = [];
  private popups: { text: Phaser.GameObjects.Text; life: number; x: number; y: number }[] = [];

  private anim: HeroAnim = { phase: 0, swordOut: 0 };
  private t = 0;
  private camX = 0;
  private camY = 0;
  private viewW = 600;
  private zoom = 1;
  private playerFrac = 0.22;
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
    this.worldCam.ignore([this.bgLayer, this.fgLayer]);
    this.fgCam.ignore([this.bgLayer, this.worldLayer]);

    this.actors = this.add.graphics();
    this.fx = this.add.graphics();
    this.worldLayer.add([this.actors, this.fx]);

    if (!this.textures.exists("fg")) this.textures.addCanvas("fg", makeForeground(7));
    if (!this.textures.exists("dot")) {
      const c = document.createElement("canvas");
      c.width = c.height = 16;
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.beginPath();
      g.ellipse(8, 8, 7, 3.5, 0, 0, Math.PI * 2);
      g.fill();
      this.textures.addCanvas("dot", c);
    }
    this.fg = this.add.tileSprite(0, 0, W, LAYER_H.fg, "fg").setOrigin(0, 1);
    this.fade = this.add.image(0, 0, "__WHITE").setOrigin(0, 0);
    this.flash = this.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0);
    this.fgLayer.add([this.fade, this.fg, this.flash]);

    for (let i = 0; i < 6; i++) {
      const tx = this.add.text(0, 0, "", { fontFamily: "'Shippori Mincho', serif", fontStyle: "800", fontSize: "15px", color: "#ffffff", stroke: "#0a0b10", strokeThickness: 4 }).setOrigin(0.5).setAlpha(0);
      this.worldLayer.add(tx);
      this.popups.push({ text: tx, life: 0, x: 0, y: 0 });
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

  newRun(seed: number, run: boolean, demo = false) {
    const { sim, gen } = createRun(seed, this.startStage);
    this.runId++;
    this.sim = sim;
    this.gen = gen;
    this.running = run;
    this.demo = demo;
    this.pilot = demo ? new AutoPilot(0) : null;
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
    this.setBackdrop(sim.st.stage, true);
  }

  /** held sprint input (touch or keyboard) */
  sprintHeld = false;

  press(action: "jump" | "slash") {
    if (action === "jump") this.input0.jump = true;
    else this.input0.slash = true;
  }

  // ───────────────────────────── layout
  private layout() {
    const W = this.scale.width, H = this.scale.height;
    const landscape = W > H;
    // portrait still shows ≥ 510 units ahead, more than any enemy's trigger range
    this.viewW = landscape ? 1000 : 640;
    this.playerFrac = landscape ? 0.25 : 0.2;
    this.feetFrac = landscape ? 0.64 : 0.56;
    this.zoom = W / this.viewW;
    this.cameras.main.setSize(W, H);
    this.worldCam.setSize(W, H).setZoom(this.zoom);
    this.fgCam.setSize(W, H);
    this.flash.setSize(W, H);
    this.fg.setSize(W / (this.zoom * 0.9), LAYER_H.fg).setScale(this.zoom * 0.9);
    for (const s of this.sets) this.sizeSet(s);
  }

  // ───────────────────────────── backdrops
  private stageTex(stage: number) {
    const key = `st${stage}`;
    if (!this.textures.exists(`${key}-far`)) {
      const pal = paletteFor(stage);
      const seed = 100 + (stage % 5) * 31 + Math.floor(stage / 5) * 7;
      this.textures.addCanvas(`${key}-sky`, makeSky(pal));
      this.textures.addCanvas(`${key}-sun`, makeSun(pal));
      this.textures.addCanvas(`${key}-clouds`, makeClouds(pal, seed));
      this.textures.addCanvas(`${key}-far`, makeFar(pal, stage % 5, seed));
      this.textures.addCanvas(`${key}-mid`, makeMid(pal, stage, seed));
      this.textures.addCanvas(`${key}-near`, makeNear(pal, stage, seed));
      this.textures.addCanvas(`${key}-fade`, makeFade(pal.near[1]));
      this.textures.addCanvas(`${key}-haze`, makeHaze(pal.fog, 0.85));
      this.textures.addCanvas(`${key}-abyss`, makeAbyss(pal));
    }
    return key;
  }

  private setBackdrop(stage: number, instant: boolean) {
    if (this.sets.length && this.sets[this.sets.length - 1].stage === stage) return;
    const key = this.stageTex(stage);
    const pal = paletteFor(stage);
    const W = this.scale.width;
    const mk = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.bgLayer.add(o);
      return o;
    };
    const set: BackdropSet = {
      stage,
      objs: [],
      sky: mk(this.add.image(0, 0, `${key}-sky`).setOrigin(0)),
      sun: mk(this.add.image(0, 0, `${key}-sun`)),
      clouds: mk(this.add.tileSprite(0, 0, W, 260, `${key}-clouds`).setOrigin(0, 0)),
      far: mk(this.add.tileSprite(0, 0, W, LAYER_H.far, `${key}-far`).setOrigin(0, 1)),
      fogFar: mk(this.add.image(0, 0, `${key}-haze`).setOrigin(0, 1)),
      mid: mk(this.add.tileSprite(0, 0, W, midHeight(stage), `${key}-mid`).setOrigin(0, 1)),
      fogMid: mk(this.add.image(0, 0, `${key}-haze`).setOrigin(0, 1)),
      near: mk(this.add.tileSprite(0, 0, W, nearHeight(stage), `${key}-near`).setOrigin(0, 1)),
      baseNear: mk(this.add.image(0, 0, `${key}-abyss`).setOrigin(0)),
      alpha: instant ? 1 : 0,
    };
    set.objs = [set.sky, set.sun, set.clouds, set.far, set.fogFar, set.mid, set.fogMid, set.near, set.baseNear];
    this.sets.push(set);
    this.sizeSet(set);
    this.fade.setTexture(`${key}-fade`);
    if (instant) {
      for (const s of this.sets.slice(0, -1)) s.objs.forEach((o) => o.destroy());
      this.sets = [set];
    }
    this.applyAlpha(set);
  }

  /** Backdrop scale: follows the world zoom, but never taller than the screen allows (landscape). */
  private get bgScale() {
    return Math.min(this.zoom, this.scale.height / 1150);
  }

  private sizeSet(s: BackdropSet) {
    const W = this.scale.width, H = this.scale.height;
    s.sky.setDisplaySize(W, H);
    const z = this.bgScale;
    for (const ts of [s.far, s.mid, s.near]) ts.setSize(W / z, ts.height).setScale(z);
    s.clouds.setSize(W / (z * 0.8), 260).setScale(z * 0.8);
    s.sun.setScale(z * 0.75);
    s.fogFar.setDisplaySize(W, 260 * z);
    s.fogMid.setDisplaySize(W, 160 * z);
    s.baseNear.setDisplaySize(W, Math.max(200, H * 0.55));
  }

  private applyAlpha(s: BackdropSet) {
    for (const o of s.objs) (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(s.alpha);
    s.fogFar.setAlpha(0.55 * s.alpha);
    s.fogMid.setAlpha(0.4 * s.alpha);
  }

  private updateBackdrops(dt: number) {
    const H = this.scale.height;
    const W = this.scale.width;
    const z = this.bgScale;
    const k = this.zoom / z; // texture pixels per world unit of camera travel
    const ground = this.feetFrac * H;
    const lift = (this.camY - 0) * this.zoom; // world height relative to the starting level
    for (const s of this.sets) {
      if (s.alpha < 1) {
        s.alpha = Math.min(1, s.alpha + dt / 1.6);
        this.applyAlpha(s);
      }
      const yFar = ground - 40 * z - lift * 0.05;
      const yMid = ground + 40 * z - lift * 0.15;
      // the nearest land ends at the path line; below it the chasm opens
      // (it may sink when the path climbs, but never lifts away from the path line)
      const yNear = ground + 6 * z + Math.max(0, -lift) * 0.35;
      s.far.setPosition(0, yFar);
      s.far.tilePositionX = (this.camX * 0.06 * k) % TILE_W;
      s.fogFar.setPosition(0, yFar + 2);
      s.mid.setPosition(0, yMid);
      s.mid.tilePositionX = (this.camX * 0.2 * k) % TILE_W;
      s.fogMid.setPosition(0, yMid - 60 * z);
      s.near.setPosition(0, yNear);
      s.near.tilePositionX = (this.camX * 0.45 * k) % TILE_W;
      s.baseNear.setPosition(0, yNear - 3).setDisplaySize(W, Math.max(40, H - yNear + 4));
      s.clouds.setPosition(0, Math.max(0, yFar - LAYER_H.far * z - 120 * z));
      s.clouds.tilePositionX = (this.t * 6 + this.camX * 0.02) % TILE_W;
      s.sun.setPosition(W * 0.72, yFar - LAYER_H.far * z * 0.62);
    }
    // drop sets that have been fully covered
    while (this.sets.length > 1 && this.sets[this.sets.length - 1].alpha >= 1) {
      const old = this.sets.shift()!;
      old.objs.forEach((o) => o.destroy());
    }
    // foreground + abyss fade
    this.fg.setPosition(0, H + 6);
    this.fg.tilePositionX = (this.camX * 1.25) % TILE_W;
    const fadeTop = ground + 120 * z;
    this.fade.setPosition(0, fadeTop).setDisplaySize(W, Math.max(1, H - fadeTop + 2));
  }

  private updateDrift(dt: number) {
    const stage = this.sim.st.stage;
    const pal = paletteFor(stage);
    const W = this.scale.width, H = this.scale.height;
    if (this.driftStage !== stage) {
      this.driftStage = stage;
      this.drift.forEach((d) => d.img.destroy());
      this.drift = [];
      const n = pal.drift.kind === "snow" ? 30 : 22;
      for (let i = 0; i < n; i++) {
        const img = this.add.image(0, 0, "dot").setTint(Phaser.Display.Color.HexStringToColor(pal.drift.color).color);
        this.fgLayer.add(img);
        this.fgLayer.moveDown(img);
        const snow = pal.drift.kind === "snow";
        img.setScale((snow ? 0.25 + Math.random() * 0.25 : 0.5 + Math.random() * 0.5) * this.zoom).setAlpha(snow ? 0.9 : 0.85);
        this.drift.push({ img, x: Math.random() * W, y: Math.random() * H, vx: -(30 + Math.random() * 50), vy: 20 + Math.random() * 30, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 4 });
      }
    }
    const run = this.running && !this.sim.st.over ? this.sim.st.speed * 0.5 : 20;
    for (const d of this.drift) {
      d.x += (d.vx - run) * dt * this.zoom * 0.6;
      d.y += d.vy * dt * this.zoom * 0.6;
      d.rot += d.spin * dt;
      if (d.x < -40) d.x = W + 40;
      if (d.y > H + 20) d.y = -20;
      d.img.setPosition(d.x, d.y + Math.sin(this.t * 2 + d.rot) * 6).setRotation(d.rot);
    }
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

  update(_time: number, deltaMs: number) {
    if (this.debugRig) {
      this.t += deltaMs / 1000;
      this.updateCamera(0);
      this.updateBackdrops(0);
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
        const inp = this.pilot ? this.pilot.input(sim) : { ...this.input0, sprint: this.sprintHeld };
        sim.step(inp);
        this.input0 = { jump: false, slash: false };
        this.acc -= STEP;
        for (const e of sim.events) this.onSimEvent(e);
        sim.events.length = 0;
      }
      if (sim.st.over && !this.overSent && p.deadT > 1.0) {
        this.overSent = true;
        this.hooks.onOver(sim);
      }
      this.hooks.onFrame(sim);
    } else if (!this.running) {
      // home screen: let the world breathe
      this.camX += dt * 14;
    }

    this.updateCamera(dt);
    this.updateBackdrops(dt);
    this.updateDrift(dt);
    this.syncTerrain();
    this.drawActors(dt);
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
      const pal = paletteFor(p.stage);
      const obs = course.obstacles.filter((o) => o.x >= p.x0 && o.x < p.x1);
      drawPlatform(new CanvasPen(c.getContext("2d")!, b.x0, b.y0, res), p, ps[i - 1], ps[i + 1], pal, obs);
      const key = `plat-${p.id}-${this.runId}`;
      this.textures.addCanvas(key, c);
      const img = this.add.image(b.x0, b.y0, key).setOrigin(0).setScale(1 / res);
      let body: Phaser.GameObjects.Rectangle | null = null;
      if (p.kind !== "bridge") {
        const taper = p.kind === "stone" ? 14 : p.kind === "ledge" ? 8 : 0;
        body = this.add.rectangle(p.x0 + taper * 0.5, b.y1 - 1, p.x1 - p.x0 - taper, 1600, pal.body).setOrigin(0);
        this.worldLayer.addAt(body, 0);
      }
      this.worldLayer.addAt(img, 0);
      this.terrain.set(p.id, { img, body, key, x1: p.x1 });
    }
    for (const [id, t] of this.terrain) if (t.x1 < left - 400) this.dropTerrain(id);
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
    const pal = paletteFor(sim.st.stage);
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
        this.cut(e.x, e.y - 36);
        this.shake = 0.08;
        this.flash.setFillStyle(0xffffff).setAlpha(0.12);
        this.popup(e.x, e.y - 92, e.combo > 1 ? `+${e.points}  ${e.combo}連` : `+${e.points}`);
        break;
      }
      case "death":
        this.shake = 0.18;
        this.slowmo = e.cause === "fall" ? 0 : 0.7;
        this.flash.setFillStyle(e.cause === "fall" ? 0x000000 : 0xffffff).setAlpha(e.cause === "fall" ? 0.0 : 0.3);
        if (e.cause !== "fall") this.cut(p.x, p.y - 40, 0xffffff);
        break;
      case "stage":
        this.setBackdrop(e.stage, false);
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

  private cut(x: number, y: number, color = 0xffffff) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.28, max: 0.28, r: 0, color, g: 0, kind: "cut", a: -0.6 + Math.random() * 0.3 });
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 260;
      this.particles.push({ x, y, vx: Math.cos(a) * s + 80, vy: Math.sin(a) * s - 60, life: 0.5, max: 0.5, r: 1.5 + Math.random() * 2.5, color: i % 3 === 0 ? 0xffffff : 0x0a0b10, g: 900, kind: "dot" });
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
    const pal = paletteFor(st.stage);

    // enemies
    for (const e of st.enemies) {
      if (e.x < this.camX - 600 || e.x > this.camX + this.viewW + 200) continue;
      if (e.phase === "dead" && e.deadT > 1.6) continue;
      const pose = enemyPose(e, this.t);
      const style: RigStyle = {
        costume: e.kind === "sword" ? "bandit" : e.kind === "knife" ? "shinobi" : "cloak",
        ink: ENEMY_INK,
        far: ENEMY_FAR,
        accent: pal.enemyAccent,
        steel: 0x40434d,
        edge: 0xdfe5ee,
        eye: e.phase === "dead" ? undefined : 0xff3b3b,
      };
      const alpha = e.phase === "dead" ? Math.max(0, 1 - Math.max(0, e.deadT - 0.9) / 0.7) : 1;
      drawRig(g, pose, e.x, e.y, style, { flip: true, t: this.t + e.id, alpha });
      // wind-up warnings
      if (e.phase === "windup") {
        const k = Math.min(1, e.t / 0.14);
        const pulse = 0.65 + 0.35 * Math.sin(this.t * 30);
        if (e.kind === "sword") {
          const tip = bladeSegment(pose, e.x, e.y, true).tip;
          drawGlint(fx, tip.x, tip.y, 9 * k, 0xffffff, pulse);
        } else {
          const hx = e.x + 8, hy = e.y + (e.kind === "knife" ? ENEMY.knife.handY - 18 : ENEMY.star.handY - 14);
          drawGlint(fx, hx, hy, 8 * k, pal.enemyAccent, pulse);
          drawGlint(fx, hx, hy, 4 * k, 0xffffff, pulse);
        }
      }
      // shuriken arc preview
      if (e.kind === "star" && e.phase === "windup" && e.aim) {
        const a = e.aim;
        const T = ENEMY.star.flight;
        const gr = ENEMY.star.gravity;
        const fadeIn = Math.min(1, e.t / 0.2);
        for (let i = 2; i <= 22; i++) {
          const tt = (i / 22) * T;
          const x = a.x0 + a.vx * tt, y = a.y0 + a.vy * tt + 0.5 * gr * tt * tt;
          fx.fillStyle(0xffffff, 0.55 * fadeIn);
          fx.fillCircle(x, y, i === 22 ? 0 : 1.8);
        }
        const lx = a.x0 + a.vx * T, ly = a.y0 + a.vy * T + 0.5 * gr * T * T;
        fx.lineStyle(2.4, pal.enemyAccent, 0.9 * fadeIn);
        fx.lineBetween(lx - 6, ly - 6, lx + 6, ly + 2);
        fx.lineBetween(lx - 6, ly + 2, lx + 6, ly - 6);
      }
    }

    // projectiles
    for (const q of st.projs) {
      if (q.kind === "knife") {
        fx.lineStyle(1.2, 0xffffff, 0.45);
        fx.lineBetween(q.x + 18, q.y - 2, q.x + 60, q.y - 2);
        fx.lineBetween(q.x + 22, q.y + 2, q.x + 48, q.y + 2);
        fx.fillStyle(0xfff6e0, 0.28);
        fx.fillEllipse(q.x, q.y, 44, 16);
        fx.fillStyle(0x3b414d, 1);
        fx.fillPoints([{ x: q.x - 14, y: q.y }, { x: q.x + 2, y: q.y - 3.2 }, { x: q.x + 4, y: q.y + 3.2 }], true);
        fx.fillStyle(0xeef3fa, 1);
        fx.fillPoints([{ x: q.x - 13, y: q.y }, { x: q.x + 2, y: q.y - 2.6 }, { x: q.x + 2, y: q.y - 0.6 }], true);
        fx.fillStyle(0x0a0b10, 1);
        fx.fillRect(q.x + 3, q.y - 2, 10, 4);
        fx.fillStyle(pal.enemyAccent, 1);
        fx.fillRect(q.x + 12, q.y - 1.2, 5, 2.4);
      } else {
        const rot = q.stuck ? 0.6 : q.rot;
        const cy = q.stuck ? q.y - 6 : q.y;
        // pale backlight so steel reads against any world
        fx.fillStyle(0xfff6e0, 0.28);
        fx.fillCircle(q.x, cy, 17);
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i < 8; i++) {
          const a = rot + (i * Math.PI) / 4;
          const r = i % 2 ? 3.4 : 10;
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
    if (running && p.alive && p.grounded) this.anim.phase = (this.anim.phase + (dt * (this.slowmo > 0 ? 0.35 : 1) * st.speed) / 190) % 1;
    if (p.slashT < 0) this.anim.swordOut = Math.max(0, this.anim.swordOut - dt);
    let hp = heroPose(p, this.anim, this.t, running);
    const boost = st.boost;
    if (p.alive && boost > 0.05) {
      hp = { ...hp, lean: hp.lean + 0.14 * boost, flow: hp.flow + 0.6 * boost, head: hp.head - 0.08 * boost };
      // afterimages
      for (let i = 2; i >= 1; i--) drawRig(g, hp, p.x - i * 16 * boost, p.y, { ...HERO_STYLE, ink: 0x1d2030, far: 0x2a2e40 }, { t: this.t - i * 0.03, alpha: 0.16 * boost * (3 - i) });
      // wind streaks
      if (Math.random() < boost * 0.9) {
        const y = p.y - 8 - Math.random() * 90;
        this.particles.push({ x: p.x + 120 + Math.random() * 260, y, vx: -st.speed * 1.6, vy: 0, life: 0.25, max: 0.25, r: 30 + Math.random() * 50, color: 0xffffff, g: 0, kind: "streak" });
      }
    }
    if (p.alive || p.deadT < 3) {
      // slash trail samples
      if (p.slashT >= 0 && p.slashT <= SLASH.activeTo + 0.05) this.trail.push({ ...bladeSegment(hp, p.x, p.y, false), t: this.t });
      drawRig(g, hp, p.x, p.y, HERO_STYLE, { t: this.t });
    }
    this.trail = this.trail.filter((s) => this.t - s.t < 0.12);
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      const k = 1 - (this.t - b.t) / 0.12;
      fx.fillStyle(0xffffff, 0.85 * k);
      const mid = (u: { x: number; y: number }, v: { x: number; y: number }, f: number) => ({ x: u.x + (v.x - u.x) * f, y: u.y + (v.y - u.y) * f });
      fx.fillPoints([mid(a.base, a.tip, 0.45), a.tip, b.tip, mid(b.base, b.tip, 0.45)], true);
    }

    // particles
    const pdt = dt * (this.slowmo > 0 ? 0.35 : 1);
    this.particles = this.particles.filter((q) => (q.life -= pdt) > 0);
    for (const q of this.particles) {
      q.vy += q.g * pdt;
      q.x += q.vx * pdt;
      q.y += q.vy * pdt;
      const k = q.life / q.max;
      if (q.kind === "cut") {
        const len = 110 * (1 - k * 0.4);
        const w = 4 * k;
        const ca = Math.cos(q.a!), sa = Math.sin(q.a!);
        fx.fillStyle(q.color, Math.min(1, k * 1.6));
        fx.fillPoints([{ x: q.x - ca * len / 2, y: q.y - sa * len / 2 }, { x: q.x - sa * w, y: q.y + ca * w }, { x: q.x + ca * len / 2, y: q.y + sa * len / 2 }, { x: q.x + sa * w, y: q.y - ca * w }], true);
      } else if (q.kind === "streak") {
        fx.lineStyle(1.6, q.color, 0.5 * k);
        fx.lineBetween(q.x, q.y, q.x + q.r, q.y);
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
      pp.text.setPosition(pp.x, pp.y).setAlpha(Math.min(1, pp.life * 3)).setScale(1 / Math.max(0.6, this.zoom / this.dpr) * 1.0);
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
