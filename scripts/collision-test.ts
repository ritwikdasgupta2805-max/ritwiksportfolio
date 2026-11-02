/**
 * Hand-built collision scenarios run through the real simulation.
 * Each case builds a tiny course, plays a scripted input and checks the outcome.
 */
import { Course, type EnemyKind, type ObstacleKind, type Platform } from "../src/game/sim/course";
import { OBSTACLE_SIZE } from "../src/game/sim/generator";
import { Sim, type SimInput } from "../src/game/sim/sim";
import { wantsSlash } from "../src/game/sim/solver";

type P = Omit<Platform, "id" | "stage" | "kind"> & { kind?: Platform["kind"] };

function course(plats: P[], obstacles: { x: number; kind: ObstacleKind }[] = [], enemies: { x: number; kind: EnemyKind }[] = [], speed = 320) {
  const c = new Course();
  let id = 1;
  c.platforms = plats.map((p) => ({ id: id++, stage: 0, kind: p.kind ?? "ground", ...p }));
  c.obstacles = obstacles.map((o) => {
    const p = c.at(o.x)!;
    return { id: id++, x: o.x, y: p.y0, kind: o.kind, ...OBSTACLE_SIZE[o.kind] };
  });
  c.enemies = enemies.map((e) => ({ id: id++, kind: e.kind, x: e.x, aggression: 1 }));
  c.chunks = [{ id: id++, x0: -Infinity, x1: Infinity, stage: 0, speed, segment: "test", plan: [] }];
  return c;
}

/** Plays until x ≥ endX or death. `script(sim)` returns the input for each step. */
function play(c: Course, endX: number, script: (s: Sim) => Partial<SimInput>) {
  const sim = new Sim(c, 0, 0);
  let n = 0;
  while (!sim.st.over && sim.st.player.x < endX && n++ < 20000) sim.step({ jump: false, slash: false, ...script(sim) });
  return sim;
}
const at = (x: number) => (s: Sim) => ({ jump: s.st.player.x >= x && s.st.player.x < x + 3 });

let fails = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "✓" : "✗"} ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) fails++;
}
const outcome = (s: Sim) => (s.st.over ? `died: ${s.st.player.cause} at x=${s.st.player.x.toFixed(0)}` : `alive at x=${s.st.player.x.toFixed(0)}`);

// ── gaps
{
  const c = () => course([{ x0: -500, x1: 400, y0: 0, y1: 0 }, { x0: 560, x1: 1400, y0: 0, y1: 0 }]);
  const idle = play(c(), 1200, () => ({}));
  check("running into a gap falls to death", idle.st.over && idle.st.player.cause === "fall", outcome(idle));
  const hop = play(c(), 1200, at(330));
  check("jumping a 160-unit gap lands safely", !hop.st.over && hop.st.player.grounded, outcome(hop));
  const late = play(c(), 1200, at(445));
  check("jumping after the edge (beyond coyote time) falls", late.st.over && late.st.player.cause === "fall", outcome(late));
  const coyote = play(c(), 1200, at(404));
  check("jumping just past the edge (coyote time) still works", !coyote.st.over, outcome(coyote));
}
// ── elevated platforms and walls
{
  const c = () => course([{ x0: -500, x1: 400, y0: 0, y1: 0 }, { x0: 400, x1: 1400, y0: -80, y1: -80 }]);
  const idle = play(c(), 1200, () => ({}));
  check("running into an 80-unit step crashes into the wall", idle.st.over && idle.st.player.cause === "wall", outcome(idle));
  const up = play(c(), 1200, at(300));
  check("jumping onto the higher ledge lands on it", !up.st.over && Math.abs(up.st.player.y + 80) < 0.01, outcome(up) + ` y=${up.st.player.y}`);
  const small = play(course([{ x0: -500, x1: 400, y0: 0, y1: 0 }, { x0: 400, x1: 1400, y0: -6, y1: -6 }]), 1200, () => ({}));
  check("a 6-unit lip is stepped over without jumping", !small.st.over && Math.abs(small.st.player.y + 6) < 0.01, outcome(small));
  const tooHigh = play(course([{ x0: -500, x1: 400, y0: 0, y1: 0 }, { x0: 400, x1: 1400, y0: -190, y1: -190 }]), 1200, at(300));
  check("a ledge above jump height cannot be reached", tooHigh.st.over && tooHigh.st.player.cause === "wall", outcome(tooHigh));
}
{
  const c = () => course([{ x0: -500, x1: 400, y0: 0, y1: 0 }, { x0: 540, x1: 1400, y0: 120, y1: 120 }]);
  const down = play(c(), 1200, at(330));
  check("jumping down onto a lower platform lands on it", !down.st.over && Math.abs(down.st.player.y - 120) < 0.01, outcome(down));
  const drop = play(course([{ x0: -500, x1: 400, y0: 0, y1: 0 }, { x0: 400, x1: 1400, y0: 90, y1: 90 }]), 1200, () => ({}));
  check("running off a step drops onto the lower ground", !drop.st.over && Math.abs(drop.st.player.y - 90) < 0.01, outcome(drop));
}
// ── slopes
{
  const c = course([{ x0: -500, x1: 200, y0: 0, y1: 0 }, { x0: 200, x1: 500, y0: 0, y1: -70 }, { x0: 500, x1: 700, y0: -70, y1: -70 }, { x0: 700, x1: 1000, y0: -70, y1: 10 }, { x0: 1000, x1: 1400, y0: 10, y1: 10 }]);
  let airborne = 0;
  const s = play(c, 1300, (sim) => {
    if (!sim.st.player.grounded) airborne++;
    return {};
  });
  check("slopes up and down are run without leaving the ground", !s.st.over && airborne === 0, `${outcome(s)}, airborne steps ${airborne}`);
}
// ── obstacles
{
  const c = () => course([{ x0: -500, x1: 1400, y0: 0, y1: 0 }], [{ x: 500, kind: "rock" }]);
  const idle = play(c(), 1200, () => ({}));
  check("running into a rock is fatal", idle.st.over && idle.st.player.cause === "rock", outcome(idle));
  const hop = play(c(), 1200, at(400));
  check("jumping over a rock survives", !hop.st.over, outcome(hop));
  const lantern = play(course([{ x0: -500, x1: 1400, y0: 0, y1: 0 }], [{ x: 500, kind: "lantern" }]), 1200, at(400));
  check("jumping over a stone lantern survives", !lantern.st.over, outcome(lantern));
}
// ── swordsman
{
  const c = () => course([{ x0: -500, x1: 1600, y0: 0, y1: 0 }], [], [{ x: 900, kind: "sword" }]);
  const idle = play(c(), 1400, () => ({}));
  check("an unanswered swordsman cuts the samurai down", idle.st.over && idle.st.player.cause === "cut", outcome(idle));
  const jumpOver = play(c(), 1400, (s) => ({ jump: s.st.enemies.some((e) => e.x - s.st.player.x < 110) }));
  check("jumping over a swordsman does not escape his blade", jumpOver.st.over, outcome(jumpOver));
  const cut = play(c(), 1400, (s) => ({ slash: wantsSlash(s) }));
  check("a timed slash kills the swordsman", !cut.st.over && cut.st.kills === 1 && cut.st.combo === 1, `${outcome(cut)}, kills ${cut.st.kills}`);
  const early = play(c(), 1400, (s) => ({ slash: s.st.player.x > 380 && s.st.player.x < 383 }));
  check("a slash far too early whiffs (and he still cuts)", early.st.over && early.st.kills === 0, outcome(early));
  const air = play(c(), 1400, (s) => {
    const dx = (s.st.enemies[0]?.x ?? 1e9) - s.st.player.x;
    return { jump: dx < 230 && dx > 226, slash: !s.st.player.grounded && wantsSlash(s) };
  });
  check("slashing while airborne kills too", air.st.kills === 1, `${outcome(air)}, kills ${air.st.kills}`);
}
// ── knife thrower
{
  const c = () => course([{ x0: -500, x1: 2000, y0: 0, y1: 0 }], [], [{ x: 1100, kind: "knife" }]);
  const idle = play(c(), 1700, () => ({}));
  check("a knife hits a samurai who stays on the ground", idle.st.over && idle.st.player.cause === "knife", outcome(idle));
  let jumped = false;
  const dodge = play(c(), 1700, (s) => {
    const k = s.st.projs.find((q) => q.kind === "knife");
    const go = !!k && !jumped && k.x - s.st.player.x < 230;
    if (go) jumped = true;
    return { jump: go, slash: wantsSlash(s) };
  });
  check("jumping the knife, then slashing the thrower, survives", !dodge.st.over && dodge.st.kills === 1, `${outcome(dodge)}, kills ${dodge.st.kills}`);
}
// ── shuriken thrower
{
  const c = () => course([{ x0: -500, x1: 2000, y0: 0, y1: 0 }], [], [{ x: 1100, kind: "star" }]);
  const idle = play(c(), 1700, () => ({}));
  check("an embedded shuriken trips a samurai who doesn't jump", idle.st.over && idle.st.player.cause === "star", outcome(idle));
  let jumped = false;
  const dodge = play(c(), 1700, (s) => {
    const q = s.st.projs.find((p) => p.kind === "star" && p.stuck);
    const go = !!q && !jumped && q.x - s.st.player.x < 70;
    if (go) jumped = true;
    return { jump: go, slash: wantsSlash(s) };
  });
  check("jumping the embedded shuriken survives", !dodge.st.over && dodge.st.kills === 1, `${outcome(dodge)}, kills ${dodge.st.kills}`);
}
// ── combos
{
  const c = course([{ x0: -500, x1: 3000, y0: 0, y1: 0 }], [], [{ x: 900, kind: "sword" }, { x: 1400, kind: "sword" }, { x: 1900, kind: "sword" }, { x: 2400, kind: "sword" }]);
  const s = play(c, 2700, (sim) => ({ slash: wantsSlash(sim) }));
  check("consecutive kills build a combo and multiplier", !s.st.over && s.st.combo === 4 && s.multiplier === 1.5, `combo ${s.st.combo}, mult ${s.multiplier}, points ${s.st.points}`);
  const c2 = course([{ x0: -500, x1: 3000, y0: 0, y1: 0 }], [], [{ x: 900, kind: "sword" }, { x: 1600, kind: "sword" }]);
  const w = play(c2, 2200, (sim) => ({ slash: wantsSlash(sim) || (sim.st.player.x > 1100 && sim.st.player.x < 1103) }));
  check("a whiffed slash resets the combo", !w.st.over && w.st.combo === 1 && w.st.kills === 2, `combo ${w.st.combo}, kills ${w.st.kills}`);
}

// ── sprint
{
  const c = () => course([{ x0: -500, x1: 3000, y0: 0, y1: 0 }]);
  const walk = play(c(), 2500, () => ({}));
  const t0 = walk.st.t;
  const run = play(c(), 2500, () => ({ sprint: true }));
  check("holding sprint covers ground faster", run.st.t < t0 * 0.8, `${t0.toFixed(2)}s → ${run.st.t.toFixed(2)}s`);
  check("sprinting scores distance double", run.score >= walk.score * 1.85, `${walk.score} → ${run.score}`);
  let after = 0;
  const rel = play(c(), 2500, (s) => {
    const on = s.st.player.x < 1200;
    if (!on && s.st.player.x > 1500) after = s.st.speed;
    return { sprint: on };
  });
  check("releasing sprint returns to normal speed", !rel.st.over && Math.abs(after - 320) < 1, `speed after release ${after.toFixed(1)}`);
}

console.log(fails ? `\n${fails} COLLISION TEST(S) FAILED` : "\nALL COLLISION TESTS PASSED");
process.exit(fails ? 1 : 0);
