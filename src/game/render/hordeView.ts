/**
 * Level 8, the Ghost Army, on screen: the supplied battlefield painting (full screen, behind everything), the
 * supplied ground laid over it with its top surface exactly on the line everyone stands on, and the five kinds of
 * ghost warrior drawn from their own sheets (public/art/ghost-*.webp, cut from the supplied sprite sheets, every
 * cell anchored at the figure's feet). They face left, towards him, as drawn: never mirrored.
 *
 * Sprites are pooled (one per ghost on the field, reused as they come and go), wisps are capped, and nothing is
 * created per frame.
 */
import Phaser from "phaser";
import type { Sim } from "../sim/sim";
import { GHOST, HORDE, type Ghost, type GhostType } from "../sim/horde";

/** frame ranges [first, count] in each ghost's sheet (8 columns of cw × ch cells), the strike frames, and the
 *  figure's running height in sheet pixels (what its drawn height is measured from) */
interface GhostArt { cw: number; ch: number; ax: number; gy: number; run: [number, number]; atk: [number, number]; leap: [number, number]; die: [number, number]; atkHit: number; leapHit: number; h: number }
export const GHOST_ART: Record<GhostType, GhostArt> = {
  agile: { cw: 218, ch: 126, ax: 109, gy: 118, run: [0, 10], atk: [10, 9], leap: [19, 9], die: [28, 10], atkHit: 4, leapHit: 5, h: 103 },
  brute: { cw: 270, ch: 161, ax: 141, gy: 126, run: [0, 9], atk: [9, 9], leap: [18, 9], die: [27, 9], atkHit: 3, leapHit: 6, h: 122 },
  heavy: { cw: 236, ch: 146, ax: 131, gy: 126, run: [0, 8], atk: [8, 8], leap: [16, 8], die: [24, 9], atkHit: 3, leapHit: 4, h: 117 },
  kasa: { cw: 242, ch: 121, ax: 134, gy: 98, run: [0, 9], atk: [9, 8], leap: [17, 8], die: [25, 9], atkHit: 3, leapHit: 3, h: 78 },
  ronin: { cw: 210, ch: 128, ax: 108, gy: 100, run: [0, 8], atk: [8, 8], leap: [16, 8], die: [24, 8], atkHit: 3, leapHit: 3, h: 86 },
};
const TYPES = Object.keys(GHOST_ART) as GhostType[];
const key = (t: GhostType) => `ghost-${t}`;
export const HORDE_BG = { key: "level8-bg", url: "art/level8-bg-v1.webp" };
/** the ground: 2172 × 724, transparent above its top surface, which runs at y ≈ 485 */
export const HORDE_GROUND = { key: "level8-ground", url: "art/level8-ground-v1.webp", w: 2172, h: 724, top: 485 };

interface Wisp { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; c: number }

export class HordeView {
  static load(scene: Phaser.Scene) {
    let any = false;
    for (const t of TYPES) {
      if (scene.textures.exists(key(t))) continue;
      const A = GHOST_ART[t];
      scene.load.spritesheet(key(t), `art/ghost-${t}.webp`, { frameWidth: A.cw, frameHeight: A.ch });
      any = true;
    }
    for (const im of [HORDE_BG, HORDE_GROUND]) {
      if (scene.textures.exists(im.key)) continue;
      scene.load.image(im.key, im.url);
      any = true;
    }
    if (any) scene.load.start();
  }
  static ready(scene: Phaser.Scene) {
    return TYPES.every((t) => scene.textures.exists(key(t))) && scene.textures.exists(HORDE_BG.key) && scene.textures.exists(HORDE_GROUND.key);
  }
  /** another level: the army's pictures are let go */
  static free(scene: Phaser.Scene) {
    for (const k of [...TYPES.map(key), HORDE_BG.key, HORDE_GROUND.key]) if (scene.textures.exists(k)) scene.textures.remove(k);
  }

  private pool: Phaser.GameObjects.Sprite[] = [];
  private used = new Map<number, Phaser.GameObjects.Sprite>();
  /** distance each ghost has run (drives its run cycle) and where it was last frame */
  private ran = new Map<number, { d: number; x: number; moving: number }>();
  private bg: Phaser.GameObjects.Image | null = null;
  private ground: Phaser.GameObjects.Image | null = null;
  private g: Phaser.GameObjects.Graphics;
  private wisps: Wisp[] = [];

  constructor(private scene: Phaser.Scene, private heroLayer: Phaser.GameObjects.Layer, private backLayer: Phaser.GameObjects.Layer, private worldLayer: Phaser.GameObjects.Layer) {
    // telegraphs at their feet and the spectral wisps: on the hero's plate, behind every figure
    this.g = scene.add.graphics().setDepth(-50);
    heroLayer.add(this.g);
  }

  /** the painting fills the screen; the ground's top surface sits exactly on the line they stand on */
  layout(o: { W: number; H: number; camX: number; camY: number; viewW: number; viewH: number; feetY: number }) {
    const sc = this.scene;
    if (!this.bg && sc.textures.exists(HORDE_BG.key)) {
      this.bg = sc.add.image(0, 0, HORDE_BG.key).setOrigin(0.5);
      this.backLayer.add(this.bg);
    }
    if (!this.ground && sc.textures.exists(HORDE_GROUND.key)) {
      this.ground = sc.add.image(0, 0, HORDE_GROUND.key).setOrigin(0.5, HORDE_GROUND.top / HORDE_GROUND.h).setDepth(-100);
      this.worldLayer.addAt(this.ground, 0);
    }
    if (this.bg) {
      // cover the screen, centred (in portrait: the singularity at the top, the fortress gate just above the ground)
      const s = Math.max(o.W / this.bg.width, o.H / this.bg.height);
      this.bg.setScale(s).setPosition(o.W / 2, o.H / 2);
    }
    if (this.ground) {
      // in world units: wide enough for the whole view, deep enough to reach the bottom of the screen
      const below = o.viewH * (1 - o.feetY / o.H) + 30;
      const s = Math.max((o.viewW * 1.2) / HORDE_GROUND.w, below / (HORDE_GROUND.h - HORDE_GROUND.top));
      this.ground.setScale(s).setPosition(o.camX, o.camY);
    }
  }

  private sprite(g: Ghost) {
    let s = this.used.get(g.id);
    if (s) return s;
    s = this.pool.pop() ?? this.scene.add.sprite(0, 0, key(g.type), 0);
    if (!s.scene) return s;
    if (!this.heroLayer.exists(s)) this.heroLayer.add(s);
    s.setTexture(key(g.type), 0).setVisible(true).setAlpha(1).setRotation(0).clearTint();
    this.used.set(g.id, s);
    return s;
  }

  update(sim: Sim, dt: number, t: number) {
    const h = sim.st.horde;
    const gfx = this.g;
    gfx.clear();
    if (!h) return;
    const px = sim.st.player.x, gy = sim.st.player.y;
    const seen = new Set<number>();
    for (const g of h.ghosts) {
      seen.add(g.id);
      const A = GHOST_ART[g.type], S = GHOST[g.type];
      const s = this.sprite(g);
      if (s.texture.key !== key(g.type)) s.setTexture(key(g.type), 0);
      // the run cycle follows the ground covered; held still, it stands ready
      let r = this.ran.get(g.id);
      if (!r) this.ran.set(g.id, (r = { d: 0, x: g.x, moving: 0 }));
      const dx = Math.abs(g.x - r.x);
      r.x = g.x;
      if (dx < 60) r.d += dx;
      r.moving = dx > 0.2 ? 0.12 : Math.max(0, r.moving - dt);
      const seq = ([a, n]: [number, number], k: number) => a + Math.min(n - 1, Math.max(0, Math.floor(k * n)));
      const stance = A.atk[0];
      let frame = stance, rot = 0, alpha = 1, tint = -1;
      switch (g.st) {
        case "run":
        case "wait":
          frame = r.moving > 0 && g.st === "run" ? A.run[0] + (Math.floor(r.d / ((S.height * 1.5) / A.run[1])) % A.run[1]) : stance;
          break;
        case "windup": {
          const k = Math.min(0.999, g.t / Math.max(0.01, g.dur));
          const [a, , hit] = g.leap ? [A.leap[0], A.leap[1], A.leapHit] : [A.atk[0], A.atk[1], A.atkHit];
          frame = a + Math.min(hit - 1, Math.floor(k * hit));
          // the telegraph: it reddens as the blow comes
          if (k > 0.45) tint = lerpTint(0xffffff, 0xff7a7a, (k - 0.45) / 0.55);
          break;
        }
        case "strike":
          frame = g.leap ? A.leap[0] + A.leapHit : A.atk[0] + A.atkHit;
          break;
        case "recover": {
          // the follow-through, then back to its guard
          const [a, n, hit] = g.leap ? [A.leap[0], A.leap[1], A.leapHit] : [A.atk[0], A.atk[1], A.atkHit];
          const left = n - hit - 1;
          const k = g.t / Math.min(g.dur, 0.36);
          frame = k < 1 && left > 0 ? a + hit + 1 + Math.min(left - 1, Math.floor(k * left)) : stance;
          break;
        }
        case "hit":
          frame = stance;
          rot = -0.1 * Math.sin(Math.min(1, g.t / g.dur) * Math.PI);
          break;
        case "die": {
          const k = Math.min(0.999, g.t / g.dur);
          frame = seq(A.die, k);
          alpha = k < 0.25 ? 1 : Math.max(0, 1 - (k - 0.25) / 0.75) * 0.9;
          break;
        }
      }
      s.setFrame(frame);
      s.setOrigin(A.ax / A.cw, A.gy / A.ch);
      // (+20%, as every figure in the game)
      s.setScale((S.height * 1.2 * 1.15) / A.h);
      s.setPosition(g.x, gy);
      s.setRotation(rot);
      s.setAlpha(alpha);
      // nearer ghosts in front of those behind them; all of them behind him (depth 0)
      s.setDepth(-1 - (g.x - px) * 0.001);
      if (g.flash > 0) s.setTintFill(0xffffff);
      else if (tint >= 0) s.setTint(tint);
      else s.clearTint();
      // the telegraph on the ground: a crimson glow under it, swelling to the blow
      if (g.st === "windup") {
        const k = Math.min(1, g.t / Math.max(0.01, g.dur));
        const w = S.half * 2.4 + S.range * 0.5 * k;
        gfx.fillStyle(0xff1e3c, 0.16 + 0.34 * k * k).fillEllipse(g.x - S.range * 0.25 * k, gy + 2, w, 9 + 6 * k);
      } else if (g.st !== "die") {
        gfx.fillStyle(0x050208, 0.35).fillEllipse(g.x, gy + 2, S.half * 2.6, 8);
      }
    }
    for (const [id, s] of this.used) {
      if (seen.has(id)) continue;
      s.setVisible(false);
      this.used.delete(id);
      this.ran.delete(id);
      this.pool.push(s);
    }
    // wisps rising off the dissolving dead
    for (const w of this.wisps) {
      w.life -= dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      w.vx *= 0.97;
    }
    this.wisps = this.wisps.filter((w) => w.life > 0);
    for (const w of this.wisps) {
      const k = w.life / w.max;
      gfx.fillStyle(w.c, 0.5 * k).fillCircle(w.x, w.y, w.r * (1.4 - 0.4 * k));
    }
    void t;
  }

  /** a ghost cut down: spectral wisps rise off it (capped) */
  dissipate(x: number, y: number, type: GhostType) {
    const S = GHOST[type];
    const n = Math.min(7, 60 - this.wisps.length);
    for (let i = 0; i < n; i++) {
      this.wisps.push({
        x: x + (Math.random() - 0.5) * S.half * 2, y: y - Math.random() * S.height * 0.8,
        vx: 20 + Math.random() * 50, vy: -(30 + Math.random() * 60), life: 0.6 + Math.random() * 0.5, max: 1.1,
        r: 3 + Math.random() * 5, c: Math.random() < 0.7 ? 0xbfefff : 0xff6a7a,
      });
    }
  }

  destroy() {
    for (const s of [...this.pool, ...this.used.values()]) s.destroy();
    this.pool = [];
    this.used.clear();
    this.ran.clear();
    this.bg?.destroy();
    this.ground?.destroy();
    this.g.destroy();
    this.wisps = [];
  }
}

function lerpTint(a: number, b: number, k: number) {
  const ch = (c: number, s: number) => (c >> s) & 255;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * Math.max(0, Math.min(1, k)));
  return (m(16) << 16) | (m(8) << 8) | m(0);
}
void HORDE;
