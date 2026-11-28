/* Glyphs for the bi-b charts, drawn on the 60 × 40 field of ../glyphs.tsx:
   `currentColor` is the ink (inherited stroke), `--g` the accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42

export const biBGlyphs: Record<string, ReactNode> = {
  'bi-forecast-band': (
    <>
      <path d="M36 22L56 9V35L36 22Z" fill={A} fillOpacity={0.16} stroke="none" />
      <path d="M36 22L56 14V29L36 22Z" fill={A} fillOpacity={0.3} stroke="none" />
      <path d="M4 28L9 24L14 27L19 20L24 23L29 17L36 22" strokeWidth={1.7} />
      <path d="M36 22L56 21" stroke={A} strokeWidth={1.8} strokeDasharray="3 2.2" />
      <path d="M36 5V36" opacity={mid} strokeDasharray="1.5 2" strokeWidth={1.1} />
      <path d="M4 18H56" opacity={lo + 0.1} strokeDasharray="3 2" strokeWidth={1} />
      <path d="M4 36.5H56" opacity={lo} />
    </>
  ),
  'bi-control-chart': (
    <>
      <rect x="4" y="8" width="52" height="24" fill="currentColor" fillOpacity={0.06} stroke="none" />
      <path d="M4 8H56M4 32H56" stroke={A} strokeWidth={1.1} strokeDasharray="3 2" />
      <path d="M4 20H56" opacity={mid} strokeWidth={1.1} />
      <path d="M6 22L11 17L16 23L21 19L26 21L31 15L36 24L41 18L46 5L51 21L55 19" opacity={mid + 0.15} strokeWidth={1.3} />
      <circle cx="46" cy="5" r="2.4" fill={A} stroke="none" />
      <path d="M30 4V36" opacity={lo} strokeDasharray="1.5 2" strokeWidth={1} />
    </>
  ),
  'bi-horizon': (
    <g stroke="none">
      {[6, 15, 24, 33].map((y, i) => (
        <g key={y}>
          <path
            d={`M4 ${y + 6}L${10 + i * 3} ${y + 2}L${20 - i} ${y + 4}L${30 + i * 2} ${y}L${40 - i} ${y + 3}L50 ${y + 1}L56 ${y + 4}V${y + 6}Z`}
            fill={i % 2 ? 'currentColor' : A}
            fillOpacity={i % 2 ? lo + 0.1 : 0.35}
          />
          <path d={`M${22 + i * 4} ${y + 6}L${30 + i * 2} ${y + 2.5}L${36 - i} ${y + 4}L${42} ${y + 6}Z`} fill={i % 2 ? 'currentColor' : A} fillOpacity={i % 2 ? mid + 0.15 : 0.85} />
        </g>
      ))}
    </g>
  ),
}
