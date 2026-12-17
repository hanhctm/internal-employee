'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Checkbox, NativeSelect, Textarea } from '@/components/ui/input'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { useAction } from '@/components/use-action'
import { DEPENDENT_RELATIONS } from '@/lib/constants'
import { GenderSelect, TextField, useForm } from './form-bits'
import { dependentForEditAction, removeDependentAction, upsertDependentAction } from '@/server/actions/employees'
import { requestProfileChangeAction } from '@/server/actions/profile'

export type DependentValues = {
  fullName: string
  relation: string
  dob: string
  gender: string
  idNumber: string
  healthInsuranceNo: string
  insuranceScheme: string
  insuredFrom: string
  insuredTo: string
  isInsured: boolean
}
export const EMPTY_DEPENDENT: DependentValues = { fullName: '', relation: '', dob: '', gender: '', idNumber: '', healthInsuranceNo: '', insuranceScheme: '', insuredFrom: '', insuredTo: '', isInsured: false }

const key = (d: Date | string | null | undefined) => (d ? (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10)) : '')

/**
 * Thêm/sửa thân nhân.
 * mode "direct": HR ghi ngay. mode "request": nhân viên gửi đề nghị (kèm minh chứng) chờ HR duyệt.
 */
export function DependentSheet({ employeeId, dependentId, mode, trigger, title }: { employeeId: string; dependentId?: string; mode: 'direct' | 'request'; trigger: React.ReactNode; title: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const { v, set, setV } = useForm<DependentValues>(EMPTY_DEPENDENT)
  const [proof, setProof] = React.useState<UploadedFile | null>(null)
  const [hasId, setHasId] = React.useState(false)
  const { pending, errors: fe, run } = useAction()
  const load = useAction()

  const openSheet = () => {
    setOpen(true)
    setProof(null)
    if (!dependentId) return setV(EMPTY_DEPENDENT)
    load.run(() => dependentForEditAction({ employeeId, id: dependentId }), {
      onOk: (d) => {
        setHasId(!!d.idNumberLast4)
        setV({
          fullName: d.fullName,
          relation: d.relation,
          dob: key(d.dob),
          gender: d.gender ?? '',
          idNumber: '',
          healthInsuranceNo: d.healthInsuranceNo ?? '',
          insuranceScheme: d.insuranceScheme ?? '',
          insuredFrom: key(d.insuredFrom),
          insuredTo: key(d.insuredTo),
          isInsured: d.isInsured,
        })
      },
    })
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const done = () => {
      setOpen(false)
      router.refresh()
    }
    if (mode === 'direct') run(() => upsertDependentAction(employeeId, dependentId ?? null, v), { success: 'Đã lưu thân nhân.', onOk: done })
    else
      run(
        () =>
          requestProfileChangeAction(
            dependentId
              ? { group: 'DEPENDENT_UPDATE', targetId: dependentId, data: v, evidenceFileIds: proof ? [proof.id] : [] }
              : { group: 'DEPENDENT_ADD', data: v, evidenceFileIds: proof ? [proof.id] : [] },
          ),
        { success: 'Đã gửi đề nghị. Phòng Nhân sự sẽ duyệt và báo kết quả.', onOk: done },
      )
  }
  const err = (k: string) => fe[`data.${k}`] ?? fe[k]
  return (
    <>
      <span onClick={openSheet}>{trigger}</span>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="sm:w-[540px]">
          <form onSubmit={submit} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{title}</SheetTitle>
              <SheetDescription>{mode === 'request' ? 'Thông tin có hiệu lực sau khi phòng Nhân sự duyệt.' : 'Thay đổi được ghi vào tab Lịch sử.'}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4" aria-busy={load.pending}>
              <TextField id="d-name" label="Họ tên" required value={v.fullName} onChange={(x) => set('fullName', x)} error={err('fullName')} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Quan hệ" htmlFor="d-rel" required error={err('relation')}>
                  <NativeSelect id="d-rel" value={v.relation} onChange={(e) => set('relation', e.target.value)} aria-invalid={!!err('relation')}>
                    <option value="">— Chọn —</option>
                    {DEPENDENT_RELATIONS.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </NativeSelect>
                </Field>
                <TextField id="d-dob" label="Ngày sinh" type="date" required value={v.dob} onChange={(x) => set('dob', x)} error={err('dob')} />
                <GenderSelect id="d-gender" allowEmpty value={v.gender} onChange={(x) => set('gender', x)} error={err('gender')} />
                <TextField id="d-id" label="Số CCCD/định danh" inputMode="numeric" maxLength={12} value={v.idNumber} onChange={(x) => set('idNumber', x)} error={err('idNumber')} hint={hasId ? 'Đã có số; để trống nếu không đổi.' : undefined} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={v.isInsured} onChange={(e) => set('isInsured', e.target.checked)} />
                Đang được đóng BHYT
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="d-bhyt" label="Mã BHYT" value={v.healthInsuranceNo} onChange={(x) => set('healthInsuranceNo', x)} error={err('healthInsuranceNo')} />
                <TextField id="d-scheme" label="Hình thức tham gia" value={v.insuranceScheme} onChange={(x) => set('insuranceScheme', x)} error={err('insuranceScheme')} />
                <TextField id="d-from" label="Từ ngày" type="date" value={v.insuredFrom} onChange={(x) => set('insuredFrom', x)} error={err('insuredFrom')} />
                <TextField id="d-to" label="Đến ngày" type="date" value={v.insuredTo} onChange={(x) => set('insuredTo', x)} error={err('insuredTo')} />
              </div>
              {mode === 'request' ? (
                <Field label="Minh chứng (giấy khai sinh, CCCD…)" htmlFor="d-proof">
                  <FileDropzone id="d-proof" category="evidence" value={proof} onChange={setProof} capture />
                </Field>
              ) : null}
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" loading={pending} disabled={load.pending}>
                {mode === 'request' ? 'Gửi duyệt' : 'Lưu'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  )
}

/** Ngưng thân nhân: HR ghi ngay; nhân viên gửi đề nghị kèm lý do. */
export function RemoveDependentDialog({ employeeId, dependentId, name, mode, trigger }: { employeeId: string; dependentId: string; name: string; mode: 'direct' | 'request'; trigger: React.ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [reason, setReason] = React.useState('')
  const { pending, errors: fe, run } = useAction()
  const confirm = () => {
    const done = () => {
      setOpen(false)
      router.refresh()
    }
    if (mode === 'direct') run(() => removeDependentAction({ employeeId, id: dependentId }), { success: 'Đã ngưng theo dõi thân nhân.', onOk: done })
    else run(() => requestProfileChangeAction({ group: 'DEPENDENT_REMOVE', targetId: dependentId, data: { reason }, evidenceFileIds: [] }), { success: 'Đã gửi đề nghị.', onOk: done })
  }
  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ngưng theo dõi thân nhân</DialogTitle>
            <DialogDescription>{name} sẽ không còn trong danh sách thân nhân đóng bảo hiểm. Lịch sử vẫn được giữ.</DialogDescription>
          </DialogHeader>
          {mode === 'request' ? (
            <Field label="Lý do" htmlFor="rm-reason" required error={fe['data.reason']}>
              <Textarea id="rm-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
            </Field>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button variant="destructive" loading={pending} onClick={confirm}>
              {mode === 'request' ? 'Gửi đề nghị' : 'Ngưng'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
