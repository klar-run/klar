import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Boxes, Package, Sparkles } from 'lucide-react'
import { brand, shadcnAdd, shadcnAddUrl } from '@/brand'
import { forPm, usePm } from '@/lib/pm'
import { dashboards } from '@/dashboards/registry'
import { cn } from '@/lib/cn'
import { ThemeScope } from '@/components/ThemeScope'
import { LineChart } from '@/components/charts/basic/LineChart'
import { INK, PAPER } from '../landing/shared'
import { NAV_H, SiteNav } from '@/components/site/SiteNav'
import { Code, CopyButton } from '../landing/UseWithAI'
import { Callout, CodeBlock, Faq, H3, P, Section, Table, Toc } from '../guide/parts'

const sections = [
  ['start', 'Choose how to install'],
  ['npm', 'npm package'],
  ['shadcn', 'shadcn registry'],
  ['dashboards', 'Dashboards'],
  ['ai', 'AI tools (MCP)'],
  ['theming', 'Theming'],
  ['nextjs', 'Next.js and SSR'],
  ['export', 'Export and accessibility'],
  ['faq', 'FAQ'],
] as const

const NPM_I = `npm i ${brand.npm}`
const MCP = `claude mcp add --scope user ${brand.id} -- npx -y ${brand.mcpNpm}`

export default function Docs() {
  useEffect(() => {
    document.title = `Docs: install the charts — ${brand.name}`
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [])

  return (
    <div className="min-h-screen text-[#121316]" style={{ background: PAPER }}>
      <SiteNav current="docs" />
      <header data-nav-tone="dark" className="text-white" style={{ background: INK, paddingTop: NAV_H }}>
        <div className="mx-auto max-w-[1320px] px-6 pt-16 pb-20 sm:pt-24">
          <div className="font-mono text-[12.5px] text-white/40">Docs · v{brand.version} · {brand.license}</div>
          <h1 className="mt-5 max-w-[960px] font-display text-[48px] leading-[0.95] font-semibold tracking-[-0.05em] text-balance sm:text-[80px]">
            Charts you install in one line
          </h1>
          <p className="mt-6 max-w-[640px] text-[17px] leading-[1.6] text-white/60">
            Hand-drawn React charts in plain SVG, with no chart library underneath. Import them from npm, copy the source
            in with the shadcn CLI, or let your AI assistant pick and wire them through MCP. Free and open source.
          </p>
          <div className="mt-10 grid max-w-[1000px] gap-3 md:grid-cols-3">
            <QuickCard icon={Package} title="npm" note="Import and go" cmd={NPM_I} href="#npm" />
            <QuickCard icon={Boxes} title="shadcn" note="Own the source" cmd={shadcnAdd('basic-line')} href="#shadcn" />
            <QuickCard icon={Sparkles} title="AI tools" note="Ask for a chart" cmd={MCP} href="#ai" />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1320px] gap-12 px-6 py-20 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        <aside className="hidden lg:block">
          <Toc sections={sections} />
        </aside>

        <main className="flex max-w-[860px] min-w-0 flex-col gap-24">
          <Section id="start" title="Choose how to install">
            <P>
              The three ways install the same charts and look identical. Pick by how much of the code you want to own.
            </P>
            <div className="mt-6">
              <Table
                head={['Way', 'Best when']}
                rows={[
                  [<code key="k">{brand.npm}</code>, 'You want charts as a dependency: one install, typed props, updates with npm. Works with or without Tailwind.'],
                  [<code key="k">shadcn add</code>, 'You use shadcn/ui or want to edit the charts. Each chart is copied into components/klar/ with only the files it needs.'],
                  ['MCP / skill', 'You build with an AI assistant. It searches the catalogue, picks a chart for your data, installs it and maps your data to its props.'],
                ]}
              />
            </div>
            <Callout>
              Every way needs <b>React 18.3 or 19</b>. The charts render inside <Code>{'<ThemeScope>'}</Code>, which applies
              the design tokens to that subtree only, so your own theme is never touched.
            </Callout>
          </Section>

          <Section id="npm" title="npm package" kicker={brand.npm}>
            <P>Install the package. React is a peer dependency; the few small helpers it needs come with it.</P>
            <CodeBlock className="mt-5" pm code={NPM_I} />

            <H3>Add the stylesheet</H3>
            <P>Pick the one that matches your project, and import it once.</P>
            <div className="mt-5 grid gap-4 xl:grid-cols-2">
              <div>
                <div className="mb-2 text-[13.5px] font-medium">Tailwind CSS v4 project</div>
                <CodeBlock title="app.css" code={`@import 'tailwindcss';\n@import '${brand.npm}/tailwind.css';`} />
                <p className="mt-2 text-[13.5px] leading-relaxed text-black/50">Tailwind generates the chart classes along with yours, so nothing is shipped twice.</p>
              </div>
              <div>
                <div className="mb-2 text-[13.5px] font-medium">Any other project</div>
                <CodeBlock title="main.tsx" code={`import '${brand.npm}/styles.css'`} />
                <p className="mt-2 text-[13.5px] leading-relaxed text-black/50">Precompiled, about 7 kB gzipped. It never resets your page: its reset is scoped to the charts.</p>
              </div>
            </div>

            <H3>Render a chart</H3>
            <CodeBlock
              className="mt-4"
              title="Revenue.tsx"
              code={`import { ThemeScope, LineChart } from '${brand.npm}'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']

export function Revenue() {
  return (
    <ThemeScope theme="light" accent="#3366ff">
      <LineChart
        x={months}
        series={[
          { id: 'mrr', label: 'MRR', values: [42, 47, 51, 58, 63, 71] },
          { id: 'target', label: 'Target', values: [45, 50, 55, 60, 65, 70], dashed: true },
        ]}
        unit="currency"
        ariaLabel="Monthly recurring revenue against target"
      />
    </ThemeScope>
  )
}`}
            />
            <ThemeScope theme="light" accent="#3366ff" className="mt-3 rounded-2xl bg-panel p-5 ring-1 ring-black/[.07]">
              <div className="mb-2 font-mono text-[12px] text-fg-3">Result, live</div>
              <LineChart
                x={['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']}
                series={[
                  { id: 'mrr', label: 'MRR', values: [42, 47, 51, 58, 63, 71] },
                  { id: 'target', label: 'Target', values: [45, 50, 55, 60, 65, 70], dashed: true },
                ]}
                unit="currency"
                height={240}
                ariaLabel="Monthly recurring revenue against target"
              />
            </ThemeScope>
            <P className="mt-5">
              Every chart is a named export with typed props, so your editor lists them all. The package is ESM with one file per
              chart and <Code>sideEffects</Code> limited to CSS, so bundlers keep only the charts you import. Each chart’s page in
              the <Link to="/charts" className="font-medium text-[#121316] underline decoration-black/20 underline-offset-4">chart atlas</Link> has its own
              props and a copy-ready example.
            </P>
          </Section>

          <Section id="shadcn" title="shadcn registry" kicker="npx shadcn add">
            <P>
              Every chart is a shadcn registry item. The CLI copies the chart and only the files it imports into{' '}
              <Code>components/klar/</Code>, installs the packages it needs and adds the stylesheet import. The code is then yours
              to change.
            </P>
            <CodeBlock className="mt-5" pm code={`${shadcnAdd('fin-candlestick')}\n${shadcnAdd('sci-kaplan-meier')}`} />
            <CodeBlock
              className="mt-4"
              title="Prices.tsx"
              code={`import { ThemeScope } from '@/components/klar/ThemeScope'
import { Candlestick } from '@/components/klar/charts/finance/Candlestick'

<ThemeScope theme="dark" surface>
  <Candlestick data={candles} symbol="NORD" />
</ThemeScope>`}
            />

            <H3>No setup needed</H3>
            <P>
              <Code>{brand.namespace}</Code> is listed in the{' '}
              <a className="font-medium text-[#121316] underline decoration-black/20 underline-offset-4" href="https://ui.shadcn.com/docs/directory">shadcn registry directory</a>,
              so the CLI finds it by name. To pin it in your project, or point it at a copy you host yourself, add it to{' '}
              <Code>components.json</Code>:
            </P>
            <CodeBlock className="mt-4" pm code={`npx shadcn@latest registry add ${brand.namespace}`} />
            <P>
              On an older CLI that doesn’t know the directory yet, use the full URL instead:{' '}
              <Code>{shadcnAddUrl('fin-candlestick')}</Code>.
            </P>

            <H3>What gets installed</H3>
            <div className="mt-4">
              <Table
                rows={[
                  [<code key="k">{brand.namespace}/theme</code>, <>ThemeScope, the small helpers every chart uses and <code>@import '{brand.npm}/theme.css'</code> in your Tailwind stylesheet. Added automatically with any chart.</>],
                  [<code key="k">{brand.namespace}/&lt;chart-id&gt;</code>, 'One chart and only the files it imports. Ids are on every chart page and in registry.json.'],
                  [<code key="k">{brand.namespace}/dashboard-&lt;slug&gt;</code>, 'A whole example dashboard with its sample data.'],
                  [<code key="k">{brand.namespace}/charts</code>, 'Every standalone chart at once.'],
                ]}
              />
            </div>
            <Callout>
              Requires <b>Tailwind CSS v4</b> (what <Code>shadcn init</Code> sets up today). Installing a second chart skips the
              files you already have, so charts that share helpers never overwrite each other. The full index lives at{' '}
              <a className="font-mono text-[13px] text-[#121316] underline decoration-black/20 underline-offset-4" href="/r/registry.json">/r/registry.json</a>.
            </Callout>
          </Section>

          <Section id="dashboards" title="Dashboards">
            <P>
              The twelve dashboards are complete examples built from the charts: layout, navigation, sample data and all. Install one
              as source, then swap its <Code>data.ts</Code> for your own. Through shadcn or your AI assistant:
            </P>
            <div className="mt-6 overflow-hidden rounded-[18px] bg-white ring-1 ring-black/[.07]">
              {dashboards.map((d) => (
                <DashboardRow key={d.slug} slug={d.slug} product={d.product} title={d.title} accent={d.accent} theme={d.theme} />
              ))}
            </div>
            <CodeBlock
              className="mt-6"
              title="app/dashboard/page.tsx"
              code={`import Halo from '@/components/klar/dashboards/halo'
import { ThemeScope } from '@/components/klar/ThemeScope'

export default function Page() {
  return (
    <ThemeScope theme="light" accent="#0ea5e9" className="h-screen">
      <Halo />
    </ThemeScope>
  )
}`}
            />
            <Callout>
              Dashboards fill their parent, so give the container a height (<Code>h-screen</Code> above). They are designed for
              1280–1600px and fold their side panels away on narrower frames.
            </Callout>
          </Section>

          <Section id="ai" title="AI tools (MCP)">
            <P>
              The MCP server gives Claude Code, Cursor, VS Code, Windsurf and other assistants a searchable catalogue of every chart
              and dashboard. Ask in plain language (“add a survival curve by treatment arm to the trial page”) and it picks the
              chart, installs it and maps your data to its props.
            </P>
            <CodeBlock className="mt-5" title="terminal" code={MCP} />
            <P className="mt-5">
              In Claude Code you can install the server and a Klar skill together as a plugin:
            </P>
            <CodeBlock className="mt-4" title="Claude Code" code={`/plugin install klar --marketplace klar-run/klar`} />
            <Link
              to="/mcp"
              className="group mt-6 inline-flex h-11 items-center gap-1.5 rounded-xl px-5 text-[14.5px] font-semibold text-white"
              style={{ background: INK }}
            >
              Setup for every tool, prompts and tools reference
              <ArrowUpRight size={15} className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </Section>

          <Section id="theming" title="Theming">
            <P>
              <Code>{'<ThemeScope>'}</Code> applies the tokens to everything inside it. Use one per chart, one per page, or one around
              your whole app.
            </P>
            <div className="mt-6">
              <Table
                head={['Prop', 'What it does']}
                rows={[
                  [<code key="k">theme</code>, <><code>'light'</code> (default) or <code>'dark'</code>. Follow your app’s mode by passing it through.</>],
                  [<code key="k">accent</code>, 'Any CSS colour. Single-series charts, highlights and focus rings use it. Defaults to the kit blue.'],
                  [<code key="k">surface</code>, 'Paints the scope with the theme’s panel colour. Handy for a dark chart on a light page.'],
                  [<code key="k">className</code>, 'Classes for the wrapper div, e.g. padding, radius or height.'],
                ]}
              />
            </div>
            <H3>Override a token</H3>
            <P>Tokens are plain CSS variables on the scope, so you can set any of them from your own CSS.</P>
            <CodeBlock
              className="mt-4"
              title="app.css"
              code={`.klar {
  --panel: #fffdf8;   /* chart background */
  --fg: #1c1917;      /* text */
  --border: #ece7df;  /* grid lines */
  --blue: #2563eb;    /* series colours: --blue --green --orange --violet --pink --teal … */
}
.klar.dark {
  --panel: #0c0a09;
}`}
            />
          </Section>

          <Section id="nextjs" title="Next.js and server rendering">
            <P>
              Every module in the package starts with <Code>'use client'</Code>, so you can import charts straight into a Server
              Component page. Charts measure their container on the client, so they render their final size after hydration.
            </P>
            <Callout>
              Copied with shadcn or MCP into an App Router project? Put <Code>'use client'</Code> at the top of the file that renders
              the chart or dashboard.
            </Callout>
          </Section>

          <Section id="export" title="Export and accessibility">
            <P>
              Charts are keyboard-navigable, announce their values to screen readers and come with a data-table view. The same
              helpers the atlas uses to download charts are exported for your own buttons.
            </P>
            <CodeBlock
              className="mt-5"
              title="Report.tsx"
              code={`import { exportChartPng, exportChartSvg, exportCsv } from '${brand.npm}'

exportChartSvg(ref.current!, 'revenue')            // vector, tokens inlined
exportChartPng(ref.current!, 'revenue', { scale: 2 })
exportCsv(rows, 'revenue')`}
            />
          </Section>

          <Section id="faq" title="FAQ">
            <div className="flex flex-col gap-2">
              <Faq q="Is it free for commercial use?">
                Yes. Everything (charts, dashboards, MCP server) is MIT licensed. Use it in client work and commercial products.
              </Faq>
              <Faq q="Does it depend on Recharts, D3 or another chart library?">
                No. Every chart is hand-written SVG in React. Runtime dependencies are clsx, tailwind-merge, lucide-react and the Inter
                font.
              </Faq>
              <Faq q="Will it change my existing theme or shadcn variables?">
                No. Tokens are scoped to the <Code>.klar</Code> element that <Code>{'<ThemeScope>'}</Code> renders. Outside it your
                variables keep their values.
              </Faq>
              <Faq q="The chart renders without colours">
                It is outside a <Code>{'<ThemeScope>'}</Code>, or the stylesheet isn’t loaded. Import <Code>{brand.npm}/styles.css</Code>{' '}
                (or <Code>tailwind.css</Code> after <Code>@import 'tailwindcss'</Code>) once.
              </Faq>
              <Faq q="My Tailwind project is on v3">
                Use <Code>{brand.npm}/styles.css</Code>. It is precompiled and doesn’t need Tailwind at all.
              </Faq>
              <Faq q="How do I report a bug or get in touch?">
                Open an issue on <a className="font-medium text-[#121316] underline decoration-black/20 underline-offset-4" href={`${brand.repo}/issues`}>GitHub</a>, or
                write to <a className="font-medium text-[#121316] underline decoration-black/20 underline-offset-4" href={`mailto:${brand.contact}`}>{brand.contact}</a>.
              </Faq>
              <Faq q="Which way should I pick to keep charts up to date?">
                npm: you get fixes with <Code>npm update</Code>. shadcn and MCP copy the source, which you own, so re-run the add
                command with <Code>--overwrite</Code> to take a new version.
              </Faq>
            </div>
          </Section>
        </main>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function QuickCard({ icon: Icon, title, note, cmd: raw, href }: { icon: typeof Package; title: string; note: string; cmd: string; href: string }) {
  const [pm] = usePm()
  const cmd = forPm(raw, pm)
  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-white/[.06] p-4 ring-1 ring-white/10">
      <a href={href} className="group flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-white/10">
          <Icon size={16} />
        </span>
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-[13px] text-white/45">{note}</span>
        <ArrowUpRight size={14} className="ml-auto text-white/35 transition-colors group-hover:text-white" />
      </a>
      <div className="mt-4 flex items-center gap-1 rounded-xl bg-black/25 py-1 pr-1 pl-3">
        <code className="scrollbar-none min-w-0 flex-1 overflow-x-auto font-mono text-[12px] whitespace-nowrap text-white/80">{cmd}</code>
        <CopyButton value={cmd} dark />
      </div>
    </div>
  )
}

function DashboardRow({ slug, product, title, accent, theme }: { slug: string; product: string; title: string; accent: string; theme: string }) {
  const [mode, setMode] = useState<'shadcn' | 'ai'>('shadcn')
  const [pm] = usePm()
  const value = mode === 'shadcn' ? forPm(shadcnAdd(`dashboard-${slug}`), pm) : `Use ${brand.name} to add the ${product} dashboard`
  return (
    <div className="grid items-center gap-3 border-b border-black/[.06] px-5 py-3.5 last:border-0 md:grid-cols-[230px_minmax(0,1fr)]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: accent }} />
        <div className="min-w-0">
          <Link to={`/d/${slug}`} className="font-medium hover:underline">
            {product}
          </Link>
          <div className="truncate text-[13px] text-black/45">
            {title} · {theme}
          </div>
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-1 rounded-xl bg-black/[.035] py-1 pr-1 pl-1 ring-1 ring-black/[.05]">
        <div className="flex shrink-0 gap-0.5 rounded-lg bg-black/[.05] p-0.5">
          {(['shadcn', 'ai'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn('h-6 rounded-md px-2 text-[11.5px] font-medium transition-colors', mode === m ? 'bg-white text-[#121316] shadow-sm' : 'text-black/45 hover:text-black/70')}
            >
              {m === 'shadcn' ? 'shadcn' : 'Ask AI'}
            </button>
          ))}
        </div>
        <code className="scrollbar-none min-w-0 flex-1 overflow-x-auto px-2 font-mono text-[12px] whitespace-nowrap text-black/70">{value}</code>
        <CopyButton value={value} />
      </div>
    </div>
  )
}
