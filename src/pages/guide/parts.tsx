// Building blocks shared by the documentation pages (/docs and /mcp).
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'
import { PMS, forPm, usePm } from '@/lib/pm'
import { INK } from '../landing/shared'
import { CopyButton } from '../landing/UseWithAI'

export function Section({ id, title, kicker, children }: { id: string; title: string; kicker?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      {kicker && <div className="mb-2 font-mono text-[12px] tracking-wide text-black/40 uppercase">{kicker}</div>}
      <h2 className="font-display text-[34px] leading-tight font-semibold tracking-[-0.04em] sm:text-[40px]">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function H3({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h3 id={id} className="mt-10 scroll-mt-24 font-display text-[22px] leading-tight font-semibold tracking-[-0.03em]">
      {children}
    </h3>
  )
}

export function P({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('max-w-[680px] text-[16px] leading-[1.7] text-black/60 [&_b]:font-semibold [&_b]:text-[#121316]', className)}>{children}</p>
}

export function Callout({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mt-5 rounded-2xl bg-white px-5 py-4 text-[14.5px] leading-relaxed text-black/60 ring-1 ring-black/[.07] [&_b]:font-semibold [&_b]:text-[#121316]', className)}>{children}</div>
}

export function Faq({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group rounded-2xl bg-white ring-1 ring-black/[.07] open:ring-black/15">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15.5px] font-medium [&::-webkit-details-marker]:hidden">
        {q}
        <ChevronDown size={18} className="shrink-0 text-black/40 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-5 text-[14.5px] leading-[1.7] text-black/60">{children}</div>
    </details>
  )
}

/** pnpm · npm · yarn · bun switch for dark code headers. The choice is shared by every snippet on the site. */
export function PmTabs({ className }: { className?: string }) {
  const [pm, setPm] = usePm()
  return (
    <div role="tablist" aria-label="Package manager" className={cn('flex items-center gap-0.5', className)}>
      {PMS.map((p) => (
        <button
          key={p}
          type="button"
          role="tab"
          aria-selected={p === pm}
          onClick={() => setPm(p)}
          className={cn(
            'h-7 rounded-md px-2 font-mono text-[12px] transition-colors',
            p === pm ? 'bg-white/[.12] text-white' : 'text-white/40 hover:text-white/75',
          )}
        >
          {p}
        </button>
      ))}
    </div>
  )
}

/** A dark code block with a copy button and a little syntax colour. `pm` adds package-manager tabs to a terminal snippet. */
export function CodeBlock({ code: raw, title, className, pm: withPm }: { code: string; title?: string; className?: string; pm?: boolean }) {
  const [pm] = usePm()
  const code = withPm ? forPm(raw, pm) : raw
  return (
    <div className={cn('overflow-hidden rounded-2xl text-white', className)} style={{ background: INK, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.1)' }}>
      <div className={cn('flex h-10 items-center justify-between gap-3 border-b border-white/[.08] pr-1.5', withPm ? 'pl-1.5' : 'pl-4')}>
        {withPm ? <PmTabs /> : <span className="truncate font-mono text-[12px] text-white/40">{title ?? ''}</span>}
        <CopyButton value={code} dark />
      </div>
      <pre className="scrollbar-none overflow-x-auto p-4 font-mono text-[12.5px] leading-[1.75] text-white/85">
        <code>
          {code.split('\n').map((line, i) => (
            <span key={i} className="block min-h-[1.75em]">
              {tint(line)}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}

/* Just enough colour to read the snippets: comments, keywords, strings, tags, shell prompts. */
function tint(line: string): ReactNode {
  if (/^\s*(\/\/|#|\/\*|\*)/.test(line)) return <span className="text-white/35">{line}</span>
  const parts = line.split(/('[^']*'|"[^"]*"|\b(?:import|from|export|const|return|function|npm|npx|pnpm|yarn|bunx|bun)\b|<\/?[A-Z][\w.]*|@import|@source)/g)
  return parts.map((p, i) =>
    /^['"]/.test(p) ? (
      <span key={i} className="text-[#9bd9a4]">{p}</span>
    ) : /^(import|from|export|const|return|function|@import|@source)$/.test(p) ? (
      <span key={i} className="text-white/45">{p}</span>
    ) : /^(npm|npx|pnpm|yarn|bunx|bun)$/.test(p) ? (
      <span key={i} className="text-[#f5c97a]">{p}</span>
    ) : /^<\/?[A-Z]/.test(p) ? (
      <span key={i} className="text-[#8fb8ff]">{p}</span>
    ) : (
      p
    ),
  )
}

/** Key/value rows on a white card. */
export function Table({ rows, head, cols = 'sm:grid-cols-[200px_1fr]' }: { rows: [ReactNode, ReactNode][]; head?: [string, string]; cols?: string }) {
  return (
    <div className="overflow-hidden rounded-[18px] bg-white ring-1 ring-black/[.07]">
      {head && (
        <div className={cn('grid gap-1 border-b border-black/[.08] bg-black/[.02] px-5 py-2.5 text-[12.5px] font-medium text-black/45', cols)}>
          <div>{head[0]}</div>
          <div>{head[1]}</div>
        </div>
      )}
      {rows.map(([k, v], i) => (
        <div key={i} className={cn('grid gap-1 border-b border-black/[.06] px-5 py-3.5 last:border-0', cols)}>
          <div className="text-[14.5px] font-medium [&_code]:font-mono [&_code]:text-[13px]">{k}</div>
          <div className="text-[14.5px] leading-relaxed text-black/60 [&_code]:rounded [&_code]:bg-black/[.05] [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12.5px] [&_code]:text-[#121316]">{v}</div>
        </div>
      ))}
    </div>
  )
}

/** Sticky "On this page" navigation. */
export function Toc({ sections }: { sections: readonly (readonly [string, string])[] }) {
  const active = useActiveSection(sections)
  return (
    <nav aria-label="On this page" className="sticky top-24">
      <div className="mb-3 text-[13px] font-medium text-black/40">On this page</div>
      <ul className="flex flex-col border-l border-black/10">
        {sections.map(([id, label]) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={cn(
                '-ml-px block border-l-2 py-1.5 pl-4 text-[14px] transition-colors',
                active === id ? 'border-[#121316] font-medium text-[#121316]' : 'border-transparent text-black/50 hover:text-black/80',
              )}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Tracks which section is in view, for the table of contents. */
function useActiveSection(sections: readonly (readonly [string, string])[]) {
  const [active, setActive] = useState<string>(sections[0][0])
  useEffect(() => {
    const els = sections.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-20% 0px -65% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [sections])
  return active
}
