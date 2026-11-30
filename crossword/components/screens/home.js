import { h } from '../dom.js?v=mx3fb6pu';
import { ICONS } from '../icons.js?v=mx3fb6pu';
import { homeScene } from '../homeScene.js?v=mx3fb6pu';
import { dateKey, formatDate, formatTime } from '../../engine/dates.js?v=mx3fb6pu';
import { JOURNEY_COUNT, bandOf, dailyFor } from '../../data/index.js?v=mx3fb6pu';

/**
 * The title as a real mini crossword: CROSS across and WORD down, crossing on the shared O.
 * Letters type themselves in, square by square, and the crossing square lights up gold.
 */
export function logo({ small = false } = {}) {
  // 5 columns × 4 rows: WORD runs down column 2, CROSS runs across row 1
  const cells = new Map();
  'WORD'.split('').forEach((ch, r) => cells.set(`${r},2`, { ch }));
  'CROSS'.split('').forEach((ch, c) => cells.set(`1,${c}`, { ch }));
  cells.get('0,2').num = 1;
  cells.get('1,0').num = 2;
  cells.get('1,2').key = true;
  const order = ['1,0', '1,1', '0,2', '1,2', '1,3', '1,4', '2,2', '3,2']; // typing order
  const grid = h('div', { class: 'cw-logo-grid', 'aria-hidden': 'true' });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    const k = `${r},${c}`, cell = cells.get(k);
    if (!cell) { grid.append(h('span', { class: 'cw-logo-gap' })); continue; }
    grid.append(h('span', { class: `cw-logo-cell${cell.key ? ' is-key' : ''}`, style: { '--i': order.indexOf(k) } },
      cell.num ? h('i', {}, cell.num) : null, h('b', {}, cell.ch)));
  }
  return h('div', { class: `cw-logo${small ? ' is-small' : ''}` }, h('h1', { class: 'cw-sr' }, 'Crossword'), grid);
}

/** A tiny crossword picture for the Daily card (drawn from today's real grid). */
function miniGrid(p) {
  const box = h('div', { class: 'cw-mini', style: { '--cols': p.width } });
  for (const row of p.grid) for (const ch of row) box.append(h('i', { class: ch === '#' ? 'is-block' : '' }));
  return box;
}

export function HomeScreen(app) {
  const st = app.storage;
  const today = dateKey();
  const done = st.daily(today);
  const prog = st.progress(`daily:${today}`);
  const streak = st.streak(today);

  const status = done ? 'done' : prog ? 'progress' : 'new';
  const pct = prog && prog.fills ? Math.round(100 * (prog.fills.replace(/[#.]/g, '').length / Math.max(1, prog.fills.replace(/#/g, '').length))) : 0;
  const statusText = { new: 'New puzzle today', progress: `In progress · ${pct}%`, done: `Solved in ${formatTime(done ? done.time : 0)}` }[status];

  const thumb = h('div', { class: 'cw-hero-thumb', html: ICONS.calendar });
  const meta = h('small', { class: 'cw-daily-status' }, statusText);
  const hero = h('div', { class: `cw-hero cw-card--daily is-${status}` },
    h('div', { class: 'cw-hero-info' },
      thumb,
      h('div', { class: 'cw-hero-text' },
        h('span', {}, 'Daily Crossword'),
        h('b', {}, formatDate(today, { weekday: 'long', day: 'numeric', month: 'short' })),
        meta),
      streak ? h('span', { class: 'cw-streak', title: 'Daily streak', 'aria-label': `${streak} day streak`, html: `${ICONS.flame}<b>${streak}</b>` }) : null),
    h('button', { class: `cw-btn cw-play-btn ${done ? 'cw-btn--sky' : 'cw-btn--primary'} cw-btn--block`, type: 'button', onclick: () => app.openDaily() },
      h('span', {}, done ? 'View' : prog ? 'Continue' : 'Play'), h('span', { html: done ? ICONS.eye : ICONS.play })));
  dailyFor(today).then((p) => {
    thumb.replaceChildren(miniGrid(p));
    meta.textContent = p.theme && status !== 'done' ? `${statusText} · ${p.theme}` : statusText;
  }).catch(() => {});

  const cur = st.currentLevel(JOURNEY_COUNT);
  const solvedN = st.journeyCount();
  const allDone = solvedN >= JOURNEY_COUNT;
  const tile = (kind, title, stat, icon, onclick) => h('button', { class: `cw-mode cw-mode--${kind}`, type: 'button', onclick },
    h('span', { class: 'cw-mode-badge', html: icon }),
    h('b', { class: 'cw-mode-title' }, title),
    h('small', { class: 'cw-mode-stat' }, stat),
    h('span', { class: 'cw-mode-go', html: ICONS.next }));
  const modes = h('div', { class: 'cw-mode-list' },
    tile('journey', 'Journey', allDone ? `${JOURNEY_COUNT}/${JOURNEY_COUNT} done` : `Level ${cur} · ${bandOf(cur).name}`, ICONS.map,
      () => (allDone ? app.show('journey') : app.openLevel(cur))),
    tile('levels', 'All levels', `${solvedN}/${JOURNEY_COUNT}`, ICONS.list, () => app.show('journey')),
    tile('stats', 'Statistics', `${st.stats().solved} solved`, ICONS.stats, () => app.show('stats')));

  const top = h('div', { class: 'cw-home-top' },
    h('button', { class: 'cw-icon-btn', type: 'button', 'aria-label': 'How to play', html: ICONS.help, onclick: () => app.howTo() }),
    h('button', { class: 'cw-icon-btn', type: 'button', 'aria-label': 'Settings', html: ICONS.gear, onclick: () => app.settings() }));

  const scene = h('div', { class: 'cw-scene cw-scene--home', 'aria-hidden': 'true', html: homeScene() });
  const el = h('section', { class: 'cw-screen cw-home' }, scene, top,
    h('div', { class: 'cw-home-body' }, h('div', { class: 'cw-logo-wrap' }, logo(), h('p', { class: 'cw-tagline' }, 'A fresh puzzle every day.')), hero, modes));
  return { el };
}
