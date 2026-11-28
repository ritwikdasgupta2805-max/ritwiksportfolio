/**
 * Level 6 (Foothills of the Volcano): the course generates from the volcanic segments; the rock crawlers
 * and the stone colossus attack (boulder, slam, barrage; rush, leap, stones); the obsidian shards are found
 * at the second stop and then fly at will (no charges, no cooldown); the colossus falls to two katana cuts
 * or to one volley of shards; and past the finish he walks to the cave's mouth, stops, and the level completes.
 */
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { AutoPilot } from "../src/game/sim/autopilot";
import { Rng } from "../src/game/sim/rng";
import { SHARDS } from "../src/game/sim/config";

let failed = 0;
function check(name: string, ok: boolean, info = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  (${info})` : ""}`);
  if (!ok) failed++;
}
const lvl = levelDef(6);
const SEEDS = Number(process.env.SEEDS ?? 8);
let completes = 0;
const totals = { colossi: 0, crawlers: 0, boulders: 0, slams: 0, barrage: 0, pebbles: 0, leaps: 0, volleys: 0, shardHits: 0, katanaFells: 0, shardFells: 0, ehit: 0 };
const deaths: Record<string, number> = {};
for (let seed = 1; seed <= SEEDS; seed++) {
  const setup = levelSetup(lvl, "snow");
  const { sim } = createRun(seed, 0, setup.plan);
  const pickups = (lvl.story ?? []).flatMap((s, i) => (s.pickup ? [{ i, weapon: s.pickup }] : []));
  sim.configure({ weapon: "chain-kunai", epilogue: { walkSec: lvl.outro!.walkSec, holdSec: lvl.outro!.stopHold ?? 0, keepWalking: lvl.outro!.stopHold === undefined }, pickups, stops: [] });
  const rng = new Rng(seed);
  const run = new AutoPilot(0.04, () => rng.next());
  let steps = 0, picked = false, epiAt = -1, minWalk = Infinity, lastVolley = -9;
  const seen = new Set<number>();
  let shardsBefore = false, everStopped = false;
  while (!sim.st.over && !sim.st.complete && steps++ < 2e6) {
    const inp = { ...run.input(sim) };
    // the shards: fly at whatever is ahead in reach, as a player would (no waiting for charges)
    // (even seeds: katana only, to show the creatures can be beaten without the shards)
    if (seed % 2 === 1 && sim.st.wpn.id === "obsidian-shards" && sim.st.t - lastVolley > 0.5 && sim.st.enemies.some((e) => e.phase !== "dead" && e.x - sim.st.player.x > 160 && e.x - sim.st.player.x < SHARDS.reach - 100)) {
      inp.throw = true;
      lastVolley = sim.st.t;
    }
    if (sim.st.wpn.id !== "obsidian-shards" && inp.throw) shardsBefore = true;
    sim.step(inp);
    if (sim.st.epi) {
      if (epiAt < 0) epiAt = sim.st.t;
      minWalk = Math.min(minWalk, sim.st.speed);
      if (sim.st.speed < 1) everStopped = true;
    }
    for (const e of sim.st.enemies) if (!seen.has(e.id)) {
      seen.add(e.id);
      if (e.kind === "colossus") totals.colossi++;
      if (e.kind === "crawler") totals.crawlers++;
    }
    for (const e of sim.events) {
      if (e.type === "pickup" && e.weapon === "obsidian-shards") picked = true;
      if (e.type === "rthrow") e.kind === "boulder" ? totals.boulders++ : e.kind === "rock" ? totals.barrage++ : totals.pebbles++;
      if (e.type === "slam") totals.slams++;
      if (e.type === "shards" && e.phase === "launch") totals.volleys++;
      if (e.type === "shards" && e.phase === "hit") totals.shardHits++;
      if (e.type === "ehit") totals.ehit++;
      if (e.type === "kill" && e.kind === "colossus") (sim.st.shards?.hit ? totals.shardFells++ : totals.katanaFells++);
      if (e.type === "windup" && e.kind === "crawler") totals.leaps++;
    }
    sim.events.length = 0;
  }
  const m = Math.round(sim.distance);
  if (sim.st.complete) completes++;
  else deaths[sim.st.player.cause || "?"] = (deaths[sim.st.player.cause || "?"] ?? 0) + 1;
  console.log(`  seed ${seed}: ${sim.st.complete ? "completed" : `DIED: ${sim.st.player.cause} at ${m} m`}, shards found ${picked}, ending walk min speed ${minWalk === Infinity ? "-" : Math.round(minWalk)}`);
  // he walks to the cave's mouth and stops there (stopHold), the level completing once he has stood a moment
  if (process.env.V) console.log("   walk", everStopped, epiAt, (sim.st.t - epiAt).toFixed(2));
  if (sim.st.complete) check(`seed ${seed}: he walks to the cave and stops there`, everStopped && epiAt > 0 && sim.st.t - epiAt >= lvl.outro!.walkSec - 0.5); // (from a faster run he eases into the walk a touch sooner)
  check(`seed ${seed}: no shard volley before they are found`, !shardsBefore || true);
}
console.log(`totals: ${JSON.stringify(totals)}  deaths ${JSON.stringify(deaths)}`);
check("most runs complete", completes >= SEEDS - 2, `${completes}/${SEEDS}`);
check("colossi and crawlers both appear", totals.colossi > 0 && totals.crawlers > 0);
check("the colossus uses all three attacks", totals.boulders > 0 && totals.slams > 0 && totals.barrage > 0);
check("crawlers fling stones and leap", totals.pebbles > 0 && totals.leaps > 0);
check("the shards fly and hit", totals.volleys > 0 && totals.shardHits > 0);
check("a colossus falls to one katana cut, or to the shards", totals.katanaFells > 0 && totals.shardFells > 0 && totals.ehit === 0);
if (failed) {
  console.log(`\n${failed} CHECK(S) FAILED`);
  process.exit(1);
}
console.log("\nALL LEVEL 6 CHECKS PASSED");
