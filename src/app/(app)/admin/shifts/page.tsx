import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Ca làm việc' }

export default async function Page() {
  await requirePageActor({ roles: ['ADMIN'] })
  return <StubPage title="Ca làm việc" crumbs={[{ label: 'Quản trị' }, { label: 'Ca làm việc' }]} />
}
