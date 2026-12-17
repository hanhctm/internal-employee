import type { Metadata } from 'next'
import { ForgotForm } from '@/components/auth/forgot-form'

export const metadata: Metadata = { title: 'Quên mật khẩu' }

export default function ForgotPasswordPage() {
  return <ForgotForm />
}
