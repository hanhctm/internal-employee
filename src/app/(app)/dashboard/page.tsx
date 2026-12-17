import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { PageHeader } from '@/components/layout/page-header'

export const metadata: Metadata = { title: 'Tổng quan' }

export default async function DashboardPage() {
  const actor = await requirePageActor()
  return (
    <div className="space-y-6">
      <PageHeader title={`Xin chào, ${actor.name.split(' ').slice(-2).join(' ')}`} description="Tổng quan theo vai trò sẽ hiển thị tại đây." />
    </div>
  )
}
