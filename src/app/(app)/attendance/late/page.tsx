import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { listLateIncidents } from '@/server/services/late'
import { orgUnitOptions } from '@/server/services/employees'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, MonthFilter, SearchFilter, SelectFilter } from '@/components/filter-form'
import { LinkTabs } from '@/components/ui/tabs'
import { Pagination } from '@/components/ui/pagination'
import { LateAdminTable } from '@/components/attendance/late-admin-table'
import { LATE_STATUS_LABEL } from '@/lib/constants'
import { todayKey } from '@/lib/time'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Lượt đi trễ' }

export default async function LateListPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR'] })
  const sp = await searchParams
  const m = str(sp.month)
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
  const status = str(sp.status)
  const [data, units] = await Promise.all([listLateIncidents(actor, { month, status, unitId: str(sp.unit), q: str(sp.q), page: pageOf(sp.page) }), orgUnitOptions()])
  const total = Object.values(data.counts).reduce((a, b) => a + (b ?? 0), 0)
  const tabs = [
    { key: 'all', label: 'Tất cả', href: hrefWith('/attendance/late', sp, { status: null, page: null }), count: total },
    ...(Object.keys(LATE_STATUS_LABEL) as (keyof typeof LATE_STATUS_LABEL)[]).map((k) => ({
      key: k,
      label: LATE_STATUS_LABEL[k],
      href: hrefWith('/attendance/late', sp, { status: k, page: null }),
      count: data.counts[k] ?? 0,
    })),
  ]
  return (
    <div className="space-y-6">
      <PageHeader title="Lượt đi trễ" description="Toàn bộ lượt đi trễ trong tháng của đơn vị. HR có thể chuyển người duyệt khi quản lý vắng hoặc thay đổi.">
        <FilterBar>
          <MonthFilter value={month} />
          <SelectFilter name="unit" label="Đơn vị" options={units.map((u) => ({ value: u.id, label: `${'— '.repeat(u.depth)}${u.name}` }))} />
          <SearchFilter placeholder="Tìm tên hoặc mã NV" />
        </FilterBar>
        <LinkTabs active={status ?? 'all'} tabs={tabs} />
      </PageHeader>
      <LateAdminTable
        rows={data.rows.map((r) => ({
          id: r.id,
          workDateKey: r.workDateKey,
          minutesLate: r.minutesLate,
          status: r.status,
          firstInAt: r.firstInAt.toISOString(),
          employee: r.employee,
          approver: r.approver,
          reason: r.explanation?.reason.name ?? null,
        }))}
      />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/attendance/late', sp, { page: p })} />
    </div>
  )
}
