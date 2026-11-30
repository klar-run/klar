// Package-manager tabs for install snippets: one choice, remembered and shared by every snippet on the site.
import { useSyncExternalStore } from 'react'

export const PMS = ['pnpm', 'npm', 'yarn', 'bun'] as const
export type Pm = (typeof PMS)[number]

const KEY = 'klar-pm'
const EVENT = 'klar-pm'

function read(): Pm {
  try {
    const v = localStorage.getItem(KEY)
    return (PMS as readonly string[]).includes(v ?? '') ? (v as Pm) : 'npm'
  } catch {
    return 'npm'
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', cb)
  }
}

export function usePm(): [Pm, (pm: Pm) => void] {
  const pm = useSyncExternalStore(subscribe, read, () => 'npm' as Pm)
  const set = (next: Pm) => {
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* private mode: still switch for this page */
    }
    window.dispatchEvent(new Event(EVENT))
  }
  return [pm, set]
}

const RUN: Record<Pm, string> = { npm: 'npx', pnpm: 'pnpm dlx', yarn: 'yarn dlx', bun: 'bunx' }
const ADD: Record<Pm, string> = { npm: 'npm i', pnpm: 'pnpm add', yarn: 'yarn add', bun: 'bun add' }

/** Rewrites npm-written lines (`npx …`, `npm i …`) for another package manager. Other lines pass through. */
export function forPm(code: string, pm: Pm): string {
  if (pm === 'npm') return code
  return code
    .split('\n')
    .map((line) =>
      line
        .replace(/^npx (?:-y )?/, `${RUN[pm]} `)
        .replace(/^npm (?:i|install) /, `${ADD[pm]} `),
    )
    .join('\n')
}
