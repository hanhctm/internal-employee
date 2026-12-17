import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Hồ sơ của tôi' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Hồ sơ của tôi" crumbs={undefined} />
}
