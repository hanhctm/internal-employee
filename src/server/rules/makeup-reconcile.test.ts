import { describe, expect, it } from 'vitest'
import { reconcileSession, requestOutcome, validateMakeupPlan } from './makeup'
import { instantAt } from '@/lib/time'

const D = '2027-03-06'
const at = (h: number, m: number) => instantAt(D, h * 60 + m)
const session = { startAt: at(8, 0), endAt: at(11, 0) }

describe('reconcileSession', () => {
  it('bù đủ', () => expect(reconcileSession(session, [at(7, 55), at(11, 5)])).toBe(180))
  it('bù thiếu', () => expect(reconcileSession(session, [at(8, 20), at(10, 30)])).toBe(130))
  it('không punch → 0', () => expect(reconcileSession(session, [])).toBe(0))
  it('chỉ một punch → 0', () => expect(reconcileSession(session, [at(8, 0)])).toBe(0))
  it('punch tràn ngoài khung bị cắt', () => expect(reconcileSession(session, [at(7, 0), at(7, 40), at(12, 30)])).toBe(180))
  it('nhiều buổi', () => {
    expect(requestOutcome([{ actualMinutes: 60 }, { actualMinutes: 60 }], 120)).toBe('COMPLETED')
    expect(requestOutcome([{ actualMinutes: 60 }, { actualMinutes: 30 }], 120)).toBe('SHORTFALL')
    expect(requestOutcome([{ actualMinutes: 60 }, { actualMinutes: null }], 120)).toBeNull()
  })
})

describe('validateMakeupPlan', () => {
  const regular = (d: string) => (d === '2027-03-08' ? { startMin: 450, endMin: 990 } : null)
  it('đủ phút, không trùng ca', () => {
    const v = validateMakeupPlan({ targets: [{ date: '2027-03-03', minutes: 30 }], sessions: [{ date: D, startMin: 480, endMin: 540 }], withinDays: 30, today: '2027-03-04', regularShiftOn: regular })
    expect(v.ok).toBe(true)
  })
  it('thiếu phút', () => {
    const v = validateMakeupPlan({ targets: [{ date: '2027-03-03', minutes: 95 }], sessions: [{ date: D, startMin: 480, endMin: 540 }], withinDays: 30, today: '2027-03-04', regularShiftOn: regular })
    expect(v.errors).toContain('Còn thiếu 35 phút.')
  })
  it('trùng ca thường', () => {
    const v = validateMakeupPlan({ targets: [{ date: '2027-03-03', minutes: 30 }], sessions: [{ date: '2027-03-08', startMin: 960, endMin: 1080 }], withinDays: 30, today: '2027-03-04', regularShiftOn: regular })
    expect(v.sessionErrors[0]).toBe('Khung giờ này trùng ca làm việc thường.')
  })
  it('quá 30 ngày', () => {
    const v = validateMakeupPlan({ targets: [{ date: '2027-03-03', minutes: 30 }], sessions: [{ date: '2027-04-10', startMin: 480, endMin: 540 }], withinDays: 30, today: '2027-03-04', regularShiftOn: regular })
    expect(v.ok).toBe(false)
  })
})
