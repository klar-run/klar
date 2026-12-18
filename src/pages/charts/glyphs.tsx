/*
 * Glyphs: a small drawing of each chart's form, used wherever the atlas names a
 * chart without showing it live (overview, navigation, search, related). They
 * cost nothing to load, so no page pays for charts it is not showing.
 *
 * Drawn on a 60 × 40 field. `currentColor` is the ink; `--g` is the accent.
 */
import type { CSSProperties, ReactNode } from 'react'
import type { ChartMeta, Kind } from './meta'
import { scienceBGlyphs } from './advanced/science-b.glyphs'
import { scienceCGlyphs } from './advanced/science-c.glyphs'
import { scienceDGlyphs } from './advanced/science-d.glyphs'
import { scienceEGlyphs } from './advanced/science-e.glyphs'
import { biBGlyphs } from './advanced/bi-b.glyphs'
import { biCGlyphs } from './advanced/bi-c.glyphs'
import { biDGlyphs } from './advanced/bi-d.glyphs'
import { biEGlyphs } from './advanced/bi-e.glyphs'
import { basicCGlyphs } from './advanced/basic-c.glyphs'
import { techBGlyphs } from './advanced/tech-b.glyphs'
import { techCGlyphs } from './advanced/tech-c.glyphs'
import { financeBGlyphs } from './advanced/finance-b.glyphs'
import { basicDGlyphs } from './advanced/basic-d.glyphs'
import { biFGlyphs } from './advanced/bi-f.glyphs'
import { scienceFGlyphs } from './advanced/science-f.glyphs'
import { financeCGlyphs } from './advanced/finance-c.glyphs'
import { techDGlyphs } from './advanced/tech-d.glyphs'

/* Glyphs drawn with the later sets, keyed by chart id (also their glyph name). */
const LATER: Record<string, ReactNode> = { ...scienceBGlyphs, ...scienceCGlyphs, ...scienceDGlyphs, ...scienceEGlyphs, ...biBGlyphs, ...biCGlyphs, ...biDGlyphs, ...biEGlyphs, ...basicCGlyphs, ...techBGlyphs, ...techCGlyphs, ...financeBGlyphs, ...basicDGlyphs, ...biFGlyphs, ...scienceFGlyphs, ...financeCGlyphs, ...techDGlyphs }

const A = 'var(--g, currentColor)'
/* Opacity steps for ink. */
const lo = 0.22
const mid = 0.42

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const pol = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const
}
const f = (n: number) => +n.toFixed(2)
const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const [x0, y0] = pol(cx, cy, r, a0)
  const [x1, y1] = pol(cx, cy, r, a1)
  return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f(x1)} ${f(y1)}`
}
const sector = (cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) => {
  const [x0, y0] = pol(cx, cy, r1, a0)
  const [x1, y1] = pol(cx, cy, r1, a1)
  const [x2, y2] = pol(cx, cy, r0, a1)
  const [x3, y3] = pol(cx, cy, r0, a0)
  const big = a1 - a0 > 180 ? 1 : 0
  return `M${f(x0)} ${f(y0)}A${r1} ${r1} 0 ${big} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r0} ${r0} 0 ${big} 0 ${f(x3)} ${f(y3)}Z`
}
const hex = (cx: number, cy: number, r: number) => range(6).map((i) => pol(cx, cy, r, i * 60).map(f).join(' ')).join(' ')
/* A fixed, pleasant scatter of values in 0..1. */
const noise = (i: number, seed = 1) => {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453
  return x - Math.floor(x)
}

const Bars = ({ hs, accent = -1, w = 7, x0 = 5.5, step = 10, base = 36 }: { hs: number[]; accent?: number; w?: number; x0?: number; step?: number; base?: number }) => (
  <g stroke="none">
    {hs.map((h, i) => (
      <rect key={i} x={x0 + i * step} y={base - h} width={w} height={h} rx={1.2} fill={i === accent ? A : 'currentColor'} fillOpacity={i === accent ? 1 : lo + 0.1} />
    ))}
  </g>
)
const Axis = () => <path d="M4 36.5H56" opacity={lo} />

const G: Record<string, ReactNode> = {
  ...LATER,
  line: (
    <>
      <Axis />
      <path d="M4 31L13 26L21 28L31 17L40 20L56 8" opacity={mid} strokeDasharray="1.5 3" transform="translate(0 4)" />
      <path d="M4 29L13 22L21 25L31 13L40 16L56 6" stroke={A} strokeWidth={1.9} />
      <circle cx="56" cy="6" r="2" fill={A} stroke="none" />
    </>
  ),
  area: (
    <>
      <path d="M4 36V25C11 21 15 27 23 19S37 21 44 13S52 11 56 8V36Z" fill={A} fillOpacity={0.2} stroke="none" />
      <path d="M4 25C11 21 15 27 23 19S37 21 44 13S52 11 56 8" stroke={A} strokeWidth={1.9} />
      <path d="M4 31C14 30 22 31 32 27S48 24 56 21" opacity={mid} strokeDasharray="1.5 3" />
      <Axis />
    </>
  ),
  bars: (
    <>
      <Bars hs={[12, 21, 16, 29, 23]} accent={3} />
      <Axis />
    </>
  ),
  target: (
    <>
      <Bars hs={[9, 20, 28, 14]} accent={2} w={9} x0={6} step={13} />
      <path d="M4 14H56" strokeDasharray="2 2.5" opacity={mid + 0.2} />
      <Axis />
    </>
  ),
  stacked: (
    <>
      <g stroke="none">
        {[14, 22, 18, 30, 24].map((h, i) => (
          <g key={i}>
            <rect x={5.5 + i * 10} y={36 - h} width={7} height={h * 0.45} rx={1.2} fill={A} />
            <rect x={5.5 + i * 10} y={36 - h * 0.52} width={7} height={h * 0.52} rx={1.2} fill="currentColor" fillOpacity={lo + 0.1} />
          </g>
        ))}
      </g>
      <Axis />
    </>
  ),
  hbars: (
    <g stroke="none">
      {[46, 36, 27, 17].map((w, i) => (
        <rect key={i} x={5} y={5.5 + i * 8} width={w} height={5} rx={1.2} fill={i === 0 ? A : 'currentColor'} fillOpacity={i === 0 ? 1 : lo + 0.1} />
      ))}
    </g>
  ),
  dual: (
    <>
      <Bars hs={[10, 15, 12, 19, 16]} />
      <path d="M9 22L19 14L29 17L39 8L49 11" stroke={A} strokeWidth={1.9} />
      <Axis />
    </>
  ),
  divbars: (
    <g stroke="none">
      {[8, 11, 6, 13, 9, 12].map((h, i) => (
        <g key={i}>
          <rect x={6 + i * 8.4} y={20 - h} width={5.5} height={h} rx={1} fill={A} />
          <rect x={6 + i * 8.4} y={21.5} width={5.5} height={[5, 3, 7, 4, 6, 3][i]} rx={1} fill="currentColor" fillOpacity={lo + 0.1} />
        </g>
      ))}
    </g>
  ),
  histogram: (
    <>
      <Bars hs={[4, 9, 17, 25, 28, 21, 13, 7, 3]} w={4.6} x0={5} step={5.6} />
      <path d="M4 34C16 33 20 8 30 8S44 33 56 34" stroke={A} strokeWidth={1.7} />
      <Axis />
    </>
  ),
  pareto: (
    <>
      <Bars hs={[28, 20, 13, 9, 6, 4]} w={6} x0={5.5} step={8.4} />
      <path d="M8.5 22L17 14L25.5 10L34 7.5L42.5 6L51 5" stroke={A} strokeWidth={1.7} />
      <Axis />
    </>
  ),
  waterfall: (
    <>
      <g stroke="none">
        <rect x="5" y="16" width="7" height="20" rx="1.2" fill="currentColor" fillOpacity={lo + 0.1} />
        <rect x="15.5" y="9" width="7" height="7" rx="1.2" fill={A} />
        <rect x="26" y="5" width="7" height="4" rx="1.2" fill={A} />
        <rect x="36.5" y="5" width="7" height="8" rx="1.2" fill="currentColor" fillOpacity={mid + 0.1} />
        <rect x="47" y="13" width="7" height="23" rx="1.2" fill="currentColor" fillOpacity={lo + 0.1} />
      </g>
      <path d="M12 16H15.5M22.5 9H26M33 5H36.5M43.5 13H47" opacity={mid} strokeWidth={1} />
    </>
  ),
  funnel: (
    <g stroke="none">
      {[50, 38, 27, 15].map((w, i) => (
        <rect key={i} x={30 - w / 2} y={4.5 + i * 8.2} width={w} height={6} rx={1.5} fill={A} fillOpacity={1 - i * 0.22} />
      ))}
    </g>
  ),
  sankey: (
    <>
      <path d="M8 10C30 10 30 8 52 8" stroke={A} strokeWidth={8} strokeOpacity={0.55} strokeLinecap="butt" />
      <path d="M8 19C30 19 30 31 52 31" stroke="currentColor" strokeWidth={5} strokeOpacity={lo} strokeLinecap="butt" />
      <path d="M8 28C30 28 30 20 52 20" stroke="currentColor" strokeWidth={6} strokeOpacity={lo + 0.12} strokeLinecap="butt" />
      <g stroke="none" fill="currentColor" fillOpacity={0.8}>
        <rect x="5" y="5" width="3" height="16.5" rx="1" />
        <rect x="5" y="24" width="3" height="8" rx="1" />
        <rect x="52" y="4" width="3" height="8" rx="1" />
        <rect x="52" y="16" width="3" height="8" rx="1" />
        <rect x="52" y="28" width="3" height="6" rx="1" />
      </g>
    </>
  ),
  stream: (
    <g stroke="none">
      <path d="M4 20C12 12 20 6 30 9S46 15 56 10V31C46 27 40 34 30 32S12 28 4 20Z" fill="currentColor" fillOpacity={lo} />
      <path d="M4 20C12 16 20 12 30 14S46 19 56 16V26C46 24 40 28 30 27S12 24 4 20Z" fill={A} fillOpacity={0.85} />
    </g>
  ),
  fan: (
    <>
      <path d="M22 20L56 4V34Z" fill={A} fillOpacity={0.12} stroke="none" />
      <path d="M22 20L56 11V27Z" fill={A} fillOpacity={0.2} stroke="none" />
      <path d="M4 28L10 25L16 27L22 20" strokeWidth={1.8} />
      <path d="M22 20L56 18" stroke={A} strokeWidth={1.8} strokeDasharray="3 2.5" />
      <Axis />
    </>
  ),
  curve: (
    <>
      <path d="M5 31C14 14 30 9 55 7" stroke={A} strokeWidth={1.9} />
      <path d="M5 26C16 20 32 17 55 15" opacity={mid} strokeDasharray="2 2.5" />
      <path d="M5 34C18 30 34 26 55 24" opacity={lo + 0.1} />
      <Axis />
    </>
  ),
  drawdown: (
    <>
      <path d="M4 16L12 12L18 14L27 7L35 11L44 5L56 4" strokeWidth={1.6} />
      <path d="M4 22H56" opacity={lo} />
      <path d="M4 22L12 22L18 27L27 22L35 33L44 25L50 22H4Z" fill={A} fillOpacity={0.3} stroke={A} strokeWidth={1.2} />
    </>
  ),
  candlestick: (
    <>
      {[
        [8, 24, 34, 26, 32, 0],
        [17, 16, 30, 19, 27, 1],
        [26, 12, 24, 14, 20, 1],
        [35, 15, 27, 17, 24, 0],
        [44, 8, 20, 10, 17, 1],
        [53, 4, 14, 6, 11, 1],
      ].map(([x, hi, lo2, o, c, up]) => (
        <g key={x} stroke={up ? A : 'currentColor'} opacity={up ? 1 : 0.5}>
          <path d={`M${x} ${hi}V${lo2}`} strokeWidth={1.1} />
          <rect x={x - 2.6} y={o} width={5.2} height={c - o} rx={0.8} fill={up ? A : 'currentColor'} stroke="none" />
        </g>
      ))}
    </>
  ),
  depth: (
    <>
      <path d="M4 8H11V14H18V21H24V29H28V36H4Z" fill={A} fillOpacity={0.25} stroke={A} strokeWidth={1.5} />
      <path d="M56 6H50V13H43V22H37V30H32V36H56Z" fill="currentColor" fillOpacity={0.12} strokeOpacity={0.55} strokeWidth={1.5} />
    </>
  ),
  surface: (
    <>
      <path d="M5 30C8 14 22 5 40 6S57 16 55 26S38 38 22 36S4 36 5 30Z" opacity={lo} />
      <path d="M12 28C14 17 24 11 38 12S50 18 48 25S36 32 25 31S11 32 12 28Z" opacity={mid} />
      <path d="M20 26C22 20 28 17 36 17.5S43 21 42 24S35 27.5 29 27S19.5 28 20 26Z" stroke={A} />
      <path d="M27 24C28 22 31 21.5 34 22S36 23.5 35 24S28 25 27 24Z" fill={A} stroke="none" />
    </>
  ),
  corr: (
    <g stroke="none">
      {range(5).flatMap((r) =>
        range(r + 1).map((c) => {
          const v = noise(r * 5 + c, 3)
          return <circle key={`${r}-${c}`} cx={10 + c * 10} cy={5 + r * 7.5} r={r === c ? 3 : 1.2 + v * 2} fill={v > 0.5 || r === c ? A : 'currentColor'} fillOpacity={r === c ? 1 : v > 0.5 ? 0.6 : mid} />
        }),
      )}
    </g>
  ),
  treemap: (
    <g stroke="none">
      <rect x="4" y="4" width="29" height="32" rx="1.5" fill={A} fillOpacity={0.85} />
      <rect x="34.5" y="4" width="21.5" height="18" rx="1.5" fill="currentColor" fillOpacity={mid} />
      <rect x="34.5" y="23.5" width="12" height="12.5" rx="1.5" fill="currentColor" fillOpacity={lo + 0.06} />
      <rect x="48" y="23.5" width="8" height="6" rx="1.5" fill={A} fillOpacity={0.4} />
      <rect x="48" y="31" width="8" height="5" rx="1.5" fill="currentColor" fillOpacity={lo} />
    </g>
  ),
  flame: (
    <g stroke="none">
      <rect x="4" y="30.5" width="52" height="5.5" rx="1.2" fill="currentColor" fillOpacity={lo} />
      <rect x="4" y="23.5" width="33" height="5.5" rx="1.2" fill="currentColor" fillOpacity={lo + 0.12} />
      <rect x="38.5" y="23.5" width="17.5" height="5.5" rx="1.2" fill="currentColor" fillOpacity={lo} />
      <rect x="4" y="16.5" width="20" height="5.5" rx="1.2" fill={A} fillOpacity={0.55} />
      <rect x="25.5" y="16.5" width="11.5" height="5.5" rx="1.2" fill="currentColor" fillOpacity={lo + 0.12} />
      <rect x="42" y="16.5" width="10" height="5.5" rx="1.2" fill="currentColor" fillOpacity={lo} />
      <rect x="7" y="9.5" width="13" height="5.5" rx="1.2" fill={A} />
      <rect x="9" y="3" width="6" height="5" rx="1.2" fill={A} fillOpacity={0.6} />
    </g>
  ),
  sunburst: (
    <g stroke="none">
      <path d={sector(30, 20, 5, 10, 0, 150)} fill={A} />
      <path d={sector(30, 20, 5, 10, 156, 262)} fill="currentColor" fillOpacity={mid} />
      <path d={sector(30, 20, 5, 10, 268, 354)} fill="currentColor" fillOpacity={lo} />
      <path d={sector(30, 20, 11.5, 17, 0, 62)} fill={A} fillOpacity={0.6} />
      <path d={sector(30, 20, 11.5, 17, 66, 108)} fill={A} fillOpacity={0.4} />
      <path d={sector(30, 20, 11.5, 17, 112, 150)} fill={A} fillOpacity={0.25} />
      <path d={sector(30, 20, 11.5, 17, 156, 214)} fill="currentColor" fillOpacity={lo + 0.1} />
      <path d={sector(30, 20, 11.5, 17, 218, 262)} fill="currentColor" fillOpacity={lo} />
      <path d={sector(30, 20, 11.5, 17, 268, 354)} fill="currentColor" fillOpacity={lo - 0.08} />
    </g>
  ),
  donut: (
    <g strokeWidth={6} strokeLinecap="butt">
      <path d={arc(30, 20, 13, 4, 158)} stroke={A} />
      <path d={arc(30, 20, 13, 166, 262)} opacity={mid} />
      <path d={arc(30, 20, 13, 270, 356)} opacity={lo} />
    </g>
  ),
  pie: (
    <g stroke="none">
      <path d={sector(30, 20, 0, 16, 0, 130)} fill={A} />
      <path d={sector(30, 20, 0, 16, 130, 250)} fill="currentColor" fillOpacity={mid} />
      <path d={sector(30, 20, 0, 16, 250, 360)} fill="currentColor" fillOpacity={lo} />
    </g>
  ),
  ring: (
    <g strokeWidth={5}>
      <circle cx="30" cy="20" r="13" opacity={lo} />
      <path d={arc(30, 20, 13, 0, 255)} stroke={A} />
    </g>
  ),
  radialbars: (
    <g strokeWidth={3.2}>
      <circle cx="30" cy="20" r="15" opacity={lo - 0.08} />
      <circle cx="30" cy="20" r="10.2" opacity={lo - 0.08} />
      <circle cx="30" cy="20" r="5.4" opacity={lo - 0.08} />
      <path d={arc(30, 20, 15, 0, 280)} stroke={A} />
      <path d={arc(30, 20, 10.2, 0, 200)} opacity={0.6} />
      <path d={arc(30, 20, 5.4, 0, 120)} opacity={mid} />
    </g>
  ),
  gauge: (
    <>
      <path d={arc(30, 30, 20, -90, 90)} strokeWidth={5} opacity={lo} strokeLinecap="butt" />
      <path d={arc(30, 30, 20, -90, 34)} strokeWidth={5} stroke={A} strokeLinecap="butt" />
      <path d="M30 30L41 15" strokeWidth={1.8} />
      <circle cx="30" cy="30" r="2.4" fill="currentColor" stroke="none" />
    </>
  ),
  radar: (
    <>
      <polygon points={hex(30, 20, 16)} opacity={lo} />
      <polygon points={hex(30, 20, 9)} opacity={lo} />
      <path d="M30 4V36M16.1 12L43.9 28M16.1 28L43.9 12" opacity={lo - 0.08} strokeWidth={1} />
      <polygon points={[13, 9, 15, 6, 11, 14].map((r, i) => pol(30, 20, r, i * 60).map(f).join(' ')).join(' ')} fill={A} fillOpacity={0.25} stroke={A} strokeWidth={1.6} />
    </>
  ),
  windrose: (
    <g stroke="none">
      {[14, 8, 6, 10, 17, 9, 5, 11].map((r, i) => (
        <g key={i}>
          <path d={sector(30, 20, 2, r, i * 45 - 18, i * 45 + 18)} fill={A} fillOpacity={0.35} />
          <path d={sector(30, 20, 2, r * 0.55, i * 45 - 18, i * 45 + 18)} fill={A} />
        </g>
      ))}
    </g>
  ),
  clock: (
    <>
      <circle cx="30" cy="20" r="7" opacity={lo} />
      <g strokeWidth={1.8}>
        {range(24).map((i) => {
          const len = 2 + 7 * Math.max(0, Math.sin(((i - 5) / 24) * Math.PI * 2) * 0.6 + noise(i, 2) * 0.6)
          const [x0, y0] = pol(30, 20, 9, i * 15)
          const [x1, y1] = pol(30, 20, 9 + len, i * 15)
          return <path key={i} d={`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`} stroke={i > 7 && i < 15 ? A : 'currentColor'} opacity={i > 7 && i < 15 ? 1 : mid} />
        })}
      </g>
    </>
  ),
  chord: (
    <>
      <g strokeWidth={3} strokeLinecap="butt">
        <path d={arc(30, 20, 16, 5, 95)} stroke={A} />
        <path d={arc(30, 20, 16, 103, 170)} opacity={mid} />
        <path d={arc(30, 20, 16, 178, 262)} opacity={0.6} />
        <path d={arc(30, 20, 16, 270, 357)} opacity={lo} />
      </g>
      <path d="M40 9Q30 20 22 32.5L16 28Q30 20 44 13.5Z" fill={A} fillOpacity={0.3} stroke="none" />
      <path d="M17 11Q30 20 44 27" opacity={mid} strokeWidth={2.4} />
      <path d="M33 34Q30 20 19 9.5" opacity={lo} strokeWidth={1.6} />
    </>
  ),
  network: (
    <>
      <path d="M30 19L12 9M30 19L10 29M30 19L47 8M30 19L50 28M30 19L29 35M47 8L55 18M50 28L55 18M12 9L5 20M10 29L5 20" opacity={lo + 0.1} strokeWidth={1.1} />
      <g stroke="none">
        <circle cx="30" cy="19" r="4.5" fill={A} />
        {[
          [12, 9, 2.6],
          [10, 29, 2.2],
          [47, 8, 2.8],
          [50, 28, 2.4],
          [29, 35, 1.8],
          [55, 18, 1.8],
          [5, 20, 1.8],
        ].map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="currentColor" fillOpacity={0.7} />
        ))}
      </g>
    </>
  ),
  dendrogram: (
    <>
      <path d="M5 20H16M16 9V31M16 9H30M16 31H30M30 5V13M30 26V36M30 5H50M30 13H50M30 26H50M30 36H50M30 31H50" opacity={mid} strokeWidth={1.2} />
      <g stroke="none" fill={A}>
        {[5, 13, 26, 31, 36].map((y) => (
          <circle key={y} cx="52.5" cy={y} r="2" />
        ))}
      </g>
      <circle cx="5" cy="20" r="2.2" fill="currentColor" stroke="none" />
    </>
  ),
  gantt: (
    <>
      <path d="M33 3V37" strokeDasharray="1.5 2.5" opacity={mid} />
      <g stroke="none">
        <rect x="4" y="5" width="19" height="5" rx="1.5" fill="currentColor" fillOpacity={mid} />
        <rect x="15" y="13" width="23" height="5" rx="1.5" fill={A} />
        <rect x="29" y="21" width="14" height="5" rx="1.5" fill="currentColor" fillOpacity={lo + 0.1} />
        <rect x="38" y="29" width="18" height="5" rx="1.5" fill="currentColor" fillOpacity={lo + 0.1} />
      </g>
      <path d="M23 7.5H26V15.5M38 15.5H41V23.5" opacity={mid} strokeWidth={1} />
    </>
  ),
  timeline: (
    <g stroke="none">
      {[
        [4, 14, 12, 9],
        [10, 9, 16, 12],
        [6, 18, 8, 15],
        [20, 10, 14, 10],
      ].map(([x, a, b, c], i) => (
        <g key={i}>
          <rect x={x} y={5 + i * 8.2} width={a} height={5} rx={1.3} fill="currentColor" fillOpacity={mid} />
          <rect x={x + a + 1} y={5 + i * 8.2} width={b} height={5} rx={1.3} fill={A} />
          <rect x={x + a + b + 2} y={5 + i * 8.2} width={c} height={5} rx={1.3} fill="currentColor" fillOpacity={lo} />
        </g>
      ))}
    </g>
  ),
  calendar: (
    <g stroke="none">
      {range(13).flatMap((c) =>
        range(7).map((r) => {
          const v = noise(c * 7 + r, 5) * (r > 4 ? 0.45 : 1)
          return <rect key={`${c}-${r}`} x={4.2 + c * 4} y={3.6 + r * 4.8} width={3.2} height={3.9} rx={0.8} fill={v > 0.3 ? A : 'currentColor'} fillOpacity={v > 0.3 ? 0.25 + v * 0.75 : lo - 0.08} />
        }),
      )}
    </g>
  ),
  heatmap: (
    <g stroke="none">
      {range(8).flatMap((c) =>
        range(5).map((r) => {
          const v = Math.max(0, Math.min(1, 0.55 + 0.45 * Math.sin(c * 0.8 + r * 0.9) * Math.cos(r * 0.7 - c * 0.3) + (noise(c * 5 + r, 4) - 0.5) * 0.3))
          return <rect key={`${c}-${r}`} x={2.5 + c * 7} y={3 + r * 7} width={6} height={6} rx={1.2} fill={A} fillOpacity={0.12 + v * 0.88} />
        }),
      )}
    </g>
  ),
  spectrogram: (
    <g stroke="none">
      {range(26).flatMap((c) =>
        range(8).map((r) => {
          const band = Math.exp(-((r - (5.2 - c * 0.12)) ** 2) / 1.2) + 0.7 * Math.exp(-((r - 2) ** 2) / 0.5) * (c > 9 && c < 19 ? 1 : 0.15)
          const v = Math.min(1, band + noise(c * 8 + r, 7) * 0.22)
          return <rect key={`${c}-${r}`} x={4 + c * 2} y={4 + r * 4} width={2.05} height={4.05} fill={A} fillOpacity={0.06 + v * 0.94} />
        }),
      )}
    </g>
  ),
  triangle: (
    <g stroke="none">
      {range(6).flatMap((r) =>
        range(8 - r).map((c) => <rect key={`${r}-${c}`} x={4 + c * 6.6} y={3.5 + r * 5.6} width={5.6} height={4.6} rx={1} fill={A} fillOpacity={Math.max(0.14, 1 - c * 0.13 - r * 0.03)} />),
      )}
    </g>
  ),
  punchcard: (
    <g stroke="none">
      {range(8).flatMap((c) =>
        range(4).map((r) => {
          const v = noise(c * 4 + r, 9)
          return <circle key={`${c}-${r}`} cx={6.5 + c * 6.7} cy={6.5 + r * 9} r={0.9 + v * 2.6} fill={v > 0.55 ? A : 'currentColor'} fillOpacity={v > 0.55 ? 1 : mid} />
        }),
      )}
    </g>
  ),
  dotmatrix: (
    <g stroke="none">
      {[3, 4, 3, 5, 6, 5, 7, 6, 7, 5, 6].flatMap((h, c) =>
        range(h).map((r) => <circle key={`${c}-${r}`} cx={5.5 + c * 4.9} cy={34.5 - r * 4.7} r={1.7} fill={c > 5 && c < 10 ? A : 'currentColor'} fillOpacity={c > 5 && c < 10 ? 1 : mid} />),
      )}
    </g>
  ),
  dotcolumns: (
    <>
      <rect x="4" y="13" width="52" height="12" rx="2" fill={A} fillOpacity={0.14} stroke="none" />
      <g stroke="none">
        {range(18).map((i) => {
          const y = 19 + Math.sin(i * 0.7) * 6 + (noise(i, 6) - 0.5) * 9
          return <circle key={i} cx={6 + i * 2.85} cy={f(y)} r={1.25} fill={y > 13 && y < 25 ? A : 'currentColor'} fillOpacity={y > 13 && y < 25 ? 1 : 0.6} />
        })}
      </g>
    </>
  ),
  ticks: (
    <g strokeWidth={1.3}>
      {range(26).map((i) => {
        const h = 6 + i * 0.55 + noise(i, 8) * 9
        return <path key={i} d={`M${5 + i * 2}  36V${f(36 - h)}`} stroke={i > 16 ? A : 'currentColor'} opacity={i > 16 ? 1 : lo + 0.1} />
      })}
    </g>
  ),
  waffle: (
    <g stroke="none">
      {range(60).map((i) => {
        const c = i % 10
        const r = Math.floor(i / 10)
        return <rect key={i} x={5.5 + c * 5} y={5.5 + r * 5} width={3.9} height={3.9} rx={0.9} fill={i < 23 ? A : 'currentColor'} fillOpacity={i < 23 ? 1 : i < 41 ? mid : lo - 0.06} />
      })}
    </g>
  ),
  stackbar: (
    <g stroke="none">
      <rect x="4" y="14" width="27" height="7" rx="2" fill={A} />
      <rect x="32.5" y="14" width="14" height="7" rx="2" fill="currentColor" fillOpacity={mid} />
      <rect x="48" y="14" width="8" height="7" rx="2" fill="currentColor" fillOpacity={lo} />
      <rect x="4" y="27" width="10" height="2.4" rx="1.2" fill="currentColor" fillOpacity={lo} />
      <rect x="23" y="27" width="10" height="2.4" rx="1.2" fill="currentColor" fillOpacity={lo} />
      <rect x="42" y="27" width="10" height="2.4" rx="1.2" fill="currentColor" fillOpacity={lo} />
    </g>
  ),
  segments: (
    <>
      <rect x="4" y="6" width="25" height="28" rx="2.5" fill={A} stroke="none" />
      <rect x="30.5" y="6" width="15" height="28" rx="2.5" fill="currentColor" fillOpacity={mid} stroke="none" />
      <rect x="47.5" y="6.5" width="8" height="27" rx="2.5" strokeDasharray="2 2" opacity={mid} strokeWidth={1.1} />
    </>
  ),
  pills: (
    <g stroke="none">
      {range(8).map((i) => (
        <rect key={i} x={5.5 + i * 6.3} y={12} width={4.4} height={16} rx={2.2} fill={i < 5 ? A : 'currentColor'} fillOpacity={i < 5 ? 0.45 + i * 0.13 : lo - 0.06} />
      ))}
    </g>
  ),
  status: (
    <g stroke="none">
      {range(3).flatMap((r) =>
        range(17).map((c) => {
          const bad = (r === 0 && c === 11) || (r === 2 && (c === 4 || c === 5))
          return <rect key={`${r}-${c}`} x={4.5 + c * 3.05} y={6.5 + r * 10} width={2.1} height={7} rx={0.9} fill={bad ? 'currentColor' : A} fillOpacity={bad ? mid : 1} />
        }),
      )}
    </g>
  ),
  bullet: (
    <>
      <g stroke="none">
        {[38, 30, 44].map((w, i) => (
          <g key={i}>
            <rect x="4" y={5.5 + i * 11} width="52" height="7" rx="1.5" fill="currentColor" fillOpacity={lo - 0.1} />
            <rect x="4" y={5.5 + i * 11} width="34" height="7" rx="1.5" fill="currentColor" fillOpacity={lo - 0.08} />
            <rect x="4" y={7.5 + i * 11} width={w} height="3" rx="1" fill={A} />
          </g>
        ))}
      </g>
      <path d="M42 4.5V13.5M36 15.5V24.5M40 26.5V35.5" strokeWidth={1.6} />
    </>
  ),
  bump: (
    <>
      <path d="M6 8C20 8 22 20 30 20S42 32 54 32" opacity={mid} strokeWidth={1.8} />
      <path d="M6 20C18 20 20 32 30 32S44 20 54 20" opacity={lo + 0.06} strokeWidth={1.8} />
      <path d="M6 32C18 32 22 8 30 8S46 8 54 8" stroke={A} strokeWidth={2} />
      <g stroke="none">
        <circle cx="6" cy="32" r="2.2" fill={A} />
        <circle cx="54" cy="8" r="2.2" fill={A} />
        <circle cx="6" cy="8" r="1.9" fill="currentColor" fillOpacity={0.6} />
        <circle cx="54" cy="32" r="1.9" fill="currentColor" fillOpacity={0.6} />
      </g>
    </>
  ),
  slope: (
    <>
      <path d="M12 4V36M48 4V36" opacity={lo} />
      <path d="M12 12L48 22M12 18L48 28M12 24L48 17" opacity={mid} />
      <path d="M12 30L48 8" stroke={A} strokeWidth={1.9} />
      <g stroke="none" fill={A}>
        <circle cx="12" cy="30" r="2.2" />
        <circle cx="48" cy="8" r="2.2" />
      </g>
    </>
  ),
  dumbbell: (
    <>
      {[
        [14, 38],
        [22, 50],
        [10, 26],
        [30, 44],
      ].map(([a, b], i) => (
        <g key={i}>
          <path d={`M${a} ${7 + i * 8.6}H${b}`} opacity={lo + 0.1} strokeWidth={2} />
          <circle cx={a} cy={7 + i * 8.6} r="2.3" fill="currentColor" fillOpacity={0.55} stroke="none" />
          <circle cx={b} cy={7 + i * 8.6} r="2.3" fill={A} stroke="none" />
        </g>
      ))}
    </>
  ),
  marimekko: (
    <g stroke="none">
      {[
        [4, 23, 0.5, 0.3],
        [28.5, 16, 0.3, 0.45],
        [46, 10, 0.62, 0.2],
      ].map(([x, w, a, b], i) => (
        <g key={i}>
          <rect x={x} y={4} width={w} height={32 * a - 1.5} rx={1.3} fill={A} />
          <rect x={x} y={4 + 32 * a} width={w} height={32 * b - 1.5} rx={1.3} fill="currentColor" fillOpacity={mid} />
          <rect x={x} y={4 + 32 * (a + b)} width={w} height={32 * (1 - a - b)} rx={1.3} fill="currentColor" fillOpacity={lo - 0.04} />
        </g>
      ))}
    </g>
  ),
  scatter: (
    <>
      <g stroke="none" fill="currentColor" fillOpacity={0.55}>
        {range(16).map((i) => {
          const x = 6 + noise(i, 11) * 48
          const y = 34 - (x - 6) * 0.5 + (noise(i, 12) - 0.5) * 13
          return <circle key={i} cx={f(x)} cy={f(Math.max(4, Math.min(36, y)))} r={1.5} />
        })}
      </g>
      <path d="M5 34L55 9" stroke={A} strokeWidth={1.8} />
    </>
  ),
  bubble: (
    <>
      <circle cx="15" cy="27" r="5.5" fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <circle cx="31" cy="16" r="9" fill={A} fillOpacity={0.3} stroke={A} />
      <circle cx="47" cy="26" r="6.5" fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <circle cx="49" cy="9" r="3" fill="currentColor" fillOpacity={lo} opacity={0.8} />
      <circle cx="13" cy="10" r="2.5" fill={A} fillOpacity={0.3} stroke={A} />
    </>
  ),
  hexbin: (
    <g stroke="none">
      {range(4).flatMap((r) =>
        range(7).map((c) => {
          const x = 7 + c * 7.8 + (r % 2 ? 3.9 : 0)
          const y = 7 + r * 6.75
          const d = Math.hypot(x - 32, y - 18) / 26
          return <polygon key={`${r}-${c}`} points={hex(x, y, 4.1)} fill={A} fillOpacity={Math.max(0.1, 1 - d * 1.15)} />
        }),
      )}
    </g>
  ),
  hexmap: (
    <g stroke="none">
      {[
        [1, 2, 3, 4, 5],
        [0, 1, 2, 3, 4, 5, 6],
        [1, 2, 3, 4, 5, 6],
        [2, 3, 4, 6],
      ].flatMap((cols, r) =>
        cols.map((c) => {
          const v = noise(r * 7 + c, 13)
          return <polygon key={`${r}-${c}`} points={hex(6.5 + c * 7.8 + (r % 2 ? 3.9 : 0), 7 + r * 6.75, 4.1)} fill={A} fillOpacity={0.18 + v * 0.82} />
        }),
      )}
    </g>
  ),
  map: (
    <>
      <g stroke="none" fill="currentColor" fillOpacity={lo + 0.08}>
        {range(19).flatMap((c) =>
          range(9).map((r) => {
            const x = 4 + c * 2.9
            const y = 5 + r * 3.7
            const land = Math.sin(c * 0.55 + 0.4) * Math.cos(r * 0.7 - 0.6) + Math.sin(c * 0.21 - r * 0.4) * 0.6
            return land > 0.12 ? <circle key={`${c}-${r}`} cx={f(x)} cy={f(y)} r={0.85} /> : null
          }),
        )}
      </g>
      <path d="M11 24Q30 0 49 15" stroke={A} strokeWidth={1.5} />
      <path d="M11 24Q24 30 38 29" stroke={A} strokeWidth={1.1} opacity={0.6} />
      <g stroke="none" fill={A}>
        <circle cx="11" cy="24" r="2.3" />
        <circle cx="49" cy="15" r="2.3" />
        <circle cx="38" cy="29" r="1.7" />
      </g>
    </>
  ),
  ridgeline: (
    <>
      <path d="M4 14C14 14 16 4 24 4S32 14 56 14" stroke={A} fill={A} fillOpacity={0.22} />
      <path d="M4 24C20 24 24 13 32 13S40 24 56 24" opacity={0.7} fill="currentColor" fillOpacity={0.1} />
      <path d="M4 34C26 34 32 22 40 22S48 34 56 34" opacity={mid} fill="currentColor" fillOpacity={0.08} />
    </>
  ),
  swarm: (
    <>
      <path d="M4 20H56" opacity={lo} />
      <g stroke="none">
        {range(26).map((i) => {
          const x = 7 + noise(i, 15) ** 1.4 * 46
          const spread = 13 * (1 - Math.abs(x - 22) / 40)
          const y = 20 + (noise(i, 16) - 0.5) * 2 * spread
          const big = i % 7 === 0
          return <circle key={i} cx={f(x)} cy={f(y)} r={big ? 2.8 : 1.5} fill={big ? A : 'currentColor'} fillOpacity={big ? 0.9 : mid + 0.1} />
        })}
      </g>
    </>
  ),
  raincloud: (
    <>
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(0 ${i * 17})`}>
          <path d={i ? 'M8 13C18 13 22 4 31 4S42 13 52 13Z' : 'M6 13C14 13 16 5 24 5S36 13 50 13Z'} fill={i ? 'currentColor' : A} fillOpacity={i ? lo : 0.3} stroke={i ? 'currentColor' : A} strokeOpacity={i ? mid : 1} strokeWidth={1.2} />
          <g stroke="none" fill="currentColor" fillOpacity={mid}>
            {range(11).map((k) => (
              <circle key={k} cx={f(10 + noise(k, 20 + i) * 38)} cy={f(16.4 + noise(k, 30 + i) * 2.4)} r={0.9} />
            ))}
          </g>
        </g>
      ))}
    </>
  ),
  boxplot: (
    <>
      {[
        [12, 6, 12, 24, 32, 17],
        [30, 4, 9, 19, 28, 13],
        [48, 12, 17, 29, 35, 24],
      ].map(([x, a, b, c, d, m], i) => (
        <g key={i}>
          <path d={`M${x} ${a}V${b}M${x} ${c}V${d}M${x - 2.5} ${a}H${x + 2.5}M${x - 2.5} ${d}H${x + 2.5}`} opacity={mid} strokeWidth={1.1} />
          <rect x={x - 5} y={b} width={10} height={c - b} rx={1.5} fill={i === 1 ? A : 'currentColor'} fillOpacity={i === 1 ? 0.3 : lo} stroke={i === 1 ? A : 'currentColor'} strokeOpacity={i === 1 ? 1 : mid} strokeWidth={1.2} />
          <path d={`M${x - 5} ${m}H${x + 5}`} stroke={i === 1 ? A : 'currentColor'} strokeWidth={1.6} />
        </g>
      ))}
    </>
  ),
  survival: (
    <>
      <path d="M4 6H12V10H20V13H30V17H40V20H56" stroke={A} strokeWidth={1.8} />
      <path d="M4 6H9V13H16V19H24V25H35V30H46V33H56" opacity={0.6} strokeWidth={1.6} />
      <path d="M16 11.5V14.5M35 15.5V18.5M48 18.5V21.5" stroke={A} strokeWidth={1} />
      <Axis />
    </>
  ),
  forest: (
    <>
      <path d="M34 3V37" strokeDasharray="1.5 2.5" opacity={mid} />
      {[
        [14, 36, 24, 2],
        [22, 46, 33, 3],
        [10, 30, 20, 1.6],
        [26, 42, 35, 2.6],
      ].map(([a, b, m, s], i) => (
        <g key={i}>
          <path d={`M${a} ${6 + i * 7}H${b}`} opacity={mid} strokeWidth={1.1} />
          <rect x={m - s} y={6 + i * 7 - s} width={s * 2} height={s * 2} fill="currentColor" fillOpacity={0.75} stroke="none" />
        </g>
      ))}
      <path d="M22 34L28 31L34 34L28 37Z" fill={A} stroke="none" />
    </>
  ),
  parallel: (
    <>
      <path d="M8 4V36M22.7 4V36M37.3 4V36M52 4V36" opacity={lo + 0.06} />
      <path d="M8 28L22.7 12L37.3 22L52 9" opacity={mid} strokeWidth={1.1} />
      <path d="M8 14L22.7 24L37.3 30L52 26" opacity={mid} strokeWidth={1.1} />
      <path d="M8 20L22.7 30L37.3 14L52 32" opacity={lo + 0.06} strokeWidth={1.1} />
      <path d="M8 9L22.7 7L37.3 11L52 16" stroke={A} strokeWidth={1.8} />
    </>
  ),
  sparkline: (
    <>
      <rect x="4" y="6" width="17" height="4" rx="2" fill="currentColor" fillOpacity={mid} stroke="none" />
      <path d="M4 30L11 26L17 28L24 21L31 24L38 17L45 19L55 13" stroke={A} strokeWidth={1.8} />
      <circle cx="55" cy="13" r="2" fill={A} stroke="none" />
    </>
  ),
  pulse: (
    <>
      <path d="M4 22H20L24 11L29.5 33L34 17L37 22H56" stroke={A} strokeWidth={1.9} />
      <circle cx="8" cy="8" r="2.2" fill={A} stroke="none" />
      <rect x="13" y="6.3" width="12" height="3.4" rx="1.7" fill="currentColor" fillOpacity={lo} stroke="none" />
    </>
  ),
  kpi: (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${i * 18.4} 0)`}>
          <rect x="3.5" y="5.5" width="16" height="29" rx="2.5" opacity={lo + 0.06} strokeWidth={1.1} />
          <rect x="6.5" y="9" width="7" height="3" rx="1.5" fill="currentColor" fillOpacity={mid + 0.2} stroke="none" />
          {i === 0 && <path d="M6.5 28L9.5 24L12 26L16.5 19" stroke={A} strokeWidth={1.5} />}
          {i === 1 && (
            <g stroke="none" fill={A}>
              <rect x="6.5" y="24" width="2" height="6" rx="0.6" />
              <rect x="9.6" y="20" width="2" height="10" rx="0.6" />
              <rect x="12.7" y="22" width="2" height="8" rx="0.6" />
              <rect x="15.8" y="18" width="1.6" height="12" rx="0.6" />
            </g>
          )}
          {i === 2 && (
            <g strokeWidth={2.4}>
              <path d="M6.5 26H16.5" opacity={lo} />
              <path d="M6.5 26H13" stroke={A} />
            </g>
          )}
        </g>
      ))}
    </>
  ),
  pipeline: (
    <g stroke="none">
      {range(3).flatMap((r) =>
        [5, 4, 3, 2].flatMap((n, s) =>
          range(Math.max(1, n - r)).map((k) => (
            <circle key={`${r}-${s}-${k}`} cx={6 + s * 13.5 + (k % 3) * 3.6} cy={7.5 + r * 11 + Math.floor(k / 3) * 3.6} r={1.4} fill={s === 3 ? A : 'currentColor'} fillOpacity={s === 3 ? 1 : mid + 0.1} />
          )),
        ),
      )}
    </g>
  ),
  grid: (
    <>
      {range(6).map((i) => {
        const x = 4 + (i % 3) * 18
        const y = 4 + Math.floor(i / 3) * 17
        return (
          <g key={i}>
            <rect x={x} y={y} width="15.5" height="14.5" rx="2" opacity={lo} strokeWidth={1.1} />
            <path d={`M${x + 2.5} ${y + 11}L${x + 6} ${y + 7 + (i % 2) * 2}L${x + 9} ${y + 9}L${x + 13} ${y + 4 + (i % 3)}`} stroke={i === 1 ? A : 'currentColor'} opacity={i === 1 ? 1 : mid} strokeWidth={1.3} />
          </g>
        )
      })}
    </>
  ),
}

/* Known charts. Anything not listed is matched by its words, then by its kind. */
const byId: Record<string, string> = {
  'spend-sankey': 'sankey', 'journey-flow': 'sankey', 'hex-funnel': 'funnel', 'stage-flow': 'funnel', 'mrr-bridge': 'waterfall',
  'plan-flow': 'sankey', 'hiring-pipeline': 'pipeline', streamgraph: 'stream', 'latency-fan': 'fan', 'kit-area': 'area',
  'latency-heat': 'spectrogram', 'progress-matrix': 'dotmatrix', 'kit-dot-matrix': 'dotmatrix', 'revenue-spend': 'dual',
  'savings-projection': 'fan', 'headcount-flow': 'divbars', 'retention-curves': 'curve', 'kit-tick-bars': 'ticks',
  'kit-dot-columns': 'dotcolumns', 'deal-swarm': 'swarm', 'tenure-ridgeline': 'ridgeline', 'cohort-triangle': 'triangle',
  'dwell-ridges': 'ridgeline', 'dwell-timeline': 'timeline', 'cashflow-calendar': 'calendar', 'radial-clock': 'clock',
  'trace-waterfall': 'gantt', 'focus-punchcard': 'punchcard', 'kit-heatmap': 'heatmap', 'flight-timeline': 'timeline',
  'lead-sources': 'radar', 'kit-hatch-columns': 'target', 'eval-radar': 'radar', 'kit-radar': 'radar', 'product-grid': 'grid',
  'conversion-columns': 'bars', 'kit-bar-chart': 'stacked', 'org-sunburst': 'sunburst', 'kit-donut': 'donut', 'kit-waffle': 'waffle',
  'kit-stack-bar': 'stackbar', 'usage-heatmap': 'heatmap', 'kit-segment-meter': 'segments', 'quota-pacing': 'gauge',
  'spend-rings': 'radialbars', 'error-budget': 'gauge', 'kit-status-strip': 'status', 'kit-pill-meter': 'pills', 'kit-gauge': 'gauge',
  'kit-radial-bars': 'radialbars', 'kit-ring': 'ring', 'lane-map': 'map', 'hex-map': 'hexmap', topology: 'network',
  'roas-bubbles': 'bubble', 'meridian-kpis': 'kpi', 'kit-sparkline': 'sparkline', 'kit-pulse': 'pulse', 'sprint-dial': 'ring',
  'fieldstone-kpis': 'kpi', 'synapse-kpis': 'kpi',
  'fin-candlestick': 'candlestick', 'fin-order-book': 'depth', 'fin-yield-curve': 'curve', 'fin-vol-surface': 'surface',
  'fin-drawdown': 'drawdown', 'fin-correlation': 'corr', 'fin-treemap': 'treemap',
  'sci-spectrogram': 'spectrogram', 'sci-raincloud': 'raincloud', 'sci-histogram-density': 'histogram', 'sci-kaplan-meier': 'survival',
  'sci-forest-plot': 'forest', 'sci-regression-scatter': 'scatter', 'sci-hexbin': 'hexbin', 'sci-parallel-coordinates': 'parallel',
  'bi-bullet': 'bullet', 'bi-bump': 'bump', 'bi-calendar': 'calendar', 'bi-slope': 'slope', 'bi-dumbbell': 'dumbbell',
  'bi-marimekko': 'marimekko', 'bi-pareto': 'pareto',
  'tech-flame-graph': 'flame', 'tech-chord': 'chord', 'tech-network': 'network', 'tech-gantt': 'gantt', 'tech-sankey': 'sankey',
  'tech-dendrogram': 'dendrogram', 'tech-wind-rose': 'windrose',
}

const byWord: [RegExp, string][] = [
  [/sparkline/, 'sparkline'], [/candle|ohlc/, 'candlestick'], [/histogram/, 'histogram'], [/pareto/, 'pareto'],
  [/waterfall|bridge/, 'waterfall'], [/funnel/, 'funnel'], [/sankey|alluvial/, 'sankey'], [/stream/, 'stream'],
  [/box[- ]?plot|whisker/, 'boxplot'], [/violin|raincloud/, 'raincloud'], [/bubble/, 'bubble'], [/scatter/, 'scatter'],
  [/donut|doughnut/, 'donut'], [/\bpie\b/, 'pie'], [/sunburst/, 'sunburst'], [/treemap/, 'treemap'], [/radar|spider/, 'radar'],
  [/polar|rose|nightingale/, 'windrose'], [/gauge|dial/, 'gauge'], [/radial[- ]?bar/, 'radialbars'], [/\bring\b|progress/, 'ring'],
  [/calendar/, 'calendar'], [/heat ?map|matrix/, 'heatmap'], [/gantt/, 'gantt'], [/timeline/, 'timeline'], [/bullet/, 'bullet'],
  [/slope/, 'slope'], [/dumbbell|lollipop|dot[- ]?plot/, 'dumbbell'], [/bump|rank/, 'bump'], [/combo|dual|mixed/, 'dual'],
  [/diverging|butterfly|pyramid/, 'divbars'], [/horizontal|\bbar ?list\b|ranked/, 'hbars'], [/stack|grouped|cluster/, 'stacked'],
  [/area/, 'area'], [/step|line|trend/, 'line'], [/bar|column/, 'bars'], [/kpi|stat|metric/, 'kpi'], [/network|graph/, 'network'],
  [/map|geo/, 'map'], [/tree|hierarch/, 'dendrogram'],
]

const byKind: Record<Kind, string> = {
  time: 'line', comparison: 'bars', part: 'donut', distribution: 'histogram', relationship: 'scatter', flow: 'sankey',
  hierarchy: 'treemap', schedule: 'gantt', progress: 'gauge', space: 'network', markets: 'candlestick', stats: 'forest', micro: 'sparkline',
}

const memo = new Map<string, string>()
export function glyphFor(c: ChartMeta): string {
  let g = memo.get(c.id)
  if (!g) {
    const head = `${c.exportName} ${c.name}`.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
    const tail = (c.tags ?? []).join(' ')
    g = (c.id in LATER ? c.id : undefined) ?? byId[c.id] ?? byWord.find(([re]) => re.test(head))?.[1] ?? byWord.find(([re]) => re.test(tail))?.[1] ?? byKind[c.kind]
    memo.set(c.id, g)
  }
  return g
}

function Svg({ name, className, style }: { name: string; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 60 40" className={className} style={style} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {G[name] ?? G.bars}
    </svg>
  )
}

/** The glyph for a chart. Set `--g` (or pass `accent`) for its colour. */
export function Glyph({ chart, accent, className }: { chart: ChartMeta; accent?: string; className?: string }) {
  return <Svg name={glyphFor(chart)} className={className} style={accent ? ({ '--g': accent } as CSSProperties) : undefined} />
}

export function KindGlyph({ kind, accent, className }: { kind: Kind; accent?: string; className?: string }) {
  return <Svg name={byKind[kind]} className={className} style={accent ? ({ '--g': accent } as CSSProperties) : undefined} />
}
