// A single play session (Endless, Daily or a Journey level). Pure logic, UI-agnostic.
import { Board, BLOCK, ICE, THAWED, N, boardFromRows } from './board.js?v=mx25jlcy';
import { clonePiece, makePiece, rotatePiece } from './pieces.js?v=mx25jlcy';
import { createRng } from './rng.js?v=mx25jlcy';
import { createScoreState, applyScore } from './scoring.js?v=mx25jlcy';
import { endlessTray, levelSequence, dailySetup, fitsAnyRotation } from './generator.js?v=mx25jlcy';
import { createObjectives, updateObjectives, collectFilter, artUnits } from './objectives.js?v=mx25jlcy';

export const TRAY_SIZE = 3;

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
    this.artUnits = 0;
    this.lastResult = null;
    this.failReason = null;

    if (mode === 'endless') {
      this.rng = createRng(this.opts.seed ?? ((Math.random() * 2 ** 32) >>> 0));
      this.board = new Board();
      this.objectives = [];
      this.moveLimit = Infinity;
      this.tray = endlessTray(this.rng, this.board);
    } else if (mode === 'daily') {
      const d = dailySetup(this.opts.dateKey);
      this.board = d.board;
      this.queue = d.sequence;
      this.objectives = [];
      this.moveLimit = d.sequence.length;
      this.tray = this.takeFromQueue();
    } else {
      const level = this.opts.level;
      this.level = level;
      this.board = boardFromRows(level.board);
      this.queue = levelSequence(level);
      this.objectives = createObjectives(level.objectives, this.board);
      this.moveLimit = level.moves ?? this.queue.length;
      this.tray = this.takeFromQueue();
    }
    this.checkStuck();
  }

  takeFromQueue() {
    const tray = [];
    for (let i = 0; i < TRAY_SIZE; i++) tray.push(this.qi < this.queue.length ? this.queue[this.qi++] : null);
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
      artUnits: this.artUnits,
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
    this.artUnits = s.artUnits;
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

    let clearable = 0;
    for (let i = 0; i < N; i++) { const k = this.board.kind[i]; if (k === BLOCK || k === ICE || k === THAWED) clearable++; }
    const cleanSweep = result.lines > 0 && clearable === 0;
    const scoreInfo = applyScore(this.score, { cellsPlaced: result.placed.length, lines: result.lines, cleanSweep });
    const art = artUnits(result.lines);
    this.artUnits += art;

    let won = false;
    if (this.mode === 'level') won = updateObjectives(this.objectives, { result, score: this.score, board: this.board, moves: this.moves });

    let refilled = false;
    if (this.tray.every((p) => p === null)) {
      if (this.mode === 'endless') this.tray = endlessTray(this.rng, this.board);
      else this.tray = this.takeFromQueue();
      refilled = true;
    }

    if (won) this.status = 'won';
    else this.checkStuck();

    this.lastResult = { piece, slot, r, c, result, scoreInfo, art, refilled, cleanSweep, status: this.status };
    return this.lastResult;
  }

  /** Can any tray piece be placed (in any orientation the player can reach)? */
  hasMove() {
    return this.tray.some((p) => p && fitsAnyRotation(this.board, p));
  }

  checkStuck() {
    if (this.status !== 'playing') return;
    if (this.moves >= this.moveLimit) { this.status = 'lost'; this.failReason = 'moves'; return; }
    if (this.tray.every((p) => p === null)) { this.status = 'lost'; this.failReason = 'pieces'; return; }
    if (!this.hasMove()) { this.status = 'lost'; this.failReason = 'stuck'; }
  }

  /** Rewarded rescue: swap pieces that no longer fit for single dots. */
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
