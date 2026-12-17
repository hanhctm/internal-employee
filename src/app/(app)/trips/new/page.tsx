import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Tạo chuyến công tác' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Tạo chuyến công tác" crumbs={[{ label: 'Công tác nước ngoài', href: '/trips' }, { label: 'Tạo chuyến công tác' }]} />
}
