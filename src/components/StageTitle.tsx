"use client";
import { useEffect } from "react";

const ROMAN = ["I", "II", "III", "IV", "V"];

/**
 * A level / world introduction: a cinematic title band across the screen (dark, fading out at both ends, a thin
 * red rule above and below), centred: the small label, the name in Titan One on one line, its kanji in red brush.
 * It sits below the HUD, rises in, holds, and fades away.
 */
export default function StageTitle({ stage, name, kanji, loop, label, onDone }: { stage: number; name: string; kanji: string; loop: number; label?: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  const tag = label ?? (loop > 0 ? "THE JOURNEY CONTINUES" : `STAGE ${ROMAN[stage % 5]}`);
  return (
    <div className="stage-title pointer-events-none absolute inset-x-0 top-[27%] z-20">
      <div className="band-bg rise-in relative py-5 text-center">
        <span className="absolute inset-x-[12%] top-0 h-px bg-gradient-to-r from-transparent via-vermilion to-transparent" aria-hidden />
        <span className="absolute inset-x-[12%] bottom-0 h-px bg-gradient-to-r from-transparent via-vermilion to-transparent" aria-hidden />
        <div className="flex items-center justify-center gap-3 band-sub text-[11px] font-bold tracking-[0.34em]">
          <span className="band-rule h-px w-6" />
          <span className="pl-[0.34em]">{tag}</span>
          <span className="band-rule h-px w-6" />
        </div>
        {/* one line, centred, never wider than the screen (a long name gets a smaller size) */}
        <div className="mt-2 whitespace-nowrap px-4 text-center band-word font-comic leading-none" style={{ fontSize: `min(clamp(26px, 8.6vw, 40px), calc(86vw / ${Math.max(1, name.length) * 0.66}))` }}>
          {name.toUpperCase()}
        </div>
        <div className="mt-2 font-brush text-[clamp(18px,5vw,24px)] leading-none tracking-[0.3em] text-vermilion">{kanji}</div>
      </div>
    </div>
  );
}
