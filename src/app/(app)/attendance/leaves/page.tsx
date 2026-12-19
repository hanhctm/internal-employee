import type { Metadata } from 'next'
import Link from 'next/link'
import { FileSpreadsheet } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { listLeaves } from '@/server/services/attendance'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { FilterBar, MonthFilter, SearchFilter } from '@/components/filter-form'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Pagination } from '@/components/ui/pagination'
import { DeleteLeaveButton, LeaveDialog } from '@/components/attendance/leave-dialog'
import { DAY_PART_LABEL } from '@/lib/constants'
import { fmtDateKey, todayKey } from '@/lib/time'
import { hrefWith, pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Nghỉ có phép' }

export default async function LeavesPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR'] })
  const sp = await searchParams
  const m = str(sp.month)
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
  const data = await listLeaves(actor, { month, q: str(sp.q), page: pageOf(sp.page) })
  return (
    <div className="space-y-6">
      <PageHeader title="Nghỉ có phép" description="Ngày nghỉ được loại trừ khi tính đi trễ." actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/attendance/leaves/import">
                <FileSpreadsheet strokeWidth={1.75} /> Nhập từ Excel
              </Link>
            </Button>
            <LeaveDialog />
          </>
        }
      >
        <FilterBar>
          <MonthFilter value={month} />
          <SearchFilter placeholder="Tìm tên hoặc mã NV" />
        </FilterBar>
      </PageHeader>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Nhân viên</TH>
              <TH>Đơn vị</TH>
              <TH>Từ ngày – đến ngày</TH>
              <TH>Buổi</TH>
              <TH>Loại</TH>
              <TH>Ghi chú</TH>
              <TH className="w-24 text-right">
                <span className="sr-only">Thao tác</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={7}>Không có ngày nghỉ trong tháng này.</EmptyRow> : null}
            {data.rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  <span className="font-medium">{r.employee.fullName}</span>
                  <p className="text-xs text-muted-foreground tabular-nums">{r.employee.code}</p>
                </TD>
                <TD>{r.employee.orgUnit.name}</TD>
                <TD className="tabular-nums">{r.fromKey === r.toKey ? fmtDateKey(r.fromKey) : `${fmtDateKey(r.fromKey)} – ${fmtDateKey(r.toKey)}`}</TD>
                <TD>{DAY_PART_LABEL[r.part]}</TD>
                <TD>{r.leaveType}</TD>
                <TD className="max-w-64 truncate">{r.note ?? '—'}</TD>
                <TD className="text-right whitespace-nowrap">
                  <LeaveDialog
                    initial={{ id: r.id, employee: { id: r.employee.id, code: r.employee.code, fullName: r.employee.fullName }, fromDate: r.fromKey, toDate: r.toKey, part: r.part, leaveType: r.leaveType, note: r.note ?? '' }}
                  />
                  <DeleteLeaveButton id={r.id} name={r.employee.fullName} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => hrefWith('/attendance/leaves', sp, { page: p })} />
    </div>
  )
}
