// Bends what's behind the glass tab bar near its rim, like a real lens (iOS 27's Liquid Glass).
// Only Chromium (Chrome, Android, the APK) can use an SVG filter on what's behind an element; other
// browsers keep the plain clear glass. The bend is a small picture where red/green say how far to shift.
const NS = 'http://www.w3.org/2000/svg', RIM = 17, PULL = 44;
const canBend = () => !!navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium');
function lensMap(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h), r = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = Math.max(r, Math.min(w - r, x + .5)), dx = x + .5 - cx, dy = y + .5 - r;   // from the capsule's spine
    const d = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(1, 1 - (r - d) / RIM));     // 0 inside, 1 at the rim
    const bend = 1 - Math.sqrt(1 - t * t), i = (y * w + x) * 4;                            // a rounded edge
    im.data[i] = 128 - (dx / d) * bend * 127; im.data[i + 1] = 128 - (dy / d) * bend * 127; im.data[i + 2] = 128; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c.toDataURL();
}
export function bendGlass(nav) {
  if (!canBend() || matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
  const el = (n, a, ...kids) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
  document.getElementById('bn-refract')?.closest('svg').remove();
  const img = el('feImage', { x: 0, y: 0, result: 'map', preserveAspectRatio: 'none' });
  document.body.append(el('svg', { width: 0, height: 0, style: 'position:absolute', 'aria-hidden': 'true' },
    el('filter', { id: 'bn-refract', x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' }, img,
      el('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: PULL, xChannelSelector: 'R', yChannelSelector: 'G' }))));
  let size = '';
  new ResizeObserver(() => {
    const w = nav.offsetWidth, h = nav.offsetHeight;
    if (!w || size === w + 'x' + h) return;
    size = w + 'x' + h; img.setAttribute('width', w); img.setAttribute('height', h); img.setAttribute('href', lensMap(w, h));
    document.documentElement.classList.add('refract');
  }).observe(nav);
}
