import { describe, expect, it } from 'vitest'
import { isValidRating, suggestGrade } from './rating'
import { defaultRuleSet } from './rule-set'

const rating = defaultRuleSet('00000000-0000-0000-0000-000000000000').rating
describe('suggestGrade', () => {
  it('không vi phạm → A', () => expect(suggestGrade({ lateCounted: 0, absentDays: 0, warningLevel: 0 }, rating)).toEqual({ grade: 'A', reasons: [] }))
  it('3 lượt → tối đa B', () => expect(suggestGrade({ lateCounted: 3, absentDays: 0, warningLevel: 1 }, rating).grade).toBe('B'))
  it('5 lượt → C (ưu tiên mức thấp nhất)', () => {
    const r = suggestGrade({ lateCounted: 5, absentDays: 0, warningLevel: 2 }, rating)
    expect(r.grade).toBe('C')
    expect(r.reasons).toContain('ABSENT_OR_LATE_GE_5_C')
    expect(r.reasons).toContain('LATE_GE_3_MAX_B')
  })
  it('1 ngày vắng → C', () => expect(suggestGrade({ lateCounted: 0, absentDays: 1, warningLevel: 0 }, rating).grade).toBe('C'))
  it('cảnh báo mức 2 do tổng phút → C', () => expect(suggestGrade({ lateCounted: 2, absentDays: 0, warningLevel: 2 }, rating).grade).toBe('C'))
  it('nhận xét bắt buộc khi C hoặc khác gợi ý', () => {
    expect(isValidRating('C', 'C', '')).toBe(false)
    expect(isValidRating('A', 'B', ' ')).toBe(false)
    expect(isValidRating('A', 'B', 'Hoàn thành tốt')).toBe(true)
    expect(isValidRating('B', 'B', null)).toBe(true)
    expect(isValidRating(null, 'B', null)).toBe(false)
  })
})
