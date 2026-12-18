import { GradeBadge } from '@/components/status-badge'
import { EmptyTab } from '@/components/employees/profile-sections'
import { fmtMonth } from '@/lib/time'

type Item = { month: string; grade: 'A' | 'B' | 'C' | null; comment: string | null }

/** Tab Xếp loại trong hồ sơ: lưới 12 tháng gần nhất đã chốt (App Flow 4, 6). */
export function RatingHistory({ items }: { items: Item[] }) {
  if (!items.length) return <EmptyTab text="Chưa có kết quả xếp loại đã chốt." />
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((r) => (
        <li key={r.month} className="rounded-lg border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">{fmtMonth(r.month)}</span>
            <GradeBadge grade={r.grade} />
          </div>
          {r.comment ? <p className="mt-2 text-xs text-muted-foreground">{r.comment}</p> : null}
        </li>
      ))}
    </ul>
  )
}
