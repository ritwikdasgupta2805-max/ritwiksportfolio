// Original synthesised sound effects (Web Audio) and haptics. No audio files needed.

const NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98]; // C major pentatonic-ish

export function createFeedback(settings) {
  let ctx = null;
  let master = null;

  function ensure() {
    if (!settings().sound) return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.32;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch { return null; }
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

  function buzz(pattern) {
    if (!settings().haptics) return;
    try { navigator.vibrate && navigator.vibrate(pattern); } catch { /* unsupported */ }
  }

  return {
    unlock: () => ensure(),
    pickup() { tone(660, { dur: 0.07, type: 'triangle', vol: 0.35, slide: 220 }); buzz(8); },
    place() { tone(330, { dur: 0.09, type: 'triangle', vol: 0.55, slide: -80 }); noise({ dur: 0.05, vol: 0.12, freq: 900 }); buzz(14); },
    invalid() { tone(200, { dur: 0.14, type: 'square', vol: 0.12, slide: -60 }); buzz([10, 40, 10]); },
    rotate() { tone(880, { dur: 0.05, type: 'sine', vol: 0.25, slide: 200 }); buzz(5); },
    clear(lines, streak = 1) {
      const base = Math.min(streak - 1, 3);
      const n = Math.min(lines, 4) + 1;
      for (let i = 0; i < n; i++) tone(NOTES[Math.min(base + i, NOTES.length - 1)], { at: i * 0.06, dur: 0.18, type: 'triangle', vol: 0.45 });
      noise({ at: 0.02, dur: 0.12, vol: 0.18, freq: 3500 });
      buzz(lines > 1 ? [20, 30, 30] : 22);
    },
    combo(streak) {
      tone(NOTES[Math.min(4 + streak, 8)], { at: 0.18, dur: 0.22, type: 'sine', vol: 0.4 });
      tone(NOTES[Math.min(2 + streak, 8)] * 2, { at: 0.24, dur: 0.18, type: 'sine', vol: 0.2 });
    },
    collect() { tone(1174.66, { dur: 0.1, type: 'sine', vol: 0.35 }); tone(1567.98, { at: 0.06, dur: 0.14, type: 'sine', vol: 0.3 }); },
    ice() { noise({ dur: 0.15, vol: 0.3, freq: 5000 }); tone(1500, { dur: 0.12, type: 'sine', vol: 0.2, slide: -600 }); },
    win() { [0, 2, 4, 5, 7].forEach((k, i) => tone(NOTES[Math.min(k, 8)], { at: i * 0.1, dur: 0.3, type: 'triangle', vol: 0.45 })); buzz([30, 50, 30, 50, 60]); },
    lose() { [4, 2, 0].forEach((k, i) => tone(NOTES[k] / 2, { at: i * 0.14, dur: 0.28, type: 'triangle', vol: 0.35 })); buzz(60); },
    star(k = 0) { tone(NOTES[Math.min(4 + k * 2, 8)], { dur: 0.22, type: 'triangle', vol: 0.45 }); tone(NOTES[Math.min(4 + k * 2, 8)] * 2, { at: 0.05, dur: 0.2, type: 'sine', vol: 0.18 }); buzz(18); },
    levelUp() { [0, 2, 4, 7].forEach((k, i) => tone(NOTES[Math.min(k, 8)] * 1.5, { at: i * 0.07, dur: 0.22, type: 'sine', vol: 0.3 })); buzz([20, 40, 30]); },
    reveal() { for (let i = 0; i < 6; i++) tone(NOTES[(i * 2) % 9] * 1.0, { at: i * 0.07, dur: 0.25, type: 'sine', vol: 0.25 }); },
    patch() { tone(NOTES[Math.floor(Math.random() * 9)] * 2, { dur: 0.06, type: 'sine', vol: 0.08 }); },
    click() { tone(720, { dur: 0.04, type: 'triangle', vol: 0.25 }); buzz(6); },
  };
}
