import { Suspense, useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ChevronLeft, ChevronRight, LayoutGrid, Moon, Sun } from 'lucide-react'
import { bySlug, dashboards } from '@/dashboards/registry'
import { ThemeScope } from '@/components/ThemeScope'
import type { Theme } from '@/lib/theme'
import { cn } from '@/lib/cn'

const key = (slug: string) => `folio:theme:${slug}`

export default function DashboardPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const meta = bySlug[slug]
  const search = new URLSearchParams(location.search)
  const forced = search.get('theme') as Theme | null
  const chrome = search.get('chrome') !== '0'

  const [theme, setTheme] = useState<Theme>('light')
  useEffect(() => {
    if (!meta) return
    setTheme(forced ?? ((localStorage.getItem(key(slug)) as Theme | null) ?? meta.theme))
  }, [slug, meta, forced])

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark'
      localStorage.setItem(key(slug), next)
      return next
    })
  }, [slug])

  const idx = dashboards.findIndex((x) => x.slug === slug)
  const prev = dashboards[(idx - 1 + dashboards.length) % dashboards.length]
  const next = dashboards[(idx + 1) % dashboards.length]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea')) return
      if (e.key === '[' || (e.key === 'ArrowLeft' && e.altKey)) navigate(`/d/${prev.slug}`)
      if (e.key === ']' || (e.key === 'ArrowRight' && e.altKey)) navigate(`/d/${next.slug}`)
      if (e.key.toLowerCase() === 't' && e.shiftKey) toggle()
      if (e.key === 'Escape') navigate('/dashboards')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, prev, next, toggle])

  useEffect(() => {
    if (meta) document.title = `${meta.product} · ${meta.title} — Klar`
  }, [meta])

  if (!meta) {
    return (
      <div className="grid h-screen place-items-center">
        <div className="text-center">
          <p className="text-black/60">There’s no dashboard called “{slug}”.</p>
          <Link to="/" className="mt-3 inline-block text-sm font-medium underline">
            Back to the library
          </Link>
        </div>
      </div>
    )
  }

  const { Component } = meta
  return (
    <ThemeScope theme={theme} accent={meta.accent} onToggle={toggle} className="h-screen">
      <Suspense fallback={<div className="h-full bg-outer" />}>
        <Component />
      </Suspense>

      {chrome && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2">
          <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-[#141416]/90 p-1.5 text-white shadow-[0_20px_50px_-12px_rgba(0,0,0,.5)] backdrop-blur-xl">
            <DockButton label="All dashboards (Esc)" onClick={() => navigate('/dashboards')}>
              <LayoutGrid size={16} />
            </DockButton>
            <span className="mx-1 h-5 w-px bg-white/10" />
            <DockButton label={`Previous: ${prev.product} ([)`} onClick={() => navigate(`/d/${prev.slug}`)}>
              <ChevronLeft size={16} />
            </DockButton>
            <div className="min-w-[180px] px-2 text-center leading-tight">
              <div className="text-[13px] font-medium">{meta.product}</div>
              <div className="text-[11px] text-white/50">
                {idx + 1} of {dashboards.length} · {meta.title}
              </div>
            </div>
            <DockButton label={`Next: ${next.product} (])`} onClick={() => navigate(`/d/${next.slug}`)}>
              <ChevronRight size={16} />
            </DockButton>
            <span className="mx-1 h-5 w-px bg-white/10" />
            <DockButton label="Toggle theme (Shift+T)" onClick={toggle}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </DockButton>
          </div>
        </div>
      )}
    </ThemeScope>
  )
}

function DockButton({
  children,
  label,
  onClick,
  className,
}: {
  children: React.ReactNode
  label: string
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-9 place-items-center rounded-xl text-white/70 transition-colors hover:bg-white/10 hover:text-white',
        className,
      )}
    >
      {children}
    </button>
  )
}
