/**
 * Builds Level 7 (the Spirit Realm): the floating-rock course, proven jump by jump in the real simulation.
 *
 * For every new rock: its art, size and motion come from the stretch of the level it is in; then the gap to it
 * is chosen by trying every take-off moment from the rock before (every 1/60 s, in the real Sim, with the rocks
 * moving exactly as they will in the game) and measuring the window of take-off times that land on it. The gap
 * whose window best matches the stretch's target is kept (a wide window early, a narrow one late), and the
 * reference run lands there at the window's middle before the next rock is placed.
 *
 *   npx tsx scripts/build-spirit.ts     → writes src/game/sim/spiritLayout.ts
 */
import { writeFileSync } from "node:fs";
import { Course } from "../src/game/sim/course";
import { Sim } from "../src/game/sim/sim";
import { Rng } from "../src/game/sim/rng";
import { STEP, UNITS_PER_METRE } from "../src/game/sim/config";
import { floatHalf, newFloatState, type FloatDef, type Osc } from "../src/game/sim/floats";
import { ROCK_ART } from "../src/game/sim/rockArt7";

const SPEED = 300;
const LENGTH = 560 * UNITS_PER_METRE; // to the sanctuary
const rng = new Rng(7007);
const r = (a: number, b: number) => a + rng.next() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(rng.next() * xs.length)];

const course = new Course();
course.chunks.push({ id: 1, x0: -Infinity, x1: Infinity, stage: 0, speed: SPEED, segment: "spirit", plan: [] });
let nextId = 100000;

/** the stretch of the level at progress u (0…1): what it asks of the player */
function stretch(u: number) {
  if (u < 0.12) return { name: "opening", window: 0.42, cats: ["broad"], motion: 0 };
  if (u < 0.35) return { name: "early", window: 0.3 - ((u - 0.12) / 0.23) * 0.07, cats: ["broad", "narrow", "broad", "irregular"], motion: 1 };
  if (u < 0.6) return { name: "middle", window: 0.21 - ((u - 0.35) / 0.25) * 0.04, cats: ["narrow", "irregular", "slab", "tall", "broad"], motion: 2 };
  if (u < 0.86) return { name: "late", window: 0.16 - ((u - 0.6) / 0.26) * 0.03, cats: ["narrow", "slab", "irregular", "tall", "narrow"], motion: 3 };
  return { name: "approach", window: 0.17, cats: ["broad", "narrow", "irregular"], motion: 2 };
}
const CHECKS = [0.12, 0.35, 0.6, 0.86];
/** blind drops: the next rock waits far below, out of sight; he jumps into the abyss and the camera finds it */
const DROPS = [0.44, 0.74];

const ROCKS: Record<string, string[]> = {};
for (const [k, a] of Object.entries(ROCK_ART)) (ROCKS[a.cat] ??= []).push(k);
const recent: string[] = [];
function chooseRock(cat: string) {
  const pool = ROCKS[cat].filter((k) => !recent.includes(k));
  const k = pick(pool.length ? pool : ROCKS[cat]);
  recent.push(k);
  if (recent.length > 5) recent.shift();
  return k;
}
/** a scale giving this kind of rock a landing width in the wanted range */
function scaleFor(k: string, want: [number, number]) {
  const a = ROCK_ART[k];
  const w = (a.rx - a.lx) * 0.92;
  return Math.max(0.55, Math.min(1.45, r(want[0], want[1]) / w));
}
const WIDTH: Record<string, [number, number]> = { broad: [300, 400], check: [340, 380], narrow: [150, 220], irregular: [200, 300], slab: [170, 230], tall: [130, 170] };
/** the rest tilt: steep slabs are levelled most of the way (some slant stays: irregular landings) */
function restTilt(k: string) {
  const s = (Math.atan(ROCK_ART[k].slope) * 180) / Math.PI;
  return Math.max(-7, Math.min(7, s * 0.35));
}
const o = (amp: number, period: number): Osc => ({ amp: +amp.toFixed(2), period: +period.toFixed(2), phase: +rng.next().toFixed(3) });

/** motion for a rock in a stretch (level 0 still … 3 combinations) */
function motion(level: number, i: number, cat: string): Partial<FloatDef> {
  const m: Partial<FloatDef> = { weight: cat === "tall" ? 3.5 : r(5, 9) };
  if (level === 0) {
    // the first rocks only take his weight; then a gentle wobble; the last opening rock drifts (one new thing)
    if (i >= 2) m.wob = o(r(2.5, 4), r(2.8, 3.8));
    if (i === 6) m.dx = o(40, 5);
    return m;
  }
  m.wob = o(r(2.5, 5) + level * 0.7, r(2.4, 3.8) - level * 0.2);
  const roll = rng.next();
  if (level === 1) {
    if (roll < 0.35) m.dx = o(r(40, 70), r(4, 6));
    else if (roll < 0.65) m.dy = o(r(30, 50), r(3.5, 5));
  } else {
    if (roll < 0.25) m.swing = o(r(7, 10 + level), r(3.2, 4.6) - level * 0.25);
    else if (roll < 0.45) m.dx = o(r(50, 70 + level * 10), r(3.4, 5));
    else if (roll < 0.65) m.dy = o(r(40, 60 + level * 10), r(3, 4.5));
    else if (roll < 0.8) { m.dx = o(r(35, 55), r(4, 5.5)); m.swing = o(r(6, 9), r(3.4, 4.6)); }
    else if (roll < 0.92 && cat !== "tall") m.sink = { delay: +r(0.7, 1).toFixed(2), speed: +r(55, 80).toFixed(0) };
    else { m.dy = o(r(35, 55), r(3.2, 4.4)); m.swing = o(r(5, 8), r(3, 4)); }
  }
  return m;
}

function addFloat(d: Omit<FloatDef, "id">, sims: Sim[]) {
  const f: FloatDef = { id: nextId++, ...d };
  course.floats.push(f);
  for (const s of sims) s.st.floats!.push(newFloatState());
  return f;
}
const ix = (f: FloatDef) => course.floats.indexOf(f);

/** from `ref` (standing on a rock), every take-off time that lands on `target`: [jump step offsets that succeed] */
function probe(ref: Sim, target: number) {
  const ok: number[] = [];
  const s = ref.clone();
  for (let k = 0; k < 900; k++) {
    if (!s.st.player.alive) break;
    const left = !s.st.player.grounded && s.st.player.coyote <= 0;
    if (left) break;
    if (k % 2 === 0) {
      const j = s.clone();
      j.step({ jump: true, slash: false });
      let res = false;
      for (let n = 0; n < 360; n++) {
        if (!j.st.player.alive) break;
        if (j.st.player.grounded && j.st.onFloat !== undefined && j.st.onFloat >= 0 && n > 3) {
          res = j.st.onFloat === target;
          break;
        }
        j.step({ jump: false, slash: false });
      }
      if (res) ok.push(k);
    }
    s.step({ jump: false, slash: false });
    // he simply ran onto it (no jump needed): the gap is too small
    if (s.st.onFloat === target) return { ok, walked: true };
  }
  return { ok, walked: false };
}
/** the longest run of consecutive successes (in steps) and its middle */
function window(ok: number[]) {
  let best = 0, bestMid = -1, i = 0;
  while (i < ok.length) {
    let j = i;
    while (j + 1 < ok.length && ok[j + 1] - ok[j] <= 2) j++;
    const len = ok[j] - ok[i] + 2;
    if (len > best) { best = len; bestMid = Math.round((ok[i] + ok[j]) / 4) * 2; }
    i = j + 1;
  }
  return { sec: best * STEP, mid: bestMid };
}
/** advance `ref` by `k` steps, jump, and come down on `target` (null if he does not) */
function commit(ref: Sim, k: number, target: number): Sim | null {
  const s = ref.clone();
  for (let n = 0; n < k; n++) s.step({ jump: false, slash: false });
  s.step({ jump: true, slash: false });
  for (let n = 0; n < 360; n++) {
    if (!s.st.player.alive) return null;
    if (s.st.player.grounded && s.st.onFloat === target && n > 3) return s;
    s.step({ jump: false, slash: false });
  }
  return null;
}

// ── the threshold: a broad, still rock beyond the volcano's door
const first = addFloat({ rock: "A00", scale: 1.15, x: 0, y: 0, tilt: 0, weight: 0, check: false }, []);
first.x = +(floatHalf(first) - 60).toFixed(1); // he sets off 60 units in from its left rim
let ref = new Sim(course, 0, 0, null);
ref.st.floats = course.floats.map(() => newFloatState());
ref.st.fclock0 = 0;
ref.st.onFloat = 0;
{
  const s0 = ref.surface(0, 11)!;
  ref.st.player.y = s0.y;
  ref.st.player.groundId = s0.id;
}
const checkT: Record<number, number> = {};
const log: string[] = [];
let checkI = 0;
let dropI = 0;
let y = 0;
for (let i = 1; ; i++) {
  const prev = course.floats[course.floats.length - 1];
  const prevHalf = floatHalf(prev);
  const u = (prev.x + prevHalf) / LENGTH;
  if (u >= 1) break;
  const st = stretch(u);
  const isCheck = checkI < CHECKS.length && u >= CHECKS[checkI];
  const isDrop = !isCheck && dropI < DROPS.length && u >= DROPS[dropI];
  const cat = isCheck ? "check" : isDrop ? "broad" : pick(st.cats);
  const rock = isCheck ? "B11" : chooseRock(cat);
  const scale = scaleFor(rock, WIDTH[cat]);
  const mo: Partial<FloatDef> = isCheck ? { weight: 0 } : motion(st.motion, i, cat);
  // height: a rise or a drop, kept within reach of the start
  const dyMax = st.motion === 0 ? 50 : 70 + st.motion * 15;
  // (a checkpoint is reached by an easy step down: it is a rest, not a test)
  let dy = isCheck ? r(0, 40) : isDrop ? r(520, 580) : r(-dyMax, dyMax * 0.75);
  if (!isDrop && y + dy < -300) dy = Math.abs(dy);
  if (!isDrop && y + dy > 900) dy = -Math.abs(dy);
  const ny = y + dy;
  const target = isCheck ? 0.45 : st.window;
  let best: { gap: number; sec: number; mid: number; f: FloatDef } | null = null;
  for (let gap = 40; gap <= 340; gap += 15) {
    const tmp: Omit<FloatDef, "id"> = { rock, scale: +scale.toFixed(3), x: 0, y: +ny.toFixed(1), tilt: +restTilt(rock).toFixed(2), ...mo };
    const half = ((ROCK_ART[rock].rx - ROCK_ART[rock].lx) / 2) * tmp.scale * 0.92;
    tmp.x = +(prev.x + prevHalf + gap + half).toFixed(1);
    const f = addFloat(tmp, [ref]);
    const pr = probe(ref, ix(f));
    const w = window(pr.ok);
    course.floats.pop();
    ref.st.floats!.pop();
    nextId--;
    if (pr.walked || w.sec <= 0) continue;
    // the target is a floor (never under it, nor under 0.13 s anywhere): the tightest window at or over it;
    // if no gap reaches it, the widest there is
    const floor = Math.max(0.13, target);
    const score = (x: number) => (x >= floor - 0.004 ? x - floor : 10 + (floor - x));
    if (!best || score(w.sec) < score(best.sec)) best = { gap, sec: w.sec, mid: w.mid, f: tmp as FloatDef };
  }
  if (!best) throw new Error(`no fair gap for rock ${i} (${rock})`);
  const f = addFloat({ ...best.f, ...(isCheck ? { check: true } : {}) }, [ref]);
  const landed = commit(ref, best.mid, ix(f));
  if (!landed) throw new Error(`commit failed at rock ${i}`);
  ref = landed;
  y = ny;
  if (isDrop) dropI++;
  if (isCheck) {
    // the clock value at the respawn point: the moment a runner at this pace stands there
    const sx = f.x - floatHalf(f) + 34;
    checkT[f.id] = +(ref.ftime - (ref.st.player.x - sx) / SPEED).toFixed(4);
    checkI++;
  }
  log.push(`${String(i).padStart(2)} ${(u * 100).toFixed(0).padStart(3)}% ${st.name.padEnd(8)} ${rock} ${cat.padEnd(9)} gap ${String(best.gap).padStart(3)} dy ${dy.toFixed(0).padStart(4)} window ${best.sec.toFixed(2)}s (target ${target.toFixed(2)})${mo.dx ? " drift-x" : ""}${mo.dy ? " drift-y" : ""}${mo.swing ? " swing" : ""}${mo.sink ? " SINK" : ""}${isCheck ? " CHECKPOINT" : ""}${isDrop ? " BLIND DROP" : ""}`);
}

// ── the sanctuary's threshold: broad still rocks, edge to edge, for the walk to the end
const last = course.floats[course.floats.length - 1];
let sx = last.x + floatHalf(last) + 150;
{
  // one last jump onto the first of them
  const f = addFloat({ rock: "A05", scale: 1.3, x: 0, y: +y.toFixed(1), tilt: 0, weight: 0 }, [ref]);
  f.x = +(sx + floatHalf(f)).toFixed(1);
  const pr = probe(ref, ix(f));
  const w = window(pr.ok);
  if (w.sec <= 0) throw new Error("no way onto the sanctuary");
  log.push(`sanctuary rock: window ${w.sec.toFixed(2)}s`);
  const landed = commit(ref, w.mid, ix(f));
  if (!landed) throw new Error("commit failed at the sanctuary");
  ref = landed;
  sx = f.x + floatHalf(f) - 6;
  for (const k of ["B04", "B02", "B15"]) {
    const g = addFloat({ rock: k, scale: 1.3, x: 0, y: +y.toFixed(1), tilt: 0, weight: 0 }, [ref]);
    g.x = +(sx + floatHalf(g)).toFixed(1);
    sx = g.x + floatHalf(g) - 6;
  }
}
const finishX = Math.round(course.floats[course.floats.length - 4].x);

// decorative pieces: far, small, hazy; never solid
const DECOR = ["A01", "A03", "A06", "A07", "A09", "A13", "A14", "A15", "A19", "A20", "B06", "B12", "A18", "A08", "A10"];
const decor: Course["floatDecor"] = [];
for (let x = -400; x < sx + 1600; x += r(260, 520)) {
  const depth = +r(0.35, 0.75).toFixed(2);
  // kept clear of the rocks' line (well above it, or down in the abyss), so they never read as somewhere to land
  const high = rng.next() < 0.6;
  const near = course.floats.reduce((a, f) => (Math.abs(f.x - x) < Math.abs(a.x - x) ? f : a));
  decor.push({ py: Math.round(near.y), rock: pick(DECOR), x: Math.round(x), y: Math.round(high ? r(-560, -260) : r(230, 420)), scale: +r(0.22, 0.48).toFixed(2), depth, bob: Math.round(r(8, 22)), phase: +rng.next().toFixed(3), tilt: Math.round(r(-12, 12)) });
}

const floats = course.floats.map((f) => ({ ...f, ...(f.check ? { checkT: checkT[f.id] } : {}) }));
const out = `/** Level 7, the Spirit Realm: the floating-rock course. GENERATED by scripts/build-spirit.ts (do not hand-edit).
 *  ${floats.length} rocks; every jump proven in the real simulation; windows: see the build log. */
import type { FloatDef } from "./floats";
import type { Course } from "./course";

export const SPIRIT_SPEED = ${SPEED};
export const SPIRIT_FINISH = ${finishX};
export const SPIRIT_FLOATS: (FloatDef & { checkT?: number })[] = ${JSON.stringify(floats)};
export const SPIRIT_DECOR: Course["floatDecor"] = ${JSON.stringify(decor)};
`;
writeFileSync("src/game/sim/spiritLayout.ts", out);
console.log(log.join("\n"));
console.log(`\n${floats.length} rocks, finish at ${(finishX / UNITS_PER_METRE).toFixed(0)} m, end of rocks ${(sx / UNITS_PER_METRE).toFixed(0)} m, ${decor.length} decorative pieces`);
