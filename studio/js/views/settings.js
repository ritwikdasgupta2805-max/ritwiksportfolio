import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, input, toast, toastError, todayISO } from '../ui.js';
import { tonePage } from '../backdrop.js';
import { icon } from '../icons.js';

export async function render(page) {
  tonePage(page, 'peach');
  const lk = await store.lookups(true);
  page.append(h('header', { class: 'head' }, h('div', null, h('h1', null, 'Settings'), h('p', { class: 'sub' }, `Logged in as ${api.session?.user?.email || ''}`)),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: async () => { await api.logout(); location.reload(); } }, icon('logout'), 'Log out'))));

  const listEditor = (title, hint, rows, tbl, extra = () => ({})) => {
    const box = h('div', { class: 'panel list' });
    const draw = (items) => clear(box, items.map((r) => {
      const name = input({ value: r.name, class: 'input', style: { height: '40px' }, 'aria-label': `Rename ${r.name}` });
      name.addEventListener('change', async () => {
        if (!name.value.trim() || name.value.trim() === r.name) { name.value = r.name; return; }
        try { await api.save(tbl, { id: r.id, name: name.value }); r.name = name.value.trim(); toast('Renamed'); store.invalidate(); } catch (e) { toastError(e); name.value = r.name; }
      });
      return h('div', { class: 'row', style: { cursor: 'default', padding: '8px 12px' } }, h('div', { class: 'grow' }, name),
        h('button', { class: 'icon-btn', 'aria-label': `Hide ${r.name}`, onclick: async () => {
          try { await api.remove(tbl, r.id); items = items.filter((x) => x !== r); draw(items); store.invalidate(); toast(`${r.name} hidden from lists`); } catch (e) { toastError(e); }
        } }, icon('x')));
    }));
    draw(rows);
    const addI = input({ placeholder: 'Add new', class: 'input' });
    const add = h('form', { style: { display: 'flex', gap: '8px', marginTop: '10px' }, onsubmit: async (e) => {
      e.preventDefault();
      if (!addI.value.trim()) return;
      try { const r = await api.save(tbl, { name: addI.value, ...extra() }); rows = [...rows, r]; draw(rows); addI.value = ''; store.invalidate(); toast(`${r.name} added`); } catch (er) { toastError(er); }
    } }, addI, h('button', { class: 'btn', type: 'submit' }, 'Add'));
    return h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, title)), h('p', { class: 'muted', style: { margin: '-4px 0 12px' } }, hint), box, add);
  };

  const backup = h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Backup')),
    h('div', { class: 'panel pad', style: { display: 'grid', gap: '12px' } },
      h('p', { style: { margin: 0, color: 'var(--ink-2)' } }, 'Download every client, project, order, piece and transaction as one file. Photos stay in storage; the file lists where each one is.'),
      h('div', null, h('button', { class: 'btn', onclick: async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const data = await api.rpc('export_all');
          const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })), download: `studio-backup-${todayISO()}.json` });
          document.body.append(a); a.click(); a.remove();
          toast('Backup downloaded');
        } catch (er) { toastError(er); }
        btn.disabled = false;
      } }, icon('download'), 'Download backup'))));

  page.append(h('div', { class: 'grid2' },
    h('div', null,
      listEditor('Services and income sources', 'Shown as choices for money earned. Firing, glazing and open-studio entries count as studio services on client profiles.', lk.categories.filter((c) => c.kind === 'income'), 'categories', () => ({ kind: 'income', is_service: true })),
      listEditor('Expense categories', 'Shown as choices for money sent.', lk.categories.filter((c) => c.kind === 'expense'), 'categories', () => ({ kind: 'expense' }))),
    h('div', null, listEditor('Product types', 'Used in Inventory and orders.', lk.product_types, 'product_types'), backup,
      h('section', null, h('div', { class: 'sec-row' }, h('h2', { class: 'sec' }, 'Password')),
        h('div', { class: 'panel pad', style: { display: 'grid', gap: '12px' } },
          h('p', { style: { margin: 0, color: 'var(--ink-2)' } }, 'Set a new password for this login. Everyone who uses it will need the new one.'),
          h('div', null, h('button', { class: 'btn', onclick: async () => (await import('../forms/password.js')).openPasswordForm() }, 'Change password')))))));
}
