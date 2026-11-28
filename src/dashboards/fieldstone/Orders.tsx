import { ArrowRight, MoreHorizontal, RotateCcw } from 'lucide-react'
import { Avatar, Badge, Button, Card, CardHeader, IconButton, Segmented, type Tone } from '@/components/ui'
import { fmt } from '@/lib/format'
import { cn } from '@/lib/cn'
import { channels, orders, products, REVENUE, type Status } from './data'
import { ProductArt } from './ProductArt'

const statusTone: Record<Status, Tone> = { Paid: 'accent', Fulfilled: 'green', Shipped: 'blue', Pending: 'amber', Refunded: 'red' }

export function RecentOrders() {
  return (
    <Card className="p-0">
      <div className="p-6 pb-3">
        <CardHeader
          title="Recent orders"
          subtitle="214 today · 6 most recent"
          action={
            <>
              <Segmented size="xs" items={['All', 'Unfulfilled', 'Returns']} />
              <Button size="xs" iconRight={ArrowRight}>View orders</Button>
            </>
          }
        />
      </div>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[13px]">
          <thead>
            <tr className="border-y border-border bg-surface-2 text-[11.5px] text-fg-3">
              <th className="py-2.5 pl-6 font-medium">Order</th>
              <th className="font-medium">Customer</th>
              <th className="font-medium">Items</th>
              <th className="font-medium">Status</th>
              <th className="text-right font-medium">Total</th>
              <th className="pr-6 text-right font-medium">Placed</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="group border-b border-border transition-colors last:border-b-0 hover:bg-surface-2">
                <td className="py-3 pl-6">
                  <span className="num font-medium text-fg">#{o.id}</span>
                </td>
                <td>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={o.who} size={28} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate font-medium">
                        {o.who}
                        {o.returning && (
                          <span title="Returning customer" className="grid size-4 place-items-center rounded-full bg-accent/12 text-accent">
                            <RotateCcw size={9} strokeWidth={2.6} />
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11.5px] text-fg-3">{o.city}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <span className="flex">
                      {o.items.map((pi, k) => (
                        <span key={k} className={cn('size-8 overflow-hidden rounded-lg ring-2 ring-surface', k && '-ml-2.5')}>
                          <ProductArt p={products[pi]} fill className="h-full w-full" />
                        </span>
                      ))}
                    </span>
                    <span className="truncate text-[12px] text-fg-3">
                      {o.items.length === 1 ? products[o.items[0]].name : `${o.items.length} items`}
                    </span>
                  </div>
                </td>
                <td>
                  <Badge size="xs" tone={statusTone[o.status]} dot>
                    {o.status}
                  </Badge>
                </td>
                <td className={cn('num text-right font-semibold', o.status === 'Refunded' && 'text-fg-3 line-through')}>{fmt.usd(o.total, 2)}</td>
                <td className="pr-6 text-right">
                  <span className="text-[12px] text-fg-3 group-hover:hidden">{o.ago}</span>
                  <IconButton icon={MoreHorizontal} label="Order actions" size="xs" className="ml-auto hidden group-hover:inline-flex" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

export function ChannelMix() {
  return (
    <Card className="flex flex-col p-6">
      <CardHeader title="Channel mix" subtitle="Share of today’s revenue" action={<IconButton icon={MoreHorizontal} label="More" size="xs" />} />
      <div className="mt-5 flex items-baseline gap-2">
        <span className="num text-[30px] leading-none font-medium tracking-[-0.04em]">{fmt.usd(REVENUE)}</span>
        <span className="text-[13px] text-fg-3">from 6 channels</span>
      </div>
      {/* pebble bar: rounded segments of varying height */}
      <div className="mt-5 flex h-12 items-end gap-1">
        {channels.map((c, i) => (
          <span
            key={c.k}
            title={`${c.k} ${c.share}%`}
            className="anim-grow-y rounded-[10px]"
            style={{ flex: c.share, height: `${100 - i * 9}%`, background: c.color, animationDelay: `${i * 60}ms` }}
          />
        ))}
      </div>
      <div className="mt-5 flex flex-col">
        {channels.map((c) => (
          <div key={c.k} className="flex items-center gap-3 border-t border-border py-2 text-[13px] first:border-t-0">
            <span className="size-2.5 rounded-[4px]" style={{ background: c.color }} />
            <span className="min-w-0 flex-1 truncate text-fg-2">{c.k}</span>
            <span className="num w-16 text-right text-fg-3">{fmt.usd((REVENUE * c.share) / 100)}</span>
            <span className="num w-9 text-right font-semibold">{c.share}%</span>
            <span className={cn('num w-12 text-right text-[11.5px] font-medium', c.delta >= 0 ? 'text-green' : 'text-red')}>
              {c.delta >= 0 ? '+' : '−'}
              {Math.abs(c.delta)}%
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}
