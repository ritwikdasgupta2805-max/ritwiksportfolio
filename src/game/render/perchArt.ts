import Phaser from "phaser";

/**
 * The rock a boss waits on, painted once (canvas 2D: gradients, grain, soft light) and shown as an image on the
 * painted backdrop's layer, so it carries no comic print over it and sits in the painting like the rest of it.
 *   snow:  grey granite under snow, a pine clinging to its side (the Kunoichi's mountain)
 *   night: moonlit, mossy stone with grass at its foot (the Ronin's village)
 * The texture's origin is the rock's foot on the path; 1 world unit = RES canvas px.
 */
export type PerchStyle = "snow" | "night";
const RES = 2;
/** the box the painting covers, in world units around the foot (x right, y up) */
const BOX = { left: 130, right: 190, up: 300, down: 14 };
export const PERCH_TOP = 210;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function perchKey(style: PerchStyle) {
  return `perch-${style}`;
}

/** paint the rock's texture (once per style) */
export function ensurePerch(scene: Phaser.Scene, style: PerchStyle) {
  const key = perchKey(style);
  if (scene.textures.exists(key)) return key;
  const w = (BOX.left + BOX.right) * RES, h = (BOX.up + BOX.down) * RES;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  paint(ctx, style);
  tex.refresh();
  return key;
}

/** where the texture's foot point is, as an origin (0..1) */
export const PERCH_ORIGIN = { x: BOX.left / (BOX.left + BOX.right), y: BOX.up / (BOX.up + BOX.down) };
export const PERCH_SIZE = { w: BOX.left + BOX.right, h: BOX.up + BOX.down };

function paint(ctx: CanvasRenderingContext2D, style: PerchStyle) {
  const snow = style === "snow";
  // the faces from the lit side to the shadow side, then the crevices, the lips that catch light, and the rim
  // tones taken from the paintings: the snow mountain's dark slate, the village's teal-navy stone (warm lights)
  const C = snow
    ? { faces: ["#8a99ab", "#62728a", "#435068", "#2d3849", "#1e2633"], deep: "#121821", lip: "rgba(200,214,232,", rim: "rgba(236,243,252,", blot: ["rgba(90,110,140,", "rgba(130,125,120,"] }
    : { faces: ["#6a8f9f", "#456a7d", "#2b4a5e", "#1a3244", "#0f2231"], deep: "#05121c", lip: "rgba(150,170,172,", rim: "rgba(176,204,228,", blot: ["rgba(40,90,120,", "rgba(130,118,96,"] };
  ctx.save();
  ctx.scale(RES, RES);
  ctx.translate(BOX.left, BOX.up);
  const R = rng(snow ? 7 : 11);
  const T = PERCH_TOP;
  /** ledges found while painting the fractures (x, y, width): snow or moss settles on them */
  const ledges: [number, number, number][] = [];
  const poly = (pts: [number, number][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  const line = (pts: [number, number][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };

  // ── the outline: angular and broken, a stepped shoulder on each side, a rough flat crown to stand on
  const crag: [number, number][] = [
    [-94, 4], [-91, -24], [-83, -38], [-86, -64], [-76, -92], [-73, -122], [-62, -136], [-60, -166], [-50, -182], [-46, -T + 6], [-32, -T - 1],
    [-14, -T + 1], [4, -T - 3], [22, -T], [36, -T + 5],
    [41, -194], [47, -172], [55, -158], [57, -128], [67, -110], [71, -82], [85, -64], [89, -38], [101, -22], [110, 4],
  ];
  const boulder: [number, number][] = [[88, 4], [91, -16], [104, -32], [124, -40], [146, -33], [158, -16], [162, 4]];
  const xs = crag.map((p) => p[0]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs);

  // contact shadow on the path
  ctx.save();
  ctx.scale(1, 0.1);
  const sh = ctx.createRadialGradient(24, 40, 6, 24, 40, 160);
  sh.addColorStop(0, "rgba(0,0,0,0.55)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(24, 40, 160, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ── the boulder at its foot: two faces
  poly(boulder);
  ctx.fillStyle = C.faces[2];
  ctx.fill();
  ctx.save();
  ctx.clip();
  poly([[104, -32], [124, -40], [128, 6], [96, 6]]);
  ctx.fillStyle = C.faces[1];
  ctx.fill();
  poly([[124, -40], [146, -33], [158, -16], [162, 6], [128, 6]]);
  ctx.fillStyle = C.faces[3];
  ctx.fill();
  ctx.strokeStyle = C.deep;
  ctx.lineWidth = 1.6;
  line([[124, -40], [127, -20], [124, 4]]);
  ctx.stroke();
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = R() < 0.55 ? `rgba(0,0,0,${0.1 + R() * 0.18})` : C.lip + `${0.06 + R() * 0.14})`;
    ctx.fillRect(86 + R() * 78, -42 + R() * 48, 0.6 + R() * 1.3, 0.5 + R() * 0.8);
  }
  const bf = ctx.createLinearGradient(0, -20, 0, 6);
  bf.addColorStop(0, "rgba(0,0,0,0)");
  bf.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = bf;
  ctx.fillRect(84, -20, 82, 28);
  ctx.restore();

  // ── the crag: vertical columns split by crevices, each face its own tone
  poly(crag);
  ctx.fillStyle = C.faces[2];
  ctx.fill();
  ctx.save();
  ctx.clip();
  // crevice lines from the foot up, jagged; not all reach the crown
  const seams: [number, number][][] = [];
  // uneven spacing, wandering (a random walk, not a wobble), each leaning its own way, reaching different heights
  const seamX = [-66, -38, -2, 22, 58];
  const seamTop = [-T + 40, -T - 10, -T - 10, -T + 60, -142];
  const seamLean = [14, 6, -4, -10, -16];
  seamX.forEach((sx, k) => {
    const pts: [number, number][] = [];
    const n = 11;
    let wob = 0;
    for (let i = 0; i <= n; i++) {
      const y = 8 + ((seamTop[k] - 8) * i) / n;
      wob += (R() - 0.5) * 7;
      wob *= 0.8;
      pts.push([sx + (y / -T) * seamLean[k] + wob, y]);
    }
    seams.push(pts);
  });
  // the faces between them: a lighter column on the lit side, darker across to the shadow side
  const edges = [[[X0 - 10, 10], [X0 - 10, -T - 20]] as [number, number][], ...seams, [[X1 + 10, 10], [X1 + 10, -T - 20]] as [number, number][]];
  for (let k = 0; k < edges.length - 1; k++) {
    const a = edges[k], b = edges[k + 1];
    const top = Math.min(a[a.length - 1][1], b[b.length - 1][1]) - 20;
    poly([...a, [a[a.length - 1][0], top], [b[b.length - 1][0], top], ...b.slice().reverse()]);
    const tone = C.faces[Math.min(C.faces.length - 1, k)];
    const g = ctx.createLinearGradient(0, -T, 0, 8);
    g.addColorStop(0, tone);
    g.addColorStop(1, C.faces[Math.min(C.faces.length - 1, k + 1)]);
    ctx.fillStyle = g;
    ctx.fill();
    // each column's face is lit along its left lip and turns into shadow toward its right
    ctx.save();
    ctx.clip();
    const lx = a[Math.floor(a.length / 2)][0], rx = b[Math.floor(b.length / 2)][0];
    const gx = ctx.createLinearGradient(lx, 0, rx, 0);
    gx.addColorStop(0, "rgba(255,255,255,0.10)");
    gx.addColorStop(0.45, "rgba(255,255,255,0)");
    gx.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = gx;
    ctx.fillRect(lx - 20, -T - 20, rx - lx + 40, T + 30);
    // broken, slanting fractures across this column (not right across the rock), a ledge under each
    const nf = 2 + Math.floor(R() * 2);
    for (let f = 0; f < nf; f++) {
      const y = -20 - R() * (T - 40), w = (rx - lx) * (0.5 + R() * 0.6), x = lx + R() * Math.max(2, rx - lx - w * 0.6);
      const tilt = (R() - 0.5) * 12;
      ctx.strokeStyle = C.deep;
      ctx.lineWidth = 1.6 + R();
      line([[x, y], [x + w * 0.45, y + tilt * 0.4 + (R() - 0.5) * 3], [x + w, y + tilt]]);
      ctx.stroke();
      ctx.strokeStyle = C.lip + "0.45)";
      ctx.lineWidth = 1;
      line([[x + 1, y + 2], [x + w * 0.45, y + tilt * 0.4 + 2], [x + w * 0.8, y + tilt * 0.8 + 2]]);
      ctx.stroke();
      ledges.push([x + w * 0.4, y + tilt * 0.4, w * 0.7]);
    }
    ctx.restore();
  }
  // the crevices themselves: dark, with light catching the left lip
  for (const pts of seams) {
    ctx.strokeStyle = C.deep;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    line(pts);
    ctx.stroke();
    ctx.strokeStyle = C.lip + "0.5)";
    ctx.lineWidth = 1.1;
    line(pts.map(([x, y]) => [x - 2, y]));
    ctx.stroke();
  }
  // hard-edged facets: planes broken off the faces, lighter where they turn up toward the light, darker under
  for (let i = 0; i < 16; i++) {
    const x = X0 + 14 + R() * (X1 - X0 - 30), y = -T + 16 + R() * (T - 40);
    const up = R() < 0.55;
    ctx.fillStyle = up ? `rgba(255,255,255,${0.06 + R() * 0.08})` : `rgba(0,0,0,${0.12 + R() * 0.12})`;
    const w = 8 + R() * 16, hgt = 8 + R() * 20;
    poly([[x, y], [x + w, y - 3 - R() * 6], [x + w + R() * 4, y + hgt * 0.6], [x + w * 0.4, y + hgt], [x - 2, y + hgt * 0.5]]);
    ctx.fill();
    if (up) {
      ctx.strokeStyle = C.lip + "0.35)";
      ctx.lineWidth = 0.8;
      line([[x, y], [x + w, y - 3]]);
      ctx.stroke();
    }
  }
  // two cracks branching off the crevices
  for (const [k, at, dx, dy] of [[1, 5, -18, -26], [3, 3, 16, -22]] as const) {
    const [x, y] = seams[k][at];
    ctx.strokeStyle = C.deep;
    ctx.lineWidth = 1.4;
    line([[x, y], [x + dx * 0.5 + (R() - 0.5) * 4, y + dy * 0.5], [x + dx, y + dy]]);
    ctx.stroke();
  }
  // weathering: big soft blotches of colour, then grain
  for (let i = 0; i < 18; i++) {
    const x = X0 + R() * (X1 - X0), y = -T + R() * T, r = 10 + R() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = C.blot[i % 2];
    g.addColorStop(0, c + `${0.10 + R() * 0.1})`);
    g.addColorStop(1, c + "0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2200; i++) {
    const x = X0 + R() * (X1 - X0), y = -T - 6 + R() * (T + 12);
    ctx.fillStyle = R() < 0.55 ? `rgba(0,0,0,${0.08 + R() * 0.16})` : C.lip + `${0.05 + R() * 0.12})`;
    ctx.fillRect(x, y, 0.6 + R() * 1.4, 0.5 + R() * 0.9);
  }
  // the foot: soaked in shadow where it meets the path
  const ft = ctx.createLinearGradient(0, -40, 0, 6);
  ft.addColorStop(0, "rgba(0,0,0,0)");
  ft.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = ft;
  ctx.fillRect(X0 - 10, -40, X1 - X0 + 20, 48);
  ctx.restore();

  // a spot on the rock (its ends inside the outline, or on the boulder): snow and moss only settle there
  const onRock = ([x, y, w]: [number, number, number]) => {
    const inside = (px: number, py: number) => {
      poly(crag);
      if (ctx.isPointInPath(px * RES + BOX.left * RES, py * RES + BOX.up * RES)) return true;
      poly(boulder);
      return ctx.isPointInPath(px * RES + BOX.left * RES, py * RES + BOX.up * RES);
    };
    return inside(x - w / 2, y + 1) && inside(x + w / 2, y + 1);
  };
  // moonlight along the crown and the upper left flank (a soft glow under a crisp edge)
  const rim = crag.slice(4, 15);
  ctx.save();
  ctx.shadowColor = C.rim + "0.8)";
  ctx.shadowBlur = 7;
  ctx.strokeStyle = C.rim + "0.5)";
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  line(rim);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = C.rim + "0.85)";
  ctx.lineWidth = 1;
  line(rim);
  ctx.stroke();
  ctx.strokeStyle = C.rim + "0.3)";
  line(crag.slice(1, 5));
  ctx.stroke();

  if (snow) {
    // snow on the crown, sagging over its edges, with a blue shadow under its lip
    const crownPts = crag.slice(9, 16);
    const cap = (dy: number) => {
      ctx.beginPath();
      ctx.moveTo(crownPts[0][0] - 3, crownPts[0][1] + 2);
      crownPts.forEach(([x, y]) => ctx.lineTo(x, y - 3));
      ctx.lineTo(crownPts[crownPts.length - 1][0] + 3, crownPts[crownPts.length - 1][1] + 4 + dy);
      for (let i = crownPts.length - 1; i >= 0; i--) {
        const [x, y] = crownPts[i];
        ctx.lineTo(x, y + 6 + dy + (i % 2 ? 5 : 1));
      }
      ctx.closePath();
    };
    ctx.fillStyle = "#93a5ba";
    cap(4);
    ctx.fill();
    const sg = ctx.createLinearGradient(0, -T - 8, 0, -T + 14);
    sg.addColorStop(0, "#ffffff");
    sg.addColorStop(1, "#d3dde9");
    ctx.fillStyle = sg;
    cap(0);
    ctx.fill();
    // snow lodged in the crevices' heads
    poly(crag);
    ctx.save();
    ctx.clip();
    for (const pts of seams) {
      const [x, y] = pts[pts.length - 1];
      ctx.fillStyle = "rgba(236,242,248,0.9)";
      poly([[x - 3, y + 2], [x + 3, y + 1], [x + 1.5, y + 16], [x - 1, y + 18]]);
      ctx.fill();
    }
    ctx.restore();
    // snow on the ledges and shoulders, and on the boulder
    const spots: [number, number, number][] = [...ledges.slice(0, 8), [-74, -122, 16], [-62, -166, 14], [-84, -38, 14], [62, -110, 12], [124, -40, 30]];
    for (const [x, y, w] of spots.filter(onRock)) {
      ctx.fillStyle = "rgba(140,158,180,0.9)";
      poly([[x - w / 2, y + 1], [x + w / 2, y + 2], [x + w / 2 - 3, y + 4.5], [x - w / 2 + 2, y + 4]]);
      ctx.fill();
      ctx.fillStyle = "#eef3f8";
      poly([[x - w / 2, y], [x - w / 4, y - 2.4], [x + w / 4, y - 2], [x + w / 2, y + 1], [x - w / 2 + 2, y + 2]]);
      ctx.fill();
    }
    // a twisted pine clinging to the right flank
    const bx = 56, by = -128;
    ctx.strokeStyle = "#1b1612";
    ctx.lineCap = "round";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(bx, by + 10);
    ctx.bezierCurveTo(bx + 20, by - 4, bx + 26, by - 22, bx + 52, by - 34);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bx + 28, by - 16);
    ctx.quadraticCurveTo(bx + 46, by - 12, bx + 66, by - 18);
    ctx.stroke();
    const pad = (x: number, y: number, w: number) => {
      ctx.fillStyle = "#16241d";
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, w * 0.15, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      for (let i = 0; i < 9; i++) ctx.fillRect(x - w / 2 + R() * w, y - 2 + R() * 3, 1.4, 1);
      ctx.fillStyle = "#eef3f8";
      ctx.beginPath();
      ctx.ellipse(x - 2, y - w * 0.12, w * 0.42, w * 0.07, -0.12, 0, Math.PI * 2);
      ctx.fill();
    };
    pad(bx + 52, by - 36, 46);
    pad(bx + 66, by - 20, 30);
    pad(bx + 36, by - 22, 28);
  } else {
    // moss on the ledges and shoulders
    const spots: [number, number, number][] = [...ledges.slice(0, 7), [-74, -122, 18], [-84, -38, 18], [124, -40, 28]];
    for (const [x, y, w] of spots.filter(onRock)) {
      for (let i = 0; i < Math.round(w * 0.9); i++) {
        ctx.fillStyle = R() < 0.5 ? "rgba(40,64,40,0.9)" : "rgba(70,100,58,0.75)";
        ctx.beginPath();
        ctx.arc(x - w / 2 + R() * w, y - 0.5 + (R() - 0.5) * 3.6, 0.9 + R() * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // grass at the foot
    ctx.lineCap = "round";
    for (let i = 0; i < 70; i++) {
      const x = -100 + R() * 266, hgt = 5 + R() * 13, lean = (R() - 0.5) * 8;
      ctx.strokeStyle = R() < 0.5 ? "rgba(34,54,34,0.95)" : "rgba(62,90,50,0.9)";
      ctx.lineWidth = 1 + R() * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, 5);
      ctx.quadraticCurveTo(x + lean * 0.3, 5 - hgt * 0.6, x + lean, 5 - hgt);
      ctx.stroke();
    }
  }
  ctx.restore();
}
