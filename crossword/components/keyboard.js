// Reusable on-screen keyboard for touch devices. Physical keyboards are handled by the game screen.
import { h } from './dom.js?v=mx46k5ok';
import { ICONS } from './icons.js?v=mx46k5ok';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

export function createKeyboard({ onKey, onBackspace, onHide }) {
  const press = (btn, fn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('is-down');
      fn();
    });
    const up = () => btn.classList.remove('is-down');
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
    // keyboard users (switch access, etc.) activate with Enter/Space → click
    btn.addEventListener('click', (e) => { if (e.detail === 0) fn(); });
  };
  const key = (ch) => {
    const b = h('button', { class: 'cw-key', type: 'button', 'aria-label': ch, tabindex: '-1' }, ch);
    press(b, () => onKey(ch));
    return b;
  };
  const back = h('button', { class: 'cw-key cw-key--wide', type: 'button', 'aria-label': 'Delete', tabindex: '-1', html: ICONS.backspace });
  press(back, onBackspace);
  const hide = h('button', { class: 'cw-key cw-key--wide cw-key--soft', type: 'button', 'aria-label': 'Hide keyboard and show clues', tabindex: '-1', html: ICONS.keyboardHide });
  press(hide, onHide);

  const el = h('div', { class: 'cw-keyboard', role: 'group', 'aria-label': 'Keyboard' },
    h('div', { class: 'cw-krow' }, ...ROWS[0].split('').map(key)),
    h('div', { class: 'cw-krow cw-krow--mid' }, ...ROWS[1].split('').map(key)),
    h('div', { class: 'cw-krow' }, hide, ...ROWS[2].split('').map(key), back));
  return { el };
}
