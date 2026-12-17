import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Cảnh báo đi trễ' }

export default async function Page() {
  await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  return <StubPage title="Cảnh báo đi trễ" crumbs={undefined} />
}
