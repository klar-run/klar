import { HatchColumns } from '@/components/charts/bars'

export default function KitHatch() {
  return (
    <div className="flex h-full flex-col justify-center">
      <HatchColumns
        height={330}
        target={70}
        targetLabel="Target 70%"
        data={[
          { label: 'Maja', value: 19, color: 'var(--green)' },
          { label: 'Jon', value: 65, color: 'var(--amber)' },
          { label: 'Priya', value: 87, color: 'var(--accent)', callout: '+12%' },
          { label: 'Alex', value: 34, color: 'var(--surface-4)', textColor: 'var(--fg)' },
        ]}
      />
    </div>
  )
}
