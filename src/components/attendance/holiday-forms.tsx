'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { useAction } from '@/components/use-action'
import { deleteHolidayAction, upsertHolidayAction } from '@/server/actions/attendance'
import { HOLIDAY_KIND_LABEL } from '@/lib/constants'

type Kind = keyof typeof HOLIDAY_KIND_LABEL
type H = { date: string; name: string; kind: Kind }

export function HolidayDialog({ initial }: { initial?: H }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [v, setV] = React.useState<H>(initial ?? { date: '', name: '', kind: 'HOLIDAY' })
  const act = useAction()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    act.run(() => upsertHolidayAction({ ...v, originalDate: initial?.date ?? null }), {
      success: 'Đã lưu ngày lễ.',
      onOk: () => {
        setOpen(false)
        if (!initial) setV({ date: '', name: '', kind: 'HOLIDAY' })
        router.refresh()
      },
    })
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {initial ? (
        <Button size="icon" variant="ghost" aria-label={`Sửa ${initial.name}`} onClick={() => setOpen(true)}>
          <Pencil className="size-4" />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Thêm ngày
        </Button>
      )}
      <DialogContent>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{initial ? 'Sửa ngày' : 'Thêm ngày lễ / nghỉ bù / làm bù'}</DialogTitle>
            <DialogDescription>Ngày đã qua sẽ được tính lại công; lượt trễ rơi vào ngày nghỉ tự hủy.</DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-4">
            <Field label="Ngày" htmlFor="hd-date" required error={act.errors.date}>
              <Input id="hd-date" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
            </Field>
            <Field label="Tên" htmlFor="hd-name" required error={act.errors.name}>
              <Input id="hd-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="vd. Tết Dương lịch" />
            </Field>
            <Field label="Loại" htmlFor="hd-kind" required>
              <NativeSelect id="hd-kind" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as Kind })}>
                {(Object.keys(HOLIDAY_KIND_LABEL) as Kind[]).map((k) => (
                  <option key={k} value={k}>
                    {HOLIDAY_KIND_LABEL[k]}
                  </option>
                ))}
              </NativeSelect>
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

export function DeleteHolidayButton({ date, name }: { date: string; name: string }) {
  const router = useRouter()
  const act = useAction()
  return (
    <Button size="icon" variant="ghost" aria-label={`Xóa ${name}`} loading={act.pending} onClick={() => act.run(() => deleteHolidayAction({ date }), { success: 'Đã xóa.', onOk: () => router.refresh() })}>
      <Trash2 className="size-4" />
    </Button>
  )
}
