import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { StubPage } from '@/components/layout/stub-page'

export const metadata: Metadata = { title: 'Đăng ký công bù' }

export default async function Page() {
  await requirePageActor()
  return <StubPage title="Đăng ký công bù" crumbs={[{ label: 'Công bù', href: '/me/makeup' }, { label: 'Đăng ký công bù' }]} />
}
