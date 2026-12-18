import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { getMyLate } from '@/server/services/late'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/status-badge'
import { Countdown } from '@/components/attendance/countdown'
import { ExplanationForm } from '@/components/attendance/explanation-form'
import { SubmittedExplanation } from '@/components/attendance/late-view'
import { fmtDateTime, fmtDeadline, fmtTime, fmtWeekdayDate } from '@/lib/time'

export const metadata: Metadata = { title: 'Giải trình đi trễ' }

export default async function LatePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageActor()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  let r: Awaited<ReturnType<typeof getMyLate>>
  try {
    r = await getMyLate(actor, id)
  } catch (e) {
    if (e instanceof NotFoundError) notFound()
    if (e instanceof ForbiddenError) redirect('/403')
    throw e
  }
  const ex = r.explanation
  const initial = {
    reasonCode: ex?.reasonCode ?? '',
    content: ex?.content ?? '',
    actualInTime: r.actualInHHmm,
    evidence: r.evidence ? { id: r.evidence.id, name: r.evidence.name, size: r.evidence.size } : null,
  }
  const facts: [string, React.ReactNode][] = [
    ['Giờ vào ca', fmtTime(r.shiftStartAt)],
    ['Giờ chấm công', fmtTime(r.firstInAt)],
    ['Số phút trễ', <span key="m" className="font-semibold text-danger-foreground">{r.minutesLate} phút</span>],
    ['Trong tháng', `Lượt thứ ${r.nth}`],
  ]
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title={`Đi trễ ${fmtWeekdayDate(r.workDateKey)}`}
        crumbs={[{ label: 'Chấm công của tôi', href: `/me/attendance?month=${r.workDateKey.slice(0, 7)}` }, { label: 'Giải trình đi trễ' }]}
      />
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge entity="late" status={r.status} />
          {r.status === 'PENDING' && !r.overdue ? (
            <span className="text-sm text-muted-foreground">
              Hạn {fmtDeadline(r.explanationDueAt)} · <Countdown to={r.explanationDueAt.toISOString()} />
            </span>
          ) : null}
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 text-base font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {r.overdue || r.status === 'EXPIRED' ? (
        <Alert tone="danger" title="Không giải trình">
          Đã quá hạn giải trình lúc {fmtDeadline(r.explanationDueAt)}. Lượt trễ được tính vào ngưỡng cảnh báo. Bạn vẫn có thể đăng ký làm bù.
          <div className="mt-3">
            <Button asChild size="sm" variant="outline">
              <Link href={`/me/makeup/new?late=${r.id}`}>Đăng ký công bù</Link>
            </Button>
          </div>
        </Alert>
      ) : null}
      {r.status === 'CANCELLED' ? <Alert tone="info">Lượt trễ đã được hủy (nghỉ có phép, công tác hoặc dữ liệu chấm công được cập nhật). Không cần giải trình.</Alert> : null}
      {r.status === 'MAKEUP_PENDING' || r.status === 'MADE_UP' ? (
        <Alert tone={r.status === 'MADE_UP' ? 'success' : 'info'}>
          {r.status === 'MADE_UP' ? 'Lượt trễ này đã được bù đủ giờ, không tính vào ngưỡng cảnh báo.' : 'Lượt trễ này đang được xử lý qua đăng ký công bù; hạn giải trình tạm dừng.'}
          {r.makeupRequestId ? (
            <>
              {' '}
              <Link href={`/me/makeup/${r.makeupRequestId}`} className="font-medium underline">
                Xem đăng ký công bù
              </Link>
            </>
          ) : null}
        </Alert>
      ) : null}

      {r.status === 'PENDING' && !r.overdue ? (
        <Card className="p-4 sm:p-5">
          <ExplanationForm id={r.id} reasons={r.reasons} initial={initial} firstInHHmm={fmtTime(r.firstInAt)} />
        </Card>
      ) : null}

      {ex && r.status !== 'PENDING' ? (
        <Card className="p-4 sm:p-5">
          <SubmittedExplanation id={r.id} reasons={r.reasons} initial={initial} firstInHHmm={fmtTime(r.firstInAt)} canEdit={r.status === 'SUBMITTED'}>
            <div className="space-y-3 text-sm">
              <h2 className="text-base font-semibold">Giải trình đã gửi</h2>
              <p>
                <span className="text-muted-foreground">Lý do: </span>
                {ex.reason.name}
                {r.actualInHHmm ? ` · giờ vào thực tế ${r.actualInHHmm}` : ''}
              </p>
              <p className="whitespace-pre-wrap">{ex.content}</p>
              {r.evidence ? (
                <p>
                  <a href={`/api/files/${r.evidence.id}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    {r.evidence.name}
                  </a>
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">Gửi lúc {fmtDateTime(ex.submittedAt)}</p>
              {ex.decision ? (
                <Alert tone={ex.decision === 'ACCEPTED' ? 'success' : 'danger'} title={ex.decision === 'ACCEPTED' ? 'Được chấp nhận' : 'Không chấp nhận'}>
                  {ex.decisionNote ? <p>{ex.decisionNote}</p> : null}
                  <p className="text-xs">
                    {r.deciderName ?? ''} · {ex.decidedAt ? fmtDateTime(ex.decidedAt) : ''}
                  </p>
                </Alert>
              ) : (
                <p className="text-muted-foreground">Đang chờ {r.approver.fullName} duyệt. Bạn có thể sửa cho đến khi được duyệt.</p>
              )}
            </div>
          </SubmittedExplanation>
        </Card>
      ) : null}
    </div>
  )
}
