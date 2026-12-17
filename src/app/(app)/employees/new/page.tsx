import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { orgUnitOptions } from '@/server/services/employees'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { EMPTY_EMPLOYEE, EmployeeForm } from '@/components/employees/employee-form'

export const metadata: Metadata = { title: 'Thêm nhân viên' }

export default async function NewEmployeePage() {
  await requirePageActor({ roles: ['HR'] })
  const units = await orgUnitOptions()
  return (
    <div className="space-y-6">
      <PageHeader title="Thêm nhân viên" crumbs={[{ label: 'Nhân viên', href: '/employees' }, { label: 'Thêm nhân viên' }]} description="CCCD, địa chỉ thường trú và thân nhân nhập ở hồ sơ sau khi tạo." />
      <Card className="p-6">
        <EmployeeForm initial={EMPTY_EMPLOYEE} units={units} />
      </Card>
    </div>
  )
}
