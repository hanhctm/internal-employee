import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Nhập hồ sơ từ Excel' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Nhập hồ sơ từ Excel" crumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: 'Nhập hồ sơ từ Excel' }]} />
}
