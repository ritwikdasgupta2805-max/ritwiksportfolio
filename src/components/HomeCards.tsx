"use client";
import { chapterArt } from "./chapterArt";
import type { SaveData } from "@/lib/save";
import { LEVELS, levelDef } from "@/game/sim/campaign";
import { levelStatus } from "./CampaignMap";

const CARD = chapterArt;
const KANJI_NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

/** the chapter he is on (the next to play), and whether the whole campaign is behind him */
export function campaignHere(save: SaveData) {
  const levels = LEVELS.slice(0, 10);
  const c = save.campaign;
  const open = levels.find((l) => levelStatus(levelDef(l.n), save) === "open")?.n;
  const current = open ?? Math.min(levels.length, c.cleared + 1);
  // the next chapter exists but is still being made (everything playable is cleared)
  const soon = !open && levelStatus(levelDef(current), save) === "soon";
  return { current, total: levels.length, cleared: c.cleared, soon, allDone: !open && !soon && c.cleared >= levels.length };
}

/** a way in (home, pause): a strip of a painting on the left, the words and its call to action on the right */
function Ingress({ img, imgPos, ring, onClick, label, over, kanji, title, cta, ctaClass, sub }: {
  img: string; imgPos?: string; ring: string; onClick: () => void; label: string; over: React.ReactNode; kanji?: string; title: string; cta: string; ctaClass: string; sub?: string;
}) {
  return (
    <button onClick={onClick} className={`relative flex w-full items-stretch overflow-hidden rounded-2xl bg-ink/85 text-left shadow-[0_14px_40px_rgba(0,0,0,0.6)] ring-2 ${ring} active:scale-[0.98]`} style={{ transition: "transform 0.12s" }} aria-label={label}>
      <div className="relative min-h-[112px] w-[96px] shrink-0 self-stretch overflow-hidden" aria-hidden>
        <img src={img} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: imgPos ?? "center" }} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
        {over && <div className="tabular flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-paper/70">{over}</div>}
        {kanji && <div className=" whitespace-nowrap font-brush text-[14px] leading-none text-vermilion">{kanji}</div>}
        <div className="mt-1 line-clamp-2 font-comic text-[clamp(18px,5.6vw,22px)] leading-[1.05] text-paper">{title}</div>
        {sub && <div className="tabular mt-1.5 text-[11px] font-bold tracking-[0.12em] text-paper/60">{sub}</div>}
        <div className="mt-2">
          <span className={ctaClass}>▶︎ {cta}</span>
        </div>
      </div>
    </button>
  );
}

/**
 * The campaign as a whole (it opens the campaign page with every chapter): three chapter cards fanned like a
 * hand (the ones he has reached), the ten chapters as a row of marks, and how many are behind him.
 */
export function CampaignCard({ save, onClick }: { save: SaveData; onClick: () => void; cta?: string }) {
  const { current, total, cleared } = campaignHere(save);
  const levels = LEVELS.slice(0, 10);
  // the reached chapters nearest where he is (the first three on a fresh start)
  const top = Math.max(3, Math.min(total, current));
  const fan = [top - 2, top - 1, top];
  return (
    <button onClick={onClick} className="relative flex w-full items-stretch overflow-hidden rounded-2xl bg-ink/85 text-left shadow-[0_14px_40px_rgba(0,0,0,0.6)] ring-2 ring-vermilion active:scale-[0.98]" style={{ transition: "transform 0.12s" }} aria-label={`The campaign: ${cleared} of ${total} chapters cleared. Open all chapters`}>
      <div className="relative min-h-[112px] w-[96px] shrink-0 self-stretch overflow-hidden bg-[#1a0d0d]" aria-hidden>
        {fan.map((n, i) => {
          const reached = n <= current;
          return (
            <img
              key={n}
              src={CARD(n)}
              alt=""
              draggable={false}
              className="absolute top-1/2 -mt-[42px] h-[84px] w-[56px] rounded-md object-cover shadow-[0_4px_10px_rgba(0,0,0,0.6)] ring-1 ring-paper/30"
              style={{ left: 6 + i * 17, transform: `rotate(${(i - 1) * 9}deg)`, zIndex: i, filter: reached ? "none" : "grayscale(1) brightness(0.45)" }}
            />
          );
        })}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
        <div className="whitespace-nowrap font-brush text-[14px] leading-none text-vermilion">十の章</div>
        <div className="mt-1 font-comic text-[clamp(18px,5.6vw,22px)] leading-[1.05] text-paper">THE CAMPAIGN</div>
        {/* the ten chapters: cleared, the one he is on, the ones ahead */}
        <div className="mt-1.5 flex items-center gap-1" aria-hidden>
          {levels.map((l) => {
            const s = levelStatus(levelDef(l.n), save);
            return <span key={l.n} className="h-1.5 w-3 rounded-full" style={{ background: s === "cleared" ? "#f6efe0" : s === "open" ? "#e0344e" : "rgba(246,239,224,0.22)" }} />;
          })}
        </div>
        <div className="tabular mt-1 text-[11px] font-bold tracking-[0.16em] text-paper/65">{cleared} / {total} CHAPTERS CLEARED</div>
        <div className="mt-2">
          <span className="pill-red">▶︎ ALL CHAPTERS</span>
        </div>
      </div>
    </button>
  );
}

/** the endless road, and the best it has seen */
export function EndlessCard({ save, onClick }: { save: SaveData; onClick: () => void }) {
  return (
    <Ingress
      img="art/intro-silhouette.webp"
      imgPos="50% 60%"
      ring="ring-gold"
      onClick={onClick}
      label={`Endless journey. Best score ${save.bestScore}, best distance ${save.bestDistance} metres`}
      over={null}
      kanji="無限の道"
      title="ENDLESS JOURNEY"
      sub={`BEST ${save.bestScore.toLocaleString()} · ${save.bestDistance.toLocaleString()} M`}
      cta="RUN"
      ctaClass="pill-red"
    />
  );
}
