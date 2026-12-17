import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Thêm nhân viên' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Thêm nhân viên" crumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: 'Thêm nhân viên' }]} />
}
