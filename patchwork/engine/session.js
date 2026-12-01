// A single play session (Endless, Daily or a Journey level). Pure logic, UI-agnostic.
import { boardFromRows } from './board.js?v=mx52qvdv';
import { clonePiece, makePiece, rotatePiece } from './pieces.js?v=mx52qvdv';
import { createRng } from './rng.js?v=mx52qvdv';
import { createScoreState, applyScore } from './scoring.js?v=mx52qvdv';
import { endlessTray, levelSequence, dailySetup, fitsAnyRotation, dealFromQueue } from './generator.js?v=mx52qvdv';
import { createObjectives, updateObjectives, collectFilter } from './objectives.js?v=mx52qvdv';
import { SHAPES, ENDLESS_STAGES, endlessStageFor } from '../levels/shapes.js?v=mx52qvdv';

export const TRAY_SIZE = 3;
export const MORPH_POINTS_PER_CELL = 5;

export class Session {
  /**
   * opts.mode: 'endless' | 'daily' | 'level'
   * opts.level: level definition (mode 'level')
   * opts.dateKey: for 'daily'
   * opts.seed: for 'endless' (defaults to random)
   */
  constructor(opts) {
    this.opts = opts;
    this.mode = opts.mode;
    this.reset();
  }

  reset() {
    const { mode } = this;
    this.score = createScoreState();
    this.moves = 0;
    this.status = 'playing';
    this.history = [];
    this.queue = [];
    this.qi = 0;
    this.lastResult = null;
    this.failReason = null;
    this.stage = 0;

    if (mode === 'endless') {
      this.rng = createRng(this.opts.seed ?? ((Math.random() * 2 ** 32) >>> 0));
      this.board = boardFromRows(SHAPES[ENDLESS_STAGES[0].shape].rows);
      this.shapeName = SHAPES[ENDLESS_STAGES[0].shape].name;
      this.objectives = [];
      this.moveLimit = Infinity;
      this.tray = endlessTray(this.rng, this.board);
    } else if (mode === 'daily') {
      const d = dailySetup(this.opts.dateKey);
      this.daily = d;
      this.board = d.board;
      this.shapeName = d.shapeName;
      this.queue = d.sequence;
      this.objectives = createObjectives(d.objectives, this.board);
      this.moveLimit = d.sequence.length;
      this.tray = this.takeFromQueue();
    } else {
      const level = this.opts.level;
      this.level = level;
      this.board = boardFromRows(level.board);
      this.shapeName = level.shapeName || '';
      this.queue = levelSequence(level);
      this.objectives = createObjectives(level.objectives, this.board);
      this.moveLimit = level.moves ?? this.queue.length;
      this.tray = this.takeFromQueue();
    }
    this.checkStuck();
  }

  get hasGoal() { return this.objectives.length > 0; }

  takeFromQueue() {
    // every dealt piece fits the board as it is now (see dealFromQueue)
    const { tray, qi } = dealFromQueue(this.board, this.queue, this.qi, TRAY_SIZE);
    this.qi = qi;
    return tray;
  }

  get movesLeft() { return this.moveLimit === Infinity ? Infinity : this.moveLimit - this.moves; }
  get piecesLeftInQueue() { return this.queue.length - this.qi; }

  rotate(slot) {
    const p = this.tray[slot];
    if (!p || !p.canRotate || this.status !== 'playing') return false;
    rotatePiece(p);
    return true;
  }

  canPlace(slot, r, c) {
    const p = this.tray[slot];
    return !!p && this.status === 'playing' && this.board.canPlace(p, r, c);
  }

  snapshot() {
    return {
      board: this.board.clone(),
      tray: this.tray.map((p) => (p ? clonePiece(p) : null)),
      qi: this.qi,
      rngState: this.rng ? this.rng.state : null,
      score: { ...this.score },
      moves: this.moves,
      stage: this.stage,
      shapeName: this.shapeName,
      objectives: this.objectives.map((o) => ({ ...o, got: o.got ? { ...o.got } : undefined })),
    };
  }

  restore(s) {
    this.board = s.board;
    this.tray = s.tray;
    this.qi = s.qi;
    if (this.rng && s.rngState != null) this.rng.state = s.rngState;
    this.score = s.score;
    this.moves = s.moves;
    this.stage = s.stage;
    this.shapeName = s.shapeName;
    this.objectives = s.objectives;
    this.status = 'playing';
    this.failReason = null;
  }

  canUndo() { return this.history.length > 0; }

  undo() {
    const s = this.history.pop();
    if (!s) return false;
    this.restore(s);
    return true;
  }

  /** Would dropping this piece here set off a bomb? */
  wouldDetonate(slot, r, c) {
    const p = this.tray[slot];
    return !!p && this.status === 'playing' && this.board.touchesBomb(p, r, c);
  }

  /** The player dropped a piece on a bomb: the level is over. */
  detonate(slot, r, c) {
    if (!this.wouldDetonate(slot, r, c)) return null;
    const p = this.tray[slot];
    const bombs = p.cells.map(([dr, dc]) => (r + dr) * this.board.w + c + dc).filter((i) => this.board.kind[i] === 6);
    this.moves++;
    this.status = 'lost';
    this.failReason = 'bomb';
    this.history = []; // an explosion can't be undone
    return { bombs, piece: p, slot, r, c };
  }

  /** Place the piece in tray slot at anchor (r, c). Returns an event for the UI, or null if illegal. */
  place(slot, r, c) {
    if (!this.canPlace(slot, r, c)) return null;
    if (this.moves >= this.moveLimit) return null;
    this.history.push(this.snapshot());
    if (this.history.length > 20) this.history.shift();

    const piece = this.tray[slot];
    const filter = collectFilter(this.objectives, this.board);
    const result = this.board.place(piece, r, c, { canCollect: filter });
    this.tray[slot] = null;
    this.moves++;

    const cleanSweep = result.lines > 0 && this.board.clearableLeft() === 0;
    const scoreInfo = applyScore(this.score, { cellsPlaced: result.placed.length, lines: result.lines, cleanSweep });

    let won = false;
    if (this.hasGoal) won = updateObjectives(this.objectives, { result, score: this.score, board: this.board, moves: this.moves });

    // Endless: the board changes shape at score milestones
    let morph = null;
    if (this.mode === 'endless') {
      const next = endlessStageFor(this.score.score);
      if (next > this.stage) {
        const key = ENDLESS_STAGES[next].shape;
        const m = this.board.morph(SHAPES[key].rows);
        this.board = m.board;
        this.stage = next;
        this.shapeName = SHAPES[key].name;
        const bonus = m.lost.length * MORPH_POINTS_PER_CELL;
        this.score.score += bonus;
        morph = { shapeName: this.shapeName, lost: m.lost.length, bonus };
      }
    }

    let refilled = false;
    if (this.tray.every((p) => p === null)) {
      if (this.mode === 'endless') this.tray = endlessTray(this.rng, this.board);
      else this.tray = this.takeFromQueue();
      refilled = true;
    }

    if (won) this.status = 'won';
    else this.checkStuck();

    this.lastResult = { piece, slot, r, c, result, scoreInfo, refilled, cleanSweep, morph, status: this.status };
    return this.lastResult;
  }

  hasMove() {
    return this.tray.some((p) => p && fitsAnyRotation(this.board, p));
  }

  checkStuck() {
    if (this.status !== 'playing') return;
    if (this.moves >= this.moveLimit) { this.status = 'lost'; this.failReason = 'moves'; return; }
    if (this.tray.every((p) => p === null)) { this.status = 'lost'; this.failReason = 'pieces'; return; }
    if (!this.hasMove()) { this.status = 'lost'; this.failReason = 'stuck'; }
  }

  /** Rescue (for a future rewarded ad): swap pieces that no longer fit for single dots. */
  rescue() {
    if (this.status !== 'lost' || this.failReason !== 'stuck') return false;
    this.tray = this.tray.map((p) => (p && !fitsAnyRotation(this.board, p) ? makePiece('1', { colors: p.colors[0] }) : p));
    if (this.tray.every((p) => p === null)) this.tray[0] = makePiece('1', { colors: 0 });
    this.status = 'playing';
    this.failReason = null;
    this.checkStuck();
    return this.status === 'playing';
  }

  stars(par) {
    if (this.status !== 'won') return 0;
    if (!par) return 1;
    if (this.moves <= par.three) return 3;
    if (this.moves <= par.two) return 2;
    return 1;
  }
}
