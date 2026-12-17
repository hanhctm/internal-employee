import { z } from 'zod'
import type { DateKey } from '@/lib/time'

const gradeEnum = z.enum(['A', 'B', 'C'])

export const ratingRuleSchema = z.object({
  code: z.string().min(1),
  ifAbsentDaysGte: z.number().int().min(0).optional(),
  ifLateCountedGte: z.number().int().min(0).optional(),
  orLateCountedGte: z.number().int().min(0).optional(),
  ifWarningLevelGte: z.number().int().min(1).max(3).optional(),
  maxGrade: gradeEnum,
})

export const ruleSetSchema = z.object({
  defaultShiftId: z.string().uuid({ message: 'Chọn ca mặc định' }),
  lateTrackingStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày bắt đầu tính đi trễ không hợp lệ'),
  explanationDeadlineWorkingDays: z.number().int().min(1).max(10),
  explanationReminderAfterWorkingDays: z.number().int().min(0).max(10),
  warningLevels: z
    .array(
      z.object({
        level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        minCounted: z.number().int().min(1).optional(),
        orMinTotalMinutes: z.number().int().min(1).optional(),
        consecutiveMonthsAtLevel2: z.number().int().min(2).optional(),
      })
    )
    .length(3),
  rating: z.object({
    dueDayOfMonth: z.number().int().min(1).max(28),
    reminderDays: z.array(z.number().int().min(1).max(28)),
    maxShareA: z.number().min(0).max(1),
    rules: z.array(ratingRuleSchema),
    default: gradeEnum,
  }),
  makeup: z.object({ withinDays: z.number().int().min(1).max(90), maxFileMb: z.number().int().min(1).max(10) }),
  trips: z.object({ reportDueDays: z.number().int().min(1), passportMinValidityMonths: z.number().int().min(0) }),
  identity: z.object({ cccdExpiryWarnDays: z.number().int().min(0) }),
  email: z.object({ ratePerMinute: z.number().int().min(1).max(600) }),
  topApproverEmployeeId: z.string().uuid().nullable(),
})

export type RuleSet = z.infer<typeof ruleSetSchema>
export type RatingRule = z.infer<typeof ratingRuleSchema>

/** Giá trị mặc định giả định (PRD 12.2) — seed vào rule_sets đầu tiên. */
export function defaultRuleSet(defaultShiftId: string, topApproverEmployeeId: string | null = null): RuleSet {
  return {
    defaultShiftId,
    lateTrackingStartDate: '2027-02-01',
    explanationDeadlineWorkingDays: 2,
    explanationReminderAfterWorkingDays: 1,
    warningLevels: [
      { level: 1, minCounted: 3 },
      { level: 2, minCounted: 5, orMinTotalMinutes: 120 },
      { level: 3, consecutiveMonthsAtLevel2: 2 },
    ],
    rating: {
      dueDayOfMonth: 5,
      reminderDays: [3, 5],
      maxShareA: 0.3,
      rules: [
        { code: 'ABSENT_OR_LATE_GE_5_C', ifAbsentDaysGte: 1, orLateCountedGte: 5, maxGrade: 'C' },
        { code: 'LATE_GE_3_MAX_B', ifLateCountedGte: 3, maxGrade: 'B' },
        // PRD 5.7.3: cảnh báo mức 2 → gợi ý xếp loại tối đa C
        { code: 'WARNING_GE_2_C', ifWarningLevelGte: 2, maxGrade: 'C' },
      ],
      default: 'A',
    },
    makeup: { withinDays: 30, maxFileMb: 10 },
    trips: { reportDueDays: 15, passportMinValidityMonths: 6 },
    identity: { cccdExpiryWarnDays: 60 },
    email: { ratePerMinute: 30 },
    topApproverEmployeeId,
  }
}

/** Chọn bản quy tắc có effective_from lớn nhất ≤ date. */
export function pickRuleSet<T extends { effectiveFrom: DateKey }>(sets: T[], date: DateKey): T | null {
  let best: T | null = null
  for (const s of sets) if (s.effectiveFrom <= date && (!best || s.effectiveFrom > best.effectiveFrom)) best = s
  return best
}
