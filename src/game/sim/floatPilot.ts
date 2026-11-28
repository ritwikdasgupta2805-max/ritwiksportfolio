/**
 * Plays Level 7's rocks (the attract scene and tests): standing on a rock, it measures — in a copy of the sim —
 * every take-off moment that lands on a rock further on, and jumps at the middle of the widest window
 * (optionally off by a human-like error). The copy is the real simulation, so it sees the rocks move exactly
 * as they will.
 */
import { STEP } from "./config";
import type { Sim, SimInput } from "./sim";

export class FloatPilot {
  private jumpAt = -1;
  private planFor = -2;
  constructor(public noise = 0, private rand: () => number = Math.random) {}

  input(sim: Sim): SimInput {
    const st = sim.st, p = st.player;
    if (!p.alive || st.epi || st.complete) return { jump: false, slash: false };
    const on = st.onFloat ?? -1;
    if (p.grounded && on !== this.planFor) {
      this.planFor = on;
      this.jumpAt = this.plan(sim, on);
    }
    if (this.jumpAt >= 0 && st.t >= this.jumpAt - STEP / 2) {
      this.jumpAt = -1;
      return { jump: true, slash: false };
    }
    return { jump: false, slash: false };
  }

  /** the sim time to take off from rock `from` (-1: none needed, he runs on) */
  private plan(sim: Sim, from: number) {
    const ok: number[] = [];
    const s = sim.clone();
    for (let k = 0; k < 900; k++) {
      if (!s.st.player.alive || (!s.st.player.grounded && s.st.player.coyote <= 0)) break;
      if (k % 2 === 0) {
        const j = s.clone();
        j.step({ jump: true, slash: false });
        for (let n = 0; n < 400; n++) {
          if (!j.st.player.alive) break;
          if (j.st.player.grounded && n > 3) {
            if ((j.st.onFloat ?? -1) > from) ok.push(k);
            break;
          }
          j.step({ jump: false, slash: false });
        }
      }
      s.step({ jump: false, slash: false });
      if ((s.st.onFloat ?? -1) > from) return -1;
    }
    if (!ok.length) return -1;
    let best = 0, mid = -1, i = 0;
    while (i < ok.length) {
      let j = i;
      while (j + 1 < ok.length && ok[j + 1] - ok[j] <= 2) j++;
      if (ok[j] - ok[i] + 2 > best) { best = ok[j] - ok[i] + 2; mid = (ok[i] + ok[j]) / 2; }
      i = j + 1;
    }
    const err = this.noise ? (this.rand() + this.rand() + this.rand() - 1.5) * this.noise * 2 : 0;
    return sim.st.t + Math.max(0, mid * STEP + err);
  }
}
