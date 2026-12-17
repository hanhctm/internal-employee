import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Nhập quyết định khen thưởng' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Nhập quyết định khen thưởng" crumbs={[{ label: 'Thi đua khen thưởng', href: '/awards' }, { label: 'Nhập quyết định khen thưởng' }]} />
}
