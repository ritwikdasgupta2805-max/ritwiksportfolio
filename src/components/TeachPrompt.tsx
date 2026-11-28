"use client";
import { useEffect, useState } from "react";

/**
 * The first run's lesson. The world has stopped at the first foe (or the first jump): the screen dims except
 * around the button to press, rings pulse out of it, and a label above says what it does. The game waits for
 * that tap (the button, or anywhere on its half of the screen). Nothing here takes the touch: it goes straight
 * through to the controls beneath.
 */
export default function TeachPrompt({ what }: { what: "jump" | "slash" }) {
  const [keys, setKeys] = useState(false);
  const [at, setAt] = useState<{ x: number; y: number; r: number } | null>(null);
  useEffect(() => {
    setKeys(!window.matchMedia("(pointer: coarse)").matches);
    const find = () => {
      const zone = document.querySelector(`[aria-label="${what === "jump" ? "Jump" : "Slash"}"]`);
      const btn = zone?.querySelector(".ctl-btn") ?? zone;
      const r = btn?.getBoundingClientRect();
      if (r && r.width) setAt({ x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 });
    };
    find();
    window.addEventListener("resize", find);
    return () => window.removeEventListener("resize", find);
  }, [what]);
  if (!at) return null;
  const right = what === "jump";
  const hole = at.r + 22;
  return (
    <div className="fade-in pointer-events-none absolute inset-0 z-[8]" aria-live="assertive">
      {/* everything dimmed but the button */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(circle at ${at.x}px ${at.y}px, transparent ${hole}px, rgba(10,9,14,0.62) ${hole + 26}px)` }} />
      {/* rings going out from it */}
      <span className="teach-ring absolute rounded-full ring-[3px] ring-vermilion/90" style={{ left: at.x - at.r - 10, top: at.y - at.r - 10, width: (at.r + 10) * 2, height: (at.r + 10) * 2 }} />
      <span className="teach-ring absolute rounded-full ring-[3px] ring-vermilion/60" style={{ left: at.x - at.r - 10, top: at.y - at.r - 10, width: (at.r + 10) * 2, height: (at.r + 10) * 2, animationDelay: "0.6s" }} />
      {/* what it does, just above it */}
      <div className="absolute flex flex-col" style={{ bottom: window.innerHeight - at.y + at.r + 28, ...(right ? { right: window.innerWidth - at.x - at.r - 6, alignItems: "flex-end" } : { left: at.x - at.r - 6, alignItems: "flex-start" }) }}>
        {/* the app's own card: dark, a hairline ring, its kanji in red brush, the title in the comic face */}
        <div className="rise-in flex items-center gap-3 rounded-2xl bg-[#0d0c12] py-2.5 pl-3 pr-4 text-paper shadow-[0_14px_40px_rgba(0,0,0,0.6)] ring-1 ring-paper/15">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#1a1016] font-brush text-[24px] leading-none text-vermilion ring-2 ring-vermilion/70">{right ? "跳" : "斬"}</span>
          <span className="min-w-0">
            <span className="block font-comic text-[21px] leading-none">{right ? "TAP TO JUMP" : "TAP TO SLASH"}</span>
            <span className="mt-1 block text-[12px] font-semibold leading-snug text-paper/65">{right ? "Leap over what's in the way" : "Cut him down before he strikes"}</span>
            {keys && <span className="mt-0.5 block text-[10.5px] font-bold uppercase tracking-[0.16em] text-paper/45">or press {right ? "Space" : "X"}</span>}
          </span>
        </div>
        {/* its tail, pointing down at the button */}
        <span className="block h-0 w-0 border-x-[9px] border-t-[10px] border-x-transparent border-t-[#0d0c12]" style={{ margin: right ? "0 30px 0 0" : "0 0 0 30px" }} />
      </div>
    </div>
  );
}
