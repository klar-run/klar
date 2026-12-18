import { lazy, Suspense, useState, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight } from 'lucide-react'
import { ThemeScope } from '@/components/ThemeScope'
import { cn } from '@/lib/cn'
import { groups, to, type GroupId } from './data'
import { Boundary } from './live/Boundary'
import { useNear } from './shared'
import { GlassHead, NIGHT } from './glass'

interface Example {
  id: string
  chart: string
  name: string
  group: GroupId
  theme: 'light' | 'dark'
  code: string
  /** Each example is its own chunk; only the open tab is fetched. */
  View: LazyExoticComponent<ComponentType>
}

const examples: Example[] = [
  {
    id: 'candlestick',
    chart: 'fin-candlestick',
    name: 'Candlestick',
    group: 'finance',
    theme: 'dark',
    code: `import { Candlestick } from './klar'

<Candlestick
  data={candles}       // { t, o, h, l, c, v }[]
  symbol="ARCS"
  ma={[20, 50]}
  bollinger
  height={400}
/>`,
    View: lazy(() => import('./live/KitCandlestick')),
  },
  {
    id: 'survival',
    chart: 'sci-kaplan-meier',
    name: 'KaplanMeier',
    group: 'science',
    theme: 'light',
    code: `import { KaplanMeier } from './klar'

<KaplanMeier
  arms={[
    { id: 'soc', label: 'Standard care', subjects },
    { id: 'low', label: 'Velatinib 10 mg', subjects },
    { id: 'high', label: 'Velatinib 20 mg', subjects },
  ]}
  xMax={48}
  tickEvery={12}
/>`,
    View: lazy(() => import('./live/KitSurvival')),
  },
  {
    id: 'flame',
    chart: 'tech-flame-graph',
    name: 'FlameGraph',
    group: 'tech',
    theme: 'dark',
    code: `import { FlameGraph } from './klar'

<FlameGraph
  root={profile}       // { name, module, self, children }
  rowHeight={26}
  format={(n) => \`\${n} samples\`}
/>`,
    View: lazy(() => import('./live/KitFlame')),
  },
  {
    id: 'bump',
    chart: 'bi-bump',
    name: 'BumpChart',
    group: 'bi',
    theme: 'light',
    code: `import { BumpChart } from './klar'

<BumpChart
  series={apps}        // { id, label, ranks }[]
  periods={quarters}
  emphasis={['tasklane', 'pinboard']}
  height={400}
/>`,
    View: lazy(() => import('./live/KitBump')),
  },
  {
    id: 'hatch',
    chart: 'kit-hatch-columns',
    name: 'HatchColumns',
    group: 'essentials',
    theme: 'light',
    code: `import { HatchColumns } from './klar'

<HatchColumns
  target={70}
  targetLabel="Target 70%"
  data={[
    { label: 'Maja', value: 19, color: 'var(--green)' },
    { label: 'Jon', value: 65, color: 'var(--amber)' },
    { label: 'Priya', value: 87, color: 'var(--accent)',
      callout: '+12%' },
    { label: 'Alex', value: 34, color: 'var(--surface-4)' },
  ]}
/>`,
    View: lazy(() => import('./live/KitHatch')),
  },
]

export function Kit() {
  const [id, setId] = useState(examples[0].id)
  const [ref, near] = useNear<HTMLDivElement>('700px')
  const ex = examples.find((e) => e.id === id)!
  const g = groups.find((x) => x.id === ex.group)!

  return (
    <section id="kit" className="mx-auto max-w-[1320px] scroll-mt-20 px-6 pt-28 sm:pt-36">
      <GlassHead title="The code is the whole story">
        Each chart is one component with typed props and no runtime beyond React. Pick one to see what you write
        beside what it draws, then open it in the atlas for every option.
      </GlassHead>

      <div className="mt-12 flex flex-wrap gap-2" role="tablist" aria-label="Chart">
        {examples.map((e) => {
          const acc = groups.find((x) => x.id === e.group)!.accent
          return (
            <button
              key={e.id}
              role="tab"
              aria-selected={e.id === id}
              onClick={() => setId(e.id)}
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-full px-4 font-mono text-[13px] transition-colors',
                e.id === id ? 'bg-[#121316] text-white shadow-[0_10px_24px_-12px_rgba(18,19,22,.7)]' : 'bg-white/70 text-[#121316]/60 ring-1 ring-[#121316]/[.07] backdrop-blur hover:bg-white hover:text-[#121316]',
              )}
            >
              <span className="size-2 rounded-full" style={{ background: acc }} />
              {e.name}
            </button>
          )
        })}
      </div>

      <div ref={ref} className="mt-6 grid overflow-hidden rounded-[26px] shadow-[0_50px_110px_-50px_rgba(40,40,120,.5)] ring-1 ring-[#121316]/10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]">
        <div className="relative isolate flex flex-col overflow-hidden" style={{ background: NIGHT }}>
          <div aria-hidden className="pointer-events-none absolute -top-24 -left-24 -z-10 size-[340px] rounded-full opacity-25 blur-[90px]" style={{ background: g.accent }} />
          <pre className="scroll-thin flex flex-1 items-center overflow-x-auto p-7 font-mono text-[13px] leading-[1.75] text-white/80 sm:p-9">
            <code>{highlight(ex.code)}</code>
          </pre>
          <div className="flex items-center justify-between gap-4 border-t border-white/10 px-7 py-4 text-[13px] sm:px-9">
            <span className="flex items-center gap-2 text-white/50">
              <span className="size-2 rounded-full" style={{ background: g.accent }} />
              {g.label}
            </span>
            <Link to={to.chart(ex.chart)} className="group inline-flex items-center gap-1 font-medium text-white/75 hover:text-white">
              Every prop in the atlas
              <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>
        <ThemeScope theme={ex.theme} accent={g.accent} className="bg-surface p-5 sm:p-8">
          <div className="h-[430px] min-w-0 overflow-hidden">
            {near && (
              <Boundary key={ex.id} fallback={<p className="grid h-full place-items-center text-[14px] text-fg-3">This chart could not load here.</p>}>
                <Suspense fallback={null}>
                  <div key={ex.id} className="anim-fade h-full">
                    <ex.View />
                  </div>
                </Suspense>
              </Boundary>
            )}
          </div>
        </ThemeScope>
      </div>
    </section>
  )
}

/** Tiny JSX highlighter: comments, tags, props, strings and numbers. */
function highlight(code: string) {
  const re = /(\/\/[^\n]*)|(<\/?[A-Z][A-Za-z]*|\/?>)|\b(import|from)\b|([a-zA-Z]+)(?==)|('[^']*'|"[^"]*"|`[^`]*`)|(\b\d+(?:\.\d+)?\b)/g
  const out: ReactNode[] = []
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(code.slice(last, m.index))
    const [text] = m
    const color = m[1] ? 'rgba(255,255,255,.32)' : m[2] ? '#7aa2ff' : m[3] ? '#c792ea' : m[4] ? '#c792ea' : m[5] ? '#a5e07a' : '#ffb86b'
    out.push(
      <span key={k++} style={{ color }}>
        {text}
      </span>,
    )
    last = m.index + text.length
  }
  out.push(code.slice(last))
  return out
}
