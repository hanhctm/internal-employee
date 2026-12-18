import type { Metadata } from 'next'
import { requirePageActor } from '@/server/auth'
import { monthlyTimesheet } from '@/server/services/attendance'
import { lastImportInfo } from '@/server/services/attendance-import'
import { PageHeader } from '@/components/layout/page-header'
import { FilterBar, MonthFilter } from '@/components/filter-form'
import { Timesheet } from '@/components/attendance/timesheet'
import { Alert } from '@/components/ui/alert'
import { todayKey } from '@/lib/time'
import { str, type SearchParams } from '@/lib/url'

export const metadata: Metadata = { title: 'Chấm công của tôi' }

export default async function MyAttendancePage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePageActor()
  const sp = await searchParams
  const m = str(sp.month)
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
  if (!actor.employeeId)
    return (
      <div className="space-y-6">
        <PageHeader title="Chấm công của tôi" />
        <Alert tone="info">Tài khoản của bạn chưa gắn với hồ sơ nhân viên nên không có bảng công.</Alert>
      </div>
    )
  const [data, last] = await Promise.all([monthlyTimesheet(actor, actor.employeeId, month), lastImportInfo()])
  return (
    <div className="space-y-6">
      <PageHeader title="Chấm công của tôi" description="Giờ vào/ra từng ngày, số phút trễ và trạng thái giải trình. Bấm vào nhãn trạng thái để giải trình hoặc xem kết quả.">
        <FilterBar>
          <MonthFilter value={month} />
        </FilterBar>
      </PageHeader>
      <Timesheet data={data} lateHref={(id) => `/me/late/${id}`} lastImport={last?.dateTo} />
    </div>
  )
}
