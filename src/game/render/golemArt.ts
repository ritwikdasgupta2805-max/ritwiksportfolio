import Phaser from "phaser";
import { ROCKS } from "../sim/config";
import type { EnemyState } from "../sim/sim";

/**
 * The stone colossus (Level 6): the moss-hung rock golem.
 *
 * ART: public/art/golem-v1.webp — 22 frames of 455×194 px in an 8-column grid, transparent, the golem FACING
 * LEFT, feet on the ground line at y = 190, his body centred at x = 209:
 *   0–1 standing, breathing · 2–6 the boulder: set, stoop, boulder at the hip, overhead, thrown
 *   7–10 the slam: braced, fists high, the ground breaking, the shock spreading
 *   11–14 the barrage: rocks rising round him, held, loosed, recovering
 *   15–16 struck · 17–21 cracking, slumping, sinking, a heap of rubble
 * Until the art loads, the vector colossus (rockArt.drawColossus) stands in.
 */
export const GOLEM_ART = { key: "golem", url: "art/golem-v1.webp", frameW: 455, frameH: 194, footX: 209, footY: 190, height: 173 };
/** his height in world units (the body the sim collides with is 170 tall) */
const WORLD_H = 176 * 1.2 * 1.15;

export function loadGolemArt(scene: Phaser.Scene) {
  if (scene.textures.exists(GOLEM_ART.key)) return;
  scene.load.spritesheet(GOLEM_ART.key, GOLEM_ART.url, { frameWidth: GOLEM_ART.frameW, frameHeight: GOLEM_ART.frameH });
  scene.load.start();
}

export class GolemSprite {
  readonly img: Phaser.GameObjects.Sprite;
  /** a giant colossus: its size */
  giant = 1;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.img = scene.add.sprite(0, 0, GOLEM_ART.key, 0).setOrigin(GOLEM_ART.footX / GOLEM_ART.frameW, GOLEM_ART.footY / GOLEM_ART.frameH);
    this.img.setScale(WORLD_H / GOLEM_ART.height);
    layer.addAt(this.img, 0);
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(GOLEM_ART.key);
  }
  update(e: EnemyState, t: number) {
    const C = ROCKS.colossus;
    let f: number;
    let a = 1, shake = 0;
    if (e.phase === "dead") {
      // struck down: cracks, slumps, sinks to a heap of rubble, which settles and fades
      const seq = [15, 17, 18, 19, 20, 21];
      f = seq[Math.min(seq.length - 1, Math.floor(e.deadT * 6))];
      a = Math.max(0, 1 - Math.max(0, e.deadT - 1.4) / 0.6);
    } else if ((e.stag ?? 0) > 0) {
      f = 15 + (Math.floor(t * 10) % 2);
      shake = Math.sin(t * 70) * 3 * ((e.stag ?? 0) / C.stagger);
    } else if (e.phase === "windup") {
      const wind = (e.atk === "throw" ? C.throw.windup : e.atk === "slam" ? C.slam.windup : C.barrage.windup) * e.aggression;
      const k = Math.min(1, e.t / wind);
      if (e.atk === "throw") f = k < 0.2 ? 2 : k < 0.45 ? 3 : k < 0.7 ? 4 : 5;
      else if (e.atk === "slam") f = k < 0.4 ? 7 : 8;
      else f = k < 0.5 ? 11 : 12;
    } else if (e.phase === "strike") f = 13; // the barrage, loosed rock by rock
    else if (e.phase === "recover" && e.last === "throw" && e.t < 0.35) f = 6;
    else if (e.phase === "recover" && e.last === "slam" && e.t < 0.45) f = e.t < 0.15 ? 9 : 10;
    else if (e.phase === "recover" && e.last === "barrage" && e.t < 0.35) f = 14;
    else f = Math.floor(t * 1.6 + e.id * 0.7) % 2; // standing, breathing
    this.img.setFrame(f).setPosition(e.x + shake, e.y).setAlpha(a);
  }
  destroy() {
    this.img.destroy();
  }
}
