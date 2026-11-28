import Phaser from "phaser";
import { freeTexture } from "../crumbs";
import { PANO_BAND, PANO_TONE } from "./panoTone";

/**
 * Painted backdrops: a world's panoramas made into one seamless cycle (A → B → C → A). Each was cut into the
 * next along a minimum-error seam (the cut follows quiet, matching regions — haze, sky, hillside, field —
 * feathered over a few pixels), so the chunks join invisibly. Each chunk is 1872 × 724.
 *
 * A rolling window, not the whole level: the strip shows the chunk under the left of the screen and the
 * next one (two at most on screen), keeps at most one more loaded just ahead, and frees every chunk
 * texture that has passed behind — so at most three chunk textures and three images exist, however long
 * the run. Textures are freed only once no image shows them.
 */
export interface PanoSet {
  w: number;
  h: number;
  keys: string[];
  urls: string[];
  /** the picture's horizon (the line set on the path), as a fraction of its height */
  horizon: number;
  /** the coded near layer is hidden too (its silhouettes would double the painting's own) */
  hideNear?: boolean;
  /** the colour of the picture's own ground band, carried on below it (levels that climb) */
  base?: number;
  /** a journey, not a loop: the chunks are shown once, start to finish, paced by the level's progress */
  once?: boolean;
  /** no "foot" below the picture (its bottom rows carried on down the screen): the Spirit Realm keeps its base */
  noFoot?: boolean;
}
const set = (id: string, horizon: number, hideNear = false, w = 1872, parts = ["a", "b", "c"]): PanoSet => ({
  w, h: 724, horizon, hideNear,
  keys: parts.map((k) => `${id}-pano-${k}`),
  urls: parts.map((k) => `art/${id}-pano-${k}.webp`),
});
/** the worlds (palette keys) that have painted panoramas */
const SETS: Record<string, PanoSet> = {
  // Level 6, Volcanic Lands: the lava cavern, the arches, the rune wall
  volcano: set("volc", 0.8),
  // Level 1, Burning Village: the burning village at night, the maple and the torii (one picture, looped on itself)
  // Level 1: night, the village burning → dawn over the ashes → the living village at sunrise (Level 2's morning),
  // stitched from five supplied pictures and crossed once over the level
  "village-fire": { ...set("fire3", 0.83, true, 1955, ["a", "b", "c", "d", "e"]), once: true },
  // (the single burning-village picture, no moon, looped: "village-fire": set("fire1b", 0.835, true, 2084, ["a"]),)
  // (the same scene with the full moon: "village-fire": set("fire1", 0.835, true, 2024, ["a"]),)
  // (the earlier Level 1 set, three pictures, kept: put this line back in place of the one above to return to it)
  // "village-fire": set("village", 0.84, true),
  // Level 2, Old Japanese Village: the river village with its bridge → the pagoda hill → the shrine
  village: set("spring", 0.86, true, 1661),
  // Level 3, the road to the Crimson Ronin: the same village at night under the moon (one picture, looped on itself)
  // Level 3: the village at night → the cherry trees at its edge → into the moonlit forest (six supplied
  // pictures, joined with soft cross-fades), crossed once on the way to the Ronin
  "village-dusk": { ...set("night3", 0.775, true, 1270, ["a", "b", "c", "d", "e", "f"]), once: true },
  // (the earlier single moonlit-village picture, looped: "village-dusk": set("dusk", 0.86, true, 1632, ["a"]),)
  // Level 4, the Abandoned Temple Road: torii, lanterns and the ruined temple in silhouette against the sunset
  "temple-sun": set("sunset", 0.815, true, 1872, ["a"]),
  // Level 5, the Valley of the Dead: snow peaks over the fog → the torii on the pass → the pine cliffs (one strip, looped)
  snow: { ...set("snow", 0.85, true, 1792, ["a"]), base: 0x0e1216 },
  // Level 7, the Spirit Realm: one continuous painting (the corridor of faces → the floating ones → the passage
  // of hands → the inverted world → the singularity), stitched from the five supplied pictures, crossed once
  spirit: { ...set("spirit", 0.72, true, 1621, ["a", "b", "c", "d", "e"]), base: 0x0b0d14, once: true, noFoot: true },
  // Level 9, the Gravekeeper: the Thousand Eyes over the whole sky (the painting, and its mirror image to loop)
  eyes: { ...set("eyes", 0.985, true, 2572, ["a"]), base: 0x0a060c },
};
/**
 * The Nightmare (the endless run): one painting, 30 supplied pictures joined along their overlaps into a single
 * loop: Fuji and the village → the coast → the ink mountains → the autumn shrines → bamboo and the stone Buddha →
 * the floating hands → the red nightmare → the mosaic world → the waves → the sunset torii → the cherry village,
 * and Fuji again. Every endless stage shows it.
 */
export const NIGHTMARE: PanoSet = { ...set("nm", 0.86, true, 888, Array.from({ length: 30 }, (_, i) => String(i + 1).padStart(2, "0"))), base: 0x08060a };
/** where each picture's ground begins along the Nightmare (in chunks), and the ground painted under it */
export const NIGHTMARE_GROUNDS: [number, string][] = [
  [0.09, "dirt"], [1.54, "rocks"], [4.44, "ink"], [6.71, "autumn"], [13.73, "stone"], [17.93, "waves"], [28.82, "dirt"],
];
let nightmareOn = false;
/** an endless run is under way: every world shows the Nightmare's painting */
export function setNightmare(on: boolean) {
  nightmareOn = on;
}
/**
 * THE SWITCH. A world listed here shows its panoramas; take it out (or set it false) and that world goes back
 * to its coded backdrop, which is all still in place and untouched (backdrops.ts, burningArt.ts,
 * volcanoArt.ts). For a quick comparison in the browser, add ?coded=1 to the URL.
 */
export const PAINTED: Record<string, boolean> = {
  volcano: true,
  "village-fire": true,
  village: true,
  "village-dusk": true,
  "temple-sun": true,
  snow: true,
  spirit: true,
  eyes: true,
};
/** the panorama set this world shows now (none: it uses its coded backdrop) */
export function panoFor(paletteKey: string): PanoSet | null {
  if (typeof location !== "undefined" && /[?&]coded=1/.test(location.search)) return null;
  if (nightmareOn) return NIGHTMARE;
  return PAINTED[paletteKey] ? SETS[paletteKey] ?? null : null;
}

export class PanoStrip {
  private imgs: Phaser.GameObjects.Image[] = [];
  /** below the picture (a climb can lift the path high up the screen): its own dark ground, carried on down */
  private base: Phaser.GameObjects.Rectangle;
  /**
   * The foot: below the picture (a jump, a climb, a cliff lifting the path up the screen), the picture's own
   * bottom three rows of pixels repeated down to the bottom of the screen, so the painting carries on instead
   * of a flat colour; one per chunk image. A gradient over it darkens it towards the screen's bottom (50% black).
   */
  private feet: Phaser.GameObjects.TileSprite[] = [];
  private footShade: Phaser.GameObjects.Image | null = null;
  private loading = new Set<string>();
  /** when a chunk last failed to download (it is tried again only after a pause, never every frame) */
  private failedAt = new Map<string, number>();
  /** the chunks that should be on screen now, and since when one of them has been missing */
  private shown: string[] = [];
  private missingSince = 0;
  /** a journey strip (once): how far through the level he is, 0…1 (set every frame) */
  progress = 0;
  /** the run is a campaign level (a journey): a once-strip is crossed once; anywhere else (endless) it loops */
  journey = false;
  get once() {
    return !!this.P.once && this.journey;
  }
  /** where the strip was last drawn: its scroll (screen px), its scale, and its top and height on screen */
  view = { offset: 0, scale: 1, top: 0, dh: 0 };
  /** the strip's own x (picture pixels) behind a screen x */
  stripX(screenX: number) {
    return (this.view.offset + screenX) / this.view.scale;
  }
  constructor(private scene: Phaser.Scene, readonly layer: Phaser.GameObjects.Layer, readonly depth: number, private P: PanoSet) {
    for (let i = 0; i < 3; i++) {
      const im = scene.add.image(0, 0, "__DEFAULT").setOrigin(0, 0).setDepth(depth).setVisible(false);
      layer.add(im);
      this.imgs.push(im);
    }
    this.base = scene.add.rectangle(0, 0, 4, 4, P.base ?? 0).setOrigin(0, 0).setDepth(depth).setVisible(false);
    layer.add(this.base);
    if (!P.noFoot) {
      for (let i = 0; i < 3; i++) {
        const f = scene.add.tileSprite(0, 0, 4, 4, "__DEFAULT").setOrigin(0, 0).setDepth(depth).setVisible(false);
        layer.add(f);
        this.feet.push(f);
      }
      if (!scene.textures.exists("pano-foot-shade")) {
        const t = scene.textures.createCanvas("pano-foot-shade", 4, 256)!;
        const g = t.getContext();
        const gr = g.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0, "rgba(0,0,0,0)");
        gr.addColorStop(1, "rgba(0,0,0,0.5)");
        g.fillStyle = gr;
        g.fillRect(0, 0, 4, 256);
        t.refresh();
      }
      this.footShade = scene.add.image(0, 0, "pano-foot-shade").setOrigin(0, 0).setDepth(depth).setVisible(false);
      layer.add(this.footShade);
    }
  }
  /** the strip of a chunk's bottom three rows, as its own small texture (made once per chunk) */
  private footKey(key: string) {
    const fk = `${key}-foot`;
    if (this.scene.textures.exists(fk)) return fk;
    const src = this.scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const w = src.width, h = src.height;
    if (!w || !h) return null;
    const t = this.scene.textures.createCanvas(fk, w, 3);
    if (!t) return null;
    t.getContext().drawImage(src, 0, h - 3, w, 3, 0, 0, w, 3);
    t.refresh();
    return fk;
  }
  /** start loading the first chunks before play (so the opening frame is never empty) */
  static preload(scene: Phaser.Scene, P: PanoSet) {
    for (const i of [0, 1].filter((k) => k < P.keys.length)) if (!scene.textures.exists(P.keys[i])) scene.load.image(P.keys[i], P.urls[i]);
    scene.load.start();
  }
  private want(k: number) {
    const key = this.P.keys[k];
    if (this.scene.textures.exists(key) || this.loading.has(key)) return;
    if (performance.now() - (this.failedAt.get(key) ?? -1e9) < 3000) return;
    this.loading.add(key);
    this.scene.load.image(key, this.P.urls[k]);
    this.scene.load.once(`filecomplete-image-${key}`, () => this.loading.delete(key));
    const onErr = (file: { key: string }) => {
      if (file.key !== key) return;
      this.loading.delete(key);
      this.failedAt.set(key, performance.now());
      this.scene.load.off("loaderror", onErr);
    };
    this.scene.load.on("loaderror", onErr);
    this.scene.load.start();
  }
  /**
   * offset: how far the strip has scrolled (screen px); ground: the path's screen y; W, H: the screen.
   * The strip is scaled (never stretched) so its horizon sits on the path and it covers the screen above.
   */
  update(offset: number, ground: number, W: number, alpha: number) {
    const dh = Math.max(ground / this.P.horizon + 24, 200);
    const scale = dh / this.P.h;
    const cw = this.P.w * scale;
    const top = ground - this.P.horizon * dh;
    const N = this.P.keys.length;
    // a journey: the whole strip is crossed exactly once over the level, its last picture arriving at the end
    if (this.once) offset = Math.max(0, Math.min(1, this.progress)) * Math.max(0, N * cw - W);
    this.view = { offset, scale, top, dh };
    const i0 = Math.floor(offset / cw);
    const x0 = i0 * cw - offset;
    const mod = (i: number) => (this.once ? Math.max(0, Math.min(N - 1, i)) : ((i % N) + N) % N);
    // on screen: chunk i0 and (if it does not reach the right edge) the next
    const show: number[] = [i0];
    if (x0 + cw < W + 2 && !(this.once && i0 + 1 >= N)) show.push(i0 + 1);
    // ahead: once the next chunk is within one screen, fetch the one after it
    const ahead = x0 + cw < W * 2 ? i0 + 2 : i0 + 1;
    // (and the one just behind, so a step back over a join never finds it gone)
    const keep = new Set<number>([...show.map(mod), mod(i0 - 1), mod(i0 + 1), mod(ahead)]);
    this.shown = show.map((i) => this.P.keys[mod(i)]);
    if (this.missing()) this.missingSince ||= performance.now();
    else this.missingSince = 0;
    for (const k of keep) this.want(k);
    this.imgs.forEach((im, j) => {
      const i = show[j];
      if (i === undefined || !this.scene.textures.exists(this.P.keys[mod(i)])) {
        im.setVisible(false);
        return;
      }
      if (im.texture.key !== this.P.keys[mod(i)]) im.setTexture(this.P.keys[mod(i)]);
      // whole pixels at the join, and a one-pixel overlap, so the two chunks never part
      im.setPosition(Math.floor(x0 + (i - i0) * cw), top).setDisplaySize(Math.ceil(cw) + 1, dh).setAlpha(alpha).setVisible(true);
    });
    const bottom = top + dh - 2;
    const H = this.scene.scale.height;
    // the foot: each shown chunk's bottom rows, repeated down to the screen's bottom, then the shade over them
    const footH = H - bottom + 4;
    let anyFoot = false;
    this.feet.forEach((f, j) => {
      const im = this.imgs[j];
      const fk = im.visible && footH > 2 ? this.footKey(im.texture.key) : null;
      if (!fk) return void f.setVisible(false);
      if (f.getData("foot") !== fk) {
        f.setTexture(fk);
        f.setData("foot", fk);
      }
      const sc = im.displayWidth / (this.scene.textures.get(fk).getSourceImage() as HTMLCanvasElement).width;
      f.setPosition(im.x, bottom).setSize(Math.ceil(im.displayWidth / sc), Math.ceil(footH / sc)).setScale(sc).setTilePosition(0, 0).setAlpha(alpha).setVisible(true);
      anyFoot = true;
    });
    this.footShade?.setVisible(anyFoot).setPosition(0, bottom).setDisplaySize(W + 4, footH).setAlpha(alpha);
    this.base.setVisible(this.P.base !== undefined && !anyFoot && bottom < H).setPosition(0, bottom).setSize(W + 4, Math.max(4, H - bottom + 4)).setAlpha(alpha);
    // release what has passed behind (never a texture an image is still showing)
    const inUse = new Set(this.imgs.filter((im) => im.visible).map((im) => im.texture.key));
    this.P.keys.forEach((key, k) => {
      if (!keep.has(k) && !inUse.has(key) && this.scene.textures.exists(key)) {
        freeTexture(this.scene.textures, key);
        if (this.scene.textures.exists(`${key}-foot`)) this.scene.textures.remove(`${key}-foot`);
      }
    });
  }
  /** the average colour of the painting across the screen now (0…1 rgb), from its measured bands */
  averageColor(W: number, from = 0): [number, number, number] | null {
    const N = this.P.keys.length;
    let r = 0, g = 0, b = 0, n = 0;
    for (let x = from; x <= W; x += 24) {
      const sx = this.stripX(x);
      let ci = Math.floor(sx / this.P.w);
      ci = this.once ? Math.max(0, Math.min(N - 1, ci)) : ((ci % N) + N) % N;
      const tone = PANO_TONE[this.P.keys[ci]];
      if (!tone) continue;
      const local = sx - Math.floor(sx / this.P.w) * this.P.w;
      const bi = Math.max(0, Math.min(tone.length / 6 - 1, Math.floor(local / PANO_BAND)));
      r += parseInt(tone.slice(bi * 6, bi * 6 + 2), 16);
      g += parseInt(tone.slice(bi * 6 + 2, bi * 6 + 4), 16);
      b += parseInt(tone.slice(bi * 6 + 4, bi * 6 + 6), 16);
      n++;
    }
    return n ? [r / n / 255, g / n / 255, b / n / 255] : null;
  }
  /** a chunk that should be on screen has not arrived (the connection is not keeping up) */
  missing() {
    return this.shown.some((k) => !this.scene.textures.exists(k));
  }
  /** how long (ms) the scenery has been missing from the screen */
  missingFor() {
    return this.missingSince && this.missing() ? performance.now() - this.missingSince : 0;
  }
  destroy() {
    for (const im of this.imgs) im.destroy();
    for (const f of this.feet) f.destroy();
    this.footShade?.destroy();
    this.base.destroy();
    this.imgs = [];
  }
}
