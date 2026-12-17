'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { useAction } from '@/components/use-action'
import { ProvinceSelect, TextField, useForm } from './form-bits'
import { updateContactAction } from '@/server/actions/employees'

export type ContactValues = {
  phone: string
  phoneSecondary: string
  emailPersonal: string
  emergencyContactName: string
  emergencyContactPhone: string
  currentAddressLine: string
  currentWard: string
  currentProvince: string
}

/** FR-1.1: liên lạc + nơi ở hiện tại — lưu ngay, không cần duyệt. */
export function ContactForm({ employeeId, initial, hasIdentity, returnTo }: { employeeId: string; initial: ContactValues; hasIdentity: boolean; returnTo?: string | null }) {
  const router = useRouter()
  const { v, set } = useForm(initial)
  const { pending, errors: fe, run } = useAction()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    run(() => updateContactAction(employeeId, v), { success: 'Đã lưu thông tin liên lạc.', onOk: () => (returnTo ? router.push(returnTo) : router.refresh()) })
  }
  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="c-phone" label="Số điện thoại chính" required type="tel" inputMode="numeric" autoComplete="tel" value={v.phone} onChange={(x) => set('phone', x)} error={fe.phone} />
        <TextField id="c-phone2" label="Số điện thoại phụ" type="tel" inputMode="numeric" value={v.phoneSecondary} onChange={(x) => set('phoneSecondary', x)} error={fe.phoneSecondary} />
        <TextField id="c-email" label="Email cá nhân" type="email" autoComplete="email" value={v.emailPersonal} onChange={(x) => set('emailPersonal', x)} error={fe.emailPersonal} />
        <div className="hidden sm:block" />
        <TextField id="c-ec" label="Người liên hệ khẩn cấp" value={v.emergencyContactName} onChange={(x) => set('emergencyContactName', x)} error={fe.emergencyContactName} />
        <TextField id="c-ecp" label="SĐT người liên hệ khẩn cấp" type="tel" inputMode="numeric" value={v.emergencyContactPhone} onChange={(x) => set('emergencyContactPhone', x)} error={fe.emergencyContactPhone} />
      </div>
      <fieldset className="space-y-4" disabled={!hasIdentity}>
        <legend className="text-sm font-semibold">Nơi ở hiện tại</legend>
        {!hasIdentity ? <p className="text-xs text-muted-foreground">Khai báo CCCD và địa chỉ thường trú (tab Giấy tờ & địa chỉ) trước khi nhập nơi ở hiện tại.</p> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="c-line" label="Số nhà, đường" value={v.currentAddressLine} onChange={(x) => set('currentAddressLine', x)} error={fe.currentAddressLine} className="sm:col-span-2" />
          <TextField id="c-ward" label="Phường/xã" value={v.currentWard} onChange={(x) => set('currentWard', x)} error={fe.currentWard} />
          <ProvinceSelect id="c-prov" value={v.currentProvince} onChange={(x) => set('currentProvince', x)} error={fe.currentProvince} />
        </div>
      </fieldset>
      <Button type="submit" loading={pending}>
        Lưu
      </Button>
    </form>
  )
}
