import { TZDate } from '@date-fns/tz'
import { format, formatDistanceToNowStrict } from 'date-fns'
import { vi } from 'date-fns/locale'

/**
 * Mọi phép tính giờ theo Asia/Ho_Chi_Minh, không phụ thuộc TZ của máy.
 * Quy ước:
 *  - "DateKey" = chuỗi 'yyyy-MM-dd' của một ngày dương lịch theo giờ Việt Nam.
 *  - Cột kiểu `date` của PostgreSQL được Prisma trả về Date lúc 00:00 UTC → dùng dateKeyOfDbDate().
 *  - Cột kiểu `time` được trả về Date 1970-01-01THH:mm:ssZ → dùng minutesOfDbTime().
 */
export const TZ = 'Asia/Ho_Chi_Minh'
export type DateKey = string

export function vn(d: Date | number = Date.now()): TZDate {
  return new TZDate(typeof d === 'number' ? d : d.getTime(), TZ)
}

/** Ngày (theo giờ VN) của một thời điểm. */
export function dateKeyOf(instant: Date | number): DateKey {
  return format(vn(instant), 'yyyy-MM-dd')
}

export function todayKey(now: Date = new Date()): DateKey {
  return dateKeyOf(now)
}

/** Cột date của Prisma (00:00 UTC) → 'yyyy-MM-dd' */
export function dateKeyOfDbDate(d: Date): DateKey {
  return d.toISOString().slice(0, 10)
}

/** 'yyyy-MM-dd' → Date dùng để ghi vào cột date qua Prisma */
export function dbDate(key: DateKey): Date {
  return new Date(`${key}T00:00:00.000Z`)
}

/** Cột time của Prisma → số phút từ 00:00 */
export function minutesOfDbTime(d: Date | null | undefined): number | null {
  if (!d) return null
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** 'HH:mm' → Date dùng để ghi vào cột time qua Prisma */
export function dbTime(hhmm: string): Date {
  return new Date(`1970-01-01T${hhmm.length === 5 ? hhmm + ':00' : hhmm}.000Z`)
}

export function hhmmOfMinutes(m: number): string {
  const h = Math.floor(m / 60)
  const mm = m % 60
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

export function hhmmOfDbTime(d: Date | null | undefined): string {
  const m = minutesOfDbTime(d)
  return m == null ? '' : hhmmOfMinutes(m)
}

/** Thời điểm tương ứng HH:mm (tính bằng phút) của ngày key theo giờ VN. */
export function instantAt(key: DateKey, minutesOfDay: number): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  const t = new TZDate(y, m - 1, d, Math.floor(minutesOfDay / 60), minutesOfDay % 60, 0, TZ)
  return new Date(t.getTime())
}

/** Số phút trong ngày (giờ VN) của một thời điểm, cắt về phút. */
export function minuteOfDayVN(instant: Date): number {
  const t = vn(instant)
  return t.getHours() * 60 + t.getMinutes()
}

/** Thứ ISO (1 = Thứ 2 … 7 = Chủ nhật) của ngày key. */
export function isoWeekday(key: DateKey): number {
  const d = new Date(`${key}T00:00:00Z`).getUTCDay()
  return d === 0 ? 7 : d
}

export function addDaysKey(key: DateKey, n: number): DateKey {
  const d = new Date(`${key}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function eachDayKey(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = []
  for (let k = from; k <= to; k = addDaysKey(k, 1)) out.push(k)
  return out
}

/** 'yyyy-MM' → ngày đầu & cuối tháng */
export function monthRange(ym: string): { from: DateKey; to: DateKey } {
  const [y, m] = ym.split('-').map(Number) as [number, number]
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` }
}

export function monthKeyOf(key: DateKey): string {
  return key.slice(0, 7)
}

export function prevMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number) as [number, number]
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}
export function nextMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number) as [number, number]
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

const WEEKDAY_VI = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']

/** 'yyyy-MM-dd' → 'dd/MM/yyyy' */
export function fmtDateKey(key: DateKey | null | undefined): string {
  if (!key) return '—'
  const [y, m, d] = key.split('-')
  return `${d}/${m}/${y}`
}
export function fmtDbDate(d: Date | null | undefined): string {
  return d ? fmtDateKey(dateKeyOfDbDate(d)) : '—'
}
/** Thời điểm → 'dd/MM/yyyy' theo giờ VN */
export function fmtDate(instant: Date | null | undefined): string {
  return instant ? format(vn(instant), 'dd/MM/yyyy') : '—'
}
export function fmtTime(instant: Date | null | undefined): string {
  return instant ? format(vn(instant), 'HH:mm') : '—'
}
export function fmtDateTime(instant: Date | null | undefined): string {
  return instant ? format(vn(instant), 'HH:mm dd/MM/yyyy') : '—'
}
/** 'Thứ 6, 18/12/2026' */
export function fmtWeekdayDate(key: DateKey): string {
  const wd = new Date(`${key}T00:00:00Z`).getUTCDay()
  return `${WEEKDAY_VI[wd]}, ${fmtDateKey(key)}`
}
/** '10:15 Thứ 3, 22/12/2026' */
export function fmtDeadline(instant: Date): string {
  return `${fmtTime(instant)} ${fmtWeekdayDate(dateKeyOf(instant))}`
}
export function fmtRelative(instant: Date): string {
  return formatDistanceToNowStrict(instant, { addSuffix: true, locale: vi })
}
export function fmtMonth(ym: string): string {
  const [y, m] = ym.split('-')
  return `${m}/${y}`
}

export function fmtNumber(n: number | bigint | null | undefined): string {
  if (n == null) return '—'
  return new Intl.NumberFormat('vi-VN').format(n)
}
export function fmtMoney(n: number | string | null | undefined): string {
  if (n == null || n === '') return '—'
  return `${new Intl.NumberFormat('vi-VN').format(Number(n))} đ`
}

/** Tuổi tròn năm tại ngày key */
export function ageAt(dobKey: DateKey, atKey: DateKey): number {
  const [y1, m1, d1] = dobKey.split('-').map(Number) as [number, number, number]
  const [y2, m2, d2] = atKey.split('-').map(Number) as [number, number, number]
  let age = y2 - y1
  if (m2 < m1 || (m2 === m1 && d2 < d1)) age--
  return age
}

export function monthsBetween(fromKey: DateKey, toKey: DateKey): number {
  const [y1, m1, d1] = fromKey.split('-').map(Number) as [number, number, number]
  const [y2, m2, d2] = toKey.split('-').map(Number) as [number, number, number]
  let months = (y2 - y1) * 12 + (m2 - m1)
  if (d2 < d1) months--
  return months
}

export function addMonthsKey(key: DateKey, n: number): DateKey {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  const target = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, last))
  return target.toISOString().slice(0, 10)
}
