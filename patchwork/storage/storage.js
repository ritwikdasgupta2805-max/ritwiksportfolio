// Persistence. Everything lives under keys prefixed "patchwork_"; no other key is touched.

export const PREFIX = 'patchwork_';
export const SAVE_KEY = PREFIX + 'save_v2';
const OLD_KEY = PREFIX + 'save_v1'; // first PATCHWORK build (different levels)

function defaults() {
  return {
    v: 2,
    levels: {},            // id -> best stars (1-3)
    endless: { best: 0, bestCombo: 0, lines: 0, games: 0, bestStage: 0 },
    daily: {},             // dateKey -> { score, moves, stars, done }
    settings: { sound: true, haptics: true },
    login: { last: null, streak: 0, tokens: 1 }, // tokens = free undos
    monetization: { removeAds: false, levelsSinceAd: 0, lastAdAt: 0 },
    seenWorlds: 1,         // worlds whose unlock has been celebrated
    tips: { dots: 0, play: 0, bomb: 0, stone: 0, ice: 0, colorline: 0, seq: 0 }, // one-time explanations already shown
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
  return base;
}

export function createStorage(backend = safeLocalStorage()) {
  let data = defaults();
  try {
    const raw = backend && backend.getItem(SAVE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      data = merge(defaults(), saved);
      for (const map of ['levels', 'daily']) if (saved[map] && typeof saved[map] === 'object') data[map] = saved[map];
    } else {
      // carry preferences over from the first build; its level progress no longer applies
      const old = backend && backend.getItem(OLD_KEY);
      if (old) {
        const o = JSON.parse(old);
        if (o.settings) { data.settings.sound = o.settings.sound !== false; data.settings.haptics = o.settings.haptics !== false; }
        if (o.login) data.login = merge(data.login, o.login);
        backend.removeItem(OLD_KEY);
      }
    }
  } catch (e) {
    console.warn('[patchwork] could not read save, starting fresh', e);
    data = defaults();
  }

  const save = () => {
    try { backend && backend.setItem(SAVE_KEY, JSON.stringify(data)); }
    catch (e) { console.warn('[patchwork] could not save', e); }
  };

  return {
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
    worldUnlocked(w) { return w === 0 || !!data.levels[w * 12]; },
    completeLevel(id, stars) {
      const prev = data.levels[id] || 0;
      data.levels[id] = Math.max(prev, stars);
      save();
      return { isNew: !prev, improved: stars > prev };
    },
    recordEndless({ score, bestStreak, lines, stage = 0, countGame = true }) {
      const e = data.endless;
      const isBest = score > e.best;
      e.best = Math.max(e.best, score);
      e.bestCombo = Math.max(e.bestCombo, bestStreak);
      e.bestStage = Math.max(e.bestStage || 0, stage);
      e.lines += lines;
      if (countGame) e.games += 1;
      save();
      return { isBest };
    },
    recordDaily(key, { score, moves, stars, done }) {
      const prev = data.daily[key];
      const better = !prev || (done && !prev.done) || (done === prev.done && score > prev.score);
      if (better) data.daily[key] = { score, moves, stars, done };
      const keys = Object.keys(data.daily).sort();
      while (keys.length > 40) delete data.daily[keys.shift()];
      save();
      return { isBest: better, best: data.daily[key] };
    },
    daily: (key) => data.daily[key] || null,
    setSetting(k, v) { data.settings[k] = v; save(); },
    // Daily login reward: one free undo per new day (max 3 stored).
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
}

function safeLocalStorage() {
  try {
    const ls = globalThis.localStorage;
    const probe = PREFIX + 'probe';
    ls.setItem(probe, '1'); ls.removeItem(probe);
    return ls;
  } catch { return null; }
}
