import { h } from '../dom.js?v=mx46k5ok';
import { LOGO_SVG } from '../logo.js?v=mx46k5ok';
import { ICONS } from '../icons.js?v=mx46k5ok';
import { homeScene } from '../homeScene.js?v=mx46k5ok';
import { dateKey, formatDate, formatTime } from '../../engine/dates.js?v=mx46k5ok';
import { JOURNEY_COUNT, bandOf, dailyFor, journeyLevel } from '../../data/index.js?v=mx46k5ok';

/** The Let's Play Crossword emblem (see components/logo.js). */
export function logo({ small = false } = {}) {
  return h('div', { class: `cw-logo${small ? ' is-small' : ''}` },
    h('h1', { class: 'cw-sr' }, 'Let\'s Play Crossword'),
    h('div', { class: 'cw-logo-badge', 'aria-hidden': 'true', html: LOGO_SVG }));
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

  const cur = st.currentLevel(JOURNEY_COUNT);
  const solvedN = st.journeyCount();
  const allDone = solvedN >= JOURNEY_COUNT;
  const openJourney = () => (allDone ? app.show('journey') : app.openLevel(cur));
  const streakChip = streak ? h('span', { class: 'cw-streak', title: 'Daily streak', 'aria-label': `${streak} day streak`, html: `${ICONS.flame}<b>${streak}</b>` }) : null;
  const dateLabel = formatDate(today, { weekday: 'long', day: 'numeric', month: 'short' });

  // Once today's daily is solved (and the Journey still has levels left),
  // the Journey becomes the hero and the daily drops into the list below.
  const journeyHero = done && !allDone;

  let hero;
  if (journeyHero) {
    const thumb = h('div', { class: 'cw-hero-thumb', html: ICONS.map });
    hero = h('div', { class: 'cw-hero cw-card--journey' },
      h('div', { class: 'cw-hero-info' },
        thumb,
        h('div', { class: 'cw-hero-text' },
          h('span', {}, 'Journey'),
          h('b', {}, `Level ${cur}`),
          h('small', { class: 'cw-journey-status' }, `${bandOf(cur).name} · ${solvedN}/${JOURNEY_COUNT} solved`)),
        streakChip),
      h('button', { class: 'cw-btn cw-play-btn cw-btn--primary cw-btn--block', type: 'button', onclick: openJourney },
        h('span', {}, 'Play'), h('span', { html: ICONS.play })));
    journeyLevel(cur).then((p) => thumb.replaceChildren(miniGrid(p))).catch(() => {});
  } else {
    const thumb = h('div', { class: 'cw-hero-thumb', html: ICONS.calendar });
    const meta = h('small', { class: 'cw-daily-status' }, statusText);
    hero = h('div', { class: `cw-hero cw-card--daily is-${status}` },
      h('div', { class: 'cw-hero-info' },
        thumb,
        h('div', { class: 'cw-hero-text' },
          h('span', {}, 'Daily Crossword'),
          h('b', {}, dateLabel),
          meta),
        streakChip),
      h('button', { class: `cw-btn cw-play-btn ${done ? 'cw-btn--sky' : 'cw-btn--primary'} cw-btn--block`, type: 'button', onclick: () => app.openDaily() },
        h('span', {}, done ? 'View' : prog ? 'Continue' : 'Play'), h('span', { html: done ? ICONS.eye : ICONS.play })));
    dailyFor(today).then((p) => {
      thumb.replaceChildren(miniGrid(p));
      meta.textContent = p.theme && status !== 'done' ? `${statusText} · ${p.theme}` : statusText;
    }).catch(() => {});
  }

  const tile = (kind, title, stat, icon, onclick) => h('button', { class: `cw-mode cw-mode--${kind}`, type: 'button', onclick },
    h('span', { class: 'cw-mode-badge', html: icon }),
    h('b', { class: 'cw-mode-title' }, title),
    h('small', { class: 'cw-mode-stat' }, stat),
    h('span', { class: 'cw-mode-go', html: ICONS.next }));
  const modes = h('div', { class: 'cw-mode-list' },
    journeyHero
      ? tile('daily', 'Daily', `Solved · ${formatTime(done.time)}`, ICONS.calendar, () => app.openDaily())
      : tile('journey', 'Journey', allDone ? `${JOURNEY_COUNT}/${JOURNEY_COUNT} done` : `Level ${cur} · ${bandOf(cur).name}`, ICONS.map, openJourney),
    tile('levels', 'All levels', `${solvedN}/${JOURNEY_COUNT}`, ICONS.list, () => app.show('journey')),
    tile('stats', 'Statistics', `${st.stats().solved} solved`, ICONS.stats, () => app.show('stats')));

  const top = h('div', { class: 'cw-home-top' },
    h('button', { class: 'cw-icon-btn', type: 'button', 'aria-label': 'How to play', html: ICONS.help, onclick: () => app.howTo() }),
    h('button', { class: 'cw-icon-btn', type: 'button', 'aria-label': 'Settings', html: ICONS.gear, onclick: () => app.settings() }));

  const scene = h('div', { class: 'cw-scene cw-scene--home', 'aria-hidden': 'true', html: homeScene() });
  const el = h('section', { class: 'cw-screen cw-home' }, scene, top,
    h('div', { class: 'cw-home-body' }, h('div', { class: 'cw-logo-wrap' }, logo(), h('p', { class: 'cw-tagline' }, 'Daily Puzzles. Play Offline.')), hero, modes));
  return { el };
}
