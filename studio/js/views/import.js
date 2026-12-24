// One-time project import from a link (#/import/<file>?k=<key>). The details travel locked in
// imports/<file>.bin (the repository is public); the key is only in the link, which never leaves the phone.
// Shows what will be made, fills missing prices from an earlier project, then creates it with your login.
import { api } from '../api.js';
import { store } from '../store.js';
import { h, clear, skeleton, inr, toast, toastError, errorBox } from '../ui.js';
import { uploadMedia } from '../images.js';

const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.replace(/s$/, ''));

async function unlock(file, key) {
  const res = await fetch(`imports/${file}.bin`, { cache: 'no-store' });
  if (!res.ok) throw new Error('This import link has expired or is wrong.');
  const buf = new Uint8Array(await res.arrayBuffer());
  const k = await crypto.subtle.importKey('raw', b64(key), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12));
  return JSON.parse(new TextDecoder().decode(plain));
}

// A price for each line: given in the import, or from the earlier project's line for the same piece
// (all the piece's words present; the same colour preferred).
function priceLines(lines, earlier) {
  return lines.map((l) => {
    if (l.price != null) return { ...l, unit_price: l.price, from: 'given' };
    const base = words(l.match?.base || l.piece), colour = words(l.match?.colour);
    const hits = earlier.filter((e) => e.unit_price != null && base.every((w) => words(e.piece).includes(w)));
    if (!hits.length) return { ...l, unit_price: null, from: 'none' };
    const pick = hits.find((e) => colour.length && colour.every((w) => words(e.piece).includes(w))) || hits[0];
    return { ...l, unit_price: Number(pick.unit_price), from: 'earlier', fromPiece: pick.piece };
  });
}

export async function render(page, [file], query) {
  page.append(h('div', { class: 'head' }, h('h1', null, 'Import a project')));
  const box = h('div', null, skeleton(4)); page.append(box);
  let data;
  try { data = await unlock(file, query.k || ''); }
  catch (e) { return clear(box, errorBox(e.name === 'OperationError' ? new Error('This import link is incomplete. Open the full link again.') : e)); }

  const projects = await api.rpc('project_list');
  const done = projects.find((p) => p.name.trim().toLowerCase() === data.name.trim().toLowerCase());
  if (done) {
    return clear(box, h('div', { class: 'panel pad' }, h('p', null, `${data.name} is already in the studio.`),
      h('a', { class: 'btn primary', href: `#/projects/${done.id}` }, 'Open the project')));
  }
  const src = projects.find((p) => (data.copy_from || []).every((w) => p.name.toLowerCase().includes(w)));
  const srcDetail = src ? await api.rpc('project_detail', { pid: src.id }) : null;
  const lines = priceLines(data.lines, srcDetail?.final_order || []);
  const clientId = srcDetail?.project?.client_id || null;
  const clientName = src?.client_name || '';
  const category = srcDetail?.project?.category || data.category || 'bulk';
  const total = lines.reduce((s, l) => s + l.qty * (l.unit_price || 0), 0);
  const missing = lines.filter((l) => l.unit_price == null).length;

  const tag = (l) => l.from === 'earlier' ? h('span', { class: 'imp-src' }, `from ${src.name}`)
    : l.from === 'none' ? h('span', { class: 'imp-src warn' }, 'no price yet') : '';
  const go = h('button', { class: 'btn primary block', onclick: create }, 'Create project');
  const status = h('p', { class: 'muted imp-status' });
  clear(box,
    h('div', { class: 'panel pad imp' },
      h('h2', { class: 'imp-name' }, data.name),
      h('p', { class: 'muted' }, [clientName && `Client: ${clientName}`, `${lines.reduce((s, l) => s + l.qty, 0)} pieces`, `${data.images.length} reference photos`].filter(Boolean).join(', ')),
      h('div', { class: 'imp-lines' }, lines.map((l) => h('div', { class: 'imp-line' },
        h('div', { class: 'grow' }, h('div', null, l.piece), tag(l)),
        h('div', { class: 'imp-q' }, `${l.qty} × ${l.unit_price == null ? '–' : inr(l.unit_price * 100)}`)))),
      h('div', { class: 'imp-total' }, h('span', null, 'Total'), h('b', null, inr(total * 100))),
      missing ? h('p', { class: 'muted' }, `${missing} ${missing === 1 ? 'piece has' : 'pieces have'} no price yet; add it on the project.`) : '',
      go, status));

  let pid = null, linesDone = 0, photosDone = 0;   // a retry carries on from where it stopped
  async function create() {
    go.disabled = true;
    try {
      if (!pid) {
        status.textContent = 'Creating the project…';
        const saved = await api.rpc('save_project', { p: { name: data.name, client_id: clientId, description: data.brief, category, start_date: null } });
        pid = saved.project.id;
      }
      for (; linesDone < lines.length; linesDone++) {
        const l = lines[linesDone];
        status.textContent = `Adding the final order (${linesDone + 1} of ${lines.length})…`;
        await api.save('project_order_items', { project_id: pid, position: linesDone, piece: l.piece, quantity: l.qty, unit_price: l.unit_price });
      }
      for (; photosDone < data.images.length; photosDone++) {
        const im = data.images[photosDone];
        status.textContent = `Adding reference photos (${photosDone + 1} of ${data.images.length})…`;
        await uploadMedia(new File([b64(im.data)], im.name, { type: im.type }), 'reference', { project_id: pid }, photosDone);
      }
      toast('Project created'); store.changed();
      location.hash = `#/projects/${pid}`;
    } catch (e) { toastError(e); go.disabled = false; status.textContent = 'Something went wrong. Tap Create project to carry on from where it stopped.'; }
  }
}
