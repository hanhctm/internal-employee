import { describe, expect, it } from 'vitest'
import { resolveShift } from './shift'

const unitPaths = new Map([
  ['root', '/root/'],
  ['p1', '/root/p1/'],
])
describe('resolveShift', () => {
  const base = { employeeId: 'e1', employeeUnitPath: '/root/p1/', unitPaths, defaultShiftId: 'default' }
  it('ca mặc định khi không có gán', () => expect(resolveShift({ ...base, date: '2027-03-01', assignments: [] })).toBe('default'))
  it('đơn vị gần nhất thắng', () => {
    const assignments = [
      { shiftId: 'rootShift', orgUnitId: 'root', employeeId: null, effectiveFrom: '2027-01-01', effectiveTo: null },
      { shiftId: 'p1Shift', orgUnitId: 'p1', employeeId: null, effectiveFrom: '2027-01-01', effectiveTo: null },
    ]
    expect(resolveShift({ ...base, date: '2027-03-01', assignments })).toBe('p1Shift')
  })
  it('đổi ca giữa tháng theo effective_from; cá nhân ưu tiên', () => {
    const assignments = [
      { shiftId: 'p1Shift', orgUnitId: 'p1', employeeId: null, effectiveFrom: '2027-01-01', effectiveTo: null },
      { shiftId: 'personal', orgUnitId: null, employeeId: 'e1', effectiveFrom: '2027-03-15', effectiveTo: null },
    ]
    expect(resolveShift({ ...base, date: '2027-03-14', assignments })).toBe('p1Shift')
    expect(resolveShift({ ...base, date: '2027-03-15', assignments })).toBe('personal')
  })
})
