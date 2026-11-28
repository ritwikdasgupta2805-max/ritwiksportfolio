import { FIG } from "./figScale";
import Phaser from "phaser";
import { ENEMY } from "../sim/config";
import type { EnemyState } from "../sim/sim";

/**
 * Watchtower archers (Level 5).
 *
 * ART: public/art/archer-v1.webp — 30 frames of 225×158 px in a 10×3 grid, transparent, the archer FACING
 * LEFT, feet on the ground line at y = 151.5, centred at x = 150 (his bow reaches out to the left):
 *   0–5 idle (breathing) · 6–7 nocking, bow low · 8–10 bow up, drawing · 11–13 full draw, the arrow lit
 *   14–18 holding the burning arrow (flickers) · 19–23 hit and staggering · 24–29 knocked down, lying
 * public/art/archer-arrow.webp — his flaming arrow, pointing left (tip at the left end).
 * Until the art loads, a placeholder figure is drawn in vector.
 */
export const ARCHER_ART = { key: "archer", url: "art/archer-v1.webp", frameW: 225, frameH: 158, footX: 150, footY: 151.5, height: 126 };
export const ARROW_ART = { key: "archer-arrow", url: "art/archer-arrow.webp", w: 143, len: 66 };
/** his on-screen height (head to feet), in world units: a touch taller than KAGE for the hat */
const WORLD_H = 80 * FIG;

/** the Old Village's archer: the same drawings in the colours of Level 2's ending page (grey armour, maroon cloth) */
export const ARCHER_GREY = { key: "archer-grey", url: "art/archer-grey-v1.webp" };
export function loadArcherArt(scene: Phaser.Scene, grey = false) {
  if (grey && !scene.textures.exists(ARCHER_GREY.key)) scene.load.spritesheet(ARCHER_GREY.key, ARCHER_GREY.url, { frameWidth: ARCHER_ART.frameW, frameHeight: ARCHER_ART.frameH });
  if (!scene.textures.exists(ARCHER_ART.key)) scene.load.spritesheet(ARCHER_ART.key, ARCHER_ART.url, { frameWidth: ARCHER_ART.frameW, frameHeight: ARCHER_ART.frameH });
  if (!scene.textures.exists(ARROW_ART.key)) scene.load.image(ARROW_ART.key, ARROW_ART.url);
  scene.load.start();
}

/** Does an optional art file exist yet? (asked once per file per session) */
const known = new Map<string, Promise<boolean>>();
export function optionalArt(url: string): Promise<boolean> {
  let p = known.get(url);
  if (!p) {
    p = fetch(url, { method: "HEAD", cache: "no-store" }).then((r) => r.ok && !(r.headers.get("content-type") ?? "").includes("text/html")).catch(() => false);
    known.set(url, p);
  }
  return p;
}

/** how far through his draw he is (0 … 1), and where his arrow will go */
export function archerDraw(e: EnemyState) {
  const A = ENEMY.archer;
  const dur = (A.draw[0] + (A.draw[1] - A.draw[0]) * ((e.id * 0.618) % 1)) * e.aggression * (e.thrown > 0 ? 0.5 : 1);
  return { k: e.phase === "windup" ? Math.min(1, e.t / dur) : 0, dur };
}

export class ArcherSprite {
  readonly img: Phaser.GameObjects.Sprite;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, grey = false) {
    this.img = scene.add.sprite(0, 0, grey && scene.textures.exists(ARCHER_GREY.key) ? ARCHER_GREY.key : ARCHER_ART.key, 0).setOrigin(ARCHER_ART.footX / ARCHER_ART.frameW, ARCHER_ART.footY / ARCHER_ART.frameH);
    this.img.setScale(WORLD_H / ARCHER_ART.height);
    layer.addAt(this.img, 0);
  }
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(ARCHER_ART.key);
  }
  update(e: EnemyState, alpha: number, t: number) {
    const { k } = archerDraw(e);
    let f: number;
    if (e.phase === "dead") {
      // struck: the flash, the stagger, down on a knee, then flat in the snow
      const seq = [20, 21, 22, 23, 27, 28, 29];
      f = seq[Math.min(seq.length - 1, Math.floor(e.deadT * 9))];
    } else if (e.phase === "windup") {
      // nock, raise, draw and light the arrow; then hold it at full draw, the flame flickering
      f = k < 0.85 ? 6 + Math.min(7, Math.floor((k / 0.85) * 8)) : 14 + (Math.floor(t * 12 + e.id) % 5);
    } else if (e.phase === "recover" && e.t < 0.3) f = 9; // the string just loosed, bow still up
    else f = Math.floor(t * 7 + e.id * 1.7) % 6; // idle, breathing
    this.img.setFrame(f).setPosition(e.x, e.y).setAlpha(alpha);
  }
  destroy() {
    this.img.destroy();
  }
}

type G = Phaser.GameObjects.Graphics;
const INK = 0x0c0f16;
const RIM = 0x9fd4ff;

/** The placeholder archer, facing left (towards KAGE), drawn into the actors layer. */
export function drawArcher(g: G, e: EnemyState, t: number, alpha: number) {
  const x = e.x, y = e.y;
  const dead = e.phase === "dead";
  const fall = dead ? Math.min(1, e.deadT / 0.5) : 0;
  const { k } = archerDraw(e);
  const release = e.phase === "recover" && e.t < 0.2 ? 1 - e.t / 0.2 : 0;
  // bow angle: lowered when idle, raised and aimed down at the path while drawing
  // the arrow flies along (-cos, -sin) of this angle: positive points it up-left, negative down-left
  let aim = 0.3;
  if (e.phase === "windup" && e.aim) aim = Math.atan2(-e.aim.vy, -e.aim.vx);
  const low = -1.0;
  const bowAng = e.phase === "idle" || e.phase === "done" ? low : e.phase === "windup" ? low + (aim - low) * Math.min(1, k * 2.2) : aim;
  const rot = -1.4 * fall * fall;
  const c = Math.cos(rot), s = Math.sin(rot);
  // points are written relative to his feet, facing left (negative x = towards KAGE)
  const P = (px: number, py: number) => ({ x: x + (px * c - py * s), y: y + (px * s + py * c) + 8 * fall });
  const breath = Math.sin(t * 2 + e.id) * 0.8;
  g.fillStyle(0x000000, 0.25 * alpha * (1 - fall)).fillEllipse(x, y + 1, 38, 6);

  const sil = (pts: { x: number; y: number }[]) => {
    g.fillStyle(INK, alpha).fillPoints(pts, true);
    g.lineStyle(1.6, RIM, 0.55 * alpha).strokePoints(pts, true);
  };
  // legs: a braced archer's stance
  sil([P(-14, 0), P(-9, 0), P(-2, -34), P(3, -34)]);
  sil([P(8, 0), P(14, 0), P(7, -34), P(1, -34)]);
  // quiver on his back, fletchings showing
  sil([P(10, -66), P(17, -63), P(13, -36), P(7, -38)]);
  g.lineStyle(2, 0xe8e2d4, alpha);
  for (let i = 0; i < 3; i++) {
    const a = P(12 + i * 2.2, -66), b = P(15 + i * 2.6, -74);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  // torso and cape
  sil([P(-9, -36 + breath * 0.3), P(9, -36), P(13, -64), P(-8, -66)]);
  sil([P(6, -64), P(16, -60), P(22, -26), P(10, -30)]);
  // head and the wide straw kasa hat (what tells him apart from the ninjas)
  g.fillStyle(INK, alpha).fillCircle(P(-1, -71).x, P(-1, -71).y, 6.5);
  sil([P(-20, -74), P(18, -74), P(9, -80), P(-1, -86), P(-11, -80)]);
  g.lineStyle(1.3, 0xd9c48a, 0.7 * alpha).lineBetween(P(-18, -75).x, P(-18, -75).y, P(16, -75).x, P(16, -75).y);
  // the bow: a tall asymmetric yumi held out in front, the grip below its centre
  const hand = P(-16, -54);
  const bc = Math.cos(bowAng + rot), bs = Math.sin(bowAng + rot);
  // along the bow (perpendicular to the aim): up and down limbs
  const ux = -bs, uy = -bc;
  const top = { x: hand.x + ux * 46 + bc * -8, y: hand.y + uy * 46 + bs * -8 };
  const bot = { x: hand.x - ux * 26 + bc * -6, y: hand.y - uy * 26 + bs * -6 };
  const mid = { x: hand.x + ux * 10 - bc * 10, y: hand.y + uy * 10 - bs * 10 };
  g.lineStyle(3.2, 0x3a2414, alpha);
  g.beginPath().moveTo(top.x, top.y);
  for (let i = 1; i <= 10; i++) {
    const u = i / 10;
    const qx = (1 - u) * (1 - u) * top.x + 2 * (1 - u) * u * mid.x + u * u * bot.x;
    const qy = (1 - u) * (1 - u) * top.y + 2 * (1 - u) * u * mid.y + u * u * bot.y;
    g.lineTo(qx, qy);
  }
  g.strokePath();
  g.lineStyle(1.2, RIM, 0.7 * alpha);
  g.lineBetween(top.x, top.y, mid.x, mid.y);
  // string: pulled back to his cheek while drawing, snapping forward on release
  const pull = e.phase === "windup" ? Math.min(1, k * 1.6) : 0;
  const nx = hand.x + bc * (6 + 30 * pull), ny = hand.y + bs * (6 + 30 * pull);
  g.lineStyle(1, 0xf2ece0, 0.9 * alpha);
  g.lineBetween(top.x, top.y, nx, ny);
  g.lineBetween(nx, ny, bot.x, bot.y);
  // his drawing arm to the string
  const sh = P(4, -60);
  g.lineStyle(4, INK, alpha).lineBetween(sh.x, sh.y, nx, ny);
  g.lineStyle(4, INK, alpha).lineBetween(P(-6, -60).x, P(-6, -60).y, hand.x, hand.y);
  // the nocked arrow
  if (e.phase === "windup") {
    const L = 52;
    const tipX = nx - bc * L, tipY = ny - bs * L;
    g.lineStyle(1.8, 0x6a4a2a, alpha).lineBetween(nx, ny, tipX, tipY);
    g.fillStyle(0xdfe6ef, alpha).fillTriangle(tipX - bc * 7, tipY - bs * 7, tipX + bs * 2.6, tipY - bc * 2.6, tipX - bs * 2.6, tipY + bc * 2.6);
    if (k > 0.85) {
      g.fillStyle(0xffffff, (0.5 + 0.5 * Math.sin(t * 40)) * alpha).fillCircle(tipX - bc * 4, tipY - bs * 4, 3.5);
    }
  }
  if (release > 0) {
    g.lineStyle(1.4, 0xffffff, release * alpha);
    g.lineBetween(hand.x - 10, hand.y - 12, hand.x - 26, hand.y - 18);
  }
}
