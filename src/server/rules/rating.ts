import type { RatingRule, RuleSet } from './rule-set'

export type Grade = 'A' | 'B' | 'C'
const ORDER: Record<Grade, number> = { A: 0, B: 1, C: 2 }

export type RatingFacts = { lateCounted: number; absentDays: number; warningLevel: number }

function matches(rule: RatingRule, f: RatingFacts): boolean {
  const conds: boolean[] = []
  if (rule.ifAbsentDaysGte != null) conds.push(f.absentDays >= rule.ifAbsentDaysGte)
  if (rule.ifLateCountedGte != null) conds.push(f.lateCounted >= rule.ifLateCountedGte)
  if (rule.orLateCountedGte != null) conds.push(f.lateCounted >= rule.orLateCountedGte)
  if (rule.ifWarningLevelGte != null) conds.push(f.warningLevel >= rule.ifWarningLevelGte)
  return conds.some(Boolean)
}

/**
 * Gợi ý xếp loại (Backend Schema 6.7): duyệt quy tắc theo thứ tự, lấy maxGrade thấp nhất
 * trong các quy tắc thỏa; không quy tắc nào thỏa → rating.default.
 */
export function suggestGrade(f: RatingFacts, rating: RuleSet['rating']): { grade: Grade; reasons: string[] } {
  let grade: Grade = rating.default
  const reasons: string[] = []
  for (const r of rating.rules) {
    if (!matches(r, f)) continue
    reasons.push(r.code)
    if (ORDER[r.maxGrade] > ORDER[grade]) grade = r.maxGrade
  }
  return { grade, reasons }
}

/** Câu giải thích “Vì sao gợi ý …” hiển thị trong tooltip. */
export function explainSuggestion(grade: Grade, f: RatingFacts): string {
  const parts: string[] = []
  if (f.lateCounted > 0) parts.push(`${f.lateCounted} lượt trễ không được chấp nhận`)
  if (f.absentDays > 0) parts.push(`${f.absentDays} ngày vắng không phép`)
  if (f.warningLevel > 0) parts.push(`cảnh báo mức ${f.warningLevel}`)
  if (parts.length === 0) return `Vì sao gợi ý ${grade}: không có lượt trễ tính ngưỡng hay ngày vắng.`
  return `Vì sao gợi ý ${grade}: ${parts.join(', ')}.`
}

export function isValidRating(grade: Grade | null, suggested: Grade, comment: string | null | undefined): boolean {
  if (!grade) return false
  if (grade === 'C' || grade !== suggested) return (comment ?? '').trim().length > 0
  return true
}
