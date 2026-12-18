import { lazy, Suspense, useCallback, useRef, useState } from 'react'
import { MoveHorizontal } from 'lucide-react'
import { dashboards } from '@/dashboards/registry'
import { cn } from '@/lib/cn'
import { Boundary } from './live/Boundary'
import { locales } from './live/locales'
import { useNear } from './shared'
import { GlassHead, Wash, glassCard } from './glass'

/* The charts load in their own chunk, only when the section comes near. */
const Board = lazy(() => import('./live/Board'))

const accents = dashboards.map((d) => ({ name: d.product, color: d.accent }))

/**
 * The one interactive moment: the same live components drawn twice, light under
 * a draggable wipe and dark beneath, recoloured by the spectrum and relocalised.
 */
export function Live() {
  const [nearRef, near] = useNear<HTMLDivElement>('900px')
  const [accent, setAccent] = useState(accents[0].color)
  const [locale, setLocale] = useState(locales[0])
  const [pos, setPos] = useState(50)
  const frame = useRef<HTMLDivElement>(null)

  const move = useCallback((clientX: number) => {
    const r = frame.current?.getBoundingClientRect()
    if (!r) return
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)))
  }, [])

  return (
    <section id="live" className="relative mx-auto max-w-[1320px] scroll-mt-20 px-6 pt-28 sm:pt-36">
      <Wash className="top-40 -right-48 h-[600px] w-[760px]" />
      <GlassHead title="Both themes. Your accent. Any locale.">
        Drag the divider: each side is the same set of components, running, one per theme. Pick an accent from the
        spectrum or switch the locale and they redraw: currency, dates and grouping included.
      </GlassHead>

      <div className={cn('mt-12 flex flex-col gap-5 rounded-[22px] px-5 py-4 lg:flex-row lg:items-center lg:justify-between', glassCard)} data-reveal>
        <fieldset className="flex flex-wrap items-center gap-3">
          <legend className="sr-only">Accent</legend>
          <span className="w-16 font-mono text-[12.5px] text-black/45 lg:w-auto">Accent</span>
          <div className="flex flex-wrap gap-1.5">
            {accents.map((a) => {
              const on = a.color === accent
              return (
                <button
                  key={a.name}
                  type="button"
                  aria-label={`${a.name} accent`}
                  aria-pressed={on}
                  onClick={() => setAccent(a.color)}
                  className="grid size-8 place-items-center rounded-full transition-transform duration-200 hover:scale-110"
                >
                  <span
                    className={cn('size-5 rounded-full transition-shadow duration-300', on && 'shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--ring)]')}
                    style={{ background: a.color, ['--ring' as string]: a.color }}
                  />
                </button>
              )
            })}
          </div>
        </fieldset>
        <div className="flex items-center gap-3" role="radiogroup" aria-label="Locale">
          <span className="w-16 font-mono text-[12.5px] text-black/45 lg:w-auto">Locale</span>
          <div className="flex flex-wrap gap-1 rounded-full bg-[#121316]/[.05] p-1">
            {locales.map((l) => {
              const on = l.id === locale.id
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setLocale(l)}
                  className={cn(
                    'h-8 rounded-full px-3 font-mono text-[12.5px] transition-colors',
                    on ? 'bg-[#121316] text-white' : 'text-black/55 hover:text-black',
                  )}
                >
                  {l.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div
        ref={(el) => {
          frame.current = el
          nearRef.current = el
        }}
        className="relative mt-7 min-h-[890px] overflow-hidden rounded-[26px] bg-[#111113] p-0 shadow-[0_50px_110px_-50px_rgba(40,40,120,.55)] ring-1 ring-[#121316]/10 outline outline-8 outline-white/60 sm:min-h-[686px] lg:min-h-[503px]"
      >
        {near ? (
          <Boundary fallback={<Skeleton message="The live charts could not load here. The atlas has every one of them." />}>
            <Suspense fallback={<Skeleton />}>
              <Board accent={accent} locale={locale} pos={pos} />
            </Suspense>
          </Boundary>
        ) : (
          <Skeleton />
        )}

        <span
          className="pointer-events-none absolute top-4 left-4 rounded-full bg-white/90 px-3 py-1 text-[12.5px] font-medium text-[#121316] shadow backdrop-blur transition-opacity"
          style={{ opacity: pos > 14 ? 1 : 0 }}
        >
          Light
        </span>
        <span
          className="pointer-events-none absolute top-4 right-4 rounded-full bg-black/70 px-3 py-1 text-[12.5px] font-medium text-white shadow ring-1 ring-white/10 backdrop-blur transition-opacity"
          style={{ opacity: pos < 86 ? 1 : 0 }}
        >
          Dark
        </span>

        {/* The wipe: a hairline you can drag, or step with the arrow keys */}
        <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
          <div className="absolute inset-y-0 -left-px w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.15),0_0_30px_rgba(0,0,0,.35)]" />
        </div>
        <button
          type="button"
          role="slider"
          aria-label="Light and dark divider"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pos)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            move(e.clientX)
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e.clientX)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 4))
            if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 4))
          }}
          className="absolute top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none place-items-center rounded-full bg-white text-[#121316] shadow-[0_8px_24px_rgba(0,0,0,.3)] ring-1 ring-black/10 transition-transform hover:scale-105 active:scale-95"
          style={{ left: `${pos}%` }}
        >
          <MoveHorizontal size={20} />
        </button>
      </div>
      <p className="mt-4 text-[13.5px] text-black/45">
        Hover either side: tooltips, legends and keyboard focus work in both. Accent and locale are props, not themes.
      </p>
    </section>
  )
}

/** Holds the board's height while its chunk loads: light on the left, dark on the right. */
function Skeleton({ message }: { message?: string }) {
  return (
    <div className="absolute inset-0 grid grid-cols-2" aria-hidden={!message}>
      <div className="bg-[#ebebee]" />
      <div className="bg-[#111113]" />
      {message && <p className="absolute inset-x-0 top-1/2 text-center text-[14px] text-black/60">{message}</p>}
    </div>
  )
}
