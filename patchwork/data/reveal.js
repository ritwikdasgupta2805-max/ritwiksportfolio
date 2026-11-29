// Artwork reveal: the 12×12 picture sits behind the 8×8 board. Clearing a board line
// reveals the picture patches underneath it. Masks are 144-char strings of '0'/'1'.

export const ART_N = 12;
export const PATCHES = ART_N * ART_N;
const BOARD = 8;

export const emptyMask = () => '0'.repeat(PATCHES);
export const fullMask = () => '1'.repeat(PATCHES);
export const countMask = (m) => { let n = 0; for (let i = 0; i < m.length; i++) if (m[i] === '1') n++; return n; };

function span(k) {
  const a = Math.floor((k * ART_N) / BOARD);
  const b = Math.ceil(((k + 1) * ART_N) / BOARD) - 1;
  const out = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

/** Picture patch indices lying under the given cleared rows and columns. */
export function patchesUnder(rows, cols) {
  const set = new Set();
  for (const r of rows) for (const ar of span(r)) for (let c = 0; c < ART_N; c++) set.add(ar * ART_N + c);
  for (const c of cols) for (const ac of span(c)) for (let r = 0; r < ART_N; r++) set.add(r * ART_N + ac);
  return [...set];
}

/** Add patches to a mask. Returns { mask, added: [indices] }. */
export function reveal(mask, indices) {
  const arr = mask.split('');
  const added = [];
  for (const i of indices) if (arr[i] === '0') { arr[i] = '1'; added.push(i); }
  return { mask: arr.join(''), added };
}

/** Reveal more patches (in a stable scattered order) until `target` are showing. */
export function fillTo(mask, target, order) {
  const arr = mask.split('');
  let n = countMask(mask);
  const added = [];
  for (const i of order) {
    if (n >= target) break;
    if (arr[i] === '0') { arr[i] = '1'; added.push(i); n++; }
  }
  return { mask: arr.join(''), added };
}

/**
 * Lines in Endless/Daily reveal the Endless Quilt. Each line uncovers the patches under it;
 * if they are already showing, it uncovers one new patch elsewhere so every line counts.
 */
export function revealForLines(mask, rows, cols, order) {
  let { mask: m, added } = reveal(mask, patchesUnder(rows, cols));
  const lines = rows.length + cols.length;
  if (lines && added.length < lines) {
    const extra = fillTo(m, countMask(m) + (lines - added.length), order);
    m = extra.mask; added = added.concat(extra.added);
  }
  return { mask: m, added };
}

// Colour themes, unlocked by completing all six artworks of a world.
export const THEMES = [
  { id: 'blip', name: 'BLIP Blue', stage: '#3b6cf6', star: '#2f5de0', world: -1 },
  { id: 'garden', name: 'Garden', stage: '#2fae6b', star: '#26965b', world: 0 },
  { id: 'ocean', name: 'Ocean', stage: '#159fc2', star: '#1088a6', world: 1 },
  { id: 'candy', name: 'Candy', stage: '#ff6fae', star: '#ec5397', world: 2 },
  { id: 'autumn', name: 'Autumn', stage: '#f0892a', star: '#d9741a', world: 3 },
  { id: 'dream', name: 'Dream', stage: '#7a5cf0', star: '#6747dc', world: 4 },
];
