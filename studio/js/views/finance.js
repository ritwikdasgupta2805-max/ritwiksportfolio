import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, empty, paise, inr, fmtDate, todayISO, METHODS, MONTHS_LONG, seg, select, debounce, input, relDay, plural, toastError, filterBar, moreButton, put, txSigned, sheet, viewPicker } from '../ui.js';
import { icon } from '../icons.js';
import { textMatch } from '../search.js';

// An invoice payment is stored as a line per category. Lines of one payment (same invoice, day and method) go together.
function splitGroups(list) {
  const out = [], seen = new Map();
  for (const t of list) {
    const key = t.invoice_id && !t.reverses_id && t.direction === 'in' ? `${t.invoice_id}|${t.occurred_on}|${t.method}` : null;
    if (key && seen.has(key)) { const g = seen.get(key); g.parts = g.parts || [g.t]; g.parts.push(t); g.total += t.p; continue; }
    const g = { t, total: t.p };
    out.push(g); if (key) seen.set(key, g);
  }
  for (const g of out) if (g.parts) g.parts.sort((a, b) => b.p - a.p);
  return out;
}
// One invoice payment is stored as a line per category; count it once.
const payments = (rows) => [...new Map(rows.map((t) => [t.invoice_id && !t.reverses_id ? `${t.invoice_id}|${t.occurred_on}|${t.method}` : t.id, t])).values()];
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
  if (range.startsWith('m:')) return [range.slice(2), range.slice(2)];   // one month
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
  state.range = `m:${todayISO().slice(0, 7)}`;   // every visit opens on this month
  page.append(h('header', { class: 'head' },
    h('div', null, h('h1', null, 'Finance'), ),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary desk-only', onclick: () => forms('transaction').then((m) => m.openTransactionForm()) }, icon('plus'), 'Add transaction'))));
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
      wrap.append(h('div', { class: 'panel' }, empty('No transactions yet', 'Record money earned and spent; summaries, charts and insights build up from them.', null, 'finance')));
      return;
    }
    const fy = fyOf(todayISO());
    const RANGES = [['last12', 'Last 12 months'], ['fy', `This financial year (${fyLabel(fy)})`], ['fyprev', `Last financial year (${fyLabel(fy - 1)})`], ['all', 'All time']];
    const VIEWS = [['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year']];
    // one month at a time: every month from the first transaction to now, newest first
    const first = txs.reduce((a, t) => (t.occurred_on < a ? t.occurred_on : a), todayISO()).slice(0, 7);
    const monthName = (ym) => `${MONTHS_LONG[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
    const MONTH_OPTS = monthKeys(first, todayISO().slice(0, 7)).reverse().map((ym) => [`m:${ym}`, monthName(ym)]);
    const oneMonth = state.range.startsWith('m:');
    const rangeLabel = oneMonth ? monthName(state.range.slice(2)) : RANGES.find(([k]) => k === state.range)[1];
    // one quiet line instead of a second row of tabs
    const picker = viewPicker(oneMonth ? rangeLabel : `${rangeLabel.replace(/ \(.*\)/, '')} · by ${VIEWS.find(([k]) => k === state.view)[1].toLowerCase()}`, 'Show', [
      { label: 'Period', options: RANGES, value: state.range, onPick: (v) => { state.range = v; draw(false); } },
      { label: 'One month', options: MONTH_OPTS, value: state.range, compact: true, onPick: (v) => { state.range = v; draw(false); } },
      !oneMonth && { label: 'Group by', options: VIEWS, value: state.view, onPick: (v) => { state.view = v; draw(false); } },
    ].filter(Boolean));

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
    const rangeName = oneMonth ? `in ${rangeLabel}` : rangeLabel.replace(/ \(.*\)/, '').toLowerCase();

    // Each big figure opens its breakdown for the same period.
    const figure = (kind, label, value, note) => h('button', { type: 'button', class: 'figure-btn', 'aria-label': `${label}: see the breakdown`,
      onclick: () => breakdown(kind, { incomeTx, expTx, totIn, totOut, rangeName, from, to }) },
      h('div', { class: 'k' }, label, icon('right')), value, h('div', { class: 'd' }, note));
    const chartPanel = (title, cap, chart, wide) => h('div', { class: 'panel chart-panel' + (wide ? ' wide' : '') }, h('h3', null, title), cap && h('p', { class: 'cap' }, cap), chart);
    const noData = (txt) => h('div', { class: 'muted', style: { padding: '18px 0' } }, txt);

    put(wrap,
      h('div', { class: 'toolbar' }, picker),
      h('div', { class: 'figures' },
        figure('in', 'Total earned', h('div', { class: 'v in' }, inr(totIn)), cap1(rangeName)),
        figure('out', 'Total spent', h('div', { class: 'v out' }, inr(totOut)), cap1(rangeName)),
        figure('net', 'Net cash flow', h('div', { class: 'v' }, inr(totIn - totOut, { sign: true })), 'Earned minus spent')),
      h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Highlights')),
      h('div', { class: 'panel insights' }, insights(txs).map((t) => h('div', { class: 'insight' }, icon('spark'), h('span', null, t)))),
      !oneMonth && h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, state.view === 'month' ? 'Month by month' : state.view === 'quarter' ? 'Quarter by quarter' : 'Year by year')),
      !oneMonth && chartPanel('Income and expenses', 'Columns are money earned and spent; the line is what was left over.', fit((w) => incomeExpenseChart({ labels, income: keys.map((k) => inc[k]), expense: keys.map((k) => exp[k]) }, w))),
      h('div', { class: 'charts', style: { marginTop: '18px' } },
        chartPanel('Income by service', `Where money came from, ${rangeName}.`, byService.length ? fit((w) => rankBars(byService, { color: C.income }, w)) : noData('No income in this period.')),
        chartPanel('Expenses by category', `Where money went, ${rangeName}.`, byExpense.length ? fit((w) => rankBars(byExpense, { color: C.expense }, w)) : noData('No expenses in this period.'))),
      h('details', { class: 'more', style: { marginTop: '22px' } }, h('summary', null, oneMonth ? 'Payment methods and the table' : 'Trends, payment methods and the full table', icon('down')),
        h('div', { class: 'charts', style: { marginTop: '16px' } },
          !oneMonth && chartPanel('Revenue trend', null, fit((w) => trendChart({ labels, values: keys.map((k) => inc[k]), color: C.income, name: 'Earned' }, w))),
          !oneMonth && chartPanel('Spending trend', null, fit((w) => trendChart({ labels, values: keys.map((k) => exp[k]), color: C.expense, name: 'Spent' }, w))),
          chartPanel('Payment methods', 'All transactions in this period, by how they were paid.', byMethod.length ? fit((w) => rankBars(byMethod, {}, w)) : noData('No transactions in this period.'), true)),
        h('div', { class: 'panel table-wrap', style: { marginTop: '18px' } }, h('table', { class: 't' },
          h('thead', null, h('tr', null, h('th', null, 'Period'), h('th', { class: 'r' }, 'Earned'), h('th', { class: 'r' }, 'Spent'), h('th', { class: 'r' }, 'Net'))),
          h('tbody', null, [...keys].reverse().map((k) => h('tr', { style: { cursor: 'default' } }, h('td', null, bucketLabel(k, state.view, true)),
            h('td', { class: 'r num in' }, inr(inc[k])), h('td', { class: 'r num out' }, inr(exp[k])), h('td', { class: 'r num', style: { fontWeight: 650 } }, inr(inc[k] - exp[k], { sign: true })))))))));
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
    const nNow = payments(list.filter((t) => t.direction === 'in' && t.occurred_on.startsWith(mNow))).length;
    const outNow = sum((t) => t.direction === 'out' && t.occurred_on.startsWith(mNow));
    const outPrev = sum((t) => t.direction === 'out' && t.occurred_on.startsWith(mPrev));
    const inPrev = sum((t) => t.direction === 'in' && t.occurred_on.startsWith(mPrev));
    if (nNow) out.push(`This month you’ve earned ${inr(inNow)} from ${plural(nNow, 'payment')}.`);
    else out.push(`No money earned yet in ${monthName}.`);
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
    const recent = payments(list.filter((t) => t.direction === 'in' && t.occurred_on >= todayISO(-90)));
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
    const searchI = h('input', { type: 'search', placeholder: 'Search transactions', value: state.q, 'aria-label': 'Search transactions' });
    const out = h('div');
    const redraw = () => drawRows(out, source);
    searchI.addEventListener('input', debounce(() => { state.q = searchI.value; redraw(); }, 120));
    const monthsPresent = [...new Set(source.map((t) => t.occurred_on.slice(0, 7)))].sort().reverse();
    const years = [...new Set(source.map((t) => t.occurred_on.slice(0, 4)))].sort().reverse();
    const people = [...new Set(source.map((t) => t.person_name || t.client_name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const defs = [
      { key: 'dir', label: 'Type', options: [['in', 'Money earned'], ['out', 'Money spent']] },
      { key: 'month', label: 'Month', options: monthsPresent.map((m) => [m, `${MONTHS_LONG[+m.slice(5) - 1]} ${m.slice(0, 4)}`]) },
      { key: 'year', label: 'Year', options: years.map((y) => [y, y]) },
      { key: 'method', label: 'Paid by', options: Object.entries(METHODS) },
      { key: 'cat', label: 'Service or category', options: lk.categories.map((c) => [String(c.id), c.name]) },
      { key: 'person', label: 'Person', options: people.map((p) => [p, p]) },
      { key: 'from', label: 'From', type: 'date' },
      { key: 'to', label: 'To', type: 'date' },
    ];
    const filters = filterBar(defs, state, redraw);
    const more = moreButton('Ledger', [
      { label: 'Download as CSV', icon: 'download', onClick: () => exportCsv(filtered(source)) },
      state.deleted ? { label: 'Back to the ledger', icon: 'finance', onClick: () => { state.deleted = false; draw(false); } }
        : { label: `Deleted transactions (${deleted.length})`, icon: 'trash', onClick: () => { state.deleted = true; draw(false); } },
    ]);
    put(wrap,
      state.deleted ? h('div', { class: 'panel pad', style: { marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' } },
        h('span', null, h('b', null, 'Deleted transactions. '), h('span', { class: 'muted' }, 'Restore any to put it back in all totals.')),
        h('button', { class: 'btn sm', onclick: () => { state.deleted = false; draw(false); } }, 'Done')) : '',
      h('div', { class: 'search-row' }, h('label', { class: 'search' }, icon('search'), searchI), filters.button, more),
      filters.pills, out);
    redraw();
  }
  // ---------------------------------------------------------------- breakdown sheet
  function breakdown(kind, { incomeTx, expTx, totIn, totOut, rangeName, from, to }) {
    const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
    const toLedger = (f) => { s.close(); Object.assign(state, { tab: 'ledger', q: '', dir: '', method: '', cat: '', person: '', month: '', year: '', from: `${from}-01`, to: lastDay(to) }, f); draw(false); };
    const groupBy = (list, keyFn, idFn) => {
      const m = new Map();
      for (const t of list) { const k = keyFn(t); const r = m.get(k) || { label: k, id: idFn?.(t), value: 0, count: 0 }; r.value += t.p; r.count++; m.set(k, r); }
      return [...m.values()].filter((r) => r.value !== 0).sort((a, b) => b.value - a.value);
    };
    const section = (title, rows, total, dir, filterKey, cls) => !rows.length ? '' : h('section', { class: 'bd-sec' },
      h('h3', null, title),
      h('div', { class: 'bd-list' }, rows.map((r) => {
        const pct = total > 0 ? Math.max(0, Math.round((r.value / total) * 100)) : 0;
        return h('button', { type: 'button', class: 'bd-row', onclick: () => toLedger({ dir, ...(filterKey ? { [filterKey]: filterKey === 'cat' ? (r.id == null ? '' : String(r.id)) : r.filter ?? r.label } : {}) }) },
          h('span', { class: 'bd-l' }, r.label, h('small', null, `${plural(r.count, 'payment')} · ${pct}%`)),
          h('span', { class: 'bd-v ' + cls }, inr(r.value)),
          h('span', { class: 'bd-bar' }, h('i', { style: { width: `${pct}%` } })));
      })));
    const who = (t) => t.client_name || t.person_name || 'No name';
    const people = (list) => groupBy(list, who).map((r) => ({ ...r, filter: r.label === 'No name' ? '' : r.label }));
    let title, body;
    if (kind === 'in') {
      title = 'Money earned';
      body = [h('p', { class: 'bd-total in' }, inr(totIn), h('span', null, `earned, ${rangeName}`)),
        section('By service', groupBy(incomeTx, (t) => t.category_name || (t.invoice_id ? 'Invoice payments' : 'Not categorised'), (t) => t.category_id), totIn, 'in', 'cat', 'in'),
        section('From', people(incomeTx).slice(0, 8), totIn, 'in', 'person', 'in'),
        section('How it was paid', groupBy(incomeTx, (t) => METHODS[t.method] || 'Other', (t) => t.method).map((r) => ({ ...r, filter: r.id })), totIn, 'in', 'method', 'in')];
    } else if (kind === 'out') {
      title = 'Money spent';
      body = [h('p', { class: 'bd-total out' }, inr(totOut), h('span', null, `spent, ${rangeName}`)),
        section('By category', groupBy(expTx, (t) => t.category_name || (t.invoice_id ? 'Invoice payments' : 'Not categorised'), (t) => t.category_id), totOut, 'out', 'cat', 'out'),
        section('Paid to', people(expTx).slice(0, 8), totOut, 'out', 'person', 'out'),
        section('How it was paid', groupBy(expTx, (t) => METHODS[t.method] || 'Other', (t) => t.method).map((r) => ({ ...r, filter: r.id })), totOut, 'out', 'method', 'out')];
    } else {
      title = 'Net cash flow';
      const net = totIn - totOut;
      body = [h('div', { class: 'bd-net' },
          h('div', null, h('span', null, 'Earned'), h('b', { class: 'in' }, inr(totIn))),
          h('div', null, h('span', null, 'Spent'), h('b', { class: 'out' }, '−' + inr(totOut))),
          h('div', { class: 'eq' }, h('span', null, net >= 0 ? 'Left over' : 'Spent more than earned'), h('b', null, inr(net, { sign: true })))),
        section('Earned, by service', groupBy(incomeTx, (t) => t.category_name || (t.invoice_id ? 'Invoice payments' : 'Not categorised'), (t) => t.category_id), totIn, 'in', 'cat', 'in'),
        section('Spent, by category', groupBy(expTx, (t) => t.category_name || (t.invoice_id ? 'Invoice payments' : 'Not categorised'), (t) => t.category_id), totOut, 'out', 'cat', 'out')];
    }
    body.push(h('p', { class: 'muted small-note bd-foot' }, 'Tap any line to see those transactions in the Ledger.'));
    const s = sheet({ title, body: h('div', { class: 'bd' }, body) });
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
      : empty('No transactions yet', 'Transactions you add appear here.', null, 'finance')));
    const restore = (t) => h('button', { class: 'btn sm', onclick: async (e) => { e.stopPropagation(); try { await api.restore('transactions', t.id); store.changed(); } catch (er) { toastError(er); } } }, icon('undo'), 'Restore');
    const open = (t) => { if (!state.deleted) forms('transaction').then((m) => m.openTransactionForm(t)); };
    const del = (t) => h('button', { class: 'icon-btn', 'aria-label': 'Delete', onclick: async (e) => { e.stopPropagation(); (await forms('transaction')).deleteTransaction(t).catch(toastError); } }, icon('trash'));
    const attach = (t) => t.attachments?.length ? h('button', { class: 'icon-btn', 'aria-label': 'View attachment', onclick: async (e) => { e.stopPropagation(); const { lightbox } = await import('../images.js'); const imgs = t.attachments.filter((a) => a.thumb_path); if (imgs.length) lightbox(imgs.map((a) => ({ ...a, title: t.description || t.person_name })), 0); else { const { signedSrc } = await import('../api.js'); const u = await signedSrc(t.attachments[0].path); if (u) window.open(u, '_blank'); } } }, icon('file')) : null;
    // mobile: grouped by day
    const days = new Map();
    for (const t of rows) { if (!days.has(t.occurred_on)) days.set(t.occurred_on, []); days.get(t.occurred_on).push(t); }
    clear(out,
      h('div', { class: 'figures', style: { gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: '14px' } },
        h('div', null, h('div', { class: 'k' }, `Earned (${payments(rows.filter((t) => t.direction === 'in')).length})`), h('div', { class: 'v in', style: { fontSize: '22px' } }, inr(rin))),
        h('div', null, h('div', { class: 'k' }, `Spent (${rows.filter((t) => t.direction === 'out').length})`), h('div', { class: 'v out', style: { fontSize: '22px' } }, inr(rout))),
        h('div', null, h('div', { class: 'k' }, 'Net'), h('div', { class: 'v', style: { fontSize: '22px' } }, inr(rin - rout, { sign: true })))),
      !rows.length ? h('div', { class: 'panel' }, empty('No matching transactions', 'Try clearing a filter.', null, 'search')) : [
        h('div', { class: 'panel table-wrap only-desk' }, h('table', { class: 't' },
          h('thead', null, h('tr', null, ['Date', 'Person', 'Description', 'Service or category', 'Project', 'Earned', 'Spent', 'Method', ''].map((c, i) => h('th', { class: i === 5 || i === 6 ? 'r' : '' }, c)))),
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
          splitGroups(list).map((g) => g.parts ? splitCard(g) : card(g.t))]))]);
    function card(t, part = false) {
      return h('div', { class: 'tx-card' + (part ? ' tx-part' : ''), onclick: () => open(t) },
        h('span', { class: 'dir-dot ' + t.direction + (part ? ' tx-spacer' : '') }, part ? null : icon(t.direction)),
        h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { class: part ? 'tx-part-name' : '', style: part ? {} : { fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
            part ? (t.category_name || 'Other') : (t.person_name || t.description || t.category_name || 'Transaction')),
          !part && h('div', { class: 'muted', style: { fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, [t.category_name, t.description !== (t.person_name || t.description) ? t.description : null, METHODS[t.method], t.project_name].filter(Boolean).join(', '))),
        state.deleted ? restore(t) : h('div', { class: 'tx-amt ' + t.direction + (part ? ' sm' : '') }, txSigned(t.direction, t.p)));
    }
    // One payment shared across an invoice's services: one line with the whole amount; tap to see the split.
    function splitCard(g) {
      const t = g.parts[0];
      const box = h('div', { class: 'tx-split' });
      const head = h('div', { class: 'tx-card tx-split-head', role: 'button', 'aria-expanded': 'false', onclick: () => {
        const on = box.classList.toggle('open'); head.setAttribute('aria-expanded', String(on));
      } },
        h('span', { class: 'dir-dot ' + t.direction }, icon(t.direction)),
        h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { style: { fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, t.person_name || t.description || 'Payment'),
          h('div', { class: 'muted', style: { fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, [t.description, METHODS[t.method], `${g.parts.length} services`].filter(Boolean).join(', '))),
        h('div', { class: 'tx-amt ' + t.direction }, txSigned(t.direction, g.total)), icon('down', 'tx-split-chev'));
      box.append(head, h('div', { class: 'tx-split-parts' }, g.parts.map((x) => card(x, true))));
      return box;
    }
  }

  draw(false);
}

const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
function exportCsv(rows) {
  const head = ['Code', 'Date', 'Type', 'Amount', 'Method', 'Person', 'Client', 'Service or category', 'Description', 'Project', 'Order', 'Notes'];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [head.join(','), ...rows.map((t) => [t.code, t.occurred_on, t.direction === 'in' ? 'Earned' : 'Spent', (t.p / 100).toFixed(2), METHODS[t.method], t.person_name, t.client_name, t.category_name, t.description, t.project_name, t.order_code, t.notes].map(q).join(','))];
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `studio-transactions-${todayISO()}.csv` });
  document.body.append(a); a.click(); a.remove();
}
