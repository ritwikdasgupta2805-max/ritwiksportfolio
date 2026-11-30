"use client";
import type { Hud } from "@/game/KageManager";
import { stageAt, WEAPON } from "@/game/sim/config";
import { weaponDef } from "@/game/sim/campaign";
import { ArtIconImg } from "./Icons";
import WeaponIcon from "./WeaponIcon";

/**
 * Minimal HUD: score, distance and place top-left with lives and the secondary
 * weapon's charges / cooldown; combo top-centre (or the boss's health during a
 * duel); pause top-right.
 */
export default function HudOverlay({ hud, onPause, muted = false, onMute, best, onClose }: { hud: Hud; onPause: () => void; muted?: boolean; onMute?: () => void; best?: number; onClose?: () => void }) {
  // sound on / off, one tap (beside pause)
  const sound = onMute ? (
    <button className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full active:scale-95" onClick={onMute} aria-label={muted ? "Turn sound on" : "Turn sound off"} aria-pressed={muted}>
      <ArtIconImg icon={muted ? "mute" : "sound"} size={44} />
    </button>
  ) : null;
  const st = stageAt(hud.stage);
  const place = hud.level ? hud.place : st.name;
  const w = hud.weapon;
  // the ghost army: only his life bar
  if (hud.horde) {
    const H = hud.horde;
    return (
      <div className="hud-veil pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start gap-3 pb-10 pl-5 pr-[76px]" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <div className="min-w-0 flex-1 pt-3">
          <div className="hud-score flex items-center gap-2" aria-label={`${H.php} of ${H.phpMax} health`}>
            <span className="shrink-0 font-ui text-[13px] tracking-[0.14em] text-paper">KAGE</span>
            <div className="relative h-[9px] w-[min(190px,48vw)] -skew-x-12 overflow-hidden border-2 border-ink bg-ink/80 shadow-[2px_2px_0_#0a0b10]">
              <div className="absolute inset-y-0 left-0 transition-[width] duration-200" style={{ width: `${(H.php / H.phpMax) * 100}%`, background: H.php <= 2 ? "#ff5a3a" : "#f6efe0" }} />
            </div>
          </div>
        </div>
        <div className="absolute right-5 flex flex-col gap-2" style={{ top: "max(12px, env(safe-area-inset-top))" }}>
          <button className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full active:scale-95" onClick={onPause} aria-label="Pause">
            <ArtIconImg icon="pause" size={44} />
          </button>
          {sound}
        </div>
      </div>
    );
  }
  // the endless run (the Nightmare): the score, the best score pinned under it, and a way home
  if (!hud.level && onClose) {
    const top = Math.max(best ?? 0, hud.score);
    return (
      <div className="hud-veil pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-x-3 pb-10 pl-5 pr-[76px]" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <div className="min-w-0 shrink-0">
          <div className="plates tabular font-comic text-[38px] leading-none text-paper">{hud.score.toLocaleString()}</div>
          <div className="hud-rule mt-1.5 w-40" />
          <div className="hud-score mt-1 flex items-baseline gap-2 whitespace-nowrap">
            <span className="text-[10.5px] font-bold tracking-[0.22em] text-gold">BEST</span>
            <span className="tabular font-comic text-[17px] leading-none text-paper">{top.toLocaleString()}</span>
          </div>
          <div className="hud-score mt-1 flex items-center gap-3 whitespace-nowrap">
            <span className="flex gap-0.5" aria-label={`${hud.lives} lives`}>
              {Array.from({ length: Math.max(3, hud.lives) }, (_, i) => i).map((i) => (
                <span key={i} className={`font-brush text-[15px] leading-none ${i < hud.lives ? "text-vermilion" : "text-paper/25"}`}>命</span>
              ))}
            </span>
            <span className="text-[10.5px] font-bold tracking-[0.22em] text-paper/75">{hud.distance} M · {hud.kills} 討</span>
          </div>
        </div>
        {hud.combo >= 2 && (
          <div key={hud.combo} className="combo-pop plates mt-1 flex items-baseline gap-1">
            <span className="tabular font-comic text-[34px] text-paper">{hud.combo}</span>
            <span className="font-comic text-xl text-[#ffe62a]">COMBO</span>
            {hud.multiplier > 1 && <span className="tabular ml-1 text-sm font-extrabold text-gold">×{hud.multiplier}</span>}
          </div>
        )}
        <div className="absolute right-5 flex flex-col gap-2" style={{ top: "max(12px, env(safe-area-inset-top))" }}>
          <button className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full active:scale-95" onClick={onClose} aria-label="Close and go home">
            <ArtIconImg icon="close" size={44} />
          </button>
          {sound}
        </div>
      </div>
    );
  }
  return (
    <div className="hud-veil pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-x-3 pb-10 pl-5 pr-[76px]" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
      <div className="min-w-0 shrink-0">
        <div className="plates tabular font-comic text-[38px] leading-none text-paper">{hud.score.toLocaleString()}</div>
        <div className="hud-rule mt-1.5 w-40" />
        <div className="hud-score mt-1 whitespace-nowrap text-[10.5px] font-bold tracking-[0.22em] text-paper/85">
          {hud.level ? `LV ${hud.level} · ` : ""}
          {hud.horde ? "" : `${hud.distance} M · `}{place.toUpperCase()}
          {!hud.level && st.loop > 0 ? " · AGAIN" : ""}
        </div>
        <div className="hud-score mt-1.5 flex items-center gap-3">
          <span className="flex gap-0.5" aria-label={`${hud.lives} lives`}>
            {Array.from({ length: Math.max(3, hud.lives) }, (_, i) => i).map((i) => (
              <span key={i} className={`font-brush text-[15px] leading-none ${i < hud.lives ? "text-vermilion" : "text-paper/25"}`}>命</span>
            ))}
          </span>
          <span className="text-[10px] font-bold tracking-[0.18em] text-paper/70">{hud.kills} 討</span>
          {w && (
            <span className="flex items-center gap-1.5" aria-label={`${weaponDef(w.id).name}: ${w.cd > 0 ? `recharging, ${Math.ceil(w.cd)} seconds` : `${w.charges} charges`}`}>
              <WeaponIcon id={w.id} size={18} dim={w.cd > 0} />
              {w.free ? null : w.cd > 0 ? (
                <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden>
                  <circle cx="8" cy="8" r="6" fill="none" stroke="rgba(246,239,224,0.22)" strokeWidth="2.4" />
                  <circle cx="8" cy="8" r="6" fill="none" stroke="#f2c14e" strokeWidth="2.4" strokeDasharray={`${(1 - w.cd / WEAPON.cooldown) * 37.7} 37.7`} transform="rotate(-90 8 8)" strokeLinecap="round" />
                </svg>
              ) : (
                [0, 1, 2].map((i) => <span key={i} className={`inline-block h-[7px] w-[7px] rotate-45 ${i < w.charges ? "bg-paper" : "border border-paper/40"}`} />)
              )}
            </span>
          )}
        </div>
        {hud.sprinting && <div className="hud-score mt-1 text-[10.5px] font-extrabold tracking-[0.2em] text-gold">SPRINT · DISTANCE ×2</div>}
      </div>
      {hud.duel && !hud.fight ? (
        <div className="mt-0.5 w-full min-w-0 max-w-[360px] max-sm:order-last max-sm:mt-3 max-sm:max-w-none max-sm:basis-full">
          <div className="hud-score flex items-baseline justify-between gap-2">
            <span className="truncate font-comic text-[17px] tracking-[0.1em] text-paper">
              <span className="font-brush text-[15px] text-vermilion">{hud.duel.kanji}</span> {hud.duel.name.toUpperCase()}
            </span>
            <span className="shrink-0 text-[10px] font-bold tracking-[0.2em] text-paper/70">{["I", "II", "III"][hud.duel.phase - 1]}</span>
          </div>
          <div className="relative mt-1 h-[11px] -skew-x-12 overflow-hidden border-2 border-ink bg-ink/80 shadow-[3px_3px_0_#0a0b10]">
            <div className="absolute inset-y-0 left-0 bg-[#ff2a5a] transition-[width] duration-200"  style={{ width: `${(hud.duel.hp / hud.duel.max) * 100}%` }} />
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
        hud.combo >= 2 && !hud.fight && (
          <div key={hud.combo} className="combo-pop plates mt-1 flex items-baseline gap-1">
            <span className="tabular font-comic text-[34px] text-paper">{hud.combo}</span>
            <span className="font-comic text-xl text-[#ffe62a]">COMBO</span>
            {hud.multiplier > 1 && <span className="tabular ml-1 text-sm font-extrabold text-gold">×{hud.multiplier}</span>}
          </div>
        )
      )}
      {/* pause on top, sound under it (the level's name keeps the width beside them) */}
      {/* fixed in the corner: nothing the HUD shows beside them can push them about */}
      <div className="absolute right-5 flex flex-col gap-2" style={{ top: "max(12px, env(safe-area-inset-top))" }}>
        <button className="pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full active:scale-95" onClick={onPause} aria-label="Pause">
          <ArtIconImg icon="pause" size={44} />
        </button>
        {sound}
      </div>
    </div>
  );
}
