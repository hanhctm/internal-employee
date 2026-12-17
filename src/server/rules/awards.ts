export type EligibilityRule = {
  window: 'HALF_YEAR_1' | 'YEAR'
  requireAllMonthsRated?: boolean
  maxCountC?: number
  minCountA?: number
}

export type Eligibility = {
  eligible: boolean
  reasons: string[]
  counts: { A: number; B: number; C: number; rated: number; months: number }
}

/**
 * Gợi ý đủ điều kiện xét thi đua (Backend Schema 6.11) — đếm grade trong cửa sổ từ kỳ đã chốt.
 * `ratings` là map 'yyyy-mm' → grade của các kỳ CLOSED.
 */
export function checkEligibility(input: {
  rule: EligibilityRule | null
  year: number
  ratings: ReadonlyMap<string, 'A' | 'B' | 'C'>
  requiresName?: string | null
  hasRequiredAward?: boolean
}): Eligibility | null {
  if (!input.rule) return null
  const lastMonth = input.rule.window === 'HALF_YEAR_1' ? 6 : 12
  const counts = { A: 0, B: 0, C: 0, rated: 0, months: lastMonth }
  for (let m = 1; m <= lastMonth; m++) {
    const g = input.ratings.get(`${input.year}-${String(m).padStart(2, '0')}`)
    if (g) {
      counts[g]++
      counts.rated++
    }
  }
  const reasons: string[] = []
  if (input.rule.requireAllMonthsRated && counts.rated < lastMonth) reasons.push(`Chưa đủ ${lastMonth} tháng được xếp loại (có ${counts.rated}).`)
  if (input.rule.maxCountC != null && counts.C > input.rule.maxCountC) reasons.push(`Có ${counts.C} tháng loại C.`)
  if (input.rule.minCountA != null && counts.A < input.rule.minCountA) reasons.push(`Chỉ có ${counts.A} tháng loại A (cần ≥ ${input.rule.minCountA}).`)
  if (input.requiresName && !input.hasRequiredAward) reasons.push(`Chưa đạt danh hiệu ${input.requiresName} cùng năm.`)
  return { eligible: reasons.length === 0, reasons, counts }
}
