import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { PageHeader } from '@/components/layout/page-header'
import { ImportWizard } from '@/components/employees/import-wizard'

export const metadata: Metadata = { title: 'Nhập hồ sơ từ Excel' }

export default async function ImportEmployeesPage() {
  await requirePageActor({ roles: ['HR'] })
  return (
    <div className="space-y-6">
      <PageHeader title="Nhập hồ sơ từ Excel" crumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: 'Nhập từ Excel' }]} />
      <ImportWizard />
    </div>
  )
}
