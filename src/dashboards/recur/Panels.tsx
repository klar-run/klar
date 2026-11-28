import { MoreHorizontal } from 'lucide-react'
import { Ring } from '@/components/charts'
import { IconButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { accounts, END_MRR, planColor, plans, type PlanKey } from './data'

/* ------------------------------------------------------------------ */
/*  Plan mix: share bar with leader lines + plan rows + concentration  */
/* ------------------------------------------------------------------ */

/** Flat rows (one per plan, $K MRR) for `exportCsv`. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function planMixToRows(data: typeof plans = plans) {
  const total = data.reduce((a, p) => a + p.mrr, 0)
  return data.map((p) => ({ plan: p.label, accounts: p.accounts, mrrK: p.mrr, octMrrK: p.oct, changeK: +(p.mrr - p.oct).toFixed(1), sharePct: +((p.mrr / total) * 100).toFixed(1) }))
}

/** Flat rows for `exportCsv`: share of MRR by account-rank tier. */
// oxlint-disable-next-line react/only-export-components -- data helper for CSV export, kept beside its chart
export function concentrationToRows() {
  return tiers.map((t) => ({ tier: t.label, sharePct: t.share }))
}

/** Plan mix (HTML): share bar, plan rows and concentration ladder. Static; comfortable with 2–6 plans. */
export function PlanMix() {
  const total = plans.reduce((a, p) => a + p.mrr, 0)
  return (
    <div className="flex flex-1 flex-col">
      {/* share bar with leader lines */}
      <div
        role="img"
        aria-label={`MRR share by plan: ${plans.map((p) => `${p.label} ${((p.mrr / total) * 100).toFixed(0)}%`).join(', ')}.`}
        className="mt-6 flex gap-1"
      >
        {plans.map((p) => {
          const share = (p.mrr / total) * 100
          return (
            <div key={p.key} className="flex min-w-0 flex-col" style={{ width: `${share}%` }}>
              <div className="flex items-baseline gap-1 pl-0.5 whitespace-nowrap">
                <span className="num text-[15px] font-semibold tracking-[-0.02em]">{share.toFixed(0)}%</span>
              </div>
              <div className="ml-0.5 h-7 border-l border-dashed border-fg-4" />
              <div className="anim-grow-x h-2.5 rounded-full" style={{ background: planColor[p.key] }} />
            </div>
          )
        })}
      </div>

      <div className="mt-5 flex flex-col">
        {plans.map((p) => {
          const d = p.mrr - p.oct
          return (
            <div key={p.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 border-t border-border py-3 first:border-t-0">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: planColor[p.key] }} />
                <span className="truncate text-[13.5px] font-medium">{p.label}</span>
                <span className="hidden truncate text-[12px] text-fg-3 @7xl/app:inline">{p.accounts} accts</span>
              </div>
              <span className="num w-[58px] text-right text-[12px]" style={{ color: d >= 0 ? 'var(--green)' : 'var(--red)' }}>
                {d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}K
              </span>
              <span className="num w-[60px] text-right text-[13.5px] font-semibold">${p.mrr.toFixed(1)}K</span>
            </div>
          )
        })}
      </div>

      <Concentration className="mt-auto" />
    </div>
  )
}

const tiers = [
  { label: 'Top 10', share: 16.8, mix: 100 },
  { label: '11–50', share: 29.4, mix: 68 },
  { label: '51–200', share: 40.1, mix: 40 },
  { label: '201–389', share: 13.7, mix: 18 },
]

/** Concentration ladder: account-rank tiers sized by share of MRR. */
function Concentration({ className }: { className?: string }) {
  return (
    <div className={cn('mt-5 rounded-xl border border-border bg-surface-2 p-3.5', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-fg-2">
          Top 10 accounts hold <span className="num font-semibold text-fg">16.8%</span> of MRR
        </div>
        <span className="inline-flex items-center gap-1 text-[11.5px] font-medium whitespace-nowrap text-green">
          <span className="size-1.5 rounded-full bg-green" /> Under 25% cap
        </span>
      </div>
      <div
        role="img"
        aria-label={`Share of MRR by account rank: ${tiers.map((t) => `${t.label} ${t.share}%`).join(', ')}. Cap at 25%.`}
        className="relative mt-3 flex h-7 gap-[3px]"
      >
        {tiers.map((t, i) => (
          <div
            key={t.label}
            className={cn('anim-grow-x relative flex items-center overflow-hidden rounded-md px-2', i > 0 && 'justify-end')}
            style={{
              width: `${t.share}%`,
              background: `color-mix(in oklab, var(--accent) ${t.mix}%, var(--surface-3))`,
              animationDelay: `${i * 80}ms`,
            }}
          >
            <span className={cn('num text-[11px] font-semibold', t.mix > 50 ? 'text-white' : 'text-fg')}>{t.share}%</span>
          </div>
        ))}
        <span className="absolute -top-1.5 -bottom-1 w-[2px] rounded-full bg-fg" style={{ left: '25%' }} />
      </div>
      <div className="mt-1.5 flex gap-[3px] text-[10.5px] text-fg-3">
        {tiers.map((t) => (
          <span key={t.label} className={cn('truncate px-0.5', t.label !== 'Top 10' && 'text-right')} style={{ width: `${t.share}%` }}>
            {t.label}
          </span>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Top accounts                                                       */
/* ------------------------------------------------------------------ */

export function PlanBadge({ plan }: { plan: PlanKey }) {
  const c = planColor[plan]
  return (
    <span
      className="inline-flex h-[22px] items-center gap-1.5 rounded-md px-2 text-[11.5px] font-medium"
      style={{ background: `color-mix(in oklab, ${c} 13%, transparent)`, color: `color-mix(in oklab, ${c} 80%, var(--fg))` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: c }} />
      {plans.find((p) => p.key === plan)!.label}
    </span>
  )
}

function LogoMark({ hue, glyph }: { hue: number; glyph: string }) {
  return (
    <span
      className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-[10px] text-[14px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)]"
      style={{ background: `linear-gradient(150deg, hsl(${hue} 62% 60%), hsl(${(hue + 28) % 360} 58% 40%))` }}
    >
      <span className="absolute -right-2 -bottom-2 size-6 rounded-full bg-white/20" />
      <span className="relative">{glyph}</span>
    </span>
  )
}

const healthColor = (h: number) => (h >= 80 ? 'var(--green)' : h >= 60 ? 'var(--amber)' : 'var(--red)')

export function AccountsTable() {
  const cols = 'grid-cols-[minmax(200px,1.6fr)_100px_100px_minmax(120px,1fr)_64px_minmax(118px,0.9fr)_32px]'
  return (
    <div className="-mx-1 overflow-x-auto">
      <div className="min-w-[780px] px-1">
        <div className={cn('grid items-center gap-4 border-b border-border pb-2.5 text-[12px] font-medium text-fg-3', cols)}>
          <span>Account</span>
          <span>Plan</span>
          <span className="text-right">MRR</span>
          <span>Seats</span>
          <span className="text-center">Health</span>
          <span>Renewal</span>
          <span />
        </div>
        {accounts.map((a) => {
          const share = ((a.mrr / END_MRR) * 100).toFixed(1)
          return (
            <div key={a.name} className={cn('group grid items-center gap-4 border-b border-border py-3 transition-colors last:border-b-0 hover:bg-surface-2', cols)}>
              <div className="flex min-w-0 items-center gap-3">
                <LogoMark hue={a.hue} glyph={a.glyph} />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium">{a.name}</div>
                  <div className="truncate text-[12px] text-fg-3">{a.segment}</div>
                </div>
              </div>
              <span>
                <PlanBadge plan={a.plan} />
              </span>
              <div className="text-right">
                <div className="num text-[14px] font-semibold">${a.mrr.toFixed(1)}K</div>
                <div className="num text-[11.5px]" style={{ color: a.delta > 0 ? 'var(--green)' : a.delta < 0 ? 'var(--red)' : 'var(--fg-3)' }}>
                  {a.delta > 0 ? `+$${a.delta.toFixed(1)}K` : a.delta < 0 ? `−$${Math.abs(a.delta).toFixed(1)}K` : `${share}% of MRR`}
                </div>
              </div>
              <div className="min-w-0">
                <div className="num flex items-baseline justify-between text-[12.5px]">
                  <span className="font-medium">{a.seats}</span>
                  <span className="text-fg-3">of {a.seatCap}</span>
                </div>
                <div className="mt-1.5 flex h-1.5 gap-[2px]">
                  {Array.from({ length: 10 }, (_, i) => (
                    <span
                      key={i}
                      className="flex-1 rounded-full"
                      style={{ background: i < Math.round((a.seats / a.seatCap) * 10) ? 'color-mix(in oklab, var(--accent) 70%, var(--surface))' : 'var(--surface-4)' }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-center">
                <Ring value={a.health / 100} color={healthColor(a.health)} size={34} stroke={3}>
                  <span className="text-[11px]">{a.health}</span>
                </Ring>
              </div>
              <div>
                <div className="num text-[13px]">{a.renewal}</div>
                <div className={cn('num text-[11.5px]', a.renewalDays <= 30 ? 'font-medium text-red' : a.renewalDays <= 60 ? 'text-amber' : 'text-fg-3')}>
                  in {a.renewalDays} days
                </div>
              </div>
              <IconButton icon={MoreHorizontal} label={`Actions for ${a.name}`} size="xs" className="opacity-50 group-hover:opacity-100" />
            </div>
          )
        })}
      </div>
    </div>
  )
}
