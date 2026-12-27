// Puzzle packs. Content is plain data, separate from the engine; the files are bundled with the
// game (and cached for offline play), so no network or API is ever needed to get a puzzle.
// To add packs, see README → "Adding puzzles".
import { dailyIndex } from '../engine/dates.js?v=mx46k5ok';

let dailyP = null, journeyP = null;
export const loadDaily = () => (dailyP ||= import('./daily.js?v=mx46k5ok').then((m) => m.DAILY));
export const loadJourney = () => (journeyP ||= import('./journey.js?v=mx46k5ok').then((m) => m.JOURNEY));

export const JOURNEY_COUNT = 150;

/** The puzzle for a calendar date ("YYYY-MM-DD"). */
export async function dailyFor(key) {
  const list = await loadDaily();
  return list[dailyIndex(key, list.length)];
}

export async function journeyLevel(n) {
  const list = await loadJourney();
  return list[n - 1] || null;
}

export const BANDS = [
  { name: 'Beginner', from: 1, to: 15 },
  { name: 'Easy', from: 16, to: 35 },
  { name: 'Medium', from: 36, to: 60 },
  { name: 'Tricky', from: 61, to: 90 },
  { name: 'Hard', from: 91, to: 120 },
  { name: 'Expert', from: 121, to: 150 },
];
export const bandOf = (n) => BANDS.find((b) => n >= b.from && n <= b.to) || BANDS[BANDS.length - 1];
