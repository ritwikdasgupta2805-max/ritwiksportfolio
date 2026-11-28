"use client";
import { useEffect, useRef } from "react";
import { PanelLoading, useImagesReady } from "./Katana";

/** the cut panels (one is picked at random each time; fetched early so the one picked is there at once) */
const ALL = [1, 2, 3, 4, 5].map((i) => `art/panel-cut-${i}-v1.webp`);
const kept: HTMLImageElement[] = [];
export function preloadPanels() {
  if (typeof window === "undefined" || kept.length) return;
  for (const s of ALL) {
    const im = new Image();
    im.src = s;
    kept.push(im);
  }
}

/**
 * An impact panel: the world freezes as the blade goes through, and the illustrated
 * panel slams onto the page — tilted, overshooting, shaking — holds, then flies off.
 */
export default function SlashPanel({ onDone, src }: { onDone: () => void; src: string }) {
  const done = useRef(onDone);
  done.current = onDone;
  // (the painting not here yet: the katana, and the panel waits for it)
  const ready = useImagesReady([src]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => done.current(), 1900);
    return () => clearTimeout(t);
  }, [ready]);
  if (!ready) return <PanelLoading srcs={[src]} z={6} />;
  return (
    <div className="pointer-events-none absolute inset-0 z-[6] grid place-items-center overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[#050f12]" style={{ animation: "slash-dim 1.9s ease both" }} />
      <img
        src={src}
        alt=""
        draggable={false}
        className="relative w-[min(96vw,150vh)] max-w-none select-none"
        style={{ animation: "slash-panel 1.9s cubic-bezier(.2,1.2,.3,1) both", filter: "drop-shadow(0 8px 18px rgba(0,0,0,0.6))" }}
      />
    </div>
  );
}
