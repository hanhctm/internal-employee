import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { listWarnings } from '@/server/services/warnings'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, MonthFilter, SearchFilter, SelectFilter } from '@/components/filter-form'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { StatCard } from '@/components/ui/card'
import { StatusBadge } from '@/components/status-badge'
import { fmtDateTime, fmtMonth, todayKey } from '@/lib/time'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Cảnh báo đi trễ' }

const LEVEL_DESC = { 1: 'Nhắc nhở', 2: 'Cảnh báo — xếp loại tối đa C', 3: 'Lặp lại — xem xét kỷ luật' } as const

export default async function WarningsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  const sp = await searchParams
  const m = str(sp.month)
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
  const lv = Number(str(sp.level))
  const level = lv === 1 || lv === 2 || lv === 3 ? lv : undefined
  const data = await listWarnings(actor, { month, level, q: str(sp.q) })
  return (
    <div className="space-y-6">
      <PageHeader title="Cảnh báo đi trễ" description={`Người bị cảnh báo trong ${fmtMonth(month)}. Mỗi mức chỉ gửi một lần mỗi tháng; số lượt hiện tại có thể giảm nếu giải trình được chấp nhận sau đó.`}>
        <FilterBar>
          <MonthFilter value={month} />
          <SelectFilter
            name="level"
            label="Mức"
            options={[
              { value: '1', label: 'Mức 1' },
              { value: '2', label: 'Mức 2' },
              { value: '3', label: 'Mức 3' },
            ]}
          />
          <SearchFilter placeholder="Tìm tên hoặc mã NV" />
        </FilterBar>
      </PageHeader>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {([1, 2, 3] as const).map((l) => (
          <StatCard key={l} label={`Mức ${l} — ${LEVEL_DESC[l]}`} value={data.counts[l]} />
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Nhân viên</TH>
              <TH>Đơn vị</TH>
              <TH>Mức</TH>
              <TH className="text-right">Lượt tính ngưỡng</TH>
              <TH className="text-right">Tổng phút</TH>
              <TH>Ngày gửi cảnh báo</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={6}>Không có nhân viên bị cảnh báo trong tháng.</EmptyRow> : null}
            {data.rows.map((r) => (
              <TR key={r.employeeId}>
                <TD>
                  <Link href={`/team/attendance?employee=${r.employeeId}&month=${month}`} className="font-medium text-primary hover:underline">
                    {r.employee.fullName}
                  </Link>
                  <p className="text-xs text-muted-foreground tabular-nums">{r.employee.code}</p>
                </TD>
                <TD>{r.employee.orgUnit.name}</TD>
                <TD>
                  <StatusBadge entity="warning" status={String(r.level)} />
                </TD>
                <TD className="text-right tabular-nums" title={`Lúc đạt mức: ${r.countedIncidents}`}>
                  {r.currentCounted}
                </TD>
                <TD className="text-right tabular-nums" title={`Lúc đạt mức: ${r.totalMinutes}`}>
                  {r.currentMinutes}
                </TD>
                <TD className="tabular-nums">{fmtDateTime(r.sentAt)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  )
}
