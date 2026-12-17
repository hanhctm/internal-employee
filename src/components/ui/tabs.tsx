import Link from 'next/link'
import { cn } from '@/lib/utils'

/** Thanh tab điều hướng theo URL (?tab=) — dùng được trong Server Component. */
export function LinkTabs({ tabs, active, className }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string; className?: string }) {
  return (
    <nav className={cn('flex gap-1 overflow-x-auto border-b border-border', className)} aria-label="Tab">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? 'page' : undefined}
          className={cn(
            '-mb-px flex h-10 items-center gap-2 border-b-2 px-3 text-sm whitespace-nowrap transition-colors',
            t.key === active ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          {t.label}
          {typeof t.count === 'number' ? <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  )
}
