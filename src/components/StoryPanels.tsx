"use client";
import { audio } from "@/game/audio/AudioManager";
import { haptic } from "@/game/haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { crumb } from "@/game/crumbs";
import { imageReady, PanelLoading } from "./Katana";

/**
 * Full-screen story panels, played like stories: each holds for its time with a progress bar filling, a finger held
 * down pauses it, a tap on the right moves on (on the left, back), and a swipe left drags the next page in.
 *
 * Between pages of one scene the next page slides in over the last (a thin red edge leading it, the old page
 * easing back and dimming): a page turn. Where the story jumps (a new place, a new time, a change of look) the
 * black doors slam shut and open on it: a cut. The doors also close over the game at the start and open on what
 * comes next at the end.
 */
const CLOSE = 280; // closing accelerates into a slam
const SHUT = 90;
const OPEN = 300; // snaps, then eases open
const DOOR = CLOSE + SHUT + OPEN;
/** each panel is on screen ~3.5 s, counting the doors opening on it and closing over it */
const HOLD = 3500 - OPEN - CLOSE;

/** the seam angle of each set of doors (0 = leaves from the sides, 90 = from top and bottom) */
/** panels that fill the screen (trimmed at the sides) rather than fit whole: nothing important near their edges */
const FILL = new Set(["sensei2-north", "spirit-p3b"]);
/** Level 6's panel slots (level6_panel_01 … and whatever is supplied later) always fill the screen edge to edge */
const fills = (id: string) => FILL.has(id) || id.startsWith("level6_");
/**
 * Pages with speech bubbles near their edges: the image size (px) and the box that must stay on screen. They
 * fill the screen like the rest, unless that would cut into the box: then they are scaled down just enough to
 * keep it, the slim margins filled with the same page blurred (so never a bar).
 */
const SAFE: Record<string, { w: number; h: number; x0: number; y0: number; x1: number; y1: number; still?: boolean }> = {
  level6_panel_02c: { w: 852, h: 1846, x0: 8, y0: 120, x1: 846, y1: 1690 },
  level6_panel_03d: { w: 852, h: 1846, x0: 2, y0: 60, x1: 842, y1: 1400 },
  // the sensei page, recomposed tall (every caption card and the banner inside this box)
  // Level 6's ending: the inscription's thought bubble, and his two thought bubbles
  level6_end_04: { w: 941, h: 1672, x0: 100, y0: 40, x1: 868, y1: 1620 },
  level6_end_05: { w: 941, h: 1672, x0: 165, y0: 150, x1: 938, y1: 1600 },
  level7_open: { w: 941, h: 1671, x0: 70, y0: 110, x1: 870, y1: 1640 },
  // filling the screen (height and width): the part kept in view on a tall phone
  // the end of Level 1: Kage and the banner in the grass (the water wheel may go); the stall's two bubbles whole
  // the colour "why did they take her?" on the village road: Kage and the bubble kept in view
  "story-why-c": { w: 1024, h: 1536, x0: 244, y0: 0, x1: 954, y1: 1536 },
  // set on a phone-tall page (its own sky above, its red lake below): all three frames whole, held still
  level8_open: { w: 1086, h: 2350, x0: 0, y0: 0, x1: 1086, y1: 2350, still: true },
  // five frames (the sensei vanishes; the hollow army comes over the lake): all five whole, sky and lake extended
  // the five frames alone, whole on any screen, the dark around them
  level8_open_c: { w: 852, h: 1505, x0: 0, y0: 0, x1: 852, y1: 1505, still: true },
  level9_open: { w: 941, h: 1672, x0: 0, y0: 0, x1: 941, y1: 1672, still: true },
  level9_end_01: { w: 941, h: 1672, x0: 0, y0: 0, x1: 941, y1: 1672, still: true },
  level9_end_02: { w: 941, h: 1671, x0: 0, y0: 0, x1: 941, y1: 1671, still: true },
  level9_end_03: { w: 941, h: 1671, x0: 0, y0: 0, x1: 941, y1: 1671, still: true },
  level9_end_04: { w: 941, h: 1670, x0: 0, y0: 0, x1: 941, y1: 1670, still: true },
  level8_open_b: { w: 852, h: 1844, x0: 0, y0: 135, x1: 852, y1: 1640, still: true },
  // the Ronin defeated: Kage, the moon, the bubble and the Ronin's face all kept in view
  level3_end_01: { w: 941, h: 1672, x0: 90, y0: 120, x1: 900, y1: 1560 },
  // three frames stacked (his shout, the Ronin's answer, the silence): all three whole, held still
  level3_end_02: { w: 941, h: 1670, x0: 0, y0: 0, x1: 941, y1: 1670, still: true },
  // four frames stacked (his question, her answer, the vial, the stillness): all four whole, held still
  level5_end_01: { w: 941, h: 1671, x0: 0, y0: 0, x1: 941, y1: 1671, still: true },
  level1_end_01: { w: 941, h: 1671, x0: 0, y0: 0, x1: 772, y1: 1671 },
  level1_end_02: { w: 941, h: 1670, x0: 0, y0: 0, x1: 772, y1: 1670 },
  level1_end_03: { w: 941, h: 1671, x0: 15, y0: 250, x1: 787, y1: 1560, still: true },
  level2_end_01d: { w: 941, h: 1672, x0: 0, y0: 0, x1: 941, y1: 1672, still: true },
  level7_end_01: { w: 941, h: 1672, x0: 40, y0: 0, x1: 750, y1: 1672 },
  level7_end_02: { w: 941, h: 1672, x0: 110, y0: 0, x1: 820, y1: 1672 },
  level7_end_03: { w: 941, h: 1672, x0: 30, y0: 0, x1: 740, y1: 1672 },
  level7_end_04: { w: 941, h: 1672, x0: 40, y0: 0, x1: 750, y1: 1672 },
  level7_end_05: { w: 1024, h: 1536, x0: 157, y0: 0, x1: 867, y1: 1536 },
  level7_end_06: { w: 1024, h: 1536, x0: 157, y0: 0, x1: 867, y1: 1536 },
  level7_end_07: { w: 1024, h: 1536, x0: 157, y0: 0, x1: 867, y1: 1536 },
  level7_end_08: { w: 941, h: 1672, x0: 130, y0: 0, x1: 840, y1: 1672 },
  level7_end_09: { w: 941, h: 1672, x0: 110, y0: 0, x1: 820, y1: 1672 },
  level7_end_10: { w: 941, h: 1672, x0: 100, y0: 0, x1: 810, y1: 1672 },
  level7_end_11: { w: 941, h: 1672, x0: 115, y0: 0, x1: 825, y1: 1672 },
  level7_end_11b: { w: 1024, h: 1536, x0: 165, y0: 0, x1: 875, y1: 1536 },
  // the dialogue pages: as large as the screen allows with every speech bubble in view (the width decides on a
  // phone); held still (no drift, which would push the edge bubbles off); the blurred page fills the rest
  level7_page_12b: { w: 940, h: 1672, x0: 14, y0: 0, x1: 926, y1: 1672, still: true },
  level7_page_13b: { w: 1024, h: 1536, x0: 4, y0: 0, x1: 1020, y1: 1536, still: true },
  level7_page_14b: { w: 1024, h: 1536, x0: 12, y0: 0, x1: 1012, y1: 1536, still: true },
  level7_page_15b: { w: 1024, h: 1536, x0: 12, y0: 0, x1: 1012, y1: 1536, still: true },
  level7_page_16b: { w: 1024, h: 1536, x0: 8, y0: 0, x1: 1016, y1: 1536, still: true },
  level7_page_17b: { w: 1024, h: 1536, x0: 8, y0: 0, x1: 1016, y1: 1536, still: true },
  level7_page_18b: { w: 1024, h: 1536, x0: 8, y0: 0, x1: 1016, y1: 1536, still: true },
  "intro-raid-v1": { w: 1024, h: 1536, x0: 160, y0: 60, x1: 1000, y1: 1500 },
  "intro-aki-c": { w: 941, h: 1672, x0: 300, y0: 190, x1: 935, y1: 1650 },
  "story-sensei-t": { w: 820, h: 1672, x0: 36, y0: 40, x1: 806, y1: 1600 },
};
function fitSafe(id: string, vw: number, vh: number) {
  const f = SAFE[id];
  if (!f) return null;
  const cover = Math.max(vw / f.w, vh / f.h);
  const keep = Math.min(vw / (f.x1 - f.x0), vh / (f.y1 - f.y0));
  const s = Math.min(cover, keep);
  const dw = f.w * s, dh = f.h * s;
  const cx = ((f.x0 + f.x1) / 2) * s, cy = ((f.y0 + f.y1) / 2) * s;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, Math.min(lo, hi)), Math.max(lo, hi));
  return { left: clamp(vw / 2 - cx, vw - dw, 0), top: clamp(vh / 2 - cy, vh - dh, 0), width: dw, height: dh };
}

/** where a page sits on screen (for things drawn on it: a caption placed in the page's own coordinates) */
export interface PageRect { left: number; top: number; width: number; height: number }
const DIMS: Record<string, [number, number]> = { level10_end_04: [981, 1602], level10_end_03b: [887, 1774] };
function pageRect(id: string, size: { w: number; h: number }): PageRect {
  const safe = fitSafe(id, size.w, size.h);
  if (safe) return safe;
  const [w, h] = DIMS[id] ?? [941, 1672];
  const s = fills(id) ? Math.max(size.w / w, size.h / h) : Math.min(size.w / w, size.h / h);
  return { left: (size.w - w * s) / 2, top: (size.h - h * s) / 2, width: w * s, height: h * s };
}

const ANGLES = [0, 90, -32, 28, -62, 0];
/** a page turn's length (ms) */
const TURN = 380;

/** the pages a cut (the doors) leads into: everything else in a sequence turns. Chosen by scene: a new place, a
 *  new time, or a change of look (into or out of black and white, into the comic-strip pages) */
const CUTS = new Set([
  "level1_end_03", // from the river to the old woman's stall
  "story-why-c", // from the festival memory back to the road
  "spirit-p4", "spirit-p5", "spirit-p6", // the black-and-white flash; back to the red; the mountain
  "level6_panel_03d", // from the black-and-white memory into colour
  "level7_end_05", "level7_end_09", "level7_end_10", "level7_page_12", // into the fight; the silhouette; her; the talk
]);

export function preloadStory(ids: string[]) {
  crumb(`preload ${ids.length} panels`);
  for (const id of ids) new Image().src = `art/${id}.webp`;
}

/** one page, as it sits on screen: its own blurred colours behind, the page fitted (or filling) over them */
function Page({ id, size, drift }: { id: string; size: { w: number; h: number }; drift: number | null }) {
  return (
    <>
      <img src={`art/${id}.webp`} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none object-cover" style={{ filter: "blur(22px) brightness(0.35) saturate(1.2)", transform: "scale(1.15)" }} />
      <img
        src={`art/${id}.webp`}
        alt=""
        draggable={false}
        className={SAFE[id] ? "absolute max-w-none select-none" : `absolute inset-0 h-full w-full select-none ${fills(id) ? "object-cover" : "object-contain"}`}
        style={{ ...(fitSafe(id, size.w, size.h) ?? {}), animation: drift && !SAFE[id]?.still ? `story-drift ${drift / 1000}s cubic-bezier(.25,.1,.25,1) both` : "none", filter: "drop-shadow(0 0 24px rgba(0,0,0,0.7))" }}
      />
    </>
  );
}

export default function StoryPanels({ ids, onShut, onDone, hold, holds, straight, bars, overlay, onPage }: {
  ids: string[];
  /** a page has come up (its index) */
  onPage?: (i: number) => void;
  /** something drawn over a page while it is fully open: (page index, ms since it opened) */
  overlay?: (page: number, ms: number, rect: PageRect) => ReactNode;
  onShut: () => void;
  onDone: () => void;
  /** ms each panel stays fully open (default: ~3.5 s on screen counting the doors) */
  hold?: number;
  /** per-panel hold (ms), overriding `hold` for that panel */
  holds?: number[];
  /** side-opening doors every time, like the opening (otherwise each set at its own angle) */
  straight?: boolean;
  /** story-style progress bars, and holding a finger down pauses the panel */
  bars?: boolean;
}) {
  const HOLD_MS = hold ?? HOLD;
  const holdOf = (i: number) => holds?.[i] ?? HOLD_MS;
  // how each page arrives: the first (out of the game) and anything in CUTS through the doors, the rest turn
  const cutAt = (i: number) => i === 0 || i >= ids.length || CUTS.has(ids[i]);
  const transOf = (i: number) => (cutAt(i) ? DOOR : TURN);
  // segment i = page i's arrival + its hold: [start, length]; segment n (= ids.length) is the final doors
  const starts: number[] = [];
  { let acc = 0; for (let i = 0; i < ids.length; i++) { starts.push(acc); acc += transOf(i) + holdOf(i); } starts.push(acc); }
  const segAt = (el: number) => { let k = 0; while (k < ids.length && el >= starts[k + 1]) k++; return k; };
  const timingKey = ids.map((_, i) => `${holdOf(i)}${cutAt(i) ? "c" : "t"}`).join(",");
  const held = useRef(false);
  const jump = useRef<number | null>(null);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  // a swipe in progress: how far the finger has dragged (px; negative = towards the next page)
  const [drag, setDrag] = useState(0);
  const dragRef = useRef(0);
  const cb = useRef({ onShut, onDone });
  cb.current = { onShut, onDone };
  const [t, setT] = useState(0);
  const [size, setSize] = useState({ w: 400, h: 800 });
  const slammed = useRef(-1);
  const turned = useRef(-1);
  useEffect(() => {
    let last = performance.now(), el = 0;
    let raf = 0, shut = false, stop = false;
    const tick = (now: number) => {
      if (stop) return;
      const dt = Math.min(100, now - last);
      last = now;
      if (jump.current !== null) { el = jump.current; jump.current = null; }
      const k0 = segAt(el), loc = el - starts[k0];
      // a finger on the screen holds the page that is fully open (never mid-turn or the doors mid-swing)
      // a page whose painting has not arrived waits, fully open, behind the katana (its time starts when it is here)
      const waiting = k0 < ids.length && loc >= transOf(k0) && !imageReady(`art/${ids[k0]}.webp`);
      if (!(bars && held.current && k0 < ids.length && loc >= transOf(k0)) && !waiting) el += dt;
      setT(el);
      (window as unknown as { __storyT?: number }).__storyT = el;
      const end = starts[ids.length];
      if (!shut && el >= end + CLOSE) { shut = true; cb.current.onShut(); }
      if (el >= end + DOOR) { stop = true; cb.current.onDone(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const rs = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    rs();
    window.addEventListener("resize", rs);
    // phone toolbars can come and go without a window resize
    window.visualViewport?.addEventListener("resize", rs);
    return () => { stop = true; cancelAnimationFrame(raf); window.removeEventListener("resize", rs); window.visualViewport?.removeEventListener("resize", rs); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.length, timingKey, bars]);

  const k = segAt(t); // the segment in play
  const local = t - starts[k];
  const cut = cutAt(k);
  // the doors (a cut)
  let door = 0, slam = 0;
  if (cut) {
    if (local < CLOSE) { const x = local / CLOSE; door = x * x * x; }
    else if (local < CLOSE + SHUT) door = 1;
    else if (local < DOOR) { const x = (local - CLOSE - SHUT) / OPEN; door = Math.pow(1 - x, 3); }
    slam = local >= CLOSE && local < CLOSE + SHUT ? 1 - (local - CLOSE) / SHUT : 0;
  }
  // a little thud in the hand as the doors meet (where phones allow it), and in the ear
  if (slam > 0 && slammed.current !== k) {
    slammed.current = k;
    audio.doors();
    haptic(14);
  }
  // the page turn: 0 → 1 as the new page slides in over the last
  const turnK = !cut && local < TURN ? local / TURN : -1;
  // the paper as each new page slides in
  if (turnK >= 0 && k > 0 && turned.current !== k) {
    turned.current = k;
    audio.pageTurn();
  }
  // what is on screen: before the doors shut we still see what was there; from the slam on, what comes next
  const shown = cut ? (local < CLOSE ? k - 1 : k) : k;
  const paged = useRef(-1);
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;
  useEffect(() => {
    if (shown >= 0 && shown !== paged.current) {
      paged.current = shown;
      onPageRef.current?.(shown);
    }
  }, [shown]);
  const id = shown >= 0 && shown < ids.length ? ids[shown] : null;
  const prevId = turnK >= 0 && k >= 1 ? ids[k - 1] : null;
  const backdrop = shown >= 0 && shown < ids.length;
  // dragging the next page in by hand (only on a page that is fully open)
  const settled = backdrop && local >= transOf(k);
  const nextId = settled && drag < 0 && shown + 1 < ids.length && !cutAt(shown + 1) ? ids[shown + 1] : null;

  // the doors live in an oversized square turned to the seam angle; each leaf covers its off-screen
  // part from the start, then sweeps the visible half-extent along the turned axis as it shuts
  const ang = straight ? 0 : ANGLES[Math.min(k, ANGLES.length - 1)] ?? 0;
  const a = (ang * Math.PI) / 180;
  const S = 2 * Math.hypot(size.w, size.h);
  const e = (size.w * Math.abs(Math.cos(a)) + size.h * Math.abs(Math.sin(a))) / 2;
  const leaf = S / 2 - e + door * e + 1;
  const ease = (x: number) => 1 - Math.pow(1 - x, 3);
  // the turn's geometry: the new page's left edge (fraction of the width from the left), the old page's shift
  const turnEdge = turnK >= 0 ? 1 - ease(turnK) : nextId ? 1 + drag / size.w : 1;
  const drift = (i: number) => transOf(i) + holdOf(i) + 600;

  return (
    <div
      className="absolute inset-0 z-[40] overflow-hidden"
      style={{ background: backdrop ? "#000" : "transparent", touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
      onPointerDown={(e) => {
        held.current = true;
        press.current = { x: e.clientX, y: e.clientY, at: performance.now() };
        dragRef.current = 0;
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (!p) return;
        const dx = e.clientX - p.x;
        // a sideways drag (not a hold with a trembling finger): the next page follows it in
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - p.y)) {
          dragRef.current = dx;
          setDrag(Math.min(0, dx));
        }
      }}
      onPointerUp={(e) => {
        held.current = false;
        const p = press.current;
        press.current = null;
        const dx = dragRef.current;
        dragRef.current = 0;
        setDrag(0);
        if (!p || shown < 0 || shown >= ids.length) return;
        let target: number | null = null;
        if (Math.abs(dx) > 50) target = dx < 0 ? shown + 1 : Math.max(0, shown - 1);
        // a quick tap (not a hold to read): the right of the screen for the next page, the left for the previous
        else if (performance.now() - p.at <= 350 && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 24) target = e.clientX < window.innerWidth * 0.3 ? Math.max(0, shown - 1) : shown + 1;
        if (target === null) return;
        if (target >= ids.length) jump.current = starts[ids.length]; // past the last: the doors close out
        else if (target < shown || cutAt(target)) jump.current = starts[target] + (cutAt(target) ? CLOSE + SHUT : TURN); // back, or into a cut: straight onto it, open
        else {
          // forward into a turn: carry on from where the finger left it
          const done = dx < 0 ? Math.min(0.95, -dx / size.w) : 0;
          const x = 1 - Math.cbrt(1 - done); // invert the ease so the page doesn't jump
          jump.current = starts[target] + x * TURN;
        }
      }}
      onPointerCancel={() => { held.current = false; press.current = null; dragRef.current = 0; setDrag(0); }}
      onPointerLeave={() => { held.current = false; }}
      onContextMenu={(e) => e.preventDefault()}
      aria-hidden
    >
      {/* the pages in play, each kept as the same element whatever its role (under, in view, arriving), so a
          turn never re-creates a picture mid-slide (that was the flicker); the dimming is a black veil, not a filter */}
      {(() => {
        const under = prevId ?? (nextId ? id : null);
        const top = nextId ?? (prevId ? id : null);
        const list: string[] = [];
        for (const pid of [under, id, top]) if (pid && !list.includes(pid)) list.push(pid);
        return list.map((pid) => {
          const isUnder = pid === under && top !== null;
          const isTop = pid === top;
          const style: React.CSSProperties = isTop
            ? { transform: `translate3d(${turnEdge * 100}%,0,0)`, boxShadow: "-18px 0 30px rgba(0,0,0,0.7)", zIndex: 2 }
            : isUnder
              ? { transform: `translate3d(${-(1 - turnEdge) * 30}%,0,0)`, zIndex: 1 }
              : { zIndex: 1 };
          return (
            <div key={pid} className="absolute inset-0" style={{ ...style, willChange: top ? "transform" : undefined, backfaceVisibility: "hidden" }}>
              <Page id={pid} size={size} drift={bars ? null : pid === id && !top ? drift(shown) : null} />
              <PanelLoading srcs={[`art/${pid}.webp`]} z={1} />
              {isUnder && <div className="absolute inset-0 bg-black" style={{ opacity: (1 - turnEdge) * 0.45 }} />}
            </div>
          );
        });
      })()}
      {/* the red edge leading a turn */}
      {(turnK >= 0 && prevId) || nextId ? (
        <div className="pointer-events-none absolute inset-y-0 z-[3] w-[3px] bg-[#e0344e]" style={{ left: `calc(${turnEdge * 100}% - 1px)`, boxShadow: "0 0 18px 4px rgba(224,52,78,0.55)", opacity: Math.min(1, (1 - turnEdge) * 6) }} />
      ) : null}

      {overlay && settled && !nextId && imageReady(`art/${ids[shown]}.webp`) && <div className="pointer-events-none absolute inset-0 z-[4]">{overlay(shown, local - transOf(k), pageRect(ids[shown], size))}</div>}
      {bars && backdrop && (
        <div className="pointer-events-none absolute inset-x-0 z-10 flex gap-[4px] px-[10px]" style={{ top: "calc(env(safe-area-inset-top, 0px) + 8px)" }}>
          {ids.map((pid, i) => {
            const f = i < shown ? 1 : i > shown ? 0 : local < transOf(k) ? 0 : Math.min(1, (local - transOf(k)) / holdOf(i));
            return (
              <div key={pid} className="h-[3px] flex-1 overflow-hidden rounded-full bg-[rgba(246,239,224,0.28)] shadow-[0_0_4px_rgba(0,0,0,0.6)]">
                <div className="h-full rounded-full" style={{ width: `${f * 100}%`, background: i < shown ? "#f6efe0" : "#e0344e" }} />
              </div>
            );
          })}
        </div>
      )}
      {door > 0 && (
        <div className="absolute left-1/2 top-1/2" style={{ width: S, height: S, transform: `translate(-50%, -50%) rotate(${ang}deg)` }}>
          <div className="absolute inset-y-0 left-0 bg-[#050407]" style={{ width: leaf, boxShadow: "inset -3px 0 0 #1a1420, 12px 0 30px rgba(0,0,0,0.6)" }} />
          <div className="absolute inset-y-0 right-0 bg-[#050407]" style={{ width: leaf, boxShadow: "inset 3px 0 0 #1a1420, -12px 0 30px rgba(0,0,0,0.6)" }} />
          {slam > 0 && <div className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-[#ff2a3a]" style={{ opacity: slam, boxShadow: `0 0 ${24 * slam}px 6px rgba(255,42,58,${0.6 * slam})` }} />}
        </div>
      )}
    </div>
  );
}
