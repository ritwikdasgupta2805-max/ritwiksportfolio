import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
const lvl = levelDef(7);
const { sim } = createRun(1, 0, levelSetup(lvl, "volcano").plan);
const F = sim.course.floats, x0 = sim.st.startX, end = sim.course.finishX! + 82 * 5;
F.forEach((f, i) => {
  const p = (f.x - x0) / (end - x0);
  if (p > 0.3 && p < 0.65) {
    const prev = F[i - 1];
    console.log(i, f.rock, "p", p.toFixed(3), "x", Math.round(f.x), "y", Math.round(f.y), "dx", prev ? Math.round(f.x - prev.x) : "", "dy", prev ? Math.round(f.y - prev.y) : "", "half", "tilt", f.tilt, "w", f.weight ?? 0, f.sink ? "SINK " + JSON.stringify(f.sink) : "", f.dx ? "drift" + JSON.stringify(f.dx) : "", f.swing ? "swing" + JSON.stringify(f.swing) : "", f.check ? "CHECK" : "");
  }
});
