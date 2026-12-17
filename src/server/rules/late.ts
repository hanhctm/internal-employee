import { instantAt, isoWeekday, type DateKey } from '@/lib/time'
import type { HolidayKind } from './working-days'

export type DayType = 'WORKDAY' | 'WEEKEND' | 'HOLIDAY' | 'LEAVE' | 'HALF_LEAVE' | 'TRIP' | 'MAKEUP'

export type ShiftLite = {
  id: string
  startMin: number
  endMin: number
  breakStartMin: number | null
  breakEndMin: number | null
  weekdays: readonly number[]
  graceMinutes: number
}

export type ComputeDayInput = {
  date: DateKey
  shift: ShiftLite | null
  holidayKind?: HolidayKind | null
  leavePart?: 'FULL' | 'AM' | 'PM' | null
  onTrip?: boolean
  hasApprovedMakeupSession?: boolean
  /** Mọi punch của nhân viên quanh ngày (có thể gồm ngày trước/sau) */
  punches: readonly Date[]
  /** Khung buổi làm bù — punch trong khung không tính cho ca thường */
  makeupWindows?: readonly { start: Date; end: Date }[]
}

export type ComputeDayResult = {
  dayType: DayType
  firstIn: Date | null
  lastOut: Date | null
  /** Mốc giờ vào dùng để tính trễ (null nếu loại ngày không tính trễ) */
  expectedInAt: Date | null
  minutesLate: number
  minutesEarly: number
  isAbsent: boolean
}

const H = 60 * 60 * 1000
const MIN = 60 * 1000

export function truncateToMinute(d: Date): Date {
  return new Date(Math.floor(d.getTime() / MIN) * MIN)
}

/** Số phút trễ: so ở độ chính xác phút; tính từ giờ vào ca, không trừ ân hạn. */
export function minutesLate(firstIn: Date, expectedIn: Date, graceMinutes: number): number {
  const inMin = truncateToMinute(firstIn).getTime()
  const start = expectedIn.getTime()
  if (inMin > start + graceMinutes * MIN) return Math.round((inMin - start) / MIN)
  return 0
}

export function classifyDay(input: Pick<ComputeDayInput, 'date' | 'shift' | 'holidayKind' | 'leavePart' | 'onTrip' | 'hasApprovedMakeupSession'>): DayType {
  const { date, shift, holidayKind, leavePart, onTrip, hasApprovedMakeupSession } = input
  if (holidayKind === 'HOLIDAY' || holidayKind === 'COMPENSATORY_OFF') return 'HOLIDAY'
  const isWork = holidayKind === 'COMPENSATORY_WORKDAY' || (shift != null && shift.weekdays.includes(isoWeekday(date)))
  if (!isWork || !shift) return hasApprovedMakeupSession ? 'MAKEUP' : 'WEEKEND'
  if (leavePart === 'FULL') return 'LEAVE'
  if (leavePart === 'AM' || leavePart === 'PM') return 'HALF_LEAVE'
  if (onTrip) return 'TRIP'
  return 'WORKDAY'
}

/** Tính ngày công và phát hiện đi trễ cho một (nhân viên, ngày) — Backend Schema 6.4. */
export function computeDay(input: ComputeDayInput): ComputeDayResult {
  const dayType = classifyDay(input)
  const shift = input.shift
  const none: ComputeDayResult = { dayType, firstIn: null, lastOut: null, expectedInAt: null, minutesLate: 0, minutesEarly: 0, isAbsent: false }
  if (!shift) return none

  const start = instantAt(input.date, shift.startMin)
  const end = instantAt(input.date, shift.endMin)
  const windows = input.makeupWindows ?? []
  const usable = input.punches.filter((p) => !windows.some((w) => p >= w.start && p <= w.end))

  let firstIn: Date | null = null
  let lastOut: Date | null = null
  for (const p of usable) {
    if (p.getTime() >= start.getTime() - 4 * H && p <= end && (!firstIn || p < firstIn)) firstIn = p
    if (p >= start && p.getTime() <= end.getTime() + 6 * H && (!lastOut || p > lastOut)) lastOut = p
  }

  let expectedInAt: Date | null = null
  let expectedOutAt: Date | null = null
  if (dayType === 'WORKDAY') {
    expectedInAt = start
    expectedOutAt = end
  } else if (dayType === 'HALF_LEAVE' && input.leavePart === 'AM') {
    expectedInAt = shift.breakEndMin != null ? instantAt(input.date, shift.breakEndMin) : null
    expectedOutAt = end
  } else if (dayType === 'HALF_LEAVE' && input.leavePart === 'PM') {
    expectedInAt = start
    expectedOutAt = shift.breakStartMin != null ? instantAt(input.date, shift.breakStartMin) : null
  }

  const late = firstIn && expectedInAt ? minutesLate(firstIn, expectedInAt, shift.graceMinutes) : 0
  let early = 0
  if (lastOut && expectedOutAt && lastOut < expectedOutAt) {
    early = Math.ceil((expectedOutAt.getTime() - lastOut.getTime()) / MIN)
  }
  const isAbsent = dayType === 'WORKDAY' && !firstIn && !lastOut
  return { dayType, firstIn, lastOut, expectedInAt, minutesLate: late, minutesEarly: early, isAbsent }
}
