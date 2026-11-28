// The product's public names in ONE place. Every generated package, registry file and doc reads
// from here, so renaming (once the domain is chosen) is: edit this file, then
// `npm run build:dist`.
//
// Final names (2026-11-28): Klar, klar.run. npm names were free when chosen. GitHub org is kler-run (klar-run is free if it
// is ever renamed; GitHub redirects old URLs).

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
  /** Source repository. */
  repo: 'https://github.com/kler-run/klar',
  /** Package version shared by every published artifact. */
  version: '0.1.0',
  license: 'MIT',
}

export const registryUrl = `${brand.site}/r/{name}.json`
