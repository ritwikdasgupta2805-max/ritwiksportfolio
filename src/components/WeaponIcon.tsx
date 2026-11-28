"use client";
import type { WeaponId } from "@/game/sim/campaign";

/** Ink-and-steel silhouettes of the weapons (original drawings, 48×48). */
export default function WeaponIcon({ id, size = 32, dim = false }: { id: WeaponId | "katana"; size?: number; dim?: boolean }) {
  const steel = dim ? "#6b6f78" : "#e9eef5";
  const edge = dim ? "#4a4e56" : "#ffffff";
  const wood = dim ? "#4a3a2a" : "#7a5634";
  const red = dim ? "#5a2a26" : "#c8402f";
  const gold = dim ? "#6a5a30" : "#d9b45a";
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      {id === "katana" && (
        <g transform="rotate(-40 24 24)">
          <path d="M6 25 L34 23.6 Q43 22.4 45 20.6 Q41 25.2 34 25.6 L6 26.6 Z" fill={steel} />
          <path d="M8 25.3 L34 24.2" stroke={edge} strokeWidth="0.6" />
          <ellipse cx="6.5" cy="25.8" rx="1.4" ry="4" fill={gold} />
          <rect x="-5" y="24.3" width="11" height="3" rx="1" fill={red} />
        </g>
      )}
      {id === "knives" && (
        <g>
          {[[-30, 10, 16], [-20, 16, 26], [-10, 22, 36]].map(([r, x, y], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
              <path d="M0 -2.4 L18 0 L0 2.4 Z" fill={steel} />
              <path d="M1 -1.6 L17 0" stroke={edge} strokeWidth="0.6" />
              <rect x="-8" y="-1.4" width="8" height="2.8" rx="0.8" fill="#1a1418" />
              <circle cx="-9.4" cy="0" r="1.6" fill="none" stroke={steel} strokeWidth="1" />
            </g>
          ))}
        </g>
      )}
      {id === "shuriken" && (
        <g>
          <path d="M24 4 L28 20 L44 24 L28 28 L24 44 L20 28 L4 24 L20 20 Z" fill={steel} />
          <path d="M24 4 L26 21 L44 24" fill="none" stroke={edge} strokeWidth="0.8" />
          <circle cx="24" cy="24" r="3.6" fill="#1a1418" />
          <circle cx="24" cy="24" r="1.4" fill={gold} />
        </g>
      )}
      {id === "naginata" && (
        <g transform="rotate(-42 24 24)">
          <rect x="-6" y="23" width="40" height="2.6" rx="1" fill={wood} />
          <path d="M33 22.6 Q44 21 51 15 Q48 24 33 26.4 Z" fill={steel} />
          <path d="M34 23.4 Q44 21.6 49.5 16.6" fill="none" stroke={edge} strokeWidth="0.7" />
          <ellipse cx="33" cy="24.4" rx="1.2" ry="3.2" fill={gold} />
          <rect x="-7" y="22.6" width="3" height="3.4" fill={red} />
        </g>
      )}
      {id === "odachi" && (
        <g transform="rotate(-50 24 24)">
          <path d="M8 22.4 L40 21 Q49 20 52 17.5 Q49 24 40 24.6 L8 26.2 Z" fill={steel} />
          <path d="M10 23.4 L40 22.4" stroke={edge} strokeWidth="0.8" />
          <ellipse cx="8.4" cy="24.2" rx="2" ry="5.4" fill={gold} />
          <rect x="-8" y="22.6" width="16" height="3.6" rx="1" fill={red} />
        </g>
      )}
      {id === "obsidian-shards" && (
        <g>
          {/* black volcanic glass: three jagged blades with fine red cracks */}
          <path d="M8 40 L18 8 L22 22 L16 42 Z" fill="#0a090d" stroke="#5a5468" strokeWidth="0.8" />
          <path d="M20 42 L30 4 L34 18 L27 44 Z" fill="#0a090d" stroke="#5a5468" strokeWidth="0.8" />
          <path d="M31 40 L42 14 L44 26 L36 42 Z" fill="#0a090d" stroke="#5a5468" strokeWidth="0.8" />
          <path d="M17 34 L19 20 M27 36 L30 16 M37 36 L41 24" stroke="#ff3a14" strokeWidth="1.1" />
        </g>
      )}
      {id === "chain-kunai" && (
        <g>
          {/* a kunai with its ring, the chain trailing back in a loose loop */}
          <g transform="translate(30 17) rotate(-38)">
            <path d="M0 -3.4 L16 0 L0 3.4 Z" fill={steel} />
            <path d="M1 -2.2 L15 0" stroke={edge} strokeWidth="0.7" />
            <rect x="-8" y="-1.6" width="8" height="3.2" rx="0.8" fill={red} />
            <circle cx="-10.4" cy="0" r="2.2" fill="none" stroke={steel} strokeWidth="1.1" />
          </g>
          {Array.from({ length: 10 }, (_, i) => {
            const t = i / 9;
            return <ellipse key={i} cx={21 - t * 15 + Math.sin(t * Math.PI) * 4} cy={25 + t * 17 - Math.sin(t * Math.PI * 1.6) * 6} rx="1.6" ry="1.1" fill="none" stroke={steel} strokeWidth="0.9" transform={`rotate(${30 + i * 25} ${21 - t * 15} ${25 + t * 17})`} />;
          })}
          <circle cx="7" cy="43" r="1.6" fill={gold} />
        </g>
      )}
      {id === "kusarigama" && (
        <g>
          <rect x="6" y="28" width="3" height="14" rx="1" fill={wood} transform="rotate(-15 7 35)" />
          <path d="M6 28 Q14 16 26 16 Q18 22 10 30 Z" fill={steel} />
          <path d="M7.4 27 Q14 18 24 16.6" fill="none" stroke={edge} strokeWidth="0.7" />
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx={11 + i * 3.4} cy={40 - Math.sin((i / 8) * Math.PI) * 8 - i * 1.6} r="1.4" fill="none" stroke={steel} strokeWidth="1" />
          ))}
          <circle cx="42" cy="25" r="3.2" fill="#2a2a30" stroke={steel} strokeWidth="1" />
        </g>
      )}
    </svg>
  );
}
