/**
 * A boss on screen: the shared CharacterView driven by the duel state.
 * (Kept as its own class so the scene and the art gallery read naturally.)
 */
import type * as Phaser from "phaser";
import type { BossId } from "../sim/campaign";
import type { BossState } from "../sim/boss";
import { CharacterView } from "./character";
import { bossFrame } from "./charPoses";

export class BossView extends CharacterView {
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer | null, id: BossId, at = -1) {
    // (the Gravekeeper has no coded rig: the Ronin's runs hidden under his painted sprite)
    super(scene, layer, (id === "silent-kunoichi" ? id : "crimson-ronin") as "crimson-ronin" | "silent-kunoichi", at);
  }
  /** scale on top of the boss's own (close-ups) */
  set scale(v: number) {
    this.zoom = v;
  }
  private wasHidden = false;

  update2(b: BossState, fx: number, fy: number, t: number, dt: number, light: number, reel: number, groundAt?: (x: number) => number) {
    if (b.hidden !== this.wasHidden) {
      this.wasHidden = b.hidden;
      if (!b.hidden) this.teleport(fx);
    }
    const o = bossFrame(b, t);
    // airborne bosses (leaps) leave the ground: the pose takes the legs
    const grounded = b.air < 2;
    super.update({ x: fx, y: fy, facing: b.facing, pose: o.pose, legs: grounded ? o.legs : "pose", grounded, dt, t, light, flash: reel, rate: o.rate, ones: o.ones, groundAt, alpha: b.hidden ? 0 : o.pose.alpha });
  }
}
