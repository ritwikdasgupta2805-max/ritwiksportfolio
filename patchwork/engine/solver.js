// Beam-search solver used by the test suite (proves every level is solvable and derives
// star thresholds) and by the in-game hint.
import { SIZE, N, EMPTY, rowCells, colCells } from './board.js?v=mx269yjw';
import { makePiece, uniqueRotations } from './pieces.js?v=mx269yjw';
import { createScoreState, applyScore } from './scoring.js?v=mx269yjw';
import { updateObjectives, collectFilter } from './objectives.js?v=mx269yjw';

function cloneObjectives(objs) {
  return objs.map((o) => ({ ...o, got: o.got ? { ...o.got } : undefined }));
}

function boardKey(b, tray) {
  let s = '';
  for (let i = 0; i < N; i++) s += b.kind[i] + (b.target[i] >= 0 ? 't' + b.target[i] : '');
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
        const cells = next[0] === 'r' ? rowCells(Number(next.slice(1))) : colCells(Number(next.slice(1)));
        let filled = 0;
        for (const i of cells) if (board.kind[i] !== EMPTY) filled++;
        v += filled * 25;
      }
    }
  } else {
    v += score.score;
  }
  // board shape: prefer open, line-friendly boards
  let holes = 0, filled = 0;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const i = r * SIZE + c;
    if (board.kind[i] !== EMPTY) { filled++; continue; }
    let blocked = 0;
    if (r === 0 || board.kind[i - SIZE] !== EMPTY) blocked++;
    if (r === SIZE - 1 || board.kind[i + SIZE] !== EMPTY) blocked++;
    if (c === 0 || board.kind[i - 1] !== EMPTY) blocked++;
    if (c === SIZE - 1 || board.kind[i + 1] !== EMPTY) blocked++;
    if (blocked >= 3) holes++;
  }
  let lineFill = 0;
  for (let k = 0; k < SIZE; k++) {
    let a = 0, b = 0;
    for (const i of rowCells(k)) if (board.kind[i] !== EMPTY) a++;
    for (const i of colCells(k)) if (board.kind[i] !== EMPTY) b++;
    lineFill += a * a + b * b;
  }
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
    tray = [];
    for (let i = 0; i < 3; i++) tray.push(qi < ctx.queue.length ? ctx.queue[qi++] : null);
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
