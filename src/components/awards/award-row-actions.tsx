'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { TextField, useForm } from '@/components/employees/form-bits'
import { useAction } from '@/components/use-action'
import { deleteAwardAction, updateAwardAction } from '@/server/actions/awards'

type Award = { id: string; employeeName: string; typeName: string; period: string; decisionNo: string; decisionDate: string; awardLevel: string | null; amount: number | null; note: string | null; decisionFileId: string | null }

/** Sửa thông tin quyết định / xóa một bản ghi khen thưởng (HR). */
export function AwardRowActions({ a }: { a: Award }) {
  const router = useRouter()
  const act = useAction()
  const [dlg, setDlg] = React.useState<null | 'edit' | 'delete'>(null)
  const { v, set } = useForm({ decisionNo: a.decisionNo, decisionDate: a.decisionDate, awardLevel: a.awardLevel ?? '', amount: a.amount != null ? String(a.amount) : '', note: a.note ?? '' })
  const close = () => setDlg(null)
  const done = () => {
    close()
    router.refresh()
  }
  return (
    <div className="flex justify-end gap-1">
      <Button size="sm" variant="ghost" aria-label={`Sửa khen thưởng của ${a.employeeName}`} onClick={() => setDlg('edit')}>
        <Pencil strokeWidth={1.75} />
      </Button>
      <Button size="sm" variant="ghost" aria-label={`Xóa khen thưởng của ${a.employeeName}`} onClick={() => setDlg('delete')}>
        <Trash2 strokeWidth={1.75} />
      </Button>
      <Dialog open={dlg !== null} onOpenChange={(o) => (o ? null : close())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dlg === 'delete' ? `Xóa ${a.typeName} của ${a.employeeName}?` : `Sửa khen thưởng — ${a.employeeName}`}</DialogTitle>
            <DialogDescription>
              {a.typeName} · {a.period}. {dlg === 'delete' ? 'Bản ghi bị xóa khỏi hồ sơ; thao tác được ghi nhật ký.' : 'Danh hiệu và đợt không đổi được — xóa rồi nhập lại nếu sai.'}
            </DialogDescription>
          </DialogHeader>
          {dlg === 'edit' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="ae-no" label="Số quyết định" required value={v.decisionNo} onChange={(x) => set('decisionNo', x)} error={act.errors.decisionNo} />
              <TextField id="ae-date" label="Ngày quyết định" type="date" required value={v.decisionDate} onChange={(x) => set('decisionDate', x)} error={act.errors.decisionDate} />
              <TextField id="ae-level" label="Cấp khen" value={v.awardLevel} onChange={(x) => set('awardLevel', x)} error={act.errors.awardLevel} />
              <TextField id="ae-amount" label="Tiền thưởng (đồng)" inputMode="numeric" value={v.amount} onChange={(x) => set('amount', x.replace(/\D/g, ''))} error={act.errors.amount} />
              <TextField id="ae-note" label="Ghi chú" className="sm:col-span-2" value={v.note} onChange={(x) => set('note', x)} error={act.errors.note} />
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Hủy
            </Button>
            {dlg === 'delete' ? (
              <Button variant="destructive" loading={act.pending} onClick={() => act.run(() => deleteAwardAction({ id: a.id }), { success: 'Đã xóa bản ghi khen thưởng.', onOk: done })}>
                Xóa
              </Button>
            ) : (
              <Button
                loading={act.pending}
                onClick={() => act.run(() => updateAwardAction({ id: a.id, ...v, amount: v.amount ? Number(v.amount) : null, decisionFileId: a.decisionFileId }), { success: 'Đã lưu.', onOk: done })}
              >
                Lưu
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
