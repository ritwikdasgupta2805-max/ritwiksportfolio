/**
 * Plays from the solver's plans: jumps where the plan says (optionally with human
 * timing noise) and slashes greedily. Used for the attract scene and the tests.
 */
import { STEP } from "./config";
import type { Sim, SimInput } from "./sim";
import { wantsSlash } from "./solver";

export class AutoPilot {
  private done = new Set<number>();
  private pendingAt = -1;
  /** timing noise in seconds (0 = perfect) */
  constructor(public noise = 0, private rand: () => number = Math.random) {}

  input(sim: Sim): SimInput {
    const p = sim.st.player;
    let jump = false;
    if (this.pendingAt >= 0) {
      if (sim.st.t >= this.pendingAt) {
        jump = true;
        this.pendingAt = -1;
      }
    } else {
      const ch = sim.course.chunkAt(p.x);
      const cands = ch ? [ch, ...sim.course.chunks.filter((c) => c.x0 > p.x && c.x0 < p.x + 600)] : [];
      for (const c of cands) {
        for (const x of c.plan) {
          if (this.done.has(x)) continue;
          // lead time: press `offset` seconds relative to the plan point
          const offset = this.noise ? (this.rand() * 2 - 1) * this.noise : 0;
          const pressX = x + offset * sim.st.speed;
          if (p.x + sim.st.speed * STEP >= pressX) {
            this.done.add(x);
            jump = true;
          }
          break;
        }
        if (jump) break;
      }
    }
    return { jump, slash: wantsSlash(sim) };
  }
}
