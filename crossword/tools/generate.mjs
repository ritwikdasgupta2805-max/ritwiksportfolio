// Builds the bundled puzzle library from the curated, hand-clued word list in tools/words/.
// Runs at authoring time only; the game never generates puzzles at runtime.
//
//   node crossword/tools/generate.mjs            # writes data/daily.js and data/journey.js
//
// Output is deterministic (seeded), so re-running produces the same library unless the word
// list or the specs change. Every puzzle is validated before it is written.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveRuns } from '../engine/puzzle.js';
import { validatePuzzle, validateLibrary } from '../engine/validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS_DIR = join(root, 'tools', 'words');
export const DAILY_COUNT = 371; // 53 weeks: multiple of 7, so a date's weekday always matches its puzzle's

// ───────── word list ─────────
const CATEGORY = { everyday: 'Everyday', nature: 'Nature', food: 'Food', science: 'Science', geography: 'Geography', culture: 'Culture', language: 'Wordplay' };
export function loadWords() {
  const dict = new Map();
  for (const file of readdirSync(WORDS_DIR).filter((f) => f.endsWith('.txt')).sort()) {
    const cat = CATEGORY[file.replace('.txt', '')] || 'Everyday';
    for (const line of readFileSync(join(WORDS_DIR, file), 'utf8').split('\n')) {
      const s = line.trim();
      if (!s || s.startsWith('#')) continue;
      const [word, tier, easy, hard] = s.split('|').map((x) => x && x.trim());
      if (!/^[A-Z]{3,}$/.test(word) || !easy) throw new Error(`bad word line: ${s}`);
      const d = dict.get(word) || { word, tier: 9, easy: [], hard: [], cats: new Set() };
      d.tier = Math.min(d.tier, +tier || 2);
      if (!d.easy.includes(easy)) d.easy.push(easy);
      if (hard && !d.hard.includes(hard)) d.hard.push(hard);
      d.cats.add(cat);
      dict.set(word, d);
    }
  }
  return dict;
}

// ───────── seeded rng ─────────
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────── pattern index ─────────
function buildIndex(words) {
  const byLen = new Map(), pos = new Map();
  words.forEach((w, i) => {
    if (!byLen.has(w.length)) byLen.set(w.length, []);
    byLen.get(w.length).push(i);
    for (let j = 0; j < w.length; j++) {
      const k = `${w.length}:${j}:${w[j]}`;
      if (!pos.has(k)) pos.set(k, []);
      pos.get(k).push(i);
    }
  });
  return {
    match(pattern) { // pattern: array of letter or ''
      const L = pattern.length;
      let best = null;
      const fixed = [];
      pattern.forEach((ch, j) => { if (ch) fixed.push([j, ch]); });
      for (const [j, ch] of fixed) {
        const list = pos.get(`${L}:${j}:${ch}`) || [];
        if (!best || list.length < best.length) best = list;
      }
      if (!best) return byLen.get(L) || [];
      return best.filter((i) => fixed.every(([j, ch]) => words[i][j] === ch));
    },
  };
}

// ───────── one grid ─────────
function buildGrid(spec, pool, index, rng, usage) {
  const { w, h } = spec;
  const g = Array(w * h).fill('');
  const own = { A: new Uint8Array(w * h), D: new Uint8Array(w * h) };
  const placed = [];
  const used = new Set();
  const at = (r, c) => (r < 0 || c < 0 || r >= h || c >= w ? '' : g[r * w + c]);

  const place = (word, d, r, c) => {
    for (let j = 0; j < word.length; j++) {
      const rr = d === 'D' ? r + j : r, cc = d === 'A' ? c + j : c;
      g[rr * w + cc] = word[j];
      own[d][rr * w + cc] = 1;
    }
    placed.push({ word, d, r, c });
    used.add(word);
  };

  const wordScore = (i) => {
    const e = pool[i];
    let s = rng() * 2.2 - (usage.get(e.word) || 0) * 0.9 - Math.max(0, e.tier - spec.prefTier) * 1.2;
    if (spec.theme && e.cats.has(spec.theme)) s += spec.themeWeight;
    return s;
  };

  // seed word: a long across (or down) entry
  const seedDir = rng() < 0.5 ? 'A' : 'D';
  const lineLen = seedDir === 'A' ? w : h;
  const seedLen = Math.max(3, Math.min(lineLen, spec.maxLen, Math.round(lineLen * (0.7 + rng() * 0.3))));
  const seeds = index.match(Array(seedLen).fill(''));
  if (!seeds.length) return null;
  const seedIdx = seeds.map((i) => [i, wordScore(i)]).sort((a, b) => b[1] - a[1])[0][0];
  const across = seedDir === 'A';
  const line = Math.floor((across ? h : w) * (0.25 + rng() * 0.5));
  const off = Math.floor(rng() * (lineLen - seedLen + 1));
  place(pool[seedIdx].word, seedDir, across ? line : off, across ? off : line);

  while (placed.length < spec.maxWords) {
    const cands = [];
    for (const d of ['A', 'D']) {
      const lines = d === 'A' ? h : w, len = d === 'A' ? w : h;
      for (let ln = 0; ln < lines; ln++) {
        for (let s = 0; s < len; s++) {
          const cell = (j) => (d === 'A' ? [ln, s + j] : [s + j, ln]);
          const [br, bc] = cell(-1);
          if (at(br, bc)) continue;
          for (let L = spec.minLen; L <= Math.min(spec.maxLen, len - s); L++) {
            const [ar, ac] = cell(L);
            if (at(ar, ac)) continue;
            const pattern = [];
            let filled = 0, ok = true;
            for (let j = 0; j < L && ok; j++) {
              const [r, c] = cell(j), i = r * w + c, ch = g[i];
              pattern.push(ch);
              if (ch) { filled++; if (own[d][i]) ok = false; }
              else {
                // a new letter may not touch letters beside it (that would create an unclued word)
                const side = d === 'A' ? [[r - 1, c], [r + 1, c]] : [[r, c - 1], [r, c + 1]];
                if (side.some(([sr, sc]) => at(sr, sc))) ok = false;
              }
            }
            if (!ok || !filled || filled === L) continue;
            const matches = index.match(pattern).filter((i) => !used.has(pool[i].word));
            if (!matches.length) continue;
            // best few words for this slot
            const scored = matches.map((i) => [i, wordScore(i)]).sort((a, b) => b[1] - a[1]).slice(0, 2);
            for (const [i, ws] of scored) {
              const [r0, c0] = cell(0);
              cands.push({ i, d, r: r0, c: c0, score: ws + filled * spec.crossWeight + L * spec.lenWeight + (filled > 1 ? 1.5 : 0) });
            }
          }
        }
      }
    }
    if (!cands.length) break;
    cands.sort((a, b) => b.score - a.score);
    const pick = cands[Math.floor(rng() * Math.min(3, cands.length))];
    place(pool[pick.i].word, pick.d, pick.r, pick.c);
  }

  // crop to the letters' bounding box
  let r0 = h, r1 = -1, c0 = w, c1 = -1;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (g[r * w + c]) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); }
  const grid = [];
  for (let r = r0; r <= r1; r++) {
    let row = '';
    for (let c = c0; c <= c1; c++) row += g[r * w + c] || '#';
    grid.push(row);
  }
  return { grid, words: placed.map((p) => p.word) };
}

function density(grid) {
  const all = grid.join('');
  return (all.length - all.split('#').length + 1) / all.length;
}

// ───────── one puzzle ─────────
export function makePuzzle(id, spec, dict, rng, usage) {
  const pool = [...dict.values()].filter((e) => e.tier <= spec.maxTier && e.word.length <= Math.max(spec.w, spec.h));
  const index = buildIndex(pool.map((e) => e.word));
  let best = null;
  for (let attempt = 0; attempt < spec.attempts; attempt++) {
    const res = buildGrid(spec, pool, index, rng, usage);
    if (!res) continue;
    const gh = res.grid.length, gw = res.grid[0].length;
    if (gw < spec.w - spec.slack || gh < spec.h - spec.slack) continue;
    const n = res.words.length;
    if (n < spec.minWords) continue;
    const dens = density(res.grid);
    const runs = deriveRuns(res.grid);
    const crossings = runs.reduce((a, r) => a + r.len, 0) - (res.grid.join('').replace(/#/g, '').length);
    const reuse = res.words.reduce((a, wd) => a + (usage.get(wd) || 0), 0) / n;
    const score = dens * 12 + crossings * 0.35 + n * 0.25 - reuse * 0.8 + (gw === spec.w && gh === spec.h ? 1 : 0);
    if (!best || score > best.score) best = { ...res, score, dens };
  }
  if (!best) return null;
  if (best.dens < spec.minDensity) return null;

  // clue every run
  const runs = deriveRuns(best.grid);
  const usedClues = new Set();
  const entries = runs.map((run) => {
    const e = dict.get(run.word);
    const wantHard = rng() < spec.hardClues && e.hard.length;
    const pref = wantHard ? e.hard : e.easy;
    const fallback = wantHard ? e.easy : e.hard;
    const options = [...pref, ...fallback].filter((c) => !usedClues.has(c));
    const clue = options[Math.floor(rng() * Math.min(pref.length || 1, options.length))] || options[0];
    usedClues.add(clue);
    return { n: run.n, d: run.d, r: run.r, c: run.c, a: run.word, clue };
  });
  for (const e of entries) usage.set(e.a, (usage.get(e.a) || 0) + 1);

  // theme label only when the puzzle really leans that way
  let theme;
  if (spec.theme) {
    const share = entries.filter((e) => dict.get(e.a).cats.has(spec.theme)).length / entries.length;
    if (share >= 0.5) theme = spec.theme;
  }
  const p = { id, difficulty: spec.difficulty, ...(theme ? { theme } : {}), width: best.grid[0].length, height: best.grid.length, grid: best.grid, entries };
  const errs = validatePuzzle(p);
  if (errs.length) throw new Error(`generated an invalid puzzle:\n${errs.join('\n')}`);
  return p;
}

// ───────── specs ─────────
const BASE = { attempts: 40, slack: 0, minLen: 3, crossWeight: 3, lenWeight: 0.35, prefTier: 1, theme: null, themeWeight: 0 };
const TIERS = {
  beginner: { difficulty: 'beginner', w: 5, h: 5, maxTier: 1, prefTier: 1, minWords: 4, maxWords: 7, maxLen: 5, minDensity: 0.5, hardClues: 0 },
  easy: { difficulty: 'easy', w: 6, h: 6, maxTier: 2, prefTier: 1, minWords: 6, maxWords: 9, maxLen: 6, minDensity: 0.5, hardClues: 0.1 },
  medium: { difficulty: 'medium', w: 7, h: 7, maxTier: 2, prefTier: 1, minWords: 8, maxWords: 12, maxLen: 7, minDensity: 0.5, hardClues: 0.35 },
  'medium-hard': { difficulty: 'medium-hard', w: 8, h: 8, maxTier: 3, prefTier: 2, minWords: 10, maxWords: 15, maxLen: 8, minDensity: 0.5, hardClues: 0.6, lenWeight: 0.6 },
  hard: { difficulty: 'hard', w: 9, h: 9, maxTier: 3, prefTier: 2, minWords: 12, maxWords: 18, maxLen: 9, minDensity: 0.5, hardClues: 0.8, lenWeight: 0.7 },
  expert: { difficulty: 'expert', w: 10, h: 10, maxTier: 3, prefTier: 3, minWords: 14, maxWords: 26, maxLen: 10, minDensity: 0.44, attempts: 60, hardClues: 0.95, lenWeight: 0.8 },
};

export function journeySpec(level) {
  const band = level <= 15 ? 'beginner' : level <= 35 ? 'easy' : level <= 60 ? 'medium' : level <= 90 ? 'medium-hard' : level <= 120 ? 'hard' : 'expert';
  const s = { ...BASE, ...TIERS[band] };
  if (level <= 5) { s.minWords = 4; s.maxWords = 5; s.minDensity = 0.44; }
  if (level > 135) { s.w = 11; s.h = 11; s.maxLen = 11; s.minWords = 16; s.maxWords = 30; s.minDensity = 0.42; }
  // within a band, ask for a little more each level
  const bandStart = { beginner: 1, easy: 16, medium: 36, 'medium-hard': 61, hard: 91, expert: 121 }[band];
  const t = (level - bandStart) / 30;
  s.hardClues = Math.min(1, s.hardClues + t * 0.2);
  s.crossWeight = 3 + t * 2;
  return s;
}

// Daily: Monday gentlest, weekends biggest; always accessible vocabulary.
const DAILY_BY_WEEKDAY = [ // index 0 = Sunday
  { ...TIERS.hard, maxTier: 2, prefTier: 1, hardClues: 0.5, minWords: 11 },
  { ...TIERS.easy, hardClues: 0.1 },
  { ...TIERS.easy, hardClues: 0.25, minWords: 7 },
  { ...TIERS.medium, hardClues: 0.3 },
  { ...TIERS.medium, hardClues: 0.4 },
  { ...TIERS.medium, hardClues: 0.45, minWords: 9 },
  { ...TIERS['medium-hard'], maxTier: 2, prefTier: 1, hardClues: 0.5 },
];
const THEMES = ['Nature', 'Food', 'Geography', 'Science', 'Culture', 'Wordplay'];
import { DAILY_EPOCH, dayNumber } from '../engine/dates.js';

export function dailySpec(i) {
  const epoch = dayNumber(DAILY_EPOCH) * 864e5;
  const weekday = new Date(epoch + i * 864e5).getUTCDay();
  return { ...BASE, ...DAILY_BY_WEEKDAY[weekday], difficulty: DAILY_BY_WEEKDAY[weekday].difficulty, theme: THEMES[i % THEMES.length], themeWeight: 2.2 };
}

// ───────── write ─────────
function emit(name, list) {
  const body = list.map((p) => '  ' + JSON.stringify(p)).join(',\n');
  return `// GENERATED by tools/generate.mjs from tools/words/. Do not edit by hand; see README.\n` +
    `// ${list.length} puzzles.\nexport const ${name} = [\n${body},\n];\n`;
}

function generateAll() {
  const dict = loadWords();
  const usage = new Map();
  const rng = mulberry32(20261130);
  const build = (id, spec) => {
    for (let tries = 0; tries < 12; tries++) {
      const p = makePuzzle(id, spec, dict, rng, usage);
      if (p) return p;
      spec = { ...spec, minWords: Math.max(3, spec.minWords - 1), minDensity: spec.minDensity - 0.02 };
    }
    throw new Error(`could not build ${id}`);
  };
  const journey = [];
  for (let n = 1; n <= 150; n++) {
    journey.push(build(`j${String(n).padStart(3, '0')}`, journeySpec(n)));
    if (n % 25 === 0) console.log('journey', n);
  }
  const daily = [];
  for (let i = 0; i < DAILY_COUNT; i++) {
    daily.push(build(`d${String(i + 1).padStart(3, '0')}`, dailySpec(i)));
    if ((i + 1) % 50 === 0) console.log('daily', i + 1);
  }
  const errs = validateLibrary({ journey, daily });
  if (errs.length) throw new Error(errs.join('\n'));
  writeFileSync(join(root, 'data', 'journey.js'), emit('JOURNEY', journey));
  writeFileSync(join(root, 'data', 'daily.js'), emit('DAILY', daily));
  console.log(`wrote ${journey.length} journey + ${daily.length} daily puzzles, ${usage.size} distinct answers`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) generateAll();
