// Calendar logic for the Daily Crossword. Works on local calendar dates ("YYYY-MM-DD"), never
// on time zones, so a given date always maps to the same puzzle on every device.

export const DAILY_EPOCH = '2026-01-01'; // daily.js puzzle 0 belongs to this date

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Whole days since 1970-01-01 for a "YYYY-MM-DD" key (timezone independent). */
export function dayNumber(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 864e5);
}

export function keyFromDayNumber(n) {
  const d = new Date(n * 864e5);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function addDays(key, n) { return keyFromDayNumber(dayNumber(key) + n); }

/** Which library puzzle a date gets. The library length is a multiple of 7, so weekdays stay aligned. */
export function dailyIndex(key, count) {
  const off = dayNumber(key) - dayNumber(DAILY_EPOCH);
  return ((off % count) + count) % count;
}

/**
 * Current streak: consecutive completed days ending today, or ending yesterday if today's puzzle
 * isn't done yet (the streak is still alive until today ends). A missed day resets it to 0.
 */
export function currentStreak(doneKeys, today) {
  const done = new Set(doneKeys);
  let k = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(k)) { n++; k = addDays(k, -1); }
  return n;
}

export function bestStreak(doneKeys) {
  const days = [...new Set(doneKeys)].map(dayNumber).sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    run = prev !== null && d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function formatDate(key, opts = { weekday: 'long', day: 'numeric', month: 'long' }) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', opts);
}

export function formatTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
