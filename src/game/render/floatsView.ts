import Phaser from "phaser";
import type { Sim } from "../sim/sim";
import { ROCK_ART } from "../sim/rockArt7";

/**
 * Level 7's floating rocks, drawn from the cut-out art at exactly the sim's pose (what is seen is what is stood
 * on): each rock's landing line is pinned to the pose's centre and turned to its angle. Behind them, smaller
 * hazy pieces drift at depth (decoration: never solid), moving slower than the world like the far scenery.
 * Only the rocks near the screen exist as images; the rest are released.
 */
const url = (k: string) => `art/l7/rocks/${k}.webp`;
const key = (k: string) => `l7-${k}`;

export class FloatsView {
  private rocks = new Map<number, Phaser.GameObjects.Image>();
  /** each rock's wash: the same picture filled flat with the colour of the painting behind it, laid over at 10% */
  private washes = new Map<number, Phaser.GameObjects.Image>();
  private decor = new Map<number, Phaser.GameObjects.Image>();
  /** decoration behind, the solid rocks in front of it, both behind everything else in the world */
  private layer: Phaser.GameObjects.Container;
  private behind: Phaser.GameObjects.Container;
  constructor(private scene: Phaser.Scene, world: Phaser.GameObjects.Layer) {
    this.layer = scene.add.container(0, 0);
    this.behind = scene.add.container(0, 0);
    world.addAt(this.layer, 0);
    world.addAt(this.behind, 0);
  }

  /** load the art this course uses (call before play) */
  static preload(scene: Phaser.Scene, sim: Sim) {
    const need = new Set<string>([...sim.course.floats.map((f) => f.rock), ...sim.course.floatDecor.map((d) => d.rock)]);
    for (const k of need) if (!scene.textures.exists(key(k))) scene.load.image(key(k), url(k));
    scene.load.start();
  }

  /** every rock and fragment this course uses is loaded (the run waits until it is) */
  static ready(scene: Phaser.Scene, sim: Sim) {
    for (const f of sim.course.floats) if (!scene.textures.exists(key(f.rock))) return false;
    for (const d of sim.course.floatDecor) if (!scene.textures.exists(key(d.rock))) return false;
    return true;
  }
  /** fetch the art into the browser's cache ahead of time (during the level before) */
  static prefetch(rocks: string[]) {
    for (const k of rocks) {
      const im = new Image();
      im.src = url(k);
    }
  }

  update(sim: Sim, view: { x0: number; x1: number; camX: number; camY: number; startX: number }, t: number, toneAt: (worldX: number) => number | null = () => null) {
    const fl = sim.course.floats;
    const seen = new Set<number>();
    if (sim.st.floats) {
      for (let i = 0; i < fl.length; i++) {
        const d = fl[i];
        if (d.x < view.x0 - 500 || d.x > view.x1 + 500) continue;
        const k = key(d.rock);
        if (!this.scene.textures.exists(k)) continue;
        seen.add(i);
        let im = this.rocks.get(i);
        if (!im) {
          const a = ROCK_ART[d.rock];
          const mx = (a.lx + a.rx) / 2, my = a.icpt + a.slope * mx + a.inset;
          im = this.scene.add.image(0, 0, k).setOrigin(mx / a.w, my / a.h).setScale(d.scale);
          this.layer.add(im);
          this.rocks.set(i, im);
          const w = this.scene.add.image(0, 0, k).setOrigin(im.originX, im.originY).setScale(d.scale).setTintFill(0xffffff);
          this.layer.add(w);
          this.washes.set(i, w);
        }
        const q = sim.floatPoseOf(i);
        im.setPosition(q.cx, q.cy).setRotation(q.a - Math.atan(ROCK_ART[d.rock].slope));
        // a rock that has sunk far below fades into the abyss
        const s = sim.st.floats[i];
        const fade = s.sink > 240 ? Math.max(0, 1 - (s.sink - 240) / 260) : 1;
        im.setAlpha(fade);
        // the painting's own colour where the rock stands: it sits in that light instead of on top of it
        const w = this.washes.get(i)!;
        const tone = toneAt(q.cx);
        w.setPosition(q.cx, q.cy).setRotation(im.rotation).setVisible(tone !== null);
        if (tone !== null) w.setTintFill(tone).setAlpha(0.1 * fade);
      }
    }
    for (const [i, im] of this.rocks) if (!seen.has(i)) {
      im.destroy();
      this.rocks.delete(i);
      this.washes.get(i)?.destroy();
      this.washes.delete(i);
    }

    // decoration at depth: parallax against the camera, a slow bob, hazed toward the realm's mist
    const dec = sim.course.floatDecor;
    const dseen = new Set<number>();
    for (let i = 0; i < dec.length; i++) {
      const d = dec[i];
      const x = d.x + (view.camX - view.startX) * (1 - d.depth);
      if (x < view.x0 - 400 || x > view.x1 + 400) continue;
      const k = key(d.rock);
      if (!this.scene.textures.exists(k)) continue;
      dseen.add(i);
      let im = this.decor.get(i);
      if (!im) {
        im = this.scene.add.image(0, 0, k).setOrigin(0.5).setScale(d.scale).setAngle(d.tilt);
        // distant silhouettes: solid (nothing shows through them), darker and cooler the further they are
        const c = Math.round(110 + d.depth * 90);
        im.setTint(Phaser.Display.Color.GetColor(c, c + 6, c + 16)).setAlpha(0.92);
        this.behind.add(im);
        this.decor.set(i, im);
      }
      // vertical parallax too: the path's height there, seen from the camera's height, at the piece's depth
      const py = d.py ?? 0;
      im.setPosition(x, view.camY + (py - view.camY) * d.depth + d.y + d.bob * Math.sin(t * 0.6 + d.phase * 6.28));
    }
    for (const [i, im] of this.decor) if (!dseen.has(i)) { im.destroy(); this.decor.delete(i); }
  }

  destroy() {
    for (const im of this.rocks.values()) im.destroy();
    for (const im of this.washes.values()) im.destroy();
    this.washes.clear();
    for (const im of this.decor.values()) im.destroy();
    this.rocks.clear();
    this.decor.clear();
    this.layer.destroy();
    this.behind.destroy();
  }
}
