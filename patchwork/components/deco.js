// Original decorative SVG motifs for world scenes.

const M = {
  flower: (c = '#ff8fc7') => `<g>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-11" rx="7" ry="10" fill="${c}" transform="rotate(${a})"/>`).join('')}<circle r="6" fill="#ffd23f"/></g>`,
  butterfly: () => `<g><ellipse cx="-8" cy="-5" rx="8" ry="10" fill="#c3a6ff"/><ellipse cx="8" cy="-5" rx="8" ry="10" fill="#c3a6ff"/><ellipse cx="-6" cy="8" rx="6" ry="7" fill="#ff8fc7"/><ellipse cx="6" cy="8" rx="6" ry="7" fill="#ff8fc7"/><rect x="-1.5" y="-12" width="3" height="24" rx="1.5" fill="#2b2d42"/></g>`,
  sun: () => `<g>${Array.from({ length: 8 }, (_, i) => `<rect x="-2.5" y="-30" width="5" height="10" rx="2.5" fill="#ffd23f" transform="rotate(${i * 45})"/>`).join('')}<circle r="16" fill="#ffd23f"/><circle r="16" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 4" opacity=".7"/></g>`,
  cloud: () => `<g fill="#fff" opacity=".9"><circle cx="-14" cy="4" r="11"/><circle cx="2" cy="-4" r="15"/><circle cx="18" cy="5" r="10"/><rect x="-24" y="4" width="50" height="12" rx="6"/></g>`,
  wave: () => `<path d="M-30 0q7.5-10 15 0t15 0 15 0 15 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>`,
  boat: () => `<g><path d="M-22 6h44l-8 12h-28z" fill="#ff7b7b"/><path d="M0 4V-26l18 26z" fill="#fff"/><path d="M-2 4V-18l-14 22z" fill="#fff4d6"/></g>`,
  candy: () => `<g><path d="M-22-8l10 8-10 8zM22-8l-10 8 10 8z" fill="#ffd23f"/><circle r="12" fill="#ff8fc7"/><path d="M-8-8q8 8 0 16M2-11q8 11 0 22" stroke="#fff" stroke-width="3" fill="none"/></g>`,
  heart: () => `<path d="M0 12C-16 2-18-8-10-12c4-2 8 0 10 4 2-4 6-6 10-4 8 4 6 14-10 24z" fill="#ff7b7b"/>`,
  star: (c = '#ffd23f') => `<path d="M0-16l4.7 9.6 10.5 1.5-7.6 7.4 1.8 10.5L0 8l-9.4 5 1.8-10.5-7.6-7.4 10.5-1.5z" fill="${c}"/>`,
  leaf: (c = '#ff9f43') => `<g><path d="M0-18C14-10 14 8 0 18-14 8-14-10 0-18z" fill="${c}"/><path d="M0-14V20" stroke="#fff" stroke-width="2" opacity=".7"/></g>`,
  mushroom: () => `<g><rect x="-6" y="0" width="12" height="16" rx="5" fill="#fff4d6"/><path d="M-20 2a20 18 0 0 1 40 0z" fill="#e8505b"/><circle cx="-8" cy="-6" r="3" fill="#fff"/><circle cx="6" cy="-9" r="3.5" fill="#fff"/></g>`,
  moon: () => `<path d="M6-18A18 18 0 1 0 18 8 14 14 0 1 1 6-18z" fill="#ffe68a"/>`,
};

const HILLS = [
  (g) => `<path d="M0 60 Q 80 10 180 50 T 400 40 V 120 H 0z" fill="${g}"/>`,
];

export function worldScene(world, height = 900) {
  const W = 400;
  const [a, b] = world.sky;
  const motifs = world.deco;
  let items = '';
  for (let y = 120, k = 0; y < height - 80; y += 115, k++) {
    const left = k % 2 === 0;
    const x = left ? 30 + (k * 17) % 30 : W - 34 - (k * 23) % 30;
    const name = motifs[k % motifs.length];
    const fn = M[name] || M.star;
    const scale = 0.8 + ((k * 37) % 5) / 10;
    items += `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${(k * 29) % 30 - 15})" opacity=".85">${fn()}</g>`;
  }
  return `<svg class="pw-world-scene" viewBox="0 0 ${W} ${height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sky-${world.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="${W}" height="${height}" fill="url(#sky-${world.id})"/>
    <g transform="translate(0 ${height - 120})" opacity=".55">${HILLS[0](world.ground)}</g>
    <g transform="translate(330 70)">${world.id === 'dream' ? M.moon() : world.id === 'candy' ? M.heart() : M.sun()}</g>
    <g transform="translate(250 40) scale(.8)">${M.cloud()}</g>
    ${items}
  </svg>`;
}

export function motif(name, args) { return (M[name] || M.star)(args); }

/** Bold sticker-style decorations for the map's world cards (ink outlines, full colour). */
export function worldDecor(world, height) {
  const W = 400;
  const motifs = world.deco;
  let items = '';
  for (let y = 70, k = 0; y < height - 60; y += 150, k++) {
    const left = k % 2 === 0;
    const x = left ? 34 + (k * 13) % 18 : W - 38 - (k * 17) % 18;
    const fn = M[motifs[k % motifs.length]] || M.star;
    const scale = 0.95 + ((k * 37) % 4) / 10;
    items += `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${(k * 29) % 30 - 15})">${fn()}</g>`;
  }
  return `<svg class="pw-wdecor" viewBox="0 0 ${W} ${height}" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <path d="M0 ${height - 70} Q 100 ${height - 120} 200 ${height - 80} T 400 ${height - 90} V ${height} H 0 Z" fill="${world.ground}" stroke="#20213F" stroke-width="3"/>
    <g stroke="#20213F" stroke-width="2.5" stroke-linejoin="round">${items}</g>
  </svg>`;
}
