"use client";
import { useEffect } from "react";

const ROMAN = ["I", "II", "III", "IV", "V"];

/** A brush stroke sweeps in, the kanji lands, the stage name settles, then it all fades. */
export default function StageTitle({ stage, name, kanji, loop, label, onDone }: { stage: number; name: string; kanji: string; loop: number; label?: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="stage-title pointer-events-none absolute inset-x-0 top-[17%] z-20 flex justify-center">
      <div className="relative flex flex-col items-center px-10 py-3">
        <div className="stage-stroke absolute inset-x-0 top-1/2 h-[74%] -translate-y-1/2 bg-ink/85" style={{ clipPath: "polygon(2% 18%, 12% 6%, 40% 10%, 70% 2%, 96% 12%, 100% 46%, 97% 86%, 70% 96%, 38% 90%, 8% 98%, 0% 70%)" }} />
        <div className="kanji-in relative font-brush text-[50px] leading-none text-paper">{kanji}</div>
        <div className="relative mt-1 text-[9.5px] font-bold tracking-[0.4em] text-paper/60">{label ?? (loop > 0 ? "THE JOURNEY CONTINUES" : `STAGE ${ROMAN[stage % 5]}`)}</div>
        <div className="relative mt-0.5 text-[13px] font-extrabold tracking-[0.42em] text-paper">
          {name.toUpperCase()}
        </div>
      </div>
    </div>
  );
}
