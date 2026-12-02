// Every place Klar can be found or installed from. The landing page and the docs show the entries
// marked `live`; flip `live` when a submission is accepted (and add its link).
import { brand } from './brand'

export interface Listing {
  id: string
  /** Where it is listed. */
  name: string
  /** What you get there, one short line. */
  what: string
  /** The command that installs it, if any. */
  command?: string
  href: string
  live: boolean
}

export const listings: Listing[] = [
  {
    id: 'npm',
    name: 'npm',
    what: 'The charts as a React package',
    command: `npm i ${brand.npm}`,
    href: `https://www.npmjs.com/package/${brand.npm}`,
    live: true,
  },
  {
    id: 'shadcn',
    name: 'shadcn registry',
    what: 'Copy any chart into your project as source',
    command: `npx shadcn@latest add ${brand.namespace}/fin-candlestick`,
    href: `${brand.site}/docs#shadcn`,
    live: true,
  },
  {
    id: 'claude-plugin',
    name: 'Claude Code plugin',
    what: 'MCP server and skill in one install',
    command: `/plugin install ${brand.id} --marketplace klar-run/klar`,
    href: `${brand.repo}/tree/main/plugins/klar`,
    live: true,
  },
  {
    id: 'mcp-npm',
    name: 'MCP server',
    what: 'For Cursor, VS Code, Windsurf and other assistants',
    command: `npx -y ${brand.mcpNpm}`,
    href: `https://www.npmjs.com/package/${brand.mcpNpm}`,
    live: true,
  },
  {
    id: 'github',
    name: 'GitHub',
    what: 'Source, issues and releases. MIT',
    href: brand.repo,
    live: true,
  },
  {
    id: 'shadcn-index',
    name: 'shadcn directory',
    what: `Install by name: npx shadcn add ${brand.namespace}/<chart>`,
    command: `npx shadcn@latest add ${brand.namespace}/fin-candlestick`,
    href: 'https://ui.shadcn.com/docs/directory',
    live: true,
  },
  {
    id: 'mcp-registry',
    name: 'MCP Registry',
    what: 'The official registry of MCP servers',
    href: `https://registry.modelcontextprotocol.io/v0/servers?search=${encodeURIComponent(brand.mcpName)}`,
    live: true,
  },
  {
    id: 'glama',
    name: 'Glama',
    what: 'MCP server directory',
    href: 'https://glama.ai/mcp/servers/klar-run/klar',
    live: true,
  },
  {
    id: 'mcprush',
    name: 'mcprush',
    what: 'MCP server directory, security grade A',
    href: 'https://mcprush.com/to/klar-charts-mcp?ref=site',
    live: true,
  },
  {
    id: 'm8ven',
    name: 'M8ven Trust Index',
    what: 'Independent security and trust checks for MCP servers',
    href: 'https://m8ven.ai/mcp/klar-run-klar-xgqtqx',
    live: true,
  },
  {
    id: 'mcpservers',
    name: 'mcpservers.org',
    what: 'MCP server directory',
    href: 'https://mcpservers.org/servers/klar-run/klar',
    live: true,
  },
]

export const liveListings = listings.filter((l) => l.live)
