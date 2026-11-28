/* Glyphs for the PCA biplot and the ternary plot, on the atlas's 60 × 40 field (see ../glyphs.tsx). */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42
const f = (n: number) => +n.toFixed(2)
const noise = (i: number, seed = 1) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453
  return x - Math.floor(x)
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const tri = (s: number, x0: number, y0: number) => [x0, y0, x0 + s, y0, x0 + s / 2, y0 - (s * Math.sqrt(3)) / 2] as const

export const scienceDGlyphs: Record<string, ReactNode> = {
  'sci-pca-biplot': (
    <>
      <path d="M4 22H56M30 4V36" opacity={lo} />
      <ellipse cx="17" cy="15" rx="10" ry="6" transform="rotate(-20 17 15)" opacity={mid} />
      <ellipse cx="42" cy="27" rx="11" ry="6" transform="rotate(15 42 27)" stroke={A} />
      <g stroke="none">
        {range(9).map((i) => (
          <circle key={`a${i}`} cx={f(10 + noise(i, 3) * 14)} cy={f(11 + noise(i, 4) * 8)} r={1.3} fill="currentColor" fillOpacity={0.55} />
        ))}
        {range(9).map((i) => (
          <circle key={`b${i}`} cx={f(34 + noise(i, 5) * 16)} cy={f(23 + noise(i, 6) * 8)} r={1.3} fill={A} />
        ))}
      </g>
      <path d="M30 22L46 10M30 22L14 30M30 22L36 6" strokeWidth={1.1} opacity={0.75} />
      <path d="M43.4 9.6L46 10L45 12.4" strokeWidth={1.1} opacity={0.75} />
    </>
  ),
  'sci-ternary': (() => {
    const [ax, ay, bx, by, cx, cy] = tri(40, 10, 36)
    const h = ay - cy
    const grid = [0.25, 0.5, 0.75].flatMap((t) => [
      // c = t (horizontal), a = t, b = t
      `M${f(ax + (t * 40) / 2)} ${f(ay - t * h)}L${f(bx - (t * 40) / 2)} ${f(ay - t * h)}`,
      `M${f(bx - t * 40)} ${ay}L${f(cx - (t * 40) / 2)} ${f(cy + t * h)}`,
      `M${f(ax + t * 40)} ${ay}L${f(cx + (t * 40) / 2)} ${f(cy + t * h)}`,
    ])
    return (
      <>
        <path d={grid.join('')} opacity={lo} strokeWidth={1} />
        <path d={`M${ax} ${ay}L${bx} ${by}L${cx} ${f(cy)}Z`} opacity={mid + 0.2} />
        <path d={`M${f(ax + 12)} ${ay}L${f(ax + 18)} ${f(ay - 12)}L${f(ax + 30)} ${f(ay - 12)}`} opacity={mid} strokeWidth={1} />
        <g stroke="none">
          {range(12).map((i) => (
            <circle key={i} cx={f(24 + noise(i, 8) * 12)} cy={f(26 + noise(i, 9) * 7)} r={1.3} fill={A} />
          ))}
          {range(6).map((i) => (
            <circle key={`o${i}`} cx={f(17 + noise(i, 2) * 8)} cy={f(31 + noise(i, 7) * 3)} r={1.3} fill="currentColor" fillOpacity={0.55} />
          ))}
        </g>
      </>
    )
  })(),
}
