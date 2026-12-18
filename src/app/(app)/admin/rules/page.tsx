import type { Metadata } from 'next'
import Link from 'next/link'
import { requirePageActor } from '@/server/auth'
import { listRuleSets } from '@/server/services/rules'
import { listShifts } from '@/server/services/attendance'
import { employeeBrief } from '@/server/services/employees'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table'
import { RulesForm } from '@/components/admin/rules-form'
import { addDaysKey, fmtDateKey, fmtDateTime, todayKey } from '@/lib/time'

export const metadata: Metadata = { title: 'Quy tắc' }

const KEY_LABEL: Record<string, string> = {
  defaultShiftId: 'Ca mặc định',
  lateTrackingStartDate: 'Ngày bắt đầu tính trễ',
  explanationDeadlineWorkingDays: 'Hạn giải trình',
  explanationReminderAfterWorkingDays: 'Nhắc giải trình',
  warningLevels: 'Ngưỡng cảnh báo',
  rating: 'Xếp loại',
  makeup: 'Công bù',
  trips: 'Công tác',
  identity: 'CCCD',
  email: 'Email',
  topApproverEmployeeId: 'Người duyệt cấp cao nhất',
}
const STATE = { CURRENT: ['success', 'Đang áp dụng'], FUTURE: ['info', 'Sắp áp dụng'], PAST: ['neutral', 'Đã thay thế'] } as const

export default async function RulesPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const actor = await requirePageActor({ roles: ['ADMIN'] })
  const { v } = await searchParams
  const [versions, shifts] = await Promise.all([listRuleSets(actor), listShifts()])
  const current = versions.find((x) => x.state === 'CURRENT') ?? versions.at(-1)!
  const source = versions.find((x) => x.id === v) ?? versions.find((x) => x.state === 'FUTURE') ?? current
  const top = source.config.topApproverEmployeeId ? await employeeBrief(source.config.topApproverEmployeeId) : null
  const today = todayKey()
  return (
    <div className="space-y-6">
      <PageHeader
        title="Quy tắc"
        crumbs={[{ label: 'Quản trị' }, { label: 'Quy tắc' }]}
        description="Hạn giải trình, ngưỡng cảnh báo, hạn và quy tắc gợi ý xếp loại, hạn báo cáo công tác. Mỗi lần lưu tạo một phiên bản mới có ngày hiệu lực; dữ liệu trước ngày đó giữ nguyên."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <RulesForm
          key={source.id}
          initial={source.config}
          defaultFrom={source.state === 'FUTURE' ? source.effectiveFrom : addDaysKey(today, 1)}
          minFrom={today}
          shifts={shifts.filter((s) => s.isActive || s.id === source.config.defaultShiftId).map((s) => ({ id: s.id, name: s.name }))}
          topApprover={top}
          sourceLabel={`Dựa trên phiên bản hiệu lực ${fmtDateKey(source.effectiveFrom)}`}
        />
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Lịch sử phiên bản</CardTitle>
            </CardHeader>
            <Table>
              <THead>
                <TR>
                  <TH>Hiệu lực</TH>
                  <TH>Thay đổi</TH>
                </TR>
              </THead>
              <TBody>
                {versions.map((r) => (
                  <TR key={r.id} className={r.id === source.id ? 'bg-accent/60' : undefined}>
                    <TD className="align-top">
                      <Link href={`/admin/rules?v=${r.id}`} className="font-medium text-primary tabular-nums hover:underline" aria-current={r.id === source.id ? 'true' : undefined}>
                        {fmtDateKey(r.effectiveFrom)}
                      </Link>
                      <div className="mt-1">
                        <Badge tone={STATE[r.state][0]}>{STATE[r.state][1]}</Badge>
                      </div>
                    </TD>
                    <TD className="align-top text-xs">
                      <p>{r.changed.length ? r.changed.map((k) => KEY_LABEL[k] ?? k).join(', ') : 'Bản đầu tiên'}</p>
                      <p className="mt-1 text-muted-foreground">
                        {r.createdBy} · {fmtDateTime(r.createdAt)}
                      </p>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
          <Card className="text-sm">
            <CardTitle className="mb-2">Tiêu chí gợi ý thi đua</CardTitle>
            <p className="text-muted-foreground">
              Tiêu chí của từng danh hiệu (số tháng loại A, điều kiện danh hiệu khác cùng năm…) cấu hình trong{' '}
              <Link href="/admin/catalogs?tab=awards" className="text-primary underline underline-offset-4">
                Danh mục › Danh hiệu
              </Link>
              .
            </p>
          </Card>
        </div>
      </div>
    </div>
  )
}
