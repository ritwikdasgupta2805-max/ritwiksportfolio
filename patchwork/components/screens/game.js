// Gameplay screen: board, tray, drag & drop, HUD and end-of-game flows.
import { h, fmt } from '../dom.js?v=mx26cokb';
import { ICONS } from '../icons.js?v=mx26cokb';
import { Session } from '../../engine/session.js?v=mx26cokb';
import { SIZE, N, BLOCK, STONE, ICE, THAWED, rowCells, colCells } from '../../engine/board.js?v=mx26cokb';
import { fitsAnyRotation } from '../../engine/generator.js?v=mx26cokb';
import { objectiveText, objectiveShort, lineLabel, objIcon } from '../../engine/objectives.js?v=mx26cokb';
import { hint as solverHint } from '../../engine/solver.js?v=mx26cokb';
import { setRotation } from '../../engine/pieces.js?v=mx26cokb';
import { getLevel } from '../../levels/levels.js?v=mx26cokb';
import { PAR } from '../../levels/par.js?v=mx26cokb';
import { WORLDS } from '../../levels/worlds.js?v=mx26cokb';
import { artForLevel, QUILT, ARTWORKS, revealOrder } from '../../data/artworks.js?v=mx26cokb';
import { drawArt, animateMask } from '../art.js?v=mx26cokb';
import { emptyMask, fillTo, countMask, reveal, revealForLines, patchesUnder, THEMES } from '../../data/reveal.js?v=mx26cokb';
import { openModal } from '../modal.js?v=mx26cokb';
import { dateKey } from '../../engine/rng.js?v=mx26cokb';
import { shareText } from '../share.js?v=mx26cokb';

const MULTI_WORDS = ['', '', 'Double!', 'Triple!', 'Quad!', 'Spectacular!', 'Legendary!'];

export function GameScreen(app, params) {
  const st = app.storage;
  const mode = params.mode;
  const level = mode === 'level' ? getLevel(params.levelId) : null;
  const today = params.dateKey || dateKey();
  const session = new Session(mode === 'level' ? { mode, level } : mode === 'daily' ? { mode, dateKey: today } : { mode });
  const world = level ? WORLDS[level.world] : null;
  const artInfo = level ? artForLevel(level.id) : null;
  // The picture lives behind the board: clearing a line reveals the patches beneath it.
  const pictureArt = level ? artInfo.art : QUILT;
  const pictureOrder = revealOrder(pictureArt);
  const startMask = () => {
    if (!level) return st.data.quiltMask || emptyMask();
    if (artInfo.half === 1) return emptyMask();
    return st.artMaskFor(pictureArt.id) || fillTo(emptyMask(), 72, pictureOrder).mask;
  };
  let mask = startMask();
  let maskHistory = [];
  let freeHints = 1;
  let rescued = false;
  let busy = false;           // true while end-of-game modal is pending
  let drag = null;
  let cleanupFns = [];
  let destroyed = false;  // set when the player leaves this screen

  // ───────── DOM ─────────
  const scoreEl = h('div', { class: 'pw-score', 'aria-live': 'polite' }, '0');
  const comboBar = h('div');
  const comboMeter = h('div', { class: 'pw-combo-meter', 'aria-hidden': 'true' }, comboBar);
  const label = mode === 'level' ? `Level ${level.id}` : mode === 'daily' ? 'Daily' : 'Endless';
  const movesEl = h('div', { class: 'pw-moves', 'aria-label': 'Moves left' }, h('b', {}, ''), h('span', {}, mode === 'daily' ? 'pieces' : 'moves'));
  const bestEl = h('div', { class: 'pw-moves', 'aria-label': 'Personal best' }, h('b', { style: { fontSize: '14px' } }, ''), h('span', {}, 'best'));

  const hud = h('div', { class: 'pw-hud' },
    h('button', { class: 'pw-icon-btn', 'aria-label': 'Pause', html: ICONS.pause, onclick: () => pause() }),
    h('div', { class: 'pw-hud-mid' }, h('div', { class: 'pw-hud-label' }, label), scoreEl, comboMeter),
    h('div', { class: 'pw-hud-side' }, mode === 'endless' ? bestEl : movesEl));

  const objRow = h('div', { class: 'pw-objectives' });

  const boardEl = h('div', { class: 'pw-board', role: 'grid', 'aria-label': '8 by 8 board' });
  const cells = [];
  for (let i = 0; i < N; i++) {
    const c = h('div', { class: 'pw-cell' });
    cells.push(c);
    boardEl.append(c);
  }
  const artLayer = h('canvas', { class: 'pw-art-layer', 'aria-hidden': 'true' });
  boardEl.prepend(artLayer);
  const fxLayer = h('div', { class: 'pw-fx' });
  boardEl.append(fxLayer);
  const boardWrap = h('div', { class: 'pw-board-wrap' }, boardEl);

  const slots = [0, 1, 2].map((i) => h('div', { class: 'pw-slot', 'data-slot': i }));
  const tray = h('div', { class: 'pw-tray' }, ...slots);

  const tokenBadge = h('span', { class: 'pw-badge' }, '');
  const undoBtn = h('button', { class: 'pw-icon-btn', 'aria-label': 'Undo', html: ICONS.undo, onclick: () => undo() });
  undoBtn.append(tokenBadge);
  const hintBtn = h('button', { class: 'pw-icon-btn', 'aria-label': 'Hint', html: ICONS.bulb, onclick: () => showHint() });
  const footer = h('div', { class: 'pw-footer' },
    undoBtn, hintBtn);

  const el = h('section', { class: 'pw-screen pw-game' }, hud, mode === 'level' ? objRow : null, boardWrap, tray, footer);
  if (world) el.style.setProperty('--pw-accent', world.accent);

  // ───────── layout ─────────
  let cell = 40, gap = 3, pitch = 43;
  function layout() {
    // Measure what is really there, so the board never overlaps the HUD or footer.
    const cs = getComputedStyle(el);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const rowGap = parseFloat(cs.rowGap) || 12;
    const parts = [...el.children].filter((c) => c.offsetParent !== null || c === boardWrap);
    const vw = el.clientWidth - 24;
    const trayH = Math.max(96, Math.min(150, vw * 0.3));
    const fixed = hud.offsetHeight + (mode === 'level' ? objRow.offsetHeight : 0) + footer.offsetHeight
      + padY + rowGap * (parts.length - 1) + 12 /* tray margin */ + 10 /* board shadow */;
    const availH = el.clientHeight - fixed - trayH;
    gap = vw < 360 ? 2 : 3;
    const side = Math.max(180, Math.min(vw, availH, 540));
    cell = Math.floor((side - 16 - 7 - gap * 7) / 8);
    pitch = cell + gap;
    el.style.setProperty('--pw-cell', cell + 'px');
    el.style.setProperty('--pw-gap', gap + 'px');
    el.style.setProperty('--pw-tray-h', trayH + 'px');
    const slotW = (Math.min(vw, side + 40) - 16) / 3;
    const mini = Math.floor(Math.min(cell * 0.6, (slotW - 16) / 5, (trayH - 20) / 5));
    el.style.setProperty('--pw-mini', mini + 'px');
    tray.style.maxWidth = (side + 40) + 'px';
    tray.style.width = '100%';
    tray.style.marginLeft = 'auto';
    tray.style.marginRight = 'auto';
    placeLanes();
    drawPicture();
  }

  // ───────── rendering ─────────
  const cellSig = new Array(N).fill('');
  function renderBoard() {
    const b = session.board;
    const lockedColor = (() => {
      const cs = session.objectives.find((o) => o.type === 'colorseq');
      return cs ? cs.order[cs.index] : null;
    })();
    for (let i = 0; i < N; i++) {
      const k = b.kind[i];
      const t = b.target[i];
      const sig = `${k}|${b.color[i]}|${t}|${lockedColor}`;
      if (sig === cellSig[i]) continue;
      cellSig[i] = sig;
      const c = cells[i];
      c.className = 'pw-cell' + (k === BLOCK ? ` is-block pw-c${b.color[i]}` : k === STONE ? ' is-stone' : k === ICE ? ' is-ice' : k === THAWED ? ' is-thawed' : '');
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
      if (p.canRotate && !isSymmetric(p)) slot.append(h('span', { class: 'pw-rot', html: ICONS.rotate, 'aria-hidden': 'true' }));
    });
  }

  function isSymmetric(p) { return ['1', 'O', 'O3', 'P'].includes(p.name) && p.colors.every((c) => c === p.colors[0]); }

  function renderObjectives(pulse = false) {
    if (mode !== 'level') return;
    objRow.textContent = '';
    session.objectives.forEach((o) => {
      const chip = h('div', { class: `pw-obj${o.done ? ' is-done' : ''}${pulse ? ' is-pulse' : ''}`, title: objectiveText(o) },
        h('i', {}, o.done ? '✓' : objIcon(o)), h('span', { class: 'pw-obj-count' }, objectiveShort(o)));
      objRow.append(chip);
    });
  }
  function shortText(o) {
    return { lines: 'Lines', rows: 'Rows', cols: 'Columns', cross: 'Cross clear', multi: `${o.total}-line clear`, score: 'Score', stoneline: 'Stone lines', thaw: 'Melt ice', ice: 'Frozen', chain: 'Clear streak', art: 'Patches', targets: 'Targets', colorseq: 'In order', seq: 'Lines in order' }[o.type] || o.type;
  }

  let lanes = [];
  function placeLanes() {
    lanes.forEach((l) => l.remove());
    lanes = [];
    const seq = session.objectives.find((o) => o.type === 'seq');
    if (!seq) return;
    seq.lines.forEach((id, k) => {
      const n = Number(id.slice(1));
      const lane = h('div', { class: `pw-lane${k < seq.index ? ' is-done' : k === seq.index ? ' is-next' : ''}`, title: lineLabel(id) }, String(k + 1));
      if (id[0] === 'r') { lane.style.left = '-14px'; lane.style.top = `${8 + n * pitch + cell / 2 - 11}px`; }
      else { lane.style.top = '-14px'; lane.style.left = `${8 + n * pitch + cell / 2 - 11}px`; }
      boardEl.append(lane);
      lanes.push(lane);
    });
  }

  function renderHud() {
    scoreEl.textContent = fmt(session.score.score);
    const ml = session.movesLeft;
    if (mode !== 'endless') {
      const left = mode === 'daily' ? session.piecesLeftInQueue + session.tray.filter(Boolean).length : ml;
      movesEl.firstChild.textContent = String(left);
      movesEl.classList.toggle('is-low', mode === 'level' && left <= 3);
    } else {
      bestEl.firstChild.textContent = fmt(Math.max(st.data.endless.best, session.score.score));
    }
    const streak = session.score.streak;
    comboMeter.classList.toggle('is-on', streak > 1);
    comboBar.style.width = `${Math.min(100, streak * 15)}%`;
    const tokens = st.data.login.tokens;
    tokenBadge.textContent = tokens > 0 ? String(tokens) : '';
    tokenBadge.style.display = tokens > 0 ? '' : 'none';
    undoBtn.disabled = !session.canUndo() || busy;
    hintBtn.disabled = busy || session.status !== 'playing';
  }

  function drawPicture() {
    const size = 8 * pitch - gap;
    artLayer.style.width = size + 'px';
    artLayer.style.height = size + 'px';
    drawArt(artLayer, pictureArt, mask, { size, transparent: true, flat: true });
  }

  function renderAll(enter = false) {
    renderBoard(); renderTray(enter); renderObjectives(); renderHud(); placeLanes();
  }

  // ───────── drag & drop ─────────
  function boardOrigin() {
    const r = boardEl.getBoundingClientRect();
    return { x: r.left + 8, y: r.top + 8 };
  }

  function clearPreview() {
    for (const c of cells) { c.classList.remove('is-ghost', 'is-will-clear', 'pw-c0', 'pw-c1', 'pw-c2', 'pw-c3', 'pw-c4', 'pw-c5', 'is-hint'); c.style.removeProperty('--pw-c'); }
    cellSig.fill(''); // force colour classes to be re-applied
    renderBoard();
  }

  function showPreview(p, r, c) {
    clearPreview();
    const b = session.board.clone();
    const res = b.place(p, r, c);
    const clearSet = new Set();
    for (const rr of res.rows) for (const i of rowCells(rr)) clearSet.add(i);
    for (const cc of res.cols) for (const i of colCells(cc)) clearSet.add(i);
    p.cells.forEach(([dr, dc], k) => {
      const i = (r + dr) * SIZE + c + dc;
      cells[i].classList.add('is-ghost', `pw-c${p.colors[k]}`);
    });
    for (const i of clearSet) {
      const k = session.board.kind[i];
      const cel = cells[i];
      cel.classList.add('is-will-clear');
      if (k !== BLOCK && !cel.classList.contains('is-ghost')) cel.style.setProperty('--pw-c', 'var(--pw-butter)');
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
    const g = renderPiece(drag.p, '--pw-cell');
    g.className = 'pw-drag';
    g.style.gap = `var(--pw-gap)`;
    el.append(g);
    drag.ghost = g;
    app.fx.pickup();
    moveDrag(e);
  }

  function moveDrag(e) {
    const { p, ghost } = drag;
    const w = p.w * pitch - gap, hgt = p.h * pitch - gap;
    const lift = drag.touch ? Math.max(cell * 1.4, 56) : 0;
    const x = e.clientX - w / 2;
    const y = drag.touch ? e.clientY - hgt - lift + cell * 0.4 : e.clientY - hgt / 2;
    ghost.style.transform = `translate(${x}px, ${y}px)`;
    const o = boardOrigin();
    const c = Math.round((x - o.x) / pitch);
    const r = Math.round((y - o.y) / pitch);
    const key = r + ',' + c;
    if (drag.lastKey === key) return;
    drag.lastKey = key;
    if (session.board.canPlace(p, r, c)) { drag.anchor = [r, c]; showPreview(p, r, c); }
    else { drag.anchor = null; clearPreview(); }
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    if (!drag.moving) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) startDrag(e);
      return;
    }
    moveDrag(e);
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moving) {
      if (performance.now() - d.t < 450 && d.p.canRotate) {
        session.rotate(d.slot);
        app.fx.rotate();
        renderTray();
        d.slotEl.querySelector('.pw-rot')?.classList.add('is-spin');
      }
      return;
    }
    clearPreview();
    if (d.anchor && e.type !== 'pointercancel') {
      d.ghost.remove();
      commit(d.slot, d.anchor[0], d.anchor[1]);
    } else {
      returnGhost(d);
      if (e.type !== 'pointercancel' && overBoard(e)) app.fx.invalid();
    }
  }

  function overBoard(e) {
    const r = boardEl.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - cell * 2 && e.clientY <= r.bottom;
  }

  function returnGhost(d) {
    const pe = d.slotEl.querySelector('.pw-piece');
    const target = pe ? pe.getBoundingClientRect() : d.slotEl.getBoundingClientRect();
    d.ghost.classList.add('is-return');
    const scale = (target.width) / (d.p.w * pitch - gap);
    d.ghost.style.transformOrigin = '0 0';
    d.ghost.style.transform = `translate(${target.left}px, ${target.top}px) scale(${scale})`;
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
    const r = Math.floor(i / SIZE), c = i % SIZE;
    return { x: 8 + c * pitch + cell / 2, y: 8 + r * pitch + cell / 2 };
  }

  function commit(slot, r, c) {
    const ev = session.place(slot, r, c);
    if (!ev) { app.fx.invalid(); renderTray(); return; }
    const { result, scoreInfo } = ev;
    app.fx.place();
    maskHistory.push(mask);
    if (result.lines) {
      const before = mask;
      const res = level ? reveal(mask, patchesUnder(result.rows, result.cols)) : revealForLines(mask, result.rows, result.cols, pictureOrder);
      mask = res.mask;
      if (!level) {
        const wasDone = countMask(before) >= 144;
        st.setQuiltMask(mask);
        if (!wasDone && countMask(mask) >= 144) { st.unlockArt(QUILT.id); setTimeout(() => app.toast('The Endless Quilt is complete!'), 700); }
      }
    }
    renderBoard();
    for (const i of result.placed) if (session.board.kind[i] === BLOCK) { cells[i].classList.remove('is-placed'); void cells[i].offsetWidth; cells[i].classList.add('is-placed'); }

    // pops for cleared cells
    const pops = [...result.cleared.map((x) => ({ i: x.i, color: x.color })), ...result.thawed.map((i) => ({ i, ice: true })), ...result.removed.map((i) => ({ i, patch: true }))];
    pops.forEach(({ i, color, ice }, k) => {
      const { x, y } = cellCenter(i);
      const pop = h('div', { class: `pw-pop${ice ? ' is-ice' : ''}${color != null ? ` pw-c${color}` : ''}` });
      Object.assign(pop.style, { left: x - cell / 2 + 'px', top: y - cell / 2 + 'px', width: cell + 'px', height: cell + 'px', animationDelay: `${(k % 8) * 0.018}s` });
      if (color == null && !ice) pop.style.background = '#ffd9a8';
      fxLayer.append(pop);
      setTimeout(() => pop.remove(), 600);
      if (k % 2 === 0 && color != null) spark(x, y, color);
    });
    result.collected.forEach(({ i, color }) => { const { x, y } = cellCenter(i); for (let s = 0; s < 3; s++) spark(x, y, color); });

    if (result.lines) {
      app.fx.clear(result.lines, scoreInfo.streak);
      if (scoreInfo.streak > 1) app.fx.combo(scoreInfo.streak);
      boardEl.classList.remove('is-shake'); void boardEl.offsetWidth;
      if (result.lines >= 3) boardEl.classList.add('is-shake');
    }
    if (result.collected.length) app.fx.collect();
    if (result.thawed.length) app.fx.ice();

    // floating score
    const mid = cellCenter((r + Math.floor(ev.piece.h / 2)) * SIZE + c + Math.floor(ev.piece.w / 2));
    floatText(`+${scoreInfo.gained}`, mid.x, mid.y);
    if (result.lines >= 2) banner(MULTI_WORDS[Math.min(result.lines, 6)]);
    else if (scoreInfo.streak >= 2 && result.lines) banner(`Combo ×${scoreInfo.mult % 1 ? scoreInfo.mult.toFixed(1) : scoreInfo.mult}`);
    if (ev.cleanSweep) setTimeout(() => banner('Clean sweep! +300'), 500);

    scoreEl.classList.add('is-bump');
    setTimeout(() => scoreEl.classList.remove('is-bump'), 150);
    renderTray(ev.refilled);
    renderObjectives(result.lines > 0 || result.collected.length > 0 || result.thawed.length > 0);
    renderHud();
    placeLanes();

    if (session.status !== 'playing') {
      busy = true;
      renderHud();
      setTimeout(() => { if (!destroyed) (session.status === 'won' ? onWin() : onLose()); }, session.status === 'won' ? 550 : 700);
    }
  }

  function spark(x, y, color) {
    const s = h('div', { class: `pw-spark pw-c${color}` });
    const a = Math.random() * Math.PI * 2, d = cell * (0.8 + Math.random() * 1.2);
    Object.assign(s.style, { left: x + 'px', top: y + 'px' });
    s.style.setProperty('--dx', Math.cos(a) * d + 'px');
    s.style.setProperty('--dy', Math.sin(a) * d + 'px');
    fxLayer.append(s);
    setTimeout(() => s.remove(), 650);
  }

  function floatText(text, x, y) {
    const f = h('div', { class: 'pw-float' }, text);
    f.style.left = x + 'px'; f.style.top = y + 'px';
    fxLayer.append(f);
    setTimeout(() => f.remove(), 950);
  }

  function banner(text) {
    boardWrap.querySelectorAll('.pw-banner').forEach((b) => b.remove());
    const b = h('div', { class: 'pw-banner' }, text);
    boardWrap.append(b);
    setTimeout(() => b.remove(), 1050);
  }

  // ───────── undo / hint ─────────
  async function undo() {
    if (!session.canUndo()) return;
    app.fx.click();
    let ok = false;
    if (st.useToken()) ok = true;
    else ok = await app.monetization.rewarded('undo');
    if (!ok) return;
    session.undo();
    if (maskHistory.length) { mask = maskHistory.pop(); if (!level) st.setQuiltMask(mask); drawPicture(); }
    busy = false;
    renderAll();
    app.toast(st.data.login.tokens ? `Undone · ${st.data.login.tokens} free undo${st.data.login.tokens > 1 ? 's' : ''} left` : 'Undone');
  }

  async function showHint() {
    if (session.status !== 'playing') return;
    app.fx.click();
    if (freeHints > 0) freeHints--;
    else if (!(await app.monetization.rewarded('hint'))) return;
    const mv = solverHint(session);
    if (!mv) return;
    const p = session.tray[mv.slot];
    if (p.rot !== mv.rot) { setRotation(p, mv.rot); renderTray(); }
    clearPreview();
    mv.piece.cells.forEach(([dr, dc]) => cells[(mv.r + dr) * SIZE + mv.c + dc].classList.add('is-hint'));
    slots[mv.slot].querySelector('.pw-piece')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 500, iterations: 2 });
    setTimeout(() => cells.forEach((c) => c.classList.remove('is-hint')), 3000);
  }

  // ───────── pause & end flows ─────────
  function pause() {
    app.fx.click();
    let close;
    const toggles = app.settingsToggles();
    close = openModal([
      h('h2', {}, 'Paused'),
      ...toggles,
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
    busy = false; rescued = false; committed = { lines: 0, counted: false }; freeHints = 1;
    mask = startMask(); maskHistory = [];
    boardEl.classList.remove('is-revealing');
    drawPicture();
    cellSig.fill('');
    renderAll(true);
  }

  function leave() {
    if (mode === 'endless') commitEndless();
    app.show(mode === 'level' ? 'map' : 'home');
  }

  // Records Endless progress. Safe to call repeatedly (pause, page hide, game over):
  // best score is a max and lines are only counted once.
  let committed = { lines: 0, counted: false };
  function commitEndless() {
    if (session.moves === 0) return null;
    const delta = session.score.lines - committed.lines;
    committed.lines = session.score.lines;
    st.addQuiltLines(delta);
    const res = st.recordEndless({ score: session.score.score, bestStreak: session.score.bestStreak, lines: delta, countGame: !committed.counted });
    committed.counted = true;
    return res;
  }

  function stars(n) {
    return h('div', { class: 'pw-big-stars', html: [1, 2, 3].map((k) => `<span class="${k <= n ? 'pw-star-on' : 'pw-star-off'}">${ICONS.star}</span>`).join('') });
  }

  function worldComplete(w) {
    return ARTWORKS.filter((a) => a.world === w).every((a) => st.isArtUnlocked(a.id));
  }

  async function onWin() {
    const par = PAR[level.id];
    const s = session.stars(par);
    st.completeLevel(level.id, s);
    const { art, half } = artInfo;
    const themeBefore = worldComplete(level.world);
    const target = half === 1 ? Math.max(72, countMask(mask)) : 144;
    const finalMask = fillTo(mask, target, pictureOrder).mask;
    if (half === 1) st.halfArt(art.id, finalMask); else st.unlockArt(art.id);
    const newTheme = half === 2 && !themeBefore && worldComplete(level.world) ? THEMES.find((t) => t.world === level.world) : null;

    // the board clears away and the picture fills in, right where you played
    app.fx.win();
    boardEl.classList.add('is-revealing');
    await new Promise((r) => setTimeout(r, 350));
    if (destroyed) return;
    app.fx.reveal();
    // the picture appears only now: it fills in from what earlier play had stitched
    const fromMask = half === 1 ? emptyMask() : startMask();
    drawArt(artLayer, art, fromMask, { size: 8 * pitch - gap, transparent: true, flat: true });
    await animateMask(artLayer, art, fromMask, finalMask, { duration: 1000, size: 8 * pitch - gap, transparent: true, flat: true });
    mask = finalMask;
    await new Promise((r) => setTimeout(r, 450));
    if (destroyed) return;

    const canvas = h('canvas', { width: 480, height: 480 });
    const next = level.id < 60 ? level.id + 1 : null;
    let close;
    close = openModal([
      h('h2', {}, level.id === 60 ? 'Masterpiece!' : 'Complete!'),
      stars(s),
      h('div', { class: 'pw-art-frame' }, canvas),
      half === 2 ? h('p', { class: 'pw-art-title' }, art.title) : null,
      newTheme ? h('button', { class: 'pw-theme-unlock', onclick: () => { app.applyTheme(newTheme.id); app.toast(`${newTheme.name} theme on`); } },
        h('span', { class: 'pw-swatch', style: { background: newTheme.stage } }), `New theme: ${newTheme.name}`, h('b', {}, 'Use')) : null,
      h('div', { class: 'pw-modal-actions' },
        next ? h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: async () => { close(); await app.monetization.afterLevel(); app.levelIntro(next); } }, `Next level`, h('span', { html: ICONS.play })) : h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => { close(); app.show('gallery'); } }, 'See your gallery'),
        h('div', { class: 'pw-modal-row' },
          h('button', { class: 'pw-btn', onclick: () => { close(); restart(); }, html: ICONS.restart }, 'Replay'),
          h('button', { class: 'pw-btn', onclick: () => { close(); app.show('map'); }, html: ICONS.map }, 'Map'))),
    ], { label: 'Level complete' });
    requestAnimationFrame(() => drawArt(canvas, art, finalMask));
  }

  function onLose() {
    if (mode === 'endless') return endlessOver();
    if (mode === 'daily') return dailyOver();
    app.fx.lose();
    const why = session.failReason === 'moves' ? 'Out of moves' : session.failReason === 'pieces' ? 'Out of pieces' : 'No room left';
    let close;
    close = openModal([
      h('h2', {}, why),
      h('div', { class: 'pw-obj-list' }, ...session.objectives.map((o) => h('div', { class: `pw-obj${o.done ? ' is-done' : ''}` }, h('i', {}, o.done ? '✓' : objIcon(o)), h('span', { style: { flex: 1 } }, objectiveText(o)), h('span', { class: 'pw-obj-count' }, objectiveShort(o))))),
      h('div', { class: 'pw-modal-actions' },
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => { close(); restart(); }, html: ICONS.restart }, 'Try again'),
        session.canUndo() ? h('button', { class: 'pw-btn pw-btn--sky pw-btn--block', onclick: async () => { close(); busy = false; await undo(); if (session.status !== 'playing') { busy = true; onLose(); } }, html: ICONS.undo }, st.data.login.tokens ? 'Undo last move (free)' : 'Undo last move') : null,
        h('button', { class: 'pw-btn pw-btn--ghost pw-btn--block', onclick: () => { close(); app.show('map'); } }, 'Back to map')),
    ], { label: why });
  }

  function endlessOver() {
    app.fx.lose();
    const prevBest = st.data.endless.best;
    const isBest = session.score.score > prevBest;
    commitEndless();
    let close;
    const again = () => { close(); restart(); };
    close = openModal([
      h('h2', {}, isBest ? 'New best!' : 'Game over'),
      h('div', { class: 'pw-stat-grid' },
        h('div', { class: 'pw-stat is-hero' }, h('b', {}, fmt(session.score.score)), h('span', {}, 'score')),
        h('div', { class: 'pw-stat' }, h('b', {}, fmt(Math.max(prevBest, session.score.score))), h('span', {}, 'best')),
        h('div', { class: 'pw-stat' }, h('b', {}, String(session.score.lines)), h('span', {}, 'lines')),
        h('div', { class: 'pw-stat' }, h('b', {}, `×${session.score.bestStreak}`), h('span', {}, 'combo'))),
      h('div', { class: 'pw-modal-actions' },
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: again, html: ICONS.restart }, 'Play again'),
        !rescued ? h('button', { class: 'pw-btn pw-btn--sky pw-btn--block', html: ICONS.ad, onclick: async () => {
          close();
          if (await app.monetization.rewarded('rescue_piece')) { rescued = true; session.rescue(); busy = false; renderAll(); app.toast('Rescue pieces added!'); }
          else endlessOver();
        } }, 'Keep going') : null,
        h('div', { class: 'pw-modal-row' },
          h('button', { class: 'pw-btn', html: ICONS.share, onclick: () => shareText(app, `I scored ${fmt(session.score.score)} in PATCHWORK Endless (${session.score.lines} lines, best combo ×${session.score.bestStreak}).`) }, 'Share'),
          h('button', { class: 'pw-btn', html: ICONS.home, onclick: () => { close(); leave(); } }, 'Home'))),
    ], { label: 'Game over' });
  }

  function dailyOver() {
    const res = st.recordDaily(today, { score: session.score.score, lines: session.score.lines });
    st.addQuiltLines(session.score.lines);
    app.fx[session.failReason === 'pieces' ? 'win' : 'lose']();
    const finished = session.failReason === 'pieces';
    let close;
    close = openModal([
      h('h2', {}, finished ? 'Daily complete!' : 'No room left'),
      h('div', { class: 'pw-stat-grid' },
        h('div', { class: 'pw-stat is-hero' }, h('b', {}, fmt(session.score.score)), h('span', {}, 'score')),
        h('div', { class: 'pw-stat' }, h('b', {}, fmt(res.best)), h('span', {}, 'best')),
        h('div', { class: 'pw-stat' }, h('b', {}, String(session.score.lines)), h('span', {}, 'lines'))),
      h('div', { class: 'pw-modal-actions' },
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', html: ICONS.share, onclick: () => shareText(app, dailyShare(session, today)) }, 'Share result'),
        h('div', { class: 'pw-modal-row' },
          h('button', { class: 'pw-btn', html: ICONS.restart, onclick: () => { close(); restart(); } }, 'Retry'),
          h('button', { class: 'pw-btn', html: ICONS.home, onclick: () => { close(); app.show('home'); } }, 'Home'))),
    ], { label: 'Daily result' });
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
      renderObjectives(); renderHud();
      layout();
      renderAll(true);
      if (session.status !== 'playing') { busy = true; setTimeout(onLose, 300); }
      requestAnimationFrame(() => { layout(); renderTray(); });
    },
    destroy() {
      destroyed = true;
      if (mode === 'endless') commitEndless();
      document.querySelectorAll('.pw-drag').forEach((g) => g.remove());
      cleanupFns.forEach((f) => f());
    },
    _session: session, // exposed for automated tests
  };
}

function dailyShare(session, key) {
  const blocks = ['🟥', '🟨', '🟦', '🟩', '🟪', '🟧'];
  const lines = session.score.lines;
  const bar = Array.from({ length: Math.min(10, Math.ceil(lines / 2)) }, (_, i) => blocks[i % 6]).join('') || '⬜';
  return `PATCHWORK Daily ${key}\n${fmt(session.score.score)} points · ${lines} lines\n${bar}`;
}
