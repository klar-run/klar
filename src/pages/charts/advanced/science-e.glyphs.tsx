/* Glyphs for the science-e charts, on the atlas's 60 × 40 field (see ../glyphs.tsx): currentColor ink, --g accent. */
import type { ReactNode } from 'react'

const A = 'var(--g, currentColor)'
const lo = 0.22
const mid = 0.42
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

export const scienceEGlyphs: Record<string, ReactNode> = {
  'sci-roc-pr': (
    <>
      <path d="M8 4V36H54" opacity={mid} />
      <path d="M8 36L54 4" strokeDasharray="2 2.5" opacity={lo + 0.1} />
      <path d="M8 36C10 18 18 10 30 7.5S48 5 54 4" opacity={mid + 0.15} />
      <path d="M8 36C9 14 14 7 24 5.5S44 4.2 54 4" stroke={A} strokeWidth={1.6} />
      <circle cx={13.5} cy={11.5} r={2.4} fill={A} stroke="none" />
      <circle cx={13.5} cy={11.5} r={4.6} opacity={mid} />
    </>
  ),
  'sci-confusion-matrix': (
    <g stroke="none">
      {range(4).flatMap((i) =>
        range(4).map((j) => {
          const off = [0, 0.35, 0.12, 0, 0.2, 0, 0.45, 0.1, 0, 0.15, 0, 0.3, 0.1, 0, 0.25, 0][i * 4 + j]
          return (
            <rect
              key={`${i}${j}`}
              x={13 + j * 8.5}
              y={3 + i * 8.5}
              width={7.5}
              height={7.5}
              rx={1.2}
              fill={i === j ? A : 'currentColor'}
              fillOpacity={i === j ? 0.95 - i * 0.12 : off ? off * 0.8 + 0.08 : 0.06}
            />
          )
        }),
      )}
      {range(4).map((i) => (
        <rect key={`m${i}`} x={50} y={5.8 + i * 8.5} width={7 - (i % 3)} height={1.8} rx={0.9} fill="currentColor" fillOpacity={mid} />
      ))}
    </g>
  ),
  'sci-contour-density': (
    <>
      <g stroke="none">
        <ellipse cx={21} cy={23} rx={14} ry={10} transform="rotate(-25 21 23)" fill="currentColor" fillOpacity={0.08} />
        <ellipse cx={21} cy={23} rx={9} ry={6} transform="rotate(-25 21 23)" fill="currentColor" fillOpacity={0.14} />
        <ellipse cx={21} cy={23} rx={4} ry={2.6} transform="rotate(-25 21 23)" fill="currentColor" fillOpacity={0.3} />
      </g>
      <ellipse cx={40} cy={16} rx={11} ry={7.5} transform="rotate(30 40 16)" stroke={A} strokeWidth={1.3} />
      <ellipse cx={40} cy={16} rx={5.5} ry={3.6} transform="rotate(30 40 16)" stroke={A} strokeWidth={1.3} />
      <ellipse cx={21} cy={23} rx={11} ry={7.5} transform="rotate(-25 21 23)" opacity={mid + 0.2} />
      <path d="M6 38H54" opacity={lo} />
    </>
  ),
  'sci-upset': (
    <>
      <g stroke="none">
        {[17, 13, 9, 7, 5, 3].map((h, i) => (
          <rect key={i} x={20 + i * 6.4} y={19 - h} width={4.2} height={h} rx={0.6} fill={i === 1 ? A : 'currentColor'} fillOpacity={i === 1 ? 1 : 0.8} />
        ))}
        {[12, 8, 10].map((w, r) => (
          <rect key={`s${r}`} x={16 - w} y={23 + r * 6} width={w} height={3} rx={0.6} fill="currentColor" fillOpacity={mid} />
        ))}
        {range(6).flatMap((c) =>
          range(3).map((r) => {
            const on = [[1, 0, 0], [1, 1, 0], [0, 0, 1], [0, 1, 1], [1, 1, 1], [0, 1, 0]][c][r]
            return <circle key={`${c}${r}`} cx={22.1 + c * 6.4} cy={24.5 + r * 6} r={1.6} fill={on ? (c === 1 ? A : 'currentColor') : 'currentColor'} fillOpacity={on ? 1 : lo} />
          }),
        )}
      </g>
      <path d="M28.5 24.5V30.5M41.3 30.5V36.5M47.7 24.5V36.5" strokeWidth={1.2} />
      <path d="M28.5 24.5V30.5" stroke={A} strokeWidth={1.2} />
    </>
  ),
}
