import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { awardTypes, eligibility } from '@/server/services/awards'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, SelectFilter } from '@/components/filter-form'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { StatCard } from '@/components/ui/card'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { todayKey } from '@/lib/time'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Gợi ý đủ điều kiện xét thi đua' }

const RULE_TEXT = (r: { window: string; requireAllMonthsRated?: boolean; maxCountC?: number; minCountA?: number }) =>
  [
    r.window === 'HALF_YEAR_1' ? 'Cửa sổ: tháng 1–6' : 'Cửa sổ: cả năm',
    r.requireAllMonthsRated ? 'đủ mọi tháng được xếp loại' : null,
    r.maxCountC != null ? (r.maxCountC === 0 ? 'không có tháng loại C' : `tối đa ${r.maxCountC} tháng loại C`) : null,
    r.minCountA != null ? `ít nhất ${r.minCountA} tháng loại A` : null,
  ]
    .filter(Boolean)
    .join(' · ')

export default async function EligibilityPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR'] })
  const sp = await searchParams
  const types = await awardTypes()
  const type = types.find((t) => t.id === str(sp.type)) ?? types[0]
  const y = Number(str(sp.year))
  const thisYear = Number(todayKey().slice(0, 4))
  const year = y >= 2000 && y <= 2100 ? y : thisYear
  const only = str(sp.only) === '1'
  const data = type ? await eligibility(actor, { awardTypeId: type.id, year }) : null
  const rows = data?.configured ? (only ? data.rows.filter((r) => r.eligible) : data.rows) : []
  const eligibleCount = data?.configured ? data.rows.filter((r) => r.eligible).length : 0
  return (
    <div className="space-y-6">
      <PageHeader
        title="Gợi ý đủ điều kiện xét thi đua"
        crumbs={[{ label: 'Thi đua khen thưởng', href: '/awards' }, { label: 'Gợi ý đủ điều kiện' }]}
        description="Tính từ xếp loại tháng của các kỳ đã chốt. Đây là gợi ý — phòng Nhân sự quyết định cuối cùng."
        actions={
          data?.configured ? (
            <Button variant="outline" asChild>
              <a href={`/api/exports/award-eligibility?type=${type!.id}&year=${year}`}>Xuất danh sách đề cử</a>
            </Button>
          ) : null
        }
      >
        <FilterBar>
          <SelectFilter name="type" label="Danh hiệu" allLabel={null} options={types.map((t) => ({ value: t.id, label: t.name }))} />
          <SelectFilter name="year" label="Năm" allLabel={null} options={Array.from({ length: 5 }, (_, i) => ({ value: String(thisYear - i), label: String(thisYear - i) }))} />
          <SelectFilter name="only" label="Hiển thị" allLabel="Tất cả nhân viên" options={[{ value: '1', label: 'Chỉ người đủ điều kiện' }]} />
        </FilterBar>
      </PageHeader>
      {!data ? <Alert tone="info">Chưa có danh hiệu nào.</Alert> : null}
      {data && !data.configured ? (
        <Alert tone="info" title="Chưa cấu hình tiêu chí cho danh hiệu này.">
          {data.type.name} chưa có tiêu chí gợi ý tự động. Phòng Nhân sự nhập danh sách theo quyết định tại trang Nhập quyết định.
        </Alert>
      ) : null}
      {data?.configured ? (
        <>
          {!data.hasRatings ? <Alert tone="warning">Chưa đủ dữ liệu xếp loại cho đợt này.</Alert> : null}
          <Alert tone="neutral" title={`Tiêu chí ${data.type.name}`}>
            {RULE_TEXT(data.rule!)}
            {data.type.requires ? ` · đã đạt ${data.type.requires} năm ${year}` : ''}.
          </Alert>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Nhân viên đang làm việc" value={data.rows.length} />
            <StatCard label="Đủ điều kiện" value={eligibleCount} />
            <StatCard label="Đã có danh hiệu trong đợt" value={data.rows.filter((r) => r.awardedDecision).length} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <THead>
                <TR>
                  <TH>Nhân viên</TH>
                  <TH>Đơn vị</TH>
                  <TH className="text-right">Tháng đã xếp</TH>
                  <TH className="text-right">A</TH>
                  <TH className="text-right">B</TH>
                  <TH className="text-right">C</TH>
                  <TH>Kết luận</TH>
                  <TH className="min-w-72">Lý do</TH>
                </TR>
              </THead>
              <TBody>
                {rows.length === 0 ? <EmptyRow colSpan={8}>{data.hasRatings ? 'Không có nhân viên đủ điều kiện.' : 'Chưa đủ dữ liệu xếp loại cho đợt này.'}</EmptyRow> : null}
                {rows.map((r) => (
                  <TR key={r.employee.id}>
                    <TD>
                      <Link href={`/employees/${r.employee.id}?tab=ratings`} className="font-medium text-primary hover:underline">
                        {r.employee.fullName}
                      </Link>
                      <div className="text-xs text-muted-foreground">{r.employee.code}</div>
                    </TD>
                    <TD>{r.employee.unit}</TD>
                    <TD className="text-right tabular-nums">
                      {r.counts.rated}/{r.counts.months}
                    </TD>
                    <TD className="text-right tabular-nums">{r.counts.A}</TD>
                    <TD className="text-right tabular-nums">{r.counts.B}</TD>
                    <TD className="text-right tabular-nums">{r.counts.C}</TD>
                    <TD>
                      {r.awardedDecision ? (
                        <Badge tone="info">Đã có (QĐ {r.awardedDecision})</Badge>
                      ) : r.eligible ? (
                        <Badge tone="success">Đủ</Badge>
                      ) : (
                        <Badge tone="danger">Không đủ</Badge>
                      )}
                    </TD>
                    <TD className="text-sm">{r.reasons.length ? r.reasons.join(' ') : <span className="text-muted-foreground">Đạt mọi tiêu chí.</span>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </>
      ) : null}
    </div>
  )
}
