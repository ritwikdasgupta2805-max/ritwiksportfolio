// App-wide depth: publishes the scroll position as --sy (unitless px) on <html>, once per frame.
// CSS uses it to drift the glaze wash slower than the page and to sink the page title.
let ticking = false;
const root = document.documentElement;
const frame = () => { ticking = false; root.style.setProperty('--sy', Math.max(0, Math.min(900, Math.round(scrollY)))); };
export function startDepth() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  addEventListener('hashchange', () => requestAnimationFrame(frame));
  frame();
}
