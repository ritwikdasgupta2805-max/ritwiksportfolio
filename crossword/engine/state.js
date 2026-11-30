// Game state for one puzzle: letters, selection, navigation, word checks and hints.
// Pure logic with no DOM, so it is fully testable in Node.

export const HINTS_PER_PUZZLE = 3;
// Check word and Reveal letter use the puzzle's hint points. Reveal word costs no points: the game
// only offers it after a rewarded ad (see components/rewards.js).
export const HINT_COST = { letter: 1, check: 1, word: 0 };

export function createGame(model, saved = null, { givens = [] } = {}) {
  const n = model.cells.length;
  const fills = Array(n).fill('');
  const locked = new Uint8Array(n);   // revealed or confirmed-correct cells can't be edited
  const revealed = new Uint8Array(n); // cells shown by a hint (for styling)
  let hintsLeft = HINTS_PER_PUZZLE, hintsUsed = 0, elapsed = 0, solved = false;
  const firstWhite = model.cells.find((c) => !c.block).i;
  let sel = { cell: model.entries[0] ? model.entries[0].cells[0] : firstWhite, dir: model.entries[0] ? model.entries[0].d : 'A' };

  if (saved) {
    const f = saved.fills || '';
    for (let i = 0; i < n; i++) {
      const ch = f[i];
      if (ch && ch !== '.' && ch !== '#' && !model.cells[i].block) fills[i] = ch;
    }
    const lk = saved.locked || '', rv = saved.revealed || '';
    for (let i = 0; i < n; i++) { locked[i] = lk[i] === '1' ? 1 : 0; revealed[i] = rv[i] === '1' ? 1 : 0; }
    if (Number.isFinite(saved.hintsLeft)) hintsLeft = Math.max(0, Math.min(HINTS_PER_PUZZLE, saved.hintsLeft));
    if (Number.isFinite(saved.hintsUsed)) hintsUsed = saved.hintsUsed;
    if (Number.isFinite(saved.elapsed)) elapsed = saved.elapsed;
    if (saved.sel && model.cells[saved.sel.cell] && !model.cells[saved.sel.cell].block) sel = { ...saved.sel };
    solved = !!saved.solved;
  }

  const cellAt = (i) => model.cells[i];
  const entryOf = (i, d) => { const k = cellAt(i)[d]; return k >= 0 ? model.entries[k] : null; };
  const current = () => entryOf(sel.cell, sel.dir) || entryOf(sel.cell, sel.dir === 'A' ? 'D' : 'A');
  const isFilled = (e) => e.cells.every((i) => fills[i]);
  const isCorrect = (e) => e.cells.every((i) => fills[i] === cellAt(i).solution);
  const checkSolved = () => model.cells.every((c) => c.block || fills[c.i] === c.solution);
  if (!entryOf(sel.cell, sel.dir)) sel.dir = sel.dir === 'A' ? 'D' : 'A';

  // starter letters are always shown and can't be changed
  const given = new Uint8Array(n);
  for (const i of givens) {
    if (!model.cells[i] || model.cells[i].block) continue;
    given[i] = 1; locked[i] = 1; fills[i] = model.cells[i].solution;
  }
  // a word that the starter letters (plus saved progress) already complete counts as solved
  for (const e of model.entries) if (e.cells.every((i) => fills[i] === model.cells[i].solution)) e.cells.forEach((i) => { locked[i] = 1; });
  if (!saved && givens.length) {
    const first = model.entries.find((e) => e.cells.some((i) => !locked[i]));
    if (first) sel = { cell: first.cells.find((i) => !locked[i]), dir: first.d };
  }

  function setSel(cell, dir) {
    sel = { cell, dir };
    if (!entryOf(cell, dir)) sel.dir = dir === 'A' ? 'D' : 'A';
  }

  // After a letter changes, look at the words through that cell: lock correct ones, report wrong ones.
  function evaluateAt(i) {
    const correct = [], wrong = [];
    for (const d of ['A', 'D']) {
      const e = entryOf(i, d);
      if (!e || !isFilled(e)) continue;
      if (isCorrect(e)) {
        const already = e.cells.every((ci) => locked[ci]);
        e.cells.forEach((ci) => { locked[ci] = 1; });
        if (!already) correct.push(e.k);
      } else wrong.push(e.k);
    }
    return { correct, wrong };
  }

  function finish(res) {
    if (!solved && checkSolved()) { solved = true; res.solved = true; }
    return res;
  }

  const firstEmpty = (e) => e.cells.find((i) => !fills[i] && !locked[i]);

  /** The next entry (in clue order, wrapping) that still has an empty cell, or null. */
  function nextOpenEntry(fromK, step = 1) {
    const m = model.entries.length;
    for (let s = 1; s <= m; s++) {
      const e = model.entries[(((fromK + s * step) % m) + m) % m];
      if (firstEmpty(e) !== undefined) return e;
    }
    return null;
  }

  return {
    model,
    get fills() { return fills; },
    get sel() { return sel; },
    get solved() { return solved; },
    get hintsLeft() { return hintsLeft; },
    get hintsUsed() { return hintsUsed; },
    get elapsed() { return elapsed; },
    set elapsed(v) { elapsed = v; },
    isLocked: (i) => !!locked[i],
    isGiven: (i) => !!given[i],
    /** Shown as "confirmed" (green): locked by the player's own work or inside a finished word. */
    isConfirmed: (i) => !!locked[i] && (!given[i] || ['A', 'D'].some((d) => { const e = entryOf(i, d); return e && e.cells.every((ci) => locked[ci]); })),
    isRevealed: (i) => !!revealed[i],
    current,
    entryOf,
    isFilled,
    isCorrect,

    /** Tap a cell: select its word; tapping the selected cell again flips direction. */
    tap(i) {
      const c = cellAt(i);
      if (!c || c.block) return false;
      if (i === sel.cell) {
        const other = sel.dir === 'A' ? 'D' : 'A';
        if (entryOf(i, other)) sel = { cell: i, dir: other };
      } else setSel(i, sel.dir);
      return true;
    },

    toggleDir() { const other = sel.dir === 'A' ? 'D' : 'A'; if (entryOf(sel.cell, other)) sel = { cell: sel.cell, dir: other }; },

    /** Jump to a word (clue tap). Lands on its first empty cell. */
    selectEntry(k) {
      const e = model.entries[k];
      if (!e) return;
      const f = firstEmpty(e);
      sel = { cell: f !== undefined ? f : e.cells[0], dir: e.d };
    },

    nextEntry(step = 1) {
      const cur = current();
      const m = model.entries.length;
      const open = solved ? null : nextOpenEntry(cur.k, step);
      this.selectEntry(open ? open.k : (((cur.k + step) % m) + m) % m);
    },

    /** Type a letter into the selected cell and advance. */
    input(letter) {
      if (solved) return { changed: false };
      const ch = String(letter).toUpperCase();
      if (!/^[A-Z]$/.test(ch)) return { changed: false };
      const e = current();
      let i = sel.cell;
      if (locked[i]) {
        // typing on a locked cell moves on to the next editable one in the word
        const nxt = e.cells.slice(e.cells.indexOf(i)).find((ci) => !locked[ci]);
        if (nxt === undefined) { this.nextEntry(); return { changed: false, moved: true }; }
        i = nxt;
      }
      fills[i] = ch;
      const res = { changed: true, cell: i, ...evaluateAt(i) };
      // advance: next empty cell later in this word, then any empty cell in it, else the next open word
      const pos = e.cells.indexOf(i);
      const later = e.cells.slice(pos + 1).find((ci) => !fills[ci] && !locked[ci]);
      const anyEmpty = firstEmpty(e);
      const nextEditable = e.cells.slice(pos + 1).find((ci) => !locked[ci]);
      if (later !== undefined) sel = { cell: later, dir: e.d };           // keep filling this word
      else if (anyEmpty !== undefined) sel = { cell: anyEmpty, dir: e.d }; // go back for a gap
      else if (res.wrong.includes(e.k)) {                                  // full but wrong: stay to fix it
        if (nextEditable !== undefined) sel = { cell: nextEditable, dir: e.d };
      } else {                                                             // done: on to the next open word
        const open = nextOpenEntry(e.k);
        if (open) this.selectEntry(open.k);
      }
      return finish(res);
    },

    /** Delete: clear this cell, or step back and clear the previous one. */
    backspace() {
      if (solved) return { changed: false };
      const e = current();
      const i = sel.cell;
      if (fills[i] && !locked[i]) { fills[i] = ''; return { changed: true, cell: i }; }
      const pos = e.cells.indexOf(i);
      for (let p = pos - 1; p >= 0; p--) {
        const ci = e.cells[p];
        if (locked[ci]) continue;
        sel = { cell: ci, dir: e.d };
        const had = !!fills[ci];
        fills[ci] = '';
        return { changed: had, cell: ci };
      }
      // at the start of the word: go to the end of the previous word
      const m = model.entries.length;
      const prev = model.entries[(e.k - 1 + m) % m];
      const target = [...prev.cells].reverse().find((ci) => !locked[ci]) ?? prev.cells[prev.cells.length - 1];
      sel = { cell: target, dir: prev.d };
      return { changed: false, moved: true };
    },

    /** Arrow keys. Moving along the current direction steps; across it switches direction first. */
    move(dr, dc) {
      const dir = dr !== 0 ? 'D' : 'A';
      if (dir !== sel.dir && entryOf(sel.cell, dir)) { sel = { cell: sel.cell, dir }; return; }
      let { r, c } = cellAt(sel.cell);
      for (;;) {
        r += dr; c += dc;
        if (r < 0 || c < 0 || r >= model.h || c >= model.w) return;
        const cell = model.cells[r * model.w + c];
        if (!cell.block) { setSel(cell.i, dir); return; }
      }
    },

    /** Hints. Each returns null if it can't be used, otherwise what happened. */
    canHint(kind) { return !solved && hintsLeft >= HINT_COST[kind]; },

    /** Extra hints (e.g. a future rewarded hint). */
    grantHints(n = 1) { hintsLeft += n; },

    revealLetter() {
      if (!this.canHint('letter')) return null;
      const e = current();
      let i = sel.cell;
      if (locked[i] || fills[i] === cellAt(i).solution) {
        i = e.cells.find((ci) => !locked[ci] && fills[ci] !== cellAt(ci).solution);
        if (i === undefined) return null;
      }
      fills[i] = cellAt(i).solution; locked[i] = 1; revealed[i] = 1;
      hintsLeft -= HINT_COST.letter; hintsUsed++;
      const res = { cells: [i], ...evaluateAt(i) };
      const nxt = e.cells.find((ci) => !fills[ci] && !locked[ci]);
      if (nxt !== undefined) sel = { cell: nxt, dir: e.d };
      return finish(res);
    },

    revealWord() {
      if (!this.canHint('word')) return null;
      const e = current();
      const cells = e.cells.filter((ci) => !locked[ci] || fills[ci] !== cellAt(ci).solution);
      if (!cells.length || isCorrect(e) && e.cells.every((ci) => locked[ci])) return null;
      cells.forEach((ci) => { fills[ci] = cellAt(ci).solution; locked[ci] = 1; revealed[ci] = 1; });
      hintsLeft -= HINT_COST.word; hintsUsed++;
      const correct = [], wrong = [];
      for (const ci of e.cells) { const r = evaluateAt(ci); correct.push(...r.correct); wrong.push(...r.wrong); }
      const res = { cells, correct: [...new Set(correct)], wrong: [...new Set(wrong)] };
      if (!checkSolved()) { const open = nextOpenEntry(e.k); if (open) this.selectEntry(open.k); }
      return finish(res);
    },

    /** Check the selected word: wrong letters are reported (and cleared by the UI after a flash). */
    checkWord() {
      if (!this.canHint('check')) return null;
      const e = current();
      if (!e.cells.some((ci) => fills[ci] && !locked[ci])) return { none: true };
      hintsLeft -= HINT_COST.check; hintsUsed++;
      const wrongCells = e.cells.filter((ci) => fills[ci] && fills[ci] !== cellAt(ci).solution);
      const wrongLetters = wrongCells.map((ci) => fills[ci]);
      const rightCells = e.cells.filter((ci) => fills[ci] && fills[ci] === cellAt(ci).solution && !locked[ci]);
      rightCells.forEach((ci) => { locked[ci] = 1; });
      wrongCells.forEach((ci) => { fills[ci] = ''; });
      const ev = rightCells.length ? evaluateAt(rightCells[0]) : { correct: [], wrong: [] };
      const res = { wrongCells, wrongLetters, rightCells, correct: ev.correct, wrong: ev.wrong };
      const wrong = wrongCells;
      if (wrong.length) sel = { cell: wrong[0], dir: e.d };
      return finish(res);
    },

    /** Mark everything solved (used when reopening a completed puzzle). */
    showSolution() {
      model.cells.forEach((c) => { if (!c.block) { fills[c.i] = c.solution; locked[c.i] = 1; } });
      solved = true;
    },

    progress() { const white = model.white; return white ? model.cells.filter((c) => !c.block && fills[c.i]).length / white : 0; },

    serialize() {
      return {
        fills: model.cells.map((c) => (c.block ? '#' : fills[c.i] || '.')).join(''),
        locked: Array.from(locked).join(''),
        revealed: Array.from(revealed).join(''),
        hintsLeft, hintsUsed, elapsed, solved, sel,
      };
    },
  };
}
