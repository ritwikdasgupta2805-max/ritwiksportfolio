"use client";
import { useEffect, useRef } from "react";
import { BOSSES, type BossId } from "@/game/sim/campaign";
import { PanelLoading, useImagesReady } from "./Katana";

/** Illustrated duel splash art: the panel image and the panel's shape inside it. */
export const DUEL_ART: Partial<Record<BossId, { src: string; clip: string; aspect: number }>> = {
  "crimson-ronin": { src: "art/ronin-duel.webp", clip: "11.5% 9.8%, 99.1% 0.5%, 92.8% 91.2%, 2.6% 99.6%", aspect: 530 / 937 },
  "gravekeeper": { src: "art/grave-duel-v1.webp", clip: "6% 4%, 99% 0.5%, 95% 97%, 1% 99.5%", aspect: 520 / 620 },
  "silent-kunoichi": { src: "art/kunoichi-duel.webp", clip: "11.5% 9.8%, 99.1% 0.5%, 92.8% 91.2%, 2.6% 99.6%", aspect: 530 / 943 },
};
export const HERO_ART = { src: "art/hero-duel.webp", clip: "2% 15%, 96% 15%, 99.2% 63.5%, 83% 77.4%, 81.7% 99.3%, 0.4% 99.3%", aspect: 482 / 602 };
export const hasDuelArt = (id: BossId) => !!DUEL_ART[id];

/** An illustrated panel: the art clipped to its comic panel, with a heavy ink border. */
function ArtPanel({ src, clip, className, style, anim }: { src: string; clip: string; className: string; style?: React.CSSProperties; anim: string }) {
  const pts = clip.split(",").map((p) => p.trim().replace(/%/g, "").split(/\s+/).join(","));
  return (
    <div className={`absolute ${className}`} style={{ ...style, animation: anim }}>
      <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none" style={{ clipPath: `polygon(${clip})` }} />
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon points={pts.join(" ")} fill="none" stroke="#0a0b10" strokeWidth="5" vectorEffect="non-scaling-stroke" strokeLinejoin="miter" />
      </svg>
    </div>
  );
}

/**
 * A boss enters: the world freezes and the duel splash slams in — the boss's
 * panel, the samurai's panel, and the title card with name and character.
 */
export default function BossIntro({ id, order, onDone }: { id: BossId; order: number; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  const art = DUEL_ART[id];
  // (its paintings not here yet: the katana, and the splash waits for them)
  const ready = useImagesReady(art ? [art.src, HERO_ART.src] : []);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => done.current(), art ? 3000 : 2600);
    return () => clearTimeout(t);
  }, [art, ready]);
  const b = BOSSES[id];
  if (!ready) return <PanelLoading srcs={art ? [art.src, HERO_ART.src] : []} z={4} />;
  const life = art ? "3s" : "2.6s";
  return (
    <div className="pointer-events-none absolute inset-0 z-[4] overflow-hidden" style={{ animation: `duel-life ${life} linear both` }}>
      {art && (
        <>
          {/* the boss: upper right in portrait, the right side in landscape */}
          <ArtPanel
            src={art.src}
            clip={art.clip}
            anim="duel-from-right 0.32s cubic-bezier(.2,1.3,.4,1) both"
            className="right-[2%] top-[7%] h-[61%] portrait:max-w-[54%] landscape:top-[6%] landscape:h-[88%]"
            style={{ aspectRatio: art.aspect }}
          />
          {/* the samurai: lower left */}
          <ArtPanel
            src={HERO_ART.src}
            clip={HERO_ART.clip}
            anim="duel-from-left 0.32s 0.12s cubic-bezier(.2,1.3,.4,1) both"
            className="left-[1%] top-[47.5%] w-[47%] landscape:left-[2%] landscape:top-[30%] landscape:h-[66%] landscape:w-auto"
            style={{ aspectRatio: HERO_ART.aspect }}
          />
        </>
      )}
      {/* the title card */}
      <div
        className={`absolute ${art ? "left-[5%] top-[26%] w-[43%] landscape:left-[30%] landscape:top-[16%] landscape:w-[30%]" : "left-[6%] top-[24%] max-w-[46%]"}`}
        style={{ animation: "duel-card 0.36s 0.22s cubic-bezier(.2,1.4,.4,1) both" }}
      >
        <div className="relative" style={{ transform: "rotate(-2deg)" }}>
          <div className="absolute -left-2 -top-5 z-10 border-[3px] border-ink bg-[#ffd21e] px-2.5 py-0.5 font-comic text-[clamp(14px,3.6vmin,22px)] leading-none tracking-[0.04em] text-ink shadow-[3px_3px_0_#0a0b10]" style={{ transform: "rotate(-8deg)" }}>
            DUEL{order === 0 ? "!!" : " II!!"}
          </div>
          <div className="border-[4px] border-ink bg-[#ff2a8a] p-[3px] shadow-[6px_6px_0_#0a0b10]">
            <div className="bg-[#16081e] px-[clamp(10px,3vmin,18px)] pb-3 pt-4">
              <div className={`whitespace-nowrap font-brush leading-none text-[#ff3a4a] ${b.kanji.length > 3 ? "text-[clamp(20px,5.6vmin,40px)]" : "text-[clamp(26px,8vmin,52px)]"}`} style={{ textShadow: "2px 2px 0 #0a0b10" }}>{b.kanji}</div>
              <div className="relative mt-1">
                <div className="absolute -inset-x-2 bottom-[8%] top-[45%] -skew-x-12 bg-[#ff2a8a]/80" style={{ clipPath: "polygon(0 30%, 100% 0, 96% 100%, 4% 80%)" }} />
                <div className="relative font-comic text-[clamp(28px,9vmin,60px)] leading-[0.88] text-[#fff3e0]" style={{ textShadow: "3px 3px 0 #0a0b10, -1px -1px 0 #0a0b10" }}>
                  {b.name.toUpperCase().split(" ").map((w, i) => <div key={i}>{w}</div>)}
                </div>
              </div>
              <div className="mt-2 font-ui text-[clamp(12px,3.4vmin,20px)] leading-tight tracking-[0.04em] text-[#2ae6ff]">{b.epithet.toUpperCase()}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
