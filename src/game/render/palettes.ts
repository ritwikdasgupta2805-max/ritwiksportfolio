/**
 * The five environments of the journey. Each is a full colour script: sky,
 * celestial body, layer colours, light, terrain, particles and the transition
 * that leads into it. The renderer interpolates between any two of them.
 */
export type ParticleKind = "petal" | "firefly" | "snow" | "maple";
export type Ease = "inOutSine" | "inOutCubic" | "outQuad";

export interface Palette {
  key: string;
  /** which backdrop art family paints this world (0 countryside, 1 bamboo, 2 peaks, 3 village, 4 valley) */
  art: number;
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
    art: 0,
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
    art: 1,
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
    art: 2,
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
    art: 3,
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
    art: 4,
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

const P = (base: Palette, o: Partial<Palette>): Palette => ({ ...base, ...o });
const [COUNTRY, BAMBOO, PASS, VILLAGE, AUTUMN] = PALETTES;

/** Campaign worlds and encounter moods. Worlds whose bespoke art is still pending reuse the nearest art family. */
export const WORLD_PALETTES: Palette[] = [
  P(PASS, {
    key: "snow", art: 2,
    sky: ["#7f93b9", "#a9b8d2", "#d6dfea", "#eef2f6"],
    celestial: { kind: "sun", color: "#fbfdff", halo: "#dfe8f6", x: 0.74, y: 0.3, r: 48 },
    farBack: "#b8c4d6", far: ["#6a7a98", "#53627f"], rim: "#f4f8ff", snow: "#ffffff",
    mid: ["#5d7280", "#7d93a0", "#2e3c47", "#f1f5f8"], near: ["#3c4650", "#272f37"], fog: "#e7edf4",
    cloud: ["#ffffff", "#b9c6d8"], lightOver: 0xe8f0ff,
    top: hex("#c9d4dc"), topHi: hex("#ffffff"), body: hex("#2d343c"), side: hex("#1d2228"), earth: hex("#4b5560"),
    drift: { color: "#ffffff", kind: "snow", count: 46 },
  }),
  P(AUTUMN, {
    key: "temple", art: 4,
    sky: ["#55627a", "#8a8f9e", "#c4b9a8", "#e6d8bd"],
    celestial: { kind: "sun", color: "#fff3dc", halo: "#e6cfa8", x: 0.66, y: 0.36, r: 54 },
    farBack: "#8f95a0", far: ["#4b5462", "#3a414e"], rim: "#f0dfbf",
    mid: ["#5f6b4e", "#8c8a72", "#262a2a", "#c7b98e"], near: ["#373b33", "#22251f"], fog: "#cfc8b8",
    cloud: ["#ece3d2", "#8f8f98"], lightOver: 0xe6dcc8,
    top: hex("#6f7563"), topHi: hex("#b8b89a"), body: hex("#2b2d29"), side: hex("#1b1d1a"), earth: hex("#4a4a40"), stone: hex("#9a958a"),
    drift: { color: "#c8b88a", kind: "maple", count: 12 }, enemyAccent: hex("#b0402f"),
  }),
  P(VILLAGE, {
    key: "castle", art: 3,
    sky: ["#1b1a26", "#33303f", "#57505c", "#8a7b78"],
    celestial: { kind: "moon", color: "#f2e6d0", halo: "#9c8a80", x: 0.72, y: 0.24, r: 40 },
    farBack: "#4a4452", far: ["#2c2834", "#211e28"], rim: "#c9a88a",
    mid: ["#3a3a36", "#8e8678", "#141418", "#5a3528"], near: ["#24221f", "#141311"], fog: "#5e5660",
    cloud: ["#6a6070", "#2a2632"], lightOver: 0x8a7c8a,
    top: hex("#4c4a40"), topHi: hex("#8a8670"), body: hex("#1c1b18"), side: hex("#111110"), earth: hex("#35322b"),
    drift: { color: "#e88a4a", kind: "firefly", count: 14 }, enemyAccent: hex("#d24a2c"),
  }),
  P(PASS, {
    key: "volcano", art: 2,
    sky: ["#1e0f12", "#4a1a16", "#8f3318", "#e06a24"],
    celestial: { kind: "sun", color: "#ffd27a", halo: "#ff7a2a", x: 0.36, y: 0.5, r: 60 },
    farBack: "#5a2a22", far: ["#2e1512", "#200d0b"], rim: "#ff8a3a", snow: "#3a1a14",
    mid: ["#3a1e16", "#5a2a1a", "#160a08", "#ff7a2a"], near: ["#2a1410", "#170b08"], fog: "#8a3a22",
    cloud: ["#6a2a1c", "#2a1210"], lightOver: 0xff9a6a,
    top: hex("#4a2a1e"), topHi: hex("#ff8a3a"), body: hex("#1e100c"), side: hex("#140a08"), earth: hex("#3a1c12"),
    drift: { color: "#ffb04a", kind: "firefly", count: 30 }, enemyAccent: hex("#ffb04a"),
  }),
  P(COUNTRY, {
    key: "coast", art: 0,
    sky: ["#5b8fbf", "#8fbadb", "#cfe3ee", "#f3efe2"],
    celestial: { kind: "sun", color: "#fffbe8", halo: "#fff0c0", x: 0.62, y: 0.3, r: 50 },
    farBack: "#9fbcd2", far: ["#4d7292", "#3c5c7a"], rim: "#f2f8fc",
    mid: ["#4f8a8f", "#6fb0b0", "#1f3a44", "#e4f0ea"], near: ["#3a4f52", "#24343a"], fog: "#dfecef",
    cloud: ["#ffffff", "#bcd2e2"], lightOver: 0xf0f8ff,
    top: hex("#9a9a74"), topHi: hex("#e8e2b4"), body: hex("#2e3433"), side: hex("#1e2424"), earth: hex("#5a5444"),
    drift: { color: "#ffffff", kind: "petal", count: 10 }, enemyAccent: hex("#c8402f"),
  }),
  P(COUNTRY, {
    key: "night", art: 0,
    sky: ["#070b1a", "#111a33", "#1f2c4a", "#3a4a66"],
    celestial: { kind: "moon", color: "#f4f2e6", halo: "#9aa8c8", x: 0.7, y: 0.22, r: 40 },
    farBack: "#26304a", far: ["#161e33", "#10162a"], rim: "#b8c6e6",
    mid: ["#25344a", "#3a4f66", "#0b1220", "#e8c070"], near: ["#141c28", "#0b111a"], fog: "#3a4862",
    cloud: ["#3a4866", "#141c30"], lightOver: 0x7a86b0,
    top: hex("#3a4a4a"), topHi: hex("#8aa0a0"), body: hex("#121820"), side: hex("#0b0f15"), earth: hex("#222a30"),
    drift: { color: "#f0e08a", kind: "firefly", count: 24 }, enemyAccent: hex("#e0473a"),
  }),
  P(BAMBOO, {
    key: "otherworld", art: 1,
    sky: ["#14081f", "#2e1240", "#5a2a6a", "#b0608a"],
    celestial: { kind: "moon", color: "#ffd6f0", halo: "#c070c0", x: 0.4, y: 0.3, r: 56 },
    farBack: "#4a2a5e", far: ["#2a1640", "#1e0f30"], rim: "#f0a0e0",
    mid: ["#2a1a40", "#7a4a9a", "#120a1e", "#f0b0f0"], near: ["#1a1028", "#0f0818"], fog: "#6a3a7a",
    cloud: ["#5a2a6a", "#200e30"], lightOver: 0xc090d0,
    top: hex("#4a2a5a"), topHi: hex("#d090e0"), body: hex("#140c1e"), side: hex("#0c0614"), earth: hex("#2a1838"),
    drift: { color: "#f0a0ff", kind: "firefly", count: 30 }, enemyAccent: hex("#ff5ad0"),
  }),
  // Boss Encounter 1: the old village at dusk, lanterns lit
  P(VILLAGE, {
    key: "village-dusk", art: 3,
    sky: ["#4a3050", "#a0506a", "#e8865a", "#f8c48a"],
    celestial: { kind: "sun", color: "#ffe2b0", halo: "#ff9a6a", x: 0.78, y: 0.46, r: 64 },
    farBack: "#9a6a7a", far: ["#5a3a58", "#462c48"], rim: "#ffb88a",
    mid: ["#5a4a3a", "#e8c8a8", "#2a1e28", "#4a2a1e"], near: ["#3a2a24", "#241814"], fog: "#f0a88a",
    cloud: ["#ffc8a0", "#a0607a"], lightOver: 0xffb89a,
    top: hex("#7a6a40"), topHi: hex("#e8b86a"), body: hex("#2c2018"), side: hex("#1c1410"), earth: hex("#4a3424"),
    drift: { color: "#ffd0a0", kind: "petal", count: 18 }, enemyAccent: hex("#d03a2a"),
  }),
];

const BY_KEY = new Map<string, Palette>([...PALETTES, ...WORLD_PALETTES].map((p) => [p.key, p]));
export function paletteByKey(key: string): Palette {
  return BY_KEY.get(key) ?? PALETTES[0];
}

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

// ───────────────────────────── graphic-novel colour direction
// Each world is composed from a few hard contrasts set side by side (complements
// in adjacent fields) rather than one blended mood. Values override the base
// palettes above; the structure and art families are unchanged.
type Over = Partial<Omit<Palette, "body" | "side" | "top" | "topHi" | "earth" | "wood" | "stone" | "enemyAccent" | "lightOver">> & {
  body?: string; side?: string; top?: string; topHi?: string; earth?: string; wood?: string; stone?: string; enemyAccent?: string; lightOver?: number;
};
function art(p: Palette, o: Over) {
  const nums = ["body", "side", "top", "topHi", "earth", "wood", "stone", "enemyAccent"] as const;
  const out: Record<string, unknown> = { ...o };
  for (const k of nums) if (typeof o[k] === "string") out[k] = hex(o[k] as string);
  Object.assign(p, out);
}
const byKey = (k: string) => paletteByKey(k);

// Autumn Valley — orange and gold against magenta, violet and indigo
art(byKey("autumn"), {
  sky: ["#2e1a66", "#a8307a", "#f2643a", "#ffd25e"],
  celestial: { kind: "sun", color: "#fff4c2", halo: "#ffb347", x: 0.26, y: 0.4, r: 62 },
  farBack: "#c2487a", far: ["#5a2a7a", "#3a1d5c"], rim: "#ffd25e",
  mid: ["#e8302e", "#ff8a2a", "#2a1240", "#ffd25e"], near: ["#4a1a4a", "#2a0f2e"], fog: "#ff9a6a",
  cloud: ["#ffe0a0", "#c24a7a"], lightOver: 0xffc8a0,
  body: "#3a1438", side: "#240a24", top: "#f07a2a", topHi: "#ffd25e", earth: "#7a2a4a", wood: "#6a3a2a", stone: "#9a6a9a",
  drift: { color: "#ff5a2a", kind: "maple", count: 22 }, enemyAccent: "#ff3d6a",
});
// Old Village — vermilion and pink against turquoise, cream and deep blue
art(byKey("village"), {
  sky: ["#163a7a", "#2a9ab8", "#9fe3d6", "#fff0d8"],
  celestial: { kind: "sun", color: "#fff8e0", halo: "#ffc8d8", x: 0.78, y: 0.22, r: 48 },
  farBack: "#6ab8c8", far: ["#1e4a8a", "#16346a"], rim: "#fff0d8",
  mid: ["#2fa88a", "#fff0d8", "#1a2a5a", "#e0402a"], near: ["#1e4a6a", "#10284a"], fog: "#d8f4ec",
  cloud: ["#ffffff", "#ffb0c8"], lightOver: 0xf0fff8,
  body: "#16284a", side: "#0c1830", top: "#3ac0a0", topHi: "#d8fff0", earth: "#2a4a7a", wood: "#c8402a", stone: "#9ab0c8",
  drift: { color: "#ff9ac0", kind: "petal", count: 20 }, enemyAccent: "#e0402a",
});
// Boss Encounter 1 — the village at dusk: hot magenta and orange over turquoise roofs
art(byKey("village-dusk"), {
  sky: ["#2a1a6a", "#c02a7a", "#ff6a3a", "#ffc86a"],
  celestial: { kind: "sun", color: "#fff0c8", halo: "#ff8a5a", x: 0.78, y: 0.46, r: 66 },
  farBack: "#d0507a", far: ["#4a2a8a", "#32206a"], rim: "#ffc86a",
  mid: ["#1a8a8a", "#ffe0c0", "#1a1a4a", "#ff4a3a"], near: ["#2a1a4a", "#180e30"], fog: "#ff9a8a",
  cloud: ["#ffd0a0", "#a03a8a"], lightOver: 0xffb8c0,
  body: "#20143a", side: "#120a24", top: "#2ab8a8", topHi: "#a8fff0", earth: "#4a2a5a", wood: "#d0402a", stone: "#a08ab0",
  drift: { color: "#ffd0e0", kind: "petal", count: 18 }, enemyAccent: "#ff3d6a",
});
// Bamboo Forest — electric green and cyan in deep blue, with magenta sparks
art(byKey("bamboo"), {
  sky: ["#06102e", "#0e2a5a", "#0f6a8a", "#2ad0c8"],
  celestial: { kind: "moon", color: "#e8fff8", halo: "#4ae0ff", x: 0.68, y: 0.24, r: 42 },
  farBack: "#123a6a", far: ["#0c2650", "#081a3a"], rim: "#4ae0ff",
  mid: ["#0a3a4a", "#4aff9a", "#041a24", "#c0ffe0"], near: ["#082a32", "#04141a"], fog: "#2a8aa8",
  cloud: ["#1e4a7a", "#0a1a3a"], lightOver: 0x6ac8ff,
  body: "#06161e", side: "#030c10", top: "#2ae08a", topHi: "#c0ffe0", earth: "#0a2a30", stone: "#4a6a8a",
  drift: { color: "#ff4ad0", kind: "firefly", count: 26 }, enemyAccent: "#ff3db0",
});
// Mountain Pass / Snow Mountains — icy cyan and electric blue, violet shadow, pink light
for (const k of ["pass", "snow"]) {
  art(byKey(k), {
    sky: ["#2a2a8a", "#5a6aff", "#9ad8ff", "#ffd0e8"],
    celestial: { kind: "sun", color: "#ffffff", halo: "#ffb0d8", x: k === "pass" ? 0.3 : 0.74, y: k === "pass" ? 0.6 : 0.3, r: 54 },
    farBack: "#a0b8ff", far: ["#4a3ab0", "#2e2680"], rim: "#ffd0f0", snow: "#f0fbff",
    mid: ["#2a5a9a", "#4a8ad0", "#141e50", "#eaf8ff"], near: ["#2a2a6a", "#16164a"], fog: "#d8e8ff",
    cloud: ["#ffffff", "#c8a8ff"], lightOver: 0xe0e8ff,
    body: "#20205a", side: "#121238", top: "#9ae8ff", topHi: "#ffffff", earth: "#3a3a8a", stone: "#8aa0d0",
    enemyAccent: "#ff3d8b",
  });
}
// Countryside (the endless journey's first world) — gold terraces under a magenta-violet sunset
art(byKey("countryside"), {
  sky: ["#4a1e7a", "#d0407a", "#ff8a4a", "#ffd86a"],
  farBack: "#e07aa0", far: ["#7a3a9a", "#5a2a7a"], rim: "#ffd86a",
  mid: ["#ffb83a", "#e88a2a", "#3a1a4a", "#fff0a0"], near: ["#6a2a5a", "#3a1438"], fog: "#ffb08a",
  cloud: ["#ffe8b0", "#e070a0"], lightOver: 0xffd0b0,
  body: "#3a1438", side: "#240a24", top: "#e8b03a", topHi: "#fff0a0", earth: "#7a3a4a", stone: "#9a7aa0",
  enemyAccent: "#ff3d6a",
});
// Ancient Temple — warm yellow and cream against crimson and indigo
art(byKey("temple"), {
  sky: ["#1e1e5a", "#3a3a8a", "#e8b85a", "#fff0c8"],
  farBack: "#8a7ab0", far: ["#2a2a6a", "#1e1e4a"], rim: "#ffe08a",
  mid: ["#c0302a", "#ffcc4a", "#1a1a3a", "#fff0c8"], near: ["#2a1a3a", "#160e22"], fog: "#f0d8a8",
  cloud: ["#fff0c8", "#7a6ab0"], lightOver: 0xfff0c8,
  body: "#1e1830", side: "#120e1e", top: "#e8b84a", topHi: "#fff0c8", earth: "#5a2a3a", stone: "#c8b890",
  enemyAccent: "#d0302a",
});
// Dark Castle — deep violet and black, magenta and cyan edges
art(byKey("castle"), {
  sky: ["#0a0618", "#2a0e4a", "#6a1a7a", "#d02a8a"],
  farBack: "#4a1a6a", far: ["#1e0a34", "#140624"], rim: "#2ae6ff",
  mid: ["#2a1a40", "#c8a0d8", "#0a0612", "#ff2a8a"], near: ["#1a0a28", "#0c0414"], fog: "#5a2a7a",
  cloud: ["#6a2a8a", "#1a0a2a"], lightOver: 0xc080ff,
  body: "#140a20", side: "#0a0412", top: "#6a2a8a", topHi: "#2ae6ff", earth: "#2a1040", stone: "#6a5a8a",
  drift: { color: "#2ae6ff", kind: "firefly", count: 16 }, enemyAccent: "#ff2a8a",
});
// Volcanic Lands — orange and crimson against violet and black, pink heat
art(byKey("volcano"), {
  sky: ["#12061a", "#4a0e3a", "#d02a3a", "#ff8a2a"],
  farBack: "#6a1a4a", far: ["#2a0a2a", "#1a061a"], rim: "#ff8ab0",
  mid: ["#3a0e2a", "#ff5a2a", "#120610", "#ffb04a"], near: ["#2a0a1e", "#140510"], fog: "#c02a4a",
  cloud: ["#8a2a4a", "#2a0a1a"], lightOver: 0xff9a8a,
  body: "#1e0812", side: "#12040a", top: "#ff5a2a", topHi: "#ffd04a", earth: "#4a0e2a", stone: "#6a3a5a",
  drift: { color: "#ffb04a", kind: "firefly", count: 30 }, enemyAccent: "#ff8ab0",
});
// Coastal Japan — turquoise and cyan water light, coral and yellow, deep blue
art(byKey("coast"), {
  sky: ["#0e2a7a", "#1ab0d0", "#8af0e8", "#fff4a8"],
  farBack: "#4ac8d8", far: ["#1a4aa0", "#123a80"], rim: "#fff4a8",
  mid: ["#1ab8b0", "#ff7a6a", "#0e2050", "#fff0b0"], near: ["#164a7a", "#0c2a50"], fog: "#c8fff4",
  cloud: ["#ffffff", "#ff9a8a"], lightOver: 0xf0fffa,
  body: "#12285a", side: "#0a1838", top: "#ffd46a", topHi: "#fffad0", earth: "#2a5a8a", stone: "#9ac8d8",
  enemyAccent: "#ff5a4a",
});
// Countryside at Night — indigo and electric blue, magenta shadows, lantern orange
art(byKey("night"), {
  sky: ["#04061e", "#0c1650", "#1e3aa0", "#5a2a8a"],
  farBack: "#1e2a7a", far: ["#0e1450", "#080c36"], rim: "#4a8aff",
  mid: ["#16206a", "#3a5ad0", "#06082a", "#ff9a2a"], near: ["#0e1240", "#060826"], fog: "#3a2a8a",
  cloud: ["#2a3a8a", "#0a0e30"], lightOver: 0x7a8aff,
  body: "#080c2a", side: "#04061a", top: "#2a4ac0", topHi: "#8ab0ff", earth: "#1a1650", stone: "#4a4a9a",
  drift: { color: "#ffb04a", kind: "firefly", count: 24 }, enemyAccent: "#ff3db0",
});
// Otherworldly Realm — cyan, magenta, yellow and violet in combinations that should not sit together
art(byKey("otherworld"), {
  sky: ["#14002a", "#6a00a0", "#ff2ab0", "#ffe62a"],
  farBack: "#2ae6ff", far: ["#3a0a6a", "#24064a"], rim: "#ffe62a",
  mid: ["#2a0a4a", "#2ae6ff", "#10021e", "#ffe62a"], near: ["#1e0640", "#100224"], fog: "#a02ad0",
  cloud: ["#ff7ad8", "#2a0a5a"], lightOver: 0xe0a0ff,
  body: "#14062a", side: "#0a0218", top: "#ff2ab0", topHi: "#ffe62a", earth: "#2a0a4a", stone: "#6a4ab0",
  drift: { color: "#2ae6ff", kind: "firefly", count: 30 }, enemyAccent: "#ffe62a",
});
