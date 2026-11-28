"use client";
import { useEffect, useRef } from "react";
import type { CompleteStats } from "@/game/KageManager";
import { BOSSES, levelDef, type BossId } from "@/game/sim/campaign";

interface Props {
  stats: CompleteStats;
  won: BossId;
  next: BossId;
  round: number;
  rounds: number;
  onNext: () => void;
  onMap: () => void;
}

const ROMAN = ["I", "II", "III", "IV"];

/** One duel of a boss level won: catch your breath, then face the next one when ready. */
export default function RoundBreak({ stats, won, next, round, rounds, onNext, onMap }: Props) {
  const lvl = levelDef(stats.level);
  const armed = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => (armed.current = true), 500);
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Enter" || e.code === "Space") && armed.current) {
        e.preventDefault();
        e.stopPropagation();
        onNext();
      } else if (e.code === "Escape") onMap();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [onNext, onMap]);
  const w = BOSSES[won], n = BOSSES[next];
  return (
    <div className="fade-in absolute inset-0 z-30 flex overflow-y-auto bg-ink/55 px-5 py-3" style={{ touchAction: "pan-y" }}>
      <div className="rise-in comic-panel m-auto w-full max-w-sm p-5 text-center text-ink [@media(max-height:500px)]:p-3">
        <div className="flex items-center justify-center gap-3">
          <span className="seal stamp grid h-10 w-10 place-items-center font-brush text-2xl">勝</span>
          <div className="text-left">
            <div className="text-[11px] font-extrabold tracking-[0.3em] text-ink/55">LEVEL {lvl.n} · DUEL {ROMAN[round - 1]} OF {rounds}</div>
            <div className="text-[15px] font-bold text-ink/80">{w.name} defeated</div>
          </div>
        </div>
        <div className="tabular plates mt-2 font-comic text-5xl leading-none [@media(max-height:500px)]:text-4xl">{stats.score.toLocaleString()}</div>
        <div className="mt-1 text-xs font-bold tracking-[0.2em] text-ink/55">SCORE SO FAR</div>
        <div className="mt-3 rounded-xl bg-ink p-3 text-left text-paper">
          <div className="text-[10px] font-extrabold tracking-[0.3em] text-gold">NEXT · DUEL {ROMAN[round]}</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="whitespace-nowrap font-brush text-xl text-vermilion">{n.kanji}</span>
            <span className="font-comic text-2xl leading-none">{n.name.toUpperCase()}</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-paper/70">{n.epithet}</div>
          <div className="mt-1 text-[11px] font-medium text-paper/50">Take a breath. Your lives and weapon carry over.</div>
        </div>
        <button onClick={onNext} className="btn-ink mt-4 flex h-14 w-full items-center justify-center text-lg font-extrabold tracking-[0.2em]" autoFocus>NEXT DUEL</button>
        <button onClick={onMap} className="mt-1 h-11 w-full btn-ink-2 text-xs font-extrabold tracking-[0.2em]">CAMPAIGN MAP</button>
      </div>
    </div>
  );
}
