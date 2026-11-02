/** Colour scripts for each stage: bold flat fields, dark silhouettes, one accent. */
export interface Palette {
  sky: [string, string, string];
  sun: string;
  far: [string, string];
  snow?: string;
  mid: [string, string, string];
  near: [string, string];
  fog: string;
  /** terrain */
  body: number;
  side: number;
  top: number;
  topHi: number;
  wood: number;
  stone: number;
  accent: string;
  /** falling particles */
  drift: { color: string; kind: "petal" | "leaf" | "snow" | "ember" };
  /** enemy accent for this world */
  enemyAccent: number;
}

const hex = (s: string) => parseInt(s.slice(1), 16);

export const PALETTES: Palette[] = [
  // Countryside: warm yellow fields against deep indigo mountains
  {
    sky: ["#f7ecd0", "#f4dca6", "#efc27a"],
    sun: "#fff6dd",
    far: ["#3b4a7c", "#2c3866"],
    mid: ["#d9a23c", "#bf8526", "#2a2433"],
    near: ["#4a3520", "#33241a"],
    fog: "#f2d9a6",
    body: hex("#3a2a1a"),
    side: hex("#2a1e12"),
    top: hex("#9a8a2e"),
    topHi: hex("#d8c25a"),
    wood: hex("#6b4a2b"),
    stone: hex("#6f6a63"),
    accent: "#c8402f",
    drift: { color: "#f6b9c8", kind: "petal" },
    enemyAccent: hex("#c8402f"),
  },
  // Bamboo forest: deep teal with green highlights
  {
    sky: ["#d9ebe1", "#b4d6c6", "#8fc0ac"],
    sun: "#f1fbf3",
    far: ["#2f5f5c", "#244d4b"],
    mid: ["#1f4f48", "#5a9e85", "#123532"],
    near: ["#1a2c26", "#0f1d19"],
    fog: "#a8d4c1",
    body: hex("#15231f"),
    side: hex("#0d1714"),
    top: hex("#3d6b4c"),
    topHi: hex("#7fb07a"),
    wood: hex("#5b4a2c"),
    stone: hex("#4f5c56"),
    accent: "#d24a3a",
    drift: { color: "#7fb98d", kind: "leaf" },
    enemyAccent: hex("#d24a3a"),
  },
  // Mountain pass: pale blue morning, snow peaks, dark green pines
  {
    sky: ["#eef3f7", "#d4e2ee", "#b3cbe0"],
    sun: "#ffffff",
    far: ["#5d708f", "#4b5c79"],
    snow: "#f4f8fb",
    mid: ["#2e4c41", "#3f6555", "#1c2f29"],
    near: ["#30353c", "#1f2328"],
    fog: "#dfe9f1",
    body: hex("#272b31"),
    side: hex("#1a1d22"),
    top: hex("#6d7b80"),
    topHi: hex("#c9d4d8"),
    wood: hex("#5a4632"),
    stone: hex("#7b8489"),
    accent: "#c2372f",
    drift: { color: "#ffffff", kind: "snow" },
    enemyAccent: hex("#c2372f"),
  },
  // Ancient village: burnt orange sunset, muted red land
  {
    sky: ["#f6c27a", "#ef9a54", "#d9643a"],
    sun: "#ffe2b0",
    far: ["#8e3d34", "#77302b"],
    mid: ["#5c2329", "#7a3634", "#3a161b"],
    near: ["#3a1e1b", "#26110f"],
    fog: "#f0a868",
    body: hex("#2e1715"),
    side: hex("#1f0e0d"),
    top: hex("#7a4030"),
    topHi: hex("#c27a4f"),
    wood: hex("#6e3f28"),
    stone: hex("#6a5550"),
    accent: "#ffd27a",
    drift: { color: "#ffd0a0", kind: "ember" },
    enemyAccent: hex("#ffcf6e"),
  },
  // Mountain temple: pale cream sky, dark navy mountains, black and vermilion
  {
    sky: ["#f3ecdc", "#ebdfc4", "#dfcba4"],
    sun: "#fff9ea",
    far: ["#26395c", "#1d2d4b"],
    snow: "#e9edf3",
    mid: ["#1a2843", "#2b3c5e", "#0f1729"],
    near: ["#232b3d", "#151b29"],
    fog: "#e6d9bd",
    body: hex("#1b2232"),
    side: hex("#121826"),
    top: hex("#6f7480"),
    topHi: hex("#bcc0c8"),
    wood: hex("#5a3a2a"),
    stone: hex("#8b8f99"),
    accent: "#c0352b",
    drift: { color: "#f6c3cf", kind: "petal" },
    enemyAccent: hex("#c0352b"),
  },
];

/** Dusk tint for the looping journey. */
export function paletteFor(stage: number): Palette {
  const base = PALETTES[stage % PALETTES.length];
  if (stage < PALETTES.length) return base;
  return {
    ...base,
    sky: ["#3d3560", "#7a4c72", "#d27a62"],
    sun: "#ffd7a8",
    fog: "#b07a86",
  };
}

export const HERO_INK = 0x0a0b10;
export const HERO_FAR = 0x24262f;
export const ENEMY_INK = 0x1b0d10;
export const ENEMY_FAR = 0x3a2226;
