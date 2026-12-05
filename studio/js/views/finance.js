import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, empty, paise, inr, fmtDate, todayISO, METHODS, MONTHS_LONG, seg, select, debounce, input, relDay, plural, toastError } from '../ui.js';
import { icon } from '../icons.js';
import { textMatch } from '../search.js';
import { incomeExpenseChart, trendChart, rankBars, fit, C } from '../charts.js';

const forms = (m) => import(`../forms/${m}.js`);
const MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const state = { tab: 'overview', view: 'month', range: 'last12',
  q: '', dir: '', method: '', cat: '', person: '', month: '', year: '', from: '', to: '', deleted: false };

// ------------------------------------------------------------------ periods
const fyOf = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 4 ? y : y - 1; };
const fyLabel = (y) => `FY ${y}–${String(y + 1).slice(2)}`;
function monthKeys(fromKey, toKey) {
  const out = []; let [y, m] = fromKey.split('-').map(Number);
  const [ty, tm] = toKey.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
function rangeBounds(range, txs) {
  const now = todayISO().slice(0, 7);
  const fy = fyOf(todayISO());
  if (range === 'last12') { const d = new Date(now + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 11); return [d.toISOString().slice(0, 7), now]; }
  if (range === 'fy') return [`${fy}-04`, now];
  if (range === 'fyprev') return [`${fy - 1}-04`, `${fy}-03`];
  const first = txs.reduce((a, t) => (t.occurred_on < a ? t.occurred_on : a), todayISO()).slice(0, 7);
  return [first, now];
}
function bucketOf(monthKey, view) {
  if (view === 'month') return monthKey;
  const y = +monthKey.slice(0, 4), m = +monthKey.slice(5, 7);
  const fy = m >= 4 ? y : y - 1;
  if (view === 'year') return `${fy}`;
  const q = m >= 4 ? Math.floor((m - 4) / 3) : 3;
  return `${fy}-Q${q + 1}`;
}
function bucketLabel(key, view, multiYear) {
  if (view === 'month') { const [y, m] = key.split('-'); return multiYear ? `${MS[+m - 1]} ${y.slice(2)}` : MS[+m - 1]; }
  if (view === 'year') return fyLabel(+key);
  const [fy, q] = key.split('-Q');
  const names = ['Apr–Jun', 'Jul–Sep', 'Oct–Dec', 'Jan–Mar'];
  return `${names[q - 1]} ${String(q === '4' ? +fy + 1 : +fy).slice(2)}`;
}

export async function render(page, _p, query) {
  if (query.tab) state.tab = query.tab;
  page.append(h('header', { class: 'head' },
    h('div', null, h('h1', null, 'Finance'), h('p', { class: 'sub' }, 'Every rupee in and out of the studio, from one ledger.')),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'out' })) }, icon('out'), 'Money sent'),
      h('button', { class: 'btn primary', onclick: () => forms('transaction').then((m) => m.openTransactionForm(null, { direction: 'in' })) }, icon('in'), 'Money received'))));
  const tabs = seg([['overview', 'Overview'], ['ledger', 'Ledger']], state.tab, (v) => { state.tab = v; history.replaceState(history.state, '', `#/finance?tab=${v}`); draw(true); });
  const body = h('div', null, skeleton(5));
  page.append(h('div', { style: { marginBottom: '18px' } }, tabs), body);
  const [all, dash, lk] = await Promise.all([api.rpc('transaction_list', { include_deleted: true }), api.rpc('dashboard'), store.lookups()]);
  const txs = all.filter((t) => !t.deleted_at).map((t) => ({ ...t, p: paise(t.amount) }));
  const deleted = all.filter((t) => t.deleted_at).map((t) => ({ ...t, p: paise(t.amount) }));
  const outstanding = paise(dash.outstanding);

  function draw(anim) {
    const wrap = h('div', { class: anim ? 'page-enter' : '' });
    clear(body, wrap);
    if (state.tab === 'overview') overview(wrap); else ledger(wrap);
  }

  // ---------------------------------------------------------------- overview
  function overview(wrap) {
    if (!txs.length) {
      wrap.append(h('div', { class: 'panel' }, empty('No transactions yet', 'Record money received and sent; summaries, charts and insights build up from them.',
        h('button', { class: 'btn primary', onclick: () => forms('transaction').then((m) => m.openTransactionForm()) }, icon('plus'), 'Add transaction'), 'finance')));
      return;
    }
    const viewSeg = seg([['month', 'Monthly'], ['quarter', 'Quarterly'], ['year', 'Yearly']], state.view, (v) => { state.view = v; draw(false); });
    const fy = fyOf(todayISO());
    const rangeSel = select([['last12', 'Last 12 months'], ['fy', `This financial year (${fyLabel(fy)})`], ['fyprev', `Last financial year (${fyLabel(fy - 1)})`], ['all', 'All time']], state.range, { class: 'chip', 'aria-label': 'Period' });
    rangeSel.onchange = () => { state.range = rangeSel.value; draw(false); };

    const [from, to] = rangeBounds(state.range, txs);
    const inRange = txs.filter((t) => t.occurred_on.slice(0, 7) >= from && t.occurred_on.slice(0, 7) <= to);
    const months = monthKeys(from, to);
    const keys = [...new Set(months.map((m) => bucketOf(m, state.view)))];
    const multiYear = new Set(months.map((m) => m.slice(0, 4))).size > 1;
    const inc = Object.fromEntries(keys.map((k) => [k, 0])), exp = { ...inc };
    for (const t of inRange) { const k = bucketOf(t.occurred_on.slice(0, 7), state.view); (t.direction === 'in' ? inc : exp)[k] += t.p; }
    const labels = keys.map((k) => bucketLabel(k, state.view, multiYear));
    const totIn = inRange.filter((t) => t.direction === 'in').reduce((a, t) => a + t.p, 0);
    const totOut = inRange.filter((t) => t.direction === 'out').reduce((a, t) => a + t.p, 0);

    const group = (list, keyFn) => {
      const m = new Map();
      for (const t of list) { const k = keyFn(t); const r = m.get(k) || { label: k, value: 0, count: 0 }; r.value += t.p; r.count++; m.set(k, r); }
      return [...m.values()];
    };
    const incomeTx = inRange.filter((t) => t.direction === 'in'), expTx = inRange.filter((t) => t.direction === 'out');
    const byService = group(incomeTx, (t) => t.category_name || 'Not categorised');
    const byExpense = group(expTx, (t) => t.category_name || 'Not categorised');
    const byMethod = group(inRange, (t) => METHODS[t.method]);
    const rangeName = rangeSel.options[rangeSel.selectedIndex].textContent.replace(/ \(.*\)/, '').toLowerCase();

    const chartPanel = (title, cap, chart, wide) => h('div', { class: 'panel chart-panel' + (wide ? ' wide' : '') }, h('h3', null, title), cap && h('p', { class: 'cap' }, cap), chart);
    const noData = (txt) => h('div', { class: 'muted', style: { padding: '18px 0' } }, txt);

    wrap.append(
      h('div', { class: 'toolbar' }, viewSeg, rangeSel),
      h('div', { class: 'figures' },
        h('div', null, h('div', { class: 'k' }, 'Total received'), h('div', { class: 'v in' }, inr(totIn)), h('div', { class: 'd' }, cap1(rangeName))),
        h('div', null, h('div', { class: 'k' }, 'Total spent'), h('div', { class: 'v out' }, inr(totOut)), h('div', { class: 'd' }, cap1(rangeName))),
        h('div', null, h('div', { class: 'k' }, 'Net cash flow'), h('div', { class: 'v' }, inr(totIn - totOut, { sign: true })), h('div', { class: 'd' }, 'Received minus spent')),
        h('div', null, h('div', { class: 'k' }, 'Outstanding payments'), h('div', { class: 'v' }, inr(outstanding)), h('div', { class: 'd' }, 'Still due on client orders'))),
      h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'What the numbers say')),
      h('div', { class: 'panel insights' }, insights(txs).map((t) => h('div', { class: 'insight' }, icon('spark'), h('span', null, t)))),
      h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, state.view === 'month' ? 'Month by month' : state.view === 'quarter' ? 'Quarter by quarter' : 'Year by year')),
      h('div', { class: 'charts' },
        chartPanel('Income and expenses', 'Columns show money received and spent; the line is what was left over.', fit((w) => incomeExpenseChart({ labels, income: keys.map((k) => inc[k]), expense: keys.map((k) => exp[k]) }, w)), true),
        chartPanel('Revenue trend', null, fit((w) => trendChart({ labels, values: keys.map((k) => inc[k]), color: C.income, name: 'Received' }, w))),
        chartPanel('Spending trend', null, fit((w) => trendChart({ labels, values: keys.map((k) => exp[k]), color: C.expense, name: 'Spent' }, w))),
        chartPanel('Income by service', `Where money came from, ${rangeName}.`, byService.length ? fit((w) => rankBars(byService, { color: C.income }, w)) : noData('No income in this period.')),
        chartPanel('Expenses by category', `Where money went, ${rangeName}.`, byExpense.length ? fit((w) => rankBars(byExpense, { color: C.expense }, w)) : noData('No expenses in this period.')),
        chartPanel('Payment methods', 'All transactions in this period, by how they were paid.', byMethod.length ? fit((w) => rankBars(byMethod, {}, w)) : noData('No transactions in this period.'), true)),
      h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Table')),
      h('div', { class: 'panel table-wrap' }, h('table', { class: 't' },
        h('thead', null, h('tr', null, h('th', null, 'Period'), h('th', { class: 'r' }, 'Received'), h('th', { class: 'r' }, 'Spent'), h('th', { class: 'r' }, 'Net'))),
        h('tbody', null, [...keys].reverse().map((k) => h('tr', { style: { cursor: 'default' } }, h('td', null, bucketLabel(k, state.view, true)),
          h('td', { class: 'r num in' }, inr(inc[k])), h('td', { class: 'r num out' }, inr(exp[k])), h('td', { class: 'r num', style: { fontWeight: 650 } }, inr(inc[k] - exp[k], { sign: true }))))))));
  }

  // ---------------------------------------------------------------- insights (only from real data)
  function insights(list) {
    const out = [];
    const today = todayISO();
    const mNow = today.slice(0, 7);
    const prevD = new Date(mNow + '-01T00:00:00Z'); prevD.setUTCMonth(prevD.getUTCMonth() - 1);
    const mPrev = prevD.toISOString().slice(0, 7);
    const sum = (f) => list.filter(f).reduce((a, t) => a + t.p, 0);
    const monthName = MONTHS_LONG[+mNow.slice(5) - 1];
    const inNow = sum((t) => t.direction === 'in' && t.occurred_on.startsWith(mNow));
    const nNow = list.filter((t) => t.direction === 'in' && t.occurred_on.startsWith(mNow)).length;
    const outNow = sum((t) => t.direction === 'out' && t.occurred_on.startsWith(mNow));
    const outPrev = sum((t) => t.direction === 'out' && t.occurred_on.startsWith(mPrev));
    const inPrev = sum((t) => t.direction === 'in' && t.occurred_on.startsWith(mPrev));
    if (nNow) out.push(`This month you’ve received ${inr(inNow)} from ${plural(nNow, 'payment')}.`);
    else out.push(`No money received yet in ${monthName}.`);
    const day = +today.slice(8, 10);
    if (outPrev > 0 && outNow > 0) {
      const ch = Math.round(((outNow - outPrev) / outPrev) * 100);
      out.push(`Spending so far this month is ${inr(outNow)}, ${ch === 0 ? 'the same as' : `${Math.abs(ch)}% ${ch > 0 ? 'more than' : 'less than'}`} all of last month (${inr(outPrev)})${ch < 0 && day < 25 ? ', with the month still running' : ''}.`);
    } else if (outPrev > 0 && day >= 1) out.push(`Nothing spent yet this month; last month’s spending was ${inr(outPrev)}.`);
    if (inPrev > 0 && inNow > 0 && day >= 20) {
      const ch = Math.round(((inNow - inPrev) / inPrev) * 100);
      out.push(`Income is ${Math.abs(ch)}% ${ch >= 0 ? 'higher' : 'lower'} than last month so far.`);
    }
    const services = new Map();
    for (const t of list) if (t.direction === 'in' && t.is_service && t.occurred_on.startsWith(mNow)) services.set(t.category_name, (services.get(t.category_name) || 0) + t.p);
    if (services.size >= 1) {
      const [name, v] = [...services].sort((a, b) => b[1] - a[1])[0];
      out.push(services.size > 1 ? `${name} was your highest-earning service this month, at ${inr(v)}.` : `${name} is the only studio service paid for this month so far (${inr(v)}).`);
    }
    const fy = fyOf(today);
    const fyStart = `${fy}-04-01`;
    const fyServices = new Map();
    for (const t of list) if (t.direction === 'in' && t.is_service && t.occurred_on >= fyStart) fyServices.set(t.category_name, (fyServices.get(t.category_name) || 0) + t.p);
    if (fyServices.size) {
      const [name, v] = [...fyServices].sort((a, b) => b[1] - a[1])[0];
      out.push(`You’ve earned ${inr(v)} from ${name} in ${fyLabel(fy)}, your biggest service this financial year.`);
    }
    const byMonthOut = new Map();
    for (const t of list) if (t.direction === 'out' && t.occurred_on >= fyStart) { const k = t.occurred_on.slice(0, 7); byMonthOut.set(k, (byMonthOut.get(k) || 0) + t.p); }
    if (byMonthOut.size >= 2) {
      const [k, v] = [...byMonthOut].sort((a, b) => b[1] - a[1])[0];
      out.push(`Your highest-spending month this financial year was ${MONTHS_LONG[+k.slice(5) - 1]}, at ${inr(v)}.`);
    }
    const byMonthIn = new Map();
    for (const t of list) if (t.direction === 'in' && t.occurred_on >= fyStart) { const k = t.occurred_on.slice(0, 7); byMonthIn.set(k, (byMonthIn.get(k) || 0) + t.p); }
    if (byMonthIn.size >= 2) {
      const [k, v] = [...byMonthIn].sort((a, b) => b[1] - a[1])[0];
      out.push(`${MONTHS_LONG[+k.slice(5) - 1]} has been the best month for income this financial year, at ${inr(v)}.`);
    }
    const recent = list.filter((t) => t.direction === 'in' && t.occurred_on >= todayISO(-90));
    if (recent.length >= 5) {
      const m = new Map(); for (const t of recent) m.set(t.method, (m.get(t.method) || 0) + 1);
      const [meth, c] = [...m].sort((a, b) => b[1] - a[1])[0];
      out.push(`${Math.round((c / recent.length) * 100)}% of payments in the last 90 days came by ${METHODS[meth]}.`);
    }
    if (outstanding > 0 && dash.outstanding_orders.length) out.push(`${inr(outstanding)} is still due across ${plural(dash.outstanding_count, 'order')}; the largest balance is ${dash.outstanding_orders[0].client_name}’s ${inr(paise(dash.outstanding_orders[0].outstanding))}.`);
    if (out.length < 3) out.push('More insights appear as transactions build up over a few months.');
    return out;
  }

  // ---------------------------------------------------------------- ledger
  function ledger(wrap) {
    const source = state.deleted ? deleted : txs;
    const searchI = h('input', { type: 'search', placeholder: 'Search people, descriptions, projects or codes', value: state.q, 'aria-label': 'Search transactions' });
    const out = h('div');
    const redraw = () => drawRows(out, source);
    searchI.addEventListener('input', debounce(() => { state.q = searchI.value; redraw(); }, 120));
    const sel = (key, opts, label) => {
      const s = select([['', label], ...opts], state[key], { class: 'chip' + (state[key] ? ' on' : ''), 'aria-label': label });
      s.onchange = () => { state[key] = s.value; if (key === 'month' && s.value) { state.from = state.to = ''; fromI.value = toI.value = ''; } s.classList.toggle('on', !!s.value); redraw(); };
      return s;
    };
    const monthsPresent = [...new Set(source.map((t) => t.occurred_on.slice(0, 7)))].sort().reverse();
    const years = [...new Set(source.map((t) => t.occurred_on.slice(0, 4)))].sort().reverse();
    const people = [...new Set(source.map((t) => t.person_name || t.client_name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const fromI = input({ type: 'date', value: state.from, 'aria-label': 'From date', class: 'input', style: { height: '36px', width: '150px', borderRadius: '999px', fontSize: '14px' } });
    const toI = input({ type: 'date', value: state.to, 'aria-label': 'To date', class: 'input', style: { height: '36px', width: '150px', borderRadius: '999px', fontSize: '14px' } });
    fromI.onchange = () => { state.from = fromI.value; redraw(); };
    toI.onchange = () => { state.to = toI.value; redraw(); };
    const clearBtn = h('button', { class: 'btn ghost sm', onclick: () => { Object.assign(state, { q: '', dir: '', method: '', cat: '', person: '', month: '', year: '', from: '', to: '' }); draw(false); } }, 'Clear filters');
    wrap.append(
      h('div', { class: 'toolbar' }, h('label', { class: 'search' }, icon('search'), searchI)),
      h('div', { class: 'toolbar chips', style: { flexWrap: 'nowrap' } },
        sel('dir', [['in', 'Money received'], ['out', 'Money sent']], 'In and out'),
        sel('month', monthsPresent.map((m) => [m, `${MONTHS_LONG[+m.slice(5) - 1]} ${m.slice(0, 4)}`]), 'Any month'),
        sel('year', years.map((y) => [y, y]), 'Any year'),
        sel('method', Object.entries(METHODS), 'Any method'),
        sel('cat', lk.categories.map((c) => [String(c.id), `${c.name}${c.kind === 'expense' ? ' (expense)' : ''}`]), 'Any service or category'),
        sel('person', people.map((p) => [p, p]), 'Anyone')),
      h('div', { class: 'toolbar' }, h('span', { class: 'muted', style: { fontSize: '14px', fontWeight: 600 } }, 'Dates'), fromI, h('span', { class: 'muted' }, 'to'), toI, clearBtn,
        h('span', { style: { flex: 1 } }),
        h('button', { class: 'btn sm', onclick: () => exportCsv(filtered(source)) }, icon('download'), 'Export CSV'),
        h('button', { class: 'chip' + (state.deleted ? ' on' : ''), onclick: () => { state.deleted = !state.deleted; draw(false); } }, `Deleted ${deleted.length}`)),
      out);
    redraw();
  }
  function filtered(source) {
    return source.filter((t) => (!state.dir || t.direction === state.dir) && (!state.method || t.method === state.method)
      && (!state.cat || String(t.category_id) === state.cat) && (!state.person || (t.person_name || t.client_name) === state.person)
      && (!state.month || t.occurred_on.startsWith(state.month)) && (!state.year || t.occurred_on.startsWith(state.year))
      && (!state.from || t.occurred_on >= state.from) && (!state.to || t.occurred_on <= state.to)
      && textMatch(state.q, t.person_name, t.client_name, t.description, t.notes, t.project_name, t.project_code, t.order_code, t.order_name, t.category_name, t.code, String(t.amount)));
  }
  function drawRows(out, source) {
    const rows = filtered(source);
    const rin = rows.filter((t) => t.direction === 'in').reduce((a, t) => a + t.p, 0);
    const rout = rows.filter((t) => t.direction === 'out').reduce((a, t) => a + t.p, 0);
    if (!source.length) return clear(out, h('div', { class: 'panel' }, state.deleted ? empty('Nothing deleted', 'Deleted transactions wait here so they can be restored.', null, 'trash')
      : empty('No transactions yet', 'Add the first one with “Money received” or “Money sent”.', null, 'finance')));
    const restore = (t) => h('button', { class: 'btn sm', onclick: async (e) => { e.stopPropagation(); try { await api.restore('transactions', t.id); store.changed(); } catch (er) { toastError(er); } } }, icon('undo'), 'Restore');
    const open = (t) => { if (!state.deleted) forms('transaction').then((m) => m.openTransactionForm(t)); };
    const del = (t) => h('button', { class: 'icon-btn', 'aria-label': 'Delete', onclick: async (e) => { e.stopPropagation(); (await forms('transaction')).deleteTransaction(t).catch(toastError); } }, icon('trash'));
    const attach = (t) => t.attachments?.length ? h('button', { class: 'icon-btn', 'aria-label': 'View attachment', onclick: async (e) => { e.stopPropagation(); const { lightbox } = await import('../images.js'); const imgs = t.attachments.filter((a) => a.thumb_path); if (imgs.length) lightbox(imgs.map((a) => ({ ...a, title: t.description || t.person_name })), 0); else { const { signedSrc } = await import('../api.js'); const u = await signedSrc(t.attachments[0].path); if (u) window.open(u, '_blank'); } } }, icon('file')) : null;
    // mobile: grouped by day
    const days = new Map();
    for (const t of rows) { if (!days.has(t.occurred_on)) days.set(t.occurred_on, []); days.get(t.occurred_on).push(t); }
    clear(out,
      h('div', { class: 'figures', style: { gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: '14px' } },
        h('div', null, h('div', { class: 'k' }, `Received (${rows.filter((t) => t.direction === 'in').length})`), h('div', { class: 'v in', style: { fontSize: '22px' } }, inr(rin))),
        h('div', null, h('div', { class: 'k' }, `Sent (${rows.filter((t) => t.direction === 'out').length})`), h('div', { class: 'v out', style: { fontSize: '22px' } }, inr(rout))),
        h('div', null, h('div', { class: 'k' }, 'Net'), h('div', { class: 'v', style: { fontSize: '22px' } }, inr(rin - rout, { sign: true })))),
      !rows.length ? h('div', { class: 'panel' }, empty('No matching transactions', 'Try clearing a filter.', null, 'search')) : [
        h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
          h('thead', null, h('tr', null, ['Date', 'Person', 'Description', 'Service or category', 'Project', 'Received', 'Sent', 'Method', ''].map((c, i) => h('th', { class: i === 5 || i === 6 ? 'r' : '' }, c)))),
          h('tbody', null, rows.map((t) => h('tr', { onclick: () => open(t) },
            h('td', { style: { whiteSpace: 'nowrap' } }, fmtDate(t.occurred_on)),
            h('td', null, t.client_id ? h('a', { href: `#/clients/${t.client_id}`, onclick: (e) => e.stopPropagation() }, t.person_name || t.client_name) : (t.person_name || h('span', { class: 'muted' }, '–'))),
            h('td', null, t.description || h('span', { class: 'muted' }, '–'), t.order_code ? h('div', { class: 'muted', style: { fontSize: '13px' } }, `${t.order_code} ${t.order_name || ''}`) : null),
            h('td', null, t.category_name || h('span', { class: 'muted' }, '–')),
            h('td', null, t.project_id ? h('a', { href: `#/projects/${t.project_id}`, onclick: (e) => e.stopPropagation() }, t.project_name) : h('span', { class: 'muted' }, '–')),
            h('td', { class: 'r tx-amt in' }, t.direction === 'in' ? inr(t.p) : ''),
            h('td', { class: 'r tx-amt out' }, t.direction === 'out' ? inr(t.p) : ''),
            h('td', null, METHODS[t.method]),
            h('td', { style: { whiteSpace: 'nowrap', textAlign: 'right' } }, attach(t), state.deleted ? restore(t) : del(t))))))),
        h('div', { class: 'panel only-mob' }, [...days].map(([day, list]) => [
          h('div', { class: 'day-head' }, h('span', null, relDay(day)), h('span', null, inr(list.reduce((a, t) => a + (t.direction === 'in' ? t.p : -t.p), 0), { sign: true }))),
          list.map((t) => h('div', { class: 'tx-card', onclick: () => open(t) },
            h('span', { class: 'dir-dot ' + t.direction }, icon(t.direction)),
            h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { style: { fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, t.person_name || t.description || t.category_name || 'Transaction'),
              h('div', { class: 'muted', style: { fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, [t.category_name, t.description !== (t.person_name || t.description) ? t.description : null, METHODS[t.method], t.project_name].filter(Boolean).join(', '))),
            state.deleted ? restore(t) : h('div', { class: 'tx-amt ' + t.direction }, (t.direction === 'in' ? '+' : '−') + inr(t.p))))]))]);
  }

  draw(false);
}

const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
function exportCsv(rows) {
  const head = ['Code', 'Date', 'Type', 'Amount', 'Method', 'Person', 'Client', 'Service or category', 'Description', 'Project', 'Order', 'Notes'];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [head.join(','), ...rows.map((t) => [t.code, t.occurred_on, t.direction === 'in' ? 'Received' : 'Sent', (t.p / 100).toFixed(2), METHODS[t.method], t.person_name, t.client_name, t.category_name, t.description, t.project_name, t.order_code, t.notes].map(q).join(','))];
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `studio-transactions-${todayISO()}.csv` });
  document.body.append(a); a.click(); a.remove();
}
