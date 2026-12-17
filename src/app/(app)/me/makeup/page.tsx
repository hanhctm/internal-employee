import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Công bù' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Công bù" crumbs={undefined} />
}
