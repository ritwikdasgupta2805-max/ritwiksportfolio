/**
 * The rest of the cast, painted in the same illustrated style as the bosses:
 * the hero (Kage) and the bandit swordsmen wear kimono and hakama; the knife
 * and shuriken throwers are recoloured shinobi from the ninja painter.
 *
 * Painted at a common detail scale; each character view scales to its real
 * height (the samurai is 68 world units, enemies 72).
 */
import { GOLD, KUNOICHI, NAVY_DEF, STEEL, blob, clipTo, fo, folds, ink, lin, paintKunoichi, part, path, rad, type G, type Parts, type Pt } from "./bossArt";

export const SAMURAI = { hip: 44, torso: 30, thigh: 22, shin: 22, upper: 14, fore: 13 };
/** painted height to the crown (for scaling to the real height) */
export const SAMURAI_HEIGHT = 92;
export const NINJA_HEIGHT = KUNOICHI.hip + KUNOICHI.torso + 22;

type Tone = { base: string; dark: string; hi: string };
export interface SamuraiLook {
  gi: Tone;
  hakama: Tone;
  sash: string;
  collar: string;
  wraps: string;
  skin: { base: string; shade: string; hi: string };
  hair: string;
  grip: string;
  /** a headband with trailing ends (hero) */
  headband?: string;
  /** a wide straw kasa hiding the face, eyes glowing beneath (bandits) */
  hat?: boolean;
  eyeGlow?: string;
  /** a white family crest on the chest */
  crest?: boolean;
}

export const HERO_LOOK: SamuraiLook = {
  gi: { base: "#ffd21e", dark: "#f0a020", hi: "#fff6a0" },
  hakama: { base: "#2f6bff", dark: "#1a3aa8", hi: "#8ab8ff" },
  sash: "#e8283a",
  collar: "#ffffff",
  wraps: "#ffffff",
  skin: { base: "#f6a878", shade: "#d8486a", hi: "#ffe2c4" },
  hair: "#10101c",
  grip: "#e8283a",
  headband: "#3a5cff",
  crest: true,
};

export const BANDIT_LOOK: SamuraiLook = {
  // bandits: vermilion and black, a yellow sash: they read as threat at a glance
  gi: { base: "#ff4a22", dark: "#b0140e", hi: "#ffa060" },
  hakama: { base: "#22202e", dark: "#0e0c16", hi: "#4a4660" },
  sash: "#ffd21e",
  collar: "#fff0d8",
  wraps: "#e8dcc4",
  skin: { base: "#e8946a", shade: "#b03a52", hi: "#ffc8a0" },
  hair: "#1a1410",
  grip: "#3a1a12",
  hat: true,
  eyeGlow: "#ff4a3a",
};

export function paintSamurai(L: SamuraiLook): Parts {
  const P: Parts = {};
  const D = SAMURAI;

  // hakama, upper: wide pleated trousers
  const thigh = (back: boolean) =>
    part(28, D.thigh + 8, 14, 3, (g) => {
      const c = L.hakama;
      blob(g, [[-6.5, -2.5], [6.5, -2.5], [8.6, D.thigh * 0.6], [9.6, D.thigh + 3], [-8.6, D.thigh + 3], [-7.8, D.thigh * 0.5]]);
      fo(g, lin(g, -9, 0, 9, 0, [[0, back ? c.dark : c.base], [0.6, back ? c.base : c.hi], [1, c.dark]]));
      clipTo(g, () => {
        folds(g, [[[-2.5, 0], [-4, D.thigh + 2]], [[1.5, 0], [1.8, D.thigh + 2]], [[5, 1], [6.8, D.thigh + 2]]], "rgba(0,0,30,0.6)", "rgba(255,255,255,0.18)");
        g.strokeStyle = "rgba(8,8,30,0.8)";
        g.lineWidth = 0.5;
        for (const x of [-2.5, 1.5, 5]) {
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x * 1.3, D.thigh + 2);
          g.stroke();
        }
      });
    });
  P.thighB = thigh(true);
  P.thighF = thigh(false);

  // hakama, lower: the flare to the ankle, then a tabi foot on a straw sandal
  const shin = (back: boolean) =>
    part(30, D.shin + 8, 11, 2, (g) => {
      const c = L.hakama;
      // sandal and foot
      blob(g, [[-4.5, D.shin - 2.6], [3.5, D.shin - 3.4], [10.5, D.shin - 1], [11.2, D.shin + 1.2], [-4.5, D.shin + 1.4]]);
      fo(g, lin(g, 0, D.shin - 3, 0, D.shin + 1.4, [[0, back ? "#cfc6b4" : "#f0e8d6"], [1, "#8a8070"]]), 0.6);
      g.fillStyle = "#a07a40";
      g.fillRect(-5, D.shin + 0.6, 16.6, 1.6);
      g.strokeStyle = "#3a2410";
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(5.4, D.shin - 3);
      g.lineTo(2, D.shin + 0.4);
      g.stroke();
      // the hakama hem flares around the shin
      blob(g, [[-8.6, -2], [9.6, -2], [10.5, D.shin - 6], [7, D.shin - 2.8], [-6, D.shin - 2.6], [-9.6, D.shin - 6]]);
      fo(g, lin(g, -9, 0, 10, 0, [[0, back ? c.dark : c.base], [0.55, back ? c.base : c.hi], [1, c.dark]]));
      clipTo(g, () => {
        folds(g, [[[-4, -1], [-5, D.shin - 5]], [[1, -1], [1.5, D.shin - 4]], [[6, -1], [7.5, D.shin - 5]]], "rgba(0,0,30,0.6)", "rgba(255,255,255,0.18)");
        g.strokeStyle = "rgba(8,8,30,0.8)";
        g.lineWidth = 0.5;
        for (const x of [-4, 1, 6]) {
          g.beginPath();
          g.moveTo(x, -1);
          g.lineTo(x * 1.2, D.shin - 4);
          g.stroke();
        }
        // a lighter hem band
        g.fillStyle = "rgba(255,255,255,0.14)";
        g.fillRect(-11, D.shin - 6.4, 22, 1.2);
      });
    });
  P.shinB = shin(true);
  P.shinF = shin(false);

  // hakama front panel and the sash knot
  P.skirt = part(30, 16, 15, 2, (g) => {
    blob(g, [[-11, -0.5], [11, -0.8], [12, 12], [-12, 12]]);
    fo(g, lin(g, 0, 0, 0, 12, [[0, L.hakama.base], [1, L.hakama.dark]]), 0.7);
    clipTo(g, () => folds(g, [[[-6, 0], [-7, 12]], [[0, 0], [0, 12]], [[6, 0], [7, 12]]], "rgba(0,0,0,0.5)", "rgba(255,255,255,0.12)"));
    blob(g, [[-11.5, -2.4], [11.5, -2.6], [11.8, 2], [-11.8, 2.2]]);
    fo(g, lin(g, 0, -2.6, 0, 2.2, [[0, L.sash], [1, "#1a0a10"]]), 0.6);
    // knot and its tails
    blob(g, [[-9, -2.2], [-5.6, -3.2], [-5, 1.8], [-8.6, 2.6]]);
    fo(g, L.sash, 0.5);
    path(g, [[-7.6, 1.6], [-9.4, 9], [-7.8, 9.4], [-6.4, 2]]);
    fo(g, L.sash, 0.5);
  });

  // torso: kimono crossed left over right, cream under-collar, sash at the waist
  P.torso = part(30, D.torso + 9, 15, D.torso + 4, (g) => {
    const T = D.torso, c = L.gi;
    const body: Pt[] = [[-8.5, 0], [8, 0], [9.8, -T * 0.5], [11, -T + 3], [5, -T - 1], [-5, -T - 1], [-10.6, -T + 3.2], [-9.6, -T * 0.5]];
    blob(g, body);
    fo(g, lin(g, -10, 0, 11, 0, [[0, c.dark], [0.55, c.base], [0.78, c.hi], [1, c.dark]]), 1);
    clipTo(g, () => {
      // under-collar and lapels
      path(g, [[-3, -T - 1], [3.6, -T - 1], [6, -T * 0.4], [2.4, -T * 0.36]]);
      g.fillStyle = L.collar;
      g.fill();
      path(g, [[-5.2, -T - 0.6], [-2, -T - 0.6], [5.6, -T * 0.38], [2.2, -T * 0.32]]);
      g.fillStyle = c.dark;
      g.fill();
      path(g, [[5.6, -T - 0.6], [2.6, -T - 0.6], [-4.2, -T * 0.36], [-1, -T * 0.3]]);
      g.fillStyle = c.base;
      g.fill();
      ink(g, 0.5);
      if (L.crest && false) {
        // (the crest is now worn on the shoulder)
        const mx = -5.2, my = -T * 0.72;
        g.beginPath();
        g.arc(mx, my, 2.6, 0, Math.PI * 2);
        g.strokeStyle = L.sash;
        g.lineWidth = 0.7;
        g.stroke();
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3 - Math.PI / 2;
          g.beginPath();
          g.ellipse(mx + Math.cos(a) * 1.1, my + Math.sin(a) * 1.1, 0.9, 0.45, a, 0, Math.PI * 2);
          g.fillStyle = L.sash;
          g.fill();
        }
      }
      folds(g, [[[-6, -T * 0.4], [-4, -2]], [[6.5, -T * 0.55], [5, -3]]], "rgba(0,0,0,0.45)", "rgba(255,255,255,0.12)");
      g.fillStyle = lin(g, -11, 0, 11, 0, [[0, "rgba(0,0,0,0.5)"], [0.35, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,0.25)"]]);
      g.fillRect(-12, -T - 2, 24, T + 2);
    });
    blob(g, body);
    ink(g, 1);
  });

  // wide kimono sleeves hanging from the shoulder
  const upper = (back: boolean) =>
    part(20, D.upper + 12, 8, 3, (g) => {
      const c = L.gi;
      const U = D.upper;
      // the sleeve hangs wide and its hem is torn into points (a ronin's worn gi)
      const sleeve: Pt[] = L.crest
        ? [[-4.6, -2.4], [4.6, -2.4], [6.4, U * 0.7], [4.2, U + 5], [2.6, U + 3.2], [1, U + 6.4], [-1.4, U + 4], [-3.6, U + 6.8], [-5.4, U + 4.4], [-7.8, U + 5.6], [-6.2, U * 0.4]]
        : [[-4.6, -2.4], [4.6, -2.4], [6.2, U * 0.7], [3, U + 6], [-7.5, U + 5], [-6, U * 0.4]];
      blob(g, sleeve);
      fo(g, lin(g, -7, 0, 6, 0, [[0, back ? c.dark : c.base], [0.6, back ? c.base : c.hi], [1, c.dark]]), 0.9);
      clipTo(g, () => {
        folds(g, [[[-2, 1], [-4.5, U + 4]], [[2.5, 1], [1.5, U + 5]], [[0.5, U * 0.4], [-1.2, U + 5]]], "rgba(60,20,0,0.6)", "rgba(255,255,255,0.18)");
        // bold ink fold lines, as in the illustration
        g.strokeStyle = "rgba(20,10,20,0.85)";
        g.lineWidth = 0.55;
        for (const [a, b] of [[[-3, U * 0.35], [-5, U + 3]], [[3.4, U * 0.5], [2.6, U + 2.6]]] as [Pt, Pt][]) {
          g.beginPath();
          g.moveTo(a[0], a[1]);
          g.quadraticCurveTo(a[0] - 1.5, (a[1] + b[1]) / 2, b[0], b[1]);
          g.stroke();
        }
        if (L.crest && !back) {
          // the clan crest on the shoulder: a five-petal blossom in a ring
          const mx = 0.4, my = U * 0.32;
          g.beginPath();
          g.arc(mx, my, 3.4, 0, Math.PI * 2);
          g.fillStyle = L.sash;
          g.fill();
          g.beginPath();
          g.arc(mx, my, 2.6, 0, Math.PI * 2);
          g.fillStyle = "#ffe27a";
          g.fill();
          g.fillStyle = L.sash;
          for (let k = 0; k < 5; k++) {
            const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
            g.beginPath();
            g.ellipse(mx + Math.cos(a) * 1.15, my + Math.sin(a) * 1.15, 1.05, 0.7, a, 0, Math.PI * 2);
            g.fill();
          }
          g.beginPath();
          g.arc(mx, my, 0.5, 0, Math.PI * 2);
          g.fillStyle = "#ffe27a";
          g.fill();
        }
        // shadow under the shoulder
        g.fillStyle = "rgba(90,30,0,0.3)";
        g.fillRect(-9, U * 0.75, 18, 12);
      });
      blob(g, sleeve);
      ink(g, 0.8);
    });
  P.upperB = upper(true);
  P.upperF = upper(false);

  // forearm: bound in cloth wraps, a bare hand
  const fore = (back: boolean) =>
    part(14, D.fore + 9, 6, 2, (g) => {
      path(g, [[-3, -1], [3.2, -1], [2.6, D.fore], [-2.4, D.fore]]);
      fo(g, lin(g, -3, 0, 3, 0, [[0, back ? "#8a8070" : "#b8ac94"], [0.6, back ? "#b8ac94" : L.wraps], [1, "#7a7060"]]), 0.6);
      g.strokeStyle = "rgba(90,70,50,0.6)";
      g.lineWidth = 0.4;
      for (let y = 0.5; y < D.fore; y += 1.7) {
        g.beginPath();
        g.moveTo(-3, y);
        g.lineTo(3, y + 1);
        g.stroke();
      }
      blob(g, [[-2.8, D.fore - 0.6], [3, D.fore - 0.8], [3.6, D.fore + 3.2], [0.8, D.fore + 5], [-2.8, D.fore + 4]]);
      fo(g, lin(g, -3, D.fore, 3, D.fore + 5, [[0, back ? L.skin.shade : L.skin.base], [1, L.skin.shade]]), 0.6);
      g.strokeStyle = "rgba(0,0,0,0.4)";
      g.lineWidth = 0.35;
      g.beginPath();
      g.moveTo(-1.5, D.fore + 2);
      g.lineTo(2.6, D.fore + 1.6);
      g.stroke();
    });
  P.foreB = fore(true);
  P.foreF = fore(false);
  P.handB = part(9, 9, 4.5, 4.5, (g) => {
    blob(g, [[-2.8, -2.6], [2.8, -2.8], [3.4, 1.4], [0.8, 3.4], [-2.8, 2.6]]);
    fo(g, lin(g, 0, -3, 0, 3, [[0, L.skin.base], [1, L.skin.shade]]), 0.6);
  });

  // head
  P.head = part(40, 40, 18, 30, (g) => paintSamuraiHead(g, L));

  // katana
  P.sword = part(58, 9, 10, 4.5, (g) => {
    const Lb = 40;
    path(g, [[-9, -1.2], [2, -1.4], [2, 1.4], [-9, 1.2]]);
    fo(g, L.grip, 0.5);
    g.strokeStyle = "#e8e0c8";
    g.lineWidth = 0.4;
    for (let x = -8.4; x < 2; x += 1.6) {
      g.beginPath();
      g.moveTo(x, -1.2);
      g.lineTo(x + 1.6, 1.2);
      g.moveTo(x, 1.2);
      g.lineTo(x + 1.6, -1.2);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(2.6, 0, 0.9, 3.2, 0, 0, Math.PI * 2);
    fo(g, "#1a1822", 0.5);
    g.beginPath();
    g.ellipse(2.6, 0, 0.55, 2.7, 0, 0, Math.PI * 2);
    g.strokeStyle = GOLD.base;
    g.lineWidth = 0.4;
    g.stroke();
    // pommel cap
    g.beginPath();
    g.ellipse(-9.2, 0, 0.6, 1.4, 0, 0, Math.PI * 2);
    fo(g, GOLD.base, 0.4);
    g.beginPath();
    g.moveTo(3.4, -1.1);
    g.quadraticCurveTo(Lb * 0.55, -2.2, Lb + 3.2, -2.3);
    g.lineTo(Lb + 3.8, -1.4);
    g.quadraticCurveTo(Lb * 0.6, 0.2, 3.4, 1);
    g.closePath();
    fo(g, lin(g, 0, -2.3, 0, 1, [[0, STEEL.dark], [0.35, STEEL.base], [0.62, STEEL.hi], [1, "#c8d0da"]]), 0.5);
    g.beginPath();
    g.moveTo(4.4, 0.3);
    for (let x = 4.4; x < Lb + 2; x += 1.5) g.lineTo(x + 0.75, 0.15 - 0.4 * Math.sin(x * 0.9) - (x / Lb) * 1.1);
    g.strokeStyle = "rgba(255,255,255,0.8)";
    g.lineWidth = 0.32;
    g.stroke();
  });
  P.sodeB = part(1, 1, 0, 0, () => {});
  P.sodeF = part(1, 1, 0, 0, () => {});
  return P;
}

function paintSamuraiHead(g: G, L: SamuraiLook) {
  const S = L.skin;
  // neck
  path(g, [[-2, 0], [3.4, 0], [3, -5], [-2.4, -5]]);
  fo(g, lin(g, -2, 0, 3, 0, [[0, S.shade], [1, S.base]]), 0.6);
  // hair mass at the back of the head
  blob(g, [[-8.5, -6], [-9, -13], [-5, -18.5], [2, -19], [6.4, -15.5], [3, -12], [-2, -9], [-4.5, -4]]);
  fo(g, lin(g, -9, -19, 6, -5, [[0, "#2a2a3a"], [0.4, L.hair], [1, L.hair]]), 0.8);
  // face (three-quarter profile, facing +x)
  blob(g, [[-2.5, -4.5], [-3.4, -12], [0.5, -16.4], [6.4, -15.6], [8.6, -11.5], [9.4, -9.2], [8.4, -8], [8.2, -5.4], [5.6, -2.8], [1, -2.6]]);
  fo(g, lin(g, -3, -15, 9, -3, [[0, S.shade], [0.45, S.base], [1, S.hi]]), 0.75);
  // cheek shadow and ear
  blob(g, [[-1.8, -10], [1.2, -10.4], [1.4, -6.6], [-1.4, -6.4]]);
  g.fillStyle = "rgba(120,60,50,0.35)";
  g.fill();
  g.beginPath();
  g.ellipse(-0.8, -9.4, 1, 1.5, 0.2, 0, Math.PI * 2);
  fo(g, S.shade, 0.3);
  // nose and mouth
  g.strokeStyle = "rgba(90,40,30,0.85)";
  g.lineWidth = 0.5;
  g.beginPath();
  g.moveTo(7.8, -11.4);
  g.lineTo(9.3, -8.9);
  g.lineTo(8, -8.5);
  g.stroke();
  g.beginPath();
  g.moveTo(5.4, -6.2);
  g.lineTo(7.8, -6.5);
  g.stroke();
  if (L.hat) {
    // the face sinks into shadow under the brim; two eyes burn there
    blob(g, [[-3, -16], [9.6, -15.6], [9.6, -9.4], [-3, -9.8]]);
    g.fillStyle = "rgba(8,6,10,0.85)";
    g.fill();
    if (L.eyeGlow) {
      for (const ex of [6.4, 3.4]) {
        g.beginPath();
        g.arc(ex, -12.2, 2.4, 0, Math.PI * 2);
        g.fillStyle = rad(g, ex, -12.2, 2.4, [[0, L.eyeGlow], [1, "rgba(0,0,0,0)"]]);
        g.fill();
        g.beginPath();
        g.ellipse(ex, -12.2, 0.9, 0.45, 0, 0, Math.PI * 2);
        g.fillStyle = "#fff2d0";
        g.fill();
      }
    }
    // kasa
    g.beginPath();
    g.moveTo(-15, -14);
    g.quadraticCurveTo(1, -30, 18, -14.6);
    g.quadraticCurveTo(2, -11.4, -15, -14);
    g.closePath();
    fo(g, lin(g, 0, -30, 0, -12, [[0, "#ead39a"], [0.5, "#c49a4e"], [1, "#6a4a22"]]), 0.85);
    g.strokeStyle = "rgba(80,50,20,0.6)";
    g.lineWidth = 0.4;
    for (let k = -6; k <= 6; k++) {
      g.beginPath();
      g.moveTo(1.5, -28.5);
      g.lineTo(1.5 + k * 2.8, -13.4 + Math.abs(k) * 0.12);
      g.stroke();
    }
    return;
  }
  // eye: sharp, dark iris with a light catch, a heavy brow
  g.beginPath();
  g.moveTo(4, -11.5);
  g.quadraticCurveTo(6, -13.2, 8.2, -11.8);
  g.quadraticCurveTo(6.2, -10.5, 4, -11.5);
  g.fillStyle = "#fbf6ee";
  g.fill();
  g.beginPath();
  g.arc(6.6, -11.7, 0.95, 0, Math.PI * 2);
  g.fillStyle = "#1a1a2a";
  g.fill();
  g.beginPath();
  g.arc(6.8, -12, 0.28, 0, Math.PI * 2);
  g.fillStyle = "#ffffff";
  g.fill();
  g.strokeStyle = "#0a0a12";
  g.lineWidth = 0.65;
  g.beginPath();
  g.moveTo(3.9, -11.7);
  g.quadraticCurveTo(6, -13.4, 8.5, -11.8);
  g.stroke();
  // a hard, angled brow
  g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(3.4, -14);
  g.lineTo(8.7, -12.9);
  g.stroke();
  if (L.crest) {
    // the scar across his cheek
    g.strokeStyle = "#a8304a";
    g.lineWidth = 0.45;
    g.beginPath();
    g.moveTo(4.4, -10.2);
    g.lineTo(6.2, -7.8);
    g.stroke();
    // a hard shadow under the cheekbone and jaw
    path(g, [[5, -6.2], [8.2, -5.6], [5.6, -2.8], [2.4, -3]]);
    g.fillStyle = "rgba(170,50,80,0.35)";
    g.fill();
  }
  // fringe falling over the brow, in spiky locks
  blob(g, [[-3, -14], [0, -18.6], [7.6, -17], [8.4, -14.6], [5, -15], [3, -13.6], [0.5, -15]]);
  fo(g, L.hair, 0.6);
  if (L.crest) {
    for (const lk of [[[5.6, -16.4], [9.6, -12.6], [6.6, -15]], [[3.2, -16.6], [5.2, -12.4], [4.8, -15.4]], [[0.6, -17], [1.2, -13.4], [2.2, -16.6]]] as Pt[][]) {
      path(g, lk);
      fo(g, L.hair, 0.45);
    }
  }
  // topknot: bound with a gold cord, the plume of hair spraying up and back
  if (L.crest) {
    for (const sp of [[[-1.6, -20.6], [-9.5, -27.5], [-3.2, -22.4]], [[-0.6, -21.2], [-5, -29.6], [-1.4, -22.8]], [[0.2, -21.2], [0.4, -29], [1.4, -22]], [[-2.4, -20], [-12, -22.6], [-4, -19.4]], [[-2, -20.6], [-11.4, -26], [-3.6, -21]]] as Pt[][]) {
      path(g, sp);
      fo(g, lin(g, sp[0][0], sp[0][1], sp[1][0], sp[1][1], [[0, L.hair], [1, "#3a2a6a"]]), 0.5);
    }
    blob(g, [[-3, -18.4], [-1.6, -21.4], [1.6, -21], [1, -18.4]]);
    fo(g, L.hair, 0.5);
    path(g, [[-2.6, -19.6], [1.6, -19.8], [1.5, -18.8], [-2.6, -18.6]]);
    fo(g, "#f0b020", 0.35);
  } else {
    blob(g, [[-4, -18], [-1.5, -21.6], [2.2, -21], [1.2, -18.4]]);
    fo(g, L.hair, 0.6);
  }
  if (L.headband) {
    path(g, [[-4.4, -17], [8.4, -16.2], [8.2, -13.9], [-4.6, -14.4]]);
    fo(g, L.headband, 0.5);
    // the knot at the back of the head (its tails fly free behind him)
    blob(g, [[-5.6, -17], [-3.2, -17.2], [-3, -14], [-5.4, -13.8]]);
    fo(g, L.headband, 0.45);
    g.strokeStyle = "rgba(255,255,255,0.45)";
    g.lineWidth = 0.35;
    g.beginPath();
    g.moveTo(-3, -15.9);
    g.lineTo(7.8, -15.2);
    g.stroke();
  }
}

/** The knife thrower: a shinobi in charcoal and rust. */
export const paintShinobi = () => paintKunoichi({ cloth: { base: "#14a868", dark: "#0a5a3a", deep: "#04281a", hi: "#6affb0" }, accent: { base: "#ff2a8a", dark: "#a0105a", hi: "#ff8ac0" }, eye: "rgba(255,240,60,0.95)" });
/** The shuriken thrower: a wandering monk-assassin under a straw hat. */
export const paintMonk = () => paintKunoichi({ cloth: { base: "#7a2ae0", dark: "#3a0e80", deep: "#1a0640", hi: "#c08aff" }, accent: { base: "#ffc81e", dark: "#b07a0a", hi: "#fff08a" }, hat: true, eye: "rgba(60,240,255,0.95)" });
void NAVY_DEF;
