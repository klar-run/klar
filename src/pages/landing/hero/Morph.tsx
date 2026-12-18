/*
 * "Ask, and it draws." A request is typed to the assistant, Klar's tool call
 * answers, and one field of 144 marks travels into that chart: the same points,
 * a different chart each time. Marks move on transforms of plain SVG rects,
 * written straight to the DOM from one requestAnimationFrame loop that only runs
 * during a morph. The cycle pauses on hover, off screen and in hidden tabs;
 * with reduced motion it becomes a static chart with step buttons.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Check } from 'lucide-react'
import { cn } from '@/lib/cn'
import { H, LOGO, N, STATES, W, type Mark, type MorphState } from './morph-data'
import { prefersReducedMotion } from '../shared'

const TYPE_MS = 24
const TOOL_MS = 560
const MORPH_MS = 950
const SPREAD_MS = 620
const HOLD_MS = 3200

type Phase = 'typing' | 'tool' | 'morph' | 'landed'

/** A colour as RGB: the marks hold hex at rest and rgb() mid-flight. */
const hex = (h: string): [number, number, number] =>
  (h.startsWith('rgb') ? h.slice(h.indexOf('(') + 1, -1).split(',').map(Number) : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))) as [number, number, number]
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeOutBack = (t: number) => {
  const c1 = 1.05
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/** Where the marks start before the logo assembles: a soft cloud at the centre. */
const SEED: Mark[] = Array.from({ length: N }, (_, i) => {
  const a = i * 2.399963
  const r = 8 + Math.sqrt(i) * 9
  return { x: W / 2 + Math.cos(a) * r, y: 250 + Math.sin(a) * r * 0.8, w: 2, h: 2, r: 1, c: '#b9a6ff', o: 0 }
})

export function Morph({ className }: { className?: string }) {
  const [reduced] = useState(prefersReducedMotion)
  /** -1 is the logo; 0.. are charts. */
  const [step, setStep] = useState(reduced ? 0 : -1)
  const [phase, setPhase] = useState<Phase>(reduced ? 'landed' : 'morph')
  const [typed, setTyped] = useState(0)
  const [hover, setHover] = useState(false)
  const [visible, setVisible] = useState(true)
  const [read, setRead] = useState<number | null>(null)

  const root = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const rects = useRef<(SVGRectElement | null)[]>([])
  const cur = useRef<Mark[]>((reduced ? STATES[0] : LOGO).marks.map((m) => ({ ...m })))
  const raf = useRef(0)

  const state: MorphState = step < 0 ? LOGO : STATES[step]
  const paused = hover || !visible

  /* Paint one set of marks straight to the DOM. */
  const paint = useCallback((ms: Mark[]) => {
    for (let i = 0; i < N; i++) {
      const el = rects.current[i]
      const m = ms[i]
      if (!el) continue
      el.setAttribute('x', (m.x - m.w / 2).toFixed(2))
      el.setAttribute('y', (m.y - m.h / 2).toFixed(2))
      el.setAttribute('width', Math.max(0, m.w).toFixed(2))
      el.setAttribute('height', Math.max(0, m.h).toFixed(2))
      el.setAttribute('rx', m.r.toFixed(2))
      el.setAttribute('fill', m.c)
      el.setAttribute('opacity', m.o.toFixed(3))
    }
  }, [])

  /* Move every mark from where it is to the target, left to right with a little scatter. */
  const morph = useCallback(
    (to: Mark[], done: () => void, from: Mark[] = cur.current) => {
      cancelAnimationFrame(raf.current)
      const start = from.map((m) => ({ ...m }))
      const order = to.map((m, i) => [m.x + m.y * 0.18 + ((i * 37) % 23), i] as const).sort((a, b) => a[0] - b[0])
      const delay = new Array<number>(N)
      order.forEach(([, i], rank) => (delay[i] = (rank / N) * SPREAD_MS))
      const ca = start.map((m) => hex(m.c))
      const cb = to.map((m) => hex(m.c))
      const t0 = performance.now()
      const frame = (now: number) => {
        let live = false
        const next = cur.current
        for (let i = 0; i < N; i++) {
          const u = clamp((now - t0 - delay[i]) / MORPH_MS)
          if (u < 1) live = true
          const p = easeOutBack(u)
          const q = easeInOut(u)
          const a = start[i]
          const b = to[i]
          const c = ca[i].map((v, k) => Math.round(v + (cb[i][k] - v) * q))
          next[i] = {
            x: a.x + (b.x - a.x) * p,
            y: a.y + (b.y - a.y) * p,
            w: a.w + (b.w - a.w) * q,
            h: a.h + (b.h - a.h) * q,
            r: a.r + (b.r - a.r) * q,
            c: `rgb(${c[0]},${c[1]},${c[2]})`,
            o: a.o + (b.o - a.o) * q,
          }
        }
        paint(next)
        if (live) raf.current = requestAnimationFrame(frame)
        else {
          cur.current = to.map((m) => ({ ...m }))
          done()
        }
      }
      raf.current = requestAnimationFrame(frame)
    },
    [paint],
  )

  /* First paint: either the landed chart (reduced motion) or the logo assembling. */
  useLayoutEffect(() => {
    if (reduced) return paint(cur.current)
    paint(SEED)
    morph(LOGO.marks, () => setPhase('landed'), SEED)
    return () => cancelAnimationFrame(raf.current)
  }, [reduced, paint, morph])

  /* The sequence: type → tool call → morph → hold → next. */
  useEffect(() => {
    if (reduced) return
    if (phase === 'typing') {
      if (typed < state.prompt.length) {
        const id = setTimeout(() => setTyped((n) => n + 1), TYPE_MS + (state.prompt[typed] === ' ' ? 30 : 0))
        return () => clearTimeout(id)
      }
      const id = setTimeout(() => setPhase('tool'), 260)
      return () => clearTimeout(id)
    }
    if (phase === 'tool') {
      const id = setTimeout(() => setPhase('morph'), TOOL_MS)
      return () => clearTimeout(id)
    }
    if (phase === 'morph') {
      morph(state.marks, () => setPhase('landed'))
      return
    }
    if (phase === 'landed' && !paused) {
      const id = setTimeout(() => go(step + 1 >= STATES.length ? -1 : step + 1), step < 0 ? 1500 : HOLD_MS)
      return () => clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` and `state` follow `step`
  }, [phase, typed, step, paused, reduced, morph])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  function go(next: number, fromUser = false) {
    setRead(null)
    setStep(next)
    if (reduced) {
      const target = next < 0 ? LOGO : STATES[next]
      cur.current = target.marks.map((m) => ({ ...m }))
      paint(cur.current)
      setPhase('landed')
      return
    }
    const target = next < 0 ? LOGO : STATES[next]
    setTyped(fromUser ? target.prompt.length : 0)
    setPhase(next < 0 ? 'morph' : fromUser ? 'tool' : 'typing')
  }

  /* Pause off screen and in hidden tabs. */
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting && !document.hidden))
    io.observe(el)
    const onVis = () => setVisible(!document.hidden && el.getBoundingClientRect().bottom > 0)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  /* Read the nearest mark under the pointer. */
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (phase !== 'landed' || !svg.current) return
    const ctm = svg.current.getScreenCTM()
    if (!ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    let best = -1
    let bd = 22 * 22
    state.marks.forEach((m, i) => {
      if (!state.readable(i)) return
      const dx = Math.max(Math.abs(p.x - m.x) - m.w / 2, 0)
      const dy = Math.max(Math.abs(p.y - m.y) - m.h / 2, 0)
      const d = dx * dx + dy * dy
      if (d < bd) {
        bd = d
        best = i
      }
    })
    setRead(best < 0 ? null : best)
  }

  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const n = ((step < 0 ? 0 : step) + (e.key === 'ArrowRight' ? 1 : STATES.length - 1)) % STATES.length
    go(n, true)
    ;(e.currentTarget.querySelectorAll('button')[n] as HTMLButtonElement | undefined)?.focus()
  }

  const landed = phase === 'landed'
  const r = read != null ? state.readout(read) : null
  const rm = read != null ? state.marks[read] : null

  return (
    <div
      ref={root}
      className={cn('relative flex flex-col', className)}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => {
        setHover(false)
        setRead(null)
      }}
    >
      <Prompt state={step < 0 ? null : state} typed={reduced ? state.prompt.length : typed} phase={phase} />

      <div className="relative">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label={step < 0 ? 'The Klar mark' : `${state.name}, drawn from the same points`}
          onPointerMove={onMove}
          onPointerLeave={() => setRead(null)}
        >
          <defs>
            <linearGradient id="km-ramp" x1="0" x2="1">
              <stop offset="0" stopColor="#ebe7fb" />
              <stop offset=".5" stopColor="#9b82ff" />
              <stop offset="1" stopColor="#2f6bff" />
            </linearGradient>
            {STATES[0].dressing.areas.map((a, i) => (
              <linearGradient key={i} id={`km-area-${i}`} x1="0" x2="0" y1={70} y2={430} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor={a.c} stopOpacity=".16" />
                <stop offset="1" stopColor={a.c} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>

          {/* Dressing: axes, ticks and fills, once the marks have landed */}
          <g key={state.id} className={cn('transition-opacity duration-500', landed && step >= 0 ? 'opacity-100' : 'opacity-0')} aria-hidden>
            {state.dressing.areas.map((a, i) => (
              <path
                key={i}
                d={a.d}
                fill={a.c === 'ramp' ? 'url(#km-ramp)' : a.c === 'ring' || a.c.startsWith('line:') ? 'none' : `url(#km-area-${i})`}
                stroke={a.c === 'ring' ? 'currentColor' : a.c.startsWith('line:') ? a.c.slice(5) : 'none'}
                strokeOpacity={a.c.startsWith('line:') ? 0.55 : 0.09}
                strokeWidth={a.c.startsWith('line:') ? 1.4 : 1}
                strokeDasharray={a.c === 'ring' ? '2 5' : undefined}
                rx={4}
              />
            ))}
            {state.dressing.lines.map(([x1, y1, x2, y2], i) => (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeOpacity={i === state.dressing.lines.length - 1 && state.id === 'basic-scatter' ? 0.28 : 0.09} strokeDasharray={state.id === 'basic-scatter' && i === state.dressing.lines.length - 1 ? '4 5' : undefined} />
            ))}
            {state.dressing.ticks.map((t, i) => (
              <text key={i} x={t.x} y={t.y} textAnchor={t.anchor ?? 'start'} fill="currentColor" fillOpacity={0.45} className="font-sans text-[12.5px] tabular-nums max-sm:text-[21px]">
                {t.text}
              </text>
            ))}
            {state.dressing.centre && (
              <g textAnchor="middle" className="font-display">
                <text x={state.dressing.centre.x} y={state.dressing.centre.y + 6} fontSize={34} fontWeight={600} fill="currentColor" letterSpacing="-0.03em">
                  {state.dressing.centre.value}
                </text>
                <text x={state.dressing.centre.x} y={state.dressing.centre.y + 30} fontSize={13} fill="currentColor" fillOpacity={0.45} className="font-sans">
                  {state.dressing.centre.label}
                </text>
              </g>
            )}
          </g>

          {/* The marks: one set, every chart */}
          <g>
            {Array.from({ length: N }, (_, i) => (
              <rect key={i} ref={(el) => void (rects.current[i] = el)} />
            ))}
          </g>

          {rm && (
            <rect
              x={rm.x - rm.w / 2 - 3.5}
              y={rm.y - rm.h / 2 - 3.5}
              width={rm.w + 7}
              height={rm.h + 7}
              rx={rm.r + 3.5}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              className="pointer-events-none"
            />
          )}
        </svg>

        {r && rm && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl bg-[#121316] px-3 py-2 text-[12.5px] whitespace-nowrap text-white shadow-[0_12px_30px_-10px_rgba(18,19,22,.6)]"
            style={{ left: `${(rm.x / W) * 100}%`, top: `${((rm.y - rm.h / 2) / H) * 100}%` }}
          >
            <span className="text-white/55">{r.label}</span>
            <span className="ml-2 font-semibold tabular-nums">{r.value}</span>
          </div>
        )}
      </div>

      {/* Caption and steps */}
      <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className={cn('min-h-[42px] transition-opacity duration-500', landed || step < 0 ? 'opacity-100' : 'opacity-40')} aria-live="polite">
          {step < 0 ? (
            <p className="text-[13.5px] text-[#121316]/55">
              <span className="font-display text-[16px] font-semibold tracking-[-0.02em] text-[#121316]">One set of points.</span> Every chart.
            </p>
          ) : (
            <Link to={`/charts/c/${state.id}`} className="group inline-flex flex-col">
              <span className="inline-flex items-center gap-1.5 font-display text-[16px] font-semibold tracking-[-0.02em] text-[#121316]">
                {state.name}
                <ArrowUpRight size={14} className="text-[#121316]/35 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#121316]" />
              </span>
              <span className="font-mono text-[11.5px] text-[#121316]/45">
                {state.collection} · {state.id}
              </span>
            </Link>
          )}
        </div>
        <div role="group" aria-label="Charts in the sequence" className="flex items-center gap-1" onKeyDown={onKeys}>
          {STATES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={s.name}
              aria-current={i === step ? 'step' : undefined}
              tabIndex={i === Math.max(step, 0) ? 0 : -1}
              onClick={() => i !== step && go(i, true)}
              className="group grid h-7 place-items-center px-1"
            >
              <span
                className={cn(
                  'block h-1.5 rounded-full transition-all duration-500',
                  i === step ? 'w-6 bg-[#121316]' : 'w-1.5 bg-[#121316]/20 group-hover:bg-[#121316]/45',
                )}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** The assistant: the request being typed, then Klar's tool call answering it. */
function Prompt({ state, typed, phase }: { state: MorphState | null; typed: number; phase: Phase }) {
  const showTool = state && (phase === 'tool' || phase === 'morph' || phase === 'landed')
  const done = phase === 'landed' || phase === 'morph'
  return (
    <div className="relative z-10 w-full max-w-[440px] self-start rounded-2xl bg-white/75 p-1.5 shadow-[0_24px_50px_-28px_rgba(40,40,110,.45)] ring-1 ring-[#121316]/[.07] backdrop-blur-xl">
      <div className="flex items-center gap-2 px-2.5 pt-1.5 pb-2 font-mono text-[10.5px] tracking-[0.04em] text-[#121316]/40 uppercase">
        <span className="size-1.5 rounded-full bg-[#7c5cff]" />
        Your coding assistant
      </div>
      <div className="rounded-xl bg-[#f4f3fb] px-3.5 py-3 font-mono text-[12.5px] leading-[1.7] text-[#121316]/85">
        <p className="min-h-[42px] sm:min-h-[21px]">
          <span className="text-[#7c5cff]">›</span> {state ? state.prompt.slice(0, typed) : <span className="text-[#121316]/40">ask for any chart…</span>}
          {state && phase === 'typing' && <span className="ml-px inline-block h-[14px] w-[7px] translate-y-[2px] animate-pulse bg-[#121316]/70" />}
        </p>
        <p className={cn('flex min-h-[21px] items-center gap-2 transition-opacity duration-300', showTool ? 'opacity-100' : 'opacity-0')}>
          <span className="rounded-md bg-[#12c29a]/15 px-1.5 text-[11.5px] text-[#0c8f72]">klar</span>
          <span className="truncate text-[#121316]/60">{state?.tool}</span>
          <span className="ml-auto shrink-0">
            {done ? <Check size={14} className="text-[#0c8f72]" /> : <span className="inline-block size-3 animate-spin rounded-full border-[1.5px] border-[#121316]/20 border-t-[#121316]/70" />}
          </span>
        </p>
      </div>
    </div>
  )
}
