// node --test crossword/tests/engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, deriveRuns, pickGivens } from '../engine/puzzle.js';
import { validatePuzzle, validateLibrary, clueGivesAway } from '../engine/validate.js';
import { createGame, HINTS_PER_PUZZLE } from '../engine/state.js';
import { dailyIndex, currentStreak, bestStreak, addDays, dayNumber, DAILY_EPOCH } from '../engine/dates.js';
import { createStorage, SAVE_KEY } from '../storage/storage.js';
import { DAILY } from '../data/daily.js';
import { JOURNEY } from '../data/journey.js';

// A small hand-made puzzle:   C A T
//                             A # O
//                             B E E
const P = {
  id: 't1', difficulty: 'beginner', width: 3, height: 3,
  grid: ['CAT', 'A#O', 'BEE'],
  entries: [
    { n: 1, d: 'A', r: 0, c: 0, a: 'CAT', clue: 'Purring pet' },
    { n: 1, d: 'D', r: 0, c: 0, a: 'CAB', clue: 'Taxi' },
    { n: 2, d: 'D', r: 0, c: 2, a: 'TOE', clue: 'Foot digit' },
    { n: 3, d: 'A', r: 2, c: 0, a: 'BEE', clue: 'Honey maker' },
  ],
};
const typeAll = (g, s) => { for (const ch of s) g.input(ch); };
/** Select cell i in direction d (like a player tapping until the right word is highlighted). */
const pick = (g, i, d) => { if (g.sel.cell !== i) g.tap(i); if (g.sel.dir !== d) g.toggleDir(); assert.equal(g.sel.dir, d); };

test('valid puzzle passes validation', () => {
  assert.deepEqual(validatePuzzle(P), []);
});

test('validation catches bad puzzles', () => {
  const clone = () => JSON.parse(JSON.stringify(P));
  let p = clone(); p.entries[0].a = 'COT'; assert.ok(validatePuzzle(p).some((e) => /disagrees/.test(e)), 'letter mismatch');
  p = clone(); p.entries.pop(); assert.ok(validatePuzzle(p).some((e) => /unclued word BEE/.test(e)), 'missing clue');
  p = clone(); p.entries[2].clue = ''; assert.ok(validatePuzzle(p).some((e) => /no clue/.test(e)), 'empty clue');
  p = clone(); p.entries[0].n = 7; assert.ok(validatePuzzle(p).length, 'wrong numbering');
  p = clone(); p.grid = ['CAT', 'A#O', 'BE#']; assert.ok(validatePuzzle(p).length, 'grid/answer mismatch');
  p = clone(); p.entries[3].clue = 'A bee makes honey'; assert.ok(validatePuzzle(p).some((e) => /gives away/.test(e)), 'clue contains answer');
  p = clone(); p.grid = ['CAT', 'A#O', 'BEE']; p.width = 4; assert.ok(validatePuzzle(p).length, 'dimension mismatch');
  // isolated letter / disconnected piece
  const iso = { id: 'iso', difficulty: 'easy', width: 4, height: 3, grid: ['CAT#', '####', '##X#'], entries: [{ n: 1, d: 'A', r: 0, c: 0, a: 'CAT', clue: 'Pet' }] };
  assert.ok(validatePuzzle(iso).some((e) => /isolated letter/.test(e)));
  assert.ok(clueGivesAway('BELL', 'Doorbell sound'));
  assert.ok(!clueGivesAway('EAR', 'Hearing organ'));
});

test('model numbering and cells', () => {
  const m = buildModel(P);
  assert.equal(m.entries.length, 4);
  assert.deepEqual(m.entries.map((e) => e.id), ['1A', '3A', '1D', '2D']);
  assert.equal(m.cells[0].number, 1);
  assert.equal(m.cells[2].number, 2);
  assert.equal(m.cells[6].number, 3);
  assert.ok(m.cells[4].block);
  assert.equal(deriveRuns(P.grid).length, 4);
});

test('tap selects a word; tapping again switches direction', () => {
  const g = createGame(buildModel(P));
  g.tap(8); g.tap(0);
  assert.equal(g.sel.dir, 'A');
  assert.equal(g.current().answer, 'CAT');
  g.tap(0);
  assert.equal(g.sel.dir, 'D');
  assert.equal(g.current().answer, 'CAB');
  g.tap(1); // only belongs to an across word
  assert.equal(g.current().answer, 'CAT');
  g.tap(3); // only down
  assert.equal(g.current().answer, 'CAB');
});

test('typing advances, intersections share letters, correct words lock', () => {
  const g = createGame(buildModel(P));
  pick(g, 0, 'A');
  const r1 = g.input('c');
  assert.equal(g.fills[0], 'C');
  assert.equal(g.sel.cell, 1);
  g.input('A');
  const r3 = g.input('T');
  assert.deepEqual(r3.correct, [0], 'CAT confirmed');
  assert.ok(g.isLocked(0) && g.isLocked(2));
  // after a finished word the cursor jumps to the next open word (3 Across)
  assert.equal(g.current().answer, 'BEE');
  assert.ok(r1.changed);
  // down word through C already has its first letter
  g.selectEntry(g.model.entries.findIndex((e) => e.id === '1D'));
  assert.equal(g.sel.cell, 3, 'lands on first empty cell of CAB');
});

test('wrong full word is reported and stays editable', () => {
  const g = createGame(buildModel(P));
  pick(g, 6, 'A'); // BEE across
  g.input('B'); g.input('E');
  const r = g.input('X');
  assert.equal(r.wrong.length, 1, 'BEX reported wrong');
  assert.ok(!g.isLocked(6), 'nothing locked');
  assert.equal(g.sel.cell, 8, 'cursor stays on the word to fix it');
  const fix = g.input('E');
  assert.equal(fix.correct.length, 1, 'fixing it confirms the word');
  assert.ok(g.isLocked(6));
});

test('backspace deletes and steps back', () => {
  const g = createGame(buildModel(P));
  pick(g, 6, 'A');
  typeAll(g, 'BE');
  assert.equal(g.sel.cell, 8);
  g.backspace(); // empty cell -> steps back and clears E
  assert.equal(g.sel.cell, 7);
  assert.equal(g.fills[7], '');
  g.input('E');
  g.backspace(); // at cell 8 (empty) -> clears cell 7 again
  assert.equal(g.fills[7], '');
});

test('backspace does not delete confirmed letters', () => {
  const g = createGame(buildModel(P));
  pick(g, 0, 'A'); typeAll(g, 'CAT');
  pick(g, 5, 'D'); // TOE down, T locked
  g.input('O');
  assert.equal(g.fills[5], 'O');
  g.backspace(); g.backspace();
  assert.equal(g.fills[2], 'T', 'locked T survives');
});

test('arrow movement skips black squares', () => {
  const g = createGame(buildModel(P));
  pick(g, 3, 'D'); // (1,0): only part of a down word
  g.move(0, 1);
  assert.equal(g.sel.cell, 5, 'jumped over the block at (1,1)');
  assert.equal(g.sel.dir, 'D', 'cell 5 only has a down word');
  pick(g, 0, 'D');
  g.move(0, 1); // across key on a cell with an across word switches direction first
  assert.equal(g.sel.cell, 0);
  assert.equal(g.sel.dir, 'A');
  g.move(0, 1);
  assert.equal(g.sel.cell, 1);
});

test('solving the whole grid reports solved once', () => {
  const g = createGame(buildModel(P));
  pick(g, 0, 'A'); typeAll(g, 'CAT');
  pick(g, 6, 'A'); typeAll(g, 'BE');
  g.selectEntry(g.model.entries.findIndex((e) => e.id === '1D')); g.input('A');
  g.selectEntry(g.model.entries.findIndex((e) => e.id === '2D')); g.input('O');
  pick(g, 8, 'A');
  const r = g.input('E');
  assert.ok(r.solved);
  assert.ok(g.solved);
  assert.equal(g.input('X').changed, false, 'no edits after solving');
});

test('hints: reveal letter and check word use points; reveal word (ad) does not', () => {
  const g = createGame(buildModel(P));
  pick(g, 0, 'A');
  const a = g.revealLetter();
  assert.deepEqual(a.cells, [0]);
  assert.equal(g.fills[0], 'C');
  assert.ok(g.isRevealed(0) && g.isLocked(0));
  assert.equal(g.hintsLeft, HINTS_PER_PUZZLE - 1);

  pick(g, 6, 'A'); typeAll(g, 'BXX');
  const c = g.checkWord();
  assert.deepEqual(c.wrongCells, [7, 8]);
  assert.deepEqual(c.wrongLetters, ['X', 'X']);
  assert.equal(g.fills[7], '', 'wrong letters cleared');
  assert.ok(g.isLocked(6), 'right letter confirmed');
  assert.equal(g.hintsLeft, HINTS_PER_PUZZLE - 2);

  pick(g, 7, 'A');
  assert.ok(g.revealLetter());
  assert.equal(g.hintsLeft, 0);
  assert.equal(g.revealLetter(), null, 'no points left');
  assert.equal(g.checkWord(), null);
  pick(g, 5, 'D');
  assert.ok(g.revealWord(), 'reveal word still works with no points (it is paid for by an ad)');
  assert.equal(g.hintsUsed, 4);
});

test('reveal word fills a whole answer', () => {
  const g = createGame(buildModel(P));
  pick(g, 6, 'A');
  const r = g.revealWord();
  assert.deepEqual(r.cells, [6, 7, 8]);
  assert.equal([6, 7, 8].map((i) => g.fills[i]).join(''), 'BEE');
  assert.equal(g.hintsLeft, HINTS_PER_PUZZLE, 'no hint points used');
});

test('state survives serialize / restore', () => {
  const m = buildModel(P);
  const g = createGame(m);
  pick(g, 0, 'A'); typeAll(g, 'CAT'); pick(g, 6, 'A'); g.input('B'); g.revealLetter(); g.elapsed = 42;
  const s = JSON.parse(JSON.stringify(g.serialize()));
  const g2 = createGame(m, s);
  assert.deepEqual(g2.fills, g.fills);
  assert.equal(g2.hintsLeft, g.hintsLeft);
  assert.equal(g2.elapsed, 42);
  assert.ok(g2.isLocked(0));
  assert.deepEqual(g2.sel, g.sel);
});

test('daily: same date -> same puzzle, next date -> different puzzle, weekday stays aligned', () => {
  const n = DAILY.length;
  assert.ok(n >= 365);
  assert.equal(n % 7, 0);
  assert.equal(dailyIndex('2026-11-30', n), dailyIndex('2026-11-30', n));
  assert.notEqual(dailyIndex('2026-11-30', n), dailyIndex('2026-12-01', n));
  assert.equal(dailyIndex(DAILY_EPOCH, n), 0);
  // no repeats within the first cycle
  const seen = new Set();
  for (let i = 0; i < n; i++) seen.add(DAILY[dailyIndex(addDays('2026-11-30', i), n)].id);
  assert.equal(seen.size, n);
  // after a full cycle the same weekday style comes back
  const k = '2027-03-15';
  assert.equal(new Date(dayNumber(k) * 864e5).getUTCDay(), new Date(dayNumber(addDays(k, n)) * 864e5).getUTCDay());
  // dates before the epoch still map into range
  const early = dailyIndex('2020-02-29', n);
  assert.ok(early >= 0 && early < n);
});

test('streaks: consecutive days, still alive until today ends, broken by a missed day', () => {
  const t = '2026-11-30';
  assert.equal(currentStreak([], t), 0);
  assert.equal(currentStreak(['2026-11-28', '2026-11-29', '2026-11-30'], t), 3);
  assert.equal(currentStreak(['2026-11-28', '2026-11-29'], t), 2, 'today not played yet');
  assert.equal(currentStreak(['2026-11-27', '2026-11-28'], t), 0, 'missed yesterday');
  assert.equal(currentStreak(['2026-11-26', '2026-11-28', '2026-11-29', '2026-11-30'], t), 3);
  assert.equal(currentStreak(['2026-12-31', '2027-01-01'], '2027-01-01'), 2, 'across a year boundary');
  assert.equal(bestStreak(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-10', '2026-11-11']), 3);
  assert.equal(bestStreak([]), 0);
});

function memBackend() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test('storage: daily completion is permanent and only counted once', () => {
  const b = memBackend();
  const s = createStorage(b);
  assert.ok(s.completeDaily('2026-11-30', { id: 'd334', time: 100, hints: 1 }).first);
  assert.ok(!s.completeDaily('2026-11-30', { id: 'd334', time: 50, hints: 0 }).first);
  assert.equal(s.stats().solved, 1);
  const s2 = createStorage(b); // "refresh"
  assert.ok(s2.dailyDone('2026-11-30'));
  assert.equal(s2.daily('2026-11-30').time, 100);
  assert.ok(b.m.has(SAVE_KEY));
  assert.ok([...b.m.keys()].every((k) => k.startsWith('crossword_')), 'only namespaced keys');
});

test('storage: journey unlocks in order; replays never hurt progression', () => {
  const s = createStorage(memBackend());
  assert.equal(s.currentLevel(150), 1);
  assert.ok(s.isUnlocked(1) && !s.isUnlocked(2));
  s.completeLevel(1, { time: 60, hints: 0 });
  assert.ok(s.isUnlocked(2) && !s.isUnlocked(3));
  assert.equal(s.currentLevel(150), 2);
  const r = s.completeLevel(1, { time: 30, hints: 2, replay: true });
  assert.ok(!r.first);
  assert.equal(s.currentLevel(150), 2);
  assert.equal(s.journeyCount(), 1);
  assert.equal(s.data.journey[1].time, 30, 'best time kept');
});

test('storage: progress slots, pruning and graceful failure', () => {
  const b = memBackend();
  const s = createStorage(b);
  s.saveProgress('daily:2026-11-01', 'd305', { fills: 'A' }, { now: true });
  s.saveProgress('daily:2026-11-29', 'd333', { fills: 'B' }, { now: true });
  const s2 = createStorage(b, { today: '2026-11-30' });
  assert.equal(s2.progress('daily:2026-11-01'), null, 'old unfinished daily pruned');
  assert.ok(s2.progress('daily:2026-11-29'));
  // corrupt data -> fresh start, no throw
  b.setItem(SAVE_KEY, '{not json');
  const orig = console.warn; console.warn = () => {};
  const s3 = createStorage(b);
  console.warn = orig;
  assert.equal(s3.stats().solved, 0);
  // no storage at all
  const s4 = createStorage(null);
  assert.equal(s4.persistent, false);
  s4.completeDaily('2026-11-30', { id: 'x', time: 1, hints: 0 });
  assert.ok(s4.dailyDone('2026-11-30'));
});

test('whole bundled library validates', () => {
  assert.equal(JOURNEY.length, 150);
  assert.deepEqual(validateLibrary({ daily: DAILY, journey: JOURNEY }), []);
});

test('journey difficulty ramps up', () => {
  const avg = (from, to) => {
    const ps = JOURNEY.slice(from - 1, to);
    return { cells: ps.reduce((a, p) => a + p.width * p.height, 0) / ps.length, words: ps.reduce((a, p) => a + p.entries.length, 0) / ps.length };
  };
  const bands = [[1, 15], [16, 35], [36, 60], [61, 90], [91, 120], [121, 150]].map(([a, b]) => avg(a, b));
  for (let i = 1; i < bands.length; i++) {
    assert.ok(bands[i].cells > bands[i - 1].cells, `band ${i + 1} has bigger grids`);
    assert.ok(bands[i].words > bands[i - 1].words, `band ${i + 1} has more words`);
  }
});

test('every bundled puzzle is fully solvable through the game engine', () => {
  for (const p of [...JOURNEY, ...DAILY]) {
    const m = buildModel(p);
    const g = createGame(m, null, { givens: pickGivens(m) });
    let solved = false;
    for (const e of m.entries) {
      g.selectEntry(e.k);
      for (const i of e.cells) { if (g.isLocked(i)) continue; g.tap(i); if (g.current().k !== e.k) g.toggleDir(); const r = g.input(m.cells[i].solution); if (r.solved) solved = true; }
    }
    assert.ok(solved && g.solved, `${p.id} solves`);
  }
});

test('starter letters: shown, locked, deterministic, never a whole word', () => {
  for (const p of [...JOURNEY, ...DAILY]) {
    const m = buildModel(p);
    const gv = pickGivens(m);
    assert.deepEqual(gv, pickGivens(buildModel(p)), `${p.id} same every time`);
    assert.ok(gv.length >= 2, `${p.id} has at least two starter letters`);
    const g = createGame(m, null, { givens: gv });
    for (const i of gv) { assert.equal(g.fills[i], m.cells[i].solution); assert.ok(g.isGiven(i) && g.isLocked(i)); }
    for (const e of m.entries) assert.ok(e.cells.some((i) => !g.isLocked(i)), `${p.id} ${e.id} still needs solving`);
    assert.ok(!g.isLocked(g.sel.cell), `${p.id} cursor starts on an open square`);
    assert.ok(!g.isConfirmed(gv[0]), 'a starter letter alone is not shown as a solved word');
  }
});

test('starter letters survive restore and cannot be deleted', () => {
  const m = buildModel(JOURNEY[0]);
  const gv = pickGivens(m);
  const g = createGame(m, null, { givens: gv });
  const e = m.entries.find((x) => x.cells.some((i) => gv.includes(i)));
  g.selectEntry(e.k);
  for (let k = 0; k < e.cells.length + 2; k++) g.backspace();
  for (const i of gv) assert.equal(g.fills[i], m.cells[i].solution);
  const g2 = createGame(m, JSON.parse(JSON.stringify(g.serialize())), { givens: gv });
  for (const i of gv) assert.ok(g2.isGiven(i) && g2.fills[i] === m.cells[i].solution);
});
