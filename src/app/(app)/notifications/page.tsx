import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { listNotifications } from '@/server/services/notifications'
import { PageHeader } from '@/components/layout/page-header'
import { LinkTabs } from '@/components/ui/tabs'
import { Pagination } from '@/components/ui/pagination'
import { NotificationIcon } from '@/components/layout/notification-icon'
import { MarkAllReadButton, NotificationLink } from '@/components/notifications/mark-buttons'
import { fmtDateTime, fmtRelative } from '@/lib/time'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Thông báo' }

export default async function NotificationsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor()
  const sp = await searchParams
  const unreadOnly = str(sp.tab) === 'unread'
  const data = await listNotifications(actor, { page: pageOf(sp.page), unreadOnly })
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Thông báo"
        crumbs={[{ label: 'Tổng quan', href: '/dashboard' }, { label: 'Thông báo' }]}
        actions={<MarkAllReadButton disabled={data.rows.every((r) => r.readAt)} />}
      >
        <LinkTabs
          active={unreadOnly ? 'unread' : 'all'}
          tabs={[
            { key: 'all', label: 'Tất cả', href: '/notifications' },
            { key: 'unread', label: 'Chưa đọc', href: '/notifications?tab=unread' },
          ]}
        />
      </PageHeader>
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {data.rows.length === 0 ? <li className="px-4 py-6 text-center text-sm text-muted-foreground">{unreadOnly ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo.'}</li> : null}
        {data.rows.map((n) => (
          <li key={n.id} className={cn(!n.readAt && 'bg-accent/40')}>
            <NotificationLink id={n.id} link={n.link} unread={!n.readAt}>
              <NotificationIcon type={n.type} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{n.title}</span>
                {n.body ? <span className="block text-sm text-muted-foreground">{n.body}</span> : null}
                <span className="text-xs text-muted-foreground" title={fmtDateTime(n.createdAt)}>
                  {fmtRelative(n.createdAt)}
                </span>
              </span>
              {!n.readAt ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Chưa đọc" /> : null}
            </NotificationLink>
          </li>
        ))}
      </ul>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/notifications', sp, { page: p })} />
    </div>
  )
}
