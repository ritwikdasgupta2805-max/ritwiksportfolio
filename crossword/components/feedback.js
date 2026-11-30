// Small synthesised sounds (Web Audio, no files) plus light vibration on Android.
// Everything is silent when sound is off; the game never depends on audio.

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];

export function createFeedback(getSettings) {
  let ctx = null, master = null, wet = null;

  function ensure() {
    if (!getSettings().sound) return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.28; master.connect(ctx.destination);
        wet = ctx.createGain(); wet.gain.value = 0.35;
        const delay = ctx.createDelay(1); delay.delayTime.value = 0.12;
        const fb = ctx.createGain(); fb.gain.value = 0.28;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
        wet.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(master);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch { return null; }
  }

  function tone(freq, { at = 0, dur = 0.1, type = 'sine', vol = 0.5, slide = 0, echo = false } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    if (echo && wet) g.connect(wet);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function bell(freq, at = 0, dur = 0.5, vol = 0.32) {
    tone(freq, { at, dur, vol, echo: true });
    tone(freq * 2, { at, dur: dur / 2, vol: vol * 0.3, echo: true });
    tone(freq * 3.01, { at, dur: dur / 3, vol: vol * 0.1, type: 'triangle' });
  }

  function buzz(p) {
    if (!getSettings().sound) return;
    try { navigator.vibrate && navigator.vibrate(p); } catch { /* unsupported */ }
  }

  return {
    unlock: () => ensure(),
    key() { tone(1250, { dur: 0.028, type: 'triangle', vol: 0.07 }); },
    erase() { tone(520, { dur: 0.04, type: 'sine', vol: 0.08, slide: -120 }); },
    select() { tone(880, { dur: 0.035, type: 'sine', vol: 0.07 }); },
    word() { bell(PENTA[4], 0, 0.4, 0.22); bell(PENTA[6], 0.07, 0.5, 0.2); buzz(12); },
    wrong() { tone(220, { dur: 0.16, type: 'triangle', vol: 0.18, slide: -60 }); tone(196, { at: 0.08, dur: 0.16, type: 'triangle', vol: 0.14, slide: -50 }); buzz([12, 50, 12]); },
    hint() { [6, 7, 8].forEach((n, i) => bell(PENTA[n], i * 0.05, 0.3, 0.13)); },
    solve(variant = 0) {
      const runs = [[0, 2, 4, 5, 7], [1, 3, 4, 6, 8], [0, 4, 2, 5, 7]];
      runs[variant % runs.length].forEach((n, i) => bell(PENTA[n], 0.05 + i * 0.09, 0.8, 0.26));
      tone(130.81, { at: 0.02, dur: 0.6, vol: 0.25 });
      bell(PENTA[8] * 1.5, 0.6, 1.1, 0.16);
      buzz([18, 40, 18, 40, 30]);
    },
    unlockLevel() { bell(PENTA[3], 0, 0.4, 0.2); bell(PENTA[7], 0.1, 0.6, 0.2); },
  };
}
