import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { awardTypes, listAwards } from '@/server/services/awards'
import { orgUnitOptions } from '@/server/services/employees'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, SearchFilter, SelectFilter } from '@/components/filter-form'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { AwardRowActions } from '@/components/awards/award-row-actions'
import { fmtDateKey, fmtMoney, todayKey } from '@/lib/time'
import { pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Thi đua khen thưởng' }

export default async function AwardsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR', 'LEADER'] })
  const sp = await searchParams
  const y = Number(str(sp.year))
  const f = { typeId: str(sp.type), year: y >= 2000 && y <= 2100 ? y : undefined, unit: str(sp.unit), q: str(sp.q) }
  const page = pageOf(sp.page)
  const [types, units, data] = await Promise.all([awardTypes({ activeOnly: false }), orgUnitOptions(), listAwards(actor, { ...f, page })])
  const isHr = hasRole(actor, 'HR')
  const thisYear = Number(todayKey().slice(0, 4))
  const qs = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ type: f.typeId, year: f.year, unit: f.unit, q: f.q, ...o })) if (v !== undefined && v !== '') p.set(k, String(v))
    return p.toString()
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Thi đua khen thưởng"
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/api/exports/awards?${qs({})}`}>Xuất Excel</a>
            </Button>
            {isHr ? (
              <>
                <Button variant="outline" asChild>
                  <Link href="/awards/eligibility">Gợi ý đủ điều kiện</Link>
                </Button>
                <Button asChild>
                  <Link href="/awards/new">
                    <Plus strokeWidth={1.75} /> Nhập quyết định
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
      >
        <FilterBar>
          <SelectFilter name="type" label="Danh hiệu" options={types.map((t) => ({ value: t.id, label: t.name }))} />
          <SelectFilter name="year" label="Năm" options={Array.from({ length: 6 }, (_, i) => ({ value: String(thisYear - i), label: String(thisYear - i) }))} />
          <SelectFilter name="unit" label="Đơn vị" options={units.map((u) => ({ value: u.id, label: `${'— '.repeat(u.depth)}${u.name}` }))} />
          <SearchFilter placeholder="Tên, mã NV, số quyết định" />
        </FilterBar>
      </PageHeader>
      <p className="text-sm text-muted-foreground">
        {data.total} bản ghi · tổng tiền thưởng <strong className="text-foreground">{fmtMoney(data.totalAmount)}</strong>
      </p>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Nhân viên</TH>
              <TH>Đơn vị</TH>
              <TH>Danh hiệu</TH>
              <TH>Đợt</TH>
              <TH>Số / ngày quyết định</TH>
              <TH className="text-right">Tiền thưởng</TH>
              {isHr ? <TH /> : null}
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={isHr ? 7 : 6}>Chưa có bản ghi khen thưởng phù hợp.</EmptyRow> : null}
            {data.rows.map((a) => (
              <TR key={a.id}>
                <TD>
                  <Link href={`/employees/${a.employee.id}?tab=awards`} className="font-medium text-primary hover:underline">
                    {a.employee.fullName}
                  </Link>
                  <div className="text-xs text-muted-foreground">{a.employee.code}</div>
                </TD>
                <TD>{a.employee.orgUnit.name}</TD>
                <TD>{a.awardType.name}</TD>
                <TD>{a.period}</TD>
                <TD className="whitespace-nowrap">
                  {a.decisionFileId ? (
                    <a href={`/api/files/${a.decisionFileId}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                      {a.decisionNo}
                    </a>
                  ) : (
                    a.decisionNo
                  )}{' '}
                  <span className="text-xs text-muted-foreground">{fmtDateKey(a.decisionDate)}</span>
                </TD>
                <TD className="text-right tabular-nums">{a.amount != null ? fmtMoney(a.amount) : '—'}</TD>
                {isHr ? (
                  <TD>
                    <AwardRowActions
                      a={{ id: a.id, employeeName: a.employee.fullName, typeName: a.awardType.name, period: a.period, decisionNo: a.decisionNo, decisionDate: a.decisionDate, awardLevel: a.awardLevel, amount: a.amount, note: a.note, decisionFileId: a.decisionFileId }}
                    />
                  </TD>
                ) : null}
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => `/awards?${qs({ page: p })}`} />
    </div>
  )
}
