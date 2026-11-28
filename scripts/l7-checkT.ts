// prints the checkT for rock 23 (the landing after the hands' blind drop) along the ideal run
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { floatHalf } from "../src/game/sim/floats";
import { SPIRIT_SPEED } from "../src/game/sim/spiritLayout";
const { sim } = createRun(1, 0, levelSetup(levelDef(7), "volcano").plan);
let s = sim.clone();
const best = (s0: typeof s, from: number) => { const ok: number[] = []; const a = s0.clone(); for (let k = 0; k < 600; k++) { const j = a.clone(); j.step({ jump: true, slash: false }); for (let n = 0; n < 400; n++) { if (!j.st.player.alive) break; if (j.st.player.grounded && n > 3) { if ((j.st.onFloat ?? -1) > from) ok.push(k); break; } j.step({ jump: false, slash: false }); } a.step({ jump: false, slash: false }); if (!a.st.player.alive) break; } let bl = 0, bm = 0, i = 0; while (i < ok.length) { let j = i; while (j + 1 < ok.length && ok[j + 1] - ok[j] <= 1) j++; if (ok[j] - ok[i] + 1 > bl) { bl = ok[j] - ok[i] + 1; bm = Math.round((ok[i] + ok[j]) / 2); } i = j + 1; } return bm; };
while ((s.st.onFloat ?? 0) < 23) { const from = s.st.onFloat!; const k = best(s, from); for (let n = 0; n < k; n++) s.step({ jump: false, slash: false }); s.step({ jump: true, slash: false }); for (let n = 0; n < 400; n++) { s.step({ jump: false, slash: false }); if (s.st.player.grounded) break; } if (!s.st.player.alive) throw new Error("died"); }
const f = sim.course.floats[23];
const sx = f.x - floatHalf(f) + 34;
console.log((s.ftime - (s.st.player.x - sx) / SPIRIT_SPEED).toFixed(4), s.st.onFloat);
