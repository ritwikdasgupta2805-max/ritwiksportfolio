// Original synthesised sound effects (Web Audio) and haptics. No audio files needed.

const NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98]; // C major pentatonic-ish

export function createFeedback(settings) {
  let ctx = null;
  let master = null;
  let wet = null;

  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    // a soft echo bus so chimes ring out instead of stopping dead
    wet = ctx.createGain(); wet.gain.value = 0.5;
    const delay = ctx.createDelay(1); delay.delayTime.value = 0.13;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    wet.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(master);
    return ctx;
  }

  function ensure() {
    if (!settings().sound) return null;
    try {
      if (!ctx || ctx.state === 'closed') build();
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
      return ctx;
    } catch { return null; }
  }

  // Phones pause web audio when the screen locks or another app comes to the front. On iPhone
  // the old audio context often reports "running" afterwards but stays silent, and it can
  // only be restarted from a tap. So: when the page has been hidden, the next tap throws the
  // old context away and starts a fresh one, unlocked by a silent blip inside that tap.
  let stale = false;
  function blip() {
    try { const b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(0); } catch { /* ignore */ }
  }
  function fresh() {
    if (ctx) { try { ctx.close(); } catch { /* ignore */ } }
    ctx = null; master = null; wet = null;
    build();
  }
  function wake() {
    if (!settings().sound) return;
    try {
      if (stale || !ctx || ctx.state === 'closed') { fresh(); stale = false; }
      if (!ctx) return;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      blip();
    } catch { /* no audio here */ }
  }
  if (typeof document !== 'undefined') {
    const opts = { capture: true, passive: true };
    for (const ev of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) document.addEventListener(ev, wake, opts);
    const away = () => { if (ctx) { stale = true; ctx.suspend().catch(() => {}); } };
    document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
    window.addEventListener('pagehide', away);
    window.addEventListener('blur', () => { if (document.hidden) away(); });
  }

  function tone(freq, { at = 0, dur = 0.12, type = 'sine', vol = 0.6, slide = 0, attack = 0.005 } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // bell: fundamental plus a bright partial, fast attack, long ring, sent to the echo bus
  function bell(freq, { at = 0, dur = 0.5, vol = 0.4 } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + at;
    for (const [mult, v, type] of [[1, 1, 'sine'], [2, 0.35, 'sine'], [3.01, 0.12, 'triangle']]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq * mult, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / mult);
      o.connect(g); g.connect(master); if (wet) g.connect(wet);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }

  // filtered noise that sweeps upward: a "whoosh"
  function whoosh({ at = 0, dur = 0.35, vol = 0.22, from = 600, to = 5000 } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + at;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  function noise({ at = 0, dur = 0.08, vol = 0.25, freq = 2000 } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + at;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  // ── haptics ──
  // Android app (Capacitor): native Haptics plugin. Android browsers: navigator.vibrate.
  // iPhone Safari (iOS 18+): toggling a hidden switch control gives a light system tick.
  const native = () => (typeof window !== 'undefined' && window.Capacitor?.Plugins?.Haptics) || null;
  let iosSwitch = null;
  function iosTick() {
    try {
      if (!iosSwitch) {
        const label = document.createElement('label');
        label.setAttribute('aria-hidden', 'true');
        label.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
        const input = document.createElement('input');
        input.type = 'checkbox'; input.setAttribute('switch', ''); input.tabIndex = -1;
        label.append(input); document.body.append(label);
        iosSwitch = label;
      }
      iosSwitch.click();
    } catch { /* no haptics here */ }
  }
  const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const isIOS = () => typeof navigator !== 'undefined' && /iP(hone|ad|od)/.test(navigator.userAgent) && !canVibrate();
  // small everyday taps (pick up, place, rotate): Android only, iPhone stays quiet for these
  function buzz(pattern) {
    if (!settings().haptics) return;
    const n = native();
    if (n) { const total = [].concat(pattern).reduce((a, b) => a + b, 0); n.impact({ style: total > 30 ? 'MEDIUM' : 'LIGHT' }).catch(() => {}); return; }
    try { canVibrate() && navigator.vibrate(pattern); } catch { /* unsupported */ }
  }
  // big moments: line clears, stars, winning
  const HAPTICS = {
    clear: { native: [['MEDIUM', 0], ['HEAVY', 70]], vibrate: [25, 40, 35], ios: [0, 90] },
    bigClear: { native: [['HEAVY', 0], ['HEAVY', 90], ['HEAVY', 180]], vibrate: [40, 40, 40, 40, 60], ios: [0, 90, 180] },
    star: { native: [['HEAVY', 0]], vibrate: [45], ios: [0] },
    win: { native: 'SUCCESS', vibrate: [30, 60, 30, 60, 80], ios: [0, 110, 220] },
    perfect: { native: [['HEAVY', 0], ['MEDIUM', 80], ['HEAVY', 160], ['MEDIUM', 240], ['HEAVY', 340]], vibrate: [50, 40, 50, 40, 50, 40, 120], ios: [0, 100, 200, 300, 420] },
    lose: { native: 'WARNING', vibrate: [60, 80, 60], ios: [0] },
    boom: { native: [['HEAVY', 0], ['HEAVY', 60], ['HEAVY', 140], ['MEDIUM', 260], ['LIGHT', 400]], vibrate: [120, 40, 80, 40, 200], ios: [0, 60, 140, 260] },
  };
  function haptic(kind) {
    if (!settings().haptics) return;
    const hp = HAPTICS[kind];
    if (!hp) return;
    const n = native();
    if (n) {
      if (typeof hp.native === 'string') n.notification({ type: hp.native }).catch(() => {});
      else hp.native.forEach(([style, at]) => setTimeout(() => n.impact({ style }).catch(() => {}), at));
      return;
    }
    if (canVibrate()) { try { navigator.vibrate(hp.vibrate); } catch { /* unsupported */ } return; }
    if (isIOS()) hp.ios.forEach((at) => setTimeout(iosTick, at));
  }

  // Each candy sounds like what it is made of.
  // 0 coral jelly: soft bloop · 1 lemon drop: crisp crunch · 2 gumball: glassy tink
  // 3 mint hex: woody click · 4 lavender flower: sparkle · 5 peach drop: round pop
  function voice(color, at = 0, v = 1) {
    switch (color % 6) {
      case 0: tone(340, { at, dur: 0.12, type: 'sine', vol: 0.4 * v, slide: -180 }); break;
      case 1: noise({ at, dur: 0.05, vol: 0.18 * v, freq: 4200 }); tone(1500, { at, dur: 0.05, type: 'triangle', vol: 0.14 * v, slide: -300 }); break;
      case 2: bell(1318.5, { at, dur: 0.3, vol: 0.16 * v }); break;
      case 3: tone(950, { at, dur: 0.03, type: 'triangle', vol: 0.25 * v }); tone(1250, { at: at + 0.035, dur: 0.03, type: 'triangle', vol: 0.2 * v }); break;
      case 4: [2093, 2637, 3136].forEach((f, j) => bell(f, { at: at + j * 0.03, dur: 0.18, vol: 0.06 * v })); break;
      default: tone(560, { at, dur: 0.08, type: 'sine', vol: 0.35 * v, slide: 420 }); break;
    }
  }

  return {
    unlock: () => wake(),
    audioState: () => (ctx ? ctx.state : 'none'),
    pickup() { tone(660, { dur: 0.07, type: 'triangle', vol: 0.35, slide: 220 }); buzz(8); },
    place() { tone(260, { dur: 0.1, type: 'sine', vol: 0.7, slide: -110 }); tone(520, { dur: 0.05, type: 'triangle', vol: 0.18, slide: -200 }); noise({ dur: 0.03, vol: 0.1, freq: 1400 }); buzz(12); },
    invalid() { tone(200, { dur: 0.14, type: 'square', vol: 0.12, slide: -60 }); buzz([10, 40, 10]); },
    rotate() { tone(880, { dur: 0.05, type: 'sine', vol: 0.25, slide: 200 }); buzz(5); },
    clear(lines, streak = 1) {
      // whoosh + rising bell arpeggio; more lines and longer streaks climb higher and ring longer
      const base = Math.min(streak - 1, 3);
      const n = Math.min(lines, 4) + 2;
      whoosh({ dur: 0.3 + lines * 0.05, vol: 0.16 + lines * 0.03 });
      tone(110, { dur: 0.22, type: 'sine', vol: 0.5, slide: -40 });
      for (let i = 0; i < n; i++) bell(NOTES[Math.min(base + i, NOTES.length - 1)], { at: 0.04 + i * 0.065, dur: 0.55, vol: 0.32 });
      // sparkle tail
      for (let i = 0; i < 3 + lines; i++) bell(NOTES[4 + ((i * 3 + base) % 5)] * 2, { at: 0.12 + n * 0.065 + i * 0.045, dur: 0.25, vol: 0.07 });
      if (lines >= 2) bell(NOTES[Math.min(base + n, 8)] * 1.5, { at: 0.06 + n * 0.065, dur: 0.9, vol: 0.28 });
      haptic(lines > 1 ? 'bigClear' : 'clear');
    },
    combo(streak) {
      bell(NOTES[Math.min(4 + streak, 8)], { at: 0.3, dur: 0.6, vol: 0.3 });
      bell(NOTES[Math.min(2 + streak, 8)] * 2, { at: 0.36, dur: 0.5, vol: 0.14 });
    },
    collect() { tone(1174.66, { dur: 0.1, type: 'sine', vol: 0.35 }); tone(1567.98, { at: 0.06, dur: 0.14, type: 'sine', vol: 0.3 }); },
    ice() { noise({ dur: 0.15, vol: 0.3, freq: 5000 }); tone(1500, { dur: 0.12, type: 'sine', vol: 0.2, slide: -600 }); },
    win() { whoosh({ dur: 0.5, vol: 0.2 }); [0, 2, 4, 5, 7].forEach((k, i) => bell(NOTES[Math.min(k, 8)], { at: i * 0.1, dur: 0.7, vol: 0.38 })); haptic('win'); },
    lose() { [4, 2, 0].forEach((k, i) => tone(NOTES[k] / 2, { at: i * 0.14, dur: 0.28, type: 'triangle', vol: 0.35 })); haptic('lose'); },
    star(k = 0) { tone(110 + k * 20, { dur: 0.16, type: 'sine', vol: 0.5 + k * 0.12, slide: -40 }); bell(NOTES[Math.min(4 + k * 2, 8)], { dur: 0.7, vol: 0.3 + k * 0.08 }); bell(NOTES[Math.min(4 + k * 2, 8)] * 2, { at: 0.05, dur: 0.5, vol: 0.12 + k * 0.04 }); haptic('star'); },
    levelUp() { [0, 2, 4, 7].forEach((k, i) => tone(NOTES[Math.min(k, 8)] * 1.5, { at: i * 0.07, dur: 0.22, type: 'sine', vol: 0.3 })); buzz([20, 40, 30]); },
    reveal() { for (let i = 0; i < 6; i++) tone(NOTES[(i * 2) % 9] * 1.0, { at: i * 0.07, dur: 0.25, type: 'sine', vol: 0.25 }); },
    patch() { tone(NOTES[Math.floor(Math.random() * 9)] * 2, { dur: 0.06, type: 'sine', vol: 0.08 }); },
    // landing thud: low body + soft tap, plus a hint of the candy's own voice
    land(n = 1, color = null) { tone(180, { dur: 0.12, type: 'sine', vol: 0.55, slide: -70 }); noise({ dur: 0.04, vol: 0.12, freq: 700 }); if (color != null) voice(color, 0.02, 0.45); buzz(10 + n * 2); },
    // clears: every candy pops in its own voice, rippling outward
    crumbs(colors) { colors.slice(0, 8).forEach((c, i) => voice(c, 0.03 + i * 0.04, 1 - i * 0.06)); },
    stone() { tone(95, { dur: 0.2, type: 'sine', vol: 0.6, slide: -30 }); noise({ dur: 0.12, vol: 0.22, freq: 500 }); buzz([24, 30, 14]); },
    crack() { noise({ dur: 0.06, vol: 0.25, freq: 6000 }); tone(2400, { dur: 0.08, type: 'triangle', vol: 0.18, slide: -900 }); buzz(8); },
    shatter() { for (let i = 0; i < 5; i++) tone(2000 + Math.random() * 1800, { at: i * 0.025, dur: 0.06, type: 'triangle', vol: 0.12 }); noise({ dur: 0.18, vol: 0.2, freq: 7000 }); buzz([10, 20, 10]); },
    gulp() { tone(420, { dur: 0.09, type: 'sine', vol: 0.45, slide: 300 }); tone(980, { at: 0.08, dur: 0.1, type: 'sine', vol: 0.25 }); buzz(14); },
    // a goal token landing in the goal card; k climbs the scale
    tick(k = 0) { bell(NOTES[Math.min(2 + k, 8)] * 1.5, { dur: 0.25, vol: 0.18 }); },
    coin(k = 0) { tone(1567.98 + k * 60, { dur: 0.06, type: 'square', vol: 0.06 }); tone(2093 + k * 60, { at: 0.05, dur: 0.12, type: 'sine', vol: 0.14 }); },
    no() { tone(240, { dur: 0.07, type: 'triangle', vol: 0.2 }); tone(200, { at: 0.08, dur: 0.09, type: 'triangle', vol: 0.2 }); buzz([8, 30, 8]); },
    // a firework: thump, crackle, sparkle
    firework() { tone(90, { dur: 0.25, type: 'sine', vol: 0.5, slide: -40 }); noise({ at: 0.05, dur: 0.35, vol: 0.18, freq: 3000 }); for (let i = 0; i < 6; i++) tone(1800 + Math.random() * 2400, { at: 0.12 + i * 0.05, dur: 0.05, type: 'triangle', vol: 0.06 }); },
    // three stars: a bright fanfare and a long rumble
    perfect() { whoosh({ dur: 0.6, vol: 0.25 }); [0, 4, 7, 9, 12].forEach((k, i) => bell(NOTES[Math.min(Math.floor(k / 1.5), 8)] * (k >= 12 ? 2 : 1), { at: 0.05 + i * 0.09, dur: 0.9, vol: 0.32 })); haptic('perfect'); },
    // a fizzing fuse when a piece hovers over a bomb
    fuse() { noise({ dur: 0.35, vol: 0.12, freq: 5200 }); tone(1600, { dur: 0.3, type: 'square', vol: 0.03, slide: 400 }); buzz([10, 30, 10, 30, 10]); },
    // the explosion: a deep thump, a roar of noise and falling debris
    boom() {
      tone(70, { dur: 0.6, type: 'sine', vol: 0.9, slide: -40 });
      tone(140, { dur: 0.3, type: 'square', vol: 0.12, slide: -100 });
      noise({ dur: 0.9, vol: 0.55, freq: 900 });
      noise({ at: 0.05, dur: 0.5, vol: 0.3, freq: 2600 });
      for (let i = 0; i < 8; i++) tone(300 + Math.random() * 500, { at: 0.35 + i * 0.07, dur: 0.05, type: 'triangle', vol: 0.06 });
      haptic('boom');
    },
    // a cute chorus of little voices going "wooow" (formant-synthesised: oo → aa → oo)
    wow(n = 1) {
      const c = ensure();
      if (!c) return;
      const pitches = [392, 494, 587, 784, 659, 523].slice(0, Math.min(6, 3 + n));
      pitches.forEach((f0, k) => {
        const t = c.currentTime + 0.05 + k * 0.035 + Math.random() * 0.02;
        const dur = 0.62 + Math.random() * 0.08;
        const osc = c.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f0 * 0.82, t);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.18, t + dur * 0.35);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.9, t + dur);
        const vib = c.createOscillator(), vg = c.createGain();
        vib.frequency.value = 6 + Math.random(); vg.gain.value = f0 * 0.025;
        vib.connect(vg); vg.connect(osc.frequency);
        const out = c.createGain();
        out.gain.setValueAtTime(0.0001, t);
        out.gain.exponentialRampToValueAtTime(0.09, t + 0.06);
        out.gain.setValueAtTime(0.09, t + dur * 0.6);
        out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        // two vowel formants gliding w-oo → aa → oo-w
        [[300, 760, 340, 8], [800, 1150, 820, 10]].forEach(([a, b, z, q], j) => {
          const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
          bp.frequency.setValueAtTime(a, t);
          bp.frequency.linearRampToValueAtTime(b, t + dur * 0.4);
          bp.frequency.linearRampToValueAtTime(z, t + dur);
          const g = c.createGain(); g.gain.value = j ? 0.7 : 1.2;
          osc.connect(bp); bp.connect(g); g.connect(out);
        });
        out.connect(master); if (wet) out.connect(wet);
        osc.start(t); vib.start(t); osc.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
      });
    },
    beam() { whoosh({ dur: 0.22, vol: 0.14, from: 1200, to: 7000 }); },
    click() { tone(720, { dur: 0.04, type: 'triangle', vol: 0.25 }); buzz(6); },
  };
}
