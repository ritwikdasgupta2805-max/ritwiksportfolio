// Board geometry engine. A board is a w×h grid where every cell is either playable or VOID.
// All rules (placement, line completion, clearing) understand the shape; nothing assumes a square.

export const EMPTY = 0;
export const BLOCK = 1;   // placed piece cell
export const STONE = 2;   // permanent obstacle, counts as filled, never clears
export const ICE = 3;     // frozen patch: first clear melts the ice, leaving a THAWED patch
export const THAWED = 4;  // patch left behind after ice melts; next clear removes it
export const VOID = 5;    // outside the board: not playable, ignored by line rules
export const BOMB = 6;    // a bomb: counts as filled for lines and never clears; covering it ends the level

export const MAX_DIM = 12;

export class Board {
  constructor(w = 8, h = 8) {
    this.w = w;
    this.h = h;
    this.n = w * h;
    this.kind = new Uint8Array(this.n);
    this.color = new Int8Array(this.n).fill(-1);
    this.target = new Int8Array(this.n).fill(-1);
    this._rows = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => r * w + c));
    this._cols = Array.from({ length: w }, (_, c) => Array.from({ length: h }, (_, r) => r * w + c));
  }

  idx(r, c) { return r * this.w + c; }
  rowCells(r) { return this._rows[r]; }
  colCells(c) { return this._cols[c]; }

  clone() {
    const b = new Board(this.w, this.h);
    b.kind.set(this.kind);
    b.color.set(this.color);
    b.target.set(this.target);
    return b;
  }

  isPlayable(i) { return this.kind[i] !== VOID; }

  playableCount() {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.kind[i] !== VOID) n++;
    return n;
  }

  canPlace(piece, r, c) {
    if (r < 0 || c < 0 || r + piece.h > this.h || c + piece.w > this.w) return false;
    for (let k = 0; k < piece.cells.length; k++) {
      const [dr, dc] = piece.cells[k];
      const i = (r + dr) * this.w + c + dc;
      if (this.kind[i] !== EMPTY) return false; // VOID is never EMPTY
      // a colour dot only accepts a block of its own colour
      if (this.target[i] >= 0 && piece.colors[k] !== this.target[i]) return false;
    }
    return true;
  }

  /** True when the piece would fit here except that it covers at least one bomb (and nothing else is in the way). */
  touchesBomb(piece, r, c) {
    if (r < 0 || c < 0 || r + piece.h > this.h || c + piece.w > this.w) return false;
    let bomb = false;
    for (let k = 0; k < piece.cells.length; k++) {
      const [dr, dc] = piece.cells[k];
      const i = (r + dr) * this.w + c + dc;
      const kd = this.kind[i];
      if (kd === BOMB) { bomb = true; continue; }
      if (kd !== EMPTY) return false;
      if (this.target[i] >= 0 && piece.colors[k] !== this.target[i]) return false;
    }
    return bomb;
  }

  placements(piece) {
    const out = [];
    for (let r = 0; r + piece.h <= this.h; r++)
      for (let c = 0; c + piece.w <= this.w; c++)
        if (this.canPlace(piece, r, c)) out.push([r, c]);
    return out;
  }

  fitsAnywhere(piece) {
    for (let r = 0; r + piece.h <= this.h; r++)
      for (let c = 0; c + piece.w <= this.w; c++)
        if (this.canPlace(piece, r, c)) return true;
    return false;
  }

  /**
   * A line is complete when every PLAYABLE cell in it is occupied (block, stone, ice or
   * thawed patch). VOID cells are ignored. A line must contain at least one clearable cell,
   * so lines with no playable cells, or made only of stone, never clear.
   */
  lineComplete(cells) {
    let clearable = false;
    for (const i of cells) {
      const k = this.kind[i];
      if (k === VOID) continue;
      if (k === EMPTY) return false;
      if (k !== STONE && k !== BOMB) clearable = true;
    }
    return clearable;
  }

  /** Lines through this cell (used by the UI to describe which lines a cell belongs to). */
  playableInRow(r) { return this._rows[r].filter((i) => this.kind[i] !== VOID).length; }
  playableInCol(c) { return this._cols[c].filter((i) => this.kind[i] !== VOID).length; }

  /**
   * Place a piece (assumes canPlace). opts.canCollect(color) can restrict target collection.
   * Returns everything that happened, for scoring, objectives and animation.
   */
  place(piece, r, c, opts = {}) {
    const placed = [];
    const collected = [];
    for (let k = 0; k < piece.cells.length; k++) {
      const [dr, dc] = piece.cells[k];
      const i = (r + dr) * this.w + c + dc;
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
    // Dots already covered by their own colour count as soon as their turn comes
    // (ordered levels), so an early placement is never wasted.
    if (opts.canCollect) {
      for (let changed = true; changed;) {
        changed = false;
        for (let i = 0; i < this.n; i++) {
          const t = this.target[i];
          if (t >= 0 && this.kind[i] === BLOCK && this.color[i] === t && opts.canCollect(t)) {
            collected.push({ i, color: t });
            this.target[i] = -1;
            changed = true;
          }
        }
      }
    }

    const rows = [];
    const cols = [];
    for (let rr = 0; rr < this.h; rr++) if (this.lineComplete(this._rows[rr])) rows.push(rr);
    for (let cc = 0; cc < this.w; cc++) if (this.lineComplete(this._cols[cc])) cols.push(cc);

    // the block colours in each completed line (before anything clears), for colour-line goals
    const lineColors = [];
    const colorsOf = (cells) => { const set = new Set(); for (const i of cells) if (this.kind[i] === BLOCK) set.add(this.color[i]); return [...set]; };
    for (const rr of rows) lineColors.push(colorsOf(this._rows[rr]));
    for (const cc of cols) lineColors.push(colorsOf(this._cols[cc]));

    const hit = new Set();
    for (const rr of rows) for (const i of this._rows[rr]) hit.add(i);
    for (const cc of cols) for (const i of this._cols[cc]) hit.add(i);

    let stoneLines = 0;
    for (const rr of rows) if (this._rows[rr].some((i) => this.kind[i] === STONE)) stoneLines++;
    for (const cc of cols) if (this._cols[cc].some((i) => this.kind[i] === STONE)) stoneLines++;

    const cleared = [];
    const thawed = [];
    const removed = [];
    // each cell is hit once per placement, even where a row and a column cross
    for (const i of hit) {
      const k = this.kind[i];
      if (k === BLOCK) { cleared.push({ i, color: this.color[i] }); this.kind[i] = EMPTY; this.color[i] = -1; }
      else if (k === ICE) { thawed.push(i); this.kind[i] = THAWED; }
      else if (k === THAWED) { removed.push(i); this.kind[i] = EMPTY; }
    }
    return { placed, collected, rows, cols, lines: rows.length + cols.length, cleared, thawed, removed, stoneLines, lineColors };
  }

  count(kind) {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.kind[i] === kind) n++;
    return n;
  }

  targetsLeft(color = null) {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.target[i] >= 0 && (color == null || this.target[i] === color)) n++;
    return n;
  }

  /** Occupied playable cells (blocks and obstacles). */
  filled() {
    let n = 0;
    for (let i = 0; i < this.n; i++) { const k = this.kind[i]; if (k !== EMPTY && k !== VOID) n++; }
    return n;
  }

  /** Clearable content left (blocks, ice, thawed): used for the clean-sweep bonus. */
  clearableLeft() {
    let n = 0;
    for (let i = 0; i < this.n; i++) { const k = this.kind[i]; if (k === BLOCK || k === ICE || k === THAWED) n++; }
    return n;
  }

  /** Shape mask as rows of '.' (playable) and '-' (void). */
  shapeRows() {
    const out = [];
    for (let r = 0; r < this.h; r++) {
      let s = '';
      for (let c = 0; c < this.w; c++) s += this.kind[r * this.w + c] === VOID ? '-' : '.';
      out.push(s);
    }
    return out;
  }

  /**
   * Morph to a new shape (Endless stages). The old board is centred on the new one;
   * blocks that land outside the new shape are removed and reported.
   */
  morph(shapeRows) {
    const nb = boardFromRows(shapeRows);
    const dr = Math.floor((nb.h - this.h) / 2);
    const dc = Math.floor((nb.w - this.w) / 2);
    const lost = [];
    for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) {
      const i = r * this.w + c;
      if (this.kind[i] !== BLOCK) continue;
      const nr = r + dr, nc = c + dc;
      const inside = nr >= 0 && nc >= 0 && nr < nb.h && nc < nb.w && nb.kind[nr * nb.w + nc] === EMPTY;
      if (inside) { const j = nr * nb.w + nc; nb.kind[j] = BLOCK; nb.color[j] = this.color[i]; }
      else lost.push({ i, color: this.color[i] });
    }
    // never leave a complete line behind after a morph
    for (let rr = 0; rr < nb.h; rr++) if (nb.lineComplete(nb._rows[rr])) for (const i of nb._rows[rr]) if (nb.kind[i] === BLOCK) { nb.kind[i] = EMPTY; nb.color[i] = -1; }
    for (let cc = 0; cc < nb.w; cc++) if (nb.lineComplete(nb._cols[cc])) for (const i of nb._cols[cc]) if (nb.kind[i] === BLOCK) { nb.kind[i] = EMPTY; nb.color[i] = -1; }
    return { board: nb, lost };
  }
}

/**
 * Build a board from rows of characters (all rows the same length).
 *   -  outside the board (void)       .  empty playable cell
 *   #  stone      *  frozen patch     x / 1-6  filled block (colour 0-5)
 *   r y b g p o   colour target on an empty playable cell
 */
export function boardFromRows(rows) {
  if (!rows || !rows.length) throw new Error('Board needs rows');
  const h = rows.length;
  const w = rows[0].length;
  if (w > MAX_DIM || h > MAX_DIM) throw new Error(`Board too big (${w}×${h})`);
  const b = new Board(w, h);
  const letters = { r: 0, y: 1, b: 2, g: 3, p: 4, o: 5 };
  rows.forEach((row, r) => {
    if (row.length !== w) throw new Error(`Row ${r} "${row}" must have ${w} cells`);
    for (let c = 0; c < w; c++) {
      const ch = row[c];
      const i = r * w + c;
      if (ch === '.') continue;
      if (ch === '-') b.kind[i] = VOID;
      else if (ch === '#') b.kind[i] = STONE;
      else if (ch === '@') b.kind[i] = BOMB;
      else if (ch === '*') b.kind[i] = ICE;
      else if (ch === 'x') { b.kind[i] = BLOCK; b.color[i] = (r * 3 + c * 5) % 6; }
      else if (ch >= '1' && ch <= '6') { b.kind[i] = BLOCK; b.color[i] = Number(ch) - 1; }
      else if (ch in letters) b.target[i] = letters[ch];
      else throw new Error(`Unknown board char "${ch}"`);
    }
  });
  return b;
}
