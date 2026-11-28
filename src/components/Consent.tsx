import { useEffect, useState } from 'react'
import { cn } from '@/lib/cn'

/*
 * Analytics consent (GDPR). index.html sets Google Consent Mode v2 to "denied" for everything before
 * Google Tag Manager loads, and re-grants analytics on later visits if the visitor accepted. This
 * banner asks once; "Cookie settings" in the footer reopens it. Ads are never enabled: the site has none.
 */

const KEY = 'klar:consent'
const OPEN = 'klar:consent-open'
type Choice = 'granted' | 'denied'

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
  }
}

function stored(): Choice | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

function apply(choice: Choice) {
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    /* storage blocked: the choice lasts for this page view */
  }
  window.gtag?.('consent', 'update', { analytics_storage: choice })
}

/** Reopen the banner (footer "Cookie settings"). */
export const openConsent = () => window.dispatchEvent(new Event(OPEN))

export function ConsentBanner() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!stored()) setOpen(true)
    const show = () => setOpen(true)
    window.addEventListener(OPEN, show)
    return () => window.removeEventListener(OPEN, show)
  }, [])

  if (!open) return null
  const choose = (c: Choice) => {
    apply(c)
    setOpen(false)
  }

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Analytics cookies"
      className="fixed right-4 bottom-4 left-4 z-[100] mx-auto max-w-[420px] rounded-2xl bg-[#17181b]/95 p-4 text-[13.5px] leading-relaxed text-white/70 shadow-[0_16px_40px_-8px_rgba(0,0,0,.5)] ring-1 ring-white/10 backdrop-blur sm:right-auto sm:left-4 sm:mx-0"
    >
      <p>
        <span className="font-medium text-white">Can we count your visit?</span> With your OK we use Google Analytics cookies to see
        which charts and pages people use. No ads, nothing sold.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => choose('granted')}
          className={cn('h-8 rounded-lg bg-white px-3.5 text-[13px] font-semibold text-[#121316] transition-colors hover:bg-white/90')}
        >
          Accept
        </button>
        <button
          type="button"
          onClick={() => choose('denied')}
          className="h-8 rounded-lg px-3.5 text-[13px] font-medium text-white/75 ring-1 ring-white/15 transition-colors hover:bg-white/10 hover:text-white"
        >
          Decline
        </button>
      </div>
    </div>
  )
}
