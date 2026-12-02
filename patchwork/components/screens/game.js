// Gameplay screen: shaped board, tray, drag & drop, HUD and end-of-game flows.
import { h, fmt } from '../dom.js?v=mx5jgpn3';
import { ICONS } from '../icons.js?v=mx5jgpn3';
import { Session } from '../../engine/session.js?v=mx5jgpn3';
import { BLOCK, STONE, ICE, THAWED, VOID, BOMB } from '../../engine/board.js?v=mx5jgpn3';
import { fitsAnyRotation } from '../../engine/generator.js?v=mx5jgpn3';
import { objectiveText, objectiveShort, lineLabel, objIcon, COLOR_NAMES } from '../../engine/objectives.js?v=mx5jgpn3';
import { hint as solverHint } from '../../engine/solver.js?v=mx5jgpn3';
import { setRotation } from '../../engine/pieces.js?v=mx5jgpn3';
import { getLevel } from '../../levels/levels.js?v=mx5jgpn3';
import { PAR } from '../../levels/par.js?v=mx5jgpn3';
import { worldScenery } from '../scenery.js?v=mx5jgpn3';
import { makeCandy } from '../candy.js?v=mx5jgpn3';
import { WORLDS } from '../../levels/worlds.js?v=mx5jgpn3';
import { openModal } from '../modal.js?v=mx5jgpn3';
import { dateKey } from '../../engine/rng.js?v=mx5jgpn3';
import { shareText } from '../share.js?v=mx5jgpn3';
import { drawSilhouette } from '../shape.js?v=mx5jgpn3';

const MULTI_WORDS = ['', '', 'Double!', 'Triple!', 'Quad!', 'Spectacular!', 'Legendary!'];
const PRAISE = ['Nice!', 'Great!', 'Sweet!', 'Good job!', 'Lovely!', 'Yay!'];
let praiseIx = 0;
const STREAK_WORDS = ['', '', '2 in a row!', '3 in a row!', '4 in a row!', 'On fire!', 'Unstoppable!'];
const HAND = '<svg viewBox="0 0 48 56"><path d="M18 6a5 5 0 0 1 10 0v18l2-1a5 5 0 0 1 4 0l1 1a5 5 0 0 1 6 2l1 2a5 5 0 0 1 4 5v9c0 8-6 14-14 14h-6c-5 0-9-3-11-7L7 37a5 5 0 0 1 8-6l3 4z" fill="#fff" stroke="#6A4322" stroke-width="3" stroke-linejoin="round"/><path d="M28 26v8M35 27v7M42 31v4" stroke="#6A4322" stroke-width="2.5" stroke-linecap="round"/></svg>';
const BOMB_SVG = '<svg class="pw-bomb" viewBox="0 0 40 40" aria-hidden="true"><defs><radialGradient id="pwBombG" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#6B6B80"/><stop offset=".55" stop-color="#2A2A3A"/><stop offset="1" stop-color="#12121C"/></radialGradient></defs>'
  + '<path class="pw-bomb-fuse" d="M26 10 q4 -6 9 -4" fill="none" stroke="#C9A27A" stroke-width="2.6" stroke-linecap="round"/>'
  + '<rect x="21" y="8" width="8" height="7" rx="2" fill="#4A4A5C" transform="rotate(38 25 11.5)"/>'
  + '<circle cx="18" cy="23" r="13" fill="url(#pwBombG)"/>'
  + '<ellipse cx="13" cy="17" rx="4.5" ry="3" fill="#fff" opacity=".45" transform="rotate(-30 13 17)"/>'
  + '<g class="pw-bomb-spark"><path d="M35 2 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6z" fill="#FFD23F"/><circle cx="35" cy="6.6" r="1.6" fill="#FF6A2B"/></g></svg>';
const MECH = {
  rotate: { name: 'Rotating pieces', icon: '↻' },
  stone: { name: 'Stones', icon: '⬣' },
  dots: { name: 'Colour dots', icon: '◎' },
  bomb: { name: 'Bombs', icon: '💣' },
  multi: { name: 'Double clears', icon: '✦' },
  colorline: { name: 'One-colour lines', icon: '▬' },
  ice: { name: 'Ice', icon: '❄' },
  seq: { name: 'Numbered lines', icon: '#' },
};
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
  const movesEl = h('div', { class: 'pw-moves-badge', 'aria-label': 'Moves left' }, h('b', {}, ''), h('span', {}, 'moves'));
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

  const endless = mode === 'endless';
  const hud = h('div', { class: `pw-hud${endless ? '' : ' is-goal-mode'}` },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Pause', html: ICONS.pause, onclick: () => pause() }),
    h('div', { class: 'pw-hud-mid' }, h('div', { class: 'pw-hud-label' }, h('b', {}, label), shapeLabel), endless ? scoreEl : null, endless ? comboMeter : null),
    h('div', { class: 'pw-hud-side' }, endless ? bestEl : levelPar ? starGoal : null));

  // Goals are the hero in Journey and Daily: a card per goal with a progress bar, plus moves left
  const goalList = h('div', { class: 'pw-goal-list' });
  const objRow = h('div', { class: 'pw-goals' }, goalList);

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
  const undoBtn = h('button', { class: 'pw-icon-btn', 'aria-label': 'Undo', html: ICONS.undo, onclick: () => (undoBtn.classList.contains('is-off') ? sayNo(undoBtn, undoWhyNot()) : undo()) });
  undoBtn.append(tokenBadge);
  const hintBadge = h('span', { class: 'pw-badge' }, '1');
  const hintBtn = h('button', { class: 'pw-icon-btn', 'aria-label': 'Hint', html: ICONS.bulb, onclick: () => (hintBtn.classList.contains('is-off') ? sayNo(hintBtn, freeHints <= 0 ? 'One hint per game' : null) : showHint()) });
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
      c.className = 'pw-cell' + ((((i / b.w) | 0) + (i % b.w)) % 2 ? ' is-alt' : '') + (k === VOID ? ' is-void' : k === BLOCK ? ` is-block pw-c${b.color[i]}` : k === STONE ? ' is-stone' : k === ICE ? ' is-ice' : k === THAWED ? ' is-thawed' : k === BOMB ? ' is-bomb' : '');
      c.textContent = '';
      if (k === BOMB) c.insertAdjacentHTML('beforeend', BOMB_SVG);
      if (k === BLOCK) c.append(makeCandy());
      if (t >= 0) c.append(h('span', { class: `pw-target pw-c${t}${lockedColor != null && lockedColor !== t ? ' is-locked' : ''}` }));
    }
  }

  function renderPiece(p, sizeVar = '--pw-mini') {
    const wrap = h('div', { class: 'pw-piece' });
    wrap.style.gridTemplateColumns = `repeat(${p.w}, var(${sizeVar}))`;
    wrap.style.gridTemplateRows = `repeat(${p.h}, var(${sizeVar}))`;
    p.cells.forEach(([r, c], k) => {
      const pc = h('div', { class: `pw-pc pw-c${p.colors[k]}` }, makeCandy());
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
    const seq = session.objectives.find((o) => o.type === 'colorseq');
    if (seq) { const rank = (c) => { const k = seq.order.indexOf(c); return k < seq.index ? 99 : k; }; cols.sort((a, z) => rank(a) - rank(z)); }
    else cols.sort((a, z) => a - z);
    return h('span', { class: 'pw-obj-dots', 'aria-hidden': 'true' }, ...cols.slice(0, 6).map((c) => h('i', { class: `pw-c${c}` })));
  }

  function goalRatio(o) { return o.total ? Math.min(1, Math.min(o.progress, o.total) / o.total) : (o.done ? 1 : 0); }
  function renderObjectives(pulse = false) {
    if (mode === 'endless') return;
    goalList.textContent = '';
    session.objectives.forEach((o, k) => {
      const card = h('div', {
        class: `pw-goal${o.done ? ' is-done' : ''}${pulse && pulse.has?.(k) ? ' is-bump' : ''}`,
        'data-goal': k,
        'aria-label': `Goal: ${objectiveText(o)}, ${objectiveShort(o)}`,
      },
      o.done ? h('span', { class: 'pw-goal-ico' }, '✓') : null,
      h('div', { class: 'pw-goal-main' },
        h('div', { class: 'pw-goal-top' }, h('span', { class: 'pw-goal-text' }, objectiveText(o)),
          !o.done && (o.type === 'targets' || o.type === 'colorseq') ? dotsLeft() : null),
        h('div', { class: 'pw-goal-bar' }, h('i', { style: { width: `${goalRatio(o) * 100}%` } }))),
      h('b', { class: 'pw-goal-count' }, objectiveShort(o)));
      goalList.append(card);
    });
    if (Number.isFinite(session.movesLeft)) { if (movesEl.parentNode !== objRow) objRow.append(movesEl); } else movesEl.remove();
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
    if (endless) renderScore();
    renderStarGoal();
    if (mode !== 'endless') {
      const left = session.movesLeft;
      movesEl.firstChild.textContent = String(left);
      movesEl.lastChild.textContent = left === 1 ? 'move' : 'moves';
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
    setOff(undoBtn, busy || !session.canUndo() || tokens <= 0);
    hintBadge.style.display = freeHints > 0 ? '' : 'none';
    setOff(hintBtn, busy || session.status !== 'playing' || freeHints <= 0);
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
    for (const c of cells) { c.classList.remove('is-ghost', 'is-will-clear', 'is-danger', 'is-armed', 'pw-c0', 'pw-c1', 'pw-c2', 'pw-c3', 'pw-c4', 'pw-c5', 'is-hint'); c.style.removeProperty('--pw-c'); }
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
    // lift: start at the tray size and grow to board size with a squash-and-stretch
    const mini = pe ? pe.getBoundingClientRect().width / Math.max(1, drag.p.w * pitch - gap) : 0.5;
    inner.style.setProperty('--s0', Math.min(1, mini).toFixed(3));
    const tilt = h('div', { class: 'pw-drag-tilt' }, inner);
    const g = h('div', { class: 'pw-drag' }, tilt);
    drag.tilt = tilt; drag.px = null;
    wantDots(drag.p);
    hideCoach(true);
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
    lookAt(x + ghost.offsetWidth / 2, y + ghost.offsetHeight / 2);
    // lean into the motion like the piece has weight
    if (drag.tilt) {
      const vx = drag.px == null ? 0 : x - drag.px;
      drag.px = x;
      drag.lean = (drag.lean || 0) * 0.6 + Math.max(-12, Math.min(12, vx * 0.9)) * 0.4;
      drag.tilt.style.transform = `rotate(${drag.lean.toFixed(1)}deg)`;
    }
    const o = gridOrigin();
    const c = Math.round((x - o.x) / pitch);
    const r = Math.round((y - o.y) / pitch);
    const key = r + ',' + c;
    if (drag.lastKey === key) return;
    drag.lastKey = key;
    drag.colorClash = null;
    drag.bomb = null;
    ghost.classList.remove('is-danger');
    if (session.board.canPlace(p, r, c)) { drag.anchor = [r, c]; showPreview(p, r, c); ghost.classList.remove('is-bad'); }
    else if (session.board.touchesBomb(p, r, c)) {
      // allowed, but it will blow up: make that unmistakable
      drag.anchor = null; clearPreview();
      drag.bomb = [r, c];
      ghost.classList.remove('is-bad'); ghost.classList.add('is-danger');
      const b = session.board;
      p.cells.forEach(([dr, dc]) => { const i = b.idx(r + dr, c + dc); cells[i].classList.add(b.kind[i] === BOMB ? 'is-armed' : 'is-danger'); });
      if (!drag.warned) { drag.warned = true; app.fx.fuse(); }
    }
    else {
      drag.anchor = null; clearPreview();
      drag.colorClash = colourClash(p, r, c);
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
    if (d.bomb && !d.anchor && e.type !== 'pointercancel') {
      const o = gridOrigin();
      const [br, bc] = d.bomb;
      busy = true;
      d.ghost.classList.add('is-snap');
      d.ghost.style.transform = `translate3d(${o.x + bc * pitch}px, ${o.y + br * pitch}px, 0)`;
      setTimeout(() => { d.ghost.remove(); unwantDots(); clearPreview(); if (!destroyed) explode(d.slot, br, bc); }, 90);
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
        unwantDots();
        lookAway();
        if (destroyed) return;
        clearPreview();
        commit(d.slot, ar, ac);
      }, 90);
    } else {
      clearPreview();
      unwantDots();
      lookAway();
      const bad = d.ghost.classList.contains('is-bad');
      returnGhost(d);
      if (e.type !== 'pointercancel' && bad) {
        app.fx.invalid(); boardEl.classList.remove('is-shake'); void boardEl.offsetWidth; boardEl.classList.add('is-shake');
        if (d.colorClash) colourNudge(d.colorClash);
      }
      showCoachAgain();
    }
  }

  function returnGhost(d) {
    const pe = d.slotEl.querySelector('.pw-piece');
    const target = pe ? pe.getBoundingClientRect() : d.slotEl.getBoundingClientRect();
    d.ghost.classList.add('is-return');
    const scale = target.width / (d.p.w * pitch - gap);
    const inner = d.ghost.querySelector('.pw-drag-piece');
    if (inner) inner.style.animation = 'none';
    if (d.tilt) d.tilt.style.transform = '';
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

  // ───────── faces: eyes follow the piece you're holding ─────────
  function lookAt(px, py) {
    const g = gridEl.getBoundingClientRect();
    const b = session.board;
    for (let i = 0; i < cells.length; i++) {
      if (b.kind[i] !== BLOCK) continue;
      const cx = g.left + (i % b.w) * pitch + cell / 2, cy = g.top + Math.floor(i / b.w) * pitch + cell / 2;
      const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / (cell * 1.5));
      cells[i].style.setProperty('--lx', ((dx / d) * k).toFixed(2));
      cells[i].style.setProperty('--ly', ((dy / d) * k).toFixed(2));
    }
  }
  function lookAway() { for (const c of cells) { c.style.removeProperty('--lx'); c.style.removeProperty('--ly'); } }
  function mood(elms, cls, ms) {
    elms.forEach((e) => e && e.classList.add(cls));
    if (ms) setTimeout(() => elms.forEach((e) => e && e.classList.remove(cls)), ms);
  }

  // ───────── colour dots while dragging ─────────
  function wantDots(p) {
    const b = session.board, cols = new Set(p.colors);
    for (let i = 0; i < b.n; i++) if (b.target[i] >= 0) cells[i].classList.add(cols.has(b.target[i]) ? 'is-want' : 'is-dim');
  }
  function unwantDots() { for (const c of cells) c.classList.remove('is-want', 'is-dim'); }
  // the piece fits here except that a cell would land on a dot of another colour
  function colourClash(p, r, c) {
    const b = session.board;
    if (r < 0 || c < 0 || r + p.h > b.h || c + p.w > b.w) return null;
    let clash = null;
    for (let k = 0; k < p.cells.length; k++) {
      const i = b.idx(r + p.cells[k][0], c + p.cells[k][1]);
      if (b.kind[i] !== 0) return null;
      if (b.target[i] >= 0 && b.target[i] !== p.colors[k] && !clash) clash = { i, color: b.target[i] };
    }
    return clash;
  }
  let nudgeAt = 0;
  function colourNudge({ i, color }) {
    cells[i].classList.remove('is-refuse'); void cells[i].offsetWidth; cells[i].classList.add('is-refuse');
    setTimeout(() => cells[i]?.classList.remove('is-refuse'), 700);
    if (performance.now() - nudgeAt > 2500) { nudgeAt = performance.now(); app.toast(`That dot only takes ${COLOR_NAMES[color]}`); }
  }

  // ───────── disabled buttons say "no" ─────────
  function setOff(btn, off) { btn.classList.toggle('is-off', off); btn.setAttribute('aria-disabled', off ? 'true' : 'false'); btn.disabled = false; }
  function sayNo(btn, why) {
    app.fx.no();
    btn.classList.remove('is-no'); void btn.offsetWidth; btn.classList.add('is-no');
    if (why) app.toast(why);
  }
  function undoWhyNot() {
    if (st.data.login.tokens <= 0) return 'No undos left · a free one tomorrow';
    if (!session.canUndo()) return 'Nothing to undo yet';
    return null;
  }

  // ───────── flying tokens (goal progress, coins) ─────────
  function fly(fromX, fromY, toEl, cls, delay = 0, onLand) {
    if (!toEl) { onLand && setTimeout(onLand, delay); return; }
    const t = h('div', { class: `pw-token ${cls}` });
    document.body.append(t);
    const to = toEl.getBoundingClientRect();
    const tx = to.left + to.width / 2, ty = to.top + to.height / 2;
    const mx = (fromX + tx) / 2 + (Math.random() - 0.5) * 60, my = Math.min(fromY, ty) - 60;
    t.style.left = '0px'; t.style.top = '0px';
    const anim = t.animate([
      { transform: `translate(${fromX}px, ${fromY}px) translate(-50%, -50%) scale(.4)`, opacity: 0 },
      { transform: `translate(${fromX}px, ${fromY - 18}px) translate(-50%, -50%) scale(1.25)`, opacity: 1, offset: 0.18 },
      { transform: `translate(${mx}px, ${my}px) translate(-50%, -50%) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.55)`, opacity: 0.9 },
    ], { duration: 620, delay, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' });
    anim.onfinish = () => { t.remove(); if (!destroyed) onLand && onLand(); };
  }
  function bump(elm) { if (!elm) return; elm.classList.remove('is-bump'); void elm.offsetWidth; elm.classList.add('is-bump'); }
  function boardPoint(x, y) { const r = boardEl.getBoundingClientRect(); return [r.left + x, r.top + y]; }

  // ───────── idle life: an occasional shine across a block ─────────
  const shineTimer = setInterval(() => {
    if (drag || destroyed || document.hidden) return;
    const blocks = cells.filter((c) => c.classList.contains('is-block'));
    if (!blocks.length) return;
    const c = blocks[Math.floor(Math.random() * blocks.length)];
    c.classList.add('is-shine');
    setTimeout(() => c.classList.remove('is-shine'), 950);
    const d = blocks[Math.floor(Math.random() * blocks.length)];
    if (d !== c) { d.classList.add('is-idle'); setTimeout(() => d.classList.remove('is-idle'), 1300); }
    // a few friends blink
    for (let k = 0; k < Math.min(3, blocks.length); k++) {
      const e = blocks[Math.floor(Math.random() * blocks.length)];
      if (!e.classList.contains('is-dead')) { e.classList.add('is-blink'); setTimeout(() => e.classList.remove('is-blink'), 140); }
    }
    const trayPcs = slots.flatMap((sl) => [...sl.querySelectorAll('.pw-pc')]);
    if (trayPcs.length && Math.random() < 0.6) {
      const e = trayPcs[Math.floor(Math.random() * trayPcs.length)];
      if (!e.classList.contains('is-dead')) { e.classList.add('is-blink'); setTimeout(() => e.classList.remove('is-blink'), 140); }
    }
  }, 1500);
  cleanupFns.push(() => clearInterval(shineTimer));

  // ───────── placing & effects ─────────
  function cellCenter(i) {
    const b = session.board;
    const r = Math.floor(i / b.w), c = i % b.w;
    return { x: PAD + c * pitch + cell / 2, y: PAD + r * pitch + cell / 2 };
  }

  function commit(slot, r, c) {
    const prevBoard = session.board;
    const before = session.objectives.map((o) => Math.min(o.progress, o.total ?? o.progress));
    const ev = session.place(slot, r, c);
    if (!ev) { app.fx.invalid(); renderTray(); return; }
    const { result, scoreInfo } = ev;
    const center = (i) => ({ x: PAD + (i % prevBoard.w) * pitch + cell / 2, y: PAD + Math.floor(i / prevBoard.w) * pitch + cell / 2 });
    const mid = center((r + Math.floor(ev.piece.h / 2)) * prevBoard.w + c + Math.floor(ev.piece.w / 2));
    app.fx.land(ev.piece.cells.length, ev.piece.colors[0]);

    // landing: squash and bounce, with a puff of dust under the piece
    if (!ev.morph) {
      renderBoard();
      result.placed.forEach((i, k) => {
        if (session.board.kind[i] !== BLOCK) return;
        cells[i].classList.remove('is-placed'); void cells[i].offsetWidth; cells[i].classList.add('is-placed');
        cells[i].style.animationDelay = `${k * 0.015}s`;
      });
      mood(result.placed.map((i) => cells[i]), 'is-happy', 900);
    }
    const placedSet = new Set(ev.piece.cells.map(([dr, dc]) => (r + dr) * prevBoard.w + c + dc));
    for (const i of placedSet) if (!placedSet.has(i + prevBoard.w)) {
      const { x, y } = center(i);
      for (const side of [-1, 1]) puff(x + side * cell * 0.3, y + cell / 2, side);
    }

    // clears: each block squishes, flashes and bursts into crumbs of its colour, rippling outward
    const crumbColors = [];
    result.cleared.forEach(({ i, color }) => {
      const { x, y } = center(i);
      const delay = Math.min(300, Math.hypot(x - mid.x, y - mid.y) / pitch * 28);
      const pop = h('div', { class: `pw-pop pw-c${color}` }, makeCandy());
      Object.assign(pop.style, { left: x - cell / 2 + 'px', top: y - cell / 2 + 'px', width: cell + 'px', height: cell + 'px', animationDelay: `${delay}ms` });
      fxLayer.append(pop);
      setTimeout(() => pop.remove(), 600 + delay);
      setTimeout(() => { if (destroyed) return; crumbs(x, y, color, 5); flashDot(x, y); }, delay + 160);
      crumbColors.push(color);
    });
    if (crumbColors.length) app.fx.crumbs(crumbColors);

    // stones: a line through a stone cracks it and knocks pebbles off (the stone stays)
    const hitStones = new Set();
    for (const rr of result.rows || []) for (const i of prevBoard.rowCells(rr)) if (prevBoard.kind[i] === STONE) hitStones.add(i);
    for (const cc of result.cols || []) for (const i of prevBoard.colCells(cc)) if (prevBoard.kind[i] === STONE) hitStones.add(i);
    if (hitStones.size && !ev.morph) {
      app.fx.stone();
      for (const i of hitStones) {
        cells[i].classList.remove('is-hit'); void cells[i].offsetWidth; cells[i].classList.add('is-hit');
        const { x, y } = center(i); crumbs(x, y, 'stone', 5);
      }
    }
    // ice: the first hit cracks it, the second shatters it
    if (result.thawed.length && !ev.morph) {
      app.fx.crack();
      for (const i of result.thawed) { cells[i].classList.remove('is-cracking'); void cells[i].offsetWidth; cells[i].classList.add('is-cracking'); }
    }
    if (result.removed.length) {
      app.fx.shatter();
      for (const i of result.removed) { const { x, y } = center(i); crumbs(x, y, 'ice', 6); }
    }

    // dots: the block "gulps" the dot
    result.collected.forEach(({ i }) => {
      if (!ev.morph && cells[i]) { cells[i].classList.remove('is-gulp'); void cells[i].offsetWidth; cells[i].classList.add('is-gulp'); }
    });
    if (result.collected.length) app.fx.gulp();

    if (result.lines) {
      app.fx.beam();
      for (const rr of result.rows || []) sweep('row', rr, prevBoard, mid);
      for (const cc of result.cols || []) sweep('col', cc, prevBoard, mid);
      boardEl.classList.remove('is-glow', 'is-thump'); void boardEl.offsetWidth; boardEl.classList.add('is-glow', 'is-thump');
      setTimeout(() => boardEl.classList.remove('is-glow', 'is-thump'), 700);
      app.fx.clear(result.lines, scoreInfo.streak);
      app.fx.wow(result.lines);
      // everyone on the board goes "wooow"
      mood([...cells.filter((c) => c.classList.contains('is-block')), ...fxLayer.querySelectorAll('.pw-pop')], 'is-wow', 800);
      if (scoreInfo.streak > 1) app.fx.combo(scoreInfo.streak);
      if (result.lines >= 2 || scoreInfo.streak >= 3) { el.classList.remove('is-quake'); void el.offsetWidth; el.classList.add('is-quake'); }
    }

    if (endless) {
      floatText(`+${scoreInfo.gained}`, mid.x, mid.y);
      // points travel to the score as coins
      if (result.lines) {
        const n = Math.min(6, 2 + result.lines * 2);
        for (let k = 0; k < n; k++) {
          const [fx, fy] = boardPoint(mid.x + (Math.random() - 0.5) * cell * 2, mid.y + (Math.random() - 0.5) * cell);
          fly(fx, fy, scoreEl, 'is-coin', 80 + k * 55, () => { app.fx.coin(k); bump(scoreEl); });
        }
      }
    }
    if (result.lines >= 2) banner(MULTI_WORDS[Math.min(result.lines, 6)], result.lines);
    else if (scoreInfo.streak >= 2 && result.lines) banner(endless ? `Combo ×${scoreInfo.mult % 1 ? scoreInfo.mult.toFixed(1) : scoreInfo.mult}` : STREAK_WORDS[Math.min(scoreInfo.streak, 6)], 2);
    else if (result.lines) banner(PRAISE[(praiseIx++) % PRAISE.length], 1);
    if (ev.cleanSweep && endless) setTimeout(() => banner('Clean sweep! +300'), 500);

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

    renderTray(ev.refilled);
    renderHud();
    placeLanes();

    // goal progress flies from the board into its goal card, which bounces as each token lands
    const gained = session.objectives.map((o, k) => Math.min(o.progress, o.total ?? o.progress) - before[k]);
    const anyGain = gained.some((g) => g > 0);
    if (mode !== 'endless' && anyGain) {
      let tokens = 0;
      const bumped = new Set();
      const land = (k) => () => {
        if (!bumped.has(k)) { bumped.add(k); renderObjectives(new Set([k])); }
        else bump(goalList.querySelector(`[data-goal="${k}"]`));
        app.fx.tick(tokens++);
      };
      gained.forEach((g, k) => {
        if (g <= 0) return;
        const o = session.objectives[k];
        const target = goalList.querySelector(`[data-goal="${k}"]`);
        let sources;
        if ((o.type === 'targets' || o.type === 'colorseq') && result.collected.length) {
          sources = result.collected.map(({ i, color }) => ({ ...center(i), cls: `is-dot pw-c${color}` }));
        } else if ((o.type === 'ice' || o.type === 'thaw') && (result.thawed.length || result.removed.length)) {
          sources = [...result.thawed, ...result.removed].map((i) => ({ ...center(i), cls: 'is-ice' }));
        } else if (result.lines) {
          sources = [...(result.rows || []).map((rr) => lineCenter('row', rr, prevBoard)), ...(result.cols || []).map((cc) => lineCenter('col', cc, prevBoard))].map((p) => ({ ...p, cls: 'is-star' }));
        } else sources = [{ ...mid, cls: 'is-star' }];
        sources.slice(0, Math.max(1, Math.min(4, g))).forEach((p, j) => {
          const [fx, fy] = boardPoint(p.x, p.y);
          fly(fx, fy, target, p.cls, 180 + j * 90, land(k));
        });
      });
      setTimeout(() => { if (!destroyed) renderObjectives(); }, 1300); // settle, whatever happened to the tokens
    } else renderObjectives();
    afterMoveCoach(result);

    if (session.status !== 'playing') {
      busy = true;
      renderHud();
      setTimeout(() => { if (!destroyed) (session.status === 'won' ? onWin() : onLose()); }, session.status === 'won' ? (anyGain ? 1000 : 600) : 700);
    }
  }

  // ───────── BOOM ─────────
  function explode(slot, r, c) {
    const ev = session.detonate(slot, r, c);
    if (!ev) { busy = false; return; }
    stopCoach();
    const b = session.board;
    app.fx.boom();
    const flash = h('div', { class: 'pw-boom-flash' });
    document.body.append(flash);
    setTimeout(() => flash.remove(), 700);
    el.classList.remove('is-boom'); void el.offsetWidth; el.classList.add('is-boom');
    lookAway();
    mood([...cells.filter((c) => c.classList.contains('is-block')), ...slots.flatMap((sl) => [...sl.querySelectorAll('.pw-pc')])], 'is-dead');
    // the piece lands for an instant, then everything around the bomb is blasted
    ev.piece.cells.forEach(([dr, dc], k) => {
      const i = b.idx(r + dr, c + dc);
      if (b.kind[i] === BOMB) return;
      const { x, y } = cellCenter(i);
      crumbs(x, y, ev.piece.colors[k], 6);
    });
    ev.bombs.forEach((bi) => {
      const { x, y } = cellCenter(bi);
      const fire = h('div', { class: 'pw-fireball' });
      Object.assign(fire.style, { left: x + 'px', top: y + 'px', width: cell * 4 + 'px', height: cell * 4 + 'px' });
      fxLayer.append(fire);
      const wave = h('div', { class: 'pw-ring is-boom' });
      Object.assign(wave.style, { left: x + 'px', top: y + 'px', width: pitch * 3 + 'px', height: pitch * 3 + 'px' });
      fxLayer.append(wave);
      for (let k = 0; k < 8; k++) {
        const sm = h('div', { class: 'pw-smoke' });
        const a = (k / 8) * Math.PI * 2;
        Object.assign(sm.style, { left: x + 'px', top: y + 'px', width: cell * 1.2 + 'px', height: cell * 1.2 + 'px' });
        sm.style.setProperty('--dx', (Math.cos(a) * cell * 1.8).toFixed(0) + 'px');
        sm.style.setProperty('--dy', (Math.sin(a) * cell * 1.8 - cell * 0.6).toFixed(0) + 'px');
        sm.style.animationDelay = `${k * 20}ms`;
        fxLayer.append(sm);
      }
      cells[bi].classList.add('is-blown');
      // scorch the cells around the blast
      const br = Math.floor(bi / b.w), bc = bi % b.w;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = br + dr, cc = bc + dc;
        if (rr < 0 || cc < 0 || rr >= b.h || cc >= b.w) continue;
        const ii = b.idx(rr, cc);
        if (b.kind[ii] !== VOID) cells[ii].classList.add('is-scorched');
      }
      crackBoard(x, y);
      setTimeout(() => { if (!destroyed) for (let k = 0; k < 10; k++) crumbs(x, y, k % 2 ? 'stone' : 'ice', 1); }, 60);
    });
    renderHud();
    setTimeout(() => { if (!destroyed) onLose(); }, 1500);
  }

  // wipe every trace of an explosion (cracks, smoke, scorch marks) for a fresh start
  function clearAftermath() {
    boardEl.querySelectorAll('.pw-cracks').forEach((x) => x.remove());
    fxLayer.textContent = '';
    for (const c of cells) c.classList.remove('is-scorched', 'is-blown', 'is-armed', 'is-danger', 'is-dead', 'is-wow', 'is-happy');
    el.classList.remove('is-boom', 'is-quake');
    cellSig.fill('');
  }

  // jagged cracks running out from the blast across the wooden board
  function crackBoard(x, y) {
    const w = boardEl.clientWidth, hgt = boardEl.clientHeight;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'pw-cracks');
    svg.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
    svg.setAttribute('width', w); svg.setAttribute('height', hgt);
    const n = 7;
    for (let k = 0; k < n; k++) {
      let a = (k / n) * Math.PI * 2 + Math.random() * 0.5;
      let px = x, py = y, d = `M${px.toFixed(1)} ${py.toFixed(1)}`;
      const len = Math.max(w, hgt) * (0.35 + Math.random() * 0.4);
      const steps = 6;
      for (let j = 0; j < steps; j++) {
        a += (Math.random() - 0.5) * 0.9;
        px += Math.cos(a) * len / steps; py += Math.sin(a) * len / steps;
        d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
        if (j === 2 && Math.random() > 0.4) { // a branch
          const ba = a + (Math.random() > 0.5 ? 0.8 : -0.8);
          d += ` M${px.toFixed(1)} ${py.toFixed(1)} l${(Math.cos(ba) * len / 5).toFixed(1)} ${(Math.sin(ba) * len / 5).toFixed(1)} M${px.toFixed(1)} ${py.toFixed(1)}`;
        }
      }
      for (const [cls, wdt] of [['is-shadow', 5], ['', 2.4]]) {
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', d);
        path.setAttribute('stroke-width', wdt);
        if (cls) path.setAttribute('class', cls);
        path.style.animationDelay = `${k * 30}ms`;
        svg.append(path);
      }
    }
    boardEl.append(svg);
  }

  function lineCenter(kind, k, b) {
    const ids = (kind === 'row' ? b.rowCells(k) : b.colCells(k)).filter((i) => b.kind[i] !== VOID);
    const i = ids[Math.floor(ids.length / 2)];
    return { x: PAD + (i % b.w) * pitch + cell / 2, y: PAD + Math.floor(i / b.w) * pitch + cell / 2 };
  }

  function flashDot(x, y) {
    const f = h('div', { class: 'pw-flashdot' });
    Object.assign(f.style, { left: x + 'px', top: y + 'px', width: cell * 1.3 + 'px', height: cell * 1.3 + 'px' });
    fxLayer.append(f);
    setTimeout(() => f.remove(), 400);
  }

  function puff(x, y, side) {
    const p = h('div', { class: 'pw-puff' });
    Object.assign(p.style, { left: x + 'px', top: y + 'px' });
    p.style.setProperty('--side', side);
    fxLayer.append(p);
    setTimeout(() => p.remove(), 500);
  }

  // little candy crumbs that pop up and fall with gravity
  function crumbs(x, y, kind, n) {
    for (let k = 0; k < n; k++) {
      const cls = kind === 'stone' ? 'is-pebble' : kind === 'ice' ? 'is-shard' : `pw-c${kind}`;
      const cr = h('div', { class: `pw-crumb ${cls}` });
      const dx = (Math.random() - 0.5) * cell * 2.2, up = -cell * (0.5 + Math.random() * 0.8), down = cell * (0.9 + Math.random() * 0.8);
      Object.assign(cr.style, { left: x + 'px', top: y + 'px' });
      cr.style.setProperty('--dx', dx.toFixed(1) + 'px');
      cr.style.setProperty('--up', up.toFixed(1) + 'px');
      cr.style.setProperty('--down', down.toFixed(1) + 'px');
      cr.style.setProperty('--rot', ((Math.random() - 0.5) * 540).toFixed(0) + 'deg');
      cr.style.setProperty('--sz', (0.16 + Math.random() * 0.12) * cell + 'px');
      fxLayer.append(cr);
      setTimeout(() => cr.remove(), 800);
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

  // A beam of light shoots along a cleared row or column, starting where the piece landed,
  // with a shockwave ring and star confetti along the way.
  function sweep(kind, k, b, origin) {
    const cellsIn = (kind === 'row' ? b.rowCells(k) : b.colCells(k)).filter((i) => b.kind[i] !== VOID);
    if (!cellsIn.length) return;
    const pts = cellsIn.map((i) => ({ r: Math.floor(i / b.w), c: i % b.w }));
    const r0 = Math.min(...pts.map((p) => p.r)), r1 = Math.max(...pts.map((p) => p.r));
    const c0 = Math.min(...pts.map((p) => p.c)), c1 = Math.max(...pts.map((p) => p.c));
    const left = PAD + c0 * pitch - 3, top = PAD + r0 * pitch - 3;
    const w = (c1 - c0 + 1) * pitch - gap + 6, hgt = (r1 - r0 + 1) * pitch - gap + 6;
    const ox = origin ? Math.max(0, Math.min(100, ((origin.x - left) / w) * 100)) : 50;
    const oy = origin ? Math.max(0, Math.min(100, ((origin.y - top) / hgt) * 100)) : 50;
    const beam = h('div', { class: `pw-beam is-${kind}` }, h('i'));
    Object.assign(beam.style, { left: left + 'px', top: top + 'px', width: w + 'px', height: hgt + 'px' });
    beam.style.setProperty('--ox', ox + '%'); beam.style.setProperty('--oy', oy + '%');
    fxLayer.append(beam);
    setTimeout(() => beam.remove(), 800);
    const cx = origin ? (kind === 'row' ? origin.x : left + w / 2) : left + w / 2;
    const cy = origin ? (kind === 'row' ? top + hgt / 2 : origin.y) : top + hgt / 2;
    const ring = h('div', { class: 'pw-ring' });
    Object.assign(ring.style, { left: cx + 'px', top: cy + 'px', width: pitch * 2 + 'px', height: pitch * 2 + 'px' });
    fxLayer.append(ring);
    setTimeout(() => ring.remove(), 700);
    pts.forEach((p, j) => {
      const x = PAD + p.c * pitch + cell / 2, y = PAD + p.r * pitch + cell / 2;
      const d = Math.hypot(x - cx, y - cy) / pitch;
      setTimeout(() => { if (!destroyed && j % 2 === 0) for (let s2 = 0; s2 < 2; s2++) spark(x, y, (j + s2) % 6, true); }, d * 28);
    });
  }

  function floatText(text, x, y) {
    const f = h('div', { class: 'pw-float' }, text);
    f.style.left = x + 'px'; f.style.top = y + 'px';
    fxLayer.append(f);
    setTimeout(() => f.remove(), 950);
  }

  function banner(text, tier = 2) {
    boardWrap.querySelectorAll('.pw-banner').forEach((b) => b.remove());
    const b = h('div', { class: `pw-banner is-t${Math.min(tier, 4)}`, 'aria-label': text },
      ...[...text].map((ch, i) => h('span', { style: { animationDelay: `${0.05 + i * 0.035}s` } }, ch === ' ' ? '\u00a0' : ch)));
    boardWrap.append(b);
    setTimeout(() => b.remove(), 1250);
    if (tier >= 2) {
      const bw = boardEl.getBoundingClientRect(), ww = boardWrap.getBoundingClientRect();
      const x = ww.width / 2 - (bw.left - ww.left), y = ww.height * 0.42 - (bw.top - ww.top);
      for (let k = 0; k < 6 + tier * 3; k++) setTimeout(() => !destroyed && spark(x + (Math.random() - 0.5) * 120, y, k % 6, true), 120 + k * 12);
    }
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
    clearAftermath();
    busy = false; freeHints = 1; committed = { lines: 0, counted: false };
    shownScore = 0;
    buildBoard(); layout();
    renderAll(true);
    stopCoach();
    showGoalIntro(() => { maybeTeach(); startCoach('Drag the piece into the gap'); });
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
  function celebrateStars(n) {
    for (let k = 0; k < n; k++) setTimeout(() => {
      if (destroyed) return;
      app.fx.star(k);
      const modal = document.querySelector('.pw-modal');
      if (modal) { modal.classList.remove('is-kick'); void modal.offsetWidth; modal.classList.add('is-kick'); }
      if (k === 2) {
        modal?.classList.add('is-flash');
        document.querySelector('.pw-modal-layer')?.classList.add('is-quake');
        setTimeout(() => !destroyed && app.fx.perfect(), 250);
      }
    }, 330 + k * 300);
  }

  // Confetti and candy rain for every win; fireworks and golden rays for three stars.
  function party(stars) {
    const layer = h('div', { class: 'pw-party', 'aria-hidden': 'true' });
    document.body.append(layer);
    const W = window.innerWidth, H = window.innerHeight;
    const n = stars === 3 ? 90 : stars === 2 ? 45 : 25;
    for (let k = 0; k < n; k++) {
      const candy = k % 4 === 0;
      const p = h('div', { class: candy ? `pw-confetti is-candy pw-c${k % 6}` : `pw-confetti pw-c${k % 6}` }, candy ? makeCandy() : null);
      const x = Math.random() * W;
      p.style.left = x + 'px';
      p.style.setProperty('--drift', ((Math.random() - 0.5) * 160).toFixed(0) + 'px');
      p.style.setProperty('--spin', ((Math.random() - 0.5) * 1080).toFixed(0) + 'deg');
      p.style.setProperty('--fall', H + 80 + 'px');
      p.style.animationDuration = (2.2 + Math.random() * 1.8).toFixed(2) + 's';
      p.style.animationDelay = (0.2 + Math.random() * (stars === 3 ? 1.6 : 0.8)).toFixed(2) + 's';
      layer.append(p);
    }
    if (stars === 3) {
      [[0.25, 0.22, 1300], [0.75, 0.18, 1550], [0.5, 0.12, 1800], [0.2, 0.3, 2150], [0.8, 0.28, 2400]].forEach(([fx, fy, at]) => setTimeout(() => {
        if (destroyed) return;
        firework(layer, fx * W, fy * H);
        app.fx.firework();
      }, at));
    }
    setTimeout(() => layer.remove(), 5200);
    cleanupFns.push(() => layer.remove());
  }

  function firework(layer, x, y) {
    const n = 22;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, d = 70 + Math.random() * 50;
      const sp = h('div', { class: `pw-fw pw-c${k % 6}` });
      Object.assign(sp.style, { left: x + 'px', top: y + 'px' });
      sp.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(a) * d).toFixed(1) + 'px');
      layer.append(sp);
    }
    const flash = h('div', { class: 'pw-fw-flash' });
    Object.assign(flash.style, { left: x + 'px', top: y + 'px' });
    layer.append(flash);
  }

  function onWin() {
    if (mode === 'daily') return dailyOver(true);
    const par = PAR[level.id];
    const s = session.stars(par);
    st.completeLevel(level.id, s);
    app.fx.win();
    celebrateStars(s);
    party(s);
    // finishing a world's last level opens the next world
    const unlockedWorld = level.id % 12 === 0 && level.id < 60 && st.data.seenWorlds <= level.world + 1 ? WORLDS[level.world + 1] : null;
    if (unlockedWorld) { st.data.seenWorlds = level.world + 2; st.save(); setTimeout(() => app.fx.levelUp(), 900); }
    const next = level.id < 60 ? level.id + 1 : null;
    let close;
    close = openModal([
      s === 3 ? h('div', { class: 'pw-ribbon' }, ...[...(level.id === 60 ? 'CHAMPION!' : 'PERFECT!')].map((ch, i) => h('span', { style: { animationDelay: `${1.25 + i * 0.05}s` } }, ch)))
        : h('h2', {}, level.id === 60 ? 'Champion!' : s === 2 ? 'Great job!' : 'Complete!'),
      h('div', { class: `pw-star-stage${s === 3 ? ' is-perfect' : ''}` }, s === 3 ? h('div', { class: 'pw-rays', 'aria-hidden': 'true' }) : null, starsEl(s)),
      s < 3 && par ? h('p', { class: 'pw-sub' }, `Finish in ${s === 2 ? par.three : par.two} moves or fewer for ${s === 2 ? 3 : 2} stars.`) : null,
      h('p', { class: 'pw-win-line' }, h('span', { class: 'pw-pill' }, `Done in ${session.moves} ${session.moves === 1 ? 'move' : 'moves'}`)),
      nextTeaser(next),
      unlockedWorld ? h('div', { class: 'pw-world-unlock', style: { '--wc': unlockedWorld.accent } }, h('span', { html: ICONS.map }), h('div', {}, h('small', {}, 'World unlocked'), h('b', {}, unlockedWorld.name))) : null,
      h('div', { class: 'pw-modal-actions' },
        next ? h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: async () => { close(); await app.monetization.afterLevel(); app.levelIntro(next); } }, 'Next level', h('span', { html: ICONS.play })) : h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => { close(); app.show('map'); } }, 'World map'),
        h('div', { class: 'pw-modal-row' },
          h('button', { class: 'pw-btn', onclick: () => { close(); restart(); }, html: ICONS.restart }, 'Replay'),
          h('button', { class: 'pw-btn', onclick: () => { close(); app.show('map'); }, html: ICONS.map }, 'Map'))),
    ], { label: 'Level complete' });
  }

  // "Next level: NEW · Bombs" — a reason to tap Next right away
  function nextTeaser(nextId) {
    const nl = nextId ? getLevel(nextId) : null;
    if (!nl || !nl.introduces || !MECH[nl.introduces]) return null;
    const m = MECH[nl.introduces];
    return h('div', { class: 'pw-teaser' }, h('span', { class: 'pw-teaser-ico' }, m.icon), h('div', {}, h('small', {}, 'Next level · NEW'), h('b', {}, m.name)));
  }

  function onLose() {
    if (mode === 'endless') return endlessOver();
    if (mode === 'daily') return dailyOver(false);
    app.fx.lose();
    const why = session.failReason === 'bomb' ? 'Boom!' : session.failReason === 'moves' ? 'Out of moves' : session.failReason === 'pieces' ? 'Out of pieces' : 'No room left';
    let close;
    close = openModal([
      h('h2', {}, why),
      session.failReason === 'bomb' ? h('p', { class: 'pw-sub' }, 'A piece touched a bomb. Keep pieces off the bombs.') : null,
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
    if (won) { app.fx.win(); celebrateStars(stars); party(stars); } else app.fx.lose();
    let close;
    close = openModal([
      h('h2', {}, won ? 'Daily complete!' : 'Not this time'),
      won ? starsEl(stars) : null,
      h('div', { class: 'pw-stat-grid' },
        h('div', { class: 'pw-stat is-hero' }, h('b', {}, String(session.moves)), h('span', {}, session.moves === 1 ? 'move' : 'moves')),
        h('div', { class: 'pw-stat' }, h('b', {}, `${session.score.lines}`), h('span', {}, 'lines')),
        h('div', { class: 'pw-stat' }, h('b', {}, res.best.done ? `${'★'.repeat(res.best.stars)}` : '—'), h('span', {}, 'today’s best'))),
      h('div', { class: 'pw-modal-actions' },
        won ? h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', html: ICONS.share, onclick: () => shareText(app, dailyShare(session, today, stars)) }, 'Share result')
          : h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', html: ICONS.restart, onclick: () => { close(); restart(); } }, 'Try again'),
        h('div', { class: 'pw-modal-row' },
          won ? h('button', { class: 'pw-btn', html: ICONS.restart, onclick: () => { close(); restart(); } }, 'Replay') : null,
          h('button', { class: 'pw-btn', html: ICONS.home, onclick: () => { close(); app.show('home'); } }, 'Home'))),
    ], { label: 'Daily result' });
  }

  // ───────── the goal, front and centre when a level starts ─────────
  function showGoalIntro(then) {
    if (endless) { then && then(); return; }
    const lines = session.objectives.map((o) => h('div', { class: 'pw-gi-goal' }, h('span', { class: 'pw-goal-ico' }, objIcon(o)), h('b', {}, objectiveText(o))));
    const card = h('div', { class: 'pw-goal-intro', role: 'status' },
      h('small', {}, session.objectives.length > 1 ? 'Your goals' : 'Your goal'),
      ...lines,
      Number.isFinite(session.movesLeft) ? h('span', { class: 'pw-gi-moves' }, `in ${session.movesLeft} moves`) : null);
    boardWrap.append(card);
    app.fx.levelUp();
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      const from = card.getBoundingClientRect(), to = goalList.getBoundingClientRect();
      const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const anim = card.animate([{ transform: 'translate(-50%, -50%)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.35)`, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.75,.3)', fill: 'forwards' });
      anim.onfinish = () => { card.remove(); if (destroyed) return; goalList.querySelectorAll('.pw-goal').forEach((g) => bump(g)); app.fx.tick(2); then && then(); };
    };
    card.addEventListener('pointerdown', finish);
    setTimeout(finish, 1700);
  }

  // ───────── level 1: a hand shows how to play ─────────
  let coach = null;
  function coachActive() { return mode === 'level' && level.id === 1 && !st.data.tips.play && session.status === 'playing'; }
  function startCoach(text) {
    stopCoach();
    if (!coachActive()) return;
    const mv = solverHint(session);
    if (!mv) return;
    const pe = slots[mv.slot].querySelector('.pw-piece');
    if (!pe) return;
    const b = session.board;
    const host = el.getBoundingClientRect();
    const from = pe.getBoundingClientRect();
    const o = gridOrigin();
    const fx = from.left + from.width / 2 - host.left, fy = from.top + from.height / 2 - host.top;
    const tx = o.x + (mv.c + mv.piece.w / 2) * pitch - host.left, ty = o.y + (mv.r + mv.piece.h / 2) * pitch - host.top;
    const hand = h('div', { class: 'pw-coach-hand', 'aria-hidden': 'true', html: HAND });
    const bubble = h('div', { class: 'pw-coach-bubble' }, text);
    el.append(hand, bubble);
    hand.animate([
      { transform: `translate(${fx}px, ${fy}px) scale(1)`, opacity: 0, offset: 0 },
      { transform: `translate(${fx}px, ${fy}px) scale(1)`, opacity: 1, offset: 0.12 },
      { transform: `translate(${fx}px, ${fy}px) scale(.85)`, opacity: 1, offset: 0.22 },
      { transform: `translate(${tx}px, ${ty}px) scale(.85)`, opacity: 1, offset: 0.7 },
      { transform: `translate(${tx}px, ${ty}px) scale(1)`, opacity: 1, offset: 0.8 },
      { transform: `translate(${tx}px, ${ty}px) scale(1)`, opacity: 0, offset: 1 },
    ], { duration: 2200, iterations: Infinity, easing: 'ease-in-out' });
    const targetCells = mv.piece.cells.map(([dr, dc]) => cells[b.idx(mv.r + dr, mv.c + dc)]);
    targetCells.forEach((cel, k) => { cel.classList.add('is-coach', `pw-c${mv.piece.colors[k]}`); });
    const tr = tray.getBoundingClientRect();
    bubble.style.top = `${tr.top - host.top - 14}px`;
    coach = { hand, bubble, targetCells, text };
  }
  function stopCoach() {
    if (!coach) return;
    coach.hand.remove(); coach.bubble.remove();
    coach.targetCells.forEach((cel) => cel.classList.remove('is-coach'));
    coach = null;
  }
  function hideCoach() { if (coach) { coach.hand.style.visibility = 'hidden'; coach.bubble.style.visibility = 'hidden'; } }
  function showCoachAgain() { if (coach) { coach.hand.style.visibility = ''; coach.bubble.style.visibility = ''; } }
  function afterMoveCoach(result) {
    if (!coach && !coachActive()) return;
    stopCoach();
    if (result.lines) { st.data.tips.play = 1; st.save(); return; }
    setTimeout(() => { if (!destroyed && coachActive()) startCoach('Fill the whole row to clear it'); }, 500);
  }

  // The first time something new shows up, a one-screen picture explains it.
  function maybeTeach() {
    const b = session.board;
    const has = (k) => { for (let i = 0; i < b.n; i++) if (b.kind[i] === k) return true; return false; };
    const anyDot = (() => { for (let i = 0; i < b.n; i++) if (b.target[i] >= 0) return b.target[i]; return null; })();
    const objs = session.objectives;
    const order = [
      ['bomb', has(BOMB)],
      ['dots', anyDot != null || objs.some((o) => o.type === 'targets' || o.type === 'colorseq')],
      ['colorline', objs.some((o) => o.type === 'colorline')],
      ['stone', has(STONE)],
      ['ice', has(ICE)],
      ['seq', objs.some((o) => o.type === 'seq')],
    ];
    const kind = order.find(([k, present]) => present && !st.data.tips[k])?.[0];
    if (!kind) return;
    st.data.tips[kind] = 1;
    st.save();
    const cellEl = (cls, inner) => h('div', { class: `pw-cell ${cls}` }, inner || null);
    const candy = (c) => cellEl(`is-block pw-c${c}`, makeCandy());
    const bombEl = () => { const e = cellEl('is-bomb'); e.innerHTML = BOMB_SVG; return e; };
    const ok = () => h('span', { class: 'pw-teach-ok' }, '✓');
    const col = objs.find((o) => o.type === 'colorline')?.color ?? 2;
    const dotC = anyDot ?? 1;
    const cards = {
      bomb: ['Don’t touch the bombs!', [bombEl(), h('b', {}, '+'), candy(0), h('b', {}, '='), h('span', { class: 'pw-teach-boom' }, '💥')],
        'Put a piece on a bomb and it explodes. Game over! A row with a bomb in it still clears: fill every other cell. The bomb stays.'],
      dots: ['Match the dots', [cellEl('', h('span', { class: `pw-target pw-c${dotC}` })), h('b', {}, '+'), candy(dotC), h('b', {}, '='), ok()],
        'Cover each dot with a candy of its own colour. Other colours can’t go there.'],
      colorline: ['One-colour lines', [candy(col), candy(col), candy(col), h('b', {}, '='), ok()],
        `Fill a whole line with only ${COLOR_NAMES[col]} candies, then clear it.`],
      stone: ['Stones', [cellEl('is-stone'), h('b', {}, '+'), candy(3), candy(3), h('b', {}, '='), ok()],
        'Stones can’t be covered, but they count as filled. Lines through them still clear.'],
      ice: ['Ice', [cellEl('is-ice'), h('b', {}, '→'), cellEl('is-thawed'), h('b', {}, '→'), cellEl('')],
        'Ice can’t be covered. Clear a line through it to crack it, and again to melt it away.'],
      seq: ['Numbered lines', [h('span', { class: 'pw-lane is-next pw-teach-lane' }, '1'), h('span', { class: 'pw-lane pw-teach-lane' }, '2'), h('span', { class: 'pw-lane pw-teach-lane' }, '3')],
        'Clear the numbered lines in order: line 1 first, then 2, then 3.'],
    };
    const [title, pic, text] = cards[kind];
    let close;
    setTimeout(() => {
      if (destroyed) return;
      app.fx.levelUp();
      close = openModal([
        h('span', { class: 'pw-new-tag' }, 'NEW'),
        h('h2', {}, title),
        h('div', { class: 'pw-teach' }, ...pic),
        h('p', { class: 'pw-sub' }, text),
        objs.some((o) => o.type === 'colorseq') && kind === 'dots' ? h('p', { class: 'pw-sub' }, 'Match them in the order shown in the goal.') : null,
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => close() }, 'Got it'),
      ], { dismissible: true, label: title });
    }, 250);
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
      showGoalIntro(() => { maybeTeach(); startCoach('Drag the piece into the gap'); });
    },
    destroy() {
      destroyed = true;
      stopCoach();
      cancelAnimationFrame(countRaf);
      if (mode === 'endless') commitEndless();
      document.querySelectorAll('.pw-drag, .pw-token').forEach((g) => g.remove());
      cleanupFns.forEach((f) => f());
    },
    _session: session, // exposed for automated tests
  };
}

function dailyShare(session, key, stars) {
  return `GRID POP Daily ${key}\n${session.shapeName} board · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}\nSolved in ${session.moves} moves`;
}
