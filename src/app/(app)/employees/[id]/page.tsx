import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Hồ sơ nhân viên' }

export default async function Page() {
  await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  return <StubPage title="Hồ sơ nhân viên" crumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: 'Hồ sơ nhân viên' }]} />
}
