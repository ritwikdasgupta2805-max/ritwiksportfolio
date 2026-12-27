// One project: a short status line, then the stages as a vertical timeline.
// The stage in hand is open as a card (due line, note, photos, one button); every other stage is one line.
import { enter, fold, resize, turn } from '../motion.js';
import { api } from '../api.js';
import { DELETE, addDelete } from '../delete.js';
import { store } from '../store.js';
import { h, clear, skeleton, fmtDate, statusTag, PROJECT_STATUS, paise, inr, simg, toast, toastError,
  field, input, textarea, sheet, todayISO, isoOfTs, put, actionSheet, confirmSheet, plural } from '../ui.js';
import { icon } from '../icons.js';
import { moreButton, daysBetween } from '../ui.js';
import { tonePage, projectTone, hintedTone } from '../backdrop.js';
import { stageIcon, dueLine, startedText } from './project-bits.js';
import { imagePicker, lightbox, photoGrid } from '../images.js';
import { catTag } from './project-bits.js';
import { STATUS as INV_STATUS } from '../invoice/model.js';

const forms = (m) => import(`../forms/${m}.js`);
const OPEN = (s) => !['completed', 'skipped'].includes(s.status);
let showDone = false;
let lastProject = null;
let openStage = null;
let celebrate = null;   // set for one render after a stage is finished: { next, finished }

export async function render(page, [id]) {
  if (lastProject !== id) { showDone = false; openStage = null; lastProject = id; }
  tonePage(page, hintedTone(id) || 'sky');
  page.append(skeleton(6));
  const d = await api.rpc('project_detail', { pid: id });
  const p = d.project;
  page.replaceChildren();
  const today = todayISO();
  const stages = d.stages;

  const currentIdx = stages.findIndex(OPEN);
  const current = currentIdx >= 0 && p.status !== 'completed' ? stages[currentIdx] : null;
  const counted = stages.filter((s) => s.status !== 'skipped');
  const done = counted.filter((s) => s.status === 'completed').length;
  // the same colour as its card in Projects; finished projects are green
  const due = current && p.start_date && !['on_hold', 'cancelled'].includes(p.status) && (current.planned_date || p.deadline);
  tonePage(page, due ? projectTone(daysBetween(today, due)) : current ? 'sky' : 'mint');

  // When the stage in hand started: when the stage before it was finished, else the project start.
  const started = current && (stages.slice(0, currentIdx).filter((s) => s.status === 'completed').map((s) => isoOfTs(s.completed_at)).filter(Boolean).sort().pop() || p.start_date);

  // ---------------------------------------------------------------- head
  const byKind = { reference: [], wip: [], final: [] };
  d.references.forEach((m) => (byKind[m.kind] || byKind.reference).push(m));
  const t = d.totals;
  const quoted = t.quoted != null ? paise(t.quoted) : null;
  const paid = paise(t.received);
  put(page,
    h('a', { class: 'back', href: '#/projects' }, icon('left'), 'Projects'),
    h('header', { class: 'head' },
      h('div', null, h('h1', null, p.name),
        h('p', { class: 'sub' }, catTag(p.category), p.client_id ? ['For ', h('a', { href: `#/clients/${p.client_id}` }, p.client_name)] : '', h('span', { class: 'ref' }, p.code)),
        h('button', { class: 'btn sm ideas-btn', onclick: () => import('../ideas.js').then((m) => m.openIdeas(p, byKind.reference, stages)) }, icon('sparkle'), 'Ideas in ChatGPT')),
      h('div', { class: 'actions' }, moreButton(p.name, [
        { label: 'Edit project', icon: 'edit', onClick: () => forms('project').then((m) => m.openProjectForm(d)) },
        { label: 'Add a payment or cost', icon: 'finance', onClick: () => addMoney() },
        { label: 'Delete project', icon: 'trash', danger: true, onClick: () => DELETE.project(p) },
      ]))),
    h('div', { class: 'pj-status' },
      !p.start_date && p.status !== 'completed' ? h('p', { class: 'pj-notyet' }, 'Not started yet',
        h('button', { class: 'btn sm', onclick: startNow }, 'Start now')) : '',
      h('p', null, ['on_hold', 'cancelled'].includes(p.status) ? statusTag(PROJECT_STATUS, p.status) : '',
        current ? [`${done} of ${plural(counted.length, 'stage')} done`, p.deadline ? ` · project due ${fmtDate(p.deadline)}` : '']
          : `All ${plural(counted.length, 'stage')} done`),
      quoted != null ? h('div', { class: 'pj-paid' },
        h('div', { class: 'pj-paid-txt' }, h('span', null, h('b', null, inr(paid)), ` of ${inr(quoted)} paid`),
          paise(t.outstanding) > 0 && h('span', null, `${inr(paise(t.outstanding))} due`)),
        h('div', { class: 'pj-bar' }, h('span', { style: { width: `${quoted ? Math.min(100, Math.round((paid / quoted) * 100)) : 0}%` } })))
      : paid > 0 && h('div', { class: 'pj-paid' }, h('div', { class: 'pj-paid-txt' }, h('span', null, h('b', null, inr(paid)), ' received')))));

  // ---------------------------------------------------------------- the brief stays in view
  // Project description and notes, plus the brief stage's own note and photos once that stage is behind her.
  const briefStage = stages.find((s) => /brief/i.test(s.name));
  const showStage = briefStage && briefStage !== current && (briefStage.notes || briefStage.media.length);
  const briefText = [p.description, briefStage && showStage && briefStage.notes].filter((x) => x && x.trim());
  const briefCard = (() => {
    const empty = !briefText.length && !p.expected_order && !p.notes;
    const body = h('div', { class: 'bf-text' },
      empty && h('p', { class: 'muted' }, 'No brief yet.'),
      briefText.map((t) => h('p', null, t.trim())),
      p.expected_order && h('p', null, h('span', { class: 'bf-k' }, 'Expected order '), p.expected_order.trim()),
      p.notes && h('p', null, h('span', { class: 'bf-k' }, 'Notes '), p.notes.trim()));
    const photos = showStage ? briefStage.media : [];
    return h('section', { class: 'bf-card open' },
      h('div', { class: 'bf-head' }, h('span', null, 'Brief'),
        h('button', { class: 'link-btn', onclick: () => (showStage ? notesSheet(briefStage) : briefSheet()) }, empty ? 'Add' : 'Edit')),
      body,
      photos.length > 0 && h('div', { class: 'bf-photos' }, photos.map((m, i) =>
        h('button', { class: 'nc-ph', onclick: () => lightbox(photos.map((x) => ({ ...x, title: briefStage.name })), i) }, simg(m.thumb_path || m.path, { alt: '' })))));
  })();
  function briefSheet() {
    const ta = textarea({ value: p.description || '', rows: 6, placeholder: 'What the client wants, in a few lines', autocapitalize: 'sentences' });
    const btn = h('button', { class: 'btn primary' }, 'Save');
    const sh = sheet({ title: 'Brief', body: h('div', { class: 'form' }, field('Project brief', ta, { full: true })), foot: [btn] });
    btn.onclick = async () => {
      btn.disabled = true;
      try { await api.save('projects', { id: p.id, description: ta.value }); await sh.close(); toast('Brief saved'); store.changed(); }
      catch (e) { toastError(e); btn.disabled = false; }
    };
  }
  async function startNow() {
    try {
      await api.save('projects', { id: p.id, start_date: today });
      toast('Project started', { undo: async () => { await api.save('projects', { id: p.id, start_date: null }); store.changed(); } });
      store.changed();
    } catch (e) { toastError(e); }
  }

  // ---------------------------------------------------------------- timeline
  const arrive = celebrate; celebrate = null;
  const tl = h('ol', { class: 'tl' + (arrive?.finished ? ' all-done' : '') });
  const before = stages.slice(0, Math.max(currentIdx, 0)).filter((s) => !OPEN(s));
  const finishedAll = !current;
  const pastList = finishedAll ? stages : before;
  if (pastList.length && !finishedAll) {
    tl.append(h('li', { class: 'tl-row tl-past' + (arrive ? ' bump' : '') },
      h('span', { class: 'tl-node done' }, icon('check')),
      h('button', { class: 'tl-fold', 'aria-expanded': String(showDone), onclick: (e) => {
        showDone = !showDone;
        tl.querySelectorAll('.tl-old').forEach((r) => fold(r, showDone));
        e.currentTarget.setAttribute('aria-expanded', String(showDone));
        const arrow = icon(showDone ? 'up' : 'down');
        e.currentTarget.querySelector('svg').replaceWith(arrow); turn(arrow, showDone ? -180 : 180);
      } },
        `${plural(before.filter((s) => s.status === 'completed').length, 'stage')} done`,
        before.some((s) => s.status === 'skipped') ? `, ${before.filter((s) => s.status === 'skipped').length} skipped` : '',
        icon(showDone ? 'up' : 'down'))));
  }
  pastList.forEach((s, k) => { const r = stageLine(s); r.style.setProperty('--i', k); if (!finishedAll) r.classList.add('tl-old', ...(showDone ? [] : ['hidden'])); tl.append(r); });
  if (current) tl.append(nowCard(current));
  if (current) stages.slice(currentIdx + 1).forEach((s) => tl.append(stageLine(s)));
  if (finishedAll) tl.append(h('li', { class: 'tl-row' }, h('span', { class: 'tl-node done' }, icon('check')),
    h('div', { class: 'tl-body' }, h('div', { class: 'tl-name' }, 'All done'), p.status !== 'completed' && h('div', { class: 'tl-meta' }, 'Every stage is finished.'))));

  // Tapping any other stage opens it in place: its date, note and photos, all editable.
  function stageLine(s) {
    if (openStage === s.id) return openCard(s);
    const isDone = s.status === 'completed';
    const skipped = s.status === 'skipped';
    const late = OPEN(s) && s.planned_date && s.planned_date < today;
    const meta = isDone ? `Done ${fmtDate(isoOfTs(s.completed_at))}` : skipped ? 'Skipped' : s.planned_date ? `Due ${fmtDate(s.planned_date)}` : '';
    return h('li', { class: `tl-row ${isDone ? 'is-done' : ''} ${skipped ? 'is-skipped' : ''}`, 'data-sid': s.id },
      h('span', { class: `tl-node ${isDone ? 'done' : ''}` }, icon(isDone ? 'check' : stageIcon(s.name))),
      h('button', { class: 'tl-body', 'aria-expanded': 'false', onclick: () => toggleOpen(s) },
        h('div', { class: 'tl-name' }, s.name),
        meta && h('div', { class: 'tl-meta' + (late ? ' tone-late' : '') }, late ? `${meta}, late` : meta),
        (s.notes || s.media.length > 0) && h('div', { class: 'tl-meta' }, [s.notes && 'Note', s.media.length && plural(s.media.length, 'photo')].filter(Boolean).join(' · '))),
      h('button', { class: 'icon-btn tl-more', 'aria-label': `Options for ${s.name}`, onclick: () => stageMenu(s) }, icon('more')));
  }

  function toggleOpen(s) {
    const was = openStage;
    openStage = openStage === s.id ? null : s.id;
    if (was && was !== s.id) swap(stages.find((x) => x.id === was));
    swap(s);
  }
  function swap(st) {
    const old = st && tl.querySelector(`li[data-sid="${st.id}"]`);
    if (!old) return;
    const n = stageLine(st);
    if (old.classList.contains('tl-old')) n.classList.add('tl-old');
    let row = old;
    resize(() => row, () => { old.replaceWith(n); row = n; });
    enter(n.querySelector('.open-box, .tl-body'));
  }
  function openCard(s) {
    const isDone = s.status === 'completed';
    const skipped = s.status === 'skipped';
    const doneOn = isoOfTs(s.completed_at);
    const imgs = s.media.slice(0, 4);
    const when = isDone
      ? h('button', { class: 'nc-due', onclick: () => doneDateSheet(s) }, h('span', { class: 'due-line' }, 'Done ', h('b', null, fmtDate(doneOn))),
          s.planned_date && h('span', { class: 'oc-was' }, ` · was due ${fmtDate(s.planned_date)}`))
      : skipped ? null
      : s.planned_date ? h('button', { class: 'nc-due', onclick: () => deadlineSheet(s) }, dueLine(s.planned_date, today))
      : h('div', { class: 'nc-start' }, h('button', { class: 'link-btn', onclick: () => deadlineSheet(s) }, 'Add a deadline'));
    return h('li', { class: `tl-row tl-now tl-open ${isDone ? 'is-done' : ''} ${skipped ? 'is-skipped' : ''}`, 'data-sid': s.id },
      h('span', { class: `tl-node ${isDone ? 'done' : ''}` }, icon(isDone ? 'check' : stageIcon(s.name))),
      h('div', { class: 'now-box open-box' },
        h('div', { class: 'nc-top' },
          h('button', { class: 'oc-head', 'aria-expanded': 'true', onclick: () => toggleOpen(s) },
            !isDone && h('div', { class: 'nc-label' }, skipped ? 'Skipped' : 'Coming up'), h('div', { class: 'nc-name' }, s.name)),
          h('button', { class: 'icon-btn', 'aria-label': `Options for ${s.name}`, onclick: () => stageMenu(s) }, icon('more'))),
        when,
        h('button', { class: 'nc-note' + (s.notes ? '' : ' empty'), onclick: () => notesSheet(s) }, s.notes || 'Add a note'),
        h('div', { class: 'nc-photos' },
          imgs.map((m, i) => h('button', { class: 'nc-ph', onclick: () => lightbox(s.media.map((x) => ({ ...x, title: s.name })), i) }, simg(m.thumb_path || m.path, { alt: '' }))),
          s.media.length > 4 && h('button', { class: 'nc-ph more', onclick: () => notesSheet(s) }, `+${s.media.length - 4}`),
          h('button', { class: 'nc-ph add', 'aria-label': 'Add photos', onclick: () => notesSheet(s) }, icon('camera'))),
        h('div', { class: 'nc-acts' }, galleryBtn(s), firedBtn(s)),
        // a finished step can always be taken back
        isDone && h('button', { class: 'btn sm oc-undo', onclick: () => { openStage = null; setStatus(s, 'in_progress', `${s.name} is not done yet`, 'completed'); } }, icon('undo'), 'Not done yet'),
        skipped && h('button', { class: 'btn sm oc-undo', onclick: () => { openStage = null; setStatus(s, 'not_started', `${s.name} is back`, 'skipped'); } }, icon('undo'), 'Don\u2019t skip'),
        h('button', { class: 'oc-close', onclick: () => toggleOpen(s) }, icon('up'), 'Close')));
  }
  // Sample stage with photos: ask ChatGPT how it could look once fired.
  function galleryBtn(st) {
    if (!st.media.length) return null;
    const left = st.media.filter((m) => !m.in_gallery).length;
    return h('button', { class: 'btn sm ideas-btn gal-btn', onclick: () => import('../to-gallery.js').then((m) => m.openToGallery(p, st.media, { label: /sample/i.test(st.name) ? 'sample' : 'piece' })) },
      icon('gallery'), left ? 'Add to Gallery' : 'In Gallery');
  }
  function firedBtn(st) {
    return /sample/i.test(st.name) && st.media.length > 0
    && h('button', { class: 'btn sm ideas-btn fired-btn', onclick: () => import('../ideas.js').then((m) => m.openFired(p, st)) }, icon('sparkle'), 'See it fired, in ChatGPT');
  }
  function doneDateSheet(st) {
    const date = input({ type: 'date', value: isoOfTs(st.completed_at) || today, max: today });
    const save = async () => {
      if (!date.value) return date.focus();
      try { await api.save('project_stages', { id: st.id, completed_at: `${date.value}T12:00:00+05:30` }); await s.close(); toast(`${st.name}: done ${fmtDate(date.value)}`); store.changed(); }
      catch (err) { toastError(err); }
    };
    const s = sheet({ title: `When was ${st.name} done?`,
      body: h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); save(); } }, field('Done on', date, { full: true })),
      foot: [h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: save }, 'Save')] });
  }

  function nowCard(s) {
    const imgs = s.media.slice(0, 4);
    const dueEl = s.planned_date ? h('button', { class: 'nc-due', onclick: () => deadlineSheet(s) }, dueLine(s.planned_date, today)) : null;
    const startLine = h('div', { class: 'nc-start' }, startedText(started, today),
      !s.planned_date && [' · ', h('button', { class: 'link-btn', onclick: () => deadlineSheet(s) }, 'Add a deadline')]);
    const doneBtn = h('button', { class: 'btn primary nc-done', onclick: () => complete(s, doneBtn) }, icon('check'), `${s.name} done`);
    return h('li', { class: 'tl-row tl-now' + (arrive && arrive.next === s.id ? ' arriving' : '') },
      h('span', { class: 'tl-node now' }, icon(stageIcon(s.name))),
      h('div', { class: 'now-box' },
        h('div', { class: 'nc-top' },
          h('div', null, h('div', { class: 'nc-label' }, s.status === 'on_hold' ? 'On hold' : 'Now'), h('div', { class: 'nc-name' }, s.name)),
          h('button', { class: 'icon-btn', 'aria-label': `Options for ${s.name}`, onclick: () => stageMenu(s) }, icon('more'))),
        dueEl, startLine,
        h('button', { class: 'nc-note' + (s.notes ? '' : ' empty'), onclick: () => notesSheet(s) }, s.notes || 'Add a note'),
        h('div', { class: 'nc-photos' },
          imgs.map((m, i) => h('button', { class: 'nc-ph', onclick: () => lightbox(s.media.map((x) => ({ ...x, title: s.name })), i) }, simg(m.thumb_path || m.path, { alt: '' }))),
          s.media.length > 4 && h('button', { class: 'nc-ph more', onclick: () => notesSheet(s) }, `+${s.media.length - 4}`),
          h('button', { class: 'nc-ph add', 'aria-label': 'Add photos', onclick: () => notesSheet(s) }, icon('camera'))),
        h('div', { class: 'nc-acts' }, galleryBtn(s), firedBtn(s)),
        doneBtn));
  }

  // ---------------------------------------------------------------- actions
  // Finishing a stage should feel good: the button fills like poured glaze, a tick draws itself,
  // the card folds away and the next stage rises in. No confetti.
  async function complete(s, btn) {
    btn.disabled = true;
    const li = btn.closest('li');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prevStatus = s.status;
    const next = stages.slice(stages.indexOf(s) + 1).find((x) => x.status === 'not_started');
    const last = !stages.some((x) => x !== s && OPEN(x));
    btn.replaceChildren(h('span', { class: 'pour' }), h('span', { class: 'done-lbl' }, tick(), 'Done'));
    btn.classList.add('pouring');
    navigator.vibrate?.(14);
    const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
    try {
      const save = (async () => {
        await api.save('project_stages', { id: s.id, status: 'completed' });
        import('../firing-date.js').then((m) => m.askFiringDate({ ...s, project_name: p.name }));   // a firing stage: when was it fired?
        if (next) await api.save('project_stages', { id: next.id, status: 'in_progress' });
        if (last && p.status !== 'completed') await api.save('projects', { id: p.id, status: 'completed' });
      })();
      await wait(520);
      li.querySelector('.tl-node')?.replaceWith(h('span', { class: 'tl-node done settle' }, tick()));
      await wait(380);
      li.classList.add('folding');
      await Promise.all([save, wait(360)]);
      const doneCount = counted.filter((x) => x.status === 'completed').length + 1;
      celebrate = { next: next?.id, finished: last };
      if (/deliver|dispatch/i.test(s.name)) {
        import('../confetti.js').then((m) => m.celebrate(/dispatch/i.test(s.name) ? 'Ready to dispatch' : 'Delivered', p.name));
        // the finished work shouldn't be forgotten: offer the project's photos (latest stages first) for the Gallery
        const photos = [...byKind.final, ...byKind.wip, ...[...stages].reverse().flatMap((x) => x.media)];
        if (photos.some((m) => !m.in_gallery)) setTimeout(() => import('../to-gallery.js').then((m) => m.openToGallery(p, photos,
          { label: 'piece', title: 'Add the finished pieces to the Gallery?', intro: 'Tick the photos of the finished work.' })), 2600);
      }
      toast(last ? `${s.name} done. Every stage is finished.` : `${s.name} done · ${doneCount} of ${counted.length}${next ? `. Next: ${next.name}` : ''}`, { undo: async () => {
        await api.save('project_stages', { id: s.id, status: prevStatus === 'not_started' ? 'in_progress' : prevStatus });
        if (next) await api.save('project_stages', { id: next.id, status: 'not_started' });
        if (last && p.status !== 'completed') await api.save('projects', { id: p.id, status: p.status });
        store.changed();
      } });
      store.changed();
    } catch (e) {
      toastError(e); li.classList.remove('folding'); btn.classList.remove('pouring'); btn.disabled = false;
      btn.replaceChildren(icon('check'), `${s.name} done`);
    }
  }
  function tick() {
    const svg = icon('check', 'tick'); return svg;
  }

  function stageMenu(s) {
    const i = stages.indexOf(s);
    if (d.synced_with) {          // names, order and deadlines come from the other project
      return actionSheet(s.name, [
        s !== current && { label: 'Notes and photos', icon: 'camera', onClick: () => notesSheet(s) },
        s.status === 'completed' ? { label: 'Not done yet', icon: 'undo', onClick: () => setStatus(s, 'in_progress', `${s.name} reopened`) }
          : s.status === 'skipped' ? { label: 'Don’t skip', icon: 'undo', onClick: () => setStatus(s, 'not_started', `${s.name} is back`) }
          : { label: 'Skip', icon: 'skip', onClick: () => setStatus(s, 'skipped', `${s.name} skipped`, s.status) },
        { label: `Change stages in ${d.synced_with.name}`, icon: 'right', onClick: () => { location.hash = `#/projects/${d.synced_with.id}`; } },
      ]);
    }
    actionSheet(s.name, [
      { label: 'Add a stage before', icon: 'plus', onClick: () => addSheet(s, true) },
      { label: 'Add a stage after', icon: 'plus', onClick: () => addSheet(s) },
      { label: 'Rename', icon: 'edit', onClick: () => renameSheet(s) },
      // the open card already has its deadline, note and photos
      s !== current && { label: s.planned_date ? 'Change deadline' : 'Set a deadline', icon: 'calendar', onClick: () => deadlineSheet(s) },
      s !== current && { label: 'Notes and photos', icon: 'camera', onClick: () => notesSheet(s) },
      i > 0 && { label: 'Move up', icon: 'up', onClick: () => move(s, -1) },
      i < stages.length - 1 && { label: 'Move down', icon: 'down', onClick: () => move(s, 1) },
      s.status === 'completed' ? { label: 'Not done yet', icon: 'undo', onClick: () => setStatus(s, 'in_progress', `${s.name} reopened`) }
        : s.status === 'skipped' ? { label: 'Don’t skip', icon: 'undo', onClick: () => setStatus(s, 'not_started', `${s.name} is back`) }
        : { label: 'Skip', icon: 'skip', onClick: () => setStatus(s, 'skipped', `${s.name} skipped`, s.status) },
      stages.length > 1 && { label: 'Remove', icon: 'trash', danger: true, onClick: () => remove(s) },
    ]);
  }
  async function setStatus(s, status, msg, undoTo) {
    try {
      await api.save('project_stages', { id: s.id, status });
      if (status !== 'completed' && p.status === 'completed') await api.save('projects', { id: p.id, status: 'active' });
      toast(msg, undoTo ? { undo: async () => { await api.save('project_stages', { id: s.id, status: undoTo }); store.changed(); } } : {});
      store.changed();
    } catch (e) { toastError(e); }
  }
  async function move(s, step) {
    try { await api.rpc('stage_move', { sid: s.id, step }); store.changed(); } catch (e) { toastError(e); }
  }
  async function remove(s) {
    const hasStuff = s.notes || s.media.length;
    if (hasStuff && !(await confirmSheet(`Remove ${s.name}?`, `Its notes and photos move to the stage ${stages.indexOf(s) ? 'before' : 'after'} it.`, { confirm: 'Remove' }))) return;
    try {
      await api.rpc('stage_remove', { sid: s.id });
      const prev = stages[stages.indexOf(s) - 1];
      toast(`${s.name} removed`, !hasStuff && prev ? { undo: async () => {
        const r = await api.rpc('stage_add', { after_id: prev.id, stage_name: s.name, planned: s.planned_date });
        if (s.status !== 'not_started') await api.save('project_stages', { id: r.id, status: s.status });
        store.changed();
      } } : {});
      store.changed();
    } catch (e) { toastError(e); }
  }

  function addSheet(ref, before = false) {
    const name = input({ placeholder: 'e.g. Client visit to approve sample', autocapitalize: 'sentences', autofocus: true });
    const date = input({ type: 'date' });
    // Common stages as one-tap names. The kiln ones (flame) use the names the firing log knows, so finishing
    // one logs that firing in Me > Kiln firings. Stages the project already has aren't offered.
    const have = new Set(stages.map((x) => x.name.trim().toLowerCase()));
    const SUGGEST = [['Throwing'], ['Trimming'], ['Drying'], ['Bisque firing', true], ['Glazing'], ['Glaze firing', true],
      ['On-glaze firing', true], ['Quality check'], ['Packing']].filter(([n]) => !have.has(n.toLowerCase()));
    const pills = h('div', { class: 'stage-sugg' }, SUGGEST.map(([n, kiln]) => h('button', { type: 'button', class: 'chip' + (kiln ? ' kiln' : ''),
      onclick: (e) => { name.value = n; pills.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === e.currentTarget)); } },
      kiln ? icon('flame') : '', n)));
    name.addEventListener('input', () => pills.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.textContent === name.value)));
    const btn = h('button', { class: 'btn primary', type: 'submit', form: 'stage-add' }, 'Add stage');
    const s = sheet({ title: 'New stage',
      body: h('form', { id: 'stage-add', class: 'form', onsubmit: async (e) => {
        e.preventDefault();
        if (!name.value.trim()) return name.focus();
        btn.disabled = true;
        try {
          const r = await api.rpc('stage_add', { after_id: ref.id, stage_name: name.value.trim(), planned: date.value || null });
          if (before) {
            await api.rpc('stage_move', { sid: r.id, step: -1 });
            // slotting in ahead of the stage in hand makes the new one the stage in hand
            if (ref.status === 'in_progress') {
              await api.save('project_stages', { id: ref.id, status: 'not_started' });
              await api.save('project_stages', { id: r.id, status: 'in_progress' });
            }
          }
          await s.close(); toast(`${name.value.trim()} added ${before ? 'before' : 'after'} ${ref.name}`); store.changed();
        } catch (err) { toastError(err); btn.disabled = false; }
      } }, h('div', { class: 'fields' }, field('Name', name, { full: true }), SUGGEST.length ? pills : '', field('Deadline', date, { optional: true, full: true })),
        h('p', { class: 'hint' }, `Goes ${before ? 'before' : 'after'} ${ref.name}.`)),
      foot: [h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Cancel'), btn] });
  }
  function renameSheet(st) {
    const name = input({ value: st.name, autocapitalize: 'sentences', autofocus: true });
    const btn = h('button', { class: 'btn primary', type: 'submit', form: 'stage-rename' }, 'Save');
    const s = sheet({ title: 'Rename stage',
      body: h('form', { id: 'stage-rename', class: 'form', onsubmit: async (e) => {
        e.preventDefault();
        if (!name.value.trim()) return name.focus();
        btn.disabled = true;
        try { await api.save('project_stages', { id: st.id, name: name.value.trim() }); await s.close(); store.changed(); }
        catch (err) { toastError(err); btn.disabled = false; }
      } }, field('Name', name, { full: true })),
      foot: [h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Cancel'), btn] });
  }
  function deadlineSheet(st) {
    const date = input({ type: 'date', value: st.planned_date || '' });
    const save = async (v) => {
      try { await api.save('project_stages', { id: st.id, planned_date: v }); await s.close(); store.changed(); } catch (err) { toastError(err); }
    };
    const s = sheet({ title: `Deadline for ${st.name}`,
      body: h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); save(date.value || null); } }, field('Due on', date, { full: true })),
      foot: [st.planned_date ? h('button', { class: 'btn ghost', onclick: () => save(null) }, 'No deadline') : h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: () => save(date.value || null) }, 'Save')] });
  }
  function notesSheet(st) {
    const notes = textarea({ value: st.notes || '', rows: 4, placeholder: 'What happened, what the client said, what to remember', autocapitalize: 'sentences' });
    const photos = imagePicker({ existing: st.media, kind: 'stage', links: { stage_id: st.id, project_id: p.id }, label: 'Add photos' });
    const btn = h('button', { class: 'btn primary' }, 'Save');
    const s = sheet({ title: st.name,
      body: h('div', { class: 'form' }, field('Note', notes, { full: true }), h('div', { class: 'field' }, h('span', null, 'Photos'), photos.el)),
      foot: [h('button', { class: 'btn ghost', onclick: () => { s.close(); store.changed(); } }, 'Close'), btn],
      onClose: () => store.changed() });
    btn.onclick = async () => {
      btn.disabled = true;
      try { if ((notes.value || '') !== (st.notes || '')) await api.save('project_stages', { id: st.id, notes: notes.value }); await s.close(); toast('Saved'); store.changed(); }
      catch (e) { toastError(e); btn.disabled = false; }
    };
  }

  // ---------------------------------------------------------------- money, references, brief
  function addMoney() { forms('transaction').then((m) => m.openTransactionForm(null, { project_id: p.id, client_id: p.client_id })); }

  // The final order agreed with the client: each piece, how many and its price. Its total is the project's value.
  const lines = d.final_order || [];
  const orderTotal = lines.reduce((sum, i) => sum + Number(i.quantity) * Number(i.unit_price || 0), 0);
  const qtyText = (q) => String(Number(q));
  const money = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Final order'),
      lines.length ? h('button', { class: 'btn sm', onclick: () => lineSheet() }, icon('plus'), 'Add') : ''),
    h('div', { class: 'panel fo' }, lines.length
      ? [lines.map((i) => h('button', { class: 'fo-row', onclick: () => lineSheet(i) },
          h('span', { class: 'fo-p' }, h('b', null, i.piece),
            h('small', null, i.unit_price != null ? `${qtyText(i.quantity)} × ${inr(paise(i.unit_price))} each` : `${qtyText(i.quantity)} ${Number(i.quantity) === 1 ? 'piece' : 'pieces'}`)),
          h('span', { class: 'fo-a' }, i.unit_price != null ? inr(paise(Number(i.quantity) * Number(i.unit_price))) : ''))),
        h('div', { class: 'fo-total' }, h('span', null, 'Total'), h('b', null, inr(paise(orderTotal))))]
      : h('div', { class: 'fo-empty' }, h('p', null, 'The pieces and prices agreed with the client.'),
          h('button', { class: 'btn', onclick: () => lineSheet() }, icon('plus'), 'Add a piece'))),
    (d.invoices || []).length > 0 && h('div', { class: 'panel list fo-inv' }, d.invoices.map((iv) => h('a', { class: 'row', href: `#/me/invoices/${iv.id}` },
      h('span', { class: 'fo-inv-ic' }, icon('file')),
      h('div', { class: 'grow' }, h('div', { class: 't' }, `Invoice ${iv.number}`), h('div', { class: 's' }, `${INV_STATUS[iv.status] || iv.status} · ${fmtDate(iv.issued_on)}`)),
      h('div', { class: 'end' }, inr(paise(iv.total))), icon('right', 'chev')))),
    lines.length > 0 && h('button', { class: 'btn block fo-gen', onclick: generateInvoice }, icon('file'), (d.invoices || []).length ? 'Generate another invoice' : 'Generate invoice'));

  // An invoice that starts from the final order; other services and charges get added in the same sheet.
  async function generateInvoice() {
    try {
      const lk = await store.lookups();
      const c = (lk.clients || []).find((x) => x.id === p.client_id);
      const { openInvoiceForm } = await forms('invoice');
      const { SECTION_TYPES } = await import('../invoice/model.js');
      const preset = {
        project_id: p.id, client_id: p.client_id || null, bill_name: c?.name || p.client_name || '',
        bill_lines: c ? [c.address, c.phone].filter(Boolean).join('\n') : '',
        sections: [{ type: 'products', ...SECTION_TYPES.products, title: 'Final order', qty_label: 'Qty', rate_label: 'Price each',
          items: lines.map((i) => ({ description: i.piece, qty: Number(i.quantity), rate: i.unit_price == null ? '' : Number(i.unit_price) })) }],
      };
      if (await openInvoiceForm(null, { preset })) store.changed();
    } catch (e) { toastError(e); }
  }

  function lineSheet(line = null) {
    const piece = input({ value: line?.piece || '', placeholder: 'e.g. Black 180 ml cup', autocapitalize: 'sentences', autofocus: true });
    const qty = input({ type: 'number', inputmode: 'numeric', min: '1', step: 'any', value: line ? qtyText(line.quantity) : '', placeholder: '1' });
    const price = input({ type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: line?.unit_price ?? '', placeholder: '0' });
    const fPiece = field('Piece', piece, { full: true });
    const save = h('button', { class: 'btn primary' }, line ? 'Save' : 'Add');
    const more = line ? null : h('button', { class: 'btn' }, 'Add another');
    const fQty = field('Quantity', qty);
    const sh = sheet({ title: line ? 'Edit piece' : 'Add a piece', body: h('div', { class: 'form' }, h('div', { class: 'fields' }, fPiece,
        fQty, field('Price per piece (₹)', price, { optional: true }))), foot: [more, save].filter(Boolean) });
    if (line) addDelete(sh, 'Remove from the order', async (s2) => {
      try { await api.remove('project_order_items', line.id); await s2.close(); toast(`${line.piece} removed`); store.changed(); } catch (e) { toastError(e); }
    });
    async function commit(again) {
      if (!piece.value.trim()) { fPiece.setError('Name the piece.'); return; }
      const q = qty.value.trim() === '' ? 1 : Number(qty.value);
      if (!(q > 0)) { fQty.setError('Enter how many, like 13.'); return; }
      fQty.setError('');
      save.disabled = true; if (more) more.disabled = true;
      try {
        await api.save('project_order_items', { id: line?.id, project_id: p.id, piece: piece.value.trim(), quantity: q,
          unit_price: price.value === '' ? null : Number(price.value), position: line ? line.position : lines.length + 1 });
        store.changed();
        if (again) { lines.push({ quantity: q }); piece.value = ''; qty.value = ''; price.value = ''; piece.focus(); toast('Added'); save.disabled = false; more.disabled = false; }
        else await sh.close();
      } catch (e) { toastError(e); save.disabled = false; if (more) more.disabled = false; }
    }
    save.onclick = () => commit(false);
    if (more) more.onclick = () => commit(true);
  }

  const made = d.pieces?.length ? h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'In the Gallery')),
    h('div', { class: 'panel pad' }, h('div', { class: 'pgrid' }, d.pieces.map((x) => h('a', { class: 'pg-tile pg-link', href: `#/inventory/${x.id}`, title: x.name },
      x.image_thumb || x.image_path ? simg(x.image_thumb || x.image_path, { alt: x.name }) : icon('inventory'))))))
    : null;
  // Images: references, work in progress and the final piece, each with its own add and remove.
  const IMG_KINDS = [['reference', 'Reference'], ['wip', 'Work in progress'], ['final', 'Final piece']];
  // Photos taken at any stage before the last one (a firing, a glaze test) are work in progress too.
  // They show here, and in Pieces → Studio, and stay looked after on their stage.
  const stagePhotos = stages.slice(0, -1).flatMap((st) => (st.media || []).filter((m) => (m.mime || 'image/').startsWith('image/')).map((m) => ({ ...m, stage_name: st.name })));
  const refs = h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Images')),
    h('div', { class: 'panel pad pj-images' }, IMG_KINDS.map(([k, label]) => h('div', { class: 'pj-imgs' },
      h('h3', null, label, (n => n ? h('span', { class: 'n' }, n) : '')(byKind[k].length + (k === 'wip' ? stagePhotos.length : 0))),
      k === 'final' && h('p', { class: 'pj-imgs-hint' }, 'These also go to the Gallery, with the client’s price.'),
      photoGrid({ media: byKind[k], fixed: k === 'wip' ? stagePhotos : [], kind: k, links: { project_id: p.id }, title: `${p.name} · ${label}`, onChange: () => store.changed() }).el))));

  // ---------------------------------------------------------------- sync stages with another project
  // A small project usually rides along with a bulk one so they fire together. Syncing copies the bulk
  // project's stages and deadlines and keeps them the same from then on.
  const syncBox = (() => {
    if (d.synced_with) {
      const w = d.synced_with;
      return h('div', { class: 'sync-card on' },
        h('span', { class: 'sync-ic' }, icon('link')),
        h('div', { class: 'grow' },
          h('div', { class: 'sync-t' }, 'Synced with ', h('a', { href: `#/projects/${w.id}` }, w.name)),
          h('div', { class: 'sync-s' }, 'Stages, deadlines and ticks come from there.')),
        h('button', { class: 'link-btn', onclick: stopSync }, 'Stop'));
    }
    if (d.synced_here.length) {
      return h('div', { class: 'sync-card' },
        h('span', { class: 'sync-ic' }, icon('link')),
        h('div', { class: 'grow' },
          h('div', { class: 'sync-t' }, 'Synced here: ', d.synced_here.map((f, i) => [i ? ', ' : '', h('a', { href: `#/projects/${f.id}` }, f.name)])),
          h('div', { class: 'sync-s' }, `Changes here update ${d.synced_here.length === 1 ? 'it' : 'them'} too.`)));
    }
    if (p.status === 'completed' || p.archived_at || p.category !== 'small') return '';   // only small projects ride along
    return h('button', { type: 'button', class: 'sync-card sync-cta', onclick: pickLeader },
      h('span', { class: 'sync-ic' }, icon('link')),
      h('div', { class: 'grow' },
        h('div', { class: 'sync-t' }, 'Sync stages with a bulk project'),
        h('div', { class: 'sync-s' }, 'Use its stages and deadlines, so both go in the kiln together.')),
      icon('right', 'chev'));
  })();
  async function pickLeader() {
    const list = (await api.rpc('project_list')).filter((x) => x.id !== p.id && !x.archived_at && ['active', 'on_hold'].includes(x.status) && !x.follows_project_id);
    const bulk = list.filter((x) => x.category === 'bulk'), other = list.filter((x) => x.category !== 'bulk');
    const row = (x) => h('button', { type: 'button', class: 'sync-pick', onclick: () => confirmSync(x) },
      h('div', { class: 'grow' }, h('div', { class: 'sync-t' }, x.name),
        h('div', { class: 'sync-s' }, [x.client_name, x.current_stage && (x.current_stage_due ? `${x.current_stage} by ${fmtDate(x.current_stage_due)}` : x.current_stage)].filter(Boolean).join(', '))),
      icon('right', 'chev'));
    const body = h('div', { class: 'sync-list' },
      !list.length && h('p', { class: 'muted' }, 'No other ongoing projects to sync with.'),
      bulk.length > 0 && [h('h3', null, 'Bulk projects'), h('div', { class: 'panel list' }, bulk.map(row))],
      other.length > 0 && [h('h3', null, bulk.length ? 'Other projects' : 'Ongoing projects'), h('div', { class: 'panel list' }, other.map(row))]);
    const sh = sheet({ title: 'Sync stages with', body });
    async function confirmSync(x) {
      const ok = await confirmSheet(`Sync with ${x.name}?`,
        `${p.name} will use the stages and deadlines of ${x.name}, and keep them the same from now on. Its photos and notes stay.`, { confirm: 'Sync stages', danger: false });
      if (!ok) return;
      try { await api.rpc('project_sync', { pid: p.id, leader: x.id }); await sh.close(); toast(`Synced with ${x.name}`); store.changed(); }
      catch (e) { toastError(e); }
    }
  }
  async function stopSync() {
    const ok = await confirmSheet('Stop syncing?', `The stages stay as they are now, and ${p.name} won’t follow ${d.synced_with.name} any more.`, { confirm: 'Stop syncing', danger: false });
    if (!ok) return;
    try { await api.rpc('project_sync', { pid: p.id, leader: null }); toast('Stopped syncing'); store.changed(); } catch (e) { toastError(e); }
  }

  page.append(h('div', { class: 'grid2 pj-grid' }, h('div', null, briefCard || '', syncBox, tl), h('div', null, money, made || '', refs)));
  void clear;
}
