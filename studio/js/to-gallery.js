// "Add to Gallery": turn a project's photos into pieces with status Commission, linked to the project.
// Photos already in the Gallery are marked and left unticked, so nothing gets added twice.
import { api } from './api.js';
import { store } from './store.js';
import { h, sheet, seg, simg, toast, toastError, plural } from './ui.js';
import { icon } from './icons.js';

export function openToGallery(project, photos, { label = 'sample', title = 'Add to Gallery', intro = '' } = {}) {
  const picked = new Set(photos.filter((m) => !m.in_gallery).map((m) => m.id));
  let oneEach = true;
  const grid = h('div', { class: 'tg-grid' });
  const modeBox = h('div');
  const go = h('button', { class: 'btn primary' });
  function draw() {
    grid.replaceChildren(...photos.map((m) => h('button', { type: 'button', class: 'tg-tile' + (picked.has(m.id) ? ' on' : ''), 'aria-pressed': String(picked.has(m.id)),
      onclick: () => { picked.has(m.id) ? picked.delete(m.id) : picked.add(m.id); draw(); } },
      simg(m.thumb_path || m.path, { alt: '' }),
      m.in_gallery && h('span', { class: 'tg-in' }, 'In Gallery'),
      h('span', { class: 'tg-tick' }, icon('check')))));
    const n = picked.size;
    modeBox.replaceChildren(n > 1 ? h('div', { class: 'field' }, h('span', null, 'Make'),
      seg([['each', 'One piece per photo'], ['one', 'One piece, all photos']], oneEach ? 'each' : 'one', (v) => { oneEach = v === 'each'; draw(); })) : '');
    const pieces = n === 0 ? 0 : oneEach ? n : 1;
    go.disabled = !n;
    go.textContent = n ? `Add ${plural(pieces, 'piece')}` : 'Choose photos';
  }
  go.onclick = async () => {
    go.disabled = true;
    try {
      const r = await api.rpc('pieces_from_photos', { pid: project.id, media_ids: [...picked], one_each: oneEach, label });
      await s.close();
      toast(`${plural(r.count, 'piece')} added to the Gallery as Commission`);
      store.changed();
    } catch (e) { toastError(e); go.disabled = false; }
  };
  const s = sheet({ title,
    body: h('div', { class: 'form tg' },
      intro && h('p', { class: 'hint', style: { marginTop: 0 } }, intro),
      grid, modeBox,
      h('p', { class: 'hint' }, `Saved with status Commission and linked to ${project.name}. They show in the Gallery, not in Inventory. Rename them any time.`)),
    foot: [h('button', { class: 'btn ghost', onclick: () => s.close() }, intro ? 'Not now' : 'Cancel'), go] });
  draw();
}
