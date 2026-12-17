'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { changePasswordAction, type FormState } from '@/server/actions/auth'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Alert } from '@/components/ui/alert'
import { PasswordInput } from '@/components/auth/password-input'

export function ChangePasswordForm({ callbackUrl }: { callbackUrl?: string }) {
  const formRef = React.useRef<HTMLFormElement>(null)
  const [state, action, pending] = React.useActionState<FormState, FormData>(changePasswordAction, null)
  React.useEffect(() => {
    if (state?.done) {
      toast.success('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.')
      formRef.current?.reset()
    }
  }, [state])
  const fe = state?.fieldErrors ?? {}
  return (
    <form ref={formRef} action={action} className="max-w-md space-y-4" noValidate>
      {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
      <Field label="Mật khẩu hiện tại" htmlFor="currentPassword" required error={fe.currentPassword}>
        <PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" aria-invalid={!!fe.currentPassword} />
      </Field>
      <Field label="Mật khẩu mới" htmlFor="password" required hint="Ít nhất 8 ký tự, có cả chữ và số." error={fe.password}>
        <PasswordInput id="password" name="password" autoComplete="new-password" aria-invalid={!!fe.password} />
      </Field>
      <Field label="Nhập lại mật khẩu mới" htmlFor="confirm" required error={fe.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" aria-invalid={!!fe.confirm} />
      </Field>
      {state?.error ? <Alert tone="danger">{state.error}</Alert> : null}
      <Button type="submit" loading={pending}>
        Đổi mật khẩu
      </Button>
    </form>
  )
}
