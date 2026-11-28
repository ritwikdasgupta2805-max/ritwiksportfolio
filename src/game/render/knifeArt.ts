/**
 * The knife thrower: the illustrated kunoichi in red (public/art/knifer-v1.webp, cut from the supplied sheet; every
 * cell anchored at her feet), facing left towards KAGE, and her thrown kunai (knifer-knife-v1.webp, 4 drawings of the
 * red tassel fluttering, anchored at the tip). Until the art has loaded the old drawn figure stands in.
 *
 * Sheet order (8 columns): idle 0-5, throw 6-13, hit 14-19, fall 20-25.
 */
import Phaser from "phaser";
import type { EnemyState } from "../sim/sim";
import { ENEMY } from "../sim/config";
import { FIG } from "./figScale";
import { SIL } from "./silTone";

export const KNIFER_ART = { key: "knifer", url: "art/knifer-v1.webp", frameW: 183, frameH: 161, footX: 86.9, footY: 148.8, height: 144.8, idle: 0, throw: 6, hit: 14, fall: 20 };
export const KUNAI_ART = { key: "knifer-knife", url: "art/knifer-knife-v1.webp", frameW: 150, frameH: 37, tipY: 18, len: 150 };
/** her height on screen (head to feet), world units: a little under the sword ninjas */
const WORLD_H = 74 * FIG;
/** the thrown kunai, tip to the end of its tassel (world units) */
const KUNAI_LEN = 62;

export function loadKniferArt(scene: Phaser.Scene) {
  let any = false;
  if (!scene.textures.exists(KNIFER_ART.key)) {
    scene.load.spritesheet(KNIFER_ART.key, KNIFER_ART.url, { frameWidth: KNIFER_ART.frameW, frameHeight: KNIFER_ART.frameH });
    any = true;
  }
  if (!scene.textures.exists(KUNAI_ART.key)) {
    scene.load.spritesheet(KUNAI_ART.key, KUNAI_ART.url, { frameWidth: KUNAI_ART.frameW, frameHeight: KUNAI_ART.frameH });
    any = true;
  }
  if (any) scene.load.start();
}

export class KniferSprite {
  readonly img: Phaser.GameObjects.Sprite;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const A = KNIFER_ART;
    this.img = scene.add.sprite(0, 0, A.key, 0).setOrigin(A.footX / A.frameW, A.footY / A.frameH);
    this.img.setScale(WORLD_H / A.height);
    layer.addAt(this.img, 0);
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(KNIFER_ART.key);
  }
  update(e: EnemyState, alpha: number, t: number, silhouette: boolean) {
    const A = KNIFER_ART;
    let f: number;
    if (e.phase === "dead") {
      // struck: the blow lands (the flash at her chest), she reels back, crumples and lies still
      const seq = [A.hit + 1, A.hit + 2, A.fall + 1, A.fall + 2, A.fall + 3, A.fall + 4, A.fall + 5];
      f = seq[Math.min(seq.length - 1, Math.floor(e.deadT * 11))];
    } else if (e.phase === "windup") {
      // the draw: knife hand back, ready (held on the last drawing until the throw)
      const k = Math.min(0.999, e.t / Math.max(0.05, ENEMY.knife.windup * e.aggression));
      f = A.throw + Math.min(2, Math.floor(k * 3));
    } else if (e.phase === "recover" && e.t < 0.5) {
      // the release, arm out, then the arm comes back in
      f = e.t < 0.07 ? A.throw + 3 : A.throw + 4 + Math.min(3, Math.floor(((e.t - 0.07) / 0.43) * 4));
    } else f = A.idle + (Math.floor(t * 8 + e.id * 1.7) % 6); // idle, the wind in her hair and sashes
    this.img.setFrame(f).setPosition(e.x, e.y).setAlpha(alpha);
    if (silhouette) this.img.setTintFill(SIL.c);
    else this.img.clearTint();
  }
  setVisible(v: boolean) {
    this.img.setVisible(v);
  }
  destroy() {
    this.img.destroy();
  }
}

/** her thrown kunai in flight (pooled by the scene: one per knife on screen) */
export class KunaiSprite {
  readonly img: Phaser.GameObjects.Sprite;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const K = KUNAI_ART;
    this.img = scene.add.sprite(0, 0, K.key, 0).setOrigin(0, K.tipY / K.frameH).setScale(KUNAI_LEN / K.len);
    layer.add(this.img);
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(KUNAI_ART.key);
  }
  /** x, y: the knife's centre in the sim (its tip leads, to the left) */
  update(x: number, y: number, t: number, id: number) {
    this.img.setFrame(Math.floor(t * 18 + id) % 4).setPosition(x - 19, y).setVisible(true);
  }
  destroy() {
    this.img.destroy();
  }
}
