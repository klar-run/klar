export const fmt = {
  /** 12,480 */
  int: (n: number) => Math.round(n).toLocaleString('en-US'),
  /** $24,580 or $24,580.50 */
  usd: (n: number, digits = 0) =>
    n.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  /** $96K, $1.2M */
  usdShort: (n: number) => '$' + fmt.short(n),
  /** 96K, 1.2M */
  short: (n: number) => {
    const a = Math.abs(n)
    if (a >= 1e9) return trim(n / 1e9) + 'B'
    if (a >= 1e6) return trim(n / 1e6) + 'M'
    if (a >= 1e3) return trim(n / 1e3) + 'K'
    return String(Math.round(n))
  },
  pct: (n: number, digits = 0) => n.toFixed(digits) + '%',
}

function trim(n: number) {
  return n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, '')
}

export type Fmt = typeof fmt

const fmtCache = new Map<string, Fmt>()

/**
 * `fmt` bound to a locale and currency, with the same five methods.
 * `fmtFor()` / `fmtFor('en-US', 'USD')` returns `fmt` itself, so output is unchanged;
 * other locales use Intl throughout, e.g. `fmtFor('de-DE', 'EUR').usd(24580.5, 2)` → "24.580,50 €",
 * `.short(1_200_000)` → "1,2 Mio.", `.pct(12.5, 1)` → "12,5 %".
 * (`usd` / `usdShort` keep their names but format in `currency`.)
 */
export function fmtFor(locale = 'en-US', currency = 'USD'): Fmt {
  if (locale === 'en-US' && currency === 'USD') return fmt
  const key = `${locale}|${currency}`
  const hit = fmtCache.get(key)
  if (hit) return hit
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
  const curCompact = new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 })
  const f: Fmt = {
    int: (n) => Math.round(n).toLocaleString(locale),
    usd: (n, digits = 0) =>
      n.toLocaleString(locale, { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }),
    usdShort: (n) => curCompact.format(n),
    short: (n) => (Math.abs(n) >= 1e3 ? compact.format(n) : Math.round(n).toLocaleString(locale)),
    pct: (n, digits = 0) =>
      (n / 100).toLocaleString(locale, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }),
  }
  fmtCache.set(key, f)
  return f
}

/** Deterministic pseudo-random series so previews never jitter between renders. */
export function seeded(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

export function series(
  length: number,
  { seed = 1, base = 50, spread = 20, trend = 0, smooth = 0.6 } = {},
) {
  const rnd = seeded(seed)
  const out: number[] = []
  let prev = base
  for (let i = 0; i < length; i++) {
    const target = base + trend * i + (rnd() - 0.5) * 2 * spread
    prev = prev * smooth + target * (1 - smooth)
    out.push(Math.max(0, prev))
  }
  return out
}
