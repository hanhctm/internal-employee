import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Nhập chấm công' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Nhập chấm công" crumbs={undefined} />
}
