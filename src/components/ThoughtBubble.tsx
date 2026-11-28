"use client";
import { useEffect, useRef, useState } from "react";
import type { KageManager } from "@/game/KageManager";

/** Thought art (1774×887), each with its own tail of small bubbles ending at its lower left. */
export const THOUGHTS: Record<string, { src: string; tail: { x: number; y: number }; noTrail?: boolean }> = {
  vengeance: { src: "art/thought-vengeance.webp", tail: { x: 335 / 1774, y: 848 / 887 } },
  kill: { src: "art/thought-kill.webp", tail: { x: 0.2, y: 0.9 }, noTrail: true },
  miss: { src: "art/thought-miss.webp", tail: { x: 228 / 1774, y: 848 / 887 } },
  // no tail: the cloud simply appears and fades (it grows out of its lower-left edge)
  sister: { src: "art/thought-sister.webp", tail: { x: 262 / 1774, y: 672 / 887 }, noTrail: true },
  // Level 2: torn-paper memory panels and narration
  sky: { src: "art/memory-sky.webp", tail: { x: 0.2, y: 0.9 }, noTrail: true },
  text1: { src: "art/memory-text1.webp", tail: { x: 0.2, y: 0.9 }, noTrail: true },
  festival: { src: "art/memory-festival.webp", tail: { x: 0.2, y: 0.9 }, noTrail: true },
  text2: { src: "art/memory-text2.webp", tail: { x: 0.2, y: 0.9 }, noTrail: true },
  text3: { src: "art/memory-text3.webp", tail: { x: 0.2, y: 0.9 }, noTrail: true },
  why: { src: "art/memory-why.webp", tail: { x: 0.2, y: 0.9 }, noTrail: true },
};
export type ThoughtId = "vengeance" | "kill" | "miss" | "sister" | "sky" | "text1" | "festival" | "text2" | "text3" | "why";
const ASPECT = 1774 / 887;

if (typeof window !== "undefined") for (const t of Object.values(THOUGHTS)) new Image().src = t.src;

/**
 * KAGE's thought, rising out of his head: a trail of small bubbles from the samurai up
 * to the illustrated thought cloud, which sits in the sky at the top of the screen,
 * clear of the running lane and the HUD. Follows him every frame; gone after three seconds.
 */
export default function ThoughtBubble({ manager, id, life: LIFE, onDone }: { manager: KageManager; id: ThoughtId; life: number; onDone: () => void }) {
  const { src: SRC, tail: TAIL, noTrail } = THOUGHTS[id];
  const [, tick] = useState(0);
  const head = useRef<{ x: number; y: number } | null>(null);
  const t0 = useRef(performance.now());
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      head.current = manager.heroScreen();
      tick((v) => (v + 1) % 1e6);
      if (performance.now() - t0.current >= LIFE) return done.current();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [manager, LIFE]);

  const h = head.current;
  if (!h || typeof window === "undefined") return null;
  const vw = window.innerWidth, vh = window.innerHeight;
  const landscape = vw > vh;
  const age = performance.now() - t0.current;
  // the cloud: as large as the sky allows, its tail pointing back down at him
  const bw = Math.min(landscape ? vh * 0.46 * ASPECT : vw * 0.94, 620);
  const bh = bw / ASPECT;
  const hudBottom = landscape ? 0 : 118;
  // pinned to the top of the screen (the sky), clear of the HUD; the trail reaches down to him
  let top = hudBottom + 6;
  let left = h.x + 14 - TAIL.x * bw;
  // in landscape the HUD sits top-left: keep the cloud to its right
  if (landscape) left = Math.max(left, vw * 0.27);
  left = Math.min(Math.max(left, 6), vw - bw - 6);
  top = Math.max(top, 6);
  const tip = { x: left + TAIL.x * bw, y: top + TAIL.y * bh };
  // the trail from his head to the cloud's own tail, smallest nearest him
  const start = { x: h.x + 8, y: h.y - 18 };
  const dist = Math.hypot(tip.x - start.x, tip.y - start.y);
  const n = noTrail ? 0 : Math.max(0, Math.min(6, Math.floor(dist / 30)));
  const dots = Array.from({ length: n }, (_, i) => {
    const k = (i + 0.6) / (n + 0.4);
    // the art's own tail shrinks towards him; the trail keeps shrinking down to his head
    const tailR = (20 / 1774) * bw;
    return { x: start.x + (tip.x - start.x) * k, y: start.y + (tip.y - start.y) * k, r: Math.max(1.6, tailR * (0.35 + 0.6 * ((i + 1) / (n + 1)))), at: i * 70 };
  });
  const popAt = n * 70 + 40;
  const fade = age > LIFE - 260 ? Math.max(0, (LIFE - age) / 260) : 1;
  const pop = Math.min(1, Math.max(0, (age - popAt) / 220));
  const ease = 1 - Math.pow(1 - pop, 3);
  return (
    <div className="pointer-events-none absolute inset-0 z-[6]" style={{ opacity: fade }} aria-hidden>
      {dots.map((d, i) =>
        age >= d.at ? (
          <div key={i} className="absolute rounded-full" style={{ left: d.x - d.r, top: d.y - d.r, width: d.r * 2, height: d.r * 2, background: "#f6e6c8", boxShadow: "0 0 0 1.5px #0a0b10" }} />
        ) : null,
      )}
      <img
        src={SRC}
        alt=""
        draggable={false}
        className="absolute select-none"
        style={{
          left, top, width: bw, height: bh,
          transformOrigin: `${TAIL.x * 100}% ${TAIL.y * 100}%`,
          transform: `scale(${0.35 + 0.65 * ease}) rotate(${(1 - ease) * -6}deg)`,
          opacity: pop > 0 ? 1 : 0,
          filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.45))",
        }}
      />
    </div>
  );
}
