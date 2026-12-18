import { AlertTriangle } from 'lucide-react'
import type { MemberWarning } from '@/server/rules/trips'
import { cn } from '@/lib/utils'

const CLS: Record<MemberWarning['code'], string> = {
  NO_PASSPORT: 'bg-danger text-danger-foreground',
  PASSPORT_EXPIRING: 'bg-warning text-warning-foreground',
  OVERLAP: 'bg-warning text-warning-foreground',
  PARTY_MEMBER: 'bg-info text-info-foreground',
}

/** Cảnh báo người đi (FR-3.4, 3.8) — chữ + icon, không chỉ dựa vào màu. */
export function MemberWarnings({ items, name }: { items: MemberWarning[]; name: string }) {
  if (!items.length) return null
  return (
    <ul className="space-y-1" aria-label={`Cảnh báo cho ${name}`}>
      {items.map((w) => (
        <li key={w.code + w.message} className={cn('flex items-start gap-1.5 rounded px-2 py-1 text-xs', CLS[w.code])}>
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden /> {w.message}
        </li>
      ))}
    </ul>
  )
}
