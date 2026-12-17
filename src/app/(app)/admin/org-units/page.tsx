import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Đơn vị' }

export default async function Page() {
  await requirePageActor({ roles: ['ADMIN'] })
  return <StubPage title="Đơn vị" crumbs={[{ label: 'Quản trị' }, { label: 'Đơn vị' }]} />
}
