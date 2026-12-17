import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Chấm công của tôi' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Chấm công của tôi" crumbs={undefined} />
}
