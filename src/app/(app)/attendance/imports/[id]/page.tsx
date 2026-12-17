import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Kết quả lô nhập' }

export default async function Page() {
  await requirePageActor({ roles: ['HR'] })
  return <StubPage title="Kết quả lô nhập" crumbs={[{ label: 'Nhập chấm công', href: '/attendance/imports' }, { label: 'Kết quả lô nhập' }]} />
}
