/* Kept apart from the board so the page can show the controls before the charts load. */

export interface Locale {
  id: string
  label: string
  currency: string
  /** Units of `currency` per US dollar, so the numbers stay honest. */
  rate: number
}

export const locales: Locale[] = [
  { id: 'en-US', label: 'en-US', currency: 'USD', rate: 1 },
  { id: 'de-DE', label: 'de-DE', currency: 'EUR', rate: 0.92 },
  { id: 'fr-FR', label: 'fr-FR', currency: 'EUR', rate: 0.92 },
  { id: 'ja-JP', label: 'ja-JP', currency: 'JPY', rate: 151 },
  { id: 'en-IN', label: 'en-IN', currency: 'INR', rate: 83 },
]
