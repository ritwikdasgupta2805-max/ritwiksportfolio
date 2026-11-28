/**
 * The opening cut: three sword strokes across the dark (down-right, across, down-left), one after another, then the
 * dark falls apart along the cuts and the cover shows through. Driven by the intro's own clock (t, ms), so it pauses
 * with it in the background.
 */
type P = { x: number; y: number };

/** when each stroke starts, how long it takes to cross, when the dark comes apart and how long that takes */
const CUTS = [150, 420, 690];
const DRAW = 120;
const SPLIT = 1000;
const FALL = 650;
export const SLASH_MS = SPLIT + FALL;

/** the strokes, as fractions of the screen (each runs well past the edges) */
const LINES: [P, P][] = [
  [{ x: -0.15, y: 0.16 }, { x: 1.15, y: 0.6 }],
  [{ x: -0.15, y: 0.52 }, { x: 1.15, y: 0.44 }],
  [{ x: 1.15, y: 0.22 }, { x: -0.15, y: 0.8 }],
];

/** one side of a line (Sutherland–Hodgman against a half-plane) */
function clip(poly: P[], a: P, b: P, side: number) {
  const s = (p: P) => side * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
  const out: P[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const sp = s(p), sq = s(q);
    if (sp >= 0) out.push(p);
    if ((sp >= 0) !== (sq >= 0)) {
      const k = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
    }
  }
  return out;
}

function pieces(w: number, h: number) {
  let ps: P[][] = [[{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]];
  for (const [a0, b0] of LINES) {
    const a = { x: a0.x * w, y: a0.y * h }, b = { x: b0.x * w, y: b0.y * h };
    ps = ps.flatMap((p) => [clip(p, a, b, 1), clip(p, a, b, -1)]).filter((p) => p.length >= 3);
  }
  return ps;
}

let cache: { w: number; h: number; ps: P[][] } | null = null;

export default function SlashOpen({ t }: { t: number }) {
  if (t >= SLASH_MS) return null;
  const w = window.innerWidth, h = window.innerHeight;
  if (!cache || cache.w !== w || cache.h !== h) cache = { w, h, ps: pieces(w, h) };
  const cx = w / 2, cy = h * 0.45, diag = Math.hypot(w, h);
  const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const fall = t < SPLIT ? 0 : (t - SPLIT) / FALL;
  // each stroke lands with a jolt
  let jolt = 0;
  for (const c of CUTS) if (t >= c + DRAW && t < c + DRAW + 140) jolt = 1 - (t - c - DRAW) / 140;
  const shake = jolt * 5;
  // a white flash as the dark gives way
  const flash = t >= SPLIT && t < SPLIT + 180 ? 0.35 * (1 - (t - SPLIT) / 180) : 0;
  const lineFade = t < SPLIT ? 1 : Math.max(0, 1 - (t - SPLIT) / 160);
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden style={{ transform: shake ? `translate(${shake}px, ${-shake * 0.6}px)` : undefined }}>
      {/* whole until it falls apart (the pieces' anti-aliased edges would show the seams early) */}
      {t < SPLIT && <div className="absolute inset-[-12px] bg-[#050407]" />}
      {t >= SPLIT && cache.ps.map((poly, i) => {
        const mx = poly.reduce((s, p) => s + p.x, 0) / poly.length, my = poly.reduce((s, p) => s + p.y, 0) / poly.length;
        const dx = mx - cx, dy = my - cy, d = Math.hypot(dx, dy) || 1;
        const k = ease(fall);
        const go = k * diag * 0.45;
        const rot = k * (i % 2 ? 7 : -7);
        return (
          <div
            key={i}
            className="absolute inset-0 bg-[#050407]"
            style={{
              clipPath: `polygon(${poly.map((p) => `${p.x}px ${p.y}px`).join(",")})`,
              transform: `translate(${(dx / d) * go}px, ${(dy / d) * go + 60 * k * k}px) rotate(${rot}deg)`,
              transformOrigin: `${mx}px ${my}px`,
              opacity: 1 - Math.max(0, fall - 0.45) / 0.55,
            }}
          />
        );
      })}
      <svg className="absolute inset-0" width={w} height={h} style={{ opacity: lineFade }}>
        <defs>
          <filter id="slash-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        {LINES.map(([a0, b0], i) => {
          const p = Math.min(1, Math.max(0, (t - CUTS[i]) / DRAW));
          if (p <= 0) return null;
          const a = { x: a0.x * w, y: a0.y * h }, b = { x: b0.x * w, y: b0.y * h };
          const e = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
          // fresh: thick and hot; then it settles to a thin glowing seam
          const age = Math.max(0, t - CUTS[i] - DRAW);
          const heat = Math.max(0, 1 - age / 260);
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke="#e0344e" strokeWidth={10 + 10 * heat} strokeLinecap="round" filter="url(#slash-glow)" opacity={0.85} />
              <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke="#fff3e6" strokeWidth={1.5 + 3 * heat} strokeLinecap="round" />
            </g>
          );
        })}
      </svg>
      {flash > 0 && <div className="absolute inset-0 bg-white" style={{ opacity: flash }} />}
    </div>
  );
}
