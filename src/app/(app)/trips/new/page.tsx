import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { tripFormData } from '@/server/services/trips'
import { PageHeader } from '@/components/layout/page-header'
import { TripForm } from '@/components/trips/trip-form'

export const metadata: Metadata = { title: 'Tạo chuyến công tác' }

export default async function NewTripPage() {
  const actor = await requirePageActor({ roles: ['HR'] })
  const data = await tripFormData(actor)
  return (
    <div className="space-y-6">
      <PageHeader title="Tạo chuyến công tác" crumbs={[{ label: 'Công tác nước ngoài', href: '/trips' }, { label: 'Tạo chuyến' }]} />
      <TripForm data={data} />
    </div>
  )
}
