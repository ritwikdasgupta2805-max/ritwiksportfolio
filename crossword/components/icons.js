// Inline SVG icons (stroke = currentColor).
const s = (body, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  help: s('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>'),
  map: s('<path d="M9 4l-5 2v14l5-2 6 2 5-2V4l-5 2z"/><path d="M9 4v14M15 6v14"/>'),
  back: s('<path d="M15 5l-7 7 7 7"/>'),
  next: s('<path d="M9 5l7 7-7 7"/>'),
  gear: s('<path d="M10.01 4.56 L10.05 1.99 L13.95 1.99 L13.99 4.56 L15.85 5.33 L17.70 3.54 L20.46 6.30 L18.67 8.15 L19.44 10.01 L22.01 10.05 L22.01 13.95 L19.44 13.99 L18.67 15.85 L20.46 17.70 L17.70 20.46 L15.85 18.67 L13.99 19.44 L13.95 22.01 L10.05 22.01 L10.01 19.44 L8.15 18.67 L6.30 20.46 L3.54 17.70 L5.33 15.85 L4.56 13.99 L1.99 13.95 L1.99 10.05 L4.56 10.01 L5.33 8.15 L3.54 6.30 L6.30 3.54 L8.15 5.33Z"/><circle cx="12" cy="12" r="3.3"/>'),
  stats: s('<path d="M5 20V11M12 20V4M19 20v-6"/>'),
  bulb: s('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>'),
  check: s('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  lock: s('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  play: s('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
  flame: s('<path d="M12 21c4 0 6.5-2.6 6.5-6.3 0-3.6-2.7-6.2-4.4-8.7-.4 2-1.5 3.3-2.6 3.8C11.7 7.2 10.4 4.6 8 3c.3 3-1.9 5.3-2.8 7.4-.5 1.1-.7 2.2-.7 3.4C4.5 18.4 7.6 21 12 21z"/>'),
  calendar: s('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  path: s('<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8"/>'),
  list: s('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'),
  close: s('<path d="M6 6l12 12M18 6L6 18"/>'),
  backspace: s('<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="M17 9.5l-5 5M12 9.5l5 5"/>'),
  keyboardHide: s('<rect x="2.5" y="4" width="19" height="11" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M7 11.5h10M9 19l3 2.5 3-2.5"/>'),
  sound: s('<path d="M4 9.5v5h4l5 4.5v-14L8 9.5z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  swap: s('<path d="M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3"/>'),
  offline: s('<path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.6 5.2A15 15 0 0 1 22 8.8M5 12.6a10 10 0 0 1 4-2.3M14.6 10.6A10 10 0 0 1 19 12.6M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>'),
  eye: s('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  letter: s('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 16l3-8 3 8M10 13.5h4"/>'),
  word: s('<rect x="2.5" y="8" width="6" height="8" rx="1.8"/><rect x="9" y="8" width="6" height="8" rx="1.8"/><rect x="15.5" y="8" width="6" height="8" rx="1.8"/>'),
  target: s('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-4.9"/>'),
};
