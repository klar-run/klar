// The product's public names in ONE place. Every generated package, registry file and doc reads
// from here, so renaming (once the domain is chosen) is: edit this file, then
// `npm run build:dist`.
//
// Final names (2026-11-28): Klar, klar.run, GitHub org klar-run (kler.run redirects to klar.run).
// npm names were free when chosen.

export const brand = {
  /** Display name used in docs and READMEs. */
  name: 'Klar',
  /** Lower-case id: CSS scope class, registry item prefix, MCP server key. */
  id: 'klar',
  /** npm package with the importable React charts. */
  npm: 'klar-charts',
  /** npm package with the MCP server. */
  mcpNpm: 'klar-mcp',
  /** Public site. The shadcn registry is served from `${site}/r/{name}.json`. */
  site: 'https://klar.run',
  /** shadcn registry namespace users add to components.json, e.g. `npx shadcn add @klar/basic-line`. */
  namespace: '@klar',
  /** Name in the official MCP Registry (must match the GitHub org that publishes it). */
  mcpName: 'io.github.klar-run/klar',
  /** Source repository. */
  repo: 'https://github.com/klar-run/klar',
  /** Public contact address (site footer, docs, package metadata). */
  contact: 'hello@qtech.ee',
  /** Package version shared by every published artifact. */
  version: '0.2.1',
  license: 'MIT',
}

export const registryUrl = `${brand.site}/r/{name}.json`
