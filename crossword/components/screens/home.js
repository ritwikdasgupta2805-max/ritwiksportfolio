import { h } from '../dom.js?v=mx3dweri';
import { ICONS } from '../icons.js?v=mx3dweri';
import { worldScenery } from '../scenery.js?v=mx3dweri';
import { dateKey, formatDate, formatTime } from '../../engine/dates.js?v=mx3dweri';
import { JOURNEY_COUNT, bandOf, dailyFor } from '../../data/index.js?v=mx3dweri';

const LOGO_COLORS = ['#FF5E73', '#FFC93A', '#3CCBF0', '#8FDB3A', '#A97CF5', '#FF9B45'];

/** GRID POP-style glossy letter tiles: CROSS over WORD. */
export function logo({ small = false } = {}) {
  let i = 0;
  const word = (w) => h('div', { class: 'cw-logo-word' }, ...w.split('').map((ch) => {
    const k = i++;
    return h('span', { class: 'cw-logo-tile', style: { '--c': LOGO_COLORS[k % LOGO_COLORS.length], '--tilt': `${[-4, 3, -2, 4, -3][k % 5]}deg`, '--i': k } }, ch);
  }));
  return h('div', { class: `cw-logo${small ? ' is-small' : ''}` }, h('h1', { class: 'cw-sr' }, 'Crossword'), h('div', { 'aria-hidden': 'true', class: 'cw-logo-words' }, word('CROSS'), word('WORD')));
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

  const scene = h('div', { class: 'cw-scene', 'aria-hidden': 'true', html: worldScenery({ id: 'garden' }, 900) });
  const el = h('section', { class: 'cw-screen cw-home' }, scene, top,
    h('div', { class: 'cw-home-body' }, h('div', { class: 'cw-logo-wrap' }, logo(), h('p', { class: 'cw-tagline' }, 'A fresh puzzle every day.')), hero, modes));
  return { el };
}
