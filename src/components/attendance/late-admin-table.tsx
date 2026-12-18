'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox, Textarea } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { StatusBadge } from '@/components/status-badge'
import { EmployeePicker, type PickedEmployee } from '@/components/employee-picker'
import { useAction } from '@/components/use-action'
import { reassignLateAction } from '@/server/actions/attendance'
import { fmtDateKey, fmtTime } from '@/lib/time'

export type LateAdminRow = {
  id: string
  workDateKey: string
  minutesLate: number
  status: string
  firstInAt: string
  employee: { code: string; fullName: string; orgUnit: { name: string } }
  approver: { fullName: string }
  reason: string | null
}

/** Bảng lượt trễ cho HR + “Chuyển người duyệt” (chỉ lượt chờ giải trình / chờ duyệt). */
export function LateAdminTable({ rows }: { rows: LateAdminRow[] }) {
  const router = useRouter()
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [open, setOpen] = React.useState(false)
  const [target, setTarget] = React.useState<PickedEmployee | null>(null)
  const [note, setNote] = React.useState('')
  const act = useAction()
  const movable = rows.filter((r) => r.status === 'PENDING' || r.status === 'SUBMITTED')
  const all = movable.length > 0 && movable.every((r) => selected.has(r.id))
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const submit = () =>
    act.run(() => reassignLateAction({ ids: [...selected], approverEmployeeId: target?.id, note }), {
      onOk: (r) => {
        const d = r as { count: number; name: string }
        setOpen(false)
        setSelected(new Set())
        setTarget(null)
        setNote('')
        router.refresh()
        toast.success(`Đã chuyển ${d.count} lượt cho ${d.name} duyệt.`)
      },
    })
  return (
    <>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{selected.size ? `Đã chọn ${selected.size} lượt` : 'Chọn lượt chờ giải trình / chờ duyệt để chuyển người duyệt.'}</span>
        <Button size="sm" variant="outline" disabled={!selected.size} onClick={() => setOpen(true)}>
          Chuyển người duyệt
        </Button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH className="w-10">
                <Checkbox aria-label="Chọn tất cả" checked={all} disabled={!movable.length} onChange={() => setSelected(all ? new Set() : new Set(movable.map((r) => r.id)))} />
              </TH>
              <TH>Ngày</TH>
              <TH>Nhân viên</TH>
              <TH>Đơn vị</TH>
              <TH className="text-right">Giờ vào</TH>
              <TH className="text-right">Phút trễ</TH>
              <TH>Lý do</TH>
              <TH>Người duyệt</TH>
              <TH>Trạng thái</TH>
            </TR>
          </THead>
          <TBody>
            {rows.length === 0 ? <EmptyRow colSpan={9}>Không có lượt đi trễ nào.</EmptyRow> : null}
            {rows.map((r) => (
              <TR key={r.id}>
                <TD>
                  {r.status === 'PENDING' || r.status === 'SUBMITTED' ? (
                    <Checkbox aria-label={`Chọn lượt của ${r.employee.fullName} ngày ${fmtDateKey(r.workDateKey)}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                  ) : null}
                </TD>
                <TD className="tabular-nums">{fmtDateKey(r.workDateKey)}</TD>
                <TD>
                  <span className="font-medium">{r.employee.fullName}</span>
                  <p className="text-xs text-muted-foreground tabular-nums">{r.employee.code}</p>
                </TD>
                <TD>{r.employee.orgUnit.name}</TD>
                <TD className="text-right tabular-nums">{fmtTime(new Date(r.firstInAt))}</TD>
                <TD className="text-right tabular-nums">{r.minutesLate}</TD>
                <TD>{r.reason ?? '—'}</TD>
                <TD>{r.approver.fullName}</TD>
                <TD>
                  <StatusBadge entity="late" status={r.status} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chuyển người duyệt</DialogTitle>
            <DialogDescription>{selected.size} lượt sẽ chuyển sang người duyệt mới. Người duyệt mới nhận các giải trình này trong hộp việc.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Người duyệt mới" htmlFor="ra-target" required error={act.errors.approverEmployeeId}>
              <EmployeePicker id="ra-target" value={target} onChange={setTarget} invalid={!!act.errors.approverEmployeeId} />
            </Field>
            <Field label="Ghi chú" htmlFor="ra-note">
              <Textarea id="ra-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button onClick={submit} loading={act.pending} disabled={!target}>
              Chuyển
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
