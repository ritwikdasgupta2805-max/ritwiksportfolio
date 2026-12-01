// Gameplay screen: shaped board, tray, drag & drop, HUD and end-of-game flows.
import { h, fmt } from '../dom.js?v=mx43nowv';
import { ICONS } from '../icons.js?v=mx43nowv';
import { Session } from '../../engine/session.js?v=mx43nowv';
import { BLOCK, STONE, ICE, THAWED, VOID } from '../../engine/board.js?v=mx43nowv';
import { fitsAnyRotation } from '../../engine/generator.js?v=mx43nowv';
import { objectiveText, objectiveShort, lineLabel, objIcon, COLOR_NAMES } from '../../engine/objectives.js?v=mx43nowv';
import { hint as solverHint } from '../../engine/solver.js?v=mx43nowv';
import { setRotation } from '../../engine/pieces.js?v=mx43nowv';
import { getLevel } from '../../levels/levels.js?v=mx43nowv';
import { PAR } from '../../levels/par.js?v=mx43nowv';
import { worldScenery } from '../scenery.js?v=mx43nowv';
import { WORLDS } from '../../levels/worlds.js?v=mx43nowv';
import { openModal } from '../modal.js?v=mx43nowv';
import { dateKey } from '../../engine/rng.js?v=mx43nowv';
import { shareText } from '../share.js?v=mx43nowv';
import { drawSilhouette } from '../shape.js?v=mx43nowv';

const MULTI_WORDS = ['', '', 'Double!', 'Triple!', 'Quad!', 'Spectacular!', 'Legendary!'];
const PRAISE = ['Nice!', 'Great!', 'Sweet!', 'Good job!', 'Lovely!', 'Yay!'];
let praiseIx = 0;
let wrongNudged = false;
const PAD = 10;      // white margin around the cells inside the board outline
const SHADOW = 7;    // hard drop shadow under the board

export function GameScreen(app, params) {
  const st = app.storage;
  const mode = params.mode;
  const level = mode === 'level' ? getLevel(params.levelId) : null;
  const today = params.dateKey || dateKey();
  const session = new Session(mode === 'level' ? { mode, level } : mode === 'daily' ? { mode, dateKey: today } : { mode });
  const world = level ? WORLDS[level.world] : null;
  let freeHints = 1;
  let busy = false;           // true while end-of-game flow is pending
  let drag = null;
  const cleanupFns = [];
  let destroyed = false;      // set when the player leaves this screen

  // ───────── DOM ─────────
  const scoreEl = h('div', { class: 'pw-score', 'aria-live': 'polite' }, '0');
  const comboBar = h('div');
  const comboMeter = h('div', { class: 'pw-combo-meter', 'aria-hidden': 'true' }, comboBar);
  const label = mode === 'level' ? `Level ${level.id}` : mode === 'daily' ? 'Daily' : 'Endless';
  const shapeLabel = h('span', { class: 'pw-shape-name' }, session.shapeName);
  const movesEl = h('div', { class: 'pw-obj pw-obj-moves', 'aria-label': 'Moves left' }, h('b', {}, ''), h('span', {}, 'moves left'));
  const levelPar = level ? PAR[level.id] : null;
  const starGoal = h('div', { class: 'pw-star-goal', 'aria-live': 'polite' }, h('div', { class: 'pw-star-goal-stars' }), h('span', {}, ''));
  function renderStarGoal() {
    if (!levelPar) return;
    const m = session.moves;
    const n = m < levelPar.three ? 3 : m < levelPar.two ? 2 : 1; // stars still reachable with the next move
    const limit = n === 3 ? levelPar.three : n === 2 ? levelPar.two : null;
    starGoal.firstChild.innerHTML = [1, 2, 3].map((k) => `<span class="${k <= n ? 'pw-star-on' : 'pw-star-off'}">${ICONS.star}</span>`).join('');
    starGoal.lastChild.textContent = limit ? `in ${limit} moves` : 'finish';
    starGoal.setAttribute('aria-label', limit ? `${n} stars if you finish within ${limit} moves` : '1 star for finishing');
  }
  const bestEl = h('div', { class: 'pw-moves', 'aria-label': 'Personal best' }, h('b', { style: { fontSize: '14px' } }, ''), h('span', {}, 'best'));

  const hud = h('div', { class: 'pw-hud' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Pause', html: ICONS.pause, onclick: () => pause() }),
    h('div', { class: 'pw-hud-mid' }, h('div', { class: 'pw-hud-label' }, label, ' · ', shapeLabel), scoreEl, comboMeter),
    h('div', { class: 'pw-hud-side' }, mode === 'endless' ? bestEl : levelPar ? starGoal : null));

  const objRow = h('div', { class: 'pw-objectives' });

  const boardEl = h('div', { class: 'pw-board', role: 'grid' });
  const shapeCanvas = h('canvas', { class: 'pw-shape', 'aria-hidden': 'true' });
  const gridEl = h('div', { class: 'pw-grid' });
  const fxLayer = h('div', { class: 'pw-fx' });
  boardEl.append(shapeCanvas, gridEl, fxLayer);
  const boardWrap = h('div', { class: 'pw-board-wrap' }, boardEl);
  let cells = [];
  let cellSig = [];

  const slots = [0, 1, 2].map((i) => h('div', { class: 'pw-slot', 'data-slot': i }));
  const tray = h('div', { class: 'pw-tray' }, ...slots);

  const tokenBadge = h('span', { class: 'pw-badge' }, '');
  const undoBtn = h('button', { class: 'pw-icon-btn', 'aria-label': 'Undo', html: ICONS.undo, onclick: () => undo() });
  undoBtn.append(tokenBadge);
  const hintBadge = h('span', { class: 'pw-badge' }, '1');
  const hintBtn = h('button', { class: 'pw-icon-btn', 'aria-label': 'Hint', html: ICONS.bulb, onclick: () => showHint() });
  hintBtn.append(hintBadge);
  const footer = h('div', { class: 'pw-footer' }, undoBtn, hintBtn);

  const sceneWorld = world || WORLDS[mode === 'daily' ? 1 : 0];
  const scene = h('div', { class: 'pw-scene', 'aria-hidden': 'true', html: worldScenery(sceneWorld, 900) });
  const el = h('section', { class: 'pw-screen pw-game' }, scene, hud, mode !== 'endless' ? objRow : null, boardWrap, tray, footer);
  if (world) el.style.setProperty('--pw-accent', world.accent);

  // ───────── board construction (rebuilt whenever the shape changes) ─────────
  let builtFor = null;
  function buildBoard() {
    const b = session.board;
    builtFor = b.shapeRows().join('|');
    gridEl.textContent = '';
    cells = [];
    for (let i = 0; i < b.n; i++) {
      const c = h('div', { class: 'pw-cell' });
      cells.push(c);
      gridEl.append(c);
    }
    cellSig = new Array(b.n).fill('');
    boardEl.setAttribute('aria-label', `${session.shapeName} board, ${b.playableCount()} cells`);
    shapeLabel.textContent = session.shapeName;
  }
  function ensureBoard() { if (session.board.shapeRows().join('|') !== builtFor) { buildBoard(); layout(); } }

  // ───────── layout ─────────
  let cell = 40, gap = 3, pitch = 43;
  function layout() {
    const b = session.board;
    const cs = getComputedStyle(el);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const rowGap = parseFloat(cs.rowGap) || 12;
    const parts = [...el.children].filter((c) => c !== scene && (c.offsetParent !== null || c === boardWrap));
    const vw = el.clientWidth - 24;
    // short screens give a little tray height back to the board
    const trayH = el.clientHeight < 620 ? Math.max(82, Math.min(110, vw * 0.24)) : Math.max(96, Math.min(150, vw * 0.3));
    const fixed = hud.offsetHeight + (mode !== 'endless' ? objRow.offsetHeight : 0) + footer.offsetHeight
      + padY + rowGap * (parts.length - 1) + 12;
    const availH = el.clientHeight - fixed - trayH;
    gap = vw < 360 ? 2 : 3;
    // size cells to the actual board so it fills the width (tiny boards capped at a 5-cell reference)
    const refW = Math.max(5, b.w), refH = Math.max(5, b.h);
    const byW = (Math.min(vw, 600) - 2 * PAD - 8 - gap * (refW - 1)) / refW;
    const byH = (availH - 2 * PAD - 8 - SHADOW - gap * (refH - 1)) / refH;
    cell = Math.max(18, Math.floor(Math.min(byW, byH, 72)));
    pitch = cell + gap;
    el.style.setProperty('--pw-cell', cell + 'px');
    el.style.setProperty('--pw-gap', gap + 'px');
    el.style.setProperty('--pw-tray-h', trayH + 'px');
    const gw = b.w * pitch - gap, gh = b.h * pitch - gap;
    boardEl.style.width = gw + 2 * PAD + 'px';
    boardEl.style.height = gh + 2 * PAD + SHADOW + 'px';
    gridEl.style.left = PAD + 'px';
    gridEl.style.top = PAD + 'px';
    gridEl.style.gridTemplateColumns = `repeat(${b.w}, ${cell}px)`;
    gridEl.style.gridTemplateRows = `repeat(${b.h}, ${cell}px)`;
    drawSilhouette(shapeCanvas, b, { cell, gap, pad: PAD, shadow: SHADOW });
    const trayW = Math.min(vw, Math.max(gw + 2 * PAD, 340));
    tray.style.maxWidth = trayW + 'px';
    tray.style.width = '100%';
    tray.style.marginLeft = 'auto';
    tray.style.marginRight = 'auto';
    placeLanes();
  }

  // ───────── rendering ─────────
  function renderBoard() {
    const b = session.board;
    const cs = session.objectives.find((o) => o.type === 'colorseq');
    const lockedColor = cs ? cs.order[cs.index] : null;
    for (let i = 0; i < b.n; i++) {
      const k = b.kind[i];
      const t = b.target[i];
      const sig = `${k}|${b.color[i]}|${t}|${lockedColor}`;
      if (sig === cellSig[i]) continue;
      cellSig[i] = sig;
      const c = cells[i];
      c.className = 'pw-cell' + ((((i / b.w) | 0) + (i % b.w)) % 2 ? ' is-alt' : '') + (k === VOID ? ' is-void' : k === BLOCK ? ` is-block pw-c${b.color[i]}` : k === STONE ? ' is-stone' : k === ICE ? ' is-ice' : k === THAWED ? ' is-thawed' : '');
      c.textContent = '';
      if (t >= 0) c.append(h('span', { class: `pw-target pw-c${t}${lockedColor != null && lockedColor !== t ? ' is-locked' : ''}` }));
    }
  }

  function renderPiece(p, sizeVar = '--pw-mini') {
    const wrap = h('div', { class: 'pw-piece' });
    wrap.style.gridTemplateColumns = `repeat(${p.w}, var(${sizeVar}))`;
    wrap.style.gridTemplateRows = `repeat(${p.h}, var(${sizeVar}))`;
    p.cells.forEach(([r, c], k) => {
      const pc = h('div', { class: `pw-pc pw-c${p.colors[k]}` });
      pc.style.gridRow = String(r + 1);
      pc.style.gridColumn = String(c + 1);
      wrap.append(pc);
    });
    return wrap;
  }

  function isSymmetric(p) { return ['1', 'O', 'O3', 'P'].includes(p.name) && p.colors.every((c) => c === p.colors[0]); }

  function renderTray(enter = false) {
    session.tray.forEach((p, i) => {
      const slot = slots[i];
      slot.textContent = '';
      slot.classList.toggle('is-empty', !p);
      slot.setAttribute('aria-label', p ? `Piece ${i + 1}${p.canRotate ? ', tap to rotate, drag to place' : ', drag to place'}` : 'Empty slot');
      if (!p) return;
      const pe = renderPiece(p);
      const sw = slot.clientWidth || 100, sh = slot.clientHeight || 120;
      const mini = Math.floor(Math.min(cell * 0.66, (sw - 22) / Math.max(p.w, 3), (sh - 22) / Math.max(p.h, 3)));
      pe.style.setProperty('--pw-mini', mini + 'px');
      if (enter) { pe.classList.add('is-enter'); pe.style.animationDelay = `${i * 0.06}s`; }
      if (!fitsAnyRotation(session.board, p)) pe.classList.add('is-dead');
      slot.append(pe);
      if (p.canRotate && !isSymmetric(p)) {
        slot.append(h('button', {
          class: 'pw-rot', 'aria-label': 'Rotate piece', html: ICONS.rotate,
          onpointerdown: (e) => e.stopPropagation(),
          onclick: (e) => { e.stopPropagation(); rotateSlot(i); },
        }));
      }
    });
  }

  function rotateSlot(i) {
    if (busy || !session.rotate(i)) return;
    app.fx.rotate();
    renderTray();
    slots[i].querySelector('.pw-rot')?.classList.add('is-spin');
  }

  // small coloured dots for the targets still on the board
  function dotsLeft() {
    const b = session.board, cols = [];
    for (let i = 0; i < b.n; i++) if (b.target[i] >= 0) cols.push(b.target[i]);
    cols.sort((a, z) => a - z);
    return h('span', { class: 'pw-obj-dots', 'aria-hidden': 'true' }, ...cols.slice(0, 6).map((c) => h('i', { class: `pw-c${c}` })));
  }

  function renderObjectives(pulse = false) {
    if (mode === 'endless') return;
    objRow.textContent = '';
    session.objectives.forEach((o) => {
      objRow.append(h('div', {
        class: `pw-obj${o.done ? ' is-done' : ''}${pulse ? ' is-pulse' : ''}`,
        'aria-label': `${objectiveText(o)}: ${objectiveShort(o)}`,
      }, o.done ? h('i', {}, '✓') : null, h('span', { class: 'pw-obj-label' }, objectiveText(o)),
        !o.done && (o.type === 'targets' || o.type === 'colorseq') ? dotsLeft() : null,
        h('span', { class: 'pw-obj-count' }, objectiveShort(o))));
    });
    if (Number.isFinite(session.movesLeft)) objRow.append(movesEl);
  }

  let lanes = [];
  function placeLanes() {
    lanes.forEach((l) => l.remove());
    lanes = [];
    const seq = session.objectives.find((o) => o.type === 'seq');
    if (!seq) return;
    const b = session.board;
    seq.lines.forEach((id, k) => {
      const n = Number(id.slice(1));
      const lane = h('div', { class: `pw-lane${k < seq.index ? ' is-done' : k === seq.index ? ' is-next' : ''}`, title: lineLabel(id) }, String(k + 1));
      if (id[0] === 'r') {
        const first = b.rowCells(n).findIndex((i) => b.kind[i] !== VOID);
        lane.style.left = `${PAD + first * pitch - 26}px`;
        lane.style.top = `${PAD + n * pitch + cell / 2 - 11}px`;
      } else {
        const first = b.colCells(n).findIndex((i) => b.kind[i] !== VOID);
        lane.style.top = `${PAD + first * pitch - 26}px`;
        lane.style.left = `${PAD + n * pitch + cell / 2 - 11}px`;
      }
      boardEl.append(lane);
      lanes.push(lane);
    });
  }

  let shownScore = 0;
  let countRaf = 0;
  function renderScore() {
    const target = session.score.score;
    cancelAnimationFrame(countRaf);
    const from = shownScore, start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 320);
      shownScore = Math.round(from + (target - from) * (1 - (1 - t) * (1 - t)));
      scoreEl.textContent = fmt(shownScore);
      if (t < 1) countRaf = requestAnimationFrame(step);
    };
    if (target < from) { shownScore = target; scoreEl.textContent = fmt(target); } else countRaf = requestAnimationFrame(step);
  }

  function renderHud() {
    renderScore();
    renderStarGoal();
    if (mode !== 'endless') {
      const left = session.movesLeft;
      movesEl.firstChild.textContent = String(left);
      movesEl.lastChild.textContent = left === 1 ? 'move left' : 'moves left';
      movesEl.classList.toggle('is-low', left <= 3);
    } else {
      bestEl.firstChild.textContent = fmt(Math.max(st.data.endless.best, session.score.score));
    }
    const streak = session.score.streak;
    comboMeter.classList.toggle('is-on', streak > 1);
    comboBar.style.width = `${Math.min(100, streak * 15)}%`;
    const tokens = st.data.login.tokens;
    tokenBadge.textContent = String(tokens);
    tokenBadge.style.display = tokens > 0 ? '' : 'none';
    undoBtn.disabled = busy || !session.canUndo() || tokens <= 0;
    hintBadge.style.display = freeHints > 0 ? '' : 'none';
    hintBtn.disabled = busy || session.status !== 'playing' || freeHints <= 0;
  }

  function renderAll(enter = false) {
    ensureBoard();
    renderBoard(); renderTray(enter); renderObjectives(); renderHud(); placeLanes();
  }

  // ───────── drag & drop ─────────
  function gridOrigin() {
    const r = gridEl.getBoundingClientRect();
    return { x: r.left, y: r.top };
  }

  function clearPreview() {
    for (const c of cells) { c.classList.remove('is-ghost', 'is-will-clear', 'pw-c0', 'pw-c1', 'pw-c2', 'pw-c3', 'pw-c4', 'pw-c5', 'is-hint'); c.style.removeProperty('--pw-c'); }
    cellSig.fill('');
    renderBoard();
  }

  function showPreview(p, r, c) {
    clearPreview();
    const b = session.board;
    const res = b.clone().place(p, r, c);
    const clearSet = new Set();
    for (const rr of res.rows) for (const i of b.rowCells(rr)) if (b.kind[i] !== VOID) clearSet.add(i);
    for (const cc of res.cols) for (const i of b.colCells(cc)) if (b.kind[i] !== VOID) clearSet.add(i);
    p.cells.forEach(([dr, dc], k) => cells[b.idx(r + dr, c + dc)].classList.add('is-ghost', `pw-c${p.colors[k]}`));
    for (const i of clearSet) {
      const cel = cells[i];
      cel.classList.add('is-will-clear');
      if (b.kind[i] !== BLOCK && !cel.classList.contains('is-ghost')) cel.style.setProperty('--pw-c', 'var(--pw-butter)');
    }
  }

  function onPointerDown(e) {
    if (busy || session.status !== 'playing' || drag) return;
    const slotEl = e.currentTarget;
    const slot = Number(slotEl.dataset.slot);
    const p = session.tray[slot];
    if (!p) return;
    app.fx.unlock();
    e.preventDefault();
    slotEl.setPointerCapture?.(e.pointerId);
    drag = { slot, slotEl, p, id: e.pointerId, sx: e.clientX, sy: e.clientY, t: performance.now(), moving: false, touch: e.pointerType === 'touch', anchor: null, ghost: null };
  }

  function startDrag(e) {
    drag.moving = true;
    const pe = drag.slotEl.querySelector('.pw-piece');
    pe && pe.classList.add('is-dragging');
    const inner = renderPiece(drag.p, '--pw-cell');
    inner.className = 'pw-drag-piece';
    // lift: start at the tray size and grow to board size
    const mini = pe ? pe.getBoundingClientRect().width / Math.max(1, drag.p.w * pitch - gap) : 0.5;
    inner.style.setProperty('--s0', Math.min(1, mini).toFixed(3));
    const g = h('div', { class: 'pw-drag' }, inner);
    g.style.setProperty('--pw-cell', cell + 'px');
    g.style.setProperty('--pw-gap', gap + 'px');
    document.body.append(g);
    drag.ghost = g;
    app.fx.pickup();
    moveDrag(e);
  }

  let rafId = 0, pending = null;
  function queueMove(e) {
    pending = { clientX: e.clientX, clientY: e.clientY };
    if (rafId) return;
    rafId = requestAnimationFrame(() => { rafId = 0; if (drag && drag.moving && pending) moveDrag(pending); });
  }

  function moveDrag(e) {
    const { p, ghost } = drag;
    const w = p.w * pitch - gap, hgt = p.h * pitch - gap;
    const lift = drag.touch ? Math.max(cell * 1.4, 56) : 0;
    const x = e.clientX - w / 2;
    const y = drag.touch ? e.clientY - hgt - lift + cell * 0.4 : e.clientY - hgt / 2;
    ghost.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    const o = gridOrigin();
    const c = Math.round((x - o.x) / pitch);
    const r = Math.round((y - o.y) / pitch);
    const key = r + ',' + c;
    if (drag.lastKey === key) return;
    drag.lastKey = key;
    if (session.board.canPlace(p, r, c)) { drag.anchor = [r, c]; showPreview(p, r, c); ghost.classList.remove('is-bad'); }
    else {
      drag.anchor = null; clearPreview();
      // over the board but not placeable: tint the piece so the "no" is obvious
      const over = r > -p.h && c > -p.w && r < session.board.h && c < session.board.w;
      ghost.classList.toggle('is-bad', over);
    }
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    if (!drag.moving) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) startDrag(e);
      return;
    }
    queueMove(e);
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (pending && drag.moving && e.type !== 'pointercancel') moveDrag(pending);
    pending = null;
    const d = drag;
    drag = null;
    if (!d.moving) {
      if (performance.now() - d.t < 450 && d.p.canRotate) rotateSlot(d.slot);
      return;
    }
    if (d.anchor && e.type !== 'pointercancel') {
      // glide the piece into its exact cell, then commit
      const o = gridOrigin();
      const [ar, ac] = d.anchor;
      busy = true;
      d.ghost.classList.add('is-snap');
      d.ghost.style.transform = `translate3d(${o.x + ac * pitch}px, ${o.y + ar * pitch}px, 0)`;
      setTimeout(() => {
        busy = false;
        d.ghost.remove();
        if (destroyed) return;
        clearPreview();
        commit(d.slot, ar, ac);
      }, 90);
    } else {
      clearPreview();
      const bad = d.ghost.classList.contains('is-bad');
      returnGhost(d);
      if (e.type !== 'pointercancel' && bad) { app.fx.invalid(); boardEl.classList.remove('is-shake'); void boardEl.offsetWidth; boardEl.classList.add('is-shake'); }
    }
  }

  function returnGhost(d) {
    const pe = d.slotEl.querySelector('.pw-piece');
    const target = pe ? pe.getBoundingClientRect() : d.slotEl.getBoundingClientRect();
    d.ghost.classList.add('is-return');
    const scale = target.width / (d.p.w * pitch - gap);
    const inner = d.ghost.firstChild;
    if (inner) inner.style.animation = 'none';
    d.ghost.style.transformOrigin = '0 0';
    d.ghost.style.transform = `translate3d(${target.left}px, ${target.top}px, 0) scale(${scale})`;
    d.ghost.style.opacity = '.4';
    setTimeout(() => { d.ghost.remove(); pe && pe.classList.remove('is-dragging'); }, 220);
  }

  slots.forEach((s) => {
    s.addEventListener('pointerdown', onPointerDown);
    s.addEventListener('pointermove', onPointerMove);
    s.addEventListener('pointerup', onPointerUp);
    s.addEventListener('pointercancel', onPointerUp);
    s.addEventListener('lostpointercapture', (e) => { if (drag && drag.id === e.pointerId) onPointerUp(e); });
  });
  const blockScroll = (e) => { if (drag) e.preventDefault(); };
  document.addEventListener('touchmove', blockScroll, { passive: false });
  cleanupFns.push(() => document.removeEventListener('touchmove', blockScroll));

  // ───────── placing & effects ─────────
  function cellCenter(i) {
    const b = session.board;
    const r = Math.floor(i / b.w), c = i % b.w;
    return { x: PAD + c * pitch + cell / 2, y: PAD + r * pitch + cell / 2 };
  }

  function commit(slot, r, c) {
    const prevBoard = session.board;
    // did this piece put the wrong colour on a dot?
    let wrongDot = null;
    {
      const p = session.tray[slot];
      if (p) p.cells.forEach(([dr, dc], k) => {
        const i = (r + dr) * prevBoard.w + c + dc, t = prevBoard.target[i];
        if (t >= 0 && t !== p.colors[k] && wrongDot == null) wrongDot = t;
      });
    }
    const ev = session.place(slot, r, c);
    if (!ev) { app.fx.invalid(); renderTray(); return; }
    const { result, scoreInfo } = ev;
    app.fx.place();
    if (!ev.morph) {
      renderBoard();
      for (const i of result.placed) if (session.board.kind[i] === BLOCK) { cells[i].classList.remove('is-placed'); void cells[i].offsetWidth; cells[i].classList.add('is-placed'); }
    }

    // pops for cleared cells (positions are on the board the move was made on)
    const pops = [...result.cleared.map((x) => ({ i: x.i, color: x.color })), ...result.thawed.map((i) => ({ i, ice: true })), ...result.removed.map((i) => ({ i, patch: true }))];
    const center = (i) => ({ x: PAD + (i % prevBoard.w) * pitch + cell / 2, y: PAD + Math.floor(i / prevBoard.w) * pitch + cell / 2 });
    pops.forEach(({ i, color, ice }, k) => {
      const { x, y } = center(i);
      const pop = h('div', { class: `pw-pop${ice ? ' is-ice' : ''}${color != null ? ` pw-c${color}` : ''}` });
      Object.assign(pop.style, { left: x - cell / 2 + 'px', top: y - cell / 2 + 'px', width: cell + 'px', height: cell + 'px', animationDelay: `${(k % 8) * 0.018}s` });
      if (color == null && !ice) pop.style.background = '#ffd9a8';
      fxLayer.append(pop);
      setTimeout(() => pop.remove(), 600);
      if (k % 2 === 0 && color != null) spark(x, y, color);
    });
    result.collected.forEach(({ i, color }) => { const { x, y } = center(i); for (let s = 0; s < 3; s++) spark(x, y, color); floatText('Matched!', x, y - cell * 0.6); });
    if (wrongDot != null && !result.collected.length && !wrongNudged) {
      wrongNudged = true;
      app.toast(`That dot needs ${COLOR_NAMES[wrongDot]}. Clear the line to free it.`);
    }

    if (result.lines) {
      for (const rr of result.rows || []) sweep('row', rr, prevBoard);
      for (const cc of result.cols || []) sweep('col', cc, prevBoard);
      boardEl.classList.remove('is-glow'); void boardEl.offsetWidth; boardEl.classList.add('is-glow');
      setTimeout(() => boardEl.classList.remove('is-glow'), 700);
      app.fx.clear(result.lines, scoreInfo.streak);
      if (scoreInfo.streak > 1) app.fx.combo(scoreInfo.streak);
      if (result.lines >= 3) { boardEl.classList.remove('is-shake'); void boardEl.offsetWidth; boardEl.classList.add('is-shake'); }
    }
    if (result.collected.length) app.fx.collect();
    if (result.thawed.length) app.fx.ice();

    const mid = center((r + Math.floor(ev.piece.h / 2)) * prevBoard.w + c + Math.floor(ev.piece.w / 2));
    floatText(`+${scoreInfo.gained}`, mid.x, mid.y);
    if (result.lines >= 2) banner(MULTI_WORDS[Math.min(result.lines, 6)], result.lines);
    else if (scoreInfo.streak >= 2 && result.lines) banner(`Combo ×${scoreInfo.mult % 1 ? scoreInfo.mult.toFixed(1) : scoreInfo.mult}`, 2);
    else if (result.lines) banner(PRAISE[(praiseIx++) % PRAISE.length], 1);
    if (ev.cleanSweep) setTimeout(() => banner('Clean sweep! +300'), 500);

    if (ev.morph) {
      // Endless: the board takes a new shape
      setTimeout(() => {
        if (destroyed) return;
        ensureBoard();
        renderBoard();
        boardEl.classList.remove('is-morph'); void boardEl.offsetWidth; boardEl.classList.add('is-morph');
        app.fx.levelUp();
        banner(`New board: ${ev.morph.shapeName}!`);
        renderTray();
      }, result.lines ? 420 : 120);
    }

    scoreEl.classList.add('is-bump');
    setTimeout(() => scoreEl.classList.remove('is-bump'), 150);
    renderTray(ev.refilled);
    renderObjectives(result.lines > 0 || result.collected.length > 0 || result.thawed.length > 0);
    renderHud();
    placeLanes();

    if (session.status !== 'playing') {
      busy = true;
      renderHud();
      setTimeout(() => { if (!destroyed) (session.status === 'won' ? onWin() : onLose()); }, session.status === 'won' ? 600 : 700);
    }
  }

  function spark(x, y, color, star = false) {
    const s = h('div', { class: `pw-spark pw-c${color}${star ? ' is-star' : ''}` });
    const a = Math.random() * Math.PI * 2, d = cell * (0.9 + Math.random() * 1.6);
    Object.assign(s.style, { left: x + 'px', top: y + 'px' });
    s.style.setProperty('--dx', Math.cos(a) * d + 'px');
    s.style.setProperty('--dy', Math.sin(a) * d + 'px');
    fxLayer.append(s);
    setTimeout(() => s.remove(), 650);
  }

  // a glowing bar that sweeps along a cleared row or column
  function sweep(kind, k, b) {
    const cellsIn = (kind === 'row' ? b.rowCells(k) : b.colCells(k)).filter((i) => b.kind[i] !== VOID);
    if (!cellsIn.length) return;
    const pts = cellsIn.map((i) => ({ r: Math.floor(i / b.w), c: i % b.w }));
    const r0 = Math.min(...pts.map((p) => p.r)), r1 = Math.max(...pts.map((p) => p.r));
    const c0 = Math.min(...pts.map((p) => p.c)), c1 = Math.max(...pts.map((p) => p.c));
    const bar = h('div', { class: `pw-sweep is-${kind}` });
    Object.assign(bar.style, {
      left: PAD + c0 * pitch - 3 + 'px', top: PAD + r0 * pitch - 3 + 'px',
      width: (c1 - c0 + 1) * pitch - gap + 6 + 'px', height: (r1 - r0 + 1) * pitch - gap + 6 + 'px',
    });
    fxLayer.append(bar);
    setTimeout(() => bar.remove(), 700);
    // confetti along the line
    pts.forEach((p, j) => { if (j % 2 === 0) for (let s = 0; s < 2; s++) spark(PAD + p.c * pitch + cell / 2, PAD + p.r * pitch + cell / 2, (j + s) % 6, true); });
  }

  function floatText(text, x, y) {
    const f = h('div', { class: 'pw-float' }, text);
    f.style.left = x + 'px'; f.style.top = y + 'px';
    fxLayer.append(f);
    setTimeout(() => f.remove(), 950);
  }

  function banner(text, tier = 2) {
    boardWrap.querySelectorAll('.pw-banner').forEach((b) => b.remove());
    const b = h('div', { class: `pw-banner is-t${Math.min(tier, 4)}` }, text);
    boardWrap.append(b);
    setTimeout(() => b.remove(), 1050);
  }

  // ───────── undo / hint (free: daily undo tokens, one hint per game) ─────────
  function undo() {
    if (!session.canUndo() || !st.useToken()) return;
    app.fx.click();
    session.undo();
    busy = false;
    renderAll();
    app.toast(st.data.login.tokens ? `Undone · ${st.data.login.tokens} left` : 'Undone · new free undo tomorrow');
  }

  function showHint() {
    if (session.status !== 'playing' || freeHints <= 0) return;
    app.fx.click();
    const mv = solverHint(session);
    if (!mv) return;
    freeHints--;
    const p = session.tray[mv.slot];
    if (p.rot !== mv.rot) { setRotation(p, mv.rot); renderTray(); }
    clearPreview();
    const b = session.board;
    mv.piece.cells.forEach(([dr, dc]) => cells[b.idx(mv.r + dr, mv.c + dc)].classList.add('is-hint'));
    slots[mv.slot].querySelector('.pw-piece')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 500, iterations: 2 });
    setTimeout(() => cells.forEach((c) => c.classList.remove('is-hint')), 3000);
    renderHud();
  }

  // ───────── pause & end flows ─────────
  function pause() {
    app.fx.click();
    let close;
    close = openModal([
      h('h2', {}, 'Paused'),
      ...app.settingsToggles(),
      h('div', { class: 'pw-modal-actions' },
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => close() }, 'Resume'),
        h('div', { class: 'pw-modal-row' },
          h('button', { class: 'pw-btn', onclick: () => { close(); restart(); }, html: ICONS.restart }, 'Restart'),
          h('button', { class: 'pw-btn', onclick: () => { close(); app.howTo(); }, html: ICONS.help }, 'Help')),
        h('button', { class: 'pw-btn pw-btn--ghost pw-btn--block', onclick: () => { close(); leave(); } }, mode === 'level' ? 'Back to map' : 'Home')),
    ], { dismissible: true, label: 'Paused' });
  }

  function restart() {
    if (mode === 'endless') commitEndless();
    session.reset();
    busy = false; freeHints = 1; committed = { lines: 0, counted: false };
    shownScore = 0;
    buildBoard(); layout();
    renderAll(true);
  }

  function leave() {
    if (mode === 'endless') commitEndless();
    app.show(mode === 'level' ? 'map' : 'home');
  }

  // Records Endless progress. Safe to call repeatedly: best is a max, lines count once.
  let committed = { lines: 0, counted: false };
  function commitEndless() {
    if (session.moves === 0) return null;
    const delta = session.score.lines - committed.lines;
    committed.lines = session.score.lines;
    const res = st.recordEndless({ score: session.score.score, bestStreak: session.score.bestStreak, lines: delta, stage: session.stage, countGame: !committed.counted });
    committed.counted = true;
    return res;
  }

  function starsEl(n) {
    return h('div', { class: 'pw-big-stars', html: [1, 2, 3].map((k) => `<span class="${k <= n ? 'pw-star-on' : 'pw-star-off'}">${ICONS.star}</span>`).join('') });
  }
  function celebrateStars(n) { for (let k = 0; k < n; k++) setTimeout(() => app.fx.star(k), 200 + k * 180); }

  function onWin() {
    if (mode === 'daily') return dailyOver(true);
    const par = PAR[level.id];
    const s = session.stars(par);
    st.completeLevel(level.id, s);
    app.fx.win();
    celebrateStars(s);
    // finishing a world's last level opens the next world
    const unlockedWorld = level.id % 12 === 0 && level.id < 60 && st.data.seenWorlds <= level.world + 1 ? WORLDS[level.world + 1] : null;
    if (unlockedWorld) { st.data.seenWorlds = level.world + 2; st.save(); setTimeout(() => app.fx.levelUp(), 900); }
    const next = level.id < 60 ? level.id + 1 : null;
    let close;
    close = openModal([
      h('h2', {}, level.id === 60 ? 'Champion!' : 'Complete!'),
      starsEl(s),
      s < 3 && par ? h('p', { class: 'pw-sub' }, `Finish in ${s === 2 ? par.three : par.two} moves or fewer for ${s === 2 ? 3 : 2} stars.`) : null,
      h('p', { class: 'pw-win-line' }, h('span', { class: 'pw-pill' }, `${session.moves} ${session.moves === 1 ? "move" : "moves"}`), h('span', { class: 'pw-pill' }, `${fmt(session.score.score)} pts`)),
      unlockedWorld ? h('div', { class: 'pw-world-unlock', style: { '--wc': unlockedWorld.accent } }, h('span', { html: ICONS.map }), h('div', {}, h('small', {}, 'World unlocked'), h('b', {}, unlockedWorld.name))) : null,
      h('div', { class: 'pw-modal-actions' },
        next ? h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: async () => { close(); await app.monetization.afterLevel(); app.levelIntro(next); } }, 'Next level', h('span', { html: ICONS.play })) : h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => { close(); app.show('map'); } }, 'World map'),
        h('div', { class: 'pw-modal-row' },
          h('button', { class: 'pw-btn', onclick: () => { close(); restart(); }, html: ICONS.restart }, 'Replay'),
          h('button', { class: 'pw-btn', onclick: () => { close(); app.show('map'); }, html: ICONS.map }, 'Map'))),
    ], { label: 'Level complete' });
  }

  function onLose() {
    if (mode === 'endless') return endlessOver();
    if (mode === 'daily') return dailyOver(false);
    app.fx.lose();
    const why = session.failReason === 'moves' ? 'Out of moves' : session.failReason === 'pieces' ? 'Out of pieces' : 'No room left';
    let close;
    close = openModal([
      h('h2', {}, why),
      h('div', { class: 'pw-obj-list' }, ...session.objectives.map((o) => h('div', { class: `pw-obj${o.done ? ' is-done' : ''}` }, h('i', {}, o.done ? '✓' : objIcon(o)), h('span', { style: { flex: 1 } }, objectiveText(o)), h('span', { class: 'pw-obj-count' }, objectiveShort(o))))),
      h('div', { class: 'pw-modal-actions' },
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => { close(); restart(); }, html: ICONS.restart }, 'Try again'),
        session.canUndo() && st.data.login.tokens > 0 ? h('button', { class: 'pw-btn pw-btn--sky pw-btn--block', onclick: () => { close(); busy = false; undo(); }, html: ICONS.undo }, `Undo last move (${st.data.login.tokens} free)`) : null,
        h('button', { class: 'pw-btn pw-btn--ghost pw-btn--block', onclick: () => { close(); app.show('map'); } }, 'Back to map')),
    ], { label: why });
  }

  function endlessOver() {
    app.fx.lose();
    const prevBest = st.data.endless.best;
    const isBest = session.score.score > prevBest;
    commitEndless();
    let close;
    close = openModal([
      h('h2', {}, isBest ? 'New best!' : 'Game over'),
      h('div', { class: 'pw-stat-grid' },
        h('div', { class: 'pw-stat is-hero' }, h('b', {}, fmt(session.score.score)), h('span', {}, 'score')),
        h('div', { class: 'pw-stat' }, h('b', {}, fmt(Math.max(prevBest, session.score.score))), h('span', {}, 'best')),
        h('div', { class: 'pw-stat' }, h('b', {}, String(session.score.lines)), h('span', {}, 'lines')),
        h('div', { class: 'pw-stat' }, h('b', {}, `×${session.score.bestStreak}`), h('span', {}, 'best combo')),
        h('div', { class: 'pw-stat' }, h('b', {}, String(session.stage + 1)), h('span', {}, 'boards'))),
      h('div', { class: 'pw-modal-actions' },
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => { close(); restart(); }, html: ICONS.restart }, 'Play again'),
        h('div', { class: 'pw-modal-row' },
          h('button', { class: 'pw-btn', html: ICONS.share, onclick: () => shareText(app, `I scored ${fmt(session.score.score)} in GRID POP Endless: ${session.score.lines} lines, best combo ×${session.score.bestStreak}, ${session.stage + 1} board shapes.`) }, 'Share'),
          h('button', { class: 'pw-btn', html: ICONS.home, onclick: () => { close(); leave(); } }, 'Home'))),
    ], { label: 'Game over' });
  }

  function dailyOver(won) {
    const limit = session.moveLimit;
    const stars = won ? (session.moves <= Math.ceil(limit * 0.6) ? 3 : session.moves <= Math.ceil(limit * 0.8) ? 2 : 1) : 0;
    const res = st.recordDaily(today, { score: session.score.score, moves: session.moves, stars, done: won });
    if (won) { app.fx.win(); celebrateStars(stars); } else app.fx.lose();
    let close;
    close = openModal([
      h('h2', {}, won ? 'Daily complete!' : 'Not this time'),
      won ? starsEl(stars) : null,
      h('div', { class: 'pw-stat-grid' },
        h('div', { class: 'pw-stat is-hero' }, h('b', {}, fmt(session.score.score)), h('span', {}, 'score')),
        h('div', { class: 'pw-stat' }, h('b', {}, String(session.moves)), h('span', {}, 'moves')),
        h('div', { class: 'pw-stat' }, h('b', {}, res.best.done ? `${'★'.repeat(res.best.stars)}` : '—'), h('span', {}, 'today’s best'))),
      h('div', { class: 'pw-modal-actions' },
        won ? h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', html: ICONS.share, onclick: () => shareText(app, dailyShare(session, today, stars)) }, 'Share result')
          : h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', html: ICONS.restart, onclick: () => { close(); restart(); } }, 'Try again'),
        h('div', { class: 'pw-modal-row' },
          won ? h('button', { class: 'pw-btn', html: ICONS.restart, onclick: () => { close(); restart(); } }, 'Replay') : null,
          h('button', { class: 'pw-btn', html: ICONS.home, onclick: () => { close(); app.show('home'); } }, 'Home'))),
    ], { label: 'Daily result' });
  }

  // First time a level has colour dots, show what to do with them.
  function maybeTeachDots() {
    const dotObj = session.objectives.find((o) => o.type === 'targets' || o.type === 'colorseq');
    if (!dotObj) return;
    st.data.tips = st.data.tips || {};
    if (st.data.tips.dots) return;
    st.data.tips.dots = 1;
    st.save();
    let first = 1;
    for (let i = 0; i < session.board.n; i++) if (session.board.target[i] >= 0) { first = session.board.target[i]; break; }
    const cellEl = (cls, inner) => h('div', { class: `pw-cell ${cls}` }, inner || null);
    let close;
    setTimeout(() => {
      if (destroyed) return;
      close = openModal([
        h('h2', {}, 'Match the dots'),
        h('div', { class: 'pw-teach' },
          cellEl('', h('span', { class: `pw-target pw-c${first}` })),
          h('b', {}, '+'),
          cellEl(`is-block pw-c${first}`),
          h('b', {}, '='),
          h('span', { class: 'pw-teach-ok' }, '✓')),
        h('p', { class: 'pw-sub' }, `Cover each dot with a block of the same colour. A different colour doesn't count.`),
        dotObj.type === 'colorseq' ? h('p', { class: 'pw-sub' }, 'Match them in the order shown in the goal.') : null,
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => close() }, 'Got it'),
      ], { dismissible: true, label: 'Match the dots' });
    }, 350);
  }

  // ───────── lifecycle ─────────
  const onResize = () => { layout(); renderTray(); };
  window.addEventListener('resize', onResize);
  cleanupFns.push(() => window.removeEventListener('resize', onResize));
  const onHide = () => { if (mode === 'endless') commitEndless(); };
  window.addEventListener('pagehide', onHide);
  cleanupFns.push(() => window.removeEventListener('pagehide', onHide));

  return {
    el,
    mounted() {
      buildBoard();
      renderObjectives(); renderHud();
      layout();
      renderAll(true);
      if (session.status !== 'playing') { busy = true; setTimeout(onLose, 300); }
      requestAnimationFrame(() => { layout(); renderTray(); });
      wrongNudged = false;
      maybeTeachDots();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(countRaf);
      if (mode === 'endless') commitEndless();
      document.querySelectorAll('.pw-drag').forEach((g) => g.remove());
      cleanupFns.forEach((f) => f());
    },
    _session: session, // exposed for automated tests
  };
}

function dailyShare(session, key, stars) {
  return `GRID POP Daily ${key}\n${session.shapeName} board · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}\nSolved in ${session.moves} moves · ${fmt(session.score.score)} pts`;
}
