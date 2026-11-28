import Phaser from "phaser";
import type { LevelDef } from "../sim/campaign";
import { WIND } from "../sim/config";
import type { Sim } from "../sim/sim";
import { optionalArt } from "./archerArt";

/**
 * Level 5's mountain: the wind you can see coming, the Valley of the Dead and its spirit, the chain kunai
 * lying on the path, and the rock the Silent Kunoichi waits on.
 *
 * FINAL ART (not supplied yet): public/art/spirit-sky.webp — the sky of eyes (fills the whole sky), transparent
 * background, portrait (about 1200×1600 px), its body filling the frame. It is shown huge over the valley,
 * its lower part lost in fog. Drop the file in and it replaces the placeholder: nothing else changes.
 */
export const SPIRIT_ART = { key: "mountain-spirit", url: "art/spirit-sky.webp" };

import { panoFor } from "./panoStrip";

type G = Phaser.GameObjects.Graphics;

export class MountainFX {
  /** the valley's hold on the world, 0 … 1 (darkness, stillness, the drone) */
  valleyK = 0;
  /** how visible the gust is: warning (0 … 1) and the gust itself */
  warnK = 0;
  gustK = 0;
  spiritK = 0;
  private stillK = 0;
  private released = false;
  private valleyStop = -1;
  private wind: G;
  private veil: G;
  private trees: G;
  private spirit: G | null = null;
  private spiritImg: Phaser.GameObjects.Image | null = null;
  private seeds: number[] = [];
  private builtFor = "";

  constructor(private scene: Phaser.Scene, private near: Phaser.GameObjects.Layer, private fg: Phaser.GameObjects.Layer) {
    this.wind = scene.add.graphics().setDepth(3);
    this.fg.add(this.wind);
    this.veil = scene.add.graphics().setDepth(44);
    this.trees = scene.add.graphics().setDepth(43);
    this.near.add([this.trees, this.veil]);
    for (let i = 0; i < 64; i++) this.seeds.push(Math.random());
  }

  /** a new run: forget the last one's valley */
  reset(level: LevelDef | undefined) {
    this.valleyK = this.warnK = this.gustK = this.spiritK = this.stillK = 0;
    this.released = false;
    this.valleyStop = level?.story?.findIndex((s) => s.valley) ?? -1;
    this.wind.clear();
    this.veil.clear();
    this.trees.clear().setAlpha(0);
    this.spirit?.destroy();
    this.spirit = null;
    this.spiritImg?.destroy();
    this.spiritImg = null;
    this.builtFor = "";
    if (this.valleyStop >= 0 && !this.scene.textures.exists(SPIRIT_ART.key)) {
      void optionalArt(SPIRIT_ART.url).then((ok) => {
        if (!ok || this.scene.textures.exists(SPIRIT_ART.key)) return;
        this.scene.load.image(SPIRIT_ART.key, SPIRIT_ART.url);
        this.scene.load.start();
      });
    }
  }

  update(dt: number, sim: Sim, W: number, H: number, t: number, groundY: number, dpr: number) {
    const st = sim.st;
    // ── wind: the warning gathers, the gust tears through, then it settles
    const w = st.wind;
    const warnT = w && w.warn > 0 ? 1 - w.warn / WIND.warn : 0;
    const gustT = w && w.gust > 0 ? Math.sin(Math.PI * (1 - w.gust / WIND.gust)) : 0;
    this.warnK += (warnT - this.warnK) * Math.min(1, dt * 6);
    this.gustK += (gustT - this.gustK) * Math.min(1, dt * 5);

    // ── the valley: it takes hold as he walks in, holds while he stands before the spirit, lets go after
    let target = 0, spiritT = 0;
    if (this.valleyStop >= 0 && st.rest === this.valleyStop) {
      const rt = st.restT ?? 0;
      if (st.restGo === this.valleyStop) this.released = true;
      if (!this.released) {
        target = Math.min(1, Math.max(0, (rt - 0.2) / 3.6));
        spiritT = Math.min(1, Math.max(0, (rt - 2.4) / 1.6));
      }
    }
    if (st.rest !== this.valleyStop) this.released = false;
    this.valleyK += (target - this.valleyK) * Math.min(1, dt * (target > this.valleyK ? 0.9 : 0.55));
    if (this.valleyK < 0.002) this.valleyK = 0;
    // the spirit fades in as he stops; after the last words it sinks back into the fog
    this.spiritK += (spiritT - this.spiritK) * Math.min(1, dt * (spiritT > this.spiritK ? 1.6 : 0.7));
    // the snow: the wind rises unnaturally, then everything stops dead (and starts again afterwards)
    const v = this.valleyK;
    const wantStill = v > 0.82 ? 1 : 0;
    this.stillK += (wantStill - this.stillK) * Math.min(1, dt * (wantStill ? 9 : 0.8));

    this.drawWind(W, H, t, groundY, dpr, v);
    this.drawValley(W, H, t, groundY, dpr);
    return {
      windDrift: 60 + 520 * this.gustK + 140 * this.warnK + (v < 0.82 ? 900 * Math.sin(Math.min(1, v / 0.82) * Math.PI) * 0.55 : 0),
      still: this.stillK,
      // frozen flakes hang for a moment, then are simply gone
      veil: v > 0.82 ? Math.max(0, 1 - (this.stillK - 0.55) / 0.45) : Math.min(1, 1 - this.stillK * 0.2),
    };
  }

  /** sideways streaks across the screen: a few as a gust gathers, a storm of them while it blows */
  private drawWind(W: number, H: number, t: number, groundY: number, dpr: number, valley: number) {
    const g = this.wind;
    g.clear();
    const k = Math.max(this.warnK * 0.45, this.gustK, valley < 0.82 ? Math.sin(Math.min(1, valley / 0.82) * Math.PI) * 0.6 : 0) * (1 - this.stillK);
    if (k < 0.02) return;
    const n = Math.round(10 + 34 * k);
    for (let i = 0; i < n; i++) {
      const r = this.seeds[i % this.seeds.length], r2 = this.seeds[(i * 7 + 3) % this.seeds.length];
      const speed = (900 + 900 * r) * dpr;
      const len = (60 + 160 * r2) * dpr * (0.5 + k);
      const x = W + 200 * dpr - ((t * speed + r * 5000) % (W + 400 * dpr + len));
      // a third of them hug the ground: snow blown across the path
      const low = i % 3 === 0;
      const y = low ? groundY - (4 + r2 * 26) * dpr + Math.sin(t * 6 + i) * 3 : H * (0.08 + 0.8 * r2) + Math.sin(t * 2 + i) * 10 * dpr;
      const a = (low ? 0.9 : 0.6) * k;
      g.lineStyle((low ? 3 : 2) * dpr, 0xeef6ff, a);
      g.beginPath();
      g.moveTo(x, y);
      for (let j = 1; j <= 4; j++) g.lineTo(x + (len * j) / 4, y + Math.sin(j * 1.3 + t * 8 + i) * 2.4 * dpr);
      g.strokePath();
    }
    // the warning: a wind glyph by the right edge, pulsing while it gathers
    if (this.warnK > 0.05 || this.gustK > 0.05) {
      const a = Math.max(this.warnK, this.gustK);
      const pulse = 0.65 + 0.35 * Math.sin(t * 16);
      const cx = W - 46 * dpr, cy = 178 * dpr;
      g.fillStyle(0x0a0b10, 0.75 * a).fillRoundedRect(cx - 30 * dpr, cy - 20 * dpr, 60 * dpr, 40 * dpr, 10 * dpr);
      g.lineStyle(2 * dpr, 0x7fe0ff, a).strokeRoundedRect(cx - 30 * dpr, cy - 20 * dpr, 60 * dpr, 40 * dpr, 10 * dpr);
      for (let j = 0; j < 3; j++) {
        const y = cy - 9 * dpr + j * 9 * dpr, x0 = cx - 20 * dpr + (j === 1 ? 6 : 0) * dpr;
        g.lineStyle(3 * dpr, 0xeef6ff, a * pulse);
        g.beginPath();
        g.moveTo(x0, y);
        g.lineTo(x0 + 22 * dpr, y);
        g.strokePath();
        g.beginPath();
        g.arc(x0 + 22 * dpr, y - 4 * dpr, 4 * dpr, Math.PI / 2, -Math.PI * 0.9, true);
        g.strokePath();
      }
    }
  }

  /** dead trees and shapes in the fog, the fog itself, and the spirit above the valley */
  private drawValley(W: number, H: number, t: number, groundY: number, dpr: number) {
    const v = this.valleyK;
    if (v > 0 || this.spiritK > 0.01) {
      // the backdrop's own layers are added after these as worlds load: keep the valley on top of them
      const list = this.near as unknown as { bringToTop(o: Phaser.GameObjects.GameObject): void };
      list.bringToTop(this.trees);
      if (this.spirit) list.bringToTop(this.spirit);
      if (this.spiritImg) list.bringToTop(this.spiritImg);
      list.bringToTop(this.veil);
    }
    const key = `${Math.round(W)}x${Math.round(H)}`;
    if (v > 0 && this.builtFor !== key) this.build(W, H, groundY, dpr, key);
    this.trees.setAlpha(Math.min(1, v * 1.4));
    this.veil.clear();
    if (v <= 0 && this.spiritK <= 0.01) return;
    // fog: thickest near the valley floor, a cold grey-blue that swallows the distance
    const fogTop = groundY - H * 0.55;
    // first the whole sky goes dark, then the fog pools along the valley floor
    // (the fog thins while the sky of eyes is up, so the eyes read)
    const fogA = 0.7 * v * (1 - 0.75 * this.spiritK);
    this.veil.fillGradientStyle(0x2a323e, 0x2a323e, 0x4a5462, 0x4a5462, 0, 0, fogA, fogA);
    this.veil.fillRect(0, fogTop, W, groundY - fogTop + 4 * dpr);
    // drifting banks of mist across the spirit's lower body
    for (let i = 0; i < 5; i++) {
      const r = this.seeds[i + 20];
      const x = ((r * W * 1.6 + t * (8 + 6 * r) * dpr) % (W * 1.6)) - W * 0.3;
      const y = groundY - H * (0.12 + 0.22 * this.seeds[i + 30]);
      this.veil.fillStyle(0x56616e, 0.3 * v * (1 - 0.6 * this.spiritK));
      this.veil.fillEllipse(x, y, W * (0.7 + 0.4 * r), H * 0.08);
    }
    this.placeSpirit(W, H, t, groundY, dpr);
  }

  private build(W: number, H: number, groundY: number, dpr: number, key: string) {
    this.builtFor = key;
    const g = this.trees.clear();
    // the light dies: the whole sky goes dark behind everything that follows (faded in with the valley)
    g.fillStyle(0x0b0e14, 0.55).fillRect(0, 0, W, groundY + 4 * dpr);
    // over the painted mountain, only the dying light and the fog: the dead trees and the shapes below were
    // drawn for the coded backdrop, and over the painting they read as a half-erased old background
    if (panoFor("snow")) return;
    // dead trees on the far slopes: bare trunks and twisted limbs in silhouette
    const tree = (x: number, base: number, h: number, a: number) => {
      g.lineStyle(Math.max(2, h * 0.05), 0x1a1f28, a);
      g.lineBetween(x, base, x + h * 0.06, base - h);
      for (let j = 0; j < 5; j++) {
        const y = base - h * (0.35 + j * 0.13), dir = j % 2 ? 1 : -1, L = h * (0.32 - j * 0.04);
        g.lineStyle(Math.max(1, h * 0.022), 0x1a1f28, a);
        g.lineBetween(x + h * 0.03, y, x + dir * L, y - L * 0.6);
        g.lineBetween(x + dir * L * 0.6, y - L * 0.36, x + dir * L * 0.8, y - L * 0.95);
      }
    };
    for (let i = 0; i < 9; i++) {
      const r = this.seeds[i], h = (90 + 120 * this.seeds[i + 9]) * dpr;
      tree(W * (0.04 + i * 0.12 + r * 0.05), groundY - H * (0.08 + 0.14 * this.seeds[i + 18]), h, 0.55 + 0.35 * r);
    }
    // strange shapes far off in the fog: standing stones, and vast forms that might be figures
    for (let i = 0; i < 4; i++) {
      const x = W * (0.1 + i * 0.27), base = groundY - H * 0.3, h = H * (0.18 + 0.12 * this.seeds[i + 40]);
      g.fillStyle(0x2a3240, 0.35);
      g.fillPoints([
        { x: x - h * 0.22, y: base }, { x: x - h * 0.18, y: base - h * 0.7 }, { x: x - h * 0.06, y: base - h },
        { x: x + h * 0.08, y: base - h * 0.96 }, { x: x + h * 0.2, y: base - h * 0.62 }, { x: x + h * 0.24, y: base },
      ], true);
    }
  }

  /** the spirit, hung over the valley: the final art if it exists, otherwise the placeholder */
  private placeSpirit(W: number, H: number, t: number, groundY: number, dpr: number) {
    const k = this.spiritK;
    const cx = W * 0.6, top = H * 0.05;
    const h = Math.max(groundY - top, H * 0.5) * 1.05;
    const sink = (1 - k) * 0.08 * H;
    if (this.scene.textures.exists(SPIRIT_ART.key)) {
      if (!this.spiritImg) {
        this.spiritImg = this.scene.add.image(0, 0, SPIRIT_ART.key).setOrigin(0.5, 0).setDepth(42);
        this.near.add(this.spiritImg);
        this.spirit?.destroy();
        this.spirit = null;
      }
      // the sky of eyes: covers the whole sky down to the ground line, 90% opaque
      const img = this.spiritImg;
      const skyH = groundY + 6 * dpr;
      const sc = Math.max(W / img.width, skyH / img.height) * 1.04;
      img.setOrigin(0.5, 0.5).setScale(sc * (1 + 0.05 * (1 - k)));
      img.setPosition(W * 0.5, skyH * 0.5 + sink * 0.4 + Math.sin(t * 0.5) * 3 * dpr).setAlpha(0.9 * k);
      return;
    }
    if (!this.spirit) {
      this.spirit = this.scene.add.graphics().setDepth(42);
      this.near.add(this.spirit);
      drawSpiritPlaceholder(this.spirit);
    }
    // the placeholder is drawn once in a 1000-unit-tall box and just scaled and faded
    this.spirit.setScale(h / 1000).setPosition(cx, top + sink + Math.sin(t * 0.5) * 4 * dpr).setAlpha(k);
  }

  destroy() {
    this.wind.destroy();
    this.veil.destroy();
    this.trees.destroy();
    this.spirit?.destroy();
    this.spiritImg?.destroy();
  }
}

/**
 * PLACEHOLDER for the ancient mountain spirit (replaced by art/spirit-sky.webp when it exists).
 * Origin at the top-centre of a 1000-unit-tall figure: a vast shape of rock and shadow, crags for
 * shoulders, a hooded head with two pale eyes, a beard of ice and mist running down into the fog.
 */
function drawSpiritPlaceholder(g: G) {
  const body = 0x161b24, rock = 0x232a36, rim = 0x9cc4e4;
  // the shoulders and mass: a mountain with the shape of something seated
  const mass = [
    { x: -520, y: 1000 }, { x: -470, y: 640 }, { x: -400, y: 470 }, { x: -300, y: 380 }, { x: -200, y: 330 },
    { x: -150, y: 250 }, { x: -110, y: 120 }, { x: -40, y: 40 }, { x: 40, y: 40 }, { x: 110, y: 120 },
    { x: 150, y: 250 }, { x: 210, y: 320 }, { x: 320, y: 370 }, { x: 420, y: 470 }, { x: 490, y: 650 }, { x: 540, y: 1000 },
  ];
  g.fillStyle(body, 1).fillPoints(mass, true);
  g.lineStyle(5, rim, 0.35).strokePoints(mass.slice(0, -1), false);
  // crags and strata across the shoulders
  g.fillStyle(rock, 1);
  for (const [x, y, s] of [[-330, 420, 1], [-230, 360, 0.8], [260, 360, 0.9], [360, 440, 1.1], [-420, 560, 1.2], [430, 580, 1.1]] as const) {
    g.fillPoints([{ x: x - 50 * s, y: y + 30 * s }, { x: x - 10 * s, y: y - 40 * s }, { x: x + 40 * s, y: y - 10 * s }, { x: x + 60 * s, y: y + 40 * s }], true);
    g.lineStyle(3, rim, 0.25).lineBetween(x - 10 * s, y - 40 * s, x + 40 * s, y - 10 * s);
  }
  // the hood and the face in its shadow
  g.fillStyle(0x0a0d13, 1).fillEllipse(0, 200, 210, 250);
  // eyes: pale, cold, ancient
  for (const ex of [-42, 42]) {
    g.fillStyle(0x9fe0ff, 0.25).fillEllipse(ex, 190, 70, 34);
    g.fillStyle(0xdff6ff, 0.95).fillEllipse(ex, 190, 30, 10);
  }
  // a beard of ice and mist pouring down the chest
  g.fillStyle(0x8fa6bd, 0.55);
  g.fillPoints([{ x: -80, y: 270 }, { x: 80, y: 270 }, { x: 60, y: 520 }, { x: 20, y: 760 }, { x: -10, y: 900 }, { x: -40, y: 700 }, { x: -70, y: 480 }], true);
  g.lineStyle(3, 0xdff0ff, 0.5);
  for (let i = -3; i <= 3; i++) g.lineBetween(i * 18, 290, i * 10, 560 + Math.abs(i) * -40);
  // great hands resting on the valley walls, half lost
  g.fillStyle(rock, 0.9);
  g.fillEllipse(-430, 860, 260, 120);
  g.fillEllipse(450, 870, 260, 120);
}

/** the chain kunai lying in the snow by a fallen traveller's hat, glinting, until he picks it up */
export function drawPickup(g: G, x: number, y: number, t: number) {
  // the hat, half buried
  g.fillStyle(0x7a6236, 1).fillPoints([{ x: x - 52, y: y - 2 }, { x: x - 30, y: y - 14 }, { x: x - 8, y: y - 2 }], true);
  g.lineStyle(1.4, 0x3a2a16, 1).lineBetween(x - 50, y - 2, x - 10, y - 2);
  g.fillStyle(0xe6edf4, 1).fillEllipse(x - 30, y, 50, 6);
  // the chain in a loose coil
  for (let i = 0; i < 22; i++) {
    const a = i * 0.55, r = 12 - i * 0.3;
    const cx = x - 4 + Math.cos(a) * r, cy = y - 3 + Math.sin(a) * r * 0.35;
    g.fillStyle(0x2a2e36, 1).fillEllipse(cx, cy, 4.2, 3);
    g.fillStyle(0xcfd8e4, 1).fillCircle(cx - 0.6, cy - 0.6, 0.8);
  }
  // the kunai standing in the snow, blade down at an angle
  const bx = x + 14, by = y - 2;
  g.fillStyle(0x0a0b10, 1).fillPoints([{ x: bx + 6, y: by + 4 }, { x: bx - 3, y: by - 18 }, { x: bx + 3, y: by - 20 }], true);
  g.fillStyle(0xeef3fa, 1).fillPoints([{ x: bx + 5, y: by + 2 }, { x: bx - 1, y: by - 17 }, { x: bx + 1, y: by - 18 }], true);
  g.lineStyle(3.4, 0xb02a24, 1).lineBetween(bx - 0.5, by - 19, bx - 4, by - 30);
  g.lineStyle(1.6, 0xcfd8e4, 1).strokeCircle(bx - 5, by - 33, 3);
  // a glint that catches the eye
  const pulse = Math.max(0, Math.sin(t * 3));
  g.fillStyle(0xffffff, 0.25 + 0.6 * pulse).fillCircle(bx + 1, by - 14, 3 + 4 * pulse);
  g.lineStyle(1.6, 0xffffff, 0.8 * pulse);
  g.lineBetween(bx + 1 - 12 * pulse, by - 14, bx + 1 + 12 * pulse, by - 14);
  g.lineBetween(bx + 1, by - 14 - 12 * pulse, bx + 1, by - 14 + 12 * pulse);
}

/**
 * The rock a boss waits on, above the path (top at `top`, world units): a weathered crag with a lit face and a
 * shadow face, rock layers, cracks catching the light on their lips, moonlight along its crown, and a soft dark
 * foot where it meets the ground. `snow`: grey granite under snow with a pine clinging to it (the Kunoichi's
 * mountain); otherwise moonlit, mossy stone (the Ronin's village).
 */
export function drawPerch(g: G, x: number, ground: number, top: number, a = 1, style: "snow" | "night" = "snow") {
  const C = style === "snow"
    ? { deep: 0x1f262f, shadow: 0x313a46, base: 0x55606d, light: 0x7f8b99, rim: 0xd2deea, crack: 0x161b22, lip: 0x9aa7b5 }
    : { deep: 0x141a22, shadow: 0x222b36, base: 0x35414e, light: 0x56677a, rim: 0x9fbbd8, crack: 0x0e1218, lip: 0x6f849a };
  const H = ground - top;
  const lerp = (p: number, q: number, t: number) => p + (q - p) * t;
  // the outline: two weathered flanks, wide at the foot, narrowing and leaning a little to the crown
  const N = 18;
  const L = (t: number) => ({ x: x + lerp(-82, -34, t) + 9 * Math.sin(t * 5.1 + 1) + 3.5 * Math.sin(t * 13.7), y: ground + 4 - H * t });
  const R = (t: number) => ({ x: x + lerp(88, 36, Math.pow(t, 0.9)) + 10 * Math.sin(t * 4.3 + 2) + 3 * Math.sin(t * 11.3 + 0.4), y: ground + 4 - H * t });
  const crown = (u: number) => ({ x: lerp(L(1).x, R(1).x, u), y: top + 4 - 7 * Math.sin(u * Math.PI) + 4 * Math.sin(u * 9.4) + (u > 0.58 && u < 0.7 ? 6 : 0) });
  const left: { x: number; y: number }[] = [], right: { x: number; y: number }[] = [], cr: { x: number; y: number }[] = [];
  for (let i = 0; i <= N; i++) { left.push(L(i / N)); right.push(R(i / N)); }
  for (let i = 1; i < 10; i++) cr.push(crown(i / 10));
  const outline = [...left, ...cr, ...right.slice().reverse()];
  // the ridge between the lit face and the shadow face
  const ridge = (t: number) => ({ x: x + lerp(14, 6, t) + 9 * Math.sin(t * 3.2 + 0.5) + 2.5 * Math.sin(t * 9.1), y: ground + 4 - H * t });

  // contact shadow on the ground
  g.fillStyle(0x000000, 0.35 * a).fillEllipse(x + 6, ground + 3, 200, 16);
  // the mass, then the shadow face
  g.fillStyle(C.base, a).fillPoints(outline, true);
  const sh: { x: number; y: number }[] = [];
  for (let i = 0; i <= N; i++) sh.push(ridge(i / N));
  sh.push(crown(0.86));
  for (let i = N; i >= 0; i--) sh.push(right[i]);
  g.fillStyle(C.shadow, a).fillPoints(sh, true);
  // the deepest shade, under the right flank
  const dp: { x: number; y: number }[] = [];
  for (let i = 0; i <= N; i++) { const r = R(i / N); dp.push({ x: r.x - 16 - 6 * Math.sin(i * 0.9), y: r.y }); }
  for (let i = N; i >= 0; i--) dp.push(right[i]);
  g.fillStyle(C.deep, 0.85 * a).fillPoints(dp, true);
  // lit planes on the left face (the light comes from the upper left)
  for (const [t0, t1, w, k] of [[0.08, 0.3, 26, 0.75], [0.34, 0.55, 22, 0.9], [0.6, 0.86, 20, 1], [0.88, 0.99, 18, 0.8]] as const) {
    const q: { x: number; y: number }[] = [];
    for (let i = 0; i <= 5; i++) { const p = L(lerp(t0, t1, i / 5)); q.push({ x: p.x + 3, y: p.y }); }
    for (let i = 5; i >= 0; i--) { const p = L(lerp(t0, t1, i / 5)); q.push({ x: p.x + w + 6 * Math.sin(i * 1.3 + t0 * 9), y: p.y + 4 }); }
    g.fillStyle(C.light, 0.55 * k * a).fillPoints(q, true);
  }
  // rock layers: gently curved bands across the face, a dark seam with light on the ledge below it
  for (const t of [0.22, 0.43, 0.63, 0.8]) {
    const pts: { x: number; y: number }[] = [];
    const l = L(t), r = R(t);
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      pts.push({ x: lerp(l.x + 4, r.x - 4, u), y: lerp(l.y, r.y, u) + 6 * Math.sin(u * Math.PI) - 4 * u + 2 * Math.sin(u * 7 + t * 20) });
    }
    g.lineStyle(2.4, C.crack, 0.75 * a).strokePoints(pts, false);
    g.lineStyle(1.4, C.lip, 0.45 * a).strokePoints(pts.slice(0, 6).map((p) => ({ x: p.x, y: p.y + 3 })), false);
  }
  // cracks: jagged and mostly vertical, each with a lit lip
  for (const [cx, t0, t1, seed] of [[-30, 0.12, 0.5, 1], [-6, 0.5, 0.9, 2], [30, 0.06, 0.38, 3], [-46, 0.62, 0.82, 4]] as const) {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = lerp(t0, t1, i / 6);
      pts.push({ x: x + cx + 5 * Math.sin(i * 1.9 + seed * 2.3) + 2 * Math.sin(i * 4.1 + seed), y: ground + 4 - H * t });
    }
    g.lineStyle(2, C.crack, 0.9 * a).strokePoints(pts, false);
    g.lineStyle(1.2, C.lip, 0.5 * a).strokePoints(pts.map((p) => ({ x: p.x - 2, y: p.y + 1 })), false);
  }
  // chips and pits
  for (let i = 0; i < 26; i++) {
    const t = ((i * 0.618) % 1) * 0.92 + 0.04;
    const l = L(t), r = R(t), u = ((i * 0.37) % 1) * 0.86 + 0.07;
    const px = lerp(l.x, r.x, u), py = l.y + ((i * 13) % 9) - 4;
    g.fillStyle(i % 3 ? C.crack : C.lip, (i % 3 ? 0.55 : 0.4) * a).fillEllipse(px, py, 3 + (i % 3), 1.8 + (i % 2));
  }
  // moonlight along the crown and the upper left flank
  g.lineStyle(2.2, C.rim, 0.7 * a).strokePoints([...left.slice(Math.floor(N * 0.45)), ...cr.slice(0, 7)], false);
  g.lineStyle(1.4, C.rim, 0.35 * a).strokePoints(left.slice(Math.floor(N * 0.15), Math.floor(N * 0.5)), false);
  // the foot: darker where it meets the ground
  const ft: { x: number; y: number }[] = [];
  for (let i = 0; i <= 4; i++) ft.push(L((i / 4) * 0.12));
  for (let i = 4; i >= 0; i--) ft.push(R((i / 4) * 0.12));
  g.fillStyle(C.deep, 0.55 * a).fillPoints(ft, true);

  if (style === "snow") {
    // snow on the crown, with a blue shadow under its lip
    const cap: { x: number; y: number }[] = [];
    for (let i = 0; i <= 10; i++) { const c = crown(i / 10); cap.push({ x: c.x, y: c.y - 3 }); }
    for (let i = 10; i >= 0; i--) { const c = crown(i / 10); cap.push({ x: c.x, y: c.y + 7 + 4 * Math.sin(i * 1.7) }); }
    g.fillStyle(0xaebccc, a).fillPoints(cap.map((p, i) => (i > 10 ? { x: p.x, y: p.y + 3 } : p)), true);
    g.fillStyle(0xeef2f7, a).fillPoints(cap, true);
    // drifts on the ledges
    for (const [t, w] of [[0.43, 34], [0.63, 26], [0.22, 30]] as const) {
      const l = L(t);
      g.fillStyle(0xaebccc, 0.9 * a).fillEllipse(l.x + w / 2 + 8, l.y + 5, w, 5);
      g.fillStyle(0xeef2f7, a).fillEllipse(l.x + w / 2 + 6, l.y + 3, w, 4);
    }
    // a twisted pine clinging to its side
    const r = R(0.62);
    g.lineStyle(4, 0x1a1410, a).strokePoints([{ x: r.x - 6, y: r.y + 8 }, { x: r.x + 14, y: r.y - 6 }, { x: r.x + 30, y: r.y - 16 }, { x: r.x + 48, y: r.y - 30 }], false);
    g.fillStyle(0x15221c, a).fillEllipse(r.x + 46, r.y - 32, 40, 12).fillEllipse(r.x + 26, r.y - 18, 28, 9);
    g.fillStyle(0xeef2f7, a).fillEllipse(r.x + 46, r.y - 36, 34, 5).fillEllipse(r.x + 26, r.y - 22, 22, 4);
  } else {
    // moss in the ledges and on the shaded flank, and grass at the foot
    for (const [t, w, dx] of [[0.43, 30, 10], [0.63, 22, 6], [0.22, 26, 12], [0.8, 16, 4]] as const) {
      const l = L(t);
      g.fillStyle(0x24361f, 0.9 * a).fillEllipse(l.x + w / 2 + dx, l.y + 4, w, 6);
      g.fillStyle(0x3d5a31, 0.8 * a).fillEllipse(l.x + w / 2 + dx - 2, l.y + 2, w * 0.7, 3);
    }
    for (let i = 0; i < 14; i++) {
      const bx = lerp(L(0).x + 6, R(0).x - 6, i / 13) + 3 * Math.sin(i * 2.1), h = 8 + ((i * 7) % 9);
      g.lineStyle(1.6, i % 2 ? 0x2c4226 : 0x3f5c33, 0.9 * a).lineBetween(bx, ground + 3, bx + ((i % 3) - 1) * 4, ground + 3 - h);
    }
  }
}
