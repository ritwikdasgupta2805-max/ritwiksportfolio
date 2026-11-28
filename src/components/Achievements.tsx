"use client";
import { useEffect, useMemo, useState } from "react";
import { audio } from "@/game/audio/AudioManager";
import { ACHIEVEMENTS, CATEGORIES, isDone, type Achievement, type Tier } from "@/game/achievements";
import type { SaveData } from "@/lib/save";
import { GoldBurst } from "./Celebrate";

const TIER: Record<Tier, { name: string; hi: string; lo: string; ink: string; glow: string }> = {
  bronze: { name: "Bronze", hi: "#f0b27a", lo: "#7a3f1a", ink: "#f3c08f", glow: "rgba(224,140,80,0.35)" },
  silver: { name: "Silver", hi: "#f4f6f9", lo: "#7c8494", ink: "#e9edf3", glow: "rgba(210,220,235,0.35)" },
  gold: { name: "Gold", hi: "#ffe39a", lo: "#a8721a", ink: "#ffd56a", glow: "rgba(242,182,50,0.45)" },
  legend: { name: "Legendary", hi: "#ff7b8c", lo: "#6d0f26", ink: "#ff9aa8", glow: "rgba(224,52,78,0.55)" },
};

/**
 * A medal: a tier-coloured rim (notched like a coin), a dark face, the kanji in brush. Locked, it is a grey ghost
 * of itself with a small lock.
 */
export function Medal({ a, size = 64, on = true, shine = false }: { a: Achievement; size?: number; on?: boolean; shine?: boolean }) {
  const t = TIER[a.tier];
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {/* the painted medal (public/art/medals); locked, a dim grey ghost of itself */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`art/medals/${a.id}-v1.webp`}
        alt=""
        aria-hidden
        draggable={false}
        width={size}
        height={size}
        className="block h-full w-full select-none"
        style={on ? { filter: `drop-shadow(0 4px 10px ${t.glow})` } : { filter: "grayscale(1) brightness(0.55) contrast(0.9)", opacity: 0.55 }}
      />
      {on && shine && <span className="ach-shine pointer-events-none absolute inset-[6%] rounded-full" aria-hidden />}
      {!on && (
        <span className="absolute bottom-0 right-0 grid place-items-center rounded-full bg-[#1a1720] ring-1 ring-paper/25" style={{ width: size * 0.34, height: size * 0.34 }}>
          <svg width={size * 0.17} height={size * 0.17} viewBox="0 0 24 24" fill="none" stroke="#f6efe0" strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
        </span>
      )}
    </span>
  );
}

const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/**
 * Achievements: the medals are the show. At the top, the latest one earned, large under a slow ray of light, and
 * how many of the whole set are earned; then every medal by category, big, each earned one standing in its own
 * glow (locked ones dim, with how far along); and, at the foot, the endless journey's records.
 */
export default function Achievements({ save, onClose }: { save: SaveData; onClose: () => void }) {
  const [open, setOpen] = useState<Achievement | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.code === "Escape") {
        e.preventDefault();
        audio.sheetClose();
        if (open) setOpen(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose, open]);
  const got = save.achievements ?? {};
  const earned = ACHIEVEMENTS.filter((a) => got[a.id]);
  // the latest: the most recent date; among medals earned together, the highest tier, then the last in the list
  const rank: Record<Tier, number> = { bronze: 0, silver: 1, gold: 2, legend: 3 };
  const latest = useMemo(
    () => [...earned].sort((x, y) => got[y.id] - got[x.id] || rank[y.tier] - rank[x.tier] || ACHIEVEMENTS.indexOf(y) - ACHIEVEMENTS.indexOf(x))[0] ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [got],
  );
  return (
    <div className="fade-in absolute inset-0 z-[70] overflow-y-auto bg-[#0b0a10]" style={{ paddingTop: "max(12px, env(safe-area-inset-top))", paddingBottom: "max(32px, env(safe-area-inset-bottom))", touchAction: "pan-y" }} role="dialog" aria-label="Achievements">
      <div className="relative mx-auto w-full max-w-md px-4">
        <button onClick={() => (audio.sheetClose(), onClose())} className="relative z-10 grid h-10 w-10 place-items-center rounded-full bg-ink/70 text-paper ring-1 ring-paper/25" aria-label="Close achievements">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>

        {/* the showcase: the latest medal, large, in its light */}
        <div className="relative -mt-4 flex flex-col items-center pb-2 text-center">
          {latest ? (
            <>
              <button onClick={() => (audio.sheetOpen(), setOpen(latest))} className="relative grid h-[230px] w-[230px] place-items-center" aria-label={`${latest.title}, the latest medal`}>
                <span className="ach-rays absolute inset-0 rounded-full" style={{ ["--ray" as string]: TIER[latest.tier].glow }} aria-hidden />
                <span className="absolute inset-[18%] rounded-full" style={{ background: `radial-gradient(circle, ${TIER[latest.tier].glow}, transparent 70%)` }} aria-hidden />
                <span className="ach-float relative">
                  <Medal a={latest} size={150} shine />
                </span>
              </button>
              <div className="-mt-1 text-[10.5px] font-extrabold tracking-[0.3em]" style={{ color: TIER[latest.tier].ink }}>LATEST MEDAL</div>
              <div className="mt-1 font-comic text-[28px] leading-none text-paper">{latest.title.toUpperCase()}</div>
              <div className="mt-1.5 text-[13px] font-medium text-paper/60">{latest.body}</div>
            </>
          ) : (
            <div className="pb-4 pt-14">
              <div className="font-comic text-[28px] leading-none text-paper">ACHIEVEMENTS</div>
              <div className="mt-2 text-[13px] font-medium text-paper/55">Your medals will gather here.</div>
            </div>
          )}
          {/* the whole set */}
          <div className="mt-5 w-full max-w-[260px]">
            <div className="h-[5px] overflow-hidden rounded-full bg-paper/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#a8721a] to-[#ffd56a]" style={{ width: `${(earned.length / ACHIEVEMENTS.length) * 100}%` }} />
            </div>
            <div className="tabular mt-2 text-[11px] font-extrabold tracking-[0.22em] text-paper/55">
              {earned.length} OF {ACHIEVEMENTS.length} MEDALS
            </div>
          </div>
        </div>

        {CATEGORIES.map((c) => {
          const list = ACHIEVEMENTS.filter((a) => a.cat === c.id);
          const n = list.filter((a) => got[a.id]).length;
          return (
            <section key={c.id} className="mt-8">
              <div className="mb-1 flex items-baseline justify-between px-1">
                <span className="text-[12px] font-extrabold tracking-[0.26em] text-paper/80">{c.name.toUpperCase()}</span>
                <span className="tabular text-[11px] font-bold text-paper/40">
                  {n} / {list.length}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-x-1 gap-y-3">
                {list.map((a) => {
                  const on = !!got[a.id];
                  const p = a.progress(save);
                  return (
                    <button key={a.id} onClick={() => (audio.sheetOpen(), setOpen(a))} className="group flex flex-col items-center px-1 pt-3 text-center transition-transform active:scale-[0.96]">
                      <span className="relative grid h-[104px] w-[104px] place-items-center">
                        {/* an earned medal stands in its own pool of light */}
                        {on && <span className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle, ${TIER[a.tier].glow}, transparent 68%)` }} aria-hidden />}
                        <Medal a={a} size={on ? 92 : 80} on={on} />
                      </span>
                      <span className={`mt-1 line-clamp-2 min-h-[2.5em] text-[12px] font-extrabold leading-tight ${on ? "text-paper" : "text-paper/45"}`}>{a.title}</span>
                      {on ? (
                        <span className="mt-0.5 text-[10px] font-bold tracking-[0.06em]" style={{ color: TIER[a.tier].ink, opacity: 0.85 }}>
                          {when(got[a.id])}
                        </span>
                      ) : a.counted ? (
                        <span className="mt-1 w-full max-w-[84px]">
                          <span className="block h-[3px] overflow-hidden rounded-full bg-paper/10">
                            <span className="block h-full rounded-full bg-vermilion" style={{ width: `${Math.min(100, (p.value / p.goal) * 100)}%` }} />
                          </span>
                          <span className="tabular mt-1 block text-[9.5px] font-bold text-paper/35">
                            {p.value.toLocaleString()} / {p.goal.toLocaleString()}
                          </span>
                        </span>
                      ) : (
                        <span className="mt-0.5 text-[9.5px] font-bold tracking-[0.14em] text-paper/25">LOCKED</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* the endless journey's records, at the foot */}
        <section className="mt-10">
          <div className="mb-3 flex items-baseline justify-between px-1">
            <span className="text-[12px] font-extrabold tracking-[0.26em] text-paper/80">ENDLESS RECORDS</span>
          </div>
          <Records save={save} />
        </section>
      </div>

      {open && <MedalDetail a={open} save={save} onClose={() => (audio.sheetClose(), setOpen(null))} />}
    </div>
  );
}

/** one medal up close */
function MedalDetail({ a, save, onClose }: { a: Achievement; save: SaveData; onClose: () => void }) {
  const at = save.achievements?.[a.id];
  const p = a.progress(save);
  const done = !!at || isDone(a, save);
  const t = TIER[a.tier];
  return (
    <div className="fixed inset-0 z-[72] flex items-center justify-center p-6">
      <button className="fade-in absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} aria-label="Close" />
      <div className="rise-in relative w-full max-w-[320px] overflow-hidden rounded-3xl bg-[#121018] px-6 pb-6 pt-8 text-center text-paper ring-1 ring-paper/12 shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40" style={{ background: done ? `radial-gradient(70% 100% at 50% 0%, ${t.glow}, transparent 70%)` : undefined }} aria-hidden />
        <div className="relative flex justify-center">
          <span className={done ? "stamp" : ""}>
            <Medal a={a} size={132} on={done} shine={done} />
          </span>
        </div>
        <div className="relative mt-4 text-[10.5px] font-extrabold tracking-[0.3em]" style={{ color: done ? t.ink : "rgba(246,239,224,0.4)" }}>
          {t.name.toUpperCase()}
        </div>
        <div className="relative mt-1.5 font-comic text-[26px] leading-tight">{a.title.toUpperCase()}</div>
        <div className="relative mt-2 text-[14px] font-medium leading-snug text-paper/70">{a.body}</div>
        {done ? (
          <div className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-gold/10 px-3.5 py-1.5 text-[11px] font-extrabold tracking-[0.16em] text-gold ring-1 ring-gold/30">
            EARNED {at ? when(at).toUpperCase() : ""}
          </div>
        ) : (
          <div className="relative mx-auto mt-4 w-full">
            <div className="h-[6px] overflow-hidden rounded-full bg-paper/10">
              <div className="h-full rounded-full bg-vermilion" style={{ width: `${Math.min(100, (p.value / Math.max(1, p.goal)) * 100)}%` }} />
            </div>
            <div className="tabular mt-1.5 text-[11.5px] font-bold text-paper/50">{a.counted ? `${p.value.toLocaleString()} / ${p.goal.toLocaleString()}` : "Not yet earned"}</div>
          </div>
        )}
        <button onClick={onClose} className="btn-ink relative mt-5 flex h-11 w-full items-center justify-center text-[13px]">
          <span style={{ paddingLeft: "0.18em" }}>CLOSE</span>
        </button>
      </div>
    </div>
  );
}

/** the endless journey's records: the ten best, and the global boards to come */
function Records({ save }: { save: SaveData }) {
  const runs = save.topRuns ?? [];
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Best score", save.bestScore.toLocaleString()],
          ["Furthest", `${save.bestDistance.toLocaleString()} m`],
          ["Journeys", save.runs.toLocaleString()],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-[#121018] px-3 py-3 ring-1 ring-paper/10">
            <div className="tabular truncate font-comic text-[19px] leading-none text-paper">{v}</div>
            <div className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-paper/45">{k}</div>
          </div>
        ))}
      </div>

      <div className="mb-2.5 mt-6 flex items-center gap-3">
        <span className="text-[11px] font-extrabold tracking-[0.24em] text-paper/55">YOUR BEST JOURNEYS</span>
        <span className="h-px flex-1 bg-paper/15" />
      </div>
      {runs.length ? (
        <div className="overflow-hidden rounded-3xl bg-[#121018] ring-1 ring-paper/10">
          {runs.map((r, i) => (
            <div key={r.at + "-" + i} className={`flex items-center gap-3 px-4 py-3 ${i ? "border-t border-paper/[0.06]" : ""}`}>
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-comic text-[16px] leading-none ${i === 0 ? "text-ink" : "text-paper"}`}
                style={{ background: i === 0 ? "linear-gradient(135deg,#ffe39a,#a8721a)" : i === 1 ? "linear-gradient(135deg,#f4f6f9,#7c8494)" : i === 2 ? "linear-gradient(135deg,#f0b27a,#7a3f1a)" : "rgba(246,239,224,0.08)", color: i < 3 ? "#16131c" : undefined }}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="tabular block font-comic text-[19px] leading-none text-paper">{r.score.toLocaleString()}</span>
                <span className="tabular mt-1 block text-[11.5px] font-semibold text-paper/50">
                  {r.distance.toLocaleString()} m · {r.kills} cut down
                </span>
              </span>
              <span className="shrink-0 text-[10.5px] font-bold text-paper/35">{when(r.at)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-3xl bg-[#121018] px-5 py-8 text-center ring-1 ring-paper/10">
          <div className="text-[14px] font-bold text-paper/70">No endless journeys yet</div>
          <div className="mt-1 text-[12.5px] font-medium text-paper/45">Your ten best runs will be kept here.</div>
        </div>
      )}

      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-paper/[0.04] px-4 py-3 ring-1 ring-paper/[0.08]">
        <span className="text-[12px] font-semibold leading-snug text-paper/55">Global leaderboards, against players everywhere, arrive with the app through Game Center and Google Play Games.</span>
      </div>
    </>
  );
}

/**
 * A medal just earned: it drops in at the top of the screen, stamps, chimes, and goes (one at a time, in order).
 */
export function AchievementToast({ queue, onDone, onOpen }: { queue: Achievement[]; onDone: () => void; onOpen: () => void }) {
  const a = queue[0];
  useEffect(() => {
    if (!a) return;
    audio.unlockChime(0.15);
    const t = setTimeout(onDone, 3400);
    return () => clearTimeout(t);
  }, [a, onDone]);
  if (!a) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[75] flex justify-center px-4" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
      <button key={a.id} onClick={onOpen} className="ach-toast pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-gradient-to-r from-[#1d1810]/95 to-[#121018]/95 py-2.5 pl-2.5 pr-4 text-left ring-1 ring-[#ffd56a]/60 shadow-[0_14px_40px_rgba(0,0,0,0.6),0_0_24px_rgba(255,196,64,0.25)] backdrop-blur">
        <span className="relative grid place-items-center">
          <GoldBurst size={170} power={1} delay={0.3} />
          <span className="stamp relative" style={{ animationDelay: "0.25s" }}>
            <span className="halo block">
              <Medal a={a} size={48} />
            </span>
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-extrabold tracking-[0.26em] text-gold">ACHIEVEMENT UNLOCKED</span>
          <span className="mt-0.5 block truncate font-comic text-[18px] leading-tight text-paper">{a.title.toUpperCase()}</span>
          <span className="block truncate text-[11.5px] font-semibold text-paper/55">{a.body}</span>
        </span>
      </button>
    </div>
  );
}
