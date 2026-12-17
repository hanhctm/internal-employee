import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { buttonVariants } from './button'
import { cn } from '@/lib/utils'

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (p: number) => string }) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const last = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex items-center justify-between gap-3 pt-3 text-sm text-muted-foreground">
      <span className="tabular-nums">
        {from}–{to} / {total.toLocaleString('vi-VN')}
      </span>
      <div className="flex gap-2">
        <Link aria-disabled={page <= 1} href={hrefFor(Math.max(1, page - 1))} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), page <= 1 && 'pointer-events-none opacity-50')}>
          <ChevronLeft strokeWidth={1.75} /> Trước
        </Link>
        <Link aria-disabled={page >= last} href={hrefFor(Math.min(last, page + 1))} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), page >= last && 'pointer-events-none opacity-50')}>
          Sau <ChevronRight strokeWidth={1.75} />
        </Link>
      </div>
    </div>
  )
}
