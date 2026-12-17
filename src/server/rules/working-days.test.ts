import { describe, expect, it } from 'vitest'
import { addWorkingDays, isWorkingDay, type HolidayKind } from './working-days'
import { fmtDeadline, instantAt } from '@/lib/time'

const wk = [1, 2, 3, 4, 5]
const none = new Map<string, HolidayKind>()

describe('addWorkingDays', () => {
  it('10:15 Thứ 6 + 2 ngày làm việc → 10:15 Thứ 3', () => {
    const from = instantAt('2026-12-18', 10 * 60 + 15) // Thứ 6
    const due = addWorkingDays(from, 2, wk, none)
    expect(fmtDeadline(due)).toBe('10:15 Thứ 3, 22/12/2026')
  })
  it('bỏ qua ngày lễ', () => {
    const h = new Map<string, HolidayKind>([['2026-12-21', 'HOLIDAY']])
    const due = addWorkingDays(instantAt('2026-12-18', 600), 2, wk, h)
    expect(fmtDeadline(due)).toBe('10:00 Thứ 4, 23/12/2026')
  })
  it('tính ngày làm bù Thứ 7 là ngày làm việc', () => {
    const h = new Map<string, HolidayKind>([['2026-12-19', 'COMPENSATORY_WORKDAY']])
    const due = addWorkingDays(instantAt('2026-12-18', 600), 1, wk, h)
    expect(fmtDeadline(due)).toBe('10:00 Thứ 7, 19/12/2026')
  })
  it('isWorkingDay', () => {
    expect(isWorkingDay('2026-12-19', wk, none)).toBe(false)
    expect(isWorkingDay('2026-12-18', wk, none)).toBe(true)
  })
})
