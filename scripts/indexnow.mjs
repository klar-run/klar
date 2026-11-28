// Tells Bing (and the other IndexNow engines: Yandex, Seznam, Naver…) about every URL in the live
// sitemap, so new and changed pages are crawled quickly.
//
//   npm run indexnow            after a deploy that adds or changes pages
//
// The key file is public/<KEY>.txt, served at the site root.
import { brand } from '../brand.config.mjs'

const KEY = '42af6ce4401c4e649ae2270d2bda4bf9'
const site = brand.site.replace(/\/$/, '')
const host = new URL(site).host

const keyFile = await fetch(`${site}/${KEY}.txt`)
if (!keyFile.ok || (await keyFile.text()).trim() !== KEY) throw new Error(`${site}/${KEY}.txt is not live yet; deploy first`)

const sitemap = await (await fetch(`${site}/sitemap.xml`)).text()
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
if (!urlList.length) throw new Error('no URLs in the sitemap')

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host, key: KEY, keyLocation: `${site}/${KEY}.txt`, urlList }),
})
// 200 = accepted, 202 = received (key check pending); anything else is an error.
console.log(`IndexNow: ${res.status} ${res.statusText} for ${urlList.length} URLs`)
if (res.status !== 200 && res.status !== 202) {
  console.error(await res.text())
  process.exit(1)
}
