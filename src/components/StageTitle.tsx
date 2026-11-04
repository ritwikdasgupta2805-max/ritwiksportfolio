"use client";
import { useEffect } from "react";

const ROMAN = ["I", "II", "III", "IV", "V"];

/** A level / world introduction as a comic panel that slams in, holds, and peels away. */
export default function StageTitle({ stage, name, kanji, loop, label, onDone }: { stage: number; name: string; kanji: string; loop: number; label?: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="stage-title pointer-events-none absolute inset-x-0 top-[15%] z-20 flex justify-center px-6">
      <div className="panel-slam relative" style={{ transform: "rotate(-2deg)" }}>
        <div className="caption-box absolute -left-3 -top-4 z-10 font-comic text-[15px] tracking-[0.12em]">{label ?? (loop > 0 ? "THE JOURNEY CONTINUES" : `STAGE ${ROMAN[stage % 5]}`)}</div>
        <div className="halftone-hot relative border-[3px] border-ink px-8 pb-3 pt-4 shadow-[6px_6px_0_#0a0b10]">
          <div className="flex items-end gap-4">
            <span className="font-brush text-[46px] leading-none text-ink/85">{kanji}</span>
            <span className="plates font-comic text-[clamp(30px,7vw,46px)] leading-none text-paper" style={{ WebkitTextStroke: "1.5px #0a0b10" }}>
              {name.toUpperCase()}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
