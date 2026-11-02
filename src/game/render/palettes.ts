/**
 * The five environments of the journey. Each is a full colour script: sky,
 * celestial body, layer colours, light, terrain, particles and the transition
 * that leads into it. The renderer interpolates between any two of them.
 */
export type ParticleKind = "petal" | "firefly" | "snow" | "maple";
export type Ease = "inOutSine" | "inOutCubic" | "outQuad";

export interface Palette {
  key: string;
  /** four sky stops: zenith → horizon */
  sky: [string, string, string, string];
  celestial: { kind: "sun" | "moon"; color: string; halo: string; x: number; y: number; r: number };
  /** distant range, main range, shaded facets, sunlit rim */
  farBack: string;
  far: [string, string];
  rim: string;
  snow?: string;
  /** midground colours (meaning varies per world) */
  mid: [string, string, string, string];
  /** nearest land: base, dark silhouettes */
  near: [string, string];
  fog: string;
  /** cloud body and underside */
  cloud: [string, string];
  /** what this world's light does to another world's art while we travel into it */
  lightOver: number;
  /** terrain */
  body: number;
  side: number;
  top: number;
  topHi: number;
  earth: number;
  wood: number;
  stone: number;
  accent: string;
  drift: { color: string; kind: ParticleKind; count: number };
  enemyAccent: number;
  transition: { duration: number; ease: Ease };
}

const hex = (s: string) => parseInt(s.slice(1), 16);

export const PALETTES: Palette[] = [
  // A · Countryside at sunset: golden terraces, lilac ranges, a low warm sun
  {
    key: "countryside",
    sky: ["#b9839a", "#e79b7f", "#f5bc7e", "#fbe3a8"],
    celestial: { kind: "sun", color: "#fff2cc", halo: "#ffd59a", x: 0.7, y: 0.42, r: 70 },
    farBack: "#c99192",
    far: ["#73526f", "#5c3f5d"],
    rim: "#ffc28e",
    mid: ["#dca543", "#b97c2a", "#3d2733", "#f7d991"],
    near: ["#5a3b25", "#3c2617"],
    fog: "#f8c995",
    cloud: ["#ffe1b5", "#c98d8c"],
    lightOver: 0xffcfa6,
    body: hex("#3d2719"),
    side: hex("#2a1a10"),
    top: hex("#a88b33"),
    topHi: hex("#ecca66"),
    earth: hex("#6b4527"),
    wood: hex("#6e4a2b"),
    stone: hex("#7f6f62"),
    accent: "#c8402f",
    drift: { color: "#f8bccb", kind: "petal", count: 22 },
    enemyAccent: hex("#c8402f"),
    transition: { duration: 11, ease: "inOutSine" },
  },
  // B · Bamboo forest at night: indigo sky, moonlight, mist, fireflies
  {
    key: "bamboo",
    sky: ["#0c1530", "#18284b", "#2a4466", "#4b6a84"],
    celestial: { kind: "moon", color: "#eef3ff", halo: "#9fb7dc", x: 0.68, y: 0.24, r: 42 },
    farBack: "#2e4762",
    far: ["#1d3049", "#152438"],
    rim: "#a9c0e0",
    mid: ["#1d3d46", "#4f8a8a", "#0d1f27", "#a8d0d0"],
    near: ["#132329", "#09141a"],
    fog: "#5a7a94",
    cloud: ["#3d5878", "#1d2d4a"],
    lightOver: 0x7a88bc,
    body: hex("#111c22"),
    side: hex("#0a1216"),
    top: hex("#30594c"),
    topHi: hex("#86bfa7"),
    earth: hex("#1d2e2c"),
    wood: hex("#4b3b28"),
    stone: hex("#5c686e"),
    accent: "#e2a24a",
    drift: { color: "#dcff8f", kind: "firefly", count: 26 },
    enemyAccent: hex("#e0473a"),
    transition: { duration: 12, ease: "inOutSine" },
  },
  // C · Mountain pass at dawn: rose light on enormous snowy peaks, clouds between them
  {
    key: "pass",
    sky: ["#97a9cf", "#cdbfd6", "#f2d3c6", "#fbe9d9"],
    celestial: { kind: "sun", color: "#fff6ea", halo: "#ffcfc0", x: 0.3, y: 0.6, r: 58 },
    farBack: "#b9b6cc",
    far: ["#6e7898", "#56607f"],
    rim: "#ffd6c6",
    snow: "#f7f1f0",
    mid: ["#3d5a52", "#58786a", "#233630", "#e9eef2"],
    near: ["#353b42", "#22272d"],
    fog: "#ece0e6",
    cloud: ["#fff3f0", "#c9b8cc"],
    lightOver: 0xe6def0,
    body: hex("#2b2f35"),
    side: hex("#1c1f24"),
    top: hex("#717f80"),
    topHi: hex("#d8dfdc"),
    earth: hex("#4a4642"),
    wood: hex("#5a4632"),
    stone: hex("#8b9297"),
    accent: "#c2372f",
    drift: { color: "#ffffff", kind: "snow", count: 30 },
    enemyAccent: hex("#c2372f"),
    transition: { duration: 11, ease: "inOutSine" },
  },
  // D · The old village: a clear spring morning, tiled roofs, white walls, blossom
  {
    key: "village",
    sky: ["#8fb6d6", "#b7d2e4", "#dde9ea", "#f4f0e2"],
    celestial: { kind: "sun", color: "#fffbea", halo: "#fff1c8", x: 0.78, y: 0.2, r: 46 },
    farBack: "#a9bdcc",
    far: ["#4f6c88", "#3e5874"],
    rim: "#eef5f9",
    mid: ["#6f8b5e", "#ece2cf", "#38414f", "#5b3d29"],
    near: ["#414b3a", "#2a3125"],
    fog: "#e7eee8",
    cloud: ["#ffffff", "#c4d4e2"],
    lightOver: 0xf4f7ff,
    body: hex("#30352a"),
    side: hex("#20241b"),
    top: hex("#7f9160"),
    topHi: hex("#cfd9a0"),
    earth: hex("#5b5040"),
    wood: hex("#6b4a30"),
    stone: hex("#8f8c84"),
    accent: "#c8402f",
    drift: { color: "#f8c7d4", kind: "petal", count: 20 },
    enemyAccent: hex("#c8402f"),
    transition: { duration: 11, ease: "inOutSine" },
  },
  // E · Autumn valley: golden afternoon, crimson maples, craggy peaks
  {
    key: "autumn",
    sky: ["#d99a63", "#eeb877", "#f6d397", "#fae8c3"],
    celestial: { kind: "sun", color: "#fff1cf", halo: "#ffcf8a", x: 0.26, y: 0.4, r: 60 },
    farBack: "#c48d78",
    far: ["#7c4239", "#62302e"],
    rim: "#ffcf90",
    mid: ["#b9432a", "#e07a2c", "#3a1f1c", "#e3ad3e"],
    near: ["#4a2518", "#33170f"],
    fog: "#f5cf98",
    cloud: ["#fff0d2", "#d79a74"],
    lightOver: 0xffcf9c,
    body: hex("#3a1d14"),
    side: hex("#28130d"),
    top: hex("#9c5a28"),
    topHi: hex("#e8a04c"),
    earth: hex("#6a3420"),
    wood: hex("#5e3a24"),
    stone: hex("#7c6a60"),
    accent: "#c0352b",
    drift: { color: "#d9532b", kind: "maple", count: 22 },
    enemyAccent: hex("#a92f24"),
    transition: { duration: 12, ease: "inOutSine" },
  },
];

export function paletteFor(stage: number): Palette {
  return PALETTES[((stage % PALETTES.length) + PALETTES.length) % PALETTES.length];
}

// ───────────────────────────── interpolation helpers
export const lerpNum = (a: number, b: number, k: number) => a + (b - a) * k;

export function lerpColor(a: number, b: number, k: number) {
  const r = Math.round(lerpNum((a >> 16) & 255, (b >> 16) & 255, k));
  const g = Math.round(lerpNum((a >> 8) & 255, (b >> 8) & 255, k));
  const bl = Math.round(lerpNum(a & 255, b & 255, k));
  return (r << 16) | (g << 8) | bl;
}
export const lerpHex = (a: string, b: string, k: number) =>
  `#${lerpColor(hex(a), hex(b), k).toString(16).padStart(6, "0")}`;

export function easeFn(e: Ease) {
  switch (e) {
    case "inOutCubic":
      return (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    case "outQuad":
      return (k: number) => 1 - (1 - k) * (1 - k);
    default:
      return (k: number) => -(Math.cos(Math.PI * k) - 1) / 2;
  }
}

/** Terrain colours blended between two worlds (used for the ground under the samurai's feet). */
export function blendTerrain(a: Palette, b: Palette, k: number): Palette {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return {
    ...b,
    body: lerpColor(a.body, b.body, k),
    side: lerpColor(a.side, b.side, k),
    top: lerpColor(a.top, b.top, k),
    topHi: lerpColor(a.topHi, b.topHi, k),
    earth: lerpColor(a.earth, b.earth, k),
    wood: lerpColor(a.wood, b.wood, k),
    stone: lerpColor(a.stone, b.stone, k),
  };
}

export const HERO_INK = 0x0a0b10;
export const HERO_FAR = 0x24262f;
export const ENEMY_INK = 0x1b0d10;
export const ENEMY_FAR = 0x3a2226;
