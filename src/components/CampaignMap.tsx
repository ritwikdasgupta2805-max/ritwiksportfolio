"use client";
import { audio } from "@/game/audio/AudioManager";
import { SettingsCorner } from "./Settings";
import Stars, { Star } from "./Stars";
import { starGoals } from "@/game/stars";
import { rewarded } from "@/lib/ads";
import { ARMS_BOOST } from "@/game/sim/config";
import RewardButton from "./RewardButton";
import { chapterArt } from "./chapterArt";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BOSSES, LEVELS, WEAPONS, levelDef, worldDef, type LevelDef, type WeaponId } from "@/game/sim/campaign";
import { WEAPON } from "@/game/sim/config";
import type { SaveData } from "@/lib/save";
import WeaponIcon from "./WeaponIcon";

export type LevelStatus = "cleared" | "open" | "locked" | "soon";

export function levelStatus(l: LevelDef, save: SaveData): LevelStatus {
  const c = save.campaign.cleared;
  if (l.n <= c) return l.ready ? "cleared" : "soon";
  if (l.n === c + 1) return l.ready ? "open" : "soon";
  return l.ready ? "locked" : "soon";
}

/** each level's chapter card art (480 × 720 cards cut from one supplied sheet, 640 × 960 here) */
const CARD = chapterArt;
const KANJI_NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

/**
 * The campaign as chapters: one tall card per level, side by side, swiped through. Reached chapters show their
 * art in full colour; the next one waits with its PLAY; the ones ahead are dark silhouettes behind a lock, and
 * the ones not made yet say so. Tap a reached chapter: its card rises with the arms to carry, and BEGIN.
 */
export default function CampaignMap({ save, focus, onSelect, onBack, onSettings, onAchievements }: { save: SaveData; focus?: number | null; onSelect: (n: number, weapon: WeaponId | null, extraLife?: boolean, doubleArms?: boolean) => void; onBack?: () => void; onSettings?: () => void; onAchievements?: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [note, setNote] = useState<{ text: string; key: number } | null>(null);
  const [centre, setCentre] = useState(1);
  const c = save.campaign;
  const levels = LEVELS.slice(0, 10);
  const st = (n: number) => levelStatus(levelDef(n), save);
  const current = levels.find((l) => st(l.n) === "open")?.n ?? Math.min(levels.length, c.cleared + 1);
  const here = focus && focus <= levels.length ? focus : current;

  // open on the chapter he has come from (else the next one), centred
  useLayoutEffect(() => {
    const el = scroller.current;
    const card = el?.querySelector<HTMLElement>(`[data-n='${here}']`);
    if (!el || !card) return;
    el.scrollLeft = card.offsetLeft + card.offsetWidth / 2 - el.clientWidth / 2;
    setCentre(here);
  }, [here]);
  // which chapter is in the middle now (for the backdrop and the dots)
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 1, bd = Infinity;
    el.querySelectorAll<HTMLElement>("[data-n]").forEach((card) => {
      const d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - mid);
      if (d < bd) {
        bd = d;
        best = Number(card.dataset.n);
      }
    });
    if (best !== centre) setCentre(best);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        if (pick) audio.sheetClose();
        if (pick) setPick(null);
        else onBack?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack, pick]);
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 2200);
    return () => window.clearTimeout(t);
  }, [note]);

  const tap = (n: number) => {
    const s = st(n);
    if (s === "open" || s === "cleared") {
      audio.sheetOpen();
      return setPick(n);
    }
    audio.knock();
    setNote({ key: Date.now(), text: s === "soon" ? `Chapter ${n} is still being made` : `Clear Chapter ${current} to reach Chapter ${n}` });
  };
  const lit = (n: number) => ["open", "cleared"].includes(st(n));

  return (
    <div className="fade-in absolute inset-0 z-30 overflow-hidden bg-ink">
      {/* the chapter in the middle, blurred behind everything */}
      <img
        key={centre}
        src={CARD(centre)}
        alt=""
        aria-hidden
        className="fade-in pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover"
        style={{ filter: lit(centre) ? "blur(28px) brightness(0.4) saturate(1.2)" : "blur(28px) brightness(0.16) grayscale(1)" }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/70 via-transparent to-ink/80" />

      {/* header */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 px-4" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        {onBack && (
          <button onClick={onBack} className="grid h-10 w-10 place-items-center rounded-full bg-ink/70 text-paper ring-1 ring-paper/25" aria-label="Back to home">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        )}
      </div>
      {onSettings && <SettingsCorner onOpen={onSettings} onAchievements={onAchievements} />}

      {/* the title, just above the chapters and lined up with the card in the middle; then the chapters */}
      <div className="absolute inset-x-0 flex flex-col justify-center" style={{ top: "calc(max(12px, env(safe-area-inset-top)) + 56px)", bottom: "calc(max(12px, env(safe-area-inset-bottom)) + 30px)" }}>
      <div className="shrink-0 pb-2" style={{ paddingInline: "calc(50vw - min(34vw, 20vh))" }}>
        <div className="plates whitespace-nowrap font-comic text-[clamp(26px,8.4vw,36px)] leading-none tracking-[0.04em] text-paper [@media(max-height:500px)]:text-[26px]">THE CAMPAIGN</div>
        <div className="mt-1 whitespace-nowrap text-[11.5px] font-bold tracking-[0.2em] text-paper/70">
          {c.cleared} / {levels.length} CHAPTERS CLEARED
        </div>
      </div>
      <div
        ref={scroller}
        onScroll={onScroll}
        className="cc-strip relative flex min-h-0 shrink snap-x snap-mandatory items-center gap-4 overflow-x-auto"
        style={{ height: "calc(min(68vw, 40vh) * 1.5 + 12px)", touchAction: "pan-x", paddingInline: "calc(50vw - min(34vw, 20vh))" }}
      >
        {levels.map((l) => {
          const s = st(l.n);
          const on = lit(l.n);
          const best = c.levelBest[l.n] ?? 0;
          const boss = l.kind === "boss";
          const w = worldDef(l.world);
          const big = centre === l.n;
          return (
            <button
              key={l.n}
              data-n={l.n}
              onClick={() => tap(l.n)}
              aria-label={`Chapter ${l.n}, ${l.title}: ${s === "open" ? "play" : s === "cleared" ? "cleared" : s === "soon" ? "coming soon" : "locked"}`}
              className="relative shrink-0 snap-center overflow-hidden rounded-2xl text-left transition-transform duration-300"
              style={{
                width: "min(68vw, 40vh)",
                aspectRatio: "2 / 3",
                containerType: "inline-size",
                transform: big ? "scale(1)" : "scale(0.9)",
                boxShadow: s === "open" ? "0 0 0 2px #e0344e, 0 14px 40px rgba(0,0,0,0.6)" : "0 0 0 1px rgba(246,239,224,0.18), 0 14px 40px rgba(0,0,0,0.6)",
              }}
            >
              <img
                src={CARD(l.n)}
                alt=""
                draggable={false}
                loading={Math.abs(l.n - here) > 2 ? "lazy" : "eager"}
                className="absolute inset-0 h-full w-full select-none object-cover"
                style={{ filter: on ? "none" : s === "soon" ? "grayscale(1) brightness(0.22) contrast(1.3)" : "grayscale(1) brightness(0.3) contrast(1.2)" }}
              />
              {/* ink washes top and bottom for the lettering */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[26%] bg-gradient-to-b from-ink/75 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-ink via-ink/75 to-transparent" />

              {/* the chapter's number: a red seal and its kanji numeral */}
              <div className="absolute flex items-center gap-[3cqw]" style={{ left: "5cqw", top: "5cqw" }}>
                <span className={`grid h-[16cqw] w-[16cqw] place-items-center rounded-full font-comic text-[9cqw] leading-none text-paper shadow-[0_2px_8px_rgba(0,0,0,0.5)] ${on ? "bg-vermilion" : "bg-paper/15"}`}>{l.n}</span>
                <span className={`font-brush text-[5cqw] tracking-[0.2em] ${on ? "text-paper/85" : "text-paper/40"}`}>第{KANJI_NUM[l.n - 1]}章</span>
              </div>
              {/* its state */}
              <div className="absolute text-[3.8cqw]" style={{ right: "5cqw", top: "6.5cqw" }}>
                {s === "cleared" && (
                  <span className="flex items-center rounded-full bg-ink/80 px-[2.4cqw] py-[1.2cqw] ring-1 ring-gold/30">
                    <Stars n={c.levelStars?.[l.n] ?? 1} size={15} gap={2} />
                  </span>
                )}
                {s === "soon" && <span className="rounded-full bg-ink/80 px-[3cqw] py-[0.8cqw] font-extrabold tracking-[0.18em] text-gold/85 ring-1 ring-gold/30">COMING SOON</span>}
              </div>
              {s === "locked" && (
                <div className="absolute inset-0 grid place-items-center">
                  <span className="grid h-[20cqw] w-[20cqw] place-items-center rounded-full bg-ink/70 ring-1 ring-paper/25">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f6efe0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                    </svg>
                  </span>
                </div>
              )}

              {/* title */}
              <div className="absolute inset-x-0 bottom-0" style={{ padding: "6cqw" }}>
                <div className={`font-brush text-[11cqw] leading-none ${on ? (boss ? "text-vermilion" : "text-paper/90") : "text-paper/25"}`}>{boss ? "決闘" : w.kanji}</div>
                <div className={`mt-[2cqw] font-comic text-[9cqw] leading-[1.05] tracking-[0.04em] ${on ? "text-paper" : "text-paper/45"}`}>{l.title.toUpperCase()}</div>
                <div className={`mt-[1.5cqw] text-[4.2cqw] font-bold leading-snug ${on ? "text-paper/65" : "text-paper/30"}`}>
                  {boss && l.bosses ? l.bosses.map((b) => BOSSES[b].name).join(" → ") : l.focus}
                </div>
                <div className="mt-[3.5cqw] flex items-center justify-between text-[4cqw]">
                  {s === "open" && <span className="rounded-full bg-vermilion px-[4cqw] py-[1.2cqw] font-extrabold tracking-[0.2em] text-paper">▶︎ PLAY</span>}
                  {s === "cleared" && <span className="font-extrabold tracking-[0.16em] text-paper/70">BEST {best.toLocaleString()} · PLAY AGAIN</span>}
                  {s === "locked" && <span className="font-extrabold tracking-[0.16em] text-paper/40">CLEAR CHAPTER {current} FIRST</span>}
                  {s === "soon" && <span className="font-extrabold tracking-[0.16em] text-paper/35">IN THE MAKING</span>}
                  {l.unlocks?.weapon && <span className={on ? "" : "opacity-30"}><WeaponIcon id={l.unlocks.weapon} size={22} dim={!on} /></span>}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      </div>

      {/* where you are among the ten */}
      <div className="absolute inset-x-0 flex justify-center gap-1.5" style={{ bottom: "calc(max(12px, env(safe-area-inset-bottom)) + 8px)" }}>
        {levels.map((l) => {
          const s = st(l.n);
          return (
            <span
              key={l.n}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{ width: centre === l.n ? 18 : 6, background: s === "cleared" ? "#f6efe0" : s === "open" ? "#e0344e" : "rgba(246,239,224,0.25)" }}
            />
          );
        })}
      </div>

      {note && (
        <div key={note.key} className="fade-in pointer-events-none absolute inset-x-0 bottom-14 z-10 flex justify-center px-6" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <div className="rounded-full bg-ink/90 px-4 py-2 text-[12px] font-bold tracking-[0.08em] text-paper ring-1 ring-paper/20">{note.text}</div>
        </div>
      )}

      {pick !== null && <LevelSheet save={save} n={pick} onClose={() => setPick(null)} onBegin={(w, extra, arms6) => {
            audio.begin();
            onSelect(pick, w, extra, arms6);
          }} />}
    </div>
  );
}

/** a reached level: what it is, what it gives, the arms to carry, and BEGIN */
function LevelSheet({ save, n, onClose: close, onBegin }: { save: SaveData; n: number; onClose: () => void; onBegin: (w: WeaponId | null, extraLife: boolean, doubleArms: boolean) => void }) {
  // a fourth life for this attempt, if the player chooses to watch an ad for it
  const [extra, setExtra] = useState(false);
  const [watching, setWatching] = useState(false);
  // and six weapon uses to start (an ad of its own, offered where the weapon is chosen)
  const [arms6, setArms6] = useState(false);
  const [watching6, setWatching6] = useState(false);
  // closing: the sheet slides back down (and the dark lifts) before it goes
  const [closing, setClosing] = useState(false);
  const onClose = () => {
    if (closing) return;
    audio.sheetClose();
    setClosing(true);
    setTimeout(close, 240);
  };
  // swipe down to close: the sheet follows the finger; let go far or fast enough and it carries on down
  const [drag, setDrag] = useState(0);
  const [swiped, setSwiped] = useState(false);
  const [held, setHeld] = useState(false);
  const dragRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const el = dragRef.current;
    if (!el) return;
    let y0 = 0, x0 = 0, t0 = 0, dy = 0, mode: "?" | "y" | "x" = "x";
    const start = (x: number, y: number) => { x0 = x; y0 = y; t0 = performance.now(); dy = 0; mode = "?"; };
    const move = (x: number, y: number, e: Event) => {
      if (mode === "x") return;
      const ddx = x - x0, ddy = y - y0;
      if (mode === "?") {
        if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return;
        mode = ddy > 0 && Math.abs(ddy) > Math.abs(ddx) ? "y" : "x";
        if (mode === "x") return;
        setHeld(true);
      }
      if (e.cancelable) e.preventDefault();
      dy = Math.max(0, ddy);
      setDrag(dy);
    };
    const end = () => {
      if (mode !== "y") { mode = "x"; return; }
      mode = "x";
      setHeld(false);
      const v = dy / Math.max(1, performance.now() - t0);
      if (dy > Math.min(140, el.offsetHeight * 0.25) || (v > 0.6 && dy > 30)) {
        setSwiped(true);
        setDrag(el.offsetHeight + 40);
        closeRef.current();
      } else setDrag(0);
    };
    const ts = (e: TouchEvent) => e.touches.length === 1 && start(e.touches[0].clientX, e.touches[0].clientY);
    const tm = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, e);
    let mouse = false;
    const md = (e: PointerEvent) => { if (e.pointerType === "mouse") { mouse = true; start(e.clientX, e.clientY); } };
    const mm = (e: PointerEvent) => { if (mouse) move(e.clientX, e.clientY, e); };
    const mu = () => { if (mouse) { mouse = false; end(); } };
    el.addEventListener("touchstart", ts, { passive: true });
    el.addEventListener("touchmove", tm, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    el.addEventListener("pointerdown", md);
    window.addEventListener("pointermove", mm);
    window.addEventListener("pointerup", mu);
    return () => {
      el.removeEventListener("touchstart", ts);
      el.removeEventListener("touchmove", tm);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("pointerdown", md);
      window.removeEventListener("pointermove", mm);
      window.removeEventListener("pointerup", mu);
    };
  }, []);
  const lvl = levelDef(n);
  const w = worldDef(lvl.world);
  const boss = lvl.kind === "boss";
  // a level that introduces a weapon hands it over: it counts as carried already
  const unlocked = [...save.campaign.unlockedWeapons, ...(lvl.introduces ? [lvl.introduces] : [])];
  // from Level 5 the chain kunai replaces the throwing knives
  const replaced = (id: WeaponId) => lvl.n >= 5 && id === "knives";
  const arms = WEAPONS.filter((x) => unlocked.includes(x.id) && !replaced(x.id));
  const pref = lvl.introduces ?? (save.campaign.equipped === "knives" && lvl.n >= 5 ? "chain-kunai" : save.campaign.equipped);
  const [sel, setSel] = useState<WeaponId | null>(pref && arms.some((a) => a.id === pref) ? pref : arms[0]?.id ?? null);
  const best = save.campaign.levelBest[n] ?? 0;
  const earned = save.campaign.levelStars?.[n] ?? (save.campaign.cleared >= n ? 1 : 0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        onBegin(sel, extra, arms6 && sel !== null);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [sel, onBegin]);
  const gives = lvl.introduces ? { tag: "NEW", id: lvl.introduces } : lvl.unlocks?.weapon ? { tag: "REWARD", id: lvl.unlocks.weapon } : null;
  return (
    <div className="absolute inset-0 z-10">
      <button className={`${closing ? "cm-fade-out" : "fade-in"} absolute inset-0 bg-ink/60`} style={drag && !closing ? { opacity: Math.max(0.3, 1 - drag / 500) } : undefined} onClick={onClose} aria-label="Close" />
      {/* pinned to the bottom from its first frame (it only ever slides up from there) */}
      <div ref={dragRef} className="absolute inset-x-0 bottom-0" style={{ transform: drag ? `translateY(${drag}px)` : undefined, transition: held ? "none" : "transform 0.24s cubic-bezier(.2,.8,.2,1)" }}>
      <div className={`${closing && !swiped ? "cm-fall" : "cm-rise"} relative mx-auto w-full max-w-md overflow-hidden rounded-t-3xl bg-[#0d0c12] text-paper shadow-[0_-10px_40px_rgba(0,0,0,0.6)] ring-1 ring-paper/10`} style={{ paddingBottom: "max(18px, env(safe-area-inset-bottom))" }}>
        {/* the chapter's own painting across the top, its name over it, the best and the reward in its corner */}
        <div className="relative h-[156px] overflow-hidden">
          <img src={CARD(n)} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: "50% 30%" }} />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0c12] via-[#0d0c12]/40 to-transparent" />
          <div className="absolute inset-x-0 top-2.5 flex justify-center"><span className="h-1 w-10 rounded-full bg-paper/50" /></div>
          <div className="absolute inset-x-5 bottom-3 flex items-end gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-vermilion font-comic text-[22px] leading-none text-paper shadow-[0_2px_10px_rgba(0,0,0,0.5)]">{n}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-comic text-[clamp(19px,6vw,24px)] leading-[1.05] text-paper">{lvl.title.toUpperCase()}</div>
              {best > 0 && <div className="tabular mt-1 text-[11px] font-extrabold tracking-[0.16em] text-gold/90">BEST {best.toLocaleString()}</div>}
            </div>
          </div>
        </div>

        <div className="px-5">
          {/* the three stars to earn here, each over its goal; the ones already earned lit */}
          <div className="mt-4 grid grid-cols-3 overflow-hidden rounded-2xl bg-paper/[0.05] ring-1 ring-paper/[0.07]">
            {starGoals(lvl).map((g, i) => (
              <div key={g} className={`flex flex-col items-center px-2 py-3 text-center ${i ? "border-l border-paper/[0.07]" : ""}`}>
                <Star on={i < earned} size={20} />
                <span className={`mt-1.5 whitespace-nowrap text-[11.5px] font-semibold leading-tight ${i < earned ? "text-paper/85" : "text-paper/45"}`}>{g}</span>
              </div>
            ))}
          </div>

          {/* the weapon, as one thing: choose it, see what it gives, and (if wanted) double it */}
          <div className="mt-5 overflow-hidden rounded-2xl bg-paper/[0.05] ring-1 ring-paper/[0.07]">
            <div className="px-4 pt-3 text-[11px] font-bold tracking-[0.2em] text-paper/55">CARRY ONE WEAPON</div>
            <div className="flex gap-2 overflow-x-auto px-4 pb-3 pt-2" style={{ touchAction: "pan-x" }}>
            {[{ id: null as WeaponId | null, name: "Katana only", icon: "katana" as const }, ...arms.map((a) => ({ id: a.id as WeaponId | null, name: a.name, icon: a.id }))].map((a) => {
              const on = sel === a.id;
              return (
                <button
                  key={a.id ?? "katana"}
                  onClick={() => {
                    if (sel !== a.id) audio.tick();
                    setSel(a.id);
                  }}
                  aria-pressed={on}
                  className={`flex shrink-0 items-center gap-2 rounded-2xl py-2 pl-2.5 pr-3.5 outline-none transition-colors ${on ? "bg-paper/12 ring-2 ring-vermilion" : "bg-paper/[0.05] ring-1 ring-paper/10"}`}
                >
                  <WeaponIcon id={a.icon} size={26} dim={!on} />
                  <span className={`text-[13px] font-bold ${on ? "text-paper" : "text-paper/60"}`}>{a.name}</span>
                </button>
              );
            })}
            </div>
            {sel !== null ? (
              <div className="grid grid-cols-2 border-t border-paper/[0.07]">
                {/* the usual load and, beside it in the same words, what the ad makes it */}
                {(() => {
                  const offer = n > 1 && !lvl.horde;
                  const Load = ({ uses, cd, gold }: { uses: number; cd: number; gold: boolean }) => (
                    <>
                      <span className="flex items-center gap-[3px]">
                        {Array.from({ length: uses }, (_, i) => (
                          <span key={i} className={`h-2 w-2 rotate-45 rounded-[2px] ${gold ? "bg-gold" : "bg-vermilion"}`} />
                        ))}
                      </span>
                      <span className={`mt-1.5 block text-[13px] font-bold ${gold ? "text-gold" : "text-paper/85"}`}>{uses} uses</span>
                      <span className="block text-[11px] font-semibold text-paper/45">then {cd}s to recharge</span>
                    </>
                  );
                  return (
                    <>
                      <div className={`px-4 py-2.5 ${offer ? "" : "col-span-2"}`} style={{ opacity: arms6 ? 0.4 : 1, transition: "opacity 0.3s" }}>
                        <Load uses={WEAPON.charges} cd={WEAPON.cooldown} gold={false} />
                      </div>
                      {offer && (
                        <button
                          disabled={arms6 || watching6}
                          onClick={async () => {
                            audio.tap();
                            setWatching6(true);
                            const ok = await rewarded("double-arms");
                            setWatching6(false);
                            if (ok) setArms6(true);
                          }}
                          className={`relative border-l px-4 py-2.5 text-left transition-colors active:bg-gold/[0.08] ${arms6 ? "border-gold/30 bg-gold/[0.1]" : "border-paper/[0.07] bg-[#17140f]"}`}
                        >
                          {/* what it costs, in the corner */}
                          <span className={`absolute right-2.5 top-2.5 flex h-[18px] items-center gap-[3px] rounded-full px-1.5 text-[8.5px] font-extrabold tracking-[0.08em] ${arms6 ? "bg-gold/25 text-gold" : "bg-gold text-ink"}`}>
                            {arms6 ? (
                              "✓ ON"
                            ) : watching6 ? (
                              "…"
                            ) : (
                              <>
                                <svg width="7" height="7" viewBox="0 0 24 24" aria-hidden>
                                  <path d="M6 4v16l14-8z" fill="currentColor" />
                                </svg>
                                AD
                              </>
                            )}
                          </span>
                          <Load uses={ARMS_BOOST.charges} cd={ARMS_BOOST.cooldown} gold />
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="border-t border-paper/[0.07] px-4 py-2.5 text-[11.5px] font-semibold text-paper/45">The katana alone: nothing to spend, nothing to recharge</div>
            )}
          </div>

          {/* optional, never in the way: an ad for a fourth life (not on the very first chapter: no ad before the first run) */}
          {n > 1 && (
            <RewardButton
              className="mt-5"
              title={extra ? "4 LIVES READY" : "START WITH 4 LIVES"}
              sub={extra ? "For this attempt" : "Watch a short ad"}
              done={extra}
              busy={watching}
              reward={
                <span className="flex items-center gap-0.5 font-brush text-[15px] leading-none">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={i === 3 ? "text-gold" : "text-vermilion/80"}>命</span>
                  ))}
                </span>
              }
              onClick={async () => {
                audio.tap();
                setWatching(true);
                const ok = await rewarded("extra-life");
                setWatching(false);
                if (ok) setExtra(true);
              }}
            />
          )}
          <button onClick={() => onBegin(sel, extra, arms6 && sel !== null)} className={`btn-ink ${n > 1 ? "mt-3" : "mt-5"} flex h-14 w-full items-center justify-center text-[18px]`}>
            <span style={{ paddingLeft: "0.18em" }}>BEGIN</span>
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
