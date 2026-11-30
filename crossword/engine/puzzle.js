// Crossword model. Pure logic, no DOM: turns stored puzzle data into cells and entries.
//
// Stored puzzle shape (see data/ and README):
//   { id, difficulty, theme?, width, height,
//     grid: ['CAT#', ...]            one string per row, '#' = black cell, A–Z = solution letter
//     entries: [{ n, d: 'A'|'D', r, c, a: 'ANSWER', clue }] }

export const BLOCK = '#';
export const DIRS = { A: [0, 1], D: [1, 0] };

/** Every maximal run of 2+ white cells, numbered in standard crossword order. */
export function deriveRuns(grid) {
  const h = grid.length, w = grid[0].length;
  const white = (r, c) => r >= 0 && c >= 0 && r < h && c < w && grid[r][c] !== BLOCK;
  const runs = [];
  let n = 0;
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (!white(r, c)) continue;
      const startsA = !white(r, c - 1) && white(r, c + 1);
      const startsD = !white(r - 1, c) && white(r + 1, c);
      if (!startsA && !startsD) continue;
      n++;
      for (const [d, ok] of [['A', startsA], ['D', startsD]]) {
        if (!ok) continue;
        const [dr, dc] = DIRS[d];
        let len = 0, word = '';
        while (white(r + dr * len, c + dc * len)) { word += grid[r + dr * len][c + dc * len]; len++; }
        runs.push({ n, d, r, c, len, word });
      }
    }
  }
  return runs;
}

/** Build the playable model for a puzzle. Assumes the puzzle has passed validation. */
export function buildModel(p) {
  const w = p.width, h = p.height;
  const cells = [];
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const ch = p.grid[r][c];
      cells.push({ i: r * w + c, r, c, block: ch === BLOCK, solution: ch === BLOCK ? '' : ch, number: 0, A: -1, D: -1 });
    }
  }
  // order: all across by number, then all down by number
  const sorted = [...p.entries].sort((x, y) => (x.d === y.d ? x.n - y.n : x.d === 'A' ? -1 : 1));
  const entries = sorted.map((e, k) => {
    const [dr, dc] = DIRS[e.d];
    const idx = [];
    for (let j = 0; j < e.a.length; j++) idx.push((e.r + dr * j) * w + (e.c + dc * j));
    idx.forEach((ci) => { cells[ci][e.d] = k; });
    cells[idx[0]].number = e.n;
    return { k, id: `${e.n}${e.d}`, n: e.n, d: e.d, r: e.r, c: e.c, answer: e.a, clue: e.clue, cells: idx };
  });
  return { id: p.id, w, h, cells, entries, difficulty: p.difficulty, theme: p.theme || null, white: cells.filter((c) => !c.block).length };
}
