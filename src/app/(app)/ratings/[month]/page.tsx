import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Bảng xếp loại tháng' }

export default async function Page() {
  await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  return <StubPage title="Bảng xếp loại tháng" crumbs={[{ label: 'Xếp loại tháng', href: '/ratings' }, { label: 'Bảng xếp loại tháng' }]} />
}
