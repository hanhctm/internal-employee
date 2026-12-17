import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Monitor } from 'lucide-react'
import { auth, getSession, requirePageActor, safeCallbackUrl } from '@/server/auth'
import { getEmailOptOut } from '@/server/services/accounts'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { ChangePasswordForm } from '@/components/account/change-password-form'
import { EmailOptOutToggle, RevokeOthersButton } from '@/components/account/account-extras'
import { fmtDateTime } from '@/lib/time'

export const metadata: Metadata = { title: 'Tài khoản' }

function deviceOf(ua: string | null | undefined) {
  if (!ua) return 'Thiết bị không xác định'
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Khác'
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Trình duyệt'
  return `${br} trên ${os}`
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await requirePageActor({ allowMustChange: true })
  const sp = await searchParams
  const force = actor.mustChangePassword
  const [sessions, current, optOut] = await Promise.all([auth.api.listSessions({ headers: await headers() }), getSession(), getEmailOptOut(actor)])
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Tài khoản" description={actor.email} />
      {force ? <Alert tone="warning" title="Bạn cần đổi mật khẩu trước khi tiếp tục">Mật khẩu hiện tại là mật khẩu tạm do quản trị cấp. Hãy đặt mật khẩu mới của riêng bạn.</Alert> : null}
      <Card className="space-y-4">
        <CardTitle>Đổi mật khẩu</CardTitle>
        <ChangePasswordForm callbackUrl={safeCallbackUrl(sp.callbackUrl) ?? undefined} />
      </Card>
      {force ? null : (
        <>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Phiên đăng nhập đang mở</CardTitle>
              <RevokeOthersButton disabled={sessions.length < 2} />
            </div>
            <ul className="divide-y divide-border">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-3 text-sm">
                  <Monitor className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{deviceOf(s.userAgent)}</p>
                    <p className="text-xs text-muted-foreground">
                      Đăng nhập {fmtDateTime(new Date(s.createdAt))}
                      {s.ipAddress ? ` · IP ${s.ipAddress}` : ''}
                    </p>
                  </div>
                  {s.id === current?.session.id ? <Badge tone="success">Thiết bị này</Badge> : null}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="space-y-4">
            <CardTitle>Tùy chọn email</CardTitle>
            <EmailOptOutToggle initial={optOut} />
          </Card>
        </>
      )}
    </div>
  )
}
