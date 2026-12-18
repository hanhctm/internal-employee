import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { listTrips, type TripTab } from '@/server/services/trips'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, SearchFilter, SelectFilter } from '@/components/filter-form'
import { LinkTabs } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { StatusBadge } from '@/components/status-badge'
import { fmtDateKey, todayKey } from '@/lib/time'
import { pageOf, str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Công tác nước ngoài' }

const TABS: { key: TripTab; label: string; empty: string }[] = [
  { key: 'ongoing', label: 'Đang công tác', empty: 'Hiện không có ai đang công tác nước ngoài.' },
  { key: 'upcoming', label: 'Sắp đi', empty: 'Không có chuyến nào sắp đi.' },
  { key: 'unreported', label: 'Đã về chưa báo cáo', empty: 'Không có chuyến nào đang chờ báo cáo.' },
  { key: 'all', label: 'Tất cả', empty: 'Chưa có chuyến công tác nào.' },
]

export default async function TripsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor({ roles: ['HR', 'LEADER'] })
  const sp = await searchParams
  const tab = (TABS.find((t) => t.key === str(sp.tab))?.key ?? 'ongoing') as TripTab
  const y = Number(str(sp.year))
  const year = y >= 2000 && y <= 2100 ? y : undefined
  const q = str(sp.q)
  const page = pageOf(sp.page)
  const data = await listTrips(actor, { tab, q, year, page })
  const qs = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ tab, q, year, ...o })) if (v !== undefined && v !== '') p.set(k, String(v))
    return `/trips?${p}`
  }
  const thisYear = Number(todayKey().slice(0, 4))
  const exportQs = new URLSearchParams({ tab, ...(year ? { year: String(year) } : {}) })
  return (
    <div className="space-y-6">
      <PageHeader
        title="Công tác nước ngoài"
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`/api/exports/trips?${exportQs}`}>Xuất Excel</a>
            </Button>
            {hasRole(actor, 'HR') ? (
              <Button asChild>
                <Link href="/trips/new">
                  <Plus strokeWidth={1.75} /> Tạo chuyến
                </Link>
              </Button>
            ) : null}
          </>
        }
      >
        <FilterBar>
          <SelectFilter name="year" label="Năm đi" options={Array.from({ length: 6 }, (_, i) => ({ value: String(thisYear + 1 - i), label: String(thisYear + 1 - i) }))} />
          <SearchFilter placeholder="Số quyết định, mục đích, người đi" />
        </FilterBar>
      </PageHeader>
      <LinkTabs
        active={tab}
        tabs={TABS.map((t) => ({ key: t.key, label: t.label, href: qs({ tab: t.key, page: undefined }), count: t.key === 'all' ? undefined : data.counts[t.key] }))}
      />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Số quyết định</TH>
              <TH>Quốc gia</TH>
              <TH>Mục đích</TH>
              <TH>Ngày đi – về</TH>
              <TH className="text-right">Số người</TH>
              <TH>Trưởng đoàn</TH>
              <TH>Trạng thái</TH>
            </TR>
          </THead>
          <TBody>
            {data.rows.length === 0 ? <EmptyRow colSpan={7}>{TABS.find((t) => t.key === tab)!.empty}</EmptyRow> : null}
            {data.rows.map((t) => (
              <TR key={t.id}>
                <TD>
                  <Link href={`/trips/${t.id}`} className="font-medium text-primary hover:underline">
                    {t.decisionNo}
                  </Link>
                </TD>
                <TD>{t.countries.join(', ')}</TD>
                <TD className="max-w-72 truncate" title={t.purpose}>
                  {t.purpose}
                </TD>
                <TD className="whitespace-nowrap">
                  {fmtDateKey(t.departOn)} – {fmtDateKey(t.returnOn)}
                </TD>
                <TD className="text-right tabular-nums">
                  {t.memberCount}
                  {t.status === 'RETURNED' || t.status === 'OVERDUE' ? <span className="text-xs text-muted-foreground"> ({t.reported} đã nộp BC)</span> : null}
                </TD>
                <TD>{t.leader ?? '—'}</TD>
                <TD>
                  <StatusBadge entity="trip" status={t.status} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => qs({ page: p })} />
    </div>
  )
}
