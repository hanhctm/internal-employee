import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Gợi ý đủ điều kiện xét' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Gợi ý đủ điều kiện xét" crumbs={[{ label: 'Thi đua khen thưởng', href: '/awards' }, { label: 'Gợi ý đủ điều kiện xét' }]} />
}
