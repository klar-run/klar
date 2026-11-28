// Usage: node scripts/shot.mjs <slug|/path> [light|dark] [outfile] [width] [height]
// Screenshots a dashboard from the running dev server (PORT env, default 5173).
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('.shots', { recursive: true })

const [target = 'orbit', theme = '', out, w = '1600', h = '1000'] = process.argv.slice(2)
const port = process.env.PORT ?? '5173'
const path = target.startsWith('/') ? target : `/d/${target}`
const qs = new URLSearchParams({ chrome: '0' })
if (theme) qs.set('theme', theme)
const url = `http://localhost:${port}${path}${path.startsWith('/d/') ? '?' + qs : ''}`
const file = out ?? `.shots/${target.replace(/\W/g, '') || 'home'}-${theme || 'default'}.png`

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(1400)
await page.screenshot({ path: file, fullPage: process.env.FULL === '1' })
await browser.close()
console.log(file)
if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'))
