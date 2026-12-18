import { useEffect } from 'react'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { dashboards } from '@/dashboards/registry'
import { brand } from '@/brand'
import { INK, PAPER } from '../landing/shared'
import { NAV_H, SiteNav } from '@/components/site/SiteNav'
import { Code, ConnectPanel, CopyButton, ProjectResult, PromptList, Session } from '../landing/UseWithAI'
import { Callout, Faq, P, Section, Toc } from './parts'

const sections = [
  ['overview', 'How it works'],
  ['connect', 'Connect your tool'],
  ['ask', 'Ask for a chart'],
  ['changes', 'What changes in your project'],
  ['tools', 'Tools reference'],
  ['skill', 'Use the skill instead'],
  ['requirements', 'Requirements'],
  ['troubleshooting', 'Troubleshooting'],
  ['remove', 'Update and remove'],
] as const

const QUICK = `claude mcp add --scope user ${brand.id} -- npx -y ${brand.mcpNpm}`

export default function Guide() {
  useEffect(() => {
    document.title = 'Use Klar from your AI tool — Klar'
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [])

  return (
    <div className="min-h-screen text-[#121316]" style={{ background: PAPER }}>
      <SiteNav current="ai" />
      {/* Header */}
      <header data-nav-tone="dark" className="text-white" style={{ background: INK, paddingTop: NAV_H }}>

        <div className="mx-auto max-w-[1320px] px-6 pt-16 pb-20 sm:pt-24">
          <Link to="/#use" className="inline-flex items-center gap-1.5 text-[13.5px] text-white/45 hover:text-white">
            <ArrowLeft size={14} /> Back to Klar
          </Link>
          <h1 className="mt-6 max-w-[900px] font-display text-[48px] leading-[0.95] font-semibold tracking-[-0.05em] text-balance sm:text-[80px]">
            Use Klar from your AI tool
          </h1>
          <p className="mt-6 max-w-[620px] text-[17px] leading-[1.6] text-white/60">
            Klar ships as an MCP server and an agent skill. Connect it once, then ask your coding assistant
            for a chart, or for one of the twelve example dashboards. It picks the right one, installs it into your
            project and wires it to your data. Prefer to do it yourself? See the{' '}
            <Link to="/docs" className="text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">npm and shadcn docs</Link>.
          </p>
          <div className="mt-10 flex max-w-[760px] items-center gap-3 rounded-2xl bg-white/[.06] p-2 pl-5 ring-1 ring-white/10">
            <span className="shrink-0 font-mono text-[13px] text-white/35">$</span>
            <code className="scrollbar-none min-w-0 flex-1 overflow-x-auto font-mono text-[13.5px] whitespace-nowrap text-white/90">{QUICK}</code>
            <CopyButton value={QUICK} dark />
          </div>
          <p className="mt-3 text-[13px] text-white/40">Claude Code, in one line. Other tools are below.</p>
          <div className="mt-12 flex gap-1.5">
            {dashboards.map((d) => (
              <span key={d.slug} className="h-1.5 flex-1 rounded-full" style={{ background: d.accent }} title={d.product} />
            ))}
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="mx-auto grid max-w-[1320px] gap-12 px-6 py-20 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
        <aside className="hidden lg:block">
          <Toc sections={sections} />
        </aside>

        <main className="flex max-w-[860px] flex-col gap-24">
          <Section id="overview" title="How it works">
            <P>
              The server runs on your machine and gives your assistant eleven tools. The main path is charts:
              list every chart, read one chart’s props and data shape, and install just that chart into the
              project you’re working on. Whole dashboards are there too, as examples built from the charts. You
              talk to your assistant as usual; it decides when to call the tools.
            </P>
            <div className="mt-8 grid gap-8 xl:grid-cols-[1fr_1fr]">
              <ol className="flex flex-col gap-5">
                {[
                  ['You ask', 'For example: “add a Kaplan–Meier chart of survival by arm to the trial page”.'],
                  ['It chooses', 'Calls list_charts to see every chart with its tags, then get_chart for the props, data types and a usage example.'],
                  ['It installs', 'Calls install_chart, which writes that chart and only the files it imports into src/klar/.'],
                  ['It wires up', 'Adds missing packages and the CSS import, renders the chart inside ThemeScope and maps your data to its props.'],
                  ['It checks', 'Runs your build and fixes anything that breaks.'],
                ].map(([t, d], i) => (
                  <li key={t} className="flex gap-4">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#121316] font-display text-[13px] font-semibold text-white">{i + 1}</span>
                    <div>
                      <div className="text-[16px] font-semibold">{t}</div>
                      <div className="mt-0.5 text-[14.5px] leading-relaxed text-black/55">{d}</div>
                    </div>
                  </li>
                ))}
              </ol>
              <Session />
            </div>
          </Section>

          <Section id="connect" title="Connect your tool">
            <P>
              Choose your coding tool and add Klar to its MCP configuration. Use <b>From npm</b> once the package is
              published, or <b>From source</b> to run it from a checkout of this repository.
            </P>
            <div className="mt-6">
              <ConnectPanel />
            </div>
            <Callout>
              Running from source: <Code>cd packages/folio-mcp && npm install</Code>, then point the config at the
              absolute path of <Code>server.mjs</Code>. Restart or reload your tool after editing its config.
            </Callout>
          </Section>

          <Section id="ask" title="Ask for a chart">
            <P>
              Plain language works. Say what you want to show (“a funnel of signup steps”, “daily prices with
              volume”) or name a chart, and the assistant picks from the list. You can also ask for a whole
              dashboard by name.
            </P>
            <div className="mt-6 overflow-hidden rounded-[18px] bg-white ring-1 ring-black/[.07]">
              {[
                ['“Use Klar to add a Kaplan–Meier chart to this page.”', 'list_charts({ query: "kaplan meier" }) → get_chart → install_chart'],
                ['“List Klar charts tagged funnel.”', 'list_charts({ tag: "funnel" })'],
                ['“Which Klar chart fits revenue by plan over time? Add it to /analytics.”', 'list_charts() → get_chart → install_chart'],
                ['“Add just the lane map from the freight dashboard.”', 'search({ query: "freight" }) → get_dashboard → install_chart'],
                ['“Add the Sentinel dashboard on /health.”', 'get_dashboard → install_dashboards'],
              ].map(([ask, calls]) => (
                <div key={ask} className="grid gap-1.5 border-b border-black/[.06] px-5 py-4 last:border-0">
                  <div className="text-[14.5px] leading-relaxed text-black/75">{ask}</div>
                  <div className="font-mono text-[12px] text-black/45">{calls}</div>
                </div>
              ))}
            </div>
            <P className="mt-8">More to try:</P>
            <div className="mt-6">
              <PromptList />
            </div>
            <P className="mt-6">
              In clients that support MCP prompts you can also start from <Code>add_chart</Code> (in Claude Code,
              type <Code>/</Code> and pick <Code>klar:add_chart</Code>): say what the chart should show and it
              walks the assistant through choosing, installing and wiring one. <Code>replicate_dashboard</Code>{' '}
              does the same for a whole dashboard; it takes a slug or name and, optionally, what to adapt it to.
            </P>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {dashboards.map((d) => (
                <span key={d.slug} className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 font-mono text-[12.5px] ring-1 ring-black/[.07]">
                  <span className="size-2 rounded-full" style={{ background: d.accent }} />
                  {d.slug}
                </span>
              ))}
            </div>
          </Section>

          <Section id="changes" title="What changes in your project">
            <P>
              Everything lands in one folder (default <Code>src/klar/</Code>). A single chart brings only the files
              it imports, plus <Code>klar.css</Code> and <Code>ThemeScope</Code>; a dashboard brings the whole kit.
              Imports are rewritten to relative paths, so no path alias is needed, and existing files are never
              overwritten unless you ask.
            </P>
            <div className="mt-6">
              <ProjectResult />
            </div>
          </Section>

          <Section id="tools" title="Tools reference">
            <P>
              You rarely call these yourself, but it helps to know what your assistant can do. Only{' '}
              <Code>install_chart</Code> and <Code>install_dashboards</Code> write files, and only inside the folder you name.
            </P>
            <div className="mt-6 overflow-hidden rounded-[18px] bg-white ring-1 ring-black/[.07]">
              {[
                ['list_charts', 'query, tag, kind, collection, standalone_only, limit (all optional)', 'Every chart on one line: id, name, collection, kind and tags. No arguments lists them all; query is a fuzzy search.'],
                ['get_chart', 'id', 'One chart in full: its props and data types from the source, a usage example, the files and packages it needs, and whether it stands alone.'],
                ['install_chart', 'project_dir, ids, target_dir, overwrite, dry_run', 'Copies the chosen charts and only the files they import, then reports packages to add, the CSS import and an import and usage line per chart.'],
                ['list_chart_tags', '—', 'Every tag, kind and collection with the number of charts in each.'],
                ['search', 'query, limit', 'One search across charts and dashboards, ranked together.'],
                ['list_dashboards', 'query, category (optional)', 'The example dashboards with purpose, theme, signature charts and the ids of the charts inside.'],
                ['get_dashboard', 'slug or name, preview: default | light | dark | both | none', 'Files, charts and preview screenshots of one dashboard.'],
                ['install_dashboards', 'project_dir, dashboards, target_dir, include_kit, overwrite, dry_run', 'Copies the kit and whole dashboards into your project and reports the next steps.'],
                ['list_components', '—', 'Kit modules (shell, UI, charts, lib) and what each exports.'],
                ['read_file', 'path', 'Source of any kit or dashboard file, e.g. components/charts/finance/Candlestick.tsx.'],
                ['get_guide', 'topic: charts | setup | design', 'The chart workflow, setup and wiring, or how to adapt a dashboard to your product.'],
              ].map(([name, args, desc]) => (
                <div key={name} className="grid gap-2 border-b border-black/[.06] px-5 py-4 last:border-0 sm:grid-cols-[190px_1fr]">
                  <div className="font-mono text-[13.5px] font-medium">{name}</div>
                  <div>
                    <div className="text-[14.5px] leading-relaxed text-black/70">{desc}</div>
                    <div className="mt-1 font-mono text-[12px] text-black/40">{args}</div>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section id="skill" title="Use the skill instead">
            <P>
              If your tool supports agent skills, you can skip the server. The skill carries the same catalogue,
              previews, guides and installer, and your assistant runs the installer as a script.
            </P>
            <ol className="mt-6 flex flex-col gap-3 text-[15px] leading-relaxed text-black/70">
              <li>
                <b className="text-[#121316]">Claude Code:</b> copy <Code>packages/folio-skill/klar</Code> into{' '}
                <Code>~/.claude/skills/</Code> (all projects) or <Code>.claude/skills/</Code> (one project).
              </li>
              <li>
                <b className="text-[#121316]">Claude apps:</b> upload <Code>dist-packages/klar-skill.zip</Code> as a skill.
              </li>
              <li>
                <b className="text-[#121316]">Then:</b> ask the same way. The skill loads when you mention Klar or ask for
                a chart or a premium dashboard, and installs single charts with <Code>install.mjs --charts</Code>.
              </li>
            </ol>
          </Section>

          <Section id="requirements" title="Requirements">
            <div className="overflow-hidden rounded-[18px] bg-white ring-1 ring-black/[.07]">
              {[
                ['Node.js', '18 or later, to run the server'],
                ['React', '19 recommended; 18.3 usually works'],
                ['Tailwind CSS', 'v4. The kit uses @theme, @utility and @custom-variant'],
                ['Packages it adds', 'lucide-react, clsx, tailwind-merge, @fontsource-variable/inter'],
                ['Chart library', 'None. Every chart is hand-written SVG'],
                ['Network', 'None. The server only reads its own files and writes into your project'],
              ].map(([k, v]) => (
                <div key={k} className="grid gap-1 border-b border-black/[.06] px-5 py-3.5 last:border-0 sm:grid-cols-[190px_1fr]">
                  <div className="text-[14.5px] font-medium">{k}</div>
                  <div className="text-[14.5px] text-black/60">{v}</div>
                </div>
              ))}
            </div>
          </Section>

          <Section id="troubleshooting" title="Troubleshooting">
            <div className="flex flex-col gap-2">
              <Faq q="The server doesn’t show up, or shows as failed">
                Run the command from your config in a terminal. It should start and wait silently; any error
                appears there. Desktop apps may not see your shell’s <Code>PATH</Code>, so use the absolute path from{' '}
                <Code>which node</Code>. On Windows, wrap npx: <Code>"command": "cmd", "args": ["/c", "npx", "-y", "klar-mcp"]</Code>.
                Restart the tool after editing its config.
              </Faq>
              <Faq q="The dashboard renders without styles">
                Import <Code>klar.css</Code> after <Code>@import 'tailwindcss';</Code> in the stylesheet your app loads, and
                render the dashboard inside <Code>{'<ThemeScope>'}</Code>. A Tailwind v3 project needs upgrading to v4
                first. If <Code>src/klar</Code> is git-ignored, add <Code>@source './klar';</Code>.
              </Faq>
              <Faq q="The layout looks cramped or side panels are missing">
                A dashboard fills its parent, so give the container a height such as <Code>h-screen</Code>. Dashboards
                are designed for 1280–1600px and hide side panels on narrower frames.
              </Faq>
              <Faq q="It fails in Next.js">
                Dashboards use React state, so render them from a client component: put <Code>'use client'</Code> at the
                top of the page or component file.
              </Faq>
              <Faq q="It said it skipped existing files">
                Klar is already installed there. Ask your assistant to reinstall with <Code>overwrite: true</Code>; this
                replaces local edits to those files.
              </Faq>
              <Faq q="Will it change my existing theme?">
                No. Klar’s tokens are scoped to <Code>.klar</Code>, which <Code>{'<ThemeScope>'}</Code> adds. Your
                Tailwind or shadcn/ui variables keep their values everywhere else.
              </Faq>
            </div>
          </Section>

          <Section id="remove" title="Update and remove">
            <ul className="flex flex-col gap-3 text-[15px] leading-relaxed text-black/70">
              <li>
                <b className="text-[#121316]">Update:</b> with npx, the latest published version runs automatically. From
                source, pull the repository and run <Code>npm run build:packages</Code>, then reinstall a dashboard with{' '}
                <Code>overwrite: true</Code> if you want its new version.
              </li>
              <li>
                <b className="text-[#121316]">Remove from a project:</b> delete <Code>src/klar/</Code> and the{' '}
                <Code>klar.css</Code> import.
              </li>
              <li>
                <b className="text-[#121316]">Remove the server:</b> <Code>claude mcp remove klar</Code>, or delete the{' '}
                <Code>klar</Code> entry from your tool’s MCP config.
              </li>
            </ul>
          </Section>

          <div className="rounded-[24px] p-8 text-white sm:p-10" style={{ background: INK }}>
            <h2 className="font-display text-[34px] leading-tight font-semibold tracking-[-0.04em] sm:text-[44px]">See what you’ll be installing</h2>
            <p className="mt-3 max-w-[520px] text-[16px] leading-relaxed text-white/55">
              Every chart on its own, or the twelve example dashboards built from them.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/dashboards" className="inline-flex h-11 items-center rounded-xl bg-white px-5 text-[14.5px] font-semibold text-[#121316]">
                Browse dashboards
              </Link>
              <Link to="/charts" className="inline-flex h-11 items-center rounded-xl px-5 text-[14.5px] font-semibold text-white ring-1 ring-white/20 hover:bg-white/10">
                Open the chart atlas
              </Link>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
