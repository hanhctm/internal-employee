import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Giải trình đi trễ' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Giải trình đi trễ" crumbs={[{ label: 'Chấm công của tôi', href: '/me/attendance' }, { label: 'Giải trình đi trễ' }]} />
}
