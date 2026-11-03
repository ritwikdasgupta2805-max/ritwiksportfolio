"use client";
import type { Hud } from "@/game/KageManager";
import { stageAt } from "@/game/sim/config";
import { PauseIcon } from "./Icons";

/** Minimal HUD: score, distance and stage top-left, combo top-centre, pause top-right. */
export default function HudOverlay({ hud, onPause }: { hud: Hud; onPause: () => void }) {
  const st = stageAt(hud.stage);
  return (
    <div className="hud-veil pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between px-5 pb-10" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
      <div className="min-w-0">
        <div className="hud-score tabular font-display text-[30px] font-extrabold leading-none text-paper">{hud.score.toLocaleString()}</div>
        <div className="hud-rule mt-1.5 w-40" />
        <div className="hud-score mt-1 whitespace-nowrap text-[10.5px] font-bold tracking-[0.22em] text-paper/85">
          {hud.distance} M · {st.name.toUpperCase()}
          {st.loop > 0 ? " · AGAIN" : ""}
        </div>
        <div className="hud-score mt-1.5 flex items-center gap-3">
          <span className="flex gap-0.5" aria-label={`${hud.lives} lives`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`font-brush text-[15px] leading-none ${i < hud.lives ? "text-vermilion" : "text-paper/25"}`}>命</span>
            ))}
          </span>
          {hud.canThrow && (
            <span className="flex items-center gap-1" aria-label={`${hud.knives} knives`}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={`inline-block h-[3px] w-3.5 rounded-full ${i < hud.knives ? "bg-paper" : "bg-paper/25"}`} style={{ transform: "rotate(-20deg)" }} />
              ))}
            </span>
          )}
        </div>
        {hud.sprinting && <div className="hud-score mt-1 text-[10.5px] font-extrabold tracking-[0.2em] text-gold">駆 SPRINT · DISTANCE ×2</div>}
      </div>
      {hud.combo >= 2 && (
        <div key={hud.combo} className="combo-pop hud-score mt-1 flex items-baseline gap-1">
          <span className="tabular font-display text-[26px] font-extrabold text-paper">{hud.combo}</span>
          <span className="font-brush text-lg text-vermilion">連撃</span>
          {hud.multiplier > 1 && <span className="tabular ml-1 text-sm font-extrabold text-gold">×{hud.multiplier}</span>}
        </div>
      )}
      <button className="ctl-btn pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full text-paper" onClick={onPause} aria-label="Pause">
        <PauseIcon />
      </button>
    </div>
  );
}
