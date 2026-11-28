import { useId } from 'react'
import type { Product } from './data'

type P = [number, number] // [y, half-width]

/** Smooth closed outline from a vertical half-profile, mirrored around cx. */
function profilePath(profile: P[], cx: number) {
  const right = profile.map(([y, w]) => [cx + w, y] as [number, number])
  const left = [...profile].reverse().map(([y, w]) => [cx - w, y] as [number, number])
  const cr = (pts: [number, number][]) => {
    let d = ''
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i]
      const p1 = pts[i]
      const p2 = pts[i + 1]
      const p3 = pts[i + 2] ?? p2
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
      d += `C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
    }
    return d
  }
  const [x0, y0] = right[0]
  const lb = left[0]
  return `M${x0},${y0}${cr(right)}Q${cx},${lb[1] + 3} ${lb[0]},${lb[1]}${cr(left)}Z`
}

const profiles: Record<string, P[]> = {
  bud: [[40, 6.5], [44, 5], [52, 5.5], [60, 13], [72, 23], [86, 23], [97, 16], [104, 11]],
  tall: [[12, 11], [17, 8.5], [30, 9.5], [50, 19], [70, 22.5], [88, 18.5], [100, 14], [104, 13]],
  bowl: [[64, 44], [76, 40.5], [88, 30], [98, 19], [104, 15]],
  pitcher: [[28, 15], [34, 13], [48, 17], [70, 26], [92, 22.5], [104, 18]],
}

/** Abstract studio "photo" of a ceramic piece: gradient backdrop, shaded body, glaze dip and soft shadow. */
export function ProductArt({ p, className, fill }: { p: Product; className?: string; fill?: boolean }) {
  const id = useId().replace(/:/g, '')
  const cx = 100
  const body = `url(#${id}-body)`
  return (
    <svg viewBox="0 0 200 120" preserveAspectRatio={fill ? 'xMidYMid slice' : undefined} className={className} role="img" aria-label={`${p.name} in ${p.glaze}`}>
      <defs>
        <radialGradient id={`${id}-bg`} cx="35%" cy="25%" r="90%">
          <stop offset="0%" stopColor={p.bg[0]} />
          <stop offset="100%" stopColor={p.bg[1]} />
        </radialGradient>
        <linearGradient id={`${id}-body`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor={p.body[1]} />
          <stop offset="32%" stopColor={p.body[0]} />
          <stop offset="58%" stopColor={p.body[0]} stopOpacity={0.92} />
          <stop offset="100%" stopColor={p.body[1]} />
        </linearGradient>
        <linearGradient id={`${id}-floor`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#000" stopOpacity={0.05} />
          <stop offset="100%" stopColor="#000" stopOpacity={0} />
        </linearGradient>
        <filter id={`${id}-blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
      </defs>
      <rect width="200" height="120" fill={`url(#${id}-bg)`} />
      <rect y="100" width="200" height="20" fill={`url(#${id}-floor)`} />
      <circle cx="160" cy="22" r="36" fill="#fff" opacity={0.18} />
      <ellipse cx={cx + 6} cy={105} rx={p.shape === 'plate' || p.shape === 'bowl' ? 52 : 30} ry={4.5} fill="#000" opacity={0.2} filter={`url(#${id}-blur)`} />
      <Piece p={p} cx={cx} id={id} body={body} />
    </svg>
  )
}

/** Glaze line with a few drips, smoothed through midpoints. */
function glazePath(y0: number) {
  const pts = Array.from({ length: 21 }, (_, i) => {
    const x = i * 10
    const drip = i % 5 === 2 ? 10 : i % 7 === 4 ? 6 : 0
    return [x, y0 + drip + Math.sin(i * 1.3) * 1.6] as [number, number]
  })
  let d = `M0,0 H200 V${pts[20][1]} L${pts[20][0]},${pts[20][1]}`
  for (let i = 20; i > 0; i--) {
    const [x1, y1] = pts[i - 1]
    const [x0, y0b] = pts[i]
    d += ` Q${x0},${y0b} ${(x0 + x1) / 2},${(y0b + y1) / 2}`
  }
  return d + ' L0,0Z'
}

function Piece({ p, cx, id, body }: { p: Product; cx: number; id: string; body: string }) {
  const glaze = `color-mix(in oklab, ${p.body[0]} 55%, #fff)`
  if (p.shape === 'mug') {
    const mug = (x: number, y: number, s: number, key: string) => (
      <g key={key} transform={`translate(${x},${y}) scale(${s})`}>
        <path d="M17,-2 c10,0 13,6 13,13 c0,8 -5,13 -14,13" fill="none" stroke={p.body[1]} strokeWidth={5} strokeLinecap="round" />
        <path d="M-20,-22 L20,-22 L19,22 Q18,28 12,28 L-12,28 Q-18,28 -19,22 Z" fill={body} />
        <ellipse cx={0} cy={-22} rx={20} ry={4.2} fill={p.body[1]} />
        <ellipse cx={0} cy={-21.4} rx={17.5} ry={3.2} fill="#000" opacity={0.28} />
        <path d="M-19.6,-8 Q-10,-4 -2,-8 T19.4,-8 L20,-22 L-20,-22 Z" fill={glaze} opacity={0.55} />
        {[...Array(14)].map((_, i) => (
          <circle key={i} cx={-15 + ((i * 7.3) % 30)} cy={-2 + ((i * 11.7) % 26)} r={0.7} fill={p.body[1]} opacity={0.6} />
        ))}
      </g>
    )
    return (
      <>
        {mug(cx + 24, 70, 0.82, 'b')}
        {mug(cx - 14, 76, 1, 'a')}
      </>
    )
  }
  if (p.shape === 'plate') {
    return (
      <g>
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <ellipse cx={cx} cy={98 - i * 7} rx={50 - i * 2} ry={10} fill={p.body[1]} />
            <ellipse cx={cx} cy={96 - i * 7} rx={50 - i * 2} ry={9.5} fill={body} />
          </g>
        ))}
        <ellipse cx={cx} cy={75} rx={32} ry={5.5} fill={p.body[1]} opacity={0.35} />
        <ellipse cx={cx - 10} cy={73} rx={12} ry={2} fill="#fff" opacity={0.35} />
      </g>
    )
  }
  const prof = profiles[p.shape]
  const d = profilePath(prof, cx)
  const [topY, topW] = prof[0]
  return (
    <g>
      {p.shape === 'pitcher' && (
        <path d={`M${cx + 18},40 c18,0 22,10 20,22 c-2,10 -8,16 -16,20`} fill="none" stroke={p.body[1]} strokeWidth={5.5} strokeLinecap="round" />
      )}
      <clipPath id={`${id}-clip`}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={body} />
      {/* glaze dip with drips */}
      <g clipPath={`url(#${id}-clip)`}>
        <path d={glazePath(topY + (p.shape === 'bowl' ? 12 : 22))} fill={glaze} opacity={0.6} />
        <rect x={cx - topW * 0.9} y={topY} width={4} height={104 - topY} fill="#fff" opacity={0.16} rx={2} />
      </g>
      {p.shape === 'pitcher' && <path d={`M${cx - topW + 1},${topY + 1} l-9,-5 l6,9 Z`} fill={p.body[1]} />}
      <ellipse cx={cx} cy={topY} rx={topW} ry={Math.max(1.6, topW * 0.22)} fill={p.body[1]} />
      <ellipse cx={cx} cy={topY + 0.4} rx={topW * 0.78} ry={Math.max(1, topW * 0.16)} fill="#000" opacity={0.32} />
    </g>
  )
}
