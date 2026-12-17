import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Danh mục' }

export default async function Page() {
  await requirePageActor({ roles: ['ADMIN'] })
  return <StubPage title="Danh mục" crumbs={[{ label: 'Quản trị' }, { label: 'Danh mục' }]} />
}
