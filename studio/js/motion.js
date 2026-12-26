// One way of moving for the whole app. Four moves share one time and one curve:
//   glide   the selected pill slides to its new place (tabs, filters, choices)
//   enter   new content comes in from the side you're heading to
//   fold / resize   things that open or close: the page makes room smoothly, nothing jumps
//   turn    an arrow flips as its section opens or closes
// CSS uses the same two values as --m and --settle (css/glass.css). With "reduce motion" on, nothing moves.
export const TIME = 440, SETTLE = 'cubic-bezier(.32, .72, 0, 1)';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const go = (el, frames, o = {}) => el.animate(frames, { duration: TIME, easing: SETTLE, ...o });

// The spring every selected pill rides on. springAt gives the distance still to go (x) and the speed (v) at t seconds,
// starting `gap` away and already moving at v0, so a new tap mid-slide carries on instead of starting over.
const PACE = 13; export const GLIDE = 0.86;
// How springy: chosen so a pill slips past its place by the same few pixels (over) however far it came, then springs back.
export const bounce = (gap, over = 4) => { const r = Math.log(Math.min(0.12, over / Math.max(1, Math.abs(gap)))); return -r / Math.hypot(Math.PI, r); };
export function springAt(gap, v0, t, damp = 0.9, pace = PACE) {
  const d = damp * pace, fd = pace * Math.sqrt(1 - damp * damp), B = (v0 + d * gap) / fd, e = Math.exp(-d * t), c = Math.cos(fd * t), s = Math.sin(fd * t);
  return { x: e * (gap * c + B * s), v: e * ((B * fd - d * gap) * c - (gap * fd + d * B) * s) };
}
export function spring(damp, N = 52) {
  return { ms: GLIDE * 1000, steps: Array.from({ length: N + 1 }, (_, i) => {
    const { x, v } = springAt(1, 0, (i / N) * GLIDE, damp);
    return i === N ? { k: 0, speed: 0 } : { k: x, speed: Math.abs(v) };
  }) };
}
// Slides an absolutely placed pill from one box to another ({ x, w, y }).
export function glide(el, a, b) {
  if (calm() || (Math.abs(a.x - b.x) < 1 && Math.abs((a.y || 0) - (b.y || 0)) < 1)) return null;
  el.getAnimations().forEach((x) => x.cancel());
  const s = spring(bounce(Math.hypot(a.x - b.x, (a.y || 0) - (b.y || 0)))), far = Math.min(1, Math.abs(a.x - b.x) / 160);
  return el.animate(s.steps.map(({ k, speed }) => {
    const v = Math.min(1, speed / 8) * far, w = (b.w + (a.w - b.w) * k) * (1 + v * 0.14);
    return { left: `${b.x + (a.x - b.x) * k - (w - (b.w + (a.w - b.w) * k)) / 2}px`, width: `${w}px`,
      transform: `translateY(${((a.y || 0) - (b.y || 0)) * k}px) scaleY(${1 + v * 0.06})` };
  }), { duration: s.ms });
}
// For rows of chips or buttons that are redrawn: the colour slides from the old choice to the new one,
// passing behind the chips in between.
export function glideOn(wrap, redraw) {
  const old = wrap.querySelector('.on'), a = wrap.isConnected && old ? old.getBoundingClientRect() : null;
  redraw();
  const el = wrap.querySelector('.on');
  if (calm() || !a || !a.width || !el) return;
  const b = el.getBoundingClientRect();
  if (Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1) return;
  const pill = document.createElement('i'); pill.className = 'glide-pill';
  wrap.classList.add('glide-host'); el.classList.add('gliding'); el.append(pill);
  const run = glide(pill, { x: a.left - b.left, w: a.width, y: a.top - b.top }, { x: 0, w: b.width, y: 0 });
  // the button takes over from the pill in the same frame: its own colour must not fade in, or it blinks
  const end = () => {
    if (!pill.isConnected) return;
    el.style.transition = 'none'; pill.remove(); el.classList.remove('gliding');
    void el.offsetWidth; requestAnimationFrame(() => { el.style.transition = ''; });
  };
  if (!run) return end();
  el.animate([{ color: getComputedStyle(document.body).color }, { color: '#fff' }], { duration: 240, delay: 60, fill: 'backwards' });
  run.onfinish = end; run.oncancel = end;
}

// New content slides in: dir 1 from the right, -1 from the left, 0 just rises a little.
export function enter(el, dir = 0) {
  if (!el || calm()) return;
  settle(el, dir ? (k) => `translateX(${(dir * 26 * k).toFixed(2)}px)` : (k) => `translateY(${(8 * k).toFixed(2)}px)`, dir ? 26 : 8);
}
// Fades something in while it comes to rest on the pills' spring, with a much smaller give.
function settle(el, move, px) {
  el.animate(spring(bounce(px, px * 0.045)).steps.map(({ k }) => ({ transform: Math.abs(k) < 1e-4 ? 'none' : move(k) })), { duration: GLIDE * 1000 });
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
}

// Changing pages. Between tabs, pages move the way the lens in the bar moves. Opening a card, the page grows out of the
// place that was tapped, and going back it settles back down. The old page slips away first, briefly, instead of vanishing.
let tap = null;
addEventListener('pointerdown', (e) => { tap = { x: e.clientX, y: e.clientY, at: performance.now() }; }, { passive: true, capture: true });
const origin = (page, zoom) => {
  const r = page.getBoundingClientRect(), t = zoom > 0 && tap && performance.now() - tap.at < 900 ? tap : { x: innerWidth / 2, y: innerHeight * 0.4 };
  return [t.x - r.left, t.y, r.top];
};
// The old page stays for a moment, behind the new one, so the two overlap and nothing has to wait. Call before the swap;
// the function returned puts it in place after the swap.
export function leavePage(page, { side = 0, zoom = 0 }) {
  if (!page || calm() || !(side || zoom)) return () => {};
  const r = page.getBoundingClientRect(), [x, y] = origin(page, zoom), left = r.left - page.parentElement.getBoundingClientRect().left;
  return () => {
    Object.assign(page.style, { position: 'absolute', zIndex: -1, left: `${left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: 0, pointerEvents: 'none', transformOrigin: `${x}px ${y - r.top}px` });
    page.getAnimations().forEach((a) => a.cancel());
    page.inert = true; page.setAttribute('aria-hidden', 'true'); page.classList.add('page-going');
    document.getElementById('main').append(page);
    const end = () => page.remove();
    const a = page.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: zoom ? `scale(${1 + zoom * 0.018})` : `translateX(${-side * 14}px)` }], { duration: 90, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = end; a.oncancel = end;
  };
}
export function arrivePage(page, { side = 0, zoom = 0 }) {
  if (calm()) return;
  if (!zoom) return enter(page, side);
  const [x, y] = origin(page, zoom); page.style.transformOrigin = `${x}px ${y}px`;
  settle(page, (k) => `scale(${(1 - zoom * 0.04 * k).toFixed(5)})`, 26);
}

// Opening and closing without the page being laid out again on every frame. The layout is set once; then
// everything below glides from where it was (a transform, which the phone's graphics chip moves smoothly,
// in fractions of a pixel), and the cards around the change grow or shrink with it.
// d(k): how far short of the full layout things are drawn, at the start (0) and the end (1).
const PAGE = '.page, .sheet-body, .main';
const live = new Set();
const boxy = (cs) => cs.boxShadow !== 'none' || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0;
// Everything is measured first and started together afterwards, so the phone lays the page out once, not once per piece;
// and only what can be seen moves.
// A long list is moved by the cards on screen, not as one sheet several screens tall, which a phone is slow to draw.
const movers = (n) => n.offsetHeight > innerHeight * 1.6 && n.childElementCount && !boxy(getComputedStyle(n)) ? [...n.children].flatMap(movers) : [n];
function flow(el, from, to, plan) {
  const H = innerHeight + 60;
  for (let node = el; node && node.parentElement && !node.matches(PAGE); node = node.parentElement) {
    const after = []; for (let n = node.nextElementSibling; n; n = n.nextElementSibling) after.push(...movers(n));
    for (const n of after) {
      if (!n.offsetHeight || n.classList.contains('fold-ghost')) continue;
      const r = n.getBoundingClientRect();
      if (Math.min(r.top - from, r.top - to) > H || Math.max(r.bottom - from, r.bottom - to) < -60) continue;
      const p = getComputedStyle(n).position; if (p === 'fixed' || p === 'absolute') continue;
      plan.push([n, [{ transform: `translate3d(0, ${-from}px, 0)` }, { transform: `translate3d(0, ${-to}px, 0)` }], { fill: 'both', composite: live.size ? 'add' : 'replace' }]);   // only two things opening at once need adding up; one alone runs on the graphics chip
    }
    const up = node.parentElement;
    if (up.matches(PAGE)) break;
    const cs = getComputedStyle(up);
    if (boxy(cs)) size(up, cs, up.offsetHeight - from, up.offsetHeight - to, plan);
  }
}
// A box drawn at another height; the margin makes up the difference, so nothing around it is laid out again.
function size(el, cs, h0, h1, plan, more = [{}, {}]) {
  const h = el.offsetHeight, mb = parseFloat(cs.marginBottom) || 0;
  plan.push([el, [{ height: `${h0}px`, marginBottom: `${mb + h - h0}px`, ...more[0] }, { height: `${h1}px`, marginBottom: `${mb + h - h1}px`, ...more[1] }], { fill: 'both' }, true]);
}
const start = (plan, pace = {}) => plan.map(([el, frames, o, box]) => { if (box) el.classList.add('folding-box'); return go(el, frames, { ...o, ...pace }); });
function stopIn(el) { for (const m of [...live]) if (m.el === el || m.el.contains(el) || el.contains(m.el) || !m.el.isConnected) m.end(m.el === el); }
function track(el, runs, done) {
  const m = { el, end(cut) {
    if (!live.delete(m)) return;
    done?.(cut);
    runs.forEach((a) => a.cancel());
    document.querySelectorAll('.folding-box').forEach((b) => { if (![...live].some((o) => o.boxes.includes(b))) b.classList.remove('folding-box'); });
  }, boxes: runs.map((a) => a.effect.target) };
  live.add(m); if (runs[0]) runs[0].onfinish = () => m.end(); else m.end();
}

// Opens or closes one element. `apply` flips the state (class, attribute); the element keeps its
// place until it has finished closing. With `late`, the flip itself waits for the end (<details>).
// `pace` ({ duration, easing }) slows one fold down where a calmer open reads better (the Done list).
export function fold(el, show, apply = () => el.classList.toggle('hidden', !show), { late = false, pace } = {}) {
  stopIn(el);                                        // a newer tap wins over one still moving
  el.style.removeProperty('display');
  if (calm() || !el.isConnected) { apply(); return; }
  const y0 = scrollY;                                // measuring below hides it for a moment; the browser must not keep that scroll
  if (show) apply();
  const cs = getComputedStyle(el), h = el.offsetHeight;
  if (!h) { if (!show) apply(); return; }
  const disp = cs.display, root = el.closest(PAGE) || el.parentElement, tail = () => {   // the first thing below it that shows
    for (let n = el; n && n !== root; n = n.parentElement) for (let x = n.nextElementSibling; x; x = x.nextElementSibling) if (x.offsetHeight) return x;
    return null;
  };
  const t = tail(), edge = () => t ? t.getBoundingClientRect().top : el.parentElement.getBoundingClientRect().bottom, withIt = edge();
  el.style.setProperty('display', 'none', 'important');
  const room = withIt - edge();                      // its height plus the gaps that come and go with it
  const shutH = document.scrollingElement.scrollHeight;   // the page's height once closed
  if (show) el.style.removeProperty('display'); else { el.style.setProperty('display', disp, 'important'); if (!late) apply(); }
  const runs = [], shut = { opacity: 0, paddingTop: '0px', paddingBottom: '0px' }, open = { opacity: 1, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom };
  size(el, cs, show ? 0 : h, show ? h : 0, runs, show ? [shut, open] : [open, shut]);
  flow(el, show ? room : 0, show ? 0 : room, runs);
  const anims = start(runs, pace);
  if (scrollY !== y0) scrollTo(0, y0);               // same frame: undo the browser's jump before anything is drawn
  // Closing near the bottom: the page will end higher than where you are, so glide up with the close
  // (otherwise the browser snaps up when it finishes).
  if (!show) {
    const end = Math.max(0, shutH - innerHeight);
    if (y0 > end) glideScroll(y0, end, pace?.duration || TIME, pace?.easing || SETTLE);
  }
  track(el, anims, (again) => { if (!show) { if (late && !again) apply(); el.style.removeProperty('display'); } });
}

// Scrolls the page from y0 to y1 on the same curve as the motion beside it; a touch or wheel stops it.
function bez(css) {
  const m = /cubic-bezier\(([^)]+)\)/.exec(css); if (!m) return (t) => t;
  const [x1, y1, x2, y2] = m[1].split(',').map(Number);
  const c = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; (c(x1, x2, mid) < x ? (lo = mid) : (hi = mid)); } return c(y1, y2, (lo + hi) / 2); };
}
let glideStop = null;
function glideScroll(y0, y1, ms, easing) {
  glideStop?.();
  const ease = bez(easing), t0 = performance.now(); let raf = 0;
  const stop = () => { cancelAnimationFrame(raf); removeEventListener('touchstart', stop); removeEventListener('wheel', stop); glideStop = null; };
  addEventListener('touchstart', stop, { passive: true }); addEventListener('wheel', stop, { passive: true });
  const step = (now) => { const k = Math.min(1, (now - t0) / ms); scrollTo(0, y0 + (y1 - y0) * ease(k)); if (k < 1) raf = requestAnimationFrame(step); else stop(); };
  raf = requestAnimationFrame(step); glideStop = stop;
}

// For a card or box whose contents are redrawn longer or shorter ("Show more", a form section):
// it grows or shrinks to its new size, new rows rise in one after another, and old rows fade as it closes.
const ROWS = '.row, .tx-card, .day-head, .todo, tr, .field, .rv-link, .choice-row';
export function resize(find, change, { fade = true } = {}) {   // fade: false for form lines (no copy of their fields)
  const a = find(); if (a) stopIn(a);
  const box = a?.isConnected ? a.getBoundingClientRect() : null, y0 = scrollY;
  const before = box && !calm() ? a.cloneNode(true) : null;
  change();
  const b = find();
  if (!before || !b?.isConnected) return;
  const now = b.getBoundingClientRect(), h0 = box.height, h1 = now.height, shift = now.top + scrollY - (box.top + y0);
  if (Math.abs(h1 - h0) < 2 && Math.abs(shift) < 2) return;
  const cs = getComputedStyle(b), pos = cs.position, runs = [];
  const lift = [{ transform: `translate3d(0, ${-shift}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }];
  size(b, cs, h0, h1, runs, Math.abs(shift) > 1 ? lift : undefined);
  flow(b, h1 - h0 + shift, 0, runs);
  let ghost = null;
  if (h1 < h0 && !fade) { /* just closes up */ } else if (h1 < h0) {
    const last = b.children.length > 1 ? b.lastElementChild : null;
    ghost = document.createElement('div'); ghost.className = 'fold-ghost'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
    ghost.style.padding = cs.padding; ghost.append(...before.childNodes);
    runs.push([ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: TIME * 0.7, fill: 'forwards' }]);
    if (last) runs.push([last, [{ opacity: 0 }, { opacity: 1 }], { delay: TIME * 0.35, fill: 'backwards' }]);
    if (pos === 'static') b.style.position = 'relative';
    b.append(ghost);
    // closing a long list from its foot: come back up to it rather than being left far below
    if (now.top + h1 < 150) scrollTo({ top: Math.max(0, now.top + scrollY - 90), behavior: 'smooth' });
  } else {
    const from = now.top + h0 - 70;
    [...b.querySelectorAll(ROWS)].filter((r) => { const t = r.getBoundingClientRect().top; return r.offsetHeight && t >= from && t < innerHeight; }).slice(0, 8)
      .forEach((r, i) => runs.push([r, [{ opacity: 0, transform: 'translate3d(0, 10px, 0)' }, { opacity: 1, transform: 'none' }], { delay: 30 + i * 22, fill: 'backwards' }]));
  }
  track(b, start(runs), () => { ghost?.remove(); if (pos === 'static') b.style.position = ''; });
}

// Flips an arrow that has just been swapped for its opposite.
export function turn(svg, deg = 180, pace = {}) { if (svg && !calm()) go(svg, [{ transform: `rotate(${deg}deg)` }, { transform: 'none' }], pace); }

// Every "More details" section (<details class="more">), wherever it is.
document.addEventListener('click', (e) => {
  const sum = e.target.closest?.('details.more > summary');
  if (!sum || calm()) return;
  e.preventDefault();
  const d = sum.parentElement, show = !d.open || d.classList.contains('closing');
  d.classList.toggle('closing', !show);
  const kids = [...d.children].filter((k) => k !== sum);
  if (show) { d.open = true; kids.forEach((k) => fold(k, true, () => {})); }
  else kids.forEach((k, i) => fold(k, false, () => { if (i === kids.length - 1) { d.open = false; d.classList.remove('closing'); } }, { late: true }));
});
