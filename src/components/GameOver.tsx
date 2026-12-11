"use client";
import { audio } from "@/game/audio/AudioManager";
import { useEffect, useRef, useState } from "react";
import type { OverStats } from "@/game/KageManager";
import { stageAt } from "@/game/sim/config";
import type { SaveData } from "@/lib/save";
import { levelDef, worldDef } from "@/game/sim/campaign";
import { chapterArt } from "./chapterArt";
import RewardButton from "./RewardButton";
import StatPanel from "./StatPanel";

const KANJI_NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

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
  /** out of lives: an ad the player may choose to watch for more lives (as often as they like) */
  onSecondChance?: () => Promise<boolean>;
  /** how many lives that ad gives (three the first time, one after) */
  adLives?: number;
  /** campaign: back to the map instead of home */
  homeLabel?: string;
}

/** A fall: continue from the last milestone while lives remain, otherwise the journey ends. */
export default function GameOver({ stats, newBest, prevBest, save, onRestart, onContinue, onHome, onSecondChance, adLives = 3, homeLabel = "HOME" }: Props) {
  // the ad for more lives: loading, or (when none came) a word to try again
  const [adBusy, setAdBusy] = useState(false);
  const [adMissed, setAdMissed] = useState(false);
  const watchAd = async () => {
    if (!onSecondChance || adBusy) return;
    audio.tap();
    setAdBusy(true);
    setAdMissed(false);
    const ok = await onSecondChance().catch(() => false);
    setAdBusy(false);
    if (!ok) setAdMissed(true);
  };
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

  // an endless run's NEW BEST, stamped
  useEffect(() => {
    if (newBest && !campaign) audio.stamp(0.35);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = stageAt(stats.stage);
  const lvl = campaign ? levelDef(stats.level) : null;
  const duel = stats.cause === "boss";
  // (a duel's run is not a run: its distance, kills and combo are all nought, so they are not shown)
  const cells = [
    ["Distance", `${stats.distance.toLocaleString()} m`, stats.distance],
    ["Enemies defeated", stats.kills.toLocaleString(), stats.kills],
    ["Best combo", `${stats.bestCombo}`, stats.bestCombo],
    campaign ? ["Score", stats.score.toLocaleString(), 0] : ["Stages cleared", `${stats.stagesCleared}`, stats.stagesCleared],
  ].filter((c) => !duel || (c[2] as number) > 0);
  const best = campaign ? save.campaign.levelBest[stats.level] ?? 0 : save.bestScore;
  const ghost = "h-11 rounded-full text-[12px] font-extrabold tracking-[0.18em] text-paper/85 ring-1 ring-paper/25 transition-transform active:scale-[0.97]";
  return (
    <div className="fade-in absolute inset-0 z-30 flex overflow-y-auto bg-ink/70 px-4 py-4 backdrop-blur-[3px]" style={{ paddingTop: "max(16px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", touchAction: "pan-y" }}>
      <div className="rise-in m-auto w-full max-w-sm overflow-hidden rounded-3xl bg-[#0d0c12] text-paper shadow-[0_20px_60px_rgba(0,0,0,0.7)] ring-1 ring-paper/10">
        {/* the chapter's painting, drained of colour and washed red: the same card as a win, fallen */}
        <div className="relative h-[150px] overflow-hidden [@media(max-height:640px)]:h-[110px]">
          {lvl ? (
            <img src={chapterArt(lvl.n)} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: "50% 30%", filter: "grayscale(0.85) brightness(0.7) contrast(1.1)" }} />
          ) : (
            <div className="absolute inset-0 bg-[#1a1016]" />
          )}
          <div className="absolute inset-0 bg-[#8a1410]/35 mix-blend-multiply" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0c12] via-[#0d0c12]/35 to-transparent" />
          <span className="stamp absolute right-4 top-4 grid h-12 w-12 place-items-center rounded-full bg-[#1a1016] font-brush text-[26px] leading-none text-vermilion shadow-[0_2px_12px_rgba(0,0,0,0.55)] ring-2 ring-vermilion/80">{canContinue ? "倒" : "終"}</span>
          <div className="absolute inset-x-5 bottom-3">
            <div className="font-brush text-[14px] leading-none text-paper/75">{lvl ? `第${KANJI_NUM[lvl.n - 1]}章 · ${lvl.kind === "boss" ? "決闘" : worldDef(lvl.world).kanji}` : "影"}</div>
            <div className="mt-1 truncate font-comic text-[clamp(20px,6.4vw,26px)] leading-[1.05] text-paper">{(lvl ? lvl.title : st.name).toUpperCase()}</div>
          </div>
        </div>

        <div className="px-5 pb-5">
          <div className="flex items-center gap-3 text-[11px] font-bold tracking-[0.24em] text-[#ff8a78]">
            <span className="h-px flex-1 bg-paper/15" />
            {(CAUSE[stats.cause] ?? "Fallen").toUpperCase()}
            <span className="h-px flex-1 bg-paper/15" />
          </div>

          {!duel && (
            <div className="mt-2 text-center">
              <div className="tabular font-comic text-[clamp(44px,14vw,58px)] leading-none text-paper/90">{stats.score.toLocaleString()}</div>
              <div className="mt-2 flex justify-center">
                {newBest && !campaign ? (
                  <span className="stamp rounded-full bg-vermilion px-3 py-1 text-[11px] font-extrabold tracking-[0.22em] text-paper">NEW BEST</span>
                ) : (
                  <span className="tabular rounded-full bg-paper/10 px-3 py-1 text-[11px] font-bold tracking-[0.18em] text-paper/70">{!campaign && newBest && prevBest > 0 ? `PREVIOUS BEST ${prevBest.toLocaleString()}` : `BEST ${best.toLocaleString()}`}</span>
                )}
              </div>
            </div>
          )}

          {cells.length > 0 && !duel && (
            <StatPanel className="mt-3" cells={cells.map(([k, v]) => [k as string, v as string])} />
          )}

          {/* lives: three brush marks */}
          <div className="mt-4 flex items-center justify-center gap-2.5" aria-label={`${stats.livesLeft} lives left`}>
            {Array.from({ length: Math.max(3, stats.livesLeft) }, (_, i) => i).map((i) => (
              <span key={i} className={`font-brush text-[26px] leading-none ${i < stats.livesLeft ? "text-vermilion" : "text-paper/15"}`}>命</span>
            ))}
            <span className="ml-1 text-[11px] font-extrabold tracking-[0.2em] text-paper/60">{canContinue ? `${stats.livesLeft} ${stats.livesLeft === 1 ? "LIFE" : "LIVES"} LEFT` : "NO LIVES LEFT"}</span>
          </div>

          {canContinue ? (
            <>
              <button onClick={onContinue} className="btn-ink mt-4 flex h-14 w-full flex-col items-center justify-center text-[17px]" autoFocus>
                <span style={{ paddingLeft: "0.18em" }}>CONTINUE</span>
                <span className="-mt-0.5 text-[10px] font-bold tracking-[0.2em] text-paper/70">FROM {(campaign ? stats.resumeLabel : resume.name).toUpperCase()}</span>
              </button>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button onClick={onRestart} className={ghost}>{campaign ? "RESTART" : "NEW JOURNEY"}</button>
                <button onClick={onHome} className={ghost}>{homeLabel === "CAMPAIGN MAP" ? "CAMPAIGN" : homeLabel}</button>
              </div>
            </>
          ) : (
            <>
              {/* more lives, if they want them: three for the first ad, one for each after (the run carries on) */}
              {onSecondChance && (
                <RewardButton
                  className="mt-4"
                  title={adLives === 1 ? "ONE MORE LIFE" : `${adLives} MORE LIVES`}
                  sub={adMissed ? "No ad right now. Try again in a moment" : "Watch a short ad to carry on"}
                  busy={adBusy}
                  reward={<span className="flex items-baseline gap-0.5"><span className="font-brush text-[24px] leading-none text-vermilion">命</span><span className="tabular font-comic text-[15px] leading-none text-paper/85">×{adLives}</span></span>}
                  onClick={() => void watchAd()}
                />
              )}
              <button onClick={onRestart} className={`btn-ink ${onSecondChance ? "mt-2.5" : "mt-4"} flex h-14 w-full items-center justify-center text-[17px]`} autoFocus={!onSecondChance}>
                <span style={{ paddingLeft: "0.18em" }}>{campaign ? "RETRY LEVEL" : "NEW JOURNEY"}</span>
              </button>
              <button onClick={onHome} className={`mt-2.5 w-full ${ghost}`}>{homeLabel === "CAMPAIGN MAP" ? "CAMPAIGN" : homeLabel}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
