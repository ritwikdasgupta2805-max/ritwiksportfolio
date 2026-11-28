import { FIG } from "./figScale";
import Phaser from "phaser";
import { FIGHT } from "../sim/fight";
import { SIL } from "./silTone";

/**
 * KAGE as illustrated artwork: an 8-frame running cycle cut from the reference sheet
 * (public/art/kage-run.webp, a 4×2 grid of 560×430 frames, transparent background).
 *
 * The frames were aligned when the sheet was built: in every frame the ground line sits at y = 424
 * and his hips (the sash) at x ≈ 219, so the sprite is anchored there and placed exactly where the
 * old drawn character stood. Frame order is the sheet's own: knee drive → airborne split → landing →
 * passing, then the same on the other leg.
 *
 * Only the drawing changes. The old rig still runs underneath (invisible) so everything that reads
 * hand, blade or body positions from it keeps working, and it is shown instead until the image loads.
 */
/** run sheets are stored at 70% (drawn far smaller than that); sizes below are in full-size pixels */
const RES = 0.7;
export const KAGE_RUN = {
  key: "kage-run",
  url: "art/kage-run.webp",
  frameW: 560,
  frameH: 430,
  frames: 8,
  hipX: 219,
  ground: 424,
  /** top of the hair to the ground, in sheet pixels (scaled to the old character's height) */
  height: 395,
};

/**
 * His other moves (public/art/kage-moves.webp, 7 columns of 320×215 cells, packed at half the run
 * sheet's scale since the source art is smaller): walk 0-5, idle 6-9, slash 10-17, hurt and fall 18-27.
 * Ground at y = 212, hips at x = 120.
 */
export const KAGE_MOVES = { key: "kage-moves", url: "art/kage-moves-m.webp" /* colour-matched to the run sheet (the original: kage-moves.webp) */, frameW: 320, frameH: 215, hipX: 120, ground: 212, walk: 0, idle: 6, slash: 10, fall: 18 };
/**
 * His somersault over the opponent (public/art/kage-flip-v1.webp, 6 × 3 cells of 160 × 160, each drawing centred
 * in its cell): crouch 0-1, take-off and the arc over 2-14 (upside down at 9-10), landing 15-17. `bot`: the
 * bottom of each drawing below its cell's centre. The standing drawing (17) is 120 px tall.
 */
export const KAGE_FLIP = {
  key: "kage-flip", url: "art/kage-flip-v1.webp", cell: 160, stand: 120,
  bot: [46, 49, 67, 65, 67, 65, 57, 43, 54, 62, 61, 49, 67, 69, 69, 52, 41, 57],
};
/**
 * His secondary weapons (public/art/kage-arms-v1.webp, 8 columns × 7 rows of 220 × 172 cells, feet at (110, 162)):
 * a row per weapon, each its wind-up, release and follow-through. `seq`: the drawings played for one use and how
 * long it takes (the throws are already in the air when the button is pressed, so they start at the cocked arm).
 * A running drawing is 136 px from hair to ground.
 */
export const KAGE_ARMS = {
  key: "kage-arms", url: "art/kage-arms-v1.webp", w: 220, h: 172, ax: 110, ay: 162, cols: 8, height: 136, match: 1.14,
  seq: {
    knives: { row: 0, f: [2, 3, 4, 4, 5, 6], dur: 0.42 },
    shuriken: { row: 1, f: [2, 3, 4, 4, 5, 6], dur: 0.45 },
    "chain-kunai": { row: 2, f: [1, 2, 3, 3, 4, 5, 6, 7], dur: 0.7 },
    "obsidian-shards": { row: 3, f: [1, 2, 3, 4, 4, 5, 6], dur: 0.6 },
    naginata: { row: 4, f: [1, 2, 3, 4, 5, 6, 7], dur: 0.44 },
    odachi: { row: 5, f: [0, 1, 2, 3, 4, 5, 5, 6, 7], dur: 0.72 },
    kusarigama: { row: 6, f: [1, 2, 3, 4, 5, 6, 7], dur: 0.65 },
  } as Record<string, { row: number; f: number[]; dur: number }>,
};
/** the throws again, from a planted stance (the duels): knives, shuriken, the shards' command; same cells,
 *  anchor and order as KAGE_ARMS's rows 0, 1 and 3 */
export const KAGE_ARMS_STAND = { key: "kage-arms-stand", url: "art/kage-arms-stand-v1.webp", row: { knives: 0, shuriken: 1, "obsidian-shards": 2 } as Record<string, number> };
/** world distance per walk cycle (two steps, six drawings) */
const WALK_CYCLE = 64 * FIG;

/** the old drawn KAGE, feet to the top of his hair, in world units */
const WORLD_HEIGHT = 76 * FIG;
/** world distance per full cycle (two steps): ~16–17 drawings a second at running pace */
const CYCLE = 150 * FIG;
/** frame roles in the sheet */
const AIR_UP = 1; // the airborne split
const AIR_DOWN = 0; // knee driven up, reaching for the ground
const STAND = 3; // a planted, upright-ish stance
const CUT = 4; // driving forward, fist out: the body of a slash until slash art exists

export function loadHeroArt(scene: Phaser.Scene, done?: () => void) {
  if (!scene.textures.exists(KAGE_ARMS_STAND.key)) scene.load.spritesheet(KAGE_ARMS_STAND.key, KAGE_ARMS_STAND.url, { frameWidth: KAGE_ARMS.w, frameHeight: KAGE_ARMS.h });
  if (!scene.textures.exists(KAGE_ARMS.key)) scene.load.spritesheet(KAGE_ARMS.key, KAGE_ARMS.url, { frameWidth: KAGE_ARMS.w, frameHeight: KAGE_ARMS.h });
  if (!scene.textures.exists(KAGE_FLIP.key)) scene.load.spritesheet(KAGE_FLIP.key, KAGE_FLIP.url, { frameWidth: KAGE_FLIP.cell, frameHeight: KAGE_FLIP.cell });
  if (!scene.textures.exists(KAGE_MOVES.key)) {
    scene.load.spritesheet(KAGE_MOVES.key, KAGE_MOVES.url, { frameWidth: KAGE_MOVES.frameW, frameHeight: KAGE_MOVES.frameH });
    if (scene.textures.exists(KAGE_RUN.key)) scene.load.start();
  }
  if (scene.textures.exists(KAGE_RUN.key)) return void done?.();
  scene.load.spritesheet(KAGE_RUN.key, KAGE_RUN.url, { frameWidth: Math.round(KAGE_RUN.frameW * RES), frameHeight: Math.round(KAGE_RUN.frameH * RES) });
  if (done) scene.load.once(`filecomplete-spritesheet-${KAGE_RUN.key}`, done);
  scene.load.start();
}

export interface HeroSpriteFrame {
  x: number;
  y: number;
  facing: 1 | -1;
  grounded: boolean;
  alive: boolean;
  /** seconds since death (he falls) */
  deadT: number;
  /** vertical speed (negative = rising) */
  vy: number;
  /** horizontal ground speed */
  speed: number;
  /** a slash in progress: 0…1, or -1 */
  slash: number;
  alpha: number;
  /** pure black (the silhouette level) */
  silhouette: boolean;
  /** a dodge in progress (standing duels): 0…1, or -1 */
  dodge?: number;
  /** one of his secondary weapons in use: which, and how far through (0…1) */
  arms?: { kind: string; k: number } | null;
  /** a colour laid over him (the ghost army's red light) */
  tint?: number;
  /** on guard (the ghost army): at rest he holds his fighting stance, blade drawn, low; his cuts start from it */
  guard?: boolean;
  /** a fighting-game fight: his fighter state drives the drawing */
  fight?: { state: string; move: string | null; t: number; back: boolean; low: boolean; walked: number; vy: number; dur: number; dashDir?: number; face?: number; inv?: number; flip?: { x0: number; x1: number; h: number } | null };
  dt: number;
}

export class HeroSprite {
  readonly img: Phaser.GameObjects.Sprite;
  private phase = 0;
  private walkPhase = 0;
  private idleT = 0;
  private lastX: number | null = null;
  private scale = WORLD_HEIGHT / KAGE_RUN.height;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, index?: number) {
    this.img = scene.add.sprite(0, 0, KAGE_RUN.key, 0).setOrigin(KAGE_RUN.hipX / KAGE_RUN.frameW, KAGE_RUN.ground / KAGE_RUN.frameH);
    if (index !== undefined) layer.addAt(this.img, index);
    else layer.add(this.img);
    this.img.setScale(this.scale / RES);
  }

  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(KAGE_RUN.key);
  }

  teleport(x: number) {
    this.lastX = x;
  }

  setVisible(v: boolean) {
    this.img.setVisible(v);
  }

  update(f: HeroSpriteFrame) {
    const img = this.img;
    const dx = this.lastX === null ? 0 : Math.abs(f.x - this.lastX);
    this.lastX = f.x;
    if (dx < 200) {
      this.phase = (this.phase + dx / CYCLE) % 1;
      this.walkPhase = (this.walkPhase + dx / WALK_CYCLE) % 1;
    }
    this.idleT += f.dt;
    const moves = img.scene.textures.exists(KAGE_MOVES.key);
    let sheet: "run" | "moves" | "flip" = "run";

    let frame: number;
    let rot = 0;
    let ox = 0, oy = 0, sy = 1;
    const F = f.fight;
    if (F && moves) {
      // fight poses (built from the drawings he has until his fight sheet exists)
      const M = KAGE_MOVES;
      const k = Math.min(0.999, F.t / Math.max(0.05, F.dur));
      const seq = (a: number, n: number, u: number) => a + Math.min(n - 1, Math.floor(u * n));
      sheet = "moves";
      frame = M.idle + (Math.floor(this.idleT * 5) % 4);
      if (F.state === "walk") {
        const c = Math.floor((F.walked / WALK_CYCLE) * 6) % 6;
        frame = M.walk + (F.back ? 5 - c : c);
      } else if (F.state === "crouch" || (F.state === "block" && F.low)) {
        frame = M.idle;
        sy = 0.72;
      } else if (F.state === "block") {
        frame = M.idle + 1;
        rot = -0.06;
        ox = -3;
      } else if (F.state === "jump") {
        sheet = "run";
        frame = F.vy < 0 ? AIR_UP : AIR_DOWN;
      } else if (F.state === "dash" && F.flip && img.scene.textures.exists(KAGE_FLIP.key)) {
        // the somersault: crouch, over the top upside down, down on the far side
        sheet = "flip";
        const T = FIGHT.flipT, c0 = FIGHT.flipCrouch, c1 = FIGHT.flipLand;
        if (F.t < c0) frame = F.t < c0 / 2 ? 0 : 1;
        else if (F.t > T - c1) frame = 15 + Math.min(2, Math.floor(((F.t - (T - c1)) / c1) * 3));
        else frame = 2 + Math.min(12, Math.floor(((F.t - c0) / (T - c0 - c1)) * 13));
      } else if (F.state === "dash") {
        // a low, fast lean along the dash (backwards when it carries him away from her)
        sheet = "run";
        frame = AIR_DOWN;
        const away = (F.dashDir ?? 0) !== F.face;
        rot = away ? -0.18 : 0.22;
        oy = 6;
      } else if (F.state === "attack") {
        const m = F.move;
        if (m === "light1") frame = seq(M.slash, 4, k);
        else if (m === "light2") frame = seq(M.slash + 4, 4, k);
        else if (m === "heavy") frame = seq(M.slash, 8, k);
        else if (m === "lowslash") {
          frame = seq(M.slash + 2, 4, k);
          sy = 0.8;
        } else if (m === "jslash") frame = seq(M.slash + 2, 5, k);
        else if (m === "kick" || m === "chain") {
          sheet = "run";
          frame = CUT;
          ox = 6 * Math.sin(k * Math.PI);
        } else if (m === "sweep") {
          sheet = "run";
          frame = CUT;
          rot = 0.5;
          oy = 12;
          sy = 0.85;
        } else if (m === "jkick") {
          sheet = "run";
          frame = AIR_UP;
          rot = -0.35;
        }
      } else if (F.state === "hit") {
        frame = M.fall + (F.t < 0.1 ? 0 : 1);
        ox = -4;
      } else if (F.state === "down" || F.state === "dead") {
        frame = M.fall + Math.min(9, Math.floor(F.t * 14));
      } else if (F.state === "getup") {
        frame = M.fall + 9 - Math.min(9, Math.floor((F.t / 0.4) * 10));
      }
    } else if (f.alive && (f.dodge ?? -1) >= 0) {
      // a dodge: a quick hop back, out of the blow's way, then down again where he stood
      const k = Math.sin(Math.PI * f.dodge!);
      frame = AIR_UP;
      ox = -22 * k;
      oy = -24 * k;
      rot = -0.12 * k;
    } else if (!f.alive && moves) {
      // hit: staggers, collapses, and lies still
      sheet = "moves";
      frame = KAGE_MOVES.fall + Math.min(9, Math.floor(f.deadT * 11));
    } else if (f.alive && f.guard && moves) {
      // on guard: the cut sweeps out of the stance and settles back into it (its last drawing), which breathes
      sheet = "moves";
      if (f.slash >= 0) frame = KAGE_MOVES.slash + 2 + Math.min(5, Math.floor(Math.min(0.999, f.slash) * 6));
      else {
        frame = KAGE_MOVES.slash + 7;
        sy = 1 - 0.012 * (0.5 + 0.5 * Math.sin(this.idleT * 4.2));
      }
    } else if (f.alive && f.slash >= 0 && moves) {
      // the cut: drawing the blade, the lunge, the full extension
      sheet = "moves";
      frame = KAGE_MOVES.slash + Math.min(7, Math.floor(Math.min(0.999, f.slash) * 8));
    } else if (f.alive && f.grounded && f.speed >= 12 && f.speed < 120 && moves) {
      // walking (lost in thought, or spent after the duel)
      sheet = "moves";
      frame = KAGE_MOVES.walk + (Math.floor(this.walkPhase * 6) % 6);
    } else if (f.alive && f.grounded && f.speed < 12 && moves) {
      sheet = "moves";
      frame = KAGE_MOVES.idle + (Math.floor(this.idleT * 5) % 4);
    } else if (!f.alive) {
      // falls: the last running drawing tips over and settles (until there is a fall drawing)
      frame = STAND;
      const k = Math.min(1, f.deadT / 0.45);
      rot = -1.35 * k * k;
      oy = 6 * k;
    } else if (f.slash >= 0) {
      // driving forward through the cut, a small lunge (the blade arc is drawn by the effects)
      frame = CUT;
      const k = Math.sin(Math.min(1, f.slash) * Math.PI);
      ox = 5 * k;
      rot = 0.06 * k;
    } else if (!f.grounded) {
      frame = f.vy < 0 ? AIR_UP : AIR_DOWN;
      rot = Math.max(-0.12, Math.min(0.12, f.vy / 6000));
    } else if (f.speed < 12) {
      frame = STAND;
    } else {
      frame = Math.floor(this.phase * KAGE_RUN.frames) % KAGE_RUN.frames;
    }

    // a secondary weapon in his hands (in the fight, the chain kunai is its move): its own drawings
    let armsUse = f.arms ?? null;
    const armOf: Record<string, string> = { chain: f.arms?.kind === "kusarigama" ? "kusarigama" : "chain-kunai", knagi: "naginata", kodachi: "odachi" };
    if (F && F.state === "attack" && F.move && armOf[F.move]) armsUse = { kind: armOf[F.move], k: Math.min(0.999, F.t / Math.max(0.05, F.dur)) };
    else if (F && F.state !== "idle" && F.state !== "walk") armsUse = null;
    const AS = armsUse ? KAGE_ARMS.seq[armsUse.kind] : null;
    if (AS && f.alive && sheet !== "flip" && img.scene.textures.exists(KAGE_ARMS.key)) {
      const L = KAGE_ARMS, i = Math.min(AS.f.length - 1, Math.floor(Math.max(0, armsUse!.k) * AS.f.length));
      // (in a fight, standing his ground: the planted versions of the throws, when there are some)
      const sr = F ? KAGE_ARMS_STAND.row[armsUse!.kind] : undefined;
      const stand = sr !== undefined && img.scene.textures.exists(KAGE_ARMS_STAND.key);
      const key = stand ? KAGE_ARMS_STAND.key : L.key;
      const fr = (stand ? sr! : AS.row) * L.cols + AS.f[i];
      if (img.texture.key !== key) img.setTexture(key, fr);
      else img.setFrame(fr);
      // (matched to his upright drawings, not the runner's: these crouched stances would otherwise read smaller)
      img.setScale((WORLD_HEIGHT / L.height) * L.match).setFlipX(f.facing < 0).setOrigin(f.facing < 0 ? 1 - L.ax / L.w : L.ax / L.w, L.ay / L.h);
      img.setPosition(f.x, f.y).setRotation(0).setAlpha(f.alpha);
      if (f.silhouette) img.setTintFill(SIL.c);
      else if (f.tint !== undefined) img.setTint(f.tint);
      else img.clearTint();
      return;
    }
    if (sheet === "flip") {
      const L = KAGE_FLIP, msc = this.scale * 2 * 1.22 * (179 / L.stand);
      if (img.texture.key !== L.key) img.setTexture(L.key, frame);
      else img.setFrame(frame);
      img.setScale(msc).setFlipX(f.facing < 0).setOrigin(0.5, (L.cell / 2 + L.bot[frame]) / L.cell);
      img.setPosition(f.x, f.y).setRotation(0).setAlpha(f.alpha);
      if (f.silhouette) img.setTintFill(SIL.c);
      else if (f.tint !== undefined) img.setTint(f.tint);
      else img.clearTint();
      return;
    }
    const S = sheet === "moves" ? KAGE_MOVES : KAGE_RUN;
    if (img.texture.key !== S.key) img.setTexture(S.key, frame);
    else img.setFrame(frame);
    // the move poses were matched to the run by torso height, but the runner leans ~35°, which shortens
    // his torso on screen; the upright poses need this much more to stand at his true size
    const sc = sheet === "moves" ? this.scale * 2 * 1.22 : this.scale / RES;
    img.setScale(sc, sc * sy);
    img.setFlipX(f.facing < 0);
    img.setOrigin(f.facing < 0 ? 1 - S.hipX / S.frameW : S.hipX / S.frameW, S.ground / S.frameH);
    img.setPosition(f.x + ox * f.facing, f.y + oy);
    img.setRotation(rot * f.facing);
    // just hit in a fight: he blinks while he can't be hurt again
    img.setAlpha(f.alpha * (F && (F.inv ?? 0) > 0 && F.state !== "dash" && Math.floor(this.idleT * 18) % 2 === 0 ? 0.35 : 1));
    if (f.silhouette) img.setTintFill(SIL.c);
    else if (f.tint !== undefined) img.setTint(f.tint);
    else img.clearTint();
  }

  destroy() {
    this.img.destroy();
  }
}
