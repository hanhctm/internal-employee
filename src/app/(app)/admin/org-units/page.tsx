import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { managerOptions, orgTree } from '@/server/services/org-units'
import { PageHeader } from '@/components/layout/page-header'
import { OrgTree } from '@/components/admin/org-tree'

export const metadata: Metadata = { title: 'Đơn vị' }

export default async function OrgUnitsPage() {
  const actor = await requirePageActor({ roles: ['ADMIN', 'HR'] })
  const canEdit = hasRole(actor, 'ADMIN')
  const [units, managers] = await Promise.all([orgTree(actor), canEdit ? managerOptions(actor) : Promise.resolve([])])
  return (
    <div className="space-y-6">
      <PageHeader title="Cây đơn vị" crumbs={[{ label: 'Quản trị' }, { label: 'Đơn vị' }]} description="Không xóa đơn vị còn nhân viên; đơn vị không dùng nữa chuyển sang ngưng hoạt động." />
      <OrgTree units={units} managers={managers} canEdit={canEdit} />
    </div>
  )
}
