// Client picker with autocomplete from the client list; can create a client on the spot.
import { api } from '../api.js';
import { store } from '../store.js';
import { resolveClient } from './same-person.js';
import { h, input, autocomplete, fmtPhone, toast, toastError } from '../ui.js';
import { textMatch } from '../search.js';
import { icon } from '../icons.js';

export function clientPicker({ clientId = null, name = '', allowFreeText = false, onChange, autofocus = false } = {}) {
  let client = clientId ? (store.peek()?.clients || []).find((c) => c.id === clientId) || { id: clientId, name } : null;
  const inp = input({ value: client?.name || name || '', placeholder: allowFreeText ? 'Type a name' : 'Search clients', autofocus, autocapitalize: 'words', autocomplete: 'off' });
  const status = h('div');
  const showStatus = () => {
    status.replaceChildren();
    if (client) status.append(h('span', { class: 'linked' }, icon('link'), `Linked to ${client.name}’s profile`,
      h('button', { type: 'button', class: 'btn ghost sm', style: { height: '26px', padding: '0 8px' }, onclick: () => { client = null; showStatus(); emit(); inp.focus(); } }, 'Unlink')));
    else if (allowFreeText && inp.value.trim()) status.append(h('span', { class: 'hint' }, 'Not linked to a client profile.'));
  };
  const emit = () => onChange?.({ client, name: inp.value.trim() });
  const wrap = autocomplete(inp, {
    source: (q) => (store.peek()?.clients || []).filter((c) => textMatch(q, c.name, c.phone, c.code)).map((c) => ({ label: c.name, sub: fmtPhone(c.phone) || c.code, value: c })),
    onPick: async (it, text) => {
      if (it) { client = it.value; inp.value = client.name; }
      else {
        try {
          const r = await resolveClient(text);
          if (r?.client) {
            const c = r.client;
            client = { id: c.id, name: c.name, code: c.code };
            inp.value = c.name;
            if (r.created) { toast(`${c.name} added as a client`); store.changed(); }
          }
        } catch (e) { toastError(e); }
      }
      showStatus(); emit();
    },
    newLabel: (q) => `Add “${q}” as a new client`,
  });
  inp.addEventListener('input', () => {
    if (client && inp.value.trim() !== client.name) client = null;
    showStatus(); emit();
  });
  showStatus();
  const el = h('div', null, wrap, status);
  return { el, input: inp, get: () => ({ client, name: inp.value.trim() }) };
}
