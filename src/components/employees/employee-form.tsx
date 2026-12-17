'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/input'
import { FileDropzone, type UploadedFile } from '@/components/file-dropzone'
import { Field } from '@/components/ui/field'
import { useAction } from '@/components/use-action'
import { GenderSelect, TextField, UnitSelect, useForm, type UnitOption } from './form-bits'
import { createEmployeeAction, updateEmployeeAction } from '@/server/actions/employees'

export type EmployeeFormValues = {
  code: string
  attendanceCode: string
  fullName: string
  dob: string
  gender: string
  orgUnitId: string
  position: string
  phone: string
  phoneSecondary: string
  emailWork: string
  emailPersonal: string
  emergencyContactName: string
  emergencyContactPhone: string
  hireDate: string
  socialInsuranceNo: string
  healthFacility: string
  avatarFileId: string | null
}

export const EMPTY_EMPLOYEE: EmployeeFormValues = {
  code: '',
  attendanceCode: '',
  fullName: '',
  dob: '',
  gender: '',
  orgUnitId: '',
  position: '',
  phone: '',
  phoneSecondary: '',
  emailWork: '',
  emailPersonal: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  hireDate: '',
  socialInsuranceNo: '',
  healthFacility: '',
  avatarFileId: null,
}

/** Form hồ sơ do HR thêm/sửa trực tiếp (không qua duyệt). */
export function EmployeeForm({ id, initial, units, avatar, onDone }: { id?: string; initial: EmployeeFormValues; units: UnitOption[]; avatar?: UploadedFile | null; onDone?: () => void }) {
  const router = useRouter()
  const { v, set } = useForm(initial)
  const [createAccount, setCreateAccount] = React.useState(true)
  const [photo, setPhoto] = React.useState<UploadedFile | null>(avatar ?? null)
  const { pending, errors: fe, run } = useAction()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const payload = { ...v, avatarFileId: photo?.id ?? null }
    if (id) run(() => updateEmployeeAction(id, payload), { success: 'Đã lưu hồ sơ.', onOk: () => (onDone ? onDone() : router.refresh()) })
    else run(() => createEmployeeAction({ ...payload, createAccount }), { success: createAccount ? 'Đã thêm nhân viên và gửi mail kích hoạt.' : 'Đã thêm nhân viên.', onOk: (newId) => router.push(`/employees/${newId}`) })
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Thông tin cơ bản</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextField id="e-code" label="Mã nhân viên" required value={v.code} onChange={(x) => set('code', x)} error={fe.code} />
          <TextField id="e-name" label="Họ tên" required value={v.fullName} onChange={(x) => set('fullName', x)} error={fe.fullName} autoComplete="off" />
          <TextField id="e-dob" label="Ngày sinh" type="date" required value={v.dob} onChange={(x) => set('dob', x)} error={fe.dob} />
          <GenderSelect id="e-gender" required value={v.gender} onChange={(x) => set('gender', x)} error={fe.gender} />
          <UnitSelect id="e-unit" units={units} required value={v.orgUnitId} onChange={(x) => set('orgUnitId', x)} error={fe.orgUnitId} />
          <TextField id="e-position" label="Chức vụ" required value={v.position} onChange={(x) => set('position', x)} error={fe.position} />
          <TextField id="e-hire" label="Ngày vào làm" type="date" required value={v.hireDate} onChange={(x) => set('hireDate', x)} error={fe.hireDate} />
          <TextField id="e-email" label="Email công ty" type="email" required value={v.emailWork} onChange={(x) => set('emailWork', x)} error={fe.emailWork} hint="Dùng làm email đăng nhập." />
          <TextField id="e-att" label="Mã chấm công" value={v.attendanceCode} onChange={(x) => set('attendanceCode', x)} error={fe.attendanceCode} hint="Mã trên máy chấm công." />
        </div>
        <Field label="Ảnh đại diện" htmlFor="e-avatar">
          <div className="max-w-sm">
            <FileDropzone id="e-avatar" category="avatar" value={photo} onChange={setPhoto} ownerEmployeeId={id} />
          </div>
        </Field>
      </section>
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Liên lạc</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextField id="e-phone" label="Số điện thoại chính" required type="tel" inputMode="numeric" value={v.phone} onChange={(x) => set('phone', x)} error={fe.phone} />
          <TextField id="e-phone2" label="Số điện thoại phụ" type="tel" inputMode="numeric" value={v.phoneSecondary} onChange={(x) => set('phoneSecondary', x)} error={fe.phoneSecondary} />
          <TextField id="e-email2" label="Email cá nhân" type="email" value={v.emailPersonal} onChange={(x) => set('emailPersonal', x)} error={fe.emailPersonal} />
          <TextField id="e-ec-name" label="Người liên hệ khẩn cấp" value={v.emergencyContactName} onChange={(x) => set('emergencyContactName', x)} error={fe.emergencyContactName} />
          <TextField id="e-ec-phone" label="SĐT người liên hệ khẩn cấp" type="tel" inputMode="numeric" value={v.emergencyContactPhone} onChange={(x) => set('emergencyContactPhone', x)} error={fe.emergencyContactPhone} />
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Bảo hiểm</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextField id="e-bhxh" label="Mã số BHXH" inputMode="numeric" value={v.socialInsuranceNo} onChange={(x) => set('socialInsuranceNo', x)} error={fe.socialInsuranceNo} hint="10 chữ số." />
          <TextField id="e-kcb" label="Nơi đăng ký KCB ban đầu" value={v.healthFacility} onChange={(x) => set('healthFacility', x)} error={fe.healthFacility} className="sm:col-span-2" />
        </div>
      </section>
      {!id ? (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={createAccount} onChange={(e) => setCreateAccount(e.target.checked)} className="mt-0.5" />
          <span>
            Tạo tài khoản và gửi mail kích hoạt ngay
            <span className="block text-xs text-muted-foreground">Nhân viên tự đặt mật khẩu qua liên kết trong mail (hiệu lực 7 ngày).</span>
          </span>
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {id ? 'Lưu thay đổi' : 'Thêm nhân viên'}
        </Button>
        <Button type="button" variant="outline" onClick={() => (onDone ? onDone() : router.back())}>
          Hủy
        </Button>
      </div>
    </form>
  )
}
