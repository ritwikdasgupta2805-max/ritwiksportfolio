// Shared bits for projects: stage icons, the due sentence, and the small "glaze test tiles".
import { h, todayISO, isoOfTs, fmtDate, daysBetween } from '../ui.js';

export const STAGE_GLAZES = ['chun', 'turquoise', 'honey', 'jade', 'copper', 'cobalt', 'iris', 'midnight'];
export const stageGlaze = (position) => `var(--g-${STAGE_GLAZES[(position - 1) % 8]})`;

// A stage's icon is picked from its name, so new stages need no extra choice.
const ICON_RULES = [
  [/glaze fir|bisque|firing|kiln|fire/, 'flame'],
  [/glaz|paint|decorat|underglaze|colour|color/, 'brush'],
  [/brief|idea|sketch|design|plan|concept/, 'edit'],
  [/reference|inspiration|mood/, 'gallery'],
  [/sample|test|prototype|trial/, 'bowl'],
  [/ship|courier|transport|dispatch|pick ?up/, 'truck'],
  [/deliver|install|hand ?over|pack/, 'order'],
  [/order|detail|quote|contract|confirm/, 'clipboard'],
  [/visit|meet|call|approv|client|review|feedback/, 'me'],
  [/photo|shoot|picture/, 'camera'],
  [/pay|invoice|advance|balance/, 'finance'],
  [/dry|wait|rest/, 'clock'],
  [/throw|make|trim|build|form|wheel|handbuild|mould|mold|cast/, 'inventory'],
];
export function stageIcon(name = '') {
  const n = name.toLowerCase();
  for (const [re, ic] of ICON_RULES) if (re.test(n)) return ic;
  return 'dot';
}

const weekday = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' });
const shortDate = (iso) => fmtDate(iso);

// "Due Saturday, in 5 days" / "Due Saturday, 2 days late" / "Due 20 Jan, in 6 weeks".
// tone: 'late' (red), 'soon' (amber, within a week) or '' (calm).
export function dueSentence(iso, today = todayISO()) {
  if (!iso) return null;
  const n = daysBetween(today, iso);
  const when = Math.abs(n) < 7 ? weekday(iso) : shortDate(iso);
  if (n < 0) return { lead: 'Due', when: `${when}, ${-n === 1 ? '1 day' : `${-n} days`} late`, tone: 'late' };
  if (n === 0) return { lead: 'Due', when: 'today', tone: 'soon' };
  if (n === 1) return { lead: 'Due', when: 'tomorrow', tone: 'soon' };
  if (n < 7) return { lead: 'Due', when: `${when}, in ${n} days`, tone: 'soon' };
  if (n < 14) return { lead: 'Due', when: `${when}, in ${n} days`, tone: '' };
  if (n < 60) return { lead: 'Due', when: `${when}, in ${Math.round(n / 7)} weeks`, tone: '' };
  return { lead: 'Due', when: `${when}, in ${Math.round(n / 30)} months`, tone: '' };
}
export const dueLine = (iso, today) => {
  const d = dueSentence(iso, today);
  return d && h('span', { class: 'due-line' }, `${d.lead} `, h('b', { class: d.tone ? `tone-${d.tone}` : '' }, d.when));
};
export function startedText(iso, today = todayISO()) {
  if (!iso) return '';
  const n = daysBetween(iso, today);
  if (n <= 0) return 'Started today';
  if (n === 1) return 'Started yesterday';
  if (n < 14) return `Started ${n} days ago`;
  return `Started ${shortDate(iso)}`;
}

// stages: array of stage rows, or a progress percentage (0–100) when only that is known.
export function stageTiles(stages, small = false, animate = false, labelled = false) {
  const today = todayISO();
  const list = Array.isArray(stages) ? stages
    : Array.from({ length: 8 }, (_, i) => ({ status: i < Math.round((stages / 100) * 8) ? 'completed' : 'not_started' }));
  return h('div', { class: `tiles ${small ? 'small' : ''} ${animate ? 'animate' : ''} ${labelled ? 'labelled' : ''}`, role: 'img',
    'aria-label': `${list.filter((s) => s.status === 'completed').length} of ${list.length} stages complete` },
    list.map((s, i) => {
      const overdue = s.status !== 'completed' && s.planned_date && s.planned_date < today;
      const late = s.status === 'completed' && s.planned_date && s.completed_at && isoOfTs(s.completed_at) > s.planned_date;
      const tile = h('span', { class: `tile ${s.status} ${overdue ? 'overdue' : ''} ${late ? 'late' : ''}`, title: s.name || '', style: { '--tc': stageGlaze(s.position || i + 1), ...(animate ? { animationDelay: `${i * 70}ms` } : {}) } });
      if (!labelled) return tile;
      return h('div', { class: 'tile-cell' }, tile, h('span', { class: 'tile-name' }, s.name),
        h('span', { class: 'tile-date ' + (overdue ? 'out' : '') }, s.status === 'completed' ? 'Done' : s.planned_date ? fmtDate(s.planned_date) : ''));
    }));
}

// Small / Bulk / Art, as a coloured tag that reads at a glance in lists and on the project page.
const CAT = { small: 'Small', bulk: 'Bulk', art: 'Art' };
export function catTag(c) {
  return c && CAT[c] ? h('span', { class: `cat-tag cat-${c}` }, CAT[c]) : '';
}
