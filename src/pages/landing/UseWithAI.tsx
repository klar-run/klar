import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Check, Copy, FileCode2, Folder, LayoutDashboard, Sparkles, Wrench } from 'lucide-react'
import { cn } from '@/lib/cn'
import { hasPlate, plate, to, useCatalog } from './data'
import { INK } from './shared'
import { GlassHead, Wash } from './glass'

type Source = 'npm' | 'local'

const NPM = { command: 'npx', args: ['-y', 'klar-mcp'] }
const LOCAL = { command: 'node', args: ['/path/to/klar/packages/folio-mcp/server.mjs'] }

const json = (o: unknown) => JSON.stringify(o, null, 2)

interface Client {
  id: string
  name: string
  where: string
  lang: 'bash' | 'json' | 'toml'
  code: (s: Source) => string
  after: string
}

export const clients: Client[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    where: 'Terminal',
    lang: 'bash',
    code: (s) =>
      s === 'npm'
        ? 'claude mcp add --scope user klar -- npx -y klar-mcp'
        : 'claude mcp add --scope user klar -- node /path/to/klar/packages/folio-mcp/server.mjs',
    after: 'Check with `claude mcp list` or `/mcp`: klar should show as connected.',
  },
  {
    id: 'cursor',
    name: 'Cursor',
    where: '.cursor/mcp.json',
    lang: 'json',
    code: (s) => json({ mcpServers: { klar: s === 'npm' ? NPM : LOCAL } }),
    after: 'Enable klar under Cursor Settings → MCP, then ask in the Agent chat.',
  },
  {
    id: 'vscode',
    name: 'VS Code',
    where: '.vscode/mcp.json',
    lang: 'json',
    code: (s) => json({ servers: { klar: { type: 'stdio', ...(s === 'npm' ? NPM : LOCAL) } } }),
    after: 'Click Start above the entry, then pick the Klar tools in Copilot’s Agent mode.',
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    where: '~/.codeium/windsurf/mcp_config.json',
    lang: 'json',
    code: (s) => json({ mcpServers: { klar: s === 'npm' ? NPM : LOCAL } }),
    after: 'Refresh the MCP list in Cascade.',
  },
  {
    id: 'claude-desktop',
    name: 'Claude Desktop',
    where: 'claude_desktop_config.json',
    lang: 'json',
    code: (s) => json({ mcpServers: { klar: s === 'npm' ? NPM : LOCAL } }),
    after: 'Restart Claude Desktop, and include your project’s absolute path when you ask.',
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    where: '~/.codex/config.toml',
    lang: 'toml',
    code: (s) => {
      const c = s === 'npm' ? NPM : LOCAL
      return `[mcp_servers.klar]\ncommand = "${c.command}"\nargs = [${c.args.map((a) => `"${a}"`).join(', ')}]`
    },
    after: 'Start a new Codex session; the Klar tools load automatically.',
  },
  {
    id: 'skill',
    name: 'Agent skill',
    where: 'Terminal',
    lang: 'bash',
    code: () =>
      '# Copy the skill folder where your tool looks for skills\ncp -r packages/folio-skill/klar ~/.claude/skills/\n\n# or upload dist-packages/klar-skill.zip in Claude',
    after: 'Prefer skills over MCP? Same catalogue, previews and installer, no server to run.',
  },
]


/** Chart-first prompts, the way most people use Klar now. */
export const chartPrompts = [
  'Use Klar to add a Kaplan–Meier chart to this page.',
  'List Klar charts tagged funnel.',
  'Install Klar’s Candlestick and feed it our /api/prices data.',
  'Which Klar chart shows a CPU profile? Show me a preview.',
]

/** The MCP server's tools, charts first; `true` marks the dashboard and kit tools. */
export const chartTools: [string, string, boolean?][] = [
  ['list_charts', 'Every chart with its tags, or a filtered, fuzzy-searched list'],
  ['get_chart', 'One chart’s props, data types, usage example and files'],
  ['install_chart', 'Copies the chosen charts, and only what they import, into your project'],
  ['list_chart_tags', 'The tags, kinds and collections you can filter by'],
  ['search', 'Charts and dashboards together, ranked'],
  ['list_dashboards', 'The example dashboards, their purpose and the charts inside', true],
  ['get_dashboard', 'Files, charts and preview screenshots of one dashboard', true],
  ['install_dashboards', 'Copies the kit and whole dashboards into your project', true],
  ['list_components', 'Every shell, UI and chart module with its exports', true],
  ['read_file', 'The source of any part, to study or adapt', true],
  ['get_guide', 'The chart workflow, setup steps, or how to adapt the design'],
]

export const tools: [string, string][] = chartTools.map(([n, d]) => [n, d])

export function UseWithAI() {
  const { counts } = useCatalog()
  return (
    <section id="use" className="relative mx-auto max-w-[1320px] scroll-mt-20 px-6 pt-28 sm:pt-36">
      <Wash className="top-0 left-[30%] h-[620px] w-[900px]" />
      <GlassHead title="Ask for a chart. It lands in your code.">
        Connect Klar to your coding assistant once. Then ask in plain words: it searches the {counts.charts} charts,
        looks at a preview, and installs just the one you chose, with only the kit parts it needs.
      </GlassHead>

      <div className="mt-16 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
        <ol className="flex flex-col gap-14">
          <Step n={1} title="Connect the server" text="Pick your tool and add Klar to its MCP configuration.">
            <ConnectPanel />
          </Step>

          <Step n={2} title="Ask for a chart" text="Name it, describe it, or ask by tag. A few to start from:">
            <PromptList items={chartPrompts} />
          </Step>

          <Step n={3} title="One chart, not a framework" text="Copied with relative imports. Nothing is overwritten unless you ask.">
            <ChartResult />
          </Step>
        </ol>

        <div className="lg:pt-1">
          <div className="sticky top-24">
            <ChartSession />
          </div>
        </div>
      </div>

      <div className="mt-20">
        <h3 className="font-display text-[26px] font-medium tracking-[-0.03em]">What the server can do</h3>
        <div className="mt-6 grid gap-px overflow-hidden rounded-[24px] bg-[#121316]/[.06] shadow-[0_30px_70px_-45px_rgba(40,40,110,.4)] ring-1 ring-[#121316]/[.06] sm:grid-cols-2 lg:grid-cols-3">
          {chartTools.map(([name, desc, dash]) => (
            <div key={name} className="bg-white/80 p-6 backdrop-blur">
              <div className="flex items-center gap-2 font-mono text-[13.5px] font-medium text-[#121316]">
                {dash ? <LayoutDashboard size={14} className="text-black/35" /> : <Wrench size={14} className="text-black/35" />}
                {name}
              </div>
              <p className="mt-2 text-[14px] leading-relaxed text-black/55">{desc}</p>
            </div>
          ))}
          <div className="bg-[#eeeefa]/90 p-6">
            <div className="flex items-center gap-2 font-mono text-[13.5px] font-medium text-[#121316]">
              <Sparkles size={14} className="text-black/35" />
              Prompts
            </div>
            <p className="mt-2 font-mono text-[12.5px] leading-[1.8] text-black/55">
              add_chart(show, id?)
              <br />
              replicate_dashboard(slug, adapt_to?)
            </p>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Link
            to={to.guide}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-[#121316] pr-4 pl-6 text-[15px] font-medium text-white shadow-[0_12px_30px_-12px_rgba(18,19,22,.6)] transition-transform hover:-translate-y-px"
          >
            Read the full setup guide
            <ArrowUpRight size={16} />
          </Link>
          <span className="text-[14px] text-black/45">Every client, the skill, requirements and troubleshooting.</span>
        </div>
      </div>
    </section>
  )
}

/** What one installed chart looks like in a project. */
export function ChartResult() {
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 font-mono text-[12.5px] leading-[1.9] text-black/70 ring-1 ring-black/[.07]">
          <Tree icon="folder" label="src/klar/" />
          <Tree depth={1} label="klar.css" note="tokens, scoped" />
          <Tree depth={1} label="index.ts" note="exports" />
          <Tree depth={1} icon="folder" label="charts/science/" />
          <Tree depth={2} label="KaplanMeier.tsx" />
          <Tree depth={2} label="parts.tsx" note="shared" />
          <Tree depth={1} icon="folder" label="lib/" note="useMeasure, cn" />
        </div>
        <div className="rounded-2xl p-5 font-mono text-[12.5px] leading-[1.75] text-white/80" style={{ background: INK }}>
          <span className="text-[#c792ea]">import</span> {'{ ThemeScope, KaplanMeier }'}
          {'\n'}
          {'  '}
          <span className="text-[#c792ea]">from</span> <span className="text-[#a5e07a]">'./klar'</span>
          {'\n\n'}
          <span className="text-[#7aa2ff]">{'<ThemeScope'}</span> <span className="text-[#c792ea]">theme</span>=<span className="text-[#a5e07a]">"light"</span>
          <span className="text-[#7aa2ff]">{'>'}</span>
          {'\n  '}
          <span className="text-[#7aa2ff]">{'<KaplanMeier'}</span> <span className="text-[#c792ea]">arms</span>={'{arms}'} <span className="text-[#7aa2ff]">{'/>'}</span>
          {'\n'}
          <span className="text-[#7aa2ff]">{'</ThemeScope>'}</span>
        </div>
      </div>
      <p className="mt-3 text-[14px] leading-relaxed text-black/55">
        Klar’s tokens only apply inside <Code>{'<ThemeScope>'}</Code>, so your Tailwind or shadcn/ui theme stays as it
        is. Want a whole screen instead? The twelve <Link to={to.dashboards} className="underline decoration-black/20 underline-offset-2 hover:decoration-black">example dashboards</Link> install the same way.
      </p>
    </div>
  )
}

/** A static picture of one assistant session, chart-first. */
export function ChartSession() {
  const preview = hasPlate('sci-kaplan-meier') ? plate('sci-kaplan-meier', 'dark', '-sm') : null
  return (
    <figure className="overflow-hidden rounded-[22px] text-white shadow-[0_40px_90px_-40px_rgba(20,20,30,.55)] ring-1 ring-black/10" style={{ background: INK }}>
      <div className="flex items-center gap-2 border-b border-white/10 px-5 py-3.5">
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="ml-2 text-[12.5px] text-white/40">your coding assistant</span>
      </div>
      <div className="flex flex-col gap-4 p-5 text-[13.5px] leading-relaxed">
        <div className="self-end rounded-2xl rounded-br-md bg-white/10 px-4 py-2.5 text-white/90">
          Use Klar to add a Kaplan–Meier chart to the trial results page.
        </div>

        <ToolCall name="list_charts" args='{ "query": "kaplan meier" }'>
          <div className="mt-2 font-mono text-[12px] leading-[1.7] [overflow-wrap:anywhere] text-white/55">
            sci-kaplan-meier · Kaplan–Meier survival · science
            <br />
            sci-forest-plot · Forest plot · science
          </div>
        </ToolCall>

        <ToolCall name="get_chart" args='{ "id": "sci-kaplan-meier" }'>
          {preview && (
            <div className="mt-2.5 overflow-hidden rounded-lg ring-1 ring-white/10" style={{ aspectRatio: '1.6' }}>
              <img src={preview} alt="Kaplan–Meier preview returned by the tool" loading="lazy" decoding="async" className="block w-full" />
            </div>
          )}
        </ToolCall>

        <ToolCall name="install_chart" args='{ "project_dir": "~/trial-app", "ids": ["sci-kaplan-meier"] }'>
          <div className="mt-2 font-mono text-[12px] leading-[1.7] [overflow-wrap:anywhere] text-white/55">
            Wrote 9 files to src/klar · skipped 0
            <br />
            import {'{ ThemeScope, KaplanMeier }'} from './klar'
          </div>
        </ToolCall>

        <div className="flex flex-col gap-1.5 text-white/75">
          <Done>Installed clsx and tailwind-merge</Done>
          <Done>Mapped your patients table to arms and subjects</Done>
          <Done>Added &lt;KaplanMeier /&gt; to app/trials/[id]/page.tsx</Done>
        </div>

        <div className="rounded-2xl rounded-bl-md bg-white/[.04] px-4 py-3 text-white/80 ring-1 ring-white/10">
          The survival chart is live on the trial page with 95% bands and an at-risk table. Want the forest plot for the
          subgroups next to it?
        </div>
      </div>
    </figure>
  )
}

/** Tool picker + config snippet with copy, for every supported client. */
export function ConnectPanel({ initial = clients[0].id }: { initial?: string }) {
  const [clientId, setClientId] = useState(initial)
  const [source, setSource] = useState<Source>('npm')
  const client = clients.find((c) => c.id === clientId)!
  return (
    <div>
    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Coding tool">
      {clients.map((c) => (
        <button
          key={c.id}
          role="tab"
          aria-selected={c.id === clientId}
          onClick={() => setClientId(c.id)}
          className={cn(
            'h-9 rounded-full px-3.5 text-[13.5px] font-medium transition-colors',
            c.id === clientId ? 'bg-[#121316] text-white' : 'bg-black/[.05] text-black/55 hover:bg-black/[.08] hover:text-black',
          )}
        >
          {c.name}
        </button>
      ))}
    </div>

    <div className="mt-4 overflow-hidden rounded-[18px] ring-1 ring-black/10" style={{ background: INK }}>
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <span className="flex min-w-0 items-center gap-2 font-mono text-[12.5px] text-white/50">
          <FileCode2 size={14} className="shrink-0" />
          <span className="truncate">{client.where}</span>
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {client.id !== 'skill' && (
            <div className="flex rounded-lg bg-white/[.06] p-0.5 text-[12px]">
              {(['npm', 'local'] as Source[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setSource(s)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    source === s ? 'bg-white/15 text-white' : 'text-white/45 hover:text-white/80',
                  )}
                >
                  {s === 'npm' ? 'From npm' : 'From source'}
                </button>
              ))}
            </div>
          )}
          <CopyButton value={client.code(source)} dark />
        </div>
      </div>
      <pre className="scroll-thin overflow-x-auto px-5 py-5 font-mono text-[13px] leading-[1.75] text-white/85">
        <code>{tint(client.code(source), client.lang)}</code>
      </pre>
    </div>
    <p className="mt-3 text-[14px] leading-relaxed text-black/55">{inlineCode(client.after)}</p>
    {source === 'local' && client.id !== 'skill' && (
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-black/45">
        From source: run <Code>npm install</Code> in <Code>packages/folio-mcp</Code> first, and replace the
        path with your checkout’s absolute path.
      </p>
    )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Step({ n, title, text, children }: { n: number; title: string; text: string; children: ReactNode }) {
  return (
    <li>
      <div className="flex items-baseline gap-4">
        <span className="font-display text-[15px] font-semibold text-black/30 tabular-nums">{n}</span>
        <div>
          <h3 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.03em] text-[#121316]">{title}</h3>
          <p className="mt-1 text-[15px] text-black/55">{text}</p>
        </div>
      </div>
      <div className="mt-5 sm:pl-[30px]">{children}</div>
    </li>
  )
}

export function PromptList({ items = chartPrompts }: { items?: string[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((p) => (
        <li key={p} className="group flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-black/[.07]">
          <span className="flex min-w-0 items-center gap-3 text-[14.5px] text-[#121316]">
            <Sparkles size={15} className="shrink-0 text-black/35" />
            {p}
          </span>
          <CopyButton value={p} />
        </li>
      ))}
    </ul>
  )
}

/** The guide shows the same chart-first result as the landing. */
export const ProjectResult = ChartResult

export function ToolsGrid({ className }: { className?: string }) {
  return (
  <div className={cn('grid gap-px overflow-hidden rounded-[20px] bg-black/[.07] ring-1 ring-black/[.07] sm:grid-cols-2 lg:grid-cols-3', className)}>
    {tools.map(([name, desc]) => (
      <div key={name} className="bg-[#f7f7f8] p-6">
        <div className="flex items-center gap-2 font-mono text-[13.5px] font-medium text-[#121316]">
          <Wrench size={14} className="text-black/35" />
          {name}
        </div>
        <p className="mt-2 text-[14px] leading-relaxed text-black/55">{desc}</p>
      </div>
    ))}
  </div>
  )
}

/** The guide shows the same chart-first session as the landing. */
export const Session = ChartSession

function ToolCall({ name, args, children }: { name: string; args: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-white/[.04] px-4 py-3 ring-1 ring-white/10">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12.5px]">
        <span className="rounded-md bg-[#12c29a]/15 px-1.5 py-0.5 text-[#5be3c0]">klar</span>
        <span className="text-white">{name}</span>
        <span className="truncate text-white/40">{args}</span>
      </div>
      {children}
    </div>
  )
}

function Done({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-4 shrink-0 place-items-center rounded-full bg-[#12c29a]/20 text-[#5be3c0]">
        <Check size={11} strokeWidth={3} />
      </span>
      {children}
    </span>
  )
}

function Tree({ label, note, depth = 0, icon }: { label: string; note?: string; depth?: number; icon?: 'folder' }) {
  return (
    <div className="flex items-center gap-2" style={{ paddingLeft: depth * 18 }}>
      {icon === 'folder' ? <Folder size={13} className="shrink-0 text-black/40" /> : <span className="w-[13px] shrink-0 text-center text-black/25">·</span>}
      <span className="text-[#121316]">{label}</span>
      {note && <span className="text-black/35">{note}</span>}
    </div>
  )
}

export function CopyButton({ value, dark }: { value: string; dark?: boolean }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      aria-label={done ? 'Copied' : 'Copy to clipboard'}
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        })
      }}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors',
        dark ? 'text-white/60 hover:bg-white/10 hover:text-white' : 'text-black/45 hover:bg-black/[.05] hover:text-black',
      )}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded-md bg-black/[.06] px-1.5 py-0.5 font-mono text-[0.9em] text-[#121316]">{children}</code>
}

/** Renders `backtick` spans in a sentence as inline code. */
function inlineCode(s: string) {
  return s.split(/(`[^`]+`)/).map((part, i) => (part.startsWith('`') ? <Code key={i}>{part.slice(1, -1)}</Code> : part))
}

/** Light syntax tint for bash, JSON and TOML snippets. */
function tint(code: string, lang: Client['lang']) {
  const re =
    lang === 'bash'
      ? /(#[^\n]*)|((?<![\w-])(?:claude|npx|node|cp)(?![\w-]))|((?<=\s)--?[a-z][a-z-]*|(?<=\s)--(?=\s))/g
      : /("[^"]*")(?=\s*:)|("[^"]*")|(\b\d+\b|\[mcp_servers\.klar\])/g
  const out: ReactNode[] = []
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(code.slice(last, m.index))
    const color =
      lang === 'bash'
        ? m[1] ? 'rgba(255,255,255,.35)' : m[2] ? '#7aa2ff' : '#c792ea'
        : m[1] ? '#7aa2ff' : m[2] ? '#a5e07a' : '#ffb86b'
    out.push(
      <span key={k++} style={{ color }}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  out.push(code.slice(last))
  return out
}
