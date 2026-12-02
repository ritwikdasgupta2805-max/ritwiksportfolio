// Level objectives. Each objective type knows how to describe itself and how to update
// from a placement result. Objectives never touch the board directly.
import { ICE, THAWED } from './board.js?v=mx5keach';
import { COLOR_LETTERS, LETTER_OF } from './pieces.js?v=mx5keach';

export const COLOR_NAMES = ['coral', 'yellow', 'blue', 'mint', 'lavender', 'peach'];

function lineId(kind, n) { return (kind === 'row' ? 'r' : 'c') + n; }

export function lineLabel(id) {
  const n = Number(id.slice(1)) + 1;
  return id[0] === 'r' ? `row ${n}` : `column ${n}`;
}

/** Create runtime objective state from level definitions. */
export function createObjectives(defs, board) {
  return (defs || []).map((d) => {
    const o = { ...d, progress: 0, done: false };
    switch (d.type) {
      case 'targets': {
        if (d.counts) {
          o.need = {};
          o.got = {};
          for (const [ch, n] of Object.entries(d.counts)) { o.need[COLOR_LETTERS[ch]] = n; o.got[COLOR_LETTERS[ch]] = 0; }
          o.total = Object.values(d.counts).reduce((a, b) => a + b, 0);
        } else {
          o.total = d.n ?? board.targetsLeft();
          o.gotTotal = 0;
        }
        break;
      }
      case 'ice': {
        o.total = board.count(ICE) * 2 + board.count(THAWED);
        break;
      }
      case 'seq': {
        o.index = 0;
        o.total = d.lines.length;
        break;
      }
      case 'colorline': {
        o.color = COLOR_LETTERS[d.color];
        o.total = d.n ?? 1;
        break;
      }
      case 'colorseq': {
        o.order = d.order.split('').map((ch) => COLOR_LETTERS[ch]);
        o.index = 0;
        o.total = board.targetsLeft();
        o.gotTotal = 0;
        break;
      }
      default:
        o.total = d.n ?? 1;
    }
    return o;
  });
}

/** Which colour may currently be collected (only restricted by colour sequences). */
export function collectFilter(objectives, board) {
  const cs = objectives.find((o) => o.type === 'colorseq');
  if (!cs) return null;
  // the colour whose turn it is, worked out live so that finishing one colour
  // immediately opens the next (without touching the objective's own state)
  return (color) => {
    let k = cs.index;
    while (k < cs.order.length && board.targetsLeft(cs.order[k]) === 0) k++;
    return color === cs.order[k];
  };
}

/**
 * Update objectives with a placement result.
 * ctx: { result, score (score state), board, moves }
 */
export function updateObjectives(objectives, ctx) {
  const { result, score, board } = ctx;
  for (const o of objectives) {
    if (o.done && o.type !== 'score') continue;
    switch (o.type) {
      case 'lines': o.progress = score.lines; break;
      case 'rows': o.progress += result.rows.length; break;
      case 'cols': o.progress += result.cols.length; break;
      case 'cross': if (result.rows.length && result.cols.length) o.progress = 1; break;
      case 'multi': if (result.lines >= o.total) o.progress = o.total; else o.best = Math.max(o.best || 0, result.lines); break;
      case 'score': o.progress = score.score; break;
      case 'stoneline': o.progress += result.stoneLines; break;
      case 'thaw': o.progress += result.thawed.length; break;
      case 'chain': o.progress = Math.max(o.progress, score.chain); break;
      case 'ice': o.progress = o.total - (board.count(ICE) * 2 + board.count(THAWED)); break;
      case 'targets': {
        for (const { color } of result.collected) {
          if (o.need) { if (color in o.need && o.got[color] < o.need[color]) o.got[color]++; }
          else o.gotTotal++;
        }
        o.progress = o.need ? Object.values(o.got).reduce((a, b) => a + b, 0) : o.gotTotal;
        break;
      }
      case 'colorline': {
        o.progress += (result.lineColors || []).filter((cs) => cs.length === 1 && cs[0] === o.color).length;
        break;
      }
      case 'colorseq': {
        o.gotTotal += result.collected.length;
        o.progress = o.gotTotal;
        while (o.index < o.order.length && board.targetsLeft(o.order[o.index]) === 0) o.index++;
        break;
      }
      case 'seq': {
        const clearedIds = [...result.rows.map((n) => lineId('row', n)), ...result.cols.map((n) => lineId('col', n))];
        // several marked lines can complete in the same placement as long as they are next in order
        let advanced = true;
        while (advanced && o.index < o.lines.length) {
          advanced = clearedIds.includes(o.lines[o.index]);
          if (advanced) o.index++;
        }
        o.progress = o.index;
        break;
      }
      default: break;
    }
    if (o.progress >= o.total) { o.progress = Math.max(o.progress, o.total); o.done = true; }
  }
  return objectives.every((o) => o.done);
}


export function objectiveText(o) {
  switch (o.type) {
    case 'lines': return `Clear ${o.total} line${o.total > 1 ? 's' : ''}`;
    case 'rows': return `Clear ${o.total} row${o.total > 1 ? 's' : ''}`;
    case 'cols': return `Clear ${o.total} column${o.total > 1 ? 's' : ''}`;
    case 'cross': return 'Clear a row + column together';
    case 'multi': return `Clear ${o.total} lines at once`;
    case 'score': return `Score ${o.total}`;
    case 'stoneline': return `Clear ${o.total} line${o.total > 1 ? 's' : ''} with a stone`;
    case 'thaw': return `Melt ${o.total} ice`;
    case 'ice': return 'Clear all the ice';
    case 'chain': return `Clear ${o.total} moves in a row`;
    case 'targets': {
      if (o.need) return 'Match ' + Object.entries(o.need).map(([c, n]) => `${n} ${COLOR_NAMES[c]}`).join(' + ');
      return `Match ${o.total} dot${o.total > 1 ? 's' : ''}`;
    }
    case 'colorseq': return 'Match dots in order';
    case 'colorline': return `Clear ${o.total} all-${COLOR_NAMES[o.color]} line${o.total > 1 ? 's' : ''}`;
    case 'seq': return `Clear lines 1–${o.total} in order`;
    default: return o.type;
  }
}

export function objectiveShort(o) {
  return `${Math.min(o.progress, o.total)}/${o.total}`;
}

export { LETTER_OF };

export function objIcon(o) {
  return { lines: '≡', rows: '≡', cols: '‖', cross: '✚', multi: '✦', score: '★', stoneline: '◆', thaw: '❄', ice: '❄', chain: '∞', targets: '◎', colorseq: '◎', seq: '#', colorline: '▬' }[o.type] || '•';
}
