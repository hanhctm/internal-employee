import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { hrOverview, managerOverview, myOverview } from '@/server/services/dashboard'
import { dashboardInsights, hrAttention } from '@/server/services/insights'
import { hasRole } from '@/server/actor'
import { AttentionList } from '@/components/dashboard/attention-list'
import { LeaderSection } from '@/components/dashboard/leader-section'
import { LateTrendChart, RatingTrendChart } from '@/components/dashboard/charts'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader, CardTitle, StatCard } from '@/components/ui/card'
import { Table, THead, TBody, TR, TH, TD, EmptyRow } from '@/components/ui/table'
import { StatusBadge } from '@/components/status-badge'
import { MyOverview } from '@/components/dashboard/my-overview'
import { fmtDateKey, fmtDateTime, fmtMonth } from '@/lib/time'

export const metadata: Metadata = { title: 'Tổng quan' }

export default async function DashboardPage() {
  const actor = await requirePageActor()
  const [mine, mgr, hr, ins, attention] = await Promise.all([myOverview(actor), managerOverview(actor), hrOverview(actor), dashboardInsights(actor), hrAttention(actor)])
  // LEADER không có vai trò HR → bố cục lãnh đạo (App Flow 7); HR → bố cục HR (App Flow 6)
  const isLeader = hasRole(actor, 'LEADER') && !hasRole(actor, 'HR')
  return (
    <div className="space-y-6">
      <PageHeader title={`Xin chào, ${actor.name.split(' ').slice(-2).join(' ')}`} />
      {hr && ins && isLeader ? <LeaderSection ins={ins} /> : null}
      {hr && ins && !isLeader ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <StatCard label="Nhân sự đang làm việc" value={hr.active} href="/employees" />
          <StatCard label="Yêu cầu thay đổi hồ sơ chờ duyệt" value={hr.profileReqs} href="/profile-requests" />
          <StatCard
            label="Đang ở nước ngoài hôm nay"
            value={hr.abroad.length}
            sub={hr.abroad.length ? hr.abroad.slice(0, 3).map((a) => `${a.employee.fullName} (${a.countries.join(', ')})`).join('; ') + (hr.abroad.length > 3 ? '…' : '') : 'Không có ai'}
            href="/trips?tab=ongoing"
          />
          <StatCard
            label="Lần nhập chấm công gần nhất"
            value={hr.lastImport ? <StatusBadge entity="import" status={hr.lastImport.status} /> : 'Chưa có'}
            sub={hr.lastImport ? fmtDateTime(hr.lastImport.createdAt) : undefined}
            href={hr.lastImport ? `/attendance/imports/${hr.lastImport.id}` : '/attendance/imports'}
          />
          <StatCard
            label={hr.period ? `Kỳ xếp loại ${fmtMonth(hr.period.month)}` : 'Kỳ xếp loại đang mở'}
            value={hr.period ? `${hr.period.submitted}/${hr.period.raters}` : 'Không có'}
            sub={hr.period ? `bộ phận đã nộp · hạn ${fmtDateKey(hr.period.dueOn)}` : 'Kỳ mới mở ngày 1 hằng tháng'}
            href={hr.period ? `/ratings/${hr.period.month}` : '/ratings'}
          />
        </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <AttentionList items={attention} />
            <RatingTrendChart data={ins.trend} />
            <LateTrendChart data={ins.late} />
          </div>
        </>
      ) : null}
      {mgr ? (
        <>
          <div className={mgr.rating ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4' : 'grid gap-3 sm:grid-cols-3'}>
            <StatCard label="Việc chờ duyệt" value={mgr.pending} href="/inbox" />
            <StatCard label="Lượt trễ tháng này của đơn vị" value={mgr.lateCount} href="/team/attendance" />
            <StatCard label="Người đang bị cảnh báo" value={mgr.warnedCount} href="/team/warnings" />
            {mgr.rating ? (
              <StatCard
                label={`Xếp loại tháng ${fmtMonth(mgr.rating.month)}`}
                value={`${mgr.rating.rated}/${mgr.rating.total}`}
                sub={mgr.rating.submitted ? 'Đã nộp' : 'Chưa nộp'}
                href={`/ratings/${mgr.rating.month}`}
              />
            ) : null}
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Top đi trễ tháng này</CardTitle>
              <Link href="/team/attendance" className="text-sm text-primary hover:underline">
                Xem tất cả
              </Link>
            </CardHeader>
            <div className="overflow-x-auto">
              <Table>
                <THead>
                  <TR>
                    <TH>Nhân viên</TH>
                    <TH>Đơn vị</TH>
                    <TH className="text-right">Số lượt</TH>
                    <TH className="text-right">Lượt tính ngưỡng</TH>
                    <TH>Mức cảnh báo</TH>
                  </TR>
                </THead>
                <TBody>
                  {mgr.top.length === 0 ? <EmptyRow colSpan={5}>Chưa có lượt đi trễ nào trong tháng.</EmptyRow> : null}
                  {mgr.top.map((r) => (
                    <TR key={r.employee.id}>
                      <TD>
                        <Link href={`/team/attendance?employee=${r.employee.id}`} className="font-medium text-primary hover:underline">
                          {r.employee.fullName}
                        </Link>
                      </TD>
                      <TD>{r.employee.orgUnit.name}</TD>
                      <TD className="text-right tabular-nums">{r.count}</TD>
                      <TD className="text-right tabular-nums">{r.counted}</TD>
                      <TD>{r.level ? <StatusBadge entity="warning" status={String(r.level)} /> : '—'}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </Card>
        </>
      ) : null}
      {mine ? <MyOverview data={mine} title={mgr ? 'Việc của tôi' : 'Việc cần làm'} /> : null}
    </div>
  )
}
