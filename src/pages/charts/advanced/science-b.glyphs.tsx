/*
 * Glyphs for the Q–Q plot, Bland–Altman and dose–response charts, on the atlas's 60 × 40 field
 * (see ../glyphs.tsx): `currentColor` is the ink, `--g` the accent.
 */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

const noise = (i: number, seed = 1) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453
  return x - Math.floor(x)
}
const f = (n: number) => +n.toFixed(2)

export const scienceBGlyphs: Record<string, ReactNode> = {
  'sci-qq-plot': (
    <>
      <path d="M5 33C16 26 22 24 30 20S44 13 55 5L55 1C44 9 36 15 30 17S14 22 5 26Z" fill={A} fillOpacity={0.16} stroke="none" />
      <path d="M5 30L55 7" stroke={A} strokeWidth={1.6} />
      <g stroke="none" fill="currentColor" fillOpacity={0.6}>
        {[6, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46].map((x, i) => (
          <circle key={i} cx={x + 2} cy={f(30 - (x - 4) * 0.46 + (noise(i, 4) - 0.5) * 2.4 - (x > 40 ? (x - 40) * 0.6 : 0))} r={1.5} />
        ))}
        <circle cx="52" cy="3.5" r="1.7" fill={A} fillOpacity={1} />
      </g>
      <path d="M4 36.5H56" opacity={lo} />
    </>
  ),
  'sci-bland-altman': (
    <>
      <rect x="4" y="16.5" width="44" height="5" fill={A} fillOpacity={0.16} stroke="none" />
      <path d="M4 19H56" stroke={A} strokeWidth={1.6} />
      <path d="M4 8H56M4 30H56" strokeDasharray="3 2.5" opacity={mid + 0.1} />
      <g stroke="none" fill="currentColor" fillOpacity={0.55}>
        {Array.from({ length: 16 }, (_, i) => (
          <circle key={i} cx={f(6 + noise(i, 7) * 40)} cy={f(19 + (noise(i, 8) - 0.5) * 18)} r={1.4} />
        ))}
      </g>
      <g stroke="none" fill="currentColor" fillOpacity={lo + 0.1}>
        <rect x="50" y="12" width="3" height="3" rx="0.6" />
        <rect x="50" y="15.5" width="6" height="3" rx="0.6" />
        <rect x="50" y="19" width="5" height="3" rx="0.6" />
        <rect x="50" y="22.5" width="2.5" height="3" rx="0.6" />
      </g>
    </>
  ),
  'sci-dose-response': (
    <>
      <path d="M4 9C18 9 22 9.5 28 19S40 31 56 31" opacity={mid} strokeWidth={1.4} />
      <path d="M4 7C12 7 15 8 20 15S30 31 42 32S52 32 56 32" stroke={A} strokeWidth={1.8} />
      <path d="M20 15V36.5" stroke={A} strokeDasharray="1.5 2" strokeWidth={1} />
      <path d="M17 15L20 12L23 15L20 18Z" fill={A} stroke="none" />
      <path d="M12 5V10M28 15V23M36 26V32" opacity={mid + 0.1} strokeWidth={1} />
      <path d="M4 36.5H56" opacity={lo} />
    </>
  ),
}
