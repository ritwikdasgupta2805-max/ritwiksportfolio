import Phaser from "phaser";
import type { Platform } from "../sim/course";
import { topAt } from "../sim/course";
import { NIGHTMARE_GROUNDS } from "./panoStrip";

/**
 * The Nightmare's painted ground: six supplied grounds (each made to tile sideways, its top clear above the
 * surface so the grass tufts stand up against the sky, its foot fading to black), laid along every piece of
 * ground as a textured strip that follows the path's slopes (a Rope whose vertices are sheared, not rotated, so
 * the painting stays upright). Which ground lies where follows the painting behind: the picture that will be
 * behind Kage when he reaches that spot. Where one picture gives way to the next, the two grounds cross-fade.
 */
export const NM_GROUND_W: Record<string, number> = { dirt: 678, rocks: 501, waves: 501, stone: 501, autumn: 501, ink: 501 };
/** texture rows above the surface (tufts) and below it */
const T = 48, D = 320, TH = T + D;
/** world units per texture pixel */
export const NM_GS = 0.62;
/** how deep the painted slab reaches below the surface (world units) */
export const NM_DEPTH = D * NM_GS;
/** width of a cross-fade between grounds, in chunks of the painting */
const FADE = 0.32;
/** how much of the painted ground shows (the rest is black) */
const DIM = 0.1;
/** the radius of a drop's rounded lip (world units) */
const LIP = 12;
const key = (n: string) => `nmg-${n}`;

export function preloadNightmareGround(scene: Phaser.Scene) {
  for (const n of Object.keys(NM_GROUND_W)) if (!scene.textures.exists(key(n))) scene.load.image(key(n), `art/endless/ground-${n}-v1.webp`);
}

export const nightmareGroundReady = (scene: Phaser.Scene) => Object.keys(NM_GROUND_W).every((n) => scene.textures.exists(key(n)));

/** the ground(s) under a point of the painting (in chunks): [ground, next ground, how far into the next 0…1] */
export function groundsAt(c: number, N: number): [string, string, number] {
  const G = NIGHTMARE_GROUNDS;
  const cc = ((c % N) + N) % N;
  let i = G.length - 1;
  for (let j = 0; j < G.length; j++) if (G[j][0] <= cc) i = j;
  const start = G[i][0], end = i + 1 < G.length ? G[i + 1][0] : G[0][0] + N;
  const ds = (((cc - start) % N) + N) % N, de = (((end - cc) % N) + N) % N;
  const cur = G[i][1], prv = G[(i - 1 + G.length) % G.length][1], nxt = G[(i + 1) % G.length][1];
  if (ds < FADE / 2 && prv !== cur) return [prv, cur, 0.5 + ds / FADE];
  if (de < FADE / 2 && nxt !== cur) return [cur, nxt, 0.5 - de / FADE];
  return [cur, cur, 0];
}

/**
 * Lay a platform's painted ground. chunkOf(x) gives the painting's chunk behind world x when Kage stands there.
 * Returns the strips made (bottom first).
 */
export function buildNightmareGround(scene: Phaser.Scene, p: Platform, chunkOf: (x: number) => number, N: number, openL: boolean, openR: boolean): Phaser.GameObjects.Rope[] {
  if (!Object.keys(NM_GROUND_W).every((n) => scene.textures.exists(key(n)))) return [];
  // sample the ground's choice along the platform
  const step = 24;
  const xs: number[] = [];
  for (let x = p.x0; x < p.x1; x += step) xs.push(x);
  xs.push(p.x1);
  const at = xs.map((x) => groundsAt(chunkOf(x), N));
  // weight of each ground at each sample; the one met first lies at the bottom, solid; later ones over it, fading in
  const order: string[] = [];
  for (const [a, b, k] of at) {
    if (!order.includes(a)) order.push(a);
    if (k > 0 && !order.includes(b)) order.push(b);
  }
  const weight = (g: string, i: number) => {
    const [a, b, k] = at[i];
    return g === a ? (b === a ? 1 : 1 - k) : g === b ? k : 0;
  };
  const ropes: Phaser.GameObjects.Rope[] = [];
  order.forEach((g, gi) => {
    // alpha per sample: the bottom ground is solid wherever it is present at all (the next is laid over it)
    const al = xs.map((_, i) => {
      const w = weight(g, i);
      const later = order.slice(gi + 1).some((h) => weight(h, i) > 0);
      const earlier = order.slice(0, gi).some((h) => weight(h, i) > 0);
      if (w <= 0) return 0;
      if (!earlier) return later || w > 0 ? 1 : w;
      return w;
    });
    // keep only the stretch where it shows (plus one sample either side)
    let i0 = al.findIndex((a) => a > 0), i1 = al.length - 1 - [...al].reverse().findIndex((a) => a > 0);
    if (i0 < 0) return;
    i0 = Math.max(0, i0 - 1);
    i1 = Math.min(al.length - 1, i1 + 1);
    const tw = NM_GROUND_W[g];
    const P = tw * NM_GS;
    // the strip's points: the samples, plus a doubled point wherever the texture's period wraps
    const pts: { x: number; u: number; a: number }[] = [];
    const alphaAt = (x: number) => {
      const f = (x - p.x0) / step;
      const j = Math.min(al.length - 2, Math.max(0, Math.floor(f)));
      const t = Math.max(0, Math.min(1, f - j));
      return al[j] + (al[j + 1] - al[j]) * t;
    };
    const uOf = (x: number) => (((x % P) + P) % P) / P;
    for (let i = i0; i <= i1; i++) {
      const x = xs[i];
      if (pts.length) {
        const px = pts[pts.length - 1].x;
        // a wrap between px and x
        const wrap = Math.floor(x / P) * P;
        if (wrap > px && wrap < x) {
          pts.push({ x: wrap, u: 1, a: alphaAt(wrap) }, { x: wrap, u: 0, a: alphaAt(wrap) });
        } else if (wrap === x && i > i0) {
          pts.push({ x, u: 1, a: al[i] });
          pts.push({ x, u: 0, a: al[i] });
          continue;
        }
      }
      pts.push({ x, u: uOf(x), a: al[i] });
    }
    // the corners at a drop: finer points there, for the rounded lip
    const lo = xs[i0], hi = xs[i1];
    for (const d of [1, 2.5, 4.5, 7, 10, 13, 17, 21]) {
      if (openL && p.x0 + d > lo && p.x0 + d < Math.min(hi, p.x0 + 23)) pts.push({ x: p.x0 + d, u: uOf(p.x0 + d), a: alphaAt(p.x0 + d) });
      if (openR && p.x1 - d < hi && p.x1 - d > Math.max(lo, p.x1 - 23)) pts.push({ x: p.x1 - d, u: uOf(p.x1 - d), a: alphaAt(p.x1 - d) });
    }
    // (in order along the ground; where the texture wraps, its end comes before its start)
    pts.sort((a, b) => a.x - b.x || b.u - a.u);
    if (pts.length < 2) return;
    const rope = scene.add.rope(0, 0, key(g), undefined, pts.map((q) => ({ x: q.x, y: 0 })), true);
    const fr = rope.frame;
    const u0 = fr.u0, u1 = fr.u1, v0 = fr.v0, v1 = fr.v1;
    const V = rope.vertices, UV = rope.uv, A = rope.alphas, C = rope.colors;
    pts.forEach((q, i) => {
      // a drop's lip is rounded: the painting curves down over its last few units
      const dl = openL ? q.x - p.x0 : 1e9, dr = openR ? p.x1 - q.x : 1e9;
      const e = Math.min(dl, dr);
      const dip = e < LIP ? LIP - Math.sqrt(Math.max(0, LIP * LIP - (LIP - e) * (LIP - e))) : 0;
      const y = topAt(p, Math.max(p.x0, Math.min(p.x1, q.x))) + dip;
      V[i * 4] = q.x;
      V[i * 4 + 1] = y - T * NM_GS;
      V[i * 4 + 2] = q.x;
      V[i * 4 + 3] = y + D * NM_GS;
      const u = u0 + (u1 - u0) * q.u;
      UV[i * 4] = u;
      UV[i * 4 + 1] = v0;
      UV[i * 4 + 2] = u;
      UV[i * 4 + 3] = v1;
      A[i * 2] = A[i * 2 + 1] = q.a;
      // the ground is 90% black; towards a drop it darkens a little further, softly
      const k = Math.min(1, e / 56);
      const s = 0.55 + 0.45 * k * k * (3 - 2 * k);
      const c = Math.round(255 * DIM * s);
      C[i * 2] = C[i * 2 + 1] = (c << 16) | (c << 8) | c;
    });
    rope.dirty = false;
    void TH;
    ropes.push(rope);
  });
  return ropes;
}
