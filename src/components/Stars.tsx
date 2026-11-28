"use client";
import { useId } from "react";

/**
 * A level's stars: three, gold where earned. Each is a cut-gold star: ten bevelled facets (lit from the top left),
 * a polished rim, a soft golden glow around it and a glint that now and then runs across it. One not yet earned is
 * the same star sunk into the dark, an empty setting waiting for it.
 */
// the outer points and inner corners of a five-pointed star (24 × 24, centred at 12, 12.6)
const C = { x: 12, y: 12.6 };
const PTS: [number, number][] = (() => {
  const p: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 10.6 : 4.5;
    p.push([C.x + r * Math.cos(a), C.y + r * Math.sin(a)]);
  }
  return p;
})();
const PATH = "M" + PTS.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L") + "Z";
/** each facet's light: from the top left, so the faces turned that way are bright and those turned away dark */
const FACETS = PTS.map((a, i) => {
  const b = PTS[(i + 1) % 10];
  const mx = (a[0] + b[0]) / 2 - C.x, my = (a[1] + b[1]) / 2 - C.y;
  const len = Math.hypot(mx, my) || 1;
  // light from up-left
  const lit = Math.max(0, (-mx * 0.62 - my * 0.78) / len);
  // alternate halves of each point catch the light differently (the ridge down its middle)
  const ridge = i % 2 === 0 ? 0.16 : -0.1;
  return { d: `M${C.x} ${C.y}L${a[0].toFixed(2)} ${a[1].toFixed(2)}L${b[0].toFixed(2)} ${b[1].toFixed(2)}Z`, k: Math.max(0, Math.min(1, 0.28 + lit * 0.62 + ridge)) };
});

export function Star({ on, size = 16, className = "", style }: { on: boolean; size?: number; className?: string; style?: React.CSSProperties }) {
  const u = useId().replace(/:/g, "");
  if (!on)
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className={className} style={style} aria-hidden>
        <defs>
          <linearGradient id={`se-${u}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#050407" stopOpacity="0.85" />
            <stop offset="1" stopColor="#2a2430" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        {/* sunk into the surface: dark inside, a lit lower lip */}
        <path d={PATH} fill={`url(#se-${u})`} stroke="rgba(246,239,224,0.22)" strokeWidth="0.9" strokeLinejoin="round" />
        <path d={PATH} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth="0.9" strokeLinejoin="round" transform="translate(0 -0.6)" />
      </svg>
    );
  return (
    <span className={`star-gold ${className}`} style={{ width: size, height: size, ...style }} aria-hidden>
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: "visible" }}>
        <defs>
          <radialGradient id={`sg-${u}`} cx="0.38" cy="0.32" r="0.8">
            <stop offset="0" stopColor="#fff6c8" />
            <stop offset="0.35" stopColor="#ffd34d" />
            <stop offset="0.75" stopColor="#e39a12" />
            <stop offset="1" stopColor="#9c5a06" />
          </radialGradient>
          <linearGradient id={`sr-${u}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff3b0" />
            <stop offset="0.5" stopColor="#d48a10" />
            <stop offset="1" stopColor="#6b3a02" />
          </linearGradient>
          <linearGradient id={`sh-${u}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`sc-${u}`}>
            <path d={PATH} />
          </clipPath>
        </defs>
        {/* the gold body */}
        <path d={PATH} fill={`url(#sg-${u})`} />
        {/* the bevelled facets */}
        <g clipPath={`url(#sc-${u})`}>
          {FACETS.map((f, i) => (
            <path key={i} d={f.d} fill={f.k > 0.5 ? "#fff1a8" : "#7a4304"} fillOpacity={Math.abs(f.k - 0.5) * 1.1} />
          ))}
          {/* a glint now and then sweeping across */}
          <g transform="rotate(24 12 12)">
            <rect className="star-sweep" x="-14" y="-6" width="9" height="36" fill={`url(#sh-${u})`} />
          </g>
        </g>
        {/* the polished rim and a hot specular point */}
        <path d={PATH} fill="none" stroke={`url(#sr-${u})`} strokeWidth="1.1" strokeLinejoin="round" />
        <ellipse cx="9.3" cy="8.6" rx="1.5" ry="0.9" fill="#fff" opacity="0.9" transform="rotate(-35 9.3 8.6)" />
        {/* a little four-pointed sparkle on the top point */}
        <path className="star-spark" d="M12 -0.6l0.55 1.9 1.9 0.55-1.9 0.55L12 4.3l-0.55-1.9-1.9-0.55 1.9-0.55z" fill="#fff" />
      </svg>
    </span>
  );
}

export default function Stars({ n, size = 16, gap = 2, stamp = false }: { n: number; size?: number; gap?: number; stamp?: boolean }) {
  return (
    <span className="inline-flex items-center" style={{ gap }} aria-label={`${n} of 3 stars`} role="img">
      {[0, 1, 2].map((i) => (
        <Star key={i} on={i < n} size={size} className={stamp && i < n ? "stamp" : ""} style={stamp ? { animationDelay: `${0.45 + i * 0.22}s` } : undefined} />
      ))}
    </span>
  );
}
