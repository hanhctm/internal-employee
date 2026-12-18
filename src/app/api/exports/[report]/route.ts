import { requireApiActor } from '@/server/auth'
import { ForbiddenError, NotFoundError } from '@/server/actor'
import { exportEmployees, type EmployeeFilter } from '@/server/services/employees'
import { exportOrgMembers } from '@/server/services/memberships'
import { teamAttendance } from '@/server/services/attendance'
import { ratingExportRows } from '@/server/services/ratings'
import { tripExportRows, type TripTab } from '@/server/services/trips'
import { awardExportRows, eligibility } from '@/server/services/awards'
import { audit } from '@/server/audit'
import { sheetBuffer, workbookBuffer, xlsxResponse } from '@/server/excel'
import { lateExportRows, makeupExportRows } from '@/server/services/reports'
import { EMPLOYEE_STATUS_LABEL, GENDER_LABEL, LATE_STATUS_LABEL, MAKEUP_STATUS_LABEL, STATUS_LABEL } from '@/lib/constants'
import { dateKeyOf, dateKeyOfDbDate, todayKey } from '@/lib/time'
import { logError } from '@/server/log'

export const dynamic = 'force-dynamic'

const excelDate = (d: Date | null | undefined) => (d ? new Date(dateKeyOfDbDate(d) + 'T00:00:00Z') : null)
const hmFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const hm = (d: Date | null | undefined) => (d ? hmFmt.format(d) : null)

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
      const { rows, pii } = await exportEmployees(actor, f)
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
          ...(pii
            ? [
                { header: 'Số CCCD', width: 15, value: (r: R) => r.cccd },
                { header: 'Ngày cấp CCCD', width: 12, date: true, value: (r: R) => excelDate(r.cccdIssueDate) },
                { header: 'Nơi cấp', width: 24, value: (r: R) => r.cccdIssuePlace },
                { header: 'Địa chỉ thường trú', width: 40, value: (r: R) => r.permanentAddress },
                { header: 'Mã số BHXH', width: 13, value: (r: R) => r.socialInsuranceNo },
              ]
            : []),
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
    if (report === 'team-attendance' || report === 'attendance') {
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
    if (report === 'late') {
      const m = sp.get('month') ?? ''
      const month = /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
      const { rows, summary } = await lateExportRows(actor, { month, unitId: sp.get('unit') ?? undefined })
      type R = (typeof rows)[number]
      type S = (typeof summary)[number]
      const mm = month.split('-').reverse().join('/')
      const buf = await workbookBuffer([
        {
          sheet: 'Tổng hợp',
          title: `Thống kê đi trễ và giải trình tháng ${mm}`,
          columns: [
            { header: 'Mã NV', width: 12, value: (r: S) => r.code },
            { header: 'Họ tên', width: 26, value: (r: S) => r.fullName },
            { header: 'Đơn vị', width: 28, value: (r: S) => r.unit },
            { header: 'Số lượt trễ', width: 10, num: true, value: (r: S) => r.count },
            { header: 'Tổng phút trễ', width: 11, num: true, value: (r: S) => r.minutes },
            { header: 'Chấp nhận', width: 10, value: (r: S) => r.accepted },
            { header: 'Không chấp nhận', width: 12, value: (r: S) => r.rejected },
            { header: 'Không giải trình', width: 12, value: (r: S) => r.expired },
            { header: 'Đang xử lý', width: 10, value: (r: S) => r.pending },
            { header: 'Đã bù', width: 8, value: (r: S) => r.madeUp },
            { header: 'Đã hủy (nghỉ phép/công tác)', width: 14, value: (r: S) => r.cancelled },
          ],
          rows: summary,
        },
        {
          sheet: 'Chi tiết',
          title: `Chi tiết lượt đi trễ tháng ${mm}`,
          columns: [
            { header: 'Mã NV', width: 12, value: (r: R) => r.employee.code },
            { header: 'Họ tên', width: 26, value: (r: R) => r.employee.fullName },
            { header: 'Đơn vị', width: 28, value: (r: R) => r.employee.orgUnit.name },
            { header: 'Ngày', width: 12, date: true, value: (r: R) => excelDate(r.workDate) },
            { header: 'Giờ vào ca', width: 9, value: (r: R) => hm(r.shiftStartAt) },
            { header: 'Giờ đến', width: 9, value: (r: R) => hm(r.firstInAt) },
            { header: 'Số phút trễ', width: 10, num: true, value: (r: R) => r.minutesLate },
            { header: 'Trạng thái', width: 18, value: (r: R) => LATE_STATUS_LABEL[r.status] },
            { header: 'Lý do', width: 22, value: (r: R) => r.explanation?.reason.name },
            { header: 'Nội dung giải trình', width: 40, value: (r: R) => r.explanation?.content },
            { header: 'Người duyệt', width: 22, value: (r: R) => r.approver?.fullName },
            { header: 'Ghi chú duyệt', width: 30, value: (r: R) => r.explanation?.decisionNote },
          ],
          rows,
        },
      ])
      return xlsxResponse(buf, `di-tre-${month}.xlsx`)
    }
    if (report === 'makeup') {
      const m = sp.get('month') ?? ''
      const month = /^\d{4}-\d{2}$/.test(m) ? m : todayKey().slice(0, 7)
      const rows = await makeupExportRows(actor, { month, unitId: sp.get('unit') ?? undefined })
      type R = (typeof rows)[number]
      const dm = (keys: string[]) => keys.map((k) => k.slice(8) + '/' + k.slice(5, 7)).join(', ')
      const buf = await sheetBuffer<R>({
        sheet: 'Công bù',
        title: `Đăng ký công bù tháng ${month.split('-').reverse().join('/')}`,
        columns: [
          { header: 'Mã NV', width: 12, value: (r) => r.employee.code },
          { header: 'Họ tên', width: 26, value: (r) => r.employee.fullName },
          { header: 'Đơn vị', width: 28, value: (r) => r.employee.orgUnit.name },
          { header: 'Ngày đăng ký', width: 12, date: true, value: (r) => new Date(dateKeyOf(r.createdAt) + 'T00:00:00Z') },
          { header: 'Ngày cần bù', width: 18, value: (r) => dm(r.targetDates) },
          { header: 'Phút cần bù', width: 10, num: true, value: (r) => r.requiredMinutes },
          { header: 'Buổi làm bù', width: 22, value: (r) => dm(r.sessionDates) },
          { header: 'Phút đăng ký', width: 10, num: true, value: (r) => r.plannedMinutes },
          { header: 'Phút thực tế', width: 10, num: true, value: (r) => r.actualMinutes },
          { header: 'Nội dung công việc', width: 36, value: (r) => r.workDescription },
          { header: 'Trạng thái', width: 20, value: (r) => MAKEUP_STATUS_LABEL[r.status] },
          { header: 'Người duyệt', width: 22, value: (r) => r.approver.fullName },
          { header: 'Ghi chú duyệt', width: 30, value: (r) => r.decisionNote },
        ],
        rows,
      })
      return xlsxResponse(buf, `cong-bu-${month}.xlsx`)
    }
    if (report === 'trips') {
      const y = Number(sp.get('year'))
      const tab = (['ongoing', 'upcoming', 'unreported', 'all'].includes(sp.get('tab') ?? '') ? sp.get('tab') : 'all') as TripTab
      const rows = await tripExportRows(actor, { tab, year: y >= 2000 && y <= 2100 ? y : undefined })
      await audit(actor, 'export.trips', { type: 'report', id: 'trips' }, { after: { rows: rows.length, tab, year: y || null } })
      type R = (typeof rows)[number]
      const buf = await sheetBuffer<R>({
        sheet: 'Công tác',
        title: `Sổ công tác nước ngoài${y ? ` năm ${y}` : ''} — xuất ngày ${todayKey().split('-').reverse().join('/')}`,
        columns: [
          { header: 'Số quyết định', width: 16, value: (r) => r.trip.decisionNo },
          { header: 'Ngày QĐ', width: 12, date: true, value: (r) => excelDate(r.trip.decisionDate) },
          { header: 'Mã NV', width: 12, value: (r) => r.employee.code },
          { header: 'Họ tên', width: 26, value: (r) => r.employee.fullName },
          { header: 'Đơn vị', width: 26, value: (r) => r.employee.orgUnit.name },
          { header: 'Trưởng đoàn', width: 10, value: (r) => (r.isLeader ? 'x' : null) },
          { header: 'Quốc gia', width: 22, value: (r) => r.trip.countries.map((c) => c.country.nameVi).join(', ') },
          { header: 'Mục đích', width: 36, value: (r) => r.trip.purpose },
          { header: 'Đơn vị mời', width: 24, value: (r) => r.trip.hostOrganization },
          { header: 'Ngày đi', width: 12, date: true, value: (r) => excelDate(r.trip.departOn) },
          { header: 'Ngày về', width: 12, date: true, value: (r) => excelDate(r.trip.actualReturnOn ?? r.trip.returnOn) },
          { header: 'Nguồn kinh phí', width: 18, value: (r) => r.trip.fundingSource },
          { header: 'Trạng thái', width: 16, value: (r) => STATUS_LABEL.trip[r.trip.status] ?? r.trip.status },
          { header: 'Đã nộp báo cáo', width: 12, value: (r) => (r.reportSubmittedAt ? 'Có' : 'Chưa') },
        ],
        rows,
      })
      return xlsxResponse(buf, `cong-tac-${todayKey()}.xlsx`)
    }
    if (report === 'awards') {
      const y = Number(sp.get('year'))
      const rows = await awardExportRows(actor, { typeId: sp.get('type') ?? undefined, year: y >= 2000 && y <= 2100 ? y : undefined, unit: sp.get('unit') ?? undefined, q: sp.get('q') ?? undefined })
      await audit(actor, 'export.awards', { type: 'report', id: 'awards' }, { after: { rows: rows.length } })
      type R = (typeof rows)[number]
      const buf = await sheetBuffer<R>({
        sheet: 'Khen thưởng',
        title: `Danh sách khen thưởng — xuất ngày ${todayKey().split('-').reverse().join('/')}`,
        columns: [
          { header: 'STT', width: 6, value: (_r, i) => i + 1 },
          { header: 'Mã NV', width: 12, value: (r) => r.employee.code },
          { header: 'Họ tên', width: 26, value: (r) => r.employee.fullName },
          { header: 'Đơn vị', width: 26, value: (r) => r.employee.orgUnit.name },
          { header: 'Danh hiệu', width: 26, value: (r) => r.awardType.name },
          { header: 'Đợt', width: 22, value: (r) => r.period },
          { header: 'Số quyết định', width: 16, value: (r) => r.decisionNo },
          { header: 'Ngày quyết định', width: 13, date: true, value: (r) => excelDate(r.decisionDate) },
          { header: 'Cấp khen', width: 18, value: (r) => r.awardLevel },
          { header: 'Tiền thưởng (đ)', width: 14, num: true, value: (r) => r.amount },
          { header: 'Ghi chú', width: 30, value: (r) => r.note },
        ],
        rows,
      })
      return xlsxResponse(buf, `khen-thuong-${todayKey()}.xlsx`)
    }
    if (report === 'award-eligibility') {
      const year = Number(sp.get('year'))
      if (!(year >= 2000 && year <= 2100) || !sp.get('type')) return Response.json({ error: 'Thiếu danh hiệu hoặc năm.' }, { status: 400 })
      const data = await eligibility(actor, { awardTypeId: sp.get('type')!, year })
      const rows = data.rows.filter((r) => r.eligible && !r.awardedDecision)
      await audit(actor, 'export.award_eligibility', { type: 'award_type', id: data.type.id }, { after: { year, rows: rows.length } })
      type R = (typeof rows)[number]
      const buf = await sheetBuffer<R>({
        sheet: 'Đề cử',
        title: `Danh sách đề cử ${data.type.name} ${data.type.cycle === 'HALF_YEAR' ? `6 tháng đầu năm ${year}` : `năm ${year}`}`,
        columns: [
          { header: 'STT', width: 6, value: (_r, i) => i + 1 },
          { header: 'Mã NV', width: 12, value: (r) => r.employee.code },
          { header: 'Họ tên', width: 26, value: (r) => r.employee.fullName },
          { header: 'Đơn vị', width: 28, value: (r) => r.employee.unit },
          { header: 'Số tháng A', width: 10, value: (r) => r.counts.A },
          { header: 'Số tháng B', width: 10, value: (r) => r.counts.B },
          { header: 'Số tháng C', width: 10, value: (r) => r.counts.C },
          { header: 'Tháng đã xếp', width: 12, value: (r) => `${r.counts.rated}/${r.counts.months}` },
        ],
        rows,
      })
      return xlsxResponse(buf, `de-cu-${data.type.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/\s+/g, '-').toLowerCase()}-${year}.xlsx`)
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
