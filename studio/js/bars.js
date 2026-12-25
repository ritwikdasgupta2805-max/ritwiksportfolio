// Progress bars and charts fill up when they come into view: scrolling the page, or a pop-up opening.
// One place watches the whole app, so any bar added later behaves the same way. A bar plays once per visit
// to a page: when fresh data redraws it, it stays full (or carries on from where it was), and only a bar
// whose value changed plays again. With "reduce motion" on, or if this file fails, bars are simply full.
import { SETTLE, calm } from './motion.js';
const BARS = '.pg-bar > i, .hl-bar > i, .hh-track > i, .ft-bar > i, .bd-bar > i, .progress > i, .pj-bar > span, .cb-bar > span, .pt-bar > i';
const CHARTS = 'svg.chart';
const FILL = 1400, GAP = 90;                    // how long one bar takes; bars seen together follow each other
const played = new Map();                       // what has played on this page, and when it started
const inSheet = (el) => el.closest('.sheet');
const keyOf = (el, box) => (el.getAttribute('style') || '') + '|' + (box.parentElement?.textContent || '').slice(0, 90) + '|' + (el.getAttribute('class') || '');

let lastAt = 0, turn = 0;
function wait() {                               // bars that arrive in the same moment go one after another
  const now = performance.now();
  turn = now - lastAt < 120 ? Math.min(turn + 1, 7) : 0; lastAt = now;
  return turn * GAP;
}
function play(box) {
  if (box.matches(CHARTS)) { box.classList.remove('bar-wait'); played.set(keyOf(box, box), performance.now()); return; }
  for (const el of box.children) {
    if (!el._waits) continue;
    el._waits = false; el.style.clipPath = '';
    const delay = wait();
    if (!inSheet(el)) played.set(keyOf(el, box), performance.now() + delay);
    fill(el, delay);
  }
}
const fill = (el, delay, from = 0) => {
  const a = el.animate([{ clipPath: 'inset(0 100% 0 0 round 9px)' }, { clipPath: 'inset(0 0 0 0 round 9px)' }], { duration: FILL, delay, easing: SETTLE, fill: 'backwards' });
  if (from) a.currentTime = from;
};
// a tall chart waits until a good part of it shows
const shown = (e) => !e.target.matches(CHARTS) || e.intersectionRatio >= 0.38 || e.intersectionRect.height > 220;
// on the page a bar counts as seen once it is clear of the tab bar; in a pop-up, as soon as it shows
const see = (margin) => new IntersectionObserver((list, io) => list.forEach((e) => { if (e.isIntersecting && shown(e)) { io.unobserve(e.target); play(e.target); } }), { rootMargin: `0px 0px -${margin}px 0px`, threshold: [0, 0.15, 0.4] });
let onPage, onSheet;

function ready(root) {
  if (root.nodeType !== 1) return;
  const find = (q) => [...(root.matches(q) ? [root] : []), ...root.querySelectorAll(q)];
  for (const el of find(BARS)) {
    if (el._waits !== undefined || !el.isConnected) continue;
    const box = el.parentElement, sheet = inSheet(el), at = sheet ? undefined : played.get(keyOf(el, box));
    if (at !== undefined) { el._waits = false; const gone = performance.now() - at; if (gone < FILL) fill(el, 0, Math.max(0, gone)); continue; }
    el._waits = true; el.style.clipPath = 'inset(0 100% 0 0)';
    (sheet ? onSheet : onPage).observe(box);
  }
  for (const svg of find(CHARTS)) {
    if (svg._seen || !svg.isConnected) continue;
    svg._seen = true;
    if (!inSheet(svg) && played.has(keyOf(svg, svg))) { svg.classList.add('bar-done'); continue; }
    svg.classList.add('bar-wait'); (inSheet(svg) ? onSheet : onPage).observe(svg);
  }
}
export function startBars() {
  if (onPage || calm() || !('IntersectionObserver' in window)) return;
  onPage = see(matchMedia('(max-width: 959px)').matches ? 90 : 12); onSheet = see(0);
  addEventListener('hashchange', () => played.clear(), true);
  // runs before the new content is painted, so a bar is never seen full and then emptied
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(ready))).observe(document.body, { childList: true, subtree: true });
  ready(document.body);
}
