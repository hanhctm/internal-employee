import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requirePageActor } from '@/server/auth'
import { ForbiddenError, hasRole } from '@/server/actor'
import { unionOverview } from '@/server/services/memberships'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { FileSpreadsheet } from 'lucide-react'
import { Card, CardTitle, StatCard } from '@/components/ui/card'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { fmtDbDate } from '@/lib/time'

export const metadata: Metadata = { title: 'Đoàn thể' }

export default async function UnionsPage() {
  const actor = await requirePageActor()
  let data: Awaited<ReturnType<typeof unionOverview>>
  try {
    data = await unionOverview(actor)
  } catch (e) {
    if (e instanceof ForbiddenError) redirect('/403')
    throw e
  }
  const { orgs, matrix, reminders } = data
  return (
    <div className="space-y-6">
      <PageHeader
        title="Đoàn thể"
        description="Số thành viên đang sinh hoạt theo tổ chức và đơn vị."
        actions={
          hasRole(actor, 'HR') ? (
            <Button variant="outline" asChild>
              <Link href="/unions/import">
                <FileSpreadsheet strokeWidth={1.75} /> Nhập từ Excel
              </Link>
            </Button>
          ) : null
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {orgs.map((o) => (
          <StatCard key={o.id} label={o.name} value={o.total} sub="thành viên đang sinh hoạt" href={`/unions/${o.code}`} />
        ))}
      </div>
      {reminders.youthOverAge.length || reminders.probationOverdue.length ? (
        <Card className="space-y-3 p-5">
          <CardTitle>Cần chú ý</CardTitle>
          <ul className="space-y-1.5 text-sm">
            {reminders.youthOverAge.map((r) => (
              <li key={'y' + r.id}>
                <Link href={`/employees/${r.id}?tab=unions`} className="font-medium text-primary hover:underline">
                  {r.fullName}
                </Link>{' '}
                ({r.code}) — {r.age} tuổi, xem xét trưởng thành {r.org}.
              </li>
            ))}
            {reminders.probationOverdue.map((r) => (
              <li key={'p' + r.id}>
                <Link href={`/employees/${r.id}?tab=unions`} className="font-medium text-primary hover:underline">
                  {r.fullName}
                </Link>{' '}
                ({r.code}) — Đảng viên dự bị từ {fmtDbDate(r.admittedOn)}, quá 12 tháng chưa có ngày chính thức.
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <THead>
            <TR>
              <TH>Đơn vị</TH>
              <TH className="text-right">Nhân sự</TH>
              {orgs.map((o) => (
                <TH key={o.id} className="text-right">
                  {o.name}
                </TH>
              ))}
            </TR>
          </THead>
          <TBody>
            {matrix.map((r) => (
              <TR key={r.unit.id}>
                <TD style={{ paddingLeft: `${0.75 + r.unit.depth * 1.25}rem` }}>{r.unit.name}</TD>
                <TD className="text-right tabular-nums">{r.headcount}</TD>
                {orgs.map((o) => (
                  <TD key={o.id} className="text-right tabular-nums">
                    {r.counts[o.code] ? (
                      <Link href={`/unions/${o.code}?unit=${r.unit.id}`} className="text-primary hover:underline">
                        {r.counts[o.code]}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </TD>
                ))}
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  )
}
