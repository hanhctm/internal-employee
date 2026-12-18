'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { EmployeePicker, type PickedEmployee } from '@/components/employee-picker'
import { useAction } from '@/components/use-action'
import { deleteLeaveAction, upsertLeaveAction } from '@/server/actions/attendance'
import { DAY_PART_LABEL, LEAVE_TYPES } from '@/lib/constants'

type Leave = { id?: string; employee: PickedEmployee | null; fromDate: string; toDate: string; part: 'FULL' | 'AM' | 'PM'; leaveType: string; note: string }

export function LeaveDialog({ initial }: { initial?: Leave }) {
  const router = useRouter()
  const empty: Leave = { employee: null, fromDate: '', toDate: '', part: 'FULL', leaveType: LEAVE_TYPES[0], note: '' }
  const [open, setOpen] = React.useState(false)
  const [v, setV] = React.useState<Leave>(initial ?? empty)
  const act = useAction()
  const set = <K extends keyof Leave>(k: K, val: Leave[K]) => setV((c) => ({ ...c, [k]: val }))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    act.run(
      () => upsertLeaveAction({ id: v.id, employeeId: v.employee?.id, fromDate: v.fromDate, toDate: v.toDate || v.fromDate, part: v.part, leaveType: v.leaveType, note: v.note }),
      {
        onOk: (r) => {
          const c = (r as { cancelled: number }).cancelled
          toast.success(c ? `Đã lưu ngày nghỉ. ${c} lượt trễ trùng ngày đã chuyển sang “Đã hủy (nghỉ có phép)”.` : 'Đã lưu ngày nghỉ.')
          setOpen(false)
          if (!initial) setV(empty)
          router.refresh()
        },
      },
    )
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {initial ? (
        <Button size="icon" variant="ghost" aria-label={`Sửa ngày nghỉ của ${initial.employee?.fullName}`} onClick={() => setOpen(true)}>
          <Pencil className="size-4" />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Thêm ngày nghỉ
        </Button>
      )}
      <DialogContent>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{initial ? 'Sửa ngày nghỉ có phép' : 'Thêm ngày nghỉ có phép'}</DialogTitle>
            <DialogDescription>Ngày nghỉ được loại trừ khi tính đi trễ. Lượt trễ đã có trong những ngày này sẽ tự hủy.</DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-4">
            <Field label="Nhân viên" htmlFor="lv-emp" required error={act.errors.employeeId}>
              {initial ? <p className="text-sm font-medium">{initial.employee?.fullName}</p> : <EmployeePicker id="lv-emp" value={v.employee} onChange={(e) => set('employee', e)} invalid={!!act.errors.employeeId} />}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Từ ngày" htmlFor="lv-from" required error={act.errors.fromDate}>
                <Input id="lv-from" type="date" value={v.fromDate} onChange={(e) => set('fromDate', e.target.value)} />
              </Field>
              <Field label="Đến ngày" htmlFor="lv-to" required error={act.errors.toDate}>
                <Input id="lv-to" type="date" value={v.toDate} min={v.fromDate} onChange={(e) => set('toDate', e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Buổi" htmlFor="lv-part" required error={act.errors.part}>
                <NativeSelect id="lv-part" value={v.part} onChange={(e) => set('part', e.target.value as Leave['part'])}>
                  {(Object.keys(DAY_PART_LABEL) as Leave['part'][]).map((k) => (
                    <option key={k} value={k}>
                      {DAY_PART_LABEL[k]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Loại nghỉ" htmlFor="lv-type" required error={act.errors.leaveType}>
                <NativeSelect id="lv-type" value={v.leaveType} onChange={(e) => set('leaveType', e.target.value)}>
                  {LEAVE_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <Field label="Ghi chú" htmlFor="lv-note" error={act.errors.note}>
              <Textarea id="lv-note" rows={2} value={v.note} onChange={(e) => set('note', e.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={act.pending}>
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteLeaveButton({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const act = useAction()
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="icon" variant="ghost" aria-label={`Xóa ngày nghỉ của ${name}`} onClick={() => setOpen(true)}>
        <Trash2 className="size-4" />
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xóa ngày nghỉ?</DialogTitle>
          <DialogDescription>Ngày công của {name} trong khoảng này sẽ được tính lại. Lượt trễ đã hủy trước đó không tự khôi phục.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Hủy
          </Button>
          <Button variant="destructive" loading={act.pending} onClick={() => act.run(() => deleteLeaveAction(id), { success: 'Đã xóa ngày nghỉ.', onOk: () => { setOpen(false); router.refresh() } })}>
            Xóa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
