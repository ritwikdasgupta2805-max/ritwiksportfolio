// Natural-language-style search over products, with no AI service.
// "black small planter" → colour=black, size=small, type=planter (all must match),
// any other words are matched loosely (typos allowed) against every stored attribute.
// To plug in an AI search later, replace parseQuery() – the scoring works on its output.

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9.\s-]/g, ' ').replace(/\s+/g, ' ').trim();
const stem = (w) => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y'
  : w.length > 4 && /(ches|shes|sses|xes)$/.test(w) ? w.slice(0, -2)
  : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;

const TYPES = {
  cup: ['cup', 'teacup', 'chai cup', 'kulhad', 'espresso cup'],
  mug: ['mug', 'coffee mug'],
  planter: ['planter', 'pot', 'plant pot', 'flower pot', 'gamla'],
  'small plate': ['small plate', 'quarter plate', 'side plate', 'dessert plate', 'saucer'],
  'large plate': ['large plate', 'dinner plate', 'full plate', 'big plate'],
  plate: ['plate', 'thali'],
  'serving tray': ['serving tray', 'tray', 'platter', 'serving platter', 'serving dish'],
  vase: ['vase', 'bud vase', 'flower vase'],
  sculpture: ['sculpture', 'figurine', 'statue', 'art piece', 'figure'],
  teapot: ['teapot', 'tea pot', 'kettle'],
  glass: ['glass', 'tumbler'],
  bowl: ['bowl', 'katori', 'serving bowl'],
};
const COLOURS = {
  black: ['black', 'charcoal', 'jet', 'tenmoku', 'matte black', 'ebony'],
  white: ['white', 'off white', 'offwhite', 'ivory', 'cream', 'milky', 'snow', 'chalk'],
  blue: ['blue', 'cobalt', 'navy', 'indigo', 'sky blue', 'azure', 'teal blue'],
  green: ['green', 'celadon', 'sage', 'olive', 'jade', 'emerald', 'mint', 'teal'],
  brown: ['brown', 'chocolate', 'coffee', 'rust', 'amber', 'tan', 'iron', 'caramel', 'umber'],
  red: ['red', 'oxblood', 'maroon', 'crimson', 'copper red'],
  grey: ['grey', 'gray', 'ash', 'slate', 'stone'],
  yellow: ['yellow', 'ochre', 'mustard', 'honey', 'gold'],
  pink: ['pink', 'blush', 'rose'],
  orange: ['orange', 'shino', 'peach'],
  purple: ['purple', 'violet', 'lilac', 'plum'],
  terracotta: ['terracotta', 'terra cotta'],
  beige: ['beige', 'sand', 'oatmeal', 'nude', 'speckled'],
};
const SIZES = {
  small: ['small', 'mini', 'tiny', 'little', 'petite'],
  medium: ['medium', 'mid', 'regular', 'standard'],
  large: ['large', 'big', 'huge', 'xl', 'oversized', 'giant'],
};
const TALL = ['tall', 'high'];
const SHORT = ['short', 'low', 'squat', 'shallow'];
const CLAYS = {
  stoneware: ['stoneware', 'stone ware'],
  porcelain: ['porcelain', 'china'],
  earthenware: ['earthenware', 'earthen'],
  terracotta: ['terracotta', 'terra cotta', 'red clay'],
  raku: ['raku'],
};
const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'with', 'in', 'made', 'using', 'use', 'from', 'for', 'clay', 'ceramic', 'ceramics', 'piece', 'pieces', 'item', 'items', 'show', 'me', 'find', 'all', 'some', 'glazed', 'colour', 'color', 'colored', 'coloured', 'size', 'type', 'that', 'are', 'is']);

// Longest phrase first so "small plate" wins over "small".
function phraseTable(dict) {
  const out = [];
  for (const [key, phrases] of Object.entries(dict)) for (const p of phrases) out.push([norm(p).split(' ').map(stem).join(' '), key]);
  return out.sort((a, b) => b[0].split(' ').length - a[0].split(' ').length || b[0].length - a[0].length);
}
const T_TYPES = phraseTable(TYPES), T_COL = phraseTable(COLOURS), T_SIZE = phraseTable(SIZES), T_CLAY = phraseTable(CLAYS);

export function parseQuery(q) {
  let words = norm(q).split(' ').filter(Boolean).map(stem);
  const found = { type: null, colours: [], colourWords: [], size: null, clay: null, tall: false, short: false, free: [] };
  const take = (table, cb) => {
    for (const [phrase, key] of table) {
      const pw = phrase.split(' ');
      for (let i = 0; i + pw.length <= words.length; i++) {
        if (pw.every((w, j) => words[i + j] === w)) { cb(key, phrase); words.splice(i, pw.length, '\u0000'); i--; }
      }
    }
  };
  // "terracotta" is both a clay and a colour: keep it as either.
  take(T_CLAY, (k) => { found.clay = k; });
  take(T_TYPES, (k) => { found.type ||= k; });
  take(T_SIZE, (k) => { found.size ||= k; });
  take(T_COL, (k, phrase) => { if (!found.colours.includes(k)) found.colours.push(k); found.colourWords.push(phrase); });
  words = words.filter((w) => w !== '\u0000');
  for (const w of words) {
    if (TALL.includes(w)) found.tall = true;
    else if (SHORT.includes(w)) found.short = true;
    else if (!STOP.has(w)) found.free.push(w);
  }
  return found;
}

function lev1(a, b) { // true if edit distance ≤ 1 (fast path)
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
function wordHit(word, hayWords, hayText) {
  if (hayText.includes(word)) return word.length >= 3 ? 1 : 0.6;
  if (word.length >= 4 && hayWords.some((hw) => lev1(word, hw))) return 0.7;
  if (word.length >= 3 && hayWords.some((hw) => hw.startsWith(word))) return 0.8;
  return 0;
}
const typeKeyOf = (name) => {
  const n = stem(norm(name));
  for (const [phrase, key] of T_TYPES) if (n === phrase || n.endsWith(' ' + phrase) || n === key) return key;
  return n;
};
// Colour families a description mentions ("Glossy greenish brown" → green, brown); "assorted" for mixed sets.
export function colourFamilies(text) {
  const out = colourKeysOf(String(text || '').replace(/-/g, ' ').replace(/([a-z]+?)ish\b/gi, '$1'));   // greenish → green, bluish → blue
  if (/\b(assorted|various|multi|mixed|rainbow)\b/i.test(text || '')) out.add('assorted');
  return out;
}
export const COLOUR_FAMILIES = Object.keys(COLOURS);
const colourKeysOf = (text) => { const out = new Set(); const n = ' ' + norm(text).split(' ').map(stem).join(' ') + ' '; for (const [p, k] of T_COL) if (n.includes(' ' + p + ' ')) out.add(k); return out; };
const clayKeyOf = (text) => { const n = ' ' + norm(text) + ' '; for (const [p, k] of T_CLAY) if (n.includes(' ' + p + ' ')) return k; return null; };
const sizeKeyOf = (p) => {
  if (p.size_class) return p.size_class;
  const n = ' ' + norm([p.name, p.size_before, p.size_after].join(' ')) + ' ';
  for (const [ph, k] of T_SIZE) if (n.includes(' ' + ph + ' ')) return k;
  return null;
};

// Prepares a product for repeated searching.
export function indexProduct(p) {
  const text = norm([p.name, p.code, p.product_type, p.colour, p.glaze, p.finish, p.clay_type, p.size_class, p.size_before, p.size_after, p.notes, p.status && p.status.replace(/_/g, ' ')].filter(Boolean).join(' '));
  return {
    p, text, words: text.split(' ').map(stem),
    type: p.product_type ? typeKeyOf(p.product_type) : typeKeyOf(p.name || ''),
    nameType: typeKeyOf(p.name || ''),
    colours: colourKeysOf([p.colour, p.glaze, p.name, p.finish].filter(Boolean).join(' ')),
    clay: clayKeyOf([p.clay_type, p.name].filter(Boolean).join(' ')),
    size: sizeKeyOf(p),
    height: +p.height_cm || 0,
  };
}

// Returns matching products, best first. Structured words must all match; free words rank.
export function searchProducts(indexed, query) {
  const q = parseQuery(query);
  if (!query.trim()) return indexed.map((x) => x.p);
  const rawWords = norm(query).split(' ').filter((w) => !STOP.has(w)).map(stem);
  const heights = indexed.map((x) => x.height).filter(Boolean).sort((a, b) => a - b);
  const median = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
  const out = [];
  for (const x of indexed) {
    let score = 0;
    if (q.type) {
      const t = x.type, nt = x.nameType;
      const ok = t === q.type || nt === q.type || (q.type === 'plate' && /plate/.test(t)) || x.text.includes(q.type);
      if (!ok) continue; score += 5;
    }
    if (q.colours.length) {
      const hit = q.colours.filter((c) => x.colours.has(c) || (c === 'terracotta' && x.clay === 'terracotta'));
      if (!hit.length) continue; score += 4 * hit.length;
    }
    if (q.clay) {
      if (x.clay !== q.clay && !(q.clay === 'terracotta' && x.colours.has('terracotta'))) continue; score += 4;
    }
    if (q.size) {
      if (x.size && x.size !== q.size) continue;
      score += x.size === q.size ? 3 : 0.5; // unknown size still shows, lower
    }
    if (q.tall) { if (median && x.height && x.height < median) continue; score += x.height ? 1 + x.height / 100 : 0.2; }
    if (q.short) { if (median && x.height && x.height > median) continue; score += 1; }
    // Exact words the person typed count extra, so "celadon" ranks a celadon vase above any green piece.
    for (const w of rawWords) if (w.length > 2 && x.words.includes(w)) score += 3;
    let freeHits = 0;
    for (const w of q.free) { const s = wordHit(w, x.words, x.text); if (s) { freeHits++; score += 2 * s; } }
    if (q.free.length && !freeHits) continue;
    if (q.free.length > 1 && freeHits < Math.ceil(q.free.length / 2)) continue;
    out.push([score, x.p]);
  }
  return out.sort((a, b) => b[0] - a[0]).map((r) => r[1]);
}

export function describeQuery(query) {
  const q = parseQuery(query);
  const bits = [];
  if (q.size) bits.push(q.size);
  if (q.tall) bits.push('tall');
  if (q.colourWords.length) bits.push(q.colourWords.join(' or '));
  if (q.clay) bits.push(q.clay + ' clay');
  if (q.type) bits.push(q.type);
  if (q.free.length) bits.push(`“${q.free.join(' ')}”`);
  return bits.join(', ');
}

// Simple fuzzy text filter for lists (clients, projects, ledger).
export function textMatch(query, ...fields) {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return true;
  const text = norm(fields.flat().filter((f) => f != null).join(' '));
  const digits = text.replace(/\D/g, '');
  const hw = text.split(' ');
  return words.every((w) => text.includes(w) || (/^\d{3,}$/.test(w) && digits.includes(w)) || (w.length >= 4 && hw.some((x) => lev1(w, x))));
}
