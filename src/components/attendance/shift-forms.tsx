'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Checkbox, Input, NativeSelect } from '@/components/ui/input'
import { EmployeePicker, type PickedEmployee } from '@/components/employee-picker'
import { UnitSelect, type UnitOption } from '@/components/employees/form-bits'
import { useAction } from '@/components/use-action'
import { addShiftAssignmentAction, removeShiftAssignmentAction, upsertShiftAction } from '@/server/actions/attendance'

const WEEKDAYS = [
  [1, 'T2'],
  [2, 'T3'],
  [3, 'T4'],
  [4, 'T5'],
  [5, 'T6'],
  [6, 'T7'],
  [7, 'CN'],
] as const

type Shift = { id?: string; name: string; startTime: string; endTime: string; breakStart: string; breakEnd: string; weekdays: number[]; graceMinutes: number; isActive: boolean }
const EMPTY: Shift = { name: '', startTime: '07:30', endTime: '16:30', breakStart: '12:00', breakEnd: '13:00', weekdays: [1, 2, 3, 4, 5], graceMinutes: 5, isActive: true }

export function ShiftDialog({ initial }: { initial?: Shift }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [v, setV] = React.useState<Shift>(initial ?? EMPTY)
  const act = useAction()
  const set = <K extends keyof Shift>(k: K, val: Shift[K]) => setV((c) => ({ ...c, [k]: val }))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    act.run(() => upsertShiftAction(v), {
      success: 'Đã lưu ca làm việc.',
      onOk: () => {
        setOpen(false)
        if (!initial) setV(EMPTY)
        router.refresh()
      },
    })
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {initial ? (
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil aria-hidden /> Sửa
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Thêm ca
        </Button>
      )}
      <DialogContent>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{initial ? `Sửa ${initial.name}` : 'Thêm ca làm việc'}</DialogTitle>
            <DialogDescription>Thay đổi giờ ca chỉ áp dụng cho các lần tính công sau; dữ liệu đã tính giữ nguyên.</DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-4">
            <Field label="Tên ca" htmlFor="sh-name" required error={act.errors.name}>
              <Input id="sh-name" value={v.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Giờ vào" htmlFor="sh-start" required error={act.errors.startTime}>
                <Input id="sh-start" type="time" value={v.startTime} onChange={(e) => set('startTime', e.target.value)} />
              </Field>
              <Field label="Giờ ra" htmlFor="sh-end" required error={act.errors.endTime}>
                <Input id="sh-end" type="time" value={v.endTime} onChange={(e) => set('endTime', e.target.value)} />
              </Field>
              <Field label="Nghỉ trưa từ" htmlFor="sh-bs" error={act.errors.breakStart}>
                <Input id="sh-bs" type="time" value={v.breakStart} onChange={(e) => set('breakStart', e.target.value)} />
              </Field>
              <Field label="đến" htmlFor="sh-be" error={act.errors.breakEnd}>
                <Input id="sh-be" type="time" value={v.breakEnd} onChange={(e) => set('breakEnd', e.target.value)} />
              </Field>
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">
                Ngày làm việc trong tuần <span className="text-danger-foreground">*</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map(([n, l]) => (
                  <label key={n} className="flex items-center gap-1.5 rounded-md border border-input px-2.5 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-accent">
                    <Checkbox checked={v.weekdays.includes(n)} onChange={(e) => set('weekdays', e.target.checked ? [...v.weekdays, n].sort() : v.weekdays.filter((x) => x !== n))} />
                    {l}
                  </label>
                ))}
              </div>
              {act.errors.weekdays ? <p className="mt-1 text-xs text-danger-foreground">{act.errors.weekdays}</p> : null}
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ân hạn (phút)" htmlFor="sh-grace" required error={act.errors.graceMinutes}>
                <Input id="sh-grace" type="number" min={0} max={60} value={v.graceMinutes} onChange={(e) => set('graceMinutes', Number(e.target.value))} />
              </Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <Checkbox checked={v.isActive} onChange={(e) => set('isActive', e.target.checked)} /> Đang sử dụng
              </label>
            </div>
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

export function AssignShiftDialog({ shiftId, shiftName, units }: { shiftId: string; shiftName: string; units: UnitOption[] }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [target, setTarget] = React.useState<'UNIT' | 'EMPLOYEE'>('UNIT')
  const [unitId, setUnitId] = React.useState('')
  const [emp, setEmp] = React.useState<PickedEmployee | null>(null)
  const [from, setFrom] = React.useState('')
  const [to, setTo] = React.useState('')
  const act = useAction()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    act.run(() => addShiftAssignmentAction({ shiftId, target, orgUnitId: unitId || null, employeeId: emp?.id ?? null, effectiveFrom: from, effectiveTo: to || null }), {
      success: 'Đã gán ca.',
      onOk: () => {
        setOpen(false)
        router.refresh()
      },
    })
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus aria-hidden /> Gán ca
      </Button>
      <DialogContent>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Gán {shiftName}</DialogTitle>
            <DialogDescription>Thứ tự ưu tiên: gán cho cá nhân, rồi đơn vị gần nhất, rồi ca mặc định.</DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-4">
            <Field label="Gán cho" htmlFor="as-target">
              <NativeSelect id="as-target" value={target} onChange={(e) => setTarget(e.target.value as 'UNIT' | 'EMPLOYEE')}>
                <option value="UNIT">Đơn vị</option>
                <option value="EMPLOYEE">Một nhân viên</option>
              </NativeSelect>
            </Field>
            {target === 'UNIT' ? (
              <UnitSelect id="as-unit" units={units} value={unitId} onChange={setUnitId} error={act.errors.orgUnitId} required />
            ) : (
              <Field label="Nhân viên" htmlFor="as-emp" required error={act.errors.orgUnitId}>
                <EmployeePicker id="as-emp" value={emp} onChange={setEmp} />
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Hiệu lực từ" htmlFor="as-from" required error={act.errors.effectiveFrom}>
                <Input id="as-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label="Đến (tùy chọn)" htmlFor="as-to" error={act.errors.effectiveTo}>
                <Input id="as-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={act.pending}>
              Gán
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function RemoveAssignmentButton({ id, label }: { id: string; label: string }) {
  const router = useRouter()
  const act = useAction()
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={`Bỏ gán ${label}`}
      loading={act.pending}
      onClick={() => act.run(() => removeShiftAssignmentAction(id), { success: 'Đã bỏ gán ca.', onOk: () => router.refresh() })}
    >
      <Trash2 className="size-4" />
    </Button>
  )
}
