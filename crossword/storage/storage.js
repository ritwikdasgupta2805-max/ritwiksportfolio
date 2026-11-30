// Persistence. Everything lives in one localStorage record under the "crossword_" prefix, so it can't
// collide with GRID POP ("patchwork_"), KAGE or anything else on the site. If storage is blocked
// (private mode, disabled cookies) the game still runs from memory and says progress won't be kept.
import { currentStreak, bestStreak, dayNumber } from '../engine/dates.js?v=mx3f72fk';

export const PREFIX = 'crossword_';
export const SAVE_KEY = PREFIX + 'save_v1';

function defaults() {
  return {
    v: 1,
    settings: { sound: true, reduceMotion: null }, // null = follow the system setting
    daily: {},      // "YYYY-MM-DD" -> { id, time, hints, at }   permanent completion history
    journey: {},    // level -> { time, hints, at }              first completion of each level
    progress: {},   // slot -> saved game state; slots: "daily:<date>", "journey:<n>", "replay:<n>"
    stats: { solved: 0, solveTime: 0, playTime: 0, hintsUsed: 0, replays: 0 },
    seenHelp: false,
  };
}

function mergeInto(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (!(k in saved)) continue;
    const b = base[k], s = saved[k];
    if (b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).length) base[k] = mergeInto(b, s);
    else if (b && typeof b === 'object' && s && typeof s === 'object') base[k] = s;
    else if (typeof s === typeof b || b === null) base[k] = s;
  }
  return base;
}

export function safeLocalStorage() {
  try {
    const ls = globalThis.localStorage;
    const probe = PREFIX + 'probe';
    ls.setItem(probe, '1'); ls.removeItem(probe);
    return ls;
  } catch { return null; }
}

export function createStorage(backend = safeLocalStorage(), { today } = {}) {
  let data = defaults();
  const persistent = !!backend;
  try {
    const raw = backend && backend.getItem(SAVE_KEY);
    if (raw) data = mergeInto(defaults(), JSON.parse(raw));
  } catch (e) {
    console.warn('[crossword] could not read saved progress, starting fresh', e);
    data = defaults();
  }

  // tidy: unfinished dailies from more than a week ago can never be finished on their date
  if (today) {
    const t = dayNumber(today);
    for (const slot of Object.keys(data.progress)) {
      if (slot.startsWith('daily:') && t - dayNumber(slot.slice(6)) > 7) delete data.progress[slot];
    }
  }

  let timer = null;
  const write = () => {
    timer = null;
    if (!backend) return;
    try { backend.setItem(SAVE_KEY, JSON.stringify(data)); }
    catch (e) { console.warn('[crossword] could not save', e); }
  };
  const save = () => { if (timer) clearTimeout(timer); timer = null; write(); };
  const saveSoon = () => { if (!timer) timer = setTimeout(write, 250); };

  const api = {
    get data() { return data; },
    persistent,
    save,
    flush: () => { if (timer) save(); },

    // settings
    setSetting(k, v) { data.settings[k] = v; save(); },

    // progress slots
    progress: (slot) => data.progress[slot] || null,
    saveProgress(slot, id, state, { now = false } = {}) {
      data.progress[slot] = { id, ...state, updated: Date.now() };
      now ? save() : saveSoon();
    },
    clearProgress(slot) { delete data.progress[slot]; save(); },
    addPlayTime(sec) { data.stats.playTime += sec; saveSoon(); },

    // daily
    daily: (key) => data.daily[key] || null,
    dailyDone: (key) => !!data.daily[key],
    completeDaily(key, { id, time, hints }) {
      if (data.daily[key]) return { first: false };
      data.daily[key] = { id, time: Math.round(time), hints, at: Date.now() };
      tally(time, hints);
      save();
      return { first: true };
    },
    streak: (today) => currentStreak(Object.keys(data.daily), today),
    bestStreak: () => bestStreak(Object.keys(data.daily)),
    dailyCount: () => Object.keys(data.daily).length,

    // journey
    levelDone: (n) => !!data.journey[n],
    journeyCount: () => Object.keys(data.journey).length,
    /** The furthest level the player may play (first unsolved one). */
    currentLevel(total) {
      let n = 1;
      while (data.journey[n] && n < total) n++;
      return n;
    },
    isUnlocked(n) { return n === 1 || !!data.journey[n - 1] || !!data.journey[n]; },
    completeLevel(n, { time, hints, replay }) {
      const first = !data.journey[n];
      if (first) data.journey[n] = { time: Math.round(time), hints, at: Date.now() };
      else if (time < data.journey[n].time) data.journey[n].time = Math.round(time);
      if (replay && !first) data.stats.replays++;
      tally(time, hints);
      save();
      return { first };
    },

    stats() {
      const s = data.stats;
      return { ...s, avgTime: s.solved ? s.solveTime / s.solved : 0 };
    },
    reset() { data = defaults(); save(); },
  };

  function tally(time, hints) {
    data.stats.solved++;
    data.stats.solveTime += Math.round(time);
    data.stats.hintsUsed += hints;
  }

  return api;
}
