'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { loginAction, type FormState } from '@/server/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Alert } from '@/components/ui/alert'
import { PasswordInput } from './password-input'

export function LoginForm({ callbackUrl, notice, sso }: { callbackUrl?: string; notice?: 'reset' | 'expired'; sso: boolean }) {
  const [state, action, pending] = React.useActionState<FormState, FormData>(loginAction, null)
  React.useEffect(() => {
    if (notice === 'reset') toast.success('Đã đổi mật khẩu. Vui lòng đăng nhập lại.')
    if (notice === 'expired') toast.info('Phiên đăng nhập đã hết hạn.')
  }, [notice])
  const fe = state?.fieldErrors ?? {}
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Đăng nhập</h1>
        <p className="text-sm text-muted-foreground">Dùng email công ty để đăng nhập.</p>
      </div>
      {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
      <Field label="Email công ty" htmlFor="email" error={fe.email}>
        <Input id="email" name="email" type="email" autoComplete="username" inputMode="email" required autoFocus defaultValue={state?.email} aria-invalid={!!fe.email} />
      </Field>
      <Field label="Mật khẩu" htmlFor="password" error={fe.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" required aria-invalid={!!fe.password} />
      </Field>
      {state?.error ? <Alert tone="danger">{state.error}</Alert> : null}
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Đăng nhập
      </Button>
      <div className="text-center">
        <Link href="/forgot-password" className="text-sm text-primary underline-offset-4 hover:underline">
          Quên mật khẩu?
        </Link>
      </div>
      {sso ? <SsoButton callbackUrl={callbackUrl} /> : null}
    </form>
  )
}

function SsoButton({ callbackUrl }: { callbackUrl?: string }) {
  const [busy, setBusy] = React.useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      loading={busy}
      onClick={async () => {
        setBusy(true)
        const res = await fetch('/api/auth/sign-in/social', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ provider: 'microsoft', callbackURL: callbackUrl || '/dashboard', errorCallbackURL: '/login?sso=fail' }),
        })
        const data = (await res.json().catch(() => null)) as { url?: string } | null
        if (data?.url) window.location.href = data.url
        else {
          setBusy(false)
          toast.error('Không kết nối được Microsoft 365.')
        }
      }}
    >
      Đăng nhập bằng Microsoft 365
    </Button>
  )
}
