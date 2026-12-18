import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { getMakeup, makeupFormData } from '@/server/services/makeup'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { StatusBadge } from '@/components/status-badge'
import { MakeupDetail } from '@/components/makeup/makeup-detail'
import { MakeupForm } from '@/components/makeup/makeup-form'
import { CancelMakeupButton } from '@/components/makeup/cancel-makeup'

export const metadata: Metadata = { title: 'Đăng ký công bù' }

const STATUS_NOTE: Record<string, { tone: 'info' | 'success' | 'warning' | 'danger'; text: string }> = {
  PENDING: { tone: 'info', text: 'Đang chờ quản lý duyệt. Các lượt trễ trong đăng ký tạm dừng tính hạn giải trình.' },
  APPROVED: { tone: 'info', text: 'Đã duyệt. Sau các buổi bù, hệ thống đối chiếu với dữ liệu chấm công để xác nhận số giờ đã bù.' },
  COMPLETED: { tone: 'success', text: 'Đã bù đủ. Các lượt trễ trong đăng ký không tính vào ngưỡng cảnh báo.' },
  SHORTFALL: { tone: 'warning', text: 'Bù thiếu so với số phút cần bù. Đang chờ quản lý xác nhận.' },
  REJECTED: { tone: 'danger', text: 'Đăng ký bị từ chối. Các lượt trễ đã trở về trạng thái trước khi đăng ký.' },
  FAILED: { tone: 'danger', text: 'Không đạt: quản lý không xác nhận phần bù thiếu. Các lượt trễ đã trở về trạng thái trước khi đăng ký.' },
  CANCELLED: { tone: 'info', text: 'Bạn đã hủy đăng ký này.' },
}

export default async function MakeupDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageActor()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  let d: Awaited<ReturnType<typeof getMakeup>>
  try {
    d = await getMakeup(actor, id)
  } catch (e) {
    if (e instanceof NotFoundError) notFound()
    if (e instanceof ForbiddenError) redirect('/403')
    throw e
  }
  if (!d.isOwner) redirect(`/inbox?type=makeup&id=makeup:${d.id}`)
  const note = STATUS_NOTE[d.status]
  const form = d.canEdit ? await makeupFormData(actor, d.id) : null
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title="Đăng ký công bù"
        crumbs={[{ label: 'Công bù', href: '/me/makeup' }, { label: 'Chi tiết' }]}
        actions={d.canCancel ? <CancelMakeupButton id={d.id} /> : undefined}
      />
      <div className="flex items-center gap-2">
        <StatusBadge entity="makeup" status={d.status} />
      </div>
      {d.status === 'NEEDS_INFO' ? (
        <Alert tone="warning" title="Quản lý yêu cầu bổ sung">
          {d.decisionNote}
        </Alert>
      ) : note ? (
        <Alert tone={note.tone}>{note.text}</Alert>
      ) : null}
      {form ? (
        <Card className="p-4 sm:p-5">
          <MakeupForm
            lates={form.lates}
            withinDays={form.withinDays}
            maxFileMb={form.maxFileMb}
            today={form.today}
            initial={{
              id: d.id,
              lateIds: d.targets.map((t) => t.lateIncidentId).filter((x): x is string => !!x),
              extras: d.targets.filter((t) => t.kind !== 'LATE').map((t) => ({ date: t.dateKey, kind: t.kind as 'ABSENT' | 'EARLY_LEAVE', minutes: String(t.minutes) })),
              sessions: d.sessions.map((s) => ({ date: s.dateKey, start: s.start, end: s.end })),
              workDescription: d.workDescription,
              planFile: d.planFile ? { id: d.planFile.id, name: d.planFile.name, size: d.planFile.size } : null,
            }}
          />
        </Card>
      ) : (
        <Card className="p-4 sm:p-5">
          <MakeupDetail d={d} ownerView />
        </Card>
      )}
    </div>
  )
}
