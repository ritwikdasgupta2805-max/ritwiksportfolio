// One place that decides which client a typed name belongs to.
// Same name (any case/spacing) → that client. A similar name (Bharthi / Bharati,
// Natalia / Natalia Rao) → ask in a bottom sheet. Otherwise → add a new client.
import { api } from '../api.js';
import { store } from '../store.js';
import { h, sheet, fmtPhone } from '../ui.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

export function similarName(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const short = Math.min(x.length, y.length);
  if (lev(x, y) <= (short <= 5 ? 1 : 2)) return true;
  const fx = x.split(' ')[0], fy = y.split(' ')[0];
  if (fx.length >= 3 && fx === fy) return true;                 // "natalia" ~ "natalia rao"
  if (fx.length >= 4 && fy.length >= 4 && lev(fx, fy) <= 1) return true;  // "bharthi k" ~ "bharati"
  return short >= 4 && (x.includes(y) || y.includes(x));
}

export const sameName = (a, b) => norm(a) && norm(a) === norm(b);

// Ask which client this is. Resolves to a client, 'new', or null when closed.
export function askSamePerson(name, candidates) {
  return new Promise((resolve) => {
    let answer = null;
    const pick = (v) => { answer = v; s.close(); };
    const body = h('div', { class: 'same-person' },
      h('p', { class: 'muted' }, `You typed “${name}”. ${candidates.length > 1 ? 'These clients have' : 'A client has'} a similar name. Is it the same person?`),
      h('div', { class: 'choice-list' },
        candidates.slice(0, 4).map((c) => h('button', { type: 'button', class: 'choice', onclick: () => pick(c) },
          h('b', null, `Yes, it’s ${c.name}`), h('small', null, [fmtPhone(c.phone), c.code].filter(Boolean).join(' · ') || 'Existing client'))),
        h('button', { type: 'button', class: 'choice new', onclick: () => pick('new') },
          h('b', null, `No, add “${name}” as a new client`), h('small', null, 'A separate person'))));
    const s = sheet({ title: 'Same person?', body, onClose: () => resolve(answer) });
  });
}

// Returns { client, created } or null if the person closed the question.
// details: extra fields for a brand-new client (phone, email, address, notes).
export async function resolveClient(name, details = {}) {
  const typed = String(name || '').trim();
  if (!typed) return { client: null, created: false };
  const clients = ((await store.lookups())?.clients || []).filter((c) => !c.archived_at);
  const exact = clients.find((c) => sameName(c.name, typed));
  if (exact) return { client: exact, created: false };
  const similar = clients.filter((c) => similarName(c.name, typed));
  if (similar.length) {
    const ans = await askSamePerson(typed, similar);
    if (!ans) return null;
    if (ans !== 'new') return { client: ans, created: false };
  }
  const client = await api.save('clients', { name: typed, ...details });
  return { client, created: true };
}

// Pull a phone, email and GSTIN out of free "bill to" lines for a new client.
export function detailsFromLines(lines) {
  const out = { address: [], notes: [] };
  for (const raw of String(lines || '').split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    const email = l.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
    const digits = l.replace(/\D/g, '');
    if (email && !out.email) out.email = email[0];
    else if (/gstin/i.test(l) || /^attn/i.test(l)) out.notes.push(l);
    else if (!out.phone && /^(\+?91)?[\s-]*\d[\d\s-]{8,}$/.test(l) && (digits.length === 10 || digits.length === 12)) out.phone = l;
    else out.address.push(l);
  }
  return { phone: out.phone || null, email: out.email || null, address: out.address.join('\n') || null, notes: out.notes.join('\n') || null };
}
