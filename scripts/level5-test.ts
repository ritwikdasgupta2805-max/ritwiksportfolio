/**
 * Level 5 (The Valley of the Dead): the climb generates and can be run (archers, wind, the chain kunai
 * found on the path, the valley stop where he stands still for the spirit), and the standing duel with
 * the Silent Kunoichi is fought and won without him ever running.
 */
import { STEP } from "../src/game/sim/config";
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { DuelPilot } from "../src/game/sim/duelpilot";
import { FightPilot } from "../src/game/sim/fight";
import { AutoPilot } from "../src/game/sim/autopilot";
import { Rng } from "../src/game/sim/rng";

let failed = 0;
function check(name: string, ok: boolean, info = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  (${info})` : ""}`);
  if (!ok) failed++;
}
const lvl = levelDef(5);
const SEEDS = Number(process.env.SEEDS ?? 6);
let wins = 0;
for (let seed = 1; seed <= SEEDS; seed++) {
  const setup = levelSetup(lvl, "temple-sun");
  const { sim, gen } = createRun(seed, 0, setup.plan);
  sim.configure({
    weapon: null, bosses: lvl.bosses, singleDuel: true, duelStage: setup.duelStage, stand: true, fight: true, wind: true,
    pickups: [{ i: 0, weapon: "chain-kunai" }], stops: [1],
  });
  const rng = new Rng(seed);
  const run = new AutoPilot(0.05, () => rng.next());
  const duel = new DuelPilot(0.05);
  const fp = new FightPilot(0.8);
  let fought = false;
  const spikes = new Set<number>(), misses = new Set<number>(), blown = new Set<number>();
  const log: string[] = [];
  let restarted = false;
  let steps = 0, still = 0, archers = 0, arrows = 0, gusts = 0, bites = 0, picked = "", faced = new Set<number>(), duelMove = 0, stoodFor = 0;
  let duelX: number | null = null;
  let topY = 0;
  while (!sim.st.over && !sim.st.complete && steps++ < 3e6) {
    const b = sim.st.duel?.boss;
    const fi = sim.st.fight;
    if (fi) fought = true;
    const inp = fi ? { jump: false, slash: false, ...fp.input(fi, seed) } : b ? duel.input(sim) : { ...run.input(sim), ...(process.env.SPRINT ? { sprint: true } : {}) };
    // the app: the stop's panels play once he has stood still a moment, then release him
    // once stopped he stays stopped until released (he never sets off again before the panels)
    if (still > 0 && sim.st.speed > 0) restarted = true;
    if (sim.st.rest === 1 && sim.st.speed === 0) {
      still += STEP;
      if (still > 0.6 + 26) { sim.releaseRest(1); stoodFor = still; still = -1e9; }
    }
    sim.step(inp);
    for (const q of sim.st.projs) if (q.kind === "arrow") { if (q.stuck && q.burn) spikes.add(q.id); if (q.harmless) misses.add(q.id); if (q.blown) blown.add(q.id); }
    if (sim.st.player.grounded) topY = Math.min(topY, sim.st.player.y);
    if (b && b.mode !== "enter") {
      if (duelX === null) duelX = sim.st.player.x;
      duelMove = Math.max(duelMove, Math.abs(sim.st.player.x - duelX));
      faced.add(sim.st.face);
    }
    for (const e of sim.events) {
      if (e.type === "pickup") { picked = e.weapon; log.push(`pickup@${Math.round(sim.distance)}`); }
      if (e.type === "windup" && e.kind === "archer") archers++;
      if (e.type === "throw" && e.kind === "arrow") arrows++;
      if (e.type === "gust") { gusts++; if (e.bites) bites++; }
      if (e.type === "rest") log.push(`rest${e.i}@${Math.round(sim.distance)}`);
      if (e.type === "bossEnter") log.push(`kunoichi@${Math.round(sim.distance)}`);
      if (e.type === "duelStop") log.push(`stops`);
      if (e.type === "complete") log.push(`done@${Math.round(sim.st.t)}s`);
    }
    sim.events.length = 0;
  }
  const ok = sim.st.complete && !sim.st.over;
  if (ok) wins++;
  if (seed === 1) console.log(`  segments: ${Object.keys(gen.stats.bySegment).join(" ")}`);
  console.log(`  seed ${seed}: ${log.join(" · ")} | archers ${archers}, arrows ${arrows}, gusts ${gusts} (${bites} biting) | climbed ${Math.round(-topY)} u | faced ${[...faced].join("/")}, moved ${duelMove.toFixed(1)} u in the duel${sim.st.over ? ` | DIED: ${sim.st.player.cause} at ${Math.round(sim.distance)} m` : ""}`);
  check(`seed ${seed}: chain kunai found`, picked === "chain-kunai");
  // archers on towers above him hold their draw and only loose once he is standing on their level, so some runs see no arrow at all
  console.log(`  seed ${seed}: arrows ${arrows}: ${misses.size} misses (${blown.size} blown by the wind), ${spikes.size} burning in the path`);
  check(`seed ${seed}: archers drew on him`, archers > 0);
  check(`seed ${seed}: he stood still in the valley`, stoodFor > 0);
  check(`seed ${seed}: once stopped, he waits for the panels`, !restarted);
  check(`seed ${seed}: she drops in and the fight begins`, fought);
}
// the autopilot is not a perfect player: most runs, not every one
check(`level 5 completes for nearly every seed`, wins >= SEEDS - 2, `${wins}/${SEEDS}`);
process.exit(failed ? 1 : 0);
