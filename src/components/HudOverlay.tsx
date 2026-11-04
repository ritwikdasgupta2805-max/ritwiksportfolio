"use client";
import type { Hud } from "@/game/KageManager";
import { stageAt, WEAPON } from "@/game/sim/config";
import { weaponDef } from "@/game/sim/campaign";
import { PauseIcon } from "./Icons";
import WeaponIcon from "./WeaponIcon";

/**
 * Minimal HUD: score, distance and place top-left with lives and the secondary
 * weapon's charges / cooldown; combo top-centre (or the boss's health during a
 * duel); pause top-right.
 */
export default function HudOverlay({ hud, onPause }: { hud: Hud; onPause: () => void }) {
  const st = stageAt(hud.stage);
  const place = hud.level ? hud.place : st.name;
  const w = hud.weapon;
  return (
    <div className="hud-veil pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-x-3 px-5 pb-10" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
      <div className="min-w-0 shrink-0">
        <div className="hud-score tabular font-display text-[30px] font-extrabold leading-none text-paper">{hud.score.toLocaleString()}</div>
        <div className="hud-rule mt-1.5 w-40" />
        <div className="hud-score mt-1 whitespace-nowrap text-[10.5px] font-bold tracking-[0.22em] text-paper/85">
          {hud.level ? `LV ${hud.level} · ` : ""}
          {hud.distance} M · {place.toUpperCase()}
          {!hud.level && st.loop > 0 ? " · AGAIN" : ""}
        </div>
        <div className="hud-score mt-1.5 flex items-center gap-3">
          <span className="flex gap-0.5" aria-label={`${hud.lives} lives`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`font-brush text-[15px] leading-none ${i < hud.lives ? "text-vermilion" : "text-paper/25"}`}>命</span>
            ))}
          </span>
          <span className="text-[10px] font-bold tracking-[0.18em] text-paper/70">{hud.kills} 討</span>
          {w && (
            <span className="flex items-center gap-1.5" aria-label={`${weaponDef(w.id).name}: ${w.cd > 0 ? `recharging, ${Math.ceil(w.cd)} seconds` : `${w.charges} charges`}`}>
              <WeaponIcon id={w.id} size={18} dim={w.cd > 0} />
              {w.cd > 0 ? (
                <span className="flex items-center gap-1">
                  <span className="relative block h-[4px] w-12 overflow-hidden rounded-full bg-paper/20">
                    <span className="absolute inset-y-0 left-0 bg-gold" style={{ width: `${(1 - w.cd / WEAPON.cooldown) * 100}%` }} />
                  </span>
                  <span className="tabular text-[10px] font-extrabold text-gold">{Math.ceil(w.cd)}s</span>
                </span>
              ) : (
                [0, 1, 2].map((i) => <span key={i} className={`inline-block h-[7px] w-[7px] rotate-45 ${i < w.charges ? "bg-paper" : "border border-paper/40"}`} />)
              )}
            </span>
          )}
        </div>
        {hud.sprinting && <div className="hud-score mt-1 text-[10.5px] font-extrabold tracking-[0.2em] text-gold">駆 SPRINT · DISTANCE ×2</div>}
      </div>
      {hud.duel ? (
        <div className="mt-0.5 w-full min-w-0 max-w-[360px] max-sm:order-last max-sm:mt-3 max-sm:max-w-none max-sm:basis-full">
          <div className="hud-score flex items-baseline justify-between gap-2">
            <span className="truncate text-[11px] font-extrabold tracking-[0.24em] text-paper">
              <span className="font-brush text-[15px] text-vermilion">{hud.duel.kanji}</span> {hud.duel.name.toUpperCase()}
            </span>
            <span className="shrink-0 text-[10px] font-bold tracking-[0.2em] text-paper/70">{["I", "II", "III"][hud.duel.phase - 1]}</span>
          </div>
          <div className="relative mt-1 h-[7px] overflow-hidden rounded-sm bg-ink/70 ring-1 ring-paper/30">
            <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#7a0c14] to-vermilion transition-[width] duration-200" style={{ width: `${(hud.duel.hp / hud.duel.max) * 100}%` }} />
            {[0.65, 0.3].map((k) => (
              <span key={k} className="absolute inset-y-0 w-px bg-paper/70" style={{ left: `${k * 100}%` }} />
            ))}
          </div>
          <div className="hud-score mt-1 flex items-center gap-1" aria-label={`${hud.duel.php} health`}>
            {Array.from({ length: hud.duel.phpMax }, (_, i) => (
              <span key={i} className={`inline-block h-[6px] w-4 skew-x-[-20deg] ${i < hud.duel!.php ? "bg-paper" : "bg-paper/20"}`} />
            ))}
            <span className="ml-1 text-[9px] font-bold tracking-[0.2em] text-paper/60">YOU</span>
          </div>
        </div>
      ) : (
        hud.combo >= 2 && (
          <div key={hud.combo} className="combo-pop hud-score mt-1 flex items-baseline gap-1">
            <span className="tabular font-display text-[26px] font-extrabold text-paper">{hud.combo}</span>
            <span className="font-brush text-lg text-vermilion">連撃</span>
            {hud.multiplier > 1 && <span className="tabular ml-1 text-sm font-extrabold text-gold">×{hud.multiplier}</span>}
          </div>
        )
      )}
      <button className="ctl-btn pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full text-paper" onClick={onPause} aria-label="Pause">
        <PauseIcon />
      </button>
    </div>
  );
}
