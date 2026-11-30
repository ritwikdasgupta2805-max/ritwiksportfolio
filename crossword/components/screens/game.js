// The play screen. Shared by Daily and Journey; the mode only changes the header and what
// happens on completion (app.onSolved).
import { h, toast } from '../dom.js?v=mx3dweri';
import { ICONS } from '../icons.js?v=mx3dweri';
import { buildModel, pickGivens } from '../../engine/puzzle.js?v=mx3dweri';
import { createGame, HINTS_PER_PUZZLE } from '../../engine/state.js?v=mx3dweri';
import { formatTime } from '../../engine/dates.js?v=mx3dweri';
import { createGrid } from '../grid.js?v=mx3dweri';
import { createKeyboard } from '../keyboard.js?v=mx3dweri';
import { createClueBar, createClueList } from '../clues.js?v=mx3dweri';
import { celebrateGrid, confetti, variantFor } from '../celebrate.js?v=mx3dweri';
import { openModal, hasModal } from '../modal.js?v=mx3dweri';
import { rewards } from '../rewards.js?v=mx3dweri';
import { worldScenery } from '../scenery.js?v=mx3dweri';

/**
 * params: { puzzle, slot, title, subtitle, readOnly, record(result) -> info, showResult(info, screen), onReview(screen) }
 */
export function GameScreen(app, params) {
  const { puzzle, slot } = params;
  const model = buildModel(puzzle);
  const saved = params.readOnly ? null : app.storage.progress(slot);
  const game = createGame(model, saved && saved.id === puzzle.id ? saved : null, { givens: pickGivens(model) });
  if (params.readOnly) game.showSolution();

  const touch = app.isTouch();
  let kbVisible = touch;
  let destroyed = false;
  let celebrating = false;

  // ── header ──
  const timeEl = h('span', { class: 'cw-timer', 'aria-label': 'Time' }, formatTime(game.elapsed));
  const hintCount = h('span', { class: 'cw-badge cw-hint-count' });
  const hintBtn = h('button', { class: 'cw-icon-btn cw-hint-btn', type: 'button', 'aria-label': 'Hints', html: ICONS.bulb, onclick: () => openHints() }, hintCount);
  const top = h('header', { class: 'cw-game-top' },
    h('button', { class: 'cw-icon-btn', type: 'button', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.back() }),
    h('div', { class: 'cw-game-title' }, h('b', {}, params.subtitle ? `${params.title} · ${params.subtitle}` : params.title), timeEl),
    params.readOnly ? h('span', { class: 'cw-icon-spacer' }) : hintBtn);

  // ── grid, clue bar, keyboard / clue list ──
  const grid = createGrid(model, { onTap: tapCell });
  const board = h('div', { class: 'cw-board' }, grid.el);
  const gridWrap = h('div', { class: 'cw-grid-wrap' }, board);
  const clueBar = createClueBar({
    onPrev: () => { app.fx.select(); game.nextEntry(-1); update(); },
    onNext: () => { app.fx.select(); game.nextEntry(1); update(); },
    onToggle: () => { app.fx.select(); game.toggleDir(); if (touch && !kbVisible) showKeyboard(true); update(); },
  });
  const clueList = createClueList(model, { onPick: (k) => { app.fx.select(); game.selectEntry(k); if (touch && !params.readOnly) showKeyboard(true); update(); } });
  const keyboard = createKeyboard({
    onKey: (ch) => type(ch),
    onBackspace: () => erase(),
    onHide: () => showKeyboard(false),
  });
  const dock = h('div', { class: 'cw-dock' }, keyboard.el, clueList.el);
  const play = h('div', { class: 'cw-play' }, gridWrap, clueBar.el);
  const side = h('aside', { class: 'cw-side' });
  const body = h('div', { class: 'cw-game-body' }, play, side, dock);
  const done = h('div', { class: 'cw-done-banner' });
  const scene = h('div', { class: 'cw-scene', 'aria-hidden': 'true', html: worldScenery({ id: params.world || 'garden' }, 900) });
  const el = h('section', { class: `cw-screen cw-game ${touch ? 'is-touch' : 'is-desk'}`, style: params.accent ? { '--wa': params.accent } : null }, scene, top, body, done);

  function showKeyboard(on) {
    kbVisible = on && !game.solved && !params.readOnly;
    el.classList.toggle('kb-on', kbVisible);
    el.classList.toggle('kb-off', !kbVisible);
    requestAnimationFrame(layout);
  }

  // ── layout: biggest square cells that fit ──
  function layout() {
    if (destroyed) return;
    const wide = window.innerWidth >= 860 && !touch;
    el.classList.toggle('is-wide', wide);
    if (wide) { if (clueList.el.parentNode !== side) side.append(clueList.el); }
    else if (clueList.el.parentNode !== dock) dock.append(clueList.el);
    const rect = gridWrap.getBoundingClientRect();
    const gap = 3;
    const frame = 22; // wooden board padding on both sides
    const avW = rect.width - frame, avH = rect.height - frame;
    let cell = Math.floor(Math.min((avW - gap * (model.w - 1)) / model.w, (avH - gap * (model.h - 1)) / model.h));
    cell = Math.max(22, Math.min(wide ? 64 : 58, cell));
    grid.size(cell);
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => layout()) : null;

  // ── state → screen ──
  function update() {
    grid.render(game);
    clueBar.render(game.current());
    clueList.render(game);
    hintCount.textContent = game.hintsLeft;
    hintBtn.classList.toggle('is-empty', game.hintsLeft === 0);
    hintBtn.setAttribute('aria-label', `Hints, ${game.hintsLeft} left`);
  }

  function persist(now = false) {
    if (params.readOnly || game.solved) return;
    app.storage.saveProgress(slot, puzzle.id, game.serialize(), { now });
  }

  // ── input ──
  function tapCell(i) {
    if (celebrating) return;
    const changedWord = game.current() && !game.current().cells.includes(i);
    game.tap(i);
    app.fx.select();
    if (touch && !kbVisible && !params.readOnly) showKeyboard(true);
    update();
    if (changedWord) persist();
  }

  function type(ch) {
    if (params.readOnly || game.solved || celebrating) return;
    const res = game.input(ch);
    if (!res.changed && !res.moved) return;
    app.fx.key();
    if (res.changed) grid.flash([res.cell], 'cw-typed', { ms: 160 });
    afterChange(res);
  }

  function erase() {
    if (params.readOnly || game.solved || celebrating) return;
    const res = game.backspace();
    if (res.changed) app.fx.erase();
    update();
    persist();
  }

  function afterChange(res) {
    update();
    if (res.correct && res.correct.length) {
      const cells = [...new Set(res.correct.flatMap((k) => model.entries[k].cells))];
      if (!res.solved) {
        grid.flash(cells, 'cw-ok', { stagger: 45, ms: 520 });
        app.fx.word();
      }
    }
    if (res.wrong && res.wrong.length && !res.solved) {
      const cells = [...new Set(res.wrong.flatMap((k) => model.entries[k].cells))];
      grid.flash(cells, 'cw-bad', { ms: 520 });
      app.fx.wrong();
    }
    persist(res.solved);
    if (res.solved) solved(res.cell ?? (res.cells && res.cells[res.cells.length - 1]));
  }

  // ── hints ──
  function openHints() {
    if (game.solved || celebrating) return;
    const cur = game.current();
    const opt = (kind, icon, label, note, fn, tag) => h('button', {
      class: `cw-hint-opt cw-hint-opt--${kind}`, type: 'button', disabled: !game.canHint(kind),
      onclick: () => { close(); fn(); },
    }, h('span', { class: 'cw-hint-ico', html: icon }), h('span', { class: 'cw-hint-txt' }, h('b', {}, label), h('small', {}, note)),
    tag || h('span', { class: 'cw-hint-cost' }, '1 hint'));
    // Reveal word is unlocked by a rewarded ad. Without an ad provider (the website today) it
    // isn't offered at all, so nothing pretends to be an ad.
    const adWord = rewards.available()
      ? opt('word', ICONS.word, 'Reveal word', 'Watch a short ad to fill in the whole answer', adRevealWord,
        h('span', { class: 'cw-hint-cost cw-hint-cost--ad', html: `${ICONS.play}<span>Ad</span>` }))
      : null;
    const close = openModal([
      h('h2', { class: 'cw-modal-title' }, 'Hints'),
      h('p', { class: 'cw-modal-sub' }, `${cur.n} ${cur.d === 'A' ? 'Across' : 'Down'} · ${game.hintsLeft} of ${HINTS_PER_PUZZLE} hints left for this puzzle`),
      h('div', { class: 'cw-hint-list' },
        opt('check', ICONS.target, 'Check word', 'Wrong letters are cleared', doCheck),
        opt('letter', ICONS.letter, 'Reveal letter', 'Fill in the selected square', doLetter),
        adWord),
      game.hintsLeft === 0 ? h('p', { class: 'cw-modal-note' }, 'You\'re out of hints for this puzzle, but you can keep going. Every crossing letter helps!') : null,
      h('button', { class: 'cw-btn cw-btn--ghost cw-btn--block', type: 'button', onclick: () => close() }, 'Keep solving'),
    ], { label: 'Hints', className: 'cw-modal--sheet' });
  }

  function doLetter() {
    const res = game.revealLetter();
    if (!res) { toast('That square is already right'); return; }
    app.fx.hint();
    grid.flash(res.cells, 'cw-reveal', { ms: 520 });
    afterChange(res);
  }
  async function adRevealWord() {
    const e = game.current();
    if (!e || e.cells.every((i) => game.isLocked(i))) { toast('That word is already solved'); return; }
    const k = e.k;
    const ok = await rewards.show('reveal_word');
    if (destroyed || game.solved) return;
    if (!ok) { toast('The ad didn\'t finish, so the word stays hidden'); return; }
    game.selectEntry(k);
    doWord();
  }
  function doWord() {
    const res = game.revealWord();
    if (!res) { toast('That word is already solved'); return; }
    app.fx.hint();
    grid.flash(res.cells, 'cw-reveal', { stagger: 60, ms: 520 });
    afterChange({ ...res, correct: [] });
  }
  function doCheck() {
    const res = game.checkWord();
    if (!res) return;
    if (res.none) { toast('Type a few letters first, then check them'); return; }
    if (res.wrongCells.length) {
      grid.ghost(res.wrongCells, res.wrongLetters);
      grid.flash(res.wrongCells, 'cw-bad', { ms: 650 });
      app.fx.wrong();
      setTimeout(() => { if (!destroyed) update(); }, 650);
      toast(res.wrongCells.length === 1 ? '1 letter was wrong' : `${res.wrongCells.length} letters were wrong`);
      if (res.rightCells.length) grid.flash(res.rightCells, 'cw-ok', { ms: 520 });
      persist();
      clueBar.render(game.current()); clueList.render(game);
      hintCount.textContent = game.hintsLeft;
      return;
    }
    app.fx.word();
    grid.flash(res.rightCells, 'cw-ok', { stagger: 40, ms: 520 });
    toast('All correct so far');
    afterChange({ ...res, wrong: [] });
  }

  // ── completion ──
  async function solved(finalCell) {
    celebrating = true;
    stopTimer();
    // record first, so a refresh mid-celebration can't lose the completion
    app.storage.clearProgress(slot);
    const result = { time: game.elapsed, hints: game.hintsUsed };
    const info = params.record ? params.record(result) : {};
    showKeyboard(false);
    el.classList.add('is-solved');
    const variant = variantFor(puzzle.id) + (app.storage.stats().solved || 0);
    const reduced = app.reducedMotion();
    app.fx.solve(variant);
    await celebrateGrid(grid, model, finalCell, { variant, reduced });
    if (destroyed) return;
    if (!reduced) {
      const r = grid.el.getBoundingClientRect(), host = app.root.getBoundingClientRect();
      confetti(app.root, { variant, around: { x: r.left - host.left, y: r.top - host.top, w: r.width, h: r.height } });
    }
    celebrating = false;
    params.showResult && params.showResult({ ...result, ...info, variant }, api);
  }

  // ── timer ──
  let tick = null, lastSave = 0;
  function startTimer() {
    if (tick || game.solved || params.readOnly) return;
    tick = setInterval(() => {
      if (document.hidden || hasModal() || celebrating) return;
      game.elapsed += 1;
      timeEl.textContent = formatTime(game.elapsed);
      app.storage.addPlayTime(1);
      if (game.elapsed - lastSave >= 5) { lastSave = game.elapsed; persist(); }
    }, 1000);
  }
  function stopTimer() { clearInterval(tick); tick = null; }

  // ── physical keyboard ──
  function onKeyDown(e) {
    if (hasModal() || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[a-zA-Z]$/.test(k)) { e.preventDefault(); type(k); return; }
    if (params.readOnly || celebrating) return;
    switch (k) {
      case 'Backspace': case 'Delete': e.preventDefault(); erase(); break;
      case 'ArrowLeft': e.preventDefault(); game.move(0, -1); update(); break;
      case 'ArrowRight': e.preventDefault(); game.move(0, 1); update(); break;
      case 'ArrowUp': e.preventDefault(); game.move(-1, 0); update(); break;
      case 'ArrowDown': e.preventDefault(); game.move(1, 0); update(); break;
      case 'Tab': e.preventDefault(); game.nextEntry(e.shiftKey ? -1 : 1); update(); break;
      case 'Enter': e.preventDefault(); game.nextEntry(1); update(); break;
      case ' ': e.preventDefault(); game.toggleDir(); update(); break;
      default:
    }
  }
  const onVis = () => { if (document.hidden) persist(true); };

  const api = {
    el,
    game,
    model,
    showDoneBanner(content) {
      done.replaceChildren(...content);
      el.classList.add('has-banner');
    },
    mounted() {
      showKeyboard(kbVisible);
      update();
      if (params.readOnly) {
        el.classList.add('is-solved', 'is-review');
        grid.el.classList.add('cw-grid--solved');
        params.onReview && params.onReview(api);
      }
      layout();
      ro && ro.observe(gridWrap);
      window.addEventListener('resize', layout);
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('visibilitychange', onVis);
      startTimer();
      if (!saved && !params.readOnly) persist(true); // a started daily can't be "unstarted" by refreshing
    },
    destroy() {
      destroyed = true;
      persist(true);
      stopTimer();
      ro && ro.disconnect();
      window.removeEventListener('resize', layout);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVis);
    },
  };
  return api;
}
