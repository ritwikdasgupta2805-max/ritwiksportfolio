import { h } from '../dom.js?v=mx383a3k';
import { ICONS } from '../icons.js?v=mx383a3k';
import { addDays, dateKey, formatTime, formatDate } from '../../engine/dates.js?v=mx383a3k';
import { JOURNEY_COUNT } from '../../data/index.js?v=mx383a3k';
import { worldScenery } from '../scenery.js?v=mx383a3k';

export function StatsScreen(app) {
  const st = app.storage;
  const s = st.stats();
  const today = dateKey();

  const tile = (value, label, accent = '') => h('div', { class: `cw-stat ${accent}` }, h('b', {}, value), h('span', {}, label));
  const hours = (sec) => (sec >= 3600 ? `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m` : `${Math.floor(sec / 60)}m`);

  // the last 14 days of the daily
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const strip = h('div', { class: 'cw-week' }, ...days.map((k) => {
    const done = st.dailyDone(k);
    const [y, m, d] = k.split('-').map(Number);
    const wd = new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'narrow' });
    return h('div', { class: `cw-day${done ? ' is-done' : ''}${k === today ? ' is-today' : ''}`, title: formatDate(k), 'aria-label': `${formatDate(k)}: ${done ? 'solved' : 'not solved'}` },
      h('span', {}, wd), h('i', { html: done ? ICONS.check : '' }));
  }));

  const el = h('section', { class: 'cw-screen cw-stats' },
    h('div', { class: 'cw-scene', 'aria-hidden': 'true', html: worldScenery({ id: 'ocean' }, 900) }),
    h('header', { class: 'cw-bar' },
      h('button', { class: 'cw-icon-btn', type: 'button', 'aria-label': 'Back', html: ICONS.back, onclick: () => app.back() }),
      h('h1', { class: 'cw-bar-title' }, 'Statistics'),
      h('span', { class: 'cw-icon-spacer' })),
    h('div', { class: 'cw-stats-body' },
      h('div', { class: 'cw-streak-hero' },
        h('span', { class: 'cw-streak-flame', html: ICONS.flame }),
        h('div', {}, h('b', {}, st.streak(today)), h('span', {}, 'day streak')),
        h('div', { class: 'cw-streak-best' }, h('b', {}, st.bestStreak()), h('span', {}, 'best'))),
      strip,
      h('div', { class: 'cw-stat-grid' },
        tile(s.solved, 'Puzzles solved', 'is-lime'),
        tile(st.dailyCount(), 'Daily puzzles'),
        tile(`${st.journeyCount()}/${JOURNEY_COUNT}`, 'Journey levels', 'is-cyan'),
        tile(s.solved ? formatTime(s.avgTime) : '–', 'Average time'),
        tile(hours(s.playTime), 'Time played'),
        tile(s.hintsUsed, 'Hints used', 'is-coral')),
      st.persistent ? null : h('p', { class: 'cw-note' }, 'This browser is blocking storage, so progress will be lost when the page closes.')));
  return { el };
}
