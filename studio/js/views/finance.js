import { enter, fold, resize, turn } from '../motion.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, empty, paise, inr, fmtDate, todayISO, METHODS, MONTHS_LONG, seg, select, debounce, input, relDay, plural, toastError, filterBar, moreButton, put, txSigned, sheet, viewPicker, quietMoney } from '../ui.js';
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
  state.range = `m:${todayISO().slice(0, 7)}`;   // every visit opens on this month
  Object.assign(state, { q: '', dir: '', method: '', cat: '', person: '', month: '', year: '', from: '', to: '', deleted: false, expanded: query.tx === 'all', list: query.view === 'invoices' ? 'inv' : 'tx', inv: 'all' });
  // One add button, and it follows the tab: a transaction, or an invoice. (The + on phones, this on computers.)
  const deskAdd = h('button', { class: 'btn primary desk-only' }, icon('plus'), h('span'));
  let invNumbers = null;
  const addFor = (list) => (list === 'inv'
    ? () => import('../forms/invoice.js').then((m) => m.openInvoiceForm(null, { numbers: invNumbers }))
    : () => forms('transaction').then((m) => m.openTransactionForm()));
  const setAdd = (list) => {
    deskAdd.lastChild.textContent = list === 'inv' ? 'New invoice' : 'Add transaction';
    deskAdd.onclick = addFor(list);
    import('../app.js').then((m) => m.setPageFab(addFor(list), 'jade'));   // money and invoices both belong to Finance: green
  };
  const pickSlot = h('div', { class: 'fin-pick' });   // the period picker sits beside the title
  page.append(h('header', { class: 'head fin-head' },
    h('div', null, h('h1', null, 'Finance')),
    h('div', { class: 'actions' }, pickSlot, deskAdd)));
  const body = h('div', null, skeleton(5));
  page.append(body);
  const [all, dash, lk] = await Promise.all([api.rpc('transaction_list', { include_deleted: true }), api.rpc('dashboard'), store.lookups()]);
  const txs = all.filter((t) => !t.deleted_at).map((t) => ({ ...t, p: paise(t.amount) }));
  const deleted = all.filter((t) => t.deleted_at).map((t) => ({ ...t, p: paise(t.amount) }));
  const outstanding = paise(dash.outstanding);
  let invCache = null, showHighlights = () => {};
  const invoices = async () => {
    if (!invCache) { const md = await api.rpc('me_data'); invCache = { all: md.invoices || [], numbers: md.numbers }; invNumbers = md.numbers; }
    return invCache;
  };

  function draw(anim) {
    const wrap = h('div', { class: anim ? 'page-enter' : '' });
    clear(body, wrap);
    overview(wrap);
    if (query.tx === 'all' || query.view === 'invoices') { query.tx = null; query.view = null; requestAnimationFrame(() => wrap.querySelector('.tx-sec')?.scrollIntoView({ block: 'start' })); }
  }

  // ---------------------------------------------------------------- overview
  function overview(wrap) {
    if (!txs.length) {
      // nothing recorded yet: the list (with its Invoices switch) still shows, so invoices are reachable
      const ym = todayISO().slice(0, 7);
      wrap.append(transactions({ from: ym, to: ym, rangeName: 'this month' }));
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
    const SHORT = { last12: 'Last 12 months', fy: fyLabel(fy), fyprev: fyLabel(fy - 1), all: 'All time' };
    const picker = viewPicker(oneMonth ? monthName(state.range.slice(2)).replace(/^(\w{3})\w*/, '$1') : SHORT[state.range], 'Show', [
      { label: 'Period', options: RANGES, value: state.range, onPick: (v) => { state.range = v; draw(false); enter(body.firstChild); } },
      { label: 'One month', options: MONTH_OPTS, value: state.range, compact: true, onPick: (v) => { const dir = state.range.startsWith('m:') ? Math.sign(v.localeCompare(state.range)) : 0; state.range = v; draw(false); enter(body.firstChild, dir); } },
      !oneMonth && { label: 'Group by', options: VIEWS, value: state.view, onPick: (v) => { state.view = v; draw(false); enter(body.firstChild); } },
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
    const figure = (kind, label, value, note) => h('button', { type: 'button', class: `figure-btn fig-${kind}${kind === 'net' && totIn - totOut < 0 ? ' neg' : ''}`, 'aria-label': `${label}: see the breakdown`,
      onclick: () => breakdown(kind, { incomeTx, expTx, totIn, totOut, rangeName, from, to }) },
      h('div', { class: 'k' }, label, icon('right')), value, h('div', { class: 'd' }, note));
    const chartPanel = (title, cap, chart, wide) => h('div', { class: 'panel chart-panel' + (wide ? ' wide' : '') }, h('h3', null, title), cap && h('p', { class: 'cap' }, cap), chart);
    const noData = (txt) => h('div', { class: 'muted', style: { padding: '18px 0' } }, txt);

    // Highlights follow the tab: money on Transactions, invoices on Invoices
    const hlSlot = h('div', { class: 'hl-slot' });
    showHighlights = async () => {
      if (state.list === 'inv') {
        const d = await invoices();
        if (state.list !== 'inv') return;
        clear(hlSlot, invoiceHighlights(d.all, { from, to, oneMonth, rangeName }) || '');
      } else clear(hlSlot, highlights({ incomeTx, expTx, totIn, totOut, oneMonth, from, to, rangeName }) || '');
    };
    showHighlights();

    clear(pickSlot, picker);
    put(wrap,
      // nothing earned or spent in the period: three ₹0 cards say nothing, so go straight to the tabs
      byMethod.length > 0 && h('div', { class: 'figures' },
        figure('in', 'Total earned', h('div', { class: 'v in' }, inr(totIn)), cap1(rangeName)),
        figure('out', 'Total spent', h('div', { class: 'v out' }, inr(totOut)), cap1(rangeName)),
        figure('net', 'Net cash flow', h('div', { class: 'v' }, inr(totIn - totOut, { sign: true })), 'Earned minus spent')),
      transactions({ from, to, rangeName }),
      hlSlot,
      !oneMonth && h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, state.view === 'month' ? 'Month by month' : state.view === 'quarter' ? 'Quarter by quarter' : 'Year by year')),
      !oneMonth && chartPanel('Income and expenses', 'Columns are money earned and spent; the line is what was left over.', fit((w) => incomeExpenseChart({ labels, income: keys.map((k) => inc[k]), expense: keys.map((k) => exp[k]) }, w))),
      // each breakdown only when it has something in it; one alone spans the width on computers
      (byService.length || byExpense.length) > 0 && h('div', { class: 'charts', style: { marginTop: '18px' } },
        byService.length ? chartPanel('Income by service', `Where money came from, ${rangeName}.`, fit((w) => rankBars(byService, { color: C.income }, w)), !byExpense.length) : null,
        byExpense.length ? chartPanel('Expenses by category', `Where money went, ${rangeName}.`, fit((w) => rankBars(byExpense, { color: C.expense }, w)), !byService.length) : null),
      // nothing earned or spent: the fold would only hold empty charts
      byMethod.length > 0 && h('details', { class: 'more', style: { marginTop: '22px' } }, h('summary', null, oneMonth ? 'Payment methods and totals' : 'Trends, payment methods and totals', icon('down')),
        h('div', { class: 'charts', style: { marginTop: '16px' } },
          !oneMonth && chartPanel('Revenue trend', null, fit((w) => trendChart({ labels, values: keys.map((k) => inc[k]), color: C.income, name: 'Earned' }, w))),
          !oneMonth && chartPanel('Spending trend', null, fit((w) => trendChart({ labels, values: keys.map((k) => exp[k]), color: C.expense, name: 'Spent' }, w))),
          chartPanel('Payment methods', 'All transactions in this period, by how they were paid.', byMethod.length ? fit((w) => rankBars(byMethod, {}, w)) : noData('No transactions in this period.'), true)),
        periodTotals()));

    // Each period on its own: what was left over, then two bars, all drawn to one scale so periods can be compared.
    function periodTotals() {
      const most = Math.max(1, ...keys.map((k) => Math.max(inc[k], exp[k])));
      const line = (cls, word, v) => h('div', { class: 'pt-line ' + cls }, h('span', { class: 'pt-w' }, word),
        h('span', { class: 'pt-bar' }, v > 0 && h('i', { style: { width: `${Math.max(3, (v / most) * 100)}%` } })), h('span', { class: 'pt-v num' }, inr(v)));
      const name = (k) => state.view === 'month' ? monthName(k) : bucketLabel(k, state.view, true);
      return h('div', { class: 'panel chart-panel pt-panel' }, h('h3', null, 'Earned and spent'),
        h('p', { class: 'cap' }, oneMonth ? 'What came in, what went out and what was left.' : 'What was left each time, newest first.'),
        [...keys].reverse().map((k) => h('div', { class: 'pt' },
          h('div', { class: 'pt-top' }, h('b', null, name(k)), h('b', { class: 'num ' + (inc[k] < exp[k] ? 'out' : inc[k] > exp[k] ? 'in' : '') }, inr(inc[k] - exp[k], { sign: true }))),
          line('pt-in', 'Earned', inc[k]), line('pt-out', 'Spent', exp[k]))));
    }
  }

  // ---------------------------------------------------------------- highlights
  // A headline comparison, then a few facts about the period on screen: one number each, and what it means.
  function highlights({ incomeTx, expTx, totIn, totOut, oneMonth, from, to, rangeName }) {
    const R = (v) => inr(Math.round(v / 100) * 100);                  // whole rupees
    const pct = (v, of) => (of > 0 ? Math.round((v / of) * 100) : 0);
    const short = (iso) => `${+iso.slice(8, 10)} ${MONTHS_LONG[+iso.slice(5, 7) - 1].slice(0, 3)}`;
    const top = (list, key) => {
      const m = new Map();
      for (const t of list) { const k = key(t); if (!k) continue; const r = m.get(k) || { name: k, v: 0, n: 0 }; r.v += t.p; r.n++; m.set(k, r); }
      return [...m.values()].sort((x, y) => y.v - x.v);
    };
    const now = todayISO();

    // ---- headline
    let hero = null;
    if (oneMonth) {
      const ym = from, live = now.startsWith(ym);
      const d = new Date(ym + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1);
      const prev = d.toISOString().slice(0, 7);
      const day = live ? +now.slice(8, 10) : 31;
      const dd = String(day).padStart(2, '0');
      const prevIn = txs.filter((t) => t.direction === 'in' && t.occurred_on.startsWith(prev) && t.occurred_on.slice(8, 10) <= dd).reduce((x, t) => x + t.p, 0);
      const mName = MONTHS_LONG[+ym.slice(5) - 1], pName = MONTHS_LONG[+prev.slice(5) - 1];
      if (totIn > 0 || prevIn > 0) {
        const diff = totIn - prevIn, max = Math.max(totIn, prevIn, 1);
        const span = (m) => (live ? `1–${day} ${m.slice(0, 3)}` : m);
        const daysIn = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate();
        const pace = live && day >= 5 && day < daysIn && totIn > 0 ? Math.round(totIn / day * daysIn) : null;
        const bar = (label, v, cls) => h('div', { class: 'hh-row' }, h('span', { class: 'hh-l' }, label),
          h('span', { class: 'hh-track' }, h('i', { class: cls, style: { width: `${Math.max(1.5, (v / max) * 100)}%` } })), h('b', null, R(v)));
        hero = h('div', { class: 'hh' },
          h('div', { class: 'hh-k' }, prevIn === 0 ? `Earned so far in ${mName}` : diff >= 0 ? `Ahead of ${pName}` : `Behind ${pName}`),
          h('div', { class: 'hh-v ' + (prevIn === 0 ? '' : diff >= 0 ? 'up' : 'down') }, prevIn === 0 ? R(totIn) : (diff >= 0 ? '+' : '−') + R(Math.abs(diff)),
            prevIn > 0 && h('span', null, live ? `by the ${day}${['th', 'st', 'nd', 'rd'][(day % 100 > 10 && day % 100 < 14) || day % 10 > 3 ? 0 : day % 10]}` : 'for the month')),
          h('div', { class: 'hh-bars' }, bar(span(mName), totIn, 'now'), bar(span(pName), prevIn, 'then')),
          pace && h('div', { class: 'hh-foot' }, `At this pace ${mName} ends near `, h('b', null, R(pace)), '.'));
      }
    } else {
      const byM = top(incomeTx, (t) => t.occurred_on.slice(0, 7));
      if (byM.length >= 2) {
        const best = byM[0], avg = byM.reduce((x, r) => x + r.v, 0) / byM.length;
        hero = h('div', { class: 'hh' }, h('div', { class: 'hh-k' }, `Best month, ${rangeName}`),
          h('div', { class: 'hh-v up' }, `${MONTHS_LONG[+best.name.slice(5) - 1]} ${best.name.slice(0, 4)}`),
          h('div', { class: 'hh-foot' }, h('b', null, R(best.v)), ` earned, against an average of ${R(avg)} a month.`));
      }
    }

    // ---- facts
    const tiles = [];
    const tile = (label, value, note, bar, tone) => tiles.push(h('div', { class: 'hl' + (tone ? ' hl-' + tone : '') },
      h('div', { class: 'hl-k' }, label), h('div', { class: 'hl-v' + (String(value).length <= 7 ? ' hl-big' : '') }, value), h('div', { class: 'hl-d' }, note),
      bar != null ? h('div', { class: 'hl-bar' }, h('i', { style: { width: `${Math.min(100, Math.max(2, bar))}%` } })) : null));
    const svc = top(incomeTx, (t) => t.category_name || null);
    if (svc.length) tile('Top service', svc[0].name, `${R(svc[0].v)}, ${pct(svc[0].v, totIn)}% of earnings`, pct(svc[0].v, totIn), 'svc');
    const who = top(incomeTx, (t) => t.client_name || t.person_name || null);
    if (who.length) {
      const n = payments(incomeTx.filter((t) => (t.client_name || t.person_name) === who[0].name)).length;
      tile('Top client', who[0].name, `${R(who[0].v)} from ${plural(n, 'payment')}`, pct(who[0].v, totIn), 'client');
    }
    const days = top(incomeTx, (t) => t.occurred_on);
    if (days.length >= 2) {
      const names = [...new Set(incomeTx.filter((t) => t.occurred_on === days[0].name).map((t) => t.client_name || t.person_name).filter(Boolean))];
      tile('Best day', short(days[0].name), `${R(days[0].v)}${names.length ? ' from ' + (names.length > 2 ? `${names[0]} and ${names.length - 1} others` : names.join(' and ')) : ''}`, null, 'day');
    }
    // clients whose first ever payment falls in this period
    const firstPaid = new Map();
    for (const t of txs) { const k = t.client_id || t.person_name; if (t.direction === 'in' && k && (!firstPaid.has(k) || t.occurred_on < firstPaid.get(k).d)) firstPaid.set(k, { d: t.occurred_on, name: t.client_name || t.person_name }); }
    const fresh = [...firstPaid.values()].filter((x) => x.d.slice(0, 7) >= from && x.d.slice(0, 7) <= to);
    if (fresh.length) tile(fresh.length === 1 ? 'New client' : 'New clients', fresh.length === 1 ? fresh[0].name : String(fresh.length),
      fresh.length === 1 ? `First payment on ${short(fresh[0].d)}` : fresh.slice(0, 2).map((x) => x.name).join(', ') + (fresh.length > 2 ? ` and ${fresh.length - 2} more` : ''), null, 'people');
    const cost = top(expTx, (t) => t.category_name || 'Not categorised');
    if (cost.length) tile('Biggest cost', cost[0].name, `${R(cost[0].v)}, ${pct(cost[0].v, totOut)}% of spending`, pct(cost[0].v, totOut), 'out');
    const pays = payments(incomeTx);
    if (pays.length >= 2) {
      const m = top(pays.map((t) => ({ ...t, p: 1 })), (t) => METHODS[t.method] || null)[0];
      if (m) tile(`Paid by ${m.name}`, `${pct(m.v, pays.length)}%`, `${m.v} of ${plural(pays.length, 'payment')}`, pct(m.v, pays.length), 'pay');
    }
    if (tiles.length % 2 && outstanding > 0) tile('Still due to you', R(outstanding), `On ${plural(dash.outstanding_count, 'order or project', 'orders and projects')}, any month`, null, 'due');
    if (!hero && !tiles.length) return null;
    return [h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Highlights')), hero, h('div', { class: 'hl-grid' }, tiles)];
  }

  // ---------------------------------------------------------------- invoice highlights (Invoices tab)
// 0 days reads as today, 1 as yesterday
const ago = (n) => n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
const old = (n) => n <= 0 ? 'from today' : n === 1 ? '1 day old' : `${n} days old`;

function invoiceHighlights(all, { from, to, oneMonth, rangeName }) {
    if (!all.length) return null;
    const R = (v) => inr(Math.round(v / 100) * 100);
    const pct = (v, of) => (of > 0 ? Math.round((v / of) * 100) : 0);
    const now = todayISO();
    const days = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));
    const inP = all.filter((i) => i.issued_on && i.issued_on.slice(0, 7) >= from && i.issued_on.slice(0, 7) <= to);
    const total = (i) => paise(i.total), got = (i) => Math.min(paise(i.received || 0), paise(i.total));
    const billed = inP.reduce((a, i) => a + total(i), 0), collected = inP.reduce((a, i) => a + got(i), 0);
    const unpaid = all.filter((i) => i.status !== 'paid');
    const dueAll = unpaid.reduce((a, i) => a + Math.max(0, total(i) - got(i)), 0);
    const oldest = unpaid.filter((i) => i.issued_on).sort((a, b) => a.issued_on.localeCompare(b.issued_on))[0];

    // ---- headline: what was invoiced in the period, and how much of it has come in
    let hero = null;
    if (billed > 0) {
      const max = Math.max(billed, 1);
      const bar = (label, v, cls) => h('div', { class: 'hh-row' }, h('span', { class: 'hh-l' }, label),
        h('span', { class: 'hh-track' }, h('i', { class: cls, style: { width: `${Math.max(1.5, (v / max) * 100)}%` } })), h('b', null, R(v)));
      hero = h('div', { class: 'hh' },
        h('div', { class: 'hh-k' }, `Collected on invoices, ${rangeName}`),
        h('div', { class: 'hh-v' + (collected >= billed ? ' up' : '') }, `${pct(collected, billed)}%`, h('span', null, `${R(collected)} of ${R(billed)}`)),
        h('div', { class: 'hh-bars' }, bar('Invoiced', billed, 'then'), bar('Collected', collected, 'now')),
        dueAll > 0 ? h('div', { class: 'hh-foot' }, h('b', null, R(dueAll)), ` still due on ${plural(unpaid.length, 'invoice')}` + (oldest ? `, the oldest from ${oldest.bill_name || oldest.number}, ${ago(days(oldest.issued_on, now))}.` : '.'))
          : h('div', { class: 'hh-foot' }, 'Every invoice is paid.'));
    }

    // ---- facts
    const tiles = [];
    const tile = (label, value, note, bar, tone) => tiles.push(h('div', { class: 'hl' + (tone ? ' hl-' + tone : '') },
      h('div', { class: 'hl-k' }, label), h('div', { class: 'hl-v' + (String(value).length <= 7 ? ' hl-big' : '') }, value), h('div', { class: 'hl-d' }, note),
      bar != null ? h('div', { class: 'hl-bar' }, h('i', { style: { width: `${Math.min(100, Math.max(2, bar))}%` } })) : null));
    if (inP.length) tile('Invoices made', String(inP.length), `${R(billed)} billed ${rangeName}`, null, 'pay');
    const paidWithDates = all.filter((i) => i.status === 'paid' && i.paid_on && i.issued_on);
    if (paidWithDates.length) {
      const avg = Math.round(paidWithDates.reduce((a, i) => a + days(i.issued_on, i.paid_on), 0) / paidWithDates.length);
      tile('Time to get paid', avg === 0 ? 'Same day' : `${avg} ${avg === 1 ? 'day' : 'days'}`, `on average, over ${plural(paidWithDates.length, 'paid invoice')}`, null, 'day');
    }
    if (oldest) tile('Oldest unpaid', oldest.bill_name || oldest.number, `${R(Math.max(0, total(oldest) - got(oldest)))} due, ${old(days(oldest.issued_on, now))}`, null, 'out');
    const byClient = new Map();
    for (const i of inP) { const k = i.bill_name || '—'; const r = byClient.get(k) || { name: k, v: 0, n: 0 }; r.v += total(i); r.n++; byClient.set(k, r); }
    const topC = [...byClient.values()].sort((a, b) => b.v - a.v)[0];
    if (topC && inP.length > 1) tile('Top client', topC.name, `${R(topC.v)} over ${plural(topC.n, 'invoice')}`, pct(topC.v, billed), 'client');
    const biggest = [...inP].sort((a, b) => total(b) - total(a))[0];
    if (biggest && inP.length > 1 && !(topC && topC.n === 1 && topC.name === (biggest.bill_name || '—'))) tile('Biggest invoice', R(total(biggest)), `${biggest.bill_name || ''}, ${biggest.number}`, null, 'svc');
    if (!hero && !tiles.length) return null;
    return [h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Invoice highlights')), hero, tiles.length ? h('div', { class: 'hl-grid' }, tiles) : null];
  }

  // ---------------------------------------------------------------- transactions
  // The latest three for the period on screen; See all opens the rest right here, with search and filters.
  function transactions({ from, to, rangeName }) {
    const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
    const inPeriod = (t) => state.from || state.to || state.month || state.year ? true : t.occurred_on >= `${from}-01` && t.occurred_on <= lastDay(to);
    const sec = h('section', { class: 'tx-sec' });
    let listSeg = null, slideDir = 0;
    const redraw = () => {
      const source = (state.deleted ? deleted : txs).filter((t) => state.deleted || inPeriod(t));
      const searchI = h('input', { type: 'search', placeholder: 'Search transactions', value: state.q, 'aria-label': 'Search transactions' });
      const out = h('div');
      searchI.addEventListener('input', debounce(() => { state.q = searchI.value; drawRows(out, source); }, 120));
      const people = [...new Set(txs.map((t) => t.person_name || t.client_name).filter(Boolean))].sort((x, y) => x.localeCompare(y));
      const filters = filterBar([
        { key: 'dir', label: 'Type', options: [['in', 'Money earned'], ['out', 'Money spent']] },
        { key: 'method', label: 'Paid by', options: Object.entries(METHODS) },
        { key: 'cat', label: 'Service or category', options: lk.categories.map((c) => [String(c.id), c.name]) },
        { key: 'person', label: 'Person', options: people.map((x) => [x, x]) },
        { key: 'from', label: 'From', type: 'date' },
        { key: 'to', label: 'To', type: 'date' },
      ], state, () => redraw());
      setAdd(state.list === 'inv' && !state.deleted ? 'inv' : 'tx');
      if (state.list === 'inv' && !state.deleted) return drawInvoices();
      clear(sec,
        state.deleted ? h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Deleted transactions')) : h('div', { class: 'sec-row tx-switch-row' }, listSwitch()),
        state.deleted ? h('p', { class: 'muted', style: { margin: '-4px 0 12px' } }, 'Restore any to put it back in all totals. ',
          h('button', { class: 'link-btn', onclick: () => { state.deleted = false; redraw(); } }, 'Done')) : '',
        state.expanded ? [h('div', { class: 'search-row' }, h('label', { class: 'search' }, icon('search'), searchI), filters.button), filters.pills] : filters.pills,
        out);
      drawRows(out, source, () => {
        const card = () => [...sec.querySelectorAll('.tx-list, .table-wrap')].find((x) => x.offsetHeight);
        resize(card, () => { state.expanded = !state.expanded; redraw(); });
        turn(sec.querySelector('.tx-more svg'), state.expanded ? -180 : 180);
        if (state.expanded) enter(sec.querySelector('.search-row'));
      });
      // under the list, where you'd look for them: download what's shown, or see what was deleted
      sec.append(h('div', { class: 'tx-tools' },
        source.length ? h('button', { type: 'button', class: 'link-btn', onclick: () => exportCsv(filtered(source)) }, icon('download'), 'Download as CSV') : null,   // nothing to download in an empty period
        state.deleted ? h('button', { type: 'button', class: 'link-btn', onclick: () => { state.deleted = false; redraw(); } }, icon('finance'), 'Back to transactions')
          : deleted.length ? h('button', { type: 'button', class: 'link-btn', onclick: () => { state.deleted = true; state.expanded = true; redraw(); } }, icon('trash'), `Deleted (${deleted.length})`) : null));
    };
    // Transactions or Invoices: one switch above the list
    function listSwitch() {
      if (listSeg) { listSeg.set(state.list); return listSeg; }   // one switch, kept while the list under it is redrawn
      return listSeg = seg([['tx', 'Transactions'], ['inv', 'Invoices']], state.list, (v, dir) => { slideDir = dir; state.list = v; history.replaceState(null, '', v === 'inv' ? '#/finance?view=invoices' : '#/finance'); redraw(); showHighlights();
        if (v === 'tx') [...sec.children].slice(1).forEach((x) => enter(x, dir)); }, { cls: 'tx-switch' });
    }
    let invData = null;
    async function drawInvoices() {
      clear(sec, h('div', { class: 'sec-row tx-switch-row' }, listSwitch()), invData ? '' : skeleton(3));
      if (!invData) {
        try { invData = await invoices(); }
        catch (e) { toastError(e); return; }
        if (state.list !== 'inv') return;
      }
      const { invoicesView } = await import('./invoice-list.js');
      clear(sec, h('div', { class: 'sec-row tx-switch-row' }, listSwitch()), invoicesView(invData.all));
      if (slideDir) { [...sec.children].slice(1).forEach((x) => enter(x, slideDir)); slideDir = 0; }
    }
    redraw();
    transactions.show = (f) => { Object.assign(state, { q: '', dir: '', method: '', cat: '', person: '', month: '', year: '', from: '', to: '', deleted: false }, f, { expanded: true, list: 'tx' }); redraw(); sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    return sec;
  }
  // ---------------------------------------------------------------- breakdown sheet
  function breakdown(kind, { incomeTx, expTx, totIn, totOut, rangeName, from, to }) {
    const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
    const toLedger = (f) => { s.close(); transactions.show({ from: `${from}-01`, to: lastDay(to), ...f }); };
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
    body.push(h('p', { class: 'muted small-note bd-foot' }, 'Tap any line to see those transactions.'));
    const s = sheet({ title, tone: kind, body: h('div', { class: 'bd' }, body) });
  }

  function filtered(source) {
    return source.filter((t) => (!state.dir || t.direction === state.dir) && (!state.method || t.method === state.method)
      && (!state.cat || String(t.category_id) === state.cat) && (!state.person || (t.person_name || t.client_name) === state.person)
      && (!state.month || t.occurred_on.startsWith(state.month)) && (!state.year || t.occurred_on.startsWith(state.year))
      && (!state.from || t.occurred_on >= state.from) && (!state.to || t.occurred_on <= state.to)
      && textMatch(state.q, t.person_name, t.client_name, t.description, t.notes, t.project_name, t.project_code, t.order_code, t.order_name, t.category_name, t.code, String(t.amount)));
  }
  function drawRows(out, source, toggle) {
    const all = filtered(source);
    const groupsAll = splitGroups(all);
    const limit = state.expanded ? Infinity : 3;
    const shown = new Set(groupsAll.slice(0, limit).flatMap((g) => g.parts || [g.t]));
    const rows = all.filter((t) => shown.has(t));
    const hidden = groupsAll.length - Math.min(groupsAll.length, limit);
    if (!source.length) return clear(out, state.deleted ? h('div', { class: 'panel' }, empty('Nothing deleted', 'Deleted transactions wait here so they can be restored.', null, 'trash'))
      : quietMoney('Nothing earned or spent', 'The coin bowl is waiting for company.'));
    const restore = (t) => h('button', { class: 'btn sm', onclick: async (e) => { e.stopPropagation(); try { await api.restore('transactions', t.id); store.changed(); } catch (er) { toastError(er); } } }, icon('undo'), 'Restore');
    const open = (t) => { if (!state.deleted) forms('transaction').then((m) => m.openTransactionForm(t)); };
    const del = (t) => h('button', { class: 'icon-btn', 'aria-label': 'Delete', onclick: async (e) => { e.stopPropagation(); (await forms('transaction')).deleteTransaction(t).catch(toastError); } }, icon('trash'));
    const attach = (t) => t.attachments?.length ? h('button', { class: 'icon-btn', 'aria-label': 'View attachment', onclick: async (e) => { e.stopPropagation(); const { lightbox } = await import('../images.js'); const imgs = t.attachments.filter((a) => a.thumb_path); if (imgs.length) lightbox(imgs.map((a) => ({ ...a, title: t.description || t.person_name })), 0); else { const { signedSrc } = await import('../api.js'); const u = await signedSrc(t.attachments[0].path); if (u) window.open(u, '_blank'); } } }, icon('file')) : null;
    // mobile: grouped by day
    const days = new Map();
    for (const t of rows) { if (!days.has(t.occurred_on)) days.set(t.occurred_on, []); days.get(t.occurred_on).push(t); }
    clear(out,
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
        h('div', { class: 'panel only-mob tx-list' }, [...days].map(([day, list]) => h('div', { class: 'tx-day' },
          h('div', { class: 'day-head' }, relDay(day)),
          splitGroups(list).map((g) => g.parts ? splitCard(g) : card(g.t)))),
          toggle && (hidden > 0 || state.expanded) && groupsAll.length > 3 ? h('button', { type: 'button', class: 'tx-more', onclick: toggle },
            state.expanded ? 'Show less' : `See ${hidden} more`, icon(state.expanded ? 'up' : 'down')) : null),
        toggle && (hidden > 0 || state.expanded) && groupsAll.length > 3 ? h('button', { type: 'button', class: 'tx-more tx-more-desk', onclick: toggle },
          state.expanded ? 'Show less' : `See ${hidden} more`, icon(state.expanded ? 'up' : 'down')) : null]);
    function card(t, part = false) {
      return h('div', { class: 'tx-card' + (part ? ' tx-part' : ''), onclick: () => open(t) },
        h('span', { class: 'dir-dot ' + t.direction + (part ? ' tx-spacer' : '') }, part ? null : icon(t.direction)),
        h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { class: part ? 'tx-part-name' : '', style: part ? {} : { fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
            part ? (t.category_name || 'Other') : (t.person_name || t.client_name || t.description || t.category_name || 'Transaction')),
          !part && h('div', { class: 'muted', style: { fontSize: '13.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, [t.category_name, t.description !== (t.person_name || t.description) ? t.description : null, METHODS[t.method], t.project_name].filter(Boolean).join(', '))),
        state.deleted ? restore(t) : h('div', { class: 'tx-amt ' + t.direction + (part ? ' sm' : '') }, txSigned(t.direction, t.p)));
    }
    // One payment shared across an invoice's services: one line with the whole amount; tap to see the split.
    function splitCard(g) {
      const t = g.parts[0];
      const box = h('div', { class: 'tx-split' });
      const head = h('div', { class: 'tx-card tx-split-head', role: 'button', 'aria-expanded': 'false', onclick: () => {
        const on = !box.classList.contains('open'); head.setAttribute('aria-expanded', String(on));
        fold(box.lastChild, on, () => box.classList.toggle('open', on));
      } },
        h('span', { class: 'dir-dot ' + t.direction }, icon(t.direction)),
        h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { style: { fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, t.person_name || t.client_name || t.description || 'Payment'),
          h('div', { class: 'tx-sub' }, h('span', null, ((t.description || '').replace(/^Invoice\s+/, '').split(',')[0] || METHODS[t.method]) + ','),
            h('span', { class: 'tx-split-n' }, `${g.parts.length} services`, icon('down', 'tx-split-chev')))),
        h('div', { class: 'tx-amt ' + t.direction }, txSigned(t.direction, g.total)));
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
