// Draws board silhouettes: the full-size board backdrop and small shape thumbnails.
import { VOID, STONE, ICE, THAWED, BLOCK, boardFromRows } from '../engine/board.js?v=mx535jvd';

const PIECE = ['#FF1F4F', '#FFBF00', '#1C7BFF', '#22C629', '#B42BF0', '#FF7300'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function setup(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}

/**
 * The board backdrop: every playable cell is a rounded rect, grown so neighbours merge into
 * one white shape with a thick ink outline and a hard drop shadow. Void cells stay empty,
 * so the board's silhouette is unmistakable.
 */
export const SIL_MARGIN = 8; // the outline extends this far beyond the board box

export function drawSilhouette(canvas, board, { cell, gap, pad, shadow, border = 3.5 }) {
  const pitch = cell + gap;
  const M = SIL_MARGIN;
  const w = board.w * pitch - gap + pad * 2 + M * 2;
  const h = board.h * pitch - gap + pad * 2 + shadow + M * 2;
  const ctx = setup(canvas, w, h);
  canvas.style.left = -M + 'px';
  canvas.style.top = -M + 'px';
  const each = (inflate, radius, dy, fill) => {
    ctx.fillStyle = fill;
    for (let r = 0; r < board.h; r++) for (let c = 0; c < board.w; c++) {
      if (board.kind[r * board.w + c] === VOID) continue;
      const x = M + pad + c * pitch - inflate, y = M + pad + r * pitch - inflate + dy;
      rr(ctx, x, y, cell + inflate * 2, cell + inflate * 2, radius);
      ctx.fill();
    }
  };
  // Travel Town wooden tray: soft blurred shadow, warm wood frame, darker inner rim, sand floor
  const edge = pad - 2;
  ctx.save();
  ctx.shadowColor = 'rgba(60, 35, 10, .38)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = shadow;
  each(edge + border, 14, 0, '#9C6234');           // frame base (casts the shadow)
  ctx.restore();
  each(edge + border, 14, -1.5, '#C98B52');        // frame face
  each(edge + border - 1.5, 12, -2.5, '#DDA46A');  // frame highlight
  each(edge + border - 2.5, 12, -1.5, '#C98B52');
  each(edge, 8, 0, '#A8703F');                      // inner rim
  each(edge - 1.5, 7, 1, '#E3BE86');               // sand floor
}

/** Small thumbnail of a board (rows or Board), for map nodes, home and level intro. */
export function drawShapeThumb(canvas, src, size, { content = true, solid = null } = {}) {
  const board = Array.isArray(src) ? boardFromRows(src) : src;
  const dim = Math.max(board.w, board.h);
  const unit = size / (dim + 1);
  const ox = (size - board.w * unit) / 2, oy = (size - board.h * unit) / 2;
  const ctx = setup(canvas, size, size);
  if (solid) {
    // one solid silhouette: ink outline, flat fill, no inner grid
    const o = Math.max(1.6, unit * 0.32);
    for (const [fill, grow] of [['rgba(90,55,20,.28)', o], [solid, 0]]) {
      ctx.fillStyle = fill;
      for (let r = 0; r < board.h; r++) for (let c = 0; c < board.w; c++) {
        if (board.kind[r * board.w + c] === VOID) continue;
        ctx.fillRect(ox + c * unit - grow - 0.3, oy + r * unit - grow - 0.3, unit + grow * 2 + 0.6, unit + grow * 2 + 0.6);
      }
    }
    return;
  }
  const g = Math.max(0.6, unit * 0.12);
  for (let r = 0; r < board.h; r++) for (let c = 0; c < board.w; c++) {
    const i = r * board.w + c;
    const k = board.kind[i];
    if (k === VOID) continue;
    const x = ox + c * unit, y = oy + r * unit;
    // outline halo
    ctx.fillStyle = '#B07A45';
    ctx.fillRect(x - g, y - g, unit + g * 2, unit + g * 2);
  }
  for (let r = 0; r < board.h; r++) for (let c = 0; c < board.w; c++) {
    const i = r * board.w + c;
    const k = board.kind[i];
    if (k === VOID) continue;
    const x = ox + c * unit, y = oy + r * unit;
    let fill = '#F2D8AC';
    if (content) {
      if (k === STONE) fill = '#9c968f';
      if (k === 6) fill = '#2A2A3A';
      else if (k === ICE || k === THAWED) fill = '#9fdcff';
      else if (k === BLOCK) fill = PIECE[board.color[i]] || '#ccc';
      else if (board.target[i] >= 0) fill = PIECE[board.target[i]];
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x + g * 0.5, y + g * 0.5, unit - g, unit - g);
  }
}
