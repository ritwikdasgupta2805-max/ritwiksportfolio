"use client";
import { useEffect } from "react";
import WeaponIcon from "./WeaponIcon";
import { weaponDef, type WeaponId } from "@/game/sim/campaign";

/**
 * A weapon picked up from the path: the cinematic band (as the level titles and the fight's announcer) opens
 * across the screen with the weapon in a gold ring, its name in Titan, its kanji in red brush and what it does,
 * then fades away.
 */
export default function WeaponFound({ weapon, onDone }: { weapon: WeaponId; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3600);
    return () => clearTimeout(t);
  }, [onDone]);
  const w = weaponDef(weapon);
  return (
    <div className="stage-title pointer-events-none absolute inset-x-0 top-[22%] z-20">
      <div className="band-bg ann-band relative py-5">
        <span className="absolute inset-x-[10%] top-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" aria-hidden />
        <span className="absolute inset-x-[10%] bottom-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" aria-hidden />
        <span className="ann-streak absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2" aria-hidden />
        <div className="flex items-center justify-center gap-3 band-gold text-[11px] font-bold tracking-[0.3em]">
          <span className="h-px w-6 bg-gold/50" />
          <span className="pl-[0.3em]">WEAPON FOUND</span>
          <span className="h-px w-6 bg-gold/50" />
        </div>
        <div className="ann-word mt-3 flex items-center justify-center gap-3 px-6">
          <span className="grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full bg-[#0a0b10] ring-2 ring-gold shadow-[0_0_22px_rgba(242,193,78,0.45)]">
            <WeaponIcon id={weapon} size={38} />
          </span>
          <div className="min-w-0 text-left">
            <div className="band-word whitespace-nowrap font-comic leading-none" style={{ fontSize: `min(clamp(26px, 8vw, 36px), calc(62vw / ${Math.max(1, w.name.length) * 0.62}))` }}>
              {w.name.toUpperCase()}
            </div>
            <div className="mt-1.5 font-brush text-[18px] leading-none tracking-[0.2em] text-vermilion">{w.kanji}</div>
          </div>
        </div>
        <div className="mx-auto mt-3 max-w-[300px] px-6 band-sub text-center text-[12.5px] font-semibold leading-snug">
          {w.speciality}
          <div className="band-gold mt-1 text-[11px] font-bold tracking-[0.2em]">TAP THE WEAPON BUTTON</div>
        </div>
      </div>
    </div>
  );
}
