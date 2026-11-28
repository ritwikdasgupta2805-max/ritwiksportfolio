/**
 * Illustrated boss characters, painted procedurally on canvas: every body part
 * is its own shaded, outlined texture (lacquered plates, silk lacing, cloth
 * folds, steel, faces), assembled on a skeleton and animated joint by joint.
 *
 * Units are world units (the samurai is 68 tall). Parts are painted at PX
 * pixels per unit so they stay crisp in the close-up entrance card too.
 *
 * Local frames: limbs hang down from their pivot (+y), the torso and head rise
 * from theirs (−y), weapons point forward (+x) from the grip.
 */
export const PX = 8;

export interface PartTex {
  canvas: HTMLCanvasElement;
  /** pivot in canvas pixels */
  px: number;
  py: number;
}
export type Parts = Record<string, PartTex>;

export type G = CanvasRenderingContext2D;
export type Pt = [number, number];

export const INK = "#120a0d";

export function part(w: number, h: number, pivotX: number, pivotY: number, draw: (g: G) => void): PartTex {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * PX);
  c.height = Math.ceil(h * PX);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.scale(PX, PX);
  g.translate(pivotX, pivotY);
  g.lineJoin = "round";
  g.lineCap = "round";
  draw(g);
  return { canvas: c, px: pivotX * PX, py: pivotY * PX };
}

export function path(g: G, pts: Pt[], close = true) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (close) g.closePath();
}
/** smooth closed shape through points (quadratic midpoints) */
export function blob(g: G, pts: Pt[]) {
  g.beginPath();
  const n = pts.length;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = mid(pts[n - 1], pts[0]);
  g.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i], pts[(i + 1) % n]);
    g.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  g.closePath();
}
export function lin(g: G, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [k, c] of stops) gr.addColorStop(k, c);
  return gr;
}
export function rad(g: G, x: number, y: number, r: number, stops: [number, string][]) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [k, c] of stops) gr.addColorStop(k, c);
  return gr;
}
export function ink(g: G, w = 0.9, c = INK) {
  g.lineWidth = w;
  g.strokeStyle = c;
  g.stroke();
}
/** fill then outline the current path */
export function fo(g: G, fill: string | CanvasGradient, w = 0.9) {
  g.fillStyle = fill;
  g.fill();
  ink(g, w);
}
/** clip subsequent drawing to the current path */
export function clipTo(g: G, f: () => void) {
  g.save();
  g.clip();
  f();
  g.restore();
}

// ───────────────────────────── palettes
export const CRIMSON = { base: "#a8161f", dark: "#5c0a12", deep: "#3a0509", hi: "#e2464a", spec: "rgba(255,190,170,0.55)" };
export const GOLD = { base: "#c9973a", hi: "#ffe9a6", dark: "#7a5418" };
export const STEEL = { base: "#8e98a4", hi: "#f2f6fb", dark: "#39404b" };
export const LACE = "#1b1116";

/** A lacquered plate band with silk lacing (odoshi) running through it. */
export function lames(g: G, x0: number, x1: number, y0: number, y1: number, rows: number, opts: { lace?: string; taper?: number; c?: typeof CRIMSON } = {}) {
  const c = opts.c ?? CRIMSON;
  const h = (y1 - y0) / rows;
  const taper = opts.taper ?? 0;
  for (let i = 0; i < rows; i++) {
    const a = y0 + i * h, b = a + h * 0.86;
    const ta = taper * (i / rows), tb = taper * ((i + 1) / rows);
    path(g, [[x0 + ta, a], [x1 - ta, a], [x1 - tb, b], [x0 + tb, b]]);
    fo(g, lin(g, 0, a, 0, b, [[0, c.hi], [0.35, c.base], [1, c.dark]]), 0.55);
    // specular glint along the plate's upper edge
    g.strokeStyle = c.spec;
    g.lineWidth = 0.35;
    g.beginPath();
    g.moveTo(x0 + ta + 1, a + 0.5);
    g.lineTo(x1 - ta - 1, a + 0.5);
    g.stroke();
    // lacing
    g.strokeStyle = opts.lace ?? LACE;
    g.lineWidth = 0.55;
    for (let x = x0 + ta + 1.6; x < x1 - ta - 0.8; x += 2.1) {
      g.beginPath();
      g.moveTo(x, a - 0.2);
      g.lineTo(x, a + h * 0.3);
      g.stroke();
    }
  }
}

export function rivets(g: G, pts: Pt[], r = 0.55) {
  for (const [x, y] of pts) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = rad(g, x - r * 0.3, y - r * 0.3, r * 1.4, [[0, GOLD.hi], [0.5, GOLD.base], [1, GOLD.dark]]);
    g.fill();
  }
}

/** Cloth fold lines (shaded strokes) inside a clipped garment. */
export function folds(g: G, lines: Pt[][], dark = "rgba(0,0,0,0.45)", light = "rgba(255,255,255,0.12)") {
  for (const l of lines) {
    g.beginPath();
    g.moveTo(l[0][0], l[0][1]);
    for (let i = 1; i < l.length; i++) g.lineTo(l[i][0], l[i][1]);
    g.strokeStyle = dark;
    g.lineWidth = 0.8;
    g.stroke();
    g.beginPath();
    g.moveTo(l[0][0] + 0.6, l[0][1]);
    for (let i = 1; i < l.length; i++) g.lineTo(l[i][0] + 0.6, l[i][1]);
    g.strokeStyle = light;
    g.lineWidth = 0.4;
    g.stroke();
  }
}

// ───────────────────────────── Crimson Ronin
/**
 * Skeleton (units): hip 47 above the feet, torso 34, thigh 24, shin 23,
 * upper arm 15, forearm 14. About 106 tall to the crest: ~1.55 × the samurai.
 */
export const RONIN = { hip: 47, torso: 34, thigh: 24, shin: 23, upper: 15, fore: 14, sword: 50 };

export function paintRonin(): Parts {
  const P: Parts = {};
  const R = RONIN;

  // hakama thigh (dark silk) with a crimson haidate apron of small plates
  const thigh = (back: boolean) =>
    part(22, R.thigh + 8, 11, 3, (g) => {
      const cloth = back ? "#1a1418" : "#2a2027";
      blob(g, [[-7, -2], [7, -2.5], [8.5, R.thigh * 0.5], [7, R.thigh + 3], [-6, R.thigh + 3], [-8, R.thigh * 0.45]]);
      fo(g, lin(g, -8, 0, 8, 0, [[0, cloth], [0.55, back ? "#2a2229" : "#3c3038"], [1, "#100c0f"]]));
      clipTo(g, () => folds(g, [[[-3, 0], [-4, R.thigh]], [[2, 1], [3.5, R.thigh + 2]], [[5, 4], [6, R.thigh - 2]]]));
      if (!back) {
        // haidate: thigh guard, small lacquered scales on cloth
        path(g, [[-6, 1], [6, 0.5], [5.5, R.thigh * 0.62], [-5.5, R.thigh * 0.66]]);
        clipTo(g, () => {
          g.fillStyle = "#24171b";
          g.fillRect(-7, 0, 14, R.thigh);
          for (let y = 1.5; y < R.thigh * 0.66; y += 2.6)
            for (let x = -5.5 + ((y / 2.6) % 2) * 1.2; x < 6; x += 2.4) {
              blob(g, [[x - 1, y], [x + 1, y], [x + 1.1, y + 1.8], [x - 1.1, y + 1.8]]);
              g.fillStyle = lin(g, 0, y, 0, y + 2, [[0, CRIMSON.hi], [1, CRIMSON.dark]]);
              g.fill();
            }
        });
        ink(g, 0.6);
      }
    });
  P.thighB = thigh(true);
  P.thighF = thigh(false);

  // shin: suneate (lacquered splints, gold hinges) and a straw-bound tabi foot pointing forward
  const shin = (back: boolean) =>
    part(22, R.shin + 8, 8, 2, (g) => {
      const tone = back ? 0.7 : 1;
      // foot
      blob(g, [[-4.5, R.shin - 3], [3, R.shin - 3.5], [10, R.shin - 1], [11, R.shin + 1.5], [-4.5, R.shin + 1.6]]);
      fo(g, lin(g, 0, R.shin - 3, 0, R.shin + 1.6, [[0, back ? "#3a3236" : "#5a4e52"], [1, "#16100f"]]));
      g.strokeStyle = "#a08a5a";
      g.lineWidth = 0.5;
      for (const x of [-1.5, 2.5, 6]) {
        g.beginPath();
        g.moveTo(x, R.shin - 2.8);
        g.lineTo(x + 1.2, R.shin + 1.2);
        g.stroke();
      }
      // shin guard
      path(g, [[-4.4, -1], [4.6, -1.5], [4.2, R.shin - 3], [-3.8, R.shin - 2.6]]);
      fo(g, lin(g, -4, 0, 4.5, 0, [[0, back ? CRIMSON.deep : CRIMSON.dark], [0.45, back ? CRIMSON.dark : CRIMSON.base], [0.7, back ? CRIMSON.base : CRIMSON.hi], [1, CRIMSON.deep]]));
      clipTo(g, () => {
        g.strokeStyle = "rgba(0,0,0,0.55)";
        g.lineWidth = 0.6;
        for (const x of [-1.6, 1.3]) {
          g.beginPath();
          g.moveTo(x, -1);
          g.lineTo(x * 0.85, R.shin - 2);
          g.stroke();
        }
        g.strokeStyle = `rgba(255,200,180,${0.35 * tone})`;
        g.lineWidth = 0.4;
        g.beginPath();
        g.moveTo(2.6, 0);
        g.lineTo(2.3, R.shin - 4);
        g.stroke();
      });
      // gold knee cap and straps
      blob(g, [[-4.5, -3.5], [4.5, -4], [5, 1.5], [-4.5, 1.8]]);
      fo(g, lin(g, 0, -4, 0, 2, [[0, GOLD.hi], [0.5, GOLD.base], [1, GOLD.dark]]), 0.6);
      g.fillStyle = "#1a1012";
      g.fillRect(-4.4, R.shin * 0.4, 8.8, 1.2);
      g.fillRect(-4.2, R.shin * 0.75, 8.4, 1.2);
    });
  P.shinB = shin(true);
  P.shinF = shin(false);

  // armour skirt: kusazuri panels fanned from the waist
  P.skirt = part(38, 22, 19, 2, (g) => {
    const panels: [number, number, number][] = [[-14, -6, 0.8], [-6.5, 1, 1], [1, 8.5, 1], [8, 15.5, 0.85]];
    for (const [a, b, tone] of panels) {
      const c = tone < 1 ? { ...CRIMSON, hi: CRIMSON.base, base: CRIMSON.dark } : CRIMSON;
      g.save();
      lames(g, a, b, 0, 17.5, 4, { c, taper: -0.8, lace: "#2a0e12" });
      g.restore();
      // gold edging on the lowest lame
      g.fillStyle = lin(g, 0, 15.5, 0, 17.5, [[0, GOLD.hi], [1, GOLD.dark]]);
      g.fillRect(a - 0.6, 15.6, b - a + 1.2, 1.2);
    }
    // the obi knot over the waist
    blob(g, [[-15, -2], [15, -2.4], [15.5, 2.2], [-15.5, 2.4]]);
    fo(g, lin(g, 0, -2.4, 0, 2.4, [[0, "#3a2a30"], [0.5, "#1a1215"], [1, "#0c0809"]]), 0.6);
    g.strokeStyle = GOLD.base;
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(-15, 0);
    g.lineTo(15, -0.2);
    g.stroke();
  });

  // torso: the dō, laced crimson lames under a gold-rimmed chest plate, broad and heavy
  P.torso = part(34, R.torso + 10, 17, R.torso + 4, (g) => {
    const T = R.torso;
    const body: Pt[] = [[-9.5, 0], [9, 0], [12.5, -T * 0.55], [13, -T + 3], [6, -T - 1.5], [-6, -T - 1.5], [-12, -T + 3.5], [-11.5, -T * 0.5]];
    blob(g, body);
    fo(g, "#1b1014", 1.1);
    clipTo(g, () => {
      lames(g, -14, 14, -T * 0.62, 0.5, 5, { taper: -0.4 });
      // chest plate (munaita) with a gold rim and a family crest
      blob(g, [[-12, -T + 2], [12.5, -T + 2], [12, -T * 0.6], [-11.5, -T * 0.58]]);
      g.fillStyle = lin(g, -12, -T, 12, -T * 0.6, [[0, CRIMSON.dark], [0.45, CRIMSON.base], [0.62, CRIMSON.hi], [0.75, CRIMSON.base], [1, CRIMSON.deep]]);
      g.fill();
      g.strokeStyle = GOLD.base;
      g.lineWidth = 0.9;
      g.stroke();
      g.strokeStyle = GOLD.hi;
      g.lineWidth = 0.3;
      g.stroke();
      // mon: a gold three-comma tomoe
      const mx = 1.5, my = -T * 0.78;
      g.beginPath();
      g.arc(mx, my, 3.1, 0, Math.PI * 2);
      g.fillStyle = rad(g, mx - 1, my - 1, 4, [[0, GOLD.hi], [0.6, GOLD.base], [1, GOLD.dark]]);
      g.fill();
      g.fillStyle = CRIMSON.deep;
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3;
        g.beginPath();
        g.arc(mx + Math.cos(a) * 1.2, my + Math.sin(a) * 1.2, 0.85, 0, Math.PI * 2);
        g.fill();
      }
      // shading: the far side of the body turns away from the light
      g.fillStyle = lin(g, -13, 0, 13, 0, [[0, "rgba(0,0,0,0.55)"], [0.35, "rgba(0,0,0,0)"], [0.8, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.35)"]]);
      g.fillRect(-14, -T - 2, 28, T + 3);
    });
    blob(g, body);
    ink(g, 1.1);
    // collar of mail and silk at the neck
    blob(g, [[-6, -T - 1], [6, -T - 1.2], [5, -T - 4], [-5, -T - 4]]);
    fo(g, lin(g, 0, -T - 4, 0, -T, [[0, "#4a4048"], [1, "#16111a"]]), 0.6);
  });

  // shoulder guards (sode): tall hanging plates
  const sode = (back: boolean) =>
    part(16, 20, 7, 1.5, (g) => {
      const c = back ? { ...CRIMSON, hi: CRIMSON.base, base: CRIMSON.dark, dark: CRIMSON.deep } : CRIMSON;
      lames(g, -6.5, 7, 0, 16.5, 5, { c, taper: -0.5 });
      g.fillStyle = lin(g, 0, -1.5, 0, 1, [[0, GOLD.hi], [1, GOLD.dark]]);
      g.fillRect(-6.8, -1.2, 14.2, 2);
      rivets(g, [[-4.5, -0.2], [0.3, -0.2], [5, -0.2]], 0.45);
      g.fillStyle = lin(g, 0, 15, 0, 17, [[0, GOLD.hi], [1, GOLD.dark]]);
      g.fillRect(-7.4, 15.2, 15.8, 1.3);
      path(g, [[-6.5, -1.2], [7.2, -1.2], [8.2, 16.5], [-7.5, 16.5]]);
      ink(g, 0.8);
    });
  P.sodeB = sode(true);
  P.sodeF = sode(false);

  // upper arm: dark sleeve over chain mail (kote)
  const upper = (back: boolean) =>
    part(12, R.upper + 6, 6, 3, (g) => {
      blob(g, [[-4.2, -2], [4.2, -2], [3.6, R.upper], [-3.4, R.upper]]);
      fo(g, lin(g, -4, 0, 4, 0, [[0, back ? "#15101a" : "#221a26"], [0.6, back ? "#241c28" : "#3a3040"], [1, "#0e0a10"]]));
      clipTo(g, () => {
        g.fillStyle = back ? "rgba(120,130,150,0.25)" : "rgba(160,170,190,0.4)";
        for (let y = 0; y < R.upper; y += 1.3) for (let x = -4 + ((y / 1.3) % 2) * 0.65; x < 4; x += 1.3) g.fillRect(x, y, 0.5, 0.5);
      });
    });
  P.upperB = upper(true);
  P.upperF = upper(false);

  // forearm: lacquered splint guard with gold, ending in an armoured fist (tekkō)
  const fore = (back: boolean) =>
    part(14, R.fore + 9, 6, 2, (g) => {
      path(g, [[-3.6, -1], [3.8, -1], [3.2, R.fore], [-3, R.fore]]);
      fo(g, lin(g, -3.6, 0, 3.8, 0, [[0, back ? CRIMSON.deep : CRIMSON.dark], [0.5, back ? CRIMSON.dark : CRIMSON.base], [0.72, back ? CRIMSON.base : CRIMSON.hi], [1, CRIMSON.deep]]));
      g.fillStyle = lin(g, 0, -1.2, 0, 1, [[0, GOLD.hi], [1, GOLD.dark]]);
      g.fillRect(-3.8, -1.2, 7.8, 1.4);
      g.fillRect(-3.4, R.fore - 2, 6.8, 1.3);
      g.strokeStyle = "rgba(0,0,0,0.5)";
      g.lineWidth = 0.5;
      g.beginPath();
      g.moveTo(0.4, 0.5);
      g.lineTo(0.2, R.fore - 2.4);
      g.stroke();
      // fist
      blob(g, [[-3.4, R.fore - 0.6], [3.6, R.fore - 1], [4.4, R.fore + 3.5], [1.5, R.fore + 6], [-3, R.fore + 5], [-4, R.fore + 2]]);
      fo(g, lin(g, -3, R.fore, 4, R.fore + 5, [[0, back ? "#2a2024" : "#4a3a3e"], [1, "#140c0e"]]), 0.7);
      g.strokeStyle = "rgba(0,0,0,0.6)";
      g.lineWidth = 0.4;
      for (const y of [R.fore + 1.8, R.fore + 3.3]) {
        g.beginPath();
        g.moveTo(-3, y);
        g.lineTo(3.6, y - 0.4);
        g.stroke();
      }
    });
  P.foreB = fore(true);
  P.foreF = fore(false);

  // the back hand alone (laid over the sword grip)
  P.handB = part(10, 10, 5, 5, (g) => {
    blob(g, [[-3.2, -2.6], [3, -3], [3.8, 1.6], [0.8, 3.8], [-3.2, 2.8]]);
    fo(g, lin(g, -3, -3, 3, 3, [[0, "#4a3a3e"], [1, "#140c0e"]]), 0.7);
  });

  // head: kabuto with a gold crescent crest, flared neck guard, snarling menpō and burning eyes
  P.head = part(56, 44, 26, 34, (g) => {
    // neck guard (shikoro): crimson lames flaring back and down
    g.save();
    g.translate(-3, -9);
    g.rotate(0.12);
    for (let i = 0; i < 4; i++) {
      const y = i * 2.6;
      path(g, [[-9.5 - i * 1.4, y], [6, y - 0.5], [6.5, y + 2.4], [-10.5 - i * 1.6, y + 2.8]]);
      fo(g, lin(g, 0, y, 0, y + 2.8, [[0, CRIMSON.hi], [0.4, CRIMSON.base], [1, CRIMSON.deep]]), 0.6);
      g.strokeStyle = LACE;
      g.lineWidth = 0.45;
      for (let x = -9 - i * 1.4; x < 6; x += 1.9) {
        g.beginPath();
        g.moveTo(x, y + 0.2);
        g.lineTo(x, y + 1);
        g.stroke();
      }
    }
    g.restore();
    // face under the brim: a black-iron menpō with a crimson lining, a hooked nose and bared gold teeth
    blob(g, [[-2.8, -14], [6.4, -13.6], [9, -10.6], [8.8, -5.2], [5.6, -1.6], [-1, -1.2], [-3.2, -6]]);
    fo(g, lin(g, -3, -13, 9, -2, [[0, "#140c10"], [0.45, "#2c1c22"], [0.75, "#1c1015"], [1, "#0a0608"]]), 0.85);
    // cheek plates catching the light
    blob(g, [[1.2, -10.4], [5.6, -10.6], [6.2, -7.2], [2, -6.4]]);
    g.fillStyle = "rgba(200,170,180,0.22)";
    g.fill();
    // wrinkled brow ridges of the mask
    g.strokeStyle = "rgba(160,60,70,0.7)";
    g.lineWidth = 0.4;
    for (const y of [-11.6, -10.4]) {
      g.beginPath();
      g.moveTo(2.2, y);
      g.quadraticCurveTo(5, y - 0.9, 7.6, y + 0.2);
      g.stroke();
    }
    // the hooked nose
    path(g, [[6.4, -12.2], [10.4, -8.8], [9.6, -7.6], [6.8, -8]]);
    fo(g, lin(g, 6, -12, 10, -7.6, [[0, "#3a2a30"], [1, "#120a0d"]]), 0.5);
    g.fillStyle = "rgba(255,220,220,0.35)";
    g.fillRect(7.6, -11, 0.5, 2.2);
    // snarling mouth: a crimson gap with gold fangs
    path(g, [[1.6, -5.9], [8.4, -6.4], [7.4, -3.6], [2.4, -3.4]]);
    g.fillStyle = "#5a0710";
    g.fill();
    ink(g, 0.5);
    g.fillStyle = GOLD.hi;
    for (const [x, up] of [[3, 1], [4.4, 0], [5.8, 1], [7.1, 0]] as const) {
      path(g, up ? [[x - 0.45, -5.9], [x + 0.45, -5.95], [x, -4.6]] : [[x - 0.45, -3.6], [x + 0.45, -3.6], [x, -4.9]]);
      g.fill();
    }
    // bristling white moustache
    g.strokeStyle = "#f1ece0";
    g.lineWidth = 0.55;
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      g.moveTo(5.5 - k * 0.5, -6.6);
      g.quadraticCurveTo(2 - k * 0.6, -6.2 + k * 0.4, -0.8 - k * 0.3, -3 + k * 0.5);
      g.stroke();
    }
    // throat guard (yodare-kake) lames
    for (let i = 0; i < 2; i++) {
      path(g, [[-1.8, -1.8 + i * 2], [6, -1.8 + i * 2], [5.4, 0.2 + i * 2], [-1.6, 0.4 + i * 2]]);
      fo(g, lin(g, 0, -2 + i * 2, 0, 0.4 + i * 2, [[0, CRIMSON.base], [1, CRIMSON.deep]]), 0.5);
    }
    // eyes: shadow under the brim, two burning amber embers with a halo
    blob(g, [[-1, -16.6], [8.8, -16.4], [8.4, -12.4], [-1.4, -12.6]]);
    g.fillStyle = "#040203";
    g.fill();
    for (const [ex, ey, r] of [[5.8, -14.5, 1.35], [1.8, -14.6, 1]] as const) {
      g.beginPath();
      g.arc(ex, ey, r * 3.2, 0, Math.PI * 2);
      g.fillStyle = rad(g, ex, ey, r * 3.2, [[0, "rgba(255,170,60,0.85)"], [0.5, "rgba(255,90,30,0.3)"], [1, "rgba(255,60,20,0)"]]);
      g.fill();
      g.beginPath();
      g.ellipse(ex, ey, r * 1.2, r * 0.6, -0.2, 0, Math.PI * 2);
      g.fillStyle = "#fff4c4";
      g.fill();
    }
    // the helmet bowl: black-lacquered iron plates with standing rivets
    blob(g, [[-8.5, -16], [-7, -23.5], [-1, -27.5], [6.5, -26.5], [10.5, -21.5], [10.8, -16.4]]);
    fo(g, lin(g, -8, -27, 10, -16, [[0, "#3c3640"], [0.4, "#16121a"], [0.75, "#2a2430"], [1, "#0a080c"]]), 1);
    clipTo(g, () => {
      g.strokeStyle = "rgba(0,0,0,0.7)";
      g.lineWidth = 0.4;
      for (let k = -4; k <= 4; k++) {
        g.beginPath();
        g.moveTo(1 + k * 0.9, -27.5);
        g.quadraticCurveTo(1 + k * 2.6, -21, 1 + k * 2.4, -16);
        g.stroke();
      }
      g.strokeStyle = "rgba(220,215,235,0.35)";
      g.lineWidth = 0.6;
      g.beginPath();
      g.arc(1, -16, 9.5, -2.6, -1.4);
      g.stroke();
    });
    rivets(g, [[-5.5, -20], [-2, -23.6], [2, -24.6], [6, -23], [8.6, -19.6]], 0.42);
    // brim (mabizashi) with gold edge
    path(g, [[-7.5, -16.8], [11.5, -17.5], [13.4, -15.6], [-7, -15.2]]);
    fo(g, lin(g, 0, -17.5, 0, -15.2, [[0, "#2a2430"], [1, "#050406"]]), 0.6);
    g.strokeStyle = GOLD.base;
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(-7, -15.4);
    g.lineTo(13.2, -15.8);
    g.stroke();
    // turnbacks (fukigaeshi) by the face, with a small gold crest
    blob(g, [[-9.5, -17], [-4.5, -17.5], [-4, -11], [-9, -9.5], [-11.5, -12.5]]);
    fo(g, lin(g, -11, -17, -4, -10, [[0, CRIMSON.hi], [0.5, CRIMSON.base], [1, CRIMSON.deep]]), 0.7);
    g.beginPath();
    g.arc(-7.4, -13.4, 1.4, 0, Math.PI * 2);
    g.fillStyle = GOLD.base;
    g.fill();
    // the crest (kuwagata): two great golden horns sweeping up and forward
    const horn = (sx: number, flip: number) => {
      g.beginPath();
      g.moveTo(sx, -24.5);
      g.bezierCurveTo(sx + 4 * flip, -31, sx + 12 * flip, -38, sx + 19 * flip + 6, -41);
      g.bezierCurveTo(sx + 12 * flip + 3, -35, sx + 5 * flip + 1, -28.5, sx + 2.6, -23.4);
      g.closePath();
      g.fillStyle = lin(g, sx, -36, sx + 10, -24, [[0, GOLD.hi], [0.35, GOLD.base], [1, GOLD.dark]]);
      g.fill();
      ink(g, 0.6, "#3a2808");
    };
    horn(-0.5, -0.55);
    horn(1.6, 0.9);
    blob(g, [[-1.5, -26.5], [4.2, -26.8], [4.4, -23.2], [-1.2, -23]]);
    fo(g, lin(g, 0, -27, 0, -23, [[0, GOLD.hi], [1, GOLD.dark]]), 0.6);
  });

  // katana: a long tachi with a round gold tsuba, crimson-wrapped grip and a wavy hamon
  P.sword = part(R.sword + 16, 10, 10, 5, (g) => {
    const L = R.sword;
    // grip (tsuka) with diamond wrap
    path(g, [[-9, -1.3], [2.2, -1.5], [2.2, 1.5], [-9, 1.3]]);
    fo(g, "#5a0d14", 0.5);
    g.strokeStyle = "#1a0a0c";
    g.lineWidth = 0.45;
    for (let x = -8.5; x < 2; x += 1.7) {
      g.beginPath();
      g.moveTo(x, -1.3);
      g.lineTo(x + 1.7, 1.3);
      g.moveTo(x, 1.3);
      g.lineTo(x + 1.7, -1.3);
      g.stroke();
    }
    g.fillStyle = GOLD.base;
    g.fillRect(-9.8, -1.5, 1, 3);
    // tsuba
    g.beginPath();
    g.ellipse(2.8, 0, 0.9, 3.4, 0, 0, Math.PI * 2);
    fo(g, lin(g, 0, -3.4, 0, 3.4, [[0, GOLD.hi], [0.5, GOLD.base], [1, GOLD.dark]]), 0.5);
    // blade: back edge straight-ish, gentle curve (sori) up to the kissaki
    g.beginPath();
    g.moveTo(3.6, -1.2);
    g.quadraticCurveTo(L * 0.55, -2.4, L + 3.5, -2.6);
    g.lineTo(L + 4.2, -1.6);
    g.quadraticCurveTo(L * 0.6, 0.2, 3.6, 1.1);
    g.closePath();
    fo(g, lin(g, 0, -2.4, 0, 1.2, [[0, STEEL.dark], [0.35, STEEL.base], [0.62, STEEL.hi], [1, "#c8d0da"]]), 0.5);
    // hamon (tempered edge line)
    g.beginPath();
    g.moveTo(4.5, 0.4);
    for (let x = 4.5; x < L + 2; x += 1.6) g.lineTo(x + 0.8, 0.2 - 0.45 * Math.sin(x * 0.9) - (x / L) * 1.2);
    g.strokeStyle = "rgba(255,255,255,0.75)";
    g.lineWidth = 0.35;
    g.stroke();
  });

  return P;
}

// ───────────────────────────── Silent Kunoichi
export const KUNOICHI = { hip: 45, torso: 29, thigh: 23, shin: 22, upper: 14, fore: 13 };

export const NAVY_DEF = { base: "#26304a", dark: "#121828", deep: "#0a0e18", hi: "#45557a" };
export const VIOLET_DEF = { base: "#6a2a7a", dark: "#38143f", hi: "#a556b8" };
export const SKIN = { base: "#f0a878", shade: "#c8486a", hi: "#ffdcc0" };

export interface NinjaLook {
  cloth: typeof NAVY_DEF;
  accent: typeof VIOLET_DEF;
  /** a wide straw kasa over the hood */
  hat?: boolean;
  /** loose strands of hair at the brow */
  strands?: boolean;
  eye?: string;
}
export function paintKunoichi(look: NinjaLook = { cloth: NAVY_DEF, accent: VIOLET_DEF, strands: true }): Parts {
  const NAVY = look.cloth, VIOLET = look.accent;
  const P: Parts = {};
  const K = KUNOICHI;

  const thigh = (back: boolean) =>
    part(16, K.thigh + 6, 8, 2.5, (g) => {
      blob(g, [[-4.8, -2], [5, -2.4], [4.6, K.thigh * 0.55], [3.4, K.thigh + 2], [-3, K.thigh + 2], [-4.6, K.thigh * 0.5]]);
      fo(g, lin(g, -5, 0, 5, 0, [[0, back ? NAVY.deep : NAVY.dark], [0.55, back ? NAVY.dark : NAVY.hi], [1, NAVY.deep]]));
      clipTo(g, () => folds(g, [[[-1.5, 2], [-1, K.thigh]], [[2.6, 0], [2, K.thigh - 3]]], "rgba(0,0,0,0.4)", "rgba(180,200,255,0.12)"));
    });
  P.thighB = thigh(true);
  P.thighF = thigh(false);

  const shin = (back: boolean) =>
    part(18, K.shin + 7, 6, 2, (g) => {
      // tabi boot, split toe
      blob(g, [[-3.4, K.shin - 3], [2.6, K.shin - 3.5], [8.6, K.shin - 1], [9.4, K.shin + 1.4], [-3.4, K.shin + 1.5]]);
      fo(g, lin(g, 0, K.shin - 3, 0, K.shin + 1.5, [[0, back ? "#2a2a34" : "#3e3e4c"], [1, "#0c0c12"]]), 0.7);
      g.strokeStyle = "rgba(0,0,0,0.6)";
      g.lineWidth = 0.4;
      g.beginPath();
      g.moveTo(6.8, K.shin - 1.4);
      g.lineTo(7.6, K.shin + 1.3);
      g.stroke();
      // leg wraps (kyahan) crossing up the shin
      blob(g, [[-3.6, -1.5], [3.6, -1.8], [3, K.shin - 2.6], [-2.8, K.shin - 2.4]]);
      fo(g, lin(g, -3.5, 0, 3.6, 0, [[0, back ? NAVY.deep : NAVY.dark], [0.6, back ? NAVY.dark : NAVY.base], [1, NAVY.deep]]), 0.7);
      clipTo(g, () => {
        g.strokeStyle = back ? "rgba(140,150,190,0.25)" : "rgba(170,180,220,0.45)";
        g.lineWidth = 0.55;
        for (let y = 1; y < K.shin; y += 2.4) {
          g.beginPath();
          g.moveTo(-4, y);
          g.lineTo(4, y + 1.5);
          g.stroke();
        }
      });
    });
  P.shinB = shin(true);
  P.shinF = shin(false);

  // short split skirt panels from the sash
  P.skirt = part(26, 16, 13, 1.5, (g) => {
    for (const [a, b, tone] of [[-10, -2.5, 0.8], [-3, 4.5, 1], [4, 10.5, 0.85]] as const) {
      blob(g, [[a, 0], [b, 0], [b + 0.8, 11], [(a + b) / 2, 12.4], [a - 0.8, 11]]);
      fo(g, lin(g, 0, 0, 0, 12, [[0, tone < 1 ? VIOLET.dark : VIOLET.base], [1, "#1c0a20"]]), 0.6);
    }
    // sash with a tied knot
    blob(g, [[-10.5, -2], [10.5, -2.3], [10.8, 2], [-10.8, 2.2]]);
    fo(g, lin(g, 0, -2.3, 0, 2.2, [[0, VIOLET.hi], [0.5, VIOLET.base], [1, VIOLET.dark]]), 0.6);
    blob(g, [[-8.5, -1.6], [-5, -2.6], [-4.4, 1.8], [-8, 2.6]]);
    fo(g, VIOLET.dark, 0.5);
  });

  // torso: a fitted shinobi jacket crossed at the chest, mail at the collar, a blade across the back
  P.torso = part(26, K.torso + 9, 13, K.torso + 4, (g) => {
    const T = K.torso;
    // tantō strapped across the back
    g.save();
    g.rotate(-0.7);
    g.fillStyle = "#14141c";
    g.fillRect(-2, -T * 0.95, 2.4, 22);
    g.fillStyle = GOLD.base;
    g.fillRect(-2.3, -T * 0.95 + 6, 3, 1);
    g.restore();
    const body: Pt[] = [[-6.4, 0], [6, 0], [7.6, -T * 0.5], [9, -T + 3], [4, -T - 0.8], [-4, -T - 0.8], [-8.6, -T + 3.2], [-7.4, -T * 0.5]];
    blob(g, body);
    fo(g, lin(g, -8, 0, 9, 0, [[0, NAVY.deep], [0.55, NAVY.base], [0.75, NAVY.hi], [1, NAVY.dark]]), 1);
    clipTo(g, () => {
      // crossed lapels
      path(g, [[-7, -T + 2], [-1.5, -T + 1.5], [5, -T * 0.42], [2, -T * 0.4]]);
      g.fillStyle = NAVY.dark;
      g.fill();
      path(g, [[7.5, -T + 2.5], [2.4, -T + 1.5], [-3.5, -T * 0.4], [-0.5, -T * 0.38]]);
      g.fillStyle = NAVY.hi;
      g.fill();
      ink(g, 0.5);
      // mail undershirt at the throat
      g.fillStyle = "rgba(170,180,200,0.6)";
      for (let y = -T + 1; y < -T + 5; y += 0.9) for (let x = -2 + ((y * 2) % 2) * 0.4; x < 2.5; x += 0.9) g.fillRect(x, y, 0.35, 0.35);
      folds(g, [[[-5, -T * 0.4], [-3, -2]], [[5.5, -T * 0.6], [4, -3]]], "rgba(0,0,0,0.45)", "rgba(190,205,255,0.14)");
      g.fillStyle = lin(g, -9, 0, 9, 0, [[0, "rgba(0,0,0,0.45)"], [0.35, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.25)"]]);
      g.fillRect(-10, -T - 2, 20, T + 2);
    });
    blob(g, body);
    ink(g, 1);
  });

  const upper = (back: boolean) =>
    part(10, K.upper + 5, 5, 2.5, (g) => {
      blob(g, [[-3.2, -2], [3.2, -2], [2.6, K.upper], [-2.4, K.upper]]);
      fo(g, lin(g, -3, 0, 3, 0, [[0, back ? NAVY.deep : NAVY.dark], [0.6, back ? NAVY.dark : NAVY.hi], [1, NAVY.deep]]));
    });
  P.upperB = upper(true);
  P.upperF = upper(false);

  const fore = (back: boolean) =>
    part(12, K.fore + 8, 5, 2, (g) => {
      // steel arm guard (tekkō) over the wrapped sleeve
      path(g, [[-2.8, -1], [3, -1], [2.5, K.fore], [-2.3, K.fore]]);
      fo(g, lin(g, -3, 0, 3, 0, [[0, back ? "#30343e" : STEEL.dark], [0.55, back ? STEEL.dark : STEEL.base], [0.75, back ? STEEL.base : STEEL.hi], [1, "#20242c"]]), 0.7);
      g.strokeStyle = VIOLET.base;
      g.lineWidth = 0.7;
      for (const y of [2, K.fore - 2.5]) {
        g.beginPath();
        g.moveTo(-2.6, y);
        g.lineTo(2.8, y);
        g.stroke();
      }
      // hand: gloved, fingers closed on a kunai grip
      blob(g, [[-2.6, K.fore - 0.6], [2.8, K.fore - 0.8], [3.4, K.fore + 3], [0.6, K.fore + 4.6], [-2.6, K.fore + 3.6]]);
      fo(g, lin(g, 0, K.fore, 0, K.fore + 4.6, [[0, back ? "#26262e" : "#3a3a46"], [1, "#0e0e14"]]), 0.6);
    });
  P.foreB = fore(true);
  P.foreF = fore(false);

  // head: hooded, masked to the nose, a steel forehead plate, sharp eyes, a high ponytail root
  P.head = part(36, 34, 16, 27, (g) => {
    // hood/back of head
    blob(g, [[-7.5, -4], [-8.5, -12], [-4, -17.5], [3.5, -17.5], [7.4, -12.5], [7.6, -6], [4.2, -1.2], [-4, -1]]);
    fo(g, lin(g, -8, -17, 8, -2, [[0, NAVY.deep], [0.5, NAVY.base], [1, NAVY.dark]]), 0.9);
    // face opening
    blob(g, [[0.5, -14.2], [7.4, -13.8], [8.2, -10.2], [1.2, -9.6]]);
    fo(g, lin(g, 0, -14, 0, -9.6, [[0, SKIN.hi], [0.6, SKIN.base], [1, SKIN.shade]]), 0.5);
    // eye: almond, dark lined, a cold violet iris
    g.beginPath();
    g.moveTo(3.4, -11.9);
    g.quadraticCurveTo(5.2, -13.4, 7.4, -12.1);
    g.quadraticCurveTo(5.4, -11, 3.4, -11.9);
    g.fillStyle = "#f6f2ee";
    g.fill();
    g.beginPath();
    g.arc(5.6, -12.1, 0.75, 0, Math.PI * 2);
    g.fillStyle = "#6a3a8a";
    g.fill();
    g.beginPath();
    g.arc(5.6, -12.1, 0.35, 0, Math.PI * 2);
    g.fillStyle = "#08060a";
    g.fill();
    g.strokeStyle = "#0a0608";
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(3.1, -12);
    g.quadraticCurveTo(5.2, -13.7, 7.8, -12.3);
    g.stroke();
    // brow
    g.lineWidth = 0.55;
    g.beginPath();
    g.moveTo(3, -13.6);
    g.lineTo(7.6, -13.5);
    g.stroke();
    // mask over nose and mouth
    blob(g, [[0, -10.4], [8.6, -10.6], [9.4, -7.2], [7.2, -3], [2, -2], [-0.5, -6]]);
    fo(g, lin(g, 0, -10.6, 9, -2, [[0, NAVY.hi], [0.6, NAVY.base], [1, NAVY.deep]]), 0.7);
    g.strokeStyle = "rgba(0,0,0,0.4)";
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(8.6, -8.5);
    g.quadraticCurveTo(6, -6.4, 3, -5.5);
    g.stroke();
    // hachigane: steel plate on a violet band
    path(g, [[-7, -14.6], [7.6, -15], [7.8, -13.6], [-7.2, -13]]);
    fo(g, VIOLET.base, 0.5);
    path(g, [[0.6, -16], [6.6, -16.2], [6.8, -13.4], [0.8, -13.2]]);
    fo(g, lin(g, 0, -16, 0, -13.2, [[0, STEEL.hi], [0.5, STEEL.base], [1, STEEL.dark]]), 0.5);
    g.strokeStyle = "rgba(20,20,30,0.7)";
    g.lineWidth = 0.4;
    g.beginPath();
    g.arc(3.7, -14.6, 0.9, 0, Math.PI * 2);
    g.stroke();
    if (look.eye) {
      g.beginPath();
      g.arc(5.6, -12.1, 1.6, 0, Math.PI * 2);
      g.fillStyle = rad(g, 5.6, -12.1, 2.4, [[0, look.eye], [1, "rgba(0,0,0,0)"]]);
      g.fill();
    }
    if (look.hat) {
      // kasa: a wide conical straw hat, its brim shading the eyes
      g.beginPath();
      g.moveTo(-14, -12.5);
      g.quadraticCurveTo(0, -26, 16, -13);
      g.quadraticCurveTo(1, -10.4, -14, -12.5);
      g.closePath();
      fo(g, lin(g, 0, -26, 0, -11, [[0, "#e8cf8a"], [0.5, "#c49a4e"], [1, "#6a4a22"]]), 0.8);
      g.strokeStyle = "rgba(80,50,20,0.6)";
      g.lineWidth = 0.4;
      for (let k = -5; k <= 5; k++) {
        g.beginPath();
        g.moveTo(1, -24.5);
        g.lineTo(1 + k * 2.9, -12.2 + Math.abs(k) * 0.15);
        g.stroke();
      }
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.beginPath();
      g.ellipse(2, -11.6, 13, 1.6, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (!look.strands) {
      // (no loose hair)
    } else {
    // loose strands of hair falling from under the hood across the brow
    g.strokeStyle = "#0c0b12";
    g.lineWidth = 0.7;
    for (const [x0, x1, y1] of [[1.5, 0.6, -10.2], [3, 2.6, -11.4], [4.2, 4.8, -12.6]] as const) {
      g.beginPath();
      g.moveTo(x0, -15.4);
      g.quadraticCurveTo(x0 - 1.2, -13, x1, y1);
      g.stroke();
    }
    }
    // ponytail root (the tail itself is drawn as moving cloth)
    blob(g, [[-6, -17], [-2, -19.5], [0, -17], [-4, -15]]);
    fo(g, "#0b0a10", 0.5);
  });

  P.kunai = part(22, 6, 4, 3, (g) => {
    g.fillStyle = "#1a1418";
    g.fillRect(-3.4, -0.8, 4.8, 1.6);
    g.beginPath();
    g.arc(-3.8, 0, 1.1, 0, Math.PI * 2);
    g.lineWidth = 0.5;
    g.strokeStyle = "#8a8e98";
    g.stroke();
    path(g, [[1.2, -1.6], [13.5, 0], [1.2, 1.6]]);
    fo(g, lin(g, 0, -1.6, 0, 1.6, [[0, STEEL.hi], [0.5, STEEL.base], [1, STEEL.dark]]), 0.45);
  });
  P.handB = part(8, 8, 4, 4, (g) => {
    blob(g, [[-2.4, -2.2], [2.4, -2.4], [3, 1.2], [0.6, 2.8], [-2.4, 2.2]]);
    fo(g, "#26262e", 0.6);
  });
  // these slots keep the rig generic (no shoulder plates on her)
  P.sodeB = part(1, 1, 0, 0, () => {});
  P.sodeF = part(1, 1, 0, 0, () => {});
  return P;
}
