import { Link } from 'react-router'
import { brand } from '@/brand'
import { openConsent } from '@/components/Consent'
import { dashboards } from '@/dashboards/registry'
import { Wordmark, siteNav } from './shared'

/** The spectrum, the wordmark, the destinations and how to reach us: the end of every marketing page. */
export function SiteFooter() {
  return (
    <div className="mx-auto max-w-[1320px] px-6 pb-10">
      <div className="flex h-2 gap-1 overflow-hidden rounded-full">
        {dashboards.map((d) => (
          <span key={d.slug} className="flex-1" style={{ background: d.accent }} />
        ))}
      </div>
      <div className="mt-8 flex flex-col justify-between gap-6 text-[13.5px] text-white/40 sm:flex-row sm:items-center">
        <Link to="/" aria-label="Klar home" className="self-start rounded-lg">
          <Wordmark dark />
        </Link>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          {siteNav.map((n) => (
            <Link key={n.id} to={n.to} className="text-white/55 transition-colors hover:text-white">
              {n.label}
            </Link>
          ))}
          <a href={brand.repo} className="text-white/55 transition-colors hover:text-white">
            GitHub
          </a>
          <a href={`https://www.npmjs.com/package/${brand.npm}`} className="text-white/55 transition-colors hover:text-white">
            npm
          </a>
          <a href={`mailto:${brand.contact}`} className="text-white/55 transition-colors hover:text-white">
            {brand.contact}
          </a>
          <button type="button" onClick={openConsent} className="text-white/55 transition-colors hover:text-white">
            Cookie settings
          </button>
        </nav>
        <span>Every company, person and number here is fictional.</span>
      </div>
    </div>
  )
}
