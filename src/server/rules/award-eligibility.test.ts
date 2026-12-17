import { describe, expect, it } from 'vitest'
import { checkEligibility } from './awards'

const months = (grades: string) => new Map(grades.split('').map((g, i) => [`2027-${String(i + 1).padStart(2, '0')}`, g as 'A' | 'B' | 'C']))
describe('checkEligibility', () => {
  const kt6 = { window: 'HALF_YEAR_1' as const, requireAllMonthsRated: true, maxCountC: 0, minCountA: 6 }
  const ldtt = { window: 'YEAR' as const, requireAllMonthsRated: true, maxCountC: 0 }
  it('KT 6 tháng đủ', () => expect(checkEligibility({ rule: kt6, year: 2027, ratings: months('AAAAAA') })?.eligible).toBe(true))
  it('KT 6 tháng thiếu A', () => expect(checkEligibility({ rule: kt6, year: 2027, ratings: months('AAAAAB') })?.eligible).toBe(false))
  it('LĐTT có tháng C', () => expect(checkEligibility({ rule: ldtt, year: 2027, ratings: months('AAAAAABBBBBC') })?.eligible).toBe(false))
  it('LĐTT vào làm giữa năm không đủ', () => expect(checkEligibility({ rule: ldtt, year: 2027, ratings: months('AAAAAA') })?.reasons[0]).toContain('Chưa đủ 12'))
  it('CSTĐ yêu cầu LĐTT cùng năm', () => {
    const r = checkEligibility({ rule: ldtt, year: 2027, ratings: months('AAAAAAAAAAAA'), requiresName: 'Lao động tiên tiến', hasRequiredAward: false })
    expect(r?.eligible).toBe(false)
  })
  it('không cấu hình tiêu chí → null', () => expect(checkEligibility({ rule: null, year: 2027, ratings: new Map() })).toBeNull())
})
