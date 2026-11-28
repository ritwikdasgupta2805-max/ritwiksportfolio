"use client";
import { useEffect, useRef, useState } from "react";

/**
 * The celebrations: gold sparks and ink flecks bursting from a point, a slow sunburst of light behind a win, a
 * number counting up to its total, and the in-run banners (a combo milestone, a new best, a distance passed). All
 * in the game's own look: gold (#f2c14e / #ffd56a), vermilion, ink black, brush kanji, Titan One numbers.
 */

const GOLDS = ["#fff3b0", "#ffd56a", "#f2c14e", "#e39a12", "#ffffff"];

/**
 * A burst of gold: sparks flung out from the middle of its box, falling and fading; a few long glints; a ring of
 * light. delay in seconds. Drawn on a small canvas over its own box only, and gone when it is done.
 */
export function GoldBurst({ size = 220, delay = 0, power = 1, ink = false, className = "", style }: { size?: number; delay?: number; power?: number; ink?: boolean; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size * dpr;
    cv.height = size * dpr;
    const g = cv.getContext("2d");
    if (!g) return;
    g.scale(dpr, dpr);
    const c = size / 2;
    const n = Math.round(34 * power);
    type P = { x: number; y: number; vx: number; vy: number; r: number; col: string; life: number; streak: boolean };
    const ps: P[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * size * 1.25 * Math.sqrt(power);
      const streak = i % 5 === 0;
      ps.push({ x: c, y: c, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - size * 0.25, r: streak ? 1.4 : 1 + Math.random() * 2.2, col: ink && i % 4 === 0 ? "#0b0a10" : GOLDS[i % GOLDS.length], life: 0.7 + Math.random() * 0.6, streak });
    }
    let raf = 0, t0 = 0;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const t = (now - t0) / 1000 - delay;
      g.clearRect(0, 0, size, size);
      if (t >= 0) {
        // the ring of light
        if (t < 0.45) {
          const k = t / 0.45;
          g.strokeStyle = `rgba(255, 224, 140, ${0.75 * (1 - k)})`;
          g.lineWidth = 3 * (1 - k) + 0.5;
          g.beginPath();
          g.arc(c, c, size * 0.08 + k * size * 0.42, 0, Math.PI * 2);
          g.stroke();
          const fl = g.createRadialGradient(c, c, 0, c, c, size * 0.3);
          fl.addColorStop(0, `rgba(255, 246, 200, ${0.8 * (1 - k)})`);
          fl.addColorStop(1, "rgba(255, 210, 90, 0)");
          g.fillStyle = fl;
          g.fillRect(0, 0, size, size);
        }
        let alive = false;
        for (const p of ps) {
          if (t > p.life) continue;
          alive = true;
          const k = t / p.life;
          const x = p.x + p.vx * t * (1 - k * 0.45), y = p.y + p.vy * t * (1 - k * 0.45) + 260 * t * t;
          g.globalAlpha = 1 - k * k;
          g.fillStyle = p.col;
          if (p.streak) {
            g.strokeStyle = p.col;
            g.lineWidth = p.r;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x - p.vx * 0.05, y - p.vy * 0.05);
            g.stroke();
          } else {
            // a little four-pointed glint
            const r = p.r * (1 - k * 0.5);
            g.beginPath();
            g.moveTo(x, y - r * 2);
            g.lineTo(x + r * 0.55, y - r * 0.55);
            g.lineTo(x + r * 2, y);
            g.lineTo(x + r * 0.55, y + r * 0.55);
            g.lineTo(x, y + r * 2);
            g.lineTo(x - r * 0.55, y + r * 0.55);
            g.lineTo(x - r * 2, y);
            g.lineTo(x - r * 0.55, y - r * 0.55);
            g.closePath();
            g.fill();
          }
        }
        g.globalAlpha = 1;
        if (!alive && t > 0.5) {
          setDone(true);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [size, delay, power, ink]);
  if (done) return null;
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute ${className}`} style={{ width: size, height: size, left: `calc(50% - ${size / 2}px)`, top: `calc(50% - ${size / 2}px)`, ...style }} />;
}

/** a slow-turning sunburst of gold light behind something won */
export function Sunburst({ size = 360, opacity = 0.5, className = "", style }: { size?: number; opacity?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <div aria-hidden className={`sunburst pointer-events-none absolute ${className}`} style={{ width: size, height: size, left: `calc(50% - ${size / 2}px)`, top: `calc(50% - ${size / 2}px)`, opacity, ...style }} />
  );
}

/** a number counting up to its total (ease-out), after a delay (seconds) */
export function CountUp({ to, ms = 1100, delay = 0, onDone }: { to: number; ms?: number; delay?: number; onDone?: () => void }) {
  const [v, setV] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let raf = 0, t0 = 0;
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const t = (now - t0) / 1000 - delay;
      if (t < 0) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const k = Math.min(1, t / (ms / 1000));
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
      else done.current?.();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, delay]);
  return <>{v.toLocaleString()}</>;
}

/**
 * An in-run banner: a brush-stroke band across the screen with a big word on it, a kanji seal and a burst of gold;
 * in, held, out (about 1.6 s). kind decides its colour: gold (a combo, a distance), vermilion (a new best).
 */
export function RunBanner({ big, small, kanji, kind = "gold" }: { big: string; small?: string; kanji?: string; kind?: "gold" | "red" }) {
  const red = kind === "red";
  return (
    <div className="run-banner pointer-events-none absolute inset-x-0 z-20 flex justify-center" style={{ top: "26%" }} aria-live="polite">
      <div className="relative flex items-center gap-3 px-8 py-2">
        <div className={`run-banner-band absolute inset-y-0 -left-6 -right-6 ${red ? "band-red" : "band-gold"}`} />
        <GoldBurst size={260} power={red ? 1.4 : 1} delay={0.08} />
        {kanji && (
          <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full font-brush text-[24px] leading-none ring-2 ring-paper/80 shadow-[0_2px_10px_rgba(0,0,0,0.5)] ${red ? "bg-gold text-ink" : "bg-vermilion text-paper"}`}>{kanji}</span>
        )}
        <span className="relative flex flex-col items-start">
          <span className="font-comic text-[34px] leading-none text-paper" style={{ textShadow: "0 3px 0 rgba(0,0,0,0.55), 0 0 18px rgba(255,210,90,0.55)" }}>{big}</span>
          {small && <span className={`mt-1 text-[10.5px] font-extrabold tracking-[0.28em] ${red ? "text-gold" : "text-paper/85"}`}>{small}</span>}
        </span>
      </div>
    </div>
  );
}

const COMBO_STEPS = [5, 10, 15, 20, 30, 40, 50, 75, 100];
const COMBO_WORDS: Record<number, string> = { 5: "NICE", 10: "SPLENDID", 15: "FEROCIOUS", 20: "UNSTOPPABLE", 30: "DEMON BLADE", 40: "LEGEND", 50: "SWORD SAINT", 75: "THOUSAND CUTS", 100: "KAGE" };
const COMBO_KANJI: Record<number, string> = { 5: "良", 10: "見", 15: "猛", 20: "連", 30: "鬼", 40: "伝", 50: "聖", 75: "千", 100: "影" };

/**
 * The run's moments, celebrated as they happen: a combo reaching 5, 10, 15, 20…; in the endless run, the best score
 * passed, and every 500 m. One banner at a time (a queue), each with its sound.
 */
export function RunCelebrations({ combo, score, distance, best, endless, onCue, level = 0, kills = 0, length = 0 }: { combo: number; score: number; distance: number; best: number; endless: boolean; onCue?: (kind: "combo" | "best" | "distance") => void; level?: number; kills?: number; length?: number }) {
  const [shown, setShown] = useState<{ id: number; big: string; small?: string; kanji?: string; kind: "gold" | "red" } | null>(null);
  const queue = useRef<{ big: string; small?: string; kanji?: string; kind: "gold" | "red"; cue: "combo" | "best" | "distance" }[]>([]);
  const st = useRef({ combo: 0, best0: best, bestDone: false, dist: 0, far: 0, id: 0, kills: 0, half: false, near: false });
  const cue = useRef(onCue);
  cue.current = onCue;
  const next = () => {
    const b = queue.current.shift();
    if (!b) return setShown(null);
    cue.current?.(b.cue);
    setShown({ ...b, id: ++st.current.id });
  };
  // a new run (the distance back to nought): start again
  useEffect(() => {
    if (distance < 5 && st.current.far > 40) st.current = { ...st.current, combo: 0, best0: best, bestDone: false, dist: 0, far: 0, kills: 0, half: false, near: false };
    st.current.far = Math.max(st.current.far, distance);
  }, [distance, best]);
  useEffect(() => {
    const s = st.current;
    const add = (b: (typeof queue.current)[number]) => {
      queue.current.push(b);
      if (!shown && queue.current.length === 1) next();
    };
    // Level 1 (the first impression): praise early and often — the first cut, every few cuts, every combo of 3,
    // halfway, the end in sight
    // (Level 2 too: the first two chapters are where a player decides to stay)
    if (level === 1 || level === 2) {
      const two = level === 2;
      for (const n of [1, 6, 12, 25]) if (kills >= n && s.kills < n) add(n === 1 ? { big: "FIRST BLOOD", small: two ? "THE VILLAGE AWAKES" : "THE BLADE REMEMBERS", kanji: "初", kind: "red", cue: "best" } : { big: `${n} DOWN`, small: n >= 10 ? (two ? "NONE CAN STAND IN THE WAY" : "THE VILLAGE FIGHTS BACK") : "KEEP CUTTING", kanji: "斬", kind: "gold", cue: "combo" });
      s.kills = Math.max(s.kills, kills);
      if (combo >= 3 && s.combo < 3) add({ big: "3 COMBO", small: "GOOD", kanji: "良", kind: "gold", cue: "combo" });
      if (length > 0 && !s.half && distance >= length / 2) {
        s.half = true;
        add({ big: "HALFWAY", small: `${Math.round(length / 2)} M · RUN ON`, kanji: "半", kind: "gold", cue: "distance" });
      }
      if (length > 0 && !s.near && distance >= length - 80) {
        s.near = true;
        add(two ? { big: "ALMOST THERE", small: "THE ROAD OPENS AHEAD", kanji: "道", kind: "red", cue: "distance" } : { big: "ALMOST OUT", small: "THE FIRE IS BEHIND YOU", kanji: "火", kind: "red", cue: "distance" });
      }
    }
    for (const n of COMBO_STEPS) if (combo >= n && s.combo < n) add({ big: `${n} COMBO`, small: COMBO_WORDS[n], kanji: COMBO_KANJI[n], kind: "gold", cue: "combo" });
    s.combo = combo < s.combo ? combo : Math.max(s.combo, combo);
    if (endless && !s.bestDone && s.best0 > 0 && score > s.best0) {
      s.bestDone = true;
      add({ big: "NEW BEST!", small: `PAST ${s.best0.toLocaleString()}`, kanji: "新", kind: "red", cue: "best" });
    }
    if (endless) {
      const m = Math.floor(distance / 500) * 500;
      if (m > 0 && m > s.dist) add({ big: `${m.toLocaleString()} M`, small: "STILL RUNNING", kanji: "道", kind: "gold", cue: "distance" });
      s.dist = Math.max(s.dist, m);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combo, score, distance, endless, kills]);
  useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(next, 1750);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  if (!shown) return null;
  return <RunBanner key={shown.id} big={shown.big} small={shown.small} kanji={shown.kanji} kind={shown.kind} />;
}
