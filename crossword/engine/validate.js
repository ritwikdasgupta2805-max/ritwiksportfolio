// Puzzle validation. Runs in Node (tools/validate.mjs, tests) and can run in the browser.
import { BLOCK, DIRS, deriveRuns } from './puzzle.js?v=mx34fsq7';

export const DIFFICULTIES = ['beginner', 'easy', 'medium', 'medium-hard', 'hard', 'expert'];

/** True when the clue gives the answer away (contains it, or a long part of it). */
export function clueGivesAway(answer, clue) {
  const a = answer.toLowerCase();
  return (clue.toLowerCase().match(/[a-z]+/g) || []).some((t) => t === a || (a.length >= 4 && t.includes(a)) || (t.length >= 4 && a.includes(t)));
}

/** Returns a list of problems; an empty list means the puzzle is valid. */
export function validatePuzzle(p) {
  const errs = [];
  const fail = (m) => errs.push(`${p && p.id ? p.id : '?'}: ${m}`);
  if (!p || typeof p !== 'object') return ['not an object'];
  if (typeof p.id !== 'string' || !p.id) fail('missing id');
  if (!DIFFICULTIES.includes(p.difficulty)) fail(`bad difficulty "${p.difficulty}"`);
  const { width: w, height: h, grid, entries } = p;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 3 || h < 3 || w > 15 || h > 15) { fail('bad dimensions'); return errs; }
  if (!Array.isArray(grid) || grid.length !== h) { fail('grid row count does not match height'); return errs; }
  for (const [r, row] of grid.entries()) {
    if (typeof row !== 'string' || row.length !== w) fail(`row ${r} has the wrong length`);
    else if (!/^[A-Z#]+$/.test(row)) fail(`row ${r} has characters other than A–Z and #`);
  }
  if (errs.length) return errs;
  if (!Array.isArray(entries) || !entries.length) { fail('no entries'); return errs; }

  // 1. every entry is well-formed and fits its grid positions
  const seen = new Set(), answers = new Set(), clues = new Set();
  for (const e of entries) {
    const tag = `${e.n}${e.d}`;
    if (!Number.isInteger(e.n) || e.n < 1) fail(`entry with bad number ${e.n}`);
    if (e.d !== 'A' && e.d !== 'D') { fail(`${tag} has a bad direction`); continue; }
    if (seen.has(tag)) fail(`duplicate entry ${tag}`);
    seen.add(tag);
    if (typeof e.a !== 'string' || !/^[A-Z]{2,}$/.test(e.a)) { fail(`${tag} has a malformed answer`); continue; }
    if (answers.has(e.a)) fail(`answer ${e.a} appears twice`);
    answers.add(e.a);
    if (typeof e.clue !== 'string' || e.clue.trim().length < 2) fail(`${tag} has no clue`);
    else {
      if (clueGivesAway(e.a, e.clue)) fail(`${tag} clue gives away ${e.a}`);
      if (clues.has(e.clue)) fail(`clue "${e.clue}" used twice`);
      clues.add(e.clue);
    }
    const [dr, dc] = DIRS[e.d];
    for (let j = 0; j < e.a.length; j++) {
      const r = e.r + dr * j, c = e.c + dc * j;
      if (r < 0 || c < 0 || r >= h || c >= w) { fail(`${tag} runs off the grid`); break; }
      if (grid[r][c] !== e.a[j]) { fail(`${tag} letter ${j + 1} disagrees with the grid (${grid[r][c]} vs ${e.a[j]})`); break; }
    }
  }

  // 2. the entries are exactly the grid's runs, with standard numbering. This also proves that
  //    crossing letters agree (both entries read the same grid cell) and that there are no
  //    unclued words.
  const runs = deriveRuns(grid);
  const byTag = new Map(entries.map((e) => [`${e.n}${e.d}`, e]));
  for (const run of runs) {
    const e = byTag.get(`${run.n}${run.d}`);
    if (!e) fail(`unclued word ${run.word} at ${run.n}${run.d}`);
    else if (e.r !== run.r || e.c !== run.c || e.a !== run.word) fail(`${run.n}${run.d} does not match the grid (expected ${run.word} at r${run.r} c${run.c})`);
  }
  if (runs.length !== entries.length) fail(`grid has ${runs.length} words but ${entries.length} entries`);

  // 3. no isolated letters: every white cell belongs to at least one word
  const covered = new Set();
  for (const run of runs) {
    const [dr, dc] = DIRS[run.d];
    for (let j = 0; j < run.len; j++) covered.add((run.r + dr * j) * w + run.c + dc * j);
  }
  let whiteCount = 0, first = -1;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (grid[r][c] === BLOCK) continue;
    whiteCount++;
    if (first < 0) first = r * w + c;
    if (!covered.has(r * w + c)) fail(`isolated letter at r${r} c${c}`);
  }

  // 4. the grid is one connected piece
  if (first >= 0) {
    const stack = [first], vis = new Set([first]);
    while (stack.length) {
      const i = stack.pop(), r = Math.floor(i / w), c = i % w;
      for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        if (nr < 0 || nc < 0 || nr >= h || nc >= w || grid[nr][nc] === BLOCK) continue;
        const j = nr * w + nc;
        if (!vis.has(j)) { vis.add(j); stack.push(j); }
      }
    }
    if (vis.size !== whiteCount) fail('grid is not connected');
  }
  return errs;
}

/** Validate a whole pack plus library-wide rules (unique ids, no repeated puzzles). */
export function validateLibrary(packs) {
  const errs = [], ids = new Set(), grids = new Map();
  for (const [name, list] of Object.entries(packs)) {
    if (!Array.isArray(list) || !list.length) { errs.push(`${name}: empty pack`); continue; }
    for (const p of list) {
      errs.push(...validatePuzzle(p));
      if (ids.has(p.id)) errs.push(`${p.id}: duplicate id`);
      ids.add(p.id);
      const key = (p.grid || []).join('/');
      if (grids.has(key)) errs.push(`${p.id}: same grid as ${grids.get(key)}`);
      grids.set(key, p.id);
    }
  }
  return errs;
}
