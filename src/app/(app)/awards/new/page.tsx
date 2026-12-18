import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { awardTypes } from '@/server/services/awards'
import { PageHeader } from '@/components/layout/page-header'
import { AwardDecisionForm } from '@/components/awards/award-decision-form'
import { todayKey } from '@/lib/time'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Nhập quyết định khen thưởng' }

export default async function NewAwardPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePageActor({ roles: ['HR'] })
  const mode = str((await searchParams).mode) === 'import' ? 'import' : 'pick'
  const types = await awardTypes()
  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhập quyết định khen thưởng"
        crumbs={[{ label: 'Thi đua khen thưởng', href: '/awards' }, { label: 'Nhập quyết định' }]}
        description="Một quyết định ghi cho nhiều người. Người đã có cùng danh hiệu trong đợt sẽ được báo trùng và không ghi gì."
      />
      <AwardDecisionForm types={types} defaultYear={Number(todayKey().slice(0, 4))} initialMode={mode} />
    </div>
  )
}
