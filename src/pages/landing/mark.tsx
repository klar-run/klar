/*
 * The Klar mark, in motion.
 *
 * Twelve tiles, one per product accent, on a 4 × 3 grid. The motion is written
 * like a chart, because that is what the brand is:
 *
 *   intro     tiles grow out of the baseline as bars would, in a diagonal wave
 *             from the bottom left, with a small overshoot; the word follows
 *             through a mask. Once per session (sessionStorage), ~850 ms.
 *   hover     on the link or button around it, the grid briefly becomes a bar
 *             chart (tiles above each column's value dim and sink) while a soft
 *             wave lifts the columns in turn, then settles back. ~420 ms.
 *   idle      landing hero only: a rare diagonal glint passes over the tiles.
 *   loading   a looping "thinking" variant: columns breathe like an equaliser.
 *
 * Transforms and opacity only; nothing moves under prefers-reduced-motion.
 */
import { useEffect, useState } from 'react'
import { dashboards } from '@/dashboards/registry'
import { cn } from '@/lib/cn'

const COLS = 4
const ROWS = 3
/** The bar chart the grid turns into on hover: filled tiles per column, from the bottom. */
const BARS = [2, 3, 1, 3]
const SESSION = 'klar:mark-intro'

let playedThisLoad = false

function introDue() {
  if (playedThisLoad) return false
  try {
    return sessionStorage.getItem(SESSION) !== '1'
  } catch {
    return true
  }
}

function markPlayed() {
  playedThisLoad = true
  try {
    sessionStorage.setItem(SESSION, '1')
  } catch {
    /* storage can be blocked; the module flag still holds for this load */
  }
}

/** True on the first render that should play the intro; stable across StrictMode's double render. */
function useIntro(enabled: boolean) {
  const [play] = useState(() => enabled && typeof window !== 'undefined' && introDue())
  useEffect(() => {
    if (play) markPlayed()
  }, [play])
  return play
}

const css = `
.kmark .kt{transform-box:fill-box;transform-origin:50% 100%}
.kmark-intro .kt{animation:kt-grow .58s cubic-bezier(.3,1.55,.55,1) both;animation-delay:calc(var(--w) * 52ms + 40ms)}
.kmark-intro .kt-shade{animation:kt-shade .7s ease-out both;animation-delay:calc(var(--w) * 52ms + 40ms)}
:is(a,button):is(:hover,:focus-visible) .kmark-live .kt{animation:kt-bars .44s cubic-bezier(.3,.9,.3,1) both;animation-delay:calc(var(--c) * 34ms)}
:is(a,button):is(:hover,:focus-visible) .kmark-live .kt[data-off]{animation-name:kt-bars-off}
.kmark-idle .kt-glint{animation:kt-glint 11s ease-in-out infinite;animation-delay:calc(var(--w) * 70ms + 4s)}
.kmark-loading .kt{animation:kt-think 1.1s cubic-bezier(.45,0,.55,1) infinite;animation-delay:calc(var(--c) * 110ms - var(--r) * 40ms)}
.kword-intro .kl{display:inline-block;animation:kl-in .62s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--k) * 38ms + 300ms)}
@keyframes kt-grow{0%{opacity:0;transform:translateY(38%) scale(.55,.2)}55%{opacity:1}100%{opacity:1;transform:none}}
@keyframes kt-shade{0%{opacity:.9}100%{opacity:0}}
@keyframes kt-bars{0%{transform:none}45%{transform:translateY(-14%) scale(1.06)}100%{transform:none}}
@keyframes kt-bars-off{0%{transform:none;opacity:1}40%,55%{transform:translateY(16%) scale(.62);opacity:.18}100%{transform:none;opacity:1}}
@keyframes kt-glint{0%,88%,100%{opacity:0}93%{opacity:.55}}
@keyframes kt-think{0%,100%{transform:scale(.82,.55);opacity:.45}45%{transform:none;opacity:1}}
@keyframes kl-in{from{transform:translateY(105%)}to{transform:none}}
@media (prefers-reduced-motion: reduce){.kmark .kt,.kmark .kt-shade,.kmark .kt-glint,.kword-intro .kl{animation:none!important}.kmark .kt-shade,.kmark .kt-glint{opacity:0}}
`

/** The mark's styles, hoisted and deduplicated by React. */
export const MarkStyles = () => (
  <style href="klar-mark" precedence="default">
    {css}
  </style>
)

export interface KlarMarkProps {
  size?: number
  /** Paint every tile in one colour. */
  mono?: string
  /** Play the assembling intro (once per session). */
  intro?: boolean
  /** Turn into a bar chart when the surrounding link or button is hovered or focused. Default on. */
  interactive?: boolean
  /** A rare glint across the tiles; for the landing hero only. */
  idle?: boolean
  /** Loop the "thinking" variant, for loading states. */
  loading?: boolean
  className?: string
}

/**
 * The Klar mark: twelve tiles, one per product, in each product's accent.
 * It doubles as the brand's "spectrum".
 */
export function KlarMark({ size = 26, mono, intro, interactive = true, idle, loading, className }: KlarMarkProps) {
  const play = useIntro(!!intro && !loading)
  const cell = size / COLS
  const h = cell * ROWS
  const r = cell * 0.28
  return (
    <>
      <MarkStyles />
      <svg
        width={size}
        height={h}
        viewBox={`0 0 ${size} ${h}`}
        aria-hidden
        className={cn('kmark shrink-0 overflow-visible', play && 'kmark-intro', interactive && !loading && 'kmark-live', idle && 'kmark-idle', loading && 'kmark-loading', className)}
      >
        {dashboards.slice(0, COLS * ROWS).map((d, i) => {
          const c = i % COLS
          const row = Math.floor(i / COLS)
          const fromBottom = ROWS - 1 - row
          // Diagonal wave from the bottom-left corner.
          const w = c + fromBottom
          const x = c * cell + 0.75
          const y = row * cell + 0.75
          const s = cell - 1.5
          const vars = { ['--c' as string]: c, ['--r' as string]: fromBottom, ['--w' as string]: w }
          return (
            <g key={d.slug} className="kt" style={vars} data-off={fromBottom >= BARS[c] ? '' : undefined}>
              <rect x={x} y={y} width={s} height={s} rx={r} fill={mono ?? d.accent} />
              {/* A white veil that fades as the tile lands: the "ink drying" */}
              {play && <rect className="kt-shade" x={x} y={y} width={s} height={s} rx={r} fill="#fff" opacity={0} style={vars} />}
              {idle && <rect className="kt-glint" x={x} y={y} width={s} height={s} rx={r} fill="#fff" opacity={0} style={vars} />}
            </g>
          )
        })}
      </svg>
    </>
  )
}

/** The mark and the word. With `intro`, the word rises through a mask after the tiles land. */
export function Wordmark({ dark, intro, idle, className }: { dark?: boolean; intro?: boolean; idle?: boolean; className?: string }) {
  const play = useIntro(!!intro)
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <KlarMark intro={intro} idle={idle} />
      <span
        className={cn('font-display text-[19px] font-semibold tracking-[-0.03em]', dark ? 'text-white' : 'text-[#121316]', play && 'kword-intro inline-flex overflow-hidden pb-[2px] -mb-[2px]')}
        aria-label={play ? 'Klar' : undefined}
      >
        {play
          ? 'Klar'.split('').map((ch, k) => (
              <span key={k} aria-hidden className="kl" style={{ ['--k' as string]: k }}>
                {ch}
              </span>
            ))
          : 'Klar'}
      </span>
    </span>
  )
}
