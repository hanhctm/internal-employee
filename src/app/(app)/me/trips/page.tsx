import type { Metadata } from 'next'
import { FileText } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { myTrips } from '@/server/services/trips'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/status-badge'
import { EmptyTab } from '@/components/employees/profile-sections'
import { TripReportSheet } from '@/components/trips/report-sheet'
import { fmtDateKey, fmtDateTime } from '@/lib/time'

export const metadata: Metadata = { title: 'Công tác của tôi' }

export default async function MyTripsPage() {
  const actor = await requirePageActor()
  const trips = await myTrips(actor)
  return (
    <div className="space-y-6">
      <PageHeader title="Công tác của tôi" description="Các chuyến công tác nước ngoài bạn có tên. Sau khi về, nộp báo cáo kết quả trong hạn." />
      {!trips.length ? <EmptyTab text="Bạn chưa có chuyến công tác nước ngoài." /> : null}
      <ul className="space-y-3">
        {trips.map((t) => (
          <li key={t.id} id={t.id} className="scroll-mt-20">
            <Card className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{t.countries.join(', ')}{t.cities ? ` — ${t.cities}` : ''}</p>
                  <p className="text-sm text-muted-foreground">
                    {fmtDateKey(t.departOn)} – {fmtDateKey(t.returnOn)} · QĐ {t.decisionNo}
                    {t.isLeader ? ' · Trưởng đoàn' : ''}
                  </p>
                </div>
                <StatusBadge entity="trip" status={t.status} />
              </div>
              <p className="text-sm">{t.purpose}</p>
              {t.status === 'CANCELLED' && t.cancelledReason ? <p className="text-sm text-muted-foreground">Lý do hủy: {t.cancelledReason}</p> : null}
              {t.submittedAt ? (
                <div className="space-y-1 rounded-md bg-success p-3 text-sm text-success-foreground">
                  <p className="font-medium">Đã nộp báo cáo lúc {fmtDateTime(t.submittedAt)}</p>
                  {t.file ? (
                    <a href={`/api/files/${t.file.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                      <FileText className="size-4" strokeWidth={1.75} aria-hidden /> {t.file.name}
                    </a>
                  ) : null}
                  {t.canSubmit ? (
                    <div className="pt-1">
                      <TripReportSheet tripId={t.id} decisionNo={t.decisionNo} resubmit initialSummary={t.summary} />
                    </div>
                  ) : null}
                </div>
              ) : t.canSubmit ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Badge tone={t.daysLeft < 0 ? 'danger' : t.daysLeft <= 3 ? 'warning' : 'info'}>
                    {t.daysLeft < 0 ? `Quá hạn ${-t.daysLeft} ngày (hạn ${fmtDateKey(t.reportDueOn)})` : `Còn ${t.daysLeft} ngày — hạn ${fmtDateKey(t.reportDueOn)}`}
                  </Badge>
                  <TripReportSheet tripId={t.id} decisionNo={t.decisionNo} resubmit={false} initialSummary={null} />
                </div>
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  )
}
