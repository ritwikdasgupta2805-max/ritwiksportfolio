// Today: what needs doing, with the action right on the row; then the month in one line.
import { resize } from '../motion.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, paise, inr, fmtDate, dueText, relDay, skeleton, MONTHS_LONG, todayISO, plural, toast, toastError, greeting, freeLine, put, txSigned } from '../ui.js';
import { quoteOfTheDay } from '../quotes.js';
import { tipsOfTheDay } from '../tips.js';
import { pieceOfTheDay, museumOf } from '../piece-of-day.js';
import { mountBackdrop, parallax } from '../backdrop.js';
import { icon } from '../icons.js';
import { catTag, dueLine, startedText } from './project-bits.js';
import { todoRow, groupTodos, setDone, addDays } from '../todo.js';

const forms = (m) => import(`../forms/${m}.js`);
const SHOW = 4;


export async function render(page) {
  const head = h('div', { class: 'today' }, h('h1', null, greeting()), h('p', null, ' '));
  put(page, head, skeleton(4));
  const [d, todos] = await Promise.all([api.rpc('dashboard'), api.rpc('todo_list').catch(() => null)]);
  page.lastChild.remove();

  const today = todayISO();
  mountBackdrop(pieceOfTheDay(today));

  // ---------------------------------------------------------------- one list of things to do
  // Up next: everything waiting to be done, project stages and dated to-dos together. Late first, then by date,
  // for the next two weeks (the same window as the stages).
  const t0 = todayISO(), horizon = addDays(t0, 14);
  const dueTodos = (todos || []).filter((t) => !t.done && t.due_on && t.due_on <= horizon);
  const tasks = [
    ...d.overdue.map((s) => ({ kind: 'stage', s, late: true, sort: '0' + s.planned_date })),
    ...d.upcoming.map((s) => ({ kind: 'stage', s, late: false, sort: '2' + s.planned_date })),
    ...dueTodos.map((t) => ({ kind: 'todo', t, late: t.due_on < t0, sort: (t.due_on < t0 ? '0' : '2') + t.due_on })),
  ].sort((a, b) => a.sort.localeCompare(b.sort));

  const summary = [];
  if (d.overdue.length) summary.push([h('b', null, `${plural(d.overdue.length, 'stage')} overdue`)]);
  if (d.upcoming.length) summary.push([h('b', null, plural(d.upcoming.length, 'deadline')), ' in the next two weeks']);
  clear(head,
    h('div', { class: 'today-top' },
      h('div', null, h('h1', null, greeting())),
      h('button', { class: 'btn primary new-btn desk-only', onclick: () => import('../app.js').then((m) => m.quickAdd()) }, icon('plus'), 'New')),
    '');

  const list = h('div', { class: 'panel list upnext' });
  let expanded = false;
  function drawTasks() {
    const shown = expanded ? tasks : tasks.slice(0, SHOW);
    clear(list, shown.map(taskRow), tasks.length > SHOW && h('button', { class: 'row more-row', onclick: () => resize(() => list, () => { expanded = !expanded; drawTasks(); }) },
      expanded ? 'Show less' : `Show ${tasks.length - SHOW} more`));
  }
  function taskRow(t) {
    if (t.kind === 'todo') {
      const td = t.t;
      const done = h('button', { class: 'check', 'aria-label': `Mark ${td.title} done` }, icon('check'));
      const who = (td.tag_clients || []).map((c) => c.name).join(', ');
      const row = h('div', { class: 'row task' },
        done,
        h('button', { type: 'button', class: 'grow task-open', onclick: () => import('../forms/todo.js').then((m) => m.openTodoForm(td)) },
          h('div', { class: 't' }, td.title), h('div', { class: 's' }, who || 'To-do')),
        h('div', { class: 'end when ' + (t.late ? 'out' : 'ink2') }, t.late ? dueText(td.due_on) : relDay(td.due_on)));
      done.onclick = async () => {
        done.classList.add('on'); done.disabled = true;
        const ok = await setDone(td, true);
        if (ok) row.classList.add('leaving'); else { done.classList.remove('on'); done.disabled = false; }
      };
      return row;
    }
    if (t.kind === 'stage') {
      const s = t.s;
      const done = h('button', { class: 'check', 'aria-label': `Mark ${s.name} done` }, icon('check'));
      const row = h('div', { class: 'row task' },
        done,
        h('a', { class: 'grow', href: `#/projects/${s.project_id}` }, h('div', { class: 't' }, s.name), h('div', { class: 's' }, s.project_name)),
        h('div', { class: 'end when ' + (t.late ? 'out' : 'ink2') }, t.late ? dueText(s.planned_date) : relDay(s.planned_date)));
      done.onclick = async () => {
        done.classList.add('on'); done.disabled = true;
        try {
          await api.save('project_stages', { id: s.id, status: 'completed' });
          import('../firing-date.js').then((m) => m.askFiringDate(s));   // a firing stage: when was it fired?
          if (/deliver/i.test(s.name)) import('../confetti.js').then((m) => m.celebrate('Delivered', s.project_name));
          row.classList.add('leaving');
          toast(`${s.name} done`, { undo: async () => { await api.save('project_stages', { id: s.id, status: 'in_progress' }); store.changed(); } });
          setTimeout(() => store.changed(), 380);
        } catch (e) { toastError(e); done.classList.remove('on'); done.disabled = false; }
      };
      return row;
    }
    const o = t.o;
    return h('div', { class: 'row task' },
      h('span', { class: 'check money' }, '₹'),
      h('a', { class: 'grow', href: o.kind === 'project' ? `#/projects/${o.id}` : `#/orders/${o.id}` }, h('div', { class: 't' }, `${inr(paise(o.outstanding))} from ${o.client_name || 'client'}`), h('div', { class: 's' }, o.name)),
      h('button', { class: 'btn sm', onclick: () => forms('transaction').then((m) => m.openTransactionForm(null, o.kind === 'project'
        ? { direction: 'in', project_id: o.id, client_id: o.client_id, amount: o.outstanding } : { direction: 'in', order_id: o.id })) }, 'Record'));
  }
  drawTasks();

  // ---------------------------------------------------------------- the month, in one line
  const m = d.month;
  const inc = paise(m.income), exp = paise(m.expense), pinc = paise(m.prev_income);
  const change = pinc > 0 ? Math.round(((inc - pinc) / pinc) * 100) : null;
  // Net is the headline, with earned and spent under it. Whole rupees only.
  const whole = (v) => Math.round(v / 100) * 100;
  const month = h('a', { class: 'panel month-card', href: '#/finance', 'aria-label': `This month: earned ${inr(whole(inc))}, spent ${inr(whole(exp))}` },
    h('div', { class: 'mc-left' },
      h('div', { class: 'k' }, 'Net this month'),
      h('div', { class: 'mc-net' + (inc - exp < 0 ? ' neg' : '') }, inr(whole(inc - exp), { sign: true })),
      h('div', { class: 'mc-split' },
        h('div', null, h('span', { class: 'dot in' }), h('span', { class: 'k' }, 'Earned'), h('b', null, inr(whole(inc)))),
        h('div', null, h('span', { class: 'dot out' }), h('span', { class: 'k' }, 'Spent'), h('b', null, inr(whole(exp)))))),
    icon('right', 'chev'));

  // ---------------------------------------------------------------- projects and activity
  const projects = d.active_projects.length > 0 && h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Projects'), d.active_project_count > 3 && h('a', { class: 'link', href: '#/projects' }, 'See all')),
    // Same as the Projects list: name with its type, the client, and when.
    h('div', { class: 'panel list' }, d.active_projects.slice(0, 3).map((p) => h('a', { class: 'row dp-row', href: `#/projects/${p.id}` },
      h('div', { class: 'grow' },
        h('div', { class: 't pr-title' }, h('span', null, p.name), catTag(p.category)),
        p.client_name && h('div', { class: 's' }, p.client_name),
        p.current_stage && h('div', { class: 'dp-when' }, p.start_date === null ? 'Not started yet'
          : p.current_stage_due ? dueLine(p.current_stage_due, today) : startedText(p.current_stage_started, today))),
      icon('right', 'chev')))));

  // Latest money in or out. An invoice payment is stored as a row per service; add its parts back into one amount.
  const recent = (() => {
    const t = d.recent_transactions[0];
    if (!t) return null;
    const key = (x) => x.invoice_id && !x.reverses_id && x.direction === 'in' ? `${x.invoice_id}|${x.occurred_on}|${x.method}` : null;
    const k = key(t);
    const parts = k ? d.recent_transactions.filter((x) => key(x) === k) : [t];
    return { t, parts, total: parts.reduce((a, x) => a + paise(x.amount), 0) };
  })();
  const activity = recent && h('section', null,
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Recent'), h('a', { class: 'link', href: '#/finance?tx=all' }, 'See all')),
    h('div', { class: 'panel list' }, [recent].map(({ t, parts, total }) => h('div', { class: 'row', onclick: async () => {
      if (parts.length > 1) { location.hash = '#/finance?tx=all'; return; }   // the Ledger shows the split
      const full = await api.rpc('transaction_get', { tid: t.id });
      if (full) forms('transaction').then((f) => f.openTransactionForm(full));
    } },
      h('span', { class: 'dir-dot ' + t.direction }, icon(t.direction)),
      h('div', { class: 'grow' }, h('div', { class: 't' }, t.person_name || t.client_name || t.description || (t.direction === 'in' ? 'Money earned' : 'Money spent')),
        h('div', { class: 's' }, [parts.length > 1 ? `Invoice ${t.invoice_number}` : t.category_name, relDay(t.occurred_on)].filter(Boolean).join(', '))),
      h('div', { class: 'end tx-amt ' + t.direction }, txSigned(t.direction, total))))));

  // A suggestion when pieces on parulsao.com aren't in the inventory yet (loads on its own; never holds up Today).
  const webSlot = h('div', { class: 'web-slot' });
  import('../website.js').then((m) => m.loadWebsite().then((w) => { const c = m.nudgeForToday(w); if (c) webSlot.append(c); })).catch(() => {});

  put(page, head, webSlot,
    h('div', { class: 'grid2' },
      // Up next only appears when something is waiting
      tasks.length || projects ? h('div', null,
        tasks.length ? h('div', { class: 'sec-row', style: { marginTop: '8px' } }, h('h2', { class: 'sec' }, 'Up next')) : '',
        tasks.length ? list : '',
        projects) : '',
      // the month only once something was earned or spent in it (a ₹0 card and "down 100%" say nothing)
      h('div', null, (inc || exp) ? [h('div', { class: 'sec-row', style: { marginTop: '8px' } }, h('h2', { class: 'sec' }, MONTHS_LONG[+today.slice(5, 7) - 1]),
        change != null && h('span', { class: 'muted', style: { fontSize: '14px', fontWeight: 500 } }, `Income ${change >= 0 ? 'up' : 'down'} ${Math.abs(change)}% on last month`)),
        month] : null, activity)),
    todos ? todoCard(todos) : '');

  const q = quoteOfTheDay(today);
  page.append(dailyPiece(today), tipsCard(tipsOfTheDay(today)),
    h('figure', { class: 'daily-quote' }, h('blockquote', null, `“${q.text}”`), h('figcaption', null, q.by)));   // the quote closes the page
  parallax(page);
}

// Joins phrases (arrays of text and <b> nodes) into one sentence: "a, b and c".
function sentence(parts) {
  const out = [];
  parts.forEach((p, i) => { if (i) out.push(i === parts.length - 1 ? ' and ' : ', '); out.push(...p); });
  const first = out[0];
  if (first instanceof Node) first.textContent = first.textContent[0].toUpperCase() + first.textContent.slice(1);
  return out;
}


// One ceramic piece a day from the V&A or The Met, photographed by the museum.
function dailyPiece(today) {
  const p = pieceOfTheDay(today);
  const fig = h('figure', { class: 'daily-piece' });
  const img = h('img', { alt: `${p.title} by ${p.artist}`, decoding: 'async' });
  import('../images.js').then((m) => m.loadWhole(img, p.image)).then((whole) => {
    if (whole) { fig.classList.add('shown'); return; }
    img.onload = () => fig.classList.add('shown');            // last try: the plain link
    img.onerror = () => fig.remove();
    if (img.complete && img.naturalWidth) fig.classList.add('shown');
  });
  fig.append(
    h('p', { class: 'dp-head' }, 'Inspiration for the day'),
    h('div', { class: 'dp-wrap' }, h('button', { type: 'button', class: 'dp-frame', 'aria-label': `See ${p.title} full size`,
      onclick: () => import('../images.js').then((m) => m.lightbox([{ url: img.currentSrc || p.image, title: p.title, attrs: [p.artist], link: { href: p.url, label: `See it at ${museumOf(p).short}` } }])) }, img), pieceHeart(p)),
    h('figcaption', null, h('i', { class: 'dp-title' }, p.title), h('i', { class: 'dp-artist' }, p.artist)),
    h('small', null, museumOf(p).museum));
  return fig;
}

// ♡ on the day's piece keeps it under Me → Saved
function pieceHeart(p) {
  const b = h('button', { type: 'button', class: 'dp-heart', 'aria-pressed': 'false', 'aria-label': 'Save this piece' }, icon('heart'));
  import('../saved-tips.js').then(async (m) => { if ((await m.heartedPieces()).has(p.id)) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); } });
  b.onclick = async () => {
    const on = !b.classList.contains('on');
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.classList.remove('pop'); void b.offsetWidth; if (on) b.classList.add('pop');
    try {
      const m = await import('../saved-tips.js'); await m.setPieceHeart(p, on);
      if (on) toast('Saved to Me \u2192 Saved');
    } catch (e) { b.classList.toggle('on', !on); toastError(e); }
  };
  return b;
}

// To do on Today: what isn't in Up next (no date, or later than two weeks out).
function todoCard(list) {
  const g = groupTodos(list);
  const horizon = addDays(todayISO(), 14);   // anything due before this is in Up next already
  const open = [...g.upcoming.filter((t) => t.due_on > horizon), ...g.someday];
  if (!open.length) return '';
  const shown = open.slice(0, 5);
  return h('section', { class: 'today-todo' },
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'To do'),
      h('a', { class: 'see-all', href: '#/me?tab=todo' }, open.length > shown.length ? `See all ${open.length}` : 'See all')),
    h('div', { class: 'todo-list panel' },
      shown.map((t) => todoRow(t, { compact: true }))));
}

// Five tips as cards you swipe through, each tinted by its subject.
export const TIP_GLAZE = { Throwing: 'cobalt', Trimming: 'turquoise', Handbuilding: 'copper', Drying: 'honey', 'Clay body': 'chun', Glazing: 'jade', Firing: 'copper', Surface: 'iris', Studio: 'midnight',
  'Glaze chemistry': 'jade', 'Special firings': 'copper', 'Form and design': 'cobalt', 'Commissions and business': 'midnight', Teaching: 'honey', 'Materials in India': 'chun', 'Repairs and rescue': 'turquoise', 'Learning from masters': 'iris', 'Ideation and experiments': 'honey' };
// ♡ on a tip keeps it under Me → Tips
function heartBtn(tip) {
  const b = h('button', { type: 'button', class: 'tip-heart', 'aria-pressed': 'false', 'aria-label': 'Save this tip' }, icon('heart'));
  import('../saved-tips.js').then(async (m) => { if ((await m.hearted()).has(tip.text)) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); } });
  b.onclick = async () => {
    const on = !b.classList.contains('on');
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.classList.remove('pop'); void b.offsetWidth; if (on) b.classList.add('pop');
    try {
      const m = await import('../saved-tips.js'); await m.setHeart(tip, on);
      if (on) toast('Saved to Me \u2192 Saved');
    } catch (e) { b.classList.toggle('on', !on); toastError(e); }
  };
  return b;
}

function tipsCard(tips) {
  const track = h('div', { class: 'tip-track', tabindex: 0, 'aria-label': 'Five tips for today' },
    tips.map((t, i) => h('article', { class: 'tip', style: { '--tip': `var(--g-${TIP_GLAZE[t.subject] || 'cobalt'})` }, 'aria-label': `Tip ${i + 1} of ${tips.length}` },
      h('div', { class: 'tip-top' }, h('span', { class: 'tip-subject' }, t.subject), heartBtn(t)),
      h('p', null, t.text))));
  const dots = h('div', { class: 'tip-dots', 'aria-hidden': 'true' }, tips.map((_, i) => h('span', { class: i ? '' : 'on' })));
  let raf;
  track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    const w = track.firstElementChild.getBoundingClientRect().width + 12;
    const i = Math.round(track.scrollLeft / w);
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
  }); });
  return h('section', { class: 'daily-tips' }, h('p', { class: 'dp-head' }, 'Five tips for today'), track, dots);
}
