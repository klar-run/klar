// Pages are pre-rendered with a search-optimised <title> (scripts/build-seo.mjs). The app also sets
// document.title as you navigate; on the URL the visitor (or crawler) landed on, the pre-rendered
// title wins, so search engines that render JavaScript still index it. Other routes keep the app's
// titles.

export function keepPrerenderedTitle() {
  if (typeof document === 'undefined' || !document.querySelector('link[rel="canonical"]')) return
  const landing = location.pathname.replace(/\/$/, '') || '/'
  const title = document.title
  const el = document.querySelector('title')
  if (!el) return
  new MutationObserver(() => {
    const here = location.pathname.replace(/\/$/, '') || '/'
    if (here === landing && document.title !== title) document.title = title
  }).observe(el, { childList: true, characterData: true, subtree: true })
}
