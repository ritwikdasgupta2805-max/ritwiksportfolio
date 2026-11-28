"use client";
import { audio } from "@/game/audio/AudioManager";
import { chapterArt } from "./chapterArt";
import { useEffect, useRef } from "react";
import type { CompleteStats } from "@/game/KageManager";
import { ABILITIES, levelDef, weaponDef, worldDef, type AbilityId, type WeaponId } from "@/game/sim/campaign";
import WeaponIcon from "./WeaponIcon";
import { Star } from "./Stars";
import StatPanel from "./StatPanel";
import { CountUp, GoldBurst, Sunburst } from "./Celebrate";
import { useState } from "react";
import { starGoals } from "@/game/stars";

const KANJI_NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

interface Props {
  stats: CompleteStats;
  gained: { weapon?: WeaponId; ability?: AbilityId; reward?: string };
  newBest: boolean;
  best: number;
  onNext: (() => void) | null;
  onReplay: () => void;
  onMap: () => void;
}

/** A level won: the tally, anything newly unlocked, and the road on. */
export default function LevelComplete({ stats, gained, newBest, best, onNext, onReplay, onMap }: Props) {
  const lvl = levelDef(stats.level);
  const armed = useRef(false);
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => (armed.current = true), 400);
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Enter" || e.code === "Space") && armed.current) {
        e.preventDefault();
        e.stopPropagation();
        (onNext ?? onMap)();
      } else if (e.code === "Escape") onMap();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [onNext, onMap]);
  // the stamps and the reward, heard as they land (timed to their animations)
  const flawless = !!stats.duel && stats.duel.taken === 0;
  const unlockedAny = !!(gained.weapon || gained.ability || gained.reward);
  useEffect(() => {
    if (newBest) audio.stamp(0.15);
    if (flawless) audio.stamp(newBest ? 0.3 : 0.15);
    if (unlockedAny) audio.unlockChime(1.3);
    for (let i = 0; i < (stats.stars ?? 0); i++) audio.starStamp(i, 0.45 + i * 0.22);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const mins = Math.floor(stats.time / 60), secs = Math.round(stats.time % 60);
  const d = stats.duel;
  // a duel's card counts the fight (the run's distance and kills are nought there)
  const cells = d
    ? [
        ["Duel time", `${mins}:${String(secs).padStart(2, "0")}`],
        ["Health left", `${Math.round(d.life * 100)}%`],
        ["Hits landed", `${d.hits}`],
        [d.foe === "sensei" ? "Final-form hits" : "Hits taken", d.taken === 0 ? "None" : `${d.taken}`],
        ["Longest string", `${d.string}`],
        d.foe === "gravekeeper" ? ["Dead put down", `${d.dead}`] : ["Blows blocked", `${d.blocks}`],
      ]
    : [
        ["Time", `${mins}:${String(secs).padStart(2, "0")}`],
        ["Enemies defeated", stats.kills.toLocaleString()],
        ["Best combo", `${stats.bestCombo}`],
        ["Distance", `${stats.distance.toLocaleString()} m`],
      ];
  const ability = gained.ability ? ABILITIES.find((a) => a.id === gained.ability) : null;
  const boss = lvl.kind === "boss";
  const verdict = boss ? (lvl.epilogue ? "At the end of the road" : (lvl.bosses?.length ?? 1) > 1 ? "Both duels won" : "Duel won") : "The road is clear";
  return (
    <div className="fade-in absolute inset-0 z-30 flex overflow-y-auto bg-ink/70 px-4 py-4 backdrop-blur-[3px]" style={{ touchAction: "pan-y" }}>
      <div className="rise-in m-auto w-full max-w-sm overflow-hidden rounded-3xl bg-[#0d0c12] text-paper shadow-[0_20px_60px_rgba(0,0,0,0.7)] ring-1 ring-paper/10">
        {/* the chapter's own painting, the level's name over it, sealed as won */}
        <div className="relative h-[150px] overflow-hidden [@media(max-height:640px)]:h-[110px]">
          <img src={chapterArt(lvl.n)} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: "50% 30%" }} />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0c12] via-[#0d0c12]/35 to-transparent" />
          {/* the seal of the win: a slow sunburst of light behind it, gold flung out as it lands */}
          <span className="absolute right-4 top-4 h-12 w-12">
            <Sunburst size={300} opacity={0.55} />
            <GoldBurst size={240} power={1.5} delay={0.12} />
            {lvl.n <= 2 && (
              <>
                <GoldBurst size={340} power={2.2} delay={0.6} />
                <GoldBurst size={300} power={1.6} delay={1.25} />
              </>
            )}
            <span className="stamp relative grid h-12 w-12 place-items-center rounded-full bg-vermilion font-brush text-[26px] leading-none text-paper shadow-[0_2px_12px_rgba(0,0,0,0.55),0_0_22px_rgba(255,196,64,0.55)] ring-2 ring-[#ffd56a]">{boss ? "勝" : "了"}</span>
          </span>
          <div className="absolute inset-x-5 bottom-3">
            <div className="font-brush text-[14px] leading-none text-paper/80">第{KANJI_NUM[lvl.n - 1]}章 · {boss ? "決闘" : worldDef(lvl.world).kanji}</div>
            <div className="mt-1 truncate font-comic text-[clamp(20px,6.4vw,26px)] leading-[1.05] text-paper">{lvl.title.toUpperCase()}</div>
          </div>
        </div>

        <div className="px-5 pb-5">
          <div className="flex items-center gap-3 text-[11px] font-bold tracking-[0.24em] text-paper/55">
            <span className="h-px flex-1 bg-paper/15" />
            {verdict.toUpperCase()}
            <span className="h-px flex-1 bg-paper/15" />
          </div>

          <div className="mt-2 text-center">
            <div className={`tabular relative font-comic text-[clamp(48px,15vw,62px)] leading-none text-paper [@media(max-height:640px)]:text-[44px] ${landed ? "score-land" : ""}`} style={{ textShadow: "0 4px 24px rgba(200,64,47,0.35)" }}>
              <CountUp to={stats.score} delay={0.25} ms={1000} onDone={() => setLanded(true)} />
              {landed && <GoldBurst size={260} power={1.1} />}
            </div>
            <div className="mt-2 flex justify-center gap-2">
              {d && d.taken === 0 && <span className="stamp shine rounded-full bg-gradient-to-b from-[#ffe28a] to-[#d99a1c] px-3 py-1 text-[11px] font-extrabold tracking-[0.22em] text-ink shadow-[0_0_14px_rgba(255,196,64,0.6)]">FLAWLESS</span>}
              {newBest ? (
                <span className="stamp shine relative rounded-full bg-gradient-to-b from-[#e0533f] to-[#a32a1b] px-3 py-1 text-[11px] font-extrabold tracking-[0.22em] text-paper shadow-[0_0_16px_rgba(200,64,47,0.7)] ring-1 ring-[#ffd56a]/80">NEW BEST</span>
              ) : (
                <span className="tabular rounded-full bg-paper/10 px-3 py-1 text-[11px] font-bold tracking-[0.18em] text-paper/70">BEST {Math.max(best, stats.score).toLocaleString()}</span>
              )}
            </div>
          </div>

          {/* the stars this win earned, stamped one by one, each over the goal it stands for */}
          {stats.stars && (
            <div className="mt-3 grid grid-cols-3 gap-1">
              {starGoals(lvl).map((g, i) => {
                const ok = stats.starsMet?.[i] ?? i < (stats.stars ?? 0);
                return (
                  <div key={g} className="flex flex-col items-center text-center">
                    <span className="relative grid place-items-center">
                      {i < (stats.stars ?? 0) && <GoldBurst size={150} power={0.75} delay={0.5 + i * 0.22} />}
                      <Star on={i < (stats.stars ?? 0)} size={34} className={i < (stats.stars ?? 0) ? "stamp" : ""} style={{ animationDelay: `${0.45 + i * 0.22}s` }} />
                    </span>
                    <span className={`mt-1 px-1 text-[10.5px] font-semibold leading-tight ${ok ? "text-paper/80" : "text-paper/35"}`}>{g}</span>
                  </div>
                );
              })}
            </div>
          )}

          <StatPanel className="mt-3" cells={cells as [string, string][]} />

          {(gained.weapon || ability || gained.reward) && (
            <div className="stamp shine relative mt-3 rounded-2xl bg-gradient-to-br from-gold/20 to-gold/5 p-3 ring-1 ring-gold/50 shadow-[0_0_24px_rgba(255,196,64,0.25)]" style={{ animationDelay: "0.4s" }}>
              <div className="text-[10px] font-extrabold tracking-[0.3em] text-gold">UNLOCKED</div>
              {gained.weapon && (
                <div className="mt-1.5 flex items-center gap-3">
                  <WeaponIcon id={gained.weapon} size={36} />
                  <div className="min-w-0">
                    <div className="text-[15px] font-extrabold">{weaponDef(gained.weapon).name} <span className="font-brush text-vermilion">{weaponDef(gained.weapon).kanji}</span></div>
                    <div className="text-[12px] font-medium text-paper/65">{weaponDef(gained.weapon).speciality}</div>
                  </div>
                </div>
              )}
              {ability && (
                <div className="mt-1 text-[14px] font-extrabold"><span className="font-brush text-gold">{ability.kanji}</span> {ability.name}</div>
              )}
              {gained.reward && <div className="mt-1 text-[14px] font-extrabold"><span className="font-brush text-gold">極</span> Weapon mastery</div>}
            </div>
          )}

          {onNext ? (
            <>
              {/* what waits next: its card, its name, a reason to go on */}
              {(() => {
                const nx = levelDef(lvl.n + 1);
                return (
                  <button onClick={onNext} className="stamp shine relative mt-4 flex w-full items-center gap-3 overflow-hidden rounded-2xl bg-[#14111a] p-2 pr-3 text-left ring-1 ring-[#ffd56a]/50 shadow-[0_0_22px_rgba(255,196,64,0.22)]" style={{ animationDelay: "1.1s" }}>
                    <img src={chapterArt(lvl.n + 1)} alt="" aria-hidden draggable={false} className="h-16 w-16 shrink-0 rounded-xl object-cover" style={{ objectPosition: "50% 30%" }} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-extrabold tracking-[0.26em] text-gold">NEXT · CHAPTER {lvl.n + 1}</span>
                      <span className="mt-0.5 block truncate font-comic text-[19px] leading-tight text-paper">{nx.title}</span>
                      <span className="block truncate text-[11.5px] font-semibold text-paper/65">{nx.focus}</span>
                    </span>
                  </button>
                );
              })()}
              <button onClick={onNext} className="btn-ink next-pulse mt-3 flex h-14 w-full items-center justify-center text-[17px]">
                <span style={{ paddingLeft: "0.18em" }}>NEXT · LEVEL {lvl.n + 1}</span>
              </button>
            </>
          ) : (
            <div className="mt-4 rounded-2xl bg-paper/[0.06] px-3 py-2.5 text-center text-[12px] font-bold text-paper/65">
              {lvl.n < 10 ? `Level ${lvl.n + 1} is still being built. Your progress is saved.` : "The journey is complete."}
            </div>
          )}
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button onClick={onReplay} className="h-11 rounded-full text-[12px] font-extrabold tracking-[0.18em] text-paper/85 ring-1 ring-paper/25 transition-transform active:scale-[0.97]">REPLAY</button>
            <button onClick={onMap} className="h-11 rounded-full text-[12px] font-extrabold tracking-[0.18em] text-paper/85 ring-1 ring-paper/25 transition-transform active:scale-[0.97]">CAMPAIGN</button>
          </div>
        </div>
      </div>
    </div>
  );
}
