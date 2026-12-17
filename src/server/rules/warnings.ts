import type { RuleSet } from './rule-set'

export type WarningInput = {
  counted: number
  totalMinutes: number
  /** Tháng trước đã có bản ghi cảnh báo mức 2 */
  prevMonthHasLevel2: boolean
}

/** Các mức cảnh báo đạt được trong tháng (Backend Schema 6.6) — theo thứ tự tăng dần. */
export function evaluateWarningLevels(input: WarningInput, levels: RuleSet['warningLevels']): (1 | 2 | 3)[] {
  const reached: (1 | 2 | 3)[] = []
  const sorted = [...levels].sort((a, b) => a.level - b.level)
  for (const l of sorted) {
    if (l.level === 3) {
      if (reached.includes(2) && input.prevMonthHasLevel2) reached.push(3)
      continue
    }
    const byCount = l.minCounted != null && input.counted >= l.minCounted
    const byMinutes = l.orMinTotalMinutes != null && input.counted > 0 && input.totalMinutes >= l.orMinTotalMinutes
    if (byCount || byMinutes) reached.push(l.level)
  }
  return reached
}

/** Còn bao nhiêu lượt tính ngưỡng trước cảnh báo mức 1 */
export function remainingBeforeLevel1(counted: number, levels: RuleSet['warningLevels']): number {
  const l1 = levels.find((l) => l.level === 1)?.minCounted ?? 3
  return Math.max(0, l1 - counted)
}
