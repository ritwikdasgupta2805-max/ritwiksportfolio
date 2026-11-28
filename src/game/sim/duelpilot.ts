/**
 * A duel autopilot: reads each telegraph and answers with the right counter at
 * human-plausible timing, then strikes in the opening. Used by the tests (to
 * prove every duel can be won) and by attract mode on boss levels.
 */
import { attackOf } from "./boss";
import type { Sim, SimInput } from "./sim";
import { wantsSlash } from "./solver";

export class DuelPilot {
  private pressed = new Set<string>();
  /** react this many seconds later than ideal (0 = perfect); also used to test reaction windows */
  constructor(public lag = 0, public useWeapon = false) {}

  input(sim: Sim): SimInput {
    const st = sim.st;
    const b = st.duel?.boss;
    const inp: SimInput = { jump: false, slash: wantsSlash(sim), sprint: false, throw: false };
    if (!b) return inp;
    if (b.mode === "attack" && b.attack) {
      const a = attackOf(b)!;
      if (b.resolved < a.strikes.length) {
        const T = b.t / b.scale;
        const ts = a.strikes[b.resolved];
        const key = `${b.order}-${(sim.st.t - b.t).toFixed(3)}-${a.id}-${b.resolved}`;
        const lead = (ts - T) * b.scale;
        inp.slash = false;
        if (a.counter === "slash" && lead <= 0.06 - this.lag && !this.pressed.has(key)) {
          this.pressed.add(key);
          inp.slash = true;
        } else if (a.counter === "jump" && (ts + a.window / 2 - T) * b.scale <= 0.34 - this.lag && !this.pressed.has(key)) {
          this.pressed.add(key);
          inp.jump = true;
        } else if (a.counter === "sprint" && b.stand) {
          // standing duel: a dodge, pressed a beat before the blow
          inp.sprint = lead <= 0.32 - this.lag && lead > -0.05;
        } else if (a.counter === "sprint" && b.zone) {
          const since = (T - (a.zone?.from ?? 0)) * b.scale;
          inp.sprint = since >= this.lag;
        }
      }
    } else if (b.mode === "open") {
      inp.slash = (b.stand ? Math.abs(b.rel) : b.rel) < 150 && b.openHits === 0 && b.t > 0.1;
      if (this.useWeapon && b.t > 0.15 && sim.weaponReady) inp.throw = true;
    } else inp.slash = false;
    return inp;
  }
}
