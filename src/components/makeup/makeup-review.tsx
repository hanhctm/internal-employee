'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SheetBody, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/status-badge'
import { useAction } from '@/components/use-action'
import { confirmShortfallAction, decideMakeupAction, getMakeupAction } from '@/server/actions/makeup'
import { MakeupDetail, MonthLates } from './makeup-detail'

type Detail = Awaited<ReturnType<typeof getMakeupAction>> extends { ok: true; data: infer D } | { ok: false } ? D : never
type Mode = null | 'NEEDS_INFO' | 'REJECT' | 'FAILED'

const MODE_TEXT = {
  NEEDS_INFO: { label: 'Ghi chú yêu cầu bổ sung', confirm: 'Gửi yêu cầu bổ sung' },
  REJECT: { label: 'Lý do từ chối', confirm: 'Xác nhận từ chối' },
  FAILED: { label: 'Lý do không xác nhận', confirm: 'Xác nhận không đạt' },
} as const

/** Drawer duyệt công bù (App Flow 5): Duyệt / Yêu cầu bổ sung / Từ chối; bù thiếu: Xác nhận đã bù / Không xác nhận. */
export function MakeupReviewBody({ id, onDone }: { id: string; onDone: () => void }) {
  const router = useRouter()
  const [data, setData] = React.useState<Detail | null>(null)
  const [mode, setMode] = React.useState<Mode>(null)
  const [note, setNote] = React.useState('')
  const load = useAction()
  const act = useAction()
  const { run: loadRun } = load

  React.useEffect(() => {
    loadRun(() => getMakeupAction(id), { onOk: (d) => setData(d as Detail) })
  }, [id, loadRun])

  const done = (msg: string) => {
    toast.success(msg)
    onDone()
    router.refresh()
  }
  const decide = (decision: 'APPROVE' | 'NEEDS_INFO' | 'REJECT') =>
    act.run(() => decideMakeupAction({ id, decision, note }), {
      onOk: (r) => done(`${decision === 'APPROVE' ? 'Đã duyệt' : decision === 'NEEDS_INFO' ? 'Đã yêu cầu bổ sung' : 'Đã từ chối'} đăng ký công bù của ${r.name}`),
    })
  const confirm = (decision: 'COMPLETED' | 'FAILED') =>
    act.run(() => confirmShortfallAction({ id, decision, note }), {
      onOk: (r) => done(`${decision === 'COMPLETED' ? 'Đã xác nhận đã bù' : 'Đã ghi nhận không đạt'} cho ${r.name}`),
    })

  const firstKey = data?.targets[0]?.dateKey ?? data?.sessions[0]?.dateKey
  return (
    <>
      <SheetHeader>
        <SheetTitle>{data ? `Công bù — ${data.employee.fullName}` : 'Đăng ký công bù'}</SheetTitle>
        <SheetDescription>{data ? `${data.employee.code} · ${data.employee.orgUnit.name}` : 'Đang tải…'}</SheetDescription>
      </SheetHeader>
      <SheetBody>
        {!data ? (
          <div className="space-y-2">
            <Skeleton className="h-8" />
            <Skeleton className="h-24" />
          </div>
        ) : (
          <>
            <StatusBadge entity="makeup" status={data.status} />
            {data.status === 'SHORTFALL' ? (
              <p className="rounded-md bg-warning p-3 text-sm text-warning-foreground">
                Bù thiếu: thực tế {data.actualTotal}/{data.requiredMinutes} phút. Xác nhận đã bù nếu phần thiếu đã được bù bằng cách khác; không xác nhận thì các lượt trễ trở về trạng thái trước khi đăng ký.
              </p>
            ) : null}
            <MakeupDetail d={data} />
            <MonthLates rows={data.month} name={data.employee.fullName} highlight={new Set(data.targets.map((t) => t.lateIncidentId ?? ''))} />
            {firstKey ? (
              <Link href={`/team/attendance?employee=${data.employee.id}&month=${firstKey.slice(0, 7)}`} className="text-sm text-primary hover:underline">
                Xem bảng công
              </Link>
            ) : null}
            {mode ? (
              <Field label={MODE_TEXT[mode].label} htmlFor="mk-note" required error={act.errors.note}>
                <Textarea id="mk-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
              </Field>
            ) : null}
          </>
        )}
      </SheetBody>
      {data && (data.canDecide || data.canConfirm) ? (
        <SheetFooter className="flex-wrap">
          {mode ? (
            <>
              <Button variant="outline" onClick={() => setMode(null)} disabled={act.pending}>
                Quay lại
              </Button>
              <Button
                variant={mode === 'NEEDS_INFO' ? 'default' : 'destructive'}
                loading={act.pending}
                onClick={() => (mode === 'FAILED' ? confirm('FAILED') : decide(mode))}
              >
                {MODE_TEXT[mode].confirm}
              </Button>
            </>
          ) : data.canDecide ? (
            <>
              <Button variant="outline" onClick={() => setMode('REJECT')}>
                Từ chối
              </Button>
              <Button variant="outline" onClick={() => setMode('NEEDS_INFO')}>
                Yêu cầu bổ sung
              </Button>
              <Button onClick={() => decide('APPROVE')} loading={act.pending}>
                Duyệt
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setMode('FAILED')}>
                Không xác nhận
              </Button>
              <Button onClick={() => confirm('COMPLETED')} loading={act.pending}>
                Xác nhận đã bù
              </Button>
            </>
          )}
        </SheetFooter>
      ) : null}
    </>
  )
}
