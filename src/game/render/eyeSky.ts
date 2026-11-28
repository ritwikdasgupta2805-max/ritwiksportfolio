import Phaser from "phaser";
import type { PanoStrip } from "./panoStrip";

/**
 * The Thousand Eyes, alive (Level 9). Each eye painted in the sky gets a painted eye of its own laid over it
 * (public/art/sky-eyes-v1.webp: two eyes, a row each, 8 frames of 256 px: open, looking left, looking right,
 * alarmed, half shut, nearly shut, shut, shut and releasing its soul), sized and tilted to the one beneath.
 * They watch KAGE, blink, flare when the Gravekeeper swings, and close one by one as he is cut down; when he
 * dies the last of them close and the souls go up.
 */
const ART = { key: "sky-eyes", url: "art/sky-eyes-v1.webp", cell: 256, almond: 0.76 };
/** the painting's eyes, in its own pixels (2572 × 724): x, y, the almond's length, its tilt */
const EYES: [number, number, number, number][] = [[130, 120, 70, 10], [2442, 120, 70, -10], [350, 182, 190, 5], [2222, 182, 190, -5], [22, 218, 55, 0], [2550, 218, 55, 0], [148, 328, 95, 5], [2424, 328, 95, -5], [250, 415, 50, 0], [2322, 415, 50, 0], [480, 478, 210, -3], [2092, 478, 210, 3], [60, 500, 60, 0], [2512, 500, 60, 0], [262, 590, 60, 0], [2310, 590, 60, 0], [390, 628, 55, 0], [2182, 628, 55, 0], [437, 318, 60, 0], [2135, 318, 60, 0], [660, 253, 65, -5], [1912, 253, 65, 5], [790, 174, 55, -5], [1782, 174, 55, 5], [748, 322, 45, 0], [1824, 322, 45, 0], [695, 450, 50, 0], [1877, 450, 50, 0], [606, 595, 55, 0], [1966, 595, 55, 0], [975, 57, 80, -5], [1597, 57, 80, 5], [1145, 145, 45, 0], [1427, 145, 45, 0], [1040, 252, 170, -3], [1532, 252, 170, 3], [1205, 280, 55, 5], [1367, 280, 55, -5], [1160, 328, 40, 0], [1412, 328, 40, 0], [853, 383, 65, 0], [1719, 383, 65, 0], [940, 380, 55, 0], [1632, 380, 55, 0], [1120, 509, 85, 0], [1452, 509, 85, 0], [938, 604, 65, 0], [1634, 604, 65, 0]];
const PANO_W = 2572;

export function loadSkyEyes(scene: Phaser.Scene) {
  if (scene.textures.exists(ART.key)) return;
  scene.load.spritesheet(ART.key, ART.url, { frameWidth: ART.cell, frameHeight: ART.cell });
  scene.load.start();
}

interface Eye {
  img: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  w: number;
  a: number;
  row: number;
  /** next blink, and the blink under way (its start) */
  nextBlink: number;
  blinkAt: number;
  /** when it closed for good (-1: open) */
  shutAt: number;
  /** its place in the order they close */
  rank: number;
  look: number;
}

export interface SkyMood {
  /** KAGE on screen (x) */
  kx: number;
  /** the Gravekeeper is winding up or roaring: every eye flares */
  alarm: boolean;
  /** how much of the Gravekeeper is gone (0…1): that share of the eyes is shut */
  shut: number;
  /** KAGE has just cut him: some eyes flinch */
  flinch: boolean;
}

export class SkyEyes {
  private eyes: Eye[] = [];
  private t = 0;
  constructor(private scene: Phaser.Scene, pano: PanoStrip) {
    const order = EYES.map((_, i) => i).sort(() => Math.random() - 0.5);
    EYES.forEach(([x, y, w, a], i) => {
      const img = scene.add.sprite(0, 0, ART.key, 0).setDepth(pano.depth + 0.01).setVisible(false);
      pano.layer.add(img);
      this.eyes.push({ img, x, y, w, a, row: Math.random() < 0.5 ? 0 : 1, nextBlink: 1 + Math.random() * 8, blinkAt: -9, shutAt: -1, rank: order.indexOf(i), look: 0 });
    });
  }
  update(pano: PanoStrip, W: number, dt: number, mood: SkyMood) {
    this.t += dt;
    const t = this.t, v = pano.view, P = PANO_W * v.scale;
    const N = this.eyes.length;
    for (const e of this.eyes) {
      // where it sits now (the strip loops, so the nearest copy on screen)
      let sx = e.x * v.scale - v.offset;
      sx -= Math.floor((sx + P * 0.5) / P) * P;
      while (sx < -200) sx += P;
      const sy = v.top + e.y * v.scale;
      const size = (e.w / ART.almond) * v.scale;
      const on = sx > -size && sx < W + size;
      // closing for good, as he weakens (in their own order)
      if (e.shutAt < 0 && e.rank < Math.floor(mood.shut * N + 0.0001)) e.shutAt = t;
      let f: number;
      if (e.shutAt >= 0) {
        const s = t - e.shutAt;
        f = s < 0.12 ? 4 : s < 0.24 ? 5 : s < 0.4 ? 6 : s < 1.5 ? 7 : 6;
      } else {
        // a blink now and then (and a flinch when he is cut)
        if (mood.flinch && Math.random() < 0.35) e.nextBlink = t;
        if (t >= e.nextBlink) {
          e.blinkAt = t;
          e.nextBlink = t + 3 + Math.random() * 7;
        }
        const b = t - e.blinkAt;
        if (b < 0.32) f = b < 0.07 ? 4 : b < 0.14 ? 6 : b < 0.22 ? 5 : 4;
        else if (mood.alarm) f = 3;
        else {
          // watching him (with a lazy lag, so they do not all snap at once)
          const want = mood.kx < sx - 90 ? 1 : mood.kx > sx + 90 ? 2 : 0;
          if (want !== e.look && Math.random() < dt * 2.5) e.look = want;
          f = e.look;
        }
      }
      e.img.setVisible(on);
      if (!on) continue;
      e.img.setFrame(e.row * 8 + f).setPosition(sx, sy).setScale(size / ART.cell).setAngle(e.a);
    }
  }
  destroy() {
    for (const e of this.eyes) e.img.destroy();
    this.eyes = [];
  }
}
