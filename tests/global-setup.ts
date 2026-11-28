/**
 * Regenerates the chart manifest, the MCP/skill packages, the npm package and the shadcn registry
 * before the tests run, so the installer,
 * manifest and MCP tests always see the current source. Set FOLIO_SKIP_BUILD=1 to skip
 * (for example while iterating on one maths test).
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export default function setup() {
  if (process.env.FOLIO_SKIP_BUILD) return
  try {
    execFileSync(process.execPath, ['scripts/build-packages.mjs'], { stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (e) {
    const err = e as { stdout?: Buffer; stderr?: Buffer }
    const out = `${err.stdout ?? ''}${err.stderr ?? ''}`.trim()
    if (!existsSync('packages/folio-mcp/kit/charts.json')) throw new Error(`npm run build:packages failed and there is no earlier build to test against:\n${out}`)
    console.warn(`\n[tests] npm run build:packages failed; testing against the previous build.\n${out}\n`)
  }
  // The npm package and the shadcn registry are built from the same source and manifest.
  for (const script of ['scripts/build-npm.mjs', 'scripts/build-registry.mjs']) {
    try {
      execFileSync(process.execPath, [script], { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      const err = e as { stdout?: Buffer; stderr?: Buffer }
      throw new Error(`${script} failed:\n${`${err.stdout ?? ''}${err.stderr ?? ''}`.trim()}`)
    }
  }
}
