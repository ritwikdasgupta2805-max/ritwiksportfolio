import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { floatHalf } from "../src/game/sim/floats";
const { sim } = createRun(1, 0, levelSetup(levelDef(7), "volcano").plan);
const F = sim.course.floats;
F.forEach((f, i) => { if (i >= 44) { const p = F[i - 1]; console.log(i, f.rock, "x", f.x, "y", f.y, "half", floatHalf(f).toFixed(0), "edge gap", (f.x - floatHalf(f) - (p.x + floatHalf(p))).toFixed(0), "dy", (f.y - p.y).toFixed(0), f.dx ? "dx" + f.dx.amp : "", f.swing ? "sw" + f.swing.amp : "", f.sink ? "sink" : "", f.check ? "CHECK" : ""); } });
console.log("finish", sim.course.finishX);
