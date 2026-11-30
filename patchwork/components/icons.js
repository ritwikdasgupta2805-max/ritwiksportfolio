// Inline SVG icons (original, stroke-based).
const s = (p, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;

export const ICONS = {
  back: s('<path d="M15 5l-7 7 7 7"/>'),
  pause: s('<path d="M9 6v12M15 6v12"/>'),
  gear: s('<path d="M10.01 4.56 L10.05 1.99 L13.95 1.99 L13.99 4.56 L15.85 5.33 L17.70 3.54 L20.46 6.30 L18.67 8.15 L19.44 10.01 L22.01 10.05 L22.01 13.95 L19.44 13.99 L18.67 15.85 L20.46 17.70 L17.70 20.46 L15.85 18.67 L13.99 19.44 L13.95 22.01 L10.05 22.01 L10.01 19.44 L8.15 18.67 L6.30 20.46 L3.54 17.70 L5.33 15.85 L4.56 13.99 L1.99 13.95 L1.99 10.05 L4.56 10.01 L5.33 8.15 L3.54 6.30 L6.30 3.54 L8.15 5.33Z"/><circle cx="12" cy="12" r="3.3"/>'),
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
};

export const LOGO_COLORS = ['#FF596D', '#FFC83F', '#35CBEF', '#A5ED35', '#A978F4', '#FF9B45', '#FF596D', '#35CBEF', '#A5ED35'];
