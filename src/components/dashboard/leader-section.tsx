import Link from 'next/link'
import { Card, CardHeader, CardTitle, StatCard } from '@/components/ui/card'
import { LateTrendChart, RatingByUnitChart } from '@/components/dashboard/charts'
import type { dashboardInsights } from '@/server/services/insights'

type Insights = NonNullable<Awaited<ReturnType<typeof dashboardInsights>>>
const pf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })

/** Tổng quan lãnh đạo (App Flow 7): sĩ số, cơ cấu đoàn thể, đang ở nước ngoài, A/B/C kỳ đã chốt, cảnh báo mức 2–3. */
export function LeaderSection({ ins }: { ins: Insights }) {
  const { leader, abroad } = ins
  const last = ins.trend.at(-1)
  const lastTotal = last ? last.A + last.B + last.C : 0
  const share = (n: number) => `${pf.format(lastTotal ? (n / lastTotal) * 100 : 0)}%`
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Sĩ số đang làm việc" value={leader.active} sub={`Tháng này: +${leader.joined} vào mới · −${leader.left} nghỉ việc`} href="/employees" />
        <StatCard
          label="Đang ở nước ngoài hôm nay"
          value={abroad.length}
          sub={abroad.length ? abroad.slice(0, 3).map((a) => a.employee.fullName).join(', ') + (abroad.length > 3 ? '…' : '') : 'Không có ai'}
          href="/trips?tab=ongoing"
        />
        <StatCard
          label={last ? `Xếp loại tháng ${last.month.slice(5)}/${last.month.slice(0, 4)}` : 'Xếp loại tháng đã chốt'}
          value={last ? <span className="text-2xl">A {share(last.A)} · B {share(last.B)} · C {share(last.C)}</span> : 'Chưa có'}
          sub={last ? `${lastTotal} người được xếp loại` : 'Chưa có kỳ nào được chốt'}
          href="/ratings"
        />
        <StatCard label="Người bị cảnh báo mức 2–3" value={leader.warned} sub="trong tháng này" href={`/team/warnings?month=${leader.month}`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Cơ cấu đoàn thể</CardTitle>
            <Link href="/unions" className="text-sm text-primary hover:underline">
              Chi tiết
            </Link>
          </CardHeader>
          <ul className="divide-y divide-border text-sm">
            {leader.unions.map((u) => (
              <li key={u.code} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/unions/${u.code}`} className="hover:underline">
                  {u.name}
                </Link>
                <span className="font-medium tabular-nums">{u.count}</span>
              </li>
            ))}
          </ul>
        </Card>
        <RatingByUnitChart data={ins.byUnit} />
        <LateTrendChart data={ins.late} />
      </div>
    </>
  )
}
