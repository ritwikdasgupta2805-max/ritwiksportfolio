"use client";
import { useEffect, useRef } from "react";
import type { Hud, KageManager } from "@/game/KageManager";
import { WEAPON } from "@/game/sim/config";
import { weaponDef } from "@/game/sim/campaign";
import WeaponIcon from "./WeaponIcon";
import { buttonOpacity, buttonScale, iconsOnly, uiProgress } from "@/game/uiProgress";

/** the painted buttons: fetched and decoded as soon as the app loads (not when the first level starts), and
 *  kept, so they are on screen the instant the controls are */
const CTL_ART = ["slash", "jump", "sprint", "sprint-blank", "weapon"].map((k) => `art/ui/ctl-${k}.webp`);
const kept: HTMLImageElement[] = [];
if (typeof window !== "undefined") {
  for (const src of CTL_ART) {
    const im = new Image();
    im.decoding = "async";
    im.src = src;
    void im.decode?.().catch(() => {});
    kept.push(im);
  }
}

/**
 * Touch zones: the left half slashes, the right half jumps, and a button at the
 * bottom centre is held to sprint. Each is its own element, so thumbs work at once
 * (hold sprint with one thumb, jump with the other).
 */
/**
 * The ghost army (Level 8): he never moves, so there is no jump and no sprint. The katana is the big button,
 * bottom left where it always is (a tap anywhere outside the weapon buttons cuts too, so it can be hammered
 * without aiming), and every weapon he has sits in a row beside it, each showing its charges or, while it
 * recharges, a ring filling back round it.
 */
function HordeControls({ manager, arms }: { manager: KageManager; arms: NonNullable<Hud["arms"]> }) {
  const slashBtn = useRef<HTMLDivElement>(null);
  const press = (el: HTMLElement | null) => {
    el?.setAttribute("data-down", "1");
    window.setTimeout(() => el?.removeAttribute("data-down"), 110);
  };
  const pad = "max(22px, env(safe-area-inset-bottom))";
  const n = Math.max(1, arms.length);
  // the row shares what is left beside the katana (never wider than the run's own weapon button)
  const size = `min(64px, calc((100vw - 166px) / ${n} - 10px))`;
  return (
    <div
      className="absolute inset-x-0 bottom-0 top-16 z-[5]"
      style={{ touchAction: "none" }}
      aria-label="Slash"
      role="button"
      onPointerDown={(e) => {
        e.preventDefault();
        manager.press("slash");
        press(slashBtn.current);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="absolute left-5 flex items-center gap-3" style={{ bottom: pad }}>
        <div ref={slashBtn} className="ctl-btn ctl-art relative h-[104px] w-[104px] shrink-0 rounded-full">
          <img className="ctl-img" src="art/ui/ctl-slash.webp" alt="" width={121} height={121} draggable={false} decoding="sync" loading="eager" />
        </div>
        <div className="flex items-center gap-[10px]">
          {arms.map((w, i) => (
            <ArmButton key={w.id} manager={manager} w={w} i={i} size={size} />
          ))}
        </div>
      </div>
    </div>
  );
}

const pressDown = (el: HTMLElement | null) => {
  el?.setAttribute("data-down", "1");
  window.setTimeout(() => el?.removeAttribute("data-down"), 110);
};
/** one weapon of a row (the fights' and the endless run's): its charges, its recharge ring */
function ArmButton({ manager, w, i, size, ink }: { manager: KageManager; w: NonNullable<Hud["fightArms"]>[number]; i: number; size: string; ink?: string }) {
  const k = w.cd > 0 ? Math.max(0, Math.min(1, 1 - w.cd / WEAPON.cooldown)) : 1;
  return (
    <div
      className={`ctl-btn ctl-art relative grid shrink-0 place-items-center rounded-full ${w.cd > 0 || !w.usable ? "opacity-80" : ""}`}
      style={{ width: size, height: size }}
      role="button"
      aria-label={`${weaponDef(w.id).name}: ${w.cd > 0 ? `recharging, ${Math.ceil(w.cd)} seconds` : `${w.charges} left`}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        manager.useArm(i);
        pressDown(e.currentTarget);
      }}
    >
      <img className="ctl-img" src="art/ui/ctl-weapon-v2.webp" alt="" draggable={false} decoding="sync" loading="eager" style={{ width: "142%", height: "142%", filter: ink }} />
      {w.cd > 0 && (
        <>
          <span className="pointer-events-none absolute inset-0 rounded-full" style={{ background: `conic-gradient(transparent 0turn ${k}turn, rgba(8,6,12,0.62) ${k}turn 1turn)` }} aria-hidden />
          <svg className="pointer-events-none absolute left-1/2 top-1/2 h-[113%] w-[113%] -translate-x-1/2 -translate-y-1/2" viewBox="0 0 70 70" aria-hidden>
            <circle cx="35" cy="35" r="32" fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="4" />
            <circle cx="35" cy="35" r="32" fill="none" stroke="#f2c14e" strokeWidth="4" strokeDasharray={`${k * 201.06} 201.06`} transform="rotate(-90 35 35)" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 3px rgba(242,193,78,0.8))" }} />
          </svg>
        </>
      )}
      <span className="relative grid place-items-center" style={{ width: "48%", height: "48%", filter: ink }}>
        <WeaponIcon id={w.id} size={30} dim={w.cd > 0 || !w.usable} />
      </span>
      {w.cd <= 0 && (
        <span className="ctl-badge tabular" style={{ width: 20, height: 20, left: "calc(95.2% - 10px)", top: "calc(5.6% - 10px)", fontSize: 11 }}>
          {w.charges}
        </span>
      )}
    </div>
  );
}

/**
 * The endless run: every weapon in a row above the thumb buttons (as Level 10 has them), each with its own charges and
 * cooldown; the run's own buttons below are unchanged.
 */
function RunArms({ manager, arms, level }: { manager: KageManager; arms: NonNullable<Hud["fightArms"]>; level: number }) {
  const k = uiProgress(level), sc = buttonScale(k), op = buttonOpacity(k);
  const n = Math.max(1, arms.length);
  const size = `min(50px, calc((100vw - 28px) / ${n} - 8px))`;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-[6] flex justify-center gap-2"
      style={{ bottom: `calc(max(22px, env(safe-area-inset-bottom)) + ${Math.round(118 * sc)}px)`, opacity: op }}
    >
      {arms.map((w, i) => (
        <div key={w.id} className="pointer-events-auto">
          <ArmButton manager={manager} w={w} i={i} size={size} ink={`grayscale(${k.toFixed(2)})`} />
        </div>
      ))}
    </div>
  );
}

/** shown: how many buttons are up (first run: JUMP, then SLASH, then SPRINT, one a second); default all */
export default function Controls({ manager, showHints, weapon, stand = false, shown = 3, arms = null, fightArms = null, cue = null, level = 1 }: { manager: KageManager; showHints: boolean; weapon: Hud["weapon"]; stand?: boolean; shown?: number; arms?: Hud["arms"]; fightArms?: Hud["fightArms"]; cue?: "jump" | "dodge" | "slash" | "wait" | null; level?: number }) {
  if (arms) return <HordeControls manager={manager} arms={arms} />;
  // the endless run (level 0): its row of every weapon over the run's own buttons
  if (fightArms && level === 0)
    return (
      <>
        <RunControls manager={manager} showHints={showHints} weapon={null} stand={stand} shown={shown} cue={cue} level={level} />
        <RunArms manager={manager} arms={fightArms} level={level} />
      </>
    );
  return (
    <>
      <RunControls manager={manager} showHints={showHints} weapon={fightArms ? null : weapon} stand={stand} shown={shown} cue={cue} level={level} />
      {fightArms && <ArmsRow manager={manager} arms={fightArms} />}
    </>
  );
}

/**
 * A fight with all his weapons (the Gravekeeper): every weapon he carries in a row over the three buttons, each
 * with its charges or, recharging, a ring filling back round it. A tap uses that weapon at once.
 */
function ArmsRow({ manager, arms }: { manager: KageManager; arms: NonNullable<Hud["fightArms"]> }) {
  const n = Math.max(1, arms.length);
  const size = `min(50px, calc((100vw - 32px) / ${n} - 8px))`;
  return (
    <div className="pointer-events-none absolute inset-x-0 z-[7] flex justify-center gap-[8px] px-4" style={{ bottom: "calc(max(22px, env(safe-area-inset-bottom)) + 96px)" }}>
      {arms.map((w, i) => {
        const k = w.cd > 0 ? Math.max(0, Math.min(1, 1 - w.cd / WEAPON.cooldown)) : 1;
        return (
          <div
            key={w.id}
            className={`ctl-btn ctl-art pointer-events-auto relative grid shrink-0 place-items-center rounded-full ${w.cd > 0 || !w.usable ? "opacity-80" : ""}`}
            style={{ width: size, height: size, touchAction: "none" }}
            role="button"
            aria-label={`${weaponDef(w.id).name}: ${w.cd > 0 ? `recharging, ${Math.ceil(w.cd)} seconds` : `${w.charges} left`}`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              manager.useArm(i);
              const el = e.currentTarget;
              el.setAttribute("data-down", "1");
              window.setTimeout(() => el.removeAttribute("data-down"), 110);
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <img className="ctl-img" src="art/ui/ctl-weapon-v2.webp" alt="" draggable={false} decoding="sync" loading="eager" style={{ width: "142%", height: "142%" }} />
            {w.cd > 0 && (
              <>
                <span className="pointer-events-none absolute inset-0 rounded-full" style={{ background: `conic-gradient(transparent 0turn ${k}turn, rgba(8,6,12,0.62) ${k}turn 1turn)` }} aria-hidden />
                <svg className="pointer-events-none absolute left-1/2 top-1/2 h-[113%] w-[113%] -translate-x-1/2 -translate-y-1/2" viewBox="0 0 70 70" aria-hidden>
                  <circle cx="35" cy="35" r="32" fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="4" />
                  <circle cx="35" cy="35" r="32" fill="none" stroke="#f2c14e" strokeWidth="4" strokeDasharray={`${k * 201.06} 201.06`} transform="rotate(-90 35 35)" strokeLinecap="round" />
                </svg>
              </>
            )}
            <span className="relative grid place-items-center" style={{ width: "48%", height: "48%" }}>
              <WeaponIcon id={w.id} size={24} dim={w.cd > 0 || !w.usable} />
            </span>
            {w.cd <= 0 && (
              <span className="ctl-badge tabular" style={{ width: 20, height: 20, left: "calc(95.2% - 10px)", top: "calc(5.6% - 10px)", fontSize: 11 }}>
                {w.charges}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** in a fight: the button the moment calls for pulses */
const glow = (on: boolean) => (on ? " ctl-cue" : "");

function RunControls({ manager, showHints, weapon, stand = false, shown = 3, cue = null, level = 1 }: { manager: KageManager; showHints: boolean; weapon: Hud["weapon"]; stand?: boolean; shown?: number; cue?: "jump" | "dodge" | "slash" | "wait" | null; level?: number }) {
  // further into the game the buttons grow a little smaller and quieter, and from Level 4 lose their words
  const k = uiProgress(level), sc = buttonScale(k), op = buttonOpacity(k), bare = iconsOnly(level);
  const canThrow = !!weapon;
  const throwRef = useRef<HTMLDivElement>(null);
  const slashRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLDivElement>(null);
  const sprintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bind = (el: HTMLDivElement | null, action: "jump" | "slash") => {
      if (!el) return () => {};
      const btn = el.querySelector<HTMLElement>(".ctl-btn");
      let downs = 0;
      const down = (e: PointerEvent) => {
        e.preventDefault();
        manager.press(action);
        downs++;
        btn?.setAttribute("data-down", "1");
      };
      const up = (e: PointerEvent) => {
        e.preventDefault();
        downs = Math.max(0, downs - 1);
        if (!downs) btn?.removeAttribute("data-down");
      };
      const block = (e: Event) => e.preventDefault();
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
      el.addEventListener("pointerleave", up);
      el.addEventListener("touchstart", block, { passive: false });
      el.addEventListener("contextmenu", block);
      return () => {
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", up);
        el.removeEventListener("pointerleave", up);
        el.removeEventListener("touchstart", block);
        el.removeEventListener("contextmenu", block);
      };
    };
    const a = bind(slashRef.current, "slash");
    const b = bind(jumpRef.current, "jump");
    const tEl = throwRef.current;
    const tBtn = tEl?.querySelector<HTMLElement>(".ctl-btn");
    const tDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      manager.press("throw");
      tBtn?.setAttribute("data-down", "1");
    };
    const tUp = () => tBtn?.removeAttribute("data-down");
    tEl?.addEventListener("pointerdown", tDown);
    tEl?.addEventListener("pointerup", tUp);
    tEl?.addEventListener("pointercancel", tUp);
    tEl?.addEventListener("pointerleave", tUp);

    // sprint: held. Pointer capture keeps it held even if the thumb slides off.
    const el = sprintRef.current;
    const btn = el?.querySelector<HTMLElement>(".ctl-btn");
    const held = new Set<number>();
    const sync = () => {
      manager.setSprint(held.size > 0);
      if (held.size) btn?.setAttribute("data-down", "1");
      else btn?.removeAttribute("data-down");
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      held.add(e.pointerId);
      try {
        el?.setPointerCapture(e.pointerId);
      } catch {
        /* not supported */
      }
      sync();
    };
    const up = (e: PointerEvent) => {
      held.delete(e.pointerId);
      sync();
    };
    const block = (e: Event) => e.preventDefault();
    el?.addEventListener("pointerdown", down);
    el?.addEventListener("pointerup", up);
    el?.addEventListener("pointercancel", up);
    el?.addEventListener("lostpointercapture", up);
    el?.addEventListener("touchstart", block, { passive: false });
    el?.addEventListener("contextmenu", block);
    return () => {
      a();
      b();
      tEl?.removeEventListener("pointerdown", tDown);
      tEl?.removeEventListener("pointerup", tUp);
      tEl?.removeEventListener("pointercancel", tUp);
      tEl?.removeEventListener("pointerleave", tUp);
      el?.removeEventListener("pointerdown", down);
      el?.removeEventListener("pointerup", up);
      el?.removeEventListener("pointercancel", up);
      el?.removeEventListener("lostpointercapture", up);
      el?.removeEventListener("touchstart", block);
      el?.removeEventListener("contextmenu", block);
      manager.setSprint(false);
    };
  }, [manager, canThrow]);

  const pad = { paddingBottom: "max(22px, env(safe-area-inset-bottom))" };
  // a button arriving: fades and pops in
  // (its size by the separate `scale` property: the press and the cue pulse keep their own transforms)
  // and their colour drains away with it (grey, like ink, by the end; the cue's glow and the recharge ring keep theirs)
  const ink = `grayscale(${k.toFixed(2)})`;
  const appear = (on: boolean, origin = "50% 100%") => ({ opacity: on ? op : 0, scale: String(on ? sc : 0.6 * sc), transformOrigin: origin, transition: "opacity 420ms ease-out, scale 420ms cubic-bezier(.2,1.6,.4,1)" });
  return (
    <div className="absolute inset-x-0 bottom-0 top-16 z-[5] flex">
      <div ref={slashRef} className="ctl relative flex flex-1 items-end justify-start px-5" style={pad} aria-label="Slash" role="button">
        <div className={"ctl-btn ctl-art h-[86px] w-[86px] rounded-full" + glow(cue === "slash")} style={appear(shown >= 2, "0% 100%")}>
          <img className="ctl-img" style={{ filter: ink }} src={bare ? "art/ui/ctl-slash-icon-v1.webp" : "art/ui/ctl-slash.webp"} alt="" width={100} height={100} draggable={false} decoding="sync" loading="eager" />
        </div>
        {showHints && <div className="hint absolute bottom-[132px] left-5 rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Tap left to slash</div>}
      </div>
      <div ref={sprintRef} className="ctl absolute bottom-0 left-1/2 z-[6] flex h-[150px] w-[118px] -translate-x-1/2 items-end justify-center" style={pad} aria-label="Hold to sprint" role="button">
        <div className={"ctl-btn ctl-art mb-2 h-[72px] w-[72px] rounded-full" + glow(cue === "dodge")} style={appear(shown >= 3)}>
          {/* in a standing duel the same button dodges: the painted disc without its word, and DODGE set on it */}
          <img className="ctl-img" style={{ filter: ink }} src={stand ? "art/ui/ctl-sprint-blank.webp" : bare ? "art/ui/ctl-sprint-icon-v1.webp" : "art/ui/ctl-sprint.webp"} alt="" width={84} height={84} draggable={false} decoding="sync" loading="eager" />
          {stand && <span className="ctl-dodge">DODGE</span>}
        </div>
        {showHints && <div className="hint absolute bottom-[150px] whitespace-nowrap rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Hold to sprint</div>}
      </div>
      {weapon && (
        <div ref={throwRef} className="ctl absolute left-[118px] z-[6] grid h-[76px] w-[76px] place-items-center" style={{ bottom: "calc(max(22px, env(safe-area-inset-bottom)) + 68px)" }} aria-label={`Use ${weaponDef(weapon.id).name}`} role="button">
          <div className={`ctl-btn ctl-art relative grid h-[62px] w-[62px] place-items-center rounded-full text-paper`} style={{ scale: String(sc), opacity: op * (weapon.cd > 0 ? 0.8 : 1) }}>
            <img className="ctl-img" style={{ filter: ink }} src="art/ui/ctl-weapon-v2.webp" alt="" width={88} height={88} draggable={false} decoding="sync" loading="eager" />
            {weapon.cd > 0 && (() => {
              // recharging: a clock-wipe over the disc (the dark part is what is still to come back) and a gold ring
              // filling round it, clockwise from the top
              const k = Math.max(0, Math.min(1, 1 - weapon.cd / (weapon.cdLen ?? WEAPON.cooldown)));
              return (
                <>
                  <span
                    className="pointer-events-none absolute left-1/2 top-1/2 h-[62px] w-[62px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{ background: `conic-gradient(transparent 0turn ${k}turn, rgba(8,6,12,0.62) ${k}turn 1turn)` }}
                    aria-hidden
                  />
                  <svg className="pointer-events-none absolute left-1/2 top-1/2 h-[70px] w-[70px] -translate-x-1/2 -translate-y-1/2" viewBox="0 0 70 70" aria-hidden>
                    <circle cx="35" cy="35" r="32" fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="4" />
                    <circle cx="35" cy="35" r="32" fill="none" stroke="#f2c14e" strokeWidth="4" strokeDasharray={`${k * 201.06} 201.06`} transform="rotate(-90 35 35)" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 3px rgba(242,193,78,0.8))" }} />
                  </svg>
                </>
              );
            })()}
            <span className="relative" style={{ filter: ink }}><WeaponIcon id={weapon.id} size={30} dim={weapon.cd > 0} /></span>
            {/* the count badge: uses left, or ∞; hidden while it recharges (the ring round the button says it) */}
            {(weapon.free || weapon.cd <= 0) && (
              <span className="ctl-badge tabular" style={{ width: 24, height: 24, left: 31 + (0.818 - 0.5) * 88 - 12, top: 31 + (0.1875 - 0.5) * 88 - 12, fontSize: 13 }}>
                {weapon.free ? "∞" : weapon.charges}
              </span>
            )}
          </div>
        </div>
      )}
      <div ref={jumpRef} className="ctl relative flex flex-1 items-end justify-end px-5" style={pad} aria-label="Jump" role="button">
        <div className={"ctl-btn ctl-art h-[86px] w-[86px] rounded-full" + glow(cue === "jump")} style={appear(shown >= 1, "100% 100%")}>
          <img className="ctl-img" style={{ filter: ink }} src={bare ? "art/ui/ctl-jump-icon-v1.webp" : "art/ui/ctl-jump.webp"} alt="" width={100} height={100} draggable={false} decoding="sync" loading="eager" />
        </div>
        {showHints && <div className="hint absolute bottom-[132px] right-5 rounded bg-ink/60 px-2 py-1 text-xs font-bold text-paper">Tap right to jump</div>}
      </div>
    </div>
  );
}
