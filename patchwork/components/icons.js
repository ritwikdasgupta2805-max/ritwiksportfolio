// Inline SVG icons (original, stroke-based).
const s = (p, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;

export const ICONS = {
  back: s('<path d="M15 5l-7 7 7 7"/>'),
  pause: s('<path d="M9 6v12M15 6v12"/>'),
  gear: s('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  home: s('<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/>'),
  restart: s('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>'),
  undo: s('<path d="M9 14l-5-5 5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  bulb: s('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  share: s('<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6h14v-6"/>'),
  rotate: s('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/>'),
  lock: s('<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.7l-10-6.6A1 1 0 0 0 8 5.5z" fill="currentColor"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  trophy: s('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>'),
  calendar: s('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  grid: s('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'),
  map: s('<path d="M9 4l-5 2v14l5-2 6 2 5-2V4l-5 2z"/><path d="M9 4v14M15 6v14"/>'),
  sound: s('<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>'),
  help: s('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>'),
  image: s('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 3.5 3.5L15 14l5 5"/>'),
  ad: s('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 15l2-6 2 6M8.7 13h2.6M15 9v6h1a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2z"/>'),
};

// Illustrated mode icons for the home tiles.
export const MODE_ART = {
  journey: `<svg viewBox="0 0 64 64"><circle cx="40" cy="22" r="12" fill="#ffd23f"/><path d="M6 58c8-18 18-24 30-14s18 8 24 2v12z" fill="#b8f23a"/><path d="M14 52c6-6 10-8 16-4" stroke="#fff" stroke-width="3" stroke-dasharray="3 4" fill="none" stroke-linecap="round"/></svg>`,
  endless: `<svg viewBox="0 0 64 64"><rect x="8" y="10" width="20" height="20" rx="6" fill="#53dfff"/><rect x="32" y="10" width="20" height="20" rx="6" fill="#ff5d6c"/><rect x="8" y="34" width="20" height="20" rx="6" fill="#ffd23f"/><rect x="32" y="34" width="20" height="20" rx="6" fill="#7ccf1e" opacity=".6"/></svg>`,
  daily: `<svg viewBox="0 0 64 64"><rect x="10" y="14" width="44" height="40" rx="10" fill="#ff5d6c"/><rect x="10" y="14" width="44" height="12" rx="6" fill="#d93a4a"/><path d="M32 30l3.5 7 7.5 1-5.5 5 1.4 7.5L32 47l-6.9 3.5 1.4-7.5-5.5-5 7.5-1z" fill="#fff"/></svg>`,
  gallery: `<svg viewBox="0 0 64 64"><rect x="8" y="10" width="46" height="44" rx="10" fill="#fff" stroke="#7ccf1e" stroke-width="4"/><circle cx="24" cy="26" r="6" fill="#ffd23f"/><path d="M12 50l14-14 10 10 6-6 10 10z" fill="#7ccf1e"/></svg>`,
};

export const LOGO_COLORS = ['#ff5d6c', '#ffd23f', '#53dfff', '#b8f23a', '#b38cff', '#ff9f43', '#ff5d6c', '#53dfff', '#b8f23a'];
