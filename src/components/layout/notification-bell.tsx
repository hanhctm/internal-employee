'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { markAllNotificationsReadAction, markNotificationReadAction } from '@/server/actions/notifications'
import { fmtDateTime, fmtRelative } from '@/lib/time'
import { cn } from '@/lib/utils'
import { NotificationIcon } from './notification-icon'

type Item = { id: string; type: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }

export function NotificationBell() {
  const router = useRouter()
  const qc = useQueryClient()
  const [open, setOpen] = React.useState(false)
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: async (): Promise<{ unread: number; items: Item[] }> => {
      const r = await fetch('/api/notifications')
      if (!r.ok) throw new Error('notifications')
      return r.json()
    },
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
  const unread = data?.unread ?? 0
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] })
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}>
          <Bell className="size-5" strokeWidth={1.75} />
          {unread > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[11px] leading-none font-semibold text-destructive-foreground tabular-nums">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold">Thông báo</p>
          <button
            type="button"
            disabled={!unread}
            className="text-xs text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
            onClick={async () => {
              await markAllNotificationsReadAction()
              await refresh()
            }}
          >
            Đánh dấu tất cả đã đọc
          </button>
        </div>
        <ul className="max-h-[420px] divide-y divide-border overflow-y-auto">
          {!data?.items.length ? <li className="px-4 py-6 text-center text-sm text-muted-foreground">Chưa có thông báo.</li> : null}
          {data?.items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className={cn('flex w-full gap-3 px-4 py-3 text-left hover:bg-muted/50', !n.readAt && 'bg-accent/40')}
                onClick={async () => {
                  setOpen(false)
                  if (!n.readAt) await markNotificationReadAction(n.id)
                  await refresh()
                  if (n.link) router.push(n.link)
                }}
              >
                <NotificationIcon type={n.type} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm">{n.title}</span>
                  <Tooltip content={fmtDateTime(new Date(n.createdAt))}>
                    <span className="text-xs text-muted-foreground">{fmtRelative(new Date(n.createdAt))}</span>
                  </Tooltip>
                </span>
                {!n.readAt ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Chưa đọc" /> : null}
              </button>
            </li>
          ))}
        </ul>
        <div className="border-t border-border px-4 py-2.5 text-center">
          <Link href="/notifications" onClick={() => setOpen(false)} className="text-sm text-primary hover:underline">
            Xem tất cả
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}
