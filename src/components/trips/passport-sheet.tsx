'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Checkbox, NativeSelect } from '@/components/ui/input'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { TextField, useForm } from '@/components/employees/form-bits'
import { useAction } from '@/components/use-action'
import { upsertPassportAction } from '@/server/actions/trips'
import { PASSPORT_TYPE_LABEL } from '@/lib/constants'

type Initial = { id: string; type: 'ORDINARY' | 'OFFICIAL' | 'DIPLOMATIC'; issuedOn: string; expiresOn: string; heldByOrg: boolean }

/** HR nhập/sửa hộ chiếu (FR-3.2). Số hộ chiếu mã hóa khi lưu, chỉ hiển thị 4 số cuối. */
export function PassportSheet({ employeeId, initial }: { employeeId: string; initial?: Initial }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const { v, set } = useForm({ number: '', type: initial?.type ?? 'ORDINARY', issuedOn: initial?.issuedOn ?? '', expiresOn: initial?.expiresOn ?? '', heldByOrg: initial?.heldByOrg ?? false })
  const act = useAction()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    act.run(() => upsertPassportAction({ id: initial?.id, employeeId, ...v }), {
      success: 'Đã lưu hộ chiếu.',
      onOk: () => {
        setOpen(false)
        router.refresh()
      },
    })
  }
  return (
    <>
      {initial ? (
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)} aria-label="Sửa hộ chiếu">
          <Pencil strokeWidth={1.75} />
        </Button>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Plus strokeWidth={1.75} /> Thêm hộ chiếu
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="sm:w-[480px]">
          <form onSubmit={submit} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{initial ? 'Sửa hộ chiếu' : 'Thêm hộ chiếu'}</SheetTitle>
              <SheetDescription>{initial ? 'Để trống số hộ chiếu nếu không đổi.' : 'Hộ chiếu mới cùng loại thay hộ chiếu hiện hành; hộ chiếu cũ được giữ làm lịch sử.'}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <TextField id="pp-no" label="Số hộ chiếu" required={!initial} maxLength={12} value={v.number} onChange={(x) => set('number', x.toUpperCase())} error={act.errors.number} hint="6–12 chữ hoặc số, vd. C1234567." />
              <Field label="Loại" htmlFor="pp-type" required>
                <NativeSelect id="pp-type" value={v.type} onChange={(e) => set('type', e.target.value as Initial['type'])}>
                  {Object.entries(PASSPORT_TYPE_LABEL).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="pp-issued" label="Ngày cấp" type="date" required value={v.issuedOn} onChange={(x) => set('issuedOn', x)} error={act.errors.issuedOn} />
                <TextField id="pp-exp" label="Ngày hết hạn" type="date" required value={v.expiresOn} onChange={(x) => set('expiresOn', x)} error={act.errors.expiresOn} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={v.heldByOrg} onChange={(e) => set('heldByOrg', e.target.checked)} /> Đơn vị giữ hộ chiếu
              </label>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" loading={act.pending}>
                Lưu
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  )
}
