/**
 * Fairness solver. Plays a chunk with the real simulation and proves it can be
 * survived with human timing:
 *  - slashing is greedy (strike whenever an enemy is inside the blade's reach);
 *  - every required jump must still succeed if pressed a little early or late:
 *    a run of JUMP_WINDOW consecutive decision ticks (1/30 s apart) must all land
 *    safely, and both the middle and the latest press must lead to a full solution.
 * Returns the jump plan (x positions where the middle press happens), or null.
 */
import { SLASH, STEP } from "./config";
import { ENEMY_BODY } from "./config";
import { Sim } from "./sim";

export const DECISION_STEPS = 4; // 1/30 s
export const JUMP_WINDOW = 6; // 0.2 s of acceptable press timings
const LOOKBACK_TICKS = 70; // search for a jump up to ~2.3 s before the hazard
const MAX_TICKS = 1800;

/** Should a greedy player slash right now? */
export function wantsSlash(sim: Sim): boolean {
  const st = sim.st;
  const p = st.player;
  if (p.slashCd > 0 || p.slashT >= 0) return false;
  for (const e of st.enemies) {
    if (e.phase === "dead") continue;
    const B = Sim.bodyOf(e);
    const ey = e.y - (e.air ?? 0);
    const dx = e.x - p.x;
    // strike so the enemy is inside the reach during the active frames
    if (dx > SLASH.x1 - 6 + B.halfW || dx < -B.halfW) continue;
    if (ey < p.y + SLASH.yTop || ey - B.height > p.y + (p.grounded ? SLASH.yBottom : SLASH.yBottomAir)) continue;
    return true;
  }
  // thrown stone coming at him: cut it out of the air
  for (const q of st.projs) {
    if ((q.kind !== "boulder" && q.kind !== "pebble" && q.kind !== "rock") || q.t < 0) continue;
    const dx = q.x - p.x;
    if (dx > 40 && dx < SLASH.x1 + 30 && q.y > p.y + SLASH.yTop && q.y < p.y + 20) return true;
  }
  return false;
}

function stepGreedy(sim: Sim, jump = false) {
  sim.step({ jump, slash: wantsSlash(sim) });
}

/** Press jump now and play until the samurai is standing again (or dead / done). */
function playJump(from: Sim, endX: number): Sim {
  const s = from.clone();
  stepGreedy(s, true);
  let n = 0;
  while (!s.st.over && n++ < 600) {
    stepGreedy(s);
    if (s.st.player.grounded && s.st.player.groundT > 0.08) break;
    if (s.st.player.x >= endX) break;
  }
  return s;
}

/** Walk without jumping from slightly shifted positions; x of the first death, or null if all survive. */
function perturbedDeath(start: Sim, endX: number): number | null {
  let first: number | null = null;
  // sample sub-step phases across one simulation step of travel
  const q = start.st.speed * STEP;
  for (const d of [0.2, 0.4, 0.6, 0.8].map((k) => k * q)) {
    const s = start.clone();
    s.st.player.x += d;
    let n = 0;
    while (!s.st.over && s.st.player.x < endX && n++ < MAX_TICKS * DECISION_STEPS) stepGreedy(s);
    if (s.st.over) first = first === null ? s.st.player.x : Math.min(first, s.st.player.x);
  }
  return first;
}

export interface SolveStats {
  sims: number;
}

/** Synchronous solve (tests, sandboxes). */
export function solve(start: Sim, endX: number, stats: SolveStats = { sims: 0 }): number[] | null {
  const it = solveGen(start, endX, stats, 0);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

/** Resumable solve: yields after every simulated jump so the game can spread the work over frames. */
export function* solveGen(start: Sim, endX: number, stats: SolveStats, depth: number): Generator<void, number[] | null, void> {
  if (depth > 24) return null;
  // 1) walk forward without jumping, keeping a snapshot at each decision tick
  const snaps: Sim[] = [];
  const s = start.clone();
  let ticks = 0;
  let survived = false;
  while (ticks++ < MAX_TICKS) {
    if (s.st.over) break;
    if (s.st.player.x >= endX) {
      survived = true;
      break;
    }
    snaps.push(s.clone());
    for (let i = 0; i < DECISION_STEPS && !s.st.over; i++) stepGreedy(s);
  }
  if (!survived && !s.st.over) return null;
  // Not acting must be safe with a margin too: a samurai a hair ahead or behind
  // must also make it. Otherwise the earliest such death is the hazard to answer.
  const deathX = survived ? endX : s.st.player.x;
  const cut = perturbedDeath(start, deathX);
  if (cut === null && survived) return [];
  if (cut !== null) while (snaps.length && snaps[snaps.length - 1].st.player.x > cut - 4) snaps.pop();

  // 2) search backwards from the moment of death for a robust jump window
  let run = 0;
  const local: (Sim | null)[] = new Array(snaps.length).fill(null);
  const lo = Math.max(0, snaps.length - LOOKBACK_TICKS);
  for (let k = snaps.length - 1; k >= lo; k--) {
    const snap = snaps[k];
    const p = snap.st.player;
    const canJump = p.grounded || p.coyote > 0;
    let ok = false;
    if (canJump) {
      stats.sims++;
      const after = playJump(snap, endX);
      yield;
      if (!after.st.over) {
        local[k] = after;
        ok = true;
      }
    }
    run = ok ? run + 1 : 0;
    if (run >= JUMP_WINDOW) {
      // window covers ticks k … k + W - 1
      const mid = k + Math.floor(JUMP_WINDOW / 2);
      const late = k + JUMP_WINDOW - 1;
      const midPlan: number[] | null = yield* solveGen(local[mid]!, endX, stats, depth + 1);
      if (midPlan) {
        const latePlan: number[] | null = yield* solveGen(local[late]!, endX, stats, depth + 1);
        if (latePlan) return [snaps[mid].st.player.x, ...midPlan];
      }
    }
  }
  return null;
}

/** Seconds of simulated time per decision tick (for tests / docs). */
export const DECISION_DT = DECISION_STEPS * STEP;
