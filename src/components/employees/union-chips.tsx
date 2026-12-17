import { Tooltip } from '@/components/ui/tooltip'
import { UNION_SHORT } from '@/lib/constants'
import { cn } from '@/lib/utils'

const TONE: Record<string, string> = {
  DOAN: 'bg-info text-info-foreground',
  HOIPN: 'bg-warning text-warning-foreground',
  DANG: 'bg-danger text-danger-foreground',
  CONGDOAN: 'bg-success text-success-foreground',
}

/** Chip nhỏ ĐTN / HPN / ĐV / CĐ (App Flow 6). Danh sách đã được lọc theo quyền ở server. */
export function UnionChips({ items, className }: { items: { code: string; name?: string }[]; className?: string }) {
  if (!items.length) return null
  return (
    <span className={cn('inline-flex flex-wrap gap-1', className)}>
      {items.map((o) => {
        const chip = (
          <span key={o.code} className={cn('inline-flex h-5 items-center rounded-sm px-1.5 text-[11px] font-semibold', TONE[o.code] ?? 'bg-muted text-muted-foreground')}>
            {UNION_SHORT[o.code] ?? o.code}
          </span>
        )
        return o.name ? (
          <Tooltip key={o.code} content={o.name}>
            {chip}
          </Tooltip>
        ) : (
          chip
        )
      })}
    </span>
  )
}
