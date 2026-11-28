"use client";
import type { Hud } from "@/game/KageManager";
import type { CueAct, FightCue } from "@/game/sim/fight";

/**
 * The fight's own HUD, fighting-game style: KAGE's bar on the left, hers on the right (draining
 * towards the middle), the clock between them, and the big words: ROUND 1, FIGHT!, FINISH HER,
 * KAGE WINS, FLAWLESS VICTORY.
 */
export default function FightHud({ fight }: { fight: NonNullable<Hud["fight"]> }) {
  // (below a tenth: the bar burns red and pulses, the frame glowing with it)
  const bar = (hp: number, side: "l" | "r") => {
    const low = hp > 0 && hp <= 10;
    return (
      <div
        className="relative h-[16px] flex-1 skew-x-[-12deg] border-[2px] border-ink bg-[#3a0a08] shadow-[3px_3px_0_#0a0b10]"
        style={low ? { animation: "kLowHp 0.55s ease-in-out infinite alternate" } : undefined}
      >
        <div
          className={`absolute inset-y-0 transition-[width] duration-150 ${low ? "bg-gradient-to-b from-[#ff6a4a] to-[#c8100c]" : "bg-gradient-to-b from-[#ffe36a] to-[#e8a21a]"}`}
          style={{ width: `${Math.max(0, hp)}%`, [side === "l" ? "right" : "left"]: 0, animation: low ? "kLowFill 0.55s ease-in-out infinite alternate" : undefined }}
        />
        {low && <style>{`@keyframes kLowHp{from{box-shadow:3px 3px 0 #0a0b10,0 0 0 rgba(255,40,20,0)}to{box-shadow:3px 3px 0 #0a0b10,0 0 18px 4px rgba(255,40,20,0.85)}}@keyframes kLowFill{from{filter:brightness(0.85)}to{filter:brightness(1.45)}}`}</style>}
      </div>
    );
  };
  const { phase, pt } = fight;
  // the announcer: a cinematic band (as the level titles), its small line, the word in Titan, the kanji in red brush
  let ann: { label: string | null; word: string; kanji: string; tone: "paper" | "red" | "gold" } | null = null;
  // (the Gravekeeper walks in from across the arena: the DUEL band, then nothing while he comes, and FIGHT
  // as the fight itself begins)
  if (phase === "intro") ann = pt < (fight.foe === "grave" ? 2.2 : 1.3) ? { label: `KAGE 影 · ${fight.kanji} ${fight.name.toUpperCase()}`, word: "DUEL", kanji: "一騎打ち", tone: "paper" } : fight.foe === "grave" ? null : { label: null, word: "FIGHT", kanji: "始め", tone: "red" };
  else if (phase === "fight" && pt < 0.7) ann = { label: null, word: "FIGHT", kanji: "始め", tone: "red" };
  // the sensei: the thousand souls, and the Oni
  else if (fight.stage === "p2" && (fight.st ?? 9) < 1.8) ann = { label: "A THOUSAND SOULS", word: "AWAKEN", kanji: "覚醒", tone: "gold" };
  else if (fight.stage === "hybrid" && (fight.st ?? 9) < 1.6) ann = { label: "IT COMES THROUGH HIM", word: "THE ONI", kanji: "鬼", tone: "red" };
  else if (phase === "finish") ann = { label: fight.him ? "HE STAGGERS · SLASH NOW" : "SHE STAGGERS · SLASH NOW", word: fight.him ? "FINISH HIM" : "FINISH HER", kanji: "止め", tone: "red" };
  // (a win: the victory painting and KAGE WINS are their own overlay, see Victory)
  else if (phase === "ko") ann = { label: "DEFEATED", word: "K.O.", kanji: "敗北", tone: "red" };
  const word = ann?.word ?? null;
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 z-[6] px-3" style={{ top: "calc(env(safe-area-inset-top) + 156px)" }}>
        <div className="flex items-center gap-2">
          {bar(fight.khp, "l")}
          <div className="tabular grid h-[38px] w-[44px] place-items-center border-[2px] border-ink bg-[#0a0b10] font-comic text-[22px] leading-none text-paper shadow-[3px_3px_0_#0a0b10]">{fight.foe === "sensei" ? "∞" : fight.clock}</div>
          {bar(fight.nhp, "r")}
        </div>
        <div className="mt-1 flex justify-between font-ui text-[13px] tracking-[0.08em] text-paper" style={{ WebkitTextStroke: "0.6px #0a0b10" }}>
          <span>KAGE 影</span>
          <span>{fight.kanji} {fight.name.toUpperCase()}</span>
        </div>
        {/* the sensei almost gone: his last sliver, marked */}
        {fight.foe === "sensei" && fight.stage === "hybrid" && fight.nhp <= 5 && (
          <div className="mt-1.5 flex justify-end">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="art/ui/say-5pct-v1.webp" alt="5% left" width={757} height={252} className="block h-auto w-[62%] max-w-[300px]" style={{ animation: "kPulse 0.7s ease-in-out infinite alternate", transformOrigin: "100% 0", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.6))" }} />
            <style>{`@keyframes kPulse{from{transform:scale(1)}to{transform:scale(1.08)}}`}</style>
          </div>
        )}
      </div>
      {/* what's coming, and the one button that answers it */}
      {!word && fight.cue && <CueCard cue={fight.cue} />}
      {ann && <Announce key={ann.word} {...ann} />}
    </>
  );
}

const ACT: Record<CueAct, { word: string; img: string | null; tone: string }> = {
  jump: { word: "JUMP", img: "art/ui/ctl-jump.webp", tone: "#f3ead8" },
  dodge: { word: "DODGE", img: "art/ui/ctl-sprint-blank.webp", tone: "#f2c14e" },
  slash: { word: "SLASH!", img: "art/ui/ctl-slash.webp", tone: "#ff5a3c" },
  wait: { word: "WAIT", img: null, tone: "#c9cdd9" },
};

/** the warning: what the opponent is doing, then the button (its own painted disc) and what it does */
function CueCard({ cue }: { cue: FightCue }) {
  const a = ACT[cue.act];
  const open = cue.act === "slash";
  return (
    <div key={cue.key} className="cue-pop pointer-events-none absolute inset-x-0 z-[7] flex justify-center px-4" style={{ top: "calc(env(safe-area-inset-top) + 222px)" }}>
      <div className={`flex items-center gap-3 rounded-full py-1.5 pl-1.5 pr-5 shadow-[0_8px_24px_rgba(0,0,0,0.5)] ring-2 ${open ? "bg-[#c8402f] ring-[#ffd2a8]" : "bg-[#0d0c12]/92 ring-[#c8402f]"}`}>
        {a.img ? (
          <span className="relative grid h-12 w-12 place-items-center">
            <img src={a.img} alt="" className="cue-btn h-12 w-12" draggable={false} />
          </span>
        ) : (
          <span className="grid h-12 w-12 place-items-center rounded-full bg-paper/10 font-brush text-[24px] text-paper/80">待</span>
        )}
        <div className="leading-none">
          <div className={`text-[11px] font-extrabold tracking-[0.22em] ${open ? "text-paper/85" : "text-[#ff8a78]"}`}>{cue.warn}</div>
          <div className="mt-1 font-comic text-[26px]" style={{ color: open ? "#fff6e8" : a.tone }}>{a.word}</div>
        </div>
      </div>
    </div>
  );
}

/** the big moments (ROUND 1, FIGHT, FINISH HER, KAGE WINS, K.O.) */
export function Announce({ label, word, kanji, tone, inline = false }: { label: string | null; word: string; kanji: string; tone: "paper" | "red" | "gold"; inline?: boolean }) {
  return (
    <div className={inline ? "relative" : "pointer-events-none absolute inset-x-0 top-[33%] z-[7]"}>
      <div className="band-bg ann-band relative py-5 text-center">
        <span className="absolute inset-x-[10%] top-0 h-px bg-gradient-to-r from-transparent via-vermilion to-transparent" aria-hidden />
        <span className="absolute inset-x-[10%] bottom-0 h-px bg-gradient-to-r from-transparent via-vermilion to-transparent" aria-hidden />
        {/* a blade's streak across the band as it lands */}
        <span className="ann-streak absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2" aria-hidden />
        {label && (
          <div className={`flex items-center justify-center gap-3 text-[11px] font-bold tracking-[0.3em] ${tone === "gold" ? "band-gold" : "band-sub"}`}>
            <span className="h-px w-6 bg-current opacity-50" />
            <span className="pl-[0.3em]">{label}</span>
            <span className="h-px w-6 bg-current opacity-50" />
          </div>
        )}
        <div className={`ann-word mt-1.5 whitespace-nowrap px-4 font-comic leading-none ${tone === "paper" ? "band-word" : tone === "gold" ? "band-gold" : "band-red"}`} style={{ fontSize: `min(clamp(44px, 14vw, 68px), calc(88vw / ${Math.max(4, word.length) * 0.68}))` }}>
          {word}
        </div>
        <div className="mt-2 font-brush text-[clamp(18px,5vw,24px)] leading-none tracking-[0.3em] text-vermilion">{kanji}</div>
      </div>
    </div>
  );
}
