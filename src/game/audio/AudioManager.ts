/**
 * Original synthesised sound (WebAudio only, no samples): soft footsteps,
 * katana swishes, impacts, thrown steel, taiko and koto for stage changes, and
 * a low wind bed. Kept atmospheric and quiet.
 */
type Ctx = AudioContext;

class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private volume = 0.8;
  private muted = false;

  /** Must be called from a user gesture (first tap). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolume(v: number) {
    this.volume = v;
    this.apply();
  }
  setMuted(m: boolean) {
    this.muted = m;
    this.apply();
  }
  private apply() {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }

  private noiseBurst(opts: { dur: number; type: BiquadFilterType; f0: number; f1?: number; q?: number; gain: number; attack?: number; when?: number }) {
    const c = this.ctx, m = this.master;
    if (!c || !m || !this.noise) return;
    const t = c.currentTime + (opts.when ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = opts.type;
    f.Q.value = opts.q ?? 1;
    f.frequency.setValueAtTime(opts.f0, t);
    if (opts.f1) f.frequency.exponentialRampToValueAtTime(opts.f1, t + opts.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + (opts.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    src.connect(f).connect(g).connect(m);
    src.start(t, Math.random() * 1.5);
    src.stop(t + opts.dur + 0.05);
  }

  private tone(opts: { f0: number; f1?: number; dur: number; type?: OscillatorType; gain: number; when?: number; attack?: number }) {
    const c = this.ctx, m = this.master;
    if (!c || !m) return;
    const t = c.currentTime + (opts.when ?? 0);
    const o = c.createOscillator();
    o.type = opts.type ?? "sine";
    o.frequency.setValueAtTime(opts.f0, t);
    if (opts.f1) o.frequency.exponentialRampToValueAtTime(opts.f1, t + opts.dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    o.connect(g).connect(m);
    o.start(t);
    o.stop(t + opts.dur + 0.05);
  }

  /** Plucked string (Karplus-Strong-ish via a filtered noise burst into a short delay). */
  private pluck(freq: number, when = 0, gain = 0.18) {
    const c = this.ctx, m = this.master;
    if (!c || !m || !this.noise) return;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const burst = c.createGain();
    burst.gain.setValueAtTime(gain, t);
    burst.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
    const delay = c.createDelay();
    delay.delayTime.value = 1 / freq;
    const fb = c.createGain();
    fb.gain.value = 0.965;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 3200;
    const out = c.createGain();
    out.gain.setValueAtTime(1, t);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    src.connect(burst).connect(delay);
    delay.connect(lp).connect(fb).connect(delay);
    delay.connect(out).connect(m);
    src.start(t);
    src.stop(t + 0.03);
    window.setTimeout(() => {
      try {
        out.disconnect();
        fb.disconnect();
      } catch {
        /* already gone */
      }
    }, (when + 2) * 1000);
  }

  step() {
    this.noiseBurst({ dur: 0.07, type: "lowpass", f0: 420, gain: 0.05 });
  }
  jump() {
    this.noiseBurst({ dur: 0.16, type: "bandpass", f0: 600, f1: 1400, q: 0.8, gain: 0.05, attack: 0.02 });
  }
  land(hard: boolean) {
    this.noiseBurst({ dur: hard ? 0.16 : 0.1, type: "lowpass", f0: hard ? 300 : 400, gain: hard ? 0.14 : 0.07 });
  }
  swish() {
    this.noiseBurst({ dur: 0.17, type: "bandpass", f0: 1800, f1: 5200, q: 2.2, gain: 0.16, attack: 0.01 });
  }
  hit() {
    this.noiseBurst({ dur: 0.12, type: "highpass", f0: 2600, gain: 0.12 });
    this.tone({ f0: 1760, f1: 1640, dur: 0.35, type: "triangle", gain: 0.05 });
    this.tone({ f0: 140, f1: 60, dur: 0.18, gain: 0.22 });
  }
  whiff() {
    this.noiseBurst({ dur: 0.12, type: "bandpass", f0: 2400, f1: 1200, q: 1.4, gain: 0.05 });
  }
  windup(kind: string) {
    this.tone({ f0: kind === "sword" ? 2400 : 3000, dur: 0.12, type: "triangle", gain: 0.025 });
  }
  knife() {
    this.noiseBurst({ dur: 0.35, type: "bandpass", f0: 3600, f1: 1600, q: 3, gain: 0.06 });
  }
  star() {
    for (let i = 0; i < 4; i++) this.noiseBurst({ dur: 0.09, type: "bandpass", f0: 4200, q: 4, gain: 0.04, when: i * 0.09 });
  }
  stuck() {
    this.tone({ f0: 900, f1: 500, dur: 0.08, type: "square", gain: 0.03 });
  }
  dodge() {
    this.tone({ f0: 1320, dur: 0.12, type: "sine", gain: 0.03 });
  }
  death(fall: boolean) {
    if (fall) {
      this.tone({ f0: 440, f1: 90, dur: 1.1, type: "sine", gain: 0.08 });
      this.noiseBurst({ dur: 1.0, type: "bandpass", f0: 900, f1: 300, q: 0.6, gain: 0.05, attack: 0.2 });
    } else {
      this.hit();
      this.tone({ f0: 98, dur: 0.8, type: "sine", gain: 0.2 });
    }
  }
  /** Taiko hit + a koto phrase in a pentatonic (in) scale. */
  stage() {
    this.tone({ f0: 110, f1: 55, dur: 0.6, gain: 0.32 });
    this.noiseBurst({ dur: 0.12, type: "lowpass", f0: 700, gain: 0.12 });
    const scale = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33];
    [0, 2, 3, 5, 4].forEach((k, i) => this.pluck(scale[k], 0.25 + i * 0.16, 0.16));
  }
  start() {
    this.tone({ f0: 110, f1: 60, dur: 0.5, gain: 0.25 });
    this.pluck(392, 0.1, 0.14);
    this.pluck(587.33, 0.28, 0.12);
  }

  /** Wind rises while sprinting. */
  setRush(k: number) {
    if (!this.wind || !this.ctx) return;
    this.wind.gain.gain.setTargetAtTime(0.035 + 0.07 * k, this.ctx.currentTime, 0.08);
  }

  /** Quiet wind bed while playing. */
  setWind(on: boolean) {
    const c = this.ctx, m = this.master;
    if (!c || !m || !this.noise) return;
    if (on && !this.wind) {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 380;
      const g = c.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.035, c.currentTime, 0.8);
      src.connect(f).connect(g).connect(m);
      src.start();
      this.wind = { src, gain: g };
    } else if (!on && this.wind) {
      const w = this.wind;
      this.wind = null;
      w.gain.gain.setTargetAtTime(0, c.currentTime, 0.3);
      window.setTimeout(() => w.src.stop(), 1500);
    }
  }
}

export const audio = new AudioManager();
