// Engine tests. Run: node --test patchwork/tests/engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Board, boardFromRows, SIZE, EMPTY, BLOCK, STONE, ICE, THAWED, idx } from '../engine/board.js';
import { makePiece, SHAPE_NAMES, rotatePiece, setRotation, parsePieceToken } from '../engine/pieces.js';
import { Session } from '../engine/session.js';
import { linePoints, streakMultiplier } from '../engine/scoring.js';
import { dailySetup, sequenceSignature, endlessTray, fitsAnyRotation } from '../engine/generator.js';
import { createRng } from '../engine/rng.js';
import { LEVELS } from '../levels/levels.js';
import { PAR } from '../levels/par.js';
import { createStorage } from '../storage/storage.js';

const E = '........';

function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    _map: m,
  };
}

test('1. every piece, in every rotation, can be placed at every corner', () => {
  for (const name of SHAPE_NAMES) {
    for (let rot = 0; rot < 4; rot++) {
      const p = makePiece(name, { rot });
      for (const [r, c] of [[0, 0], [0, SIZE - p.w], [SIZE - p.h, 0], [SIZE - p.h, SIZE - p.w]]) {
        const b = new Board();
        assert.ok(b.canPlace(p, r, c), `${name}/${rot} at ${r},${c}`);
        b.place(p, r, c);
        assert.equal(b.filled(), p.cells.length, `${name} fills ${p.cells.length} cells`);
      }
    }
  }
});

test('2. invalid placements are rejected (overlap, off-board, obstacles)', () => {
  const b = boardFromRows(['x.......', E, '..#.....', '...*....', E, E, E, E]);
  const dot = makePiece('1');
  assert.equal(b.canPlace(dot, 0, 0), false, 'occupied');
  assert.equal(b.canPlace(dot, 2, 2), false, 'stone');
  assert.equal(b.canPlace(dot, 3, 3), false, 'ice');
  const i5 = makePiece('I5');
  assert.equal(b.canPlace(i5, 7, 4), false, 'off right edge');
  assert.equal(b.canPlace(i5, 7, 3), true, 'touching right edge');
  assert.equal(b.canPlace(dot, -1, 0), false);
  assert.equal(b.canPlace(dot, 8, 0), false);
  const s = new Session({ mode: 'level', level: LEVELS[0] });
  assert.equal(s.place(0, 7, 0), null, 'session rejects overlapping move');
  assert.equal(s.moves, 0);
});

test('3. rotation works and four turns return to start', () => {
  const p = makePiece('L4');
  const start = JSON.stringify(p.cells);
  rotatePiece(p);
  assert.deepEqual(p.cells, [[0, 2], [0, 1], [0, 0], [1, 0]]);
  assert.equal(p.h, 2); assert.equal(p.w, 3);
  rotatePiece(p); rotatePiece(p); rotatePiece(p);
  assert.equal(JSON.stringify(p.cells), start);
  const i3 = makePiece('I3', { rot: 1 });
  assert.equal(i3.h, 3); assert.equal(i3.w, 1);
  const locked = makePiece('T', { canRotate: false });
  rotatePiece(locked);
  assert.equal(locked.rot, 0, 'locked pieces do not rotate');
  // per-cell colours travel with their cells
  const multi = parsePieceToken('I3:ryb');
  setRotation(multi, 2);
  const at = Object.fromEntries(multi.cells.map(([r, c], k) => [c, multi.colors[k]]));
  assert.deepEqual([at[0], at[1], at[2]], [2, 1, 0]);
});

test('4. horizontal clearing', () => {
  const b = boardFromRows([E, E, E, E, E, E, E, 'xxxxx...']);
  const res = b.place(makePiece('I3'), 7, 5);
  assert.deepEqual(res.rows, [7]);
  assert.deepEqual(res.cols, []);
  assert.equal(b.filled(), 0);
});

test('5. vertical clearing', () => {
  const b = boardFromRows(['x.......', 'x.......', 'x.......', 'x.......', 'x.......', E, E, E]);
  const res = b.place(makePiece('I3', { rot: 1 }), 5, 0);
  assert.deepEqual(res.cols, [0]);
  assert.equal(b.filled(), 0);
});

test('6. simultaneous clears: two rows, row + column, scoring bonus', () => {
  const b = boardFromRows([E, E, E, E, E, E, 'xxx..xxx', 'xxx..xxx']);
  const r = b.place(makePiece('O'), 6, 3);
  assert.deepEqual(r.rows, [6, 7]);
  assert.equal(b.filled(), 0);

  const c = boardFromRows(['....x...', '....x...', '....x...', '....x...', '....x...', E, E, 'xxxx..xx']);
  const res = c.place(makePiece('L4'), 5, 4);
  assert.deepEqual(res.rows, [7]);
  assert.deepEqual(res.cols, [4]);
  assert.equal(res.cleared.length, 8 + 8 - 1, 'shared corner counted once');
  assert.equal(c.filled(), 0);

  // corner-edge cross: last cell at (7,7) completes row 7 and column 7
  const d = boardFromRows(['.......x', '.......x', '.......x', '.......x', '.......x', '.......x', '.......x', 'xxxxxxx.']);
  const e = d.place(makePiece('1'), 7, 7);
  assert.deepEqual([e.rows, e.cols], [[7], [7]]);

  assert.deepEqual([1, 2, 3, 4, 5].map(linePoints), [10, 30, 60, 100, 150]);
  assert.equal(streakMultiplier(1), 1);
  assert.equal(streakMultiplier(3), 2);
  assert.equal(streakMultiplier(50), 5);
});

test('7. stone patches block placement, count as filled and never clear', () => {
  const b = boardFromRows([E, E, E, E, E, E, E, 'xxx#xx..']);
  assert.equal(b.canPlace(makePiece('1'), 7, 3), false);
  const res = b.place(makePiece('I2'), 7, 6);
  assert.deepEqual(res.rows, [7]);
  assert.equal(res.stoneLines, 1);
  assert.equal(b.kind[idx(7, 3)], STONE, 'stone remains');
  assert.equal(b.filled(), 1);
  // a line of only stones is never "complete"
  const allStone = boardFromRows([E, E, E, E, E, E, E, '########']);
  assert.equal(allStone.place(makePiece('1'), 0, 0).lines, 0);
});

test('8. colour targets: matching colour collects, other colours do not', () => {
  const b = boardFromRows([E, E, E, '..r.b...', E, E, E, E]);
  const coral = makePiece('I2', { colors: 0 });
  const r1 = b.place(coral, 3, 2); // covers r (match) and (3,3) empty
  assert.equal(r1.collected.length, 1);
  const b2 = boardFromRows([E, E, E, '..r.b...', E, E, E, E]);
  const r2 = b2.place(makePiece('1', { colors: 1 }), 3, 4); // yellow on blue target
  assert.equal(r2.collected.length, 0);
  assert.equal(b2.targetsLeft(), 2, 'target stays beneath the block');
  // multi-colour piece collects each cell independently
  const b3 = boardFromRows([E, E, '..rb....', E, E, E, E, E]);
  const r3 = b3.place(parsePieceToken('I2:rb'), 2, 2);
  assert.equal(r3.collected.length, 2);
  // colour order objective restricts collection
  const lvl = LEVELS.find((l) => l.objectives.some((o) => o.type === 'colorseq'));
  const s = new Session({ mode: 'level', level: lvl });
  assert.ok(s.objectives[0].order.length === 3);
});

test('9. frozen patches need exactly two clears', () => {
  const b = boardFromRows([E, E, E, E, E, E, E, 'xxx*xx..']);
  const r1 = b.place(makePiece('I2'), 7, 6);
  assert.deepEqual(r1.thawed, [idx(7, 3)]);
  assert.equal(b.kind[idx(7, 3)], THAWED);
  assert.equal(b.canPlace(makePiece('1'), 7, 3), false, 'thawed patch still occupied');
  // refill the row and clear again
  b.place(makePiece('I3'), 7, 0);
  const r2 = b.place(makePiece('I4'), 7, 4);
  assert.deepEqual(r2.removed, [idx(7, 3)]);
  assert.equal(b.kind[idx(7, 3)], EMPTY);
  // ice where a row and column cross is only hit once per move
  const x = boardFromRows(['...x....', '...x....', '...x....', '...x....', '...x....', '...x....', '...x....', 'xxx*xxx.']);
  x.place(makePiece('1'), 7, 7);
  assert.equal(x.kind[idx(7, 3)], THAWED, 'row + column through the ice: one hit, not two');
  const y = boardFromRows(['.......x', '.......x', '.......x', '.......x', '.......x', '.......x', '.......x', 'xxxxxxx*'].map((r, i) => (i === 7 ? 'xxxxxx.*' : r)));
  const ry = y.place(makePiece('1'), 7, 6);
  assert.deepEqual([ry.rows, ry.cols, ry.thawed], [[7], [7], [idx(7, 7)]]);
  assert.equal(y.kind[idx(7, 7)], THAWED);
});

test('10. game-over detection', () => {
  const s = new Session({ mode: 'endless', seed: 1 });
  // fill the board in a checkerboard so nothing bigger than a dot fits
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if ((r + c) % 2 === 0) { s.board.kind[idx(r, c)] = BLOCK; s.board.color[idx(r, c)] = 0; }
  }
  s.tray = [makePiece('I2'), makePiece('O'), makePiece('L3')];
  s.checkStuck();
  assert.equal(s.status, 'lost');
  assert.equal(s.failReason, 'stuck');
  // rescue swaps unplaceable pieces for dots
  assert.ok(s.rescue());
  assert.equal(s.status, 'playing');
  // a vertical slot fits an I2 only after rotation: not game over
  const t = new Session({ mode: 'endless', seed: 2 });
  for (let i = 0; i < 64; i++) { t.board.kind[i] = BLOCK; t.board.color[i] = 0; }
  t.board.kind[idx(2, 2)] = EMPTY; t.board.kind[idx(3, 2)] = EMPTY;
  t.tray = [makePiece('I2'), null, null];
  t.status = 'playing'; t.checkStuck();
  assert.equal(t.status, 'playing');
  assert.ok(fitsAnyRotation(t.board, t.tray[0]));
});

test('11. restart resets score, board, moves and tray', () => {
  const lvl = LEVELS[5];
  const s = new Session({ mode: 'level', level: lvl });
  const first = s.tray.map((p) => p.name).join();
  const mv = s.board.placements(s.tray[0])[0];
  s.place(0, mv[0], mv[1]);
  assert.equal(s.moves, 1);
  assert.ok(s.score.score > 0);
  s.reset();
  assert.equal(s.moves, 0);
  assert.equal(s.score.score, 0);
  assert.equal(s.status, 'playing');
  assert.equal(s.tray.map((p) => p.name).join(), first);
  assert.equal(s.board.filled(), new Session({ mode: 'level', level: lvl }).board.filled());
  // undo restores the previous position
  s.place(0, mv[0], mv[1]);
  s.undo();
  assert.equal(s.moves, 0);
  assert.equal(s.board.filled(), new Session({ mode: 'level', level: lvl }).board.filled());
});

test('12-14. persistence: high score, journey progress, gallery unlocks survive reload', () => {
  const backend = memoryBackend();
  backend.setItem('kage_save', 'untouched'); // another game's key
  const a = createStorage(backend);
  a.recordEndless({ score: 1234, bestStreak: 4, lines: 20 });
  a.recordEndless({ score: 50, bestStreak: 9, lines: 3 });
  a.completeLevel(1, 3); a.completeLevel(2, 1); a.completeLevel(2, 2);
  a.unlockArt('garden-fox');
  a.setSetting('sound', false);
  const b = createStorage(backend); // "refresh"
  assert.equal(b.data.endless.best, 1234);
  assert.equal(b.data.endless.bestCombo, 9);
  assert.equal(b.data.endless.lines, 23);
  assert.equal(b.starsFor(1), 3);
  assert.equal(b.starsFor(2), 2, 'keeps best stars');
  assert.equal(b.unlockedLevel(), 3);
  assert.ok(b.isArtUnlocked('garden-fox'));
  assert.equal(b.data.settings.sound, false);
  assert.equal(backend.getItem('kage_save'), 'untouched', 'other games untouched');
  for (const k of backend._map.keys()) if (k !== 'kage_save') assert.ok(k.startsWith('patchwork_'), k);
  // corrupt data falls back safely
  backend.setItem('patchwork_save_v1', '{not json');
  const c = createStorage(backend);
  assert.equal(c.data.endless.best, 0);
});

test('15. all 60 levels have star thresholds from a verified solution', () => {
  assert.equal(LEVELS.length, 60);
  for (const l of LEVELS) {
    assert.ok(PAR[l.id], `level ${l.id} has par`);
    assert.ok(PAR[l.id].solution <= PAR[l.id].three && PAR[l.id].three <= PAR[l.id].two);
  }
  // levels are varied, not the same objective repeated
  const types = new Set(LEVELS.flatMap((l) => l.objectives.map((o) => o.type)));
  assert.ok(types.size >= 12, `objective variety: ${[...types]}`);
  for (let w = 0; w < 5; w++) assert.equal(LEVELS.filter((l) => l.world === w).length, 12);
});

test('16. daily challenge is identical for everyone on the same date', () => {
  const a = dailySetup('2026-11-29');
  const b = dailySetup('2026-11-29');
  const c = dailySetup('2026-11-30');
  assert.deepEqual(a.rows, b.rows);
  assert.equal(sequenceSignature(a.sequence), sequenceSignature(b.sequence));
  assert.notEqual(sequenceSignature(a.sequence), sequenceSignature(c.sequence));
  // sequence does not depend on how the player plays
  const s1 = new Session({ mode: 'daily', dateKey: '2026-11-29' });
  const s2 = new Session({ mode: 'daily', dateKey: '2026-11-29' });
  const m = s1.board.placements(s1.tray[0])[0];
  s1.place(0, m[0], m[1]);
  assert.equal(sequenceSignature(s1.queue), sequenceSignature(s2.queue));
});

test('endless: trays always offer a playable piece and state stays consistent over long play', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const s = new Session({ mode: 'endless', seed });
    const rng = createRng(seed * 7);
    let guard = 0;
    while (s.status === 'playing' && guard++ < 400) {
      const slots = s.tray.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
      let placed = false;
      for (const slot of slots) {
        for (let k = 0; k < 4 && !placed; k++) {
          const opts = s.board.placements(s.tray[slot]);
          if (opts.length) { const [r, c] = opts[rng.int(opts.length)]; assert.ok(s.place(slot, r, c)); placed = true; }
          else s.rotate(slot);
        }
        if (placed) break;
      }
      // invariants
      for (let i = 0; i < 64; i++) {
        const k = s.board.kind[i];
        assert.ok(k === EMPTY || k === BLOCK);
        if (k === EMPTY) assert.equal(s.board.color[i], -1);
      }
      for (let r = 0; r < SIZE; r++) {
        let full = true; for (let c = 0; c < SIZE; c++) if (s.board.kind[idx(r, c)] === EMPTY) full = false;
        assert.ok(!full, 'no full row survives a move');
      }
      if (!placed) break;
    }
    assert.ok(s.score.score > 0);
  }
  const b = new Board();
  const tray = endlessTray(createRng(5), b);
  assert.equal(tray.length, 3);
});

test('artwork reveal: lines uncover the picture underneath, masks persist', async () => {
  const { patchesUnder, reveal, fillTo, countMask, emptyMask, revealForLines } = await import('../data/reveal.js');
  const { revealOrder, QUILT } = await import('../data/artworks.js');
  // board row 0 covers picture rows 0-1; column 7 covers picture columns 10-11
  const r0 = patchesUnder([0], []);
  assert.equal(r0.length, 24);
  assert.ok(r0.every((i) => i < 24));
  const c7 = patchesUnder([], [7]);
  assert.ok(c7.every((i) => i % 12 >= 10));
  // all 8 rows cover the whole picture
  assert.equal(patchesUnder([0, 1, 2, 3, 4, 5, 6, 7], []).length, 144);
  const m = reveal(emptyMask(), r0).mask;
  assert.equal(countMask(m), 24);
  assert.equal(countMask(fillTo(m, 72, revealOrder(QUILT)).mask), 72);
  // in Endless, a line over already-revealed patches still uncovers something
  const again = revealForLines(m, [0], [], revealOrder(QUILT));
  assert.equal(again.added.length, 1);
});
