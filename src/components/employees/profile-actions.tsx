'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { UserX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { useAction } from '@/components/use-action'
import { markEmployeeLeftAction, markProfileReviewedAction, skipWelcomeAction } from '@/server/actions/employees'
import { cancelProfileChangeAction } from '@/server/actions/profile'
import { todayKey } from '@/lib/time'

/** “Cho nghỉ việc”: trạng thái Nghỉ việc, khóa tài khoản, loại khỏi kỳ xếp loại từ tháng sau. */
export function MarkLeftDialog({ employeeId, name }: { employeeId: string; name: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [leftOn, setLeftOn] = React.useState(todayKey())
  const [note, setNote] = React.useState('')
  const { pending, errors: fe, run } = useAction()
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <UserX strokeWidth={1.75} /> Cho nghỉ việc
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cho nghỉ việc</DialogTitle>
            <DialogDescription>
              {name} chuyển sang trạng thái Nghỉ việc. Tài khoản bị khóa ngay và nhân viên không còn trong kỳ xếp loại từ tháng sau ngày nghỉ.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Ngày nghỉ việc" htmlFor="left-on" required error={fe.leftOn}>
              <Input id="left-on" type="date" value={leftOn} onChange={(e) => setLeftOn(e.target.value)} />
            </Field>
            <Field label="Ghi chú" htmlFor="left-note" error={fe.note}>
              <Textarea id="left-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Số quyết định, lý do…" />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              onClick={() =>
                run(() => markEmployeeLeftAction({ employeeId, leftOn, note }), {
                  success: 'Đã chuyển nhân viên sang trạng thái nghỉ việc.',
                  onOk: () => {
                    setOpen(false)
                    router.refresh()
                  },
                })
              }
            >
              Xác nhận nghỉ việc
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function CancelRequestButton({ id }: { id: string }) {
  const router = useRouter()
  const { pending, run } = useAction()
  return (
    <Button variant="ghost" size="sm" loading={pending} onClick={() => run(() => cancelProfileChangeAction(id), { success: 'Đã hủy đề nghị.', onOk: () => router.refresh() })}>
      Hủy đề nghị
    </Button>
  )
}

/** /welcome: “Thông tin đã đúng” → ghi profile_reviewed_at; “Để sau” → tăng số lần bỏ qua. */
export function WelcomeActions() {
  const router = useRouter()
  const confirm = useAction()
  const skip = useAction()
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button variant="outline" loading={skip.pending} onClick={() => skip.run(() => skipWelcomeAction(), { onOk: () => router.push('/dashboard') })}>
        Để sau
      </Button>
      <Button loading={confirm.pending} onClick={() => confirm.run(() => markProfileReviewedAction(), { success: 'Cảm ơn bạn đã kiểm tra hồ sơ.', onOk: () => router.push('/dashboard') })}>
        Thông tin đã đúng
      </Button>
    </div>
  )
}
