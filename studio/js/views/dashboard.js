// Today: what needs doing, with the action right on the row; then the month in one line.
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, paise, inr, fmtDate, dueText, relDay, skeleton, MONTHS_LONG, todayISO, plural, toast, toastError, greeting, freeLine, put, txSigned, METHODS } from '../ui.js';
import { quoteOfTheDay } from '../quotes.js';
import { tipsOfTheDay } from '../tips.js';
import { pieceOfTheDay } from '../piece-of-day.js';
import { mountBackdrop } from '../backdrop.js';
import { icon } from '../icons.js';
import { stageIcon, dueSentence, startedText } from './project-bits.js';
import { todoRow, groupTodos } from '../todo.js';

const forms = (m) => import(`../forms/${m}.js`);


export async function render(page) {
  const head = h('div', { class: 'today' }, h('h1', null, greeting()), h('p', null, ' '));
  put(page, head, skeleton(4));
  const [d, todos] = await Promise.all([api.rpc('dashboard'), api.rpc('todo_list').catch(() => null)]);
  page.lastChild.remove();

  const today = todayISO();
  mountBackdrop(pieceOfTheDay(today));

  // ---------------------------------------------------------------- one list of things to do
  const tasks = [
    ...d.overdue.map((s) => ({ kind: 'stage', s, late: true, sort: '0' + s.planned_date })),
    ...d.outstanding_orders.map((o) => ({ kind: 'pay', o, sort: '1' + String(1e12 - paise(o.outstanding)).padStart(13, '0') })),
    ...d.upcoming.map((s) => ({ kind: 'stage', s, late: false, sort: '2' + s.planned_date })),
  ].sort((a, b) => a.sort.localeCompare(b.sort));

  clear(head,
    h('div', { class: 'today-top' },
      h('div', null, h('h1', null, greeting())),
      h('button', { class: 'btn primary new-btn desk-only', onclick: () => import('../app.js').then((m) => m.quickAdd()) }, icon('plus'), 'New')),
    '');

  function taskRow(t) {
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

  // Every tile reads the same way: label and count on top, one bold thing, one coloured line at the bottom.
  // Amber is time, green is money, red only when something is late.
  function tile({ label, count, countHref, countClick, href, onClick, bold, sub, foot, tone = '', big = false, emptyTile = false }) {
    const main = h(href ? 'a' : 'button', { class: 'dt-main', ...(href ? { href } : { type: 'button', onclick: onClick }) },
      h('span', { class: 'dt-b' + (big ? ' big' : '') }, bold),
      sub && h('span', { class: 'dt-sub' }, sub),
      foot && h('span', { class: `dt-foot ${tone ? 'tone-' + tone : ''}` }, foot));
    const n = count && (countHref ? h('a', { class: 'dt-n', href: countHref }, count) : countClick ? h('button', { class: 'dt-n', type: 'button', onclick: countClick }, count) : h('span', { class: 'dt-n' }, count));
    return h('div', { class: 'dt' + (emptyTile ? ' is-empty' : '') }, h('div', { class: 'dt-top' }, h('span', { class: 'dt-k' }, label), n), main);
  }

  // Up next: the first thing waiting; the count opens the whole list.
  const first = tasks[0];
  const showAll = () => {
    const box = h('div', { class: 'panel list upnext' }, tasks.map(taskRow));
    import('../ui.js').then(({ sheet }) => sheet({ title: 'Up next', body: box }));
  };
  let upTile;
  if (!first) upTile = tile({ label: 'Up next', bold: 'Nothing waiting', sub: 'All caught up', href: '#/projects', emptyTile: true });
  else if (first.kind === 'stage') {
    const s = first.s;
    const dl = dueSentence(s.planned_date, today);
    upTile = tile({ label: 'Up next', count: plural(tasks.length, 'thing'), countClick: showAll, href: `#/projects/${s.project_id}`,
      bold: s.name, sub: [icon(stageIcon(s.name)), ' ', s.project_name], foot: dl ? `${dl.lead} ${dl.when}` : '', tone: dl?.tone || '' });
  } else {
    const o = first.o;
    upTile = tile({ label: 'Up next', count: plural(tasks.length, 'thing'), countClick: showAll, href: o.kind === 'project' ? `#/projects/${o.id}` : `#/orders/${o.id}`,
      bold: `Collect from ${o.client_name || 'client'}`, sub: o.name, foot: `${inr(paise(o.outstanding))} to collect`, tone: 'money' });
  }

  // Projects: the one that needs her most.
  const pj = d.active_projects[0];
  const projTile = pj
    ? tile({ label: 'Projects', count: `${d.active_project_count} active`, countHref: '#/projects', href: `#/projects/${pj.id}`,
        bold: pj.name, sub: pj.current_stage ? [icon(stageIcon(pj.current_stage)), ' ', pj.current_stage] : 'All stages done',
        ...(() => { const dl = dueSentence(pj.current_stage_due, today); return dl ? { foot: `${dl.lead} ${dl.when}`, tone: dl.tone } : { foot: startedText(pj.current_stage_started, today), tone: 'calm' }; })() })
    : tile({ label: 'Projects', bold: 'No active projects', sub: '+ New project', onClick: () => import('../forms/project.js').then((m) => m.openProjectForm()), emptyTile: true });

  // This month: money in, and what's left after costs.
  const m = d.month;
  const inc = paise(m.income), exp = paise(m.expense), left = inc - exp;
  const monthTile = tile({ label: MONTHS_LONG[+today.slice(5, 7) - 1], count: 'so far', href: '#/finance', bold: inr(inc), big: true, sub: 'received',
    foot: exp === 0 && inc === 0 ? 'Nothing yet this month' : left >= 0 ? `${inr(left)} left after costs` : `${inr(-left)} more spent than received`,
    tone: inc === 0 && exp === 0 ? 'calm' : left >= 0 ? 'money' : 'late' });

  // Recent: the last thing recorded.
  const t = d.recent_transactions[0];
  const recentTile = t
    ? tile({ label: 'Recent', count: relDay(t.occurred_on), countHref: '#/finance?tab=ledger',
        onClick: async () => { const full = await api.rpc('transaction_get', { tid: t.id }); if (full) forms('transaction').then((f) => f.openTransactionForm(full)); },
        bold: t.direction === 'in' ? `Payment from ${t.person_name || t.client_name || 'client'}` : `Paid to ${t.person_name || t.client_name || t.category_name || 'someone'}`,
        sub: [t.category_name, METHODS[t.method]].filter(Boolean).join(' · ') || t.description || '',
        foot: txSigned(t.direction, paise(t.amount)), tone: t.direction === 'in' ? 'money' : 'calm' })
    : tile({ label: 'Recent', bold: 'Nothing recorded yet', sub: 'Payments and costs show here', href: '#/finance', emptyTile: true });

  put(page, head,
    h('div', { class: 'dash-tiles' }, upTile, projTile, monthTile, recentTile),
    todos ? todoCard(todos) : '');

  const q = quoteOfTheDay(today);
  page.append(dailyPiece(today), h('figure', { class: 'daily-quote' }, h('blockquote', null, `“${q.text}”`), h('figcaption', null, q.by)),
    tipsCard(tipsOfTheDay(today)));
}

// Joins phrases (arrays of text and <b> nodes) into one sentence: "a, b and c".
function sentence(parts) {
  const out = [];
  parts.forEach((p, i) => { if (i) out.push(i === parts.length - 1 ? ' and ' : ', '); out.push(...p); });
  const first = out[0];
  if (first instanceof Node) first.textContent = first.textContent[0].toUpperCase() + first.textContent.slice(1);
  return out;
}


// One ceramic piece a day from the V&A, photographed by the museum.
function dailyPiece(today) {
  const p = pieceOfTheDay(today);
  const fig = h('figure', { class: 'daily-piece' });
  const img = h('img', { src: p.image, alt: `${p.title} by ${p.artist}`, loading: 'eager', decoding: 'async' });
  img.onload = () => fig.classList.add('shown');
  img.onerror = () => fig.remove();
  fig.append(
    h('p', { class: 'dp-head' }, 'Inspiration for the day'),
    h('a', { class: 'dp-frame', href: p.url, target: '_blank', rel: 'noopener' }, img),
    h('figcaption', null, h('i', { class: 'dp-title' }, p.title), h('i', { class: 'dp-artist' }, p.artist)),
    h('small', null, 'Victoria and Albert Museum, London'));
  return fig;
}

// To do on Today: what's late and due today first, then the next few; quick add lands on today.
function todoCard(list) {
  const g = groupTodos(list);
  const open = [...g.overdue, ...g.today, ...g.upcoming, ...g.someday];
  if (!open.length) return '';
  const shown = open.slice(0, 5);
  return h('section', { class: 'today-todo' },
    h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'To do'),
      h('a', { class: 'see-all', href: '#/me?tab=todo' }, open.length > shown.length ? `See all ${open.length}` : 'See all')),
    h('div', { class: 'todo-list panel' },
      shown.map((t) => todoRow(t, { compact: true }))));
}

// Five tips as cards you swipe through, each tinted by its subject.
const TIP_GLAZE = { Throwing: 'cobalt', Trimming: 'turquoise', Handbuilding: 'copper', Drying: 'honey', 'Clay body': 'chun', Glazing: 'jade', Firing: 'copper', Surface: 'iris', Studio: 'midnight',
  'Glaze chemistry': 'jade', 'Special firings': 'copper', 'Form and design': 'cobalt', 'Commissions and business': 'midnight', Teaching: 'honey', 'Materials in India': 'chun', 'Repairs and rescue': 'turquoise', 'Learning from masters': 'iris', 'Ideation and experiments': 'honey' };
function tipsCard(tips) {
  const track = h('div', { class: 'tip-track', tabindex: 0, 'aria-label': 'Five tips for today' },
    tips.map((t, i) => h('article', { class: 'tip', style: { '--tip': `var(--g-${TIP_GLAZE[t.subject] || 'cobalt'})` }, 'aria-label': `Tip ${i + 1} of ${tips.length}` },
      h('div', { class: 'tip-top' }, h('span', { class: 'tip-subject' }, t.subject), h('span', { class: 'tip-n' }, `${i + 1}/${tips.length}`)),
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
