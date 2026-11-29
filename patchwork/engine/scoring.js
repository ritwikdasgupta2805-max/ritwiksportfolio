// Scoring rules.
//  - every placed cell: 1 point
//  - lines cleared in one placement: 1→10, 2→30, 3→60, 4→100, 5→150 … (10 × triangular number)
//  - streak: each placement that clears a line adds 1 to the streak; the multiplier is
//    1 + 0.5 per extra streak step (×1, ×1.5, ×2 … capped at ×5). The streak survives up to
//    STREAK_GRACE placements without a clear, then resets.
//  - clean sweep (nothing clearable left on the board): +300

export const STREAK_GRACE = 3;
export const CLEAN_SWEEP_BONUS = 300;

export function linePoints(n) {
  if (n <= 0) return 0;
  return 10 * (n * (n + 1)) / 2;
}

export function streakMultiplier(streak) {
  if (streak <= 1) return 1;
  return Math.min(5, 1 + 0.5 * (streak - 1));
}

export function createScoreState() {
  return { score: 0, streak: 0, sinceClear: 0, bestStreak: 0, chain: 0, bestChain: 0, lines: 0, bestMulti: 0 };
}

// Mutates state, returns a breakdown for the UI.
export function applyScore(state, { cellsPlaced, lines, cleanSweep }) {
  let gained = cellsPlaced;
  let linePts = 0;
  let mult = 1;
  if (lines > 0) {
    state.streak += 1;
    state.sinceClear = 0;
    state.chain += 1;
    mult = streakMultiplier(state.streak);
    linePts = Math.round(linePoints(lines) * mult);
    gained += linePts;
    state.lines += lines;
    if (lines > state.bestMulti) state.bestMulti = lines;
  } else {
    state.chain = 0;
    state.sinceClear += 1;
    if (state.sinceClear >= STREAK_GRACE) state.streak = 0;
  }
  let sweep = 0;
  if (cleanSweep) { sweep = CLEAN_SWEEP_BONUS; gained += sweep; }
  if (state.streak > state.bestStreak) state.bestStreak = state.streak;
  if (state.chain > state.bestChain) state.bestChain = state.chain;
  state.score += gained;
  return { gained, linePts, mult, sweep, streak: state.streak };
}
