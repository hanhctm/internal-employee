import type { Tone } from '@/components/ui/badge'

export const ROLES = ['EMPLOYEE', 'MANAGER', 'HR', 'LEADER', 'ADMIN'] as const
export type Role = (typeof ROLES)[number]
export const ROLE_LABEL: Record<Role, string> = {
  EMPLOYEE: 'Nhân viên',
  MANAGER: 'Quản lý trực tiếp',
  HR: 'Cán bộ Nhân sự',
  LEADER: 'Ban Giám đốc',
  ADMIN: 'Quản trị hệ thống',
}
export const PERMISSION_LABEL = {
  PII_VIEW: 'Xem dữ liệu cá nhân (pii.view)',
  PARTY_VIEW: 'Xem thông tin Đảng viên (party.view)',
  UNION_OFFICER: 'Phụ trách tổ chức đoàn thể',
} as const

export const GENDER_LABEL = { MALE: 'Nam', FEMALE: 'Nữ' } as const
export const EMPLOYEE_STATUS_LABEL = { ACTIVE: 'Đang làm việc', LEFT: 'Nghỉ việc' } as const

export const LATE_STATUS_LABEL = {
  PENDING: 'Chờ giải trình',
  SUBMITTED: 'Chờ duyệt',
  ACCEPTED: 'Được chấp nhận',
  REJECTED: 'Không chấp nhận',
  EXPIRED: 'Không giải trình',
  MAKEUP_PENDING: 'Chờ làm bù',
  MADE_UP: 'Đã bù',
  CANCELLED: 'Đã hủy (nghỉ có phép)',
} as const
export type LateStatus = keyof typeof LATE_STATUS_LABEL

export const MAKEUP_STATUS_LABEL = {
  PENDING: 'Chờ duyệt',
  NEEDS_INFO: 'Cần bổ sung',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  COMPLETED: 'Đã bù',
  SHORTFALL: 'Bù thiếu',
  FAILED: 'Không đạt',
  CANCELLED: 'Đã hủy',
} as const
export type MakeupStatus = keyof typeof MAKEUP_STATUS_LABEL

export const TRIP_STATUS_LABEL = {
  PLANNED: 'Dự kiến',
  ONGOING: 'Đang công tác',
  RETURNED: 'Đã về',
  REPORTED: 'Đã báo cáo',
  CANCELLED: 'Đã hủy',
} as const
export const MEMBERSHIP_STATUS_LABEL = {
  ACTIVE: 'Đang sinh hoạt',
  TRANSFERRED: 'Chuyển sinh hoạt',
  GRADUATED: 'Đã trưởng thành',
  ENDED: 'Ra khỏi tổ chức',
} as const
export const REQUEST_STATUS_LABEL = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', CANCELLED: 'Đã hủy' } as const
export const CHANGE_GROUP_LABEL = {
  IDENTITY: 'CCCD',
  PERMANENT_ADDRESS: 'Địa chỉ thường trú',
  DEPENDENT_ADD: 'Thêm thân nhân',
  DEPENDENT_UPDATE: 'Sửa thân nhân',
  DEPENDENT_REMOVE: 'Ngưng thân nhân',
} as const
export const PASSPORT_TYPE_LABEL = { ORDINARY: 'Phổ thông', OFFICIAL: 'Công vụ', DIPLOMATIC: 'Ngoại giao' } as const
export const AWARD_CYCLE_LABEL = { YEAR: 'Năm', HALF_YEAR: '6 tháng', ADHOC: 'Đột xuất' } as const
export const AWARD_TARGET_LABEL = { INDIVIDUAL: 'Cá nhân', FAMILY: 'Hộ gia đình' } as const
export const PERIOD_STATUS_LABEL = { OPEN: 'Đang mở', CLOSED: 'Đã chốt' } as const
export const HOLIDAY_KIND_LABEL = { HOLIDAY: 'Nghỉ lễ', COMPENSATORY_OFF: 'Nghỉ bù', COMPENSATORY_WORKDAY: 'Làm bù (toàn đơn vị)' } as const
export const DAY_PART_LABEL = { FULL: 'Cả ngày', AM: 'Sáng', PM: 'Chiều' } as const
export const IMPORT_STATUS_LABEL = { QUEUED: 'Đang chờ', PROCESSING: 'Đang xử lý', DONE: 'Xong', FAILED: 'Lỗi' } as const
export const DAY_TYPE_LABEL = {
  WORKDAY: 'Làm việc',
  WEEKEND: 'Cuối tuần',
  HOLIDAY: 'Nghỉ lễ',
  LEAVE: 'Nghỉ phép',
  HALF_LEAVE: 'Nghỉ nửa ngày',
  TRIP: 'Công tác',
  MAKEUP: 'Làm bù',
} as const
export const OUTBOX_STATUS_LABEL = { PENDING: 'Chờ gửi', SENT: 'Đã gửi', FAILED: 'Lỗi' } as const
export const MAKEUP_KIND_LABEL = { LATE: 'Đi trễ', EARLY_LEAVE: 'Về sớm', ABSENT: 'Vắng' } as const
export const LEAVE_TYPES = ['Phép năm', 'Ốm đau', 'Việc riêng có lương', 'Việc riêng không lương', 'Thai sản', 'Khác'] as const
export const DEPENDENT_RELATIONS = ['Vợ', 'Chồng', 'Con', 'Cha', 'Mẹ', 'Cha vợ/chồng', 'Mẹ vợ/chồng'] as const
export const UNION_SHORT: Record<string, string> = { DOAN: 'ĐTN', HOIPN: 'HPN', DANG: 'ĐV', CONGDOAN: 'CĐ' }

/** Bảng màu badge theo Design System mục 7 — không chọn màu tại chỗ. */
export const STATUS_TONE = {
  late: { ACCEPTED: 'success', MADE_UP: 'success', SUBMITTED: 'info', MAKEUP_PENDING: 'info', PENDING: 'warning', REJECTED: 'danger', EXPIRED: 'danger', CANCELLED: 'neutral' },
  makeup: { APPROVED: 'success', COMPLETED: 'success', PENDING: 'info', NEEDS_INFO: 'warning', SHORTFALL: 'warning', REJECTED: 'danger', FAILED: 'danger', CANCELLED: 'neutral' },
  request: { APPROVED: 'success', PENDING: 'warning', REJECTED: 'danger', CANCELLED: 'neutral' },
  trip: { REPORTED: 'success', ONGOING: 'info', RETURNED: 'warning', OVERDUE: 'danger', PLANNED: 'neutral', CANCELLED: 'neutral' },
  period: { OPEN: 'info', OVERDUE: 'warning', CLOSED: 'neutral' },
  grade: { A: 'success', B: 'info', C: 'danger', NONE: 'neutral' },
  warning: { '1': 'warning', '2': 'danger', '3': 'danger' },
  import: { DONE: 'success', PROCESSING: 'info', QUEUED: 'warning', FAILED: 'danger' },
  employee: { ACTIVE: 'success', LEFT: 'neutral' },
  outbox: { SENT: 'success', PENDING: 'info', FAILED: 'danger' },
  membership: { ACTIVE: 'success', TRANSFERRED: 'info', GRADUATED: 'neutral', ENDED: 'neutral' },
} as const satisfies Record<string, Record<string, Tone>>

export const STATUS_LABEL: Record<keyof typeof STATUS_TONE, Record<string, string>> = {
  late: LATE_STATUS_LABEL,
  makeup: MAKEUP_STATUS_LABEL,
  request: REQUEST_STATUS_LABEL,
  trip: { ...TRIP_STATUS_LABEL, OVERDUE: 'Quá hạn báo cáo', RETURNED: 'Đã về (chưa báo cáo)' },
  period: { ...PERIOD_STATUS_LABEL, OVERDUE: 'Quá hạn nộp' },
  grade: { A: 'A', B: 'B', C: 'C', NONE: 'Chưa xếp' },
  warning: { '1': 'Mức 1', '2': 'Mức 2', '3': 'Mức 3' },
  import: IMPORT_STATUS_LABEL,
  employee: EMPLOYEE_STATUS_LABEL,
  outbox: OUTBOX_STATUS_LABEL,
  membership: MEMBERSHIP_STATUS_LABEL,
}
