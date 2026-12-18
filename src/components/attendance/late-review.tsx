'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SheetBody, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/status-badge'
import { useAction } from '@/components/use-action'
import { getLateForReviewAction, reviewLateAction } from '@/server/actions/attendance'
import { fmtDateKey, fmtDateTime, fmtTime, fmtWeekdayDate } from '@/lib/time'
import { cn } from '@/lib/utils'

type Detail = Awaited<ReturnType<typeof getLateForReviewAction>> extends { ok: true; data: infer D } | { ok: false } ? D : never

/** Nội dung drawer duyệt giải trình (App Flow 5 — Hộp việc). */
export function LateReviewBody({ id, onDone }: { id: string; onDone: () => void }) {
  const router = useRouter()
  const [data, setData] = React.useState<Detail | null>(null)
  const [rejecting, setRejecting] = React.useState(false)
  const [note, setNote] = React.useState('')
  const load = useAction()
  const act = useAction()
  const { run: loadRun } = load

  React.useEffect(() => {
    loadRun(() => getLateForReviewAction(id), { onOk: (d) => setData(d as Detail) })
  }, [id, loadRun])

  const decide = (decision: 'ACCEPT' | 'REJECT') =>
    act.run(() => reviewLateAction({ ids: [id], decision, note }), {
      onOk: () => {
        toast.success(`${decision === 'ACCEPT' ? 'Đã chấp nhận' : 'Đã không chấp nhận'} giải trình của ${data?.employee.fullName ?? ''}`)
        onDone()
        router.refresh()
      },
    })

  const ex = data?.explanation
  return (
    <>
      <SheetHeader>
        <SheetTitle>{data ? `Giải trình đi trễ — ${data.employee.fullName}` : 'Giải trình đi trễ'}</SheetTitle>
        <SheetDescription>{data ? `${data.employee.code} · ${data.employee.orgUnit.name} · ${fmtWeekdayDate(data.workDateKey)}` : 'Đang tải…'}</SheetDescription>
      </SheetHeader>
      <SheetBody>
        {!data ? (
          <div className="space-y-2">
            <Skeleton className="h-8" />
            <Skeleton className="h-24" />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge entity="late" status={data.status} />
              {ex?.decidedAt ? <span className="text-xs text-muted-foreground">{data.deciderName} · {fmtDateTime(ex.decidedAt)}</span> : null}
            </div>
            <dl className="grid grid-cols-3 gap-3 rounded-md border border-border p-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Giờ vào ca</dt>
                <dd className="font-medium tabular-nums">{fmtTime(new Date(data.shiftStartAt))}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Giờ chấm công</dt>
                <dd className="font-medium tabular-nums">{fmtTime(new Date(data.firstInAt))}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Số phút trễ</dt>
                <dd className="font-semibold text-danger-foreground tabular-nums">{data.minutesLate}</dd>
              </div>
            </dl>
            {ex ? (
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-muted-foreground">Lý do: </span>
                  <span className="font-medium">{ex.reason.name}</span>
                  {data.actualInHHmm ? <span> · giờ vào thực tế <span className="font-medium tabular-nums">{data.actualInHHmm}</span></span> : null}
                </p>
                <p className="rounded-md bg-muted p-3 whitespace-pre-wrap">{ex.content}</p>
                <p className="text-xs text-muted-foreground">Gửi lúc {fmtDateTime(new Date(ex.submittedAt))}</p>
                {data.evidence ? (
                  data.evidence.mimeType.startsWith('image/') ? (
                    <a href={`/api/files/${data.evidence.id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-border" title="Mở ảnh lớn">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/files/${data.evidence.id}`} alt={data.evidence.name} className="h-56 w-full bg-muted object-contain" />
                    </a>
                  ) : (
                    <a href={`/api/files/${data.evidence.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md border border-border p-3 text-primary hover:underline">
                      <FileText className="size-4" aria-hidden /> {data.evidence.name}
                    </a>
                  )
                ) : null}
                {ex.decisionNote ? <p className="rounded-md bg-muted p-3">Ghi chú duyệt: {ex.decisionNote}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có giải trình.</p>
            )}
            <div className="space-y-2">
              <p className="text-sm font-medium">Lượt trễ tháng này của {data.employee.fullName}</p>
              <ul className="divide-y divide-border rounded-md border border-border text-sm">
                {data.month.map((m) => (
                  <li key={m.id} className={cn('flex items-center justify-between gap-2 px-3 py-2', m.id === data.id && 'bg-accent')}>
                    <span className="tabular-nums">
                      {fmtDateKey(m.workDateKey)} · {m.minutesLate} phút
                    </span>
                    <StatusBadge entity="late" status={m.status} />
                  </li>
                ))}
              </ul>
              <Link href={`/team/attendance?employee=${data.employee.id}&month=${data.workDateKey.slice(0, 7)}`} className="text-sm text-primary hover:underline">
                Xem bảng công
              </Link>
            </div>
            {data.canReview && rejecting ? (
              <Field label="Ghi chú (bắt buộc khi không chấp nhận)" htmlFor="lr-note" required error={act.errors.note}>
                <Textarea id="lr-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
              </Field>
            ) : null}
          </>
        )}
      </SheetBody>
      {data?.canReview ? (
        <SheetFooter>
          {rejecting ? (
            <>
              <Button variant="outline" onClick={() => setRejecting(false)} disabled={act.pending}>
                Quay lại
              </Button>
              <Button variant="destructive" onClick={() => decide('REJECT')} loading={act.pending}>
                Xác nhận không chấp nhận
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setRejecting(true)}>
                Không chấp nhận
              </Button>
              <Button onClick={() => decide('ACCEPT')} loading={act.pending}>
                Chấp nhận
              </Button>
            </>
          )}
        </SheetFooter>
      ) : null}
    </>
  )
}
