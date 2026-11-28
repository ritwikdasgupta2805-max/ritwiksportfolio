/**
 * One character renderer for the whole cast (hero, enemies, bosses).
 *
 * - Painted parts (bossArt / castArt) on a shared skeleton.
 * - Legs come from the ground-planted gait (gait.ts): feet stay where they land,
 *   steps follow the body's real world velocity, legs are solved by IK. Poses may
 *   take the legs over (airborne, slides, falls) and the two blend smoothly.
 * - Arms swing from the real step rhythm, not from a clock.
 * - Facing changes are animated turns (the body narrows through profile, the
 *   torso straightens and the arms draw in), never an instant mirror.
 * - Locomotion upper bodies update "on twos" (12 poses a second) for a hand-
 *   animated rhythm; attacks and reactions run on ones.
 */
import { FIG } from "./figScale";
import { crumb, freeTexture } from "../crumbs";
import * as Phaser from "phaser";
import { KUNOICHI, PX, RONIN, paintKunoichi, paintRonin, type Parts } from "./bossArt";
import { BANDIT_LOOK, HERO_LOOK, NINJA_HEIGHT, SAMURAI, SAMURAI_HEIGHT, paintMonk, paintSamurai, paintShinobi } from "./castArt";
import { Gait, legIK, type GaitSpec } from "./gait";
import { SIL } from "./silTone";

export type CastId = "hero" | "bandit" | "shinobi" | "monk" | "crimson-ronin" | "silent-kunoichi";

/** limb angles in degrees, forward-positive (0 = hanging straight down) */
export interface RigPose {
  bob: number;
  crouch: number;
  /** torso lean in radians, forward-positive */
  lean: number;
  head: number;
  thighF: number;
  shinF: number;
  thighB: number;
  shinB: number;
  upperF: number;
  foreF: number;
  upperB: number;
  foreB: number;
  /** weapon angle in radians (0 = pointing forward, negative = up) */
  weapon: number;
  /** back hand grips the weapon (two-handed) */
  twoHand: number;
  /** a second weapon in the back hand (kunai), radians */
  weaponB: number;
  alpha: number;
  /** how much the arms swing with the steps (degrees) */
  armSwing: number;
  /** 0 hides the main weapon (e.g. when the samurai holds a polearm) */
  weaponVis: number;
}

export const BASE_POSE: RigPose = {
  bob: 0, crouch: 0, lean: 0.1, head: 0, thighF: 10, shinF: -4, thighB: -8, shinB: -10, upperF: 40, foreF: 75, upperB: 20, foreB: 60,
  weapon: -0.25, twoHand: 1, weaponB: 0.4, alpha: 1, armSwing: 0, weaponVis: 1,
};

export interface CharFrame {
  /** feet (ground under the hips), world */
  x: number;
  y: number;
  facing: -1 | 1;
  pose: RigPose;
  /** "gait": legs walk on the ground; "pose": the pose's own leg angles */
  legs: "gait" | "pose";
  grounded: boolean;
  dt: number;
  t: number;
  light: number;
  /** white flash when struck (0…1) */
  flash?: number;
  /** pose smoothing rate (higher = snappier) */
  rate?: number;
  /** attacks and reactions run on ones; locomotion on twos */
  ones?: boolean;
  /** world ground height at x (for feet on slopes) */
  groundAt?: (x: number) => number;
  alpha?: number;
}

interface Skeleton {
  hip: number;
  torso: number;
  thigh: number;
  shin: number;
  upper: number;
  fore: number;
  grip: number;
}
interface ClothSpec {
  ax: number;
  ay: number;
  head?: boolean;
  n: number;
  seg: number;
  width: [number, number];
  color: number;
  dark: number;
  hi?: number;
  lift: number;
}
interface CastDef {
  paint: () => Parts;
  sk: Skeleton;
  cloth: ClothSpec[];
  gait: GaitSpec;
  weapon: string | null;
  weaponB: string | null;
  /** painted units → world units */
  scale: number;
  handB: boolean;
  /** heavy footfalls raise dust */
  dust: boolean;
}

const HERO_SCALE = (68 * FIG) / SAMURAI_HEIGHT;
const ENEMY_SCALE = (72 * FIG) / SAMURAI_HEIGHT;
const NINJA_SCALE = (72 * FIG) / NINJA_HEIGHT;

export const CAST: Record<CastId, CastDef> = {
  hero: {
    paint: () => paintSamurai(HERO_LOOK), sk: { ...SAMURAI, grip: -5 }, scale: HERO_SCALE, weapon: "sword", weaponB: null, handB: true, dust: false,
    // long, springy strides with a high knee drive (a sprinting ninja, not a jog)
    gait: { stride: 62, walkStride: 20, lift: 16, standSpeed: 26, heavy: 0.1 },
    cloth: [
      { ax: -5, ay: -SAMURAI.torso + 2, n: 12, seg: 4.6, width: [6, 2.4], color: 0xe8283a, dark: 0x9a0e22, hi: 0xff8a90, lift: 0.6 },
      { ax: -7.5, ay: -15.2, head: true, n: 7, seg: 3.6, width: [2.6, 1.2], color: 0x3a5cff, dark: 0x1a2a9a, lift: 0.55 },
      { ax: -2.4, ay: -20.6, head: true, n: 8, seg: 3.2, width: [3, 0.8], color: 0x12121c, dark: 0x05050a, hi: 0x4a6aa8, lift: 0.5 },
    ],
  },
  bandit: {
    paint: () => paintSamurai(BANDIT_LOOK), sk: { ...SAMURAI, grip: -5 }, scale: ENEMY_SCALE, weapon: "sword", weaponB: null, handB: true, dust: false,
    gait: { stride: 50, walkStride: 22, lift: 6, standSpeed: 20, heavy: 0.5 },
    cloth: [{ ax: -5, ay: -SAMURAI.torso + 3, n: 7, seg: 4, width: [6, 4], color: 0x6a3a22, dark: 0x3a1e12, lift: 0.75 }],
  },
  shinobi: {
    paint: paintShinobi, sk: { ...KUNOICHI, grip: 0 }, scale: NINJA_SCALE, weapon: "kunai", weaponB: "kunai", handB: false, dust: false,
    gait: { stride: 60, walkStride: 24, lift: 9, standSpeed: 20, heavy: 0.15 },
    cloth: [{ ax: -2, ay: -KUNOICHI.torso + 2, n: 9, seg: 4, width: [4, 2], color: 0xc25a2a, dark: 0x6a2a14, lift: 0.6 }],
  },
  monk: {
    paint: paintMonk, sk: { ...KUNOICHI, grip: 0 }, scale: NINJA_SCALE, weapon: null, weaponB: null, handB: false, dust: false,
    gait: { stride: 56, walkStride: 22, lift: 7, standSpeed: 20, heavy: 0.3 },
    cloth: [{ ax: -3, ay: -KUNOICHI.torso + 1, n: 9, seg: 5, width: [14, 9], color: 0x3a3550, dark: 0x1c1a2a, hi: 0x6a6490, lift: 0.82 }],
  },
  "crimson-ronin": {
    paint: paintRonin, sk: { ...RONIN, grip: -6 }, scale: 1, weapon: "sword", weaponB: null, handB: true, dust: true,
    gait: { stride: 60, walkStride: 26, lift: 8, standSpeed: 30, heavy: 1 },
    cloth: [
      { ax: -6, ay: -12, head: true, n: 9, seg: 3.6, width: [6, 1.2], color: 0xe9e3d6, dark: 0xb8b0a2, hi: 0xffffff, lift: 0.35 },
      { ax: -5, ay: -RONIN.torso + 3, n: 11, seg: 4.6, width: [7, 3], color: 0xa8161f, dark: 0x6a0c14, hi: 0xff6a5a, lift: 0.55 },
    ],
  },
  "silent-kunoichi": {
    // signature: hot magenta on deep violet, so she reads against any night
    paint: () => paintKunoichi({ cloth: { base: "#3a1a8a", dark: "#1e0a4a", deep: "#0e0428", hi: "#8a5af0" }, accent: { base: "#ff2a8a", dark: "#a0105a", hi: "#ff9ad0" }, strands: true }), sk: { ...KUNOICHI, grip: 0 }, scale: 1, weapon: "kunai", weaponB: "kunai", handB: false, dust: false,
    gait: { stride: 66, walkStride: 28, lift: 13, standSpeed: 30, heavy: 0.1 },
    cloth: [
      { ax: -3.5, ay: -18, head: true, n: 9, seg: 3.4, width: [3.4, 0.8], color: 0x16141c, dark: 0x0a0910, hi: 0x5a5a78, lift: 0.45 },
      { ax: -2, ay: -KUNOICHI.torso + 2, n: 12, seg: 4.4, width: [5, 2.2], color: 0x7a2e8c, dark: 0x40164a, hi: 0xc070d8, lift: 0.6 },
    ],
  },
};

const D2R = Math.PI / 180;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ORDER = ["upperB", "foreB", "weaponB", "thighB", "shinB", "sodeB", "torso", "skirt", "thighF", "shinF", "head", "sodeF", "upperF", "foreF", "weapon", "handB"] as const;
const TURN_TIME = 0.26;
/** where in a turn the body swaps sides (hidden inside the pivot's smear) */
const TURN_FLIP = 0.32;

const textureCache = new Map<CastId, Parts>();

interface Cloth {
  spec: ClothSpec;
  pts: { x: number; y: number; px: number; py: number }[];
}

export class CharacterView {
  container: Phaser.GameObjects.Container;
  private imgs = new Map<string, Phaser.GameObjects.Image>();
  private twins = new Map<string, [Phaser.GameObjects.Image, Phaser.GameObjects.Image]>();
  private glow: Phaser.GameObjects.Image | null = null;
  private glowColor = 0xffffff;
  readonly def: CastDef;
  private pose: RigPose = { ...BASE_POSE };
  private shown: RigPose = { ...BASE_POSE };
  private heldAt = -1;
  private heldG: { front: { x: number; y: number }; back: { x: number; y: number }; bob: number } | null = null;
  /** this frame is drawn on ones (action) */
  onOnes = false;
  private cloth: Cloth[];
  private clothG: Phaser.GameObjects.Graphics;
  private fxG: Phaser.GameObjects.Graphics;
  readonly gait: Gait;
  private legW = 0;
  /** logical facing and the turn in progress */
  private face: -1 | 1 = 1;
  private turnFrom: -1 | 1 = 1;
  private turnK = 1;
  /** the body just swapped sides mid-pivot (the scene kicks up dust) */
  pivoted = false;
  private vx = 0;
  private lastX: number | null = null;
  /** extra scale on top of the cast's own (close-ups) */
  zoom = 1;
  /** last solved weapon geometry, world units (for slash trails and effects) */
  blade = { base: { x: 0, y: 0 }, tip: { x: 0, y: 0 } };
  /** a heavy foot just landed (dust) */
  footfall: { x: number; y: number } | null = null;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer | null, public id: CastId, at = -1) {
    this.def = CAST[id];
    const parts = CharacterView.parts(scene, id);
    this.clothG = scene.add.graphics();
    this.fxG = scene.add.graphics();
    this.container = scene.add.container(0, 0);
    // separation from the world: a coloured rim light on the lit side and an ink shadow edge on the other,
    // both silhouettes of the same parts drawn behind the character
    const rim = id === "hero" ? 0x5af4ff : id === "shinobi" ? 0xff5ab0 : id === "monk" ? 0xffe066 : id === "silent-kunoichi" ? 0x5af4ff : 0xffe066;
    this.glowColor = id === "hero" ? 0xbff8ff : 0xffe2b0;
    const twinsRim: Phaser.GameObjects.Image[] = [], twinsInk: Phaser.GameObjects.Image[] = [];
    for (const name of ORDER) {
      const key = name === "weapon" ? this.def.weapon : name === "weaponB" ? this.def.weaponB : name;
      if (!key || !parts[key]) continue;
      if (name === "handB" && !this.def.handB) continue;
      const pt = parts[key];
      const mk = () => scene.add.image(0, 0, `cast-${id}-${key}`).setOrigin(pt.px / pt.canvas.width, pt.py / pt.canvas.height).setScale(1 / PX);
      const img = mk();
      const r = mk().setTintFill(rim);
      const k = mk().setTintFill(0x07040e);
      twinsRim.push(r);
      twinsInk.push(k);
      this.twins.set(name, [r, k]);
      this.imgs.set(name, img);
    }
    this.container.add([...twinsInk, ...twinsRim, ...this.imgs.values()]);
    if (scene.textures.exists("glow")) {
      this.glow = scene.add.image(0, 0, "glow").setTint(this.glowColor).setAlpha(0.5);
      this.glow.setBlendMode(Phaser.BlendModes.SCREEN);
      this.container.addAt(this.glow, 0);
    }
    if (layer) {
      if (at >= 0) {
        layer.addAt(this.clothG, at);
        layer.addAt(this.container, at + 1);
        layer.addAt(this.fxG, at + 2);
      } else layer.add([this.clothG, this.container, this.fxG]);
    }
    this.gait = new Gait(this.scaledGait());
    this.cloth = this.def.cloth.map((spec) => ({ spec, pts: [] }));
  }

  private scaledGait(): GaitSpec {
    // the gait spec is authored at the character's real (world) size already
    return { ...this.def.gait, stride: this.def.gait.stride * this.zoom, walkStride: this.def.gait.walkStride * this.zoom, lift: this.def.gait.lift * this.zoom };
  }

  /** Let go of a character's painted parts entirely (a boss from another level). */
  static forget(scene: Phaser.Scene, id: CastId) {
    const parts = textureCache.get(id);
    if (!parts) return;
    for (const k of Object.keys(parts)) freeTexture(scene.textures, `cast-${id}-${k}`);
    textureCache.delete(id);
  }

  static parts(scene: Phaser.Scene, id: CastId): Parts {
    let parts = textureCache.get(id);
    if (!parts) {
      crumb(`painting character ${id}`);
      parts = CAST[id].paint();
      textureCache.set(id, parts);
    }
    for (const [k, p] of Object.entries(parts)) {
      const key = `cast-${id}-${k}`;
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, p.canvas);
    }
    return parts;
  }

  destroy() {
    this.container.destroy();
    this.clothG.destroy();
    this.fxG.destroy();
  }
  setVisible(v: boolean) {
    this.container.setVisible(v);
    this.clothG.setVisible(v);
    this.fxG.setVisible(v);
  }
  /** a body that jumps (vanish, respawn) re-plants its feet */
  teleport(x: number) {
    this.gait.reset(x);
    this.lastX = x;
    this.cloth.forEach((c) => (c.pts = []));
  }

  get facing() {
    return this.face;
  }
  /** -1…1 display facing (passes through 0 mid-turn) */
  get displayFacing() {
    return this.turnK >= TURN_FLIP ? this.face : this.turnFrom;
  }
  get worldVelocity() {
    return this.vx;
  }

  /** silhouette levels: every character is a flat black shape against the sky */
  static silhouette = false;
  static get SIL() {
    return SIL.c;
  }

  update(f: CharFrame) {
    const dt = f.dt;
    const S = this.def.scale * this.zoom;
    if (dt > 0 && this.lastX !== null) {
      const v = (f.x - this.lastX) / dt;
      if (Math.abs(v) < 4000) this.vx += (v - this.vx) * Math.min(1, dt * 10);
    }
    this.lastX = f.x;

    // turning
    if (f.facing !== this.face) {
      this.turnFrom = this.turnK < 1 ? this.turnFrom : this.face;
      this.face = f.facing;
      this.turnK = this.turnFrom === this.face ? 1 : 0;
    }
    const before = this.turnK;
    if (this.turnK < 1) this.turnK = Math.min(1, this.turnK + dt / TURN_TIME);
    const turning = this.turnK < 1 ? Math.sin(Math.PI * this.turnK) : 0;
    // a pivot, not a flip of a card: the body stays solid; it plants and coils (anticipation),
    // swaps sides at the peak of the pivot inside a smear, then drives out into the new direction
    const sx: -1 | 1 = this.turnK >= TURN_FLIP ? this.face : this.turnFrom;
    if (before < TURN_FLIP && this.turnK >= TURN_FLIP) this.pivoted = true;
    const shownFacing: -1 | 1 = sx;
    const squash = this.turnK < 1 ? 1 - 0.07 * Math.sin(Math.PI * Math.min(1, this.turnK / (TURN_FLIP * 2))) : 1;

    // legs walk on the real ground every frame (planted feet never slide)
    const gLive = this.gait.update(f.x, dt, shownFacing, f.grounded && f.legs === "gait");
    // the whole drawing is held on twos (12 drawings a second); attacks and reactions snap to ones.
    // The body still travels with the world every frame; only the drawing is held.
    const target = f.pose;
    const k = Math.min(1, dt * (f.rate ?? 16));
    for (const key of Object.keys(target) as (keyof RigPose)[]) this.pose[key] = key === "alpha" ? target.alpha : lerp(this.pose[key], target[key], k);
    const refresh = !!f.ones || f.t - this.heldAt >= 1 / 12 || this.heldAt < 0 || f.t < this.heldAt;
    if (refresh) {
      this.shown = { ...this.pose };
      this.heldAt = f.t;
      this.heldG = { front: { ...gLive.front }, back: { ...gLive.back }, bob: gLive.bob };
    }
    this.onOnes = !!f.ones;
    const hg = this.heldG ?? { front: gLive.front, back: gLive.back, bob: gLive.bob };
    // feet in the air keep their held drawing; planted feet stay locked to the ground
    const g = { ...gLive, front: gLive.frontSwing ? hg.front : gLive.front, back: gLive.backSwing ? hg.back : gLive.back, bob: hg.bob };
    const p = { ...this.shown };
    // turning: coil back on the old side, then lean hard into the new direction
    if (this.turnK < 1) {
      const k = this.turnK;
      const coil = k < TURN_FLIP ? Math.sin((k / TURN_FLIP) * Math.PI * 0.5) : Math.max(0, 1 - (k - TURN_FLIP) / (1 - TURN_FLIP));
      const drive = k >= TURN_FLIP ? Math.sin(((k - TURN_FLIP) / (1 - TURN_FLIP)) * Math.PI) : 0;
      p.crouch += 7 * coil;
      p.lean = lerp(p.lean, -0.15, k < TURN_FLIP ? coil * 0.8 : 0) + 0.35 * drive;
      p.head += k < TURN_FLIP ? -0.25 * coil : 0.1 * drive;
      p.upperF = lerp(p.upperF, 35, coil * 0.8);
      p.foreF = lerp(p.foreF, 95, coil * 0.8);
      p.upperB = lerp(p.upperB, 10, coil * 0.8);
      p.weapon = lerp(p.weapon, -1.0, coil * 0.7);
    }

    // legs: walk on the ground, or the pose's own
    this.legW += ((f.legs === "pose" || !f.grounded ? 1 : 0) - this.legW) * Math.min(1, dt * 14);
    if (g.backward > 0) p.lean -= 0.22 * g.backward * (1 - this.legW);
    // arms swing with the real steps
    const stride = Math.max(1, this.def.gait.stride);
    const swing = Math.max(-1, Math.min(1, (g.front.x - g.back.x) * shownFacing / stride));
    if (p.armSwing) {
      p.upperF -= swing * p.armSwing;
      p.upperB += swing * p.armSwing;
      p.foreF -= swing * p.armSwing * 0.3;
    }

    this.container.setPosition(f.x, f.y).setScale(sx * S * (2 - squash), S * squash).setAlpha(f.alpha ?? p.alpha);
    this.clothG.setAlpha(p.alpha);
    const sk = this.def.sk;
    const hip = { x: 0, y: -sk.hip + p.crouch - p.bob + (g.bob * (1 - this.legW)) / S };
    const lean = p.lean;
    const tor = (lx: number, ly: number) => ({ x: hip.x + lx * Math.cos(lean) - ly * Math.sin(lean), y: hip.y + lx * Math.sin(lean) + ly * Math.cos(lean) });
    const limb = (o: { x: number; y: number }, deg: number, L: number) => ({ x: o.x + L * Math.sin(deg * D2R), y: o.y + L * Math.cos(deg * D2R) });
    const angOf = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.x - a.x, b.y - a.y);
    const flash = f.flash ?? 0;
    const place = (name: string, x: number, y: number, rot: number) => {
      const img = this.imgs.get(name);
      if (!img) return;
      img.setPosition(x, y).setRotation(rot);
      if (flash > 0) img.setTintFill(CharacterView.silhouette ? 0xff3a1a : 0xffffff);
      else if (CharacterView.silhouette) img.setTintFill(CharacterView.SIL);
      else img.setTint(f.light);
    };

    // legs: gait (IK onto planted feet) blended with pose angles
    const hipF = tor(2, 0), hipB = tor(-2, 0);
    const groundAt = f.groundAt ?? (() => f.y);
    const footLocal = (rel: { x: number; y: number }) => {
      const wx = f.x + rel.x;
      const gy = groundAt(wx);
      return { x: (rel.x * shownFacing) / S, y: (gy - f.y + rel.y) / S - 1.5 };
    };
    const solve = (hp: { x: number; y: number }, foot: { x: number; y: number }, poseThigh: number, poseShin: number) => {
      const ik = legIK(hp.x, hp.y, foot.x, foot.y, sk.thigh, sk.shin, 1);
      const tG = angOf(hp, ik.knee) / D2R, sG = angOf(ik.knee, ik.foot) / D2R;
      const tA = lerp(tG, poseThigh, this.legW), sA = lerp(sG, poseShin, this.legW);
      return { thigh: tA, shin: sA };
    };
    const lf = solve(hipF, footLocal(g.front), p.thighF, p.shinF);
    const lb = solve(hipB, footLocal(g.back), p.thighB, p.shinB);
    const kneeF = limb(hipF, lf.thigh, sk.thigh), kneeB = limb(hipB, lb.thigh, sk.thigh);
    place("thighF", hipF.x, hipF.y, -lf.thigh * D2R);
    place("thighB", hipB.x, hipB.y, -lb.thigh * D2R);
    place("shinF", kneeF.x, kneeF.y, -lf.shin * D2R);
    place("shinB", kneeB.x, kneeB.y, -lb.shin * D2R);
    if (g.footfall !== null && this.def.dust && this.legW < 0.5) this.footfall = { x: f.x + (g.footfall === 0 ? g.front.x : g.back.x), y: f.y };

    // torso, skirt, head
    place("torso", hip.x, hip.y, lean);
    place("skirt", hipF.x - 1, hipF.y - 1, lean * 0.35 + (lf.thigh + lb.thigh) * 0.004);
    const neck = tor(1, -sk.torso);
    place("head", neck.x, neck.y, lean * 0.7 + p.head);
    // arms
    const shF = tor(4, -sk.torso + 5), shB = tor(-3, -sk.torso + 6);
    const elbF = limb(shF, p.upperF, sk.upper);
    place("sodeF", shF.x - 1, shF.y - 2, -p.upperF * D2R * 0.35 + lean * 0.5);
    place("sodeB", shB.x - 1, shB.y - 2, -p.upperB * D2R * 0.3 + lean * 0.5);
    place("upperF", shF.x, shF.y, -p.upperF * D2R);
    place("foreF", elbF.x, elbF.y, -p.foreF * D2R);
    const handTip = limb(elbF, p.foreF, sk.fore + 2.2);
    place("weapon", handTip.x, handTip.y, p.weapon);
    const wImg = this.imgs.get("weapon");
    if (wImg) wImg.setVisible(p.weaponVis > 0.5);
    let elbB = limb(shB, p.upperB, sk.upper);
    let handB = limb(elbB, p.foreB, sk.fore);
    if (p.twoHand > 0.01 && this.def.handB) {
      const gp = { x: handTip.x + Math.cos(p.weapon) * sk.grip, y: handTip.y + Math.sin(p.weapon) * sk.grip };
      const ik = legIK(shB.x, shB.y, gp.x, gp.y, sk.upper, sk.fore, -1);
      elbB = { x: lerp(elbB.x, ik.knee.x, p.twoHand), y: lerp(elbB.y, ik.knee.y, p.twoHand) };
      handB = { x: lerp(handB.x, gp.x, p.twoHand), y: lerp(handB.y, gp.y, p.twoHand) };
    }
    place("upperB", shB.x, shB.y, -angOf(shB, elbB));
    place("foreB", elbB.x, elbB.y, -angOf(elbB, handB));
    const hb = this.imgs.get("handB");
    if (hb) hb.setVisible(p.twoHand > 0.5 && p.weaponVis > 0.5);
    place("handB", handB.x, handB.y, p.weapon);
    const wb = limb(elbB, angOf(elbB, handB) / D2R, sk.fore + 2);
    place("weaponB", wb.x, wb.y, p.weaponB);

    // weapon geometry in the world (for trails)
    const toW = (q: { x: number; y: number }) => ({ x: f.x + q.x * sx * S, y: f.y + q.y * S });
    const bladeLen = this.id === "crimson-ronin" ? 52 : this.def.weapon === "sword" ? 42 : 13;
    this.blade = { base: toW(handTip), tip: toW({ x: handTip.x + Math.cos(p.weapon) * bladeLen, y: handTip.y + Math.sin(p.weapon) * bladeLen }) };

    // keep the rim and ink silhouettes on their parts, offset towards and away from the light (upper left of the screen)
    const ox = (2.3 / S) * (sx >= 0 ? -1 : 1), oy = -1.9 / S;
    for (const [name, [r, k]] of this.twins) {
      const img = this.imgs.get(name)!;
      r.setPosition(img.x + ox, img.y + oy).setRotation(img.rotation).setVisible(img.visible && flash <= 0 && !CharacterView.silhouette);
      k.setPosition(img.x - ox * 1.1, img.y - oy * 1.1).setRotation(img.rotation).setVisible(img.visible && !CharacterView.silhouette);
    }
    if (this.glow) {
      const hgt = sk.hip + sk.torso;
      this.glow.setPosition(0, -hgt * 0.55).setScale((hgt * 1.25) / this.glow.width, (hgt * 1.6) / this.glow.height).setAlpha(CharacterView.silhouette ? 0 : 0.42 * (f.alpha ?? p.alpha));
    }
    this.stepCloth(f.x, f.y, sx, S, tor, neck, lean * 0.7 + p.head, dt);
    this.drawTurn(f, turning, S);
  }

  /** speed lines that wrap the body mid-turn (a drawn smear, not a blur) */
  private drawTurn(f: CharFrame, turning: number, S: number) {
    const g = this.fxG;
    g.clear();
    if (this.turnK >= 1 || this.turnK < TURN_FLIP * 0.6) return;
    const fade = Math.max(0, 1 - Math.abs(this.turnK - TURN_FLIP) / 0.45);
    const h = this.def.sk.hip + this.def.sk.torso;
    const back = -this.face;
    for (let i = 0; i < 5; i++) {
      const y = f.y - h * S * (0.15 + i * 0.18);
      const x0 = f.x + back * 8 * S, len = (22 + ((i * 37) % 17)) * S;
      g.lineStyle(3 * Math.max(0.6, S), 0x0a0b10, 0.6 * fade).lineBetween(x0, y, x0 + back * len, y);
      g.lineStyle(1.6 * Math.max(0.6, S), 0xfff3d6, 0.9 * fade).lineBetween(x0, y, x0 + back * len * 0.85, y);
    }
    void turning;
  }

  // ───────────────────────────── cloth
  private stepCloth(fx: number, fy: number, sx: number, S: number, tor: (x: number, y: number) => { x: number; y: number }, neck: { x: number; y: number }, headRot: number, dt: number) {
    const facing = sx >= 0 ? 1 : -1;
    const toWorld = (q: { x: number; y: number }) => ({ x: fx + q.x * sx * S, y: fy + q.y * S });
    const g = this.clothG;
    g.clear();
    const h = Math.min(1 / 30, Math.max(0, dt));
    for (const c of this.cloth) {
      const sp = c.spec;
      const local = sp.head
        ? { x: neck.x + sp.ax * Math.cos(headRot) - sp.ay * Math.sin(headRot), y: neck.y + sp.ax * Math.sin(headRot) + sp.ay * Math.cos(headRot) }
        : tor(sp.ax, sp.ay);
      const anchor = toWorld(local);
      if (c.pts.length === 0) for (let i = 0; i < sp.n; i++) c.pts.push({ x: anchor.x - i * sp.seg * S * facing, y: anchor.y, px: anchor.x - i * sp.seg * S * facing, py: anchor.y });
      const time = performance.now() / 1000;
      const speed = Math.min(1.2, Math.abs(this.vx) / 300);
      const carry = this.vx * h;
      for (let i = 1; i < c.pts.length; i++) {
        const q = c.pts[i];
        const vx = (q.x - q.px - carry) * 0.95 + carry, vy = (q.y - q.py) * 0.95;
        q.px = q.x;
        q.py = q.y;
        const fr = i / c.pts.length;
        const flutter = Math.sin(time * 12 + i * 0.85 + sp.ax) * 700 * fr * (0.35 + speed);
        q.x += vx - facing * (900 + 900 * speed) * h * h * (0.4 + fr);
        q.y += vy + (900 * (1 - sp.lift) + flutter) * h * h;
      }
      c.pts[0].x = anchor.x;
      c.pts[0].y = anchor.y;
      c.pts[0].px = anchor.x;
      c.pts[0].py = anchor.y;
      const L = sp.seg * S;
      for (let it = 0; it < 6; it++) {
        for (let i = 1; i < c.pts.length; i++) {
          const a = c.pts[i - 1], q = c.pts[i];
          const dx = q.x - a.x, dy = q.y - a.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const kk = (d - L) / d;
          if (i === 1) {
            q.x -= dx * kk;
            q.y -= dy * kk;
          } else {
            a.x += dx * kk * 0.5;
            a.y += dy * kk * 0.5;
            q.x -= dx * kk * 0.5;
            q.y -= dy * kk * 0.5;
          }
        }
      }
      for (let i = 1; i < c.pts.length; i++) {
        const a = c.pts[i - 1], q = c.pts[i];
        const dx = q.x - a.x, dy = q.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > L) {
          q.x = a.x + (dx / d) * L;
          q.y = a.y + (dy / d) * L;
          q.px = q.x - (q.x - q.px) * 0.5;
          q.py = q.y - (q.y - q.py) * 0.5;
        }
      }
      const left: { x: number; y: number }[] = [], right: { x: number; y: number }[] = [];
      for (let i = 0; i < c.pts.length; i++) {
        const a = c.pts[Math.max(0, i - 1)], q = c.pts[Math.min(c.pts.length - 1, i + 1)];
        const dx = q.x - a.x, dy = q.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const u = i / (c.pts.length - 1);
        const w = lerp(sp.width[0], sp.width[1], u) * (1 + 0.18 * Math.sin(u * 9 + time * 6)) * (u > 0.9 ? 0.55 : 1) * S * 0.5;
        left.push({ x: c.pts[i].x - (dy / d) * w, y: c.pts[i].y + (dx / d) * w });
        right.push({ x: c.pts[i].x + (dy / d) * w, y: c.pts[i].y - (dx / d) * w });
      }
      const rev = [...right].reverse();
      // body and shaded half (the print pass inks the edges)
      const sil = CharacterView.silhouette;
      g.fillStyle(sil ? CharacterView.SIL : sp.color, 1);
      g.fillPoints([...left, ...rev], true);
      g.fillStyle(sil ? CharacterView.SIL : sp.dark, 1);
      const mid = left.map((q, i) => ({ x: (q.x + right[i].x) / 2, y: (q.y + right[i].y) / 2 }));
      g.fillPoints([...mid, ...rev], true);
    }
  }
}
