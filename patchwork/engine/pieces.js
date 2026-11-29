// Polyomino piece library. Cells are [row, col] pairs in the base orientation.

export const COLORS = ['coral', 'butter', 'sky', 'mint', 'lavender', 'peach'];
export const COLOR_LETTERS = { r: 0, y: 1, b: 2, g: 3, p: 4, o: 5 };
export const LETTER_OF = ['r', 'y', 'b', 'g', 'p', 'o'];

export const SHAPES = {
  '1':  { label: 'Dot',            cells: [[0, 0]] },
  I2:   { label: 'Two line',       cells: [[0, 0], [0, 1]] },
  I3:   { label: 'Three line',     cells: [[0, 0], [0, 1], [0, 2]] },
  I4:   { label: 'Four line',      cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  I5:   { label: 'Five line',      cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] },
  L3:   { label: 'Small L',        cells: [[0, 0], [1, 0], [1, 1]] },
  L4:   { label: 'L',              cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  J4:   { label: 'Reverse L',      cells: [[0, 1], [1, 1], [2, 1], [2, 0]] },
  L5:   { label: 'Large L',        cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  J5:   { label: 'Large reverse L', cells: [[0, 2], [1, 2], [2, 2], [2, 1], [2, 0]] },
  T:    { label: 'T',              cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  T5:   { label: 'Tall T',         cells: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]] },
  O:    { label: 'Square',         cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  O3:   { label: 'Big square',     cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]] },
  R23:  { label: 'Slab',           cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
  S:    { label: 'Zigzag',         cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
  Z:    { label: 'Reverse zigzag', cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
  P:    { label: 'Plus',           cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]] },
  U:    { label: 'Cup',            cells: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]] },
  W:    { label: 'Stairs',         cells: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]] },
};

export const SHAPE_NAMES = Object.keys(SHAPES);

let uid = 1;

function normalize(cells) {
  let minR = Infinity, minC = Infinity;
  for (const [r, c] of cells) { if (r < minR) minR = r; if (c < minC) minC = c; }
  return cells.map(([r, c]) => [r - minR, c - minC]);
}

function dims(cells) {
  let h = 0, w = 0;
  for (const [r, c] of cells) { if (r + 1 > h) h = r + 1; if (c + 1 > w) w = c + 1; }
  return { h, w };
}

// Rotate 90° clockwise, keeping cell order (so per-cell colours follow their cells).
export function rotateCells(cells) {
  const { h } = dims(cells);
  return normalize(cells.map(([r, c]) => [c, h - 1 - r]));
}

export function cellsFor(name, rot = 0) {
  const shape = SHAPES[name];
  if (!shape) throw new Error(`Unknown piece shape "${name}"`);
  let cells = shape.cells.map((x) => x.slice());
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) cells = rotateCells(cells);
  return cells;
}

// Distinct orientations (used by the solver/hints to avoid duplicate work).
export function uniqueRotations(piece) {
  const out = [];
  const seen = new Set();
  let cells = piece.baseCells;
  for (let r = 0; r < 4; r++) {
    const key = cells.map(([a, b]) => a + ',' + b).sort().join(';') + '|' + piece.colors.join('');
    // colours matter only when cells have different colours
    if (!seen.has(key)) { seen.add(key); out.push(r); }
    cells = rotateCells(cells);
  }
  return out;
}

/**
 * Create a piece instance.
 * colors: number (single colour) or array of per-cell colour indices.
 */
export function makePiece(name, { rot = 0, colors = 0, canRotate = true } = {}) {
  const shape = SHAPES[name];
  if (!shape) throw new Error(`Unknown piece shape "${name}"`);
  const n = shape.cells.length;
  const cols = Array.isArray(colors)
    ? Array.from({ length: n }, (_, i) => colors[i % colors.length])
    : Array(n).fill(colors);
  const piece = {
    id: uid++,
    name,
    baseCells: shape.cells.map((x) => x.slice()),
    colors: cols,
    rot: 0,
    cells: null,
    h: 0,
    w: 0,
    canRotate,
  };
  setRotation(piece, rot);
  return piece;
}

export function setRotation(piece, rot) {
  piece.rot = ((rot % 4) + 4) % 4;
  let cells = piece.baseCells.map((x) => x.slice());
  for (let i = 0; i < piece.rot; i++) cells = rotateCells(cells);
  piece.cells = cells;
  const d = dims(cells);
  piece.h = d.h;
  piece.w = d.w;
  return piece;
}

export function rotatePiece(piece) {
  if (!piece.canRotate) return piece;
  return setRotation(piece, piece.rot + 1);
}

export function clonePiece(p) {
  return { ...p, baseCells: p.baseCells.map((x) => x.slice()), colors: p.colors.slice(), cells: p.cells.map((x) => x.slice()) };
}

export function isMultiColor(p) {
  return p.colors.some((c) => c !== p.colors[0]);
}

/**
 * Parse a level piece token: NAME[/rot][:colours]
 *   "I3"        three line, default colour
 *   "I3/1"      rotated once (vertical)
 *   "O:r"       coral square
 *   "I3:rby"    multi-colour, per cell
 */
export function parsePieceToken(token, { defaultColor = null, rng = null, colorPool = null, canRotate = true } = {}) {
  const m = /^([A-Z0-9]+)(?:\/(\d))?(?::([a-z]+))?$/.exec(token);
  if (!m) throw new Error(`Bad piece token "${token}"`);
  const [, name, rotStr, colStr] = m;
  let colors;
  if (colStr) colors = colStr.split('').map((ch) => {
    if (!(ch in COLOR_LETTERS)) throw new Error(`Bad colour "${ch}" in ${token}`);
    return COLOR_LETTERS[ch];
  });
  else if (defaultColor != null) colors = defaultColor;
  else if (colorPool && rng) colors = colorPool[rng.int(colorPool.length)];
  else colors = SHAPE_NAMES.indexOf(name) % COLORS.length;
  if (Array.isArray(colors) && colors.length === 1) colors = colors[0];
  return makePiece(name, { rot: rotStr ? Number(rotStr) : 0, colors, canRotate });
}
