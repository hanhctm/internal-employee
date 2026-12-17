import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Yêu cầu thay đổi hồ sơ' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Yêu cầu thay đổi hồ sơ" crumbs={undefined} />
}
