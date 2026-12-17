import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CheckCircle2, TriangleAlert } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { getEmployeeProfile } from '@/server/services/employees'
import { getIdentityView } from '@/server/services/identity'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { WelcomeActions } from '@/components/employees/profile-actions'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Kiểm tra hồ sơ của bạn' }

/** App Flow 3.1 — lần đăng nhập đầu: 3 khối có dấu tích xanh/vàng. */
export default async function WelcomePage() {
  const actor = await requirePageActor()
  if (!actor.employeeId || actor.profileReviewedAt) redirect('/dashboard')
  const id = actor.employeeId
  const [p, idv] = await Promise.all([getEmployeeProfile(actor, id), getIdentityView(actor, id)])
  const e = p.emp
  const pendingGroups = new Set(idv.pending.map((r) => r.changeGroup))
  const blocks = [
    {
      key: 'info',
      title: 'Liên lạc',
      ok: !!e.phone && !!e.emailPersonal,
      lines: [`Số điện thoại: ${e.phone || 'chưa có'}`, `Email cá nhân: ${e.emailPersonal || 'chưa có'}`],
    },
    {
      key: 'identity',
      title: 'CCCD & địa chỉ',
      ok: !!idv.identity || pendingGroups.has('IDENTITY'),
      lines: idv.identity
        ? [`CCCD: ${idv.identity.cccdMasked}`, `Thường trú: ${[idv.identity.permanentWard, idv.identity.permanentProvince].filter(Boolean).join(', ')}`]
        : pendingGroups.has('IDENTITY')
          ? ['Đã gửi khai báo CCCD, đang chờ phòng Nhân sự duyệt.']
          : ['Chưa khai báo CCCD và địa chỉ thường trú.'],
    },
    {
      key: 'dependents',
      title: 'Thân nhân đóng bảo hiểm',
      ok: idv.dependents.every((d) => !d.isInsured || !!d.healthInsuranceNo),
      lines: idv.dependents.length
        ? [`${idv.dependents.length} thân nhân, ${idv.dependents.filter((d) => d.isInsured).length} đang đóng BHYT.`]
        : ['Chưa khai báo thân nhân. Bỏ qua nếu bạn không có thân nhân đóng bảo hiểm.'],
    },
  ]
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Kiểm tra hồ sơ của bạn" description={`Chào ${e.fullName}. Vui lòng kiểm tra thông tin dưới đây và bổ sung phần còn thiếu.`} />
      <div className="space-y-3">
        {blocks.map((b) => (
          <Card key={b.key} className={cn('flex flex-col gap-3 p-5 sm:flex-row sm:items-center', !b.ok && 'border-warning-foreground/40')}>
            {b.ok ? <CheckCircle2 className="size-6 shrink-0 text-success-foreground" strokeWidth={1.75} aria-label="Đã đủ" /> : <TriangleAlert className="size-6 shrink-0 text-warning-foreground" strokeWidth={1.75} aria-label="Còn thiếu" />}
            <div className="min-w-0 flex-1">
              <p className="font-medium">{b.title}</p>
              {b.lines.map((l) => (
                <p key={l} className="text-sm text-muted-foreground">
                  {l}
                </p>
              ))}
            </div>
            <Button variant={b.ok ? 'outline' : 'default'} size="sm" asChild>
              <Link href={`/me/profile?tab=${b.key}&return=/welcome`}>{b.ok ? 'Xem' : 'Bổ sung'}</Link>
            </Button>
          </Card>
        ))}
      </div>
      <WelcomeActions />
      <p className="text-center text-xs text-muted-foreground">Trang này hiện lại ở lần đăng nhập sau nếu bạn chọn “Để sau” (tối đa 3 lần).</p>
    </div>
  )
}
