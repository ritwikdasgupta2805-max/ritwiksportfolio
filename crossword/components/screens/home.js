import { h } from '../dom.js?v=mx34fsq7';
import { ICONS } from '../icons.js?v=mx34fsq7';
import { dateKey, formatDate, formatTime } from '../../engine/dates.js?v=mx34fsq7';
import { JOURNEY_COUNT, bandOf, dailyFor } from '../../data/index.js?v=mx34fsq7';

/** The CROSS / WORD logo: two words crossing on the shared O, like a tiny crossword. */
export function logo() {
  const tile = (ch, extra = '') => h('span', { class: `cw-logo-tile ${extra}` }, ch);
  const grid = h('div', { class: 'cw-logo-grid', 'aria-hidden': 'true' });
  // 5 columns × 4 rows: WORD runs down column 2, CROSS runs across row 1, sharing the O
  const layout = Array(20).fill(null);
  'WORD'.split('').forEach((ch, r) => { layout[r * 5 + 2] = [ch, r === 1 ? 'is-key' : '']; });
  'CROSS'.split('').forEach((ch, c) => { layout[5 + c] = [ch, c === 2 ? 'is-key' : '']; });
  layout.forEach((v) => grid.append(v ? tile(v[0], v[1]) : h('span', { class: 'cw-logo-gap' })));
  [...grid.children].forEach((t, i) => t.style.setProperty('--i', i));
  return h('div', { class: 'cw-logo' }, h('h1', { class: 'cw-sr' }, 'Crossword'), grid);
}

export function HomeScreen(app) {
  const st = app.storage;
  const today = dateKey();
  const done = st.daily(today);
  const prog = st.progress(`daily:${today}`);
  const streak = st.streak(today);

  // daily card
  const status = done ? 'done' : prog ? 'progress' : 'new';
  const meta = h('span', { class: 'cw-daily-meta' }, ' ');
  const pct = prog && prog.fills ? Math.round(100 * (prog.fills.replace(/[#.]/g, '').length / Math.max(1, prog.fills.replace(/#/g, '').length))) : 0;
  const chip = {
    new: h('span', { class: 'cw-chip cw-chip--new' }, 'New puzzle'),
    progress: h('span', { class: 'cw-chip cw-chip--prog' }, `In progress · ${pct}%`),
    done: h('span', { class: 'cw-chip cw-chip--done', html: `${ICONS.check}<span>Solved in ${formatTime(done ? done.time : 0)}</span>` }),
  }[status];
  const dailyBtn = h('button', { class: `cw-btn ${done ? 'cw-btn--ghost' : 'cw-btn--lime'} cw-btn--block`, type: 'button', onclick: () => app.openDaily() },
    done ? 'View solved puzzle' : prog ? 'Continue' : 'Play', h('span', { html: done ? ICONS.eye : ICONS.play }));
  const daily = h('article', { class: `cw-card cw-card--daily is-${status}` },
    h('div', { class: 'cw-card-head' },
      h('span', { class: 'cw-card-kicker', html: `${ICONS.calendar}<span>Daily Crossword</span>` }),
      streak ? h('span', { class: 'cw-streak', title: 'Daily streak', html: `${ICONS.flame}<b>${streak}</b>` }) : null),
    h('h2', { class: 'cw-card-title' }, formatDate(today)),
    h('div', { class: 'cw-card-row' }, chip, meta),
    dailyBtn);
  dailyFor(today).then((p) => { meta.textContent = `${p.width}×${p.height}${p.theme ? ` · ${p.theme}` : ''}`; }).catch(() => {});

  // journey card
  const cur = st.currentLevel(JOURNEY_COUNT);
  const solvedN = st.journeyCount();
  const allDone = solvedN >= JOURNEY_COUNT;
  const band = bandOf(cur);
  const journey = h('article', { class: 'cw-card cw-card--journey' },
    h('div', { class: 'cw-card-head' },
      h('span', { class: 'cw-card-kicker', html: `${ICONS.path}<span>Journey</span>` }),
      h('button', { class: 'cw-link', type: 'button', onclick: () => app.show('journey') }, 'All levels')),
    h('h2', { class: 'cw-card-title' }, allDone ? 'Journey complete!' : `Level ${cur}`, h('small', {}, allDone ? '' : ` ${band.name}`)),
    h('div', { class: 'cw-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': JOURNEY_COUNT, 'aria-valuenow': solvedN, 'aria-label': 'Journey progress' },
      h('span', { style: { width: `${(100 * solvedN) / JOURNEY_COUNT}%` } })),
    h('p', { class: 'cw-card-note' }, `${solvedN} of ${JOURNEY_COUNT} levels solved`),
    h('button', { class: 'cw-btn cw-btn--blue cw-btn--block', type: 'button', onclick: () => (allDone ? app.show('journey') : app.openLevel(cur)) },
      allDone ? 'Replay levels' : solvedN || st.progress(`journey:${cur}`) ? 'Continue' : 'Start', h('span', { html: ICONS.play })));

  const total = st.stats().solved;
  const foot = h('button', { class: 'cw-home-foot', type: 'button', onclick: () => app.show('stats') },
    h('span', {}, h('b', {}, total), total === 1 ? ' puzzle solved' : ' puzzles solved'),
    h('span', { class: 'cw-dot' }),
    h('span', {}, 'Best streak ', h('b', {}, st.bestStreak())));

  const topBar = h('div', { class: 'cw-home-top' },
    h('button', { class: 'cw-icon-btn cw-icon-btn--glass', type: 'button', 'aria-label': 'Statistics', html: ICONS.stats, onclick: () => app.show('stats') }),
    h('button', { class: 'cw-icon-btn cw-icon-btn--glass', type: 'button', 'aria-label': 'Settings', html: ICONS.gear, onclick: () => app.settings() }));

  const el = h('section', { class: 'cw-screen cw-home' }, topBar,
    h('div', { class: 'cw-home-body' }, logo(), h('p', { class: 'cw-tagline' }, 'A fresh puzzle every day.'), daily, journey, foot));
  return { el };
}
