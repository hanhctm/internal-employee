import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Thi đua khen thưởng' }

export default async function Page() {
  await requirePageActor({ roles: ['HR', 'LEADER'] })
  return <StubPage title="Thi đua khen thưởng" crumbs={undefined} />
}
