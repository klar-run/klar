import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowUpRight, Moon, Sun, TableProperties } from 'lucide-react'
import { ThemeScope } from '@/components/ThemeScope'
import { ChartActions, ChartDataTable } from '@/components/charts/a11y'
import type { Theme } from '@/lib/theme'
import { cn } from '@/lib/cn'
import { brand, shadcnAdd } from '@/brand'
import { INK } from '@/pages/landing/shared'
import { PmTabs } from '@/pages/guide/parts'
import { forPm, usePm } from '@/lib/pm'
import { TryData, hasSharedData, useTryable } from './try'
import { isCollection, sourceMeta, type ChartMeta } from './meta'
import { chartPath, kindById, kindPath, neighbours, related, useModel, type Model } from './atlas'
import { getTable } from './loaders'
import { Plate } from './Specimen'
import { ChartCard } from './cards'
import { NotFound, Pager, useGate } from './SetPage'
import { ALink, CopyButton, CopyText, Kicker, Tag, spectrum, useAtlas } from './ui'

/* ------------------------------------------------------------------ */
/*  /charts/c/:id                                                     */
/* ------------------------------------------------------------------ */

export function DetailPage() {
  const { id } = useParams()
  const model = useModel()
  const chart = id ? model.byId.get(id) : undefined
  if (!chart) return <Unknown />
  return <Detail key={chart.id} chart={chart} model={model} />
}

function Unknown() {
  return <NotFound what="chart" />
}

const stageWidth: Record<number, number | undefined> = { 2: 480, 3: 760, 4: 980, 6: undefined }

function Detail({ chart, model }: { chart: ChartMeta; model: Model }) {
  useGate([chart.source])
  const { mode } = useAtlas()
  const meta = sourceMeta(chart)
  const set = model.setOf(chart)
  const kind = kindById.get(chart.kind)!
  const no = model.no.get(chart.id) ?? 0
  const { prev, next } = neighbours(model, chart)
  const more = useMemo(() => related(model, chart, 4), [model, chart])

  /* The stage has its own light / dark, starting from the atlas-wide choice. */
  const base: Theme = mode === 'native' ? meta.theme : mode
  const [local, setLocal] = useState<Theme | null>(null)
  useEffect(() => setLocal(null), [mode])
  const theme = local ?? base

  const plate = useRef<HTMLDivElement>(null)
  const tableFn = getTable(chart)
  const table = useMemo(() => tableFn?.(), [tableFn])
  const [tableOpen, setTableOpen] = useState(false)

  /* "Try your data": offered for every chart whose data comes in through props. */
  const demo = useTryable(chart)
  const [trying, setTrying] = useState(hasSharedData)
  const tryOn = trying && !!demo

  const kit = chart.source === 'kit' || isCollection(chart.source)
  const usage = useUsage(chart) ?? `<${chart.exportName} />`
  const ways = installWays(chart, kit, usage)
  const call = `install_chart({ id: "${chart.id}" })`
  const prompt = `Use Klar to add the "${chart.name}" chart (${chart.id})`
  const max = chart.span === 6 ? undefined : Math.max(stageWidth[chart.span] ?? 0, chart.minW ?? 0)

  return (
    <article style={{ '--g': set.accent } as CSSProperties}>
      <header>
        <Kicker>
          <span>No. {String(no).padStart(2, '0')}</span>
          <span className="text-(--a-4)">/</span>
          <ALink to={set.path} className="inline-flex items-center gap-1.5 transition-colors hover:text-(--a-fg)">
            <span className="size-1.5 rounded-full" style={{ background: set.group === 'essentials' ? spectrum : set.accent }} />
            {set.label}
          </ALink>
          <span className="text-(--a-4)">/</span>
          <ALink to={kindPath(kind.id)} className="transition-colors hover:text-(--a-fg)">
            {kind.label}
          </ALink>
        </Kicker>
        <h1 className="mt-3 max-w-[900px] font-display text-[38px] leading-[1] font-semibold tracking-[-0.045em] text-balance sm:text-[60px]">{chart.name}</h1>
        <p className="mt-5 max-w-[680px] text-[17px] leading-[1.6] text-pretty text-(--a-2)">{chart.description}</p>
        {chart.tags && chart.tags.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-1.5">
            {chart.tags.map((t) => (
              <Tag key={t} tag={t} className="h-7 px-2.5 text-[12.5px]" />
            ))}
          </div>
        )}
      </header>

      {/* Stage */}
      <section aria-label="Live chart" className="mt-9">
        <ThemeScope theme={theme} accent={meta.accent} className="rounded-[24px] bg-outer p-3 ring-1 ring-(--a-line) transition-colors duration-300 sm:p-5">
          <div className="flex items-center justify-between gap-3 pb-3 pl-1 sm:pb-4">
            <span className="inline-flex items-center gap-2 text-[12.5px] text-fg-3">
              <span className="relative flex size-1.5">
                <span className="absolute inset-0 animate-ping rounded-full bg-green opacity-50 motion-reduce:hidden" />
                <span className="relative size-1.5 rounded-full bg-green" />
              </span>
              Live. Hover it.
            </span>
            <div className="flex items-center gap-1">
              {demo && (
                <>
                  <button
                    type="button"
                    aria-pressed={tryOn}
                    onClick={() => setTrying((t) => !t)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors',
                      tryOn ? 'bg-invert text-invert-fg' : 'text-fg-2 ring-1 ring-border hover:bg-surface-3 hover:text-fg',
                    )}
                  >
                    <TableProperties size={14} />
                    {tryOn ? 'Back to sample' : 'Try your data'}
                  </button>
                  <span className="mx-1 h-4 w-px bg-border-strong" />
                </>
              )}
              <ChartActions
                target={plate}
                name={chart.id}
                rows={table?.rows}
                columns={table?.columns.map((c) => c.key)}
                onToggleTable={table ? () => setTableOpen((o) => !o) : undefined}
                tableOpen={tableOpen}
              />
              <span className="mx-1 h-4 w-px bg-border-strong" />
              <div role="radiogroup" aria-label="Chart theme" className="flex items-center gap-0.5 rounded-lg bg-surface-3 p-0.5">
                {(['light', 'dark'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={theme === t}
                    aria-label={t === 'light' ? 'Light' : 'Dark'}
                    title={t === 'light' ? 'Light' : 'Dark'}
                    onClick={() => setLocal(t)}
                    className={cn('grid h-7 w-8 place-items-center rounded-md transition-colors', theme === t ? 'bg-surface text-fg shadow-btn' : 'text-fg-3 hover:text-fg')}
                  >
                    {t === 'light' ? <Sun size={14} /> : <Moon size={14} />}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {tryOn && demo ? (
            <Suspense fallback={<div className="min-h-[420px]" />}>
              <TryData chart={chart} demo={demo} maxWidth={max} />
            </Suspense>
          ) : (
            <div className="mx-auto flex flex-col" style={{ maxWidth: max }}>
              <Plate chart={chart} theme={theme} plateRef={plate} />
            </div>
          )}
          {table && !tryOn && <ChartDataTable caption={`${chart.name}: the data behind the specimen`} columns={table.columns} rows={table.rows} visible={tableOpen} className={tableOpen ? 'mx-auto mt-4 bg-surface' : undefined} />}
        </ThemeScope>
      </section>

      {/* Use it */}
      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="use-h">
          <H2 id="use-h">Use it</H2>
          <InstallTabs ways={ways} className="mt-4" />
          <dl className="mt-5 divide-y divide-(--a-line) border-y border-(--a-line) text-[14px]">
            <Row label="File">
              <CopyText text={chart.file} label="Copy file path" className="text-[12.5px]" />
            </Row>
            <Row label="Export">
              <CopyText text={chart.exportName} label="Copy export name" className="text-[12.5px]" />
            </Row>
            <Row label="Kind">
              <ALink to={kindPath(kind.id)} className="underline decoration-(--a-4) underline-offset-4 hover:decoration-(--a-fg)">
                {kind.label}
              </ALink>
              <span className="ml-2 text-(--a-3)">{kind.question}</span>
            </Row>
            <Row label={set.group === 'dashboards' ? 'Product' : 'Collection'}>
              <ALink to={set.path} className="inline-flex items-center gap-2 underline decoration-(--a-4) underline-offset-4 hover:decoration-(--a-fg)">
                {set.label}
              </ALink>
              {chart.source === 'kit' && <span className="ml-2 text-(--a-3)">kit primitive</span>}
              {chart.source === 'basic' && <span className="ml-2 text-(--a-3)">basics</span>}
            </Row>
            {meta.slug && (
              <Row label={chart.source === 'kit' ? 'Specimen data' : 'In context'}>
                <Link to={`/d/${meta.slug}`} className="group inline-flex items-center gap-1 font-medium">
                  {chart.source === 'kit' ? `From ${meta.via}` : `Open in ${meta.label}`}
                  <ArrowUpRight size={15} className="text-(--a-3) transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-(--a-fg)" />
                </Link>
              </Row>
            )}
          </dl>
        </section>

        <section aria-labelledby="ai-h" className="self-start rounded-[24px] p-5 text-white sm:p-6" style={{ background: INK, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.1)' }}>
          <h2 id="ai-h" className="font-display text-[22px] leading-tight font-semibold tracking-[-0.03em]">
            Install with your AI tool
          </h2>
          <p className="mt-2 text-[14.5px] leading-[1.55] text-white/55">
            With the Klar MCP server connected, your assistant copies this chart and what it needs into your project.
          </p>
          <AiLine label="Ask for it" text={prompt} />
          <AiLine label="Or the tool call" text={call} mono />
          <Link to="/mcp" className="group mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-white/70 transition-colors hover:text-white">
            Set up Klar in your AI tool
            <ArrowUpRight size={14} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </section>
      </div>

      {more.length > 0 && (
        <section aria-labelledby="rel-h" className="mt-16">
          <H2 id="rel-h">Related charts</H2>
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-2">
            {more.map((c) => (
              <ChartCard key={c.id} chart={c} />
            ))}
          </div>
        </section>
      )}

      <Pager
        prev={prev && { to: chartPath(prev.id), label: prev.name, hint: model.setOf(prev).label, accent: model.setOf(prev).accent }}
        next={next && { to: chartPath(next.id), label: next.name, hint: model.setOf(next).label, accent: model.setOf(next).accent }}
      />
    </article>
  )
}

/* ------------------------------------------------------------------ */
/*  Install: npm package, shadcn registry, or the source path.        */
/* ------------------------------------------------------------------ */

interface Way {
  id: string
  label: string
  note: ReactNode
  steps: { label: string; code: string }[]
}

/** `<X a={1} b="c" />` longer than a line → one prop per line. Leaves multi-line JSX alone. */
function wrapJsx(jsx: string, max = 72) {
  if (jsx.includes('\n') || jsx.length <= max) return jsx
  const m = jsx.match(/^<([\w.]+)\s+([\s\S]*?)\s*(\/?>)$/)
  if (!m) return jsx
  const props: string[] = []
  let cur = ''
  let depth = 0
  let quote = ''
  for (const ch of m[2]) {
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'" || ch === '`') quote = ch
    else if (ch === '{') depth++
    else if (ch === '}') depth--
    if (ch === ' ' && depth === 0 && !quote) {
      if (cur) props.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur) props.push(cur)
  return `<${m[1]}\n${props.map((p) => '  ' + p).join('\n')}\n${m[3]}`
}

const indent = (s: string, n: number) => s.split('\n').map((l) => ' '.repeat(n) + l).join('\n')

function installWays(chart: ChartMeta, kit: boolean, usage: string): Way[] {
  const ways: Way[] = []
  const wrapped = (scope: string) => `<ThemeScope${scope}>\n${indent(wrapJsx(usage), 2)}\n</ThemeScope>`
  if (kit)
    ways.push({
      id: 'npm',
      label: 'npm',
      note: (
        <>
          Import it from the package. With Tailwind v4, use <code>{brand.npm}/tailwind.css</code> in your stylesheet instead of{' '}
          <code>styles.css</code>.
        </>
      ),
      steps: [
        { label: 'Install', code: `npm i ${brand.npm}` },
        {
          label: 'Use',
          code: `import '${brand.npm}/styles.css'\nimport { ThemeScope, ${chart.exportName} } from '${brand.npm}'\n\n${wrapped('')}`,
        },
      ],
    })
  ways.push({
    id: 'shadcn',
    label: 'shadcn',
    note: kit ? 'Copies the source into components/klar/, so you own and can edit every line.' : 'This chart is drawn for one dashboard, so it comes as source with its sample data.',
    steps: [
      { label: 'Add', code: shadcnAdd(chart.id) },
      {
        label: 'Use',
        code: `import { ThemeScope } from '@/components/klar/ThemeScope'\nimport { ${chart.exportName} } from '@/components/klar/${chart.file.replace(/^src\/(components\/)?/, '').replace(/\.tsx$/, '')}'\n\n${wrapped('')}`,
      },
    ],
  })
  return ways
}

function InstallTabs({ ways, className }: { ways: Way[]; className?: string }) {
  const [active, setActive] = useState(ways[0].id)
  const way = ways.find((w) => w.id === active) ?? ways[0]
  return (
    <div className={className}>
      <div role="tablist" aria-label="How to install" className="inline-flex items-center gap-0.5 rounded-xl bg-(--a-line) p-0.5">
        {ways.map((w) => (
          <button
            key={w.id}
            type="button"
            role="tab"
            aria-selected={w.id === way.id}
            onClick={() => setActive(w.id)}
            className={cn(
              'h-8 rounded-[10px] px-3.5 text-[13.5px] font-medium transition-colors',
              w.id === way.id ? 'bg-(--a-bg) text-(--a-fg) shadow-sm' : 'text-(--a-3) hover:text-(--a-fg)',
            )}
          >
            {w.label}
          </button>
        ))}
      </div>
      <p className="mt-3 max-w-[620px] text-[14px] leading-relaxed text-(--a-2) [&_code]:font-mono [&_code]:text-[12.5px]">{way.note}</p>
      <div className="mt-3 flex flex-col gap-3" role="tabpanel">
        {way.steps.map((s) => (
          <div key={s.label}>
            <div className="mb-1.5 text-[12px] font-medium text-(--a-3)">{s.label}</div>
            <Code text={s.code} />
          </div>
        ))}
      </div>
    </div>
  )
}

const H2 = ({ id, children }: { id: string; children: ReactNode }) => (
  <h2 id={id} className="font-display text-[26px] leading-none font-semibold tracking-[-0.035em]">
    {children}
  </h2>
)

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-4 py-2">
      <dt className="w-[108px] shrink-0 text-[13px] text-(--a-3)">{label}</dt>
      <dd className="flex min-w-0 flex-1 flex-wrap items-center">{children}</dd>
    </div>
  )
}

function Code({ text: raw, className }: { text: string; className?: string }) {
  const [pm] = usePm()
  // Install commands get pnpm · npm · yarn · bun tabs; code snippets keep the floating copy button.
  const terminal = /^(npx|npm i) /.test(raw)
  const text = terminal ? forPm(raw, pm) : raw
  return (
    <div className={cn('relative overflow-hidden rounded-2xl text-white', className)} style={{ background: INK, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.1)' }}>
      {terminal ? (
        <div className="flex h-10 items-center justify-between gap-3 border-b border-white/[.08] px-1.5">
          <PmTabs />
          <CopyButton text={text} label="Copy command" onDark />
        </div>
      ) : (
        <CopyButton text={text} label="Copy code" onDark className="absolute top-2.5 right-2.5 bg-[#0d0e10]/80 backdrop-blur" />
      )}
      <pre className={cn('scroll-thin max-h-[420px] overflow-auto p-5 font-mono text-[12.5px] leading-[1.7] text-white/85 [scrollbar-color:rgba(255,255,255,.2)_transparent]', !terminal && 'pr-24')}>
        <code>
          {text.split('\n').map((line, i) => (
            <span key={i} className="block min-h-[1.7em]">
              {tint(line)}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}

/* Just enough colour to read JSX: keywords, strings, tags. */
function tint(line: string): ReactNode {
  const parts = line.split(/('[^']*'|"[^"]*"|\b(?:import|from|const|return)\b|<\/?[A-Z][\w.]*)/g)
  return parts.map((p, i) =>
    /^['"]/.test(p) ? (
      <span key={i} className="text-[#9bd9a4]">{p}</span>
    ) : /^(import|from|const|return)$/.test(p) ? (
      <span key={i} className="text-white/45">{p}</span>
    ) : /^<\/?[A-Z]/.test(p) ? (
      <span key={i} className="text-[#8fb8ff]">{p}</span>
    ) : (
      p
    ),
  )
}

function AiLine({ label, text, mono }: { label: string; text: string; mono?: boolean }) {
  return (
    <div className="mt-5">
      <div className="text-[12px] text-white/45">{label}</div>
      <div className="mt-1.5 flex items-center gap-2 rounded-xl bg-white/[.06] py-1.5 pr-1.5 pl-3.5 ring-1 ring-white/10">
        <span className={cn('min-w-0 flex-1 py-1 text-white/90 [overflow-wrap:anywhere]', mono ? 'font-mono text-[12.5px]' : 'text-[14px] leading-snug')}>{text}</span>
        <CopyButton text={text} label={`Copy ${mono ? 'tool call' : 'prompt'}`} onDark />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  The usage snippet, read from the specimen's own source.           */
/* ------------------------------------------------------------------ */

const sources = import.meta.glob<string>(['./specimens/*.tsx', './advanced/*.tsx'], { query: '?raw', import: 'default' })

function filesFor(chart: ChartMeta) {
  if (chart.source === 'basic') return ['./advanced/basic-a.tsx', './advanced/basic-b.tsx']
  return [isCollection(chart.source) ? `./advanced/${chart.source}.tsx` : `./specimens/${chart.source}.tsx`]
}

function useUsage(chart: ChartMeta) {
  const [usage, setUsage] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setUsage(null)
    Promise.all(filesFor(chart).map((f) => sources[f]?.().catch(() => '') ?? ''))
      .then((texts) => {
        for (const t of texts) {
          const u = extractUsage(t, chart.exportName)
          if (u && live) return setUsage(u)
        }
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [chart])
  return usage
}

/** The first `<Name … />` (or `<Name>…</Name>`) in a source file, dedented. */
function extractUsage(src: string, name: string): string | null {
  const alias = src.match(new RegExp(`\\b${name} as (\\w+)`))?.[1]
  const tag = alias ?? name
  const m = new RegExp(`<${tag}(?=[\\s/>])`).exec(src)
  if (!m) return null
  let i = m.index + tag.length + 1
  let depth = 0
  let quote: string | null = null
  let end = -1
  let selfClosed = false
  for (; i < src.length; i++) {
    const ch = src[i]
    if (quote) {
      if (ch === quote && src[i - 1] !== '\\') quote = null
    } else if (ch === '"' || ch === "'" || ch === '`') quote = ch
    else if (ch === '{') depth++
    else if (ch === '}') depth--
    else if (depth === 0 && ch === '>') {
      /* `=>` inside braces never reaches here; at depth 0 this closes the tag. */
      selfClosed = src[i - 1] === '/'
      end = i + 1
      break
    }
  }
  if (end < 0) return null
  if (!selfClosed) {
    const close = src.indexOf(`</${tag}>`, end)
    if (close < 0) return null
    end = close + tag.length + 3
  }
  const lineStart = src.lastIndexOf('\n', m.index) + 1
  const indent = src.slice(lineStart, m.index).match(/^\s*/)![0].length
  let out = src
    .slice(m.index, end)
    .split('\n')
    .map((l, k) => (k === 0 ? l : l.slice(Math.min(indent, l.match(/^\s*/)![0].length))))
    .join('\n')
  if (alias) out = out.replace(new RegExp(`(</?)${alias}\\b`, 'g'), `$1${name}`)
  /* Layout classes belong to the specimen's frame, not to the chart. */
  return out.replace(/\s+className="mt-\d+"/, '')
}
