'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { GROUP_LABEL, NAV, type NavGroup } from './nav'
import { Logo } from '@/components/logo'
import { cn } from '@/lib/utils'

export function SidebarNav({ keys, counts, onNavigate }: { keys: string[]; counts: Record<string, number>; onNavigate?: () => void }) {
  const pathname = usePathname()
  const allowed = new Set(keys)
  const items = NAV.filter((n) => allowed.has(n.key))
  const groups: NavGroup[] = ['top', 'personal', 'manage', 'admin']
  return (
    <nav aria-label="Điều hướng chính" className="flex-1 overflow-y-auto px-3 pb-4">
      {groups.map((g) => {
        const list = items.filter((i) => i.group === g)
        if (!list.length) return null
        return (
          <div key={g}>
            {GROUP_LABEL[g] ? <p className="px-3 pt-4 pb-1 text-xs font-medium text-muted-foreground">{GROUP_LABEL[g]}</p> : <div className="pt-3" />}
            <ul className="space-y-0.5">
              {list.map((it) => {
                const active = pathname === it.href || pathname.startsWith(it.href + '/')
                const count = it.count ? (counts[it.count] ?? 0) : 0
                const Icon = it.icon
                return (
                  <li key={it.key}>
                    <Link
                      href={it.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative flex h-9 items-center gap-3 rounded-md px-3 text-sm text-foreground/85 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        active && 'bg-accent font-medium text-accent-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-primary',
                      )}
                    >
                      <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
                      <span className="truncate">{it.label}</span>
                      {count > 0 ? (
                        <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-xs leading-none font-medium text-primary-foreground tabular-nums">
                          {count > 99 ? '99+' : count}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

export function Sidebar({ keys, counts }: { keys: string[]; counts: Record<string, number> }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-border bg-surface lg:flex">
      <Link href="/dashboard" className="flex h-14 shrink-0 items-center px-5">
        <Logo />
      </Link>
      <SidebarNav keys={keys} counts={counts} />
    </aside>
  )
}
