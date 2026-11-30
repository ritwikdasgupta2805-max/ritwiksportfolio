import { h } from './dom.js?v=mx3a8b2f';

let stack = [];

/** Open a dialog. content: nodes. Returns close(). Escape and the backdrop close it when dismissible. */
export function openModal(content, { onClose, dismissible = true, label = 'Dialog', className = '' } = {}) {
  const root = document.querySelector('.cw-app');
  const box = h('div', { class: `cw-modal ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, ...content);
  const layer = h('div', { class: 'cw-modal-layer' }, box);
  const prevFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    stack = stack.filter((c) => c !== close);
    layer.classList.add('is-out');
    setTimeout(() => layer.remove(), 180);
    if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
    onClose && onClose();
  };
  close.dismissible = dismissible;
  if (dismissible) layer.addEventListener('pointerdown', (e) => { if (e.target === layer) close(); });
  root.append(layer);
  stack.push(close);
  const first = box.querySelector('[data-autofocus]') || box.querySelector('button');
  // move focus into the dialog for keyboard and screen-reader users (not on touch, to avoid a stray ring)
  const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } })();
  if (first && !coarse) setTimeout(() => first.focus({ preventScroll: true }), 30);
  return close;
}

export function closeTopModal() {
  const top = stack[stack.length - 1];
  if (top && top.dismissible) { top(); return true; }
  return false;
}
export function closeAllModals() { [...stack].forEach((c) => c()); }
export function hasModal() { return stack.length > 0; }
