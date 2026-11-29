// Board silhouettes.  '.' = playable cell, '-' = outside the board.
// Levels start from one of these and add obstacles/targets/blocks with `build`.

export const SHAPES = {
  small:     { name: 'Small square', rows: ['......', '......', '......', '......', '......', '......'] },
  square:    { name: 'Square', rows: ['........', '........', '........', '........', '........', '........', '........', '........'] },
  wide:      { name: 'Wide', rows: ['.........', '.........', '.........', '.........', '.........'] },
  tall:      { name: 'Tall', rows: ['.....', '.....', '.....', '.....', '.....', '.....', '.....', '.....', '.....'] },
  diamond:   { name: 'Diamond', rows: ['---...---', '--.....--', '-.......-', '.........', '.........', '-.......-', '--.....--', '---...---'] },
  octagon:   { name: 'Octagon', rows: ['--....--', '-......-', '........', '........', '........', '........', '-......-', '--....--'] },
  cross:     { name: 'Cross', rows: ['---...---', '---...---', '---...---', '.........', '.........', '.........', '---...---', '---...---', '---...---'] },
  plus:      { name: 'Plus', rows: ['--....--', '--....--', '........', '........', '........', '........', '--....--', '--....--'] },
  heart:     { name: 'Heart', rows: ['-...-...-', '.........', '.........', '-.......-', '--.....--', '---...---'] },
  hourglass: { name: 'Hourglass', rows: ['........', '-......-', '--....--', '---..---', '---..---', '--....--', '-......-', '........'] },
  stairs:    { name: 'Staircase', rows: ['...-----', '....----', '.....---', '-.....--', '--.....-', '---.....', '----....', '-----...'] },
  ring:      { name: 'Ring', rows: ['........', '........', '..----..', '..----..', '..----..', '..----..', '........', '........'] },
  tee:       { name: 'T-shape', rows: ['.........', '.........', '.........', '---...---', '---...---', '---...---', '---...---', '---...---'] },
  ell:       { name: 'L-shape', rows: ['....----', '....----', '....----', '....----', '........', '........', '........', '........'] },
  arrow:     { name: 'Arrow', rows: ['---..---', '--....--', '-......-', '........', '........', '--....--', '--....--', '--....--'] },
  star:      { name: 'Star', rows: ['---...---', '---...---', '.........', '-.......-', '-.......-', '.........', '---...---', '---...---'] },
  zigzag:    { name: 'Zigzag', rows: ['....----', '....----', '--....--', '--....--', '----....', '----....'] },
  corridors: { name: 'Corridors', rows: ['........', '.--..--.', '.--..--.', '........', '........', '.--..--.', '.--..--.', '........'] },
  islands:   { name: 'Islands', rows: ['...-...', '...-...', '...-...', '-------', '...-...', '...-...', '...-...'] },
  bridge:    { name: 'Twin rooms', rows: ['....--....', '....--....', '..........', '..........', '....--....', '....--....'] },
  blob:      { name: 'Blob', rows: ['...-----', '......--', '........', '-.......', '-.......', '--......', '--....--', '---..---'] },
  frame:     { name: 'Frame', rows: ['.........', '.........', '..-----..', '..-----..', '..-----..', '.........', '.........'] },
  steps:     { name: 'Steps', rows: ['......---', '......---', '...------', '...------', '.........', '.........'] },
  moon:      { name: 'Crescent', rows: ['---.....', '--......', '-...----', '-..-----', '-..-----', '-...----', '--......', '---.....'] },
  comb:      { name: 'Comb', rows: ['.........', '.........', '.-.-.-.-.', '.-.-.-.-.', '.........'] },
  checker:   { name: 'Checker rooms', rows: ['...---...', '...---...', '...---...', '---...---', '---...---', '---...---', '...---...', '...---...', '...---...'] },
  pinwheel:  { name: 'Pinwheel', rows: ['....----', '....----', '--......', '--......', '......--', '......--', '----....', '----....'] },
};

/**
 * Copy a shape and drop things onto it.
 * marks: { '#': [[r,c],…], '*': […], 'x': […], 'r': […], … } — any board char.
 * Throws if a mark lands outside the board, so level typos fail fast.
 */
export function build(shapeKey, marks = {}) {
  const shape = SHAPES[shapeKey];
  if (!shape) throw new Error(`Unknown shape ${shapeKey}`);
  const grid = shape.rows.map((r) => r.split(''));
  for (const [ch, cells] of Object.entries(marks)) {
    for (const [r, c] of cells) {
      if (!grid[r] || grid[r][c] === undefined) throw new Error(`${shapeKey}: mark ${ch} at ${r},${c} is off the grid`);
      if (grid[r][c] === '-') throw new Error(`${shapeKey}: mark ${ch} at ${r},${c} is outside the board`);
      grid[r][c] = ch;
    }
  }
  return grid.map((r) => r.join(''));
}

/** Fill whole rows/cols of a shape except chosen gaps (handy for set-up lines). */
export function rowCellsOf(shapeKey, r) {
  return SHAPES[shapeKey].rows[r].split('').map((ch, c) => (ch === '.' ? [r, c] : null)).filter(Boolean);
}
export function colCellsOf(shapeKey, c) {
  return SHAPES[shapeKey].rows.map((row, r) => (row[c] === '.' ? [r, c] : null)).filter(Boolean);
}

// Endless mode moves through these shapes as the score climbs.
export const ENDLESS_STAGES = [
  { at: 0, shape: 'square' },
  { at: 400, shape: 'octagon' },
  { at: 1000, shape: 'plus' },
  { at: 1800, shape: 'ring' },
  { at: 2800, shape: 'hourglass' },
  { at: 4000, shape: 'corridors' },
  { at: 5500, shape: 'star' },
  { at: 7500, shape: 'diamond' },
];

export function endlessStageFor(score) {
  let s = 0;
  for (let i = 0; i < ENDLESS_STAGES.length; i++) if (score >= ENDLESS_STAGES[i].at) s = i;
  return s;
}

// Daily challenge boards (picked by date).
export const DAILY_SHAPES = ['octagon', 'plus', 'ring', 'hourglass', 'heart', 'star', 'corridors', 'bridge', 'diamond', 'arrow', 'frame', 'blob'];
