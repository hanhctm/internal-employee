import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Kiểm tra hồ sơ của bạn' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Kiểm tra hồ sơ của bạn" crumbs={undefined} />
}
