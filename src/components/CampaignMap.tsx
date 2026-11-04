"use client";
import { useEffect, useRef } from "react";
import { ABILITIES, BOSSES, LEVELS, WEAPONS, worldDef, type LevelDef } from "@/game/sim/campaign";
import type { SaveData } from "@/lib/save";
import WeaponIcon from "./WeaponIcon";

export type LevelStatus = "cleared" | "open" | "locked" | "soon";

export function levelStatus(l: LevelDef, save: SaveData): LevelStatus {
  const c = save.campaign.cleared;
  if (l.n <= c) return l.ready ? "cleared" : "soon";
  if (l.n === c + 1) return l.ready ? "open" : "soon";
  return "locked";
}

const ACT = ["序", "破", "急", "嵐", "終"];

/** The road ahead: fifteen levels in five acts, each act ending in a pair of duels. */
export default function CampaignMap({ save, onSelect, onBack }: { save: SaveData; onSelect: (n: number) => void; onBack: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // bring the next level into view
    const el = scroller.current?.querySelector<HTMLElement>("[data-current='1']");
    el?.scrollIntoView({ inline: "center", block: "nearest" });
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);
  const c = save.campaign;
  return (
    <div className="fade-in absolute inset-0 z-30 flex flex-col bg-ink/80" style={{ paddingTop: "max(12px, env(safe-area-inset-top))", paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
      <div className="flex items-center gap-3 px-5">
        <button onClick={onBack} className="grid h-10 w-10 place-items-center rounded-full bg-paper/10 text-xl text-paper" aria-label="Back to home">
          ‹
        </button>
        <div>
          <div className="font-display text-[19px] font-extrabold tracking-[0.25em] text-paper"><span className="font-brush text-vermilion">道</span> THE CAMPAIGN</div>
          <div className="text-[10.5px] font-bold tracking-[0.2em] text-paper/55">{c.cleared} / 15 LEVELS CLEARED</div>
        </div>
      </div>

      <div ref={scroller} className="mt-3 flex min-h-0 flex-1 snap-x gap-3 overflow-x-auto px-5 pb-2" style={{ touchAction: "pan-x" }}>
        {[0, 1, 2, 3, 4].map((act) => (
          <div key={act} className="flex shrink-0 flex-col">
            <div className="mb-1.5 text-[10px] font-extrabold tracking-[0.3em] text-paper/45">
              <span className="font-brush text-[14px] text-paper/70">{ACT[act]}</span> ACT {act + 1}
            </div>
            <div className="flex min-h-0 flex-1 gap-2">
              {LEVELS.slice(act * 3, act * 3 + 3).map((l) => {
                const st = levelStatus(l, save);
                const w = worldDef(l.world);
                const boss = l.kind === "boss";
                const can = st === "open" || st === "cleared";
                return (
                  <button
                    key={l.n}
                    data-current={st === "open" ? "1" : undefined}
                    disabled={!can}
                    onClick={() => can && onSelect(l.n)}
                    className={`relative flex max-h-[320px] w-[150px] snap-center flex-col overflow-hidden rounded-xl p-3 text-left transition-transform active:scale-[0.97] ${
                      st === "open" ? "bg-paper text-ink ring-2 ring-vermilion" : st === "cleared" ? "bg-paper/90 text-ink" : "bg-paper/[0.07] text-paper/45"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <span className="tabular font-display text-[26px] font-extrabold leading-none">{l.n}</span>
                      <span className={`font-brush leading-none ${(boss ? 1 : w.kanji.length) > 2 ? "text-[19px]" : "text-[26px]"} ${can ? (boss ? "text-vermilion" : "text-ink/80") : "text-paper/25"}`}>{boss ? "決" : w.kanji}</span>
                    </div>
                    <div className="mt-2 text-[12.5px] font-extrabold leading-tight">{boss ? l.title : w.name}</div>
                    <div className={`mt-1 text-[10.5px] font-bold leading-snug ${can ? "text-ink/60" : "text-paper/35"}`}>
                      {boss ? (
                        <>
                          {BOSSES[l.bosses![0]].name}
                          <br />→ {BOSSES[l.bosses![1]].name}
                        </>
                      ) : (
                        l.focus
                      )}
                    </div>
                    <div className="flex-1" />
                    <div className="mt-2 text-[9.5px] font-extrabold tracking-[0.2em]">
                      {st === "cleared" && <span className="text-ink/55">✓ CLEARED · BEST {(c.levelBest[l.n] ?? 0).toLocaleString()}</span>}
                      {st === "open" && <span className="text-vermilion">▶ PLAY</span>}
                      {st === "locked" && <span>LOCKED</span>}
                      {st === "soon" && <span className="text-gold/70">IN DEVELOPMENT</span>}
                    </div>
                    {l.unlocks?.weapon && (
                      <div className={`absolute bottom-2 right-2 ${can ? "" : "opacity-40"}`} title="Unlocks a weapon">
                        <WeaponIcon id={l.unlocks.weapon} size={20} dim={!can} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mx-5 mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-paper/[0.06] px-3 py-2">
        <span className="text-[10px] font-extrabold tracking-[0.25em] text-paper/55">ARSENAL</span>
        <span className="flex items-center gap-1" title="Katana (always carried)">
          <WeaponIcon id="katana" size={22} />
        </span>
        {WEAPONS.map((w) => (
          <span key={w.id} className="flex items-center" title={c.unlockedWeapons.includes(w.id) ? w.name : `${w.name} — ${w.unlock}`}>
            <WeaponIcon id={w.id} size={22} dim={!c.unlockedWeapons.includes(w.id)} />
          </span>
        ))}
        <span className="text-[10px] font-extrabold tracking-[0.25em] text-paper/55">ABILITIES</span>
        {ABILITIES.map((a) => (
          <span key={a.id} className={`font-brush text-[18px] leading-none ${c.abilities.includes(a.id) ? "text-gold" : "text-paper/20"}`} title={c.abilities.includes(a.id) ? a.name : `${a.name} — ${a.unlock}`}>
            {a.kanji}
          </span>
        ))}
        <span className="text-[10px] font-extrabold tracking-[0.25em] text-paper/55">REWARDS</span>
        <span className={`text-[10.5px] font-bold ${c.rewards.includes("mastery") ? "text-gold" : "text-paper/30"}`}>{c.rewards.includes("mastery") ? "極 Mastery" : "極 Mastery — finish Level 15"}</span>
      </div>
    </div>
  );
}
