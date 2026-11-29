// Persistence. Everything lives under one localStorage key prefixed "patchwork_".
// No other key is ever read or written.

export const PREFIX = 'patchwork_';
export const SAVE_KEY = PREFIX + 'save_v1';

function defaults() {
  return {
    v: 1,
    levels: {},            // id -> best stars (1-3)
    endless: { best: 0, bestCombo: 0, lines: 0, games: 0 },
    daily: {},             // dateKey -> { score, lines, done }
    art: {},               // artId -> true (fully unlocked)
    artHalf: {},           // artId -> true (first half stitched)
    quiltLines: 0,         // lifetime Endless/Daily lines (stat)
    quiltMask: '',         // revealed patches of the Endless Quilt ('' = none)
    artMask: {},           // artId -> mask saved after the first of its two levels
    settings: { sound: true, haptics: true, theme: 'blip' },
    login: { last: null, streak: 0, tokens: 1 }, // tokens = free undos
    monetization: { removeAds: false, levelsSinceAd: 0, lastAdAt: 0 },
    seenIntro: false,
  };
}

function merge(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (!(k in saved)) continue;
    const b = base[k], s = saved[k];
    if (b && typeof b === 'object' && !Array.isArray(b)) base[k] = merge(b, s);
    else if (typeof s === typeof b || b === null) base[k] = s;
  }
  // keep dynamic maps (levels, art, daily) entries
  return base;
}

export function createStorage(backend = safeLocalStorage()) {
  let data = defaults();
  try {
    const raw = backend && backend.getItem(SAVE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      data = merge(defaults(), saved);
      for (const map of ['levels', 'daily', 'art', 'artHalf', 'artMask']) if (saved[map] && typeof saved[map] === 'object') data[map] = saved[map];
    }
  } catch (e) {
    console.warn('[patchwork] could not read save, starting fresh', e);
    data = defaults();
  }

  const save = () => {
    try { backend && backend.setItem(SAVE_KEY, JSON.stringify(data)); }
    catch (e) { console.warn('[patchwork] could not save', e); }
  };

  const api = {
    get data() { return data; },
    save,
    starsFor: (id) => data.levels[id] || 0,
    totalStars: () => Object.values(data.levels).reduce((a, b) => a + b, 0),
    completedCount: () => Object.keys(data.levels).length,
    unlockedLevel() {
      let n = 1;
      while (data.levels[n]) n++;
      return Math.min(n, 60);
    },
    isUnlocked(id) { return id === 1 || !!data.levels[id - 1] || !!data.levels[id]; },
    completeLevel(id, stars) {
      const prev = data.levels[id] || 0;
      const isNew = !prev;
      data.levels[id] = Math.max(prev, stars);
      save();
      return { isNew, improved: stars > prev };
    },
    recordEndless({ score, bestStreak, lines, countGame = true }) {
      const e = data.endless;
      const isBest = score > e.best;
      e.best = Math.max(e.best, score);
      e.bestCombo = Math.max(e.bestCombo, bestStreak);
      e.lines += lines;
      if (countGame) e.games += 1;
      save();
      return { isBest };
    },
    addQuiltLines(n) { data.quiltLines += n; save(); },
    recordDaily(key, { score, lines }) {
      const prev = data.daily[key];
      const isBest = !prev || score > prev.score;
      if (isBest) data.daily[key] = { score, lines, done: true };
      // keep the last 40 days only
      const keys = Object.keys(data.daily).sort();
      while (keys.length > 40) delete data.daily[keys.shift()];
      save();
      return { isBest, best: data.daily[key].score };
    },
    dailyBest: (key) => data.daily[key]?.score ?? null,
    unlockArt(id) { const isNew = !data.art[id]; data.art[id] = true; data.artHalf[id] = true; save(); return isNew; },
    halfArt(id, mask) { data.artHalf[id] = true; if (mask) data.artMask[id] = mask; save(); },
    artMaskFor: (id) => data.artMask[id] || null,
    setQuiltMask(m) { data.quiltMask = m; save(); },
    isArtUnlocked: (id) => !!data.art[id],
    isArtHalf: (id) => !!data.artHalf[id],
    artCount: () => Object.keys(data.art).length,
    setSetting(k, v) { data.settings[k] = v; save(); },
    // Daily login reward: one free undo token per new day (max 3 stored).
    checkLogin(today) {
      const l = data.login;
      if (l.last === today) return null;
      const y = new Date(today + 'T12:00:00'); y.setDate(y.getDate() - 1);
      const yKey = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      l.streak = l.last === yKey ? l.streak + 1 : 1;
      l.last = today;
      const before = l.tokens;
      l.tokens = Math.min(3, l.tokens + 1);
      save();
      return { streak: l.streak, gained: l.tokens - before };
    },
    useToken() { if (data.login.tokens > 0) { data.login.tokens--; save(); return true; } return false; },
    reset() { data = defaults(); save(); },
  };
  return api;
}

function safeLocalStorage() {
  try {
    const ls = globalThis.localStorage;
    const probe = PREFIX + 'probe';
    ls.setItem(probe, '1'); ls.removeItem(probe);
    return ls;
  } catch { return null; }
}
