// Regenerates landing-page screenshots of every dashboard (both themes).
// Needs the dev server running: npm run dev, then npm run previews.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'

const port = process.env.PORT ?? '5173'
const out = 'public/previews'
const tmp = '.shots/previews'
mkdirSync(out, { recursive: true })
mkdirSync(tmp, { recursive: true })

const registry = readFileSync('src/dashboards/registry.ts', 'utf8')
const entries = [...registry.matchAll(/slug: '([a-z]+)'[\s\S]*?theme: '(light|dark)'/g)].map((m) => ({ slug: m[1], theme: m[2] }))
const only = process.argv.slice(2)

const sips = (args) => execFileSync('sips', args, { stdio: 'ignore' })
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })

for (const { slug, theme: def } of entries) {
  if (only.length && !only.includes(slug)) continue
  for (const theme of ['light', 'dark']) {
    await page.goto(`http://localhost:${port}/d/${slug}?chrome=0&theme=${theme}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1600)
    const png = `${tmp}/${slug}-${theme}.png`
    await page.screenshot({ path: png })
    const base = `${out}/${slug}-${theme}`
    sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1600', png, '--out', `${base}.jpg`])
    sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '-Z', '800', png, '--out', `${base}-sm.jpg`])
    if (theme === def) sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '74', png, '--out', `${base}-2x.jpg`])
    console.log('✓', slug, theme)
  }
}
await browser.close()
rmSync(tmp, { recursive: true, force: true })
