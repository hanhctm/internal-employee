'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { markAllNotificationsReadAction, markNotificationReadAction } from '@/server/actions/notifications'

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const qc = useQueryClient()
  const [pending, start] = React.useTransition()
  return (
    <Button
      variant="outline"
      disabled={disabled}
      loading={pending}
      onClick={() =>
        start(async () => {
          await markAllNotificationsReadAction()
          await qc.invalidateQueries({ queryKey: ['notifications'] })
        })
      }
    >
      Đánh dấu tất cả đã đọc
    </Button>
  )
}

export function NotificationLink({ id, link, unread, children }: { id: string; link: string | null; unread: boolean; children: React.ReactNode }) {
  const router = useRouter()
  const qc = useQueryClient()
  return (
    <button
      type="button"
      className="flex w-full gap-3 px-4 py-3 text-left hover:bg-muted/50"
      onClick={async () => {
        if (unread) await markNotificationReadAction(id)
        await qc.invalidateQueries({ queryKey: ['notifications'] })
        if (link) router.push(link)
        else router.refresh()
      }}
    >
      {children}
    </button>
  )
}
