import Phaser from "phaser";
import type { EnemyState } from "../sim/sim";
import { FIG } from "./figScale";
import { FH, FW, FX, FY, KUNOICHI_FIGHT, RONIN_FIGHT } from "./bossFightArt";
import { SIL } from "./silTone";

/**
 * The Nightmare's giants among the foot soldiers: the Crimson Ronin, the Silent Kunoichi and the Oni-possessed
 * sensei, drawn huge from their own sheets, but each just an ordinary swordsman underneath (he walks up, winds up,
 * cuts; one blow fells him). Only the drawing differs.
 */
export type GiantLook = "ronin" | "kunoichi" | "oni";

interface Look {
  key: string;
  url: string;
  w: number;
  h: number;
  /** feet in the cell */
  ax: number;
  ay: number;
  /** standing height in the cell (px) */
  tall: number;
  idle: number[];
  walk: number[];
  windup: number[];
  strike: number[];
  dead: number[];
}
const LOOKS: Record<GiantLook, Look> = {
  ronin: {
    key: RONIN_FIGHT.key, url: RONIN_FIGHT.url, w: FW, h: FH, ax: FX, ay: FY, tall: RONIN_FIGHT.height,
    idle: RONIN_FIGHT.idle, walk: RONIN_FIGHT.walk, windup: RONIN_FIGHT.moves.rover!.su, strike: [...RONIN_FIGHT.moves.rover!.ac, ...RONIN_FIGHT.moves.rover!.rc], dead: RONIN_FIGHT.dead,
  },
  kunoichi: {
    key: KUNOICHI_FIGHT.key, url: KUNOICHI_FIGHT.url, w: FW, h: FH, ax: FX, ay: FY, tall: KUNOICHI_FIGHT.height,
    idle: KUNOICHI_FIGHT.idle, walk: KUNOICHI_FIGHT.walk, windup: KUNOICHI_FIGHT.moves.n3!.su, strike: [...KUNOICHI_FIGHT.moves.n3!.ac, ...KUNOICHI_FIGHT.moves.n3!.rc], dead: KUNOICHI_FIGHT.dead,
  },
  // the sensei with the Oni through him (Level 10's hybrid sheet: 8 columns of 157 × 120)
  oni: {
    key: "l10-hybrid-transform-moves", url: "art/l10-hybrid-transform-moves-v1.webp", w: 157, h: 120, ax: 85, ay: 115, tall: 96,
    idle: [16, 17, 18, 19, 20, 21, 22, 23], walk: [24, 25, 26, 27, 28, 29, 30, 31], windup: [48, 49], strike: [50, 51], dead: [56, 57],
  },
};
/** how tall they stand on screen (Kage is 76) */
const WORLD_H: Record<GiantLook, number> = { ronin: 76 * 2.3, kunoichi: 76 * 2.1, oni: 76 * 2.7 };
export const GIANT_LOOKS: GiantLook[] = ["ronin", "kunoichi", "oni"];

export function loadGiantFoes(scene: Phaser.Scene) {
  let q = false;
  for (const L of Object.values(LOOKS)) {
    if (scene.textures.exists(L.key)) continue;
    scene.load.spritesheet(L.key, L.url, { frameWidth: L.w, frameHeight: L.h });
    q = true;
  }
  if (q) scene.load.start();
}

export class GiantFoeSprite {
  readonly img: Phaser.GameObjects.Sprite;
  private walked = 0;
  private lastX = 0;
  static ready(scene: Phaser.Scene, look: GiantLook) {
    return scene.textures.exists(LOOKS[look].key);
  }
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, readonly look: GiantLook) {
    const L = LOOKS[look];
    this.img = scene.add.sprite(0, 0, L.key, L.idle[0]).setOrigin(L.ax / L.w, L.ay / L.h);
    layer.addAt(this.img, 0);
  }

  /** where the blade is (for the wind-up's glint) */
  tip() {
    const s = this.img.scaleY;
    const L = LOOKS[this.look];
    return { x: this.img.x - L.tall * s * 0.25, y: this.img.y - L.tall * s * 0.85 };
  }

  update(e: EnemyState, alpha: number, t: number, silhouette: boolean) {
    const L = LOOKS[this.look], img = this.img;
    const pick = (fs: number[], k: number) => fs[Math.max(0, Math.min(fs.length - 1, Math.floor(k * fs.length)))];
    let fr: number;
    let a = alpha, flash = false;
    if (e.phase === "dead") {
      flash = e.deadT < 0.07;
      fr = pick(L.dead, Math.min(0.999, e.deadT / 0.7));
      a *= Math.max(0, 1 - Math.max(0, e.deadT - 0.6) / 0.5);
    } else if (e.phase === "advance") {
      this.walked += Math.abs(e.x - this.lastX);
      fr = L.walk[Math.floor(this.walked / 26) % L.walk.length];
    } else if (e.phase === "windup") fr = pick(L.windup, Math.min(0.999, e.t / 0.3));
    else if (e.phase === "strike") fr = pick(L.strike, Math.min(0.999, e.t / 0.35));
    else fr = L.idle[Math.floor((t + e.id * 0.37) * 6) % L.idle.length];
    this.lastX = e.x;
    img.setFrame(fr);
    img.setScale((WORLD_H[this.look] * FIG) / L.tall);
    img.setPosition(e.x, e.y).setFlipX(false).setAlpha(a).setVisible(a > 0.01);
    if (flash) img.setTintFill(0xffffff);
    else if (silhouette) img.setTintFill(SIL.c);
    else img.clearTint();
  }

  destroy() {
    this.img.destroy();
  }
}
