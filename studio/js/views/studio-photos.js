// Pieces → Studio: photos of the studio uploaded here, plus every work-in-progress photo from projects
// (project photos sorted as work in progress, and stage photos). Newest first, in balanced columns.
// Tap a photo for the full-size viewer (with download). Studio uploads can be removed here; project
// photos are looked after on their project.
import { enter, glideOn } from '../motion.js';
import { api } from '../api.js';
import { h, clear, simg, fmtDate, toast, toastError, plural, seg } from '../ui.js';
import { icon } from '../icons.js';
import { lightbox, chooseFiles, uploadMedia, deleteMedia } from '../images.js';

const view = { show: 'all', editing: false };

export async function studioView(box) {
  const list = await api.rpc('studio_photos');
  draw(box, list);
}

// the + on the Studio tab: pick photos (or take one) and add them
export async function addStudioPhotos(box) {
  const files = await chooseFiles({ multiple: true, accept: 'image/*' });
  if (!files.length) return;
  const grid = box.querySelector('.studio-grid');
  const pending = files.map(() => h('div', { class: 'st-tile busy' }, h('div', { class: 'spinner' })));
  if (grid?.firstChild) grid.firstChild.prepend(...pending); else clear(box, h('div', { class: 'studio-grid' }, h('div', { class: 'idea-col' }, pending)));
  let added = 0;
  for (const f of files) {
    try { await uploadMedia(f, 'studio'); added++; } catch (e) { toastError(e); }
  }
  api.forgetReads?.();
  if (added) toast(`${plural(added, 'photo')} added to Studio`, { show: true });
  await studioView(box);
}

function draw(box, list) {
  const mine = list.filter((m) => m.kind === 'studio'), fromProjects = list.filter((m) => m.kind !== 'studio');
  const shown = view.show === 'studio' ? mine : view.show === 'projects' ? fromProjects : list;
  const filter = list.length && mine.length && fromProjects.length
    ? seg([['all', `All ${list.length}`], ['studio', `Studio ${mine.length}`], ['projects', `From projects ${fromProjects.length}`]], view.show,
      (v, dir) => { view.show = v; view.editing = false; glideOn(box, () => draw(box, list)); enter(box.querySelector('.studio-grid'), dir); }, { cls: 'chips-seg' })
    : null;
  const canEdit = shown.some((m) => m.kind === 'studio');
  const edit = canEdit ? h('button', { type: 'button', class: 'link-btn st-edit', onclick: () => { view.editing = !view.editing; draw(box, list); } }, view.editing ? 'Done' : 'Edit') : null;
  const head = h('div', { class: 'st-head' }, filter || h('p', { class: 'st-count' }, plural(shown.length, 'photo')), edit);

  if (!list.length) {
    clear(box, h('div', { class: 'panel st-zero' },
      h('div', { class: 'st-zero-ic' }, icon('camera')),
      h('h3', null, 'Your studio, in pictures'),
      h('p', null, 'Photos of the studio, the shelves, a kiln load. Work-in-progress photos from projects show up here by themselves.'),
      h('p', { class: 'nz-hint' }, 'Tap ', h('span', { class: 'nz-plus' }, icon('plus')), ' to add photos.')));
    return;
  }

  const open = (k) => lightbox(shown.map((m) => ({
    ...m,
    title: m.project_name || 'Studio',
    attrs: [m.stage_name, fmtDate(m.created_at.slice(0, 10))].filter(Boolean),
    link: m.project_id ? { href: `#/projects/${m.project_id}`, label: 'Open project' } : null,
  })), k);

  const tiles = shown.map((m, k) => {
    const ratio = m.width && m.height ? `${m.width} / ${m.height}` : '4 / 5';
    const tile = h('figure', { class: 'st-tile' + (m.kind === 'studio' ? '' : ' from-project') },
      h('button', { type: 'button', class: 'st-ph', style: { aspectRatio: ratio }, 'aria-label': m.project_name ? `${m.project_name} photo` : 'Studio photo', onclick: () => !view.editing && open(k) },
        simg(m.thumb_path || m.path, { alt: '' })));   // just the photo: the project and stage show in the viewer
    if (view.editing && m.kind === 'studio') {
      tile.classList.add('editing');
      tile.append(h('button', { type: 'button', class: 'st-x', 'aria-label': 'Remove photo', onclick: async () => {
        tile.classList.add('leaving');
        try {
          await deleteMedia(m);
          api.forgetReads?.();
          list.splice(list.indexOf(m), 1);
          setTimeout(() => draw(box, list), 200);
          toast('Photo removed', { show: true });
        } catch (e) { tile.classList.remove('leaving'); toastError(e); }
      } }, icon('x')));
    }
    return { tile, est: m.width && m.height ? m.height / m.width : 1.25, extra: 0.04 };
  });

  // balanced columns (the same approach as Ideas): each photo goes into the shortest column so far
  const grid = h('div', { class: 'studio-grid' });
  let laid = 0;
  const lay = () => {
    const n = innerWidth >= 1100 ? 4 : innerWidth >= 720 ? 3 : 2;
    if (n === laid) return;
    laid = n;
    const cols = Array.from({ length: n }, () => h('div', { class: 'idea-col' })), heights = cols.map(() => 0);
    tiles.forEach((t) => { const c = heights.indexOf(Math.min(...heights)); cols[c].append(t.tile); heights[c] += t.est + t.extra; });
    clear(grid, ...cols);
  };
  lay();
  const onResize = () => { if (!grid.isConnected) { removeEventListener('resize', onResize); return; } lay(); };
  addEventListener('resize', onResize, { passive: true });

  clear(box, head, view.editing ? h('p', { class: 'st-note' }, 'Photos from projects are looked after on their project.') : null, grid);
}
