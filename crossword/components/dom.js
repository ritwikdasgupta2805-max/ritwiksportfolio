// Tiny DOM helpers (same pattern as GRID POP).

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, val); else el.style[prop] = val;
      }
    } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function toast(msg, { ms = 2400 } = {}) {
  const root = document.querySelector('.cw-app') || document.body;
  root.querySelectorAll('.cw-toast').forEach((t) => t.remove());
  const t = h('div', { class: 'cw-toast', role: 'status' }, msg);
  root.append(t);
  setTimeout(() => t.classList.add('is-out'), ms - 250);
  setTimeout(() => t.remove(), ms);
}

export const prefersReducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};
