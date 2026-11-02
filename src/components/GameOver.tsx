"use client";
import { useEffect, useRef } from "react";
import type { OverStats } from "@/game/KageManager";
import { stageAt } from "@/game/sim/config";
import type { SaveData } from "@/lib/save";

const CAUSE: Record<string, string> = {
  cut: "Cut down by a swordsman",
  knife: "Struck by a thrown knife",
  star: "Caught by a shuriken",
  contact: "Ran into an enemy's blade",
  rock: "Tripped on the path",
  wall: "Crashed into the cliff",
  fall: "Lost to the abyss",
};

interface Props {
  stats: OverStats;
  newBest: boolean;
  prevBest: number;
  save: SaveData;
  onRestart: () => void;
  onHome: () => void;
}

export default function GameOver({ stats, newBest, prevBest, save, onRestart, onHome }: Props) {
  const armed = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => (armed.current = true), 250);
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && armed.current) {
        e.preventDefault();
        e.stopPropagation();
        onRestart();
      } else if (e.code === "Escape") onHome();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [onRestart, onHome]);

  const st = stageAt(stats.stage);
  const cells = [
    ["Distance", `${stats.distance.toLocaleString()} m`],
    ["Enemies defeated", stats.kills.toLocaleString()],
    ["Best combo", `${stats.bestCombo}`],
    ["Stages cleared", `${stats.stagesCleared}`],
  ];
  return (
    <div className="fade-in absolute inset-0 z-30 flex items-center justify-center bg-ink/55 px-5" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="rise-in w-full max-w-sm rounded-2xl bg-paper p-5 text-center text-ink shadow-2xl">
        <div className="flex items-center justify-center gap-3">
          <span className="seal grid h-10 w-10 place-items-center font-brush text-2xl">終</span>
          <div className="text-left">
            <div className="text-[11px] font-extrabold tracking-[0.3em] text-ink/55">{st.name.toUpperCase()}</div>
            <div className="text-[15px] font-bold text-ink/80">{CAUSE[stats.cause] ?? "Fallen"}</div>
          </div>
        </div>
        {newBest && <div className="stamp mx-auto mt-4 w-fit rounded bg-vermilion px-3 py-1 text-xs font-extrabold tracking-[0.3em] text-paper">NEW BEST</div>}
        <div className="tabular mt-3 font-display text-6xl font-extrabold leading-none">{stats.score.toLocaleString()}</div>
        <div className="mt-1 text-xs font-bold tracking-[0.2em] text-ink/55">
          {newBest ? (prevBest > 0 ? `PREVIOUS BEST ${prevBest.toLocaleString()}` : "YOUR FIRST RECORD") : `BEST ${save.bestScore.toLocaleString()}`}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 text-left">
          {cells.map(([k, v]) => (
            <div key={k} className="rounded-lg bg-ink/[0.06] px-3 py-2">
              <div className="tabular text-xl font-extrabold">{v}</div>
              <div className="text-[11px] font-bold text-ink/60">{k}</div>
            </div>
          ))}
        </div>
        <button onClick={onRestart} className="btn-ink mt-5 flex h-14 w-full items-center justify-center gap-2 text-xl font-extrabold tracking-[0.25em]" autoFocus>
          <span className="font-brush text-2xl text-vermilion">再</span> RESTART
        </button>
        <button onClick={onHome} className="mt-2 h-11 w-full rounded-lg text-sm font-extrabold tracking-[0.25em] text-ink/70">
          HOME
        </button>
      </div>
    </div>
  );
}
