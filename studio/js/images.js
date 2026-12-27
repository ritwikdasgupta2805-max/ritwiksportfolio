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
  // a photo can be shared (a sample photo that is also a Gallery piece): only delete files nothing else uses
  const paths = [m.path, m.thumb_path].filter(Boolean);
  api.rpc('paths_in_use', { paths }).catch(() => paths)
    .then((used) => paths.filter((x) => !(used || []).includes(x)))
    .then((free) => free.length && api.deleteFiles(free)).catch(() => {});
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

// One grid of photos that is also where you add and remove them.
// Tap a photo to view it; "Add or remove images" puts a ✕ on each photo and an "Add images" link below.
// fixed: photos shown here but looked after elsewhere (stage photos in Work in progress): no remove button
export function photoGrid({ media = [], fixed = [], kind, links, title = '', onChange }) {
  let items = [...media.map((m) => ({ media: m })), ...fixed.map((m) => ({ media: m, fixed: true }))]
    .sort((a, b) => String(b.media.created_at || '').localeCompare(String(a.media.created_at || '')));
  let editing = false, changed = false;
  const grid = h('div', { class: 'pgrid' });
  const bar = h('div', { class: 'pgrid-bar' });
  const el = h('div', { class: 'pgrid-wrap' }, grid, bar);
  function render() {
    el.classList.toggle('editing', editing);
    const shown = items.filter((x) => x.media || x.busy);
    clear(grid, shown.map((it) => {
      const tile = h('div', { class: 'pg-tile' + (it.busy ? ' busy' : '') },
        it.preview ? h('img', { src: it.preview, alt: '' }) : simg(it.media.thumb_path || it.media.path, { alt: '' }));
      if (it.busy) tile.append(h('div', { class: 'busy' }, h('div', { class: 'spinner' })));
      else if (editing && !it.fixed) tile.append(h('button', { type: 'button', class: 'pg-x', 'aria-label': 'Remove image', onclick: () => remove(it) }, icon('x')));
      else if (editing) tile.classList.add('pg-fixed');
      else tile.onclick = () => { const ok = items.filter((x) => x.media); lightbox(ok.map((x) => ({ ...x.media, title: x.media.stage_name ? `${title}, ${x.media.stage_name}` : title })), ok.indexOf(it)); };
      return tile;
    }));
    grid.classList.toggle('hidden', !shown.length);
    clear(bar, editing
      ? [h('button', { type: 'button', class: 'link-btn', onclick: add }, icon('plus'), 'Add images'),
         h('button', { type: 'button', class: 'link-btn done', onclick: () => { editing = false; render(); if (changed) { changed = false; onChange?.(); } } }, 'Done')]
      : h('button', { type: 'button', class: 'link-btn', onclick: () => (shown.length ? (editing = true, render()) : add()) }, icon(shown.length ? 'edit' : 'plus'), shown.length ? 'Add or remove images' : 'Add images'));
  }
  async function add() {
    const files = await chooseFiles({});
    if (!files.length) return;
    editing = true;
    for (const file of files) {
      const it = { busy: true, preview: URL.createObjectURL(file) };
      items.push(it); render();
      try { it.media = await uploadMedia(file, kind, links, items.length - 1); changed = true; }
      catch (e) { toastError(e); items = items.filter((x) => x !== it); }
      it.busy = false; render();
    }
  }
  async function remove(it) {
    items = items.filter((x) => x !== it); render();
    try { await deleteMedia(it.media); changed = true; } catch (e) { toastError(e); items.push(it); render(); }
  }
  render();
  return { el };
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
        // tap a photo to see it full size (and download it)
        if (!isPdf) {
          node.classList.add('can-open');
          node.onclick = (e) => {
            if (e.target.closest('button')) return;
            const shown = items.filter((x) => (x.media?.mime || x.file?.type) !== 'application/pdf');
            lightbox(shown.map((x) => x.media ? { ...x.media } : { url: x.preview }), shown.indexOf(it));
          };
        }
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

// ------------------------------------------------------------------ saving a photo
// iPhone: the share sheet, whose "Save Image" puts it in Photos. Android and computers: a normal download.
// If the photo can't be fetched (another site may not allow it), it opens on its own so it can be saved from there.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export async function savePhoto(url, name = 'photo') {
  const base = name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, ' ') || 'photo';
  let blob;
  try { const r = await fetch(url, { mode: 'cors' }); if (!r.ok) throw new Error(); blob = await r.blob(); }
  catch { window.open(url, '_blank', 'noopener'); return; }
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9].*$/, '');
  const file = new File([blob], `${base}.${ext}`, { type: blob.type || 'image/jpeg' });
  if (IOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e?.name !== 'AbortError') toastError(e); }
    return;
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name, style: { display: 'none' } });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  toast('Photo downloaded');
}

// ------------------------------------------------------------------ lightbox
// photos: [{path, thumb_path, title, attrs:[...], link:{href,label}}], or {url} for a picture on the web
// Photo viewer. Photos sit on a native scroll track, so swiping follows the finger with real momentum;
// the backdrop is the photo itself, blurred, so every picture brings its own colour.
// stored photos need a signed link; web pictures (museum pieces) are used as they are
const srcOf = (p, thumb = false) => p.url ? Promise.resolve(p.url) : signedSrc(thumb ? (p.thumb_path || p.path) : p.path);

export function lightbox(photos, start = 0) {
  if (!photos?.length) return;
  let i = Math.min(Math.max(start, 0), photos.length - 1);
  const many = photos.length > 1;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const srcs = photos.map(() => ({ thumb: null, full: null }));

  const bgs = [h('div', { class: 'lb-bg' }), h('div', { class: 'lb-bg' })];
  let bgOn = 0;
  const slides = photos.map((p) => {
    const img = h('img', { alt: p.title || '', draggable: 'false', decoding: 'async' });
    return { el: h('div', { class: 'lb-slide' }, h('div', { class: 'lb-frame' }, img)), img };
  });
  const track = h('div', { class: 'lb-track', tabindex: 0 }, slides.map((s) => s.el));
  const info = h('div', { class: 'lb-info' });
  const strip = many ? h('div', { class: 'lb-strip' }, photos.map((p, k) => {
    const t = h('button', { class: 'lb-th', 'aria-label': `Photo ${k + 1} of ${photos.length}`, onclick: () => scrollTo(k) });
    srcOf(p, true).then((u) => { if (u) t.style.backgroundImage = `url("${u}")`; });
    return t;
  })) : null;
  const prev = many && h('button', { class: 'lb-nav prev', 'aria-label': 'Previous', onclick: () => scrollTo(i - 1) }, icon('left'));
  const next = many && h('button', { class: 'lb-nav next', 'aria-label': 'Next', onclick: () => scrollTo(i + 1) }, icon('right'));
  // Laid out like a photos app: a slim top bar (close, title and count, download), the photo in its own
  // band so nothing ever sits on it, then a small caption and a filmstrip.
  const headTitle = h('div', { class: 'lb-htitle' }), headCount = h('div', { class: 'lb-hcount' });
  const box = h('div', { class: 'lightbox gallery-ui' + (many ? ' many' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photos' },
    bgs[0], bgs[1],
    h('div', { class: 'lb-bar' },
      h('button', { class: 'lb-btn', 'aria-label': 'Close', onclick: close }, icon('x')),
      h('div', { class: 'lb-head' }, headTitle, headCount),
      h('button', { class: 'lb-btn lb-save', 'aria-label': 'Download this photo', onclick: () => saveCurrent() }, icon('download'))),
    h('div', { class: 'lb-stage2' }, track, prev, next),
    h('div', { class: 'lb-foot' }, info, strip));

  async function saveCurrent() {
    const p = photos[i];
    const url = srcs[i].full || await srcOf(p);
    if (url) savePhoto(url, `${p.title || 'photo'}${many ? ` ${i + 1}` : ''}`);
  }
  async function load(k) {
    if (k < 0 || k >= photos.length) return;
    const p = photos[k], s = srcs[k], img = slides[k].img;
    if (!s.thumb && p.thumb_path) { s.thumb = await signedSrc(p.thumb_path); if (s.thumb && !img.src) img.src = s.thumb; }
    if (!s.full) {
      s.full = await srcOf(p);
      if (s.full) { const pre = new Image(); pre.src = s.full; (pre.decode ? pre.decode() : Promise.resolve()).catch(() => {}).finally(() => { img.src = s.full; img.classList.add('ok'); if (k === i) setBg(k); }); }
    }
  }
  function setBg(k) {
    const u = srcs[k].thumb || srcs[k].full;
    if (!u) return;
    const nextBg = bgs[1 - bgOn];
    nextBg.style.backgroundImage = `url("${u}")`;
    nextBg.classList.add('on'); bgs[bgOn].classList.remove('on'); bgOn = 1 - bgOn;
  }
  function settle(k) {
    if (k === i && info.childElementCount) return;
    i = k;
    const p = photos[i];
    headTitle.textContent = p.title || '';
    headCount.textContent = many ? `${i + 1} of ${photos.length}` : '';
    const attrs = (p.attrs || []).filter(Boolean);
    clear(info, attrs.length ? h('div', { class: 'attrs' }, attrs.join('  ·  ')) : h('div', { class: 'attrs' }),
      p.link && h('a', { href: p.link.href, onclick: close, ...(/^https?:/.test(p.link.href) ? { target: '_blank', rel: 'noopener' } : null) }, p.link.label, icon('right')));
    box.classList.toggle('no-info', !attrs.length && !p.link);
    strip?.querySelectorAll('.lb-th').forEach((t, n) => t.classList.toggle('on', n === i));
    const th = strip?.children[i];   // centre the active thumb inside the strip only (scrollIntoView would move the photos too)
    if (th) strip.scrollTo({ left: th.offsetLeft - (strip.clientWidth - th.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
    if (prev) { prev.disabled = i === 0; next.disabled = i === photos.length - 1; }
    load(i).then(() => setBg(i)); load(i + 1); load(i - 1);
    setBg(i);
  }
  function scrollTo(k) {
    if (k < 0 || k >= photos.length) return;
    track.scrollTo({ left: k * track.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  }
  let raf;
  track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => settle(Math.round(track.scrollLeft / track.clientWidth))); }, { passive: true });

  // Drag down to close: the photo follows the finger and the background fades.
  let pull = 0, sx = 0, sy = 0, dragging = false, decided = false, moved = false;
  track.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; dragging = false; decided = false; moved = false; }, { passive: true });
  track.addEventListener('touchmove', (e) => {
    const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
    if (!decided && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) { decided = true; dragging = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2; if (dragging) { box.classList.add('dragging'); sx = e.touches[0].clientX; sy = e.touches[0].clientY; return; } }
    if (!dragging) return;
    const f = slides[i].el.firstChild;
    cancelAnimationFrame(pull); pull = requestAnimationFrame(() => {
      if (!dragging) return;
      f.style.transform = `translate3d(${dx * .3}px, ${dy}px, 0) scale(${Math.max(.82, 1 - Math.max(0, dy) / 1400)})`;
      box.style.setProperty('--lb-a', String(Math.max(0, 1 - Math.max(0, dy) / 420)));
    });
  }, { passive: true });
  track.addEventListener('touchend', (e) => {
    if (!dragging) return;
    const dy = e.changedTouches[0].clientY - sy;
    const f = slides[i].el.firstChild;
    dragging = false; cancelAnimationFrame(pull);
    box.classList.remove('dragging');
    if (dy > 110) { close(); return; }
    f.style.transform = ''; box.style.removeProperty('--lb-a');
  });
  // A tap (not a swipe) hides or shows everything but the photo.
  track.addEventListener('click', () => { if (!moved) box.classList.toggle('bare'); moved = false; });

  function key(e) { if (e.key === 'ArrowLeft') scrollTo(i - 1); else if (e.key === 'ArrowRight') scrollTo(i + 1); else if (e.key === 'Escape') close(); }
  function close() {
    document.removeEventListener('keydown', key);
    box.classList.add('closing'); box.classList.remove('on');
    setTimeout(() => box.remove(), reduce ? 0 : 260);
    document.body.style.overflow = '';
  }
  document.addEventListener('keydown', key);
  document.body.append(box);
  document.body.style.overflow = 'hidden';
  track.scrollLeft = i * track.clientWidth;
  info.textContent = '';
  settle(i);
  requestAnimationFrame(() => box.classList.add('on'));
}
export { toast };

// Museum photos sometimes arrive cut short (the connection drops partway and only the top is drawn).
// Fetch the whole file first, check it all arrived, and only then show it; a short or failed download
// is tried again, up to three times, then the plain link is used as a last resort.
// Sites that won't share their files with the page (the Met's redirect has no permission header): load those
// the normal way at once, instead of failing three times first.
const NO_SHARE = /^https:\/\/images\.metmuseum\.org\//;
export async function loadWhole(img, url, { tries = 3 } = {}) {
  if (NO_SHARE.test(url)) tries = 0;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(i ? `${url}${url.includes('?') ? '&' : '?'}r=${i}` : url, { mode: 'cors', cache: i ? 'reload' : 'default' });
      if (!res.ok) throw new Error(String(res.status));
      const want = +res.headers.get('content-length') || 0;
      const blob = await res.blob();
      if (want && blob.size < want) throw new Error('short');
      const src = URL.createObjectURL(blob);
      await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = src; });
      return true;
    } catch { await new Promise((r) => setTimeout(r, 250 * (i + 1))); }
  }
  img.onload = null; img.onerror = null; img.src = url;
  return false;
}
