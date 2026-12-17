import type { Metadata } from 'next'
import Link from 'next/link'
import { ActivateForm } from '@/components/auth/set-password-form'
import { Alert } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { getActivation } from '@/server/services/accounts'

export const metadata: Metadata = { title: 'Kích hoạt tài khoản', referrer: 'no-referrer' }

export default async function ActivatePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const info = await getActivation(token)
  if (!info)
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Kích hoạt tài khoản</h1>
        <Alert tone="danger">Liên kết đã hết hạn. Vui lòng liên hệ phòng Nhân sự để được gửi lại.</Alert>
        <Link href="/login" className="block text-center text-sm text-primary underline-offset-4 hover:underline">
          Về trang đăng nhập
        </Link>
      </div>
    )
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Kích hoạt tài khoản</h1>
        <p className="text-sm text-muted-foreground">Kiểm tra đúng thông tin của bạn rồi đặt mật khẩu để bắt đầu.</p>
      </div>
      <Field label="Họ tên" htmlFor="name">
        <Input id="name" value={info.name} readOnly disabled />
      </Field>
      <Field label="Email đăng nhập" htmlFor="email-ro">
        <Input id="email-ro" value={info.email} readOnly disabled />
      </Field>
      <ActivateForm token={token} />
    </div>
  )
}
