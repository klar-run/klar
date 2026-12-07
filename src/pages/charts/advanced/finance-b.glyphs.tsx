/* Glyphs for the finance-b charts, on the 60 × 40 field of ../glyphs.tsx: currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

/* 4 years × 6 months of signs and strengths for the returns grid. */
const GRID = [
  [0.6, -0.3, 0.9, 0.2, -0.8, 0.4],
  [-0.5, 0.7, 0.3, -0.2, 0.5, 0.8],
  [0.2, -0.9, -0.6, 0.4, 0.9, -0.3],
  [0.8, 0.5, -0.2, 0.7, 0.3, 0.6],
]

export const financeBGlyphs: Record<string, ReactNode> = {
  'fin-monthly-returns': (
    <g stroke="none">
      {GRID.map((row, i) =>
        row.map((v, j) => (
          <rect key={`${i}-${j}`} x={4 + j * 7.2} y={5 + i * 7.8} width={6.2} height={6.8} rx={1} fill={v > 0 ? A : 'currentColor'} fillOpacity={v > 0 ? 0.25 + 0.75 * v : lo + 0.5 * -v} />
        )),
      )}
      {GRID.map((_, i) => (
        <rect key={i} x={49} y={5 + i * 7.8} width={7} height={6.8} rx={1} fill={i === 2 ? 'currentColor' : A} fillOpacity={i === 2 ? mid : 0.9} />
      ))}
    </g>
  ),
  'fin-option-payoff': (
    <>
      <path d="M4 21.5H56" opacity={mid} strokeDasharray="2 2" />
      <path d="M4 31L22 31L28 12L36 12L42 31L56 31" fill="none" strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M25.3 21.5L28 12L36 12L38.8 21.5Z" fill={A} fillOpacity={0.35} stroke="none" />
      <path d="M4 22.5C14 25 20 18 32 14.5C44 18 50 25 56 22.5" fill="none" stroke={A} strokeDasharray="2.5 1.8" />
      <path d="M31 5V36" stroke={A} strokeWidth={1.2} />
    </>
  ),
}
