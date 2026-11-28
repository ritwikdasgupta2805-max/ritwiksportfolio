"use client";
import { Announce } from "./FightHud";
import { GoldBurst, Sunburst } from "./Celebrate";

const ART: Record<string, string> = {
  "silent-kunoichi": "art/victory-kunoichi-v1.webp",
  "crimson-ronin": "art/victory-ronin-v1.webp",
  gravekeeper: "art/victory-gravekeeper-v1.webp",
};
/** how long it stays: the painting tears in, holds, KAGE WINS lands over it, then both go */
export const VICTORY_MS = 4600;

/**
 * A duel won: the defeat painting (its own torn-paper panel) slams in across the screen, then KAGE WINS. It stays
 * up until the level's ending takes over (its story pages or its card): never a glimpse of the empty field between.
 */
export default function Victory({ boss, flawless }: { boss: string; flawless: boolean }) {
  const src = ART[boss];
  return (
    <div className="pointer-events-none absolute inset-0 z-[25]">
      <div className="fade-in absolute inset-0 bg-ink/60" />
      {/* the Gravekeeper's end: the whole screen washed 40% red */}
      {boss === "gravekeeper" && <div className="fade-in absolute inset-0" style={{ background: "rgba(214, 24, 30, 0.4)" }} />}
      <div className="absolute inset-x-0 top-[18%] flex flex-col items-center">
        {src && <img src={src} alt="" draggable={false} className="victory-tear w-[112vw] max-w-none drop-shadow-[0_18px_40px_rgba(0,0,0,0.7)]" style={{ maxWidth: "none" }} />}
        <div className="victory-word relative -mt-[3vw] w-full">
          {/* light breaking out behind the words, and gold flung out as they land */}
          <Sunburst size={520} opacity={0.42} style={{ animationDelay: "0s, 1.6s" }} />
          <GoldBurst size={420} power={2.2} delay={1.65} />
          <GoldBurst size={300} power={1.2} delay={2.05} />
          <Announce inline label={flawless ? "FLAWLESS VICTORY" : "VICTORY"} word="KAGE WINS" kanji="勝利" tone={flawless ? "gold" : "paper"} />
        </div>
      </div>
    </div>
  );
}
