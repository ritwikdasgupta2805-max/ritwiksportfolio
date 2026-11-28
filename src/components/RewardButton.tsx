"use client";

/**
 * The one look for an ad the player may choose to watch: a dark pill with a gold hairline; on the left a gold
 * play-badge marked AD, in the middle what it gives (one line) and how (one line), on the right the reward.
 * Once earned it turns quietly gold and says so.
 */
export default function RewardButton({ title, sub, reward, done = false, busy = false, onClick, className = "", compact = false }: {
  title: string;
  sub: string;
  reward: React.ReactNode;
  done?: boolean;
  busy?: boolean;
  onClick: () => void;
  className?: string;
  /** a slimmer pill (the level sheet) */
  compact?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={done || busy}
      className={`flex ${compact ? "h-12" : "h-14"} w-full items-center gap-3 rounded-full pl-2 pr-4 text-left transition-transform active:scale-[0.98] ${done ? "bg-gold/[0.12] ring-1 ring-gold/50" : "bg-[#17140f] ring-1 ring-gold/40"} ${className}`}
      style={{ boxShadow: done ? undefined : "inset 0 1px 0 rgba(242,182,50,0.12)" }}
    >
      <span className={`grid ${compact ? "h-8 w-8" : "h-10 w-10"} shrink-0 place-items-center rounded-full ${done ? "bg-gold/25" : "bg-gold"}`}>
        {done ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f2b632" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : (
          <span className="flex flex-col items-center leading-none text-ink">
            <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden>
              <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
            </svg>
            <span className="mt-[1px] text-[8px] font-extrabold tracking-[0.12em]">AD</span>
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[14px] font-extrabold tracking-[0.12em] ${done ? "text-gold" : "text-paper"}`}>{title}</span>
        <span className="mt-0.5 block truncate text-[11.5px] font-semibold text-paper/55">{busy ? "Loading the ad…" : sub}</span>
      </span>
      <span className="shrink-0">{reward}</span>
    </button>
  );
}
