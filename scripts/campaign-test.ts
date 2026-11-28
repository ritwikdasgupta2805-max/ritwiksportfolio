/**
 * Campaign systems test: secondary-weapon charges and cooldown, each weapon's
 * behaviour, moving duels (winnable with correct counters, punishing without),
 * reaction windows, and generation of the playable campaign levels.
 */
import { Course } from "../src/game/sim/course";
import { Sim, type SimInput } from "../src/game/sim/sim";
import { STEP, WEAPON, DUEL, UNITS_PER_METRE, ENEMY } from "../src/game/sim/config";
import { createRun } from "../src/game/sim/generator";
import { levelSetup } from "../src/game/sim/levelPlan";
import { LEVELS, levelDef, type WeaponId } from "../src/game/sim/campaign";
import { BOSS_SCRIPTS, attackOf, reactionTime } from "../src/game/sim/boss";
import { DuelPilot } from "../src/game/sim/duelpilot";
import { AutoPilot } from "../src/game/sim/autopilot";
import { FloatPilot } from "../src/game/sim/floatPilot";
import { Rng } from "../src/game/sim/rng";

let failed = 0;
function check(name: string, ok: boolean, info = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  (${info})` : ""}`);
  if (!ok) failed++;
}

function flat(len = 40000) {
  const c = new Course();
  c.platforms.push({ id: 1, x0: -1000, x1: len, y0: 0, y1: 0, kind: "ground", stage: 0 });
  c.chunks.push({ id: 2, x0: -Infinity, x1: len, stage: 0, speed: 300, segment: "t", plan: [] });
  c.nextId = 10;
  return c;
}
const idle: SimInput = { jump: false, slash: false };
/** both duels back to back on a duel road (the duel engine's own tests) */
// (its own fixed road and pace, so tuning Level 3's run never changes these tests)
const DUEL_LVL = { ...levelDef(3), bosses: ["crimson-ronin", "silent-kunoichi"] as const, runBefore: undefined, speed: 305, aggression: 1, difficulty: [1, 3], pool: ["road-duel", "terrace-down", "gentle-hill", "knife-glade", "ditch", "two-duels", "stream-bridge"] } as unknown as ReturnType<typeof levelDef>;
function run(sim: Sim, secs: number, f: (t: number) => SimInput = () => idle) {
  const n = Math.round(secs / STEP);
  for (let i = 0; i < n && !sim.st.over; i++) sim.step(f(i * STEP));
}

// ── 1. charges and cooldown
{
  const sim = new Sim(flat(), 0, 0);
  sim.configure({ weapon: "knives" });
  const throwAt = (sec: number[]) => (t: number) => ({ ...idle, throw: sec.some((s) => Math.abs(t - s) < STEP / 2) });
  run(sim, 2, throwAt([0.1, 0.6, 1.1]));
  check("three uses spend three charges", sim.st.wpn.charges === 0);
  check("third use starts a 15 s cooldown", Math.abs(sim.st.wpn.cd - (WEAPON.cooldown - 0.9)) < 0.02, `cd ${sim.st.wpn.cd.toFixed(2)}`);
  const projs = sim.st.projs.length;
  run(sim, 1, throwAt([0.2]));
  check("no activation while cooling down", sim.st.projs.filter((q) => q.kind === "pknife").length <= projs && sim.st.wpn.charges === 0);
  run(sim, WEAPON.cooldown);
  check("charges return after the cooldown", sim.st.wpn.charges === 3 && sim.st.wpn.cd === 0);
}
{
  const sim = new Sim(flat(), 0, 0);
  sim.configure({ weapon: "shuriken" });
  // a burst of taps on consecutive steps (rapid tapping) spends only one charge
  run(sim, 0.2, (t) => ({ ...idle, throw: t < 0.1 }));
  check("rapid taps spend one charge", sim.st.wpn.charges === 2, `charges ${sim.st.wpn.charges}`);
  check("shuriken throws three stars", sim.st.projs.filter((q) => q.kind === "pstar").length === 3);
}
{
  const sim = new Sim(flat(), 0, 0);
  sim.configure({ weapon: "odachi", weaponState: { charges: 0, cd: 6 } });
  check("cooldown carries into the next attempt", sim.st.wpn.charges === 0 && sim.st.wpn.cd === 6);
  run(sim, 6.05);
  check("carried cooldown completes", sim.st.wpn.charges === 3);
  const s2 = new Sim(flat(), 0, 0);
  s2.configure({ weapon: "naginata", weaponFromStage: 1 });
  run(s2, 0.5, () => ({ ...idle, throw: true }));
  check("weapon locked before its stage", s2.st.wpn.charges === 3 && !s2.st.player.act);
}

// ── 2. each weapon does its job
function weaponKills(id: WeaponId, enemyX: number, kind: "sword" | "knife" | "star", fireAt: number) {
  const c = flat();
  c.enemies.push({ id: 5, kind, x: enemyX, aggression: 1 });
  const sim = new Sim(c, 0, 0);
  sim.configure({ weapon: id });
  run(sim, 4, (t) => ({ ...idle, throw: Math.abs(t - fireAt) < STEP / 2 }));
  return { sim, killed: sim.st.kills === 1, alive: sim.st.player.alive };
}
for (const [id, x, at] of [["knives", 900, 0.6], ["shuriken", 900, 0.6], ["naginata", 900, 1.9], ["odachi", 900, 1.85], ["kusarigama", 900, 1.6]] as const) {
  const r = weaponKills(id, x, "sword", at);
  check(`${id} cuts down a swordsman before he strikes`, r.killed && r.alive, `kills ${r.sim.st.kills} alive ${r.alive}`);
}
{
  // naginata sweeps a thrown knife out of the air
  const c = flat();
  c.enemies.push({ id: 5, kind: "knife", x: 1200, aggression: 1 });
  const sim = new Sim(c, 0, 0);
  sim.configure({ weapon: "naginata" });
  let fired = false;
  run(sim, 5, () => {
    const k = sim.st.projs.find((q) => q.kind === "knife");
    const go = !!k && !fired && k.x - sim.st.player.x < 170;
    if (go) fired = true;
    return { ...idle, throw: go };
  });
  check("naginata deflects a thrown knife", sim.st.player.alive && fired, `alive ${sim.st.player.alive}`);
}

// ── 3. moving duels
function duel(pilot: { input: (s: Sim) => SimInput }, maxSecs = 400, weapon: WeaponId | null = null) {
  const lvl = DUEL_LVL;
  const setup = levelSetup(lvl);
  const { sim } = createRun(7, 0, setup.plan);
  sim.configure({ bosses: lvl.bosses, weapon });
  const times: number[] = [];
  let t0 = 0;
  let hurt = 0;
  for (let i = 0; i < maxSecs / STEP && !sim.st.over && !sim.st.complete; i++) {
    sim.step(pilot.input(sim));
    for (const e of sim.events) {
      if (e.type === "bossEnter") t0 = sim.st.t;
      if (e.type === "finisher") times.push(sim.st.t - t0);
      if (e.type === "phurt") hurt++;
    }
    sim.events.length = 0;
  }
  return { sim, times, hurt };
}
{
  const r = duel(new DuelPilot(0));
  check("perfect counters win both duels", r.sim.st.complete && !r.sim.st.over, `complete ${r.sim.st.complete} hurt ${r.hurt}`);
  check("each duel lasts 30–60 s", r.times.length === 2 && r.times.every((t) => t >= 25 && t <= 65), r.times.map((t) => t.toFixed(1) + "s").join(", "));
  check("perfect counters take no damage", r.hurt === 0, `hurt ${r.hurt}`);
}
{
  const r = duel(new DuelPilot(0.12));
  check("late-but-human counters (+0.12 s) still win", r.sim.st.complete, `hurt ${r.hurt}`);
}
{
  // a person: waits for the prompt to light up, then reacts a quarter of a second later
  const react = 0.25;
  const pressed = new Set<string>();
  const human = {
    input(sim: Sim): SimInput {
      const b = sim.st.duel?.boss;
      const inp: SimInput = { jump: false, slash: false, sprint: false };
      if (!b) return inp;
      if (b.mode === "attack" && b.attack) {
        const a = attackOf(b)!;
        if (b.resolved >= a.strikes.length) return inp;
        const T = b.t / b.scale, ts = a.strikes[b.resolved];
        const lead = (ts - T) * b.scale;
        const key = `${b.order}-${(sim.st.t - b.t).toFixed(3)}-${b.resolved}`;
        const lit = a.counter === "slash" ? DUEL.parryLead : 0.55;
        if (a.counter === "sprint") inp.sprint = !!b.zone && (T - a.zone!.from) * b.scale >= react;
        else if (lead <= lit - react && !pressed.has(key)) {
          pressed.add(key);
          if (a.counter === "slash") inp.slash = true;
          else inp.jump = true;
        }
      } else if (b.mode === "open" && b.t > react) inp.slash = sim.st.player.slashCd <= 0;
      return inp;
    },
  };
  const r = duel(human);
  check("reacting 0.25 s after the prompt lights still wins both duels", r.sim.st.complete, `hurt ${r.hurt}, ${r.times.map((t) => t.toFixed(0) + "s").join(", ")}`);
}
{
  const r = duel({ input: () => idle });
  check("doing nothing loses the duel", r.sim.st.over && r.sim.st.player.cause === "boss", `cause ${r.sim.st.player.cause}`);
}
{
  // mashing slash every 0.33 s does not beat the slash-countered strikes
  let n = 0;
  const r = duel({ input: () => ({ ...idle, slash: n++ % 40 === 0 }) });
  check("mashing slash loses", r.sim.st.over, `over ${r.sim.st.over} hurt ${r.hurt}`);
}
{
  const r = duel(new DuelPilot(0, true), 400, "odachi");
  check("odachi in openings shortens the duels", r.sim.st.complete && r.times.every((t) => t < 45), r.times.map((t) => t.toFixed(1) + "s").join(", "));
}
{
  // direction: every strike lands with the boss facing the samurai, and a boss facing him
  // only drifts backwards through the world while reeling (open / hurt) or between rapid cuts
  const lvl = DUEL_LVL;
  const { sim } = createRun(11, 0, levelSetup(lvl).plan);
  sim.configure({ bosses: lvl.bosses });
  const pilot = new DuelPilot(0);
  let wrong = 0, strikes = 0, moon = 0, faced = 0;
  let lastX = 0;
  const byAtk: Record<string, [number, number]> = {};
  for (let i = 0; i < 200 / STEP && !sim.st.complete && !sim.st.over; i++) {
    sim.step(pilot.input(sim));
    const b = sim.st.duel?.boss;
    for (const e of sim.events) {
      if ((e.type === "clash" || e.type === "evade" || e.type === "phurt") && b) {
        const a = attackOf(b);
        // zone attacks strike the ground, not the samurai; a slide passing right under him has no "towards"
        if ((a && a.counter === "sprint") || (e.type === "evade" && e.counter === "sprint") || Math.abs(b.rel) < 12) continue;
        strikes++;
        if (b.facing !== (b.rel > 0 ? -1 : 1)) { wrong++; console.log(`  facing away: ${b.attack} rel ${b.rel.toFixed(0)} facing ${b.facing} ${e.type}`); }
      }
    }
    sim.events.length = 0;
    if (!b) { lastX = 0; continue; }
    const wx = sim.st.player.x + b.rel;
    const v = lastX ? (wx - lastX) / STEP : 0;
    lastX = wx;
    // the double slash deliberately steps back between its two cuts
    if (b.mode === "attack" && b.attack !== "double" && !b.hidden && b.air < 2 && b.facing === -1) {
      faced++;
      const k = b.attack ?? "";
      byAtk[k] = byAtk[k] ?? [0, 0];
      byAtk[k][0]++;
      if (v > 180) { moon++; byAtk[k][1]++; }
    }
  }
  console.log("  back-stepping by attack:", Object.entries(byAtk).map(([k, [n, m]]) => `${k} ${Math.round((m / n) * 100)}%`).join(", "));
  check("every strike faces the samurai", strikes >= 8 && wrong === 0, `${strikes} strikes, ${wrong} facing away`);
  check("attacking bosses rarely back-step fast while facing him", moon / Math.max(1, faced) < 0.12, `${((moon / Math.max(1, faced)) * 100).toFixed(0)}% of facing frames`);
}
for (const sc of Object.values(BOSS_SCRIPTS)) {
  for (const a of sc!.attacks) {
    if (!a.strikes.length) continue;
    const rt = reactionTime(a, DUEL.phaseScale[2]);
    check(`${sc!.id} ${a.id}: ≥ 0.5 s to react in phase 3`, rt >= 0.5, `${rt.toFixed(2)} s`);
  }
}

// ── 4. campaign levels generate, finish, and can be played through
for (const lvl of LEVELS.filter((l) => l.ready && l.kind === "run")) {
  let ok = 0;
  const seeds = 6;
  let fallbacks = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const setup = levelSetup(lvl, lvl.n > 1 ? "autumn" : undefined);
    const { sim, gen } = createRun(seed, 0, setup.plan);
    sim.configure({ weapon: lvl.n >= 2 ? "knives" : null });
    const rng = new Rng(seed);
    // (the Spirit Realm is rocks, not road: its own pilot, which reads the rocks' motion)
    const pilot = lvl.spirit ? new FloatPilot(0.02, () => rng.next()) : new AutoPilot(0.05, () => rng.next());
    let steps = 0;
    while (!sim.st.over && !sim.st.complete && steps++ < 2e6) sim.step(pilot.input(sim));
    fallbacks += gen.stats.fallbacks;
    if (sim.st.complete && !sim.st.over) ok++;
    if (seed === 1) {
      const used = Object.keys(gen.stats.bySegment).join(" ");
      console.log(`  level ${lvl.n}: ${(sim.st.t).toFixed(0)} s, ${Math.round(sim.distance)} m; segments ${used}`);
    }
  }
  check(`level ${lvl.n} (${lvl.title}) completes for every seed`, ok === seeds, `${ok}/${seeds}, fallbacks ${fallbacks}`);
}
// ── 5. levels that run, then duel (and the temple road's walk to the sensei)
for (const n of [3, 4]) {
  const lvl = levelDef(n);
  let ok = 0, armedBeforeRun = 0, events: string[] = [];
  for (let seed = 1; seed <= 4; seed++) {
    const setup = levelSetup(lvl, n === 4 ? "village-dusk" : "village");
    const { sim } = createRun(seed, 0, setup.plan);
    sim.configure({ weapon: "knives", bosses: lvl.bosses, singleDuel: true, duelStage: setup.duelStage, epilogue: lvl.epilogue });
    const rng = new Rng(seed);
    const run = new AutoPilot(0.05, () => rng.next());
    const duel = new DuelPilot(0.05);
    const seen: string[] = [];
    let steps = 0, enterM = 0, epiX = 0;
    while (!sim.st.over && !sim.st.complete && steps++ < 4e6) {
      sim.step(sim.st.duel?.boss ? duel.input(sim) : run.input(sim));
      for (const e of sim.events) {
        if (e.type === "bossEnter") { seen.push("duel@" + Math.round(sim.distance)); enterM = sim.distance; }
        if (e.type === "epilogue") { seen.push("walk@" + Math.round(sim.distance)); epiX = sim.st.player.x; }
        if (e.type === "complete") seen.push("done@" + Math.round(sim.distance) + (sim.st.epi ? ` (walked ${Math.round((sim.st.player.x - epiX) / UNITS_PER_METRE)} m, stood ${sim.st.epi.held.toFixed(1)} s)` : ""));
      }
      sim.events.length = 0;
    }
    if (enterM < (lvl.runBefore ?? 0) * 0.9) armedBeforeRun++;
    if (sim.st.complete && !sim.st.over && (!lvl.epilogue || seen.some((x) => x.startsWith("walk")))) ok++;
    if (seed === 1) events = seen;
  }
  console.log(`  level ${n}: ${events.join(" · ")}`);
  check(`level ${n} (${lvl.title}) runs, then duels${lvl.epilogue ? ", then walks to the sensei" : ""}, for every seed`, ok === 4 && armedBeforeRun === 0, `${ok}/4`);
}
void UNITS_PER_METRE;
void ENEMY;

console.log(failed ? `\n${failed} CAMPAIGN TEST(S) FAILED` : "\nALL CAMPAIGN TESTS PASSED");
// ── one duel per round
for (const start of [0, 1]) {
  const lvl = DUEL_LVL;
  const { sim } = createRun(7, 0, levelSetup(lvl).plan);
  sim.configure({ bosses: lvl.bosses, bossStart: start, singleDuel: true });
  const pilot = new DuelPilot(0);
  const met: string[] = [];
  for (let i = 0; i < 200 / STEP && !sim.st.over && !sim.st.complete; i++) {
    sim.step(pilot.input(sim));
    for (const e of sim.events) if (e.type === "bossEnter") met.push(e.id);
    sim.events.length = 0;
  }
  check(`round ${start + 1} is a single duel with ${lvl.bosses![start]}`, sim.st.complete && met.length === 1 && met[0] === lvl.bosses![start], met.join(","));
}
// ── opponent frequency on run levels
{
  let foes = 0, metres = 0;
  for (const n of [1, 2]) for (const seed of [3, 9, 21]) {
    const lvl = levelDef(n);
    const { sim } = createRun(seed, 0, levelSetup(lvl).plan);
    const pilot = new DuelPilot(0);
    for (let i = 0; i < 400 / STEP && !sim.st.over && !sim.st.complete; i++) sim.step({ ...pilot.input(sim) });
    foes += sim.st.kills;
    metres += sim.distance;
  }
  console.log(`  opponents per 100 m: ${((foes / metres) * 100).toFixed(2)}`);
}

// ── quiet stretches: every thought or memory gets flat, empty road; he walks it, nobody attacks ──
console.log("\n6. Quiet stretches for thoughts and memories");
for (const n of [2, 3]) {
  const lvl = levelDef(n);
  for (let seed = 1; seed <= 4; seed++) {
    const setup = levelSetup(lvl, n === 2 ? "village-fire" : undefined);
    const { sim } = createRun(seed * 97, 0, setup.plan);
    const rng = new Rng(seed);
    const pilot = new AutoPilot(0.02, () => rng.next());
    const fired: number[] = [];
    let minV = 1e9, air = 0, steps = 0;
    while (!sim.st.over && !sim.st.complete && !(setup.duelStage !== undefined && sim.st.stage >= setup.duelStage) && steps++ < 400000) {
      const inRest = sim.st.rest >= 0;
      sim.step(pilot.input(sim));
      if (inRest) { minV = Math.min(minV, sim.st.speed); if (!sim.st.player.grounded) air++; }
      for (const e of sim.events) if (e.type === "rest") fired.push(sim.st.t);
      sim.events.length = 0;
    }
    const c = sim.course;
    let clean = true;
    for (const r of c.rests) {
      const ps = c.platforms.filter((p) => p.x1 > r.x0 && p.x0 < r.x1);
      const flat = ps.every((p) => p.y0 === ps[0].y0 && p.y1 === ps[0].y0) && ps.every((p, k) => k === 0 || Math.abs(p.x0 - ps[k - 1].x1) < 1);
      if (!flat || c.obstacles.some((o) => o.x > r.x0 && o.x < r.x1) || c.enemies.some((e) => e.x > r.x0 - 100 && e.x < r.x1)) clean = false;
    }
    const want = lvl.story!.map((b) => b.at);
    const drift = Math.max(...want.map((w, i) => Math.abs((fired[i] ?? 1e9) - w)));
    check(`L${n} seed ${seed}: ${want.length} stretches, flat and empty, walked (${Math.round(minV)} u/s), never airborne, on cue (±${drift.toFixed(1)} s)`,
      (sim.st.complete || (setup.duelStage !== undefined && sim.st.stage >= setup.duelStage)) && clean && fired.length === want.length && minV < 90 && air === 0 && drift < 3.5);
  }
}

process.exit(failed ? 1 : 0);
