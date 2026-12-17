'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Field } from '@/components/ui/field'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { useAction } from '@/components/use-action'
import { ProvinceSelect, TextField, useForm } from './form-bits'
import { upsertIdentityAction } from '@/server/actions/employees'
import { requestProfileChangeAction } from '@/server/actions/profile'

export type IdentityValues = {
  cccdIssueDate: string
  cccdIssuePlace: string
  cccdExpiryDate: string
  permanentAddressLine: string
  permanentWard: string
  permanentProvince: string
}

/** HR sửa trực tiếp CCCD + thường trú. Ô số CCCD để trống = giữ số cũ. */
export function IdentitySheet({ employeeId, initial, exists }: { employeeId: string; initial: IdentityValues; exists: boolean }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const { v, set } = useForm({ ...initial, cccd: '' })
  const [front, setFront] = React.useState<UploadedFile | null>(null)
  const [back, setBack] = React.useState<UploadedFile | null>(null)
  const { pending, errors: fe, run } = useAction()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(() => upsertIdentityAction(employeeId, { ...v, cccdFrontFileId: front?.id ?? null, cccdBackFileId: back?.id ?? null }), {
      success: 'Đã lưu CCCD và địa chỉ.',
      onOk: () => {
        setOpen(false)
        router.refresh()
      },
    })
  }
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil strokeWidth={1.75} /> {exists ? 'Sửa' : 'Nhập CCCD'}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="sm:w-[540px]">
          <form onSubmit={submit} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>CCCD và địa chỉ thường trú</SheetTitle>
              <SheetDescription>Thay đổi được ghi vào tab Lịch sử. Số CCCD được mã hóa khi lưu.</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <TextField id="i-cccd" label="Số CCCD" required={!exists} inputMode="numeric" maxLength={12} value={v.cccd} onChange={(x) => set('cccd', x)} error={fe.cccd} hint={exists ? 'Để trống nếu không đổi số.' : '12 chữ số.'} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="i-issue" label="Ngày cấp" type="date" required value={v.cccdIssueDate} onChange={(x) => set('cccdIssueDate', x)} error={fe.cccdIssueDate} />
                <TextField id="i-exp" label="Ngày hết hạn" type="date" value={v.cccdExpiryDate} onChange={(x) => set('cccdExpiryDate', x)} error={fe.cccdExpiryDate} />
              </div>
              <TextField id="i-place" label="Nơi cấp" required value={v.cccdIssuePlace} onChange={(x) => set('cccdIssuePlace', x)} error={fe.cccdIssuePlace} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Ảnh mặt trước" htmlFor="i-front" hint={exists ? 'Để trống nếu giữ ảnh cũ.' : undefined}>
                  <FileDropzone id="i-front" category="cccd" value={front} onChange={setFront} ownerEmployeeId={employeeId} capture />
                </Field>
                <Field label="Ảnh mặt sau" htmlFor="i-back">
                  <FileDropzone id="i-back" category="cccd" value={back} onChange={setBack} ownerEmployeeId={employeeId} capture />
                </Field>
              </div>
              <h3 className="pt-2 text-sm font-semibold">Địa chỉ thường trú</h3>
              <TextField id="i-line" label="Số nhà, đường" required value={v.permanentAddressLine} onChange={(x) => set('permanentAddressLine', x)} error={fe.permanentAddressLine} />
              <TextField id="i-ward" label="Phường/xã" required value={v.permanentWard} onChange={(x) => set('permanentWard', x)} error={fe.permanentWard} />
              <ProvinceSelect id="i-prov" required value={v.permanentProvince} onChange={(x) => set('permanentProvince', x)} error={fe.permanentProvince} />
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" loading={pending}>
                Lưu
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  )
}

/** Nhân viên đề nghị đổi CCCD (kèm thường trú nếu lần đầu) hoặc chỉ đổi thường trú. */
export function IdentityRequestSheet({ group, initial, needAddress, trigger }: { group: 'IDENTITY' | 'PERMANENT_ADDRESS'; initial: IdentityValues; needAddress: boolean; trigger: React.ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const { v, set } = useForm({ ...initial, cccd: '' })
  const [front, setFront] = React.useState<UploadedFile | null>(null)
  const [back, setBack] = React.useState<UploadedFile | null>(null)
  const [proof, setProof] = React.useState<UploadedFile | null>(null)
  const { pending, errors: fe, run } = useAction()
  const showAddress = group === 'PERMANENT_ADDRESS' || needAddress
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const address = { permanentAddressLine: v.permanentAddressLine, permanentWard: v.permanentWard, permanentProvince: v.permanentProvince }
    const payload =
      group === 'IDENTITY'
        ? {
            group,
            data: { cccd: v.cccd, cccdIssueDate: v.cccdIssueDate, cccdIssuePlace: v.cccdIssuePlace, cccdExpiryDate: v.cccdExpiryDate, ...(needAddress ? address : {}) },
            evidenceFileIds: [front?.id, back?.id].filter(Boolean),
          }
        : { group, data: address, evidenceFileIds: proof ? [proof.id] : [] }
    run(() => requestProfileChangeAction(payload), {
      success: 'Đã gửi đề nghị. Phòng Nhân sự sẽ duyệt và báo kết quả qua mail.',
      onOk: () => {
        setOpen(false)
        router.refresh()
      },
    })
  }
  const err = (k: string) => fe[`data.${k}`] ?? fe[k]
  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="sm:w-[540px]">
          <form onSubmit={submit} className="flex h-full flex-col" noValidate>
            <SheetHeader>
              <SheetTitle>{group === 'IDENTITY' ? 'Đề nghị thay đổi CCCD' : 'Đề nghị thay đổi địa chỉ thường trú'}</SheetTitle>
              <SheetDescription>Thông tin mới có hiệu lực sau khi phòng Nhân sự duyệt.</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              {group === 'IDENTITY' ? (
                <>
                  <TextField id="r-cccd" label="Số CCCD" required inputMode="numeric" maxLength={12} value={v.cccd} onChange={(x) => set('cccd', x)} error={err('cccd')} hint="12 chữ số." />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField id="r-issue" label="Ngày cấp" type="date" required value={v.cccdIssueDate} onChange={(x) => set('cccdIssueDate', x)} error={err('cccdIssueDate')} />
                    <TextField id="r-exp" label="Ngày hết hạn" type="date" value={v.cccdExpiryDate} onChange={(x) => set('cccdExpiryDate', x)} error={err('cccdExpiryDate')} />
                  </div>
                  <TextField id="r-place" label="Nơi cấp" required value={v.cccdIssuePlace} onChange={(x) => set('cccdIssuePlace', x)} error={err('cccdIssuePlace')} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Ảnh mặt trước" htmlFor="r-front" required error={fe.evidenceFileIds}>
                      <FileDropzone id="r-front" category="cccd" value={front} onChange={setFront} capture invalid={!!fe.evidenceFileIds} />
                    </Field>
                    <Field label="Ảnh mặt sau" htmlFor="r-back">
                      <FileDropzone id="r-back" category="cccd" value={back} onChange={setBack} capture />
                    </Field>
                  </div>
                </>
              ) : null}
              {showAddress ? (
                <>
                  <h3 className="pt-2 text-sm font-semibold">Địa chỉ thường trú</h3>
                  <TextField id="r-line" label="Số nhà, đường" required value={v.permanentAddressLine} onChange={(x) => set('permanentAddressLine', x)} error={err('permanentAddressLine')} />
                  <TextField id="r-ward" label="Phường/xã" required value={v.permanentWard} onChange={(x) => set('permanentWard', x)} error={err('permanentWard')} />
                  <ProvinceSelect id="r-prov" required value={v.permanentProvince} onChange={(x) => set('permanentProvince', x)} error={err('permanentProvince')} />
                </>
              ) : null}
              {group === 'PERMANENT_ADDRESS' ? (
                <Field label="Minh chứng (CCCD mới hoặc xác nhận cư trú)" htmlFor="r-proof">
                  <FileDropzone id="r-proof" category="evidence" value={proof} onChange={setProof} capture />
                </Field>
              ) : null}
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" loading={pending}>
                Gửi duyệt
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </>
  )
}
