import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Công tác của tôi' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Công tác của tôi" crumbs={undefined} />
}
