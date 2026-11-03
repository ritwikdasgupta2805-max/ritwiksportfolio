/**
 * A boss on screen: painted parts (bossArt) on a skeleton, posed every frame
 * from the duel state, with verlet cloth (scarves, mane, ponytail) that trails
 * the boss's real motion through the world.
 */
import * as Phaser from "phaser";
import type { BossId } from "../sim/campaign";
import type { BossState } from "../sim/boss";
import { attackOf } from "../sim/boss";
import { KUNOICHI, PX, RONIN, paintKunoichi, paintRonin, type Parts } from "./bossArt";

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
}

const D2R = Math.PI / 180;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

interface Skeleton {
  hip: number;
  torso: number;
  thigh: number;
  shin: number;
  upper: number;
  fore: number;
  /** where the hands hold the weapon, along it (units from the front hand) */
  grip: number;
}

interface ClothSpec {
  /** attach point in the torso frame (units; up is −y) */
  ax: number;
  ay: number;
  /** attach to the head instead of the torso */
  head?: boolean;
  n: number;
  seg: number;
  width: [number, number];
  color: number;
  dark: number;
  hi?: number;
  /** stiffness against gravity (hair falls less than cloth) */
  lift: number;
}

interface Cloth {
  spec: ClothSpec;
  pts: { x: number; y: number; px: number; py: number }[];
}

const ORDER = ["clothBack", "upperB", "foreB", "weaponB", "thighB", "shinB", "sodeB", "torso", "skirt", "thighF", "shinF", "head", "sodeF", "upperF", "foreF", "weapon", "handB"] as const;

const textureCache = new Map<BossId, Parts>();

export class BossView {
  container: Phaser.GameObjects.Container;
  private imgs = new Map<string, Phaser.GameObjects.Image>();
  private sk: Skeleton;
  private pose: RigPose;
  private cloth: Cloth[] = [];
  private clothG: Phaser.GameObjects.Graphics;
  private clothFront: Phaser.GameObjects.Graphics;
  private lastX = 0;
  private lastY = 0;
  private vx = 0;
  private runPhase = 0;
  scale = 1;

  constructor(private scene: Phaser.Scene, layer: Phaser.GameObjects.Layer | null, public id: BossId, at = -1) {
    const parts = BossView.parts(scene, id);
    this.sk = id === "crimson-ronin" ? { ...RONIN, grip: -6 } : { ...KUNOICHI, grip: 0 };
    this.clothG = scene.add.graphics();
    this.clothFront = scene.add.graphics();
    this.container = scene.add.container(0, 0);
    for (const name of ORDER) {
      if (name === "clothBack") continue;
      const key = name === "weapon" ? (id === "crimson-ronin" ? "sword" : "kunai") : name === "weaponB" ? (id === "crimson-ronin" ? "" : "kunai") : name;
      if (!key || !parts[key]) continue;
      const tex = `boss-${id}-${key}`;
      const img = scene.add.image(0, 0, tex);
      const pt = parts[key];
      img.setOrigin(pt.px / pt.canvas.width, pt.py / pt.canvas.height).setScale(1 / PX);
      this.container.add(img);
      this.imgs.set(name, img);
    }
    if (layer) {
      if (at >= 0) {
        layer.addAt(this.clothG, at);
        layer.addAt(this.container, at + 1);
        layer.addAt(this.clothFront, at + 2);
      } else layer.add([this.clothG, this.container, this.clothFront]);
    }
    this.pose = this.standPose();
    this.cloth = (id === "crimson-ronin" ? RONIN_CLOTH : KUNOICHI_CLOTH).map((spec) => ({ spec, pts: [] }));
  }

  /** Paint (once) and register a boss's part textures. */
  static parts(scene: Phaser.Scene, id: BossId): Parts {
    let parts = textureCache.get(id);
    if (!parts) {
      parts = id === "crimson-ronin" ? paintRonin() : paintKunoichi();
      textureCache.set(id, parts);
    }
    for (const [k, p] of Object.entries(parts)) {
      const key = `boss-${id}-${k}`;
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, p.canvas);
    }
    return parts;
  }

  destroy() {
    this.container.destroy();
    this.clothG.destroy();
    this.clothFront.destroy();
  }

  setVisible(v: boolean) {
    this.container.setVisible(v);
    this.clothG.setVisible(v);
    this.clothFront.setVisible(v);
  }

  private standPose(): RigPose {
    return { bob: 0, crouch: 0, lean: 0.1, head: 0, thighF: 10, shinF: -4, thighB: -8, shinB: -10, upperF: 40, foreF: 75, upperB: 20, foreB: 60, weapon: -0.25, twoHand: 1, weaponB: 0.4, alpha: 1 };
  }

  // ───────────────────────────── poses
  private runPose(phase: number, speed: number, armsBack = false): RigPose {
    const s = Math.sin(phase * Math.PI * 2), c = Math.cos(phase * Math.PI * 2);
    const amp = Math.min(1, speed / 300);
    const p = this.standPose();
    p.lean = 0.22 + 0.08 * amp;
    p.bob = -Math.abs(c) * 3 * amp;
    p.thighF = 8 + 38 * s * amp;
    p.thighB = 8 - 38 * s * amp;
    p.shinF = p.thighF - 28 - 40 * Math.max(0, -c) * amp;
    p.shinB = p.thighB - 28 - 40 * Math.max(0, c) * amp;
    if (armsBack) {
      p.lean = 0.55;
      p.upperF = -55 + 6 * s;
      p.foreF = -70;
      p.upperB = -60 - 6 * s;
      p.foreB = -75;
      p.weapon = Math.PI - 0.25;
      p.weaponB = Math.PI - 0.15;
      p.twoHand = 0;
    } else {
      p.upperF = -25 - 22 * s;
      p.foreF = p.upperF + 40;
      p.upperB = 20 + 30 * s;
      p.foreB = p.upperB + 50;
      p.weapon = Math.PI - 0.55; // katana trailing low behind
      p.twoHand = 0;
    }
    return p;
  }

  private roninPose(b: BossState, t: number): RigPose {
    const a = attackOf(b);
    const T = b.t / (b.scale || 1);
    const shiver = Math.sin(t * 60) * 0.6;
    if (b.mode === "enter" || b.mode === "chase" || b.mode === "retreat") {
      if (b.facing === 1) return this.runPose(this.runPhase, 320);
      // turned to face the samurai, sword levelled (seigan)
      const p = this.standPose();
      p.thighF = 22;
      p.shinF = 8;
      p.thighB = -22;
      p.shinB = -34;
      p.crouch = 4;
      p.upperF = 55;
      p.foreF = 85;
      p.weapon = -0.32;
      return p;
    }
    if (b.mode === "open") {
      // staggered: blade knocked wide, chest open, rocking back on his heels
      const k = Math.min(1, b.t / 0.18);
      const p = this.standPose();
      p.lean = lerp(0.1, -0.38, k) + Math.sin(t * 9) * 0.04;
      p.head = -0.3;
      p.thighF = 30;
      p.shinF = 30;
      p.thighB = -28;
      p.shinB = -40;
      p.crouch = 3;
      p.upperF = lerp(50, 150, k);
      p.foreF = lerp(80, 190, k);
      p.weapon = lerp(-0.3, -2.3, k);
      p.upperB = -40;
      p.foreB = -10;
      p.twoHand = 0;
      return p;
    }
    if (b.mode === "hurt") {
      const p = this.standPose();
      p.lean = 0.55;
      p.head = 0.35;
      p.crouch = 8;
      p.thighF = 40;
      p.shinF = -10;
      p.thighB = -10;
      p.shinB = -50;
      p.upperF = 10;
      p.foreF = 20;
      p.upperB = 30;
      p.foreB = 40;
      p.weapon = 1.2;
      p.twoHand = 0;
      return p;
    }
    if (b.mode === "defeat") {
      // kneels, the katana planted point-down, then falls forward
      const k = Math.min(1, b.t / 0.6), f = Math.max(0, Math.min(1, (b.t - 1.3) / 0.6));
      const p = this.standPose();
      p.crouch = lerp(0, 20, k);
      p.lean = lerp(0.2, 0.75, k) + f * 0.6;
      p.head = 0.4 + f * 0.3;
      p.thighF = lerp(10, 80, k);
      p.shinF = lerp(0, -10, k);
      p.thighB = lerp(-10, 5, k);
      p.shinB = lerp(-10, -95, k);
      p.upperF = 50;
      p.foreF = 40;
      p.weapon = 1.45;
      p.upperB = 40;
      p.foreB = 50;
      p.twoHand = 1;
      p.alpha = 1 - Math.max(0, (b.t - 2.0) / 0.6);
      return p;
    }
    if (!a) return this.standPose();
    const s0 = a.strikes[0] ?? 1;
    switch (a.id) {
      case "charge": {
        const p = this.standPose();
        if (T < s0 - 0.22) {
          // waki-gamae: the blade drawn back low at the hip, coiled
          const k = Math.min(1, T / 0.3);
          p.crouch = 10 * k;
          p.lean = 0.45 * k;
          p.thighF = 48;
          p.shinF = 0;
          p.thighB = -36;
          p.shinB = -60;
          p.upperF = lerp(50, -30, k);
          p.foreF = lerp(80, -10, k);
          p.weapon = lerp(-0.3, Math.PI - 0.1, k) + shiver * 0.01;
          p.upperB = -20;
          p.foreB = 0;
          p.twoHand = 0.6;
          return p;
        }
        // the dash and the cut: blade sweeps from behind to the front
        const k = Math.max(0, Math.min(1, (T - (s0 - 0.22)) / 0.3));
        p.crouch = 10;
        p.lean = 0.6;
        p.thighF = 75;
        p.shinF = 30;
        p.thighB = -45;
        p.shinB = -70;
        p.upperF = lerp(-30, 100, k);
        p.foreF = lerp(-10, 100, k);
        p.weapon = lerp(Math.PI - 0.1, 0.15, k);
        p.twoHand = 0.6;
        return p;
      }
      case "reverse": {
        if (b.facing === 1) return this.runPose(this.runPhase, 380);
        // low sweep along the ground
        const p = this.standPose();
        const k = Math.max(0, Math.min(1, (T - (s0 - 0.25)) / 0.3));
        p.crouch = 16;
        p.lean = 0.7;
        p.thighF = 85;
        p.shinF = 10;
        p.thighB = -30;
        p.shinB = -95;
        p.upperF = lerp(-10, 110, k);
        p.foreF = lerp(10, 105, k);
        p.weapon = lerp(Math.PI * 0.85, 0.7, k);
        p.twoHand = 0.3;
        return p;
      }
      case "double": {
        const p = this.standPose();
        const s1 = a.strikes[1];
        p.thighF = 40;
        p.shinF = 10;
        p.thighB = -30;
        p.shinB = -45;
        p.crouch = 6;
        p.lean = 0.35;
        if (T < s0 - 0.12) {
          // hassō: blade raised by the head
          const k = Math.min(1, T / 0.3);
          p.upperF = lerp(50, 160, k);
          p.foreF = lerp(80, 200, k);
          p.weapon = lerp(-0.3, -1.95, k);
          return p;
        }
        if (T < s1 - 0.12) {
          const k = Math.min(1, (T - (s0 - 0.12)) / 0.18);
          p.upperF = lerp(160, 70, k);
          p.foreF = lerp(200, 70, k);
          p.weapon = lerp(-1.95, 0.85, k);
          return p;
        }
        const k = Math.min(1, (T - (s1 - 0.12)) / 0.18);
        p.upperF = lerp(70, 120, k);
        p.foreF = lerp(70, 120, k);
        p.weapon = lerp(0.85, -0.9, k);
        return p;
      }
      case "overhead": {
        const p = this.standPose();
        // jōdan: the blade above the head through the leap, then the fall
        const up = Math.min(1, T / 0.3);
        const fall = Math.max(0, Math.min(1, (T - (s0 - 0.18)) / 0.18));
        p.upperF = lerp(lerp(50, 175, up), 95, fall);
        p.foreF = lerp(lerp(80, 205, up), 100, fall);
        p.weapon = lerp(lerp(-0.3, -2.7, up), 1.25, fall);
        p.lean = lerp(-0.1, 0.65, fall);
        p.thighF = b.air > 4 ? 60 : 40;
        p.shinF = b.air > 4 ? -30 : 0;
        p.thighB = b.air > 4 ? 20 : -40;
        p.shinB = b.air > 4 ? -80 : -70;
        p.crouch = b.air > 4 ? 0 : 12 * fall;
        return p;
      }
    }
    return this.standPose();
  }

  private kunoichiPose(b: BossState, t: number): RigPose {
    const a = attackOf(b);
    const T = b.t / (b.scale || 1);
    const ready = (): RigPose => {
      const p = this.standPose();
      p.lean = 0.3;
      p.crouch = 8;
      p.thighF = 40;
      p.shinF = 0;
      p.thighB = -30;
      p.shinB = -70;
      p.upperF = 50;
      p.foreF = 100;
      p.upperB = 30;
      p.foreB = 120;
      p.weapon = 0.2; // kunai held forward
      p.weaponB = -0.6;
      p.twoHand = 0;
      return p;
    };
    if (b.mode === "enter" || b.mode === "chase" || b.mode === "retreat") {
      if (b.facing === 1) return this.runPose(this.runPhase, 360, true);
      return ready();
    }
    if (b.mode === "open") {
      const p = ready();
      const k = Math.min(1, b.t / 0.18);
      p.lean = lerp(0.3, -0.45, k);
      p.head = -0.35;
      p.upperF = 140;
      p.foreF = 170;
      p.upperB = -60;
      p.foreB = -30;
      p.crouch = 4;
      p.thighF = 25;
      p.shinF = 25;
      return p;
    }
    if (b.mode === "hurt") {
      const p = ready();
      p.lean = 0.7;
      p.head = 0.4;
      p.upperF = 0;
      p.foreF = 20;
      return p;
    }
    if (b.mode === "defeat") {
      const k = Math.min(1, b.t / 0.5), f = Math.max(0, Math.min(1, (b.t - 1.2) / 0.6));
      const p = ready();
      p.crouch = lerp(8, 22, k);
      p.lean = lerp(0.3, 0.9, k) + f * 0.5;
      p.thighF = lerp(40, 85, k);
      p.shinB = lerp(-70, -100, k);
      p.upperF = 10;
      p.foreF = 10;
      p.upperB = 5;
      p.foreB = 10;
      p.alpha = 1 - Math.max(0, (b.t - 1.9) / 0.7);
      return p;
    }
    if (!a) return ready();
    const s0 = a.strikes[0] ?? 1;
    switch (a.id) {
      case "volley": {
        const p = ready();
        const k = Math.max(0, Math.min(1, (T - 0.25) / 0.5));
        const thr = Math.max(0, Math.min(1, (T - 0.85) / 0.15));
        // a fan of blades drawn across the chest, then flung
        p.upperF = lerp(lerp(50, -40, k), 120, thr);
        p.foreF = lerp(lerp(100, 60, k), 110, thr);
        p.upperB = lerp(lerp(30, -50, k), 130, thr);
        p.foreB = lerp(lerp(120, 50, k), 120, thr);
        p.weapon = lerp(-1.2, 0.2, thr);
        p.weaponB = lerp(-1.4, 0.1, thr);
        p.thighF = b.air > 4 ? 70 : 40;
        p.shinF = b.air > 4 ? -40 : 0;
        p.thighB = b.air > 4 ? 10 : -30;
        p.shinB = b.air > 4 ? -100 : -70;
        p.lean = b.air > 4 ? 0.1 : 0.3;
        return p;
      }
      case "slide": {
        const p = ready();
        if (T < s0 - 0.45) {
          // crouched, ready to spring
          const k = Math.min(1, T / 0.3);
          p.crouch = lerp(8, 18, k);
          p.lean = lerp(0.3, 0.65, k);
          return p;
        }
        // the slide: one leg out along the ground, body leaning back, blade low
        p.crouch = 30;
        p.lean = -0.75;
        p.head = 0.45;
        p.thighF = 95;
        p.shinF = 92;
        p.thighB = 25;
        p.shinB = -60;
        p.upperF = 85;
        p.foreF = 90;
        p.weapon = 0.1;
        p.upperB = -60;
        p.foreB = -40;
        return p;
      }
      case "shadow": {
        const p = ready();
        const lunge = Math.max(0, Math.min(1, (T - (s0 - 0.3)) / 0.3));
        p.crouch = lerp(14, 6, lunge);
        p.lean = lerp(0.5, 0.75, lunge);
        p.thighF = lerp(40, 80, lunge);
        p.shinF = lerp(0, 30, lunge);
        p.thighB = lerp(-30, -50, lunge);
        p.shinB = lerp(-70, -80, lunge);
        p.upperF = lerp(30, 95, lunge);
        p.foreF = lerp(80, 95, lunge);
        p.weapon = 0.05;
        return p;
      }
    }
    return ready();
  }

  // ───────────────────────────── per frame
  /**
   * @param fx feet x, fy feet y (world), playerSpeed for the cloth's wind
   */
  update(b: BossState, fx: number, fy: number, t: number, dt: number, light: number, reel: number) {
    // world velocity drives the run cycle and the cloth
    if (dt > 0) {
      const v = (fx - this.lastX) / dt;
      this.vx += (v - this.vx) * Math.min(1, dt * 8);
    }
    this.lastX = fx;
    this.lastY = fy;
    this.runPhase = (this.runPhase + (dt * Math.max(150, Math.abs(this.vx))) / 230) % 1;
    const target = this.id === "crimson-ronin" ? this.roninPose(b, t) : this.kunoichiPose(b, t);
    const rate = b.mode === "attack" || b.mode === "open" ? 26 : 14;
    const k = Math.min(1, dt * rate);
    const p = this.pose;
    for (const key of Object.keys(target) as (keyof RigPose)[]) p[key] = lerp(p[key], target[key], key === "alpha" ? 1 : k);
    this.apply(fx, fy, b.facing, light, reel, dt, b.hidden ? 0 : p.alpha);
  }

  /** Static pose for the entrance card / previews. */
  showPose(pose: Partial<RigPose>, fx: number, fy: number, facing: -1 | 1, dt = 0) {
    this.pose = { ...this.standPose(), ...pose };
    this.apply(fx, fy, facing, 0xffffff, 0, dt, 1);
  }

  /** Stand on the ground, running, for previews (gallery, close-ups). */
  previewRun(fx: number, fy: number, phase: number, facing: -1 | 1) {
    this.runPhase = phase;
    this.pose = this.id === "crimson-ronin" ? this.runPose(phase, 320) : this.runPose(phase, 360, true);
    this.apply(fx, fy, facing, 0xffffff, 0, 1 / 60, 1);
  }

  private apply(fx: number, fy: number, facing: -1 | 1, light: number, reel: number, dt: number, alpha: number) {
    const p = this.pose;
    const sk = this.sk;
    const S = this.scale;
    this.container.setPosition(fx, fy).setScale(facing * S, S).setAlpha(alpha);
    this.clothG.setAlpha(alpha);
    this.clothFront.setAlpha(alpha);
    const hip = { x: 0, y: -sk.hip + p.crouch - p.bob };
    const lean = p.lean;
    const tor = (lx: number, ly: number) => ({ x: hip.x + lx * Math.cos(lean) - ly * Math.sin(lean), y: hip.y + lx * Math.sin(lean) + ly * Math.cos(lean) });
    const limb = (o: { x: number; y: number }, deg: number, L: number) => ({ x: o.x + L * Math.sin(deg * D2R), y: o.y + L * Math.cos(deg * D2R) });
    const place = (name: string, x: number, y: number, rot: number) => {
      const img = this.imgs.get(name);
      if (img) img.setPosition(x, y).setRotation(rot).setTint(light);
    };

    // legs
    const hipF = tor(2, 0), hipB = tor(-2, 0);
    const kneeF = limb(hipF, p.thighF, sk.thigh), kneeB = limb(hipB, p.thighB, sk.thigh);
    place("thighF", hipF.x, hipF.y, -p.thighF * D2R);
    place("thighB", hipB.x, hipB.y, -p.thighB * D2R);
    place("shinF", kneeF.x, kneeF.y, -p.shinF * D2R);
    place("shinB", kneeB.x, kneeB.y, -p.shinB * D2R);
    // torso, skirt, head
    place("torso", hip.x, hip.y, lean);
    place("skirt", hipF.x - 1, hipF.y - 1, lean * 0.35 + (p.thighF + p.thighB) * 0.004);
    const neck = tor(1, -sk.torso);
    place("head", neck.x, neck.y, lean * 0.7 + p.head);
    // arms
    const shF = tor(4, -sk.torso + 5), shB = tor(-3, -sk.torso + 6);
    const elbF = limb(shF, p.upperF, sk.upper);
    const hand = limb(elbF, p.foreF, sk.fore);
    place("sodeF", shF.x - 1, shF.y - 2, -p.upperF * D2R * 0.35 + lean * 0.5);
    place("sodeB", shB.x - 1, shB.y - 2, -p.upperB * D2R * 0.3 + lean * 0.5);
    place("upperF", shF.x, shF.y, -p.upperF * D2R);
    place("foreF", elbF.x, elbF.y, -p.foreF * D2R);
    const handTip = limb(elbF, p.foreF, sk.fore + 2.2);
    place("weapon", handTip.x, handTip.y, p.weapon);
    // back arm: free swing, or reaching the grip (two-bone IK)
    let elbB = limb(shB, p.upperB, sk.upper);
    let handB = limb(elbB, p.foreB, sk.fore);
    if (p.twoHand > 0.01) {
      const g = { x: handTip.x + Math.cos(p.weapon) * sk.grip, y: handTip.y + Math.sin(p.weapon) * sk.grip };
      const ik = this.ik(shB, g, sk.upper, sk.fore);
      elbB = { x: lerp(elbB.x, ik.x, p.twoHand), y: lerp(elbB.y, ik.y, p.twoHand) };
      handB = { x: lerp(handB.x, g.x, p.twoHand), y: lerp(handB.y, g.y, p.twoHand) };
    }
    const angOf = (a: { x: number; y: number }, b2: { x: number; y: number }) => Math.atan2(b2.x - a.x, b2.y - a.y);
    place("upperB", shB.x, shB.y, -angOf(shB, elbB));
    place("foreB", elbB.x, elbB.y, -angOf(elbB, handB));
    const hb = this.imgs.get("handB");
    if (hb) hb.setVisible(p.twoHand > 0.5 && this.id === "crimson-ronin");
    place("handB", handB.x, handB.y, p.weapon);
    const wb = limb(elbB, angOf(elbB, handB) / D2R, sk.fore + 2);
    place("weaponB", wb.x, wb.y, p.weaponB);
    // a reeling boss flashes
    if (reel > 0) for (const img of this.imgs.values()) img.setTintFill(0xffffff).setAlpha(Math.min(1, reel));
    else for (const img of this.imgs.values()) img.setAlpha(1);

    this.stepCloth(fx, fy, facing, tor, neck, lean + p.head, dt);
  }

  private ik(s: { x: number; y: number }, g: { x: number; y: number }, a: number, b: number) {
    const dx = g.x - s.x, dy = g.y - s.y;
    const d = Math.min(a + b - 0.01, Math.max(0.01, Math.hypot(dx, dy)));
    const base = Math.atan2(dy, dx);
    const A = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
    const e1 = { x: s.x + a * Math.cos(base + A), y: s.y + a * Math.sin(base + A) };
    const e2 = { x: s.x + a * Math.cos(base - A), y: s.y + a * Math.sin(base - A) };
    return e1.y > e2.y ? e1 : e2;
  }

  // ───────────────────────────── cloth
  private stepCloth(fx: number, fy: number, facing: number, tor: (x: number, y: number) => { x: number; y: number }, neck: { x: number; y: number }, headRot: number, dt: number) {
    const S = this.scale;
    const toWorld = (q: { x: number; y: number }) => ({ x: fx + q.x * facing * S, y: fy + q.y * S });
    const back = this.clothG, front = this.clothFront;
    back.clear();
    front.clear();
    const h = Math.min(1 / 30, Math.max(0, dt));
    for (const c of this.cloth) {
      const sp = c.spec;
      const local = sp.head
        ? { x: neck.x + sp.ax * Math.cos(headRot) - sp.ay * Math.sin(headRot), y: neck.y + sp.ax * Math.sin(headRot) + sp.ay * Math.cos(headRot) }
        : tor(sp.ax, sp.ay);
      const anchor = toWorld(local);
      if (c.pts.length === 0) {
        for (let i = 0; i < sp.n; i++) c.pts.push({ x: anchor.x - i * sp.seg * S, y: anchor.y, px: anchor.x - i * sp.seg * S, py: anchor.y });
      }
      // verlet: the cloth streams back from the boss as he moves (relative air), with gravity and flutter
      const time = performance.now() / 1000;
      const speed = Math.min(1.2, Math.abs(this.vx) / 300);
      const carry = this.vx * h;
      for (let i = 1; i < c.pts.length; i++) {
        const q = c.pts[i];
        const vx = (q.x - q.px - carry) * 0.95 + carry, vy = (q.y - q.py) * 0.95;
        q.px = q.x;
        q.py = q.y;
        const f = i / c.pts.length;
        const flutter = Math.sin(time * 12 + i * 0.85 + sp.ax) * 700 * f * (0.35 + speed);
        q.x += vx - facing * (900 + 900 * speed) * h * h * (0.4 + f);
        q.y += vy + (900 * (1 - sp.lift) + flutter) * h * h;
      }
      c.pts[0].x = anchor.x;
      c.pts[0].y = anchor.y;
      c.pts[0].px = anchor.x;
      c.pts[0].py = anchor.y;
      for (let it = 0; it < 6; it++) {
        for (let i = 1; i < c.pts.length; i++) {
          const a = c.pts[i - 1], q = c.pts[i];
          const dx = q.x - a.x, dy = q.y - a.y;
          const d = Math.hypot(dx, dy) || 0.001;
          const L = sp.seg * S;
          const k = (d - L) / d;
          if (i === 1) {
            q.x -= dx * k;
            q.y -= dy * k;
          } else {
            a.x += dx * k * 0.5;
            a.y += dy * k * 0.5;
            q.x -= dx * k * 0.5;
            q.y -= dy * k * 0.5;
          }
        }
      }
      // hard limit: no segment may ever stretch (fast dashes and teleports would otherwise pull the cloth into bars)
      for (let i = 1; i < c.pts.length; i++) {
        const a = c.pts[i - 1], q = c.pts[i];
        const dx = q.x - a.x, dy = q.y - a.y;
        const d = Math.hypot(dx, dy);
        const L = sp.seg * S;
        if (d > L) {
          q.x = a.x + (dx / d) * L;
          q.y = a.y + (dy / d) * L;
          q.px = q.x - (q.x - q.px) * 0.5;
          q.py = q.y - (q.y - q.py) * 0.5;
        }
      }
      // ribbon
      const left: { x: number; y: number }[] = [], right: { x: number; y: number }[] = [];
      for (let i = 0; i < c.pts.length; i++) {
        const a = c.pts[Math.max(0, i - 1)], q = c.pts[Math.min(c.pts.length - 1, i + 1)];
        const dx = q.x - a.x, dy = q.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const u = i / (c.pts.length - 1);
        const w = (lerp(sp.width[0], sp.width[1], u) * (1 + 0.18 * Math.sin(u * 9 + this.runPhase * 6.28)) * (u > 0.9 ? 0.55 : 1)) * S * 0.5;
        left.push({ x: c.pts[i].x - (dy / d) * w, y: c.pts[i].y + (dx / d) * w });
        right.push({ x: c.pts[i].x + (dy / d) * w, y: c.pts[i].y - (dx / d) * w });
      }
      const g = sp.head || sp.ax < 0 ? back : front;
      g.fillStyle(0x0a0508, 0.9);
      g.fillPoints([...left.map((q) => ({ x: q.x, y: q.y + 0.8 })), ...right.reverse().map((q) => ({ x: q.x, y: q.y + 0.8 }))], true);
      right.reverse();
      g.fillStyle(sp.color, 1);
      g.fillPoints([...left, ...[...right].reverse()], true);
      g.fillStyle(sp.dark, 1);
      const mid = left.map((q, i) => ({ x: (q.x + right[i].x) / 2, y: (q.y + right[i].y) / 2 }));
      g.fillPoints([...mid, ...[...right].reverse()], true);
      if (sp.hi) {
        g.lineStyle(0.7 * S, sp.hi, 0.6);
        for (let i = 1; i < left.length; i++) g.lineBetween(left[i - 1].x, left[i - 1].y, left[i].x, left[i].y);
      }
    }
  }
}

const RONIN_CLOTH: ClothSpec[] = [
  // white mane from beneath the helmet
  { ax: -6, ay: -12, head: true, n: 9, seg: 3.6, width: [6, 1.2], color: 0xe9e3d6, dark: 0xb8b0a2, hi: 0xffffff, lift: 0.35 },
  // a long tattered crimson scarf from the shoulders
  { ax: -5, ay: -RONIN.torso + 3, n: 11, seg: 4.6, width: [7, 3], color: 0xa8161f, dark: 0x6a0c14, hi: 0xff6a5a, lift: 0.55 },
];
const KUNOICHI_CLOTH: ClothSpec[] = [
  // high ponytail
  { ax: -3.5, ay: -18, head: true, n: 9, seg: 3.4, width: [3.4, 0.8], color: 0x16141c, dark: 0x0a0910, hi: 0x5a5a78, lift: 0.45 },
  // long violet scarf
  { ax: -2, ay: -KUNOICHI.torso + 2, n: 12, seg: 4.4, width: [5, 2.2], color: 0x7a2e8c, dark: 0x40164a, hi: 0xc070d8, lift: 0.6 },
];
