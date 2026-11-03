"use client";
import { useEffect, useRef } from "react";
import type { CompleteStats } from "@/game/KageManager";
import { ABILITIES, levelDef, weaponDef, worldDef, type AbilityId, type WeaponId } from "@/game/sim/campaign";
import WeaponIcon from "./WeaponIcon";

interface Props {
  stats: CompleteStats;
  gained: { weapon?: WeaponId; ability?: AbilityId; reward?: string };
  newBest: boolean;
  best: number;
  onNext: (() => void) | null;
  onReplay: () => void;
  onMap: () => void;
}

/** A level won: the tally, anything newly unlocked, and the road on. */
export default function LevelComplete({ stats, gained, newBest, best, onNext, onReplay, onMap }: Props) {
  const lvl = levelDef(stats.level);
  const armed = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => (armed.current = true), 400);
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Enter" || e.code === "Space") && armed.current) {
        e.preventDefault();
        e.stopPropagation();
        (onNext ?? onMap)();
      } else if (e.code === "Escape") onMap();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [onNext, onMap]);
  const mins = Math.floor(stats.time / 60), secs = Math.round(stats.time % 60);
  const cells = [
    ["Time", `${mins}:${String(secs).padStart(2, "0")}`],
    ["Enemies defeated", stats.kills.toLocaleString()],
    ["Best combo", `${stats.bestCombo}`],
    ["Distance", `${stats.distance.toLocaleString()} m`],
  ];
  const ability = gained.ability ? ABILITIES.find((a) => a.id === gained.ability) : null;
  return (
    <div className="fade-in absolute inset-0 z-30 flex overflow-y-auto bg-ink/55 px-5 py-3" style={{ touchAction: "pan-y" }}>
      <div className="rise-in m-auto w-full max-w-sm rounded-2xl bg-paper p-5 text-center text-ink shadow-2xl [@media(max-height:500px)]:max-w-xl [@media(max-height:500px)]:p-3">
        <div className="flex items-center justify-center gap-3">
          <span className="seal stamp grid h-10 w-10 place-items-center font-brush text-2xl">{lvl.kind === "boss" ? "勝" : "了"}</span>
          <div className="text-left">
            <div className="text-[11px] font-extrabold tracking-[0.3em] text-ink/55">LEVEL {lvl.n} · {(lvl.kind === "boss" ? lvl.title : worldDef(lvl.world).name).toUpperCase()}</div>
            <div className="text-[15px] font-bold text-ink/80">{lvl.kind === "boss" ? "Both duels won" : "The road is clear"}</div>
          </div>
        </div>
        {newBest && <div className="stamp mx-auto mt-3 w-fit rounded bg-vermilion px-3 py-1 text-xs font-extrabold tracking-[0.3em] text-paper">NEW BEST</div>}
        <div className="tabular mt-2 font-display text-5xl font-extrabold leading-none [@media(max-height:500px)]:text-4xl">{stats.score.toLocaleString()}</div>
        <div className="mt-1 text-xs font-bold tracking-[0.2em] text-ink/55">BEST {Math.max(best, stats.score).toLocaleString()}</div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-left [@media(max-height:500px)]:grid-cols-4">
          {cells.map(([k, v]) => (
            <div key={k} className="rounded-lg bg-ink/[0.06] px-3 py-1.5">
              <div className="tabular text-lg font-extrabold">{v}</div>
              <div className="text-[11px] font-bold text-ink/60">{k}</div>
            </div>
          ))}
        </div>
        {(gained.weapon || ability || gained.reward) && (
          <div className="stamp mt-3 rounded-xl bg-ink p-3 text-left text-paper" style={{ animationDelay: "0.4s" }}>
            <div className="text-[10px] font-extrabold tracking-[0.3em] text-gold">UNLOCKED</div>
            {gained.weapon && (
              <div className="mt-1 flex items-center gap-3">
                <WeaponIcon id={gained.weapon} size={36} />
                <div>
                  <div className="text-[14px] font-extrabold">{weaponDef(gained.weapon).name} <span className="font-brush text-vermilion">{weaponDef(gained.weapon).kanji}</span></div>
                  <div className="text-[11px] font-medium text-paper/70">{weaponDef(gained.weapon).speciality}</div>
                </div>
              </div>
            )}
            {ability && (
              <div className="mt-1 text-[13px] font-extrabold"><span className="font-brush text-gold">{ability.kanji}</span> {ability.name}</div>
            )}
            {gained.reward && <div className="mt-1 text-[13px] font-extrabold"><span className="font-brush text-gold">極</span> Weapon mastery</div>}
          </div>
        )}
        {onNext ? (
          <button onClick={onNext} className="btn-ink mt-4 flex h-14 w-full items-center justify-center gap-2 text-lg font-extrabold tracking-[0.2em]" autoFocus>
            <span className="font-brush text-2xl text-vermilion">進</span> NEXT · LEVEL {lvl.n + 1}
          </button>
        ) : (
          <div className="mt-4 rounded-lg bg-ink/[0.06] px-3 py-2 text-[12px] font-bold text-ink/65">
            {lvl.n < 15 ? `Level ${lvl.n + 1} is still being built. Your progress is saved.` : "The journey is complete."}
          </div>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button onClick={onReplay} className="h-11 rounded-lg text-xs font-extrabold tracking-[0.2em] text-ink/70">REPLAY</button>
          <button onClick={onMap} className="h-11 rounded-lg text-xs font-extrabold tracking-[0.2em] text-ink/70">CAMPAIGN MAP</button>
        </div>
      </div>
    </div>
  );
}
