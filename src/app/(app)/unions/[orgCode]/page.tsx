import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Thành viên tổ chức' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Thành viên tổ chức" crumbs={[{ label: 'Đoàn thể', href: '/unions' }, { label: 'Thành viên tổ chức' }]} />
}
