import Phaser from "phaser";
import { LIGHT, TONE_STEP } from "./spiritTone";

/**
 * The Spirit Realm's mist: soft fog drifting across the painting, between it and the rocks, at two depths
 * (each its own speed), and a low veil in front, down in the abyss, that the rocks' undersides sink into.
 * It gathers where the painting is pale (the misty faces, the floating ones, the clouds) and thins to almost
 * nothing over the dark crimson land and the singularity.
 */
const KEY = "spirit-mist";
const TW = 1024, TH = 256;

/** a soft, horizontally seamless fog texture (painted once) */
function makeTexture(scene: Phaser.Scene) {
  if (scene.textures.exists(KEY)) return;
  const tex = scene.textures.createCanvas(KEY, TW, TH)!;
  const g = tex.getContext();
  let s = 77;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 230; i++) {
    const x = rnd() * TW, y = TH * (0.22 + rnd() * 0.56), r = 40 + rnd() * 130;
    const a = 0.1 + rnd() * 0.18;
    // drawn three times across the seam so the tile wraps without a join
    for (const dx of [-TW, 0, TW]) {
      const grd = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      grd.addColorStop(0, `rgba(255,255,255,${a})`);
      grd.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grd;
      g.save();
      g.translate(x + dx, y);
      g.scale(1.9, 0.55);
      g.translate(-(x + dx), -y);
      g.beginPath();
      g.arc(x + dx, y, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  // feathered top and bottom: no band ever shows an edge
  g.globalCompositeOperation = "destination-in";
  const fade = g.createLinearGradient(0, 0, 0, TH);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(0.32, "rgba(0,0,0,1)");
  fade.addColorStop(0.68, "rgba(0,0,0,1)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, TW, TH);
  g.globalCompositeOperation = "source-over";
  tex.refresh();
}

export class SpiritMist {
  private back: Phaser.GameObjects.TileSprite;
  private mid: Phaser.GameObjects.TileSprite;
  private low: Phaser.GameObjects.TileSprite;
  private dense = 0;
  constructor(scene: Phaser.Scene, behindRocks: Phaser.GameObjects.Layer, front: Phaser.GameObjects.Layer) {
    makeTexture(scene);
    const W = scene.scale.width;
    this.back = scene.add.tileSprite(0, 0, W, TH, KEY).setOrigin(0, 0.5).setDepth(40);
    this.mid = scene.add.tileSprite(0, 0, W, TH, KEY).setOrigin(0, 0.5).setDepth(41).setFlipY(true);
    this.low = scene.add.tileSprite(0, 0, W, TH, KEY).setOrigin(0, 0).setDepth(-5);
    behindRocks.add([this.back, this.mid]);
    front.addAt(this.low, 0);
  }

  /** stripX: the painting's own x behind the screen's centre (for how pale it is there) */
  update(o: { W: number; H: number; ground: number; camX: number; t: number; dt: number; stripX: number | null }) {
    const i = o.stripX === null ? 0 : Math.max(0, Math.min(LIGHT.length - 1, Math.floor(o.stripX / TONE_STEP)));
    const light = LIGHT[i] ?? 0.4;
    // pale painting → thick mist; dark → a trace
    const want = Math.max(0.08, Math.min(1, (light - 0.18) / 0.36));
    this.dense += (want - this.dense) * Math.min(1, o.dt * 0.8);
    const k = this.dense;
    const sc = Math.max(1, o.H / 700);
    this.back.setPosition(0, o.ground - o.H * 0.16).setSize(o.W, TH * 1.4 * sc).setTileScale(1.6 * sc, 1.4 * sc).setAlpha(0.95 * k);
    this.back.tilePositionX = o.camX * 0.05 + o.t * 6;
    this.mid.setPosition(0, o.ground + o.H * 0.02).setSize(o.W, TH * 1.2 * sc).setTileScale(1.3 * sc, 1.1 * sc).setAlpha(0.8 * k);
    this.mid.tilePositionX = o.camX * 0.12 - o.t * 9;
    this.low.setPosition(0, o.ground + 10 * sc).setSize(o.W, TH * 1.5 * sc).setTileScale(1.5 * sc, 1.5 * sc).setAlpha(0.75 * k);
    this.low.tilePositionX = o.camX * 0.3 + o.t * 12;
  }

  destroy() {
    this.back.destroy();
    this.mid.destroy();
    this.low.destroy();
  }
}
