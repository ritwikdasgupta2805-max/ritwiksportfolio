"use client";
import { useEffect, useRef } from "react";
import type { KageManager } from "@/game/KageManager";

/**
 * Touch zones: the left half slashes, the right half jumps, and a button at the
 * bottom centre is held to sprint. Each is its own element, so thumbs work at once
 * (hold sprint with one thumb, jump with the other).
 */
export default function Controls({ manager, showHints, canThrow, knives }: { manager: KageManager; showHints: boolean; canThrow: boolean; knives: number }) {
  const throwRef = useRef<HTMLDivElement>(null);
  const slashRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLDivElement>(null);
  const sprintRef = useRef<HTMLDivElement>(null);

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
    const tEl = throwRef.current;
    const tBtn = tEl?.querySelector<HTMLElement>(".ctl-btn");
    const tDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      manager.press("throw");
      tBtn?.setAttribute("data-down", "1");
    };
    const tUp = () => tBtn?.removeAttribute("data-down");
    tEl?.addEventListener("pointerdown", tDown);
    tEl?.addEventListener("pointerup", tUp);
    tEl?.addEventListener("pointercancel", tUp);
    tEl?.addEventListener("pointerleave", tUp);

    // sprint: held. Pointer capture keeps it held even if the thumb slides off.
    const el = sprintRef.current;
    const btn = el?.querySelector<HTMLElement>(".ctl-btn");
    const held = new Set<number>();
    const sync = () => {
      manager.setSprint(held.size > 0);
      if (held.size) btn?.setAttribute("data-down", "1");
      else btn?.removeAttribute("data-down");
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      held.add(e.pointerId);
      try {
        el?.setPointerCapture(e.pointerId);
      } catch {
        /* not supported */
      }
      sync();
    };
    const up = (e: PointerEvent) => {
      held.delete(e.pointerId);
      sync();
    };
    const block = (e: Event) => e.preventDefault();
    el?.addEventListener("pointerdown", down);
    el?.addEventListener("pointerup", up);
    el?.addEventListener("pointercancel", up);
    el?.addEventListener("lostpointercapture", up);
    el?.addEventListener("touchstart", block, { passive: false });
    el?.addEventListener("contextmenu", block);
    return () => {
      a();
      b();
      tEl?.removeEventListener("pointerdown", tDown);
      tEl?.removeEventListener("pointerup", tUp);
      tEl?.removeEventListener("pointercancel", tUp);
      tEl?.removeEventListener("pointerleave", tUp);
      el?.removeEventListener("pointerdown", down);
      el?.removeEventListener("pointerup", up);
      el?.removeEventListener("pointercancel", up);
      el?.removeEventListener("lostpointercapture", up);
      el?.removeEventListener("touchstart", block);
      el?.removeEventListener("contextmenu", block);
      manager.setSprint(false);
    };
  }, [manager, canThrow]);

  const pad = { paddingBottom: "max(22px, env(safe-area-inset-bottom))" };
  return (
    <div className="absolute inset-x-0 bottom-0 top-16 z-[5] flex">
      <div ref={slashRef} className="ctl relative flex flex-1 items-end justify-start px-5" style={pad} aria-label="Slash" role="button">
        <div className="ctl-btn grid h-[86px] w-[86px] place-items-center rounded-full text-paper">
          <span className="mt-1 font-brush text-[38px] leading-none text-vermilion">斬</span>
          <span className="ctl-label -mt-3">SLASH</span>
        </div>
        {showHints && <div className="hint absolute bottom-[132px] left-5 rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Tap left to slash</div>}
      </div>
      <div ref={sprintRef} className="ctl absolute bottom-0 left-1/2 z-[6] flex h-[150px] w-[118px] -translate-x-1/2 items-end justify-center" style={pad} aria-label="Hold to sprint" role="button">
        <div className="ctl-btn gold mb-2 grid h-[72px] w-[72px] place-items-center rounded-full text-paper">
          <span className="mt-1 font-brush text-[30px] leading-none text-gold">駆</span>
          <span className="ctl-label -mt-2.5 !tracking-[0.12em]">SPRINT</span>
        </div>
        {showHints && <div className="hint absolute bottom-[150px] whitespace-nowrap rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Hold to sprint</div>}
      </div>
      {canThrow && (
        <div ref={throwRef} className="ctl absolute left-[118px] z-[6] grid h-[72px] w-[72px] place-items-center" style={{ bottom: "calc(max(22px, env(safe-area-inset-bottom)) + 70px)" }} aria-label="Throw knife" role="button">
          <div className={`ctl-btn grid h-[60px] w-[60px] place-items-center rounded-full text-paper ${knives ? "" : "opacity-45"}`}>
            <span className="mt-0.5 font-brush text-[24px] leading-none text-paper">投</span>
            <span className="ctl-label -mt-2 !text-[8px]">THROW {knives}</span>
          </div>
        </div>
      )}
      <div ref={jumpRef} className="ctl relative flex flex-1 items-end justify-end px-5" style={pad} aria-label="Jump" role="button">
        <div className="ctl-btn grid h-[86px] w-[86px] place-items-center rounded-full text-paper">
          <span className="mt-1 font-brush text-[38px] leading-none text-gold">跳</span>
          <span className="ctl-label -mt-3">JUMP</span>
        </div>
        {showHints && <div className="hint absolute bottom-[132px] right-5 rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Tap right to jump</div>}
      </div>
    </div>
  );
}
