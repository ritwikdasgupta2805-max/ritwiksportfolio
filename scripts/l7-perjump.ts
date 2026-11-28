import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef } from "../src/game/sim/campaign";
import { Rng } from "../src/game/sim/rng";
import { STEP } from "../src/game/sim/config";
import type { Sim } from "../src/game/sim/sim";
const lvl = levelDef(7);
const { sim } = createRun(1, 0, levelSetup(lvl, "volcano").plan);
for (const tw of (process.env.TW ?? "").split(";").filter(Boolean)) { const [i, k, v] = tw.split(","); const f = sim.course.floats[+i] as any; if (k === "swing") f.swing.amp = +v; else if (k === "tailT") { const dl = -(+v) / 300; for (const g of sim.course.floats.slice(+i) as any[]) { g.x += +v; for (const o of [g.wob, g.swing, g.dx, g.dy]) if (o) o.phase += dl / o.period; if (g.checkT !== undefined) g.checkT -= dl; } } else if (k === "tail") { for (const g of sim.course.floats.slice(+i) as any[]) g.x += +v; } else if (k === "dxa") f.dx.amp = +v; else if (k === "dxp") f.dx.phase = +v; else f[k] = f[k] + +v; }
sim.configure({ epilogue: { walkSec: 5, holdSec: 1.5 } });
function windowFrom(s0: Sim, from: number) {
  const ok: number[] = []; const s = s0.clone();
  for (let k = 0; k < 900; k++) {
    if (!s.st.player.alive || (!s.st.player.grounded && s.st.player.coyote <= 0)) break;
    const j = s.clone(); j.step({ jump: true, slash: false });
    for (let n = 0; n < 400; n++) { if (!j.st.player.alive) break; if (j.st.player.grounded && n > 3) { if ((j.st.onFloat ?? -1) > from) ok.push(k); break; } j.step({ jump: false, slash: false }); }
    s.step({ jump: false, slash: false });
    if ((s.st.onFloat ?? -1) > from) return { ok, walked: true };
  }
  return { ok, walked: false };
}
function longest(ok: number[]) { let best = 0, mid = -1, i = 0; while (i < ok.length) { let j = i; while (j + 1 < ok.length && ok[j + 1] - ok[j] <= 1) j++; const len = ok[j] - ok[i] + 1; if (len > best) { best = len; mid = Math.round((ok[i] + ok[j]) / 2); } i = j + 1; } return { sec: best * STEP, mid }; }
function jumpAt(s0: Sim, k: number) { const s = s0.clone(); for (let n = 0; n < k; n++) s.step({ jump: false, slash: false }); s.step({ jump: true, slash: false }); for (let n = 0; n < 400; n++) { if (!s.st.player.alive) return s; if (s.st.player.grounded && n > 3) return s; s.step({ jump: false, slash: false }); } return s; }
let s = sim.clone(); const rng = new Rng(5);
const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += rng.next(); return (u - 3) / Math.sqrt(0.5); };
while ((s.st.onFloat ?? 0) < +(process.env.TO ?? 34)) {
  const from = s.st.onFloat ?? -1; const w = windowFrom(s, from); const L = longest(w.ok);
  if (from >= +(process.env.FROM ?? 15)) {
    let fail = 0; const N = +(process.env.N ?? 200);
    for (let t = 0; t < N; t++) { const r = jumpAt(s, Math.max(0, L.mid + Math.round(g() * 0.06 / STEP))); if (!r.st.player.alive || (r.st.onFloat ?? -1) <= from) fail++; }
    console.log(`${from}→${from + 1}  window ${L.sec.toFixed(3)}s  average-player fail ${(100 * fail / N).toFixed(0)}%`);
  }
  s = jumpAt(s, L.mid);
}
