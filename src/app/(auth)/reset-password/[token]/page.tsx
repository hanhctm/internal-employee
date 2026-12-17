import type { Metadata } from 'next'
import { ResetPasswordForm } from '@/components/auth/set-password-form'

export const metadata: Metadata = { title: 'Đặt lại mật khẩu', referrer: 'no-referrer' }

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Đặt lại mật khẩu</h1>
        <p className="text-sm text-muted-foreground">Sau khi đổi, mọi phiên đăng nhập cũ sẽ bị đăng xuất.</p>
      </div>
      <ResetPasswordForm token={token} />
    </div>
  )
}
