import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Download } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, hasRole } from '@/server/actor'
import { monthlyTimesheet, teamAttendance } from '@/server/services/attendance'
import { orgUnitOptions } from '@/server/services/employees'
import { lastImportInfo } from '@/server/services/attendance-import'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, MonthFilter, SearchFilter, SelectFilter } from '@/components/filter-form'
import { Timesheet } from '@/components/attendance/timesheet'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/status-badge'
import { todayKey, fmtMonth } from '@/lib/time'
import { hrefWith, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Chấm công đơn vị' }

export default async function TeamAttendancePage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  const sp = await searchParams
  const m = str(sp.month)
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
  const employeeId = str(sp.employee)

  if (employeeId && /^[0-9a-f-]{36}$/.test(employeeId)) {
    let data: Awaited<ReturnType<typeof monthlyTimesheet>>
    try {
      data = await monthlyTimesheet(actor, employeeId, month)
    } catch (e) {
      if (e instanceof ForbiddenError) redirect('/403')
      throw e
    }
    const last = await lastImportInfo()
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Bảng công — ${data.employee.fullName}`}
          crumbs={[{ label: 'Chấm công đơn vị', href: hrefWith('/team/attendance', sp, { employee: null }) }, { label: data.employee.fullName }]}
          description={`${data.employee.code} · ${data.employee.orgUnit.name} · ${fmtMonth(month)}`}
        >
          <FilterBar>
            <MonthFilter value={month} />
          </FilterBar>
        </PageHeader>
        <Timesheet data={data} lateHref={null} lastImport={last?.dateTo} />
      </div>
    )
  }

  const unitId = str(sp.unit)
  const [data, units] = await Promise.all([teamAttendance(actor, { month, unitId, q: str(sp.q) }), hasRole(actor, 'HR', 'LEADER') ? orgUnitOptions() : Promise.resolve([])])
  const exportHref = `/api/exports/team-attendance?month=${month}${unitId ? `&unit=${unitId}` : ''}${str(sp.q) ? `&q=${encodeURIComponent(str(sp.q)!)}` : ''}`
  return (
    <div className="space-y-6">
      <PageHeader
        title="Chấm công đơn vị"
        description={`Tổng hợp ${fmtMonth(month)}. Bấm tên để xem bảng công chi tiết.`}
        actions={
          <Button asChild variant="outline">
            <a href={exportHref}>
              <Download aria-hidden /> Xuất Excel
            </a>
          </Button>
        }
      >
        <FilterBar>
          <MonthFilter value={month} />
          {units.length ? <SelectFilter name="unit" label="Đơn vị" options={units.map((u) => ({ value: u.id, label: `${'— '.repeat(u.depth)}${u.name}` }))} /> : null}
          <SearchFilter placeholder="Tìm tên hoặc mã NV" />
        </FilterBar>
      </PageHeader>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Nhân viên</TH>
              <TH>Đơn vị</TH>
              <TH className="text-right">Ngày công</TH>
              <TH className="text-right">Vắng</TH>
              <TH className="text-right">Lượt trễ</TH>
              <TH className="text-right">Chờ giải trình / duyệt</TH>
              <TH className="text-right">Chấp nhận</TH>
              <TH className="text-right">Không chấp nhận</TH>
              <TH className="text-right">Không giải trình</TH>
              <TH className="text-right">Đã bù</TH>
              <TH className="text-right">Tổng phút trễ</TH>
              <TH>Cảnh báo</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={12}>Không có nhân viên trong phạm vi.</EmptyRow> : null}
            {data.rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <Link href={hrefWith('/team/attendance', sp, { employee: r.id, month })} className="font-medium text-primary hover:underline">
                    {r.fullName}
                  </Link>
                  <p className="text-xs text-muted-foreground tabular-nums">{r.code}</p>
                </TD>
                <TD>{r.orgUnit.name}</TD>
                <TD className="text-right tabular-nums">{r.workDays}</TD>
                <TD className="text-right tabular-nums">{r.absentDays || '—'}</TD>
                <TD className="text-right tabular-nums">{r.lateCount || '—'}</TD>
                <TD className="text-right tabular-nums">{r.pending || '—'}</TD>
                <TD className="text-right tabular-nums">{r.accepted || '—'}</TD>
                <TD className="text-right tabular-nums">{r.rejected || '—'}</TD>
                <TD className="text-right tabular-nums">{r.expired || '—'}</TD>
                <TD className="text-right tabular-nums">{r.madeUp || '—'}</TD>
                <TD className="text-right tabular-nums">{r.minutes || '—'}</TD>
                <TD>{r.warningLevel ? <StatusBadge entity="warning" status={String(r.warningLevel)} /> : '—'}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  )
}
