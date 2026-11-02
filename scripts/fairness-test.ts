/**
 * KAGE fairness test.
 *  1. Generate long courses for many seeds (all five stages and into the dusk loop).
 *  2. A perfect autopilot follows the solver's plans: it must never die.
 *  3. A noisy autopilot presses jumps up to ±0.06 s off the plan: it must never die.
 *  4. A run where the player never acts must die (hazards are real).
 */
import { createRun } from "../src/game/sim/generator";
import { AutoPilot } from "../src/game/sim/autopilot";
import { Rng } from "../src/game/sim/rng";
import { UNITS_PER_METRE } from "../src/game/sim/config";

const SEEDS = Number(process.env.SEEDS ?? 20);
const METRES = Number(process.env.METRES ?? 2600);
let failures = 0;
const segDeaths: Record<string, number> = {};
let totalChunks = 0, totalRejected = 0, totalFallbacks = 0, genMs = 0;
const segCounts: Record<string, number> = {};

function play(seed: number, noise: number) {
  const { sim, gen, course } = createRun(seed);
  const rng = new Rng(seed * 7 + 3);
  const pilot = new AutoPilot(noise, () => rng.next());
  const target = METRES * UNITS_PER_METRE;
  let steps = 0;
  const t0 = performance.now();
  while (!sim.st.over && sim.st.player.x < target && steps++ < 4e6) sim.step(pilot.input(sim));
  const ms = performance.now() - t0;
  return { sim, gen, course, ms };
}

for (let seed = 1; seed <= SEEDS; seed++) {
  for (const noise of [0, 0.06]) {
    const { sim, gen, course, ms } = play(seed, noise);
    if (noise === 0) {
      totalChunks += gen.stats.chunks;
      totalRejected += gen.stats.rejected;
      totalFallbacks += gen.stats.fallbacks;
      genMs += ms;
      for (const [k, v] of Object.entries(gen.stats.bySegment)) segCounts[k] = (segCounts[k] ?? 0) + v;
    }
    if (sim.st.over) {
      failures++;
      const ch = course.chunkAt(sim.st.player.x);
      segDeaths[ch.segment] = (segDeaths[ch.segment] ?? 0) + 1;
      console.log(`  ✗ seed ${seed} noise ${noise}: died (${sim.st.player.cause}) at ${sim.distance.toFixed(0)} m in "${ch.segment}" (stage ${sim.st.stage})`);
    }
  }
  // idle player must die
  const idle = createRun(seed);
  let n = 0;
  while (!idle.sim.st.over && n++ < 200000) idle.sim.step({ jump: false, slash: false });
  if (!idle.sim.st.over) {
    failures++;
    console.log(`  ✗ seed ${seed}: idle player survived`);
  }
}

console.log(`\nseeds ${SEEDS} × ${METRES} m · chunks ${totalChunks} · rejected ${totalRejected} · fallbacks ${totalFallbacks}`);
console.log(`avg time per run (gen + sim) ${(genMs / SEEDS).toFixed(0)} ms`);
console.log("segments used:", Object.entries(segCounts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join("  "));
if (Object.keys(segDeaths).length) console.log("deaths by segment:", segDeaths);
console.log(failures ? `\n${failures} FAILURES` : "\nALL FAIRNESS TESTS PASSED");
process.exit(failures ? 1 : 0);
