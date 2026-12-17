import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/auth/login-form'
import { Alert } from '@/components/ui/alert'
import { getActor, isSsoEnabled, safeCallbackUrl } from '@/server/auth'

export const metadata: Metadata = { title: 'Đăng nhập' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const callbackUrl = safeCallbackUrl(sp.callbackUrl) ?? undefined
  if (await getActor()) redirect(callbackUrl ?? '/dashboard')
  return (
    <div className="space-y-4">
      {sp.sso === 'fail' ? <Alert tone="danger">Tài khoản Microsoft 365 chưa được cấp quyền truy cập hệ thống. Liên hệ phòng Nhân sự.</Alert> : null}
      <LoginForm callbackUrl={callbackUrl} notice={sp.reset ? 'reset' : sp.expired ? 'expired' : undefined} sso={isSsoEnabled()} />
    </div>
  )
}
