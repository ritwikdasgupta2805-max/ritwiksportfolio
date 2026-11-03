"use client";
import { useEffect } from "react";
import type { SaveData } from "@/lib/save";
import { SoundIcon } from "./Icons";

interface Props {
  save: SaveData;
  muted: boolean;
  onPlay: () => void;
  onCampaign: () => void;
  onToggleSound: () => void;
}

/** The opening frame: the samurai waits on the road, the world breathes behind the title. */
export default function HomeOverlay({ save, muted, onPlay, onCampaign, onToggleSound }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        onCampaign();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onCampaign]);

  return (
    <div className="absolute inset-0 flex flex-col items-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(22px, env(safe-area-inset-bottom))" }}>
      <div className="flex w-full max-w-xl justify-end px-4">
        <button className="grid h-11 w-11 place-items-center rounded-full bg-ink/55 text-paper" onClick={onToggleSound} aria-label={muted ? "Turn sound on" : "Turn sound off"}>
          <SoundIcon off={muted} />
        </button>
      </div>

      <div className="mt-[4vh] flex flex-col items-center text-center [@media(max-height:500px)]:mt-0">
        <div className="relative">
          <h1 className="wordmark-in font-display text-[clamp(64px,19vw,132px)] font-extrabold leading-none tracking-[0.12em] text-ink [@media(max-height:500px)]:text-[84px]" style={{ textShadow: "0 0 24px rgba(243,234,216,0.55)" }}>
            KAGE
          </h1>
          <div className="stamp seal absolute -right-3 -top-2 grid h-12 w-12 place-items-center font-brush text-3xl" style={{ animationDelay: "0.9s" }} aria-hidden>
            影
          </div>
        </div>
        <p className="rise-in mt-2 font-display text-[15px] font-bold tracking-[0.3em] text-ink/80 shadow-paper" style={{ animationDelay: "0.6s" }}>
          THE SHADOW RUNS ALONE
        </p>
      </div>

      <div className="flex-1" />

      <div className="rise-in flex w-full max-w-sm flex-col items-center px-6 [@media(max-height:500px)]:max-w-2xl" style={{ animationDelay: "0.8s" }}>
        <div className="flex w-full flex-col [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:items-stretch [@media(max-height:500px)]:gap-2">
        <button onClick={onCampaign} className="btn-ink flex h-16 w-full flex-col items-center justify-center text-2xl font-extrabold tracking-[0.25em]">
          <span className="flex items-center gap-3"><span className="font-brush text-3xl text-vermilion">道</span> CAMPAIGN</span>
          <span className="-mt-1 text-[10px] font-bold tracking-[0.22em] text-paper/60">{save.campaign.cleared ? `${save.campaign.cleared} / 15 CLEARED · CONTINUE` : "15 LEVELS · 10 BOSSES"}</span>
        </button>
        <button onClick={onPlay} className="btn-paper mt-2 flex h-11 w-full items-center [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:h-16 justify-center gap-2 text-[15px] font-extrabold tracking-[0.25em]">
          <span className="font-brush text-xl text-vermilion">走</span> ENDLESS JOURNEY
        </button>
        </div>
        <div className="mt-3 grid w-full grid-cols-2 gap-2 text-center [@media(max-height:500px)]:mt-2">
          <div className="rounded-lg bg-ink/60 px-3 py-2">
            <div className="text-[11px] font-bold tracking-[0.2em] text-paper/60">BEST SCORE</div>
            <div className="tabular text-xl font-extrabold text-paper">{save.bestScore.toLocaleString()}</div>
          </div>
          <div className="rounded-lg bg-ink/60 px-3 py-2">
            <div className="text-[11px] font-bold tracking-[0.2em] text-paper/60">BEST DISTANCE</div>
            <div className="tabular text-xl font-extrabold text-paper">{save.bestDistance.toLocaleString()} m</div>
          </div>
        </div>
        <p className="mt-3 rounded-lg bg-ink/60 px-4 py-2 text-center text-[13px] font-bold leading-relaxed text-paper/85 [@media(max-height:500px)]:hidden">
          Left <span className="font-brush text-vermilion">斬</span> slash · Right <span className="font-brush text-gold">跳</span> jump · Hold <span className="font-brush text-gold">駆</span> to sprint
          <span className="block text-[11px] font-medium text-paper/70">One secondary weapon: 3 uses, then 15 s to recharge · 3 lives per level</span>
          <span className="block text-[11px] font-medium text-paper/55">Keyboard: X slash · C throw · Space jump · hold Shift sprint · P pause</span>
        </p>
      </div>
    </div>
  );
}
