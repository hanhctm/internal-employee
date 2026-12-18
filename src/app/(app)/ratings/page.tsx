import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { hasRole } from '@/server/actor'
import { listPeriods } from '@/server/services/ratings'
import { PageHeader } from '@/components/layout/page-header'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/status-badge'
import { fmtDateKey, fmtMonth } from '@/lib/time'

export const metadata: Metadata = { title: 'Xếp loại tháng' }

export default async function RatingsPage() {
  const actor = await requirePageActor({ roles: ['MANAGER', 'HR', 'LEADER'] })
  const periods = await listPeriods(actor)
  const all = hasRole(actor, 'HR', 'LEADER')
  return (
    <div className="space-y-6">
      <PageHeader
        title="Xếp loại tháng"
        description={
          all
            ? 'Kỳ xếp loại mở ngày 1 hằng tháng cho tháng trước. Tiến độ tính trên toàn đơn vị.'
            : 'Các kỳ có nhân viên bạn xếp loại. Kỳ mới mở ngày 1 hằng tháng cho tháng trước.'
        }
      />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Tháng</TH>
              <TH>Trạng thái</TH>
              <TH>Hạn nộp</TH>
              <TH className="text-right">{all ? 'Đã xếp (toàn đơn vị)' : 'Đã xếp'}</TH>
              {!all || periods.some((p) => p.mine) ? <TH>Phần của bạn</TH> : null}
              <TH />
            </TR>
          </THead>
          <TBody>
            {periods.length === 0 ? <EmptyRow colSpan={6}>Chưa có kỳ xếp loại nào. Kỳ đầu tiên mở vào ngày 1 tháng tới.</EmptyRow> : null}
            {periods.map((p) => (
              <TR key={p.id}>
                <TD className="font-medium">
                  <Link href={`/ratings/${p.month}`} className="hover:underline">
                    {fmtMonth(p.month)}
                  </Link>
                </TD>
                <TD>
                  <StatusBadge entity="period" status={p.status} />
                </TD>
                <TD>{fmtDateKey(p.dueOn)}</TD>
                <TD className="text-right tabular-nums">
                  {p.rated}/{p.total}
                </TD>
                {!all || periods.some((x) => x.mine) ? (
                  <TD>{p.mine && (p.submitted || p.status !== 'CLOSED') ? <Badge tone={p.submitted ? 'success' : 'warning'}>{p.submitted ? 'Đã nộp' : 'Chưa nộp'}</Badge> : <span className="text-muted-foreground">—</span>}</TD>
                ) : null}
                <TD className="text-right">
                  <Link href={`/ratings/${p.month}`} className="text-sm text-primary hover:underline">
                    {p.status === 'CLOSED' ? 'Xem' : p.mine ? 'Xếp loại' : 'Mở bảng'}
                  </Link>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  )
}
