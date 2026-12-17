import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Chuyến công tác' }

export default async function Page() {
  await requirePageActor({ roles: ['HR', 'LEADER'] })
  return <StubPage title="Chuyến công tác" crumbs={[{ label: 'Công tác nước ngoài', href: '/trips' }, { label: 'Chuyến công tác' }]} />
}
