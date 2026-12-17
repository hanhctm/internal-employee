import { describe, expect, it } from 'vitest'
import { evaluateWarningLevels, remainingBeforeLevel1 } from './warnings'
import { defaultRuleSet } from './rule-set'

const levels = defaultRuleSet('00000000-0000-0000-0000-000000000000').warningLevels
describe('evaluateWarningLevels', () => {
  it('2 lượt → không cảnh báo', () => expect(evaluateWarningLevels({ counted: 2, totalMinutes: 30, prevMonthHasLevel2: false }, levels)).toEqual([]))
  it('3 lượt → mức 1', () => expect(evaluateWarningLevels({ counted: 3, totalMinutes: 30, prevMonthHasLevel2: false }, levels)).toEqual([1]))
  it('5 lượt → mức 1 + 2', () => expect(evaluateWarningLevels({ counted: 5, totalMinutes: 40, prevMonthHasLevel2: false }, levels)).toEqual([1, 2]))
  it('tổng ≥ 120 phút → mức 2', () => expect(evaluateWarningLevels({ counted: 2, totalMinutes: 125, prevMonthHasLevel2: false }, levels)).toEqual([2]))
  it('mức 2 hai tháng liền → mức 3', () => expect(evaluateWarningLevels({ counted: 5, totalMinutes: 40, prevMonthHasLevel2: true }, levels)).toEqual([1, 2, 3]))
  it('còn bao nhiêu lượt trước mức 1', () => expect(remainingBeforeLevel1(1, levels)).toBe(2))
})
