// PATCHWORK entry point: app shell, routing and shared dialogs.
import { makeCandy } from './components/candy.js?v=mx5khs0u';
import { h, toast } from './components/dom.js?v=mx5khs0u';
import { ICONS } from './components/icons.js?v=mx5khs0u';
import { createStorage } from './storage/storage.js?v=mx5khs0u';
import { createFeedback } from './components/feedback.js?v=mx5khs0u';
import { createMonetization } from './components/monetization.js?v=mx5khs0u';
import { openModal, closeAllModals } from './components/modal.js?v=mx5khs0u';
import { HomeScreen } from './components/screens/home.js?v=mx5khs0u';
import { MapScreen } from './components/screens/map.js?v=mx5khs0u';
import { GameScreen } from './components/screens/game.js?v=mx5khs0u';
import { getLevel } from './levels/levels.js?v=mx5khs0u';
import { PAR } from './levels/par.js?v=mx5khs0u';
import { WORLDS } from './levels/worlds.js?v=mx5khs0u';
import { createObjectives, objectiveText, objIcon } from './engine/objectives.js?v=mx5khs0u';
import { boardFromRows } from './engine/board.js?v=mx5khs0u';
import { drawShapeThumb } from './components/shape.js?v=mx5khs0u';
import { dateKey } from './engine/rng.js?v=mx5khs0u';

// ORBIT-style sparkle field: soft dots and four-point stars on the blue stage.
function sparkles() {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let out = '';
  for (let i = 0; i < 34; i++) {
    const x = rnd() * 400, y = rnd() * 860, r = 3 + rnd() * 6;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff" opacity="${(0.1 + rnd() * 0.18).toFixed(2)}"/>`;
  }
  for (let i = 0; i < 12; i++) {
    const x = rnd() * 400, y = rnd() * 860, s = 10 + rnd() * 22;
    out += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(s / 20).toFixed(2)})" d="M0-20C2-6 6-2 20 0 6 2 2 6 0 20-2 6-6 2-20 0-6-2-2-6 0-20z" class="pw-sparkle"/>`;
  }
  return `<svg viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">${out}</svg>`;
}


function boot() {
  const root = document.getElementById('patchwork-root');
  root.className = 'pw-app';
  root.innerHTML = '';
  const backdrop = h('div', { class: 'pw-backdrop', 'aria-hidden': 'true' });
  backdrop.innerHTML = sparkles();
  root.append(backdrop);
  const stage = h('main', { class: 'pw-stage' });
  root.append(stage);

  const storage = createStorage();
  const fx = createFeedback(() => storage.data.settings);
  const monetization = createMonetization(storage);
  let current = null;
  let history = [];

  const SCREENS = { home: HomeScreen, map: MapScreen, game: GameScreen };

  const app = {
    storage, fx, monetization, toast,

    show(name, params = {}, { replace = false } = {}) {
      closeAllModals();
      try {
        if (current?.destroy) current.destroy();
        const screen = SCREENS[name](app, params);
        stage.textContent = '';
        stage.append(screen.el);
        current = screen;
        if (!replace) history.push(name);
        if (history.length > 10) history = history.slice(-10);
        screen.mounted && screen.mounted();
        window.__patchwork = { app, screen }; // handy for debugging and automated tests
      } catch (e) {
        console.error('[patchwork]', e);
        stage.textContent = '';
        stage.append(h('div', { class: 'pw-error' }, h('div', {},
          h('h2', { class: 'pw-display' }, 'Oops, a loose thread.'),
          h('p', { style: { margin: '10px 0 20px' } }, 'Something went wrong loading this screen.'),
          h('button', { class: 'pw-btn pw-btn--primary', onclick: () => app.show('home') }, 'Back home'))));
      }
    },

    back() {
      history.pop();
      const prev = history.pop() || 'home';
      app.show(prev === 'game' ? 'home' : prev);
    },

    startLevel(id) { app.levelIntro(id); },
    playLevel(id) { app.show('game', { mode: 'level', levelId: id }); },
    startEndless() { app.show('game', { mode: 'endless' }); },
    startDaily() { app.show('game', { mode: 'daily', dateKey: dateKey() }); },

    levelIntro(id) {
      const lv = getLevel(id);
      const par = PAR[id];
      const objs = createObjectives(lv.objectives, boardFromRows(lv.board));
      const thumb = h('canvas', { 'aria-hidden': 'true' });
      let close;
      close = openModal([
        h('h2', {}, `Level ${id}`),
        h('div', { class: 'pw-intro-shape' }, thumb, h('span', {}, lv.shapeName)),
        lv.intro ? h('p', { class: 'pw-sub' }, lv.intro) : null,
        h('div', { class: 'pw-obj-list' }, ...objs.map((o) => h('div', { class: 'pw-obj' }, h('i', {}, objIcon(o)), h('span', {}, objectiveText(o))))),
        par ? h('div', { class: 'pw-thresholds' },
          h('div', {}, h('span', { html: starRow(3) }), h('b', {}, `Finish in ${par.three} moves or fewer`)),
          h('div', {}, h('span', { html: starRow(2) }), h('b', {}, `Finish in ${par.two} moves or fewer`)),
          h('div', {}, h('span', { html: starRow(1) }), h('b', {}, 'Finish the goal'))) : null,
        h('div', { class: 'pw-modal-actions' },
          h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => { close(); app.playLevel(id); } }, 'Play', h('span', { html: ICONS.play }))),
      ], { dismissible: true, label: `Level ${id}` });
      requestAnimationFrame(() => drawShapeThumb(thumb, lv.board, 112));
    },

    settingsToggles() {
      const row = (key, text) => {
        const sw = h('span', { class: `pw-switch${storage.data.settings[key] ? ' is-on' : ''}`, 'aria-hidden': 'true' });
        const btn = h('button', { class: 'pw-toggle', role: 'switch', 'aria-checked': String(!!storage.data.settings[key]), onclick: () => {
          storage.setSetting(key, !storage.data.settings[key]);
          sw.classList.toggle('is-on', storage.data.settings[key]);
          btn.setAttribute('aria-checked', String(storage.data.settings[key]));
          fx.click();
        } }, text, sw);
        return btn;
      };
      return [row('sound', 'Sound'), row('haptics', 'Vibration')];
    },

    settings() {
      let close;
      close = openModal([
        h('h2', {}, 'Settings'),
        ...app.settingsToggles(),
        h('button', { class: 'pw-btn pw-btn--ghost pw-btn--block', onclick: () => {
          if (confirmReset()) { storage.reset(); close(); app.show('home', {}, { replace: true }); toast('Progress reset'); }
        } }, 'Reset progress'),
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => close() }, 'Done'),
      ], { dismissible: true, label: 'Settings' });
    },

    howTo() {
      const cell = (cls, inner) => h('div', { class: `pw-cell ${cls}` }, inner || (cls.includes('is-block') ? makeCandy() : null));
      let close;
      close = openModal([
        h('h2', {}, 'How to play'),
        h('div', { class: 'pw-howto' },
          h('div', {}, cell('is-block pw-c0'), h('span', {}, 'Drag pieces onto the board. Tap a piece to rotate it.')),
          h('div', {}, cell('is-block pw-c3'), h('span', {}, 'Fill a whole row or column to clear it. Each level has a goal, shown at the top.')),
          h('div', {}, cell('is-block pw-c1'), h('span', {}, 'Clear lines on back-to-back moves to build a combo multiplier.')),
          h('div', {}, cell('is-stone'), h('span', {}, 'Stone patches never move. They count as filled.')),
          h('div', {}, cell('', h('span', { class: 'pw-target pw-c2' })), h('span', {}, 'Cover a colour dot with a block of the same colour to match it.')),
          h('div', {}, cell('is-ice'), h('span', {}, 'Frozen patches melt on the first clear and vanish on the second.')),
          h('div', {}, cell('is-block pw-c4'), h('span', {}, 'Every level has a new board shape. A line clears when every cell of the board in that row or column is filled.'))),
        h('button', { class: 'pw-btn pw-btn--primary pw-btn--block', onclick: () => close() }, 'Got it'),
      ], { dismissible: true, label: 'How to play' });
    },
  };

  function starRow(n) { return `<span class="pw-star-on" style="display:inline-flex">${ICONS.star.repeat(n)}</span>`; }
  function confirmReset() { try { return window.confirm('Reset all GRID POP progress? This cannot be undone.'); } catch { return false; } }

  // Unlock audio on the first interaction (browser autoplay rules).
  root.addEventListener('pointerdown', () => fx.unlock());

  app.show('home');

  // Daily login reward: a free undo token each new day.
  const reward = storage.checkLogin(dateKey());
  if (reward && reward.gained > 0 && storage.data.seenIntro) setTimeout(() => toast(`Daily gift: +1 free undo${reward.streak > 1 ? ` · ${reward.streak}-day streak` : ''}`), 600);
  if (!storage.data.seenIntro) { storage.data.seenIntro = true; storage.save(); }
}

try {
  window.__pwBooted = true;
  boot();
} catch (e) {
  console.error('[patchwork] failed to start', e);
  const root = document.getElementById('patchwork-root');
  if (root) root.innerHTML = '<div style="padding:40px;font:600 16px system-ui;text-align:center">GRID POP could not start. Please refresh the page.</div>';
}
