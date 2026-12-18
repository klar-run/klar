import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Check, Copy, Play, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { brand } from '@/brand'
import { ClaudeCodeMark, CodexMark, CursorMark, NpmBrandMark, ShadcnMark, VSCodeMark, WindsurfMark } from '@/components/ui/brands'
import { forPm, usePm } from '@/lib/pm'
import { to, useCatalog } from './data'
import { Morph } from './hero/Morph'
import { prefersReducedMotion } from './shared'
import { NAV_H } from '@/components/site/SiteNav'
import { GLASS_BG, INK_TEXT } from './glass'

export function Hero() {
  const copy = useRef<HTMLDivElement>(null)
  const { counts } = useCatalog()
  const [film, setFilm] = useState(false)

  /* The copy arrives in one quiet cascade, on the compositor. */
  useLayoutEffect(() => {
    if (prefersReducedMotion() || !copy.current) return
    ;[...copy.current.children].forEach((el, i) =>
      (el as HTMLElement).animate(
        [
          { opacity: 0, transform: 'translateY(18px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 900, delay: 60 + i * 80, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
      ),
    )
  }, [])

  return (
    <section className="relative isolate overflow-hidden" style={{ background: GLASS_BG, color: INK_TEXT, paddingTop: NAV_H }}>
      {/* Soft light across the canvas, pooled behind the drawing */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-20"
        style={{
          background:
            'radial-gradient(42% 50% at 74% 44%, rgba(160,138,255,.22), transparent 70%), radial-gradient(36% 40% at 88% 78%, rgba(40,200,225,.16), transparent 70%), radial-gradient(40% 40% at 8% 0%, rgba(120,140,255,.08), transparent 70%)',
        }}
      />

      <div className="mx-auto flex min-h-[calc(100svh-68px)] max-w-[1320px] flex-col px-6 lg:max-h-[920px] lg:min-h-[760px]">
        <div className="grid flex-1 items-center gap-12 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10 lg:pt-4">
          <div ref={copy} className="max-w-[580px]">
            <h1 className="font-display text-[44px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-[60px] lg:text-[64px]">
              Charts drawn by hand, installed by your assistant.
            </h1>
            <p className="mt-6 max-w-[460px] text-[17px] leading-[1.6] text-[#121316]/60">
              {counts.charts} studio-grade SVG charts for React, from candlesticks to survival curves. Ask your coding
              assistant and it puts the one you need in your code.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link
                to={to.atlas}
                className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-[#121316] pr-4 pl-6 text-[15px] font-medium text-white shadow-[0_12px_30px_-12px_rgba(18,19,22,.6)] transition-transform hover:-translate-y-px"
              >
                Browse the charts
                <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-0.5" />
              </Link>
              <button type="button" onClick={() => setFilm(true)} className="group inline-flex h-12 items-center gap-3 text-[15px] font-medium text-[#121316]">
                Watch the film
                <span className="grid size-9 place-items-center rounded-full ring-1 ring-[#121316]/25 transition-all duration-300 group-hover:bg-[#121316] group-hover:text-white group-hover:ring-[#121316]">
                  <Play size={13} fill="currentColor" className="translate-x-px" />
                </span>
              </button>
            </div>
            <ShadcnChip />
          </div>

          {/* Ask, and it draws */}
          <Morph className="w-full max-w-[720px] justify-self-end text-[#121316]" />
        </div>

        <WorksWith />
      </div>

      {film && <Film onClose={() => setFilm(false)} />}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/*  The shadcn announcement, as a slim glass chip                     */
/* ------------------------------------------------------------------ */

function ShadcnChip() {
  const [pm] = usePm()
  const [done, setDone] = useState(false)
  const cmd = forPm(`npx shadcn@latest registry add ${brand.namespace}`, pm)
  return (
    <div className="mt-12 inline-flex max-w-full items-center gap-3 rounded-full bg-white/70 py-1.5 pr-1.5 pl-1.5 shadow-[0_10px_30px_-18px_rgba(40,40,90,.35)] ring-1 ring-[#121316]/[.07] backdrop-blur-md">
      <Link to="/docs#shadcn" className="flex shrink-0 items-center gap-2 rounded-full bg-[#121316] py-1 pr-3 pl-1 text-[12px] font-medium text-white">
        <span className="grid size-6 place-items-center rounded-full bg-white text-[#121316]">
          <ShadcnMark size={12} />
        </span>
        In the shadcn directory
      </Link>
      <code className="scrollbar-none min-w-0 overflow-x-auto font-mono text-[12px] whitespace-nowrap text-[#121316]/65 max-sm:hidden">{cmd}</code>
      <button
        type="button"
        aria-label={done ? 'Copied' : `Copy: ${cmd}`}
        title="Copy command"
        onClick={() =>
          navigator.clipboard?.writeText(cmd).then(() => {
            setDone(true)
            setTimeout(() => setDone(false), 1400)
          })
        }
        className="grid size-7 shrink-0 place-items-center rounded-full text-[#121316]/45 transition-colors hover:bg-[#121316]/[.06] hover:text-[#121316]"
      >
        {done ? <Check size={13} className="text-[#16a34a]" /> : <Copy size={13} />}
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Where it works: a truthful strip, no borrowed logos               */
/* ------------------------------------------------------------------ */

const places: { name: string; Mark: LucideIcon; size?: number }[] = [
  { name: 'Claude Code', Mark: ClaudeCodeMark },
  { name: 'Cursor', Mark: CursorMark },
  { name: 'VS Code', Mark: VSCodeMark, size: 17 },
  { name: 'Windsurf', Mark: WindsurfMark, size: 19 },
  { name: 'Codex', Mark: CodexMark },
  { name: 'shadcn/ui', Mark: ShadcnMark, size: 16 },
  { name: 'npm', Mark: NpmBrandMark, size: 16 },
]

function WorksWith() {
  return (
    <div className="mt-auto flex flex-col gap-5 pt-10 pb-9 lg:flex-row lg:items-center lg:gap-12">
      <p className="shrink-0 font-mono text-[10.5px] leading-[1.4] tracking-[0.06em] text-[#121316]/50 uppercase">
        Works where
        <br className="max-lg:hidden" /> you build
      </p>
      <ul className="flex flex-wrap items-center gap-x-8 gap-y-3 lg:flex-1 lg:justify-between">
        {places.map(({ name, Mark, size = 18 }) => (
          <li key={name} className="flex cursor-default items-center gap-2 font-display text-[17px] font-semibold tracking-[-0.03em] text-[#121316]/45 transition-colors duration-300 hover:text-[#121316] sm:text-[19px]">
            <span className="grid size-5 place-items-center">
              <Mark size={size} />
            </span>
            {name}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  The launch film, in a lightbox                                    */
/* ------------------------------------------------------------------ */

function Film({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('button')?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus()
    }
  }, [onClose])
  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label="Klar launch film"
      className="anim-fade fixed inset-0 z-[100] grid place-items-center bg-[#0d0e1a]/70 p-4 backdrop-blur-md sm:p-10"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-[1100px]">
        <button
          type="button"
          aria-label="Close the film"
          onClick={onClose}
          className="absolute -top-12 right-0 grid size-10 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/20 transition-colors hover:bg-white/20"
        >
          <X size={18} />
        </button>
        <video src="/video/klar.mp4" controls autoPlay playsInline className="aspect-video w-full rounded-[20px] bg-black shadow-[0_40px_120px_-30px_rgba(0,0,0,.8)] ring-1 ring-white/10" />
      </div>
    </div>
  )
}
