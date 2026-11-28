/*
 * Glyphs for the genomics charts, drawn on the atlas's 60 × 40 field:
 * `currentColor` is the ink, `--g` the accent (see ../glyphs.tsx).
 */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const f = (n: number) => +n.toFixed(2)
const noise = (i: number, seed = 1) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453
  return x - Math.floor(x)
}

export const scienceCGlyphs: Record<string, ReactNode> = {
  'sci-volcano': (
    <>
      <path d="M19 4V36M41 4V36M4 22H56" strokeDasharray="1.5 2.5" opacity={mid} />
      <g stroke="none">
        {range(34).map((i) => {
          const x = 30 + (noise(i, 3) - 0.5) * 22
          const y = 36 - Math.abs(x - 30) * 0.55 * noise(i, 4) - noise(i, 5) * 6
          return <circle key={i} cx={f(x)} cy={f(y)} r={1.1} fill="currentColor" fillOpacity={lo + 0.1} />
        })}
        {range(16).map((i) => {
          const side = i % 2 ? 1 : -1
          const t = noise(i, 6)
          const x = 30 + side * (13 + t * 14)
          const y = 20 - t * 14 + (noise(i, 7) - 0.5) * 5
          return <circle key={`s${i}`} cx={f(x)} cy={f(Math.max(4, y))} r={1.5} fill={side > 0 ? A : 'currentColor'} fillOpacity={side > 0 ? 1 : mid + 0.2} />
        })}
      </g>
    </>
  ),
  'sci-manhattan': (
    <>
      <path d="M3 13H57" stroke={A} strokeDasharray="2 2" opacity={0.8} />
      <g stroke="none">
        {range(14).flatMap((c) =>
          range(9).map((r) => {
            const tower = c === 4 ? 7 : c === 10 ? 5 : 0
            const y = 36 - noise(c * 9 + r, 2) * 9 - (r < tower ? (tower - r) * 3.6 : 0)
            return <circle key={`${c}-${r}`} cx={f(4 + c * 4 + noise(c * 9 + r, 3) * 2.6)} cy={f(Math.max(3, y))} r={1.1} fill={c % 2 ? 'currentColor' : A} fillOpacity={c % 2 ? mid : 0.9} />
          }),
        )}
      </g>
    </>
  ),
  'sci-clustered-heatmap': (
    <>
      <path d="M11 9V6H19V9M15 6V3H31V5M27 9V5H35V9M43 9V4H51V9M31 3H47V4" opacity={mid} strokeWidth={1} />
      <path d="M6 14H3V22M3 18H1M6 22H3M6 30H3V36H6" opacity={mid} strokeWidth={1} />
      <g stroke="none">
        {range(6).flatMap((c) =>
          range(6).map((r) => {
            const block = (c < 3) === (r < 3)
            const v = block ? 0.55 + noise(c * 6 + r, 9) * 0.45 : 0.1 + noise(c * 6 + r, 8) * 0.2
            return <rect key={`${c}-${r}`} x={8 + c * 8} y={11 + r * 4.6} width={7.2} height={4} rx={0.8} fill={block && r < 3 ? A : 'currentColor'} fillOpacity={block && r < 3 ? v : v * 0.7} />
          }),
        )}
      </g>
    </>
  ),
}
