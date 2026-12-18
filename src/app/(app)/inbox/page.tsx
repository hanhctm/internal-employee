import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { inboxCounts, inboxItems, type InboxType } from '@/server/services/inbox'
import { PageHeader } from '@/components/layout/page-header'
import { LinkTabs } from '@/components/ui/tabs'
import { InboxTable } from '@/components/attendance/inbox-table'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Cần xử lý' }

export default async function InboxPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  const sp = await searchParams
  const t = str(sp.type)
  const type = t === 'late' || t === 'makeup' || t === 'profile' ? (t as InboxType) : undefined
  const [counts, items] = await Promise.all([inboxCounts(actor), inboxItems(actor, type)])
  const tabs = [
    { key: 'all', label: 'Tất cả', href: '/inbox', count: counts.late + counts.makeup + counts.profile },
    { key: 'late', label: 'Giải trình đi trễ', href: '/inbox?type=late', count: counts.late },
    { key: 'makeup', label: 'Công bù', href: '/inbox?type=makeup', count: counts.makeup },
    ...(hasRole(actor, 'HR') ? [{ key: 'profile', label: 'Thay đổi hồ sơ', href: '/inbox?type=profile', count: counts.profile }] : []),
  ]
  return (
    <div className="space-y-6">
      <PageHeader title="Cần xử lý" description="Các việc chờ bạn duyệt, cũ nhất ở trên. Bấm một dòng để xem chi tiết và xử lý ngay trong bảng.">
        <LinkTabs active={type ?? 'all'} tabs={tabs} />
      </PageHeader>
      <InboxTable rows={items.map((i) => ({ ...i, submittedAt: i.submittedAt.toISOString() }))} />
    </div>
  )
}
