// Choosing a new password: from the emailed link (token), or in Settings while logged in.
import { api } from '../api.js';
import { h, input, field, sheet, toast } from '../ui.js';

const LEAST = 8;
export function passwordForm({ token, big, onDone, onExpired }) {
  const pw = input({ type: 'password', autocomplete: 'new-password', required: true, minlength: LEAST });
  const show = h('button', { class: 'pw-show', type: 'button', 'aria-pressed': 'false', onclick: () => {
    const on = pw.type === 'password'; pw.type = on ? 'text' : 'password'; show.textContent = on ? 'Hide' : 'Show'; show.setAttribute('aria-pressed', String(on));
  } }, 'Show');
  const err = h('div', { class: 'errmsg', role: 'alert' });
  const btn = h('button', { class: 'btn primary block', type: 'submit', style: big ? { height: '52px' } : { height: '52px', marginTop: '4px' } }, 'Save password');
  return h('form', { class: 'form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    if (pw.value.length < LEAST) { err.textContent = `Use at least ${LEAST} characters.`; pw.focus(); return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    try { await api.setPassword(pw.value, token); await onDone(); }
    catch (ex) { if (ex.code === 'expired' && onExpired) return onExpired(ex.message); err.textContent = ex.message; btn.disabled = false; btn.textContent = 'Save password'; }
  } },
    // lets the phone's password manager file the new password under the right login
    api.session?.user?.email && h('input', { type: 'text', autocomplete: 'username', value: api.session.user.email, readonly: true, hidden: true }),
    h('div', { class: 'pw-field' }, field('New password', pw, { hint: `At least ${LEAST} characters` }), show), err, btn);
}

export function openPasswordForm() {
  const s = sheet({ title: 'Change password', body: passwordForm({ onDone: async () => { await s.close(); toast('Password changed. Use it on your other devices too.'); } }) });
}
