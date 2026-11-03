"use client";
import { useEffect } from "react";
import { BOSSES, type BossId } from "@/game/sim/campaign";

/** A boss enters: name, title and temperament, struck across the screen like a seal. */
export default function BossIntro({ id, order, onDone }: { id: BossId; order: number; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  const b = BOSSES[id];
  return (
    <div className="stage-title pointer-events-none absolute inset-x-0 top-[22%] z-20 flex justify-center">
      <div className="relative flex flex-col items-center px-12 py-4">
        <div className="stage-stroke absolute inset-x-0 top-1/2 h-[80%] -translate-y-1/2 bg-[#5a0a10]/90" style={{ clipPath: "polygon(1% 22%, 14% 4%, 42% 12%, 72% 0%, 98% 14%, 100% 52%, 96% 88%, 68% 100%, 36% 90%, 6% 96%, 0% 66%)" }} />
        <div className="relative text-[10px] font-extrabold tracking-[0.45em] text-paper/70">DUEL {order === 0 ? "I" : "II"}</div>
        <div className="kanji-in relative font-brush text-[46px] leading-none text-paper">{b.kanji}</div>
        <div className="relative mt-1 text-[15px] font-extrabold tracking-[0.42em] text-paper">{b.name.toUpperCase()}</div>
        <div className="relative mt-0.5 text-[10px] font-bold tracking-[0.25em] text-paper/65">{b.epithet.toUpperCase()}</div>
      </div>
    </div>
  );
}
