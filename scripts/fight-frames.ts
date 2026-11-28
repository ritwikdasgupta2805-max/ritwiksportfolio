/** Records the boss's fight drawings from a real fight (for a contact sheet): LEVEL=3|5 OUT=file.json */
import { writeFileSync } from "fs";
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { FightPilot } from "../src/game/sim/fight";
import { AutoPilot } from "../src/game/sim/autopilot";
import { STEP } from "../src/game/sim/config";
import { KUNOICHI_FIGHT, RONIN_FIGHT, fightFrame } from "../src/game/render/bossFightArt";
const L = Number(process.env.LEVEL ?? 5);
const lvl = levelDef(L);
const art = L === 3 ? RONIN_FIGHT : KUNOICHI_FIGHT;
const setup = levelSetup(lvl, "temple-sun", { skipRun: true });
const { sim } = createRun(Number(process.env.SEED ?? 3), 0, setup.plan);
sim.configure({ weapon: L === 3 ? "knives" : "chain-kunai", bosses: lvl.bosses, singleDuel: true, duelStage: setup.duelStage, stand: true, fight: true });
const run = new AutoPilot(0.05, () => 0.5);
const pilot = new FightPilot(0.6);
const out: { t: number; f: number; st: string; mv: string | null; x: number; air: number; face: number; kx: number }[] = [];
let steps = 0, idleT = 0, next = 0;
while (!sim.st.complete && steps++ < 2e5) {
  const f = sim.st.fight;
  const inp = f ? { jump: false, slash: false, ...pilot.input(f, 3) } : run.input(sim);
  sim.step(inp as never);
  sim.events.length = 0;
  if (!f) continue;
  idleT += STEP;
  if (idleT >= next) {
    next += 1 / 12;
    const n = f.n;
    out.push({ t: +idleT.toFixed(3), f: fightFrame(art, { ...n, dur: n.span }, idleT), st: n.state, mv: n.move, x: n.x, air: n.air, face: n.face, kx: f.k.x });
  }
  if (sim.st.over) break;
}
writeFileSync(process.env.OUT ?? "frames.json", JSON.stringify(out));
console.log(out.length, "samples");
