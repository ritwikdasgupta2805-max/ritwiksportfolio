// Firing shrinkage from the sizes typed before and after firing, e.g. "14 × 12 cm" → "12.5 × 10.8 cm".
// Each pair of numbers is compared in order (width with width, height with height); the result
// is the average, with the per-measurement figures when they differ noticeably.
const nums = (s) => (String(s || '').replace(/,/g, '.').match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => n > 0);

export function shrinkage(before, after) {
  const a = nums(before), b = nums(after);
  const n = Math.min(a.length, b.length);
  if (!n) return null;
  const parts = [];
  for (let i = 0; i < n; i++) parts.push(((a[i] - b[i]) / a[i]) * 100);
  const avg = parts.reduce((x, y) => x + y, 0) / n;
  return { pct: avg, parts, uneven: n > 1 && Math.max(...parts) - Math.min(...parts) >= 1 };
}

const fmt = (v) => `${Math.abs(v) < 10 ? v.toFixed(1) : v.toFixed(1).replace(/\.0$/, '')}%`;
export function shrinkageText(before, after) {
  const s = shrinkage(before, after);
  if (!s) return '';
  if (s.pct < 0) return `Grew ${fmt(-s.pct)} in firing`;
  return s.uneven ? `${fmt(s.pct)} shrinkage (${s.parts.map(fmt).join(', ')})` : `${fmt(s.pct)} shrinkage`;
}
