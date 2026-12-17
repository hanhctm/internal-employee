import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Nhật ký kiểm toán' }

export default async function Page() {
  await requirePageActor({ roles: ['ADMIN', 'HR'] })
  return <StubPage title="Nhật ký kiểm toán" crumbs={[{ label: 'Quản trị' }, { label: 'Nhật ký kiểm toán' }]} />
}
