/**
 * The Kunoichi fight (Level 5): starts after she drops in, is fought with the runner's own four buttons, and ends in
 * FINISH HER and the level completing (or a KO). A scripted fighter of middling skill should win most
 * fights, but not without taking damage; she should use her whole move set.
 */
import { STEP } from "../src/game/sim/config";
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { FightPilot, MOVES } from "../src/game/sim/fight";
import { AutoPilot } from "../src/game/sim/autopilot";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  (${info})` : ""}`);
  if (!ok) failed++;
};
const lvl = levelDef(Number(process.env.LEVEL ?? 5));
const N = Number(process.env.FIGHTS ?? 30);
const SKILL = Number(process.env.SKILL ?? 0.75);
let wins = 0, kos = 0, totalT = 0, totalTaken = 0, flawless = 0;
const herMoves: Record<string, number> = {}, hits: Record<string, number> = {};
let blocked = 0, landed = 0, finishers = 0, blockedCuts = 0, cleanCuts = 0;
for (let seed = 1; seed <= N; seed++) {
  const setup = levelSetup(lvl, "temple-sun", { skipRun: true });
  const { sim } = createRun(seed, 0, setup.plan);
  sim.configure({ weapon: process.env.LEVEL === "3" ? "knives" : "chain-kunai", bosses: lvl.bosses, singleDuel: true, duelStage: setup.duelStage, stand: true, fight: true });
  const run = new AutoPilot(0.05, () => 0.5);
  const pilot = new FightPilot(SKILL);
  let steps = 0, start = -1;
  while (!sim.st.over && !sim.st.complete && steps++ < 2e5) {
    const f = sim.st.fight;
    if (f && start < 0) start = sim.st.t;
    const inp = f ? { jump: false, slash: false, ...pilot.input(f, seed) } : run.input(sim);
    sim.step(inp as never);
    for (const e of sim.events) {
      if (e.type === "fswing" && e.by === "n") herMoves[e.move] = (herMoves[e.move] ?? 0) + 1;
      if (e.type === "fhit") {
        hits[`${e.by}:${e.move}${e.blocked ? "(blocked)" : ""}`] = (hits[`${e.by}:${e.move}${e.blocked ? "(blocked)" : ""}`] ?? 0) + 1;
        if (e.blocked) blocked++;
        else landed++;
        if (e.by === "k" && (e.move === "light1" || e.move === "light2" || e.move === "jslash")) e.blocked ? blockedCuts++ : cleanCuts++;
      }
      if (e.type === "fphase" && e.phase === "finisher") finishers++;
      if (e.type === "fphase" && e.phase === "flawless") flawless++;
      if (e.type === "fphase" && (e.phase === "won" || e.phase === "ko")) {
        totalT += sim.st.t - start;
        totalTaken += sim.st.fight ? 100 - sim.st.fight.k.hp : 0;
      }
    }
    sim.events.length = 0;
  }
  if (sim.st.complete) wins++;
  else if (sim.st.over) kos++;
}
console.log(`fights ${N} (skill ${SKILL}): ${wins} won, ${kos} lost, avg ${(totalT / N).toFixed(1)} s, avg damage taken ${(totalTaken / N).toFixed(0)}, flawless ${flawless}, finishers ${finishers}`);
console.log("her moves:", herMoves);
console.log("hits:", hits);
check("every fight ends (won or KO)", wins + kos === N);
check("a decent fighter wins most fights", wins >= N * 0.6, `${wins}/${N}`);
check("but she is a threat", kos >= 1 || totalTaken / N > 25, `avg taken ${(totalTaken / N).toFixed(0)}`);
check("she uses her whole move set (slide, leap-and-dive, strings, kunai)", ["n1", "n2", "n3", "nkunai", "nslide", "ndive"].every((m) => (herMoves[m] ?? 0) > 0));
check("she guards some of his cuts, not most", blockedCuts > 0 && blockedCuts < cleanCuts * 0.6, `${blockedCuts} guarded / ${cleanCuts} landed`);
check("fights last a while", totalT / N > 20 && totalT / N < 99, `${(totalT / N).toFixed(1)} s`);
void STEP; void MOVES;
process.exit(failed ? 1 : 0);
