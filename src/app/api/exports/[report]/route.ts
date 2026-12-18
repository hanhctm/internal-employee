import { requireApiActor } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { exportEmployees, type EmployeeFilter } from '@/server/services/employees'
import { exportOrgMembers } from '@/server/services/memberships'
import { teamAttendance } from '@/server/services/attendance'
import { ratingExportRows } from '@/server/services/ratings'
import { audit } from '@/server/audit'
import { sheetBuffer, xlsxResponse } from '@/server/excel'
import { EMPLOYEE_STATUS_LABEL, GENDER_LABEL } from '@/lib/constants'
import { dateKeyOfDbDate, todayKey } from '@/lib/time'
import { logError } from '@/server/log'

export const dynamic = 'force-dynamic'

const excelDate = (d: Date | null | undefined) => (d ? new Date(dateKeyOfDbDate(d) + 'T00:00:00Z') : null)

/** GET /api/exports/[report]?… — xuất Excel theo bộ lọc đang áp dụng; ghi audit. */
export async function GET(request: Request, ctx: { params: Promise<{ report: string }> }) {
  const actor = await requireApiActor({ roles: ['HR', 'LEADER', 'MANAGER'] })
  if (actor instanceof Response) return actor
  const { report } = await ctx.params
  const sp = new URL(request.url).searchParams
  try {
    if (report === 'employees') {
      const f: EmployeeFilter = {
        q: sp.get('q') ?? undefined,
        unit: sp.get('unit') ?? undefined,
        unions: sp.getAll('union').flatMap((u) => u.split(',')).filter(Boolean),
        unionMode: sp.get('mode') === 'or' ? 'or' : 'and',
        status: (sp.get('status') as EmployeeFilter['status']) ?? undefined,
        gender: (sp.get('gender') as EmployeeFilter['gender']) ?? undefined,
        missing: sp.get('missing') === '1',
      }
      const rows = await exportEmployees(actor, f)
      type R = (typeof rows)[number]
      const buf = await sheetBuffer<R>({
        sheet: 'Nhân viên',
        title: `Danh sách nhân viên — xuất ngày ${todayKey().split('-').reverse().join('/')}`,
        columns: [
          { header: 'Mã NV', width: 12, value: (r) => r.code },
          { header: 'Họ tên', width: 26, value: (r) => r.fullName },
          { header: 'Ngày sinh', width: 12, date: true, value: (r) => excelDate(r.dob) },
          { header: 'Giới tính', width: 9, value: (r) => GENDER_LABEL[r.gender] },
          { header: 'Đơn vị', width: 28, value: (r) => r.orgUnit.name },
          { header: 'Chức vụ', width: 26, value: (r) => r.position },
          { header: 'SĐT', width: 13, value: (r) => r.phone },
          { header: 'Email công ty', width: 26, value: (r) => r.emailWork },
          { header: 'Ngày vào làm', width: 12, date: true, value: (r) => excelDate(r.hireDate) },
          { header: 'Đoàn thể', width: 30, value: (r) => r.memberships.map((m) => m.organization.name).join(', ') },
          { header: 'Trạng thái', width: 14, value: (r) => EMPLOYEE_STATUS_LABEL[r.status] },
          { header: 'Ngày nghỉ việc', width: 12, date: true, value: (r) => excelDate(r.leftOn) },
        ],
        rows,
      })
      return xlsxResponse(buf, `nhan-vien-${todayKey()}.xlsx`)
    }
    if (report === 'unions') {
      const { org, rows } = await exportOrgMembers(actor, sp.get('org') ?? '')
      type R = (typeof rows)[number]
      const buf = await sheetBuffer<R>({
        sheet: org.code,
        title: `Danh sách thành viên ${org.name} — ${todayKey().split('-').reverse().join('/')}`,
        columns: [
          { header: 'Mã NV', width: 12, value: (r) => r.employee.code },
          { header: 'Họ tên', width: 26, value: (r) => r.employee.fullName },
          { header: 'Giới tính', width: 9, value: (r) => GENDER_LABEL[r.employee.gender] },
          { header: 'Ngày sinh', width: 12, date: true, value: (r) => excelDate(r.employee.dob) },
          { header: 'Đơn vị', width: 28, value: (r) => r.employee.orgUnit.name },
          { header: 'Chức vụ', width: 24, value: (r) => r.employee.position },
          { header: 'Ngày gia nhập', width: 13, date: true, value: (r) => excelDate(r.joinedOn) },
          { header: 'Chi đoàn / chi bộ / tổ', width: 22, value: (r) => r.cellName },
          { header: 'Chức vụ trong tổ chức', width: 20, value: (r) => r.positionTitle },
          ...(org.isParty
            ? [
                { header: 'Ngày vào Đảng', width: 13, date: true, value: (r: R) => excelDate(r.partyDetails?.admittedOn) },
                { header: 'Ngày chính thức', width: 13, date: true, value: (r: R) => excelDate(r.partyDetails?.officialOn) },
              ]
            : []),
        ],
        rows,
      })
      return xlsxResponse(buf, `${org.code.toLowerCase()}-${todayKey()}.xlsx`)
    }
    if (report === 'team-attendance') {
      const m = sp.get('month') ?? ''
      const month = /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
      const { rows } = await teamAttendance(actor, { month, unitId: sp.get('unit') ?? undefined, q: sp.get('q') ?? undefined })
      await audit(actor, 'export.team_attendance', { type: 'report', id: month }, { after: { rows: rows.length } })
      type R = (typeof rows)[number]
      const buf = await sheetBuffer<R>({
        sheet: 'Chấm công',
        title: `Tổng hợp chấm công tháng ${month.split('-').reverse().join('/')}`,
        columns: [
          { header: 'Mã NV', width: 12, value: (r) => r.code },
          { header: 'Họ tên', width: 26, value: (r) => r.fullName },
          { header: 'Đơn vị', width: 28, value: (r) => r.orgUnit.name },
          { header: 'Ngày công', width: 10, value: (r) => r.workDays },
          { header: 'Vắng', width: 8, value: (r) => r.absentDays },
          { header: 'Lượt trễ', width: 9, value: (r) => r.lateCount },
          { header: 'Chờ giải trình/duyệt', width: 12, value: (r) => r.pending },
          { header: 'Chấp nhận', width: 10, value: (r) => r.accepted },
          { header: 'Không chấp nhận', width: 12, value: (r) => r.rejected },
          { header: 'Không giải trình', width: 12, value: (r) => r.expired },
          { header: 'Đã bù', width: 8, value: (r) => r.madeUp },
          { header: 'Tổng phút trễ', width: 11, value: (r) => r.minutes },
          { header: 'Mức cảnh báo', width: 11, value: (r) => r.warningLevel || null },
        ],
        rows,
      })
      return xlsxResponse(buf, `cham-cong-${month}.xlsx`)
    }
    if (report === 'ratings') {
      const month = sp.get('month') ?? ''
      if (!/^\d{4}-\d{2}$/.test(month)) return Response.json({ error: 'Tháng không hợp lệ.' }, { status: 400 })
      const { period, rows } = await ratingExportRows(actor, month)
      await audit(actor, 'export.ratings', { type: 'rating_period', id: period.id }, { after: { rows: rows.length } })
      type R = (typeof rows)[number]
      const mm = month.split('-').reverse().join('/')
      const buf = await sheetBuffer<R>({
        sheet: 'Xếp loại',
        title: `Bảng xếp loại tháng ${mm}${period.status === 'CLOSED' ? '' : ' (kỳ chưa chốt)'}`,
        columns: [
          { header: 'STT', width: 6, value: (_r, i) => i + 1 },
          { header: 'Mã NV', width: 12, value: (r) => r.employee.code },
          { header: 'Họ tên', width: 26, value: (r) => r.employee.fullName },
          { header: 'Đơn vị', width: 28, value: (r) => r.orgUnit.name },
          { header: 'Chức vụ', width: 22, value: (r) => r.employee.position },
          { header: 'Ngày công', width: 10, value: (r) => (r.suggestionReasons as { workDays?: number }).workDays ?? null },
          { header: 'Lượt trễ tính ngưỡng', width: 12, value: (r) => (r.suggestionReasons as { lateCounted?: number }).lateCounted ?? null },
          { header: 'Vắng không phép', width: 11, value: (r) => (r.suggestionReasons as { absentDays?: number }).absentDays ?? null },
          { header: 'Gợi ý', width: 8, value: (r) => r.suggestedGrade },
          { header: 'Xếp loại', width: 9, value: (r) => r.grade },
          { header: 'Nhận xét', width: 40, value: (r) => r.comment },
          { header: 'Người xếp loại', width: 24, value: (r) => r.rater.fullName },
        ],
        rows,
      })
      return xlsxResponse(buf, `xep-loai-${month}.xlsx`)
    }
    return Response.json({ error: 'Báo cáo không tồn tại.' }, { status: 404 })
  } catch (e) {
    if (e instanceof ForbiddenError) return Response.json({ error: e.message }, { status: 403 })
    if (e instanceof NotFoundError) return Response.json({ error: e.message }, { status: 404 })
    logError('api/exports', e)
    return Response.json({ error: 'Không xuất được báo cáo.' }, { status: 500 })
  }
}
