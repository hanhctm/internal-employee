import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { listHolidays } from '@/server/services/attendance'
import { PageHeader } from '@/components/layout/page-header'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DeleteHolidayButton, HolidayDialog } from '@/components/attendance/holiday-forms'
import { HOLIDAY_KIND_LABEL } from '@/lib/constants'
import { fmtWeekdayDate, todayKey } from '@/lib/time'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Ngày lễ' }

export default async function HolidaysPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePageActor({ roles: ['ADMIN', 'HR'] })
  const sp = await searchParams
  const y = Number(str(sp.year)) || Number(todayKey().slice(0, 4))
  const rows = await listHolidays(y)
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Ngày lễ năm ${y}`}
        crumbs={[{ label: 'Quản trị' }, { label: 'Ngày lễ' }]}
        description="Lịch nghỉ lễ, ngày nghỉ bù và ngày làm bù toàn đơn vị (vd. đi làm Thứ 7 bù nghỉ lễ)."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/holidays?year=${y - 1}`}>← {y - 1}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/holidays?year=${y + 1}`}>{y + 1} →</Link>
            </Button>
            <HolidayDialog />
          </>
        }
      />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Ngày</TH>
              <TH>Tên</TH>
              <TH>Loại</TH>
              <TH className="w-24 text-right">
                <span className="sr-only">Thao tác</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 ? <EmptyRow colSpan={4}>Chưa có ngày lễ nào trong năm {y}.</EmptyRow> : null}
            {rows.map((h) => (
              <TR key={h.date}>
                <TD className="whitespace-nowrap">{fmtWeekdayDate(h.date)}</TD>
                <TD>{h.name}</TD>
                <TD>
                  <Badge tone={h.kind === 'COMPENSATORY_WORKDAY' ? 'warning' : 'info'}>{HOLIDAY_KIND_LABEL[h.kind]}</Badge>
                </TD>
                <TD className="text-right whitespace-nowrap">
                  <HolidayDialog initial={h} />
                  <DeleteHolidayButton date={h.date} name={h.name} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  )
}
