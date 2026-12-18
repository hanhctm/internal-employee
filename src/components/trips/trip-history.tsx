import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { StatusBadge } from '@/components/status-badge'
import { EmptyTab } from '@/components/employees/profile-sections'
import { fmtDateKey } from '@/lib/time'
import type { employeeTrips } from '@/server/services/trips'

/** Tab Công tác trong hồ sơ (chỉ xem). */
export function TripHistory({ items, linkToTrip, emptyText = 'Chưa có dữ liệu.' }: { items: Awaited<ReturnType<typeof employeeTrips>>; linkToTrip: boolean; emptyText?: string }) {
  if (items === null) return <EmptyTab text="Thông tin công tác nước ngoài chỉ dành cho phòng Nhân sự và Ban lãnh đạo." />
  if (!items.length) return <EmptyTab text={emptyText} />
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <THead>
          <TR>
            <TH>Quốc gia</TH>
            <TH>Thời gian</TH>
            <TH>Mục đích</TH>
            <TH>Quyết định</TH>
            <TH>Trạng thái</TH>
          </TR>
        </THead>
        <TBody>
          {items.map((t) => (
            <TR key={t.id}>
              <TD>
                {t.countries.join(', ')} {t.isLeader ? <Badge tone="info">Trưởng đoàn</Badge> : null}
              </TD>
              <TD className="whitespace-nowrap">
                {fmtDateKey(t.departOn)} – {fmtDateKey(t.returnOn)}
              </TD>
              <TD className="max-w-80">{t.purpose}</TD>
              <TD>
                {linkToTrip ? (
                  <Link href={`/trips/${t.id}`} className="text-primary hover:underline">
                    {t.decisionNo}
                  </Link>
                ) : (
                  t.decisionNo
                )}
              </TD>
              <TD>
                <StatusBadge entity="trip" status={t.status} />
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  )
}
