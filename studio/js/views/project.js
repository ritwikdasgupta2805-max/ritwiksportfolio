import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, fmtDate, fmtDateTime, dueText, relDay, statusTag, PROJECT_STATUS, STAGE_STATUS, paise, inr, simg, toast, toastError,
  field, input, textarea, seg, todayISO, isoOfTs, daysBetween, plural } from '../ui.js';
import { icon } from '../icons.js';
import { moreButton, confirmSheet } from '../ui.js';
import { stageTiles, stageGlaze } from './project-bits.js';
import { imagePicker, lightbox } from '../images.js';
import { orderBlock, txRows } from './shared.js';

const forms = (m) => import(`../forms/${m}.js`);
let openStage = null;

export async function render(page, [id]) {
  page.append(skeleton(6));
  const d = await api.rpc('project_detail', { pid: id });
  const p = d.project;
  page.replaceChildren();
  const today = todayISO();

  const done = d.stages.filter((s) => s.status === 'completed').length;
  const current = d.stages.find((s) => s.status !== 'completed');
  const overdue = d.stages.filter((s) => s.status !== 'completed' && s.planned_date && s.planned_date < today);
  let line;
  if (p.status === 'completed' || !current) line = [h('b', null, `All ${d.stages.length} stages are complete.`)];
  else if (overdue.length) line = [h('b', null, `${overdue[0].name} is ${plural(daysBetween(overdue[0].planned_date, today), 'day')} overdue.`), ` It was due ${fmtDate(overdue[0].planned_date)}; ${done} of 8 stages are done.`];
  else line = [h('b', null, `Now at ${current.name}.`), ` ${current.planned_date ? dueText(current.planned_date) + '; ' : ''}${done} of 8 stages are done.`];

  page.append(
    h('a', { class: 'back', href: '#/projects' }, icon('left'), 'Projects'),
    h('header', { class: 'head' },
      h('div', null, h('h1', null, p.name), h('p', { class: 'sub' }, p.code, p.client_id ? [', for ', h('a', { href: `#/clients/${p.client_id}` }, p.client_name)] : '')),
      h('div', { class: 'actions' }, moreButton(p.name, [
        { label: 'Edit project', icon: 'edit', onClick: () => forms('project').then((m) => m.openProjectForm(d)) },
        { label: 'Add an order', icon: 'order', onClick: () => forms('order').then((m) => m.openOrderForm(null, { project_id: p.id, client_id: p.client_id, navigate: false })) },
        { label: 'Add a payment or cost', icon: 'finance', onClick: () => forms('transaction').then((m) => m.openTransactionForm(null, { project_id: p.id, client_id: p.client_id })) },
        { label: 'Archive project', icon: 'archive', danger: true, onClick: archive },
      ]))),
    h('div', { class: 'proj-hero' },
      h('div', { class: 'status-line' }, line),
      stageTiles(d.stages, false, true, true),
      h('div', { class: 'facts' },
        ['on_hold', 'cancelled'].includes(p.status) && statusTag(PROJECT_STATUS, p.status),
        h('span', null, 'Deadline ', p.deadline ? h('b', { class: p.deadline < today && p.status !== 'completed' ? 'out' : '' }, fmtDate(p.deadline)) : h('b', { class: 'muted' }, 'not set')),
        p.start_date && h('span', null, 'Started ', h('b', null, fmtDate(p.start_date))))));

  async function archive() {
    if (!(await confirmSheet('Archive this project?', 'It will be hidden from Projects. Its orders and payments stay in Finance and in the client’s history.', { confirm: 'Archive' }))) return;
    try {
      await api.remove('projects', p.id); store.changed();
      toast('Project archived', { undo: async () => { await api.restore('projects', p.id); store.changed(); } });
      location.hash = '#/projects';
    } catch (e) { toastError(e); }
  }

  // ---------------------------------------------------------------- the stage in hand, front and centre
  if (current && p.status !== 'completed') {
    const due = current.planned_date ? (current.planned_date < today ? dueText(current.planned_date) : `Due ${relDay(current.planned_date).toLowerCase() === 'today' ? 'today' : fmtDate(current.planned_date)}`) : 'No deadline set';
    const doneBtn = h('button', { class: 'btn primary', onclick: () => toggle(current, doneBtn) }, icon('check'), 'Mark done');
    page.append(h('div', { class: 'now-card', style: { '--tc': stageGlaze(current.position) } },
      h('div', { class: 'now-top' },
        h('div', null, h('div', { class: 'eyebrow' }, `Stage ${current.position} of 8`), h('div', { class: 'now-name' }, current.name),
          h('div', { class: current.planned_date && current.planned_date < today ? 'out now-due' : 'now-due' }, due)),
        h('div', { class: 'now-actions' }, doneBtn,
          h('button', { class: 'btn', onclick: () => { openStage = current.id; renderStages(); stageList.querySelector('.stage-edit')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 'Add notes or photos'))),
      current.notes && h('div', { class: 'notes' }, current.notes)));
  }

  // ---------------------------------------------------------------- stages
  const stageList = h('div', { class: 'stage-list' });
  const renderStages = () => clear(stageList, d.stages.map((s) => stageRow(s)));
  function stageRow(s) {
    const isOver = s.status !== 'completed' && s.planned_date && s.planned_date < today;
    const doneOn = isoOfTs(s.completed_at);
    let cmp = null;
    if (s.status === 'completed' && s.planned_date && doneOn) {
      const diff = daysBetween(s.planned_date, doneOn);
      cmp = diff > 0 ? h('span', { class: 'late-by' }, `${plural(diff, 'day')} late`) : diff < 0 ? h('span', { class: 'early' }, `${plural(-diff, 'day')} early`) : h('span', { class: 'early' }, 'On time');
    }
    const dot = h('button', { class: 'dot', 'aria-label': s.status === 'completed' ? `Reopen ${s.name}` : `Mark ${s.name} complete`,
      onclick: () => toggle(s, dot) }, s.status === 'completed' ? icon('check') : String(s.position));
    const row = h('div', { class: `stage ${s.status} ${isOver ? 'overdue' : ''}`, style: { '--tc': stageGlaze(s.position) } },
      dot,
      h('div', null,
        h('div', { class: 'name' }, s.name),
        h('div', { class: 'meta' },
          s.planned_date ? h('span', { class: isOver ? 'late-by' : '' }, s.status === 'completed' ? `Planned ${fmtDate(s.planned_date)}` : isOver ? dueText(s.planned_date) : `Due ${fmtDate(s.planned_date)}`) : h('span', null, 'No deadline'),
          s.completed_at && h('span', null, `Completed ${fmtDateTime(s.completed_at)}`),
          cmp,
          ['in_progress', 'on_hold'].includes(s.status) && h('span', null, STAGE_STATUS[s.status])),
        s.notes && h('div', { class: 'notes' }, s.notes),
        s.media.length > 0 && h('div', { class: 'imgs' }, s.media.map((m, i) => simg(m.thumb_path || m.path, { alt: '', onclick: () => lightbox(s.media.map((x) => ({ ...x, title: s.name })), i) })))),
      h('button', { class: 'icon-btn', 'aria-label': `Edit ${s.name}`, onclick: () => { openStage = openStage === s.id ? null : s.id; renderStages(); } }, icon(openStage === s.id ? 'x' : 'edit')),
      openStage === s.id && stageEditor(s));
    return row;
  }
  async function toggle(s, dot) {
    const next = s.status === 'completed' ? 'in_progress' : 'completed';
    dot.disabled = true;
    try {
      const r = await api.save('project_stages', { id: s.id, status: next });
      Object.assign(s, r);
      if (next === 'completed') {
        toast(`${s.name} completed`, { undo: async () => { await api.save('project_stages', { id: s.id, status: 'in_progress' }); store.changed(); } });
        // Start the next stage automatically.
        const nxt = d.stages.find((x) => x.position === s.position + 1 && x.status === 'not_started');
        if (nxt) await api.save('project_stages', { id: nxt.id, status: 'in_progress' });
        if (s.position === 8 && p.status !== 'completed') await api.save('projects', { id: p.id, status: 'completed' });
      } else toast(`${s.name} reopened`);
      store.changed();
    } catch (e) { toastError(e); dot.disabled = false; }
  }
  function stageEditor(s) {
    let status = s.status;
    const st = seg(Object.entries(STAGE_STATUS), status, (v) => { status = v; doneWrap.classList.toggle('hidden', v !== 'completed'); });
    const planned = input({ type: 'date', value: s.planned_date || '' });
    const doneDate = input({ type: 'date', value: isoOfTs(s.completed_at) || today, max: today });
    const doneWrap = h('div', { class: status === 'completed' ? '' : 'hidden' }, field('Completed on', doneDate, { hint: 'Filled in automatically when you mark the stage complete.' }));
    const notes = textarea({ value: s.notes || '', rows: 3 });
    const photos = imagePicker({ existing: s.media, kind: 'stage', links: { stage_id: s.id, project_id: p.id }, label: 'Add photos' });
    const saveBtn = h('button', { class: 'btn primary sm', onclick: async () => {
      saveBtn.disabled = true;
      try {
        const rec = { id: s.id, status, planned_date: planned.value || null, notes: notes.value };
        if (status === 'completed') {
          const was = isoOfTs(s.completed_at);
          if (s.status === 'completed' && doneDate.value && doneDate.value !== was) rec.completed_at = `${doneDate.value}T12:00:00+05:30`;
          if (s.status !== 'completed' && doneDate.value && doneDate.value !== today) rec.completed_at = `${doneDate.value}T12:00:00+05:30`;
        }
        await api.save('project_stages', rec);
        openStage = null;
        toast(`${s.name} saved`);
        store.changed();
      } catch (e) { toastError(e); saveBtn.disabled = false; }
    } }, 'Save stage');
    return h('div', { class: 'stage-edit form' },
      h('div', { style: { overflowX: 'auto' } }, st),
      h('div', { class: 'fields' }, field('Deadline', planned), doneWrap),
      field('Notes', notes),
      h('div', { class: 'field' }, h('span', null, 'Photos and attachments'), photos.el),
      h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } },
        h('button', { class: 'btn ghost sm', onclick: () => { openStage = null; renderStages(); } }, 'Cancel'), saveBtn));
  }
  renderStages();

  // ---------------------------------------------------------------- right column
  const orders = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Order details'),
      h('button', { class: 'btn sm', onclick: () => forms('order').then((m) => m.openOrderForm(null, { project_id: p.id, client_id: p.client_id, navigate: false })) }, icon('plus'), d.orders.length ? 'Add order' : 'Add order details')),
    d.orders.length ? h('div', { class: 'panel' }, d.orders.map((o) => orderBlock(o, { showClient: false })))
      : h('div', { class: 'panel pad muted' }, p.expected_order ? `Expected: ${p.expected_order}` : 'No products listed yet. Add the pieces, quantities and sizes the client wants.'));

  const t = d.totals;
  const money = h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Transactions'),
      h('button', { class: 'btn sm', onclick: () => forms('transaction').then((m) => m.openTransactionForm(null, { project_id: p.id, client_id: p.client_id })) }, icon('plus'), 'Add')),
    h('div', { class: 'figures', style: { gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: '12px' } },
      h('div', null, h('div', { class: 'k' }, 'Received'), h('div', { class: 'v in', style: { fontSize: '22px' } }, inr(paise(t.received)))),
      h('div', null, h('div', { class: 'k' }, 'Spent'), h('div', { class: 'v out', style: { fontSize: '22px' } }, inr(paise(t.sent)))),
      h('div', null, h('div', { class: 'k' }, 'Still due'), h('div', { class: 'v', style: { fontSize: '22px' } }, inr(paise(t.outstanding))))),
    d.transactions.length ? h('div', { class: 'panel list' }, txRows(d.transactions, { hideProject: true })) : h('div', { class: 'panel pad muted' }, 'No payments or costs linked to this project yet.'));

  const refPicker = imagePicker({ existing: d.references, kind: 'reference', links: { project_id: p.id }, label: 'Add references' });
  const refs = h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'References and inspiration')),
    h('div', { class: 'panel pad' }, d.references.length ? h('div', { class: 'gallery', style: { columns: '3 100px', marginBottom: '12px' } },
      d.references.map((m, i) => h('div', { class: 'g-item', style: { marginBottom: '8px' }, onclick: () => lightbox(d.references.map((x) => ({ ...x, title: p.name })), i) },
        h('div', { class: 'ph' }, simg(m.thumb_path || m.path))))) : null,
      h('details', { class: 'more', open: !d.references.length || undefined }, h('summary', null, d.references.length ? 'Add or remove images' : 'Add images', icon('down')), h('div', { style: { marginTop: '12px' } }, refPicker.el))));

  const about = (p.description || p.expected_order || p.notes) && h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Brief')),
    h('div', { class: 'panel pad', style: { display: 'grid', gap: '12px', whiteSpace: 'pre-wrap' } },
      p.description && h('div', null, p.description),
      p.expected_order && h('div', null, h('div', { class: 'muted', style: { fontSize: '13.5px', fontWeight: 600 } }, 'Expected order'), p.expected_order),
      p.notes && h('div', null, h('div', { class: 'muted', style: { fontSize: '13.5px', fontWeight: 600 } }, 'Notes'), p.notes)));

  page.append(h('div', { class: 'grid2' },
    h('div', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Stages')),
      h('div', { class: 'panel', style: { padding: '4px 18px' } }, stageList), about),
    h('div', null, orders, money, refs)));
  void relDay;
}
