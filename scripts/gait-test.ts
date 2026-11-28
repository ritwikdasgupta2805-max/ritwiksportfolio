/**
 * Locomotion test: planted feet never slide, steps follow the real direction of
 * travel (forward and backward), a standing body takes no steps, and turning
 * and teleporting never leave a foot dragging.
 */
import { Gait } from "../src/game/render/gait";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  (${info})` : ""}`);
  if (!ok) failed++;
};

function run(profile: (t: number) => number, facing: (t: number) => number, secs: number, spec = { stride: 64, walkStride: 26, lift: 9, standSpeed: 30, heavy: 0.6 }) {
  const g = new Gait(spec, profile(0));
  const dt = 1 / 60;
  let slide = 0, steps = 0, stepsBack = 0, x = profile(0);
  let maxSep = 0;
  for (let i = 0; i < secs / dt; i++) {
    const t = i * dt;
    const planted = g.feet.map((f) => (f.swing === 0 ? f.x : null));
    const nx = profile(t);
    const v = (nx - x) / dt;
    x = nx;
    const out = g.update(x, dt, facing(t), true);
    g.feet.forEach((f, k) => {
      if (planted[k] !== null && f.swing === 0) slide = Math.max(slide, Math.abs(f.x - planted[k]!));
    });
    if (out.footfall !== null) {
      steps++;
      if (Math.sign(v) !== facing(t) && Math.abs(v) > 60) stepsBack++;
    }
    maxSep = Math.max(maxSep, Math.max(...g.feet.map((f) => Math.abs(f.x - x))));
  }
  return { slide, steps, stepsBack, maxSep };
}

{
  const r = run((t) => t * 300, () => 1, 4);
  check("running forward at 300: planted feet never slide", r.slide < 1e-6, `max slide ${r.slide.toFixed(4)}`);
  check("running forward takes regular steps", r.steps >= 14 && r.steps <= 30, `${r.steps} steps in 4 s`);
  check("feet stay within leg reach", r.maxSep < 60, `max foot-hip ${r.maxSep.toFixed(1)}`);
}
{
  const r = run((t) => -t * 300, () => -1, 3);
  check("running left facing left: no slide", r.slide < 1e-6 && r.steps > 8, `${r.steps} steps`);
}
{
  const r = run((t) => t * 280, () => -1, 3);
  check("moving right while facing left steps backwards (no moonwalk slide)", r.slide < 1e-6 && r.stepsBack > 6, `${r.stepsBack} backward steps`);
}
{
  const r = run(() => 500, () => 1, 3);
  check("standing still takes no steps", r.steps <= 1, `${r.steps} steps`);
}
{
  // accelerate, brake, reverse, stop: the duel's charge and retreat
  const prof = (t: number) => (t < 1 ? 300 * t : t < 1.5 ? 300 + 300 * (t - 1) - 300 * (t - 1) ** 2 : t < 2.5 ? 375 - 400 * (t - 1.5) : -25);
  const r = run(prof, (t) => (t < 1.3 ? 1 : -1), 3.5);
  check("accelerate, brake, turn, charge, stop: no slide", r.slide < 1e-6, `slide ${r.slide.toFixed(4)}, ${r.steps} steps`);
}
{
  const g = new Gait({ stride: 60, walkStride: 24, lift: 8, standSpeed: 30, heavy: 0.5 }, 0);
  g.update(0, 1 / 60, 1);
  g.update(5000, 1 / 60, 1);
  check("a teleport re-plants the feet under the body", g.feet.every((f) => Math.abs(f.x - 5000) < 10));
}
{
  // sprinting with jumps and jittery frame times: the two feet must keep alternating
  const spec = { stride: 46, walkStride: 20, lift: 9, standSpeed: 26, heavy: 0.25 };
  let worst = 0, info = "";
  for (const speed of [300, 450, 560, 700]) {
    const g = new Gait(spec, 0);
    let t = 0, x = 0, falls = 0, synced = 0, seed = 7;
    const last = [-1, -1];
    while (t < 15) {
      seed = (seed * 16807) % 2147483647;
      const dt = 1 / 144 + ((seed % 1000) / 1000) * (1 / 30);
      t += dt;
      const v = speed * (1 + 0.15 * Math.sin(t * 1.3));
      x += v * dt;
      const air = (t % 2.1) < 0.5;
      const o = g.update(x, dt, 1, !air);
      if (o.footfall !== null) {
        falls++;
        // same-foot step period vs. the gap since the other foot landed: in step means ~0
        const period = t - last[o.footfall], gap = t - last[1 - o.footfall];
        if (last[o.footfall] > 0 && period < 0.6 && gap < period * 0.12) synced++;
        last[o.footfall] = t;
      }
    }
    worst = Math.max(worst, synced / falls);
    info += `${speed}: ${synced}/${falls} `;
  }
  check("feet alternate at every speed (no hopping on one foot)", worst < 0.03, info.trim());
}


{
  // even rhythm: the time between footfalls is the same for both feet (a limp alternates short/long)
  const spec = { stride: 64, walkStride: 26, lift: 9, standSpeed: 30, heavy: 0.6 };
  for (const [name, dtAt] of [["60fps", () => 1 / 60], ["uneven frames", (i: number) => [1 / 60, 1 / 60, 1 / 40, 1 / 60, 1 / 45][i % 5]]] as const) {
    const g = new Gait(spec, 0);
    let x = 0, t = 0;
    const falls: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const dt = (dtAt as (i: number) => number)(i);
      t += dt;
      x += 312 * dt;
      if (g.update(x, dt, 1, true).footfall !== null) falls.push(t);
    }
    let worst = 1;
    for (let k = 2; k < falls.length; k++) {
      const a = falls[k] - falls[k - 1], b = falls[k - 1] - falls[k - 2];
      worst = Math.max(worst, Math.max(a, b) / Math.min(a, b));
    }
    check(`steps are evenly spaced, no limp (${name})`, worst < 1.35, `worst interval ratio ${worst.toFixed(2)}`);
  }
}

console.log(failed ? `\n${failed} GAIT TEST(S) FAILED` : "\nALL GAIT TESTS PASSED");
process.exit(failed ? 1 : 0);
