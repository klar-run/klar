/* Glyphs for the tech-d charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

/* Cycle-time dots: [x, y, accent] */
const DOTS: [number, number, boolean][] = [
  [9, 31, false], [12, 28, true], [15, 32, false], [18, 26, false], [20, 30, true], [23, 22, false], [26, 31, false],
  [28, 27, true], [31, 29, false], [34, 18, false], [36, 30, true], [39, 25, false], [42, 31, false], [44, 28, true],
  [47, 12, false], [49, 30, false], [52, 26, true],
]

/* Token chips: [x, y, w, heat] */
const CHIPS: [number, number, number, number][] = [
  [4, 8, 12, 0.1], [18, 8, 8, 0.45], [28, 8, 10, 0.15], [40, 8, 16, 0.9],
  [4, 18, 7, 0.2], [13, 18, 14, 0.6], [29, 18, 9, 0.1], [40, 18, 10, 0.3],
  [4, 28, 16, 0.75], [22, 28, 8, 0.1], [32, 28, 12, 0.5],
]

export const techDGlyphs: Record<string, ReactNode> = {
  'tech-marey': (
    <>
      {[6, 14, 20, 27, 34].map((y, i) => (
        <path key={y} d={`M5 ${y}.5H55`} opacity={i === 0 || i === 4 ? mid : lo} />
      ))}
      <path d="M8 6.5L16 14.5L18 14.5L23 20.5L28 27.5L30 27.5L36 34.5" fill="none" strokeWidth={1.2} opacity={0.75} />
      <path d="M22 6.5L28 14.5L29 14.5L33 27.5L36 34.5" fill="none" stroke={A} strokeWidth={1.8} />
      <path d="M38 6.5L44 14.5L46 14.5L50 20.5L54 27.5" fill="none" strokeWidth={1.2} opacity={0.75} />
      <path d="M10 34.5L16 27.5L17 27.5L24 14.5L29 6.5" fill="none" strokeWidth={1.2} opacity={mid} strokeDasharray="2 1.5" />
      <circle cx={31.3} cy={22} r={2.2} fill="none" strokeWidth={0.9} />
    </>
  ),
  'tech-cycle-time': (
    <>
      <path d="M6 5V35.5H56" opacity={mid} fill="none" />
      <path d="M6 24H56" stroke={A} strokeDasharray="2.5 1.5" opacity={0.9} />
      <path d="M6 16H56" strokeDasharray="2.5 1.5" opacity={mid} />
      <g stroke="none">
        {DOTS.map(([x, y, acc]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} fill={acc ? A : 'currentColor'} fillOpacity={acc ? 1 : 0.7} />
        ))}
      </g>
    </>
  ),
  'tech-token-heatmap': (
    <g stroke="none">
      {CHIPS.map(([x, y, w, h]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y - 3.5} width={w} height={7} rx={1.6} fill={h > 0.4 ? A : 'currentColor'} fillOpacity={h > 0.4 ? 0.25 + 0.6 * h : 0.1 + h * 0.3} />
          <rect x={x + 1.5} y={y - 0.6} width={w - 3} height={1.2} rx={0.6} fill="currentColor" fillOpacity={0.7} />
        </g>
      ))}
    </g>
  ),
}
