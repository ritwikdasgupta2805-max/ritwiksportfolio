/**
 * Environment director: owns every backdrop object and moves the world from one
 * environment to the next as a continuous journey.
 *
 * A transition runs on real time (so sprinting can't rush it) and each layer
 * follows its own window of the timeline: the sky turns first, then the sun or
 * moon, the far ranges, the mist, the midground, the near land, and last the
 * foreground. Old layers are relit towards the new world's light while the new
 * layers fade in above them; haze swells briefly mid-blend so two silhouettes
 * never read as a double exposure.
 */
import { crumb, freeTexture, releaseCanvas } from "../crumbs";
/** free each painted backdrop canvas once its texture is on the GPU */
const RELEASE_AFTER_UPLOAD = false;
import * as Phaser from "phaser";
import {
  ABYSS_H, ABYSS_RES, TILE_W, layerSpec, makeAbyss, makeCelestial, makeClouds, makeFade, makeFar, makeForeground, makeGlow, makeMid, makeMist, makeNear,
  makeParticleSprites, paintSky, type LayerName,
} from "./backdrops";
import { easeFn, lerpColor, lerpHex, paletteFor, type Palette } from "./palettes";
/** animated flame sprites on the burning buildings (off: the village burns as a red haze) */
const SHOW_FLAMES = false;
import { LAVA_ANCHORS } from "./volcanoArt";
import { PanoStrip, panoFor } from "./panoStrip";
import { BURN_ANCHORS, FLAME_FRAMES, FLAME_SIZE, FLAME_VARIANTS, paintFlameFrames, type FireAnchor } from "./burningArt";

/** an animated flame placed on a painted building (it scrolls with its layer) */
interface Flame {
  img: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  a: FireAnchor;
  layer: "far" | "mid" | "near";
  ph: number;
}

type Win = [number, number];
/** when, within a transition (0…1), each layer changes */
export const LAYER_WINDOWS: Record<string, Win> = {
  sky: [0, 0.6],
  celestial: [0.05, 0.62],
  clouds: [0.1, 0.6],
  far: [0.15, 0.65],
  mist: [0.2, 0.72],
  mid: [0.3, 0.8],
  near: [0.45, 0.92],
  fg: [0.55, 1],
  particles: [0.25, 0.9],
};
const mulColor = (a: number, b: number) => (((((a >> 16) & 255) * ((b >> 16) & 255)) / 255) << 16) | (((((a >> 8) & 255) * ((b >> 8) & 255)) / 255) << 8) | (((a & 255) * (b & 255)) / 255);
const DEPTH: Record<string, number> = { celestial: 1, clouds: 2, far: 3, hazeFar: 4, mist: 5, mid: 6, hazeMid: 7, near: 8, abyss: 9 };
/** layers printed on the near backdrop plate (tighter register than the far one) */
const NEAR_PLATE = new Set(["mid", "hazeMid", "near", "abyss"]);
const PARALLAX = { clouds: 0.02, far: 0.06, mist: 0.12, mid: 0.2, near: 0.45, fg: 1.25 };

interface Mote {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  phase: number;
  base: number;
  /** overrides the world's drift kind (falling ash, embers far back) */
  kind?: "ember" | "ash";
}

interface EnvSet {
  stage: number;
  pal: Palette;
  celestial: Phaser.GameObjects.Image;
  clouds: Phaser.GameObjects.TileSprite;
  far: Phaser.GameObjects.TileSprite;
  hazeFar: Phaser.GameObjects.Image;
  mist: Phaser.GameObjects.TileSprite;
  mid: Phaser.GameObjects.TileSprite;
  hazeMid: Phaser.GameObjects.Image;
  near: Phaser.GameObjects.TileSprite;
  abyss: Phaser.GameObjects.TileSprite;
  fg: Phaser.GameObjects.TileSprite;
  motes: Mote[];
  flames: Flame[];
  /** the volcano's lava lakes: a slow pulse and a hot spot drifting over each (scrolls with the mid layer) */
  lava: { halo: Phaser.GameObjects.Image; spot: Phaser.GameObjects.Image; x: number; y: number; w: number; ph: number }[];
  /** Level 6: the painted panorama (a rolling strip of chunks) in place of the procedural backdrop */
  pano?: PanoStrip;
}

export interface Frame {
  W: number;
  H: number;
  /** device px per world unit (gameplay camera) */
  zoom: number;
  /** backdrop scale (device px per backdrop unit) */
  z: number;
  /** screen y of the path line */
  ground: number;
  camX: number;
  /** camera height relative to the start (world units) */
  camY: number;
  t: number;
  /** world speed for particle drift, 0 on the home screen */
  speed: number;
}

const SEED = (env: number) => 100 + env * 31;

const RAMP_N = 192;

export class EnvironmentDirector {
  /** a journey panorama (Level 7): how far through the level the camera is, 0…1 */
  panoProgress = 0;
  /** a campaign level is running: a journey strip is crossed once, paced by panoProgress */
  panoJourney = false;
  /** the painted strip on screen now (if this world has one) */
  get pano() {
    return this.cur?.pano ?? null;
  }
  private cur!: EnvSet;
  private next: EnvSet | null = null;
  private u = 0;
  private dur = 11;
  private ease = easeFn("inOutSine");
  private sky: Phaser.Textures.CanvasTexture;
  private skyImg: Phaser.GameObjects.Image;
  private lastSky = "";
  private fade: Phaser.GameObjects.Image;
  private queue: { env: number; layer: LayerName | "celestial" | "abyss" }[] = [];
  /**
   * A sky that changes within a world (the temple road's sunset): stops as a function of progress k.
   * It is painted ONCE into a strip of columns and the sky just shows a column, because re-uploading a
   * canvas every frame stalls phone GPUs (the sunset used to make the game judder on iPhones).
   */
  skyRamp: ((k: number) => string[]) | null = null;
  skyK = 0;
  private rampFor: ((k: number) => string[]) | null = null;
  /** how much of the sunset sky shows; it fades on its own slow clock, so the layers can cross over
   *  quickly (drawing two worlds at once is what a phone struggles with) while the sky still grades smoothly */
  private rampW = 0;
  private rampSnap = true;
  private static RAMP_FADE = 18;
  private rampTex: Phaser.Textures.CanvasTexture;
  private rampImg: Phaser.GameObjects.Image;
  /** which world the override belongs to (the outgoing / incoming world keeps its own sky) */
  overrideKey = "temple-sun";
  /** how far the sun has sunk (fraction of the screen height) and the colour it has turned */
  sunDrop = 0;
  sunTint = 0xffffff;
  /** the distant layers darken with the light (multiplied in) */
  farTint = 0xffffff;
  /** mountain wind: extra sideways drift of the snow (screen units/s at zoom 1), stillness (1 = the snow
   *  hangs frozen in the air) and how much of it shows */
  windDrift = 0;
  still = 0;
  veil = 1;

  constructor(private scene: Phaser.Scene, private bg: Phaser.GameObjects.Layer, private fgLayer: Phaser.GameObjects.Layer, private bgNear: Phaser.GameObjects.Layer = bg) {
    const tx = scene.textures;
    if (!tx.exists("glow")) tx.addCanvas("glow", makeGlow());
    const sprites = makeParticleSprites();
    for (const [k, c] of Object.entries(sprites)) if (!tx.exists(`pt-${k}`)) tx.addCanvas(`pt-${k}`, c);
    if (!tx.exists("ink-fade")) tx.addCanvas("ink-fade", makeFade());
    if (!tx.exists("haze-white")) {
      const c = document.createElement("canvas");
      c.width = 6;
      c.height = 250;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      const gr = g.createLinearGradient(0, 0, 0, 250);
      gr.addColorStop(0, "rgba(255,255,255,0)");
      gr.addColorStop(1, "rgba(255,255,255,1)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 6, 250);
      tx.addCanvas("haze-white", c);
    }
    this.sky = tx.exists("sky-live") ? (tx.get("sky-live") as Phaser.Textures.CanvasTexture) : tx.createCanvas("sky-live", 8, 256)!;
    this.skyImg = scene.add.image(0, 0, "sky-live").setOrigin(0).setDepth(0);
    bg.add(this.skyImg);
    this.rampTex = tx.exists("sky-ramp") ? (tx.get("sky-ramp") as Phaser.Textures.CanvasTexture) : tx.createCanvas("sky-ramp", RAMP_N, 256)!;
    for (let i = 0; i < RAMP_N; i++) if (!this.rampTex.has(String(i))) this.rampTex.add(String(i), 0, i, 0, 1, 256);
    this.rampImg = scene.add.image(0, 0, "sky-ramp", "0").setOrigin(0).setDepth(0).setVisible(false);
    bg.addAt(this.rampImg, bg.getIndex(this.skyImg) + 1);
    this.fade = scene.add.image(0, 0, "ink-fade").setOrigin(0).setDepth(0);
    fgLayer.add(this.fade);
  }

  get stage() {
    return this.next?.stage ?? this.cur?.stage ?? 0;
  }
  get transitioning() {
    return !!this.next;
  }
  /** overall progress of the current transition (0…1), 1 when settled */
  get progress() {
    return this.next ? this.u : 1;
  }

  // ───────────────────────────── textures
  /** maps a run's stage index to the world it shows (endless: the five-world loop; campaign: the level's worlds) */
  resolve: (stage: number) => Palette = paletteFor;
  private key(env: number, layer: string) {
    return `env-${this.resolve(env).key}-${layer}`;
  }
  private build(env: number, layer: LayerName | "celestial" | "abyss") {
    const key = this.key(env, layer);
    const tx = this.scene.textures;
    if (tx.exists(key)) return;
    const p = this.resolve(env);
    crumb(`painting ${p.key} ${layer}`);
    const e = p.art;
    const seed = SEED(e) + (p.key.length * 7) % 13;
    // a world showing its painted panorama does not need the coded layers it hides: a tiny stand-in instead
    const hidden = panoFor(p.key) && ((layer === "near" && panoFor(p.key)!.hideNear) || (layer === "abyss" && (panoFor(p.key)!.base !== undefined || !panoFor(p.key)!.noFoot)) || layer === "far" || layer === "mid" || layer === "clouds" || layer === "mist" || layer === "celestial");
    const c = hidden ? Object.assign(document.createElement("canvas"), { width: 4, height: 4 })
      : layer === "far" ? makeFar(p, e, seed)
      : layer === "mid" ? makeMid(p, e, seed)
      : layer === "near" ? makeNear(p, e, seed)
      : layer === "fg" ? makeForeground(p, e, seed)
      : layer === "clouds" ? makeClouds(p, e, seed)
      : layer === "mist" ? makeMist(p, e, seed)
      : layer === "celestial" ? makeCelestial(p)
      : makeAbyss(p);
    tx.addCanvas(key, c);
    // the picture now lives on the GPU: let go of the painted canvas behind it (several MB each, two worlds'
    // worth during a crossover), which is what pushed an iPhone over its memory limit
    if (RELEASE_AFTER_UPLOAD && tx.get(key).source[0]?.glTexture) releaseCanvas(c);
  }
  private static LAYERS: (LayerName | "celestial" | "abyss")[] = ["far", "mid", "near", "fg", "clouds", "mist", "celestial", "abyss"];

  /** Queue the next world's art so it is ready before the transition begins. */
  prefetch(stage: number) {
    for (const l of EnvironmentDirector.LAYERS) if (!this.scene.textures.exists(this.key(stage, l))) this.queue.push({ env: stage, layer: l });
  }
  /** Build at most one queued texture per frame. */
  pump() {
    const job = this.queue.shift();
    if (job) this.build(job.env, job.layer);
  }
  private ensure(stage: number) {
    for (const l of EnvironmentDirector.LAYERS) this.build(stage, l);
    const key = this.resolve(stage).key;
    this.queue = this.queue.filter((q) => this.resolve(q.env).key !== key);
  }
  /** Free textures of worlds that are neither on screen nor coming next. */
  private release(keep: number[]) {
    const ks = new Set(keep.map((s) => this.resolve(s).key));
    for (const k of this.scene.textures.getTextureKeys()) {
      const m = /^env-(.+)-(far|mid|near|fg|clouds|mist|celestial|abyss)$/.exec(k);
      if (m && !ks.has(m[1])) freeTexture(this.scene.textures, k);
    }
  }

  // ───────────────────────────── sets
  private makeSet(stage: number, depthOffset: number): EnvSet {
    this.ensure(stage);
    const s = this.scene;
    const pal = this.resolve(stage);
    const k = (l: string) => this.key(stage, l);
    const add = <T extends Phaser.GameObjects.GameObject & { setDepth: (d: number) => T }>(o: T, d: string) => {
      o.setDepth(DEPTH[d] + depthOffset);
      (NEAR_PLATE.has(d) ? this.bgNear : this.bg).add(o);
      return o;
    };
    const ts = (l: LayerName) => s.add.tileSprite(0, 0, 16, layerSpec(l, pal.art).h * layerSpec(l, pal.art).res, k(l));
    const set: EnvSet = {
      stage,
      pal,
      celestial: add(s.add.image(0, 0, k("celestial")), "celestial"),
      clouds: add(ts("clouds").setOrigin(0, 0), "clouds"),
      far: add(ts("far").setOrigin(0, 1), "far"),
      hazeFar: add(s.add.image(0, 0, "ink-fade").setOrigin(0, 1), "hazeFar"),
      mist: add(ts("mist").setOrigin(0, 1), "mist"),
      mid: add(ts("mid").setOrigin(0, 1), "mid"),
      hazeMid: add(s.add.image(0, 0, "ink-fade").setOrigin(0, 1), "hazeMid"),
      near: add(ts("near").setOrigin(0, 1), "near"),
      abyss: add(s.add.tileSprite(0, 0, 16, ABYSS_H * ABYSS_RES, k("abyss")).setOrigin(0), "abyss"),
      fg: s.add.tileSprite(0, 0, 16, layerSpec("fg", pal.art).h * layerSpec("fg", pal.art).res, k("fg")).setOrigin(0, 1),
      motes: [],
      flames: [],
      lava: [],
    };
    const panoSet = panoFor(pal.key);
    if (panoSet) {
      // the painted panorama stands where the coded sky, moon, ranges, smoke, walls and mid layer were
      // (those are still built for the coded look; here they are simply not shown, and not painted: see build)
      set.pano = new PanoStrip(s, NEAR_PLATE.has("mid") ? this.bgNear : this.bg, DEPTH.mid + depthOffset, panoSet);
      for (const o of [set.celestial, set.clouds, set.far, set.hazeFar, set.mist, set.mid, set.hazeMid]) o.setVisible(false);
      if (panoSet.hideNear) set.near.setVisible(false);
      // a painting with its own ground carried on below (the climb): that, not the coded fog, fills the depths
      if (panoSet.base !== undefined || !panoSet.noFoot) set.abyss.setVisible(false);
    }
    if (pal.art === 7) {
      for (const a of LAVA_ANCHORS) {
        const d = DEPTH.mid + 0.05 + depthOffset;
        const halo = s.add.image(0, 0, "glow").setTint(0xff3414).setBlendMode(Phaser.BlendModes.ADD).setDepth(d);
        const spot = s.add.image(0, 0, "glow").setTint(0xff8a3a).setBlendMode(Phaser.BlendModes.ADD).setDepth(d);
        this.bgNear.add([halo, spot]);
        set.lava.push({ halo, spot, x: a.x, y: a.y, w: a.w, ph: Math.random() * 10 });
      }
    }
    // the Burning Village shows no flames (a red haze behind black shapes, after the references)
    if (pal.key === "village-fire" && SHOW_FLAMES && !panoSet) {
      this.spawnFlames(set, depthOffset);
      // the blood moon hangs in front of the smoke banks
      set.celestial.setDepth(DEPTH.clouds + 0.5 + depthOffset);
    }
    // haze bands use the world's fog colour
    const fog = Phaser.Display.Color.HexStringToColor(pal.fog).color;
    set.hazeFar.setTexture("haze-white").setTint(fog);
    set.hazeMid.setTexture("haze-white").setTint(fog);
    set.fg.setDepth(1 + depthOffset);
    this.fgLayer.add(set.fg);
    this.spawnMotes(set, depthOffset);
    return set;
  }

  /** after the graphics were reset: paint the scenery afresh (the old textures are gone from the chip) */
  repaint() {
    const stage = this.cur.stage;
    for (const k of this.scene.textures.getTextureKeys()) if (/^env-/.test(k)) freeTexture(this.scene.textures, k);
    this.reset(stage);
  }
  /** under memory pressure: free every backdrop texture except the worlds on screen now */
  trim() {
    this.release([this.cur.stage, ...(this.next ? [this.next.stage] : [])]);
  }
  /** Level 6: how long (ms) its painted scenery has been waiting on the network, and whether it is all here */
  sceneryWaiting() {
    return this.cur?.pano?.missingFor() ?? 0;
  }
  sceneryReady() {
    return !this.cur?.pano?.missing();
  }

  private destroySet(set: EnvSet) {
    for (const o of [set.celestial, set.clouds, set.far, set.hazeFar, set.mist, set.mid, set.hazeMid, set.near, set.abyss, set.fg]) o.destroy();
    set.motes.forEach((m) => m.img.destroy());
    set.flames.forEach((f) => (f.img.destroy(), f.glow.destroy()));
    set.lava.forEach((l) => (l.halo.destroy(), l.spot.destroy()));
    set.pano?.destroy();
  }

  /** the lava lakes breathe: their glow swells and fades, a hotter patch drifts slowly across each */
  private placeLava(s: EnvSet, f: Frame, ts: Phaser.GameObjects.TileSprite, yBottom: number, alpha: number) {
    if (!s.lava.length) return;
    const { res, h } = layerSpec("mid", s.pal.art);
    const sc = ts.scaleX;
    const period = TILE_W * res * sc;
    for (const l of s.lava) {
      const half = (l.w / 2) * res * sc;
      let x = ((l.x * res - ts.tilePositionX) * sc) % period;
      if (x < -half - 100) x += period;
      if (x > f.W + half + 100) x -= period;
      const vis = x > -half - 100 && x < f.W + half + 100;
      l.halo.setVisible(vis);
      l.spot.setVisible(vis);
      if (!vis) continue;
      const y = yBottom - (h - l.y) * f.z;
      const pulse = 0.5 + 0.5 * Math.sin(f.t * 1.1 + l.ph) * Math.sin(f.t * 0.37 + l.ph * 2);
      l.halo.setPosition(x, y).setDisplaySize(half * 2.3, 46 * f.z).setAlpha(alpha * (0.22 + 0.2 * pulse));
      const drift = Math.sin(f.t * 0.23 + l.ph) * half * 0.7;
      l.spot.setPosition(x + drift, y + 2 * f.z).setDisplaySize(half * 0.6, 14 * f.z).setAlpha(alpha * (0.3 + 0.25 * pulse));
    }
  }

  /** the Burning Village: animated flames on the painted buildings, embers far back, falling ash */
  private spawnFlames(set: EnvSet, depthOffset: number) {
    const tx = this.scene.textures;
    if (!tx.exists("flame-0-0")) {
      const frames = paintFlameFrames();
      frames.forEach((fs, v) => fs.forEach((c, f) => tx.addCanvas(`flame-${v}-${f}`, c)));
    }
    const near = new Set(["mid", "near"]);
    for (const layer of ["far", "mid", "near"] as const) {
      for (const a of BURN_ANCHORS[layer]) {
        const d = DEPTH[layer] + 0.05 + depthOffset;
        const glow = this.scene.add.image(0, 0, "glow").setTint(layer === "far" ? 0xff3a5a : 0xff7a2a).setBlendMode(Phaser.BlendModes.ADD).setDepth(d - 0.01);
        const img = this.scene.add.image(0, 0, `flame-${Math.min(FLAME_VARIANTS - 1, a.v)}-0`).setOrigin(0.5, 1).setDepth(d);
        (near.has(layer) ? this.bgNear : this.bg).add([glow, img]);
        set.flames.push({ img, glow, a, layer, ph: Math.random() * FLAME_FRAMES });
      }
    }
    // embers drifting far back (behind the near buildings) and ash falling in front
    const W = this.scene.scale.width, H = this.scene.scale.height;
    for (let i = 0; i < 26; i++) {
      const img = this.scene.add.image(0, 0, "glow").setTint(0xffa040).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.mid + 0.2 + depthOffset);
      this.bgNear.add(img);
      set.motes.push({ img, x: Math.random() * W, y: Math.random() * H, vx: -(20 + Math.random() * 40), vy: -(15 + Math.random() * 35), rot: 0, spin: 0, phase: Math.random() * 10, base: 0.2 + Math.random() * 0.3, kind: "ember" });
    }
    for (let i = 0; i < 22; i++) {
      const img = this.scene.add.image(0, 0, "pt-snow").setTint(0xa8b8a8).setDepth(2.5 + depthOffset);
      this.fgLayer.add(img);
      set.motes.push({ img, x: Math.random() * W, y: Math.random() * H, vx: -(10 + Math.random() * 25), vy: 14 + Math.random() * 18, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 2, phase: Math.random() * 10, base: 0.25 + Math.random() * 0.3, kind: "ash" });
    }
  }

  private placeFlames(s: EnvSet, f: Frame, layer: "far" | "mid" | "near", ts: Phaser.GameObjects.TileSprite, yBottom: number, alpha: number, tint: number) {
    if (!s.flames.length) return;
    const { res, h } = layerSpec(layer, s.pal.art);
    const sc = ts.scaleX;
    const period = TILE_W * res * sc;
    const step = Math.floor(f.t * 12);
    for (const fl of s.flames) {
      if (fl.layer !== layer) continue;
      const a = fl.a;
      let x = ((a.x * res - ts.tilePositionX) * sc) % period;
      if (x < -200) x += period;
      if (x > f.W + 200) x -= period;
      const y = yBottom - (h - a.y) * f.z;
      const visible = x > -200 && x < f.W + 200;
      fl.img.setVisible(visible);
      fl.glow.setVisible(visible);
      if (!visible) continue;
      // drawn on twos: a new flame drawing every other frame
      const fr = (step + Math.floor(fl.ph)) % FLAME_FRAMES;
      fl.img.setTexture(`flame-${Math.min(FLAME_VARIANTS - 1, a.v)}-${fr}`);
      let k = 1;
      if (a.burst) {
        // a distant flare-up: swells, roars, dies away, then smoulders
        const e = Math.max(0, Math.sin((f.t * 0.23 + fl.ph * 0.37) * Math.PI * 2));
        k = 0.25 + 0.95 * Math.pow(e, 5);
      }
      // flames burn larger than their painted anchor suggests: the fire must read as dangerous
      const big = layer === "mid" ? 1.9 : layer === "near" ? (a.win ? 1.3 : 1.6) : 1.4;
      k *= big;
      const hs = (a.s * f.z * k) / FLAME_SIZE.h;
      fl.img.setPosition(x, y).setScale(hs * (a.win ? 0.9 : 1), hs).setAlpha(alpha * (a.burst ? 0.55 + 0.45 * k : 1)).setTint(tint);
      fl.glow.setPosition(x, y - a.s * f.z * k * 0.35).setScale((a.s * f.z * k * (a.win ? 1.6 : 2.4)) / 64).setAlpha(alpha * (layer === "near" ? 0.35 : 0.5) * (0.85 + 0.15 * Math.sin(f.t * 9 + fl.ph)));
    }
  }

  private spawnMotes(set: EnvSet, depthOffset: number) {
    const { kind, color, count } = set.pal.drift;
    const W = this.scene.scale.width, H = this.scene.scale.height;
    const tint = Phaser.Display.Color.HexStringToColor(color).color;
    for (let i = 0; i < count; i++) {
      const glowy = kind === "firefly" || kind === "ember";
      const tex = glowy ? "glow" : `pt-${kind}`;
      const img = this.scene.add.image(0, 0, tex).setTint(tint).setDepth(2 + depthOffset);
      if (glowy) img.setBlendMode(Phaser.BlendModes.ADD);
      this.fgLayer.add(img);
      set.motes.push({
        img,
        x: Math.random() * W,
        y: kind === "firefly" ? H * (0.3 + Math.random() * 0.4) : Math.random() * H,
        vx: kind === "firefly" ? (Math.random() - 0.5) * 20 : kind === "ember" ? -(40 + Math.random() * 70) : -(25 + Math.random() * 45),
        vy: kind === "firefly" ? 0 : kind === "ember" ? -(30 + Math.random() * 60) : kind === "snow" ? 22 + Math.random() * 20 : 18 + Math.random() * 28,
        rot: Math.random() * 6,
        spin: (Math.random() - 0.5) * (kind === "maple" ? 5 : 3),
        phase: Math.random() * 10,
        base: kind === "firefly" ? 0.5 + Math.random() * 0.5 : kind === "snow" ? 0.25 + Math.random() * 0.3 : 0.45 + Math.random() * 0.5,
      });
    }
  }

  // ───────────────────────────── control
  /** Show a world immediately (new run / home screen). */
  reset(stage: number) {
    if (this.next) this.destroySet(this.next);
    if (this.cur) this.destroySet(this.cur);
    this.next = null;
    this.cur = this.makeSet(stage, 0);
    this.lastSky = "";
    this.rampSnap = true;
    this.prefetch(stage + 1);
    this.release([stage, stage + 1]);
    this.releaseFlames();
  }

  /** Begin the journey into another world. */
  begin(stage: number) {
    if (this.next) this.finish();
    if (stage === this.cur.stage || this.resolve(stage).key === this.cur.pal.key) return;
    this.next = this.makeSet(stage, 0.5);
    this.u = 0;
    this.dur = this.next.pal.transition.duration;
    this.ease = easeFn(this.next.pal.transition.ease);
  }

  private finish() {
    if (!this.next) return;
    this.destroySet(this.cur);
    this.cur = this.next;
    this.next = null;
    // renormalise depths so the next transition can layer above again
    const c = this.cur;
    for (const [name, d] of Object.entries(DEPTH)) (c as unknown as Record<string, Phaser.GameObjects.Image>)[name].setDepth(d);
    c.fg.setDepth(1);
    c.motes.forEach((m) => m.img.setDepth(2));
    this.prefetch(c.stage + 1);
    this.release([c.stage, c.stage + 1]);
    this.releaseFlames();
  }

  /** The Burning Village's flame drawings, freed once no world on screen burns. */
  private releaseFlames() {
    if (this.cur?.flames.length || this.next?.flames.length) return;
    for (const k of this.scene.textures.getTextureKeys()) if (k.startsWith("flame-")) freeTexture(this.scene.textures, k);
  }

  private inOut(x: number) {
    return 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
  }
  private k(layer: string) {
    if (!this.next) return 0;
    const [a, b] = LAYER_WINDOWS[layer];
    return this.ease(Math.max(0, Math.min(1, (this.u - a) / (b - a))));
  }

  /** Light currently falling on the world (for tinting characters' surroundings, popups, etc.). */
  get palette(): Palette {
    return this.next && this.u > 0.5 ? this.next.pal : this.cur.pal;
  }

  // ───────────────────────────── per frame
  /** another picture stands in for the world's scenery (Level 8's battlefield): its front plate and drifting
   *  motes are hidden and nothing is updated (the back plates are hidden with their layers) */
  hidden = false;
  update(dt: number, f: Frame) {
    this.pump();
    for (const set of [this.cur, this.next]) {
      if (!set) continue;
      set.fg.setVisible(!this.hidden);
      for (const m of set.motes) m.img.setVisible(!this.hidden);
    }
    this.fade.setVisible(!this.hidden);
    if (this.hidden) return;
    if (this.next) {
      this.u = Math.min(1, this.u + dt / this.dur);
      if (this.u >= 1) this.finish();
    }
    const A = this.cur, B = this.next;

    // sky: interpolate the gradient stops and repaint only when they change
    const ks = this.k("sky");
    const isO = (e: EnvSet | null) => !!e && !!this.skyRamp && e.pal.key === this.overrideKey;
    const aO = isO(A), bO = isO(B);
    // weight of the sunset sky (from the ramp) over the plain painted one: eases on its own clock
    const want = (B ? bO : aO) ? 1 : 0;
    if (this.rampSnap) { this.rampW = want; this.rampSnap = false; }
    else this.rampW = want > this.rampW ? Math.min(want, this.rampW + dt / EnvironmentDirector.RAMP_FADE) : Math.max(want, this.rampW - dt / EnvironmentDirector.RAMP_FADE);
    const wO = this.skyRamp ? this.inOut(this.rampW) : 0;
    let base: string[] | null = null;
    if (!aO && !bO) base = B ? A.pal.sky.map((c, i) => lerpHex(c, B.pal.sky[i], ks)) : A.pal.sky;
    else if (aO && B && !bO) base = B.pal.sky;
    else if (bO && !aO) base = A.pal.sky;
    if (base) {
      const sig = base.join() + (aO || bO ? "~" : "");
      if (sig !== this.lastSky) {
        this.lastSky = sig;
        const ctx = this.sky.getContext();
        if (aO || bO) {
          // a painted wash, not bands, next to the sunset
          const gr = ctx.createLinearGradient(0, 0, 0, 256);
          base.forEach((c, i) => gr.addColorStop([0, 0.4, 0.7, 1][i], c));
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, 8, 256);
        } else paintSky(ctx, 8, 256, base);
        this.sky.refresh();
      }
    }
    if (this.skyRamp && this.rampFor !== this.skyRamp) {
      this.rampFor = this.skyRamp;
      crumb("painting the sunset sky");
      const ctx = this.rampTex.getContext();
      for (let c = 0; c < RAMP_N; c++) {
        const st = this.skyRamp(c / (RAMP_N - 1));
        const gr = ctx.createLinearGradient(0, 0, 0, 256);
        st.forEach((col, i) => gr.addColorStop([0, 0.4, 0.7, 1][i], col));
        ctx.fillStyle = gr;
        ctx.fillRect(c, 0, 1, 256);
      }
      this.rampTex.refresh();
    }
    this.skyImg.setVisible(wO < 0.999);
    this.rampImg.setVisible(wO > 0.001);
    if (wO > 0.001) {
      this.rampImg.setFrame(String(Math.round(Math.max(0, Math.min(1, this.skyK)) * (RAMP_N - 1))), false, false);
      this.rampImg.setAlpha(wO).setDisplaySize(f.W, f.H);
    }
    this.skyImg.setDisplaySize(f.W, f.H);

    this.place(A, f, B ? B.pal.lightOver : 0xffffff, "old");
    if (B) this.place(B, f, A.pal.lightOver, "new");

    // foreground fade to ink at the very bottom
    const fadeTop = f.ground + 230 * f.z;
    this.fade.setPosition(0, fadeTop).setDisplaySize(f.W, Math.max(1, f.H - fadeTop + 2));
  }

  /**
   * Position and light one set. For the outgoing set the per-layer k relights it
   * towards the incoming world; for the incoming set k is its fade-in.
   */
  /**
   * Memory: Phaser keeps a power-of-two copy of every tile sprite's picture on a canvas of its own, only
   * to upload it once. With two worlds on screen during a crossover that is tens of MB an iPhone needs.
   * Once uploaded, the copy is shrunk to nothing (if the sprite ever needs it again, Phaser redraws it).
   */
  private trimTileCopies(s: EnvSet) {
    for (const ts of [s.clouds, s.far, s.mist, s.mid, s.near, s.abyss, s.fg] as unknown as { fillPattern?: unknown; fillCanvas: HTMLCanvasElement; dirty: boolean }[]) {
      if (ts.fillPattern && !ts.dirty && ts.fillCanvas.width > 1) {
        ts.fillCanvas.width = 1;
        ts.fillCanvas.height = 1;
      }
    }
  }

  private place(s: EnvSet, f: Frame, otherLight: number, role: "old" | "new") {
    this.trimTileCopies(s);
    const { W, H, z, zoom, ground } = f;
    const lift = f.camY * zoom;
    const kOf = (l: string) => (this.next ? this.k(l) : 0);
    // incoming layers fade in; outgoing layers fade out a little behind them, so
    // the old world never shows through the gaps of the new one once it has arrived
    const alphaOf = (l: string) => {
      const k = kOf(l);
      return role === "new" ? k : 1 - Math.max(0, Math.min(1, (k - 0.2) / 0.8)) ** 1.4;
    };
    const tintOf = (l: string) => (role === "old" ? lerpColor(0xffffff, otherLight, kOf(l)) : lerpColor(otherLight, 0xffffff, kOf(l)));
    const scroll = (ts: Phaser.GameObjects.TileSprite, l: LayerName, factor: number, extra = 0) => {
      const { res } = layerSpec(l, s.pal.art);
      const sc = z / res;
      ts.setScale(sc);
      ts.setSize(Math.ceil(W / sc) + 2, ts.height);
      ts.tilePositionX = (((f.camX * factor * zoom) / sc + extra) % (TILE_W * res) + TILE_W * res) % (TILE_W * res);
    };

    // celestial: the outgoing body sinks and fades, the incoming one rises
    const kc = kOf("celestial");
    const cel = s.pal.celestial;
    const mine = s.pal.key === this.overrideKey;
    const yCel = H * (cel.y + (mine ? this.sunDrop : 0)) - lift * 0.02 + (role === "old" ? kc * H * 0.3 : (1 - kc) * H * 0.3);
    s.celestial
      .setPosition(W * cel.x, yCel)
      .setScale((z * cel.r) / 70)
      .setAlpha(role === "old" ? 1 - kc : kc)
      .setTint(mine ? this.sunTint : 0xffffff);

    const yFar = ground - 40 * z - lift * 0.05;
    const yMid = ground + 40 * z - lift * 0.15;
    const yNear = ground + 6 * z + Math.max(0, -lift) * 0.35;

    scroll(s.clouds, "clouds", PARALLAX.clouds, (f.t * 7) / z);
    s.clouds.setPosition(0, Math.max(0, yFar - layerSpec("far", s.pal.art).h * z - 90 * z)).setAlpha(alphaOf("clouds")).setTint(mine ? mulColor(tintOf("clouds"), this.farTint) : tintOf("clouds"));

    scroll(s.far, "far", PARALLAX.far);
    s.far.setPosition(0, yFar).setAlpha(alphaOf("far")).setTint(mine ? mulColor(tintOf("far"), this.farTint) : tintOf("far"));
    this.placeFlames(s, f, "far", s.far, yFar, alphaOf("far"), tintOf("far"));
    // haze swells mid-transition so the two ranges never read as a double exposure
    const swell = this.next ? Math.sin(Math.PI * this.k("far")) * 0.3 : 0;
    s.hazeFar.setPosition(0, yFar + 2).setDisplaySize(W, 120 * z).setAlpha((role === "new" ? kOf("far") : 1) * (0.0 + swell));

    scroll(s.mist, "mist", PARALLAX.mist, (f.t * 14) / z);
    s.mist.setPosition(0, yMid - 70 * z).setAlpha(alphaOf("mist") * (s.pal.art === 1 ? 1 : 0.75)).setTint(tintOf("mist"));

    // the Old Village's houses: a stronger parallax, so the street visibly slides past at its own depth
    const deep = s.pal.key === "village";
    scroll(s.mid, "mid", deep ? 0.36 : PARALLAX.mid);
    s.mid.setPosition(0, yMid).setAlpha(alphaOf("mid")).setTint(tintOf("mid"));
    this.placeFlames(s, f, "mid", s.mid, yMid, alphaOf("mid"), tintOf("mid"));
    this.placeLava(s, f, s.mid, yMid, alphaOf("mid"));
    const swellMid = this.next ? Math.sin(Math.PI * this.k("mid")) * 0.28 : 0;
    s.hazeMid.setPosition(0, yMid - 10 * z).setDisplaySize(W, (layerSpec("mid", s.pal.art).h * 0.6) * z).setAlpha((role === "new" ? kOf("mid") : 1) * swellMid);

    // Level 6: the painted panorama, its horizon on the path; a run passes through about two of its chunks
    if (s.pano) {
      s.pano.progress = this.panoProgress;
      s.pano.journey = this.panoJourney;
    }
    s.pano?.update(f.camX * 0.55 * zoom, ground, W, alphaOf("mid"));
    scroll(s.near, "near", deep ? 0.66 : PARALLAX.near);
    s.near.setPosition(0, yNear).setAlpha(alphaOf("near")).setTint(tintOf("near"));
    this.placeFlames(s, f, "near", s.near, yNear, alphaOf("near"), tintOf("near"));
    {
      // the stream and bank scroll a little faster than the near land (they are closer)
      const need = Math.max(40, H - yNear + 4);
      const sc = Math.max(z / ABYSS_RES, need / (ABYSS_H * ABYSS_RES));
      s.abyss.setScale(sc);
      s.abyss.setSize(Math.ceil(W / sc) + 2, ABYSS_H * ABYSS_RES);
      s.abyss.tilePositionX = (((f.camX * 0.6 * zoom) / sc) % (TILE_W * ABYSS_RES) + TILE_W * ABYSS_RES) % (TILE_W * ABYSS_RES);
      s.abyss.setPosition(0, yNear - 3).setAlpha(alphaOf("near")).setTint(s.pal.key === this.overrideKey ? mulColor(tintOf("near"), this.farTint) : tintOf("near"));
    }

    // foreground band, in front of the action at the bottom of the screen
    const fgSc = zoom * 0.9 / layerSpec("fg", s.pal.art).res;
    s.fg.setScale(fgSc).setSize(Math.ceil(W / fgSc) + 2, s.fg.height);
    s.fg.tilePositionX = ((((f.camX * PARALLAX.fg * zoom) / fgSc) % (TILE_W * layerSpec("fg", s.pal.art).res)) + TILE_W) % (TILE_W * layerSpec("fg", s.pal.art).res);
    s.fg.setPosition(0, H + 4).setAlpha(alphaOf("fg")).setTint(tintOf("fg"));

    this.moveMotes(s, f, role === "new" ? kOf("particles") : 1 - kOf("particles"));
  }

  private moveMotes(s: EnvSet, f: Frame, weight: number) {
    const { W, H, t } = f;
    const kind = s.pal.drift.kind;
    const run = f.speed * 0.45;
    const dt = 1 / 60;
    const sc = f.zoom * 0.5;
    for (const m of s.motes) {
      if (m.kind === "ash") {
        // grey ash drifting down, turning over
        m.x += (m.vx - run * 0.6 + Math.sin(t * 1.3 + m.phase) * 10) * dt * f.zoom * 0.6;
        m.y += m.vy * dt * f.zoom * 0.6;
        m.rot += m.spin * dt;
        m.img.setScale(sc * 0.5 * m.base, sc * 0.5 * m.base * (0.4 + 0.6 * Math.abs(Math.cos(t * 2 + m.phase)))).setAlpha(weight * 0.6);
      } else if (kind === "ember" || m.kind === "ember") {
        // sparks thrown up by the fires, carried off on the wind, flickering out and in
        m.x += (m.vx - run * 0.8 + Math.sin(t * 2 + m.phase) * 14) * dt * f.zoom * 0.6;
        m.y += m.vy * dt * f.zoom * 0.6;
        const fl = 0.55 + 0.45 * Math.sin(t * 9 + m.phase * 5);
        m.img.setScale(sc * (m.kind ? 0.14 : 0.26) * (0.6 + m.base)).setAlpha(weight * fl * (m.kind ? 0.7 : 1));
      } else if (kind === "firefly") {
        m.x += (Math.sin(t * 0.7 + m.phase) * 18 - run * 0.35) * dt * f.zoom;
        m.y += Math.cos(t * 0.9 + m.phase * 1.3) * 10 * dt * f.zoom;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + m.phase * 3);
        m.img.setScale(sc * 0.42).setAlpha(weight * m.base * (0.25 + 0.75 * pulse));
      } else {
        const go = 1 - this.still;
        const gust = kind === "snow" ? this.windDrift * (0.55 + 0.9 * m.base) : 0;
        m.x += (m.vx - run - gust) * dt * f.zoom * 0.6 * go;
        m.y += m.vy * dt * f.zoom * 0.6 * go * (1 + gust / 900);
        m.rot += m.spin * dt * go;
        const flutter = kind === "snow" ? 1 : Math.abs(Math.cos(t * 3 + m.phase)) * 0.6 + 0.4;
        // in a gust the flakes streak sideways
        const stretch = 1 + Math.min(2.2, gust / 260);
        m.img.setScale(sc * (kind === "snow" ? 0.7 : 0.75) * m.base * 1.4 * stretch, sc * (kind === "snow" ? 0.7 : 0.75) * m.base * 1.4 * flutter).setAlpha(weight * (kind === "snow" ? 0.85 * this.veil : 0.9));
        if (stretch > 1.05) m.rot = 0;
      }
      if (m.x < -40) m.x = W + 40;
      if (m.x > W + 60) m.x = -30;
      if (m.y > H + 20) m.y = -20;
      if (m.y < -40) m.y = H;
      m.img.setPosition(m.x, m.y + (kind === "firefly" ? 0 : Math.sin(t * 2 + m.rot) * 6 * (1 - this.still))).setRotation(kind === "firefly" ? 0 : m.rot);
    }
  }
}
