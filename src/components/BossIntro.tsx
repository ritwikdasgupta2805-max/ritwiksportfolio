"use client";
import { useEffect } from "react";
import { BOSSES, type BossId } from "@/game/sim/campaign";

/** A boss enters: the scene frames a close-up panel; this is its name caption. */
export default function BossIntro({ id, order, onDone }: { id: BossId; order: number; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  const b = BOSSES[id];
  return (
    <div className="stage-title pointer-events-none absolute left-[6%] top-[24%] z-20 max-w-[46%]">
      <div className="panel-slam" style={{ transform: "rotate(-3deg)" }}>
        <div className="caption-box mb-[-6px] ml-2 inline-block font-comic text-[14px] tracking-[0.14em]">DUEL {order === 0 ? "I" : "II"}</div>
        <div className="border-[3px] border-ink bg-[#14081e] px-5 py-3 shadow-[6px_6px_0_#ff2a8a]">
          <div className="font-brush text-[34px] leading-none text-[#ff4a6a]">{b.kanji}</div>
          <div className="plates font-comic text-[clamp(26px,6vw,40px)] leading-none text-paper">{b.name.toUpperCase()}</div>
          <div className="mt-1 font-comic text-[13px] tracking-[0.1em] text-[#2ae6ff]">{b.epithet.toUpperCase()}</div>
        </div>
      </div>
    </div>
  );
}
