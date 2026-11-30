// Piece generation: fair random trays for Endless, fixed seeded sequences for Daily and Journey.
import { makePiece, parsePieceToken, COLORS } from './pieces.js?v=mx3f72dv';
import { createRng, hashString } from './rng.js?v=mx3f72dv';
import { boardFromRows } from './board.js?v=mx3f72dv';
import { SHAPES, DAILY_SHAPES } from '../levels/shapes.js?v=mx3f72dv';

// Relative frequency of each shape in Endless.
export const ENDLESS_WEIGHTS = {
  '1': 4, I2: 8, I3: 8, I4: 6, I5: 3,
  L3: 9, L4: 6, J4: 6, L5: 3, J5: 3,
  T: 6, T5: 2, O: 8, O3: 2, R23: 3,
  S: 4, Z: 4, P: 1.5, U: 2, W: 1.5,
};

const SMALL = new Set(['1', 'I2', 'I3', 'L3', 'O']);

function weightedPick(rng, weights) {
  const entries = Object.entries(weights);
  let total = 0;
  for (const [, w] of entries) total += w;
  let x = rng.next() * total;
  for (const [k, w] of entries) { x -= w; if (x <= 0) return k; }
  return entries[entries.length - 1][0];
}

function randomPiece(rng, weights) {
  const name = weightedPick(rng, weights);
  return makePiece(name, { rot: rng.int(4), colors: rng.int(COLORS.length) });
}

// Shapes offered in place of a piece that has nowhere to go, largest first.
const FALLBACKS = ['L3', 'I3', 'O', 'I2', '1'];

/**
 * Make sure a piece can be placed somewhere on the board right now. If it already fits
 * (in any orientation the player can reach), it is returned untouched. Otherwise the
 * largest fallback shape that fits is offered instead, keeping the piece's colour.
 * Returns null only when not even a single dot fits (the board is full).
 */
export function fittingPiece(board, piece) {
  if (fitsAnyRotation(board, piece)) return piece;
  for (const name of FALLBACKS) {
    for (let r = 0; r < 4; r++) {
      const q = makePiece(name, { rot: r, colors: piece.colors[0], canRotate: piece.canRotate });
      if (board.fitsAnywhere(q)) return q; // offered already turned the way it fits
    }
  }
  return null;
}

/**
 * Deal the next tray of three from a fixed queue (Journey and Daily). Every piece dealt fits
 * the board as it stands; a queued piece with no room is swapped for a smaller one.
 */
export function dealFromQueue(board, queue, qi, size = 3) {
  const tray = [];
  for (let i = 0; i < size; i++) {
    if (qi >= queue.length) { tray.push(null); continue; }
    tray.push(fittingPiece(board, queue[qi++]));
  }
  return { tray, qi };
}

/**
 * A new tray of three for Endless. Every piece fits the current board (in some orientation),
 * and when the board gets crowded small shapes become a little more likely.
 */
export function endlessTray(rng, board) {
  const fill = board.filled() / Math.max(1, board.playableCount());
  const weights = { ...ENDLESS_WEIGHTS };
  if (fill > 0.55) for (const k of SMALL) weights[k] *= 1.6;
  const tray = [];
  for (let i = 0; i < 3; i++) {
    let p = null;
    for (let attempt = 0; attempt < 40 && !p; attempt++) {
      const q = randomPiece(rng, weights);
      if (fitsAnyRotation(board, q)) p = q;
    }
    tray.push(p || fittingPiece(board, makePiece('1', { colors: rng.int(COLORS.length) })));
  }
  return tray;
}

export function fitsAnyRotation(board, piece) {
  if (board.fitsAnywhere(piece)) return true;
  if (!piece.canRotate) return false;
  for (let r = 1; r < 4; r++) {
    const t = makePiece(piece.name, { rot: piece.rot + r, colors: piece.colors });
    if (board.fitsAnywhere(t)) return true;
  }
  return false;
}

/**
 * Daily challenge: the board shape, its stones, the objective and the full piece sequence
 * come only from the date, so every player on the same date gets exactly the same puzzle.
 */
export const DAILY_PIECES = 30;

export function dailySetup(key) {
  const rng = createRng(hashString('patchwork-daily-' + key));
  const shapeKey = DAILY_SHAPES[rng.int(DAILY_SHAPES.length)];
  const grid = SHAPES[shapeKey].rows.map((r) => r.split(''));
  const h = grid.length, w = grid[0].length;
  // a couple of mirrored stones on some days
  const stones = rng.int(3);
  for (let n = 0; n < stones; n++) {
    const r = 1 + rng.int(h - 2), c = rng.int(Math.floor(w / 2));
    if (grid[r][c] === '.' && grid[r][w - 1 - c] === '.') { grid[r][c] = '#'; grid[r][w - 1 - c] = '#'; }
  }
  const rows = grid.map((r) => r.join(''));
  const board = boardFromRows(rows);
  const seq = [];
  for (let i = 0; i < DAILY_PIECES; i++) seq.push(randomPiece(rng, ENDLESS_WEIGHTS));
  const lines = 6 + rng.int(5);
  return { key, shapeKey, shapeName: SHAPES[shapeKey].name, rows, board, sequence: seq, objectives: [{ type: 'lines', n: lines }] };
}

// Serialises a sequence to compact tokens (used by tests to compare players' sequences).
export function sequenceSignature(seq) {
  return seq.map((p) => `${p.name}/${p.rot}:${p.colors[0]}`).join(' ');
}

/**
 * Expand a Journey level's piece definition into a fixed list of pieces.
 * level.pieces: explicit tokens, used first (tutorial scripts)
 * level.bag: { from: [...tokens], count, colors?: 'rb' } seeded random continuation
 */
export function levelSequence(level) {
  const canRotate = level.rotate !== false;
  const rng = createRng(hashString('patchwork-level-' + level.id + '-' + (level.seed || 0)));
  const pool = level.colors ? level.colors.split('').map((ch) => ({ r: 0, y: 1, b: 2, g: 3, p: 4, o: 5 })[ch]) : null;
  const out = [];
  for (const tok of level.pieces || []) {
    out.push(parsePieceToken(tok, { rng, colorPool: pool, canRotate }));
  }
  if (level.bag) {
    const from = level.bag.from;
    for (let i = 0; i < level.bag.count; i++) {
      const tok = from[rng.int(from.length)];
      const p = parsePieceToken(tok, { rng, colorPool: pool, canRotate });
      // generated pieces arrive in a random orientation when rotation is on, unless the token fixes one
      if (canRotate && !tok.includes('/')) {
        const r = rng.int(4);
        if (r) { const q = makePiece(p.name, { rot: r, colors: p.colors, canRotate }); out.push(q); continue; }
      }
      out.push(p);
    }
  }
  return out;
}
