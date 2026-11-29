// Piece generation: fair random trays for Endless, fixed seeded sequences for Daily and Journey.
import { makePiece, parsePieceToken, COLORS } from './pieces.js?v=mx269yjw';
import { createRng, hashString } from './rng.js?v=mx269yjw';
import { boardFromRows, SIZE } from './board.js?v=mx269yjw';

// Relative frequency of each shape in Endless.
export const ENDLESS_WEIGHTS = {
  '1': 4, I2: 8, I3: 8, I4: 6, I5: 3,
  L3: 9, L4: 6, J4: 6, L5: 4,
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

/**
 * A new tray of three for Endless. Never deliberately unfair: at least one piece is
 * guaranteed to fit the current board if any shape can, and when the board gets crowded
 * small shapes become a little more likely.
 */
export function endlessTray(rng, board) {
  const fill = board.filled() / (SIZE * SIZE);
  const weights = { ...ENDLESS_WEIGHTS };
  if (fill > 0.55) for (const k of SMALL) weights[k] *= 1.6;
  let tray;
  for (let attempt = 0; attempt < 30; attempt++) {
    tray = [randomPiece(rng, weights), randomPiece(rng, weights), randomPiece(rng, weights)];
    if (tray.some((p) => fitsAnyRotation(board, p))) return tray;
  }
  // Fallback: guarantee a dot if anything is empty.
  tray[0] = makePiece('1', { colors: rng.int(COLORS.length) });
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
 * Daily challenge: board and full piece sequence come only from the date, so every
 * player on the same date gets exactly the same puzzle regardless of how they play.
 */
export const DAILY_PIECES = 60;

export function dailySetup(key) {
  const rng = createRng(hashString('patchwork-daily-' + key));
  const rows = [];
  // Mirror-symmetric scattering of blocks plus up to two stones.
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill('.'));
  const blocks = 6 + rng.int(5);
  for (let n = 0; n < blocks; n++) {
    const r = 2 + rng.int(6), c = rng.int(4);
    const ch = String(1 + rng.int(6));
    grid[r][c] = ch; grid[r][SIZE - 1 - c] = ch;
  }
  const stones = rng.int(3);
  for (let n = 0; n < stones; n++) {
    const r = 3 + rng.int(4), c = 1 + rng.int(3);
    grid[r][c] = '#'; grid[r][SIZE - 1 - c] = '#';
  }
  // never start with a complete line
  for (let r = 0; r < SIZE; r++) if (grid[r].every((x) => x !== '.')) grid[r][rng.int(SIZE)] = '.';
  for (let c = 0; c < SIZE; c++) if (grid.every((row) => row[c] !== '.')) grid[rng.int(SIZE)][c] = '.';
  for (const row of grid) rows.push(row.join(''));

  const seq = [];
  for (let i = 0; i < DAILY_PIECES; i++) seq.push(randomPiece(rng, ENDLESS_WEIGHTS));
  return { rows, board: boardFromRows(rows), sequence: seq };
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
