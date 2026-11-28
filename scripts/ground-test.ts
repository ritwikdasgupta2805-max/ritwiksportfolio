/**
 * Ground art stress test: generates Level 4 runs and draws every ground piece with a counting pen, in every
 * palette the level uses, flagging pieces that take far too many drawing calls (or never finish).
 */
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { levelPalette } from "../src/game/sim/levelPlan";
import { AutoPilot } from "../src/game/sim/autopilot";
import { Rng } from "../src/game/sim/rng";
import { drawPlatform, type Pen } from "../src/game/render/terrainArt";
import { paletteByKey } from "../src/game/render/palettes";

const LVL = Number(process.env.LVL ?? 4);
const SEEDS = Number(process.env.SEEDS ?? 8);
const LIMIT = 200000;
class Count implements Pen {
  n = 0; pts = 0;
  private c() { if (++this.n > LIMIT) throw new Error("too many calls"); return this; }
  fillStyle() { return this.c(); } lineStyle() { return this.c(); }
  fillPoints(p: { x: number; y: number }[]) { this.pts += p.length; return this.c(); }
  fillTriangle() { return this.c(); } fillRect() { return this.c(); } fillEllipse() { return this.c(); }
  strokeEllipse() { return this.c(); } lineBetween() { return this.c(); } glow() { return this.c(); } wash() { return this.c(); }
}
const lvl = levelDef(LVL);
const worst: [number, string][] = [];
for (let seed = 1; seed <= SEEDS; seed++) {
  const setup = levelSetup(lvl, LVL > 1 ? levelPalette(levelDef(LVL - 1)) : undefined);
  const { sim } = createRun(seed, 0, setup.plan);
  sim.configure({ weapon: null, bosses: lvl.bosses, singleDuel: true, duelStage: setup.duelStage });
  const rng = new Rng(seed);
  const pilot = new AutoPilot(0.02, () => rng.next());

  let steps = 0;
  const seen = new Set<number>();
  const check = () => {
    const ps = sim.course.platforms;
    for (let i = 0; i < ps.length - 1; i++) {
      const p = ps[i];
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      const pals = setup.palettes;
      for (const key of new Set([pals[Math.max(0, p.stage - 1)], pals[Math.min(p.stage, pals.length - 1)]])) {
        const pen = new Count();
        const t0 = performance.now();
        let err = "";
        try { drawPlatform(pen, p, ps[i - 1], ps[i + 1], paletteByKey(key), sim.course.obstacles.filter((o) => o.x >= p.x0 && o.x < p.x1)); } catch (e) { err = String(e); }
        const ms = performance.now() - t0;
        worst.push([pen.n + pen.pts / 4, `seed ${seed} id ${p.id} ${p.kind} stage ${p.stage} x ${Math.round(p.x0 / 10)} m w ${Math.round(p.x1 - p.x0)} pal ${key}: ${pen.n} calls ${pen.pts} pts ${ms.toFixed(1)} ms ${err}`]);
      }
    }
  };
  while (!sim.st.over && !sim.st.complete && steps++ < 120 * 400) { sim.step(pilot.input(sim)); (sim.st as { invuln?: number }).invuln = 1e9; if (steps % 30 === 0) check(); }
  const ps = sim.course.platforms;
  console.log(`seed ${seed}: ${ps.length} pieces, ran to ${Math.round(sim.st.player.x / 10)} m ${sim.st.over ? "(died)" : ""}`);
}
worst.sort((a, b) => b[0] - a[0]);
for (const [, s] of worst.slice(0, 15)) console.log(s);
