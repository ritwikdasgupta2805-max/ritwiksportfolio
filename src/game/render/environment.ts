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
import * as Phaser from "phaser";
import {
  TILE_W, layerSpec, makeAbyss, makeCelestial, makeClouds, makeFade, makeFar, makeForeground, makeGlow, makeMid, makeMist, makeNear,
  makeParticleSprites, paintSky, type LayerName,
} from "./backdrops";
import { easeFn, lerpColor, lerpHex, paletteFor, type Palette } from "./palettes";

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
const DEPTH: Record<string, number> = { celestial: 1, clouds: 2, far: 3, hazeFar: 4, mist: 5, mid: 6, hazeMid: 7, near: 8, abyss: 9 };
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
  abyss: Phaser.GameObjects.Image;
  fg: Phaser.GameObjects.TileSprite;
  motes: Mote[];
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

export class EnvironmentDirector {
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

  constructor(private scene: Phaser.Scene, private bg: Phaser.GameObjects.Layer, private fgLayer: Phaser.GameObjects.Layer) {
    const tx = scene.textures;
    if (!tx.exists("glow")) tx.addCanvas("glow", makeGlow());
    const sprites = makeParticleSprites();
    for (const [k, c] of Object.entries(sprites)) if (!tx.exists(`pt-${k}`)) tx.addCanvas(`pt-${k}`, c);
    if (!tx.exists("ink-fade")) tx.addCanvas("ink-fade", makeFade());
    if (!tx.exists("haze-white")) {
      const c = document.createElement("canvas");
      c.width = 6;
      c.height = 250;
      const g = c.getContext("2d")!;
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
    const e = p.art;
    const seed = SEED(e) + (p.key.length * 7) % 13;
    const c =
      layer === "far" ? makeFar(p, e, seed)
      : layer === "mid" ? makeMid(p, e, seed)
      : layer === "near" ? makeNear(p, e, seed)
      : layer === "fg" ? makeForeground(p, e, seed)
      : layer === "clouds" ? makeClouds(p, e, seed)
      : layer === "mist" ? makeMist(p, e, seed)
      : layer === "celestial" ? makeCelestial(p)
      : makeAbyss(p);
    tx.addCanvas(key, c);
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
      if (m && !ks.has(m[1])) this.scene.textures.remove(k);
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
      this.bg.add(o);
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
      abyss: add(s.add.image(0, 0, k("abyss")).setOrigin(0), "abyss"),
      fg: s.add.tileSprite(0, 0, 16, layerSpec("fg", pal.art).h * layerSpec("fg", pal.art).res, k("fg")).setOrigin(0, 1),
      motes: [],
    };
    // haze bands use the world's fog colour
    const fog = Phaser.Display.Color.HexStringToColor(pal.fog).color;
    set.hazeFar.setTexture("haze-white").setTint(fog);
    set.hazeMid.setTexture("haze-white").setTint(fog);
    set.fg.setDepth(1 + depthOffset);
    this.fgLayer.add(set.fg);
    this.spawnMotes(set, depthOffset);
    return set;
  }

  private destroySet(set: EnvSet) {
    for (const o of [set.celestial, set.clouds, set.far, set.hazeFar, set.mist, set.mid, set.hazeMid, set.near, set.abyss, set.fg]) o.destroy();
    set.motes.forEach((m) => m.img.destroy());
  }

  private spawnMotes(set: EnvSet, depthOffset: number) {
    const { kind, color, count } = set.pal.drift;
    const W = this.scene.scale.width, H = this.scene.scale.height;
    const tint = Phaser.Display.Color.HexStringToColor(color).color;
    for (let i = 0; i < count; i++) {
      const tex = kind === "firefly" ? "glow" : `pt-${kind}`;
      const img = this.scene.add.image(0, 0, tex).setTint(tint).setDepth(2 + depthOffset);
      if (kind === "firefly") img.setBlendMode(Phaser.BlendModes.ADD);
      this.fgLayer.add(img);
      set.motes.push({
        img,
        x: Math.random() * W,
        y: kind === "firefly" ? H * (0.3 + Math.random() * 0.4) : Math.random() * H,
        vx: kind === "firefly" ? (Math.random() - 0.5) * 20 : -(25 + Math.random() * 45),
        vy: kind === "firefly" ? 0 : kind === "snow" ? 22 + Math.random() * 20 : 18 + Math.random() * 28,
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
    this.prefetch(stage + 1);
    this.release([stage, stage + 1]);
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
  update(dt: number, f: Frame) {
    this.pump();
    if (this.next) {
      this.u = Math.min(1, this.u + dt / this.dur);
      if (this.u >= 1) this.finish();
    }
    const A = this.cur, B = this.next;

    // sky: interpolate the gradient stops and repaint only when they change
    const ks = this.k("sky");
    const stops = B ? A.pal.sky.map((c, i) => lerpHex(c, B.pal.sky[i], ks)) : A.pal.sky;
    const sig = stops.join();
    if (sig !== this.lastSky) {
      this.lastSky = sig;
      const ctx = this.sky.getContext();
      paintSky(ctx, 8, 256, stops);
      this.sky.refresh();
    }
    this.skyImg.setDisplaySize(f.W, f.H);

    this.place(A, f, B ? B.pal.lightOver : 0xffffff, "old");
    if (B) this.place(B, f, A.pal.lightOver, "new");

    // foreground fade to ink at the very bottom
    const fadeTop = f.ground + 150 * f.z;
    this.fade.setPosition(0, fadeTop).setDisplaySize(f.W, Math.max(1, f.H - fadeTop + 2));
  }

  /**
   * Position and light one set. For the outgoing set the per-layer k relights it
   * towards the incoming world; for the incoming set k is its fade-in.
   */
  private place(s: EnvSet, f: Frame, otherLight: number, role: "old" | "new") {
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
    const yCel = H * cel.y - lift * 0.02 + (role === "old" ? kc * H * 0.3 : (1 - kc) * H * 0.3);
    s.celestial
      .setPosition(W * cel.x, yCel)
      .setScale((z * cel.r) / 70)
      .setAlpha(role === "old" ? 1 - kc : kc);

    const yFar = ground - 40 * z - lift * 0.05;
    const yMid = ground + 40 * z - lift * 0.15;
    const yNear = ground + 6 * z + Math.max(0, -lift) * 0.35;

    scroll(s.clouds, "clouds", PARALLAX.clouds, (f.t * 7) / z);
    s.clouds.setPosition(0, Math.max(0, yFar - layerSpec("far", s.pal.art).h * z - 90 * z)).setAlpha(alphaOf("clouds")).setTint(tintOf("clouds"));

    scroll(s.far, "far", PARALLAX.far);
    s.far.setPosition(0, yFar).setAlpha(alphaOf("far")).setTint(tintOf("far"));
    // haze swells mid-transition so the two ranges never read as a double exposure
    const swell = this.next ? Math.sin(Math.PI * this.k("far")) * 0.3 : 0;
    s.hazeFar.setPosition(0, yFar + 2).setDisplaySize(W, 120 * z).setAlpha((role === "new" ? kOf("far") : 1) * (0.0 + swell));

    scroll(s.mist, "mist", PARALLAX.mist, (f.t * 14) / z);
    s.mist.setPosition(0, yMid - 70 * z).setAlpha(alphaOf("mist") * (s.pal.art === 1 ? 1 : 0.75)).setTint(tintOf("mist"));

    scroll(s.mid, "mid", PARALLAX.mid);
    s.mid.setPosition(0, yMid).setAlpha(alphaOf("mid")).setTint(tintOf("mid"));
    const swellMid = this.next ? Math.sin(Math.PI * this.k("mid")) * 0.28 : 0;
    s.hazeMid.setPosition(0, yMid - 10 * z).setDisplaySize(W, (layerSpec("mid", s.pal.art).h * 0.6) * z).setAlpha((role === "new" ? kOf("mid") : 1) * swellMid);

    scroll(s.near, "near", PARALLAX.near);
    s.near.setPosition(0, yNear).setAlpha(alphaOf("near")).setTint(tintOf("near"));
    s.abyss.setPosition(0, yNear - 3).setDisplaySize(W, Math.max(40, H - yNear + 4)).setAlpha(alphaOf("near"));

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
      if (kind === "firefly") {
        m.x += (Math.sin(t * 0.7 + m.phase) * 18 - run * 0.35) * dt * f.zoom;
        m.y += Math.cos(t * 0.9 + m.phase * 1.3) * 10 * dt * f.zoom;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + m.phase * 3);
        m.img.setScale(sc * 0.42).setAlpha(weight * m.base * (0.25 + 0.75 * pulse));
      } else {
        m.x += (m.vx - run) * dt * f.zoom * 0.6;
        m.y += m.vy * dt * f.zoom * 0.6;
        m.rot += m.spin * dt;
        const flutter = kind === "snow" ? 1 : Math.abs(Math.cos(t * 3 + m.phase)) * 0.6 + 0.4;
        m.img.setScale(sc * (kind === "snow" ? 0.7 : 0.75) * m.base * 1.4, sc * (kind === "snow" ? 0.7 : 0.75) * m.base * 1.4 * flutter).setAlpha(weight * (kind === "snow" ? 0.85 : 0.9));
      }
      if (m.x < -40) m.x = W + 40;
      if (m.x > W + 60) m.x = -30;
      if (m.y > H + 20) m.y = -20;
      if (m.y < -40) m.y = H;
      m.img.setPosition(m.x, m.y + (kind === "firefly" ? 0 : Math.sin(t * 2 + m.rot) * 6)).setRotation(kind === "firefly" ? 0 : m.rot);
    }
  }
}
