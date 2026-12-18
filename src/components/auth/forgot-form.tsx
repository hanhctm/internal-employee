'use client'

import * as React from 'react'
import Link from 'next/link'
import { forgotPasswordAction, type FormState } from '@/server/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Alert } from '@/components/ui/alert'

export function ForgotForm() {
  const [state, action, pending] = React.useActionState<FormState, FormData>(forgotPasswordAction, null)
  const fe = state?.fieldErrors ?? {}
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Quên mật khẩu</h1>
        <p className="text-sm text-muted-foreground">Nhập email công ty, hệ thống sẽ gửi liên kết đặt lại mật khẩu (hiệu lực 30 phút).</p>
      </div>
      {state?.done ? (
        <Alert tone="success">Nếu email tồn tại trong hệ thống, bạn sẽ nhận được hướng dẫn trong vài phút.</Alert>
      ) : (
        <>
          <Field label="Email công ty" htmlFor="email" error={fe.email}>
            <Input id="email" name="email" type="email" autoComplete="username" inputMode="email" required autoFocus defaultValue={state?.email} aria-invalid={!!fe.email} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={pending}>
            Gửi liên kết đặt lại
          </Button>
        </>
      )}
      <div className="text-center">
        <Link href="/login" className="text-sm text-primary underline-offset-4 hover:underline">
          Quay lại đăng nhập
        </Link>
      </div>
    </form>
  )
}
