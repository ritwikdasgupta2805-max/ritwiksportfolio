"use client";
import { useEffect } from "react";
import { SoundIcon } from "./Icons";

interface Props {
  volume: number;
  muted: boolean;
  onVolume: (v: number) => void;
  onMute: () => void;
  onResume: () => void;
  onHome: () => void;
}

export default function PauseOverlay({ volume, muted, onVolume, onMute, onResume, onHome }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter") onResume();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onResume]);
  return (
    <div className="fade-in absolute inset-0 z-30 grid place-items-center bg-ink/70 px-6">
      <div className="w-full max-w-xs text-center">
        <div className="font-brush text-6xl text-paper">止</div>
        <div className="mt-1 text-sm font-extrabold tracking-[0.4em] text-paper/70">PAUSED</div>
        <button onClick={onResume} className="btn-paper mt-6 h-14 w-full text-xl font-extrabold tracking-[0.2em]" autoFocus>
          RESUME
        </button>
        <button onClick={onHome} className="mt-3 h-12 w-full rounded-lg border border-paper/30 text-base font-extrabold tracking-[0.2em] text-paper">
          HOME
        </button>
        <div className="mt-6 flex items-center gap-3 rounded-lg bg-paper/10 px-3 py-2">
          <button onClick={onMute} className="grid h-9 w-9 place-items-center text-paper" aria-label={muted ? "Unmute" : "Mute"}>
            <SoundIcon off={muted} />
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              onVolume(v);
              if (muted && v > 0) onMute();
            }}
            className="flex-1"
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
  );
}
