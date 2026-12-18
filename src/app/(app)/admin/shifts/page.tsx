import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { listShifts } from '@/server/services/attendance'
import { orgUnitOptions } from '@/server/services/employees'
import { getRules } from '@/server/services/rules'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AssignShiftDialog, RemoveAssignmentButton, ShiftDialog } from '@/components/attendance/shift-forms'
import { fmtDateKey } from '@/lib/time'

export const metadata: Metadata = { title: 'Ca làm việc' }

const WD = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

export default async function ShiftsPage() {
  await requirePageActor({ roles: ['ADMIN'] })
  const [shifts, units, rules] = await Promise.all([listShifts(), orgUnitOptions(), getRules()])
  return (
    <div className="space-y-6">
      <PageHeader title="Ca làm việc" crumbs={[{ label: 'Quản trị' }, { label: 'Ca làm việc' }]} description="Giờ vào/ra, nghỉ trưa, ngày trong tuần, ân hạn; gán theo đơn vị hoặc từng người, có ngày hiệu lực." actions={<ShiftDialog />} />
      <div className="grid gap-4 lg:grid-cols-2">
        {shifts.map((s) => (
          <Card key={s.id} className="space-y-4">
            <CardHeader className="mb-0">
              <CardTitle className="flex items-center gap-2">
                {s.name}
                {rules.defaultShiftId === s.id ? <Badge tone="info">Mặc định</Badge> : null}
                {!s.isActive ? <Badge tone="neutral">Ngừng sử dụng</Badge> : null}
              </CardTitle>
              <ShiftDialog initial={s} />
            </CardHeader>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted-foreground">Giờ làm</dt>
                <dd className="tabular-nums">
                  {s.startTime}–{s.endTime}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Nghỉ trưa</dt>
                <dd className="tabular-nums">{s.breakStart ? `${s.breakStart}–${s.breakEnd}` : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Ngày</dt>
                <dd>{s.weekdays.map((d) => WD[d]).join(', ')}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Ân hạn</dt>
                <dd className="tabular-nums">{s.graceMinutes} phút</dd>
              </div>
            </dl>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">Đang gán</h3>
                <AssignShiftDialog shiftId={s.id} shiftName={s.name} units={units} />
              </div>
              {s.assignments.length === 0 ? (
                <p className="text-sm text-muted-foreground">{rules.defaultShiftId === s.id ? 'Áp dụng cho mọi người chưa được gán ca khác.' : 'Chưa gán cho ai.'}</p>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border text-sm">
                  {s.assignments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                      <span>
                        {a.target}
                        <span className="text-muted-foreground"> · từ {fmtDateKey(a.effectiveFrom)}{a.effectiveTo ? ` đến ${fmtDateKey(a.effectiveTo)}` : ''}</span>
                      </span>
                      <RemoveAssignmentButton id={a.id} label={a.target} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
