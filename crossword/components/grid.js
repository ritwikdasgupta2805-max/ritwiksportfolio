// Reusable crossword grid. Renders any puzzle model; the game feeds it a state object.
import { h } from './dom.js?v=mx3ioe23';

export function createGrid(model, { onTap } = {}) {
  const el = h('div', {
    class: 'cw-grid', role: 'grid', 'aria-label': `Crossword, ${model.w} by ${model.h}`,
    style: { '--cols': model.w, '--rows': model.h },
  });
  const cells = model.cells.map((c) => {
    if (c.block) return el.appendChild(h('div', { class: 'cw-cell is-block', 'aria-hidden': 'true' }));
    const node = h('div', { class: 'cw-cell', role: 'gridcell', 'data-i': c.i },
      c.number ? h('span', { class: 'cw-num', 'aria-hidden': 'true' }, c.number) : null,
      h('span', { class: 'cw-letter' }));
    el.appendChild(node);
    return node;
  });

  // pointerdown feels instant on phones; ignore the synthetic click that follows
  el.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.cw-cell');
    if (!t || t.classList.contains('is-block')) return;
    e.preventDefault();
    onTap && onTap(+t.dataset.i);
  });

  let lastSel = -1;
  function render(state) {
    const cur = state.current();
    const inWord = new Set(cur ? cur.cells : []);
    const fills = state.fills;
    for (const c of model.cells) {
      if (c.block) continue;
      const node = cells[c.i];
      const letter = fills[c.i] || '';
      const span = node.lastChild;
      if (span.textContent !== letter) span.textContent = letter;
      node.classList.toggle('is-sel', c.i === state.sel.cell);
      node.classList.toggle('is-word', inWord.has(c.i));
      node.classList.toggle('is-locked', state.isConfirmed ? state.isConfirmed(c.i) : state.isLocked(c.i));
      node.classList.toggle('is-given', state.isGiven ? state.isGiven(c.i) : false);
      node.classList.toggle('is-revealed', state.isRevealed(c.i));
      const words = ['A', 'D'].map((d) => state.entryOf(c.i, d)).filter(Boolean).map((e) => `${e.n} ${e.d === 'A' ? 'across' : 'down'}`).join(', ');
      node.setAttribute('aria-label', `${words}: ${letter || 'blank'}`);
      node.setAttribute('aria-selected', c.i === state.sel.cell ? 'true' : 'false');
    }
    el.dataset.dir = state.sel.dir;
    if (lastSel !== state.sel.cell) { lastSel = state.sel.cell; }
  }

  /** Play a one-shot animation class on some cells, optionally staggered. */
  function flash(indices, cls, { stagger = 0, ms = 600, delays = null } = {}) {
    indices.forEach((i, k) => {
      const node = cells[i];
      if (!node) return;
      node.classList.remove(cls);
      void node.offsetWidth; // restart the animation
      node.style.setProperty('--d', `${delays ? delays[k] : k * stagger}ms`);
      node.classList.add(cls);
      const total = ms + (delays ? delays[k] : k * stagger) + 50;
      setTimeout(() => node.classList.remove(cls), total);
    });
  }

  /** Show letters that aren't in the state (e.g. wrong guesses about to be cleared). */
  function ghost(indices, letters) {
    indices.forEach((i, k) => { if (cells[i]) cells[i].lastChild.textContent = letters[k]; });
  }

  function size(cellPx) {
    el.style.setProperty('--cell', `${cellPx}px`);
  }

  return { el, render, flash, ghost, size, cellNode: (i) => cells[i] };
}
