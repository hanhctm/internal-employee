import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { makeupFormData } from '@/server/services/makeup'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { MakeupForm } from '@/components/makeup/makeup-form'

export const metadata: Metadata = { title: 'Đăng ký công bù' }

export default async function NewMakeupPage({ searchParams }: { searchParams: Promise<{ late?: string }> }) {
  const actor = await requirePageActor()
  const { late } = await searchParams
  if (!actor.employeeId) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeader title="Đăng ký công bù" crumbs={[{ label: 'Công bù', href: '/me/makeup' }, { label: 'Đăng ký' }]} />
        <Alert tone="info">Tài khoản chưa gắn với hồ sơ nhân viên nên không đăng ký công bù được.</Alert>
      </div>
    )
  }
  const f = await makeupFormData(actor)
  const pre = late && f.lates.some((l) => l.id === late) ? [late] : []
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Đăng ký công bù" crumbs={[{ label: 'Công bù', href: '/me/makeup' }, { label: 'Đăng ký' }]} />
      <Card className="p-4 sm:p-5">
        <MakeupForm
          lates={f.lates}
          withinDays={f.withinDays}
          maxFileMb={f.maxFileMb}
          today={f.today}
          initial={{ lateIds: pre, extras: [], sessions: [], workDescription: '', planFile: null }}
        />
      </Card>
    </div>
  )
}
