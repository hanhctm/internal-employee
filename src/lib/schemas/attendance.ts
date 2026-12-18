import { z } from 'zod'
import { dateKey, optionalText, uuid } from './index'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ không hợp lệ (HH:mm).')

export const explanationSchema = z
  .object({
    id: uuid,
    reasonCode: z.string().min(1, 'Chọn nhóm lý do.'),
    content: z.string().trim().min(10, 'Nội dung giải trình tối thiểu 10 ký tự.').max(2000, 'Tối đa 2.000 ký tự.'),
    actualInTime: hhmm.or(z.literal('')).optional(),
    evidenceFileId: uuid.nullable().optional(),
  })
export type ExplanationInput = z.infer<typeof explanationSchema>

export const lateReviewSchema = z
  .object({ ids: z.array(uuid).min(1, 'Chọn ít nhất một lượt.').max(200), decision: z.enum(['ACCEPT', 'REJECT']), note: optionalText(500) })
  .refine((v) => v.decision === 'ACCEPT' || !!v.note, { path: ['note'], message: 'Nhập ghi chú khi không chấp nhận.' })
  .refine((v) => v.decision === 'ACCEPT' || v.ids.length === 1, { path: ['ids'], message: 'Không chấp nhận phải xử lý từng lượt.' })

export const reassignSchema = z.object({ ids: z.array(uuid).min(1).max(500), approverEmployeeId: uuid, note: optionalText(500) })

export const leaveSchema = z
  .object({
    id: uuid.optional(),
    employeeId: uuid,
    fromDate: dateKey,
    toDate: dateKey,
    part: z.enum(['FULL', 'AM', 'PM']),
    leaveType: z.string().min(1, 'Chọn loại nghỉ.'),
    note: optionalText(500),
  })
  .refine((v) => v.toDate >= v.fromDate, { path: ['toDate'], message: 'Đến ngày phải sau hoặc bằng từ ngày.' })
  .refine((v) => v.part === 'FULL' || v.fromDate === v.toDate, { path: ['part'], message: 'Nghỉ nửa ngày chỉ áp dụng cho một ngày.' })
export type LeaveInput = z.infer<typeof leaveSchema>

export const shiftSchema = z
  .object({
    id: uuid.optional(),
    name: z.string().trim().min(1, 'Nhập tên ca.').max(100),
    startTime: hhmm,
    endTime: hhmm,
    breakStart: hhmm.or(z.literal('')).optional(),
    breakEnd: hhmm.or(z.literal('')).optional(),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1, 'Chọn ít nhất một ngày trong tuần.'),
    graceMinutes: z.coerce.number().int().min(0, 'Từ 0 đến 60 phút.').max(60, 'Từ 0 đến 60 phút.'),
    isActive: z.boolean().default(true),
  })
  .refine((v) => v.endTime > v.startTime, { path: ['endTime'], message: 'Giờ ra phải sau giờ vào.' })
  .refine((v) => !v.breakStart === !v.breakEnd, { path: ['breakEnd'], message: 'Nhập đủ giờ bắt đầu và kết thúc nghỉ trưa.' })
  .refine((v) => !v.breakStart || !v.breakEnd || (v.breakStart > v.startTime && v.breakEnd > v.breakStart && v.breakEnd < v.endTime), {
    path: ['breakEnd'],
    message: 'Nghỉ trưa phải nằm trong ca.',
  })
export type ShiftInput = z.infer<typeof shiftSchema>

export const shiftAssignmentSchema = z
  .object({
    shiftId: uuid,
    target: z.enum(['UNIT', 'EMPLOYEE']),
    orgUnitId: uuid.nullable().optional(),
    employeeId: uuid.nullable().optional(),
    effectiveFrom: dateKey,
    effectiveTo: dateKey.or(z.literal('')).nullable().optional(),
  })
  .refine((v) => (v.target === 'UNIT' ? !!v.orgUnitId : !!v.employeeId), { path: ['orgUnitId'], message: 'Chọn đơn vị hoặc nhân viên.' })
  .refine((v) => !v.effectiveTo || v.effectiveTo >= v.effectiveFrom, { path: ['effectiveTo'], message: 'Ngày kết thúc phải sau ngày hiệu lực.' })

export const holidaySchema = z.object({
  date: dateKey,
  name: z.string().trim().min(1, 'Nhập tên ngày.').max(200),
  kind: z.enum(['HOLIDAY', 'COMPENSATORY_OFF', 'COMPENSATORY_WORKDAY']),
})

export const mappingInputSchema = z.object({
  sheet: z.coerce.number().int().min(1).max(50),
  headerRow: z.coerce.number().int().min(0).max(50),
  codeCol: z.string().trim().regex(/^[A-Za-z]{1,3}$/, 'Cột phải là chữ cái, vd. A'),
  dateCol: z.string().trim().regex(/^[A-Za-z]{1,3}$/, 'Cột phải là chữ cái, vd. B'),
  timeCol: z.string().trim().regex(/^[A-Za-z]{1,3}$/, 'Cột phải là chữ cái, vd. C').or(z.literal('')),
  dateFormat: z.enum(['dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd']),
  combined: z.boolean(),
})

export const attendancePreviewSchema = z
  .object({ fileId: uuid, mappingId: uuid.nullable().optional(), mapping: mappingInputSchema.optional() })
  .refine((v) => v.mappingId || v.mapping, { path: ['mappingId'], message: 'Chọn mẫu ánh xạ hoặc nhập ánh xạ mới.' })

export const attendanceImportSchema = z
  .object({
    fileId: uuid,
    mappingId: uuid.nullable().optional(),
    mapping: mappingInputSchema.optional(),
    saveAs: z.string().trim().max(100).optional(),
  })
  .refine((v) => v.mappingId || v.mapping, { path: ['mappingId'], message: 'Chọn mẫu ánh xạ hoặc nhập ánh xạ mới.' })
  .refine((v) => v.mapping?.combined || v.mappingId || v.mapping?.timeCol, { path: ['mapping.timeCol'], message: 'Nhập cột giờ.' })
export type AttendanceImportInput = z.infer<typeof attendanceImportSchema>

export const assignCodeSchema = z.object({ employeeId: uuid, attendanceCode: z.string().trim().min(1, 'Nhập mã chấm công.').max(30) })
