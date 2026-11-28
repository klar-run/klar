/**
 * The MCP server end to end: a real client over stdio calls every tool.
 * Needs the server's own dependencies (`cd packages/folio-mcp && npm install`); skipped otherwise.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const MCP = resolve('packages/folio-mcp')
const SDK = join(MCP, 'node_modules/@modelcontextprotocol/sdk/dist/esm/client')
const hasSdk = existsSync(join(SDK, 'index.js'))

type Result = { content: { type: string; text?: string; mimeType?: string }[]; isError?: boolean }
let client: { callTool: (a: unknown) => Promise<Result>; listTools: () => Promise<{ tools: { name: string; description: string }[] }>; listPrompts: () => Promise<{ prompts: { name: string }[] }>; getPrompt: (a: unknown) => Promise<{ messages: { content: { text: string } }[] }>; getInstructions: () => string; close: () => Promise<void> }
let app: string
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = await client.callTool({ name, arguments: args })
  return { text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), error: !!r.isError, content: r.content }
}

describe.skipIf(!hasSdk)('MCP server', () => {
  beforeAll(async () => {
    const { Client } = await import(/* @vite-ignore */ pathToFileURL(join(SDK, 'index.js')).href)
    const { StdioClientTransport } = await import(/* @vite-ignore */ pathToFileURL(join(SDK, 'stdio.js')).href)
    client = new Client({ name: 'folio-tests', version: '0' })
    await (client as unknown as { connect: (t: unknown) => Promise<void> }).connect(new StdioClientTransport({ command: process.execPath, args: [join(MCP, 'server.mjs')] }))
    app = mkdtempSync(join(tmpdir(), 'folio-mcp-'))
    writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', dependencies: { react: '19', 'react-dom': '19' } }))
  })
  afterAll(async () => {
    await client?.close()
    if (app) rmSync(app, { recursive: true, force: true })
  })

  it('leads with charts: instructions, tool order and prompts', async () => {
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name)).toEqual(['list_charts', 'get_chart', 'install_chart', 'list_chart_tags', 'search', 'list_dashboards', 'get_dashboard', 'install_dashboards', 'list_components', 'read_file', 'get_guide'])
    const ins = client.getInstructions()
    expect(ins.indexOf('list_charts')).toBeGreaterThan(-1)
    expect(ins.indexOf('list_charts')).toBeLessThan(ins.indexOf('list_dashboards'))
    expect((await client.listPrompts()).prompts.map((p) => p.name)).toEqual(['add_chart', 'replicate_dashboard'])
  })

  it('list_charts: everything in one scannable answer, and filters', async () => {
    const manifest = JSON.parse(readFileSync(join(MCP, 'kit/charts.json'), 'utf8'))
    const all = await call('list_charts')
    expect(all.text.length).toBeLessThan(20000)
    for (const c of manifest.charts) expect(all.text, c.id).toContain(`\n${c.id} · `)
    const km = await call('list_charts', { query: 'kaplan meier' })
    expect(km.text).toContain('sci-kaplan-meier · ')
    const fin = await call('list_charts', { collection: 'finance', limit: 2 })
    expect(fin.text.match(/ · finance · /g)).toHaveLength(2)
    expect((await call('list_charts', { tag: 'sankey', standalone_only: true })).text).not.toContain('(bespoke)')
    expect((await call('list_charts', { query: 'qqqqzzzz' })).text).toMatch(/^No charts match/)
  })

  it('get_chart: props, data types, usage, files; did-you-mean when unknown', async () => {
    const c = await call('get_chart', { id: 'candlestick' })
    expect(c.error).toBe(false)
    for (const part of ['(fin-candlestick)', '## Props', 'data: Candle[]', '## Data types', '## Usage', '<Candlestick', '## Files it needs', 'Standalone', 'install_chart(']) expect(c.text).toContain(part)
    const b = await call('get_chart', { id: 'spend-sankey' })
    expect(b.text).toContain('bespoke chart of the Halo dashboard')
    const miss = await call('get_chart', { id: 'heat' })
    expect(miss.error).toBe(true)
    expect(miss.text).toContain('Did you mean')
  })

  it('install_chart: dry run, real install, repeat, unknown id', async () => {
    const dry = await call('install_chart', { project_dir: app, ids: ['candlestick'], dry_run: true })
    expect(dry.text).toMatch(/^\[dry run\] Installed 1 chart/)
    expect(existsSync(join(app, 'src'))).toBe(false)
    const r = await call('install_chart', { project_dir: app, ids: ['candlestick', 'kaplan-meier', 'spend-sankey'] })
    expect(r.error).toBe(false)
    expect(r.text).toContain('Installed 3 charts')
    expect(r.text).toContain('npm install')
    expect(r.text).toContain('tailwindcss@')
    expect(r.text).toContain(`@import 'tailwindcss';`)
    expect(r.text).toContain(`import { ThemeScope, Candlestick } from './klar'`)
    expect(r.text).toContain('<KaplanMeier')
    expect(r.text).toContain('bespoke chart of the Halo dashboard')
    expect(existsSync(join(app, 'src/klar/components/charts/finance/Candlestick.tsx'))).toBe(true)
    expect(existsSync(join(app, 'src/klar/components/shell'))).toBe(false)
    expect(readFileSync(join(app, 'src/klar/index.ts'), 'utf8')).toMatch(/export \{ KaplanMeier \} from/)
    const again = await call('install_chart', { project_dir: app, ids: ['candlestick'] })
    expect(again.text).toContain('Wrote 0 files')
    const bad = await call('install_chart', { project_dir: app, ids: ['nope-zzz'] })
    expect(bad.error).toBe(true)
    expect(bad.text).toContain('Unknown chart(s)')
    expect((await call('install_chart', { project_dir: join(app, 'missing'), ids: ['candlestick'] })).error).toBe(true)
  })

  it('list_chart_tags and search', async () => {
    const t = await call('list_chart_tags')
    for (const part of ['Collections:', 'Kinds:', 'Tags:', 'finance (']) expect(t.text).toContain(part)
    const s = await call('search', { query: 'freight' })
    expect(s.text).toMatch(/dashboard {2}meridian · Meridian Freight/)
    expect(s.text).toMatch(/chart {6}\S+ · /)
  })

  it('dashboards stay reachable by slug, name, search and listing', async () => {
    const all = await call('list_dashboards')
    for (const slug of ['orbit', 'meridian', 'synapse']) expect(all.text).toContain(`- ${slug}: `)
    expect(all.text).toContain('Charts: ')
    expect((await call('list_dashboards', { query: 'sales pipeline' })).text).toContain('- cadence: ')
    const d = await call('get_dashboard', { slug: 'Meridian Freight', preview: 'none' })
    expect(d.text).toContain('(meridian)')
    expect(d.text).toContain('Charts in this dashboard')
    expect(d.text).toContain('- lane-map: ')
    const fuzzy = await call('get_dashboard', { slug: 'freight control tower' })
    expect(fuzzy.text).toContain('(meridian)')
    expect(fuzzy.content.some((c) => c.type === 'image' && c.mimeType === 'image/jpeg')).toBe(true)
    expect((await call('get_dashboard', { slug: 'qqqqzzzz' })).error).toBe(true)
    const inst = await call('install_dashboards', { project_dir: app, dashboards: ['Orbit'], dry_run: true })
    expect(inst.text).toContain('Dashboards available in src/klar: orbit')
  })

  it('existing tools still work: list_components, read_file, get_guide', async () => {
    expect((await call('list_components')).text).toContain('## components/charts')
    expect((await call('read_file', { path: 'components/ThemeScope.tsx' })).text).toContain('export function ThemeScope')
    expect((await call('read_file', { path: '../package.json' })).error).toBe(true)
    for (const topic of ['charts', 'setup', 'design']) expect((await call('get_guide', { topic })).text.length).toBeGreaterThan(500)
  })

  it('prompts', async () => {
    const p = await client.getPrompt({ name: 'add_chart', arguments: { show: 'survival by arm' } })
    expect(p.messages[0].content.text).toContain('list_charts')
    expect(p.messages[0].content.text).toContain('install_chart')
    const withId = await client.getPrompt({ name: 'add_chart', arguments: { show: 'prices', id: 'fin-candlestick' } })
    expect(withId.messages[0].content.text).toContain('get_chart({ id: "fin-candlestick" })')
    expect((await client.getPrompt({ name: 'replicate_dashboard', arguments: { slug: 'orbit' } })).messages[0].content.text).toContain('install_dashboards')
  })
})
