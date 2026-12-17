'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { resetPasswordAction, type FormState } from '@/server/actions/auth'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Alert } from '@/components/ui/alert'
import { PasswordInput } from './password-input'

const HINT = 'Ít nhất 8 ký tự, có cả chữ và số.'

function Fields({ fe }: { fe: Record<string, string> }) {
  return (
    <>
      <Field label="Mật khẩu mới" htmlFor="password" required hint={HINT} error={fe.password}>
        <PasswordInput id="password" name="password" autoComplete="new-password" required aria-invalid={!!fe.password} />
      </Field>
      <Field label="Nhập lại mật khẩu" htmlFor="confirm" required error={fe.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required aria-invalid={!!fe.confirm} />
      </Field>
    </>
  )
}

/** /reset-password/[token] — Server Action. */
export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = React.useActionState<FormState, FormData>(resetPasswordAction, null)
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />
      <Fields fe={state?.fieldErrors ?? {}} />
      {state?.error ? <Alert tone="danger">{state.error}</Alert> : null}
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Đặt mật khẩu
      </Button>
    </form>
  )
}

/** /activate/[token] — gọi POST /api/auth/activate rồi tự đăng nhập. */
export function ActivateForm({ token }: { token: string }) {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [fe, setFe] = React.useState<Record<string, string>>({})
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError(null)
    const form = new FormData(e.currentTarget)
    const res = await fetch('/api/auth/activate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, password: form.get('password'), confirm: form.get('confirm') }),
    })
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; redirect?: string; error?: string; fieldErrors?: Record<string, string> }
    if (data.ok) {
      router.replace(data.redirect ?? '/welcome')
      router.refresh()
      return
    }
    setPending(false)
    setFe(data.fieldErrors ?? {})
    setError(data.fieldErrors ? null : (data.error ?? 'Đã có lỗi xảy ra.'))
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Fields fe={fe} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Kích hoạt
      </Button>
    </form>
  )
}
