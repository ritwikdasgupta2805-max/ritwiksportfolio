import { FIG } from "./figScale";
import Phaser from "phaser";
import type { BossId } from "../sim/campaign";
import type { BossState } from "../sim/boss";
import { attackOf } from "../sim/boss";
import { FH, FW, FX, FY, KUNOICHI_FIGHT, RONIN_FIGHT, fightFrame, moveFrame, type FightArt, type FightPose } from "./bossFightArt";
import { SIL } from "./silTone";

/**
 * Bosses as illustrated artwork. Each sheet is a grid of transparent frames cut from the reference
 * (running cycle first, then any extra poses), aligned when the sheet was built so the ground sits on
 * one line and the body centre on one column. The artwork faces LEFT, towards KAGE; it is mirrored
 * only when the boss turns away. Only the drawing changes: the duel's timing, reach, hitboxes and
 * health are untouched (the old rig still runs invisibly underneath).
 */
interface BossArt {
  key: string;
  url: string;
  frameW: number;
  frameH: number;
  frames: number;
  hipX: number;
  ground: number;
  /** head top to the ground in sheet pixels (run frames) */
  height: number;
  /** on-screen height in world units: KAGE is 76, so the Ronin towers at ~1.5× */
  world: number;
  run: number;
  /** the run sheet is stored at this fraction of its listed size */
  res?: number;
  /** distance per full run cycle (world units): heavier bodies take longer strides */
  cycle: number;
  stand: number;
  prep: number;
  lunge: number;
  takeoff?: number;
  air?: number;
  land?: number;
  /** a second sheet of illustrated poses (stance, turns, attack, hurt, defeat), drawn as they face */
  moves?: BossMoves;
  /** the dedicated fight sheet: when present it is all that is loaded and drawn (see FightArt) */
  fight?: FightArt;
}


interface BossMoves {
  key: string;
  url: string;
  frameW: number;
  frameH: number;
  hipX: number;
  ground: number;
  /** its pixels relative to the run sheet's */
  k: number;
  idleL: [number, number];
  idleR: [number, number];
  turnLR: [number, number];
  /** missing: the left→right turn played backwards */
  turnRL?: [number, number];
  /** her own running cycles, drawn facing each way (otherwise the run sheet is used) */
  runL?: [number, number];
  runR?: [number, number];
  /** takeoff 0-2, airborne 3-5, landing 6-7 */
  jump?: [number, number];
  /** a quick evasive roll (retreating) */
  evade?: [number, number];
  /** wind-up frames, then the cut, then the follow-through */
  attack: [number, number];
  hurt: [number, number];
  defeat: [number, number];
  /** the sheet's poses were drawn at different sizes: per range of frames [first, count, scale], so she stays one size */
  norm?: [number, number, number][];
}

/** the size correction for a frame of a moves sheet */
function normOf(M: BossMoves, f: number) {
  if (M.norm) for (const [a, n, k] of M.norm) if (f >= a && f < a + n) return k;
  return 1;
}

export const BOSS_ART: Partial<Record<BossId, BossArt>> = {
  "crimson-ronin": {
    fight: RONIN_FIGHT,
    key: "ronin-run", url: "art/ronin-run.webp", frameW: 440, frameH: 440, frames: 10, hipX: 191, ground: 434, height: 402,
    world: 114, run: 10, res: 0.7, cycle: 230, stand: 4, prep: 9, lunge: 5,
    moves: {
      key: "ronin-moves", url: "art/ronin-moves.webp", frameW: 200, frameH: 165, hipX: 95, ground: 161, k: 3.69,
      idleL: [0, 5], idleR: [5, 5], turnLR: [10, 11], turnRL: [21, 11], attack: [32, 9], hurt: [41, 5], defeat: [46, 4],
    },
  },
  "silent-kunoichi": {
    fight: KUNOICHI_FIGHT,
    // every pose from one sheet (public/art/kunoichi-moves.webp, 10 columns of 230×180 cells)
    key: "kunoichi-moves", url: "art/kunoichi-moves.webp", frameW: 230, frameH: 180, frames: 69, hipX: 115, ground: 176, height: 136,
    world: 108, run: 6, cycle: 150, stand: 12, prep: 38, lunge: 41,
    moves: {
      key: "kunoichi-moves", url: "art/kunoichi-moves.webp", frameW: 230, frameH: 180, hipX: 115, ground: 176, k: 1,
      runL: [0, 6], runR: [6, 6], idleL: [12, 6], idleR: [18, 6], turnLR: [24, 14], attack: [38, 7], jump: [45, 8], evade: [53, 6],
      hurt: [59, 5], defeat: [64, 5],
      // measured by her head against the standing pose: the runs and the cuts were drawn larger, the leaps and rolls smaller
      norm: [[0, 12, 0.87], [38, 7, 0.9], [45, 8, 1.22], [53, 6, 1.2], [59, 5, 1.04], [64, 5, 1.08]],
    },
  },
};

/**
 * Load only this level's bosses, and let go of the others: every boss at once was too much image
 * memory for an iPhone (the page was killed mid-duel).
 */
export function loadBossArt(scene: Phaser.Scene, ids: readonly BossId[]) {
  let queued = false;
  for (const [id, art] of Object.entries(BOSS_ART) as [BossId, BossArt][]) {
    if (ids.includes(id)) continue;
    for (const k of [art.key, art.moves?.key, art.fight?.key]) if (k && scene.textures.exists(k)) scene.textures.remove(k);
  }
  for (const id of ids) {
    const art = BOSS_ART[id];
    if (art?.fight && !scene.textures.exists(art.fight.key)) {
      scene.load.spritesheet(art.fight.key, art.fight.url, { frameWidth: FW, frameHeight: FH });
      queued = true;
    }
    if (!art || art.fight || scene.textures.exists(art.key)) continue;
    const r = art.res ?? 1;
    scene.load.spritesheet(art.key, art.url, { frameWidth: Math.round(art.frameW * r), frameHeight: Math.round(art.frameH * r) });
    queued = true;
  }
  for (const id of ids) {
    const art = BOSS_ART[id];
    const m = art?.moves;
    if (!m || art?.fight || m.key === art.key || scene.textures.exists(m.key)) continue;
    scene.load.spritesheet(m.key, m.url, { frameWidth: m.frameW, frameHeight: m.frameH });
    queued = true;
  }
  if (queued) scene.load.start();
}

/** what the effects should draw for a strike happening now */
export interface StrikeCue {
  style: "arc" | "overhead" | "thrust" | "low";
  k: number;
}

export class BossSprite {
  readonly img: Phaser.GameObjects.Sprite;
  readonly art: BossArt;
  private phase = 0;
  private lastX: number | null = null;
  private wasAir = false;
  private landT = 9;
  private hurtT = 9;
  private defeatT = 0;
  private lastFacing: -1 | 1 | 0 = 0;
  /** a turn in progress: which way, and how far through */
  private turn: { seq: [number, number]; rev: boolean; t: number } | null = null;
  private idleT = 0;
  private s: number;
  /** set each update: a strike to draw this frame, if any */
  strike: StrikeCue | null = null;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, readonly id: BossId) {
    this.art = BOSS_ART[id]!;
    this.s = (this.art.world * FIG) / this.art.height;
    const F = this.art.fight;
    this.img = F
      ? scene.add.sprite(0, 0, F.key, F.idle[0]).setScale((F.world * FIG) / F.height)
      : scene.add.sprite(0, 0, this.art.key, this.art.stand).setScale(this.s / (this.art.res ?? 1));
    layer.addAt(this.img, 0);
  }

  static ready(scene: Phaser.Scene, id: BossId) {
    const art = BOSS_ART[id];
    return !!art && scene.textures.exists(art.fight ? art.fight.key : art.key);
  }

  update(b: BossState, x: number, y: number, o: { dt: number; reel: boolean; silhouette: boolean }) {
    const A = this.art, img = this.img;
    const dx = this.lastX === null ? 0 : x - this.lastX;
    this.lastX = x;
    const speed = o.dt > 0 ? Math.abs(dx) / o.dt : 0;
    if (Math.abs(dx) < 200) this.phase = (this.phase + Math.abs(dx) / (A.cycle * FIG)) % 1;
    const inAir = b.air > 2;
    if (this.wasAir && !inAir) this.landT = 0;
    this.wasAir = inAir;
    this.landT += o.dt;
    this.hurtT = b.mode === "hurt" ? this.hurtT + o.dt : 0;
    this.defeatT = b.mode === "defeat" ? this.defeatT + o.dt : 0;
    this.idleT += o.dt;
    this.strike = null;
    if (A.fight) {
      this.drawFightArt(A.fight, this.runAsFight(A.fight, b, speed, inAir, o.dt), x, y, { ...o, face: b.facing > 0 ? 1 : -1 });
      img.setVisible(!b.hidden && b.mode !== "gone");
      return;
    }
    const M = A.moves && img.scene.textures.exists(A.moves.key) ? A.moves : null;
    // he turns round for real (through the back view) rather than mirroring in a frame
    if (M && this.lastFacing !== 0 && b.facing !== this.lastFacing && !b.hidden) this.turn = b.facing < 0 ? (M.turnRL ? { seq: M.turnRL, rev: false, t: 0 } : { seq: M.turnLR, rev: true, t: 0 }) : { seq: M.turnLR, rev: false, t: 0 };
    this.lastFacing = b.facing;
    if (this.turn) {
      this.turn.t += o.dt;
      if (this.turn.t >= 0.42) this.turn = null;
    }
    if (M) return this.drawMoves(b, x, y, o, M, speed, inAir);

    const running = () => (speed > 25 ? Math.floor(this.phase * A.run) % A.run : A.stand);
    let frame = running();
    let rot = 0, ox = 0, oy = 0;
    if (b.mode === "attack") {
      const atk = attackOf(b);
      const sc = b.scale || 1;
      const strikes = (atk?.strikes ?? []).map((s) => s * sc);
      const win = (atk?.window ?? 0.12) * sc;
      const next = strikes.find((s) => s + win >= b.t);
      if (next !== undefined && b.t >= next - 0.28 && b.t < next) {
        // gathering for the blow: weight back, blade drawn
        const k = 1 - (next - b.t) / 0.28;
        frame = A.prep;
        rot = 0.12 * k;
        ox = 5 * k;
      } else if (next !== undefined && b.t >= next && b.t <= next + win) {
        // the blow: driving through it
        const k = Math.min(1, (b.t - next) / Math.max(0.04, win * 0.5));
        frame = A.lunge;
        rot = -0.14 * k;
        ox = -12 * k;
        const id = atk?.id ?? "";
        const style: StrikeCue["style"] = id === "overhead" ? "overhead" : id === "charge" ? "thrust" : id === "slide" ? "low" : "arc";
        if (id !== "volley") this.strike = { style, k: 1 - (b.t - next) / Math.max(0.05, win) };
      }
    } else if (b.mode === "open") {
      // the opening: overcommitted, weight dropped forward
      frame = A.stand;
      rot = -0.07;
      oy = 3;
    } else if (b.mode === "hurt") {
      frame = A.stand;
      const k = Math.max(0, 1 - this.hurtT / 0.3);
      rot = 0.18 * k;
      ox = 10 * k;
    } else if (b.mode === "defeat") {
      if (A.land !== undefined) frame = A.land; // she sinks into a crouch
      else {
        // he pitches forward and drops to a knee
        frame = A.stand;
        const k = Math.min(1, b.t / 0.6);
        rot = -0.35 * k;
        oy = 16 * k;
      }
    }
    // leaps (the kunoichi): takeoff, airborne, landing
    if (inAir && A.air !== undefined) frame = b.air < 30 && A.takeoff !== undefined ? A.takeoff : A.air;
    else if (!inAir && this.landT < 0.16 && A.land !== undefined && b.mode !== "defeat") frame = A.land;

    img.setFrame(frame);
    const right = b.facing > 0;
    img.setFlipX(right);
    img.setOrigin(right ? 1 - A.hipX / A.frameW : A.hipX / A.frameW, A.ground / A.frameH);
    img.setPosition(x + (right ? -ox : ox), y + oy);
    img.setRotation(right ? -rot : rot);
    img.setVisible(!b.hidden && b.mode !== "gone");
    if (o.reel) img.setTintFill(0xffffff);
    else if (o.silhouette) img.setTintFill(SIL.c);
    else img.clearTint();
  }

  /** the Ronin with his full set of poses */
  private drawMoves(b: BossState, x: number, y: number, o: { reel: boolean; silhouette: boolean }, M: BossMoves, speed: number, inAir: boolean) {
    const A = this.art, img = this.img;
    let sheet: "run" | "moves" = "moves";
    let frame = 0, asDrawn = false, rot = 0, ox = 0;
    const at = (r: [number, number], k: number) => r[0] + Math.max(0, Math.min(r[1] - 1, Math.floor(k * r[1])));
    let attacking = false;
    if (b.mode === "attack") {
      const atk = attackOf(b);
      const sc = b.scale || 1;
      const strikes = (atk?.strikes ?? []).map((s) => s * sc);
      const win = (atk?.window ?? 0.12) * sc;
      const next = strikes.find((s) => s + win >= b.t);
      if (next !== undefined && b.t >= next - 0.36 && b.t < next) {
        // gathers: grips, raises the katana high
        frame = at([M.attack[0], M.attack[1] - 4], 1 - (next - b.t) / 0.36);
        attacking = true;
      } else if (next !== undefined && b.t >= next && b.t <= next + win) {
        const k = (b.t - next) / Math.max(0.05, win);
        frame = at([M.attack[0] + M.attack[1] - 4, 3], k);
        ox = -6 * Math.min(1, k * 2);
        attacking = true;
        const id = atk?.id ?? "";
        const style: StrikeCue["style"] = id === "overhead" ? "overhead" : id === "charge" ? "thrust" : "arc";
        this.strike = { style, k: 1 - k };
      } else if (next === undefined && strikes.length) {
        frame = M.attack[0] + M.attack[1] - 1; // the follow-through, settling
        attacking = true;
      }
    }
    if (attacking) {
      this.turn = null;
    } else if (this.turn) {
      const k = this.turn.t / 0.42;
      frame = at(this.turn.seq, this.turn.rev ? 1 - k : k);
      asDrawn = true;
    } else if (b.mode === "open") {
      frame = M.attack[0] + M.attack[1] - 2; // overcommitted, blade low
    } else if (b.mode === "hurt") {
      frame = at(M.hurt, this.hurtT / 0.4);
    } else if (b.mode === "defeat") {
      frame = at(M.defeat, this.defeatT / 0.9);
    } else if (b.stand && b.mode === "enter" && b.t < 1.8) {
      // waiting on her rock, watching him come
      frame = at(M.idleL, (this.idleT * 0.6) % 1);
      asDrawn = true;
    } else if (inAir && M.jump) {
      // takeoff, airborne, then reaching for the ground
      frame = b.air < 30 ? M.jump[0] + 1 : M.jump[0] + 3 + (Math.floor(this.phase * 6) % 3);
    } else if (M.jump && this.landT < 0.18) {
      frame = M.jump[0] + 6 + (this.landT < 0.09 ? 0 : 1);
    } else if (b.mode === "retreat" && M.evade && b.t < 0.5) {
      frame = at(M.evade, b.t / 0.5);
    } else if ((speed > 25 || inAir) && M.runL && M.runR) {
      frame = at(b.facing < 0 ? M.runL : M.runR, this.phase);
      asDrawn = true;
    } else if (speed > 25 || inAir) {
      sheet = "run";
      frame = Math.floor(this.phase * A.run) % A.run;
    } else {
      frame = at(b.facing < 0 ? M.idleL : M.idleR, (this.idleT * 0.9) % 1);
      asDrawn = true;
    }
    const right = b.facing > 0;
    const flip = !asDrawn && right;
    const S = sheet === "run" ? A : M;
    if (img.texture.key !== S.key) img.setTexture(S.key, frame);
    else img.setFrame(frame);
    img.setScale(sheet === "run" ? this.s / (A.res ?? 1) : this.s * M.k * normOf(M, frame));
    img.setFlipX(flip);
    img.setOrigin(flip ? 1 - S.hipX / S.frameW : S.hipX / S.frameW, S.ground / S.frameH);
    img.setPosition(x + (right ? -ox : ox), y);
    img.setRotation(right ? -rot : rot);
    img.setVisible(!b.hidden && b.mode !== "gone");
    if (o.reel) img.setTintFill(0xffffff);
    else if (o.silhouette) img.setTintFill(SIL.c);
    else img.clearTint();
  }

  /**
   * A fighting-game fight: her fighter state drives the drawing, from the poses on her moves sheet
   * (until a dedicated fight sheet exists: stance, walks, block, crouch, the strings, kick, throw, slide,
   * flip, knockdown, dazed).
   */
  updateFight(v: { state: string; move: string | null; t: number; back: boolean; low: boolean; walked: number; air: number; vy: number; face: 1 | -1; dur: number; su?: number; ac?: number }, x: number, y: number, o: { reel: boolean; silhouette: boolean; dt: number }) {
    if (this.art.fight) {
      this.idleT += o.dt;
      return this.drawFightArt(this.art.fight, this.fightFrame(this.art.fight, v), x, y, { ...o, face: v.face });
    }
    const A = this.art, img = this.img, M = A.moves;
    if (!M || !img.scene.textures.exists(M.key)) return;
    this.idleT += o.dt;
    const at = (r: [number, number], k: number) => r[0] + Math.max(0, Math.min(r[1] - 1, Math.floor(k * r[1])));
    const k = Math.min(0.999, v.t / Math.max(0.05, v.dur));
    const right = v.face > 0;
    let frame = at(right ? M.idleR : M.idleL, (this.idleT * 0.9) % 1);
    let asDrawn = true, rot = 0, ox = 0, sy = 1;
    const atk = M.attack;
    const S = v.state;
    if (S === "walk" && M.runL && M.runR) {
      frame = at(right ? M.runR : M.runL, (v.walked / 150) % 1);
    } else if (S === "crouch" || (S === "block" && v.low)) {
      // a drawn crouch where there is one (squashing her standing drawing read as her shrinking)
      if (M.evade) {
        asDrawn = false;
        frame = M.evade[0];
      } else sy = 0.74;
    } else if (S === "block") {
      rot = 0.06;
    } else if (S === "jump" && M.jump) {
      asDrawn = false;
      frame = v.vy < 0 ? M.jump[0] + (v.air < 30 ? 1 : 2) : M.jump[0] + 3 + (Math.floor(this.idleT * 10) % 3);
    } else if (S === "attack") {
      asDrawn = false;
      const m = v.move;
      if (m === "n1") frame = at([atk[0], 4], k);
      else if (m === "n2") frame = at([atk[0] + 3, 4], k);
      else if (m === "n3" || m === "nflip") frame = at(atk, k);
      else if (m === "nkick") {
        frame = atk[0] + atk[1] - 3;
        ox = -8 * Math.sin(k * Math.PI);
      } else if (m === "nkunai") frame = k < 0.5 ? at([atk[0], 3], k * 2) : atk[0] + atk[1] - 2;
      else if (m === "nslide" && M.evade) {
        // the wind-up: down low first (her tell); then the slide
        frame = v.t < 0.25 ? M.evade[0] : at(M.evade, k);
      } else if (m === "ndive" && M.jump) {
        // coming down out of the leap, blade first
        frame = at(atk, 0.55);
        rot = 0.45;
      } else if (m === "r1" || m === "r2" || m === "r3") {
        // the Ronin's cuts: the whole wind-up → cut → follow-through, the return cut starting mid-swing
        frame = m === "r2" ? at([atk[0] + 3, atk[1] - 3], k) : at(atk, k);
      } else if (m === "rover") {
        // the cleave: held high a long beat (his tell), then down through the whole swing
        frame = k < 0.45 ? atk[0] + 2 : at(atk, 0.3 + (k - 0.45) * 1.25);
        rot = k < 0.45 ? -0.08 : 0;
      } else if (m === "rthrust") {
        // drawn back, then driven forward low and level
        frame = k < 0.4 ? atk[0] + 1 : atk[0] + atk[1] - 3;
        rot = k < 0.4 ? -0.05 : 0.12;
      } else if (m === "rlow") {
        // crouched low, the blade sweeping at the shins
        frame = at(atk, k);
        sy = 0.8;
      } else if (m === "njkick" && M.jump) {
        frame = M.jump[0] + 4;
        rot = 0.3;
      }
    } else if (S === "hit") {
      asDrawn = false;
      frame = at(M.hurt, Math.min(1, v.t / 0.3));
    } else if (S === "down" || S === "dead") {
      asDrawn = false;
      frame = at(M.defeat, Math.min(1, v.t / 0.6));
    } else if (S === "getup") {
      asDrawn = false;
      frame = at(M.defeat, 1 - Math.min(1, v.t / 0.4));
    } else if (S === "dazed") {
      asDrawn = false;
      frame = M.hurt[0] + 1;
      rot = Math.sin(this.idleT * 3) * 0.08;
    }
    const flip = !asDrawn && right;
    if (img.texture.key !== M.key) img.setTexture(M.key, frame);
    else img.setFrame(frame);
    const nk = normOf(M, frame);
    img.setScale(this.s * M.k * nk, this.s * M.k * nk * sy);
    img.setFlipX(flip);
    img.setOrigin(flip ? 1 - M.hipX / M.frameW : M.hipX / M.frameW, M.ground / M.frameH);
    img.setPosition(x + (right ? -ox : ox), y);
    img.setRotation(right ? -rot : rot);
    img.setVisible(true);
    if (o.reel) img.setTintFill(0xffffff);
    else if (o.silhouette) img.setTintFill(SIL.c);
    else img.clearTint();
  }

  private moveFrame(m: { su: number[]; ac: number[]; rc: number[] }, t: number, span: number, su?: number, ac?: number) {
    return moveFrame(m, t, span, su, ac);
  }

  private loop(fs: number[], fps: number) {
    return fs[Math.floor(this.idleT * fps) % fs.length];
  }

  private fightFrame(F: FightArt, v: FightPose) {
    return fightFrame(F, v, this.idleT);
  }

  /** outside the fight (her entrance, the running duel): the same sheet, driven by the boss's state */
  private runAsFight(F: FightArt, b: BossState, speed: number, inAir: boolean, dt: number) {
    const once = (fs: number[], t: number, d: number) => fs[Math.max(0, Math.min(fs.length - 1, Math.floor((t / d) * fs.length)))];
    if (b.mode === "attack") {
      const atk = attackOf(b);
      const sc = b.scale || 1;
      const strikes = (atk?.strikes ?? []).map((s) => s * sc);
      const win = (atk?.window ?? 0.12) * sc;
      const next = strikes.find((s) => s + win >= b.t);
      const m = F.moves[this.id === "crimson-ronin" ? (atk?.id === "overhead" ? "rover" : atk?.id === "charge" ? "rthrust" : "r1") : atk?.id === "slide" ? "nslide" : "n3"];
      if (m && next !== undefined && b.t >= next - 0.32 && b.t < next) return once(m.su, b.t - (next - 0.32), 0.32);
      // (the sheet draws its own blade trails: no extra smear)
      if (m && next !== undefined && b.t >= next && b.t <= next + win) return once(m.ac, b.t - next, Math.max(0.05, win));
      if (m && next === undefined && strikes.length) return m.rc[m.rc.length - 1];
    }
    if (b.mode === "open") return F.dazed[0];
    if (b.mode === "hurt") return once(F.hit, this.hurtT, 0.32);
    if (b.mode === "defeat") return once(F.dead, this.defeatT, 1.1);
    if (inAir) return b.air < 30 && F.rise ? F.rise[0] : (F.fall ?? F.idle)[0];
    if (b.mode === "retreat" && F.evade && b.t < 0.5) return once(F.evade, b.t, 0.5);
    if (speed > 25) return F.walk[Math.floor(this.phase * 1.6 * F.walk.length) % F.walk.length];
    void dt;
    return this.loop(F.idle, 9);
  }

  private drawFightArt(F: FightArt, frame: number, x: number, y: number, o: { reel: boolean; silhouette: boolean; face?: 1 | -1 }) {
    const img = this.img;
    const right = (o.face ?? this.lastFacing) > 0;
    if (img.texture.key !== F.key) img.setTexture(F.key, frame);
    else img.setFrame(frame);
    const sc = (F.world * FIG) / F.height;
    img.setScale(sc);
    img.setFlipX(right);
    img.setOrigin(right ? 1 - FX / FW : FX / FW, FY / FH);
    img.setPosition(x, y);
    img.setRotation(0);
    img.setVisible(true);
    if (o.reel) img.setTintFill(0xffffff);
    else if (o.silhouette) img.setTintFill(SIL.c);
    else img.clearTint();
  }

  destroy() {
    this.img.destroy();
  }
}
