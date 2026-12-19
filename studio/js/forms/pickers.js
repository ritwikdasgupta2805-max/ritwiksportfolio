// Client picker with autocomplete from the client list; can create a client on the spot.
import { api } from '../api.js';
import { store } from '../store.js';
import { resolveClient } from './same-person.js';
import { h, input, autocomplete, fmtPhone, toast, toastError } from '../ui.js';
import { textMatch } from '../search.js';
import { icon } from '../icons.js';

// canAddClient: when it says no (money spent, say), a typed name stays a plain name and nobody is added as a client.
export function clientPicker({ clientId = null, name = '', allowFreeText = false, onChange, autofocus = false, canAddClient = () => true } = {}) {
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
    source: (q) => (store.peek()?.clients || []).filter((c) => !c.archived_at && textMatch(q, c.name, c.phone, c.code)).map((c) => ({ label: c.name, sub: fmtPhone(c.phone) || c.code, value: c })),
    onPick: async (it, text) => {
      if (it) { client = it.value; inp.value = client.name; }
      else if (!canAddClient()) { client = null; inp.value = text; }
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
    newLabel: (q) => (canAddClient() ? `Add “${q}” as a new client` : null),
  });
  inp.addEventListener('input', () => {
    if (client && inp.value.trim() !== client.name) client = null;
    showStatus(); emit();
  });
  showStatus();
  const el = h('div', null, wrap, status);
  return { el, input: inp, get: () => ({ client, name: inp.value.trim() }) };
}

// Tag several clients: picked names show as removable chips, the search box below adds more.
export function clientTags(initial = []) {
  let picked = initial.filter((c) => c && c.id).map((c) => ({ id: c.id, name: c.name }));
  const chips = h('div', { class: 'ctag-row' });
  const inp = input({ placeholder: 'Search clients', autocapitalize: 'words', autocomplete: 'off', 'aria-label': 'Tag a client' });
  const draw = () => {
    chips.replaceChildren(...picked.map((c) => h('span', { class: 'ctag' }, c.name,
      h('button', { type: 'button', class: 'ctag-x', 'aria-label': `Remove ${c.name}`, onclick: () => { picked = picked.filter((x) => x.id !== c.id); draw(); self.onRemove?.(c); } }, icon('x')))));
    chips.hidden = !picked.length;
    inp.placeholder = picked.length ? 'Add another client' : 'Search clients';
  };
  const add = (c) => { if (c && !picked.some((x) => x.id === c.id)) picked.push({ id: c.id, name: c.name }); inp.value = ''; draw(); };
  const wrap = autocomplete(inp, {
    source: (q) => (store.peek()?.clients || []).filter((c) => !picked.some((x) => x.id === c.id) && textMatch(q, c.name, c.phone, c.code))
      .map((c) => ({ label: c.name, sub: fmtPhone(c.phone) || c.code, value: c })),
    onPick: async (it, text) => {
      if (it) { add(it.value); return; }
      try {
        const r = await resolveClient(text);
        if (r?.client) { add(r.client); if (r.created) { toast(`${r.client.name} added as a client`); store.changed(); } }
      } catch (e) { toastError(e); }
    },
    newLabel: (q) => `Add “${q}” as a new client`,
  });
  draw();
  const self = { el: h('div', { class: 'ctag-field' }, chips, wrap), ids: () => picked.map((c) => c.id), add, remove: (id) => { picked = picked.filter((x) => x.id !== id); draw(); }, onRemove: null };
  return self;
}
