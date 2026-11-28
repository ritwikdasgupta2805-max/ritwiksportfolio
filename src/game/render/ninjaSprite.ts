import { FIG } from "./figScale";
import Phaser from "phaser";
import type { EnemyState } from "../sim/sim";
import { SIL } from "./silTone";

/**
 * The sword ninja as illustrated artwork: a 10-frame running cycle cut from the reference sheet
 * (public/art/ninja-run.webp, a 5×2 grid of 440×390 frames, transparent background). The artwork
 * faces LEFT, towards KAGE, exactly as drawn; it is never flipped while he approaches from the right.
 *
 * Frames were aligned when the sheet was built: ground at y = 384, hips at x ≈ 178, hood front at
 * x = 46. The katana is in his hand in every frame; BLADE_TIPS gives its tip per frame (for the
 * wind-up glint). Only the drawing changes: AI, spawning, timing, reach and damage are untouched,
 * and the old rig still runs invisibly underneath.
 */
/** run sheets are stored at 70% (drawn far smaller than that); sizes below are in full-size pixels */
const RES = 0.7;
export const NINJA_RUN = {
  key: "ninja-run",
  url: "art/ninja-run.webp",
  frameW: 440,
  frameH: 390,
  cols: 5,
  frames: 10,
  hipX: 178,
  ground: 384,
  /** hood top to the ground, in sheet pixels */
  height: 318,
};
const BLADE_TIPS: [number, number][] = [[338, 223], [341, 227], [340, 241], [359, 244], [345, 249], [362, 238], [343, 227], [308, 248], [331, 216], [322, 212]];

/**
 * His other moves (public/art/ninja-moves.webp, 6 columns of 360×225 cells, packed at half the run
 * sheet's scale): idle 0-3, wind-up 4-7 (grips the hilt, raises the katana overhead), strike 8-10
 * (the downward cut to a low finish), down 11-14 (sinks to a crouch). Ground y = 221, hips x = 215.
 */
export const NINJA_MOVES = { key: "ninja-moves", url: "art/ninja-moves.webp", frameW: 360, frameH: 225, hipX: 215, ground: 221, idle: 0, windup: 4, strike: 8, down: 11 };
/** katana tip per moves frame (cell pixels), for the wind-up glint */
const MOVE_TIPS: Record<number, [number, number]> = { 4: [126, 196], 5: [128, 194], 6: [265, 47], 7: [250, 56], 8: [82, 213], 9: [90, 212], 10: [83, 216] };

/** the old drawn swordsman, feet to the top of the head, in world units */
const WORLD_HEIGHT = 78 * FIG;
/** drawings per second of the run cycle while he closes in */
const RUN_FPS = 14;
const READY = 2; // a planted, ready stance
const COIL = 7; // blade level, body gathered: the wind-up
const LUNGE = 0; // fully extended forward: the cut

export function loadNinjaArt(scene: Phaser.Scene, done?: () => void) {
  if (!scene.textures.exists(NINJA_MOVES.key)) {
    scene.load.spritesheet(NINJA_MOVES.key, NINJA_MOVES.url, { frameWidth: NINJA_MOVES.frameW, frameHeight: NINJA_MOVES.frameH });
    if (scene.textures.exists(NINJA_RUN.key)) scene.load.start();
  }
  if (scene.textures.exists(NINJA_RUN.key)) return void done?.();
  scene.load.spritesheet(NINJA_RUN.key, NINJA_RUN.url, { frameWidth: Math.round(NINJA_RUN.frameW * RES), frameHeight: Math.round(NINJA_RUN.frameH * RES) });
  if (done) scene.load.once(`filecomplete-spritesheet-${NINJA_RUN.key}`, done);
  scene.load.start();
}

export class NinjaSprite {
  readonly img: Phaser.GameObjects.Sprite;
  private runT = Math.random() * 2;
  private s = WORLD_HEIGHT / NINJA_RUN.height;
  private frame = READY;
  private onMoves = false;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.img = scene.add.sprite(0, 0, NINJA_RUN.key, READY).setOrigin(NINJA_RUN.hipX / NINJA_RUN.frameW, NINJA_RUN.ground / NINJA_RUN.frameH).setScale(this.s / RES);
    // behind KAGE on the shared character layer
    layer.addAt(this.img, 0);
  }

  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(NINJA_RUN.key);
  }

  /** where the katana's tip is right now, in world units */
  bladeTip() {
    const img = this.img;
    const M = this.onMoves;
    const [tx, ty] = M ? MOVE_TIPS[this.frame] ?? [NINJA_MOVES.hipX - 40, 40] : BLADE_TIPS[this.frame];
    const S = M ? NINJA_MOVES : NINJA_RUN, k = M ? this.s * 2 : this.s;
    const dx = (tx - S.hipX) * k * (img.flipX ? -1 : 1), dy = (ty - S.ground) * k;
    const c = Math.cos(img.rotation), sn = Math.sin(img.rotation);
    return { x: img.x + dx * c - dy * sn, y: img.y + dx * sn + dy * c };
  }

  update(e: EnemyState, o: { dt: number; alpha: number; silhouette: boolean; facing: 1 | -1 }) {
    const img = this.img;
    let frame = READY, rot = 0, ox = 0, oy = 0;
    let flash = false;
    const moves = img.scene.textures.exists(NINJA_MOVES.key);
    let M = false;
    if (moves && e.phase !== "advance") {
      M = true;
      if (e.phase === "dead") {
        // struck: a white flash, then he sinks down
        flash = e.deadT < 0.07;
        frame = NINJA_MOVES.down + Math.min(3, Math.floor(e.deadT * 10));
      } else if (e.phase === "windup") {
        // grips the hilt, then raises the katana overhead and holds it there
        frame = NINJA_MOVES.windup + (e.t < 0.04 ? 0 : e.t < 0.09 ? 1 : e.t < 0.15 ? 2 : 3);
      } else if (e.phase === "strike") {
        frame = NINJA_MOVES.strike + Math.min(2, Math.floor(e.t * 14));
      } else {
        frame = NINJA_MOVES.idle + (Math.floor((e.t + e.id * 0.37) * 4) % 4);
      }
    } else if (e.phase === "dead") {
      // struck: a white flash, then he tips back and goes down
      flash = e.deadT < 0.07;
      const k = Math.min(1, e.deadT / 0.5);
      frame = LUNGE;
      rot = 1.25 * k * k;
      oy = 4 * k;
      ox = 10 * k;
    } else if (e.phase === "advance") {
      this.runT += o.dt;
      frame = Math.floor(this.runT * RUN_FPS) % NINJA_RUN.frames;
    } else if (e.phase === "windup") {
      // gathers: rocks back onto his heels, blade drawn level
      frame = COIL;
      const k = Math.min(1, e.t / 0.16);
      rot = 0.13 * k;
      ox = 4 * k;
    } else if (e.phase === "strike") {
      // the cut: drives forward through it
      frame = LUNGE;
      const k = Math.min(1, e.t / 0.08);
      rot = -0.12 * k;
      ox = -10 * k;
    } else {
      // idle, recovering, or stood down: ready, breathing
      frame = READY;
      oy = Math.sin(e.t * 2.2 + e.id) * 0.6;
    }
    this.frame = frame;
    this.onMoves = M;
    const S = M ? NINJA_MOVES : NINJA_RUN;
    if (img.texture.key !== S.key) img.setTexture(S.key, frame);
    else img.setFrame(frame);
    img.setScale(M ? this.s * 2 : this.s / RES);
    // the art faces left; flip only if he ever had to face right
    const right = o.facing > 0;
    img.setFlipX(right);
    img.setOrigin(right ? 1 - S.hipX / S.frameW : S.hipX / S.frameW, S.ground / S.frameH);
    // offsets are written for a left-facing ninja (negative x = towards KAGE)
    img.setPosition(e.x + (right ? -ox : ox), e.y + oy);
    img.setRotation(right ? -rot : rot);
    img.setAlpha(o.alpha);
    if (flash) img.setTintFill(0xffffff);
    else if (o.silhouette) img.setTintFill(SIL.c);
    else img.clearTint();
  }

  setVisible(v: boolean) {
    this.img.setVisible(v);
  }

  destroy() {
    this.img.destroy();
  }
}
