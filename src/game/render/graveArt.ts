/**
 * Level 9's Gravekeeper and the dead he calls up, drawn from the supplied sheet (cut out of its backdrop and laid
 * on even grids, every figure facing LEFT):
 *  - public/art/gravekeeper-v3.webp, 6 × 6 cells of 270 × 192 anchored at (145, 184), the soles of his feet:
 *      0-5 breathing · 6-8 drifting in · 9-11 backing off · 12-17 the slam (crouch, club up, peak, down, impact,
 *      recover) · 18-21 the sweep (wind, swing, through, recover) · 22-23 the thrust · 24-25 the quake ·
 *      26-28 the summoning · 29 the roar · 30 struck · 31 jolted · 32-35 dying, cracking, ash
 *  - public/art/grave-ghost-v1.webp, cells 220 × 180 anchored at (110, 172), the feet:
 *      0 hunched · 1-3, 5-7 running · 4 standing · 8 lunge · 9 the cut · 10 follow-through · 11 hit ·
 *      12 collapsed in ghost-fire · 13 burning away
 *  - public/art/grave-fx-v1.webp, cells 240 × 180: 0-1 the ground breaking open · 2 the impact · 3 rubble ·
 *      4-5 ghost-fire · 6 an arc · 7 the red seal (anchored at the bottom, the arc and the seal at the middle)
 */
import Phaser from "phaser";
import type { BossState } from "../sim/boss";
import { GRAVE, MOVES, moveTiming, type FightState, type FMinion } from "../sim/fight";
import { FIG } from "./figScale";
import { SIL } from "./silTone";

export const GRAVE_ART = { key: "gravekeeper", url: "art/gravekeeper-v3.webp", w: 270, h: 192, ax: 145, ay: 184, height: 164 };
export const GHOST_ART = { key: "grave-ghost", url: "art/grave-ghost-v1.webp", w: 220, h: 180, ax: 110, ay: 172, height: 150 };
export const GFX_ART = { key: "grave-fx", url: "art/grave-fx-v1.webp", w: 240, h: 180 };
/** how tall he stands on screen (world units): a good two heads over KAGE */
const BOSS_H = 215 * FIG;
const GHOST_H = 80 * FIG;

/**
 * His walk (public/art/gravekeeper-walk-v1.webp): the same 270 × 192 cells and anchor as his main sheet.
 * Forward 0-5: left foot down, weight on it, right foot passing, right foot down, weight on it, left passing;
 * backing off 6-11 the same way. Listed from each cycle's first footfall (the weight landing).
 */
/** his eyes (and the fire in his mouth) for each drawing of both sheets: a red glow laid over the cyan, same cells */
export const GRAVE_EYES = { key: "gravekeeper-eyes", url: "art/gravekeeper-eyes-v2.webp", walkKey: "gravekeeper-walk-eyes", walkUrl: "art/gravekeeper-walk-eyes-v2.webp" };
export const GRAVE_WALK = { key: "gravekeeper-walk", url: "art/gravekeeper-walk-v1.webp", w: 270, h: 192, fwd: [1, 2, 3, 4, 5, 0], back: [7, 8, 9, 10, 11, 6] };
/**
 * His arena's ground (public/art/grave-ground-v2.webp, 1205 × 1306): a purple fog bank (transparent above it,
 * fading in) over a plateau of cut stone with a shallow pool; everyone stands on the line at y = `top`.
 */
export const GRAVE_GROUND = { key: "grave-ground", url: "art/grave-ground-v2.webp", w: 1205, h: 1306, top: 1000, under: 0x441a2c };
/**
 * The club's scars in the stone (4 × 3 cells: rows slam crater, sweep gouge, quake fissure; columns cooling from
 * ember-lit to weathered). `oy`: where the scar's floor sits in its cell, per row.
 */
export const GRAVE_SCARS = { key: "grave-scars", url: "art/grave-scars-v1.webp", w: 334, h: 162, oy: [0.67, 0.71, 0.6] };
/**
 * The souls' light breaking through him: one sheet per stage, baked frame for frame over his poses (frames 0–35
 * his main sheet, 36–47 his walk), already clipped to his body; drawn over him, additive.
 */
export const GRAVE_CRACKS = { key: (i: number) => `grave-cracks-${i}`, url: (i: number) => `art/grave-cracks-${i}-v3.webp`, walk: 36 };
export function loadGraveArt(scene: Phaser.Scene) {
  let any = false;
  if (!scene.textures.exists("grave-hits")) {
    scene.load.spritesheet("grave-hits", "art/grave-hits-v1.webp", { frameWidth: 256, frameHeight: 256 });
    any = true;
  }
  if (!scene.textures.exists(GRAVE_SCARS.key)) {
    scene.load.spritesheet(GRAVE_SCARS.key, GRAVE_SCARS.url, { frameWidth: GRAVE_SCARS.w, frameHeight: GRAVE_SCARS.h });
    any = true;
  }
  for (let i = 1; i <= 4; i++) if (!scene.textures.exists(GRAVE_CRACKS.key(i))) {
    scene.load.spritesheet(GRAVE_CRACKS.key(i), GRAVE_CRACKS.url(i), { frameWidth: GRAVE_ART.w, frameHeight: GRAVE_ART.h });
    any = true;
  }
  if (!scene.textures.exists(GRAVE_GROUND.key)) {
    scene.load.image(GRAVE_GROUND.key, GRAVE_GROUND.url);
    any = true;
  }
  for (const A of [GRAVE_ART, GHOST_ART, GFX_ART, GRAVE_WALK]) if (!scene.textures.exists(A.key)) {
    scene.load.spritesheet(A.key, A.url, { frameWidth: A.w, frameHeight: A.h });
    any = true;
  }
  if (any) scene.load.start();
}

/** the boss himself (the scene's boss sprite for this fight): his poses from the fight's state */
export class GraveSprite {
  /** the stride's plant: his weight settling down (sheet pixels) */
  private sink = 0;
  /** a frame of his walk sheet this update (-1: his main sheet) */
  private walkFrame = -1;
  readonly img: Phaser.GameObjects.Sprite;
  /** (what the scene reads off a boss sprite: his drawn height, and a strike to smear: none, the sheet draws its own) */
  readonly art = { world: BOSS_H / FIG };
  strike: null = null;
  private t = 0;
  private deadT = 0;
  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    const A = GRAVE_ART;
    this.img = scene.add.sprite(0, 0, A.key, 0).setOrigin(A.ax / A.w, A.ay / A.h).setScale(BOSS_H / A.height);
    layer.addAt(this.img, 0);
    // (the crimson aura and red eyes were tried and taken out)
    this.eyes = scene.add.sprite(0, 0, GRAVE_EYES.key, 0).setVisible(false);
    layer.addAt(this.eyes, layer.getIndex(this.img) + 1);
    // the cracks: drawn over him, frame for frame
    this.cracks = scene.add.sprite(0, 0, A.key, 0).setVisible(false);
    layer.addAt(this.cracks, layer.getIndex(this.img) + 1);
  }
  private cracks: Phaser.GameObjects.Sprite;
  /** 0 none, 1…3 a stage per quarter of his life gone, 4 as he dies */
  private crackStage = 0;
  /** the flare as a new stage breaks open */
  private crackFlash = 0;
  /** how broken he is: his life left (0…1) and whether he is dying */
  setDamage(life: number, dead: boolean) {
    const st = dead ? 4 : life <= 0.25 ? 3 : life <= 0.5 ? 2 : life <= 0.75 ? 1 : 0;
    if (st > this.crackStage) this.crackFlash = 1;
    this.crackStage = st;
  }
  private drawCracks(dt: number, fade: number, silhouette: boolean) {
    const c = this.cracks, img = this.img;
    this.crackFlash = Math.max(0, this.crackFlash - dt * 2.2);
    const key = GRAVE_CRACKS.key(Math.max(1, this.crackStage));
    if (this.crackStage === 0 || !img.visible || silhouette || fade >= 1 || !img.scene.textures.exists(key)) {
      c.setVisible(false);
      return;
    }
    const fr = Number(img.frame.name) + (img.texture.key === GRAVE_WALK.key ? GRAVE_CRACKS.walk : 0);
    if (c.texture.key !== key) c.setTexture(key, fr);
    else c.setFrame(fr);
    // a slow throb, quicker as he nears his end; a flare as each new stage breaks open
    const pulse = 0.5 + 0.5 * Math.sin(this.t * (this.crackStage >= 3 ? 5.2 : 3));
    const base = [0, 0.65, 0.8, 0.9, 1][this.crackStage];
    c.setFlipX(img.flipX).setOrigin(img.originX, img.originY).setPosition(img.x, img.y).setScale(img.scaleX)
      .setAlpha(Math.min(1, (base * (0.75 + 0.25 * pulse) + 0.6 * this.crackFlash) * (1 - fade)))
      .setVisible(true);
  }
  private aura: Phaser.FX.Glow | null = null;
  private eyeGlow: Phaser.FX.Glow | null = null;
  private eyes: Phaser.GameObjects.Sprite;
  /** 0…1: how hot his eyes burn (up when he shouts or swings) */
  private heat = 0;
  private wantHeat = 0;
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(GRAVE_ART.key);
  }
  /** before the fight (he waits floating in the road): the roar as KAGE arrives, then his breathing */
  update(b: BossState, x: number, y: number, o: { dt: number; reel: boolean; silhouette: boolean }) {
    this.t += o.dt;
    this.walkFrame = -1;
    let f = this.breath();
    if (b.mode === "enter" && b.t > 1.4 && b.t < 3.2) f = 29;
    // (beaten: his death was drawn in the fight; after it he is ash)
    if (b.mode === "defeat" || this.deadT > 0) {
      this.img.setVisible(false);
      return;
    }
    this.wantHeat = f === 29 ? 1 : 0;
    this.draw(f, x, y, b.facing > 0 ? 1 : -1, o, 0);
    this.img.setVisible(!b.hidden && b.mode !== "gone");
  }
  /** his idle: a slow, heavy breath (six frames, there and back round again) */
  private breath() {
    return Math.floor(this.t * 6) % 6;
  }
  private dying() {
    const d = this.deadT;
    return d < 0.35 ? 31 : d < 0.8 ? 32 : d < 1.3 ? 33 : d < 1.9 ? 34 : 35;
  }
  private fade() {
    return Math.max(0, Math.min(1, (this.deadT - 2.2) / 1.2));
  }
  updateFight(v: { state: string; move: string | null; t: number; dur: number; su?: number; ac?: number; face: 1 | -1; back?: boolean; vx?: number; walked?: number }, x: number, y: number, o: { dt: number; reel: boolean; silhouette: boolean }) {
    this.t += o.dt;
    let f = this.breath(), fade = 0;
    this.sink = 0;
    this.walkFrame = -1;
    const su = v.su ?? 0.5, ac = v.ac ?? 0.1;
    if (v.state === "attack" && v.move) {
      const t = v.t, end = v.dur;
      switch (v.move) {
        case "gslam":
          // the crouch, the club climbing over his head, held at the top; down in a smear; the impact; dragged back up
          f = t < su * 0.3 ? 12 : t < su * 0.62 ? 13 : t < su ? 14 : t < su + ac * 0.6 ? 15 : t < su + ac + 0.32 ? 16 : t < end - 0.12 ? 17 : 0;
          break;
        case "gsweep":
          f = t < su ? 18 : t < su + ac * 0.6 ? 19 : t < su + ac + 0.28 ? 20 : t < end - 0.1 ? 21 : 0;
          break;
        case "gthrust":
          f = t < su ? 22 : t < su + ac + 0.3 ? 23 : t < end - 0.12 ? 22 : 0;
          break;
        case "gquake":
          f = t < su * 0.25 ? 12 : t < su ? 24 : t < su + ac + 0.45 ? 25 : t < end - 0.15 ? 17 : 0;
          break;
        case "gfire":
          // the palm lit and drawn back, then thrown open towards him as the fire leaves it
          f = t < su ? 26 : t < su + ac + 0.32 ? 24 : 0;
          break;
        case "gsummon":
          // the hand lit, both arms up, driven down into the ground; and the roar as they climb out
          f = t < su * 0.4 ? 26 : t < su * 0.8 ? 27 : t < su + ac + 0.25 ? 28 : t < end - 0.1 ? 29 : 0;
          break;
      }
    } else if (v.state === "walk") {
      // the stride by the ground covered (lift, swing, plant), so his feet never slide; the plant settles
      // his weight down into it
      // two strides to a cycle, each starting as the weight lands on a foot (the stomp)
      const u = ((v.walked ?? 0) / (2 * GRAVE.stride)) % 1;
      const i = Math.min(5, Math.floor(u * 6));
      if (this.img.scene.textures.exists(GRAVE_WALK.key)) {
        this.walkFrame = (v.back ? GRAVE_WALK.back : GRAVE_WALK.fwd)[i];
      } else {
        const us = ((v.walked ?? 0) / GRAVE.stride) % 1;
        f = (v.back ? 9 : 6) + Math.min(2, Math.floor(us * 3));
        this.sink = us > 0.8 ? Math.sin(((us - 0.8) / 0.2) * Math.PI) * 5 : 0;
      }
    } else if (v.state === "dazed" || v.state === "hit") f = 31;
    else if (v.state === "win") f = 29;
    else if (v.state === "dead") {
      this.deadT = Math.max(this.deadT, v.t);
      f = this.dying();
      fade = this.fade();
    } else if (o.reel) f = 30;
    this.wantHeat = v.state === "attack" || f === 29 ? 1 : 0;
    this.draw(f, x, y, v.face, o, fade);
  }
  private draw(f: number, x: number, y: number, face: 1 | -1, o: { reel: boolean; silhouette: boolean }, fade: number) {
    const img = this.img, A = GRAVE_ART;
    const s = BOSS_H / A.height;
    // (he stands on his own feet now: the breathing is drawn, nothing bobs)
    const bob = 0;
    if (this.walkFrame >= 0) {
      if (img.texture.key !== GRAVE_WALK.key) img.setTexture(GRAVE_WALK.key, this.walkFrame);
      else img.setFrame(this.walkFrame);
    } else if (img.texture.key !== A.key) img.setTexture(A.key, f);
    else img.setFrame(f);
    img.setFlipX(face > 0).setOrigin((face > 0 ? A.w - A.ax : A.ax) / A.w, A.ay / A.h);
    img.setPosition(x, y + bob + this.sink * (BOSS_H / A.height)).setScale(s).setAlpha(1 - fade).setVisible(true);
    // (struck: a pale flush, not a white-out — he is half the screen)
    if (o.reel) img.setTint(0xffc8d0);
    else if (o.silhouette) img.setTintFill(SIL.c);
    else img.clearTint();
    // the eyes: a slow red pulse, flaring when he shouts or swings
    this.heat += (this.wantHeat - this.heat) * Math.min(1, 0.12);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 3.4);
    const ek = this.walkFrame >= 0 ? GRAVE_EYES.walkKey : GRAVE_EYES.key, ef = this.walkFrame >= 0 ? this.walkFrame : f;
    const live = false && !o.silhouette && fade < 1 && img.scene.textures.exists(ek) && img.visible;
    if (live) {
      if (this.eyes.texture.key !== ek) this.eyes.setTexture(ek, ef);
      else this.eyes.setFrame(ef);
      const ea = Math.min(1, (0.35 + 0.65 * pulse) * (1 - this.heat) + this.heat) * (1 - fade);
      this.eyes.setFlipX(img.flipX).setOrigin(img.originX, img.originY).setPosition(img.x, img.y).setScale(img.scaleX).setAlpha(ea).setVisible(true);
      // (twice over when he burns hottest: the glow blooms past the eye)
      // (hot: the core burns towards white-orange)
      this.eyes.setTint(this.heat > 0.5 ? 0xffffff : 0xff9a8a);
    } else this.eyes.setVisible(false);
    this.drawCracks(1 / 60, fade, o.silhouette);
    if (this.eyeGlow) this.eyeGlow.outerStrength = (0.9 + 1.1 * pulse) * (1 - this.heat) + (2.6 + 0.8 * pulse) * this.heat;
    if (this.aura) {
      this.aura.outerStrength = o.silhouette ? 0 : (2.4 + 1.2 * pulse + 2.6 * this.heat) * (1 - fade);
      this.aura.color = this.heat > 0.4 ? 0xff3a20 : 0xc02a4a;
    }
  }
  destroy() {
    this.cracks.destroy();
    this.eyes.destroy();
    this.img.destroy();
  }
}

/**
 * Everything else of his fight: the dead (each its own sprite, made as it rises and let go once it has burned
 * away), the ground breaking where they rise, the slam's impact, the quake's wave of ghost-fire, and the glow in
 * his summoning hand. Pooled images, hidden each frame and shown again as needed.
 */
export class GraveField {
  private ghosts = new Map<number, Phaser.GameObjects.Sprite>();
  private fx: Phaser.GameObjects.Sprite[] = [];
  private used = 0;
  /** the impacts still burning: where and since when */
  private impacts: { x: number; t: number; big: boolean }[] = [];
  private lastQuake = 0;
  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Layer) {}
  static ready(scene: Phaser.Scene) {
    return scene.textures.exists(GHOST_ART.key) && scene.textures.exists(GFX_ART.key);
  }
  /** a blow landed on the ground (the slam's club, the quake): the burst and the rubble */
  impact(x: number, big: boolean, now: number) {
    this.impacts.push({ x, t: now, big });
  }
  private sprite(frame: number) {
    let s = this.fx[this.used];
    if (!s) {
      s = this.scene.add.sprite(0, 0, GFX_ART.key, 0);
      this.layer.add(s);
      this.fx.push(s);
    }
    this.used++;
    return s.setFrame(frame).setVisible(true).setAlpha(1).setRotation(0).setFlipX(false).setTint(0xffffff);
  }
  /** an effect standing on the ground at x (scaled to `h` world units tall) */
  private ground(frame: number, x: number, gy: number, h: number, a = 1, flip = false) {
    const s = this.sprite(frame);
    s.setOrigin(0.5, 174 / 180).setScale(h / 150).setPosition(x, gy + 4).setAlpha(a).setFlipX(flip);
    return s;
  }
  update(f: FightState | null, bossX: number, gy: (x: number) => number, t: number, o: { silhouette: boolean }) {
    for (const s of this.fx) s.setVisible(false);
    this.used = 0;
    if (!f) {
      for (const g of this.ghosts.values()) g.destroy();
      this.ghosts.clear();
      return;
    }
    const n = f.n;
    // ── his summoning hand: a cold light gathering in his raised palm
    if (n.state === "attack" && n.move === "gsummon") {
      const T = moveTiming(f, n, "gsummon");
      const k = Math.min(1, n.t / T.su);
      const hx = n.x + n.face * 95 * (BOSS_H / 255), hy = gy(n.x) - BOSS_H * 0.78;
      const fl = this.sprite(4 + (Math.floor(t * 12) % 2));
      fl.setOrigin(0.5, 0.6).setScale(0.25 + 0.35 * k).setPosition(hx, hy).setAlpha(0.5 + 0.5 * k);
      // the red seal under the field while he calls
      const seal = this.sprite(7);
      seal.setOrigin(0.5).setPosition(n.x, gy(n.x) + 2).setScale(0.9 + 0.3 * k, 0.22).setAlpha(0.35 * k).setRotation(0);
    }
    // ── ghost-fire gathering in his palm as he winds up the throw
    if (n.state === "attack" && n.move === "gfire") {
      const T = moveTiming(f, n, "gfire");
      if (n.t < T.su + 0.1) {
        const k = Math.min(1, n.t / T.su);
        const hx = n.x + n.face * 70 * (BOSS_H / 255), hy = gy(n.x) - BOSS_H * 0.62;
        const fl = this.sprite(4 + (Math.floor(t * 14) % 2));
        fl.setOrigin(0.5, 0.6).setScale(0.18 + 0.32 * k).setPosition(hx, hy).setAlpha(0.6 + 0.4 * k);
      }
    }
    // ── the bolts of ghost-fire: a flame laid on its side, its tail streaming back, and a cold glow round it
    for (const q of f.projs) if (q.kind === "gfire" && !q.hit) {
      const y = gy(q.x) - q.y, dir = q.vx > 0 ? 1 : -1;
      const glow = this.sprite(4 + (Math.floor(t * 18 + q.id) % 2));
      glow.setOrigin(0.5, 0.72).setScale(1.25, 0.95).setRotation(-dir * Math.PI / 2).setPosition(q.x, y).setAlpha(0.5);
      const core = this.sprite(4 + (Math.floor(t * 18 + q.id + 1) % 2));
      core.setOrigin(0.5, 0.72).setScale(0.8, 0.62).setRotation(-dir * Math.PI / 2).setPosition(q.x, y).setTint(0xe8ffff);
    }
    // ── the quake: each new wave sets off its burst under him
    for (const q of f.projs) if (q.kind === "wave" && q.t < 0.03 && f.pt - this.lastQuake > 0.3) {
      this.lastQuake = f.pt;
      this.impact(n.x + n.face * 40, true, f.pt);
    }
    // the slam's club meets the ground
    if (n.state === "attack" && n.move === "gslam") {
      const T = moveTiming(f, n, "gslam");
      if (n.t >= T.su && n.t < T.su + 0.03 && !this.impacts.some((i) => f.pt - i.t < 0.2)) this.impact(n.x + n.face * MOVES.gslam.reach * 0.8, false, f.pt);
    }
    this.impacts = this.impacts.filter((i) => f.pt - i.t < 0.6);
    for (const i of this.impacts) {
      const k = (f.pt - i.t) / 0.6;
      this.ground(2, i.x, gy(i.x), (i.big ? 120 : 90) * (0.8 + 0.4 * k), 1 - k);
      this.ground(3, i.x, gy(i.x), i.big ? 50 : 40, 1 - k * k);
    }
    // ── the waves of ghost-fire running out along the ground
    for (const q of f.projs) if (q.kind === "wave") {
      const fl = this.ground(4 + (Math.floor(t * 14 + q.id) % 2), q.x, gy(q.x), 64, 1, q.vx > 0);
      fl.setScale(fl.scaleX * 1.3, fl.scaleY);
    }
    // ── the dead
    const seen = new Set<number>();
    for (const m of f.mins) {
      seen.add(m.id);
      let s = this.ghosts.get(m.id);
      if (!s) {
        s = this.scene.add.sprite(0, 0, GHOST_ART.key, 0).setOrigin(GHOST_ART.ax / GHOST_ART.w, GHOST_ART.ay / GHOST_ART.h);
        this.layer.add(s);
        this.ghosts.set(m.id, s);
      }
      this.ghost(s, m, f, gy(m.x), t, o);
    }
    for (const [id, s] of this.ghosts) if (!seen.has(id)) {
      s.destroy();
      this.ghosts.delete(id);
    }
    void bossX;
  }
  private ghost(s: Phaser.GameObjects.Sprite, m: FMinion, f: FightState, gy: number, t: number, o: { silhouette: boolean }) {
    const A = GHOST_ART, sc = GHOST_H / A.height;
    let frame = 4, alpha = 1, crop = 1;
    switch (m.state) {
      case "rise": {
        // the ground breaks open in ghost-fire and he claws his way up out of it
        const k = Math.min(1, m.t / GRAVE.rise);
        this.ground(m.t < GRAVE.rise * 0.5 ? 0 : 1, m.x, gy, 70 * (0.6 + 0.6 * Math.min(1, k * 2)), 1 - Math.max(0, k - 0.75) * 4);
        const seal = this.sprite(7);
        seal.setOrigin(0.5).setPosition(m.x, gy + 1).setScale(0.55, 0.14).setAlpha(0.7 * (1 - k * 0.6));
        frame = 0;
        crop = Math.max(0.02, (k - 0.15) / 0.85);
        break;
      }
      case "run":
        frame = [1, 2, 3, 5, 6, 7][Math.floor((t * 11 + m.id * 0.37) * 1) % 6];
        break;
      case "idle":
        frame = 4;
        break;
      case "attack": {
        const d = MOVES.mcut, su = d.startup;
        frame = m.t < su ? 8 : m.t < su + d.active ? 9 : m.t < su + d.active + 0.25 ? 10 : 4;
        break;
      }
      case "hit":
        frame = 11;
        break;
      case "dead":
        // collapses into ghost-fire, then burns away to nothing
        frame = m.t < 0.4 ? 12 : 13;
        alpha = m.t < 0.4 ? 1 : Math.max(0, 1 - (m.t - 0.4) / 0.8);
        break;
    }
    s.setFrame(frame).setFlipX(m.face > 0).setOrigin((m.face > 0 ? A.w - A.ax : A.ax) / A.w, A.ay / A.h);
    s.setScale(sc).setAlpha(alpha).setVisible(true);
    // still half in the ground: he is drawn lower, and only what is above the ground line shows
    if (crop < 1) s.setCrop(0, 0, A.w, A.ay * crop);
    else s.setCrop();
    s.setPosition(m.x, gy + (crop < 1 ? (1 - crop) * A.ay * sc : 0));
    if (o.silhouette) s.setTintFill(SIL.c);
    else if (m.state === "hit" && m.t < 0.08) s.setTintFill(0xffffff);
    else s.clearTint();
    void f;
  }
  destroy() {
    for (const g of this.ghosts.values()) g.destroy();
    this.ghosts.clear();
    for (const s of this.fx) s.destroy();
    this.fx = [];
  }
}
