"use client";
import { useEffect, useRef, useState } from "react";
import { audio } from "@/game/audio/AudioManager";
import type { PageRect } from "./StoryPanels";

/**
 * The very end of the story: words on black, one screen at a time. Each line fades in after the one before it;
 * the screen holds long enough to read, then fades away for the next. A tap moves on (to the next line, or the
 * next screen). The last screen is THE END.
 */
const LINE_GAP = 1500;
const READ_PER_CHAR = 38;
const FADE = 900;

export default function Epilogue({ screens, onDone, theEnd = true }: { screens: string[][]; onDone: () => void; theEnd?: boolean }) {
  const all = theEnd ? [...screens, ["THE END"]] : screens;
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(0);
  const [out, setOut] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const lines = all[Math.min(i, all.length - 1)];
  const last = theEnd && i === all.length - 1;
  const hold = 2200 + lines.join(" ").length * READ_PER_CHAR;
  // the paper turning as each new screen comes; at THE END the music tapers away
  useEffect(() => {
    audio.pageTurn();
    if (theEnd && i === all.length - 1) audio.musicFadeOut(9);
  }, [i, theEnd, all.length]);
  useEffect(() => {
    if (out) {
      const t = setTimeout(() => {
        if (i + 1 >= all.length) return done.current();
        setI(i + 1);
        setShown(0);
        setOut(false);
      }, FADE);
      return () => clearTimeout(t);
    }
    if (shown < lines.length) {
      const t = setTimeout(() => setShown(shown + 1), shown === 0 ? 700 : LINE_GAP);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setOut(true), last ? 4200 : hold);
    return () => clearTimeout(t);
  }, [i, shown, out, lines.length, hold, last, all.length]);
  return (
    <div
      className="fixed inset-0 z-[45] flex items-center justify-center bg-black px-8"
      onClick={() => {
        if (shown < lines.length) setShown(lines.length);
        else setOut(true);
      }}
      role="dialog"
      aria-label="Epilogue"
    >
      <div className="max-w-[440px] text-center" style={{ opacity: out ? 0 : 1, transition: `opacity ${FADE}ms ease` }}>
        {last ? (
          <div className="font-comic text-[clamp(34px,10vw,54px)] leading-none tracking-[0.14em] text-paper" style={{ opacity: shown ? 1 : 0, transition: "opacity 1.6s ease" }}>
            THE END
            <div className="mx-auto mt-5 h-[2px] w-16 bg-vermilion" />
          </div>
        ) : (
          lines.map((l, j) => (
            <p
              key={`${i}-${j}`}
              className="mb-4 text-[clamp(18px,5vw,24px)] font-medium leading-[1.5] text-paper/90"
              style={{ opacity: j < shown ? 1 : 0, transform: `translateY(${j < shown ? 0 : 6}px)`, transition: "opacity 1.4s ease, transform 1.4s ease" }}
            >
              {l}
            </p>
          ))
        )}
      </div>
      <div className="pointer-events-none absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-0 right-0 text-center text-[11px] font-bold tracking-[0.24em] text-paper/25">TAP TO CONTINUE</div>
    </div>
  );
}

/**
 * The player's own count, set into the comic page as one of its captions: a torn cream caption box, hand-lettered,
 * stamped onto the page beside the question it answers. On the opening page, beside "How many warriors did you
 * kill?": YOU KILLED, the number rising fast like a tally (a soft knock on each hundred). On the hill of graves:
 * the same box, one line, the number of graves. Placed in the page's own coordinates (rect: the page on screen).
 */
export function KillCount({ total, ms, rect, graves = false }: { total: number; ms: number; rect: PageRect; graves?: boolean }) {
  const start = graves ? 2600 : 1500;
  const rise = graves ? 0 : 2200;
  const k = rise ? Math.max(0, Math.min(1, (ms - start - 250) / rise)) : 1;
  const n = Math.round(total * (1 - Math.pow(1 - k, 3)));
  const knocked = useRef(-1);
  const hundred = Math.floor(n / 100);
  if (!graves && k > 0 && k < 1 && hundred !== knocked.current) {
    knocked.current = hundred;
    audio.tick();
  }
  const stampedRef = useRef(false);
  if (ms >= start && !stampedRef.current) {
    stampedRef.current = true;
    audio.stamp();
  }
  if (ms < start) return null;
  // the stamp: in big and tilted, settling onto the page
  const st = Math.min(1, (ms - start) / 260);
  const scale = 1 + 0.35 * (1 - st) * (1 - st);
  // where on the page (fractions of the page): beside the question; over the hill's sky
  const at = graves ? { x: 0.05, y: 0.52, w: 0.46 } : { x: 0.5, y: 0.205, w: 0.45 };
  const W = rect.width * at.w, u = rect.width / 941;
  return (
    <div
      className="absolute"
      style={{ left: rect.left + rect.width * at.x, top: rect.top + rect.height * at.y, width: W, transform: `rotate(${graves ? 1.5 : -2.5}deg) scale(${scale})`, transformOrigin: "50% 50%", opacity: st }}
    >
      <div
        className="relative text-center text-[#14100c]"
        style={{
          background: "#f2e8d2",
          padding: `${10 * u}px ${14 * u}px ${11 * u}px`,
          border: `${Math.max(2, 3 * u)}px solid #14100c`,
          boxShadow: `${5 * u}px ${6 * u}px 0 rgba(0,0,0,0.55)`,
          clipPath: "polygon(0 4%, 6% 0, 21% 3%, 38% 0, 55% 2%, 74% 0, 90% 3%, 100% 1%, 99% 30%, 100% 62%, 98% 97%, 82% 100%, 63% 97%, 44% 100%, 26% 97%, 9% 100%, 0 96%, 2% 60%, 0 30%)",
        }}
      >
        {!graves && <div className="font-comic leading-none tracking-[0.08em]" style={{ fontSize: 22 * u }}>YOU KILLED</div>}
        <div className="tabular font-comic leading-none" style={{ fontSize: (graves ? 40 : 66) * u, marginTop: graves ? 0 : 4 * u, color: graves ? "#14100c" : "#a3161e" }}>
          {n.toLocaleString()}
          {graves && <span style={{ fontSize: 26 * u }}> GRAVES.</span>}
        </div>
      </div>
    </div>
  );
}

/**
 * A line spoken in the sensei's fight, in the user's own painted bubbles (public/art/ui/say-*): KAGE's thoughts as
 * clouds over his side, their trail of little bubbles down toward him; the Oni's farewell as a burning banner across
 * the screen. It pops in and is held long enough to read.
 */
const SAY_ART: Record<string, { src: string; w: number; h: number }> = {
  mirror: { src: "art/ui/say-mirror-v1.webp", w: 592, h: 404 },
  heal: { src: "art/ui/say-heal-v1.webp", w: 558, h: 408 },
  oni: { src: "art/ui/say-oni-v1.webp", w: 590, h: 429 },
  leave: { src: "art/ui/say-leave-v1.webp", w: 1018, h: 383 },
};
export function SpeechBubble({ id, who, text, onDone, head }: { id: string; who: "kage" | "sensei" | "oni" | "aki"; text: string; onDone: () => void; head?: () => { x: number; y: number } | null }) {
  const [out, setOut] = useState(false);
  // KAGE's thoughts follow him: the cloud's trail of little bubbles ends just over his head, wherever he goes
  const box = useRef<HTMLDivElement>(null);
  const headRef = useRef(head);
  headRef.current = head;
  useEffect(() => {
    if (who === "oni") return;
    let raf = 0;
    const place = () => {
      const h = headRef.current?.(), el = box.current;
      if (h && el) {
        const w = el.offsetWidth, ht = el.offsetHeight, vw = window.innerWidth;
        // the trail's tip sits at about (9%, 97%) of the drawing
        let x = h.x + 6 - w * 0.09, y = h.y - 6 - ht * 0.97;
        x = Math.max(8, Math.min(vw - w - 8, x));
        y = Math.max(120, y);
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [who]);
  const done = useRef(onDone);
  done.current = onDone;
  const oni = who === "oni";
  const hold = oni ? 3000 : 2400;
  useEffect(() => {
    const a = setTimeout(() => setOut(true), hold);
    const b = setTimeout(() => done.current(), hold + 260);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [hold]);
  const art = SAY_ART[id];
  if (!art) return null;
  if (who !== "oni")
    return (
      <div ref={box} className="pointer-events-none fixed left-0 top-0 z-[34]" style={{ width: "min(38vw, 176px)", transform: "translate(-999px,-999px)" }} aria-label={text}>
        <div style={{ opacity: out ? 0 : 1, transform: `scale(${out ? 0.9 : 1})`, transformOrigin: "9% 97%", transition: "opacity 0.25s ease, transform 0.25s ease", animation: "kThinkPop 0.26s cubic-bezier(.2,1.6,.4,1)" }}>
          <style>{`@keyframes kThinkPop{from{transform:scale(.3);opacity:0}}`}</style>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={art.src} alt={text} width={art.w} height={art.h} className="block h-auto w-full" style={{ filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.6))" }} />
        </div>
      </div>
    );
  return (
    <div
      className="pointer-events-none fixed z-[34]"
      style={{
        top: oni ? "calc(env(safe-area-inset-top) + 318px)" : "calc(env(safe-area-inset-top) + 218px)",
        left: oni ? "4%" : "5%",
        width: oni ? "92%" : "52%",
        maxWidth: oni ? 520 : 290,
        transformOrigin: oni ? "50% 50%" : "15% 100%",
        opacity: out ? 0 : 1,
        transform: `scale(${out ? 0.92 : 1})`,
        transition: "opacity 0.25s ease, transform 0.25s ease",
        animation: "kSayPop 0.24s cubic-bezier(.2,1.6,.4,1)",
      }}
      aria-label={text}
    >
      <style>{`@keyframes kSayPop{from{transform:scale(.4) rotate(${oni ? 0 : -6}deg);opacity:0}}`}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art.src} alt={text} width={art.w} height={art.h} className="block h-auto w-full" style={{ filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.6))" }} />
    </div>
  );
}
