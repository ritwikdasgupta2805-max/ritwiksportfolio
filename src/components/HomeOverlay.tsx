"use client";
import { useEffect } from "react";
import type { SaveData } from "@/lib/save";
import { CampaignCard, EndlessCard } from "./HomeCards";
import { SettingsCorner } from "./Settings";

interface Props {
  save: SaveData;
  muted?: boolean;
  onPlay: () => void;
  onCampaign: () => void;
  onToggleSound?: () => void;
  onSettings?: () => void;
  onAchievements?: () => void;
}

const COVER = "art/intro-cover-v2.webp";

/**
 * Home: the cover (KAGE, the greatest warrior alive) as the poster it is, its colours bled out behind it, and
 * beneath it the two ways in: the campaign (the chapter he is on; opens the campaign page) and the endless road.
 * In landscape the poster stands on the left and the ways in on the right.
 */
export default function HomeOverlay({ save, onPlay, onCampaign, onSettings, onAchievements }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // (not while a control has the keys: the sound sliders, their buttons)
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "BUTTON")) return;
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        onCampaign();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onCampaign]);

  return (
    <div className="fade-in absolute inset-0 z-30 overflow-hidden bg-ink">
      {/* the poster's own colours, blurred out to the edges */}
      <img src={COVER} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover" style={{ filter: "blur(30px) brightness(0.35) saturate(1.3)" }} />

      <div className="relative flex h-full flex-col [@media(max-height:500px)]:flex-row">
        {/* the poster: it takes whatever height the cards leave (never pushing them off screen); the whole of it
            shows, title and Kage, its own blurred colours filling either side */}
        <div className="relative min-h-0 flex-1 [@media(max-height:500px)]:h-full [@media(max-height:500px)]:flex-none">
          <img
            src={COVER}
            alt="KAGE: the greatest warrior alive"
            className="home-poster wordmark-in absolute inset-0 h-full w-full select-none object-contain object-top [@media(max-height:500px)]:relative [@media(max-height:500px)]:w-auto"
            draggable={false}
          />
        </div>

        {/* the ways in */}
        <div
          className="rise-in relative flex shrink-0 flex-col justify-end px-5 pt-3 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:justify-center [@media(max-height:500px)]:pl-2 [@media(max-height:500px)]:pr-6"
          style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))", animationDelay: "0.4s" }}
        >
          <div className="mx-auto w-full max-w-sm">
            <CampaignCard save={save} onClick={onCampaign} />
            <div className="mt-3">
              <EndlessCard save={save} onClick={onPlay} />
            </div>
          </div>
        </div>
      </div>
      {onSettings && <SettingsCorner onOpen={onSettings} onAchievements={onAchievements} />}
    </div>
  );
}
