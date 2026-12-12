"use client";
import { useEffect } from "react";
import { audio } from "@/game/audio/AudioManager";
import SoundSettings from "./SoundSettings";

export interface SettingsValues {
  volume: number;
  musicVolume: number;
  muted: boolean;
  haptics: boolean;
  calm: boolean;
}

/** The gear: the way into the settings (home, the campaign page, the pause menu) */
export function GearIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" />
    </svg>
  );
}

/** the trophy: the way into the achievements */
export function TrophyIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" />
      <path d="M17 5h2.5a1.5 1.5 0 0 1 1.5 1.5c0 2.2-1.8 4-4 4M7 5H4.5A1.5 1.5 0 0 0 3 6.5c0 2.2 1.8 4 4 4" />
    </svg>
  );
}

/** the gear in a screen's top-right corner */
export function SettingsCorner({ onOpen, onAchievements }: { onOpen: () => void; onAchievements?: () => void }) {
  const top = "max(12px, env(safe-area-inset-top))";
  return (
    <>
    {onAchievements && (
      <button
        onClick={() => (audio.sheetOpen(), onAchievements())}
        className="absolute right-[64px] z-30 grid h-10 w-10 place-items-center rounded-full bg-ink/70 text-gold ring-1 ring-gold/35"
        style={{ top }}
        aria-label="Achievements"
      >
        <TrophyIcon />
      </button>
    )}
    <button
      onClick={() => (audio.sheetOpen(), onOpen())}
      className="absolute right-4 z-30 grid h-10 w-10 place-items-center rounded-full bg-ink/70 text-paper ring-1 ring-paper/25"
      style={{ top: "max(12px, env(safe-area-inset-top))" }}
      aria-label="Settings"
    >
      <GearIcon />
    </button>
    </>
  );
}

function Toggle({ label, body, on, onChange }: { label: string; body: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => (audio.tick(), onChange(!on))}
      className="flex w-full items-center gap-4 rounded-2xl bg-ink/70 px-4 py-3 text-left ring-1 ring-paper/10"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold text-paper">{label}</span>
        <span className="mt-0.5 block text-[12.5px] font-medium leading-snug text-paper/60">{body}</span>
      </span>
      <span className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-vermilion" : "bg-paper/20"}`} aria-hidden>
        <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-paper shadow transition-[left] duration-200 ${on ? "left-[25px]" : "left-[3px]"}`} />
      </span>
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center gap-3 text-[11px] font-extrabold tracking-[0.28em] text-paper/55">
        {title}
        <span className="h-px flex-1 bg-paper/15" />
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

/**
 * Settings: sound (mute, music, sounds), the phone's haptics, and a calmer screen (fewer flashes, less shake).
 * Opened from home, the campaign page and the pause menu; over whatever it was opened from.
 */
export default function Settings({ values, onChange, onClose, lessonDue, onReplayLesson, onPrivacy }: { values: SettingsValues; onChange: (patch: Partial<SettingsValues>) => void; onClose: () => void; lessonDue?: boolean; onReplayLesson?: () => void; onPrivacy?: () => void }) {
  useEffect(() => {
    // the keys are the settings' while they are open (nothing behind reacts); Escape closes
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      e.stopPropagation();
      if (e.code === "Escape") {
        e.preventDefault();
        audio.sheetClose();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose]);
  return (
    <div
      className="fade-in absolute inset-0 z-[70] overflow-y-auto bg-[#0b0a10]/95 backdrop-blur-md"
      style={{ paddingTop: "max(12px, env(safe-area-inset-top))", paddingBottom: "max(24px, env(safe-area-inset-bottom))", touchAction: "pan-y" }}
      role="dialog"
      aria-label="Settings"
    >
      <div className="rise-in mx-auto w-full max-w-sm px-4">
        <div className="flex items-center gap-3">
          <button onClick={() => (audio.sheetClose(), onClose())} className="grid h-10 w-10 place-items-center rounded-full bg-ink/70 text-paper ring-1 ring-paper/25" aria-label="Close settings" autoFocus>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        </div>
        <div className="mt-5 flex items-end gap-3">
          <div className="font-comic text-[34px] leading-none text-paper">SETTINGS</div>
          <div className="pb-0.5 font-brush text-[22px] leading-none text-vermilion">設定</div>
        </div>

        <Section title="SOUND">
          <SoundSettings
            volume={values.volume}
            musicVolume={values.musicVolume}
            muted={values.muted}
            onVolume={(v) => onChange({ volume: v })}
            onMusicVolume={(v) => onChange({ musicVolume: v })}
            onMute={() => onChange({ muted: !values.muted })}
          />
        </Section>

        <Section title="FEEL">
          <Toggle label="Vibration" body="Taps and buzzes on hits, kills and heavy blows." on={values.haptics} onChange={(v) => onChange({ haptics: v })} />
        </Section>

        <Section title="COMFORT">
          <Toggle
            label="Calmer screen"
            body="Fewer and softer flashes, and much less screen shake. For anyone sensitive to flashing or motion."
            on={values.calm}
            onChange={(v) => onChange({ calm: v })}
          />
        </Section>

        {onReplayLesson && (
          <Section title="HELP">
            <button
              onClick={() => (audio.tick(), onReplayLesson())}
              disabled={lessonDue}
              className="flex w-full items-center gap-4 rounded-2xl bg-ink/70 px-4 py-3 text-left ring-1 ring-paper/10 disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold text-paper">{lessonDue ? "Lesson ready" : "Show the controls again"}</span>
                <span className="mt-0.5 block text-[12.5px] font-medium leading-snug text-paper/60">
                  {lessonDue ? "The jump and slash lesson plays the next time you start Level 1." : "Replay the jump and slash lesson the next time you start Level 1."}
                </span>
              </span>
              <span className="shrink-0 text-[20px] text-paper/60">{lessonDue ? "✓" : "↺"}</span>
            </button>
          </Section>
        )}

        <Section title="PRIVACY">
          <div className="space-y-2">
            {/* Google Play asks for the privacy policy to be reachable inside the app (it opens in the browser) */}
            <a
              href="https://ritwiksportfolio.com/kage/privacy/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => audio.tick()}
              className="flex w-full items-center gap-4 rounded-2xl bg-ink/70 px-4 py-3 text-left ring-1 ring-paper/10"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold text-paper">Privacy policy</span>
                <span className="mt-0.5 block text-[12.5px] font-medium leading-snug text-paper/60">What KAGE and its ads use, and your choices.</span>
              </span>
              <span className="shrink-0 text-[20px] text-paper/60">›</span>
            </a>
            {onPrivacy && (
              <button onClick={() => (audio.tick(), onPrivacy())} className="flex w-full items-center gap-4 rounded-2xl bg-ink/70 px-4 py-3 text-left ring-1 ring-paper/10">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-extrabold text-paper">Ad choices</span>
                  <span className="mt-0.5 block text-[12.5px] font-medium leading-snug text-paper/60">Change how ads may use your data.</span>
                </span>
                <span className="shrink-0 text-[20px] text-paper/60">›</span>
              </button>
            )}
          </div>
        </Section>

        <div className="mt-10 text-center text-[11px] font-bold tracking-[0.24em] text-paper/35">影 · KAGE</div>
      </div>
    </div>
  );
}
