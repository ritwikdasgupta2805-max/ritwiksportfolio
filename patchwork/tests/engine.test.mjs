// Engine tests. Run: node --test patchwork/tests/engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Board, boardFromRows, EMPTY, BLOCK, STONE, ICE, THAWED, VOID } from '../engine/board.js';
import { makePiece, SHAPE_NAMES, rotatePiece, setRotation, parsePieceToken } from '../engine/pieces.js';
import { Session } from '../engine/session.js';
import { linePoints, streakMultiplier } from '../engine/scoring.js';
import { dailySetup, sequenceSignature, endlessTray, fitsAnyRotation } from '../engine/generator.js';
import { createRng } from '../engine/rng.js';
import { SHAPES, ENDLESS_STAGES, build } from '../levels/shapes.js';
import { LEVELS } from '../levels/levels.js';
import { PAR } from '../levels/par.js';
import { createStorage } from '../storage/storage.js';

function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _map: m,
  };
}
const fillLine = (b, cells, except = []) => { for (const i of cells) if (b.kind[i] === EMPTY && !except.includes(i)) { b.kind[i] = BLOCK; b.color[i] = 0; } };

// ── board geometry ─────────────────────────────────────────────
test('geometry: every shape builds, has playable cells, no 1-cell lines', () => {
  for (const [key, s] of Object.entries(SHAPES)) {
    const b = boardFromRows(s.rows);
    assert.ok(b.playableCount() > 10, key);
    for (let r = 0; r < b.h; r++) { const n = b.playableInRow(r); assert.ok(n === 0 || n >= 2, `${key} row ${r} has ${n}`); }
    for (let c = 0; c < b.w; c++) { const n = b.playableInCol(c); assert.ok(n === 0 || n >= 2, `${key} col ${c} has ${n}`); }
  }
});

test('geometry: square, rectangle, diamond, cross, ring, irregular, corridors, islands', () => {
  const kinds = { square: 64, wide: 45, diamond: 48, cross: 45, ring: 48, blob: 43, corridors: 48, islands: 36 };
  for (const [k, n] of Object.entries(kinds)) assert.equal(boardFromRows(SHAPES[k].rows).playableCount(), n, k);
});

test('pieces cannot occupy cells outside the board shape', () => {
  const b = boardFromRows(SHAPES.diamond.rows);
  const dot = makePiece('1');
  assert.equal(b.canPlace(dot, 0, 0), false, 'diamond corner is void');
  assert.equal(b.canPlace(dot, 0, 3), true, 'diamond tip is playable');
  const o = makePiece('O');
  assert.equal(b.canPlace(o, 0, 2), false, 'overhangs the diamond edge');
  const ring = boardFromRows(SHAPES.ring.rows);
  assert.equal(ring.canPlace(o, 3, 3), false, 'ring hole is not playable');
  assert.equal(ring.canPlace(o, 3, 0), true, 'ring side is playable');
  const i5 = makePiece('I5');
  assert.equal(ring.canPlace(i5, 3, 0), false, 'line across the hole rejected');
});

// ── pieces ─────────────────────────────────────────────────────
test('every piece in every rotation fits an empty square board at all corners', () => {
  for (const name of SHAPE_NAMES) for (let rot = 0; rot < 4; rot++) {
    const p = makePiece(name, { rot });
    for (const [r, c] of [[0, 0], [0, 8 - p.w], [8 - p.h, 0], [8 - p.h, 8 - p.w]]) {
      const b = new Board(8, 8);
      assert.ok(b.canPlace(p, r, c), `${name}/${rot}`);
      b.place(p, r, c);
      assert.equal(b.filled(), p.cells.length);
    }
  }
});

test('invalid placements: overlap, obstacles, off-board', () => {
  const b = boardFromRows(['x.......', '........', '..#.....', '...*....', '........', '........', '........', '........']);
  const dot = makePiece('1');
  assert.equal(b.canPlace(dot, 0, 0), false);
  assert.equal(b.canPlace(dot, 2, 2), false);
  assert.equal(b.canPlace(dot, 3, 3), false);
  assert.equal(b.canPlace(makePiece('I5'), 7, 4), false);
  assert.equal(b.canPlace(makePiece('I5'), 7, 3), true);
  assert.equal(b.canPlace(dot, -1, 0), false);
});

test('rotation: 90° steps, four turns return, locked pieces stay, colours follow cells', () => {
  const p = makePiece('L4');
  const start = JSON.stringify(p.cells);
  rotatePiece(p); assert.deepEqual([p.h, p.w], [2, 3]);
  rotatePiece(p); rotatePiece(p); rotatePiece(p);
  assert.equal(JSON.stringify(p.cells), start);
  const locked = makePiece('T', { canRotate: false });
  rotatePiece(locked); assert.equal(locked.rot, 0);
  const multi = parsePieceToken('I3:ryb');
  setRotation(multi, 2);
  const at = Object.fromEntries(multi.cells.map(([, c], k) => [c, multi.colors[k]]));
  assert.deepEqual([at[0], at[1], at[2]], [2, 1, 0]);
});

test('three-piece refresh: a new tray arrives only after all three are used', () => {
  const s = new Session({ mode: 'endless', seed: 3 });
  const first = s.tray.slice();
  for (let k = 0; k < 3; k++) {
    const slot = s.tray.findIndex((p) => p);
    let placed = false;
    for (let t = 0; t < 4 && !placed; t++) { const pl = s.board.placements(s.tray[slot]); if (pl.length) { s.place(slot, ...pl[0]); placed = true; } else s.rotate(slot); }
    if (k < 2) assert.ok(s.tray.some((p) => p === null));
  }
  assert.ok(s.tray.every((p) => p !== null));
  assert.notDeepEqual(s.tray.map((p) => p.id), first.map((p) => p.id));
});

// ── line clearing on irregular boards ──────────────────────────
test('rows clear when every PLAYABLE cell is filled, whatever their length', () => {
  const b = boardFromRows(SHAPES.diamond.rows);
  // row 0 has 3 playable cells (cols 3-5)
  b.place(makePiece('I2'), 0, 3);
  const r = b.place(makePiece('1'), 0, 5);
  assert.deepEqual(r.rows, [0]);
  assert.equal(r.cleared.length, 3);
  // row 3 has 9 playable cells: 8 filled is not enough
  const d = boardFromRows(SHAPES.diamond.rows);
  fillLine(d, d.rowCells(3), [d.idx(3, 8)]);
  assert.equal(d.lineComplete(d.rowCells(3)), false);
  assert.deepEqual(d.place(makePiece('1'), 3, 8).rows, [3]);
});

test('columns clear on irregular boards; lines across a hole need both sides', () => {
  const b = boardFromRows(SHAPES.ring.rows);
  // row 3 has 4 playable cells split by the hole
  b.place(makePiece('I2'), 3, 0);
  assert.equal(b.lineComplete(b.rowCells(3)), false);
  const r = b.place(makePiece('I2'), 3, 6);
  assert.deepEqual(r.rows, [3]);
  // column 4 of the cross has 9 cells; column 0 only 3
  const c = boardFromRows(SHAPES.cross.rows);
  const res = c.place(makePiece('I3', { rot: 1 }), 3, 0);
  assert.deepEqual(res.cols, [0]);
});

test('a line with no playable cells never clears; void is ignored', () => {
  const b = boardFromRows(SHAPES.islands.rows);
  assert.equal(b.playableInRow(3), 0);
  assert.equal(b.lineComplete(b.rowCells(3)), false);
  assert.equal(b.kind[b.idx(3, 3)], VOID);
});

test('multiple simultaneous lines and edge crossings', () => {
  const b = boardFromRows(SHAPES.square.rows);
  for (const r of [6, 7]) fillLine(b, b.rowCells(r), [b.idx(r, 3), b.idx(r, 4)]);
  assert.deepEqual(b.place(makePiece('O'), 6, 3).rows, [6, 7]);
  const x = boardFromRows(SHAPES.square.rows);
  fillLine(x, x.rowCells(7), [x.idx(7, 7)]);
  fillLine(x, x.colCells(7), [x.idx(7, 7)]);
  const e = x.place(makePiece('1'), 7, 7);
  assert.deepEqual([e.rows, e.cols, e.cleared.length], [[7], [7], 15]);
  assert.deepEqual([1, 2, 3, 4, 5].map(linePoints), [10, 30, 60, 100, 150]);
  assert.equal(streakMultiplier(3), 2);
});

// ── obstacles and targets ──────────────────────────────────────
test('stones: block placement, count as filled, survive clears; stone-only lines never clear', () => {
  const b = boardFromRows(build('octagon', { '#': [[3, 3]] }));
  fillLine(b, b.rowCells(3), [b.idx(3, 7)]);
  const r = b.place(makePiece('1'), 3, 7);
  assert.deepEqual(r.rows, [3]);
  assert.equal(r.stoneLines, 1);
  assert.equal(b.kind[b.idx(3, 3)], STONE);
  const s = boardFromRows(['##', '..']);
  assert.equal(s.lineComplete(s.rowCells(0)), false);
});

test('frozen cells: first clear melts, second clear removes; one hit per move', () => {
  const b = boardFromRows(build('square', { '*': [[7, 3]] }));
  fillLine(b, b.rowCells(7), [b.idx(7, 7)]);
  const r1 = b.place(makePiece('1'), 7, 7);
  assert.deepEqual(r1.thawed, [b.idx(7, 3)]);
  assert.equal(b.kind[b.idx(7, 3)], THAWED);
  fillLine(b, b.rowCells(7), [b.idx(7, 7)]);
  const r2 = b.place(makePiece('1'), 7, 7);
  assert.deepEqual(r2.removed, [b.idx(7, 3)]);
  assert.equal(b.kind[b.idx(7, 3)], EMPTY);
  const x = boardFromRows(build('square', { '*': [[7, 7]] }));
  fillLine(x, x.rowCells(7), [x.idx(7, 6)]);
  fillLine(x, x.colCells(7), []);
  x.place(makePiece('1'), 7, 6);
  assert.equal(x.kind[x.idx(7, 7)], THAWED, 'row + column through the ice is one hit');
});

test('colour targets: only a matching colour collects', () => {
  const b = boardFromRows(build('small', { r: [[2, 2]], b: [[2, 4]] }));
  assert.equal(b.place(makePiece('1', { colors: 0 }), 2, 2).collected.length, 1);
  assert.equal(b.place(makePiece('1', { colors: 1 }), 2, 4).collected.length, 0);
  assert.equal(b.targetsLeft(), 1, 'wrong colour leaves the target');
  const m = boardFromRows(build('small', { r: [[1, 1]], b: [[1, 2]] }));
  assert.equal(m.place(parsePieceToken('I2:rb'), 1, 1).collected.length, 2);
});

// ── sessions ───────────────────────────────────────────────────
test('game over when no tray piece fits in any rotation', () => {
  const s = new Session({ mode: 'endless', seed: 1 });
  for (let i = 0; i < s.board.n; i++) if ((Math.floor(i / s.board.w) + i % s.board.w) % 2 === 0) { s.board.kind[i] = BLOCK; s.board.color[i] = 0; }
  s.tray = [makePiece('I2'), makePiece('O'), makePiece('L3')];
  s.checkStuck();
  assert.deepEqual([s.status, s.failReason], ['lost', 'stuck']);
  const t = new Session({ mode: 'endless', seed: 2 });
  for (let i = 0; i < t.board.n; i++) { t.board.kind[i] = BLOCK; t.board.color[i] = 0; }
  t.board.kind[t.board.idx(2, 2)] = EMPTY; t.board.kind[t.board.idx(3, 2)] = EMPTY;
  t.tray = [makePiece('I2'), null, null];
  t.status = 'playing'; t.checkStuck();
  assert.equal(t.status, 'playing', 'fits after rotation');
});

test('restart and undo reset the right state', () => {
  const lvl = LEVELS[5];
  const s = new Session({ mode: 'level', level: lvl });
  const fresh = new Session({ mode: 'level', level: lvl });
  const mv = s.board.placements(s.tray[0])[0];
  s.place(0, ...mv);
  s.undo();
  assert.equal(s.moves, 0);
  assert.equal(s.board.filled(), fresh.board.filled());
  s.place(0, ...mv);
  s.reset();
  assert.deepEqual([s.moves, s.score.score, s.status], [0, 0, 'playing']);
  assert.equal(s.tray.map((p) => p.name).join(), fresh.tray.map((p) => p.name).join());
});

test('endless: the board changes shape at score milestones', () => {
  const s = new Session({ mode: 'endless', seed: 9 });
  assert.equal(s.board.w * s.board.h, 64);
  s.score.score = ENDLESS_STAGES[1].at - 1;
  // place anything; scoring pushes past the milestone
  const slot = s.tray.findIndex((p) => p && s.board.fitsAnywhere(p));
  const ev = s.place(slot, ...s.board.placements(s.tray[slot])[0]);
  assert.ok(ev.morph, 'morph event');
  assert.equal(s.shapeName, SHAPES[ENDLESS_STAGES[1].shape].name);
  assert.equal(s.board.playableCount(), boardFromRows(SHAPES[ENDLESS_STAGES[1].shape].rows).playableCount());
});

test('endless: long random play keeps the board consistent', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const s = new Session({ mode: 'endless', seed });
    const rng = createRng(seed * 7);
    for (let guard = 0; s.status === 'playing' && guard < 300; guard++) {
      let placed = false;
      for (let slot = 0; slot < 3 && !placed; slot++) {
        if (!s.tray[slot]) continue;
        for (let k = 0; k < 4 && !placed; k++) {
          const opts = s.board.placements(s.tray[slot]);
          if (opts.length) { assert.ok(s.place(slot, ...opts[rng.int(opts.length)])); placed = true; } else s.rotate(slot);
        }
      }
      for (let r = 0; r < s.board.h; r++) assert.ok(!s.board.lineComplete(s.board.rowCells(r)), 'no complete row survives');
      for (let c = 0; c < s.board.w; c++) assert.ok(!s.board.lineComplete(s.board.colCells(c)), 'no complete column survives');
      if (!placed) break;
    }
  }
  assert.equal(endlessTray(createRng(5), new Board(8, 8)).length, 3);
});

test('daily challenge is identical for everyone on the same date', () => {
  const a = dailySetup('2026-11-30'), b = dailySetup('2026-11-30'), c = dailySetup('2026-12-01');
  assert.deepEqual(a.rows, b.rows);
  assert.deepEqual(a.objectives, b.objectives);
  assert.equal(sequenceSignature(a.sequence), sequenceSignature(b.sequence));
  assert.ok(sequenceSignature(a.sequence) !== sequenceSignature(c.sequence) || a.rows.join() !== c.rows.join());
  const s1 = new Session({ mode: 'daily', dateKey: '2026-11-30' });
  const s2 = new Session({ mode: 'daily', dateKey: '2026-11-30' });
  s1.place(0, ...s1.board.placements(s1.tray[0])[0]);
  assert.equal(sequenceSignature(s1.queue), sequenceSignature(s2.queue));
  assert.equal(s1.objectives[0].type, 'lines');
});

// ── campaign ───────────────────────────────────────────────────
test('campaign: 60 levels, 5 worlds, verified star thresholds, many shapes', () => {
  assert.equal(LEVELS.length, 60);
  for (let w = 0; w < 5; w++) assert.equal(LEVELS.filter((l) => l.world === w).length, 12);
  for (const l of LEVELS) {
    assert.ok(PAR[l.id], `level ${l.id} has par`);
    assert.ok(PAR[l.id].solution <= PAR[l.id].three && PAR[l.id].three <= PAR[l.id].two);
  }
  assert.ok(new Set(LEVELS.map((l) => l.shape)).size >= 20, 'at least 20 distinct board shapes');
  for (let i = 1; i < LEVELS.length; i++) {
    const same = LEVELS[i].shape === LEVELS[i - 1].shape && LEVELS[i].board.join() === LEVELS[i - 1].board.join();
    assert.ok(!same, `levels ${i} and ${i + 1} share an identical board`);
  }
});

// ── persistence ────────────────────────────────────────────────
test('persistence: progress survives reload, other keys untouched, bad data tolerated', () => {
  const backend = memoryBackend();
  backend.setItem('kage_save', 'untouched');
  backend.setItem('patchwork_save_v1', JSON.stringify({ settings: { sound: false, haptics: true }, levels: { 1: 3 } }));
  const a = createStorage(backend);
  assert.equal(a.data.settings.sound, false, 'settings carried over from v1');
  assert.equal(a.starsFor(1), 0, 'old level progress not reused');
  assert.equal(backend.getItem('patchwork_save_v1'), null);
  a.recordEndless({ score: 900, bestStreak: 4, lines: 20, stage: 2 });
  a.completeLevel(1, 3); a.completeLevel(2, 1); a.completeLevel(2, 2);
  for (let i = 3; i <= 12; i++) a.completeLevel(i, 1);
  a.recordDaily('2026-11-30', { score: 300, moves: 12, stars: 2, done: true });
  const b = createStorage(backend);
  assert.equal(b.data.endless.best, 900);
  assert.equal(b.data.endless.bestStage, 2);
  assert.equal(b.starsFor(2), 2);
  assert.equal(b.unlockedLevel(), 13);
  assert.ok(b.worldUnlocked(1));
  assert.ok(!b.worldUnlocked(2));
  assert.equal(b.daily('2026-11-30').done, true);
  assert.equal(backend.getItem('kage_save'), 'untouched');
  for (const k of backend._map.keys()) if (k !== 'kage_save') assert.ok(k.startsWith('patchwork_'));
  backend.setItem('patchwork_save_v2', '{oops');
  assert.equal(createStorage(backend).data.endless.best, 0);
});

test('every dealt piece fits the board when it is dealt (Endless, Daily, Journey)', () => {
  const rng = createRng(1234);
  const checkTray = (s, label) => {
    for (const p of s.tray) if (p) assert.ok(fitsAnyRotation(s.board, p), `${label}: ${p.name} dealt with no room`);
  };
  const play = (s, label, maxMoves = 400) => {
    checkTray(s, label);
    for (let m = 0; m < maxMoves && s.status === 'playing'; m++) {
      const moves = [];
      s.tray.forEach((p, slot) => {
        if (!p) return;
        for (const [r, c] of s.board.placements(p)) moves.push([slot, r, c]);
      });
      if (!moves.length) break;
      const [slot, r, c] = moves[rng.int(moves.length)];
      const ev = s.place(slot, r, c);
      if (ev && ev.refilled) checkTray(s, label);
    }
  };
  for (let g = 0; g < 25; g++) play(new Session({ mode: 'endless', seed: 100 + g }), `endless ${g}`);
  for (const key of ['2026-01-01', '2026-06-15', '2026-11-30']) play(new Session({ mode: 'daily', dateKey: key }), `daily ${key}`);
  for (const level of LEVELS) play(new Session({ mode: 'level', level }), `level ${level.id}`);
});

test('a colour dot only accepts a block of its own colour', () => {
  const b = boardFromRows(['..', '.r']); // coral target at (1,1)
  const yellow = makePiece('1', { colors: 1 });
  const coral = makePiece('1', { colors: 0 });
  assert.equal(b.canPlace(yellow, 1, 1), false);
  assert.equal(b.canPlace(yellow, 0, 0), true);
  assert.equal(b.canPlace(coral, 1, 1), true);
});

test('ordered dots: a dot already covered by its colour counts when its turn comes', () => {
  // coral first, then yellow. Yellow dot covered early, then coral finished.
  const level = { id: 999, world: 2, shape: 'x', board: ['r..', '.y.', '...'], pieces: ['1:y', '1:r', '1:b', '1:b'], rotate: false, objectives: [{ type: 'colorseq', order: 'ry' }] };
  const s = new Session({ mode: 'level', level });
  const yi = s.tray.findIndex((p) => p && p.colors[0] === 1);
  s.place(yi, 1, 1);                       // yellow onto the yellow dot: too early, waits
  assert.equal(s.objectives[0].progress, 0);
  const ri = s.tray.findIndex((p) => p && p.colors[0] === 0);
  const ev = s.place(ri, 0, 0);            // coral done: the waiting yellow counts now
  assert.equal(ev.result.collected.length, 2);
  assert.equal(s.status, 'won');
});

test('bombs: never placeable, covering one detonates, lines through a bomb still clear', () => {
  const b = boardFromRows(['@..', '...', '...']);
  const one = makePiece('1', { colors: 0 });
  assert.equal(b.canPlace(one, 0, 0), false);
  assert.equal(b.touchesBomb(one, 0, 0), true);
  assert.equal(b.touchesBomb(one, 1, 1), false);
  const res = b.place(makePiece('I2', { colors: 0 }), 0, 1);
  assert.equal(res.rows.length, 1);        // bomb counts as filled
  assert.equal(b.kind[0], 6);               // and stays
  const level = { id: 998, world: 0, shape: 'x', board: ['@..', '...', '...'], pieces: ['1', '1', '1'], rotate: false, objectives: [{ type: 'lines', n: 1 }] };
  const s = new Session({ mode: 'level', level });
  assert.ok(s.detonate(0, 0, 0));
  assert.equal(s.status, 'lost');
  assert.equal(s.failReason, 'bomb');
});

test('colour-line goal counts only lines that are one colour', () => {
  const level = { id: 997, world: 0, shape: 'x', board: ['...', '...'], pieces: ['I3:b', 'I3:r', 'I3:b'], rotate: false, objectives: [{ type: 'colorline', color: 'b', n: 2 }] };
  const s = new Session({ mode: 'level', level });
  s.place(1, 0, 0);                                  // red row: doesn't count
  assert.equal(s.objectives[0].progress, 0);
  s.place(0, 0, 0);                                  // blue row
  assert.equal(s.objectives[0].progress, 1);
});
