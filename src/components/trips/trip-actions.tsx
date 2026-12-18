'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAction } from '@/components/use-action'
import { cancelTripAction, setActualReturnAction } from '@/server/actions/trips'
import { todayKey } from '@/lib/time'

/** “Ghi ngày về thực tế” và “Hủy chuyến” (App Flow 6, chi tiết chuyến). */
export function TripActions({ id, decisionNo, departOn, actualReturnOn }: { id: string; decisionNo: string; departOn: string; actualReturnOn: string | null }) {
  const router = useRouter()
  const act = useAction()
  const [dlg, setDlg] = React.useState<null | 'return' | 'cancel'>(null)
  const [date, setDate] = React.useState(actualReturnOn ?? '')
  const [reason, setReason] = React.useState('')
  const close = () => setDlg(null)
  const done = (msg: string) => {
    toast.success(msg)
    close()
    router.refresh()
  }
  return (
    <>
      <Button variant="outline" onClick={() => setDlg('return')}>
        Ghi ngày về thực tế
      </Button>
      <Button variant="outline" onClick={() => setDlg('cancel')}>
        Hủy chuyến
      </Button>
      <Dialog open={dlg !== null} onOpenChange={(o) => (o ? null : close())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dlg === 'cancel' ? `Hủy chuyến công tác ${decisionNo}?` : 'Ghi ngày về thực tế'}</DialogTitle>
            <DialogDescription>
              {dlg === 'cancel'
                ? 'Người đi nhận thông báo; các ngày đã đánh dấu “Công tác” trong bảng công được tính lại như ngày làm việc.'
                : 'Bảng công những ngày chênh lệch so với ngày về dự kiến được tính lại; hạn nộp báo cáo tính từ ngày này.'}
            </DialogDescription>
          </DialogHeader>
          {dlg === 'return' ? (
            <Field label="Ngày về thực tế" htmlFor="actual-return" required error={act.errors.actualReturnOn}>
              <Input id="actual-return" type="date" min={departOn} max={todayKey()} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          ) : (
            <Field label="Lý do hủy" htmlFor="cancel-reason" required error={act.errors.reason}>
              <Textarea id="cancel-reason" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Đóng
            </Button>
            {dlg === 'return' ? (
              <Button loading={act.pending} onClick={() => act.run(() => setActualReturnAction({ id, actualReturnOn: date }), { onOk: () => done('Đã ghi ngày về thực tế.') })}>
                Lưu
              </Button>
            ) : (
              <Button variant="destructive" loading={act.pending} onClick={() => act.run(() => cancelTripAction({ id, reason }), { onOk: () => done(`Đã hủy chuyến ${decisionNo}.`) })}>
                Hủy chuyến
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
