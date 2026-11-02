"use client";
import type { Hud } from "@/game/KageManager";
import { stageAt } from "@/game/sim/config";
import { PauseIcon } from "./Icons";

/** Minimal HUD: score, distance and stage top-left, combo top-centre, pause top-right. */
export default function HudOverlay({ hud, onPause }: { hud: Hud; onPause: () => void }) {
  const st = stageAt(hud.stage);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between px-4" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
      <div className="rounded-lg bg-ink/45 px-3 py-1.5">
        <div className="tabular font-display text-[28px] font-extrabold leading-none text-paper">{hud.score.toLocaleString()}</div>
        <div className="mt-1 text-[11px] font-bold tracking-[0.12em] text-paper/70">
          {hud.distance} m · {st.name.toUpperCase()}
          {st.loop > 0 ? " · DUSK" : ""}
        </div>
        {hud.sprinting && <div className="mt-1 text-[11px] font-extrabold tracking-[0.15em] text-gold">疾 SPRINT · DISTANCE ×2</div>}
      </div>
      {hud.combo >= 2 && (
        <div key={hud.combo} className="combo-pop mt-1 flex items-baseline gap-1 rounded-lg bg-ink/55 px-3 py-1">
          <span className="tabular font-display text-2xl font-extrabold text-paper">{hud.combo}</span>
          <span className="font-brush text-xl text-vermilion">連</span>
          {hud.multiplier > 1 && <span className="tabular ml-1 text-sm font-extrabold text-gold">×{hud.multiplier}</span>}
        </div>
      )}
      <button className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full bg-ink/55 text-paper" onClick={onPause} aria-label="Pause">
        <PauseIcon />
      </button>
    </div>
  );
}
