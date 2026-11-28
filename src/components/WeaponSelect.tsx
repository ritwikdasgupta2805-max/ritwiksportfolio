"use client";
import { audio } from "@/game/audio/AudioManager";
import { useEffect, useState } from "react";
import { WEAPONS, levelDef, worldDef, type WeaponId } from "@/game/sim/campaign";
import { WEAPON } from "@/game/sim/config";
import type { SaveData } from "@/lib/save";
import WeaponIcon from "./WeaponIcon";

/**
 * Before a run: the katana is always carried; choose at most one secondary
 * weapon. Locked weapons show what unlocks them.
 */
export default function WeaponSelect({ save, level, onBegin, onBack }: { save: SaveData; level: number; onBegin: (w: WeaponId | null) => void; onBack: () => void }) {
  const unlocked = save.campaign.unlockedWeapons;
  const lvl = level ? levelDef(level) : null;
  // from Level 5 the chain kunai replaces the throwing knives
  const replaced = (id: WeaponId) => !!lvl && lvl.n >= 5 && id === "knives";
  const shown = WEAPONS.filter((w) => !replaced(w.id));
  const first = (save.campaign.equipped === "knives" && lvl && lvl.n >= 5 ? (unlocked.includes("chain-kunai") ? "chain-kunai" : null) : save.campaign.equipped) as WeaponId | null;
  const [sel, setSel] = useState<WeaponId | null>(first && unlocked.includes(first) ? first : unlocked.filter((u) => !replaced(u))[0] ?? null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        onBegin(sel);
      } else if (e.code === "Escape") onBack();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [sel, onBegin, onBack]);
  return (
    <div className="fade-in absolute inset-0 z-30 flex flex-col bg-ink/85" style={{ paddingTop: "max(12px, env(safe-area-inset-top))", paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
      <div className="flex items-center gap-3 px-5">
        <button onClick={onBack} className="grid h-10 w-10 place-items-center rounded-full bg-paper/10 text-xl text-paper" aria-label="Back">
          ‹
        </button>
        <div className="min-w-0">
          <div className="plates font-comic text-[28px] tracking-[0.08em] text-paper">CHOOSE YOUR ARMS</div>
          <div className="truncate text-[10.5px] font-bold tracking-[0.2em] text-paper/55">
            {lvl ? `LEVEL ${lvl.n} · ${lvl.kind === "boss" ? lvl.title.toUpperCase() : worldDef(lvl.world).name.toUpperCase()}` : "THE ENDLESS JOURNEY"} · KATANA + ONE WEAPON · {WEAPON.charges} USES, THEN {WEAPON.cooldown}s TO RECHARGE
          </div>
        </div>
      </div>
      <div className="mt-3 grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 overflow-y-auto px-5 pb-2" style={{ touchAction: "pan-y" }}>
        <div className="rounded-xl bg-paper/[0.08] p-3 text-paper ring-1 ring-paper/20">
          <div className="flex items-center gap-2">
            <WeaponIcon id="katana" size={34} />
            <div>
              <div className="text-[13px] font-extrabold">Katana <span className="font-brush text-paper/60">刀</span></div>
              <div className="text-[9.5px] font-extrabold tracking-[0.2em] text-gold">ALWAYS CARRIED</div>
            </div>
          </div>
          <p className="mt-2 text-[11px] font-medium leading-snug text-paper/70">Your blade. Slash to cut down enemies and to parry a boss's strike.</p>
        </div>
        <button onClick={() => (sel !== null && audio.tick(), setSel(null))} className={`rounded-xl p-3 text-left ${sel === null ? "bg-paper text-ink ring-2 ring-vermilion" : "bg-paper/[0.05] text-paper/70"}`}>
          <div className="text-[13px] font-extrabold">Katana only</div>
          <p className="mt-1 text-[11px] font-medium leading-snug opacity-70">No secondary weapon.</p>
        </button>
        {shown.map((w) => {
          const open = unlocked.includes(w.id);
          const on = sel === w.id;
          return (
            <button
              key={w.id}
              disabled={!open}
              onClick={() => open && (sel !== w.id && audio.tick(), setSel(w.id))}
              className={`rounded-xl p-3 text-left transition-transform active:scale-[0.98] ${on ? "bg-paper text-ink ring-2 ring-vermilion" : open ? "bg-paper/[0.1] text-paper" : "bg-paper/[0.04] text-paper/35"}`}
              aria-pressed={on}
            >
              <div className="flex items-center gap-2">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${on ? "bg-ink" : "bg-ink/50"}`}>
                  <WeaponIcon id={w.id} size={30} dim={!open} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-extrabold">{w.name}</div>
                  <div className={`font-brush text-[13px] leading-none ${on ? "text-vermilion" : "opacity-60"}`}>{w.kanji}</div>
                </div>
              </div>
              <div className={`mt-2 text-[9.5px] font-extrabold tracking-[0.16em] ${on ? "text-vermilion" : open ? "text-gold" : ""}`}>{open ? w.speciality.toUpperCase() : `🔒 ${w.unlock.toUpperCase()}`}</div>
              {open && <p className="mt-1 text-[11px] font-medium leading-snug opacity-75">{w.description}</p>}
              {on && <div className="mt-1.5 text-[9.5px] font-extrabold tracking-[0.25em] text-ink/60">✓ EQUIPPED</div>}
            </button>
          );
        })}
      </div>
      <div className="px-5 pt-2">
        <button onClick={() => onBegin(sel)} className="btn-ink mx-auto flex h-14 w-full max-w-sm items-center justify-center gap-3 text-xl font-extrabold tracking-[0.25em]" autoFocus>
          <span className="font-brush text-3xl text-vermilion">走</span> BEGIN
        </button>
      </div>
    </div>
  );
}
