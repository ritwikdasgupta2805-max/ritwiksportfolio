/**
 * Level 9 (the Gravekeeper), in the fight engine alone: players of different skill against him (how often each
 * wins, health left, how long), and the rules: the dead never rise within reach of him, never more than the cap,
 * and every one that falls is gone.        npx tsx scripts/grave-test.ts
 */
import { newFight, stepFight, FightPilot, GRAVE, herPhase, type FightEvent } from "../src/game/sim/fight";
import { STEP } from "../src/game/sim/config";
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? ` · ${info}` : ""}`);
};
let nearSpawn = false, overCap = false, ghostsLeft = false, summons = 0, waves = 0, minionKills = 0;
const moves: Record<string, number> = {};
const dmg: Record<string, number> = {};
for (const skill of [0.55, 0.75, 0.9]) {
  let won = 0, hp = 0, time = 0;
  const N = 30;
  for (let seed = 1; seed <= N; seed++) {
    const f = newFight(1000, 1360, seed * 7, "grave");
    const pilot = new FightPilot(skill);
    const host = {
      groundAt: () => 0,
      useCharge: () => null,
      emit: (e: FightEvent) => {
        if (e.type === "fsummon") {
          summons++;
          if (e.xs.some((x) => Math.abs(x - f.k.x) < 90)) nearSpawn = true;
        }
        if (e.type === "fquake") waves++;
        if (e.type === "fminion" && e.dead) minionKills++;
        if (e.type === "fswing" && e.by === "n") moves[e.move] = (moves[e.move] ?? 0) + 1;
        if (e.type === "fhit" && e.by === "n" && skill === 0.55) dmg[e.move] = (dmg[e.move] ?? 0) + e.dmg;
      },
    };
    let steps = 0;
    while (f.phase !== "won" && f.phase !== "ko" && steps++ < 420 / STEP) {
      stepFight(f, pilot.input(f, seed), STEP, host);
      const up = f.mins.filter((m) => m.state !== "dead").length;
      if (up > GRAVE.cap[herPhase(f)] + 0) overCap = overCap || up > GRAVE.cap[2];
    }
    if (f.phase === "won") {
      won++;
      hp += f.k.hp;
      time += steps * STEP;
      // (a few more seconds: every fallen ghost burns away)
      for (let i = 0; i < 2 / STEP; i++) stepFight(f, {}, STEP, host);
      if (f.mins.length) ghostsLeft = true;
    }
  }
  console.log(`  skill ${skill}: wins ${won}/${N}, health left ${(hp / Math.max(1, won)).toFixed(0)}, ${won ? (time / won).toFixed(0) : "-"} s`);
}
console.log("  damage taken at 0.55, by source:", JSON.stringify(dmg));
console.log("  his moves:", JSON.stringify(moves), "summons", summons, "ghosts cut down", minionKills);
check("the dead never rise within reach of him", !nearSpawn);
check("never more of them up than the cap", !overCap);
check("every fallen ghost is gone afterwards", !ghostsLeft);
check("he calls the dead, and uses the quake", summons > 0 && waves > 0);
process.exit(failed ? 1 : 0);
