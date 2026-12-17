import { addDaysKey, dateKeyOf, instantAt, isoWeekday, minuteOfDayVN, type DateKey } from '@/lib/time'

export type HolidayKind = 'HOLIDAY' | 'COMPENSATORY_OFF' | 'COMPENSATORY_WORKDAY'
export type HolidayMap = ReadonlyMap<DateKey, HolidayKind>

/** Ngày làm việc của một người: theo ca (weekdays ISO) + lịch nghỉ lễ / làm bù toàn đơn vị. */
export function isWorkingDay(key: DateKey, weekdays: readonly number[], holidays: HolidayMap): boolean {
  const h = holidays.get(key)
  if (h === 'HOLIDAY' || h === 'COMPENSATORY_OFF') return false
  if (h === 'COMPENSATORY_WORKDAY') return true
  return weekdays.includes(isoWeekday(key))
}

/**
 * Cộng n ngày làm việc (Backend Schema 6.5): đi từng ngày theo lịch Asia/Ho_Chi_Minh,
 * kết quả = cùng giờ-phút của `from` vào ngày làm việc thứ n.
 * Ví dụ: 10:15 Thứ 6 + 2 → 10:15 Thứ 3 tuần sau.
 */
export function addWorkingDays(from: Date, n: number, weekdays: readonly number[], holidays: HolidayMap): Date {
  const minute = minuteOfDayVN(from)
  let key = dateKeyOf(from)
  let count = 0
  let guard = 0
  while (count < n) {
    key = addDaysKey(key, 1)
    if (isWorkingDay(key, weekdays, holidays)) count++
    if (++guard > 400) throw new Error('Không tìm được ngày làm việc trong 400 ngày')
  }
  return instantAt(key, minute)
}

/** Số ngày làm việc đã trôi qua kể từ `from` tới `now` (ngày đầu không tính). */
export function workingDaysBetween(from: Date, now: Date, weekdays: readonly number[], holidays: HolidayMap): number {
  let key = dateKeyOf(from)
  const end = dateKeyOf(now)
  let count = 0
  while (key < end) {
    key = addDaysKey(key, 1)
    if (isWorkingDay(key, weekdays, holidays)) count++
  }
  return count
}
