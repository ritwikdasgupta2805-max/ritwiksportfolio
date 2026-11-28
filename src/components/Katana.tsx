"use client";
import { useEffect, useId, useState } from "react";

/**
 * The loading katana: a blade slowly drawn from its scabbard, a glint running down it. The same drawing on the
 * level loader, the endless run's loader, and over any story page or panel whose painting has not arrived yet.
 */
export function KatanaSword({ width = "min(340px, 86vw)" }: { width?: string }) {
  const u = useId().replace(/:/g, "");
  const steel = `kl-steel-${u}`, glint = `kl-glint-${u}`, clip = `kl-clip-${u}`;
  return (
    <div className="kl-sword" aria-hidden>
      <svg viewBox="-40 0 360 60" width={width} style={{ height: "auto", overflow: "visible" }}>
        <defs>
          <linearGradient id={steel} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f4f1ea" />
            <stop offset="0.45" stopColor="#b9bcc4" />
            <stop offset="1" stopColor="#6d707a" />
          </linearGradient>
          <linearGradient id={glint} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.95" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clip}>
            <path d="M96 27 C150 24 230 21 300 25 L312 29 C240 31 160 33 96 34 Z" />
          </clipPath>
        </defs>
        {/* the blade (slides out of the scabbard) */}
        <g className="kl-blade">
          <path d="M96 27 C150 24 230 21 300 25 L312 29 C240 31 160 33 96 34 Z" fill={`url(#${steel})`} />
          <path d="M100 31.6 C160 30.6 236 28.8 300 27.6" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" fill="none" strokeDasharray="5 3" />
          <g clipPath={`url(#${clip})`}>
            <rect className="kl-glint" x="0" y="15" width="46" height="30" fill={`url(#${glint})`} />
          </g>
          {/* habaki, tsuba and the wrapped grip */}
          <rect x="88" y="25.5" width="9" height="10" rx="1.5" fill="#c9a54a" />
          <ellipse cx="84" cy="30.5" rx="4.5" ry="13" fill="#1b1a20" stroke="#c9a54a" strokeWidth="1.4" />
          <rect x="22" y="25" width="58" height="11" rx="4" fill="#2a1f2e" />
          <path d="M26 25 l6 11 M34 25 l6 11 M42 25 l6 11 M50 25 l6 11 M58 25 l6 11 M66 25 l6 11 M74 25 l5 9" stroke="#b5122e" strokeWidth="2.4" />
          <rect x="14" y="25.5" width="9" height="10" rx="2" fill="#c9a54a" />
        </g>
        {/* the scabbard, standing still: the blade is drawn out of it */}
        <g className="kl-saya">
          <path d="M104 20.6 C170 19 240 18.6 304 20.8 L319 29 C246 35 170 37.2 104 37.2 Z" fill="#1d1820" stroke="#7a5a66" strokeWidth="1" />
          <path d="M112 22.4 C170 21 240 20.6 300 22.6" stroke="#fff" strokeOpacity="0.18" strokeWidth="1.2" fill="none" />
          <rect x="104" y="20.2" width="7" height="17.4" rx="1.5" fill="#c9a54a" />
          <path d="M150 19.6 l0 17.2 M156 19.5 l0 17.2" stroke="#b5122e" strokeWidth="1.6" />
        </g>
      </svg>
    </div>
  );
}

/** images already asked about: each, when it was first asked for, and whether it failed */
const seen = new Map<string, { im: HTMLImageElement; at: number; failed: boolean }>();
/**
 * Has this painting arrived (asks for it the first time)? One that fails, or has not come after 15 s, counts as
 * arrived: nothing waits for it forever.
 */
export function imageReady(src: string) {
  let e = seen.get(src);
  if (!e) {
    const im = new Image();
    e = { im, at: performance.now(), failed: false };
    const entry = e;
    im.onerror = () => (entry.failed = true);
    im.src = src;
    seen.set(src, e);
  }
  return (e.im.complete && e.im.naturalWidth > 0) || e.failed || performance.now() - e.at > 15000;
}
/** true once all these paintings have arrived (re-checked as they come in) */
export function useImagesReady(srcs: (string | null | undefined)[]) {
  const list = srcs.filter((s): s is string => !!s);
  const key = list.join("|");
  const [ready, setReady] = useState(() => list.every(imageReady));
  useEffect(() => {
    const l = key ? key.split("|") : [];
    if (l.every(imageReady)) {
      setReady(true);
      return;
    }
    setReady(false);
    const iv = window.setInterval(() => {
      if (l.every(imageReady)) {
        setReady(true);
        window.clearInterval(iv);
      }
    }, 120);
    return () => window.clearInterval(iv);
  }, [key]);
  return ready;
}

/**
 * Over a panel whose painting is still on its way: dark, with the katana. Nothing shows for a quick load (it waits
 * a moment before appearing), and it fades away as the painting arrives.
 */
export function PanelLoading({ srcs = [], pending, z = 30 }: { srcs?: (string | null | undefined)[]; pending?: boolean; z?: number }) {
  const arrived = useImagesReady(srcs);
  const ready = pending === undefined ? arrived : !pending;
  const [late, setLate] = useState(false);
  const [gone, setGone] = useState(ready);
  useEffect(() => {
    if (ready) {
      const t = window.setTimeout(() => setGone(true), 420);
      return () => window.clearTimeout(t);
    }
    setGone(false);
    const t = window.setTimeout(() => setLate(true), 220);
    return () => window.clearTimeout(t);
  }, [ready]);
  if (gone) return null;
  return (
    <div
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-ink"
      style={{ zIndex: z, opacity: ready ? 0 : late ? 1 : 0, transition: "opacity 380ms ease-out" }}
      aria-live="polite"
      aria-label="Loading"
    >
      <KatanaSword width="min(260px, 66vw)" />
      <div className="kl-line mt-6" aria-hidden />
    </div>
  );
}
