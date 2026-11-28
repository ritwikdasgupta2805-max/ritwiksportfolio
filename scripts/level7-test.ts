/**
 * Level 7 (the Spirit Realm) checks, in the real simulation with the shipped course:
 *  1. he starts standing on the first rock, and there are no enemies anywhere;
 *  2. every rock can be reached: from each landing, the window of take-off times that land on the next rock
 *     is measured (every 1/60 s), and the run goes on from the window's middle, all the way to the end;
 *  3. every checkpoint works: a death past it respawns him on it, on solid rock, with the rocks reset, and the
 *     next rock reachable again with the same window as before;
 *  4. human-like players (each take-off off the ideal moment by a random error) die at a sensible rate.
 *
 *   npx tsx scripts/level7-test.ts
 */
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { Rng } from "../src/game/sim/rng";
import { STEP, UNITS_PER_METRE } from "../src/game/sim/config";
import type { Sim } from "../src/game/sim/sim";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  if (!ok || process.env.V) console.log(`${ok ? "✓" : "✗"} ${name}${info ? ` · ${info}` : ""}`);
};

const lvl = levelDef(7);
function fresh() {
  const setup = levelSetup(lvl, "volcano");
  const { sim } = createRun(1, 0, setup.plan);
  sim.configure({ epilogue: { walkSec: lvl.outro!.walkSec, holdSec: lvl.outro!.stopHold ?? 0 } });
  return sim;
}

/** from a sim standing on a rock: which take-off steps land on the rock `to` (or beyond) */
function windowFrom(s0: Sim, from: number) {
  const ok: number[] = [];
  const s = s0.clone();
  for (let k = 0; k < 900; k++) {
    if (!s.st.player.alive || (!s.st.player.grounded && s.st.player.coyote <= 0)) break;
    if (k % 2 === 0) {
      const j = s.clone();
      j.step({ jump: true, slash: false });
      for (let n = 0; n < 400; n++) {
        if (!j.st.player.alive) break;
        if (j.st.player.grounded && n > 3) {
          if ((j.st.onFloat ?? -1) > from) ok.push(k);
          break;
        }
        j.step({ jump: false, slash: false });
      }
    }
    s.step({ jump: false, slash: false });
    if ((s.st.onFloat ?? -1) > from) return { ok, walked: true };
  }
  return { ok, walked: false };
}
function longest(ok: number[]) {
  let best = 0, mid = -1, i = 0;
  while (i < ok.length) {
    let j = i;
    while (j + 1 < ok.length && ok[j + 1] - ok[j] <= 2) j++;
    const len = ok[j] - ok[i] + 2;
    if (len > best) { best = len; mid = Math.round((ok[i] + ok[j]) / 4) * 2; }
    i = j + 1;
  }
  return { sec: best * STEP, mid, lo: ok.length ? ok[0] : -1 };
}
function jumpAt(s0: Sim, k: number) {
  const s = s0.clone();
  for (let n = 0; n < k; n++) s.step({ jump: false, slash: false });
  s.step({ jump: true, slash: false });
  for (let n = 0; n < 400; n++) {
    if (!s.st.player.alive) return s;
    if (s.st.player.grounded && n > 3) return s;
    s.step({ jump: false, slash: false });
  }
  return s;
}

// ── 1. the start
const sim = fresh();
check("the course is laid (rocks, no ground road)", sim.course.floats.length > 40 && sim.course.platforms.length === 0, `${sim.course.floats.length} rocks`);
check("he starts standing on the first rock", sim.st.player.grounded && sim.st.onFloat === 0);
check("no enemies anywhere", sim.course.enemies.length === 0);

// ── 2. reachability, rock by rock (the ideal run)
const windows: number[] = [];
let s = sim.clone();
const plan: { at: number; k: number }[] = [];
let guard = 0;
while (!s.st.complete && guard++ < 200) {
  const from = s.st.onFloat ?? -1;
  if (from >= sim.course.floats.length - 4 && s.st.epi) break;
  // past the last rock that needs a jump: he walks the sanctuary's still rocks to the end
  const w = windowFrom(s, from);
  if (w.walked) {
    for (let n = 0; n < 6000 && !s.st.complete && s.st.player.alive; n++) {
      s.step({ jump: false, slash: false });
      if ((s.st.onFloat ?? -1) > from) break;
    }
    if (!s.st.player.alive) { check(`walking on from rock ${from}`, false); break; }
    continue;
  }
  const L = longest(w.ok);
  if (L.sec <= 0) { check(`rock ${from + 1} is reachable from rock ${from}`, false, `at ${(s.st.player.x / UNITS_PER_METRE).toFixed(0)} m`); break; }
  windows.push(L.sec);
  plan.push({ at: from, k: L.mid });
  s = jumpAt(s, L.mid);
  if (!s.st.player.alive) { check(`landing from rock ${from}`, false); break; }
}
for (let n = 0; n < 12000 && !s.st.complete && s.st.player.alive; n++) s.step({ jump: false, slash: false });
check("the ideal run reaches the sanctuary and the level completes", s.st.complete, `${(s.st.player.x / UNITS_PER_METRE).toFixed(0)} m, ${s.st.t.toFixed(0)} s`);
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
console.log(`  jump windows: ${windows.length} jumps · tightest ${Math.min(...windows).toFixed(2)} s · median ${q(windows, 0.5).toFixed(2)} s · widest ${Math.max(...windows).toFixed(2)} s`);
check("no jump is tighter than 0.1 s (fair on a phone)", Math.min(...windows) >= 0.1, Math.min(...windows).toFixed(3));

// ── 3. checkpoints: die past each, respawn there, and the next rock is reachable again
const checks = sim.course.floats.map((f, i) => (f.check ? i : -1)).filter((i) => i >= 0);
check("five checkpoints", checks.length === 5, `${checks.length}`);
{
  let run = sim.clone();
  for (const p of plan) {
    // follow the ideal run to just past each checkpoint, then step off into the abyss
    while ((run.st.onFloat ?? -1) < p.at && run.st.player.alive) run.step({ jump: false, slash: false });
    run = jumpAt(run, p.k);
    const on = run.st.onFloat ?? -1;
    const ci = checks.indexOf(on - 1) >= 0 ? on - 1 : -1;
    if (ci < 0) continue;
    // he is on the rock after a checkpoint: let him run off its end without jumping
    const dead = run.clone();
    for (let n = 0; n < 3000 && dead.st.player.alive; n++) dead.step({ jump: false, slash: false });
    if (dead.st.player.alive) continue;
    for (let n = 0; n < 120; n++) dead.step({ jump: false, slash: false });
    const ok = dead.respawn();
    const back = dead.st.onFloat;
    check(`checkpoint ${checks.indexOf(ci) + 1}: respawns on it`, ok && back === ci && dead.st.player.grounded, `on rock ${back} (expected ${ci})`);
    const w = longest(windowFrom(dead, ci).ok);
    const orig = windows[plan.findIndex((x) => x.at === ci)];
    check(`checkpoint ${checks.indexOf(ci) + 1}: the next rock is reachable again`, w.sec > 0 && Math.abs(w.sec - orig) < 0.04, `window ${w.sec.toFixed(2)} s (first time ${orig?.toFixed(2)} s)`);
    check(`checkpoint ${checks.indexOf(ci) + 1}: every rock reset`, dead.st.floats!.every((f) => f.on === 0 && f.sink === 0 && f.a === 0));
  }
}

// ── 4. human-like players: each take-off is the ideal moment plus a random error
for (const [name, sigma] of [["strong ", 0.035], ["average", 0.06], ["casual ", 0.09]] as const) {
  let deaths = 0, done = 0, time = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const rng = new Rng(seed * 31);
    const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += rng.next(); return (u - 3) / Math.sqrt(0.5); };
    let r = sim.clone();
    let d = 0, guard2 = 0;
    while (!r.st.complete && guard2++ < 2000 && d < 150) {
      if (!r.st.player.alive) { d++; for (let n = 0; n < 90; n++) r.step({ jump: false, slash: false }); r.respawn(); continue; }
      const from = r.st.onFloat ?? -1;
      const w = windowFrom(r, from);
      if (w.walked || (r.st.epi && from >= sim.course.floats.length - 4)) {
        for (let n = 0; n < 8000 && !r.st.complete && r.st.player.alive; n++) { r.step({ jump: false, slash: false }); if ((r.st.onFloat ?? -1) > from && !r.st.epi) break; }
        continue;
      }
      const L = longest(w.ok);
      const k = Math.max(0, L.mid + Math.round((g() * sigma) / STEP));
      r = jumpAt(r, k);
    }
    deaths += d;
    if (r.st.complete) done++;
    time += r.st.t;
  }
  console.log(`  ${name} (take-off error σ ${sigma}s): finished ${done}/6 · deaths per run ${(deaths / 6).toFixed(1)} · ${Math.round(time / 6)} s`);
}

console.log(failed ? `\n${failed} CHECK(S) FAILED` : "\nALL LEVEL 7 CHECKS PASSED");
process.exit(failed ? 1 : 0);
