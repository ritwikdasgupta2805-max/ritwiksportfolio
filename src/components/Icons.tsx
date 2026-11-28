export function SoundIcon({ off }: { off?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {off ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" />}
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

/** the painted round buttons (black lacquer, gold rim): play, pause, sound on, sound off */
export type ArtIcon = "play" | "pause" | "sound" | "mute" | "close";
export function ArtIconImg({ icon, size }: { icon: ArtIcon; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`art/ui/btn-${icon}-v1.webp`} alt="" width={size} height={size} draggable={false} decoding="async" style={{ width: size, height: size, display: "block", filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.45))" }} />;
}
