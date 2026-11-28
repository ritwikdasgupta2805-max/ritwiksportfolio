"use client";
import { audio } from "@/game/audio/AudioManager";
import { useEffect } from "react";
import { ArtIconImg } from "./Icons";
import SoundSettings from "./SoundSettings";
import { GearIcon } from "./Settings";
import { CampaignCard } from "./HomeCards";
import type { SaveData } from "@/lib/save";

interface Props {
  volume: number;
  musicVolume: number;
  muted: boolean;
  onVolume: (v: number) => void;
  onMusicVolume: (v: number) => void;
  onMute: () => void;
  onResume: () => void;
  onHome: () => void;
  onSettings?: () => void;
  save?: SaveData | null;
}

export default function PauseOverlay({ volume, musicVolume, muted, onVolume, onMusicVolume, onMute, onResume, onHome, onSettings, save }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter") onResume();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onResume]);
  return (
    <div
      className="fade-in absolute inset-0 z-30 flex flex-col items-center px-5 backdrop-blur-md"
      style={{
        // the level stays faintly behind (blurred, so its HUD and buttons don't compete), darker towards the edges
        background: "radial-gradient(120% 70% at 50% 38%, rgba(10,11,16,0.62), rgba(10,11,16,0.9) 70%), linear-gradient(to bottom, rgba(10,11,16,0.2), rgba(10,11,16,0.85))",
        paddingTop: "max(16px, env(safe-area-inset-top))",
        paddingBottom: "max(20px, env(safe-area-inset-bottom))",
      }}
    >
      {/* the moment: stopped, and the way back in */}
      <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center text-center">
        <div className="relative">
          <div className="font-brush text-[64px] leading-none text-paper drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)]">止</div>
        </div>
        <div className="mt-2 flex items-center gap-3 text-[13px] font-extrabold tracking-[0.42em] text-paper/70">
          <span className="h-px w-8 bg-paper/30" />
          <span className="pl-[0.42em]">PAUSED</span>
          <span className="h-px w-8 bg-paper/30" />
        </div>
        <button onClick={onResume} className="group mx-auto mt-10 flex flex-col items-center gap-3 outline-none active:scale-95" style={{ transition: "transform 0.12s" }} aria-label="Resume">
          <span className="relative grid place-items-center">
            {/* a warm glow behind it, breathing */}
            <span className="pause-glow absolute h-[150px] w-[150px] rounded-full" aria-hidden />
            <span className="relative"><ArtIconImg icon="play" size={96} /></span>
          </span>
          <span className="pl-[0.32em] text-[15px] font-extrabold tracking-[0.32em] text-paper">RESUME</span>
        </button>
      </div>

      {/* settings, then the way out: one column, the cards' width */}
      <div className="w-full max-w-sm">
        <SoundSettings volume={volume} musicVolume={musicVolume} muted={muted} onVolume={onVolume} onMusicVolume={onMusicVolume} onMute={onMute} />
        {onSettings && (
          <button
            onClick={() => (audio.sheetOpen(), onSettings())}
            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-ink/70 text-[12px] font-extrabold tracking-[0.24em] text-paper/80 ring-1 ring-paper/10 active:scale-[0.98]"
          >
            <GearIcon size={16} />
            <span className="pl-[0.24em]">ALL SETTINGS</span>
          </button>
        )}
        {/* out of the level: the campaign page (the same way in as on the home screen) */}
        {save && (
          <div className="mt-3">
            <CampaignCard save={save} onClick={() => (audio.tap(), onHome())} />
          </div>
        )}
      </div>
    </div>
  );
}
