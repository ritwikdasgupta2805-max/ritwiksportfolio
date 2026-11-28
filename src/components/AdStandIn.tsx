"use client";
import { useEffect, useRef, useState } from "react";
import { setWebStandIn, type AdPlacement } from "@/lib/ads";
import { audio } from "@/game/audio/AudioManager";

const SECONDS = 5;
const WHAT: Record<AdPlacement, string> = {
  "second-chance": "one more life",
  "extra-life": "a fourth life for this level",
  "double-arms": "six weapon uses to start this level",
  "level-end": "",
};

/**
 * The web's stand-in for a rewarded ad (the app plays a real one): a short countdown, then the reward.
 * Closing early earns nothing, as with a real ad.
 */
export default function AdStandIn() {
  const [ad, setAd] = useState<{ p: AdPlacement; left: number } | null>(null);
  const done = useRef<((ok: boolean) => void) | null>(null);
  useEffect(() => {
    setWebStandIn(
      (p) =>
        new Promise<boolean>((res) => {
          done.current = res;
          setAd({ p, left: p === "level-end" ? 3 : SECONDS });
        }),
    );
    return () => setWebStandIn(null);
  }, []);
  useEffect(() => {
    if (!ad) return;
    if (ad.left <= 0) {
      const t = setTimeout(() => finish(true), 400);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setAd((a) => (a ? { ...a, left: a.left - 1 } : a)), 1000);
    return () => clearTimeout(t);
  }, [ad]);
  const finish = (ok: boolean) => {
    setAd(null);
    if (ok && ad?.p !== "level-end") audio.unlockChime();
    done.current?.(ok);
    done.current = null;
  };
  if (!ad) return null;
  return (
    <div className="fade-in absolute inset-0 z-[80] flex items-center justify-center bg-black/90 p-6" role="dialog" aria-label="Advert">
      <div className="w-full max-w-[320px] rounded-3xl bg-[#0d0c12] p-5 text-center text-paper ring-1 ring-paper/10">
        <span className="inline-block rounded-full bg-paper/10 px-3 py-1 text-[10.5px] font-extrabold tracking-[0.24em] text-paper/70">AD</span>
        <div className="mt-3 font-comic text-[22px] leading-tight">{ad.p === "level-end" ? "An ad plays here in the app" : "A short video ad plays here in the app"}</div>
        {ad.p !== "level-end" && <div className="mt-2 text-[13px] font-medium text-paper/65">Watch it through for {WHAT[ad.p]}.</div>}
        <div className="tabular mt-4 font-comic text-[44px] leading-none text-vermilion">{Math.max(0, ad.left)}</div>
        {ad.p !== "level-end" && (
          <button onClick={() => finish(false)} className="mt-4 h-10 w-full rounded-full text-[11px] font-extrabold tracking-[0.2em] text-paper/70 ring-1 ring-paper/20">
            CLOSE (NO REWARD)
          </button>
        )}
      </div>
    </div>
  );
}
