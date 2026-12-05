// The sky behind Today: the studio's actual weather (Bommanahalli, Bengaluru)
// at the actual time of day in IST, like the iOS Weather app.
// Weather comes from Open-Meteo (free, no key), cached for 15 minutes.
// Layers drift at different speeds as you scroll (parallax).
// Text on the sky is pure white or black, whichever reads better on it.

import { h, istNow } from './ui.js';

const STUDIO = { lat: 12.9081, lon: 77.6476, place: 'Bengaluru' };
const CACHE_KEY = 'studio.sky.v1';
const TTL = 15 * 60 * 1000;

// ---------- weather ----------
async function fetchWeather() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c && Date.now() - c.at < TTL) return c.w;
  } catch { /* storage can be unavailable */ }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${STUDIO.lat}&longitude=${STUDIO.lon}` +
    '&current=temperature_2m,weather_code,cloud_cover&daily=sunrise,sunset&timezone=Asia%2FKolkata&forecast_days=1';
  const res = await fetch(url);
  if (!res.ok) throw new Error('weather ' + res.status);
  const j = await res.json();
  const mins = (t) => { const [hh, mm] = t.slice(11, 16).split(':').map(Number); return hh * 60 + mm; };
  const w = {
    temp: Math.round(j.current.temperature_2m),
    code: j.current.weather_code,
    cover: j.current.cloud_cover,
    sunrise: mins(j.daily.sunrise[0]),
    sunset: mins(j.daily.sunset[0]),
  };
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), w })); } catch { /* ignore */ }
  return w;
}

// WMO weather codes → what the sky looks like
function condition(code, cover) {
  if ([95, 96, 99].includes(code)) return { kind: 'storm', label: 'Thunderstorm' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { kind: 'rain', label: code >= 80 ? 'Showers' : 'Rain' };
  if ([51, 53, 55, 56, 57].includes(code)) return { kind: 'drizzle', label: 'Drizzle' };
  if ([45, 48].includes(code)) return { kind: 'fog', label: 'Foggy' };
  if (code === 3 || cover >= 80) return { kind: 'overcast', label: 'Cloudy' };
  if (code === 2 || cover >= 35) return { kind: 'partly', label: 'Partly cloudy' };
  if (code === 1 || cover >= 12) return { kind: 'fair', label: 'Mostly clear' };
  return { kind: 'clear', label: 'Clear' };
}

// ---------- time of day ----------
function phaseOf(nowMin, sunrise = 6 * 60 + 25, sunset = 18 * 60) {
  if (nowMin < sunrise - 45 || nowMin >= sunset + 50) return 'night';
  if (nowMin < sunrise + 50) return 'dawn';
  if (nowMin < 11 * 60 + 30) return 'morning';
  if (nowMin < sunset - 75) return 'day';
  if (nowMin < sunset + 5) return 'golden';
  return 'dusk';
}

// Sky gradients: [top, middle, bottom]
const SKIES = {
  night:   ['#070D1F', '#111C3A', '#1F2C52'],
  dawn:    ['#25325E', '#7A6A9A', '#F0A98C'],
  morning: ['#4F98E2', '#8CC0F0', '#D6EBFB'],
  day:     ['#3E8BDB', '#7DB7EE', '#CBE5FA'],
  golden:  ['#5B7FC6', '#D79A86', '#F6C88C'],
  dusk:    ['#18214A', '#563F78', '#C66A72'],
};
const GREY = {
  night:   ['#11151E', '#1C222E', '#2A313F'],
  dawn:    ['#4A5266', '#7C8296', '#B7B3B6'],
  morning: ['#8D9BAD', '#B4BFCC', '#DCE2E9'],
  day:     ['#8696AA', '#AFBBC9', '#D9E0E8'],
  golden:  ['#7E8597', '#B0A6A4', '#D8C2AE'],
  dusk:    ['#2A2F42', '#4C4C62', '#7D6E78'],
};
const STORMY = {
  night:   ['#0A0D14', '#141923', '#20262F'],
  dawn:    ['#343A49', '#535A6B', '#7D818C'],
  morning: ['#4E5B6C', '#6E7B8C', '#9AA5B2'],
  day:     ['#4A5768', '#6B7889', '#97A2AF'],
  golden:  ['#4D5263', '#6F6E78', '#9A8F8E'],
  dusk:    ['#1C2030', '#30334A', '#4E4B5E'],
};

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
function lum(c) {
  const [r, g, b] = hex(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// White or black, whichever has more contrast against the colour the headline sits on.
function toneFor(c) {
  const L = lum(c);
  return (1.05) / (L + 0.05) >= (L + 0.05) / 0.05 ? 'dark' : 'light';
}

function skyColours(phase, kind) {
  const base = SKIES[phase];
  if (kind === 'storm' || kind === 'rain') return STORMY[phase];
  if (kind === 'overcast' || kind === 'drizzle' || kind === 'fog') return GREY[phase];
  if (kind === 'partly') return base.map((c, i) => mix(c, GREY[phase][i], 0.3));
  return base;
}

// ---------- drawing ----------
let el, layers, rainCanvas, rainRaf, scrollBound = false;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function cloudLayer(count, colour, opacity, seed) {
  const wrap = h('div', { class: 'sky-clouds' });
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < count; i++) {
    const w = 260 + rnd() * 420;
    wrap.append(h('i', {
      style: {
        left: `${-20 + rnd() * 110}%`, top: `${-4 + rnd() * 62}%`,
        width: `${w}px`, height: `${w * (0.32 + rnd() * 0.18)}px`,
        background: colour, opacity: String(opacity * (0.6 + rnd() * 0.4)),
        animationDuration: `${90 + rnd() * 120}s`, animationDelay: `${-rnd() * 120}s`,
      },
    }));
  }
  return wrap;
}

function stars() {
  const wrap = h('div', { class: 'sky-stars' });
  let s = 7;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 70; i++) {
    const big = rnd() > 0.86;
    wrap.append(h('i', {
      style: {
        left: `${rnd() * 100}%`, top: `${rnd() * 70}%`,
        width: big ? '2.5px' : '1.5px', height: big ? '2.5px' : '1.5px',
        opacity: String(0.35 + rnd() * 0.6), animationDelay: `${-rnd() * 6}s`,
      },
    }));
  }
  return wrap;
}

function startRain(heavy) {
  stopRain();
  if (reduced()) return;
  rainCanvas = h('canvas', { class: 'sky-rain' });
  layers.rain.append(rainCanvas);
  const ctx = rainCanvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W, H, drops;
  const size = () => {
    W = rainCanvas.width = innerWidth * dpr; H = rainCanvas.height = innerHeight * dpr;
    drops = Array.from({ length: heavy ? 140 : 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: (9 + Math.random() * 7) * dpr, l: (10 + Math.random() * 14) * dpr }));
  };
  size(); addEventListener('resize', size);
  const tick = () => {
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1 * dpr; ctx.beginPath();
    for (const d of drops) {
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.18, d.y + d.l);
      d.y += d.v; d.x -= d.v * 0.18;
      if (d.y > H) { d.y = -d.l; d.x = Math.random() * W * 1.1; }
    }
    ctx.stroke();
    rainRaf = requestAnimationFrame(tick);
  };
  tick();
}
function stopRain() { cancelAnimationFrame(rainRaf); rainCanvas?.remove(); rainCanvas = null; }

function draw({ phase, cond }) {
  const [top, mid, bottom] = skyColours(phase, cond.kind);
  const night = phase === 'night' || phase === 'dusk';
  el.style.setProperty('--sky-top', top);
  el.style.setProperty('--sky-mid', mid);
  el.style.setProperty('--sky-bottom', bottom);
  // the headline sits about a fifth of the way down the sky
  document.body.dataset.skyTone = toneFor(mix(top, mid, 0.45));
  el.dataset.phase = phase;
  setThemeColour(top);
  el.dataset.kind = cond.kind;

  layers.far.replaceChildren();
  layers.near.replaceChildren();
  layers.glow.replaceChildren();
  const clear = ['clear', 'fair', 'partly'].includes(cond.kind);
  if (night && clear) layers.far.append(stars());
  if (clear) layers.glow.append(h('i', { class: night ? 'sky-moon' : phase === 'golden' || phase === 'dawn' ? 'sky-sun low' : 'sky-sun' }));

  const cloudCol = night ? 'rgba(150,165,200,1)' : cond.kind === 'clear' ? '#fff' : 'rgba(255,255,255,1)';
  const amount = { clear: 0, fair: 3, partly: 6, overcast: 9, drizzle: 9, fog: 7, rain: 9, storm: 10 }[cond.kind];
  const op = night ? 0.22 : ['rain', 'storm'].includes(cond.kind) ? 0.22 : cond.kind === 'overcast' ? 0.42 : 0.7;
  if (amount) {
    layers.far.append(cloudLayer(Math.ceil(amount / 2), cloudCol, op * 0.7, 11));
    layers.near.append(cloudLayer(Math.floor(amount / 2) + 1, cloudCol, op, 29));
  }
  if (cond.kind === 'fog') layers.near.append(h('div', { class: 'sky-fog' }));
  if (['rain', 'storm', 'drizzle'].includes(cond.kind)) startRain(cond.kind !== 'drizzle'); else stopRain();
}

function onScroll() {
  if (!el || reduced()) return;
  const y = window.scrollY;
  layers.far.style.transform = `translate3d(0, ${-y * 0.08}px, 0)`;
  layers.glow.style.transform = `translate3d(0, ${-y * 0.18}px, 0)`;
  layers.near.style.transform = `translate3d(0, ${-y * 0.32}px, 0)`;
}

function debugOverride() {
  const q = new URLSearchParams(location.search).get('sky');
  if (!q) return null;
  const [phase, kind] = q.split(',');
  return { phase, cond: { kind: kind || 'clear', label: kind || 'Clear' }, temp: 24 };
}

export function mountSky(onWeather) {
  if (!el) {
    layers = { base: h('div', { class: 'sky-base' }), far: h('div', { class: 'sky-layer' }), glow: h('div', { class: 'sky-layer' }), near: h('div', { class: 'sky-layer' }), rain: h('div', { class: 'sky-layer' }) };
    el = h('div', { class: 'sky', 'aria-hidden': 'true' }, layers.base, layers.far, layers.glow, layers.near, layers.rain);
    document.body.prepend(el);
  }
  if (!scrollBound) {
    let raf = 0;
    addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(onScroll); }, { passive: true });
    scrollBound = true;
  }
  document.body.classList.add('has-sky');
  onScroll();

  const now = istNow();
  const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const dbg = debugOverride();
  if (dbg) { draw(dbg); onWeather?.({ temp: dbg.temp, label: dbg.cond.label }); return; }

  // time of day straight away, real weather as soon as it arrives
  draw({ phase: phaseOf(nowMin), cond: condition(0, 0) });
  fetchWeather().then((w) => {
    const cond = condition(w.code, w.cover);
    draw({ phase: phaseOf(nowMin, w.sunrise, w.sunset), cond });
    onWeather?.({ temp: w.temp, label: cond.label });
  }).catch(() => { /* no weather: the time-of-day sky stays */ });
}

let originalTheme;
function setThemeColour(c) {
  const m = document.querySelector('meta[name="theme-color"]');
  if (!m) return;
  if (originalTheme === undefined) originalTheme = m.content;
  m.content = c ?? originalTheme;
}

export function unmountSky() {
  if (originalTheme !== undefined) setThemeColour(null);
  document.body.classList.remove('has-sky');
  delete document.body.dataset.skyTone;
  stopRain();
}
