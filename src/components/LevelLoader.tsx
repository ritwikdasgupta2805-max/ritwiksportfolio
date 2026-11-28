"use client";
import { useEffect, useState } from "react";
import { levelDef, worldDef } from "@/game/sim/campaign";
import { KatanaSword } from "./Katana";

/**
 * Between levels, while the new level's painting and characters come down: a katana slowly drawn from its
 * scabbard, a glint running down the blade, the level's name beneath. It only appears if loading takes longer
 * than a moment (nothing flashes up when everything is already there), and it lifts with a fade once the
 * level's first frame is complete, so the first thing the player sees of a level is the level itself.
 */
export default function LevelLoader({ level, ready, onGone }: { level: number; ready: boolean; onGone: () => void }) {
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), 140);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!ready) return;
    // it lifts with a fade (even after a quick load: a soft cut, never a blink)
    setLeaving(true);
    const t = window.setTimeout(onGone, 520);
    return () => window.clearTimeout(t);
  }, [ready, onGone]);
  // (level 0: the endless run)
  const lv = level > 0 ? levelDef(level) : null;
  const w = lv ? worldDef(lv.world) : null;
  return (
    <div
      className="kl-root absolute inset-0 z-[39] flex flex-col items-center justify-center bg-ink"
      // black from the very first frame (the scene behind is never seen before the level's own first frame); only
      // the katana and the name wait a moment before fading in, so a quick load is a brief black, not a flash
      style={{ opacity: leaving ? 0 : 1, transition: "opacity 480ms ease-out", touchAction: "none" }}
      aria-live="polite"
      aria-label={lv ? "Loading the level" : "Loading the journey"}
    >
      <div className="flex flex-col items-center" style={{ opacity: shown ? 1 : 0, transition: "opacity 220ms ease-out" }}>
      <KatanaSword />
      <div className="mt-6 text-center">
        <div className="text-[12px] tracking-[0.42em] text-paper/60">{lv ? `LEVEL ${level}` : "ENDLESS"}</div>
        <div className="mt-1.5 font-comic text-[24px] leading-none tracking-[0.04em] text-paper">{lv ? lv.title.toUpperCase() : "THE JOURNEY"}</div>
        <div className="mt-1 text-[15px] tracking-[0.3em] text-[#e0344e]" style={{ fontFamily: "var(--font-brush)" }}>{!lv ? "無限" : lv.kind === "boss" ? "決闘" : w!.kanji}</div>
      </div>
      <div className="kl-line mt-6" aria-hidden />
      </div>
    </div>
  );
}
