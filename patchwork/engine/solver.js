// Beam-search solver used by the test suite (proves every level is solvable and derives
// star thresholds) and by the in-game hint.
import { EMPTY, VOID } from './board.js?v=mx53cx71';
import { makePiece, uniqueRotations } from './pieces.js?v=mx53cx71';
import { createScoreState, applyScore } from './scoring.js?v=mx53cx71';
import { updateObjectives, collectFilter } from './objectives.js?v=mx53cx71';
import { dealFromQueue } from './generator.js?v=mx53cx71';

function cloneObjectives(objs) {
  return objs.map((o) => ({ ...o, got: o.got ? { ...o.got } : undefined }));
}

function boardKey(b, tray) {
  let s = '';
  for (let i = 0; i < b.n; i++) s += b.kind[i] + (b.target[i] >= 0 ? 't' + b.target[i] : '');
  return s + '|' + tray.map((p) => (p ? p.name + p.colors.join('') : '-')).sort().join(',');
}

function lineIdsOf(o) { return o.type === 'seq' && o.index < o.lines.length ? o.lines[o.index] : null; }

/** Heuristic value of a position. Higher is better. */
export function evaluate(board, objectives, score) {
  let v = 0;
  if (objectives.length) {
    for (const o of objectives) {
      const f = o.total ? Math.min(1, o.progress / o.total) : 1;
      v += f * 1000;
      const next = lineIdsOf(o);
      if (next) {
        const cells = next[0] === 'r' ? board.rowCells(Number(next.slice(1))) : board.colCells(Number(next.slice(1)));
        let filled = 0;
        for (const i of cells) if (board.kind[i] !== EMPTY) filled++;
        v += filled * 25;
      }
    }
  } else {
    v += score.score;
  }
  // board shape: prefer open, line-friendly boards (VOID counts as a wall)
  const W = board.w, H = board.h;
  let holes = 0, filled = 0;
  const wall = (i) => board.kind[i] !== EMPTY;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c;
    const k = board.kind[i];
    if (k === VOID) continue;
    if (k !== EMPTY) { filled++; continue; }
    let blocked = 0;
    if (r === 0 || wall(i - W)) blocked++;
    if (r === H - 1 || wall(i + W)) blocked++;
    if (c === 0 || wall(i - 1)) blocked++;
    if (c === W - 1 || wall(i + 1)) blocked++;
    if (blocked >= 3) holes++;
  }
  // reward lines that are nearly complete relative to their own length
  let lineFill = 0;
  const lineScore = (cells) => {
    let play = 0, occ = 0;
    for (const i of cells) { const k = board.kind[i]; if (k === VOID) continue; play++; if (k !== EMPTY) occ++; }
    if (!play) return 0;
    const f = occ / play;
    return f * f * 64;
  };
  for (let r = 0; r < H; r++) lineFill += lineScore(board.rowCells(r));
  for (let c = 0; c < W; c++) lineFill += lineScore(board.colCells(c));
  v += lineFill * 0.6 - holes * 14 - filled * 2 + score.lines * 6;
  return v;
}

function expand(state, opts) {
  const children = [];
  const seenPiece = new Set();
  for (let slot = 0; slot < state.tray.length; slot++) {
    const base = state.tray[slot];
    if (!base) continue;
    const pk = base.name + base.colors.join('') + (base.canRotate ? '' : base.rot);
    if (seenPiece.has(pk)) continue;
    seenPiece.add(pk);
    const rots = base.canRotate ? uniqueRotations(base).map((r) => (base.rot + r) % 4) : [base.rot];
    for (const rot of rots) {
      const p = rot === base.rot ? base : makePiece(base.name, { rot, colors: base.colors, canRotate: base.canRotate });
      for (const [r, c] of state.board.placements(p)) {
        children.push({ slot, rot, r, c, piece: p });
      }
    }
  }
  return children;
}

function applyMove(state, mv, ctx) {
  const board = state.board.clone();
  const objectives = cloneObjectives(state.objectives);
  const score = { ...state.score };
  const filter = collectFilter(objectives, board);
  const result = board.place(mv.piece, mv.r, mv.c, { canCollect: filter });
  applyScore(score, { cellsPlaced: result.placed.length, lines: result.lines, cleanSweep: false });
  const won = objectives.length ? updateObjectives(objectives, { result, score, board }) : false;
  let tray = state.tray.slice();
  tray[mv.slot] = null;
  let qi = state.qi;
  if (tray.every((p) => !p)) {
    ({ tray, qi } = dealFromQueue(board, ctx.queue, qi, 3));
  }
  return {
    board, objectives, score, tray, qi,
    moves: state.moves + 1,
    won,
    path: state.path.concat([{ slot: mv.slot, rot: mv.rot, r: mv.r, c: mv.c }]),
  };
}

/**
 * Search for a winning line of play.
 * start: { board, tray, queue, qi, objectives, moveLimit }
 * Returns { path, moves } or null.
 */
export function solve(start, { width = 120, maxWidth = 1200 } = {}) {
  for (let w = width; w <= maxWidth; w *= 2.5) {
    const res = beam(start, Math.round(w));
    if (res) return res;
  }
  return null;
}

function beam(start, width) {
  const ctx = { queue: start.queue };
  let frontier = [{
    board: start.board.clone(), tray: start.tray.slice(), qi: start.qi,
    objectives: cloneObjectives(start.objectives), score: createScoreState(), moves: 0, path: [],
  }];
  while (frontier.length) {
    const next = [];
    const seen = new Set();
    for (const st of frontier) {
      if (st.moves >= start.moveLimit) continue;
      for (const mv of expand(st)) {
        const child = applyMove(st, mv, ctx);
        if (child.won) return { path: child.path, moves: child.moves };
        const key = boardKey(child.board, child.tray) + child.qi + '|' + child.objectives.map((o) => o.progress + ':' + (o.index ?? '')).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        child.value = evaluate(child.board, child.objectives, child.score);
        next.push(child);
      }
    }
    next.sort((a, b) => b.value - a.value);
    frontier = next.slice(0, width);
  }
  return null;
}

/** One-move hint for the UI: best immediate move by the heuristic. */
export function hint(session) {
  const st = {
    board: session.board, tray: session.tray, qi: session.qi,
    objectives: session.objectives, score: session.score, moves: session.moves, path: [],
  };
  let best = null;
  for (const mv of expand(st)) {
    const child = applyMove(st, mv, { queue: session.queue || [] });
    const v = child.won ? Infinity : evaluate(child.board, child.objectives, child.score) + child.score.lines * 40;
    if (!best || v > best.v) best = { ...mv, v };
  }
  return best;
}
