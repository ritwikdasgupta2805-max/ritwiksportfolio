"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import SlashOpen, { SLASH_MS } from "./SlashOpen";
import { imageReady, PanelLoading } from "./Katana";

/** The opening images and, for each, the part that must never be cropped away; and how long it holds. */
export const INTRO_IMAGES = [
  // the cover: KAGE, its slash and the tagline, and Kage himself
  // (the cover with the whole cast: Kage, Aki, the sensei, the kunoichi, the oni; the first cover: intro-cover.webp)
  // (shown whole, as a framed poster: its own gold frame is part of it)
  { src: "art/intro-cover-v2.webp", w: 1024, h: 1536, hold: 2400, safe: { x0: 0, y0: 0, x1: 1024, y1: 1536 } },
  // the raid: the horned army and their lord under the blood moon, the village burning, a mother running with her
  // children, a fox mask in the mud (darkened towards the bottom, baked in; the first panel was intro-silhouette.webp)
  { src: "art/intro-raid-v1.webp", w: 1024, h: 1536, hold: 2800, safe: { x0: 160, y0: 60, x1: 1000, y1: 1500 } },
  // "They took your sister, Aki!": every speech bubble, top to bottom
  { src: "art/intro-aki-c.webp", w: 941, h: 1672, hold: 3200, safe: { x0: 300, y0: 190, x1: 935, y1: 1650 } },
] as const;
type Img = (typeof INTRO_IMAGES)[number];

/** start loading both images as soon as this module loads */
const preloaded: Promise<void>[] =
  typeof window === "undefined"
    ? []
    : INTRO_IMAGES.map(
        ({ src }) =>
          new Promise<void>((res) => {
            const im = new Image();
            im.onload = () => (im.decode ? im.decode().then(() => res(), () => res()) : res());
            im.onerror = () => res();
            im.src = src;
          }),
      );

/** the embers drifting up over the cover (fixed, so every launch looks the same) */
const EMBERS = Array.from({ length: 22 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1) * 100, y: r(2) * 40 - 10, r: 2 + r(3) * 3.5, c: r(4) < 0.6 ? "#ff8a3a" : r(4) < 0.85 ? "#ff3a2a" : "#ffd27a", d: -r(5) * 6, t: 4 + r(6) * 4, dx: (r(7) - 0.3) * 60 };
});

const DOOR_CLOSE = 280;
const DOOR_SHUT = 90;
const DOOR_OPEN = 300;

/**
 * Fill the viewport edge to edge. Cover when that keeps the safe area on screen;
 * otherwise scale down just enough to keep it, and fill the margins with the same
 * image, blurred and dimmed, so there are never bars or gaps.
 */
function useFit() {
  const [vp, setVp] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  return (im: Img) => {
    const { safe } = im;
    const IMG_W = im.w, IMG_H = im.h;
    const { w, h } = vp;
    const cover = Math.max(w / IMG_W, h / IMG_H);
    const keep = Math.min(w / (safe.x1 - safe.x0), h / (safe.y1 - safe.y0));
    const s = Math.min(cover, keep);
    const dw = IMG_W * s, dh = IMG_H * s;
    // centre the safe area, then keep the image over as much of the screen as possible
    const cx = ((safe.x0 + safe.x1) / 2) * s, cy = ((safe.y0 + safe.y1) / 2) * s;
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, Math.min(lo, hi)), Math.max(lo, hi));
    const left = clamp(w / 2 - cx, w - dw, 0), top = clamp(h / 2 - cy, h - dh, 0);
    return { left, top, width: dw, height: dh, letterbox: dw < w - 1 || dh < h - 1 };
  };
}

/** the cover as a framed poster: whole, centred, with padding all round (a little more top and bottom) */
function posterFit(im: Img) {
  const w = typeof window === "undefined" ? 390 : window.innerWidth, h = typeof window === "undefined" ? 844 : window.innerHeight;
  const padX = Math.max(22, w * 0.07), padY = Math.max(40, h * 0.07);
  const s = Math.min((w - padX * 2) / im.w, (h - padY * 2) / im.h);
  const dw = im.w * s, dh = im.h * s;
  return { left: (w - dw) / 2, top: (h - dh) / 2, width: dw, height: dh, letterbox: true };
}

type Phase = "load" | "hold" | "close" | "shut" | "open" | "done";

/**
 * The opening. First launch: every image in turn, black doors between them, then Level 1.
 * Later launches: the cover only → black doors → the Levels page.
 * Driven by animation frames, so a backgrounded tab simply pauses the sequence
 * instead of skipping ahead or leaving a black screen.
 */
export default function IntroSequence({ full, canEnter, onEnter, onDone }: {
  /** play every image (first-ever launch) */
  full: boolean;
  /** the destination is ready to be shown behind the doors */
  canEnter: boolean;
  /** called while the doors are shut: switch to the destination behind them */
  onEnter: () => void;
  /** the doors have opened on the destination */
  onDone: () => void;
}) {
  const [, setPhase] = useState<Phase>("load");
  const [k, setK] = useState(0);
  const fit = useFit();
  /** i: the panel on screen (during "open", the one the doors open onto; i === count: the destination) */
  const st = useRef({ phase: "load" as Phase, t: 0, i: 0, entered: false, cutDone: false });
  /** a finger (or mouse button) is down: the panel holds, like pausing a story */
  const held = useRef(false);
  /** like stories: a tap on the right moves on, on the left goes back a panel */
  const tap = useRef<"next" | "back" | null>(null);
  const down = useRef<{ x: number; y: number; at: number } | null>(null);
  const cb = useRef({ canEnter, onEnter, onDone });
  cb.current = { canEnter, onEnter, onDone };
  const count = full ? INTRO_IMAGES.length : 1;

  useEffect(() => {
    let raf = 0, last = performance.now(), loaded = false, stop = false, wasHidden = false;
    // time spent in the background doesn't count: the sequence resumes where it was
    const onVis = () => { if (document.hidden) wasHidden = true; };
    document.addEventListener("visibilitychange", onVis);
    Promise.all(preloaded.slice(0, count)).then(() => (loaded = true));
    // never wait forever for an image
    const giveUp = setTimeout(() => (loaded = true), 5000);
    const go = (p: Phase, i = st.current.i) => {
      // the cuts play once: never again on coming back to the cover
      if (st.current.phase === "hold" && st.current.i === 0) st.current.cutDone = true;
      st.current.phase = p;
      st.current.i = i;
      st.current.t = 0;
      setPhase(p);
      // a timeline for testing the sequence's timing
      ((window as unknown as { __introLog?: [string, number][] }).__introLog ??= []).push([`${p}${i}`, performance.now()]);
    };
    const tick = (now: number) => {
      if (stop) return;
      // real time, so the holds last exactly as long on a slow phone; time in the background
      // (app switched away) is not counted, so the sequence pauses there and never jumps ahead
      let dt = now - last;
      if (document.hidden || wasHidden) dt = 0;
      wasHidden = false;
      last = now;
      const s = st.current;
      // holding the screen freezes a panel (not the doors, which are already on their way)
      if (held.current && s.phase === "hold" && s.i > 0) dt = 0; // (the cover plays on its own)
      // a page whose painting has not arrived waits behind the katana
      if (s.phase === "hold" && s.i > 0 && !imageReady(INTRO_IMAGES[s.i].src)) dt = 0;
      s.t += dt;
      const cmd = tap.current;
      tap.current = null;
      const onPanel = (s.phase === "hold" || s.phase === "open") && s.i < count;
      if (cmd === "next" && onPanel) go("close");
      else if (cmd === "back" && onPanel) go("hold", Math.max(0, s.i - 1));
      // if the game can never come up behind the doors, never leave the player on black
      if (s.phase === "shut" && s.t > 8000) { stop = true; cb.current.onDone(); return; }
      switch (s.phase) {
        case "load": if (loaded) go("hold", 0); break;
        // (the cover's hold starts with the sword cuts)
        case "hold": if (s.t >= INTRO_IMAGES[s.i].hold + (s.i === 0 && !s.cutDone ? SLASH_MS : 0)) go("close"); break;
        case "close": if (s.t >= DOOR_CLOSE) go("shut"); break;
        case "shut":
          if (s.i + 1 < count) { if (s.t >= DOOR_SHUT) go("open", s.i + 1); break; }
          // the last panel: the destination goes up behind the shut doors
          if (!s.entered && cb.current.canEnter) { s.entered = true; cb.current.onEnter(); }
          if (s.entered && s.t >= DOOR_SHUT) go("open", count);
          break;
        case "open":
          if (s.t >= DOOR_OPEN) {
            if (s.i >= count) { stop = true; go("done"); cb.current.onDone(); return; }
            go("hold");
          }
          break;
      }
      setK((v) => (v + 1) % 1e6);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { stop = true; cancelAnimationFrame(raf); clearTimeout(giveUp); document.removeEventListener("visibilitychange", onVis); };
  }, [full, count]);

  void k;
  const { t, phase, i: at } = st.current;
  // door coverage: 0 open … 1 shut. Closing accelerates into a slam; opening snaps then eases.
  let door = 0;
  if (phase === "close") { const x = Math.min(1, t / DOOR_CLOSE); door = x * x * x; }
  else if (phase === "shut") door = 1;
  else if (phase === "open") { const x = Math.min(1, t / DOOR_OPEN); door = 1 - (1 - Math.pow(1 - x, 3)); }
  const slam = phase === "shut" && t < 90 ? 1 - t / 90 : 0;
  const showing = phase === "load" || phase === "done" || at >= count ? -1 : at;
  const img = showing >= 0 ? INTRO_IMAGES[showing] : null;
  // the cover sits inside the screen with room around it (a framed poster); the others fill as before
  const f = img ? (showing === 0 ? posterFit(img) : fit(img)) : null;
  // once the destination is behind the doors, the backdrop goes so the doors open onto it
  const opaqueBack = !(phase === "open" && at >= count) && phase !== "done";
  // story-style progress: one bar per panel, filling while it holds
  const bars = count;
  const fill = (i: number) => {
    if (showing < 0) return phase === "load" ? 0 : 1;
    if (i < showing) return 1;
    if (i > showing) return 0;
    if (phase === "hold") return Math.min(1, t / INTRO_IMAGES[i].hold);
    // the doors are still opening onto this panel: its bar hasn't started yet
    return phase === "open" ? 0 : 1;
  };
  const press = (on: boolean) => () => { held.current = on; };
  return (
    <div
      className="fixed inset-0 z-[60] overflow-hidden"
      style={{ background: opaqueBack ? "#000" : "transparent", touchAction: "none", overscrollBehavior: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
      onPointerDown={(e) => {
        held.current = true;
        down.current = { x: e.clientX, y: e.clientY, at: performance.now() };
      }}
      onPointerUp={(e) => {
        held.current = false;
        const p = down.current;
        down.current = null;
        // a quick tap (not a hold to read)
        if (!p || performance.now() - p.at > 350 || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 24) return;
        tap.current = e.clientX < window.innerWidth * 0.3 ? "back" : "next";
      }}
      onPointerCancel={press(false)}
      onPointerLeave={press(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-hidden
    >
      {img && f && (
        <>
          {f.letterbox && (
            <img src={img.src} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none object-cover" style={{ filter: showing === 0 ? "blur(36px) brightness(0.32) saturate(1.3)" : "blur(28px) brightness(0.55) saturate(1.2)", transform: "scale(1.15)" }} />
          )}
          {/* behind the poster: a red glow, as if the blood moon lit the dark around it */}
          {showing === 0 && <div className="cover-glow pointer-events-none absolute inset-0" style={{ background: "radial-gradient(60% 45% at 50% 42%, rgba(224,52,46,0.35), transparent 70%)" }} />}
          {showing === 0 ? (
            // the cover, presented: it rises out of the dark with a slow push in, a glint of light runs across the
            // title, embers drift up past it, and the edges fall away into shadow (the painting itself untouched)
            <div className="cover-in absolute" style={{ animationDelay: st.current.cutDone ? "0s" : `${(SLASH_MS - 700) / 1000}s`, left: f.left, top: f.top, width: f.width, height: f.height, borderRadius: 6, boxShadow: "0 0 0 2px #d4ab52, 0 0 0 7px rgba(10,11,16,0.92), 0 0 0 8.5px rgba(212,171,82,0.45), 0 30px 80px rgba(0,0,0,0.85), 0 0 60px rgba(224,52,46,0.3)" }}>
              <img src={img.src} alt="" draggable={false} className="absolute inset-0 h-full w-full max-w-none select-none rounded-[6px]" />
              <div className="cover-shine absolute" style={{ left: `${(170 / img.w) * 100}%`, right: `${(140 / img.w) * 100}%`, top: `${(560 / img.h) * 100}%`, height: `${(320 / img.h) * 100}%` }} />
            </div>
          ) : (
            <img src={img.src} alt="" draggable={false} className="absolute max-w-none select-none" style={{ left: f.left, top: f.top, width: f.width, height: f.height }} />
          )}
          {showing === 0 && (
            <>
              {!f.letterbox && <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(130% 85% at 50% 42%, transparent 55%, rgba(0,0,0,0.55) 100%)" }} />}
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
                {EMBERS.map((e, i) => (
                  <span key={i} className="cover-ember absolute rounded-full" style={{ left: `${e.x}%`, bottom: `${e.y}%`, width: e.r, height: e.r, background: e.c, animationDelay: `${e.d}s`, animationDuration: `${e.t}s`, ["--dx" as string]: `${e.dx}px` }} />
                ))}
              </div>
            </>
          )}
        </>
      )}
      {/* the first sight of the cover: three sword cuts across the dark, which then falls apart onto it */}
      {/* still arriving: the katana (the first page while everything is fetched; any later page not here yet) */}
      {phase === "load" && <PanelLoading pending z={0} />}
      {img && showing > 0 && <PanelLoading srcs={[img.src]} z={0} />}
      {showing === 0 && phase === "hold" && !st.current.cutDone && <SlashOpen t={t} />}
      {/* the story's progress: not over the cover (it plays on its own), only once the story pages begin */}
      {img && showing > 0 && (
        <div className="pointer-events-none absolute inset-x-0 z-10 flex gap-[4px] px-[10px]" style={{ top: "calc(env(safe-area-inset-top, 0px) + 8px)" }}>
          {Array.from({ length: bars }, (_, i) => i).filter((i) => i > 0).map((i) => (
            <div key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-[rgba(246,239,224,0.28)] shadow-[0_0_4px_rgba(0,0,0,0.6)]">
              <div className="h-full rounded-full" style={{ width: `${fill(i) * 100}%`, background: i < showing ? "#f6efe0" : "#e0344e" }} />
            </div>
          ))}
        </div>
      )}
      {/* the doors: two black leaves with a lacquered edge, shutting from the sides */}
      {door > 0 && (
        <>
          <div className="absolute inset-y-0 left-0 bg-[#050407]" style={{ width: `${50 * door + 0.5}%`, boxShadow: "inset -3px 0 0 #1a1420, 12px 0 30px rgba(0,0,0,0.6)" }} />
          <div className="absolute inset-y-0 right-0 bg-[#050407]" style={{ width: `${50 * door + 0.5}%`, boxShadow: "inset 3px 0 0 #1a1420, -12px 0 30px rgba(0,0,0,0.6)" }} />
          {slam > 0 && <div className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-[#ff2a3a]" style={{ opacity: slam, boxShadow: `0 0 ${24 * slam}px 6px rgba(255,42,58,${0.6 * slam})` }} />}
        </>
      )}
    </div>
  );
}
