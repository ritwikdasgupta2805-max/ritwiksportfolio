// Hand-built SVG charts (no library). Amounts come in as integer paise.
// Colours were checked for colour-blind separation: income #00967A, expense #FB6508.
import { h, inr } from './ui.js';

export const C = { income: '#00967A', expense: '#FB6508', net: '#2A2F9A', single: '#1B4DF5' };
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k) el.append(k);
  return el;
};
const text = (x, y, str, attrs = {}) => { const t = s('text', { x, y, ...attrs }); t.textContent = str; return t; };

function niceMax(v) {
  if (v <= 0) return 100_00;
  const rupees = v / 100;
  const p = 10 ** Math.floor(Math.log10(rupees));
  const m = [1, 2, 2.5, 5, 10].find((x) => x * p >= rupees);
  return m * p * 100;
}
const axisLabel = (p) => inr(Math.round(p / 100) * 100, { compact: true });

let tip;
function showTip(e, html) {
  tip ||= document.body.appendChild(h('div', { class: 'chart-tip' }));
  tip.replaceChildren(...html);
  tip.style.display = 'block';
  const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8);
  tip.style.left = x + 'px';
  tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 12) + 'px';
}
const hideTip = () => { if (tip) tip.style.display = 'none'; };
addEventListener('scroll', hideTip, { passive: true });

// Columns per period for income and expenses, with the net as a line on the same ₹ axis.
export function incomeExpenseChart({ labels, income, expense }, W = 680) {
  const H = 260, L = 52, R = 10, T = 14, B = 28;
  const n = labels.length;
  const net = income.map((v, i) => v - expense[i]);
  // Even, round steps that include zero.
  const hi = Math.max(...income, ...expense, ...net, 1), lo = Math.min(0, ...net);
  const step = niceMax((hi - lo) / 4) || 100_00;
  const max = Math.ceil(hi / step) * step, min = lo < 0 ? -Math.ceil(-lo / step) * step : 0;
  const y = (v) => T + (H - T - B) * (1 - (v - min) / (max - min));
  const band = (W - L - R) / n;
  const bw = Math.min(18, band * 0.32);
  const svg = s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Income and expenses by period' });
  for (let v = min; v <= max + 1; v += step) {
    svg.append(s('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), text(L - 8, y(v) + 4, axisLabel(v), { 'text-anchor': 'end' }));
  }
  if (min < 0) svg.append(s('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), stroke: '#D2D2D7' }));
  const every = Math.ceil(n / Math.max(2, Math.floor((W - L) / 52)));
  labels.forEach((lab, i) => {
    const cx = L + band * i + band / 2;
    if (i % every === 0) svg.append(text(cx, H - 8, lab, { 'text-anchor': 'middle' }));
    const bar = (v, x, color, d) => {
      if (v <= 0) return null;
      const top = y(v), base = y(0), hh = Math.max(1, base - top), r = Math.min(4, hh / 2);
      return s('path', { class: 'bar', d: `M${x},${base}V${top + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${base}z`, fill: color, style: `animation-delay:${i * 30 + d}ms` });
    };
    svg.append(bar(income[i], cx - bw - 1, C.income, 0), bar(expense[i], cx + 1, C.expense, 60));
    const hit = s('rect', { x: L + band * i, y: T, width: band, height: H - T - B, fill: 'transparent' });
    const show = (e) => showTip(e, [h('b', null, lab), h('div', null, `Earned ${inr(income[i])}`), h('div', null, `Spent ${inr(expense[i])}`), h('div', null, `Net ${inr(net[i], { sign: true })}`)]);
    hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show); hit.addEventListener('pointerleave', hideTip);
    svg.append(hit);
  });
  const pts = net.map((v, i) => [L + band * i + band / 2, y(v)]);
  if (n > 1) svg.append(s('path', { class: 'line', d: 'M' + pts.map((p) => p.join(',')).join('L'), fill: 'none', stroke: C.net, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }));
  pts.forEach(([x, yy]) => svg.append(s('circle', { cx: x, cy: yy, r: 4, fill: C.net, stroke: '#FFFFFF', 'stroke-width': 2, 'pointer-events': 'none' })));
  return h('div', null, svg, h('div', { class: 'legend' },
    h('span', null, h('i', { style: { background: C.income } }), 'Earned'), h('span', null, h('i', { style: { background: C.expense } }), 'Spent'),
    h('span', null, h('i', { style: { background: C.net, height: '3px', verticalAlign: '3px' } }), 'Net cash flow')));
}

// One series over time: line + soft area, with a crosshair tooltip.
export function trendChart({ labels, values, color, name }, W = 680) {
  const H = 200, L = 52, R = 14, T = 14, B = 28;
  const n = labels.length;
  const max = niceMax(Math.max(...values, 1));
  const x = (i) => L + (n === 1 ? (W - L - R) / 2 : ((W - L - R) * i) / (n - 1));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const svg = s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': name });
  for (let i = 0; i <= 4; i++) { const v = (max * i) / 4; svg.append(s('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), text(L - 8, y(v) + 4, axisLabel(v), { 'text-anchor': 'end' })); }
  const every = Math.ceil(n / Math.max(2, Math.floor((W - L) / 52)));
  labels.forEach((lab, i) => { if (i % every === 0) svg.append(text(x(i), H - 8, lab, { 'text-anchor': 'middle' })); });
  const pts = values.map((v, i) => [x(i), y(v)]);
  const line = 'M' + pts.map((p) => p.join(',')).join('L');
  svg.append(s('path', { d: `${line}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}z`, fill: color, opacity: 0.1 }),
    s('path', { class: 'line', d: line, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const last = pts[pts.length - 1];
  svg.append(s('circle', { cx: last[0], cy: last[1], r: 4, fill: color, stroke: '#FFFFFF', 'stroke-width': 2 }));
  const cross = s('line', { x1: 0, x2: 0, y1: T, y2: H - B, stroke: '#86868B', 'stroke-width': 1, visibility: 'hidden' });
  const dot = s('circle', { r: 5, fill: color, stroke: '#FFFFFF', 'stroke-width': 2, visibility: 'hidden' });
  svg.append(cross, dot);
  const hit = s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' });
  const move = (e) => {
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(n === 1 ? 0 : ((px - L) / (W - L - R)) * (n - 1))));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(values[i])); dot.setAttribute('visibility', 'visible');
    showTip(e, [h('b', null, labels[i]), h('div', null, `${name} ${inr(values[i])}`)]);
  };
  hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
  hit.addEventListener('pointerleave', () => { hideTip(); cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); });
  svg.append(hit);
  return svg;
}

// Ranked horizontal bars with the amount and share at the tip.
// Width of a 12.5px label in the page's font, measured once per label.
let measureCtx;
function labelWidth(str) {
  measureCtx ||= Object.assign(document.createElement('canvas').getContext('2d'), { font: `12.5px ${getComputedStyle(document.body).fontFamily}` });
  return measureCtx.measureText(str).width;
}

export function rankBars(rows, { color = C.single } = {}, W = 680) {
  const total = rows.reduce((a, r) => a + r.value, 0);
  const sorted = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const max = sorted[0]?.value || 1;
  const fits = (str, room) => { if (labelWidth(str) <= room) return str; let t = str; while (t.length > 1 && labelWidth(t + '…') > room) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  // On a phone the name sits above its bar, so long names have the full width; wider screens keep names beside the bars.
  const stacked = W < 480;
  const L = stacked ? 0 : Math.min(Math.round(W * 0.34), Math.max(64, Math.ceil(Math.max(...sorted.map((r) => labelWidth(r.label)), 0)) + 14));
  const rowH = stacked ? 48 : 34, R = 122, top = stacked ? 20 : 6;
  const H = sorted.length * rowH + 4;
  const svg = s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img' });
  const share = (v) => { const n = Math.round((v / total) * 100); return n < 1 ? '<1%' : `${n}%`; };
  sorted.forEach((r, i) => {
    const yy = i * rowH + top, bh = 16;
    const w = Math.max(bh, ((W - L - R) * r.value) / max), rr = bh / 2;   // rounded at both ends, like every progress bar
    const amount = text(L + w + 8, yy + 13, inr(r.value), { style: 'font-size:12.5px;fill:#1D1D1F;font-weight:600' }), pct = s('tspan', { dx: 7, style: 'fill:#6E6E73;font-weight:500' });
    pct.textContent = share(r.value); amount.append(pct);
    svg.append(stacked
      ? text(0, yy - 6, fits(r.label, W - 4), { style: 'font-size:12.5px;fill:#424245' })
      : text(L - 12, yy + 13, fits(r.label, L - 14), { 'text-anchor': 'end', style: 'font-size:12.5px;fill:#424245' }),
      s('rect', { class: 'hbar', x: L, y: yy, width: w, height: bh, rx: rr, fill: color, style: `animation-delay:${i * 50}ms` }),
      amount);
    const hit = s('rect', { x: 0, y: yy - top, width: W, height: rowH, fill: 'transparent' });
    const show = (e) => showTip(e, [h('b', null, r.label), h('div', null, `${inr(r.value)}, ${share(r.value)} of the total`), r.count ? h('div', null, `${r.count} transaction${r.count === 1 ? '' : 's'}`) : null]);
    hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show); hit.addEventListener('pointerleave', hideTip);
    svg.append(hit);
  });
  return svg;
}

// Draws a chart at the real width of its box (so text stays 11–13px), redrawing on resize.
export function fit(build) {
  const box = h('div', { style: { width: '100%' } });
  let last = 0;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (w > 0 && Math.abs(w - last) > 12) { last = w; box.replaceChildren(build(Math.max(280, w))); }
  }).observe(box);
  return box;
}
