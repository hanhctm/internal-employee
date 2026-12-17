import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Ngày lễ' }

export default async function Page() {
  await requirePageActor({ roles: ['ADMIN', 'HR'] })
  return <StubPage title="Ngày lễ" crumbs={[{ label: 'Quản trị' }, { label: 'Ngày lễ' }]} />
}
