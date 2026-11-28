/**
 * Level 8 (the Ghost Army) checks, in the real simulation:
 *  1. he never moves or turns; every ghost enters from the right, beyond the screen's edge, and none ever reaches
 *     behind him or passes through another;
 *  2. arrivals follow the brief's escalating intervals; all five types appear, no three of a kind in a row;
 *  3. no two blows ever hurt him closer together than his recovery; living ghosts are never despawned;
 *  4. the army stops at 60 s and the level completes once the field is clear;
 *  5. players of different skill (seeded, reproducible): how often each survives, health left, field crowding.
 *
 *   npx tsx scripts/level8-test.ts          (V=1 for every line)
 */
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { STEP } from "../src/game/sim/config";
import { GHOST, HORDE, alive, spacing, type GhostType } from "../src/game/sim/horde";
import type { Sim, SimInput } from "../src/game/sim/sim";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  if (!ok || process.env.V) console.log(`${ok ? "✓" : "✗"} ${name}${info ? ` · ${info}` : ""}`);
};

// balancing: TUNE='{"HORDE":{"inv":1.4},"heavy":{"dmg":1}}' npx tsx scripts/level8-test.ts
if (process.env.TUNE) {
  const t = JSON.parse(process.env.TUNE) as Record<string, Record<string, unknown>>;
  for (const [k, v] of Object.entries(t)) Object.assign(k === "HORDE" ? HORDE : GHOST[k as GhostType], v);
}
const lvl = levelDef(8);
const ARMS = ["chain-kunai", "shuriken", "obsidian-shards"] as const;
function fresh(seed: number) {
  const setup = levelSetup(lvl);
  const { sim } = createRun(seed, 0, setup.plan);
  sim.configure({ horde: { seed, arms: [...ARMS] } });
  sim.st.horde!.edge = sim.st.player.x + 520; // a phone in portrait
  return sim;
}

/** a player: reaction time, how often a needed press is missed, and whether weapons get used */
interface Skill { name: string; react: number; miss: number; weapons: boolean; mash: number }
const SKILLS: Skill[] = [
  // a phone player mostly taps away at the katana; the difference is the pace, the gaps and the weapons
  { name: "casual (3 taps/s, no weapons)", react: 0, miss: 0.15, weapons: false, mash: 0.33 },
  { name: "average (3.5/s, some weapons)", react: 0, miss: 0.1, weapons: true, mash: 0.29 },
  { name: "good (4/s, weapons)", react: 0, miss: 0.05, weapons: true, mash: 0.25 },
  { name: "expert", react: 0.1, miss: 0.02, weapons: true, mash: 0 },
];

function play(seed: number, sk: Skill, rnd: () => number) {
  const sim = fresh(seed);
  const st = sim.st, h = st.horde!, p = st.player;
  const x0 = p.x;
  let lastPress = -9, pendingAt = -1, lastArm = -9;
  let peak = 0, peakQueue = 0, hits = 0, lastHurtT = -9, minHurtGap = 9;
  let behind = false, overlap = false, moved = false, turned = false, despawn = false;
  const seen = new Map<number, number>();
  while (!st.over && !st.complete && st.t < 120) {
    const inp: SimInput = { jump: false, slash: false };
    const near = h.ghosts.filter((g) => alive(g) && g.x - GHOST[g.type].half <= p.x + HORDE.reach);
    if (sk.mash) {
      if (st.t - lastPress >= sk.mash * (0.75 + 0.5 * rnd())) {
        if (rnd() >= sk.miss) inp.slash = true;
        lastPress = st.t;
      }
    } else if (near.length) {
      if (pendingAt < 0) pendingAt = st.t + sk.react * (0.7 + 0.6 * rnd());
      if (st.t >= pendingAt && p.slashCd <= 0.02) {
        if (rnd() >= sk.miss) inp.slash = true;
        pendingAt = -1;
      }
    } else pendingAt = -1;
    if (sk.weapons && st.t - lastArm > 0.6) {
      const crowd = h.ghosts.filter((g) => alive(g) && g.x - p.x < 420).length;
      const big = h.ghosts.some((g) => alive(g) && GHOST[g.type].armor && g.x - p.x < 260);
      if (crowd >= 2 || big) {
        const i = h.arms.findIndex((w) => w.charges > 0 && w.cd <= 0 && w.lock <= 0 && !w.chain);
        if (i >= 0 && rnd() > sk.miss * 2) {
          inp.arm = i;
          lastArm = st.t;
        }
      }
    }
    const phpBefore = st.php;
    sim.step(inp);
    sim.events.length = 0;
    if (st.php < phpBefore) {
      hits++;
      minHurtGap = Math.min(minHurtGap, st.t - lastHurtT);
      lastHurtT = st.t;
    }
    if (p.x !== x0) moved = true;
    if (st.face !== 1) turned = true;
    const live = h.ghosts.filter(alive).sort((a, b) => a.x - b.x);
    peak = Math.max(peak, live.length);
    peakQueue = Math.max(peakQueue, h.queue.length);
    for (let i = 0; i < live.length; i++) {
      const g = live[i];
      if (g.x - GHOST[g.type].half < p.x) behind = true;
      if (i > 0 && g.x < live[i - 1].x + Math.min(spacing(live[i - 1].type, g.type, live[i - 1].x - p.x), spacing(live[i - 1].type, g.type, 0)) - 0.5 && !(g.st === "windup" && g.leap)) overlap = true;
    }
    // a living ghost must not vanish
    for (const [id, hp] of seen) if (hp > 0 && !h.ghosts.some((g) => g.id === id)) despawn = true;
    seen.clear();
    for (const g of h.ghosts) seen.set(g.id, alive(g) ? 1 : 0);
  }
  return { sim, survived: st.complete, t: st.t, php: st.php, peak, peakQueue, hits, minHurtGap, behind, overlap, moved, turned, despawn, spawned: h.spawned, slain: h.slain };
}

// ── 1–2: arrivals
{
  const sim = fresh(7);
  const h = sim.st.horde!;
  const arrivals: { t: number; type: GhostType; x: number }[] = [];
  const known = new Set<number>();
  // nobody fights: but the field cap would hold arrivals back, so lift him out of reach of harm and count the queue too
  let queued = 0;
  while (sim.st.t < 61) {
    const before = h.queue.length + h.spawned;
    sim.st.pinv = 99;
    sim.step({ jump: false, slash: true });
    sim.events.length = 0;
    queued += h.queue.length + h.spawned - before;
    for (const g of h.ghosts) if (!known.has(g.id)) {
      known.add(g.id);
      arrivals.push({ t: sim.st.t, type: g.type, x: g.x });
    }
  }
  void queued;
  check("ghosts enter beyond the right edge", arrivals.every((a) => a.x > h.edge), `${arrivals.length} arrivals`);
  check("all five types appear", new Set(arrivals.map((a) => a.type)).size === 5);
  let triple = false;
  for (let i = 2; i < arrivals.length; i++) if (arrivals[i].type === arrivals[i - 1].type && arrivals[i].type === arrivals[i - 2].type) triple = true;
  check("no three of a kind in a row", !triple);
}
{
  // intervals: count due arrivals per window with an unlimited field (cap lifted)
  const sim = fresh(11);
  const h = sim.st.horde!;
  const cap = HORDE.cap;
  (HORDE as { cap: number }).cap = 999;
  const times: number[] = [];
  let n = 0;
  while (sim.st.t < 60) {
    sim.st.pinv = 99;
    sim.step({ jump: false, slash: false });
    sim.events.length = 0;
    while (h.spawned + h.queue.length > n) {
      n++;
      times.push(sim.st.t);
    }
  }
  (HORDE as { cap: number }).cap = cap;
  let from = 0;
  const windows: [number, number, number][] = HORDE.schedule.map(([until, iv]) => {
    const w: [number, number, number] = [from, Math.min(60, until), iv];
    from = until;
    return w;
  });
  for (const [a, b, want] of windows) {
    const ts = times.filter((t) => t >= a && t < b);
    const avg = ts.length > 1 ? (ts[ts.length - 1] - ts[0]) / (ts.length - 1) : NaN;
    check(`interval ${a}–${b} s ≈ ${want} s`, Math.abs(avg - want) / want < 0.3, `avg ${avg.toFixed(2)} s, ${ts.length} arrivals`);
  }
  check("some hundred warriors due in 60 s", times.length > 85 && times.length < 135, `${times.length}`);
}

// ── 3–5: players
const results: Record<string, { won: number; runs: number; php: number[]; peak: number; q: number; t: number[]; hitT: number[] }> = {};
let anyBehind = false, anyOverlap = false, anyMoved = false, anyTurned = false, anyDespawn = false, minGap = 9;
for (const sk of SKILLS) {
  const r = (results[sk.name] = { won: 0, runs: 0, php: [] as number[], peak: 0, q: 0, t: [] as number[], hitT: [] as number[] });
  for (let seed = 1; seed <= 40; seed++) {
    let s = seed * 7919;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const o = play(seed, sk, rnd);
    r.runs++;
    if (o.survived) {
      r.won++;
      r.php.push(o.php);
      r.t.push(o.t);
    } else r.hitT.push(o.t);
    r.peak = Math.max(r.peak, o.peak);
    r.q = Math.max(r.q, o.peakQueue);
    anyBehind ||= o.behind;
    anyOverlap ||= o.overlap;
    anyMoved ||= o.moved;
    anyTurned ||= o.turned;
    anyDespawn ||= o.despawn;
    minGap = Math.min(minGap, o.minHurtGap);
  }
}
check("he never moves", !anyMoved);
check("he never turns", !anyTurned);
check("no ghost ever behind him", !anyBehind);
check("ghosts never pass through each other", !anyOverlap);
check("living ghosts are never despawned", !anyDespawn);
check("no two blows hurt him closer than his recovery", minGap >= HORDE.inv - 1e-6, `closest ${minGap.toFixed(2)} s`);
{
  const r = results["expert"];
  check("an expert survives almost always", r.won / r.runs >= 0.85, `${r.won}/${r.runs}`);
  check("the level completes after the 60 s, once the field is clear", r.t.every((t) => t >= HORDE.duration), r.t.length ? `clear at ${Math.min(...r.t).toFixed(1)}–${Math.max(...r.t).toFixed(1)} s` : "");
}
for (const [name, r] of Object.entries(results)) {
  const avg = (a: number[]) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "-");
  console.log(`  ${name.padEnd(32)} survives ${String(r.won).padStart(2)}/${r.runs} · health left ${avg(r.php)}/${HORDE.kageHp} · falls at ${avg(r.hitT)} s · field peak ${r.peak}, queue peak ${r.q} · cleared at ${avg(r.t)} s`);
}
void STEP;
console.log(failed ? `\n${failed} check(s) failed` : "\nall Level 8 checks passed");
process.exit(failed ? 1 : 0);
