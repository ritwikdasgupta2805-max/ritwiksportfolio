// The sky behind Today, drawn live like the iOS Weather app: only sky – gradient,
// soft drifting clouds, stars at night, rain when it rains – no photos, no objects.
// It follows the studio's real weather (Bommanahalli, Bengaluru, via Open-Meteo,
// cached 15 min) and the real time of day in IST, with real sunrise and sunset.
// Rendered on the GPU (WebGL) so it stays sharp at any size; scrolling moves the
// cloud layers at different speeds (parallax). Text on it is pure white or black.

import { h, istNow } from './ui.js';

const STUDIO = { lat: 12.9081, lon: 77.6476 };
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
  const w = { code: j.current.weather_code, cover: j.current.cloud_cover, sunrise: mins(j.daily.sunrise[0]), sunset: mins(j.daily.sunset[0]) };
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), w })); } catch { /* ignore */ }
  return w;
}

// WMO weather codes → kind of sky
function condition(code, cover) {
  if ([95, 96, 99].includes(code)) return 'storm';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain';
  if ([51, 53, 55, 56, 57].includes(code)) return 'drizzle';
  if ([45, 48].includes(code)) return 'fog';
  if (code === 3 || cover >= 80) return 'overcast';
  if (code === 2 || cover >= 35) return 'partly';
  if (code === 1 || cover >= 12) return 'fair';
  return 'clear';
}

// ---------- time of day (IST) ----------
function phaseOf(nowMin, sunrise = 6 * 60 + 25, sunset = 18 * 60) {
  if (nowMin < sunrise - 45 || nowMin >= sunset + 50) return 'night';
  if (nowMin < sunrise + 50) return 'dawn';
  if (nowMin < 11 * 60 + 30) return 'morning';
  if (nowMin < sunset - 75) return 'day';
  if (nowMin < sunset + 5) return 'golden';
  return 'dusk';
}

// ---------- palettes ----------
// sky: [top, middle, horizon]; cloud: [lit, shadow]
const CLEAR = {
  night:   { sky: ['#060B1E', '#0F1A3C', '#1E2D58'], cloud: ['#5B6788', '#1A2240'] },
  dawn:    { sky: ['#283766', '#8E77A6', '#F2B18E'], cloud: ['#FBD3C4', '#7A6A98'] },
  morning: { sky: ['#2F72D0', '#62A4EA', '#A8D2F6'], cloud: ['#FFFFFF', '#B9CBE0'] },
  day:     { sky: ['#256AC9', '#5399E4', '#97C6F2'], cloud: ['#FFFFFF', '#B3C6DD'] },
  golden:  { sky: ['#3A5797', '#C98C7A', '#F6C27C'], cloud: ['#FFD9B0', '#7E6688'] },
  dusk:    { sky: ['#141C46', '#5B4382', '#DD7A6E'], cloud: ['#E9A99A', '#3A3260'] },
};
const GREY = {
  night:   { sky: ['#0C0F16', '#171C26', '#252B38'], cloud: ['#4A5265', '#151A24'] },
  dawn:    { sky: ['#4A5168', '#7D8197', '#B4AFB4'], cloud: ['#C9C4C8', '#5E6276'] },
  morning: { sky: ['#7F8EA2', '#A3B0C0', '#CBD3DD'], cloud: ['#EEF1F5', '#8C98A8'] },
  day:     { sky: ['#798A9F', '#9FADBE', '#C7D0DA'], cloud: ['#EDF0F4', '#8693A4'] },
  golden:  { sky: ['#6C7386', '#A2979A', '#CDB6A4'], cloud: ['#E6D2C2', '#6E6878'] },
  dusk:    { sky: ['#232839', '#424459', '#6C6170'], cloud: ['#7E7686', '#262A3A'] },
};
const STORMY = {
  night:   { sky: ['#07090E', '#10141C', '#1B2029'], cloud: ['#3B4250', '#0C0F15'] },
  dawn:    { sky: ['#2E3443', '#495062', '#6D727F'], cloud: ['#8A8F9B', '#2A2F3B'] },
  morning: { sky: ['#465364', '#5F6C7D', '#84909D'], cloud: ['#A8B1BC', '#3F4A58'] },
  day:     { sky: ['#414E5F', '#5B6879', '#808C99'], cloud: ['#A4ADB8', '#3B4654'] },
  golden:  { sky: ['#40455A', '#5E5D69', '#857C7E'], cloud: ['#A49A9B', '#383A4A'] },
  dusk:    { sky: ['#171B29', '#292C40', '#433F52'], cloud: ['#5E5A6C', '#15182A'] },
};
const COVER = { clear: 0.06, fair: 0.28, partly: 0.4, overcast: 0.74, drizzle: 0.78, fog: 0.6, rain: 0.82, storm: 0.86 };
const SUN = { morning: 0.5, day: 0.4, golden: 0.45, dawn: 0.35 };

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
const mixHex = (a, b, t) => '#' + hex(a).map((v, i) => Math.round((v + (hex(b)[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');
function lum(c) {
  const [r, g, b] = hex(c).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// Pure white or pure black, whichever contrasts more with the sky behind the headline.
const toneFor = (c) => { const L = lum(c); return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? 'dark' : 'light'; };

function look(phase, kind) {
  const set = ['rain', 'storm'].includes(kind) ? STORMY : ['overcast', 'drizzle', 'fog'].includes(kind) ? GREY : CLEAR;
  let { sky, cloud } = set[phase] || set.night;
  if (kind === 'partly') sky = sky.map((c, i) => mixHex(c, GREY[phase].sky[i], 0.25));
  const open = ['clear', 'fair', 'partly'].includes(kind);
  return {
    sky, cloud, cover: COVER[kind] ?? 0.1,
    stars: phase === 'night' && open ? 1 : 0,
    moon: 0,   // only sky: no moon disc
    sun: open ? SUN[phase] || 0 : 0,
    sunPos: phase === 'golden' || phase === 'dawn' ? [0.82, 0.55] : [0.86, 0.06],
    haze: kind === 'fog' ? 0.55 : kind === 'drizzle' ? 0.15 : 0,
    storm: kind === 'storm' ? 1 : 0,
  };
}

// ---------- GPU sky ----------
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform float uTime, uCover, uStars, uMoon, uSun, uHaze, uFlash, uScale;
uniform vec3 uTop, uMid, uBot, uLit, uShade; uniform vec2 uSunPos;
// hash without sine (Dave Hoskins): stays smooth on mobile GPUs
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 6; i++) { v += a * noise(p); p = r * p * 2.02 + 17.1; a *= 0.5; } return v; }
float cloud(vec2 p, float t, float cover){
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.02)), fbm(p + vec2(5.2, 1.3) - t * 0.015));
  float n = fbm(p + 1.6 * q);
  n = clamp((n - 0.5) * 2.1 + 0.5, 0.0, 1.0);   // more contrast: distinct clouds, clear gaps
  float th = 1.0 - cover;
  return smoothstep(th - 0.02, th + 0.2, n);
}
void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = vec2(frag.x / uRes.x, 1.0 - frag.y / uRes.y);
  float aspect = uRes.x / uRes.y;
  vec3 sky = mix(uTop, uMid, smoothstep(0.0, 0.55, uv.y));
  sky = mix(sky, uBot, smoothstep(0.45, 1.05, uv.y));

  if (uStars > 0.0) {
    vec2 g = vec2(uv.x * aspect, uv.y) * 260.0;
    vec2 cell = floor(g); vec2 f = fract(g) - 0.5;
    float h = hash(cell);
    if (h > 0.986) {
      float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
      float d = length(f + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.6);
      sky += vec3(1.0, 0.97, 0.92) * smoothstep(0.16, 0.0, d) * tw * (1.0 - uv.y * 0.75) * uStars * (0.6 + (h - 0.986) * 30.0);
    }
  }
  if (uSun > 0.0) {
    vec2 s = vec2((uv.x - uSunPos.x) * aspect, uv.y - uSunPos.y);
    float d = length(s);
    sky += vec3(1.0, 0.93, 0.78) * uSun * (0.55 * exp(-d * 3.2) + 0.25 * exp(-d * 9.0));
  }

  float t = uTime;
  vec2 pFar  = vec2(uv.x * aspect, uv.y) * 1.0 * uScale + vec2(t * 0.006, 0.0);
  vec2 pNear = vec2(uv.x * aspect, uv.y) * 0.62 * uScale + vec2(t * 0.011 + 4.0, 2.0);
  float cf = cloud(pFar, t, uCover * 0.92);
  float cn = cloud(pNear, t, uCover);
  float lf = clamp(0.6 - (cloud(pFar + vec2(0.0, -0.05), t, uCover * 0.92) - cf) * 2.2 + (0.5 - uv.y) * 0.5, 0.0, 1.0);
  float ln = clamp(0.62 - (cloud(pNear + vec2(0.0, -0.05), t, uCover) - cn) * 2.4 + (0.5 - uv.y) * 0.45, 0.0, 1.0);
  vec3 farCol = mix(uShade, uLit, lf);
  vec3 nearCol = mix(uShade, uLit, ln);
  if (uSun > 0.0) { float g = exp(-length(vec2((uv.x - uSunPos.x) * aspect, uv.y - uSunPos.y)) * 2.5) * uSun; farCol += g * 0.25; nearCol += g * 0.3; }
  vec3 col = mix(sky, farCol, cf * 0.75);
  col = mix(col, nearCol, cn * 0.97);

  col = mix(col, mix(uBot, vec3(1.0), 0.25), uHaze * smoothstep(0.1, 1.0, uv.y));
  col += uFlash * vec3(0.75, 0.8, 1.0) * (0.5 + 0.5 * cn);
  gl_FragColor = vec4(col, 1.0);
}`;
const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

let el, canvas, gl, prog, state, raf = 0, last = 0, lastScroll = 0, scrollRaf = 0, flash = 0, nextFlash = 0, rainCanvas, rainRaf;
const U = {};
const start = performance.now();
const TALL = 1.3;   // the sky is drawn 30% taller than the screen and slides up as you scroll
// Parallax by moving the finished picture (cheap and smooth), not by redrawing it.
function slide() {
  scrollRaf = 0;
  if (!canvas) return;
  const max = innerHeight * (TALL - 1);
  canvas.style.transform = `translate3d(0, ${-Math.min(window.scrollY * 0.18, max)}px, 0)`;
}
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const active = () => document.body.classList.contains('has-sky') && document.body.dataset.section === '' && !document.hidden;

function initGL() {
  canvas = h('canvas', { class: 'sky-gl' });
  gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) { canvas = null; return false; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn('sky', e); canvas = null; gl = null; return false; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  ['uRes', 'uTime', 'uCover', 'uStars', 'uMoon', 'uSun', 'uHaze', 'uFlash', 'uScale', 'uTop', 'uMid', 'uBot', 'uLit', 'uShade', 'uSunPos']
    .forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
  return true;
}

function size() {
  // clouds are soft, so the sky renders a little below full resolution and the browser smooths it up
  const s = Math.min(window.devicePixelRatio || 1, 2) * 0.75;
  const w = Math.round(innerWidth * s), hgt = Math.round(innerHeight * TALL * s);
  if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; gl.viewport(0, 0, w, hgt); }
}

function render(now) {
  if (!gl || !state) return;
  size();
  if (state.storm) {
    if (now > nextFlash) { flash = 0.9; nextFlash = now + 5000 + Math.random() * 9000; }
    flash *= 0.86;
  } else flash = 0;
  gl.uniform2f(U.uRes, canvas.width, canvas.height);
  gl.uniform1f(U.uTime, reduced() ? 40 : (now - start) / 1000);
  gl.uniform1f(U.uCover, state.cover);
  gl.uniform1f(U.uStars, state.stars);
  gl.uniform1f(U.uMoon, state.moon);
  gl.uniform1f(U.uSun, state.sun);
  gl.uniform1f(U.uHaze, state.haze);
  gl.uniform1f(U.uFlash, flash);
  gl.uniform1f(U.uScale, innerWidth > 900 ? 0.9 : 1.15);
  gl.uniform3fv(U.uTop, hex(state.sky[0]));
  gl.uniform3fv(U.uMid, hex(state.sky[1]));
  gl.uniform3fv(U.uBot, hex(state.sky[2]));
  gl.uniform3fv(U.uLit, hex(state.cloud[0]));
  gl.uniform3fv(U.uShade, hex(state.cloud[1]));
  gl.uniform2f(U.uSunPos, state.sunPos[0], state.sunPos[1]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// A gentle 30 fps loop that stops whenever Today isn't on screen.
function loop(now) {
  raf = 0;
  if (!active()) return;
  if (now - last > 42 && now - lastScroll > 220) { last = now; render(now); }
  if (!reduced()) raf = requestAnimationFrame(loop);
}
const kick = () => { if (!raf && gl) raf = requestAnimationFrame(loop); };

// ---------- rain ----------
function startRain(heavy) {
  stopRain();
  if (reduced()) return;
  rainCanvas = h('canvas', { class: 'sky-rain' });
  el.append(rainCanvas);
  const ctx = rainCanvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W, H, drops;
  const fit = () => {
    W = rainCanvas.width = innerWidth * dpr; H = rainCanvas.height = innerHeight * dpr;
    drops = Array.from({ length: heavy ? 150 : 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: (10 + Math.random() * 8) * dpr, l: (12 + Math.random() * 16) * dpr, a: 0.12 + Math.random() * 0.25 }));
  };
  fit(); addEventListener('resize', fit);
  const tick = () => {
    if (active()) {
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = dpr; ctx.lineCap = 'round';
      for (const d of drops) {
        ctx.strokeStyle = `rgba(220,230,245,${d.a})`;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.12, d.y + d.l); ctx.stroke();
        d.y += d.v; d.x -= d.v * 0.12;
        if (d.y > H) { d.y = -d.l; d.x = Math.random() * W * 1.1; }
      }
    }
    rainRaf = requestAnimationFrame(tick);
  };
  tick();
}
function stopRain() { cancelAnimationFrame(rainRaf); rainCanvas?.remove(); rainCanvas = null; }

// ---------- status bar colour ----------
let originalTheme;
function setThemeColour(c) {
  const m = document.querySelector('meta[name="theme-color"]');
  if (!m) return;
  if (originalTheme === undefined) originalTheme = m.content;
  m.content = c ?? originalTheme;
}

function apply(phase, kind) {
  state = look(phase, kind);
  el.style.setProperty('--sky-top', state.sky[0]);
  el.style.setProperty('--sky-mid', state.sky[1]);
  el.style.setProperty('--sky-bottom', state.sky[2]);
  el.dataset.phase = phase; el.dataset.kind = kind;
  document.body.dataset.skyTone = toneFor(mixHex(state.sky[0], state.sky[1], 0.35));
  setThemeColour(state.sky[0]);
  if (['rain', 'storm', 'drizzle'].includes(kind)) startRain(kind !== 'drizzle'); else stopRain();
  render(performance.now());
  kick();
}

let listening = false;
export function mountSky() {
  if (!el) {
    el = h('div', { class: 'sky', 'aria-hidden': 'true' }, h('div', { class: 'sky-base' }));
    if (initGL()) el.append(canvas);
    document.body.prepend(el);
  }
  if (!listening) {
    listening = true;
    addEventListener('scroll', () => { lastScroll = performance.now(); if (!scrollRaf) scrollRaf = requestAnimationFrame(slide); }, { passive: true });
    addEventListener('resize', () => render(performance.now()));
    document.addEventListener('visibilitychange', kick);
  }
  document.body.classList.add('has-sky');
  slide();

  const q = new URLSearchParams(location.search).get('sky');   // preview: ?sky=dusk,rain
  if (q) { const [phase, kind] = q.split(','); apply(phase, kind || 'clear'); return; }

  const now = istNow();
  const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  apply(phaseOf(nowMin), 'clear');
  fetchWeather()
    .then((w) => apply(phaseOf(nowMin, w.sunrise, w.sunset), condition(w.code, w.cover)))
    .catch(() => { /* no weather: the time-of-day sky stays */ });
}

export function unmountSky() {
  document.body.classList.remove('has-sky');
  delete document.body.dataset.skyTone;
  if (originalTheme !== undefined) setThemeColour(null);
  stopRain();
}
