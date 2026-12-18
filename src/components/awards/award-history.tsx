import { FileText } from 'lucide-react'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { EmptyTab } from '@/components/employees/profile-sections'
import { fmtDateKey, fmtMoney } from '@/lib/time'
import type { employeeAwards } from '@/server/services/awards'

/** Tab Thành tích trong hồ sơ (FR-4.6). */
export function AwardHistory({ items, emptyText = 'Chưa có dữ liệu.' }: { items: Awaited<ReturnType<typeof employeeAwards>>; emptyText?: string }) {
  if (!items.length) return <EmptyTab text={emptyText} />
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <THead>
          <TR>
            <TH>Danh hiệu / hình thức</TH>
            <TH>Đợt</TH>
            <TH>Quyết định</TH>
            <TH>Cấp khen</TH>
            <TH className="text-right">Tiền thưởng</TH>
          </TR>
        </THead>
        <TBody>
          {items.map((a) => (
            <TR key={a.id}>
              <TD className="font-medium">
                {a.type}
                {a.note ? <div className="text-xs font-normal text-muted-foreground">{a.note}</div> : null}
              </TD>
              <TD>{a.period}</TD>
              <TD className="whitespace-nowrap">
                {a.decisionFileId ? (
                  <a href={`/api/files/${a.decisionFileId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    <FileText className="size-4" strokeWidth={1.75} aria-hidden /> {a.decisionNo}
                  </a>
                ) : (
                  a.decisionNo
                )}{' '}
                <span className="text-xs text-muted-foreground">({fmtDateKey(a.decisionDate)})</span>
              </TD>
              <TD>{a.awardLevel ?? '—'}</TD>
              <TD className="text-right tabular-nums">{a.amount != null ? fmtMoney(a.amount) : '—'}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  )
}
