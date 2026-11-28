"use client";
import { audio } from "@/game/audio/AudioManager";
import { ArtIconImg } from "./Icons";

export interface SoundProps {
  volume: number;
  musicVolume: number;
  muted: boolean;
  onVolume: (v: number) => void;
  onMusicVolume: (v: number) => void;
  onMute: () => void;
}

/** Sound: one mute for everything; the music and the sounds each at their own level (the pause menu, the campaign page). */
export default function SoundSettings({ volume, musicVolume, muted, onVolume, onMusicVolume, onMute }: SoundProps) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-ink/70 py-2 pl-2 pr-4 ring-1 ring-paper/10">
      <button onClick={() => (audio.tap(), onMute())} className="grid h-11 w-11 shrink-0 place-items-center active:scale-95" aria-label={muted ? "Unmute" : "Mute"}>
        <ArtIconImg icon={muted ? "mute" : "sound"} size={44} />
      </button>
      <div className="min-w-0 flex-1">
        {(
          [
            ["Music", musicVolume, onMusicVolume, false],
            ["Sound", volume, onVolume, true],
          ] as const
        ).map(([label, v, set, tapOnLift]) => (
          <label key={label} className="flex h-9 items-center gap-3">
            <span className="w-[52px] shrink-0 pt-[3px] text-[10.5px] font-extrabold uppercase leading-none tracking-[0.2em] text-paper/60">{label}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : v}
              // (the sounds: a tap at the new level as the finger lifts, so it can be heard; the music is heard as it is)
              onPointerUp={() => tapOnLift && setTimeout(() => audio.tap(), 60)}
              onKeyUp={() => tapOnLift && audio.tap()}
              onChange={(e) => {
                const n = Number(e.target.value);
                set(n);
                if (muted && n > 0) onMute();
              }}
              className="min-w-0 flex-1"
              aria-label={`${label} volume`}
            />
            <span className="tabular w-9 shrink-0 text-right text-[12px] font-bold text-paper/60">{Math.round((muted ? 0 : v) * 100)}%</span>
          </label>
        ))}
      </div>
    </div>
  );
}

