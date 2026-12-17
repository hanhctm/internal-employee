import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Xếp loại tháng' }

export default async function Page() {
  await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  return <StubPage title="Xếp loại tháng" crumbs={undefined} />
}
