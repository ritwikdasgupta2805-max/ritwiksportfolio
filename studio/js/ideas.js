// "Ideas in ChatGPT": one tap copies a ready prompt built from the project and shares the
// reference photos, so ChatGPT can draw six design directions in one 2×3 grid.
import { h, sheet, textarea, toast, toastError } from './ui.js';
import { signedSrc } from './api.js';
import { icon } from './icons.js';
import { simg } from './ui.js';

const MAX_PHOTOS = 8;

// Photos are stored as WebP; JPEG is the format every share target and ChatGPT take without fuss.
async function toJpeg(blob) {
  if (blob.type === 'image/jpeg') return blob;
  try {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0);
    return await new Promise((res) => c.toBlob((b) => res(b || blob), 'image/jpeg', 0.9));
  } catch { return blob; }
}

export function ideasPrompt(p, references = [], stages = []) {
  const lines = [];
  const n = Math.min(references.length, MAX_PHOTOS);
  lines.push(`I'm a studio potter designing a commission.${n ? ` I've attached ${n === 1 ? 'one reference image' : `${n} reference images`} from the brief.` : ''}`);
  lines.push('');
  lines.push(`Project: ${p.name}`);
  if (p.description) lines.push(`Brief: ${p.description.trim()}`);
  if (p.expected_order) lines.push(`Expected order: ${p.expected_order.trim()}`);
  if (p.notes) lines.push(`Notes: ${p.notes.trim()}`);
  const stageNotes = stages.filter((s) => s.notes && s.notes.trim()).map((s) => `${s.name}: ${s.notes.trim()}`);
  if (stageNotes.length) lines.push(`What's happened so far: ${stageNotes.join(' / ')}`);
  lines.push('');
  lines.push('Make ONE image: a 2×3 grid of six equal panels, each with a small number 1–6 in the corner. Each panel shows a different realistic design direction for this commission:');
  lines.push('1. Close to the references');
  lines.push('2. A new form: change the proportions (lower, taller or wider) but keep the feel');
  lines.push('3. A carved or textured surface');
  lines.push('4. A different glaze or colour treatment');
  lines.push("5. Inspired by a well-known studio potter's style");
  lines.push('6. A bold take that would still sell');
  lines.push('');
  lines.push('Every panel should look like a real photograph of handmade ceramics: soft natural window light, the same plain background and camera angle in every panel, true-to-life clay and glazes, and forms that can really be thrown or hand-built and fired at cone 6 or lower. No text in the image apart from the numbers.');
  lines.push('');
  lines.push('Below the image, write one line per panel: what it is and how I would make it (form, surface, glaze). For number 5, name the potter.');
  return lines.join('\n');
}

export function openIdeas(p, references = [], stages = []) {
  const refs = references.filter((m) => m.mime !== 'application/pdf').slice(0, MAX_PHOTOS);
  const text = textarea({ value: ideasPrompt(p, refs, stages), rows: 9 });
  let files = [];
  // Fetch the photos as soon as the sheet opens: the share sheet must open straight from the tap.
  const ready = Promise.all(refs.map(async (m, i) => {
    try {
      const url = await signedSrc(m.path);
      const blob = await toJpeg(await (await fetch(url)).blob());
      return new File([blob], `reference-${i + 1}.jpg`, { type: 'image/jpeg' });
    } catch { return null; }
  })).then((list) => { files = list.filter(Boolean); go.disabled = false; });

  const canShare = (fs) => !!navigator.share && (!fs.length || (navigator.canShare && navigator.canShare({ files: fs })));
  const go = h('button', { class: 'btn primary', disabled: refs.length > 0 }, icon('share'), refs.length ? 'Copy prompt and share photos' : 'Copy prompt and share');
  go.onclick = async () => {
    const prompt = text.value;
    // Both start inside the tap, before anything else is awaited.
    const copied = navigator.clipboard?.writeText(prompt).then(() => true, () => false) ?? Promise.resolve(false);
    if (canShare(files)) {
      try {
        await navigator.share(files.length ? { files, text: prompt } : { text: prompt });
        await s.close();
        toast((await copied) ? 'Prompt copied. In ChatGPT, paste it if it isn’t there and send.' : 'Shared');
      } catch (e) { if (e?.name !== 'AbortError') toastError(e); }
      return;
    }
    // Computers: copy the prompt, open ChatGPT, and leave the photos here to drag in.
    if (await copied) toast('Prompt copied. Paste it in ChatGPT, then drag the photos in.');
    window.open('https://chatgpt.com/', '_blank', 'noopener');
  };

  const s = sheet({
    title: 'Ideas in ChatGPT',
    body: h('div', { class: 'form ideas' },
      h('ol', { class: 'ideas-steps' },
        h('li', null, 'Tap the button below and choose ', h('b', null, 'ChatGPT'), '.'),
        h('li', null, 'Paste the prompt (it’s copied) and send.'),
        h('li', null, 'You get one picture with six directions. Ask for any number in detail, e.g. “show 4 large”.')),
      refs.length ? h('div', { class: 'ideas-refs' }, refs.map((m) => simg(m.thumb_path || m.path, { alt: '' })))
        : h('p', { class: 'hint' }, 'No reference images on this project yet, so only the brief goes in. Add references for ideas closer to the client’s taste.'),
      references.length > MAX_PHOTOS && h('p', { class: 'hint' }, `The first ${MAX_PHOTOS} references go in; ChatGPT takes a limited number per message.`),
      h('div', { class: 'field' }, h('span', null, 'Prompt ', h('em', null, ' you can edit it')), text)),
    foot: [h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Close'), go],
  });
  void ready;
}
