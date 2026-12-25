// As the page scrolls, its title sinks a little and fades while the content slides over it.
// Written straight onto the title, once per frame, and only while the title can be seen, so scrolling stays light.
let ticking = false, was = -1;
const frame = () => {
  ticking = false;
  const y = Math.max(0, Math.min(220, scrollY)), head = document.querySelector('.page > .head');
  if (!head || (y === was && head._deep === y)) return;
  was = head._deep = y;
  head.style.transform = y && !head.parentElement.dataset.tone ? `translate3d(0, ${(Math.min(y, 200) * 0.28).toFixed(2)}px, 0)` : '';   // on coloured pages the background does the moving
  head.style.opacity = y ? (1 - Math.min(y, 150) / 190).toFixed(3) : '';
};
// Coloured backgrounds drift slower than the page (css/glass.css, "parallax"). Newer browsers tie that to the scroll themselves;
// for the rest, how far the page has scrolled is handed to the stylesheet here.
function handOver() {
  let due = false;
  const tell = () => { due = false; document.documentElement.style.setProperty('--sy', Math.max(0, Math.min(scrollY, 4000)).toFixed(1)); };
  const ask = () => { if (!due) { due = true; requestAnimationFrame(tell); } };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask, { passive: true }); tell();
}
export function startDepth() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!CSS.supports('animation-timeline: scroll()')) handOver();
  addEventListener('scroll', () => { if (!ticking && (scrollY < 260 || was < 220)) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  addEventListener('hashchange', () => requestAnimationFrame(frame));
}
