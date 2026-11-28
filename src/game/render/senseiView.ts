/**
 * Level 10, the sensei, on screen: the blood-moon grave field (its painting and its flooded stone, laid like the
 * ghost army's), and everyone in the last fight drawn from the supplied sheets (public/art/l10-*.webp, cut from
 * the user's sprite sheets, every cell anchored at the figure's feet):
 *   the sensei (his moves, his weapons, the Oni coming through him, the hybrid, and at the end the broken old man),
 *   KAGE's final form (the souls coming down into him, then his moves and his burning weapons), Aki at the left of
 *   the field living through it, and the thousand souls falling from the top of the screen.
 * In the lesson KAGE himself is the scene's own drawing; from the souls on, this view draws him (heroHidden).
 */
import Phaser from "phaser";
import { FIG } from "./figScale";
import { SENSEI, moveTiming, type FightState, type Fighter } from "../sim/fight";

interface Sheet { key: string; url: string; w: number; h: number; ax: number; ay: number; cols: number }
const sheet = (name: string, w: number, h: number, ax: number, ay: number, cols: number): Sheet => ({ key: `l10-${name}`, url: `art/l10-${name}-v1.webp`, w, h, ax, ay, cols });
const S_MOVES = sheet("sensei-moves", 188, 102, 120, 97, 8);
const S_ARMS = sheet("sensei-weapons", 223, 126, 137, 122, 7);
const S_BROKEN = sheet("sensei-broken", 211, 133, 113, 128, 8);
const AKI = sheet("aki", 178, 106, 90, 102, 8);
const K_FORM = sheet("final-transform-moves", 153, 130, 84, 126, 8);
const K_ARMS = sheet("final-weapons-b", 184, 132, 88, 127, 8);
const H_MOVES = sheet("hybrid-transform-moves", 157, 120, 85, 115, 8);
const H_ARMS = sheet("hybrid-weapons", 180, 131, 100, 126, 8);
const SOULS = sheet("souls", 101, 197, 50, 98, 8);
/** the hybrid breaking apart (as the Gravekeeper does): glowing cracks over his every frame, four stages */
const H_CRACKS = [1, 2, 3, 4].flatMap((i) => [sheet(`hybrid-transform-moves-cracks-${i}`, 157, 120, 85, 115, 8), sheet(`hybrid-weapons-cracks-${i}`, 180, 131, 100, 126, 8)]);
const SHEETS = [S_MOVES, S_ARMS, S_BROKEN, AKI, K_FORM, K_ARMS, H_MOVES, H_ARMS, SOULS, ...H_CRACKS];
export const L10_BG = { key: "l10-bg", url: "art/l10-bg-v1.webp", w: 2172, h: 724, horizon: 600, focusX: 900 };
export const L10_GROUND = { key: "l10-ground", url: "art/l10-ground-v1.webp", w: 2172, h: 724, top: 554 };

/** on-screen heights (world units): KAGE is 76 × FIG */
const KAGE_H = 76 * FIG;
/** (Level 10 draws KAGE and the sensei 15% larger than other levels: BIG) */
const BIG = 1.15;
const SEN_H = KAGE_H * 1.06 * BIG, FORM_H = KAGE_H * 1.3 * BIG, HYB_H = KAGE_H * 1.7 * BIG, AKI_H = KAGE_H * 0.86;
/** each sheet's own standing height (sheet pixels) → the scale that makes it its world height */
const sc = { sMoves: SEN_H / 92, sArms: SEN_H / 108, sBroken: SEN_H / 124, akiStand: AKI_H / 96, akiKneel: (AKI_H * 0.66) / 90, form: FORM_H / 93.6, formKneel: (KAGE_H * 0.78 * BIG) / 74.4, formRisen: FORM_H / 109.6, kArms: FORM_H / 110.4, hyb: HYB_H / 96, hybStart: SEN_H / 73.6, hybRisen: HYB_H / 108.8, hArms: HYB_H / 110.4 };
const ARM_ROW: Record<string, number> = { knives: 0, shuriken: 1, "chain-kunai": 2, "obsidian-shards": 3, naginata: 4, odachi: 5, kusarigama: 6 };

const lerp = (a: number, b: number, k: number) => a + (b - a) * Math.max(0, Math.min(1, k));
const pick = (first: number, count: number, k: number) => first + Math.max(0, Math.min(count - 1, Math.floor(k * count)));

interface Soul { x: number; y: number; vy: number; row: number; f: number; at: number; done: boolean; burst: number; tx: number; ty: number }

export class SenseiView {
  static load(scene: Phaser.Scene) {
    let any = false;
    for (const s of SHEETS) {
      if (scene.textures.exists(s.key)) continue;
      scene.load.spritesheet(s.key, s.url, { frameWidth: s.w, frameHeight: s.h });
      any = true;
    }
    for (const im of [L10_BG, L10_GROUND]) {
      if (scene.textures.exists(im.key)) continue;
      scene.load.image(im.key, im.url);
      any = true;
    }
    if (any) scene.load.start();
  }
  static ready(scene: Phaser.Scene) {
    return SHEETS.every((s) => scene.textures.exists(s.key)) && scene.textures.exists(L10_BG.key) && scene.textures.exists(L10_GROUND.key);
  }
  static free(scene: Phaser.Scene) {
    for (const k of [...SHEETS.map((s) => s.key), L10_BG.key, L10_GROUND.key]) if (scene.textures.exists(k)) scene.textures.remove(k);
  }

  private bg: Phaser.GameObjects.Image | null = null;
  private ground: Phaser.GameObjects.Image | null = null;
  private sen: Phaser.GameObjects.Sprite;
  private kage: Phaser.GameObjects.Sprite;
  private aki: Phaser.GameObjects.Sprite;
  private pin: Phaser.GameObjects.Sprite;
  private ripple: Phaser.GameObjects.Sprite;
  private cracks: Phaser.GameObjects.Sprite;
  private crackStage = 0;
  private crackFlash = 0;
  private g: Phaser.GameObjects.Graphics;
  /** the low mist off the water, in front of their feet (it ties them to the ground) */
  private mist: Phaser.GameObjects.Graphics;
  private souls: Soul[] = [];
  private soulImgs: Phaser.GameObjects.Sprite[] = [];
  private t = 0;
  /** the last frame of the fight (after it ends, the field holds as it was) */
  private last: FightState | null = null;
  private lastSeen = 0;
  /** KAGE's final form throwing: which weapon, since when */
  private kArm: { kind: string; t0: number } | null = null;
  private kProj = 0;
  /** the sensei's walk cycle and the time in his idle */
  private soulsT = 0;
  /** whether the scene's own KAGE should hide (this view draws him) */
  heroHidden = false;

  constructor(private scene: Phaser.Scene, private heroLayer: Phaser.GameObjects.Layer, private backLayer: Phaser.GameObjects.Layer, private worldLayer: Phaser.GameObjects.Layer) {
    this.g = scene.add.graphics().setDepth(-40);
    heroLayer.add(this.g);
    this.aki = scene.add.sprite(0, 0, AKI.key, 0).setVisible(false);
    this.pin = scene.add.sprite(0, 0, AKI.key, 60).setVisible(false);
    this.ripple = scene.add.sprite(0, 0, S_MOVES.key, 48).setVisible(false);
    this.sen = scene.add.sprite(0, 0, S_MOVES.key, 0).setVisible(false);
    this.kage = scene.add.sprite(0, 0, K_FORM.key, 0).setVisible(false);
    // (Aki and her hairpin behind the fighters; the sensei and the final form among them)
    heroLayer.addAt(this.aki, 0);
    heroLayer.addAt(this.pin, 1);
    heroLayer.add(this.ripple);
    heroLayer.add(this.sen);
    this.cracks = scene.add.sprite(0, 0, S_MOVES.key, 0).setVisible(false);
    heroLayer.add(this.cracks);
    heroLayer.add(this.kage);
    this.mist = scene.add.graphics();
    heroLayer.add(this.mist);
  }

  destroy() {
    for (const o of [this.bg, this.ground, this.sen, this.cracks, this.kage, this.aki, this.pin, this.ripple, this.g, this.mist, ...this.soulImgs]) o?.destroy();
    this.soulImgs = [];
  }

  /** the painting behind (its horizon on the line they stand on, the moon in view); the flooded stone under them */
  layout(o: { W: number; H: number; camX: number; camY: number; viewW: number; viewH: number; feetY: number }) {
    const sc0 = this.scene;
    if (!this.bg && sc0.textures.exists(L10_BG.key)) {
      this.bg = sc0.add.image(0, 0, L10_BG.key).setOrigin(L10_BG.focusX / L10_BG.w, L10_BG.horizon / L10_BG.h);
      this.backLayer.add(this.bg);
    }
    if (!this.ground && sc0.textures.exists(L10_GROUND.key)) {
      this.ground = sc0.add.image(0, 0, L10_GROUND.key).setOrigin(0.5, L10_GROUND.top / L10_GROUND.h).setDepth(-100);
      this.worldLayer.addAt(this.ground, 0);
    }
    if (this.bg) {
      // tall enough to reach the top of the screen from the ground line, wide enough for the screen
      const s = Math.max(o.feetY / L10_BG.horizon, o.W / Math.min(L10_BG.w, 2 * Math.min(L10_BG.focusX, L10_BG.w - L10_BG.focusX)), (o.H * 0.2 + o.feetY) / L10_BG.h);
      this.bg.setScale(s).setPosition(o.W / 2, o.feetY + 6);
    }
    if (this.ground) {
      const below = o.viewH * (1 - o.feetY / o.H) + 30;
      const s = Math.max((o.viewW * 1.25) / L10_GROUND.w, below / (L10_GROUND.h - L10_GROUND.top));
      this.ground.setScale(s).setPosition(o.camX, o.camY);
    }
  }

  /**
   * The hybrid cracking apart as the Oni is beaten out of him (as the Gravekeeper does): from the Oni's arrival at
   * 25% to the sensei's 5%, four stages of glowing cracks over his body, each breaking open with a flare, throbbing
   * quicker near the end.
   */
  private drawCracks(f: FightState, dt: number) {
    const sx = f.sx!, img = this.sen, c = this.cracks;
    const p = f.n.hp;
    const st = !sx.hybrid ? 0 : p <= 8 ? 4 : p <= 13 ? 3 : p <= 18 ? 2 : p <= 23 ? 1 : 0;
    if (st > this.crackStage) this.crackFlash = 1;
    this.crackStage = st;
    this.crackFlash = Math.max(0, this.crackFlash - dt * 2.2);
    const S = img.texture.key === H_MOVES.key ? "hybrid-transform-moves" : img.texture.key === H_ARMS.key ? "hybrid-weapons" : null;
    const key = S && st ? `l10-${S}-cracks-${st}` : null;
    if (!key || !img.visible || !this.scene.textures.exists(key)) {
      c.setVisible(false);
      return;
    }
    if (c.texture.key !== key) c.setTexture(key, img.frame.name);
    else c.setFrame(img.frame.name);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * (st >= 3 ? 5.2 : 3));
    const base = [0, 0.65, 0.8, 0.9, 1][st];
    c.setFlipX(img.flipX).setOrigin(img.originX, img.originY).setPosition(img.x, img.y).setScale(img.scaleX, img.scaleY)
      .setAlpha(Math.min(1, base * (0.75 + 0.25 * pulse) + 0.6 * this.crackFlash) * img.alpha)
      .setVisible(true);
    this.heroLayer.moveAbove(c, img);
  }

  private put(img: Phaser.GameObjects.Sprite, S: Sheet, frame: number, x: number, y: number, scale: number, face: number, asDrawn: 1 | -1) {
    if (img.texture.key !== S.key) img.setTexture(S.key, frame);
    else img.setFrame(frame);
    // (each sheet faces one way as drawn: mirrored only when the figure turns the other way)
    const flip = face !== asDrawn;
    img.setOrigin(flip ? 1 - S.ax / S.w : S.ax / S.w, S.ay / S.h).setScale(scale).setFlipX(flip).setPosition(x, y).setVisible(true).setAlpha(1).clearTint();
  }

  /**
   * One frame. f: the fight (null once it is over: the last one is held). gy: the ground's height at x.
   * camTop: the world y of the top of the screen (the souls fall from there).
   */
  update(fIn: FightState | null | undefined, gy: (x: number) => number, dt: number, camTop: number) {
    this.t += dt;
    const g = this.g;
    g.clear();
    let f = fIn ?? null;
    if (f) {
      this.last = f;
      this.lastSeen = this.t;
    } else f = this.last;
    // (Aki's run in slow motion: the drawings slow with it)
    if (f?.sx && f.sx.slow < 1) this.t -= dt * (1 - f.sx.slow);
    if (!f || !f.sx) {
      for (const o of [this.sen, this.kage, this.aki, this.pin, this.ripple]) o.setVisible(false);
      this.heroHidden = false;
      return;
    }
    const over = !fIn;
    const sx = f.sx, k = f.k, n = f.n;
    // their shadows on the water: soft, long toward the viewer's right (the moon is high on the left)
    const shadowAt = (x: number, w: number, lift: number) => {
      const s2 = Math.max(0.25, 1 - lift / 260), y = gy(x);
      g.fillStyle(0x0a0210, 0.42 * s2).fillEllipse(x + 10, y + 2, w * s2, 11 * s2);
      g.fillStyle(0x0a0210, 0.3 * s2).fillEllipse(x + 4, y + 1, w * 0.6 * s2, 7 * s2);
    };
    shadowAt(k.x, sx.form ? 92 : 70, k.air);
    if (!sx.hidden) shadowAt(n.x, sx.hybrid ? 140 : 76, n.air);
    shadowAt(sx.aki.x, sx.aki.state === "fallen" || sx.aki.state === "struck" ? 100 : 60, 0);
    // the mist: a band of moonlit haze over the water, thickest just below their feet, drifting
    {
      const m = this.mist, y0 = gy(k.x), x0 = Math.min(k.x, n.x, sx.aki.x) - 700, w = 1400 + Math.abs(n.x - sx.aki.x);
      m.clear();
      const drift = Math.sin(this.t * 0.4) * 0.04;
      m.fillGradientStyle(0x3a1030, 0x3a1030, 0x2a0a26, 0x2a0a26, 0, 0, 0.42 + drift, 0.42 - drift);
      m.fillRect(x0, y0 - 22, w, 30);
      m.fillGradientStyle(0x2a0a26, 0x2a0a26, 0x14040f, 0x14040f, 0.42 + drift, 0.42 - drift, 0.15, 0.15);
      m.fillRect(x0, y0 + 8, w, 60);
    }
    // ── Aki
    this.drawAki(f, gy);
    // ── the sensei
    this.drawSensei(f, gy, over);
    // (the surge: a moment of gold over him)
    if (sx.surge > 0 && this.sen.visible) this.sen.setTint(0xffe9a0);
    this.drawCracks(f, dt);
    // ── KAGE's final form (and the souls coming down into him)
    this.heroHidden = sx.stage === "rise" || sx.form === 1;
    if (this.heroHidden) this.drawKage(f, gy);
    else this.kage.setVisible(false);
    this.drawSouls(f, gy, dt, camTop);
    // ── effects: his shadow, the smoke where he will come out, the slam's fire on the ground, his thrown arms
    if (!sx.hidden && n.air > 4) {
      const s = Math.max(0.3, 1 - n.air / 300);
      g.fillStyle(0x000000, 0.35 * s).fillEllipse(n.x, gy(n.x) + 1, 90 * s, 12 * s);
    }
    if (n.state === "attack" && n.move === "tdive" && n.t < (n.su ?? 0.5)) {
      const k2 = n.t / (n.su ?? 0.5);
      g.fillStyle(0xd8261e, 0.2 + 0.3 * k2).fillEllipse(n.x, gy(n.x), 50 + 50 * k2, 10 + 6 * k2);
    }
    for (const q of f.projs) {
      if (q.kind === "wave") {
        const y = gy(q.x), d = Math.sign(q.vx);
        for (let i = 0; i < 4; i++) {
          const fl = 0.6 + 0.4 * Math.sin(this.t * 30 + i * 2);
          g.fillStyle([0xff3a18, 0xff8a2a, 0xffd25a, 0xfff0c0][i], 0.85).fillTriangle(q.x - d * (30 - i * 6), y, q.x + d * 10, y, q.x - d * (8 + i * 3), y - (46 - i * 9) * fl);
        }
        continue;
      }
      if (q.kind !== "sarm") continue;
      const y = gy(q.x) - q.y, c = Math.sign(q.vx) || -1, hot = sx.hybrid;
      if (q.arm === "shard") {
        g.fillStyle(hot ? 0xff5a1e : 0x9a6aff, 0.35).fillCircle(q.x, y, 16);
        g.fillStyle(0x15101c, 1).fillTriangle(q.x, y - 14, q.x - 7, y, q.x + 7, y).fillTriangle(q.x, y + 12, q.x - 7, y, q.x + 7, y);
        g.lineStyle(1.6, hot ? 0xffb050 : 0xd8c0ff, 0.9).strokeTriangle(q.x, y - 14, q.x - 7, y, q.x + 7, y);
      } else if (q.arm === "star") {
        const a = this.t * 28 + q.id;
        g.fillStyle(hot ? 0xff7a2a : 0xfff6e0, 0.3).fillCircle(q.x, y, 12);
        for (let j = 0; j < 4; j++) {
          const an = a + (j * Math.PI) / 2, co = Math.cos(an), si = Math.sin(an);
          g.fillStyle(hot ? 0x3a0a04 : 0x1a1d26, 1).fillTriangle(q.x + co * 10, y + si * 10, q.x - si * 3, y + co * 3, q.x + si * 3, y - co * 3);
        }
      } else {
        g.fillStyle(hot ? 0xff6a20 : 0xfff6e0, 0.4).fillEllipse(q.x - c * 10, y, 40, 12);
        g.fillStyle(0x0a0b10, 1).fillTriangle(q.x + c * 12, y, q.x - c * 2, y - 4, q.x - c * 2, y + 4);
        g.fillStyle(hot ? 0xffc070 : 0xeef3fa, 1).fillTriangle(q.x + c * 10, y, q.x, y - 2.4, q.x, y);
        g.lineStyle(3, 0x0a0b10, 1).lineBetween(q.x - c * 2, y, q.x - c * 11, y);
      }
    }
    // the rebirth: a gold ring off him as the souls in him surge him back to full
    if (sx.surge > 0) {
      const r = (1 - sx.surge) * 160, y = gy(n.x) - SEN_H * 0.5;
      g.lineStyle(6 * sx.surge, 0xffe07a, sx.surge).strokeCircle(n.x, y, 30 + r);
      g.fillStyle(0xfff2c0, 0.25 * sx.surge).fillCircle(n.x, y, 30 + r * 0.6);
    }
    void k;
    void over;
  }

  private drawAki(f: FightState, gy: (x: number) => number) {
    const a = f.sx!.aki, img = this.aki, n = f.n;
    const x = a.x, y = gy(x);
    const face = a.state === "run" ? 1 : n.x >= x ? 1 : -1;
    let fr = 0, s = sc.akiKneel;
    // her moments over what she is doing (a flinch, a gasp, a cry with a reaching hand, sobbing)
    const r = a.react;
    if (r && (a.state === "afraid" || a.state === "despair" || a.state === "stand")) {
      const k = a.rt;
      if (r === "flinch") fr = k < 0.15 ? 12 : 13;
      else if (r === "gasp") fr = k < 0.5 ? 11 : 12;
      else if (r === "cry") fr = k < 0.45 ? 18 : k < 0.9 ? 19 : 20;
      else fr = k < 0.9 ? 21 : 22;
      // (on her feet: the same moments, as the standing figure can give them)
      if (a.state === "stand") fr = r === "cry" ? 27 : 29;
      s = a.state === "stand" ? sc.akiStand : sc.akiKneel;
      this.put(img, AKI, fr, x, y + 2, s, face, 1);
      this.pin.setVisible(false);
      return;
    }
    switch (a.state) {
      case "sit":
        fr = Math.floor(this.t * 5) % 8;
        break;
      case "afraid":
        // her eyes open, she looks, leans in; then she watches, trembling
        fr = a.t < 1.3 ? pick(8, 3, a.t / 1.3) : [10, 10, 15, 10, 14, 15][Math.floor(this.t * 2.2) % 6];
        break;
      case "despair":
        // hands together, praying, in tears
        fr = [16, 16, 17, 17, 23, 17][Math.floor(this.t * 1.6) % 6];
        break;
      case "stand":
        // she gets up, and stands, fists at her chest
        fr = a.t < 0.55 ? pick(24, 4, a.t / 0.55) : 28 + (Math.floor(this.t * 4) % 4);
        s = a.t < 0.55 ? lerp(sc.akiKneel, sc.akiStand, a.t / 0.55) : sc.akiStand;
        break;
      case "rise":
        fr = pick(24, 4, a.t / 0.55);
        s = lerp(sc.akiKneel, sc.akiStand, a.t / 0.55);
        break;
      case "run":
        fr = 32 + (Math.floor(this.t * 14) % 8);
        s = sc.akiStand;
        break;
      case "shield":
        fr = a.t < 0.6 ? pick(40, 6, a.t / 0.6) : 46 + (Math.floor(this.t * 3) % 2);
        s = sc.akiStand;
        break;
      case "struck":
        fr = pick(48, 8, a.t / 0.6);
        s = sc.akiStand;
        break;
      case "fallen":
        fr = a.t < 0.6 ? pick(56, 4, a.t / 0.6) : 59;
        s = sc.akiStand;
        break;
    }
    this.put(img, AKI, fr, x, y + 2, s, face, 1);
    // the hairpin, knocked loose: it falls beside her and lies there
    if (a.state === "struck" || a.state === "fallen") {
      const since = a.state === "struck" ? a.t : 0.6 + a.t;
      const k = Math.min(1, since / 0.6);
      const px = x + face * (22 + 30 * k), py = y - 60 * (1 - k) * (1 - k);
      this.put(this.pin, AKI, k < 1 ? pick(60, 3, k) : 63, px, py + 2, sc.akiStand * 0.32, face, 1);
    } else this.pin.setVisible(false);
  }

  private drawSensei(f: FightState, gy: (x: number) => number, over: boolean) {
    const sx = f.sx!, n = f.n, img = this.sen;
    const x = n.x, y = gy(x) - n.air, face = n.face;
    this.ripple.setVisible(false);
    const T = n.move ? moveTiming(f, n, n.move) : null;
    const span = T ? T.su + T.ac + T.rc : 1;
    const ph = (fr: Fighter) => {
      // wind-up, active, recovery → 0…1 across a move's drawings, weighted to the strike
      if (!T) return 0;
      if (fr.t < T.su) return (fr.t / Math.max(0.01, T.su)) * 0.4;
      if (fr.t < T.su + T.ac) return 0.4 + ((fr.t - T.su) / Math.max(0.01, T.ac)) * 0.25;
      return 0.65 + ((fr.t - T.su - T.ac) / Math.max(0.01, T.rc)) * 0.35;
    };
    void span;
    // the end: the Oni tears out of him, he can't vanish, he begs; then he kneels
    if (sx.stage === "broken" || over) {
      const st = over ? 99 : sx.st;
      if (st < 1.3) return this.put(img, H_MOVES, pick(58, 6, st / 1.3), x, y, lerp(sc.hybRisen, sc.hybStart, st / 1.3), face, -1);
      if (st < 3.4) return this.put(img, S_BROKEN, pick(8, 8, (st - 1.3) / 2.1), x, y, sc.sBroken, face, -1);
      if (st < SENSEI.brokenEnd + 0.5) return this.put(img, S_BROKEN, 24 + (Math.floor((st - 3.4) * 5) % 8), x, y, sc.sBroken, face, -1);
      return this.put(img, S_BROKEN, 32 + (Math.floor(this.t * 4) % 8), x, y, sc.sBroken, face, -1);
    }
    // the Oni coming through him
    if (sx.stage === "oni") {
      const k = sx.st / SENSEI.oni;
      return this.put(img, H_MOVES, pick(0, 16, k), x, y, lerp(sc.hybStart, sc.hybRisen, k), face, -1);
    }
    // gone into smoke: nothing of him; where he will come out, the smoke gathering
    if (sx.hidden) {
      img.setVisible(false);
      const k = T ? Math.min(1, (n.t - T.su) / Math.max(0.01, T.ac)) : 0;
      this.put(this.ripple, sx.hybrid ? H_MOVES : S_MOVES, sx.hybrid ? 53 : 48, x, gy(x) - n.air, (sx.hybrid ? sc.hyb : sc.sMoves) * (0.7 + 0.3 * k), face, -1);
      this.ripple.setAlpha(0.25 + 0.6 * k);
      return;
    }
    const H = sx.hybrid;
    const M = H ? H_MOVES : S_MOVES, ms = H ? sc.hyb : sc.sMoves;
    const st = n.state, m = n.move;
    // his weapon in his hands (mirrored, or his own): its row
    if (st === "attack" && sx.arm && m && (m === "sthrow" || m === "schain" || m === "knagi" || m === "kodachi")) {
      const A = H ? H_ARMS : S_ARMS;
      const cols = A.cols;
      const row = ARM_ROW[sx.arm] ?? 0;
      return this.put(img, A, row * cols + Math.min(cols - 1, Math.floor(ph(n) * cols)), x, y, H ? sc.hArms : sc.sArms, face, -1);
    }
    if (st === "attack" && m === "tport") {
      // into black smoke
      const k = T ? n.t / Math.max(0.01, T.su) : 0;
      return this.put(img, M, H ? pick(52, 2, k) : pick(40, 8, k), x, y, ms, face, -1);
    }
    if (st === "attack" && (m === "tcut" || m === "tdive")) {
      const p = ph(n);
      if (H) return this.put(img, M, p < 0.4 ? pick(54, 2, p / 0.4) : p < 0.65 ? 50 : 51, x, y, ms, face, -1);
      return this.put(img, M, p < 0.4 ? pick(48, 3, p / 0.4) : p < 0.65 ? pick(51, 2, (p - 0.4) / 0.25) : pick(53, 3, (p - 0.65) / 0.35), x, y, ms, face, -1);
    }
    if (st === "attack" && m === "sfinal") {
      // his blade raised over the fallen KAGE; it comes down on Aki
      const a = sx.aki;
      const fr = a.state === "struck" || a.state === "fallen" ? (a.t < 0.15 ? 51 : a.t < 0.35 ? 52 : 53) : 50;
      return this.put(img, S_MOVES, fr, x, y, ms, face, -1);
    }
    if (st === "attack" && H && (m === "hslam" || m === "hfire" || m === "hgrab")) {
      const p = ph(n);
      const fr = m === "hslam" ? pick(32, 8, p) : m === "hfire" ? pick(40, 8, p) : pick(48, 4, p);
      return this.put(img, M, fr, x, y, ms, face, -1);
    }
    if (st === "attack") {
      // the cut (KAGE's own, mirrored; or his own)
      const p = ph(n);
      if (H) return this.put(img, M, pick(48, 4, p), x, y, ms, face, -1);
      return this.put(img, M, pick(16, 8, p), x, y, ms, face, -1);
    }
    if (st === "jump" && !H) {
      const fr = n.air < 14 ? 24 : n.vy < 0 ? pick(25, 3, 1 - (-n.vy) / 760) : pick(28, 3, Math.min(1, n.vy / 700));
      return this.put(img, M, fr, x, y, ms, face, -1);
    }
    if (st === "dash" && !H) return this.put(img, M, pick(32, 4, n.t / 0.2), x, y, ms, face, -1);
    if (st === "hit" || st === "down" || st === "getup") {
      if (sx.stage === "rise") return this.put(img, M, 56 + (Math.floor(this.t * 3) % 3), x, y, ms, face, -1);
      return this.put(img, M, H ? 56 + (Math.floor(this.t * 6) % 2) : pick(56, 3, n.t / 0.4), x, y, ms, face, -1);
    }
    if (st === "walk") return this.put(img, M, (H ? 24 : 8) + (Math.floor(n.walked / (H ? 22 : 15)) % 8), x, y, ms, face, -1);
    const fr = (H ? 16 : 0) + (Math.floor(this.t * 6) % 8);
    this.put(img, M, fr, x, y, ms, face, -1);
  }

  private drawKage(f: FightState, gy: (x: number) => number) {
    const sx = f.sx!, k = f.k, img = this.kage;
    const x = k.x, y = gy(x) - k.air, face = k.face;
    if (sx.stage === "rise") {
      // the souls into him (kneeling, screaming, lit), then rising and growing
      const u = Math.min(1, sx.st / (SENSEI.rise - 0.5));
      const fr = pick(0, 16, u);
      const s = fr < 8 ? sc.formKneel : lerp(sc.formKneel, sc.formRisen, (fr - 8) / 7);
      return this.put(img, K_FORM, fr, x, y, s, face, 1);
    }
    // his throws: the burning weapons' rows
    for (const q of f.projs) {
      if (q.owner !== "k" || q.id <= this.kProj) continue;
      this.kProj = q.id;
      const kind = q.kind === "kknife" ? "knives" : q.kind === "kstar" ? "shuriken" : q.kind === "kshard" ? "obsidian-shards" : null;
      if (kind) this.kArm = { kind, t0: this.t };
    }
    const T = k.move ? moveTiming(f, k, k.move) : null;
    const p = T ? Math.min(0.999, k.t / Math.max(0.05, T.su + T.ac + T.rc)) : 0;
    if (k.state === "attack" && (k.move === "chain" || k.move === "knagi" || k.move === "kodachi")) {
      const kind = k.move === "chain" ? (f.heavyChain ? "kusarigama" : "chain-kunai") : k.move === "knagi" ? "naginata" : "odachi";
      return this.put(img, K_ARMS, ARM_ROW[kind] * 8 + Math.floor(p * 8), x, y, sc.kArms, face, 1);
    }
    if (this.kArm && this.t - this.kArm.t0 < 0.45 && k.state !== "attack" && k.state !== "hit") {
      return this.put(img, K_ARMS, ARM_ROW[this.kArm.kind] * 8 + Math.min(7, Math.floor(((this.t - this.kArm.t0) / 0.45) * 8)), x, y, sc.kArms, face, 1);
    }
    if (k.state === "attack" && k.move === "jslash") return this.put(img, K_FORM, 44 + Math.min(2, Math.floor(p * 3)), x, y, sc.form, face, 1);
    if (k.state === "attack") return this.put(img, K_FORM, pick(32, 8, p), x, y, sc.form, face, 1);
    if (k.state === "dash" && k.flip) return this.put(img, K_FORM, pick(41, 6, k.t / 0.62), x, y, sc.form, face, 1);
    if (k.state === "dash") return this.put(img, K_FORM, pick(48, 4, k.t / 0.2), x, y, sc.form, face, 1);
    if (k.state === "jump") return this.put(img, K_FORM, k.air < 14 ? 40 : k.vy < 0 ? 42 : 46, x, y, sc.form, face, 1);
    if (k.state === "hit" || k.state === "down") return this.put(img, K_FORM, 56 + (k.t < 0.15 ? 0 : 1), x, y, sc.form, face, 1);
    if (k.state === "walk") return this.put(img, K_FORM, 24 + (Math.floor(k.walked / 16) % 8), x, y, sc.form, face, 1);
    this.put(img, K_FORM, 16 + (Math.floor(this.t * 7) % 8), x, y, sc.form, face, 1);
  }

  /** the thousand souls: down out of the sky into him while he rises */
  private drawSouls(f: FightState, gy: (x: number) => number, dt: number, camTop: number) {
    const sx = f.sx!, k = f.k;
    const kx = k.x, ky = gy(kx) - KAGE_H * 0.55;
    if (sx.stage === "rise" && sx.st < SENSEI.rise - 0.6) {
      this.soulsT += dt;
      // more and more of them, then a flood
      const rate = sx.st < 0.6 ? 0 : 10 + 50 * Math.min(1, sx.st / 3);
      while (this.soulsT > 1 / rate && this.souls.length < 70) {
        this.soulsT -= 1 / rate;
        const spread = 260 * Math.random() - 130;
        this.souls.push({ x: kx + spread * 2.2, y: camTop - 40 - Math.random() * 80, vy: 900 + Math.random() * 500, row: Math.random() < 0.5 ? 0 : 1, f: Math.floor(Math.random() * 8), at: this.t, done: false, burst: 0, tx: kx + spread * 0.12, ty: ky + (Math.random() - 0.5) * 30 });
      }
      if (rate === 0) this.soulsT = 0;
    }
    let i = 0;
    for (const s of this.souls) {
      let img = this.soulImgs[i];
      if (!img) {
        img = this.scene.add.sprite(0, 0, SOULS.key, 0).setBlendMode(Phaser.BlendModes.ADD);
        this.heroLayer.add(img);
        this.soulImgs[i] = img;
      }
      i++;
      if (!s.done) {
        // straight down, bending in to him
        const k2 = Math.min(1, (s.y - (s.ty - 900)) / 900);
        s.y += s.vy * dt;
        s.x += (s.tx - s.x) * Math.min(1, dt * 2.5 * Math.max(0.2, k2));
        if (s.y >= s.ty) {
          s.done = true;
          s.burst = 0;
          s.x = s.tx;
          s.y = s.ty;
        }
        const fr = s.row === 0 ? s.f : 8 + ((s.f + Math.floor(this.t * 10)) % 8);
        img.setTexture(SOULS.key, s.row === 0 ? (s.f + Math.floor(this.t * 12)) % 8 : fr).setPosition(s.x, s.y).setOrigin(0.5, 0.75).setScale(0.62).setVisible(true).setAlpha(0.95);
      } else {
        s.burst += dt;
        const fr = 16 + Math.min(5, Math.floor((s.burst / 0.45) * 6));
        img.setTexture(SOULS.key, fr).setPosition(s.x, s.y).setOrigin(0.5).setScale(0.7).setVisible(s.burst < 0.45).setAlpha(1);
      }
    }
    this.souls = this.souls.filter((s) => !s.done || s.burst < 0.45);
    for (let j = this.souls.length; j < this.soulImgs.length; j++) this.soulImgs[j].setVisible(false);
    // (the burst sprites were matched by index: re-pair them next frame)
  }
}
