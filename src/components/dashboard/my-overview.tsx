import Link from 'next/link'
import { AlarmClock, ChevronRight, ClipboardCheck, FileWarning, Plane, RefreshCcw } from 'lucide-react'
import type { myOverview } from '@/server/services/dashboard'
import { Card, CardHeader, CardTitle, StatCard } from '@/components/ui/card'
import { Countdown } from '@/components/attendance/countdown'
import { GradeBadge } from '@/components/status-badge'
import { fmtDeadline, fmtMonth } from '@/lib/time'

const ICON = { late: AlarmClock, makeup: RefreshCcw, trip: Plane, profile: FileWarning, rating: ClipboardCheck }

/** “Việc cần làm” + thẻ số liệu tháng này (nhân viên; quản lý cũng có khối này). */
export function MyOverview({ data, title = 'Việc cần làm' }: { data: NonNullable<Awaited<ReturnType<typeof myOverview>>>; title?: string }) {
  const { todo, stats, lastRating, lastAward } = data
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        {todo.length === 0 ? (
          <p className="text-sm text-muted-foreground">Bạn không có việc cần xử lý.</p>
        ) : (
          <ul className="divide-y divide-border">
            {todo.map((t, i) => {
              const Icon = ICON[t.kind]
              return (
                <li key={i}>
                  <Link href={t.href} className="flex items-center gap-3 rounded-md px-1 py-3 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    <Icon className="size-5 shrink-0 text-brand-teal" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{t.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t.detail}
                        {t.dueAt ? (
                          <>
                            {t.detail ? ' · ' : ''}hạn {fmtDeadline(t.dueAt)} · <Countdown to={t.dueAt.toISOString()} className="text-xs" />
                          </>
                        ) : null}
                      </span>
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Lượt đi trễ tháng này"
          value={stats.lateCount}
          sub={
            <span>
              {stats.counted} lượt tính ngưỡng ·{' '}
              {stats.leftBeforeWarning > 0 ? `còn ${stats.leftBeforeWarning} lượt trước cảnh báo mức 1` : 'đã tới ngưỡng cảnh báo mức 1'}
            </span>
          }
          href="/me/attendance"
        />
        <StatCard label="Tổng phút trễ" value={stats.lateMinutes} sub="Tính cả lượt đã được chấp nhận" href="/me/attendance" />
        <StatCard
          label="Xếp loại gần nhất"
          value={lastRating ? <GradeBadge grade={lastRating.grade} /> : 'Chưa có'}
          sub={lastRating ? `Tháng ${fmtMonth(lastRating.month)} · xem 12 tháng` : 'Kết quả hiện sau khi HR chốt kỳ'}
          href={lastRating ? '/me/profile?tab=ratings' : undefined}
        />
        <StatCard label="Danh hiệu gần nhất" value={lastAward ? <span className="text-lg">{lastAward.name}</span> : 'Chưa có'} sub={lastAward?.period} href={lastAward ? '/me/profile?tab=awards' : undefined} />
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Lượt tính ngưỡng so với cảnh báo mức 1" aria-valuemin={0} aria-valuemax={stats.level1} aria-valuenow={Math.min(stats.counted, stats.level1)}>
        <div className={stats.counted >= stats.level1 ? 'h-full bg-danger-foreground' : 'h-full bg-warning-foreground'} style={{ width: `${Math.min(100, (stats.counted / stats.level1) * 100)}%` }} />
      </div>
    </div>
  )
}
