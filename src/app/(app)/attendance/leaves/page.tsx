import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Nghỉ có phép' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Nghỉ có phép" crumbs={undefined} />
}
