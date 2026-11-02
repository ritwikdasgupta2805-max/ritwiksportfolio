"use client";
import { useEffect, useRef } from "react";
import type { KageManager } from "@/game/KageManager";

/**
 * Two touch zones: the left half slashes, the right half jumps. Each zone is its
 * own element, so both thumbs work at once. The visible buttons sit in the lower
 * corners; the whole half reacts so a thumb never misses.
 */
export default function Controls({ manager, showHints }: { manager: KageManager; showHints: boolean }) {
  const slashRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bind = (el: HTMLDivElement | null, action: "jump" | "slash") => {
      if (!el) return () => {};
      const btn = el.querySelector<HTMLElement>(".ctl-btn");
      let downs = 0;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        manager.press(action);
        downs++;
        btn?.setAttribute("data-down", "1");
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        downs = Math.max(0, downs - 1);
        if (!downs) btn?.removeAttribute("data-down");
      };
      const block = (e: Event) => e.preventDefault();
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("pointerleave", up);
      el.addEventListener("touchstart", block, { passive: false });
      el.addEventListener("contextmenu", block);
      return () => {
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", up);
        el.removeEventListener("pointerleave", up);
        el.removeEventListener("touchstart", block);
        el.removeEventListener("contextmenu", block);
      };
    };
    const a = bind(slashRef.current, "slash");
    const b = bind(jumpRef.current, "jump");
    return () => {
      a();
      b();
    };
  }, [manager]);

  const pad = { paddingBottom: "max(22px, env(safe-area-inset-bottom))" };
  return (
    <div className="absolute inset-x-0 bottom-0 top-16 z-[5] flex">
      <div ref={slashRef} className="ctl relative flex flex-1 items-end justify-start px-5" style={pad} aria-label="Slash" role="button">
        <div className="ctl-btn grid h-[88px] w-[88px] place-items-center rounded-full border border-paper/30 bg-ink/45 text-paper backdrop-blur-[2px]">
          <span className="font-brush text-4xl leading-none text-vermilion">斬</span>
          <span className="-mt-3 text-[10px] font-extrabold tracking-[0.2em]">SLASH</span>
        </div>
        {showHints && <div className="hint absolute bottom-[132px] left-5 rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Tap left to slash</div>}
      </div>
      <div ref={jumpRef} className="ctl relative flex flex-1 items-end justify-end px-5" style={pad} aria-label="Jump" role="button">
        <div className="ctl-btn grid h-[88px] w-[88px] place-items-center rounded-full border border-paper/30 bg-ink/45 text-paper backdrop-blur-[2px]">
          <span className="font-brush text-4xl leading-none text-gold">跳</span>
          <span className="-mt-3 text-[10px] font-extrabold tracking-[0.2em]">JUMP</span>
        </div>
        {showHints && <div className="hint absolute bottom-[132px] right-5 rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Tap right to jump</div>}
      </div>
    </div>
  );
}
