// CROSSWORD entry point: app shell, navigation, Daily/Journey flows and shared dialogs.
import { h, toast, prefersReducedMotion } from './components/dom.js?v=mx39f0ny';
import { ICONS } from './components/icons.js?v=mx39f0ny';
import { createStorage } from './storage/storage.js?v=mx39f0ny';
import { createFeedback } from './components/feedback.js?v=mx39f0ny';
import { openModal, closeAllModals, closeTopModal } from './components/modal.js?v=mx39f0ny';
import { MESSAGES } from './components/celebrate.js?v=mx39f0ny';
import { HomeScreen, logo } from './components/screens/home.js?v=mx39f0ny';
import { JourneyScreen, worldForLevel } from './components/screens/journey.js?v=mx39f0ny';
import { StatsScreen } from './components/screens/stats.js?v=mx39f0ny';
import { GameScreen } from './components/screens/game.js?v=mx39f0ny';
import { dateKey, formatDate, formatTime, addDays } from './engine/dates.js?v=mx39f0ny';
import { dailyFor, journeyLevel, JOURNEY_COUNT, bandOf, loadDaily, loadJourney } from './data/index.js?v=mx39f0ny';

const SCREENS = { home: HomeScreen, journey: JourneyScreen, stats: StatsScreen, game: GameScreen };

function boot() {
  const root = document.getElementById('crossword-root');
  root.className = 'cw-app';
  root.innerHTML = '';
  const stage = h('main', { class: 'cw-stage' });
  const offline = h('div', { class: 'cw-offline', role: 'status', html: `${ICONS.offline}<span>Offline</span>` });
  root.append(stage, offline);

  const storage = createStorage(undefined, { today: dateKey() });
  const fx = createFeedback(() => storage.data.settings);
  let current = null, currentName = '';
  const stack = [];

  const applyMotion = () => root.classList.toggle('cw-reduce', app.reducedMotion());

  const app = {
    root, storage, fx, toast,
    isTouch() {
      try { return matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches); }
      catch { return 'ontouchstart' in window; }
    },
    reducedMotion() { const s = storage.data.settings.reduceMotion; return s === null || s === undefined ? prefersReducedMotion() : !!s; },

    show(name, params = {}, { replace = false, fromPop = false } = {}) {
      closeAllModals();
      if (name === 'game' && currentName === 'game') replace = true; // next level replaces the finished one
      try {
        if (current && current.destroy) current.destroy();
        const screen = SCREENS[name](app, params);
        stage.replaceChildren(screen.el);
        current = screen; currentName = name;
        if (!fromPop) {
          if (replace && stack.length) stack[stack.length - 1] = { name, params };
          else stack.push({ name, params });
          try { history[replace || stack.length === 1 ? 'replaceState' : 'pushState']({ cw: stack.length }, ''); } catch { /* sandboxed */ }
        }
        screen.mounted && screen.mounted();
        window.__crossword = { app, screen, name }; // handy for debugging and automated tests
      } catch (e) {
        console.error('[crossword]', e);
        stage.replaceChildren(h('div', { class: 'cw-error' },
          h('h2', {}, 'Something went wrong.'),
          h('button', { class: 'cw-btn cw-btn--lime', type: 'button', onclick: () => app.home() }, 'Back home')));
      }
    },
    back() {
      if (stack.length > 1) { try { history.back(); return; } catch { /* fall through */ } }
      app.home();
    },
    home() { stack.length = 0; app.show('home'); },
    refresh() { if (currentName === 'home') app.show('home', {}, { replace: true }); },

    // ── Daily ──
    async openDaily() {
      fx.unlock();
      const key = dateKey();
      const puzzle = await dailyFor(key);
      const done = storage.daily(key);
      const base = { puzzle, slot: `daily:${key}`, world: 'garden', accent: '#8FDB3A', title: 'Daily', subtitle: formatDate(key, { weekday: 'short', day: 'numeric', month: 'short' }) };
      if (done && done.id === puzzle.id) {
        app.show('game', { ...base, readOnly: true, onReview: (screen) => screen.showDoneBanner(dailyBanner(key)) });
        return;
      }
      app.show('game', {
        ...base,
        record: ({ time, hints }) => {
          const r = storage.completeDaily(key, { id: puzzle.id, time, hints });
          return { first: r.first, streak: storage.streak(key), best: storage.bestStreak() };
        },
        showResult: (info, screen) => {
          showResult({
            kind: 'daily', ...info,
            line: formatDate(key),
            extra: h('div', { class: 'cw-result-streak', html: `${ICONS.flame}<span><b>${info.streak}</b> day streak${info.streak > 1 && info.streak >= info.best ? ' · your best!' : ''}</span>` }),
            primary: ['Back home', () => app.home()],
            secondary: ['Play Journey', () => app.openLevel(storage.currentLevel(JOURNEY_COUNT))],
          });
          screen.showDoneBanner(dailyBanner(key));
        },
      });
    },

    // ── Journey ──
    async openLevel(n) {
      fx.unlock();
      if (!storage.isUnlocked(n)) { toast(`Solve level ${storage.currentLevel(JOURNEY_COUNT)} first`); return; }
      const puzzle = await journeyLevel(n);
      const replay = storage.levelDone(n);
      const band = bandOf(n);
      const world = worldForLevel(n);
      app.show('game', {
        puzzle, world: world.id, accent: world.accent, slot: replay ? `replay:${n}` : `journey:${n}`,
        title: `Level ${n}`, subtitle: replay ? `${band.name} · replay` : band.name,
        record: ({ time, hints }) => storage.completeLevel(n, { time, hints, replay }),
        showResult: (info) => {
          const next = n < JOURNEY_COUNT ? n + 1 : null;
          const unlocked = info.first && next;
          if (unlocked) setTimeout(() => fx.unlockLevel(), 450);
          showResult({
            kind: 'journey', ...info,
            line: `Level ${n} · ${band.name}`,
            extra: unlocked ? h('div', { class: 'cw-unlock', style: { '--wc': worldForLevel(next).accent }, html: `<span>${ICONS.lock}</span><div><small>Next up</small><b>Level ${next} unlocked</b></div>` })
              : !next && info.first ? h('div', { class: 'cw-unlock is-final' }, 'You finished the whole Journey!') : null,
            primary: next ? [`Level ${next}`, () => app.openLevel(storage.isUnlocked(next) ? next : storage.currentLevel(JOURNEY_COUNT))] : ['Journey', () => app.show('journey')],
            secondary: ['Journey map', () => { stack.length = 1; app.show('journey'); }],
          });
        },
      });
    },

    settings, howTo,
  };

  function dailyBanner(key) {
    const d = storage.daily(key);
    const tomorrow = new Date(); tomorrow.setHours(24, 0, 0, 0);
    const left = h('b', {});
    const tickLeft = () => {
      const s = Math.max(0, Math.round((tomorrow - Date.now()) / 1000));
      left.textContent = `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
      if (s === 0) app.refresh();
    };
    tickLeft();
    const iv = setInterval(() => { if (!left.isConnected) clearInterval(iv); else tickLeft(); }, 30000);
    return [
      h('div', { class: 'cw-banner-main', html: `${ICONS.check}<span>Solved in <b>${formatTime(d ? d.time : 0)}</b>${d && d.hints ? ` · ${d.hints} hint${d.hints > 1 ? 's' : ''}` : ''}</span>` }),
      h('div', { class: 'cw-banner-sub' }, h('span', { html: `${ICONS.flame}` }), `${storage.streak(key)} day streak · next puzzle in `, left),
    ];
  }

  function showResult({ kind, time, hints, variant, line, extra, primary, secondary }) {
    const msg = MESSAGES[variant % MESSAGES.length];
    const close = openModal([
      h('div', { class: 'cw-result-burst', 'aria-hidden': 'true', html: ICONS.check }),
      h('h2', { class: 'cw-result-title' }, msg),
      h('p', { class: 'cw-result-line' }, line),
      h('div', { class: 'cw-result-stats' },
        h('div', { class: 'cw-stat is-hero' }, h('b', {}, formatTime(time)), h('span', {}, 'Time')),
        h('div', { class: 'cw-stat' }, h('b', {}, hints), h('span', {}, hints === 1 ? 'Hint used' : 'Hints used'))),
      extra,
      h('button', { class: 'cw-btn cw-btn--lime cw-btn--block', type: 'button', 'data-autofocus': '', onclick: () => { close(); primary[1](); } }, primary[0]),
      secondary ? h('button', { class: 'cw-btn cw-btn--ghost cw-btn--block', type: 'button', onclick: () => { close(); secondary[1](); } }, secondary[0]) : null,
    ], { label: 'Puzzle solved', className: `cw-modal--result is-${kind}` });
  }

  function toggleRow(label, note, on, onChange) {
    const input = h('input', { type: 'checkbox', class: 'cw-switch-input', checked: on, onchange: () => onChange(input.checked) });
    return h('label', { class: 'cw-setting cw-surface' }, h('span', {}, h('b', {}, label), note ? h('small', {}, note) : null), input, h('span', { class: 'cw-switch', 'aria-hidden': 'true' }));
  }

  function settings() {
    const s = storage.data.settings;
    const close = openModal([
      h('h2', { class: 'cw-modal-title' }, 'Settings'),
      toggleRow('Sound & vibration', null, s.sound, (v) => { storage.setSetting('sound', v); if (v) { fx.unlock(); fx.select(); } }),
      toggleRow('Reduce motion', 'Calmer animations, no confetti', app.reducedMotion(), (v) => { storage.setSetting('reduceMotion', v); applyMotion(); }),
      h('button', { class: 'cw-btn cw-btn--ghost cw-btn--block', type: 'button', onclick: () => { close(); howTo(); } }, 'How to play'),
      h('button', { class: 'cw-btn cw-btn--danger cw-btn--block', type: 'button', onclick: () => { close(); confirmReset(); } }, 'Clear saved progress'),
      storage.persistent ? null : h('p', { class: 'cw-modal-note' }, 'This browser is blocking storage, so progress will not be kept after you close the page.'),
      h('button', { class: 'cw-btn cw-btn--blue cw-btn--block', type: 'button', onclick: () => close() }, 'Done'),
    ], { label: 'Settings' });
  }

  function confirmReset() {
    const close = openModal([
      h('h2', { class: 'cw-modal-title' }, 'Clear all progress?'),
      h('p', { class: 'cw-modal-sub' }, 'This deletes your Journey levels, daily history, streaks and statistics on this device. It can\'t be undone.'),
      h('button', { class: 'cw-btn cw-btn--danger cw-btn--block', type: 'button', onclick: () => { storage.reset(); close(); app.home(); toast('Progress cleared'); } }, 'Yes, clear everything'),
      h('button', { class: 'cw-btn cw-btn--ghost cw-btn--block', type: 'button', 'data-autofocus': '', onclick: () => close() }, 'Cancel'),
    ], { label: 'Confirm clearing progress' });
  }

  function howTo() {
    const close = openModal([
      logo(),
      h('ul', { class: 'cw-howto' },
        h('li', {}, h('b', {}, 'Tap a square'), ' to pick its word. Tap it again to switch between Across and Down.'),
        h('li', {}, h('b', {}, 'Type'), ' to fill letters. Correct words light up green. A few letters are filled in to start you off.'),
        h('li', {}, h('b', {}, 'Tap the clue'), ' to switch direction, or use the arrows to move between clues.'),
        h('li', {}, h('b', {}, 'Stuck?'), ' Each puzzle has 3 hints: check a word, reveal a letter or reveal a word.'),
        h('li', {}, h('b', {}, 'Daily'), ' is a new puzzle every day. Solve it to grow your streak. ', h('b', {}, 'Journey'), ' gets harder as you go.')),
      h('button', { class: 'cw-btn cw-btn--lime cw-btn--block', type: 'button', onclick: () => close() }, 'Let\'s play'),
    ], { label: 'How to play', className: 'cw-modal--howto' });
  }

  // browser back button / Android back gesture
  window.addEventListener('popstate', () => {
    if (closeTopModal()) { try { history.pushState({ cw: stack.length }, ''); } catch { /* ignore */ } return; }
    if (stack.length > 1) {
      stack.pop();
      const prev = stack[stack.length - 1];
      if (prev.name === 'game') { stack.pop(); app.show('home', {}, { fromPop: true }); stack.push({ name: 'home' }); return; }
      app.show(prev.name, prev.params, { fromPop: true });
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTopModal(); });

  // offline indicator
  const net = () => root.classList.toggle('is-offline', navigator.onLine === false);
  window.addEventListener('online', net); window.addEventListener('offline', net); net();

  // a new day while the app is open: refresh the home screen
  let lastDay = dateKey();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { storage.flush(); return; }
    if (dateKey() !== lastDay) { lastDay = dateKey(); app.refresh(); }
  });
  window.addEventListener('pagehide', () => storage.flush());

  // ask the browser to keep our storage (protects streaks from eviction)
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { /* optional */ }

  applyMotion();
  app.show('home');
  window.__cwBooted = true;
  if (!storage.data.seenHelp) { storage.data.seenHelp = true; storage.save(); setTimeout(howTo, 350); }
  // warm the puzzle packs so the first tap is instant (they're cached for offline too)
  setTimeout(() => { loadDaily(); loadJourney(); }, 600);
}

boot();
