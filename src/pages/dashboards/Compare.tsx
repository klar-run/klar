import { useCallback, useRef, useState } from 'react'
import { MoveHorizontal } from 'lucide-react'
import { bySlug } from '@/dashboards/registry'
import { cn } from '@/lib/cn'
import { SectionHead, shot } from '@/pages/landing/shared'

const picks = ['sentinel', 'hearth', 'synapse', 'fieldstone', 'meridian']

/** Drag (or use arrow keys) to wipe between the light and dark build of a dashboard. */
export function Compare() {
  const [slug, setSlug] = useState(picks[0])
  const [pos, setPos] = useState(52)
  const box = useRef<HTMLDivElement>(null)
  const d = bySlug[slug]

  const move = useCallback((clientX: number) => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)))
  }, [])

  return (
    <section id="themes" className="mx-auto max-w-[1320px] scroll-mt-6 px-6 pt-28 sm:pt-36">
      <SectionHead title="Both themes, by design">
        Light and dark aren’t an inversion filter. Every surface, chart ramp and badge is tuned for
        both, from one set of tokens. Drag across to compare.
      </SectionHead>

      <div role="tablist" aria-label="Dashboard to compare" className="mt-12 flex flex-wrap gap-2">
        {picks.map((s) => {
          const m = bySlug[s]
          const on = s === slug
          return (
            <button
              key={s}
              role="tab"
              aria-selected={on}
              onClick={() => setSlug(s)}
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-all',
                on ? 'bg-[#121316] text-white' : 'bg-black/[.05] text-black/55 hover:bg-black/[.08] hover:text-black',
              )}
            >
              <span className="size-2 rounded-full" style={{ background: m.accent }} />
              {m.product}
            </button>
          )
        })}
      </div>

      <div
        ref={box}
        className="relative mt-6 cursor-ew-resize touch-none overflow-hidden rounded-[22px] shadow-[0_40px_90px_-40px_rgba(20,20,30,.5)] ring-1 ring-black/10 select-none"
        style={{ aspectRatio: '16 / 10' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e.clientX)
        }}
        onPointerMove={(e) => e.buttons === 1 && move(e.clientX)}
      >
        <img src={shot(d, 'dark')} alt={`${d.product} in dark mode`} draggable={false} className="absolute inset-0 h-full w-full object-cover" />
        <img
          src={shot(d, 'light')}
          alt={`${d.product} in light mode`}
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        />
        <span className="pointer-events-none absolute bottom-4 left-4 rounded-full bg-white/90 px-3 py-1 text-[12.5px] font-medium text-[#121316] shadow backdrop-blur" style={{ opacity: pos > 12 ? 1 : 0 }}>
          Light
        </span>
        <span className="pointer-events-none absolute right-4 bottom-4 rounded-full bg-black/70 px-3 py-1 text-[12.5px] font-medium text-white shadow backdrop-blur" style={{ opacity: pos < 88 ? 1 : 0 }}>
          Dark
        </span>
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
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 4))
            if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 4))
          }}
          className="absolute top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#121316] shadow-[0_8px_24px_rgba(0,0,0,.3)] ring-1 ring-black/10"
          style={{ left: `${pos}%` }}
        >
          <MoveHorizontal size={20} />
        </button>
      </div>
    </section>
  )
}
