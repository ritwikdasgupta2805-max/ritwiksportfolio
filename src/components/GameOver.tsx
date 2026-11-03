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
  boss: "Finished in the duel",
};

interface Props {
  stats: OverStats;
  newBest: boolean;
  prevBest: number;
  save: SaveData;
  onRestart: () => void;
  onContinue: () => void;
  onHome: () => void;
  /** campaign: back to the map instead of home */
  homeLabel?: string;
}

/** A fall: continue from the last milestone while lives remain, otherwise the journey ends. */
export default function GameOver({ stats, newBest, prevBest, save, onRestart, onContinue, onHome, homeLabel = "HOME" }: Props) {
  const campaign = stats.level > 0;
  const canContinue = stats.livesLeft > 0;
  const resume = stageAt(stats.checkpointStage);
  const armed = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => (armed.current = true), 250);
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && armed.current) {
        e.preventDefault();
        e.stopPropagation();
        if (canContinue) onContinue();
        else onRestart();
      } else if (e.code === "Escape") onHome();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [onRestart, onContinue, onHome, canContinue]);

  const st = stageAt(stats.stage);
  const cells = [
    ["Distance", `${stats.distance.toLocaleString()} m`],
    ["Enemies defeated", stats.kills.toLocaleString()],
    ["Best combo", `${stats.bestCombo}`],
    campaign ? ["Score", stats.score.toLocaleString()] : ["Stages cleared", `${stats.stagesCleared}`],
  ];
  return (
    <div className="fade-in absolute inset-0 z-30 flex overflow-y-auto bg-ink/55 px-5 py-3" style={{ paddingTop: "max(12px, env(safe-area-inset-top))", paddingBottom: "max(12px, env(safe-area-inset-bottom))", touchAction: "pan-y" }}>
      <div className="rise-in m-auto w-full max-w-sm rounded-2xl bg-paper p-5 text-center text-ink shadow-2xl [@media(max-height:500px)]:max-w-xl [@media(max-height:500px)]:p-3">
        <div className="flex items-center justify-center gap-3">
          <span className="seal grid h-10 w-10 place-items-center font-brush text-2xl">{canContinue ? "倒" : "終"}</span>
          <div className="text-left">
            <div className="text-[11px] font-extrabold tracking-[0.3em] text-ink/55">{campaign ? `LEVEL ${stats.level}` : st.name.toUpperCase()}</div>
            <div className="text-[15px] font-bold text-ink/80">{CAUSE[stats.cause] ?? "Fallen"}</div>
          </div>
        </div>
        {newBest && !campaign && <div className="stamp mx-auto mt-4 w-fit rounded bg-vermilion px-3 py-1 text-xs font-extrabold tracking-[0.3em] text-paper">NEW BEST</div>}
        <div className="tabular mt-3 font-display text-6xl font-extrabold leading-none [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-5xl">{stats.score.toLocaleString()}</div>
        <div className="mt-1 text-xs font-bold tracking-[0.2em] text-ink/55">
          {campaign ? `LEVEL BEST ${(save.campaign.levelBest[stats.level] ?? 0).toLocaleString()}` : newBest ? (prevBest > 0 ? `PREVIOUS BEST ${prevBest.toLocaleString()}` : "YOUR FIRST RECORD") : `BEST ${save.bestScore.toLocaleString()}`}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 text-left [@media(max-height:500px)]:mt-2 [@media(max-height:500px)]:grid-cols-4">
          {cells.map(([k, v]) => (
            <div key={k} className="rounded-lg bg-ink/[0.06] px-3 py-2">
              <div className="tabular text-xl font-extrabold">{v}</div>
              <div className="text-[11px] font-bold text-ink/60">{k}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-center gap-2" aria-label={`${stats.livesLeft} lives left`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={`font-brush text-2xl leading-none ${i < stats.livesLeft ? "text-vermilion" : "text-ink/20"}`}>命</span>
          ))}
          <span className="ml-1 text-[11px] font-extrabold tracking-[0.2em] text-ink/60">{canContinue ? `${stats.livesLeft} ${stats.livesLeft === 1 ? "LIFE" : "LIVES"} LEFT` : "NO LIVES LEFT"}</span>
        </div>
        {canContinue ? (
          <>
            <button onClick={onContinue} className="btn-ink mt-3 flex h-14 w-full flex-col items-center justify-center text-lg font-extrabold tracking-[0.2em]" autoFocus>
              <span className="flex items-center gap-2"><span className="font-brush text-2xl text-vermilion">続</span> CONTINUE</span>
              <span className="-mt-0.5 text-[10px] font-bold tracking-[0.2em] text-paper/60">FROM {(campaign ? stats.resumeLabel : resume.name).toUpperCase()}</span>
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={onRestart} className="h-11 rounded-lg text-xs font-extrabold tracking-[0.2em] text-ink/70">{campaign ? "RESTART LEVEL" : "NEW JOURNEY"}</button>
              <button onClick={onHome} className="h-11 rounded-lg text-xs font-extrabold tracking-[0.2em] text-ink/70">{homeLabel}</button>
            </div>
          </>
        ) : (
          <>
            <button onClick={onRestart} className="btn-ink mt-3 flex h-14 w-full items-center justify-center gap-2 text-xl font-extrabold tracking-[0.2em]" autoFocus>
              <span className="font-brush text-2xl text-vermilion">再</span> {campaign ? "RETRY LEVEL" : "NEW JOURNEY"}
            </button>
            <button onClick={onHome} className="mt-2 h-11 w-full rounded-lg text-sm font-extrabold tracking-[0.25em] text-ink/70">
              {homeLabel}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
