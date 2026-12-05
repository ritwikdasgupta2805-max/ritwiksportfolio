// Shared bits for projects: the eight "glaze test tiles" that show stage progress.
// Each stage is fired in its own glaze, like a potter's test board.
export const STAGE_GLAZES = ['chun', 'turquoise', 'honey', 'jade', 'copper', 'cobalt', 'iris', 'midnight'];
export const stageGlaze = (position) => `var(--g-${STAGE_GLAZES[(position - 1) % 8]})`;
import { h, todayISO, isoOfTs, fmtDate } from '../ui.js';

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
