// One way of moving for the whole app. Four moves share one time and one curve:
//   glide   the selected pill slides to its new place (tabs, filters, choices)
//   enter   new content comes in from the side you're heading to
//   fold / resize   things that open or close: the page makes room smoothly, nothing jumps
//   turn    an arrow flips as its section opens or closes
// CSS uses the same two values as --m and --settle (css/glass.css). With "reduce motion" on, nothing moves.
export const TIME = 440, SETTLE = 'cubic-bezier(.32, .72, 0, 1)';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const go = (el, frames, o = {}) => el.animate(frames, { duration: TIME, easing: SETTLE, ...o });

// The spring every selected pill rides on: k(t) runs 1 → 0 with a slight give; speed is how fast, 0 to 1.
export function spring(N = 36) {
  const T = 0.62, damp = 0.8, f = 13, fd = f * Math.sqrt(1 - damp * damp);
  return { ms: T * 1000, steps: Array.from({ length: N + 1 }, (_, i) => {
    const t = (i / N) * T, e = Math.exp(-damp * f * t);
    return i === N ? { k: 0, speed: 0, left: 0 }
      : { k: e * (Math.cos(fd * t) + (damp * f / fd) * Math.sin(fd * t)), speed: e * (f * f / fd) * Math.sin(fd * t), left: 1 - i / N };
  }) };
}
// Slides an absolutely placed pill from one box to another ({ x, w, y }).
export function glide(el, a, b) {
  if (calm() || (Math.abs(a.x - b.x) < 1 && Math.abs((a.y || 0) - (b.y || 0)) < 1)) return null;
  el.getAnimations().forEach((x) => x.cancel());
  const s = spring(), far = Math.min(1, Math.abs(a.x - b.x) / 160);
  return el.animate(s.steps.map(({ k, speed }) => {
    const v = Math.min(1, speed / 9) * far, w = (b.w + (a.w - b.w) * k) * (1 + v * 0.14);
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
  const end = () => { pill.remove(); el.classList.remove('gliding'); };
  if (!run) return end();
  el.animate([{ color: getComputedStyle(document.body).color }, { color: '#fff' }], { duration: 240, delay: 60, fill: 'backwards' });
  run.onfinish = end; run.oncancel = end;
}

// New content slides in: dir 1 from the right, -1 from the left, 0 just rises a little.
export function enter(el, dir = 0) {
  if (!el || calm()) return;
  go(el, [{ opacity: 0, transform: dir ? `translateX(${dir * 34}px)` : 'translateY(8px)' }, { opacity: 1, transform: 'none' }]);
}

// Opens or closes one element. `apply` flips the state (class, attribute); the element keeps its
// place until it has finished closing. With `late`, the flip itself waits for the end (<details>).
export function fold(el, show, apply = () => el.classList.toggle('hidden', !show), { late = false } = {}) {
  const run = (el._fold = {});                       // a newer tap wins over one still moving
  el.getAnimations().forEach((x) => x.cancel());
  el.nextElementSibling?.getAnimations().filter((x) => x.id === 'fold').forEach((x) => x.cancel());
  el.style.removeProperty('display');
  if (calm() || !el.isConnected) { apply(); return; }
  if (show) apply();
  const cs = getComputedStyle(el), h = el.offsetHeight;
  if (!h) { if (!show) apply(); return; }
  const next = el.nextElementSibling, edge = () => next?.offsetHeight ? next.getBoundingClientRect().top : el.parentElement.getBoundingClientRect().bottom;
  const withIt = edge(), disp = cs.display, mt = parseFloat(cs.marginTop) || 0, mb = parseFloat(cs.marginBottom) || 0;
  el.style.setProperty('display', 'none', 'important');
  const extra = withIt - edge() - h;                 // gaps and margins that come and go with it
  if (show) el.style.removeProperty('display'); else { el.style.setProperty('display', disp, 'important'); if (!late) apply(); }
  const grid = getComputedStyle(el.parentElement).display.includes('grid') && next?.offsetHeight;
  const shut = { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, marginBottom: `${grid ? mb : mb - extra}px` };
  const open = { height: `${h}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, opacity: 1, marginBottom: `${mb}px` };
  void mt;
  el.classList.add('folding-box');
  const a = go(el, show ? [shut, open] : [open, shut]);
  if (grid) {
    const m = parseFloat(getComputedStyle(next).marginTop) || 0, f = [{ marginTop: `${m - extra}px` }, { marginTop: `${m}px` }];
    go(next, show ? f : f.reverse(), { id: 'fold' });
  }
  a.onfinish = () => { if (el._fold !== run) return; el.classList.remove('folding-box'); if (!show) { if (late) apply(); el.style.removeProperty('display'); } };
}

// For a card or box whose contents are redrawn longer or shorter ("Show more", a form section):
// it grows or shrinks to its new size, new rows rise in one after another, and old rows fade as it closes.
const ROWS = '.row, .tx-card, .day-head, .todo, tr, .field, .rv-link, .choice-row';
export function resize(find, change) {
  const a = find(), box = a?.isConnected ? a.getBoundingClientRect() : null, y0 = scrollY;
  const before = box && !calm() ? a.cloneNode(true) : null;
  change();
  const b = find();
  if (!before || !b?.isConnected) return;
  const now = b.getBoundingClientRect(), h0 = box.height, h1 = now.height, shift = box.top + y0 - (now.top + scrollY);
  if (Math.abs(h1 - h0) < 2 && Math.abs(shift) < 2) return;
  const cs = getComputedStyle(b), mt = parseFloat(cs.marginTop) || 0, pos = cs.position;
  b.classList.add('folding-box');
  const run = go(b, [{ height: `${h0}px`, marginTop: `${mt + shift}px` }, { height: `${h1}px`, marginTop: `${mt}px` }]);
  let ghost = null;
  if (h1 < h0) {
    ghost = document.createElement('div'); ghost.className = 'fold-ghost'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
    ghost.style.padding = cs.padding; ghost.append(...before.childNodes);
    if (pos === 'static') b.style.position = 'relative';
    b.append(ghost);
    go(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: TIME * 0.7, fill: 'forwards' });
    if (b.children.length > 2) go(b.children[b.children.length - 2], [{ opacity: 0 }, { opacity: 1 }], { delay: TIME * 0.35, fill: 'backwards' });
    // closing a long list from its foot: come back up to it rather than being left far below
    const foot = now.top + (scrollY ? 0 : 0) + h1;
    if (foot < 150) scrollTo({ top: Math.max(0, now.top + scrollY - 90), behavior: 'smooth' });
  } else {
    const from = now.top + h0 - 70;
    [...b.querySelectorAll(ROWS)].filter((r) => r.offsetHeight && r.getBoundingClientRect().top >= from).slice(0, 14)
      .forEach((r, i) => go(r, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { delay: 30 + i * 22, fill: 'backwards' }));
  }
  run.onfinish = run.oncancel = () => { b.classList.remove('folding-box'); ghost?.remove(); if (pos === 'static') b.style.position = ''; };
}

// Flips an arrow that has just been swapped for its opposite.
export function turn(svg, deg = 180) { if (svg && !calm()) go(svg, [{ transform: `rotate(${deg}deg)` }, { transform: 'none' }]); }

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
