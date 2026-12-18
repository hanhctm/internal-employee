import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { requirePageActor } from '@/server/auth'
import { listMyMakeups } from '@/server/services/makeup'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/status-badge'
import { fmtDateKey, fmtDateTime } from '@/lib/time'

export const metadata: Metadata = { title: 'Công bù' }

const dates = (ds: string[]) => {
  const u = [...new Set(ds)]
  return u.length <= 2 ? u.map(fmtDateKey).join(', ') : `${fmtDateKey(u[0]!)} … ${fmtDateKey(u.at(-1)!)} (${u.length} ngày)`
}

export default async function MyMakeupPage() {
  const actor = await requirePageActor()
  const rows = await listMyMakeups(actor)
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Công bù"
        description="Đăng ký làm bù cho lượt đi trễ, ngày vắng hoặc về sớm. Bù đủ giờ thì lượt trễ không tính vào ngưỡng cảnh báo."
        actions={
          <Button asChild>
            <Link href="/me/makeup/new">
              <Plus className="size-4" aria-hidden /> Đăng ký
            </Link>
          </Button>
        }
      />
      {rows.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          Bạn chưa có đăng ký công bù nào.
          <div className="mt-3">
            <Button asChild variant="outline" size="sm">
              <Link href="/me/makeup/new">Đăng ký</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/me/makeup/${r.id}`} className="block rounded-lg border border-border bg-card p-4 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">Cần bù {r.requiredMinutes} phút</span>
                  <StatusBadge entity="makeup" status={r.status} />
                </div>
                <dl className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="inline text-muted-foreground">Ngày cần bù: </dt>
                    <dd className="inline">{r.targetDates.length ? dates(r.targetDates) : '—'}</dd>
                  </div>
                  <div>
                    <dt className="inline text-muted-foreground">Buổi bù: </dt>
                    <dd className="inline">{r.sessionDates.length ? dates(r.sessionDates) : '—'}</dd>
                  </div>
                  {r.actualMinutes != null ? (
                    <div>
                      <dt className="inline text-muted-foreground">Thực tế: </dt>
                      <dd className="inline tabular-nums">
                        {r.actualMinutes}/{r.requiredMinutes} phút
                      </dd>
                    </div>
                  ) : null}
                  <div className="text-xs text-muted-foreground sm:col-span-2">Gửi lúc {fmtDateTime(r.createdAt)}</div>
                </dl>
                {r.status === 'NEEDS_INFO' && r.decisionNote ? <p className="mt-2 rounded-md bg-warning p-2 text-sm text-warning-foreground">Cần bổ sung: {r.decisionNote}</p> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
