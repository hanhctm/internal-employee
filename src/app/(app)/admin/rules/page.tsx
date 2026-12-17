import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Quy tắc' }

export default async function Page() {
  await requirePageActor({ roles: ['ADMIN'] })
  return <StubPage title="Quy tắc" crumbs={[{ label: 'Quản trị' }, { label: 'Quy tắc' }]} />
}
