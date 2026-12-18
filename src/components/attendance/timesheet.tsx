import Link from 'next/link'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { StatusBadge } from '@/components/status-badge'
import { Badge } from '@/components/ui/badge'
import { DAY_TYPE_LABEL } from '@/lib/constants'
import { fmtDateKey, fmtTime, fmtWeekdayDate, type DateKey } from '@/lib/time'
import { cn } from '@/lib/utils'

type Row = {
  date: DateKey
  dayType: keyof typeof DAY_TYPE_LABEL
  firstIn: Date | null
  lastOut: Date | null
  minutesLate: number
  minutesEarly: number
  isAbsent: boolean
  incident: { id: string; status: string; minutesLate: number } | null
}
export type TimesheetData = {
  rows: Row[]
  summary: { workDays: number; absentDays: number; lateCount: number; counted: number; lateMinutes: number; madeUpMinutes: number }
}

function dayLabel(r: Row) {
  if (r.isAbsent) return <Badge tone="danger">Vắng</Badge>
  const tone = r.dayType === 'WORKDAY' ? 'neutral' : r.dayType === 'WEEKEND' ? 'neutral' : 'info'
  return <Badge tone={tone}>{DAY_TYPE_LABEL[r.dayType]}</Badge>
}

/** Bảng công tháng (App Flow 4): bảng trên desktop, thẻ theo ngày trên mobile. `lateHref` null = chỉ xem. */
export function Timesheet({ data, lateHref, lastImport }: { data: TimesheetData; lateHref: ((id: string) => string) | null; lastImport?: DateKey | null }) {
  const { rows, summary } = data
  const lateCell = (r: Row) => {
    if (!r.incident) return r.minutesLate > 0 ? <span className="tabular-nums">{r.minutesLate}</span> : <span className="text-muted-foreground">—</span>
    const badge = <StatusBadge entity="late" status={r.incident.status} />
    return (
      <span className="inline-flex items-center gap-2">
        <span className="font-medium tabular-nums text-danger-foreground">{r.incident.minutesLate} phút</span>
        {lateHref ? (
          <Link href={lateHref(r.incident.id)} className="rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            {badge}
          </Link>
        ) : (
          badge
        )}
      </span>
    )
  }
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Ngày công', summary.workDays],
          ['Ngày vắng', summary.absentDays],
          ['Lượt trễ', summary.lateCount],
          ['Lượt tính ngưỡng', summary.counted],
          ['Tổng phút trễ', summary.lateMinutes],
          ['Phút đã bù', summary.madeUpMinutes],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {/* Desktop */}
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <Table>
          <THead>
            <TR>
              <TH>Ngày</TH>
              <TH>Loại ngày</TH>
              <TH className="text-right">Giờ vào</TH>
              <TH className="text-right">Giờ ra</TH>
              <TH>Trễ / giải trình</TH>
              <TH className="text-right">Về sớm (phút)</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 ? <EmptyRow colSpan={6}>Chưa có dữ liệu chấm công cho tháng này.</EmptyRow> : null}
            {rows.map((r) => (
              <TR key={r.date} className={cn(r.dayType === 'WEEKEND' && 'bg-muted/40 text-muted-foreground')}>
                <TD className="whitespace-nowrap">{fmtWeekdayDate(r.date)}</TD>
                <TD>{dayLabel(r)}</TD>
                <TD className="text-right tabular-nums">{r.firstIn ? fmtTime(r.firstIn) : '—'}</TD>
                <TD className="text-right tabular-nums">{r.lastOut ? fmtTime(r.lastOut) : '—'}</TD>
                <TD>{lateCell(r)}</TD>
                <TD className="text-right tabular-nums">{r.minutesEarly || '—'}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      {/* Mobile */}
      <ul className="space-y-2 md:hidden">
        {rows.length === 0 ? <li className="rounded-lg border border-border p-4 text-sm text-muted-foreground">Chưa có dữ liệu chấm công cho tháng này.</li> : null}
        {rows
          .filter((r) => r.dayType !== 'WEEKEND' || r.firstIn)
          .map((r) => (
            <li key={r.date} className={cn('rounded-lg border border-border bg-card p-3', r.incident && 'border-l-4 border-l-warning-foreground')}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{fmtWeekdayDate(r.date)}</span>
                {dayLabel(r)}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                <span className="tabular-nums text-muted-foreground">
                  {r.firstIn ? fmtTime(r.firstIn) : '—'} → {r.lastOut ? fmtTime(r.lastOut) : '—'}
                </span>
                {r.incident || r.minutesLate ? lateCell(r) : null}
              </div>
            </li>
          ))}
      </ul>
      {lastImport ? <p className="text-xs text-muted-foreground">Dữ liệu cập nhật đến ngày {fmtDateKey(lastImport)} (lần nhập chấm công gần nhất).</p> : null}
    </div>
  )
}
