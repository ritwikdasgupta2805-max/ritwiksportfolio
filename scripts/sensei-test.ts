/**
 * Level 10 (the sensei), in the fight engine alone: players of different skill play the whole fight through
 * (the story pages are released at once): the lesson always ends at KAGE's last sliver, never in a loss; the final
 * form wins; the Oni comes and goes; and how long each part lasts.        npx tsx scripts/sensei-test.ts
 */
import { newFight, stepFight, FightPilot, SENSEI, type FightEvent } from "../src/game/sim/fight";
import { STEP } from "../src/game/sim/config";
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? ` · ${info}` : ""}`);
};
let everLost = false, everDied = false;
const moves: Record<string, number> = {};
const stories: string[] = [];
for (const skill of [0.5, 0.75, 0.9]) {
  let won = 0, oni = 0, p1 = 0, p2 = 0, hits = 0, surges = 0, teles = 0;
  const N = 20;
  for (let seed = 1; seed <= N; seed++) {
    const f = newFight(1000, 1000 + SENSEI.startGap, seed * 7, "sensei");
    const pilot = new FightPilot(skill);
    const at: Record<string, number> = {};
    let charges = 6;
    const host = {
      groundAt: () => 0,
      useCharge: () => (charges-- > 0 ? (["knives", "shuriken", "naginata", "odachi", "chain-kunai", "obsidian-shards"][seed % 6]) : null),
      emit: (e: FightEvent) => {
        if (e.type === "fstage") at[e.stage] = t;
        if (e.type === "fstory") {
          if (seed === 1 && skill === 0.75) stories.push(e.id);
          f.sx!.hold = false;
        }
        if (e.type === "fsurge") surges++;
        if (e.type === "ftele" && !e.out) teles++;
        if (e.type === "fswing" && e.by === "n") moves[e.move] = (moves[e.move] ?? 0) + 1;
        if (e.type === "fphase" && e.phase === "ko") everLost = true;
      },
    };
    let steps = 0, t = 0;
    while (f.phase !== "won" && f.phase !== "ko" && steps++ < 600 / STEP) {
      stepFight(f, pilot.input(f, seed), STEP, host);
      t += STEP;
      if (f.k.hp <= 0) everDied = true;
    }
    if (f.phase === "won") {
      won++;
      p1 += (at.fall ?? 0) - 0;
      p2 += (at.hybrid ?? t) - (at.p2 ?? t); oni += t - (at.hybrid ?? t);
      hits += f.sx!.hits2;
    }
  }
  console.log(`  skill ${skill}: won ${won}/${N} · lesson ${(p1 / Math.max(1, won)).toFixed(0)} s · final fight ${(p2 / Math.max(1, won)).toFixed(0)} s · the Oni ${(oni / Math.max(1, won)).toFixed(0)} s · hits in final form ${(hits / Math.max(1, won)).toFixed(1)} · surges ${surges} · teleports ${teles}`);
  check(`every fight at skill ${skill} reaches the end`, won === N);
}
console.log("  his moves:", JSON.stringify(moves));
check("the stories come in order: sacrifice, then the Oni", stories.join(",") === "sacrifice,oni", stories.join(","));
check("never a loss", !everLost && !everDied);
process.exit(failed ? 1 : 0);
