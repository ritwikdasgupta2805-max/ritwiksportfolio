/**
 * Playtest the whole campaign (levels 1–6) the way the app runs it, with bots of three skills.
 * Deaths in a running section respawn (as the app does); a lost fight is retried from the fight.
 * Reports, per level and skill: completion, deaths and their causes, fight retries, and play time.
 *   npx tsx scripts/playtest.ts            (SEEDS=n to change the number of runs per cell)
 */
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { levelDef, type WeaponId } from "../src/game/sim/campaign";
import { AutoPilot } from "../src/game/sim/autopilot";
import { DuelPilot } from "../src/game/sim/duelpilot";
import { FightPilot } from "../src/game/sim/fight";
import { Rng } from "../src/game/sim/rng";
import { STEP } from "../src/game/sim/config";
import { wantsSlash } from "../src/game/sim/solver";
import type { Sim, SimInput } from "../src/game/sim/sim";

/**
 * A player's sword hand: the autopilot slashes the instant anything is in reach, which no person does. This
 * one sees the need, then reacts after a human delay (a little different each time), and sometimes fumbles.
 */
class Hand {
  private seenAt = -1;
  private due = 0;
  constructor(private react: number, private fumble: number, private rand: () => number) {}
  slash(sim: Sim): boolean {
    const t = sim.st.t;
    // once he has seen the need he commits to the swing, even if the moment flickers past (a knife's
    // ideal deflect lasts a frame or two)
    if (this.seenAt < 0 && wantsSlash(sim)) {
      this.seenAt = t;
      this.due = this.rand() < this.fumble ? 0.6 : this.react * this.rand();
    }
    if (this.seenAt >= 0 && t - this.seenAt >= this.due) { this.seenAt = -1; return true; }
    return false;
  }
}

const SEEDS = Number(process.env.SEEDS ?? 6);
const SKILLS = [
  { name: "strong ", noise: 0.06, fight: 0.75, duel: 0.06, react: 0.05, fumble: 0.01 },
  { name: "average", noise: 0.12, fight: 0.5, duel: 0.12, react: 0.1, fumble: 0.03 },
  { name: "casual ", noise: 0.18, fight: 0.3, duel: 0.18, react: 0.16, fumble: 0.05 },
];
// what the player carries into each level (the order the campaign unlocks them)
const CARRY: Record<number, WeaponId | null> = { 1: null, 2: "knives", 3: "knives", 4: "knives", 5: null, 6: "chain-kunai" };
const PREV: Record<number, string | undefined> = { 1: undefined, 2: "village-fire", 3: "village", 4: "village-dusk", 5: "temple-sun", 6: "snow" };

function play(n: number, seed: number, sk: (typeof SKILLS)[number]) {
  const lvl = levelDef(n);
  const setup = levelSetup(lvl, PREV[n]);
  const { sim } = createRun(seed, 0, setup.plan);
  sim.configure({
    weapon: CARRY[n], weaponFromStage: 0, bosses: lvl.bosses, singleDuel: true, duelStage: setup.duelStage,
    epilogue: lvl.outro ? { walkSec: lvl.outro.walkSec, holdSec: lvl.outro.stopHold ?? 0, keepWalking: lvl.outro.stopHold === undefined } : lvl.epilogue,
    stand: lvl.standDuel, wind: lvl.wind, fight: lvl.fight,
    pickups: (lvl.story ?? []).flatMap((s, i) => (s.pickup ? [{ i, weapon: s.pickup }] : [])),
    stops: (lvl.story ?? []).flatMap((s, i) => (s.stop ? [i] : [])),
  } as never);
  const rng = new Rng(seed * 7 + n);
  let run = new AutoPilot(sk.noise, () => rng.next());
  const duel = new DuelPilot(sk.duel);
  let fp = new FightPilot(sk.fight);
  const hand = new Hand(sk.react, sk.fumble, () => rng.next());
  const causes: Record<string, number> = {};
  let streak = 0, lastX = -1e9, stuck = false;
  let deaths = 0, fightLosses = 0, steps = 0, still = 0, fightT = 0;
  let restI = -1;
  for (const e of [] as never[]) void e;
  while (!sim.st.complete && steps++ < 4e6) {
    if (sim.st.over) {
      const inFight = !!sim.st.fight || sim.st.player.cause === "boss";
      causes[sim.st.player.cause || "?"] = (causes[sim.st.player.cause || "?"] ?? 0) + 1;
      if (inFight) { fightLosses++; break; }
      deaths++;
      // the same spot again and again: the bot's jump plan is out of step after a respawn (a player would react
      // to what they see), so the run is set aside as "stuck" rather than counted
      const here = sim.st.player.x;
      streak = Math.abs(here - lastX) < 600 ? streak + 1 : 1;
      lastX = here;
      if (streak >= 6) { stuck = true; break; }
      if (!sim.respawn()) break;
      // (a fresh bot: the old one remembers having dealt with what is ahead)
      run = new AutoPilot(sk.noise, () => rng.next());
      continue;
    }
    const fi = sim.st.fight;
    const b = sim.st.duel?.boss;
    if (fi) fightT += STEP;
    let inp: SimInput = fi ? { jump: false, slash: false, ...fp.input(fi, seed) } : b ? duel.input(sim) : run.input(sim);
    if (!fi && !b) inp = { ...inp, slash: hand.slash(sim) };
    // the app: a stop's panels play once he stands still, then release him (about 6 s of reading)
    const r = (sim.st as unknown as { rest: number }).rest;
    if (r >= 0 && sim.st.speed < 1) {
      still += STEP;
      if (still > 6) { sim.releaseRest(r); still = 0; }
    } else still = 0;
    sim.step(inp);
    for (const e of sim.events) if (e.type === "restCue") restI = (e as unknown as { i: number }).i;
    if (restI >= 0) { sim.releaseRest(restI); restI = -1; }
    sim.events.length = 0;
  }
  void fp;
  return { stuck, done: sim.st.complete, deaths, fightLosses, causes, t: sim.st.t, fightT, m: Math.round(sim.distance) };
}

for (let n = 1; n <= 6; n++) {
  const lvl = levelDef(n);
  console.log(`\nLEVEL ${n} · ${lvl.title}`);
  for (const sk of SKILLS) {
    let done = 0, deaths = 0, losses = 0, t = 0, ft = 0, stuck = 0, counted = 0;
    const causes: Record<string, number> = {};
    for (let seed = 1; seed <= SEEDS; seed++) {
      const r = play(n, seed, sk);
      if (r.stuck) { stuck++; continue; }
      counted++;
      if (r.done) done++;
      deaths += r.deaths; losses += r.fightLosses; t += r.t; ft += r.fightT;
      for (const [k, v] of Object.entries(r.causes)) causes[k] = (causes[k] ?? 0) + v;
    }
    const top = Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}×${v}`).join(" ");
    console.log(`  ${sk.name}: finished ${done}/${counted}${stuck ? ` (+${stuck} bot-stuck)` : ""} · deaths/run ${(deaths / Math.max(1, counted)).toFixed(1)} · fights lost ${losses} · avg ${Math.round(t / SEEDS)} s${ft ? ` (fight ${Math.round(ft / SEEDS)} s)` : ""} · ${top}`);
  }
}
