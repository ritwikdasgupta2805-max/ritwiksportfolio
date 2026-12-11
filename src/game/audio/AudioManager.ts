/**
 * Original synthesised sound (WebAudio only, no samples): soft footsteps,
 * katana swishes, impacts, thrown steel, taiko and koto for stage changes, and
 * a low wind bed. Kept atmospheric and quiet.
 */
type Ctx = AudioContext;

/** a level's music: a recording looped seamlessly between two points (seconds into the file) */
export interface MusicTrack {
  url: string;
  loopStart: number;
  loopEnd: number;
  /** its level under the game's sounds (0…1) */
  gain: number;
}

/**
 * The recorded sword sounds (Hove Audio's Sword Combat pack, free version): trimmed clips in one mono sprite,
 * public/audio/sfx-sword-v1.wav. Each group is a set of takes; a take never plays twice in a row, and each play is
 * nudged in pitch, so no two cuts sound the same. [start, length] in seconds.
 */
const SFX_URL = "audio/sfx-sword-v1.wav";
const SFX: Record<string, [number, number][]> = {"swing": [[0.0, 0.36], [0.41, 0.42]], "hit": [[0.8799, 0.42], [1.3498, 0.42], [1.8198, 0.42], [2.2897, 0.4], [2.7397, 0.4], [3.1897, 0.4]], "gore": [[3.6396, 0.7499], [4.4395, 0.7499], [5.2395, 0.7499]], "clash": [[6.0394, 0.6], [6.6893, 0.6], [7.3393, 0.6], [7.9893, 0.6]], "wood": [[8.6393, 0.5], [9.1892, 0.5], [9.7391, 0.5], [10.2891, 0.5]], "ring": [[10.839, 0.9499], [11.8389, 0.9499], [12.8388, 0.9499]], "finisher": [[13.8387, 1.5], [15.3887, 1.5], [16.9386, 1.5]], "kiai": [[18.4885, 0.5], [19.0385, 0.5], [19.5884, 0.5], [20.1383, 0.5], [20.6883, 0.5]], "ouch": [[21.2382, 0.6], [21.8882, 0.6], [22.5381, 0.6], [23.1881, 0.6]]};
type SfxGroup = keyof typeof SFX;

/**
 * The Gravekeeper's voice and weight (the player's own recordings, trimmed into one mono sprite,
 * public/audio/sfx-grave-v1.m4a): his roar as he comes, his growl as the dead rise or the club goes up, four heavy
 * footsteps, the club ringing on stone, his dying roar and his body coming down. [start, length] in seconds.
 */
const GRAVE_URL = "audio/sfx-grave-v1.m4a";
const GRAVE_SFX: Record<string, [number, number][]> = {"roar": [[0.0, 5.2]], "dying": [[5.25, 4.86]], "growl": [[10.16, 2.05]], "step": [[12.26, 1.85], [14.16, 1.65], [15.86, 1.85], [17.76, 1.85]], "fall": [[19.66, 5.85]], "clang": [[25.56, 0.87]]};

/**
 * Outside the game (the cover, home, the campaign map, the arms, a level's card): Background.mp3, its 12 s body
 * looped from its first downbeat (its last 120 ms fade into the hush before that beat, so the turn is smooth).
 */
const PAGE_TURN = "audio/page-turn-v1.m4a";
const ONI_GROWL = "audio/oni-growl-v1.m4a";
const KAGE_SCREAM = "audio/kage-scream-v1.m4a";
const SOULS = "audio/souls-v1.m4a";
/** Level 10: the fight, and the end of the story (from the hairpin to THE END) */
export const LEVEL10_MUSIC: MusicTrack = { url: "audio/level10-music-v1.m4a", loopStart: 0, loopEnd: 132.6, gain: 0.3 };
/** the endless run, the Nightmare */
export const ENDLESS_MUSIC: MusicTrack = { url: "audio/endless-music-v1.m4a", loopStart: 0.37, loopEnd: 67.29, gain: 0.3 };
/** the Spirit Realm's last battle: its clash (a layer over the music) and the ambient bed under the story */
const FIGHT_SFX = "audio/fight-sfx-v1.m4a";
export const FIGHT_AMBIENT: MusicTrack = { url: "audio/fight-ambient-v1.m4a", loopStart: 0.05, loopEnd: 119.95, gain: 0.3 };
export const FINALE_MUSIC: MusicTrack = { url: "audio/finale-end-v1.m4a", loopStart: 0, loopEnd: 176, gain: 0.32 };
const MENU_MUSIC: MusicTrack = { url: "audio/menu-music-v1.m4a", loopStart: 0.392, loopEnd: 12.392, gain: 0.3 };
/** Start.mp3: once, as the cover comes up */
const START_STING = "audio/start-sting-v1.m4a";

/** the loudest any level's music may be */
const MUSIC_MAX = 0.3;

class AudioManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wind: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** the sounds (everything but the music) */
  private volume = 0.6;
  private musicVolume = 0.6;
  private muted = false;

  private silent: HTMLAudioElement | null = null;
  /**
   * Away (another app, the phone locked, the tab hidden): every sound stops, music included, and comes back
   * where it was on return. (The silent loop that keeps iPhone audio going under the silent switch would otherwise
   * keep the music playing in the background, like a music app.)
   */
  private away = false;
  private stale = false;
  private watching = false;
  /**
   * Start the sound over: a new context and everything on it, the recorded sounds fetched again (the browser
   * has them cached), and whatever was playing (the level's or the menus' music, the wind) taken up again.
   * Called from a touch, which is what lets a new context start.
   */
  private rebuild() {
    const old = this.ctx;
    this.stale = false;
    // (times on the old context mean nothing on the new one)
    this.stingUntil = 0;
    try {
      this.music?.src.stop();
      this.wind?.src.stop();
    } catch {
      /* already stopped */
    }
    if (this.realm) window.clearInterval(this.realm.timer);
    this.music = this.wind = this.drone = this.realm = null;
    this.master = this.musicBus = this.uiBus = null;
    this.sfx = this.grave = null;
    this.sfxLoading = this.graveLoading = false;
    this.bufs.clear();
    const duelOn = this.duelTimer !== null;
    this.duel(false);
    this.ctx = null;
    void old?.close().catch(() => {});
    this.unlock();
    if (this.musicOn) this.setWind(true);
    if (duelOn) this.duel(true);
  }
  private watchAway() {
    if (this.watching) return;
    this.watching = true;
    const go = () => {
      const hidden = document.visibilityState === "hidden";
      if (hidden === this.away) return;
      this.away = hidden;
      if (hidden) {
        void this.ctx?.suspend().catch(() => {});
        this.silent?.pause();
      } else {
        if (this.silent?.paused) void this.silent.play().catch(() => {});
        if (!this.adOn) void this.ctx?.resume().catch(() => {});
        // iPhones can hand back a context that says "running" and plays nothing after a lock: the first touch
        // after coming back builds the sound afresh (unlock → rebuild)
        this.stale = true;
      }
    };
    document.addEventListener("visibilitychange", go);
    window.addEventListener("pagehide", () => {
      this.away = true;
      void this.ctx?.suspend().catch(() => {});
      this.silent?.pause();
    });
    window.addEventListener("pageshow", go);
  }
  /** a looping, silent media element (keeps iPhone's web audio playing with the silent switch on) */
  private silentLoop() {
    if (this.silent) return;
    // 0.1 s of silence, 8 kHz mono 8-bit WAV
    const n = 800, b = new Uint8Array(44 + n);
    const v = new DataView(b.buffer);
    const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVE"); str(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true);
    v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, "data"); v.setUint32(40, n, true);
    b.fill(128, 44);
    const a = new Audio(URL.createObjectURL(new Blob([b], { type: "audio/wav" })));
    a.loop = true;
    a.setAttribute("playsinline", "");
    void a.play().catch(() => {});
    this.silent = a;
  }

  // ───────── recorded sounds
  private sfx: AudioBuffer | null = null;
  private sfxLoading = false;
  /** per group: the take played last, and the pitch it was played at (neither repeats back to back) */
  private sfxLast: Record<string, { i: number; r: number }> = {};
  private loadSfx() {
    if (this.sfx || this.sfxLoading || !this.ctx) return;
    this.sfxLoading = true;
    const c = this.ctx;
    fetch(SFX_URL)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => (this.sfx = buf))
      .catch(() => (this.sfxLoading = false));
  }
  /**
   * One take from a group: never the one that played last, at a slightly different pitch each time (±vary).
   * Returns false if the recordings aren't loaded yet (the synthesised sound plays instead).
   */
  private play(group: SfxGroup, gain: number, o: { vary?: number; rate?: number; when?: number } = {}) {
    if (!this.ctx || !this.master || !this.sfx) return false;
    const takes = SFX[group];
    const last = this.sfxLast[group];
    let i = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && last && i === last.i) i = (i + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
    const vary = o.vary ?? 0.06;
    let r = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary);
    // a group with a single take (or the same take by chance): at least a clearly different pitch
    if (last && i === last.i && Math.abs(r - last.r) < 0.04) r = last.r + (r > last.r ? 0.05 : -0.05);
    this.sfxLast[group] = { i, r };
    const [at, len] = takes[i];
    const src = this.ctx.createBufferSource();
    src.buffer = this.sfx;
    src.playbackRate.value = r;
    const g = this.ctx.createGain();
    g.gain.value = gain * (0.9 + Math.random() * 0.2);
    src.connect(g).connect(this.master);
    const t = this.ctx.currentTime + (o.when ?? 0);
    src.start(t, at, len);
    return true;
  }

  // ───────── the Gravekeeper's sounds (loaded only for his level)
  private grave: AudioBuffer | null = null;
  private graveWanted = false;
  private graveLoading = false;
  private graveLast: Record<string, number> = {};
  /** load his sounds (now, or as soon as audio is unlocked) */
  prepGrave() {
    this.graveWanted = true;
    if (this.grave || this.graveLoading || !this.ctx) return;
    this.graveLoading = true;
    const c = this.ctx;
    fetch(GRAVE_URL)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => (this.grave = buf))
      .catch(() => (this.graveLoading = false));
  }
  private playGrave(group: string, gain: number, o: { vary?: number; when?: number } = {}) {
    if (!this.ctx || !this.master || !this.grave) return false;
    const takes = GRAVE_SFX[group];
    let i = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && i === this.graveLast[group]) i = (i + 1) % takes.length;
    this.graveLast[group] = i;
    const [at, len] = takes[i];
    const src = this.ctx.createBufferSource();
    src.buffer = this.grave;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * (o.vary ?? 0.04);
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.master);
    src.start(this.ctx.currentTime + (o.when ?? 0), at, len);
    return true;
  }
  /** he comes out of the fog: the roar */
  graveRoar(now = false) {
    this.playGrave("roar", 0.55, { vary: 0, when: now ? 0 : 0.5 });
  }
  /** the dead called up, or the club raised high */
  graveGrowl(soft = false) {
    this.playGrave("growl", soft ? 0.32 : 0.45, { vary: 0.08 });
  }
  /** one of his steps */
  graveStep() {
    if (!this.playGrave("step", 0.42, { vary: 0.06 })) this.land(true);
  }
  /** the club meets the stone (big: the slam and the quake) */
  graveClub(big: boolean) {
    this.playGrave("clang", big ? 0.5 : 0.36, { vary: 0.07 });
    if (big) this.playGrave("step", 0.5, { vary: 0.1 });
  }
  // ───────── Level 10's own sounds: the Oni's growl, KAGE's scream, the souls pouring into him (a loop that swells)
  private loadedNow = new Map<string, AudioBuffer>();
  /** fetch and keep a short sound (so it can play at once later) */
  prep(urls: string[]) {
    for (const u of urls) void this.load(u).then((b) => b && this.loadedNow.set(u, b));
  }
  /** a short sound, at once if it is loaded (false if not: the caller may play something else) */
  private playOnce(url: string, gain: number, bus: GainNode | null = this.master, rate = 1) {
    const c = this.ctx, buf = this.loadedNow.get(url);
    if (!buf) void this.load(url).then((b) => b && this.loadedNow.set(url, b));
    if (!c || !bus || !buf || c.state !== "running") return false;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(g).connect(bus);
    src.start();
    return true;
  }
  /** the Oni: coming through him, and leaving him */
  oniGrowl(big = true) {
    this.playOnce(ONI_GROWL, big ? 0.75 : 0.5);
  }
  /** KAGE screams over Aki */
  scream() {
    this.playOnce(KAGE_SCREAM, 0.8);
  }
  private fightLoop: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  /** the battle at the Spirit Realm's end (its story pages): the clash of the fight, looped, faded in; fight(false)
   *  fades it away */
  fight(on: boolean) {
    const c = this.ctx;
    if (!c || !this.master) return;
    if (!on) {
      const l = this.fightLoop;
      this.fightLoop = null;
      if (l) {
        l.g.gain.cancelScheduledValues(c.currentTime);
        l.g.gain.setTargetAtTime(0, c.currentTime, 0.7);
        window.setTimeout(() => l.src.stop(), 4000);
      }
      return;
    }
    if (this.fightLoop) return;
    const start = (buf: AudioBuffer) => {
      if (this.fightLoop) return;
      const g = c.createGain();
      g.gain.value = 0;
      g.connect(this.master!);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(g);
      src.start();
      g.gain.setTargetAtTime(0.85, c.currentTime, 0.5);
      this.fightLoop = { src, g };
    };
    const buf = this.loadedNow.get(FIGHT_SFX);
    if (buf) start(buf);
    else void this.load(FIGHT_SFX).then((b) => b && (this.loadedNow.set(FIGHT_SFX, b), start(b)));
  }
  private soulsLoop: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  /** the souls pouring into him: a loop over itself, swelling (k: 0…1, how far the pouring has come), stopped by
   *  souls(null) (with a last swell into the flash) */
  souls(k: number | null) {
    const c = this.ctx;
    if (!c || !this.master) return;
    if (k === null) {
      const l = this.soulsLoop;
      this.soulsLoop = null;
      if (l) {
        l.g.gain.cancelScheduledValues(c.currentTime);
        l.g.gain.setTargetAtTime(0, c.currentTime + 0.25, 0.35);
        window.setTimeout(() => l.src.stop(), 2500);
      }
      return;
    }
    const buf = this.loadedNow.get(SOULS);
    if (!buf) {
      void this.load(SOULS).then((b) => b && this.loadedNow.set(SOULS, b));
      return;
    }
    if (!this.soulsLoop) {
      // two copies a half-turn apart, so the loop overlaps itself and never breathes
      const g = c.createGain();
      g.gain.value = 0;
      g.connect(this.master);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(g);
      src.start();
      const src2 = c.createBufferSource();
      src2.buffer = buf;
      src2.loop = true;
      src2.playbackRate.value = 1.03;
      src2.connect(g);
      src2.start(c.currentTime, buf.duration / 2);
      const stop = src.stop.bind(src);
      src.stop = (w?: number) => {
        stop(w);
        src2.stop(w);
      };
      this.soulsLoop = { src, g };
    }
    this.soulsLoop.g.gain.setTargetAtTime(0.18 + 0.62 * Math.max(0, Math.min(1, k)), c.currentTime, 0.4);
  }
  /** a track faded in over a long time (the end of the story's music), and faded out over the last */
  musicFadeIn(t: MusicTrack, secs: number) {
    this.setMusic(t);
    const c = this.ctx;
    let tries = 0;
    const go = () => {
      const m = this.music;
      if (!c) return;
      if (!m || m.url !== t.url) {
        if (++tries < 40 && this.track === t) window.setTimeout(go, 150);
        return;
      }
      m.gain.gain.cancelScheduledValues(c.currentTime);
      m.gain.gain.setValueAtTime(Math.min(m.gain.gain.value, 0.02), c.currentTime);
      m.gain.gain.linearRampToValueAtTime(Math.min(MUSIC_MAX, t.gain), c.currentTime + secs);
    };
    go();
  }
  musicFadeOut(secs: number) {
    const c = this.ctx, m = this.music;
    if (!c || !m) return;
    m.gain.gain.cancelScheduledValues(c.currentTime);
    m.gain.gain.setValueAtTime(m.gain.gain.value, c.currentTime);
    m.gain.gain.linearRampToValueAtTime(0, c.currentTime + secs);
  }

  /** the killing blow: his dying roar, then the body coming down */
  graveDeath() {
    this.playGrave("dying", 0.6, { vary: 0 });
    this.playGrave("fall", 0.55, { vary: 0, when: 1.3 });
  }

  /** Must be called from a user gesture (first tap). */
  unlock() {
    if (this.ctx && this.stale && !this.away) return this.rebuild();
    if (this.ctx) {
      // (iPhones leave a context "interrupted", not "suspended", after another app or a lock: anything but running
      // is woken; and never while the game is in the background)
      if (this.ctx.state !== "running" && !this.away) {
        const c = this.ctx;
        // (an "interrupted" context, after a lock or a call, can ignore a plain resume: put it to sleep first, then wake it)
        const wake = () => c.resume().then(() => this.flushSting());
        void ((c.state as string) === "interrupted" ? c.suspend().catch(() => {}).then(wake) : wake()).catch(() => {});
      }
      if (this.silent?.paused) void this.silent.play().catch(() => {});
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    // iPhone: the game's sound plays even with the silent switch on (as a game's should). Newer Safari: the audio
    // session set to playback. Older: web audio follows the switch unless a media element is playing, so a
    // silent one loops quietly underneath for as long as the game is open.
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "playback";
      else this.silentLoop();
    } catch {
      /* no audio session control */
    }
    this.ctx = new AC();
    this.watchAway();
    // (a context made before any touch starts suspended, or comes up running a moment later: the sting waits for it)
    this.ctx.addEventListener("statechange", () => this.flushSting());
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    // on earphones nothing may ever be piercing: the highest frequencies rolled off, and a limiter so that
    // several sounds landing together (a slash, a hit, a clash) can never add up to a sudden loud burst
    const soften = this.ctx.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.value = 4200;
    soften.Q.value = 0.5;
    const limit = this.ctx.createDynamicsCompressor();
    limit.threshold.value = -20;
    limit.knee.value = 8;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.2;
    this.master.connect(soften).connect(limit).connect(this.ctx.destination);
    // music has its own way in: past the softening (it is already mixed), through the same limiter
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.muted ? 0 : this.musicVolume;
    this.musicBus.connect(limit);
    // the menus' own sounds: past the hush (BEGIN sounds as the level's loading screen silences everything else)
    this.uiBus = this.ctx.createGain();
    this.uiBus.gain.value = this.muted ? 0 : this.volume;
    const uiSoft = this.ctx.createBiquadFilter();
    uiSoft.type = "lowpass";
    uiSoft.frequency.value = 4200;
    this.uiBus.connect(uiSoft).connect(limit);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.syncMusic();
    this.loadSfx();
    if (this.graveWanted) this.prepGrave();
    this.flushSting();
  }

  // ───────── music: one track per level, looped; it plays while the level does (fades with the wind on pause and
  // death, carries on where it was), and is let go when the level changes
  private musicBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  /** (while a menu sound is being made: where the helpers send it) */
  private route: GainNode | null = null;
  private ui(make: () => void) {
    this.unlock();
    this.route = this.uiBus;
    try {
      make();
    } finally {
      this.route = null;
    }
  }
  private track: MusicTrack | null = null;
  private music: { url: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private musicOn = false;
  /** the game is paused: the level's music stays, ducked */
  private pauseBed = false;
  setPauseBed(on: boolean) {
    if (this.pauseBed === on) return;
    this.pauseBed = on;
    this.syncMusic();
  }
  private bufs = new Map<string, Promise<AudioBuffer | null>>();
  private load(url: string) {
    let p = this.bufs.get(url);
    if (!p && this.ctx) {
      const c = this.ctx;
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => c.decodeAudioData(b))
        .catch(() => {
          this.bufs.delete(url);
          return null;
        });
      this.bufs.set(url, p);
    }
    return p ?? Promise.resolve(null);
  }
  /** the music for what is starting (null: none); the same track carries on uninterrupted */
  setMusic(t: MusicTrack | null) {
    this.track = t;
    // other tracks' decoded audio is let go (a minute of stereo is ~20 MB decoded)
    for (const url of [...this.bufs.keys()]) if (url !== t?.url && url !== MENU_MUSIC.url && url !== START_STING && !this.loadedNow.has(url) && url !== PAGE_TURN) this.bufs.delete(url);
    this.syncMusic();
  }
  // ───────── the menus' music, and the cover's sting
  private menuOn = false;
  /** on the cover and the menus (not in a level, not on story pages): the menu music takes over */
  setMenu(on: boolean) {
    if (this.menuOn === on) return;
    this.menuOn = on;
    this.syncMusic();
  }
  private stingWanted = false;
  /** (context time) the sting is still sounding until then: the menu music waits */
  private stingUntil = 0;
  private stingDone = false;
  /** the cover is up: the sting, once per launch (as soon as the browser lets sound play: the first touch, if need be) */
  startSting() {
    if (this.stingDone) return;
    this.stingWanted = true;
    this.unlock();
    void this.load(START_STING);
    this.flushSting();
  }
  /** the cover has gone: a sting still waiting for a touch is dropped */
  dropSting() {
    this.stingWanted = false;
  }
  private flushSting() {
    const c = this.ctx, bus = this.musicBus;
    if (!this.stingWanted || this.stingDone || !c || !bus || c.state !== "running") return;
    this.stingDone = true;
    this.stingWanted = false;
    this.stingUntil = c.currentTime + 2.5;
    void this.load(START_STING).then((buf) => {
      if (!buf || !this.ctx) return;
      const src = c.createBufferSource();
      src.buffer = buf;
      const g = c.createGain();
      g.gain.value = 0.32;
      src.connect(g).connect(bus);
      src.start();
      this.stingUntil = c.currentTime + 2.3;
      // the menu music holds back under it, and comes in as it ends
      const m = this.music;
      if (m && this.menuOn) {
        const now = c.currentTime;
        m.gain.gain.cancelScheduledValues(now);
        m.gain.gain.setValueAtTime(0, now);
        m.gain.gain.setTargetAtTime(Math.min(MUSIC_MAX, MENU_MUSIC.gain), now + 2.3, 0.6);
      }
    });
  }
  private syncMusic() {
    const c = this.ctx, bus = this.musicBus;
    if (!c || !bus) return;
    const t = this.menuOn ? MENU_MUSIC : this.track;
    // (paused: the level's music carries on, softer, under the pause menu)
    const on = this.menuOn || this.musicOn || this.pauseBed;
    const duck = !this.menuOn && !this.musicOn && this.pauseBed ? 0.45 : 1;
    if (this.music && (!t || this.music.url !== t.url)) {
      const m = this.music;
      this.music = null;
      m.gain.gain.setTargetAtTime(0, c.currentTime, 0.25);
      window.setTimeout(() => m.src.stop(), 1500);
    }
    if (t && !this.music) {
      void this.load(t.url).then((buf) => {
        if (!buf || (this.menuOn ? MENU_MUSIC : this.track) !== t || this.music || !this.ctx) return;
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.loopStart = t.loopStart;
        src.loopEnd = Math.min(t.loopEnd, buf.duration);
        const g = c.createGain();
        g.gain.value = 0;
        src.connect(g).connect(bus);
        src.start();
        this.music = { url: t.url, src, gain: g };
        this.syncMusic();
      });
      return;
    }
    // (the music never goes above 30%, whatever a level asks for)
    if (this.music && t) {
      const wait = this.menuOn && on ? Math.max(0, this.stingUntil - c.currentTime) : 0;
      if (wait > 0) this.music.gain.gain.setValueAtTime(0, c.currentTime);
      this.music.gain.gain.setTargetAtTime(on ? Math.min(MUSIC_MAX, t.gain) * duck : 0, c.currentTime + wait, on ? 0.6 : 0.3);
    }
  }

  setVolume(v: number) {
    this.volume = v;
    this.apply();
  }
  setMuted(m: boolean) {
    this.muted = m;
    this.apply();
  }
  /** the music's own level (the sting, the menus' and the levels' music), apart from the sounds */
  setMusicVolume(v: number) {
    this.musicVolume = v;
    this.apply();
  }
  private apply() {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted || this.hushed ? 0 : this.volume, this.ctx.currentTime, 0.02);
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(this.muted || this.hushed ? 0 : this.musicVolume, this.ctx.currentTime, 0.02);
    if (this.uiBus && this.ctx) this.uiBus.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }

  private noiseBurst(opts: { dur: number; type: BiquadFilterType; f0: number; f1?: number; q?: number; gain: number; attack?: number; when?: number }) {
    const c = this.ctx, m = this.route ?? this.master;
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
    const c = this.ctx, m = this.route ?? this.master;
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

  /**
   * A plucked string (koto): a few decaying partials, no feedback loop. (The earlier version fed a short delay
   * back into itself; on iPhone Safari that loop could not run at these pitches and went into a screech, which
   * is what played as each level started.)
   */
  private pluck(freq: number, when = 0, gain = 0.18) {
    const c = this.ctx, m = this.route ?? this.master;
    if (!c || !m) return;
    const t = c.currentTime + when;
    for (const [mult, g, dur] of [[1, 1, 1.4], [2, 0.35, 0.8], [3, 0.12, 0.45]] as const) {
      const o = c.createOscillator();
      o.type = mult === 1 ? "triangle" : "sine";
      o.frequency.setValueAtTime(freq * mult, t);
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(gain * g * 0.6, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(env).connect(m);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    // the pick against the string
    this.noiseBurst({ dur: 0.03, type: "bandpass", f0: Math.min(2400, freq * 4), q: 1, gain: gain * 0.15, when });
  }

  /** while a level loads, the game is silent (sounds fade back in as it begins) */
  hush(on: boolean) {
    if (!this.master || !this.ctx) return;
    this.hushed = on;
    this.master.gain.setTargetAtTime(on || this.muted ? 0 : this.volume, this.ctx.currentTime, on ? 0.01 : 0.15);
    this.musicBus?.gain.setTargetAtTime(on || this.muted ? 0 : this.volume, this.ctx.currentTime, on ? 0.01 : 0.15);
  }
  private hushed = false;

  /** while an ad plays over the game (the app): everything silent, then back as it was */
  adBreak(on: boolean) {
    this.adOn = on;
    if (!this.ctx) return;
    if (on) void this.ctx.suspend().catch(() => {});
    else if (!this.away) void this.ctx.resume().catch(() => {});
  }
  private adOn = false;

  step() {
    // (raised so they carry over level music: the thud ×1.6, the grit ×1.8)
    this.noiseBurst({ dur: 0.08, type: "lowpass", f0: 700, f1: 260, gain: 0.21 });
    this.noiseBurst({ dur: 0.045, type: "bandpass", f0: 1500 + Math.random() * 500, q: 1.2, gain: 0.063 });
    this.tone({ f0: 120 + Math.random() * 20, f1: 70, dur: 0.07, gain: 0.11 });
  }
  jump() {
    this.noiseBurst({ dur: 0.16, type: "bandpass", f0: 600, f1: 1400, q: 0.8, gain: 0.05, attack: 0.02 });
  }
  land(hard: boolean) {
    this.noiseBurst({ dur: hard ? 0.16 : 0.1, type: "lowpass", f0: hard ? 300 : 400, gain: hard ? 0.14 : 0.07 });
  }
  /** the katana: the blade cutting the air (a fast rising whoosh), then the steel's own ring as it stops */
  swish() {
    if (this.play("swing", 0.42)) return;
    // the cut: a quick sweep through the air, rising as the blade speeds up
    this.noiseBurst({ dur: 0.14, type: "bandpass", f0: 700, f1: 3200, q: 2.2, gain: 0.13, attack: 0.03 });
    this.noiseBurst({ dur: 0.1, type: "highpass", f0: 1800, gain: 0.03, attack: 0.04 });
    // the steel: a short metallic ring (bright but soft, inharmonic like a blade, a slight shimmer)
    const ring = 1150 + Math.random() * 120;
    for (const [mult, g, dur] of [[1, 0.035, 0.32], [1.53, 0.022, 0.24], [2.21, 0.014, 0.18], [2.87, 0.008, 0.12]] as const) {
      this.tone({ f0: ring * mult, f1: ring * mult * 0.985, dur, type: "sine", gain: g, when: 0.07, attack: 0.003 });
    }
  }
  hit() {
    if (this.play("hit", 0.5)) {
      this.tone({ f0: 140, f1: 60, dur: 0.16, gain: 0.12 });
      return;
    }
    this.noiseBurst({ dur: 0.12, type: "bandpass", f0: 1800, q: 0.8, gain: 0.08 });
    this.tone({ f0: 880, f1: 820, dur: 0.3, type: "sine", gain: 0.03 });
    this.tone({ f0: 140, f1: 60, dur: 0.18, gain: 0.22 });
  }
  whiff() {
    if (this.play("swing", 0.3, { rate: 1.06 })) return;
    this.noiseBurst({ dur: 0.12, type: "bandpass", f0: 2400, f1: 1200, q: 1.4, gain: 0.05 });
  }
  windup(kind: string) {
    if (kind === "archer") return this.bowDraw();
    if (kind === "colossus") return this.grind(true);
    if (kind === "crawler") return this.grind(false);
    this.tone({ f0: kind === "sword" ? 1200 : 1500, dur: 0.1, type: "sine", gain: 0.015 });
  }
  knife() {
    if (this.play("swing", 0.2, { rate: 1.5, vary: 0.08 })) return;
    this.noiseBurst({ dur: 0.35, type: "bandpass", f0: 2400, f1: 1200, q: 1.5, gain: 0.04 });
  }
  star() {
    for (let i = 0; i < 4; i++) this.noiseBurst({ dur: 0.09, type: "bandpass", f0: 2600, q: 1.5, gain: 0.025, when: i * 0.09 });
  }
  stuck() {
    this.tone({ f0: 900, f1: 500, dur: 0.08, type: "triangle", gain: 0.02 });
  }
  dodge() {
    if (this.play("swing", 0.22, { rate: 0.82 })) return;
    this.tone({ f0: 990, dur: 0.12, type: "sine", gain: 0.02 });
  }
  death(fall: boolean) {
    if (fall) {
      this.tone({ f0: 440, f1: 90, dur: 1.1, type: "sine", gain: 0.08 });
      this.noiseBurst({ dur: 1.0, type: "bandpass", f0: 900, f1: 300, q: 0.6, gain: 0.05, attack: 0.2 });
    } else {
      if (this.play("gore", 0.5)) this.play("ouch", 0.42, { when: 0.05, rate: 0.94 });
      else this.hit();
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

  // ───────────────────────────── duels, weapons, campaign
  /** Each counter has its own cue, so the ear learns the answer as well as the eye. */
  cue(counter: "slash" | "jump" | "sprint") {
    if (counter === "slash") {
      this.tone({ f0: 1450, f1: 1250, dur: 0.22, type: "sine", gain: 0.035 });
      this.noiseBurst({ dur: 0.18, type: "bandpass", f0: 2400, q: 1, gain: 0.025 });
    } else if (counter === "jump") {
      this.tone({ f0: 330, f1: 880, dur: 0.26, type: "triangle", gain: 0.06 });
    } else {
      this.noiseBurst({ dur: 0.45, type: "bandpass", f0: 800, f1: 2600, q: 1.2, gain: 0.07, attack: 0.1 });
      this.tone({ f0: 196, dur: 0.4, type: "triangle", gain: 0.02 });
    }
  }
  zone() {
    this.tone({ f0: 110, f1: 82, dur: 0.6, type: "sine", gain: 0.12 });
  }
  clash() {
    if (this.play("clash", 0.5)) return;
    this.noiseBurst({ dur: 0.25, type: "bandpass", f0: 2000, q: 0.8, gain: 0.1 });
    this.tone({ f0: 784, f1: 740, dur: 0.6, type: "sine", gain: 0.05 });
    this.tone({ f0: 1175, f1: 1100, dur: 0.45, type: "sine", gain: 0.025 });
  }
  guard() {
    if (this.play("wood", 0.38, { rate: 1.1 })) return;
    this.tone({ f0: 900, f1: 700, dur: 0.12, type: "triangle", gain: 0.025 });
  }
  bossHit() {
    if (this.play("ring", 0.5)) {
      this.tone({ f0: 90, f1: 45, dur: 0.3, gain: 0.16 });
      return;
    }
    this.hit();
    this.tone({ f0: 90, f1: 45, dur: 0.35, gain: 0.25 });
  }
  /** the ghost army: a cut that doesn't bring a ghost down (armoured: a dull knock on its plate) */
  ghostHit(armored: boolean) {
    if (this.play(armored ? "wood" : "hit", armored ? 0.42 : 0.32, { rate: armored ? 0.85 : 1.1 })) return;
    if (armored) {
      this.tone({ f0: 120, f1: 70, dur: 0.16, gain: 0.16 });
      this.noiseBurst({ dur: 0.08, type: "bandpass", f0: 900, q: 0.9, gain: 0.06 });
    } else this.noiseBurst({ dur: 0.09, type: "bandpass", f0: 2200, q: 1, gain: 0.05 });
  }
  /** a ghost dissipating: a faint falling breath */
  ghostFade() {
    this.tone({ f0: 520, f1: 240, dur: 0.45, type: "sine", gain: 0.014 });
  }
  hurt() {
    if (this.play("ouch", 0.4)) {
      this.play("hit", 0.3, { rate: 0.8 });
      return;
    }
    this.noiseBurst({ dur: 0.2, type: "lowpass", f0: 900, gain: 0.16 });
    this.tone({ f0: 220, f1: 110, dur: 0.3, type: "triangle", gain: 0.05 });
  }
  /** A taiko roll and a low koto phrase. */
  bossEnter() {
    for (let i = 0; i < 5; i++) {
      this.tone({ f0: 98, f1: 52, dur: 0.45, gain: 0.3 - i * 0.03, when: i * 0.13 });
      this.noiseBurst({ dur: 0.08, type: "lowpass", f0: 600, gain: 0.08, when: i * 0.13 });
    }
    [146.83, 155.56, 196, 146.83].forEach((f, i) => this.pluck(f, 0.7 + i * 0.22, 0.16));
  }
  finisher() {
    // the last blow: his shout, the full cut through with the blade's ring, the low drum and the koto falling
    if (this.play("finisher", 0.6, { vary: 0.03 })) {
      this.play("kiai", 0.42, { vary: 0.03 });
      this.tone({ f0: 65, f1: 40, dur: 1.4, gain: 0.22 });
      [587.33, 466.16, 392, 293.66].forEach((f, i) => this.pluck(f, 0.6 + i * 0.25, 0.12));
      return;
    }
    this.noiseBurst({ dur: 0.5, type: "bandpass", f0: 2600, f1: 900, q: 0.8, gain: 0.12, attack: 0.02 });
    this.tone({ f0: 65, f1: 40, dur: 1.4, gain: 0.32 });
    [587.33, 466.16, 392, 293.66].forEach((f, i) => this.pluck(f, 0.4 + i * 0.25, 0.14));
  }
  complete() {
    [293.66, 392, 440, 587.33, 698.46].forEach((f, i) => this.pluck(f, i * 0.14, 0.16));
    this.tone({ f0: 110, f1: 55, dur: 0.6, gain: 0.25 });
  }
  /** stone grinding: a colossus tearing rock from itself, a crawler bracing */
  grind(big: boolean) {
    this.noiseBurst({ dur: big ? 0.7 : 0.25, type: "lowpass", f0: big ? 260 : 520, f1: big ? 140 : 300, gain: big ? 0.12 : 0.06, attack: big ? 0.2 : 0.03 });
    if (big) this.tone({ f0: 55, f1: 48, dur: 0.7, gain: 0.08 });
  }
  /** a heavy blow against stone: a boulder thrown, the ground slammed */
  boom(big: boolean) {
    this.tone({ f0: big ? 70 : 120, f1: big ? 32 : 60, dur: big ? 0.6 : 0.25, gain: big ? 0.3 : 0.14 });
    this.noiseBurst({ dur: big ? 0.6 : 0.2, type: "lowpass", f0: big ? 400 : 900, f1: 120, gain: big ? 0.18 : 0.08 });
  }
  /** stone cut apart: a thrown rock in the air, a colossus cracking */
  crack() {
    this.noiseBurst({ dur: 0.18, type: "bandpass", f0: 1600, f1: 500, q: 1.2, gain: 0.12 });
    this.tone({ f0: 180, f1: 70, dur: 0.18, gain: 0.12 });
  }
  /** the obsidian shards: a glassy rush when they fly, a chime as they come back together */
  shards(phase: "launch" | "hit" | "home") {
    if (phase === "launch") {
      this.noiseBurst({ dur: 0.22, type: "bandpass", f0: 2800, f1: 1400, q: 1.5, gain: 0.045 });
      for (let i = 0; i < 4; i++) this.tone({ f0: 950 + i * 155, dur: 0.06, type: "sine", gain: 0.015, when: i * 0.02 });
    } else if (phase === "hit") {
      this.crack();
      this.tone({ f0: 1200, f1: 750, dur: 0.2, type: "sine", gain: 0.03 });
    } else for (let i = 0; i < 3; i++) this.tone({ f0: 784 + i * 196, dur: 0.12, type: "sine", gain: 0.015, when: i * 0.04 });
  }
  /** Charges restored. */
  ready() {
    this.pluck(880, 0, 0.1);
    this.pluck(1174.66, 0.09, 0.09);
  }
  heavy(big: boolean) {
    this.noiseBurst({ dur: big ? 0.5 : 0.3, type: "bandpass", f0: big ? 600 : 1200, f1: big ? 1800 : 2400, q: 1, gain: big ? 0.12 : 0.08, attack: big ? 0.25 : 0.03 });
    if (big) this.tone({ f0: 70, f1: 40, dur: 0.5, gain: 0.2, when: 0.3 });
  }
  chain() {
    for (let i = 0; i < 6; i++) this.tone({ f0: 1300 + Math.random() * 300, dur: 0.04, type: "triangle", gain: 0.012, when: i * 0.035 });
  }

  private duelTimer: number | null = null;
  /** A taiko pulse under the duels. */
  duel(on: boolean) {
    if (!on) {
      if (this.duelTimer !== null) window.clearInterval(this.duelTimer);
      this.duelTimer = null;
      return;
    }
    if (this.duelTimer !== null || !this.ctx) return;
    let beat = 0;
    const pattern = [1, 0, 0.5, 0, 1, 0.4, 0.6, 0];
    this.duelTimer = window.setInterval(() => {
      const v = pattern[beat % pattern.length];
      if (v) {
        this.tone({ f0: 82, f1: 48, dur: 0.3, gain: 0.12 * v });
        this.noiseBurst({ dur: 0.05, type: "lowpass", f0: 500, gain: 0.03 * v });
      }
      if (beat % 16 === 0) this.pluck([146.83, 196, 174.61, 220][(beat / 16) % 4], 0, 0.06);
      beat++;
    }, 210);
  }

  /** his effort as he cuts in a duel (now and then, never two alike) */
  kiai() {
    this.play("kiai", 0.3, { vary: 0.04 });
  }
  /** a heavy enemy cut through (the colossus, a boss's last hit point): the stab with the blade's ring */
  heavyCut() {
    if (!this.play("ring", 0.45)) this.hit();
  }

  /** a bow drawn on a watchtower: the creak of the limbs */
  bowDraw() {
    this.noiseBurst({ dur: 0.32, type: "bandpass", f0: 900, f1: 1500, q: 6, gain: 0.03, attack: 0.15 });
  }
  /** an arrow loosed: the string's twang and the whistle of the flight */
  arrow() {
    this.tone({ f0: 180, f1: 120, dur: 0.12, type: "triangle", gain: 0.06 });
    this.noiseBurst({ dur: 0.45, type: "bandpass", f0: 1800, f1: 1000, q: 2, gain: 0.03, attack: 0.04, when: 0.03 });
  }
  /** the campaign map: a level's sheet rises (a paper slide up, and two koto notes, a fifth apart) */
  sheetOpen() {
    this.ui(() => {
      this.noiseBurst({ dur: 0.26, type: "bandpass", f0: 500, f1: 1700, q: 1.1, gain: 0.05, attack: 0.12 });
      this.pluck(587.33, 0.06, 0.09);
      this.pluck(880, 0.15, 0.07);
    });
  }
  /** …and slides away (the paper back down, one low note) */
  sheetClose() {
    this.ui(() => {
      this.noiseBurst({ dur: 0.22, type: "bandpass", f0: 1500, f1: 450, q: 1.1, gain: 0.04, attack: 0.04 });
      this.pluck(392, 0.05, 0.07);
    });
  }
  /** BEGIN: the blade drawn (a bright rising rasp), a taiko beat under it, and a rising koto phrase */
  begin() {
    this.ui(() => {
      this.noiseBurst({ dur: 0.32, type: "bandpass", f0: 1400, f1: 4200, q: 2.2, gain: 0.06, attack: 0.22 });
      this.tone({ f0: 95, f1: 48, dur: 0.55, gain: 0.32, when: 0.22 });
      this.noiseBurst({ dur: 0.1, type: "lowpass", f0: 600, gain: 0.12, when: 0.22 });
      this.pluck(293.66, 0.24, 0.12);
      this.pluck(440, 0.34, 0.11);
      this.pluck(587.33, 0.44, 0.1);
    });
  }
  /** an ordinary button: a small, dry wooden tap with a short koto note */
  tap() {
    this.ui(() => {
      this.noiseBurst({ dur: 0.05, type: "bandpass", f0: 1800, q: 2.5, gain: 0.05 });
      this.pluck(659.25, 0.01, 0.055);
    });
  }
  /** a choice made (a weapon picked): a brighter, shorter tick */
  tick() {
    this.ui(() => {
      this.noiseBurst({ dur: 0.035, type: "bandpass", f0: 3200, q: 3, gain: 0.045 });
      this.pluck(987.77, 0.005, 0.045);
    });
  }
  /** a chapter not reached yet: a dull wooden knock, low and closed */
  knock() {
    this.ui(() => {
      this.tone({ f0: 180, f1: 120, dur: 0.12, type: "triangle", gain: 0.12 });
      this.noiseBurst({ dur: 0.06, type: "lowpass", f0: 900, gain: 0.08 });
      this.tone({ f0: 170, f1: 115, dur: 0.1, type: "triangle", gain: 0.08, when: 0.11 });
    });
  }
  /** a story page turning: the recorded page (the synthesised paper until it has loaded) */
  pageTurn() {
    if (this.playOnce(PAGE_TURN, 0.5, this.uiBus)) return;
    this.ui(() => {
      this.noiseBurst({ dur: 0.34, type: "bandpass", f0: 2600, f1: 900, q: 0.8, gain: 0.045, attack: 0.08 });
      this.noiseBurst({ dur: 0.08, type: "highpass", f0: 4000, gain: 0.02, when: 0.22 });
    });
  }
  /** the story's doors meeting (a cut between scenes): a soft heavy thud */
  doors() {
    this.ui(() => {
      this.tone({ f0: 85, f1: 50, dur: 0.35, gain: 0.22 });
      this.noiseBurst({ dur: 0.12, type: "lowpass", f0: 500, gain: 0.08 });
    });
  }
  /** PAUSE: the world held: a falling breath and one low note */
  pauseCue() {
    this.ui(() => {
      this.noiseBurst({ dur: 0.3, type: "lowpass", f0: 1400, f1: 350, gain: 0.05, attack: 0.02 });
      this.pluck(329.63, 0.04, 0.07);
    });
  }
  /** a stamp pressed onto the card (NEW BEST, FLAWLESS): a thick paper slap with weight under it */
  stamp(when = 0) {
    this.ui(() => {
      this.noiseBurst({ dur: 0.09, type: "lowpass", f0: 1600, gain: 0.1, when });
      this.tone({ f0: 120, f1: 70, dur: 0.18, gain: 0.16, when });
    });
  }
  /** a star stamped onto the win card: a slap and a note, each star a step higher */
  starStamp(i: number, when = 0) {
    this.ui(() => {
      this.noiseBurst({ dur: 0.07, type: "lowpass", f0: 2000, gain: 0.08, when });
      this.pluck([659.25, 783.99, 987.77][i] ?? 987.77, when + 0.01, 0.09);
    });
  }
  /** something new earned (UNLOCKED): a rising koto run and a bell that hangs */
  unlockChime(when = 0) {
    this.ui(() => {
      [587.33, 659.25, 880, 1174.66].forEach((f, i) => this.pluck(f, when + i * 0.075, 0.085));
      this.tone({ f0: 1760, dur: 1.3, type: "sine", gain: 0.03, when: when + 0.3, attack: 0.01 });
      this.tone({ f0: 2637, dur: 0.9, type: "sine", gain: 0.012, when: when + 0.32, attack: 0.01 });
    });
  }
  /** a system message up (Low Power, a slow connection): two soft low notes, look here */
  alert() {
    this.ui(() => {
      this.pluck(392, 0, 0.08);
      this.pluck(293.66, 0.16, 0.08);
    });
  }
  /** …and it can be dismissed now: the same two notes, rising */
  alertReady() {
    this.ui(() => {
      this.pluck(440, 0, 0.08);
      this.pluck(659.25, 0.14, 0.08);
    });
  }
  /** RESUME: a soft knock and two notes rising back into the game */
  resumeCue() {
    this.ui(() => {
      this.tone({ f0: 140, f1: 90, dur: 0.18, gain: 0.14 });
      this.pluck(440, 0.03, 0.08);
      this.pluck(659.25, 0.12, 0.08);
    });
  }
  /** the chain kunai found on the path: a bright metallic ring */
  pickup() {
    this.tone({ f0: 660, dur: 0.6, type: "sine", gain: 0.05 });
    this.tone({ f0: 990, dur: 0.45, type: "sine", gain: 0.025, when: 0.05 });
    this.pluck(330, 0.1, 0.12);
  }
  /** a gust gathering: a rising hiss */
  gustWarn() {
    this.noiseBurst({ dur: 1.3, type: "bandpass", f0: 300, f1: 1100, q: 1.2, gain: 0.07, attack: 1.1 });
  }
  /** the gust itself */
  gust() {
    this.noiseBurst({ dur: 2.2, type: "lowpass", f0: 900, f1: 380, q: 0.7, gain: 0.14, attack: 0.25 });
  }

  private drone: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;
  /**
   * The Valley of the Dead (0 … 1): the wind drains away and a deep, slow resonance rises under everything.
   * At 1 the world is still: only the drone remains.
   */
  setValley(k: number) {
    const c = this.ctx, m = this.route ?? this.master;
    if (!c || !m) return;
    if (k > 0.01 && !this.drone) {
      const g = c.createGain();
      g.gain.value = 0;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 220;
      const nodes: AudioScheduledSourceNode[] = [];
      for (const [f, type] of [[41.2, "sawtooth"], [55, "sine"], [61.7, "triangle"]] as const) {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = (Math.random() - 0.5) * 12;
        o.connect(lp);
        o.start();
        nodes.push(o);
      }
      // a slow swell, like the mountain breathing
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.13;
      const lg = c.createGain();
      lg.gain.value = 0.03;
      lfo.connect(lg).connect(g.gain);
      lfo.start();
      nodes.push(lfo);
      lp.connect(g).connect(m);
      this.drone = { nodes, gain: g };
    }
    if (this.drone) this.drone.gain.gain.setTargetAtTime(0.11 * k, c.currentTime, 0.6);
    if (this.wind) this.wind.gain.gain.setTargetAtTime(0.035 * (1 - k), c.currentTime, 0.5);
    if (k <= 0.01 && this.drone) {
      const d = this.drone;
      this.drone = null;
      d.gain.gain.setTargetAtTime(0, c.currentTime, 0.4);
      window.setTimeout(() => d.nodes.forEach((n) => { try { n.stop(); } catch { /* gone */ } }), 2500);
    }
  }

  private realm: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: number } | null = null;
  /**
   * The Spirit Realm: a wide, slow drone of open fifths that breathes, and now and then a distant resonant tone,
   * like a bell struck far away in the mist. Quiet: mostly space.
   */
  setRealm(on: boolean) {
    const c = this.ctx, m = this.route ?? this.master;
    if (!c || !m) return;
    if (on && !this.realm) {
      const g = c.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.075, c.currentTime, 2.5);
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 520;
      const nodes: AudioScheduledSourceNode[] = [];
      for (const [f, type, gain] of [[55, "sine", 1], [82.4, "sine", 0.7], [110, "triangle", 0.35], [164.8, "sine", 0.18]] as const) {
        const o = c.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = (Math.random() - 0.5) * 8;
        const og = c.createGain();
        og.gain.value = gain;
        // each voice drifts in pitch very slowly: the space never quite settles
        const lfo = c.createOscillator();
        lfo.frequency.value = 0.05 + Math.random() * 0.06;
        const lg = c.createGain();
        lg.gain.value = 4;
        lfo.connect(lg).connect(o.detune);
        lfo.start();
        o.connect(og).connect(lp);
        o.start();
        nodes.push(o, lfo);
      }
      const swell = c.createOscillator();
      swell.frequency.value = 0.08;
      const sg = c.createGain();
      sg.gain.value = 0.025;
      swell.connect(sg).connect(g.gain);
      swell.start();
      nodes.push(swell);
      lp.connect(g).connect(m);
      // a distant tone every so often (pentatonic, high, long decay)
      const ring = () => {
        if (!this.realm) return;
        const notes = [440, 523.3, 587.3, 659.3, 784];
        this.pluck(notes[Math.floor(Math.random() * notes.length)], 0, 0.05);
        this.tone({ f0: 880 * (Math.random() < 0.5 ? 1 : 1.5), dur: 3.5, type: "sine", gain: 0.012, attack: 0.4 });
        this.realm.timer = window.setTimeout(ring, 9000 + Math.random() * 9000);
      };
      this.realm = { nodes, gain: g, timer: window.setTimeout(ring, 5000) };
      if (this.wind) this.wind.gain.gain.setTargetAtTime(0.05, c.currentTime, 1);
    } else if (!on && this.realm) {
      const r = this.realm;
      this.realm = null;
      window.clearTimeout(r.timer);
      r.gain.gain.setTargetAtTime(0, c.currentTime, 0.5);
      window.setTimeout(() => r.nodes.forEach((n) => { try { n.stop(); } catch { /* gone */ } }), 3000);
    }
  }
  /** landing on a floating rock: a low stone knock, and the rock creaks as it takes his weight */
  floatLand(impact: number) {
    const k = Math.min(1, impact / 900);
    this.tone({ f0: 92, f1: 48, dur: 0.22, type: "sine", gain: 0.11 * (0.5 + 0.5 * k) });
    this.noiseBurst({ dur: 0.12, type: "lowpass", f0: 700, f1: 200, q: 0.8, gain: 0.05 * k });
    this.noiseBurst({ dur: 0.45, type: "bandpass", f0: 420, f1: 230, q: 7, gain: 0.025 * k, when: 0.05, attack: 0.08 });
  }

  /** Wind rises while sprinting. */
  setRush(k: number) {
    if (!this.wind || !this.ctx) return;
    this.wind.gain.gain.setTargetAtTime(0.035 + 0.07 * k, this.ctx.currentTime, 0.08);
  }

  /** Quiet wind bed while playing. */
  setWind(on: boolean) {
    if (on) this.pauseBed = false;
    this.musicOn = on;
    this.syncMusic();
    const c = this.ctx, m = this.route ?? this.master;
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
