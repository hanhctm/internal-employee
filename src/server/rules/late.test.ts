import { describe, expect, it } from 'vitest'
import { computeDay, minutesLate, type ShiftLite } from './late'
import { instantAt } from '@/lib/time'

const shift: ShiftLite = { id: 's', startMin: 7 * 60 + 30, endMin: 16 * 60 + 30, breakStartMin: 12 * 60, breakEndMin: 13 * 60, weekdays: [1, 2, 3, 4, 5], graceMinutes: 5 }
const at = (key: string, hh: number, mm: number, ss = 0) => new Date(instantAt(key, hh * 60 + mm).getTime() + ss * 1000)
const D = '2027-03-03' // Thứ 4

describe('ân hạn và số phút trễ', () => {
  const start = at(D, 7, 30)
  it('07:35:00 không trễ', () => expect(minutesLate(at(D, 7, 35), start, 5)).toBe(0))
  it('07:35:59 không trễ', () => expect(minutesLate(at(D, 7, 35, 59), start, 5)).toBe(0))
  it('07:36:00 trễ 6 phút', () => expect(minutesLate(at(D, 7, 36), start, 5)).toBe(6))
  it('07:38 trễ 8 phút (không trừ ân hạn)', () => expect(minutesLate(at(D, 7, 38), start, 5)).toBe(8))
})

describe('computeDay', () => {
  it('ngày làm việc đi trễ', () => {
    const r = computeDay({ date: D, shift, punches: [at(D, 7, 42), at(D, 16, 35)] })
    expect(r.dayType).toBe('WORKDAY')
    expect(r.minutesLate).toBe(12)
    expect(r.isAbsent).toBe(false)
  })
  it('nghỉ lễ không tính trễ', () => {
    const r = computeDay({ date: D, shift, holidayKind: 'HOLIDAY', punches: [at(D, 9, 0)] })
    expect(r.dayType).toBe('HOLIDAY')
    expect(r.minutesLate).toBe(0)
  })
  it('ngày làm bù nghỉ lễ rơi vào Thứ 7 là ngày làm việc', () => {
    const sat = '2027-03-06'
    const r = computeDay({ date: sat, shift, holidayKind: 'COMPENSATORY_WORKDAY', punches: [at(sat, 7, 50)] })
    expect(r.dayType).toBe('WORKDAY')
    expect(r.minutesLate).toBe(20)
  })
  it('Thứ 7 thường là cuối tuần', () => {
    const sat = '2027-03-06'
    expect(computeDay({ date: sat, shift, punches: [] }).dayType).toBe('WEEKEND')
  })
  it('nghỉ phép buổi sáng về làm chiều: tính từ giờ hết nghỉ trưa', () => {
    const r = computeDay({ date: D, shift, leavePart: 'AM', punches: [at(D, 13, 3), at(D, 16, 31)] })
    expect(r.dayType).toBe('HALF_LEAVE')
    expect(r.minutesLate).toBe(0)
    const r2 = computeDay({ date: D, shift, leavePart: 'AM', punches: [at(D, 13, 20)] })
    expect(r2.minutesLate).toBe(20)
  })
  it('nghỉ phép cả ngày', () => {
    expect(computeDay({ date: D, shift, leavePart: 'FULL', punches: [] }).dayType).toBe('LEAVE')
  })
  it('đang công tác không tính trễ, không vắng', () => {
    const r = computeDay({ date: D, shift, onTrip: true, punches: [] })
    expect(r.dayType).toBe('TRIP')
    expect(r.minutesLate).toBe(0)
    expect(r.isAbsent).toBe(false)
  })
  it('punch lúc 23:50 ngày trước không tính là giờ vào', () => {
    const r = computeDay({ date: D, shift, punches: [at('2027-03-02', 23, 50), at(D, 8, 0)] })
    expect(r.firstIn?.getTime()).toBe(at(D, 8, 0).getTime())
    expect(r.minutesLate).toBe(30)
  })
  it('ngày làm việc không punch → vắng', () => {
    const r = computeDay({ date: D, shift, punches: [] })
    expect(r.isAbsent).toBe(true)
    expect(r.minutesLate).toBe(0)
  })
  it('punch rơi vào buổi làm bù không tính cho ca thường', () => {
    const r = computeDay({
      date: D,
      shift,
      punches: [at(D, 5, 0), at(D, 7, 31), at(D, 16, 31)],
      makeupWindows: [{ start: at(D, 4, 30), end: at(D, 6, 30) }],
    })
    expect(r.firstIn?.getTime()).toBe(at(D, 7, 31).getTime())
    expect(r.minutesLate).toBe(0)
  })
  it('ngày cuối tuần có buổi làm bù đã duyệt → MAKEUP', () => {
    expect(computeDay({ date: '2027-03-07', shift, hasApprovedMakeupSession: true, punches: [] }).dayType).toBe('MAKEUP')
  })
  it('về sớm', () => {
    const r = computeDay({ date: D, shift, punches: [at(D, 7, 20), at(D, 16, 0)] })
    expect(r.minutesEarly).toBe(30)
  })
  it('nhập lại cùng dữ liệu cho cùng kết quả (hàm thuần)', () => {
    const p = [at(D, 7, 42)]
    expect(computeDay({ date: D, shift, punches: p })).toEqual(computeDay({ date: D, shift, punches: [...p, ...p] }))
  })
})
