/**
 * The burning village's own opponents, drawn from the supplied sheets (every cell 240 × 190, anchored at the feet:
 * x 120, y 178; facing LEFT towards KAGE):
 *  - the torch-bearer (public/art/torch-bearer-v1.webp, 8 columns): idle 0-5, walk 8-15, run 16-23, attack 24-31,
 *    hit 32-35, death 40-46. He is the burning village's swordsman: same reach, timing and damage, a mashaal for a blade.
 *  - the fire-thrower (public/art/fire-thrower-v1.webp, 10 columns): idle 0-5, walk 10-17, run 20-27, throw 30-39,
 *    hit 40-43, death 50-55. He is the knife-thrower's part here; his fire ball (fireball-v1.webp) is her kunai.
 */
import Phaser from "phaser";
import type { EnemyState } from "../sim/sim";
import { ENEMY } from "../sim/config";
import { FIG } from "./figScale";
import { SIL } from "./silTone";

const CELL = { frameW: 240, frameH: 190, footX: 120, footY: 178 };
export const TORCH_ART = { key: "torch-bearer", url: "art/torch-bearer-v1.webp", cols: 8, height: 145 };
export const THROWER_ART = { key: "fire-thrower", url: "art/fire-thrower-v1.webp", cols: 10, height: 160 };
export const FIREBALL_ART = { key: "fireball", url: "art/fireball-v1.webp", w: 80, h: 68, cx: 27, cy: 32 };

const asked = new WeakSet<Phaser.Scene>();
export function loadFireArt(scene: Phaser.Scene) {
  if (asked.has(scene)) return;
  asked.add(scene);
  let any = false;
  for (const A of [TORCH_ART, THROWER_ART]) if (!scene.textures.exists(A.key)) {
    scene.load.spritesheet(A.key, A.url, { frameWidth: CELL.frameW, frameHeight: CELL.frameH });
    any = true;
  }
  if (!scene.textures.exists(FIREBALL_ART.key)) {
    scene.load.image(FIREBALL_ART.key, FIREBALL_ART.url);
    any = true;
  }
  if (any) scene.load.start();
}

class FireFigure {
  readonly img: Phaser.GameObjects.Sprite;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, protected A: { key: string; cols: number; height: number }, worldH: number) {
    this.img = scene.add.sprite(0, 0, A.key, 0).setOrigin(CELL.footX / CELL.frameW, CELL.footY / CELL.frameH);
    this.img.setScale(worldH / A.height);
    layer.addAt(this.img, 0);
  }
  protected f(row: number, col: number) {
    return row * this.A.cols + col;
  }
  protected show(f: number, e: EnemyState, alpha: number, silhouette: boolean, flash: boolean) {
    this.img.setFrame(f).setPosition(e.x, e.y).setAlpha(alpha).setVisible(true);
    if (flash) this.img.setTintFill(0xffffff);
    else if (silhouette) this.img.setTintFill(SIL.c);
    else this.img.clearTint();
  }
  /** struck: the blow (a white flash), he reels, then goes down and lies there */
  protected fall(e: EnemyState, hitRow: number, deathRow: number, deathN: number) {
    const seq = [this.f(hitRow, 1), this.f(hitRow, 3), ...Array.from({ length: deathN - 2 }, (_, i) => this.f(deathRow, i + 2))];
    return seq[Math.min(seq.length - 1, Math.floor(e.deadT * 11))];
  }
  destroy() {
    this.img.destroy();
  }
}

/** the torch-bearer: runs in, raises the mashaal, swings it down through the air */
export class TorchSprite extends FireFigure {
  private runT = Math.random() * 2;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    super(scene, layer, TORCH_ART, 80 * FIG);
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(TORCH_ART.key);
  }
  /** where the flame is (for the wind-up glint), world units */
  flameTip() {
    const s = this.img.scaleX;
    return { x: this.img.x - 70 * s, y: this.img.y - 150 * s };
  }
  update(e: EnemyState, o: { dt: number; alpha: number; silhouette: boolean }) {
    let f: number;
    if (e.phase === "dead") f = this.fall(e, 4, 5, 7);
    else if (e.phase === "advance") {
      this.runT += o.dt;
      f = this.f(2, Math.floor(this.runT * 14) % 8);
    } else if (e.phase === "windup") f = this.f(3, e.t < 0.08 ? 1 : e.t < 0.18 ? 2 : 3); // the torch drawn up and back
    else if (e.phase === "strike") f = this.f(3, Math.min(6, 4 + Math.floor(e.t * 18))); // swung down, the flame trailing
    else if (e.phase === "recover" && e.t < 0.25) f = this.f(3, 7);
    else f = this.f(0, Math.floor(e.t * 7 + e.id * 1.3) % 6); // ready, the torch flickering
    this.show(f, e, o.alpha, o.silhouette, e.phase === "dead" && e.deadT < 0.07);
  }
}

/** the fire-thrower: a flame in his palm; he gathers it over his shoulder and hurls it */
export class ThrowerSprite extends FireFigure {
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    super(scene, layer, THROWER_ART, 78 * FIG);
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(THROWER_ART.key);
  }
  update(e: EnemyState, alpha: number, t: number, silhouette: boolean) {
    let f: number;
    if (e.phase === "dead") f = this.fall(e, 4, 5, 6);
    else if (e.phase === "windup") {
      // the fire drawn up over his shoulder (held on the last drawing until the throw)
      const k = Math.min(0.999, e.t / Math.max(0.05, ENEMY.knife.windup * e.aggression));
      f = this.f(3, Math.min(3, Math.floor(k * 4)));
    } else if (e.phase === "recover" && e.t < 0.6) {
      // the release, arm out after it, then a new flame kindles in his palm
      f = e.t < 0.08 ? this.f(3, 4) : this.f(3, 5 + Math.min(4, Math.floor(((e.t - 0.08) / 0.52) * 5)));
    } else f = this.f(0, Math.floor(t * 7 + e.id * 1.7) % 6);
    this.show(f, e, alpha, silhouette, e.phase === "dead" && e.deadT < 0.07);
  }
}

/** his fire ball in flight (pooled by the scene), its head leading to the left, a flicker and a glow */
export class FireballSprite {
  readonly img: Phaser.GameObjects.Image;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const F = FIREBALL_ART;
    this.img = scene.add.image(0, 0, F.key).setOrigin(F.cx / F.w, F.cy / F.h).setScale(0.7);
    layer.add(this.img);
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(FIREBALL_ART.key);
  }
  update(x: number, y: number, t: number, id: number) {
    const k = 0.7 * (1 + 0.06 * Math.sin(t * 40 + id * 2));
    this.img.setPosition(x - 8, y).setScale(k, k * (1 + 0.05 * Math.sin(t * 33 + id))).setVisible(true);
  }
  destroy() {
    this.img.destroy();
  }
}
