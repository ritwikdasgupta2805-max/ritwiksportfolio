import { api } from '../api.js';
import { DELETE, addDelete } from '../delete.js';
import { store } from '../store.js';
import { similarName, askSamePerson } from './same-person.js';
import { icon } from '../icons.js';
import { h, sheet, field, input, textarea, toast, toastError, fmtPhone } from '../ui.js';

export function phoneProblem(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.length === 10 || (d.length === 11 && d[0] === '0') || (d.length === 12 && d.startsWith('91'))) return null;
  if (String(v).trim().startsWith('+') && d.length >= 8) return null;
  return 'Enter a 10-digit mobile number.';
}

export function openClientForm(existing = null, { name = '' } = {}) {
  return new Promise((resolve) => {
    let result = null;
    const c = existing || {};
    const nameI = input({ value: c.name || name, autofocus: true, autocomplete: 'name', autocapitalize: 'words' });
    const phoneI = input({ value: c.phone ? fmtPhone(c.phone) : '', type: 'tel', inputmode: 'tel', autocomplete: 'tel' });
    const emailI = input({ value: c.email || '', type: 'email', inputmode: 'email' });
    const addrI = textarea({ value: c.address || '', rows: 2 });
    const notesI = textarea({ value: c.notes || '', rows: 2 });
    const fName = field('Name', nameI, { full: true });
    const dupHint = h('div', { class: 'hint' });
    const fPhone = field('Phone', phoneI, { hint: 'Indian mobile numbers get +91 added automatically.' });
    fPhone.append(dupHint);
    phoneI.addEventListener('input', () => {
      const d = phoneI.value.replace(/\D/g, '').slice(-10);
      const dup = d.length === 10 && (store.peek()?.clients || []).find((x) => x.id !== c.id && (x.phone || '').endsWith(d));
      dupHint.textContent = dup ? `${dup.name} already has this number.` : '';
      dupHint.style.color = dup ? 'var(--ochre)' : '';
    });
    const save = h('button', { class: 'btn primary', type: 'submit', form: 'client-form' }, existing ? 'Save changes' : 'Add client');
    const form = h('form', { id: 'client-form', class: 'form', onsubmit: async (e) => {
      e.preventDefault();
      fName.setError(nameI.value.trim() ? '' : 'Name is required.');
      const pp = phoneProblem(phoneI.value); fPhone.setError(pp);
      if (!nameI.value.trim() || pp) return;
      save.disabled = true;
      if (!existing) {
        // a client with a similar name already exists? ask before making a second one
        const others = (store.peek()?.clients || []).filter((x) => !x.archived_at && similarName(x.name, nameI.value));
        if (others.length) {
          const ans = await askSamePerson(nameI.value.trim(), others);
          if (!ans) { save.disabled = false; return; }
          if (ans !== 'new') { result = ans; toast(`Opened ${ans.name}`); await s.close(); location.hash = `#/clients/${ans.id}`; return; }
        }
      }
      try {
        result = await api.save('clients', { id: c.id, name: nameI.value, phone: phoneI.value, email: emailI.value, address: addrI.value, notes: notesI.value });
        toast(existing ? 'Client saved' : `${result.name} added`);
        s.clearDraft(); s.close();
        store.changed();
      } catch (ex) { toastError(ex); save.disabled = false; }
    } }, h('div', { class: 'fields' }, fName, h('div', { class: 'full' }, fPhone)),
      h('details', { class: 'more', open: !!(c.email || c.address || c.notes) || undefined }, h('summary', null, 'Email, address and notes', icon('down')),
        h('div', { class: 'fgroup' }, h('div', { class: 'fields' }, field('Email', emailI, { optional: true, full: true }),
          field('Address', addrI, { optional: true, full: true }), field('Notes', notesI, { optional: true, full: true })))));
    const s = sheet({ draft: existing || name ? null : 'client', title: existing ? 'Edit client' : 'New client', body: form, foot: [save], onClose: () => resolve(result) });
    if (existing?.id) addDelete(s, 'Delete client', (sh) => DELETE.client(existing, sh));
  });
}
