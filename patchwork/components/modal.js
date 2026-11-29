import { h } from './dom.js?v=mx25jlcy';

let stack = [];

/** Open a modal. content: array of nodes. Returns close(). */
export function openModal(content, { onClose, dismissible = false, label = 'Dialog' } = {}) {
  const root = document.querySelector('.pw-app');
  const box = h('div', { class: 'pw-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, ...content);
  const layer = h('div', { class: 'pw-modal-layer' }, box);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    stack = stack.filter((c) => c !== close);
    layer.classList.add('is-out');
    setTimeout(() => layer.remove(), 160);
    onClose && onClose();
  };
  if (dismissible) layer.addEventListener('pointerdown', (e) => { if (e.target === layer) close(); });
  root.append(layer);
  stack.push(close);
  const first = box.querySelector('button');
  if (first) setTimeout(() => first.focus({ preventScroll: true }), 50);
  return close;
}

export function closeAllModals() { [...stack].forEach((c) => c()); }
export function hasModal() { return stack.length > 0; }
