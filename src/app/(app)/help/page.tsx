import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Hướng dẫn sử dụng' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Hướng dẫn sử dụng" crumbs={undefined} />
}
