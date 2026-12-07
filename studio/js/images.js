// Photos: shrink on the phone before upload (full ≤2000px + thumbnail ≤560px, WebP or JPEG),
// store files in the private bucket, keep one media row per image.
import { api, signedSrc } from './api.js';
import { h, clear, simg, toast, toastError } from './ui.js';
import { icon } from './icons.js';

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16);
}));

async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {}
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode(); return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
let webpOk;
function canvasBlob(src, max, quality) {
  const w0 = src.width, h0 = src.height;
  const scale = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale)), hh = Math.max(1, Math.round(h0 * scale));
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, hh);
  return new Promise((resolve) => {
    const type = webpOk === false ? 'image/jpeg' : 'image/webp';
    c.toBlob((b) => {
      if (b && b.type === 'image/webp') { webpOk = true; return resolve({ blob: b, w, h: hh }); }
      webpOk = false;
      if (b && type === 'image/jpeg') return resolve({ blob: b, w, h: hh });
      c.toBlob((j) => resolve({ blob: j, w, h: hh }), 'image/jpeg', quality);
    }, type, quality);
  });
}
export async function compress(file) {
  const src = await decode(file);
  const full = await canvasBlob(src, 2000, 0.84);
  const thumb = await canvasBlob(src, 560, 0.8);
  src.close?.();
  return { full, thumb };
}

// Uploads one file and creates its media row. links = {product_id | project_id | stage_id | order_id | transaction_id}
export async function uploadMedia(file, kind, links = {}, position = 0) {
  const year = new Date().getFullYear();
  const id = uuid();
  if (file.type === 'application/pdf') {
    const path = `${kind}/${year}/${id}.pdf`;
    await api.upload(path, file, 'application/pdf');
    return api.save('media', { kind, path, mime: 'application/pdf', bytes: file.size, position, ...links });
  }
  if (!file.type.startsWith('image/')) throw new Error('Only photos and PDF files can be attached.');
  const { full, thumb } = await compress(file);
  const ext = full.blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${kind}/${year}/${id}.${ext}`;
  const tpath = `${kind}/${year}/${id}_t.${ext}`;
  await api.upload(path, full.blob, full.blob.type);
  await api.upload(tpath, thumb.blob, thumb.blob.type);
  return api.save('media', { kind, path, thumb_path: tpath, mime: full.blob.type, width: full.w, height: full.h, bytes: full.blob.size, position, ...links });
}
export async function deleteMedia(m) {
  await api.remove('media', m.id);
  api.deleteFiles([m.path, m.thumb_path]).catch(() => {});
}

// File chooser (+ camera on phones). Returns a hidden <input> and opens it.
export function chooseFiles({ camera = false, multiple = true, accept = 'image/*' } = {}) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept, multiple, style: { display: 'none' } });
    if (camera) inp.setAttribute('capture', 'environment');
    inp.onchange = () => { resolve([...inp.files]); inp.remove(); };
    document.body.append(inp);
    inp.click();
  });
}

// Image picker used in forms.
//  - existing: media rows already saved
//  - links: where new uploads attach (if known now). If not known (new record), files are
//    queued and uploaded by picker.flush(links) after the record is saved.
export function imagePicker({ existing = [], kind = 'product', links = null, primaryId = null, onPrimary, allowPdf = false, label = 'Add photos' } = {}) {
  let items = existing.map((m) => ({ media: m }));
  let primary = primaryId;
  const grid = h('div', { class: 'picker' });
  const isPhone = matchMedia('(pointer: coarse)').matches;

  function render() {
    clear(grid,
      items.map((it) => {
        const isPdf = (it.media?.mime || it.file?.type) === 'application/pdf';
        const node = isPdf
          ? h('div', { class: 'pick file' }, icon('file'), h('span', null, 'PDF'))
          : h('div', { class: 'pick' }, it.preview ? h('img', { src: it.preview, alt: '' }) : simg(it.media.thumb_path || it.media.path));
        node.append(h('button', { type: 'button', class: 'x', 'aria-label': 'Remove image', onclick: () => removeItem(it) }, icon('x')));
        if (kind === 'product' && !isPdf) {
          const on = it.media ? it.media.id === primary : it.primary;
          node.append(h('button', { type: 'button', class: 'star' + (on ? ' on' : ''), onclick: () => makePrimary(it) }, on ? 'Cover' : 'Set cover'));
        }
        if (it.busy) node.append(h('div', { class: 'busy' }, h('div', { class: 'spinner' })));
        return node;
      }),
      h('button', { type: 'button', class: 'add-tile', onclick: () => add(false) }, icon(allowPdf ? 'upload' : 'gallery'), allowPdf ? 'Attach' : label),
      isPhone && h('button', { type: 'button', class: 'add-tile', onclick: () => add(true) }, icon('camera'), 'Camera'));
  }
  async function add(camera) {
    const files = await chooseFiles({ camera, accept: allowPdf ? 'image/*,application/pdf' : 'image/*' });
    for (const file of files) {
      const it = { file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null };
      if (kind === 'product' && !primary && !items.some((x) => x.primary)) it.primary = true;
      items.push(it);
      if (links) upload(it);
    }
    render();
  }
  async function upload(it) {
    it.busy = true; render();
    try {
      it.media = await uploadMedia(it.file, kind, links, items.indexOf(it));
      if (it.primary && kind === 'product') { primary = it.media.id; await onPrimary?.(primary); }
    } catch (e) { toastError(e); items = items.filter((x) => x !== it); }
    it.busy = false; render();
  }
  async function removeItem(it) {
    items = items.filter((x) => x !== it);
    render();
    if (it.media) {
      try {
        await deleteMedia(it.media);
        if (it.media.id === primary) { primary = items.find((x) => x.media)?.media.id || null; await onPrimary?.(primary); render(); }
      } catch (e) { toastError(e); }
    }
  }
  async function makePrimary(it) {
    items.forEach((x) => (x.primary = x === it));
    if (it.media) { primary = it.media.id; await onPrimary?.(primary); }
    render();
  }
  render();
  return {
    el: grid,
    pending: () => items.some((x) => !x.media),
    busy: () => items.some((x) => x.busy),
    // Upload queued files once the record exists. Returns the cover media id, if any.
    async flush(newLinks) {
      links = newLinks;
      for (const it of items.filter((x) => !x.media)) await upload(it);
      return primary;
    },
  };
}

// ------------------------------------------------------------------ lightbox
// photos: [{path, thumb_path, title, attrs:[...], link:{href,label}}]
export function lightbox(photos, start = 0) {
  let i = start;
  const img = h('img', { alt: '', draggable: 'false' });
  const info = h('div', { class: 'lb-info' });
  const dots = h('div', { class: 'lb-dots', 'aria-hidden': 'true' });
  const prev = h('button', { class: 'nav prev', 'aria-label': 'Previous', onclick: () => go(-1) }, icon('left'));
  const next = h('button', { class: 'nav next', 'aria-label': 'Next', onclick: () => go(1) }, icon('right'));
  const stage = h('div', { class: 'lb-stage' }, img, photos.length > 1 && prev, photos.length > 1 && next);
  const box = h('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo' },
    h('button', { class: 'lb-close', 'aria-label': 'Close', onclick: close }, icon('x')),
    stage, h('div', { class: 'lb-foot' }, info, photos.length > 1 && dots));
  async function show() {
    const p = photos[i];
    img.classList.add('dim');
    const thumb = p.thumb_path ? await signedSrc(p.thumb_path) : null;
    if (thumb) img.src = thumb;
    const full = await signedSrc(p.path);
    if (full) { const pre = new Image(); pre.src = full; pre.decode?.().catch(() => {}).finally(() => { if (photos[i] === p) img.src = full; }); }
    img.classList.remove('dim');
    clear(dots, photos.length > 1 && photos.length <= 12 ? photos.map((_, k) => h('i', { class: k === i ? 'on' : '' })) : h('span', null, `${i + 1} / ${photos.length}`));
    clear(info, p.title && h('div', { class: 'lb-title' }, p.title),
      p.attrs?.length && h('div', { class: 'attrs' }, p.attrs.filter(Boolean).map((a) => h('span', null, a))),
      p.link && h('a', { href: p.link.href, onclick: close }, p.link.label));
  }
  function go(d) { i = (i + d + photos.length) % photos.length; show(); }
  function key(e) { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'Escape') close(); }
  function close() { box.classList.remove('on'); document.removeEventListener('keydown', key); setTimeout(() => box.remove(), 220); document.body.style.overflow = ''; }
  // swipe left/right for the next photo, down to close; tap the photo to hide or show the controls
  let sx = null, sy = null, moved = false;
  stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; moved = false; }, { passive: true });
  stage.addEventListener('touchmove', (e) => {
    if (sx == null) return; const dy = e.touches[0].clientY - sy, dx = e.touches[0].clientX - sx;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
    if (dy > 0 && Math.abs(dy) > Math.abs(dx)) { img.style.transform = `translateY(${dy}px) scale(${Math.max(.85, 1 - dy / 1200)})`; box.style.setProperty('--lb-a', String(Math.max(.4, 1 - dy / 500))); }
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    img.style.transform = ''; box.style.removeProperty('--lb-a');
    if (dy > 110 && dy > Math.abs(dx)) close();
    else if (Math.abs(dx) > 50 && photos.length > 1) go(dx < 0 ? 1 : -1);
    sx = null;
  });
  img.addEventListener('click', () => { if (!moved) box.classList.toggle('bare'); });
  document.addEventListener('keydown', key);
  document.body.append(box);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => box.classList.add('on'));
  show();
}
export { toast };
