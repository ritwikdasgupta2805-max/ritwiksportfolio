"use client";
import { useEffect, useRef, useState } from "react";
import type { BossId } from "@/game/sim/campaign";

/** The samurai's inner voice before a duel: narration boxes, one after the other. */
const LINES: Partial<Record<BossId, string[]>> = {
  "crimson-ronin": ["He never stops moving.", "Neither do I. Watch the blade, not the eyes."],
  "silent-kunoichi": ["Too quiet. She's already here.", "Trust the shadow, not the sound."],
  gravekeeper: ["The ground is full of them.", "Cut down what rises. Then cut him."],
};

export default function InnerVoice({ id, onDone }: { id: BossId; onDone: () => void }) {
  const lines = LINES[id] ?? [];
  const [shown, setShown] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    // after the split-panel intro; each box lands on its own beat
    const ts = [setTimeout(() => setShown(1), 3200), setTimeout(() => setShown(2), 4400), setTimeout(() => done.current(), 7300)];
    return () => ts.forEach(clearTimeout);
  }, []);
  return (
    <div className="pointer-events-none absolute right-[4%] top-[16%] z-20 flex max-w-[44%] landscape:max-w-[34%] flex-col items-end gap-2">
      {lines.slice(0, shown).map((l, i) => (
        <div
          key={i}
          className="panel-slam border-[3px] border-ink bg-[#ffe45a] px-3 py-1.5 text-left font-ui text-[clamp(12px,2.6vmin,18px)] leading-tight tracking-[0.04em] text-ink shadow-[4px_4px_0_#0a0b10]"
          style={{ transform: `rotate(${i % 2 ? 1.5 : -1.5}deg)` }}
        >
          {l.toUpperCase()}
        </div>
      ))}
    </div>
  );
}
