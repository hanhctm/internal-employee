import type { Actor } from '@/server/actor'
import { monthlyTimesheet } from '@/server/services/attendance'
import { lastImportInfo } from '@/server/services/attendance-import'
import { FilterBar, MonthFilter } from '@/components/filter-form'
import { Timesheet } from './timesheet'
import { todayKey } from '@/lib/time'

/** Tab “Chấm công” trong hồ sơ: nhúng bảng công theo tháng (chỉ xem). */
export async function AttendanceTab({ actor, employeeId, month }: { actor: Actor; employeeId: string; month?: string }) {
  const m = month && /^\d{4}-\d{2}$/.test(month) ? month : todayKey().slice(0, 7)
  const [data, last] = await Promise.all([monthlyTimesheet(actor, employeeId, m), lastImportInfo()])
  return (
    <div className="space-y-4">
      <FilterBar>
        <MonthFilter value={m} />
      </FilterBar>
      <Timesheet data={data} lateHref={null} lastImport={last?.dateTo} />
    </div>
  )
}
