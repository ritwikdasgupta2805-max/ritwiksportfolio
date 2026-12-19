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

// After firing: the photographed samples (greenware or bisque), fired, each panel in a different glaze.
// Works whether the photos are several samples or one sample from several sides.
export function firedPrompt(p, stage, count) {
  const lines = [];
  lines.push(`I'm a studio potter. ${count === 1 ? 'The attached photo shows a sample' : `The ${count} attached photos show samples`} I've made for a commission, before glaze firing.`);
  lines.push('');
  lines.push(`Project: ${p.name}`);
  if (p.description) lines.push(`Brief: ${p.description.trim()}`);
  if (stage.notes && stage.notes.trim()) lines.push(`About the samples: ${stage.notes.trim()}`);
  lines.push('');
  lines.push('Make ONE image: a 2×3 grid of six equal panels, each with a small number 1–6 in the corner. Each panel shows one of the samples from my photos as it would really look after bisque and a cone 6 glaze firing, and every panel uses a different glaze. Keep each sample exactly as made: same form, size, proportions, handles and any carving or texture.');
  if (count > 1) lines.push('Use every sample from the photos at least once. If there are fewer samples than panels, show them again in other glazes; if there are more, pick the six that look most different.');
  else lines.push('Show the same sample in all six panels, each in a different glaze.');
  lines.push('Choose six glazes that suit the brief and look clearly different from each other: for example matte, glossy, a translucent glaze that pools in texture, raw clay outside with a glazed inside, a dark iron glaze, and a two-glaze dip.');
  lines.push('');
  lines.push('Make it realistic: the clay shrinks a little and darkens when fired; glazes pool, break over edges and vary the way real glazes do, with no perfect plastic shine. Photograph every panel like a real studio product shot: soft natural light, same plain background and angle. No text in the image apart from the numbers.');
  lines.push('');
  lines.push(`Below the image, write one line per panel: ${count > 1 ? 'which photo the sample is from, ' : ''}the glaze and how to apply it (dip, pour, brush, wax resist).`);
  return lines.join('\n');
}

export function openFired(p, stage) {
  const photos = stage.media.filter((m) => m.mime !== 'application/pdf').slice(0, MAX_PHOTOS);
  gptSheet({
    title: 'See it fired, in ChatGPT',
    steps: ['Tap the button below and choose ', 'You get one picture with six fired looks. Ask for any number in detail, e.g. \u201cshow 2 large\u201d.'],
    photos, prompt: firedPrompt(p, stage, photos.length),
    empty: 'Add photos of the sample first.',
    more: stage.media.length > MAX_PHOTOS,
  });
}

export function openIdeas(p, references = [], stages = []) {
  const refs = references.filter((m) => m.mime !== 'application/pdf').slice(0, MAX_PHOTOS);
  gptSheet({
    title: 'Ideas in ChatGPT',
    steps: ['Tap the button below and choose ', 'You get one picture with six directions. Ask for any number in detail, e.g. \u201cshow 4 large\u201d.'],
    photos: refs, prompt: ideasPrompt(p, refs, stages),
    empty: 'No reference images on this project yet, so only the brief goes in. Add references for ideas closer to the client\u2019s taste.',
    more: references.length > MAX_PHOTOS,
  });
}

function gptSheet({ title, steps, photos: refs, prompt, empty, more }) {
  const text = textarea({ value: prompt, rows: 9 });
  let files = [];
  // Fetch the photos as soon as the sheet opens: the share sheet must open straight from the tap.
  const ready = Promise.all(refs.map(async (m, i) => {
    try {
      const url = await signedSrc(m.path);
      const blob = await toJpeg(await (await fetch(url)).blob());
      return new File([blob], `photo-${i + 1}.jpg`, { type: 'image/jpeg' });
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
        toast((await copied) ? 'Prompt copied. In ChatGPT, paste it if it isn’t there and send.' : 'Shared', { show: !!(await copied) });
      } catch (e) { if (e?.name !== 'AbortError') toastError(e); }
      return;
    }
    // Computers: copy the prompt, open ChatGPT, and leave the photos here to drag in.
    if (await copied) toast('Prompt copied. Paste it in ChatGPT, then drag the photos in.', { show: true });
    window.open('https://chatgpt.com/', '_blank', 'noopener');
  };

  const s = sheet({
    title,
    body: h('div', { class: 'form ideas' },
      h('ol', { class: 'ideas-steps' },
        h('li', null, steps[0], h('b', null, 'ChatGPT'), '.'),
        h('li', null, 'Paste the prompt (it\u2019s copied) and send.'),
        h('li', null, steps[1])),
      refs.length ? h('div', { class: 'ideas-refs' }, refs.map((m) => simg(m.thumb_path || m.path, { alt: '' })))
        : h('p', { class: 'hint' }, empty),
      more && h('p', { class: 'hint' }, `The first ${MAX_PHOTOS} photos go in; ChatGPT takes a limited number per message.`),
      h('div', { class: 'field' }, h('span', null, 'Prompt ', h('em', null, ' you can edit it')), text)),
    foot: [h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Close'), go],
  });
  void ready;
}
