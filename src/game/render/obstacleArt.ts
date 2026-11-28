/**
 * The obstacles on the road, painted (public/art/obstacles-v1.webp, cut from the supplied sheet): five barriers,
 * 7 cells each (idle 0-2, then the break 3-6). Every cell is 224 × 124, anchored on the ground at x 112, y 117.
 *
 * The sim's hitboxes are unchanged: each painting is centred on its hitbox and drawn a fifth taller than it (the
 * paintings run wider and a little taller than the hitboxes, which only ever makes them forgiving).
 */
import Phaser from "phaser";
import type { Obstacle } from "../sim/course";

export const OBSTACLE_ART = { key: "obstacles", url: "art/obstacles-v1.webp", frameW: 224, frameH: 124, footX: 112, footY: 117 };
type Art = "barricade" | "rockpile" | "cart" | "brazier" | "spikes";
const ROW: Record<Art, number> = { barricade: 0, rockpile: 1, cart: 2, brazier: 3, spikes: 4 };
/** where each painting's top is in its cell (its height is footY - top) */
const TOP: Record<Art, number> = { barricade: 4, rockpile: 38, cart: 15, brazier: 7, spikes: 48 };

/** a little taller than the hitbox: a brush over its very top is forgiven */
const LIFT = 1.2;

function artFor(o: Obstacle): Art {
  if (o.kind === "lantern") return "brazier";
  if (o.kind === "stump") return o.id % 2 ? "cart" : "barricade";
  return o.id % 2 ? "spikes" : "rockpile";
}

export function loadObstacleArt(scene: Phaser.Scene) {
  if (scene.textures.exists(OBSTACLE_ART.key)) return;
  scene.load.spritesheet(OBSTACLE_ART.key, OBSTACLE_ART.url, { frameWidth: OBSTACLE_ART.frameW, frameHeight: OBSTACLE_ART.frameH });
  scene.load.start();
}

export class ObstacleSprite {
  readonly img: Phaser.GameObjects.Sprite;
  private art: Art;
  /** when he ran into it (-1: standing) */
  private brokeAt = -1;
  constructor(scene: Phaser.Scene, readonly o: Obstacle) {
    const A = OBSTACLE_ART;
    this.art = artFor(o);
    this.img = scene.add.sprite(o.x, o.y + 1, A.key, ROW[this.art] * 7).setOrigin(A.footX / A.frameW, A.footY / A.frameH);
    this.img.setScale((o.h * LIFT) / (A.footY - TOP[this.art]));
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(OBSTACLE_ART.key);
  }
  /** he crashed into it: it comes apart */
  smash(t: number) {
    if (this.brokeAt < 0) this.brokeAt = t;
  }
  /** back on his feet: it stands again */
  mend() {
    this.brokeAt = -1;
  }
  update(t: number) {
    const base = ROW[this.art] * 7;
    let f: number;
    if (this.brokeAt >= 0) f = base + 4 + Math.min(2, Math.floor((t - this.brokeAt) * 9));
    // idle: the banner stirs, the fire flickers (a slow sway for the still ones)
    else f = base + (Math.floor(t * (this.art === "brazier" ? 9 : 4) + this.o.id * 1.3) % 3);
    this.img.setFrame(f);
  }
  destroy() {
    this.img.destroy();
  }
}
