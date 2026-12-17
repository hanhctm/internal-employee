import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Công tác nước ngoài' }

export default async function Page() {
  await requirePageActor({ roles: ['HR', 'LEADER'] })
  return <StubPage title="Công tác nước ngoài" crumbs={undefined} />
}
