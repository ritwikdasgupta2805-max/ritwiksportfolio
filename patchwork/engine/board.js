// 8×8 board model. Pure logic, no DOM.

export const SIZE = 8;
export const N = SIZE * SIZE;

export const EMPTY = 0;
export const BLOCK = 1;   // placed piece cell
export const STONE = 2;   // permanent obstacle, counts as filled, never clears
export const ICE = 3;     // frozen patch: first clear melts the ice, leaving a THAWED patch
export const THAWED = 4;  // patch left behind after ice melts; next clear removes it

export const idx = (r, c) => r * SIZE + c;

export class Board {
  constructor() {
    this.kind = new Uint8Array(N);
    this.color = new Int8Array(N).fill(-1);
    this.target = new Int8Array(N).fill(-1);
  }

  clone() {
    const b = new Board();
    b.kind.set(this.kind);
    b.color.set(this.color);
    b.target.set(this.target);
    return b;
  }

  copyFrom(other) {
    this.kind.set(other.kind);
    this.color.set(other.color);
    this.target.set(other.target);
    return this;
  }

  isEmpty(r, c) { return this.kind[idx(r, c)] === EMPTY; }

  canPlace(piece, r, c) {
    if (r < 0 || c < 0 || r + piece.h > SIZE || c + piece.w > SIZE) return false;
    for (const [dr, dc] of piece.cells) {
      if (this.kind[(r + dr) * SIZE + c + dc] !== EMPTY) return false;
    }
    return true;
  }

  // Every legal anchor (top-left) for this piece in its current rotation.
  placements(piece) {
    const out = [];
    for (let r = 0; r + piece.h <= SIZE; r++)
      for (let c = 0; c + piece.w <= SIZE; c++)
        if (this.canPlace(piece, r, c)) out.push([r, c]);
    return out;
  }

  fitsAnywhere(piece) {
    for (let r = 0; r + piece.h <= SIZE; r++)
      for (let c = 0; c + piece.w <= SIZE; c++)
        if (this.canPlace(piece, r, c)) return true;
    return false;
  }

  lineComplete(cells) {
    let clearable = false;
    for (const i of cells) {
      const k = this.kind[i];
      if (k === EMPTY) return false;
      if (k !== STONE) clearable = true;
    }
    return clearable; // a line made only of stone never "completes"
  }

  /**
   * Place a piece. Assumes canPlace() was checked.
   * opts.canCollect(color) -> bool lets a session restrict which targets may be collected.
   * Returns a result describing everything that happened (for scoring, objectives and animation).
   */
  place(piece, r, c, opts = {}) {
    const placed = [];
    const collected = [];
    for (let k = 0; k < piece.cells.length; k++) {
      const [dr, dc] = piece.cells[k];
      const i = (r + dr) * SIZE + c + dc;
      const col = piece.colors[k];
      this.kind[i] = BLOCK;
      this.color[i] = col;
      placed.push(i);
      const t = this.target[i];
      if (t >= 0 && t === col && (!opts.canCollect || opts.canCollect(t))) {
        collected.push({ i, color: t });
        this.target[i] = -1;
      }
    }

    const rows = [];
    const cols = [];
    for (let rr = 0; rr < SIZE; rr++) if (this.lineComplete(rowCells(rr))) rows.push(rr);
    for (let cc = 0; cc < SIZE; cc++) if (this.lineComplete(colCells(cc))) cols.push(cc);

    const hit = new Set();
    for (const rr of rows) for (const i of rowCells(rr)) hit.add(i);
    for (const cc of cols) for (const i of colCells(cc)) hit.add(i);

    const cleared = [];   // block cells removed
    const thawed = [];    // ice -> thawed
    const removed = [];   // thawed patches removed
    let stoneLines = 0;
    for (const rr of rows) if (rowCells(rr).some((i) => this.kind[i] === STONE)) stoneLines++;
    for (const cc of cols) if (colCells(cc).some((i) => this.kind[i] === STONE)) stoneLines++;

    // each cell is hit once per placement, even where a row and column cross
    for (const i of hit) {
      const k = this.kind[i];
      if (k === BLOCK) { cleared.push({ i, color: this.color[i] }); this.kind[i] = EMPTY; this.color[i] = -1; }
      else if (k === ICE) { thawed.push(i); this.kind[i] = THAWED; }
      else if (k === THAWED) { removed.push(i); this.kind[i] = EMPTY; }
    }

    return { placed, collected, rows, cols, lines: rows.length + cols.length, cleared, thawed, removed, stoneLines };
  }

  count(kind) {
    let n = 0;
    for (let i = 0; i < N; i++) if (this.kind[i] === kind) n++;
    return n;
  }

  targetsLeft(color = null) {
    let n = 0;
    for (let i = 0; i < N; i++) if (this.target[i] >= 0 && (color == null || this.target[i] === color)) n++;
    return n;
  }

  filled() {
    let n = 0;
    for (let i = 0; i < N; i++) if (this.kind[i] !== EMPTY) n++;
    return n;
  }
}

const ROWS = Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => r * SIZE + c));
const COLS = Array.from({ length: SIZE }, (_, c) => Array.from({ length: SIZE }, (_, r) => r * SIZE + c));
export const rowCells = (r) => ROWS[r];
export const colCells = (c) => COLS[c];

/**
 * Build a board from 8 strings.
 *   .  empty           #  stone          *  frozen patch
 *   x  filled block    1-6 filled block of colour 0-5
 *   r y b g p o        colour target on an empty cell
 */
export function boardFromRows(rows) {
  const b = new Board();
  if (!rows) return b;
  if (rows.length !== SIZE) throw new Error('Board needs 8 rows');
  const letters = { r: 0, y: 1, b: 2, g: 3, p: 4, o: 5 };
  rows.forEach((row, r) => {
    if (row.length !== SIZE) throw new Error(`Row ${r} "${row}" must have 8 cells`);
    for (let c = 0; c < SIZE; c++) {
      const ch = row[c];
      const i = r * SIZE + c;
      if (ch === '.') continue;
      if (ch === '#') b.kind[i] = STONE;
      else if (ch === '*') b.kind[i] = ICE;
      else if (ch === 'x') { b.kind[i] = BLOCK; b.color[i] = (r * 3 + c * 5) % 6; }
      else if (ch >= '1' && ch <= '6') { b.kind[i] = BLOCK; b.color[i] = Number(ch) - 1; }
      else if (ch in letters) b.target[i] = letters[ch];
      else throw new Error(`Unknown board char "${ch}"`);
    }
  });
  return b;
}
