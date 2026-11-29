// Canvas renderer for the mosaic artworks (quilt patches with stitching).
import { PALETTE, revealOrder } from '../data/artworks.js?v=mx2646nc';

const orderCache = new Map();
function orderFor(art) {
  if (!orderCache.has(art.id)) orderCache.set(art.id, revealOrder(art));
  return orderCache.get(art.id);
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function setupCanvas(canvas, cssSize) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const px = Math.round(cssSize * dpr);
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
  return px;
}

/**
 * Draw an artwork with `revealed` patches visible (0-144), in its stable stitching order.
 * opts.silhouette: draw hidden patches as faint outlines (gallery/locked)
 */
export function drawArt(canvas, art, revealed = 144, opts = {}) {
  const size = opts.size || canvas.clientWidth || 120;
  const px = setupCanvas(canvas, size);
  const ctx = canvas.getContext('2d');
  const n = 12;
  const pad = opts.flat ? 0 : px * 0.02;
  const cell = (px - pad * 2) / n;
  const gap = Math.max(0.6, cell * 0.06);
  const order = orderFor(art);
  // `revealed` is either a patch count (stable scattered order) or a 144-char '0'/'1' mask
  const shown = typeof revealed === 'string'
    ? new Set([...revealed].map((ch, i) => (ch === '1' ? i : -1)).filter((i) => i >= 0))
    : new Set(order.slice(0, Math.max(0, Math.min(144, Math.round(revealed)))));

  ctx.clearRect(0, 0, px, px);
  if (!opts.transparent) {
    ctx.fillStyle = opts.empty || '#f6eddf';
    roundRect(ctx, 0, 0, px, px, px * 0.08);
    ctx.fill();
  }

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      const ch = art.rows[r][c];
      const x = pad + c * cell + gap / 2;
      const y = pad + r * cell + gap / 2;
      const w = cell - gap;
      const rad = w * 0.22;
      if (!shown.has(i)) {
        if (opts.silhouette && ch !== '.') {
          ctx.fillStyle = 'rgba(43,45,66,0.08)';
          roundRect(ctx, x, y, w, w, rad); ctx.fill();
        } else if (opts.grid !== false && !opts.transparent) {
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          roundRect(ctx, x, y, w, w, rad); ctx.fill();
        }
        continue;
      }
      const base = ch === '.' ? art.bg : PALETTE[ch];
      if (opts.flat) { // seamless image behind the board: no patch grid of its own
        ctx.fillStyle = base;
        ctx.fillRect(pad + c * cell - 0.5, pad + r * cell - 0.5, cell + 1, cell + 1);
        continue;
      }
      // tiny per-patch tone variation gives the fabric feel
      const jitter = ((r * 7 + c * 13 + art.id.length) % 5) * 3 - 6;
      ctx.fillStyle = shade(base, jitter);
      roundRect(ctx, x, y, w, w, rad); ctx.fill();
      if (w > 9) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(x + rad * 0.5, y + w - w * 0.1, w - rad, w * 0.07);
        ctx.strokeStyle = ch === '.' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.45)';
        ctx.lineWidth = Math.max(0.8, w * 0.05);
        ctx.setLineDash([w * 0.12, w * 0.1]);
        roundRect(ctx, x + w * 0.16, y + w * 0.16, w * 0.68, w * 0.68, rad * 0.6);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
}

/** Animate the reveal from one patch count to another. Returns a promise. */
export function animateReveal(canvas, art, from, to, { duration = 1200, onPatch, size } = {}) {
  return new Promise((resolve) => {
    const start = performance.now();
    let last = from;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - t, 2);
      const v = Math.round(from + (to - from) * e);
      if (v !== last) { if (onPatch) onPatch(v); last = v; }
      drawArt(canvas, art, v, { size });
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

/** Animate from one mask to another, adding patches in the order given. */
export function animateMask(canvas, art, fromMask, toMask, { duration = 900, size, transparent, flat, onStep } = {}) {
  return new Promise((resolve) => {
    const add = [];
    for (let i = 0; i < 144; i++) if (toMask[i] === '1' && fromMask[i] !== '1') add.push(i);
    const order = orderFor(art);
    add.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const arr = fromMask.split('');
    const start = performance.now();
    let done = 0;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const want = Math.round(add.length * t);
      if (want > done) {
        while (done < want) arr[add[done++]] = '1';
        drawArt(canvas, art, arr.join(''), { size, transparent, flat });
        onStep && onStep(done);
      }
      if (t < 1) requestAnimationFrame(step); else resolve();
    };
    if (!add.length) { drawArt(canvas, art, toMask, { size, transparent, flat }); resolve(); return; }
    requestAnimationFrame(step);
  });
}
