"use client";

/**
 * A card's numbers as one panel: a single dark plate split by hairlines into columns (three for six numbers,
 * otherwise two per row up to four across), each number centred over its label. Nothing is left out; it just
 * stops being a stack of boxes.
 */
export default function StatPanel({ cells, className = "" }: { cells: [string, string][]; className?: string }) {
  const cols = cells.length === 6 || cells.length === 3 ? 3 : cells.length >= 4 ? 4 : Math.max(1, cells.length);
  return (
    <div className={`grid overflow-hidden rounded-2xl bg-paper/[0.05] ring-1 ring-paper/[0.08] ${className}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {cells.map(([k, v], i) => {
        const col = i % cols, row = Math.floor(i / cols);
        return (
          <div key={k} className={`flex flex-col items-center justify-center px-1 py-2.5 text-center ${col ? "border-l border-paper/[0.08]" : ""} ${row ? "border-t border-paper/[0.08]" : ""}`}>
            <div className="tabular font-comic text-[20px] leading-none text-paper">{v}</div>
            <div className="mt-1.5 text-[9px] font-bold uppercase leading-tight tracking-[0.12em] text-paper/50">{k}</div>
          </div>
        );
      })}
    </div>
  );
}
